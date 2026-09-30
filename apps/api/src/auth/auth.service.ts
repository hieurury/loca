import {
  Injectable,
  Inject,
  ConflictException,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan, IsNull } from 'typeorm';
import { UserEntity } from './entities/user.entity.js';
import { VerificationTokenEntity } from './entities/verification-token.entity.js';
import { UserRole, UserStatus, VerificationType } from './enums/auth.enums.js';
import { PasswordService } from './password.service.js';
import { TokenService, TokenPair } from './token.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';
import { VerifyEmailDto } from './dto/verify-email.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';

export interface AuthResponse extends TokenPair {
  user: Partial<UserEntity>;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(VerificationTokenEntity)
    private readonly verificationTokenRepository: Repository<VerificationTokenEntity>,
    @Inject(PasswordService)
    private readonly passwordService: PasswordService,
    @Inject(TokenService)
    private readonly tokenService: TokenService,
  ) {}

  /**
   * Đăng ký người dùng mới
   */
  async register(dto: RegisterDto): Promise<{ user: Partial<UserEntity>; verificationCode?: string }> {
    // 1. Kiểm tra trùng email
    const existingEmail = await this.userRepository.findOne({
      where: { email: dto.email.toLowerCase().trim() },
    });
    if (existingEmail) {
      throw new ConflictException('Email này đã được sử dụng');
    }

    // 2. Kiểm tra trùng số điện thoại (nếu có)
    if (dto.phone) {
      const existingPhone = await this.userRepository.findOne({
        where: { phone: dto.phone.trim() },
      });
      if (existingPhone) {
        throw new ConflictException('Số điện thoại này đã được sử dụng');
      }
    }

    // 3. Hash mật khẩu với bcrypt
    const passwordHash = await this.passwordService.hashPassword(dto.password);

    // 4. Xác định trạng thái khởi tạo
    const requireVerification = process.env.REQUIRE_EMAIL_VERIFICATION === 'true';
    const status = requireVerification ? UserStatus.PENDING_VERIFICATION : UserStatus.ACTIVE;
    const emailVerifiedAt = requireVerification ? null : new Date();

    const newUser = this.userRepository.create({
      email: dto.email.toLowerCase().trim(),
      phone: dto.phone?.trim() || null,
      passwordHash,
      fullName: dto.fullName.trim(),
      role: UserRole.CUSTOMER, // Mọi người dùng khởi tạo đều là tài khoản người dùng tiêu chuẩn
      status,
      emailVerifiedAt,
      failedLoginCount: 0,
    });

    const savedUser = await this.userRepository.save(newUser);

    // 5. Nếu cần xác thực email, sinh mã OTP 6 số lưu vào verification_tokens
    let verificationCode: string | undefined;
    if (requireVerification) {
      verificationCode = this.tokenService.generateNumericCode(6);
      const codeHash = this.tokenService.hashToken(verificationCode);
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h

      const tokenRecord = this.verificationTokenRepository.create({
        userId: savedUser.id,
        codeHash,
        type: VerificationType.EMAIL_VERIFY,
        expiresAt,
      });
      await this.verificationTokenRepository.save(tokenRecord);
    }

    return {
      user: this.sanitizeUser(savedUser),
      verificationCode: process.env.NODE_ENV === 'development' ? verificationCode : undefined,
    };
  }

  /**
   * Đăng nhập người dùng bằng email hoặc số điện thoại
   */
  async login(dto: LoginDto): Promise<AuthResponse> {
    const identifier = dto.identifier.trim();

    // 1. Tìm user theo email hoặc số điện thoại
    const user = await this.userRepository.findOne({
      where: [
        { email: identifier.toLowerCase() },
        { phone: identifier },
      ],
    });

    if (!user || user.deletedAt) {
      throw new UnauthorizedException('Thông tin đăng nhập không chính xác');
    }

    // 2. Kiểm tra trạng thái khóa tài khoản do Brute Force
    if (user.status === UserStatus.LOCKED) {
      if (user.lockedUntil && user.lockedUntil > new Date()) {
        const remainingMinutes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
        throw new ForbiddenException(
          `Tài khoản đang bị tạm khóa do nhập sai nhiều lần. Vui lòng thử lại sau ${remainingMinutes} phút`,
        );
      } else {
        // Hết thời gian khóa, tự động mở khóa
        user.status = UserStatus.ACTIVE;
        user.failedLoginCount = 0;
        user.lockedUntil = null;
        await this.userRepository.save(user);
      }
    }

    // 3. Kiểm tra trạng thái chờ kích hoạt
    if (user.status === UserStatus.PENDING_VERIFICATION) {
      throw new ForbiddenException('Tài khoản chưa được kích hoạt email. Vui lòng xác thực trước khi đăng nhập');
    }

    // 4. So khớp mật khẩu
    const isPasswordValid = await this.passwordService.comparePassword(dto.password, user.passwordHash);

    if (!isPasswordValid) {
      user.failedLoginCount += 1;

      // Khóa tài khoản 15 phút nếu sai từ 5 lần
      if (user.failedLoginCount >= 5) {
        user.status = UserStatus.LOCKED;
        user.lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
        await this.userRepository.save(user);
        throw new ForbiddenException('Bạn đã nhập sai mật khẩu 5 lần. Tài khoản bị tạm khóa 15 phút');
      }

      await this.userRepository.save(user);
      const remainingAttempts = 5 - user.failedLoginCount;
      throw new UnauthorizedException(
        `Mật khẩu không chính xác. Bạn còn ${remainingAttempts} lần thử trước khi bị khóa tạm thời`,
      );
    }

    // 5. Đăng nhập thành công: Reset bộ đếm lỗi
    if (user.failedLoginCount > 0) {
      user.failedLoginCount = 0;
      user.lockedUntil = null;
      await this.userRepository.save(user);
    }

    // 6. Cấp phát cặp Access Token & Refresh Token (lưu DB)
    const tokenPair = await this.tokenService.createTokenPair(user, dto.deviceInfo);

    return {
      ...tokenPair,
      user: this.sanitizeUser(user),
    };
  }

  /**
   * Xoay vòng Refresh Token (Token Rotation)
   */
  async refreshToken(dto: RefreshTokenDto, deviceInfo?: string): Promise<AuthResponse> {
    const { tokenPair, user } = await this.tokenService.rotateRefreshToken(dto.refreshToken, deviceInfo);

    return {
      ...tokenPair,
      user: this.sanitizeUser(user),
    };
  }

  /**
   * Đăng xuất: Thu hồi Refresh Token
   */
  async logout(refreshToken: string): Promise<{ success: boolean; message: string }> {
    await this.tokenService.revokeRefreshToken(refreshToken);
    return {
      success: true,
      message: 'Đăng xuất thành công',
    };
  }

  /**
   * Lấy thông tin người dùng hiện tại (profile kèm danh sách dịch vụ nếu có)
   */
  async getProfile(userId: string): Promise<any> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
    });

    if (!user || user.deletedAt) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    const services = await this.userRepository.query(
      `SELECT s.id, s.name, s.description, s.avatar_url as "avatarUrl", 
              s.cover_image_url as "coverImageUrl", s.phone, s.address, 
              s.location_type as "locationType", s.status, s.approval_status as "approvalStatus", 
              s.created_at as "createdAt",
              c.name as "categoryName", c.slug as "categorySlug"
       FROM services s
       LEFT JOIN service_categories c ON s.category_id = c.id
       WHERE s.provider_id = $1 AND s.deleted_at IS NULL
       ORDER BY s.created_at ASC`,
      [userId],
    );

    return {
      ...this.sanitizeUser(user),
      services: services || [],
    };
  }

  /**
   * Xác thực kích hoạt email bằng mã code
   */
  async verifyEmail(dto: VerifyEmailDto): Promise<{ success: boolean; message: string }> {
    const user = await this.userRepository.findOne({
      where: { email: dto.email.toLowerCase().trim() },
    });

    if (!user) {
      throw new BadRequestException('Mã xác thực không đúng hoặc đã hết hạn');
    }

    const codeHash = this.tokenService.hashToken(dto.code.trim());

    const tokenRecord = await this.verificationTokenRepository.findOne({
      where: {
        userId: user.id,
        codeHash,
        type: VerificationType.EMAIL_VERIFY,
        usedAt: IsNull(),
        expiresAt: MoreThan(new Date()),
      },
    });

    if (!tokenRecord) {
      throw new BadRequestException('Mã xác thực không đúng hoặc đã hết hạn');
    }

    // Đánh dấu mã đã sử dụng
    tokenRecord.usedAt = new Date();
    await this.verificationTokenRepository.save(tokenRecord);

    // Kích hoạt tài khoản người dùng
    user.emailVerifiedAt = new Date();
    user.status = UserStatus.ACTIVE;
    await this.userRepository.save(user);

    return {
      success: true,
      message: 'Kích hoạt email thành công. Bạn có thể đăng nhập ngay bây giờ',
    };
  }

  /**
   * Yêu cầu đặt lại mật khẩu (quên mật khẩu)
   */
  async forgotPassword(dto: ForgotPasswordDto): Promise<{ success: boolean; message: string; code?: string }> {
    const user = await this.userRepository.findOne({
      where: { email: dto.email.toLowerCase().trim() },
    });

    // Luôn trả về thành công để tránh tấn công dò tìm email (User Enumeration)
    if (!user || user.deletedAt) {
      return {
        success: true,
        message: 'Nếu email tồn tại trong hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi',
      };
    }

    const code = this.tokenService.generateNumericCode(6);
    const codeHash = this.tokenService.hashToken(code);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 phút

    const tokenRecord = this.verificationTokenRepository.create({
      userId: user.id,
      codeHash,
      type: VerificationType.PASSWORD_RESET,
      expiresAt,
    });
    await this.verificationTokenRepository.save(tokenRecord);

    return {
      success: true,
      message: 'Nếu email tồn tại trong hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi',
      code: process.env.NODE_ENV === 'development' ? code : undefined,
    };
  }

  /**
   * Đặt lại mật khẩu mới với mã xác thực
   */
  async resetPassword(dto: ResetPasswordDto): Promise<{ success: boolean; message: string }> {
    const user = await this.userRepository.findOne({
      where: { email: dto.email.toLowerCase().trim() },
    });

    if (!user || user.deletedAt) {
      throw new BadRequestException('Mã xác thực không đúng hoặc đã hết hạn');
    }

    const codeHash = this.tokenService.hashToken(dto.code.trim());

    const tokenRecord = await this.verificationTokenRepository.findOne({
      where: {
        userId: user.id,
        codeHash,
        type: VerificationType.PASSWORD_RESET,
        usedAt: IsNull(),
        expiresAt: MoreThan(new Date()),
      },
    });

    if (!tokenRecord) {
      throw new BadRequestException('Mã xác thực không đúng hoặc đã hết hạn');
    }

    // Đánh dấu mã đã sử dụng
    tokenRecord.usedAt = new Date();
    await this.verificationTokenRepository.save(tokenRecord);

    // Cập nhật mật khẩu mới và mở khóa nếu đang bị khóa
    user.passwordHash = await this.passwordService.hashPassword(dto.newPassword);
    user.failedLoginCount = 0;
    user.lockedUntil = null;
    if (user.status === UserStatus.LOCKED) {
      user.status = UserStatus.ACTIVE;
    }
    await this.userRepository.save(user);

    // Thu hồi toàn bộ refresh tokens cũ để đảm bảo an toàn
    await this.tokenService.revokeAllUserTokens(user.id);

    return {
      success: true,
      message: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới',
    };
  }

  /**
   * Loại bỏ các trường nhạy cảm như passwordHash trước khi trả về client
   */
  private sanitizeUser(user: UserEntity): Partial<UserEntity> {
    const { passwordHash, ...safeUser } = user;
    return safeUser;
  }
}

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
import { UserSecurityEntity } from './entities/user-security.entity.js';
import { UserProfileEntity } from './entities/user-profile.entity.js';
import { VerificationTokenEntity } from './entities/verification-token.entity.js';
import { UserRole, UserStatus, UserGender, VerificationType } from './enums/auth.enums.js';
import { PasswordService } from './password.service.js';
import { TokenService, TokenPair } from './token.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';
import { VerifyEmailDto } from './dto/verify-email.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';

export interface UserPublicProfile {
  id: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  profile: {
    userId: string;
    fullName: string;
    avatarUrl: string | null;
    backgroundUrl: string | null;
    gender: UserGender | null;
    phone: string | null;
    updatedAt: Date;
  } | null;
  // Tiện ích hỗ trợ truy cập trực tiếp các thông tin hiển thị cơ bản
  fullName: string;
  avatarUrl: string | null;
  backgroundUrl: string | null;
  gender: UserGender | null;
  phone: string | null;
}

export interface AuthResponse extends TokenPair {
  user: UserPublicProfile;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(UserSecurityEntity)
    private readonly securityRepository: Repository<UserSecurityEntity>,
    @InjectRepository(UserProfileEntity)
    private readonly profileRepository: Repository<UserProfileEntity>,
    @InjectRepository(VerificationTokenEntity)
    private readonly verificationTokenRepository: Repository<VerificationTokenEntity>,
    @Inject(PasswordService)
    private readonly passwordService: PasswordService,
    @Inject(TokenService)
    private readonly tokenService: TokenService,
  ) {}

  /**
   * Đăng ký người dùng mới.
   * Tạo 3 bản ghi: users + user_security + user_profiles trong cùng một giao dịch logic.
   * - users: Lưu trữ id, email, role, status, email_verified_at, created_at, updated_at
   * - user_security: Lưu trữ user_id (PK/FK), password_hash, failed_login_count, locked_until, locked_reason, locked_by, last_login_at, password_changed_at
   * - user_profiles: Lưu trữ user_id (PK/FK), full_name, avatar_url, background_url, gender, phone, updated_at
   */
  async register(dto: RegisterDto): Promise<{ user: UserPublicProfile; verificationCode?: string }> {
    // 1. Kiểm tra trùng email
    const existingEmail = await this.userRepository.findOne({
      where: { email: dto.email.toLowerCase().trim() },
    });
    if (existingEmail) {
      throw new ConflictException('Email này đã được sử dụng');
    }

    // 2. Hash mật khẩu với bcrypt
    const passwordHash = await this.passwordService.hashPassword(dto.password);

    // 3. Xác định trạng thái khởi tạo
    const requireVerification = process.env.REQUIRE_EMAIL_VERIFICATION === 'true';
    const status = requireVerification ? UserStatus.PENDING_VERIFICATION : UserStatus.ACTIVE;
    const now = new Date();
    const emailVerifiedAt = requireVerification ? null : now;

    // 4. Tạo bản ghi users
    const newUser = this.userRepository.create({
      email: dto.email.toLowerCase().trim(),
      role: UserRole.USER,
      status,
      emailVerifiedAt,
      createdAt: now,
      updatedAt: now,
    });
    const savedUser = await this.userRepository.save(newUser);

    // 5. Tạo bản ghi user_security (tách biệt mật khẩu và khóa tài khoản)
    const security = this.securityRepository.create({
      userId: savedUser.id,
      passwordHash,
      failedLoginCount: 0,
      lockedUntil: null,
      lockedReason: null,
      lockedBy: null,
      lastLoginAt: null,
      passwordChangedAt: null,
    });
    await this.securityRepository.save(security);

    // 6. Tạo bản ghi user_profiles (thông tin hiển thị)
    const profile = this.profileRepository.create({
      userId: savedUser.id,
      fullName: dto.fullName.trim(),
      avatarUrl: null,
      backgroundUrl: null,
      gender: null,
      phone: dto.phone ? dto.phone.trim() : null,
    });
    await this.profileRepository.save(profile);

    // 7. Nếu cần xác thực email, sinh mã OTP 6 số lưu vào verification_tokens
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
      user: this.buildPublicProfile(savedUser, profile),
      verificationCode: process.env.NODE_ENV === 'development' ? verificationCode : undefined,
    };
  }

  /**
   * Đăng nhập bằng email
   */
  async login(dto: LoginDto): Promise<AuthResponse> {
    const email = (dto.email || dto.identifier || '').trim().toLowerCase();

    // 1. Tìm user theo email
    const user = await this.userRepository.findOne({
      where: { email },
    });

    if (!user || user.deletedAt) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác');
    }

    // 2. Lấy thông tin bảo mật từ bảng user_security
    const security = await this.securityRepository.findOne({
      where: { userId: user.id },
    });

    if (!security) {
      throw new UnauthorizedException('Thông tin đăng nhập không chính xác');
    }

    // 3. Kiểm tra trạng thái khóa tài khoản do Brute Force hoặc Admin khóa
    if (user.status === UserStatus.LOCKED) {
      if (security.lockedUntil && security.lockedUntil > new Date()) {
        const remainingMinutes = Math.ceil((security.lockedUntil.getTime() - Date.now()) / 60000);
        const reason = security.lockedReason ? ` (${security.lockedReason})` : '';
        throw new ForbiddenException(
          `Tài khoản đang bị khóa${reason}. Vui lòng thử lại sau ${remainingMinutes} phút hoặc liên hệ quản trị viên`,
        );
      } else if (security.lockedUntil && security.lockedUntil <= new Date()) {
        // Hết thời gian khóa tự động mở khóa
        user.status = UserStatus.ACTIVE;
        security.failedLoginCount = 0;
        security.lockedUntil = null;
        security.lockedReason = null;
        security.lockedBy = null;
        await this.userRepository.save(user);
        await this.securityRepository.save(security);
      } else {
        // Bị khóa vĩnh viễn / khóa chủ động bởi Admin
        const reason = security.lockedReason ? `: ${security.lockedReason}` : '';
        throw new ForbiddenException(`Tài khoản đã bị khóa${reason}. Vui lòng liên hệ quản trị viên để được hỗ trợ`);
      }
    }

    // 4. Kiểm tra trạng thái chờ kích hoạt hoặc đã hủy
    if (user.status === UserStatus.PENDING_VERIFICATION) {
      throw new ForbiddenException('Tài khoản chưa được kích hoạt email. Vui lòng xác thực trước khi đăng nhập');
    }
    if (user.status === UserStatus.DEACTIVATED) {
      throw new ForbiddenException('Tài khoản này đã bị vô hiệu hóa.');
    }

    // 5. So khớp mật khẩu
    const isPasswordValid = await this.passwordService.comparePassword(dto.password, security.passwordHash);

    if (!isPasswordValid) {
      security.failedLoginCount += 1;

      // Khóa tài khoản 15 phút nếu sai từ 5 lần
      if (security.failedLoginCount >= 5) {
        user.status = UserStatus.LOCKED;
        security.lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
        security.lockedReason = 'Đăng nhập sai quá 5 lần liên tiếp';
        await this.userRepository.save(user);
        await this.securityRepository.save(security);
        throw new ForbiddenException('Bạn đã nhập sai mật khẩu 5 lần. Tài khoản bị tạm khóa 15 phút');
      }

      await this.securityRepository.save(security);
      const remainingAttempts = 5 - security.failedLoginCount;
      throw new UnauthorizedException(
        `Mật khẩu không chính xác. Bạn còn ${remainingAttempts} lần thử trước khi bị khóa tạm thời`,
      );
    }

    // 6. Đăng nhập thành công: Reset bộ đếm lỗi, cập nhật last_login_at
    if (security.failedLoginCount > 0) {
      security.failedLoginCount = 0;
      security.lockedUntil = null;
      security.lockedReason = null;
    }
    security.lastLoginAt = new Date();
    await this.securityRepository.save(security);

    // 7. Cấp phát cặp Access Token & Refresh Token (lưu DB)
    const tokenPair = await this.tokenService.createTokenPair(user, dto.deviceInfo);

    // 8. Lấy thông tin profile để trả về
    const profile = await this.getProfile(user.id);

    return {
      ...tokenPair,
      user: profile,
    };
  }

  /**
   * Xoay vòng Refresh Token (Token Rotation)
   */
  async refreshToken(dto: RefreshTokenDto, deviceInfo?: string): Promise<AuthResponse> {
    const { tokenPair, user } = await this.tokenService.rotateRefreshToken(dto.refreshToken, deviceInfo);

    // Keep the expanded identity contract identical to /auth/me.
    const profile = await this.getProfile(user.id);

    return {
      ...tokenPair,
      user: profile,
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

    const profile = await this.profileRepository.findOne({ where: { userId } });

    const services = await this.userRepository.query(
      `SELECT s.id, s.name, s.description, COALESCE(pub.avatar_url, s.avatar_url) as "avatarUrl",
              COALESCE(pub.background_url, s.background_url) as "backgroundUrl", s.phone, s.website, s.address,
              s.approval_status as "approvalStatus", s.is_active AS "isActive", sp.status AS status,
              s.rejection_reason as "rejectionReason",
              s.created_at as "createdAt",
              st.name as "serviceTypeName", st.slug as "serviceTypeSlug",
              sc.name as "categoryName", sc.slug as "categorySlug"
       FROM services s
       LEFT JOIN service_profiles pub ON pub.id = s.published_profile_id
       LEFT JOIN service_presence sp ON sp.service_id = s.id
       LEFT JOIN service_types st ON s.service_type_id = st.id
       LEFT JOIN service_categories sc ON st.category_id = sc.id
       WHERE s.owner_id = $1 AND s.deleted_at IS NULL
       ORDER BY s.created_at ASC`,
      [userId],
    );

    return {
      ...this.buildPublicProfile(user, profile),
      services: services || [],
    };
  }

  /**
   * Cập nhật thông tin hồ sơ người dùng (USER_PROFILE)
   */
  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<any> {
    let profile = await this.profileRepository.findOne({ where: { userId } });
    if (!profile) {
      profile = this.profileRepository.create({ userId });
    }

    if (dto.fullName !== undefined) profile.fullName = dto.fullName.trim();
    if (dto.avatarUrl !== undefined) profile.avatarUrl = dto.avatarUrl ?? null;
    if (dto.backgroundUrl !== undefined) profile.backgroundUrl = dto.backgroundUrl ?? null;
    if (dto.phone !== undefined) profile.phone = dto.phone ? dto.phone.trim() : null;
    if (dto.gender !== undefined) profile.gender = dto.gender ?? null;

    await this.profileRepository.save(profile);
    return this.getProfile(userId);
  }

  /**
   * Đổi mật khẩu tài khoản (cập nhật USER_SECURITY)
   */
  async changePassword(userId: string, dto: ChangePasswordDto): Promise<{ success: boolean; message: string }> {
    const security = await this.securityRepository.findOne({ where: { userId } });
    if (!security || !security.passwordHash) {
      throw new BadRequestException('Tài khoản chưa được thiết lập mật khẩu');
    }

    const isValid = await this.passwordService.comparePassword(dto.currentPassword, security.passwordHash);
    if (!isValid) {
      throw new UnauthorizedException('Mật khẩu hiện tại không chính xác');
    }

    const newHash = await this.passwordService.hashPassword(dto.newPassword);
    security.passwordHash = newHash;
    security.passwordChangedAt = new Date();
    security.failedLoginCount = 0;
    security.lockedUntil = null;
    security.lockedReason = null;
    security.lockedBy = null;

    await this.securityRepository.save(security);

    return {
      success: true,
      message: 'Đổi mật khẩu thành công',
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

    // Cập nhật mật khẩu mới trong user_security và mở khóa nếu đang bị khóa
    const security = await this.securityRepository.findOne({ where: { userId: user.id } });
    if (security) {
      security.passwordHash = await this.passwordService.hashPassword(dto.newPassword);
      security.passwordChangedAt = new Date();
      security.failedLoginCount = 0;
      security.lockedUntil = null;
      security.lockedReason = null;
      security.lockedBy = null;
      await this.securityRepository.save(security);
    }

    if (user.status === UserStatus.LOCKED) {
      user.status = UserStatus.ACTIVE;
      await this.userRepository.save(user);
    }

    // Thu hồi toàn bộ refresh tokens cũ để đảm bảo an toàn
    await this.tokenService.revokeAllUserTokens(user.id);

    return {
      success: true,
      message: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới',
    };
  }

  /**
   * Xây dựng phản hồi công khai (USER + USER_PROFILE) gửi về client.
   * Không chứa thông tin nhạy cảm từ USER_SECURITY (password_hash, failed_login_count, etc.).
   */
  buildPublicProfile(user: UserEntity, profile: UserProfileEntity | null): UserPublicProfile {
    const profileData = profile
      ? {
          userId: profile.userId,
          fullName: profile.fullName,
          avatarUrl: profile.avatarUrl,
          backgroundUrl: profile.backgroundUrl,
          gender: profile.gender,
          phone: profile.phone,
          updatedAt: profile.updatedAt,
        }
      : null;

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
      emailVerifiedAt: user.emailVerifiedAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      profile: profileData,
      fullName: profile?.fullName || '',
      avatarUrl: profile?.avatarUrl || null,
      backgroundUrl: profile?.backgroundUrl || null,
      gender: profile?.gender || null,
      phone: profile?.phone || null,
    };
  }
}

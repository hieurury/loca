import { CredentialMailService } from './credential-mail.service.js';
import {OnlinePresenceService} from '../tracking/online-presence.service.js';
import {
  Injectable,
  Inject,
  ConflictException,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan, IsNull, type EntityManager } from 'typeorm';
import { UserEntity } from './entities/user.entity.js';
import { UserSecurityEntity } from './entities/user-security.entity.js';
import { UserProfileEntity } from './entities/user-profile.entity.js';
import { RefreshTokenEntity } from './entities/refresh-token.entity.js';
import { VerificationTokenEntity } from './entities/verification-token.entity.js';
import { UserRole, UserStatus, UserGender, VerificationType } from './enums/auth.enums.js';
import { PasswordService } from './password.service.js';
import { TokenService, TokenPair } from './token.service.js';
import { emitUserSessionsRevoked } from './session-events.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';
import { VerifyEmailDto } from './dto/verify-email.dto.js';
import { ForgotPasswordDto } from './dto/forgot-password.dto.js';
import { ResetPasswordDto } from './dto/reset-password.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';

const LOGIN_REJECTED = 'Email hoặc mật khẩu không chính xác';
// A bcrypt hash without an associated account, using the same cost as PasswordService.
const DUMMY_PASSWORD_HASH = '$2b$10$vRQJrbIs9ikYgOjA0X/SI.bv5Yrhh0gGQtp18.zrLla55tj2tw.7i';
const INVALID_CODE = 'Mã xác thực không đúng hoặc đã hết hạn';
const RECOVERY_ACCEPTED = 'Đã tiếp nhận yêu cầu. Nếu email đủ điều kiện khôi phục, hãy kiểm tra hộp thư và thư rác. Nếu chưa nhận được mã, hãy thử gửi lại sau ít phút.';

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
  private readonly logger = new Logger(AuthService.name);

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
    @Inject(OnlinePresenceService) private readonly onlinePresence?:OnlinePresenceService,
    @Inject(CredentialMailService) private readonly mail?:CredentialMailService,
  ) {}

  private async sendCredentialCode(email: string, code: string, purpose: 'EMAIL_VERIFY' | 'PASSWORD_RESET'): Promise<boolean> {
    // Registration can inspect delivery; public recovery only acknowledges receipt.
    try {
      await this.mail?.send(email, code, purpose);
      return true;
    } catch {
      this.logger.warn('Credential email delivery failed');
      return false;
    }
  }

  /**
   * Đăng ký người dùng mới.
   * Tạo 3 bản ghi: users + user_security + user_profiles trong cùng một giao dịch logic.
   * - users: Lưu trữ id, email, role, status, email_verified_at, created_at, updated_at
   * - user_security: Lưu trữ user_id (PK/FK), password_hash, failed_login_count, locked_until, locked_reason, locked_by, last_login_at, password_changed_at
   * - user_profiles: Lưu trữ user_id (PK/FK), full_name, avatar_url, background_url, gender, phone, updated_at
   */
  async register(dto: RegisterDto): Promise<{ user: UserPublicProfile; message?: string; verificationCode?: string }> {
    let result: { user: UserPublicProfile; verificationCode?: string };
    try { result = await this.userRepository.manager.transaction(manager => this.registerWithManager(dto, manager)); }
    catch (error) {
      if ((error as {code?:string}).code === '23505') throw new ConflictException('Email này đã được sử dụng');
      throw error;
    }
    let message: string | undefined;
    if (result.verificationCode) {
      const sent = await this.sendCredentialCode(result.user.email, result.verificationCode, 'EMAIL_VERIFY');
      message = sent
        ? 'Đã tạo tài khoản. Hãy kiểm tra hộp thư và thư rác để lấy mã xác thực.'
        : 'Đã tạo tài khoản nhưng chưa gửi được email. Hãy chọn Gửi lại mã để tiếp tục xác thực.';
    }
    return { user: result.user, message, verificationCode: process.env.NODE_ENV === 'development' ? result.verificationCode : undefined };
  }

  private async registerWithManager(dto: RegisterDto, manager: EntityManager): Promise<{ user: UserPublicProfile; verificationCode?: string }> {
    const users = manager.getRepository(UserEntity);
    const securities = manager.getRepository(UserSecurityEntity);
    const profiles = manager.getRepository(UserProfileEntity);
    const tokens = manager.getRepository(VerificationTokenEntity);
    // 1. Kiểm tra trùng email
    const existingEmail = await users.findOne({
      where: { email: dto.email.toLowerCase().trim() },
    });
    if (existingEmail) {
      throw new ConflictException('Email này đã được sử dụng');
    }

    // 2. Hash mật khẩu với bcrypt
    const passwordHash = await this.passwordService.hashPassword(dto.password);

    // 3. Xác định trạng thái khởi tạo
    const requireVerification = process.env.REQUIRE_EMAIL_VERIFICATION === 'true';
    if (requireVerification) this.mail?.assertReady();
    const status = requireVerification ? UserStatus.PENDING_VERIFICATION : UserStatus.ACTIVE;
    const now = new Date();
    const emailVerifiedAt = requireVerification ? null : now;

    // 4. Tạo bản ghi users
    const newUser = users.create({
      email: dto.email.toLowerCase().trim(),
      role: UserRole.USER,
      status,
      emailVerifiedAt,
      createdAt: now,
      updatedAt: now,
    });
    const savedUser = await users.save(newUser);

    // 5. Tạo bản ghi user_security (tách biệt mật khẩu và khóa tài khoản)
    const security = securities.create({
      userId: savedUser.id,
      passwordHash,
      failedLoginCount: 0,
      lockedUntil: null,
      lockedReason: null,
      lockedBy: null,
      lastLoginAt: null,
      passwordChangedAt: null,
    });
    await securities.save(security);

    // 6. Tạo bản ghi user_profiles (thông tin hiển thị)
    const profile = profiles.create({
      userId: savedUser.id,
      fullName: dto.fullName.trim(),
      avatarUrl: null,
      backgroundUrl: null,
      gender: null,
      phone: dto.phone ? dto.phone.trim() : null,
    });
    await profiles.save(profile);

    // 7. Nếu cần xác thực email, sinh mã OTP 6 số lưu vào verification_tokens
    let verificationCode: string | undefined;
    if (requireVerification) {
      verificationCode = this.tokenService.generateNumericCode(6);
      const codeHash = this.tokenService.hashToken(verificationCode);
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h

      const tokenRecord = tokens.create({
        userId: savedUser.id,
        codeHash,
        type: VerificationType.EMAIL_VERIFY,
        expiresAt,
      });
      await tokens.save(tokenRecord);
    }

    return {
      user: this.buildPublicProfile(savedUser, profile),
      verificationCode,
    };
  }

  /**
   * Đăng nhập bằng email
   */
  async login(dto: LoginDto): Promise<AuthResponse> {
    // Authentication failures must commit the attempt counter, then reject outside
    // the transaction. Unexpected/database errors still roll back.
    const outcome = await this.userRepository.manager.transaction(async manager => {
      try { return { result: await this.loginWithManager(dto, manager) }; }
      catch (error) {
        if (error instanceof UnauthorizedException || error instanceof ForbiddenException) return { error };
        throw error;
      }
    });
    if (outcome.error) {
      if (outcome.error instanceof ForbiddenException) throw outcome.error;
      throw new UnauthorizedException(LOGIN_REJECTED);
    }
    return outcome.result!;
  }

  private async loginWithManager(dto: LoginDto, manager: EntityManager): Promise<AuthResponse> {
    const users = manager.getRepository(UserEntity);
    const securities = manager.getRepository(UserSecurityEntity);
    const email = (dto.email || dto.identifier || '').trim().toLowerCase();

    // 1. Tìm user theo email
    const user = await users.findOne({
      where: { email }, lock: { mode: 'pessimistic_write' },
    });

    if (!user || user.deletedAt) {
      await this.passwordService.comparePassword(dto.password, DUMMY_PASSWORD_HASH);
      throw new UnauthorizedException(LOGIN_REJECTED);
    }

    // 2. Lấy thông tin bảo mật từ bảng user_security
    const security = await securities.findOne({
      where: { userId: user.id },
    });

    const isPasswordValid = await this.passwordService.comparePassword(
      dto.password, security?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );
    if (!security) throw new UnauthorizedException(LOGIN_REJECTED);

    // 3. Kiểm tra trạng thái khóa tài khoản do Brute Force hoặc Admin khóa
    if (user.status === UserStatus.LOCKED) {
      if (security.lockedUntil && security.lockedUntil <= new Date()) {
        // Hết thời gian khóa tự động mở khóa
        user.status = UserStatus.ACTIVE;
        security.failedLoginCount = 0;
        security.lockedUntil = null;
        security.lockedReason = null;
        security.lockedBy = null;
        await users.save(user);
        await securities.save(security);
      } else {
        throw new UnauthorizedException(LOGIN_REJECTED);
      }
    }

    // 4. Kiểm tra mật khẩu trước khi báo trạng thái chờ xác thực (tránh lộ trạng thái khi sai mật khẩu)
    if (!isPasswordValid) {
      if (user.status === UserStatus.ACTIVE || user.status === UserStatus.PENDING_VERIFICATION) {
        security.failedLoginCount += 1;

        // Khóa tài khoản 15 phút nếu sai từ 5 lần trên tài khoản ACTIVE
        if (user.status === UserStatus.ACTIVE && security.failedLoginCount >= 5) {
          user.status = UserStatus.LOCKED;
          security.lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
          security.lockedReason = 'Đăng nhập sai quá 5 lần liên tiếp';
          await users.save(user);
        }

        await securities.save(security);
      }
      throw new UnauthorizedException(LOGIN_REJECTED);
    }

    // 5. Nếu đăng nhập đúng thông tin nhưng tài khoản đang chờ xác thực email -> yêu cầu chuyển sang bước xác thực
    if (user.status === UserStatus.PENDING_VERIFICATION) {
      throw new ForbiddenException({
        message: 'Tài khoản chưa hoàn tất xác thực email. Vui lòng xác thực email để tiếp tục.',
        code: 'EMAIL_NOT_VERIFIED',
        email: user.email,
      });
    }

    if (user.status !== UserStatus.ACTIVE) throw new UnauthorizedException(LOGIN_REJECTED);

    // 6. Đăng nhập thành công: Reset bộ đếm lỗi, cập nhật last_login_at
    if (security.failedLoginCount > 0) {
      security.failedLoginCount = 0;
      security.lockedUntil = null;
      security.lockedReason = null;
    }
    security.lastLoginAt = new Date();
    await securities.save(security);

    // 7. Cấp phát cặp Access Token & Refresh Token (lưu DB)
    const tokenPair = await this.tokenService.createTokenPair(user, dto.deviceInfo, manager.getRepository(RefreshTokenEntity), security.passwordHash);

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
    const owner=await this.tokenService.revokeRefreshToken(refreshToken);
    if(owner)await this.onlinePresence?.stopOwner(owner);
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
              EXISTS (SELECT 1 FROM service_profiles pnd WHERE pnd.service_id = s.id AND pnd.status = 'PENDING') AS "hasPendingRevision",
              (
                SELECT pnd.id
                FROM service_profiles pnd
                WHERE pnd.service_id = s.id AND pnd.status = 'PENDING'
                ORDER BY pnd.version_no DESC
                LIMIT 1
              ) AS "pendingProfileId",
              s.suspended_at AS "suspendedAt",
              s.suspended_until AS "suspendedUntil",
              CASE
                WHEN s.approval_status = 'SUSPENDED'
                  OR (s.suspended_until IS NOT NULL AND s.suspended_until > clock_timestamp())
                THEN (
                  SELECT sme.reason
                  FROM service_moderation_events sme
                  WHERE sme.service_id = s.id AND sme.action::text = 'SUSPENDED'
                  ORDER BY sme.created_at DESC
                  LIMIT 1
                )
              END AS "suspensionReason",
              s.created_at as "createdAt",
              (pub.base_location IS NULL AND s.base_location IS NULL) AS "isMobile",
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

    const onlineIds=new Set(await this.onlinePresence?.onlineIds() || []);
    return {
      ...this.buildPublicProfile(user, profile),
      services: (services || []).map((s:any)=>{const online=onlineIds.has(s.id) && s.isActive===true && ['AVAILABLE','BUSY','PAUSED'].includes(s.status);return {...s,online,status:online?s.status:'OFFLINE'}}),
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
    const newHash = await this.passwordService.hashPassword(dto.newPassword);
    await this.userRepository.manager.transaction(async manager => {
      await this.lockCredentialUser(manager, userId);
      const repository = manager.getRepository(UserSecurityEntity);
      const security = await repository.findOne({ where: { userId }, lock: { mode: 'pessimistic_write' } });
      if (!security || !await this.passwordService.comparePassword(dto.currentPassword, security.passwordHash)) {
        throw new UnauthorizedException('Mật khẩu hiện tại không chính xác');
      }
      await this.savePassword(manager, security, newHash);
    });

    return {
      success: true,
      message: 'Đổi mật khẩu thành công',
    };
  }

  /**
   * Xác thực kích hoạt email bằng mã code
   */
  async verifyEmail(dto: VerifyEmailDto): Promise<{ success: boolean; message: string }> {
    await this.userRepository.manager.transaction(async manager => {
      const users = manager.getRepository(UserEntity);
      const user = await users.findOne({ where: { email: dto.email.toLowerCase().trim() }, lock: { mode: 'pessimistic_write' } });
      if (!user || user.deletedAt || user.status !== UserStatus.PENDING_VERIFICATION) {
        throw new BadRequestException('Mã xác thực không đúng hoặc đã hết hạn');
      }
      const tokens = manager.getRepository(VerificationTokenEntity);
      const token = await tokens.findOne({ where: {
        userId: user.id, codeHash: this.tokenService.hashToken(dto.code.trim()),
        type: VerificationType.EMAIL_VERIFY, usedAt: IsNull(), expiresAt: MoreThan(new Date()),
      }, lock: { mode: 'pessimistic_write' } });
      if (!token) throw new BadRequestException('Mã xác thực không đúng hoặc đã hết hạn');
      token.usedAt = new Date();
      await tokens.save(token);
      user.emailVerifiedAt = new Date();
      user.status = UserStatus.ACTIVE;
      await users.save(user);
    });

    return {
      success: true,
      message: 'Kích hoạt email thành công. Bạn có thể đăng nhập ngay bây giờ',
    };
  }

  async resendVerification(dto: ForgotPasswordDto) {
    this.mail?.assertReady();
    const code = this.tokenService.generateNumericCode(6);
    const recipient = await this.userRepository.manager.transaction(async manager => {
      const user = await manager.getRepository(UserEntity).findOne({ where: { email: dto.email.toLowerCase().trim() }, lock: { mode: 'pessimistic_write' } });
      if (!user || user.deletedAt || user.status !== UserStatus.PENDING_VERIFICATION) return null;
      const repository = manager.getRepository(VerificationTokenEntity);
      await repository.update({ userId: user.id, type: VerificationType.EMAIL_VERIFY, usedAt: IsNull() }, { usedAt: new Date() });
      await repository.save(repository.create({userId:user.id,type:VerificationType.EMAIL_VERIFY,codeHash:this.tokenService.hashToken(code),expiresAt:new Date(Date.now()+24*60*60*1000)}));
      return user.email;
    });
    if (recipient) void this.sendCredentialCode(recipient, code, 'EMAIL_VERIFY');
    return {success:true,message:'Đã tiếp nhận yêu cầu. Nếu tài khoản đang chờ xác thực, hãy kiểm tra hộp thư và thư rác. Nếu chưa nhận được mã, hãy thử gửi lại sau ít phút.',verificationCode:process.env.NODE_ENV === 'development' && recipient ? code : undefined};
  }

  /**
   * Yêu cầu đặt lại mật khẩu (quên mật khẩu)
   */
  async forgotPassword(dto: ForgotPasswordDto): Promise<{ success: boolean; message: string; code?: string }> {
    this.mail?.assertReady();
    const user = await this.userRepository.findOne({
      where: { email: dto.email.toLowerCase().trim() },
    });

    // Luôn trả về thành công để tránh tấn công dò tìm email (User Enumeration)
    if (!user || user.deletedAt || ![UserStatus.ACTIVE, UserStatus.LOCKED].includes(user.status)) {
      return {
        success: true,
        message: RECOVERY_ACCEPTED,
      };
    }

    const code = this.tokenService.generateNumericCode(6);
    const issued = await this.userRepository.manager.transaction(async manager => {
      const current = await manager.getRepository(UserEntity).findOne({ where: { id: user.id }, lock: { mode: 'pessimistic_write' } });
      if (!current || current.deletedAt || ![UserStatus.ACTIVE, UserStatus.LOCKED].includes(current.status)) return false;
      const repository = manager.getRepository(VerificationTokenEntity);
      await repository.update({ userId: user.id, type: VerificationType.PASSWORD_RESET, usedAt: IsNull() }, { usedAt: new Date() });
      await repository.save(repository.create({
        userId: user.id, codeHash: this.tokenService.hashToken(code), type: VerificationType.PASSWORD_RESET,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      }));
      return true;
    });
    if (issued) void this.sendCredentialCode(user.email, code, 'PASSWORD_RESET');

    return {
      success: true,
      message: RECOVERY_ACCEPTED,
      code: process.env.NODE_ENV === 'development' && issued ? code : undefined,
    };
  }

  /**
   * Đặt lại mật khẩu mới với mã xác thực
   */
  async resetPassword(dto: ResetPasswordDto): Promise<{ success: boolean; message: string }> {
    const newHash = await this.passwordService.hashPassword(dto.newPassword);
    await this.userRepository.manager.transaction(async manager => {
      const users = manager.getRepository(UserEntity);
      const candidate = await users.findOne({ where: { email: dto.email.toLowerCase().trim() } });
      if (!candidate) throw new BadRequestException(INVALID_CODE);
      try {
        await this.lockCredentialUser(manager, candidate.id, true);
      } catch (error) {
        if (error instanceof ForbiddenException) throw new BadRequestException(INVALID_CODE);
        throw error;
      }
      const tokens = manager.getRepository(VerificationTokenEntity);
      const token = await tokens.findOne({ where: {
        userId: candidate.id, codeHash: this.tokenService.hashToken(dto.code.trim()),
        type: VerificationType.PASSWORD_RESET, usedAt: IsNull(), expiresAt: MoreThan(new Date()),
      }, lock: { mode: 'pessimistic_write' } });
      if (!token) throw new BadRequestException(INVALID_CODE);
      const security = await manager.getRepository(UserSecurityEntity).findOne({ where: { userId: candidate.id }, lock: { mode: 'pessimistic_write' } });
      if (!security) throw new BadRequestException(INVALID_CODE);
      await this.savePassword(manager, security, newHash);
    });

    return {
      success: true,
      message: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới',
    };
  }

  private async lockCredentialUser(manager: EntityManager, userId: string, allowTemporaryLock = false) {
    const user = await manager.getRepository(UserEntity).findOne({ where: { id: userId }, lock: { mode: 'pessimistic_write' } });
    if (user && !user.deletedAt && user.status === UserStatus.LOCKED && allowTemporaryLock) {
      const security = await manager.getRepository(UserSecurityEntity).findOne({ where: { userId } });
      if (security?.lockedUntil && !security.lockedBy) {
        user.status = UserStatus.ACTIVE;
        await manager.getRepository(UserEntity).save(user);
      }
    }
    if (!user || user.deletedAt || user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('Tài khoản không đủ điều kiện thay đổi thông tin đăng nhập');
    }
    return user;
  }

  private async savePassword(manager: EntityManager, security: UserSecurityEntity, passwordHash: string) {
    security.passwordHash = passwordHash;
    // Monotonic even for two changes within one millisecond.
    security.passwordChangedAt = new Date(Math.max(Date.now(), (security.passwordChangedAt?.getTime() ?? 0) + 1));
    security.failedLoginCount = 0;
    security.lockedUntil = null;
    security.lockedReason = null;
    security.lockedBy = null;
    await manager.getRepository(UserSecurityEntity).save(security);
    await manager.getRepository(RefreshTokenEntity).update({ userId: security.userId, revokedAt: IsNull() }, { revokedAt: new Date() });
    if (typeof manager.query === 'function') {
      const [schema] = await manager.query("SELECT to_regclass('booking.push_devices') IS NOT NULL AS ready").catch(() => [null]);
      if (schema?.ready) {
        await manager.query('DELETE FROM booking.push_devices WHERE user_id=$1', [security.userId]);
      }
    }
    emitUserSessionsRevoked(security.userId);
    // A code issued before any successful password change must no longer work.
    await manager.getRepository(VerificationTokenEntity).update({ userId: security.userId, type: VerificationType.PASSWORD_RESET, usedAt: IsNull() }, { usedAt: new Date() });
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

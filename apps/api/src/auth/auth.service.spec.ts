import { UserProfileEntity } from './entities/user-profile.entity.js';
import { UserEntity } from './entities/user.entity.js';
import { UserSecurityEntity } from './entities/user-security.entity.js';
import { VerificationTokenEntity } from './entities/verification-token.entity.js';
import { RefreshTokenEntity } from './entities/refresh-token.entity.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AuthService } from './auth.service.js';
import { UserRole, UserStatus, UserGender } from './enums/auth.enums.js';
import { Logger } from '@nestjs/common';

describe('AuthService (Unit Tests)', () => {
  afterEach(() => vi.unstubAllEnvs());
  let authService: AuthService;
  let mockUserRepository: any;
  let mockSecurityRepository: any;
  let mockProfileRepository: any;
  let mockVerificationTokenRepository: any;
  let mockPasswordService: any;
  let mockTokenService: any;
  let mockMail: any;

  beforeEach(() => {
    mockUserRepository = {
      findOne: vi.fn(),
      create: vi.fn((data) => ({ id: 'mock-uuid', ...data })),
      save: vi.fn((user) => Promise.resolve(user)),
      query: vi.fn(() => Promise.resolve([])),
    };

    mockSecurityRepository = {
      findOne: vi.fn(),
      create: vi.fn((data) => ({ id: 'mock-security-uuid', ...data })),
      save: vi.fn((sec) => Promise.resolve(sec)),
    };

    mockProfileRepository = {
      findOne: vi.fn(),
      create: vi.fn((data) => ({ id: 'mock-profile-uuid', ...data })),
      save: vi.fn((prof) => Promise.resolve(prof)),
    };

    mockVerificationTokenRepository = {
      findOne: vi.fn(),
      create: vi.fn((data) => ({ id: 'mock-token-uuid', ...data })),
      save: vi.fn((token) => Promise.resolve(token)),
      update: vi.fn(),
    };

    mockPasswordService = {
      hashPassword: vi.fn(() => Promise.resolve('hashed_password_mock')),
      comparePassword: vi.fn(() => Promise.resolve(true)),
    };

    mockTokenService = {
      hashToken: vi.fn((t) => `hashed_${t}`),
      generateRandomToken: vi.fn(() => 'mock-random-token'),
      generateNumericCode: vi.fn(() => '123456'),
      createTokenPair: vi.fn(() =>
        Promise.resolve({
          accessToken: 'mock-jwt-access',
          refreshToken: 'mock-refresh-token',
          expiresIn: 900,
        }),
      ),
      rotateRefreshToken: vi.fn(),
      revokeRefreshToken: vi.fn(),
      revokeAllUserTokens: vi.fn(),
    };

    const repositories = new Map<any, any>();
    const manager = { getRepository: (entity: any) => repositories.get(entity) };
    repositories.set(UserEntity, mockUserRepository);
    repositories.set(UserProfileEntity, mockProfileRepository);
    repositories.set(UserSecurityEntity, mockSecurityRepository);
    repositories.set(VerificationTokenEntity, mockVerificationTokenRepository);
    repositories.set(RefreshTokenEntity, { update: mockTokenService.revokeAllUserTokens });
    mockUserRepository.manager = { transaction: vi.fn(action => action(manager)) };
    mockMail = { assertReady: vi.fn(), send: vi.fn().mockResolvedValue(undefined) };
    authService = new AuthService(
      mockUserRepository,
      mockSecurityRepository,
      mockProfileRepository,
      mockVerificationTokenRepository,
      mockPasswordService,
      mockTokenService,
      undefined,
      mockMail,
    );
  });

  it('token rotation returns the same expanded service profile as getProfile', async () => {
    const expanded = {id:'owner',services:[{id:'taxi',isActive:true,status:'AVAILABLE'}]};
    mockTokenService.rotateRefreshToken.mockResolvedValue({tokenPair:{accessToken:'new-access',refreshToken:'new-refresh'},user:{id:'owner'}});
    const getProfile = vi.spyOn(authService, 'getProfile').mockResolvedValue(expanded);
    const result = await authService.refreshToken({refreshToken:'old-refresh'});
    expect(getProfile).toHaveBeenCalledWith('owner');
    expect(result.user).toEqual(expanded);
  });

  it('profile preserves service cover and operational state for owner controls', async () => {
    mockUserRepository.findOne.mockResolvedValue({ id: 'owner', role: UserRole.USER, status: UserStatus.ACTIVE });
    mockProfileRepository.findOne.mockResolvedValue(null);
    mockUserRepository.query.mockResolvedValue([
      {
        id: 'service',
        backgroundUrl: '/uploads/cover.webp',
        isActive: false,
        status: 'OFFLINE',
        suspendedAt: '2026-11-22T00:00:00.000Z',
        suspendedUntil: '2026-11-29T00:00:00.000Z',
        suspensionReason: 'Vi phạm nội quy thử',
      },
    ]);
    const result = await authService.getProfile('owner');
    const [sql, params] = mockUserRepository.query.mock.calls[0];
    expect(sql).toContain('COALESCE(pub.avatar_url, s.avatar_url)');
    expect(sql).toContain('COALESCE(pub.background_url, s.background_url)');
    expect(sql).toContain('LEFT JOIN service_profiles pub ON pub.id = s.published_profile_id');
    expect(sql).toContain('s.is_active AS "isActive"');
    expect(sql).toContain('sp.status AS status');
    expect(sql).toContain('LEFT JOIN service_presence sp ON sp.service_id = s.id');
    expect(sql).toContain('s.suspended_at AS "suspendedAt"');
    expect(sql).toContain('s.suspended_until AS "suspendedUntil"');
    expect(sql).toContain('AS "hasPendingRevision"');
    expect(sql).toContain('service_moderation_events');
    expect(sql).toContain('AS "suspensionReason"');
    expect(params).toEqual(['owner']);
    expect(result.services[0]).toMatchObject({
      backgroundUrl: '/uploads/cover.webp',
      isActive: false,
      status: 'OFFLINE',
      suspendedUntil: '2026-11-29T00:00:00.000Z',
      suspensionReason: 'Vi phạm nội quy thử',
    });
  });

  it('đăng ký thành công người dùng mới khi email chưa tồn tại', async () => {
    mockUserRepository.findOne.mockResolvedValue(null);

    const result = await authService.register({
      email: 'test@loca.vn',
      password: 'password123',
      fullName: 'Test User',
      phone: '0901234567',
    });

    expect(result.user.email).toBe('test@loca.vn');
    expect(result.user.role).toBe(UserRole.USER);
    expect(result.user.fullName).toBe('Test User');
    expect(result.user.phone).toBe('0901234567');
    expect((result.user as any).passwordHash).toBeUndefined();
    expect(mockPasswordService.hashPassword).toHaveBeenCalledWith('password123');
    expect(mockUserRepository.save).toHaveBeenCalled();
    expect(mockSecurityRepository.save).toHaveBeenCalled();
    expect(mockProfileRepository.save).toHaveBeenCalled();
  });

  it('báo lỗi ConflictException khi email đã tồn tại', async () => {
    mockUserRepository.findOne.mockResolvedValue({ id: 'existing-id', email: 'test@loca.vn' });

    await expect(
      authService.register({
        email: 'test@loca.vn',
        password: 'password123',
        fullName: 'Test User',
      }),
    ).rejects.toThrow('Email này đã được sử dụng');
  });

  it('giữ tài khoản chờ xác thực và cho gửi lại khi SMTP lỗi sau commit', async () => {
    vi.stubEnv('REQUIRE_EMAIL_VERIFICATION', 'true');
    vi.stubEnv('NODE_ENV', 'production');
    mockUserRepository.findOne.mockResolvedValue(null);
    mockMail.send.mockRejectedValue(new Error('isolated transport failure'));
    const log = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    try {
      const result = await authService.register({email:'person@example.invalid',password:'test-password',fullName:'Người thử'});
      expect(result.user.status).toBe(UserStatus.PENDING_VERIFICATION);
      expect(result.message).toContain('Đã tạo tài khoản nhưng chưa gửi được email');
      expect(result.verificationCode).toBeUndefined();
      expect(mockUserRepository.save).toHaveBeenCalledOnce();
      expect(mockVerificationTokenRepository.save).toHaveBeenCalledOnce();
      expect(log).toHaveBeenCalledWith('Credential email delivery failed');
    } finally { log.mockRestore(); }
  });

  it('không tạo tài khoản khi cấu hình mail bắt buộc còn thiếu', async () => {
    vi.stubEnv('REQUIRE_EMAIL_VERIFICATION', 'true');
    mockUserRepository.findOne.mockResolvedValue(null);
    mockMail.assertReady.mockImplementation(() => { throw new Error('isolated missing configuration'); });
    await expect(authService.register({email:'person@example.invalid',password:'test-password',fullName:'Người thử'})).rejects.toThrow();
    expect(mockUserRepository.save).not.toHaveBeenCalled();
    expect(mockMail.send).not.toHaveBeenCalled();
  });

  it('gửi lại chỉ thay mã cho tài khoản đang chờ, không kích hoạt tài khoản', async () => {
    const user = {id:'pending',email:'person@example.invalid',status:UserStatus.PENDING_VERIFICATION};
    mockUserRepository.findOne.mockResolvedValue(user);
    const result = await authService.resendVerification({email:user.email});
    expect(result.message).toContain('Đã tiếp nhận yêu cầu');
    expect(mockVerificationTokenRepository.update).toHaveBeenCalledWith(expect.objectContaining({userId:'pending',type:'EMAIL_VERIFY'}),{usedAt:expect.any(Date)});
    expect(mockVerificationTokenRepository.update.mock.invocationCallOrder[0]).toBeLessThan(mockVerificationTokenRepository.save.mock.invocationCallOrder[0]);
    expect(mockMail.send).toHaveBeenCalledWith(user.email,'123456','EMAIL_VERIFY');
    expect(user.status).toBe(UserStatus.PENDING_VERIFICATION);
  });

  it.each([UserStatus.ACTIVE,UserStatus.LOCKED,UserStatus.DEACTIVATED])('không kích hoạt lại tài khoản %s bằng mã email', async status => {
    mockUserRepository.findOne.mockResolvedValue({id:'u',status});
    await expect(authService.verifyEmail({email:'person@example.invalid',code:'123456'})).rejects.toMatchObject({status:400});
    expect(mockVerificationTokenRepository.findOne).not.toHaveBeenCalled();
    expect(mockUserRepository.save).not.toHaveBeenCalled();
  });

  it('đăng nhập thành công và cấp phát token pair', async () => {
    const mockUser = {
      id: 'user-uuid',
      email: 'user@loca.vn',
      status: UserStatus.ACTIVE,
      role: UserRole.USER,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const mockSecurity = {
      userId: 'user-uuid',
      passwordHash: 'hashed_password_mock',
      failedLoginCount: 0,
      lockedUntil: null,
    };
    const mockProfile = {
      userId: 'user-uuid',
      fullName: 'Valid User',
      avatarUrl: null,
      backgroundUrl: null,
      gender: UserGender.MALE,
      phone: '0901234567',
      updatedAt: new Date(),
    };

    mockUserRepository.findOne.mockResolvedValue(mockUser);
    mockSecurityRepository.findOne.mockResolvedValue(mockSecurity);
    mockProfileRepository.findOne.mockResolvedValue(mockProfile);
    mockPasswordService.comparePassword.mockResolvedValue(true);

    const result = await authService.login({
      email: 'user@loca.vn',
      password: 'password123',
    });

    expect(result.accessToken).toBe('mock-jwt-access');
    expect(result.refreshToken).toBe('mock-refresh-token');
    expect(result.user.email).toBe('user@loca.vn');
    expect(result.user.fullName).toBe('Valid User');
    expect(result.user.gender).toBe(UserGender.MALE);
    expect(result.user.phone).toBe('0901234567');
    expect((result.user as any).passwordHash).toBeUndefined();
  });

  it('tăng failedLoginCount khi nhập sai mật khẩu', async () => {
    const mockUser = {
      id: 'user-uuid',
      email: 'user@loca.vn',
      status: UserStatus.ACTIVE,
      role: UserRole.USER,
    };
    const mockSecurity = {
      userId: 'user-uuid',
      passwordHash: 'hashed_password_mock',
      failedLoginCount: 0,
      lockedUntil: null,
    };

    mockUserRepository.findOne.mockResolvedValue(mockUser);
    mockSecurityRepository.findOne.mockResolvedValue(mockSecurity);
    mockPasswordService.comparePassword.mockResolvedValue(false);

    await expect(
      authService.login({
        email: 'user@loca.vn',
        password: 'wrong_password',
      }),
    ).rejects.toMatchObject({ status: 401, message: 'Email hoặc mật khẩu không chính xác' });

    expect(mockSecurity.failedLoginCount).toBe(1);
    expect(mockSecurityRepository.save).toHaveBeenCalledWith(mockSecurity);
  });

  it.each([null, UserStatus.LOCKED, UserStatus.DEACTIVATED])(
    'trả cùng lỗi đăng nhập khi trạng thái là %s', async status => {
      mockUserRepository.findOne.mockResolvedValue(status ? { id: 'u', status } : null);
      mockSecurityRepository.findOne.mockResolvedValue({ passwordHash: 'stored-hash' });

      await expect(authService.login({ email: 'test@example.invalid', password: 'wrong' }))
        .rejects.toMatchObject({ status: 401, message: 'Email hoặc mật khẩu không chính xác' });
      expect(mockPasswordService.comparePassword).toHaveBeenCalledTimes(1);
      expect(mockTokenService.createTokenPair).not.toHaveBeenCalled();
    },
  );

  it('trả lỗi 401 khi tài khoản PENDING_VERIFICATION nhưng nhập sai mật khẩu', async () => {
    mockUserRepository.findOne.mockResolvedValue({ id: 'u', email: 'pending@example.invalid', status: UserStatus.PENDING_VERIFICATION });
    mockSecurityRepository.findOne.mockResolvedValue({ passwordHash: 'stored-hash', failedLoginCount: 0 });
    mockPasswordService.comparePassword.mockResolvedValue(false);

    await expect(authService.login({ email: 'pending@example.invalid', password: 'wrong' }))
      .rejects.toMatchObject({ status: 401, message: 'Email hoặc mật khẩu không chính xác' });
    expect(mockTokenService.createTokenPair).not.toHaveBeenCalled();
  });

  it('trả lỗi 403 EMAIL_NOT_VERIFIED khi tài khoản PENDING_VERIFICATION đăng nhập đúng mật khẩu để chuyển sang xác thực email', async () => {
    mockUserRepository.findOne.mockResolvedValue({ id: 'u', email: 'pending@example.invalid', status: UserStatus.PENDING_VERIFICATION });
    mockSecurityRepository.findOne.mockResolvedValue({ passwordHash: 'stored-hash', failedLoginCount: 0 });
    mockPasswordService.comparePassword.mockResolvedValue(true);

    await expect(authService.login({ email: 'pending@example.invalid', password: 'correct-password' }))
      .rejects.toMatchObject({
        status: 403,
        response: expect.objectContaining({
          code: 'EMAIL_NOT_VERIFIED',
          email: 'pending@example.invalid',
        }),
      });
    expect(mockTokenService.createTokenPair).not.toHaveBeenCalled();
  });

  it('vẫn áp dụng khóa tạm thời ở lần sai thứ năm với phản hồi giống lần sai đầu', async () => {
    const user = { id: 'u', status: UserStatus.ACTIVE };
    const security = { passwordHash: 'stored-hash', failedLoginCount: 4, lockedUntil: null as Date | null };
    mockUserRepository.findOne.mockResolvedValue(user);
    mockSecurityRepository.findOne.mockResolvedValue(security);
    mockPasswordService.comparePassword.mockResolvedValue(false);

    await expect(authService.login({ email: 'test@example.invalid', password: 'wrong' }))
      .rejects.toMatchObject({ status: 401, message: 'Email hoặc mật khẩu không chính xác' });
    expect(user.status).toBe(UserStatus.LOCKED);
    expect(security.lockedUntil).toBeInstanceOf(Date);
    expect(mockSecurityRepository.save).toHaveBeenCalledWith(security);
  });

  it('trả cùng phản hồi khôi phục dù email lạ hay máy chủ gửi thư gặp lỗi', async () => {
    const log = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    try {
      const user = { id: 'u', email: 'test@example.invalid', status: UserStatus.ACTIVE };
      mockMail.send.mockRejectedValue(new Error('Email transport failed'));
      mockUserRepository.findOne.mockResolvedValueOnce(null).mockResolvedValue(user);

      const unknown = await authService.forgotPassword({ email: 'unknown@example.invalid' });
      const known = await authService.forgotPassword({ email: user.email });
      expect(JSON.stringify(known)).toBe(JSON.stringify(unknown));
      expect(mockMail.send).toHaveBeenCalledTimes(1);
      expect(log).toHaveBeenCalledWith('Credential email delivery failed');
    } finally {
      log.mockRestore();
    }
  });

  it('cập nhật hồ sơ người dùng (USER_PROFILE) thành công', async () => {
    const mockUser = {
      id: 'user-uuid',
      email: 'user@loca.vn',
      status: UserStatus.ACTIVE,
      role: UserRole.USER,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const mockProfile = {
      userId: 'user-uuid',
      fullName: 'Old Name',
      avatarUrl: null,
      backgroundUrl: null,
      gender: null,
      phone: null,
      updatedAt: new Date(),
    };

    mockProfileRepository.findOne.mockResolvedValue(mockProfile);
    mockUserRepository.findOne.mockResolvedValue(mockUser);

    const res = await authService.updateProfile('user-uuid', {
      fullName: 'New Name',
      gender: UserGender.FEMALE,
      phone: '0987654321',
    });

    expect(mockProfile.fullName).toBe('New Name');
    expect(mockProfile.gender).toBe(UserGender.FEMALE);
    expect(mockProfile.phone).toBe('0987654321');
    expect(mockProfileRepository.save).toHaveBeenCalledWith(mockProfile);
    expect(res.user ? res.user.fullName : res.fullName).toBe('New Name');
  });

  it('đổi mật khẩu cập nhật USER_SECURITY và đặt lại failedLoginCount', async () => {
    const mockSecurity = {
      userId: 'user-uuid',
      passwordHash: 'hashed_old',
      failedLoginCount: 2,
      lockedUntil: null,
      passwordChangedAt: null,
    };

    mockUserRepository.findOne.mockResolvedValue({ id: 'user-uuid', status: UserStatus.ACTIVE });
    mockSecurityRepository.findOne.mockResolvedValue(mockSecurity);
    mockPasswordService.comparePassword.mockResolvedValue(true);
    mockPasswordService.hashPassword.mockResolvedValue('hashed_new');

    const result = await authService.changePassword('user-uuid', {
      currentPassword: 'old_password',
      newPassword: 'new_password123',
    });

    expect(result.success).toBe(true);
    expect(mockSecurity.passwordHash).toBe('hashed_new');
    expect(mockSecurity.failedLoginCount).toBe(0);
    expect(mockSecurity.passwordChangedAt).toBeInstanceOf(Date);
    expect(mockSecurityRepository.save).toHaveBeenCalledWith(mockSecurity);
    expect(mockTokenService.revokeAllUserTokens).toHaveBeenCalledWith(expect.objectContaining({userId:'user-uuid'}), expect.objectContaining({revokedAt: expect.any(Date)}));
    expect(mockVerificationTokenRepository.update).toHaveBeenCalledWith(expect.objectContaining({userId:'user-uuid',type:'PASSWORD_RESET'}),{usedAt:expect.any(Date)});
  });
});

describe('logout presence ordering',()=>{
 it('turns off only the owner of the session revoked by logout; an unknown token cannot switch off another actor',async()=>{
  const steps:string[]=[];const token={revokeRefreshToken:vi.fn(async()=>{steps.push('revoke');return 'owner'})};
  const online={stopOwner:vi.fn(async(id:string)=>{steps.push('offline:'+id)})};
  const auth=new AuthService({} as any,{} as any,{} as any,{} as any,{} as any,token as any,online as any);
  await auth.logout('test-only-refresh');expect(steps).toEqual(['revoke','offline:owner']);
  token.revokeRefreshToken.mockResolvedValueOnce(null as any);await auth.logout('invalid-test-only');expect(online.stopOwner).toHaveBeenCalledTimes(1);
 });
});

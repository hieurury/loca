import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AuthService } from './auth.service.js';
import { UserRole, UserStatus, UserGender } from './enums/auth.enums.js';

describe('AuthService (Unit Tests)', () => {
  let authService: AuthService;
  let mockUserRepository: any;
  let mockSecurityRepository: any;
  let mockProfileRepository: any;
  let mockVerificationTokenRepository: any;
  let mockPasswordService: any;
  let mockTokenService: any;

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

    authService = new AuthService(
      mockUserRepository,
      mockSecurityRepository,
      mockProfileRepository,
      mockVerificationTokenRepository,
      mockPasswordService,
      mockTokenService,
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
    mockUserRepository.query.mockResolvedValue([{ id: 'service', backgroundUrl: '/uploads/cover.webp', isActive: false, status: 'OFFLINE' }]);
    const result = await authService.getProfile('owner');
    const [sql, params] = mockUserRepository.query.mock.calls[0];
    expect(sql).toContain('COALESCE(pub.avatar_url, s.avatar_url)');
    expect(sql).toContain('COALESCE(pub.background_url, s.background_url)');
    expect(sql).toContain('LEFT JOIN service_profiles pub ON pub.id = s.published_profile_id');
    expect(sql).toContain('s.is_active AS "isActive"');
    expect(sql).toContain('sp.status AS status');
    expect(sql).toContain('LEFT JOIN service_presence sp ON sp.service_id = s.id');
    expect(params).toEqual(['owner']);
    expect(result.services[0]).toMatchObject({ backgroundUrl: '/uploads/cover.webp', isActive: false, status: 'OFFLINE' });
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
    ).rejects.toThrow('Mật khẩu không chính xác');

    expect(mockSecurity.failedLoginCount).toBe(1);
    expect(mockSecurityRepository.save).toHaveBeenCalledWith(mockSecurity);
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
  });
});

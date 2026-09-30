import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AuthService } from './auth.service.js';
import { UserRole, UserStatus } from './enums/auth.enums.js';

describe('AuthService (Unit Tests)', () => {
  let authService: AuthService;
  let mockUserRepository: any;
  let mockVerificationTokenRepository: any;
  let mockPasswordService: any;
  let mockTokenService: any;

  beforeEach(() => {
    mockUserRepository = {
      findOne: vi.fn(),
      create: vi.fn((data) => ({ id: 'mock-uuid', ...data })),
      save: vi.fn((user) => Promise.resolve(user)),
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
      mockVerificationTokenRepository,
      mockPasswordService,
      mockTokenService,
    );
  });

  it('đăng ký thành công người dùng mới khi email chưa tồn tại', async () => {
    mockUserRepository.findOne.mockResolvedValue(null);

    const result = await authService.register({
      email: 'test@loca.vn',
      password: 'password123',
      fullName: 'Test User',
    });

    expect(result.user.email).toBe('test@loca.vn');
    expect(result.user.role).toBe(UserRole.CUSTOMER);
    expect(result.user.passwordHash).toBeUndefined();
    expect(mockPasswordService.hashPassword).toHaveBeenCalledWith('password123');
    expect(mockUserRepository.save).toHaveBeenCalled();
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
      passwordHash: 'hashed_password_mock',
      fullName: 'Valid User',
      status: UserStatus.ACTIVE,
      failedLoginCount: 0,
    };
    mockUserRepository.findOne.mockResolvedValue(mockUser);
    mockPasswordService.comparePassword.mockResolvedValue(true);

    const result = await authService.login({
      identifier: 'user@loca.vn',
      password: 'password123',
    });

    expect(result.accessToken).toBe('mock-jwt-access');
    expect(result.refreshToken).toBe('mock-refresh-token');
    expect(result.user.email).toBe('user@loca.vn');
    expect(result.user.passwordHash).toBeUndefined();
  });

  it('tăng failedLoginCount khi nhập sai mật khẩu', async () => {
    const mockUser = {
      id: 'user-uuid',
      email: 'user@loca.vn',
      passwordHash: 'hashed_password_mock',
      status: UserStatus.ACTIVE,
      failedLoginCount: 0,
    };
    mockUserRepository.findOne.mockResolvedValue(mockUser);
    mockPasswordService.comparePassword.mockResolvedValue(false);

    await expect(
      authService.login({
        identifier: 'user@loca.vn',
        password: 'wrong_password',
      }),
    ).rejects.toThrow('Mật khẩu không chính xác');

    expect(mockUser.failedLoginCount).toBe(1);
    expect(mockUserRepository.save).toHaveBeenCalledWith(mockUser);
  });
});

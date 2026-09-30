import { Injectable, UnauthorizedException, Inject } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull, MoreThan } from 'typeorm';
import crypto from 'crypto';
import { RefreshTokenEntity } from './entities/refresh-token.entity.js';
import { UserEntity } from './entities/user.entity.js';

export interface JwtPayload {
  sub: string;
  email: string | null;
  phone: string | null;
  role: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number; // in seconds (e.g. 900 for 15m)
}

@Injectable()
export class TokenService {
  constructor(
    @Inject(JwtService)
    private readonly jwtService: JwtService,
    @InjectRepository(RefreshTokenEntity)
    private readonly refreshTokenRepository: Repository<RefreshTokenEntity>,
  ) {}

  /**
   * Tính toán SHA-256 hash của một token hoặc code để lưu an toàn vào DB
   */
  hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  /**
   * Sinh chuỗi ngẫu nhiên cryptographically secure cho Refresh Token
   */
  generateRandomToken(bytes = 48): string {
    return crypto.randomBytes(bytes).toString('hex');
  }

  /**
   * Sinh mã OTP 6 số cho xác thực email / đổi mật khẩu
   */
  generateNumericCode(length = 6): string {
    const min = Math.pow(10, length - 1);
    const max = Math.pow(10, length) - 1;
    return Math.floor(min + Math.random() * (max - min + 1)).toString();
  }

  /**
   * Ký JWT Access Token ngắn hạn
   */
  generateAccessToken(user: UserEntity): string {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      phone: user.phone,
      role: user.role,
    };

    return this.jwtService.sign(payload);
  }

  /**
   * Tạo cặp Access Token và Refresh Token, lưu Refresh Token vào DB
   */
  async createTokenPair(user: UserEntity, deviceInfo?: string): Promise<TokenPair> {
    const accessToken = this.generateAccessToken(user);
    const rawRefreshToken = this.generateRandomToken();
    const tokenHash = this.hashToken(rawRefreshToken);

    const refreshDays = Number(process.env.JWT_REFRESH_EXPIRATION_DAYS) || 7;
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + refreshDays);

    const tokenRecord = this.refreshTokenRepository.create({
      userId: user.id,
      tokenHash,
      deviceInfo: deviceInfo ?? null,
      expiresAt,
    });
    await this.refreshTokenRepository.save(tokenRecord);

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresIn: 15 * 60, // 15 phút (900s)
    };
  }

  /**
   * Thực hiện Token Rotation: Thu hồi Refresh Token cũ và cấp phát cặp token mới
   */
  async rotateRefreshToken(rawRefreshToken: string, deviceInfo?: string): Promise<{ tokenPair: TokenPair; user: UserEntity }> {
    const tokenHash = this.hashToken(rawRefreshToken);

    const existingToken = await this.refreshTokenRepository.findOne({
      where: {
        tokenHash,
        revokedAt: IsNull(),
        expiresAt: MoreThan(new Date()),
      },
      relations: {
        user: true,
      },
    });

    if (!existingToken || !existingToken.user) {
      throw new UnauthorizedException('Refresh token không hợp lệ hoặc đã hết hạn');
    }

    // Thu hồi token cũ ngay lập tức (Token Rotation)
    existingToken.revokedAt = new Date();
    await this.refreshTokenRepository.save(existingToken);

    // Cấp phát cặp token mới
    const tokenPair = await this.createTokenPair(existingToken.user, deviceInfo || existingToken.deviceInfo || undefined);

    return {
      tokenPair,
      user: existingToken.user,
    };
  }

  /**
   * Thu hồi một Refresh Token (Logout)
   */
  async revokeRefreshToken(rawRefreshToken: string): Promise<void> {
    const tokenHash = this.hashToken(rawRefreshToken);
    await this.refreshTokenRepository.update(
      { tokenHash, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  /**
   * Thu hồi toàn bộ Refresh Tokens của một người dùng (khi đổi mật khẩu hoặc bị khóa)
   */
  async revokeAllUserTokens(userId: string): Promise<void> {
    await this.refreshTokenRepository.update(
      { userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }
}

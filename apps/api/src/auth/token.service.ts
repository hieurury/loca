import { Injectable, UnauthorizedException, Inject } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { emitSessionRevoked, emitUserSessionsRevoked } from './session-events.js';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull, MoreThan, Not, type EntityManager } from 'typeorm';
import crypto from 'crypto';
import { RefreshTokenEntity } from './entities/refresh-token.entity.js';
import { UserEntity } from './entities/user.entity.js';
import { UserSecurityEntity } from './entities/user-security.entity.js';
import { UserStatus } from './enums/auth.enums.js';

export interface JwtPayload {
  sub: string;
  email: string | null;
  role: string;
  credentialVersion?: string | null;
  sid?: string;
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
    return crypto.randomInt(min, max + 1).toString();
  }

  /**
   * Ký JWT Access Token ngắn hạn
   */
  private generateAccessToken(user: UserEntity, credentialVersion: string | null, sessionId: string): string {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      credentialVersion,
      sid: sessionId,
    };

    return this.jwtService.sign(payload);
  }

  /**
   * Tạo cặp Access Token và Refresh Token, lưu Refresh Token vào DB
   */
  async createTokenPair(user: UserEntity, deviceInfo?: string, repository?: Repository<RefreshTokenEntity>, expectedPasswordHash?: string): Promise<TokenPair> {
    if (!repository) {
      return this.refreshTokenRepository.manager.transaction(async manager => {
        const current = await manager.getRepository(UserEntity).findOne({
          where: { id: user.id }, lock: { mode: 'pessimistic_write' },
        });
        if (!current || current.deletedAt || current.status !== UserStatus.ACTIVE) {
          throw new UnauthorizedException('Tài khoản không đủ điều kiện đăng nhập');
        }
        return this.createTokenPair(current, deviceInfo, manager.getRepository(RefreshTokenEntity), expectedPasswordHash);
      });
    }
    const security = await repository.manager.getRepository(UserSecurityEntity).findOne({ where: { userId: user.id } });
    if (!security || (expectedPasswordHash !== undefined && security.passwordHash !== expectedPasswordHash)) {
      throw new UnauthorizedException('Thông tin đăng nhập đã thay đổi. Vui lòng đăng nhập lại');
    }
    await repository.update({ userId: user.id, revokedAt: IsNull() }, { revokedAt: new Date() });
    await this.clearPushDevices(repository.manager, user.id);
    const pair = await this.saveSession(user, security, repository, repository.create({
      userId: user.id, deviceInfo: deviceInfo ?? null,
    }));
    const newSessionId = typeof this.jwtService.decode === 'function'
      ? (this.jwtService.decode(pair.accessToken) as any)?.sid
      : undefined;
    emitUserSessionsRevoked(user.id, typeof newSessionId === 'string' ? newSessionId : undefined);
    return pair;
  }

  private async saveSession(user: UserEntity, security: UserSecurityEntity, repository: Repository<RefreshTokenEntity>, session: RefreshTokenEntity): Promise<TokenPair> {
    const rawRefreshToken = this.generateRandomToken();
    const tokenHash = this.hashToken(rawRefreshToken);

    const refreshDays = Number(process.env.JWT_REFRESH_EXPIRATION_DAYS) || 7;
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + refreshDays);

    session.tokenHash = tokenHash;
    session.expiresAt = expiresAt;
    const saved = await repository.save(session);

    return {
      accessToken: this.generateAccessToken(user, security.passwordChangedAt?.toISOString() ?? null, saved.id),
      refreshToken: rawRefreshToken,
      expiresIn: 15 * 60, // 15 phút (900s)
    };
  }

  /**
   * Thực hiện Token Rotation: Thu hồi Refresh Token cũ và cấp phát cặp token mới
   */
  async rotateRefreshToken(rawRefreshToken: string, deviceInfo?: string): Promise<{ tokenPair: TokenPair; user: UserEntity }> {
    const tokenHash = this.hashToken(rawRefreshToken);

    return this.refreshTokenRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(RefreshTokenEntity);
      // All credential mutations lock user first, then token/security rows.
      const candidate = await repository.findOne({ where: { tokenHash } });
      if (!candidate) throw new UnauthorizedException('Refresh token không hợp lệ hoặc đã hết hạn');
      const user = await manager.getRepository(UserEntity).findOne({
        where: { id: candidate.userId }, lock: { mode: 'pessimistic_write' },
      });
      if (!user || user.deletedAt || user.status !== UserStatus.ACTIVE) {
        throw new UnauthorizedException('Tài khoản không đủ điều kiện đăng nhập');
      }
      const existingToken = await repository.findOne({
        where: { tokenHash, revokedAt: IsNull(), expiresAt: MoreThan(new Date()) },
        lock: { mode: 'pessimistic_write' },
      });
      if (!existingToken) throw new UnauthorizedException('Refresh token không hợp lệ hoặc đã hết hạn');
      const security = await manager.getRepository(UserSecurityEntity).findOne({ where: { userId: user.id } });
      if (!security) throw new UnauthorizedException('Phiên đăng nhập không còn hiệu lực');
      // On the first upgrade, a legacy session can claim the account once.
      const retired = await repository.update(
        { userId: user.id, id: Not(existingToken.id), revokedAt: IsNull() }, { revokedAt: new Date() },
      );
      if (retired.affected) {
        await this.clearPushDevices(manager, user.id);
        emitUserSessionsRevoked(user.id, existingToken.id);
      }
      existingToken.deviceInfo = deviceInfo || existingToken.deviceInfo;
      const tokenPair = await this.saveSession(user, security, repository, existingToken);
      return { tokenPair, user };
    });
  }

  async revokeRefreshToken(rawRefreshToken: string): Promise<string | null> {
    const tokenHash = this.hashToken(rawRefreshToken);
    return this.refreshTokenRepository.manager.transaction(async manager => {
      const repository = manager.getRepository(RefreshTokenEntity);
      const candidate = await repository.findOne({ where: { tokenHash } });
      if (!candidate) return null;
      await manager.getRepository(UserEntity).findOne({ where: { id: candidate.userId }, lock: { mode: 'pessimistic_write' } });
      const result = await repository.update({ tokenHash, revokedAt: IsNull(), expiresAt: MoreThan(new Date()) }, { revokedAt: new Date() });
      if (!result.affected) return null;
      await this.clearPushDevices(manager, candidate.userId);
      emitSessionRevoked(candidate.id);
      return candidate.userId;
    });
  }

  private async clearPushDevices(manager: EntityManager, actor: string) {
    const [schema] = await manager.query("SELECT to_regclass('booking.push_devices') IS NOT NULL AS ready");
    if (schema?.ready) await manager.query('DELETE FROM booking.push_devices WHERE user_id=$1', [actor]);
  }

  /**
   * Thu hồi toàn bộ Refresh Tokens của một người dùng (khi đổi mật khẩu hoặc bị khóa)
   */
  async revokeAllUserTokens(userId: string): Promise<void> {
    await this.refreshTokenRepository.update(
      { userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    if (typeof (this.refreshTokenRepository.manager as any)?.query === 'function') {
      await this.clearPushDevices(this.refreshTokenRepository.manager, userId).catch(() => {});
    }
    emitUserSessionsRevoked(userId);
  }
}

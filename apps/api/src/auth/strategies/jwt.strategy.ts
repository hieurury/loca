import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, MoreThan, Repository } from 'typeorm';
import { UserEntity } from '../entities/user.entity.js';
import { RefreshTokenEntity } from '../entities/refresh-token.entity.js';
import { UserSecurityEntity } from '../entities/user-security.entity.js';
import { UserStatus } from '../enums/auth.enums.js';
import type { JwtPayload } from '../token.service.js';

export type AuthenticatedUser = UserEntity & { sessionId: string };

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(UserSecurityEntity)
    private readonly securityRepository: Repository<UserSecurityEntity>,
    @InjectRepository(RefreshTokenEntity)
    private readonly sessions: Repository<RefreshTokenEntity>,
  ) {
    const secret = process.env.JWT_ACCESS_SECRET;
    if (!secret || secret.trim() === '') {
      throw new Error(
        "Cau hinh server bi thieu: bien moi truong 'JWT_ACCESS_SECRET' chua duoc thiet lap. Vui long kiem tra file .env.",
      );
    }
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret.trim(),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    if (!payload.sid) throw new UnauthorizedException('Phiên đăng nhập không còn hiệu lực');
    const user = await this.userRepository.findOne({
      where: { id: payload.sub },
    });

    if (!user || user.deletedAt) {
      throw new UnauthorizedException('Người dùng không tồn tại hoặc tài khoản đã bị vô hiệu hóa');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Tài khoản không đủ điều kiện đăng nhập');
    }

    const security = await this.securityRepository.findOne({ where: { userId: user.id } });
    const currentVersion = security?.passwordChangedAt?.toISOString() ?? null;
    if (!security || (payload.credentialVersion ?? null) !== currentVersion) {
      throw new UnauthorizedException('Thông tin đăng nhập đã thay đổi. Vui lòng đăng nhập lại');
    }
    const active = await this.sessions.existsBy({ id: payload.sid, userId: user.id, revokedAt: IsNull(), expiresAt: MoreThan(new Date()) });
    if (!active) throw new UnauthorizedException('Phiên đăng nhập không còn hiệu lực');
    return Object.assign(user, { sessionId: payload.sid });
  }
}

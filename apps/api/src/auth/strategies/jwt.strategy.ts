import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserEntity } from '../entities/user.entity.js';
import { UserSecurityEntity } from '../entities/user-security.entity.js';
import { UserStatus } from '../enums/auth.enums.js';
import type { JwtPayload } from '../token.service.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(UserSecurityEntity)
    private readonly securityRepository: Repository<UserSecurityEntity>,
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

  async validate(payload: JwtPayload): Promise<UserEntity> {
    const user = await this.userRepository.findOne({
      where: { id: payload.sub },
    });

    if (!user || user.deletedAt) {
      throw new UnauthorizedException('Người dùng không tồn tại hoặc tài khoản đã bị vô hiệu hóa');
    }

    if (user.status === UserStatus.LOCKED) {
      // Kiểm tra thêm trong user_security xem có còn trong thời gian khóa không
      const security = await this.securityRepository.findOne({ where: { userId: user.id } });
      if (security?.lockedUntil && security.lockedUntil > new Date()) {
        throw new UnauthorizedException('Tài khoản đang bị tạm khóa');
      }
    }

    return user;
  }
}

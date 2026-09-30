import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { UserEntity } from './entities/user.entity.js';
import { RefreshTokenEntity } from './entities/refresh-token.entity.js';
import { VerificationTokenEntity } from './entities/verification-token.entity.js';
import { AdminAuditLogEntity } from './entities/admin-audit-log.entity.js';
import { AuthService } from './auth.service.js';
import { TokenService } from './token.service.js';
import { PasswordService } from './password.service.js';
import { AuthController } from './auth.controller.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';
import { RolesGuard } from './guards/roles.guard.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserEntity,
      RefreshTokenEntity,
      VerificationTokenEntity,
      AdminAuditLogEntity,
    ]),
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      useFactory: () => {
        return {
          secret: process.env.JWT_ACCESS_SECRET || 'loca_super_secret_access_jwt_key_2026_!@#$',
          signOptions: {
            expiresIn: (process.env.JWT_ACCESS_EXPIRATION || '15m') as any,
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    TokenService,
    PasswordService,
    JwtStrategy,
    RolesGuard,
  ],
  exports: [AuthService, TokenService, PassportModule, JwtModule],
})
export class AuthModule {}

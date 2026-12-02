import { CredentialMailService } from './credential-mail.service.js';
import { CredentialRateGuard } from './credential-rate.guard.js';
import {TrackingModule} from '../tracking/tracking.module.js';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';

// Auth domain entities
import { UserEntity } from './entities/user.entity.js';
import { UserSecurityEntity } from './entities/user-security.entity.js';
import { UserProfileEntity } from './entities/user-profile.entity.js';
import { RefreshTokenEntity } from './entities/refresh-token.entity.js';
import { VerificationTokenEntity } from './entities/verification-token.entity.js';
import { AdminAuditLogEntity } from './entities/admin-audit-log.entity.js';

import { AuthService } from './auth.service.js';
import { TokenService } from './token.service.js';
import { PasswordService } from './password.service.js';
import { AuthController } from './auth.controller.js';
import { AccountLocationService } from './account-location.service.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';
import { RolesGuard } from './guards/roles.guard.js';

@Module({
  imports: [TrackingModule,
    TypeOrmModule.forFeature([
      UserEntity,
      UserSecurityEntity,
      UserProfileEntity,
      RefreshTokenEntity,
      VerificationTokenEntity,
      AdminAuditLogEntity,
    ]),
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      useFactory: () => {
        const secret = process.env.JWT_ACCESS_SECRET;
        if (!secret || secret.trim() === '') {
          throw new Error(
            "Cau hinh server bi thieu: bien moi truong 'JWT_ACCESS_SECRET' chua duoc thiet lap. Vui long kiem tra file .env.",
          );
        }
        return {
          secret: secret.trim(),
          signOptions: {
            expiresIn: (process.env.JWT_ACCESS_EXPIRATION || '15m') as any,
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    CredentialRateGuard,
    CredentialMailService,
    AuthService,
    AccountLocationService,
    TokenService,
    PasswordService,
    JwtStrategy,
    RolesGuard,
  ],
  exports: [AuthService, AccountLocationService, TokenService, PassportModule, JwtModule, JwtStrategy],
})
export class AuthModule { }

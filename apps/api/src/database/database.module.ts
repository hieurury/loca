import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

// Auth domain entities
import { UserEntity } from '../auth/entities/user.entity.js';
import { UserSecurityEntity } from '../auth/entities/user-security.entity.js';
import { UserProfileEntity } from '../auth/entities/user-profile.entity.js';
import { RefreshTokenEntity } from '../auth/entities/refresh-token.entity.js';
import { VerificationTokenEntity } from '../auth/entities/verification-token.entity.js';
import { AdminAuditLogEntity } from '../auth/entities/admin-audit-log.entity.js';

// Services domain entities
import { ServiceCategoryEntity } from '../services/entities/service-category.entity.js';
import { ServiceTypeEntity } from '../services/entities/service-type.entity.js';
import { ConfigModuleEntity } from '../services/entities/config-module.entity.js';
import { ServiceTypeModuleEntity } from '../services/entities/service-type-module.entity.js';
import { ServiceEntity } from '../services/entities/service.entity.js';
import { ServicePresenceEntity } from '../services/entities/service-presence.entity.js';
import { ServiceRevisionEntity } from '../services/entities/service-revision.entity.js';
import { ServiceProfileEntity } from '../services/entities/service-profile.entity.js';
import { ServiceModerationEventEntity } from '../services/entities/service-moderation-event.entity.js';

// Service Requests domain entities
import {
  ServiceModuleConfigEntity,
  CustomerDemandEntity,
  ServiceRequestEntity,
  ServiceTripSessionEntity,
  ServiceCancellationEntity,
  UserPenaltyEntity,
} from '../service-requests/entities/index.js';

/**
 * Lay bien moi truong bat buoc.
 * Khong co fallback cho cac bien sensitive (password, host trong production).
 * Dev: cac bien nay duoc thiet lap trong file .env.
 */
function requireDbEnv(key: string, devDefault?: string): string {
  const value = process.env[key];
  if (!value || value.trim() === '') {
    if (devDefault !== undefined && process.env.NODE_ENV !== 'production') {
      return devDefault;
    }
    throw new Error(
      `Cau hinh CSDL bi thieu: bien moi truong '${key}' chua duoc thiet lap. Vui long kiem tra file .env.`,
    );
  }
  return value.trim();
}

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => {
        const host = requireDbEnv('DATABASE_HOST', 'localhost');
        const port = Number(process.env.DATABASE_PORT) || 5432;
        const username = requireDbEnv('DATABASE_USER', 'loca_user');
        // DATABASE_PASSWORD khong co devDefault: bat buoc phai thiet lap trong .env
        const password = requireDbEnv('DATABASE_PASSWORD');
        const database = requireDbEnv('DATABASE_NAME', 'loca_db');

        return {
          type: 'postgres',
          host,
          port,
          username,
          password,
          database,
          entities: [
            // Auth domain
            UserEntity,
            UserSecurityEntity,
            UserProfileEntity,
            RefreshTokenEntity,
            VerificationTokenEntity,
            AdminAuditLogEntity,
            // Services domain
            ServiceCategoryEntity,
            ServiceTypeEntity,
            ConfigModuleEntity,
            ServiceTypeModuleEntity,
            ServiceEntity,
            ServicePresenceEntity,
            ServiceRevisionEntity,
            ServiceProfileEntity,
            ServiceModerationEventEntity,
            // Service Requests domain
            ServiceModuleConfigEntity,
            CustomerDemandEntity,
            ServiceRequestEntity,
            ServiceTripSessionEntity,
            ServiceCancellationEntity,
            UserPenaltyEntity,
          ],
          synchronize: false, // Tuyet doi khong tu dong thay doi schema CSDL da dinh nghia
          logging: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : false,
        };
      },
    }),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule { }

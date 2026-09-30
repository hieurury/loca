import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserEntity } from '../auth/entities/user.entity.js';
import { RefreshTokenEntity } from '../auth/entities/refresh-token.entity.js';
import { VerificationTokenEntity } from '../auth/entities/verification-token.entity.js';
import { AdminAuditLogEntity } from '../auth/entities/admin-audit-log.entity.js';
import { ServiceEntity } from '../services/entities/service.entity.js';
import { ServiceRevisionEntity } from '../services/entities/service-revision.entity.js';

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
            UserEntity,
            RefreshTokenEntity,
            VerificationTokenEntity,
            AdminAuditLogEntity,
            ServiceEntity,
            ServiceRevisionEntity,
          ],
          synchronize: false, // Tuyet doi khong tu dong thay doi schema CSDL da dinh nghia
          logging: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : false,
        };
      },
    }),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}

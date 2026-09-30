import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserEntity } from '../auth/entities/user.entity.js';
import { RefreshTokenEntity } from '../auth/entities/refresh-token.entity.js';
import { VerificationTokenEntity } from '../auth/entities/verification-token.entity.js';
import { AdminAuditLogEntity } from '../auth/entities/admin-audit-log.entity.js';
import { ServiceEntity } from '../services/entities/service.entity.js';
import { ServiceRevisionEntity } from '../services/entities/service-revision.entity.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      useFactory: () => {
        const host = process.env.DATABASE_HOST || 'localhost';
        const port = Number(process.env.DATABASE_PORT) || 5432;
        const username = process.env.DATABASE_USER || 'loca_user';
        const password = process.env.DATABASE_PASSWORD || '0772';
        const database = process.env.DATABASE_NAME || 'loca_db';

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
          synchronize: false, // Tuyệt đối không tự động thay đổi schema CSDL đã định nghĩa
          logging: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : false,
        };
      },
    }),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}

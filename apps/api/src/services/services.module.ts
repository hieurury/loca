import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ServiceEntity } from './entities/service.entity.js';
import { ServiceRevisionEntity } from './entities/service-revision.entity.js';
import { AdminAuditLogEntity } from '../auth/entities/admin-audit-log.entity.js';
import { ServicesService } from './services.service.js';
import { ServicesController } from './services.controller.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ServiceEntity,
      ServiceRevisionEntity,
      AdminAuditLogEntity,
    ]),
    AuthModule, // Import AuthModule để dùng JwtAuthGuard, RolesGuard, CurrentUser
  ],
  controllers: [ServicesController],
  providers: [ServicesService],
  exports: [ServicesService],
})
export class ServicesModule {}

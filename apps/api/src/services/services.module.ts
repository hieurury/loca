import { MapModule } from '../map/map.module.js';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

// Services domain entities
import { ServiceCategoryEntity } from './entities/service-category.entity.js';
import { ServiceTypeEntity } from './entities/service-type.entity.js';
import { ConfigModuleEntity } from './entities/config-module.entity.js';
import { ServiceTypeModuleEntity } from './entities/service-type-module.entity.js';
import { ServiceEntity } from './entities/service.entity.js';
import { ServicePresenceEntity } from './entities/service-presence.entity.js';
import { ServiceRevisionEntity } from './entities/service-revision.entity.js';
import { ServiceProfileEntity } from './entities/service-profile.entity.js';
import { ServiceModerationEventEntity } from './entities/service-moderation-event.entity.js';

import { AdminAuditLogEntity } from '../auth/entities/admin-audit-log.entity.js';
import { ServicesService } from './services.service.js';
import { ServicesController } from './services.controller.js';
import { AuthModule } from '../auth/auth.module.js';
import { TrackingModule } from '../tracking/tracking.module.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ServiceCategoryEntity,
      ServiceTypeEntity,
      ConfigModuleEntity,
      ServiceTypeModuleEntity,
      ServiceEntity,
      ServicePresenceEntity,
      ServiceRevisionEntity,
      ServiceProfileEntity,
      ServiceModerationEventEntity,
      AdminAuditLogEntity,
    ]),
    AuthModule, // Import AuthModule để dùng JwtAuthGuard, RolesGuard, CurrentUser
    TrackingModule,
    MapModule,
  ],
  controllers: [ServicesController],
  providers: [ServicesService],
  exports: [ServicesService],
})
export class ServicesModule {}

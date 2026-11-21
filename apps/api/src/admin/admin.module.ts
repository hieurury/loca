import { ServiceRequestsModule } from '../service-requests/service-requests.module.js';
import { MapModule } from '../map/map.module.js';
import { AdminSimulationController } from './admin-simulation.controller.js';
import { AdminSimulationService } from './admin-simulation.service.js';
import { TrackingModule } from '../tracking/tracking.module.js';
import { AdminAnalyticsService } from './admin-analytics.service.js';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserEntity } from '../auth/entities/user.entity.js';
import { UserProfileEntity } from '../auth/entities/user-profile.entity.js';
import { UserSecurityEntity } from '../auth/entities/user-security.entity.js';
import { ServiceEntity } from '../services/entities/service.entity.js';
import { ServiceRevisionEntity } from '../services/entities/service-revision.entity.js';
import { ServiceCategoryEntity } from '../services/entities/service-category.entity.js';
import { ServiceTypeEntity } from '../services/entities/service-type.entity.js';
import { ConfigModuleEntity } from '../services/entities/config-module.entity.js';
import { AdminAuditLogEntity } from '../auth/entities/admin-audit-log.entity.js';
import { AuthModule } from '../auth/auth.module.js';
import { ServicesModule } from '../services/services.module.js';
import { AdminService } from './admin.service.js';
import { AdminController } from './admin.controller.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserEntity,
      UserProfileEntity,
      UserSecurityEntity,
      ServiceEntity,
      ServiceRevisionEntity,
      ServiceCategoryEntity,
      ServiceTypeEntity,
      ConfigModuleEntity,
      AdminAuditLogEntity,
    ]),
    AuthModule,
    MapModule,
    ServiceRequestsModule,
    TrackingModule,
    ServicesModule,
  ],
  controllers: [AdminController, AdminSimulationController],
  providers: [AdminSimulationService, AdminService, AdminAnalyticsService],
  exports: [AdminService],
})
export class AdminModule {}

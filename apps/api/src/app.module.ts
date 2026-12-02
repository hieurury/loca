import { FeedbackModule } from './feedback/feedback.module.js';
import { TourismModule } from './tourism/tourism.module.js';
import { ToursModule } from './tours/tours.module.js';
import { ConnectionsModule } from './connections/connections.module.js';
import { AiModule } from './ai/ai.module.js';
import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module.js';
import { AuthModule } from './auth/auth.module.js';
import { HealthModule } from './health/health.module.js';
import { MapModule } from './map/map.module.js';
import { ServicesModule } from './services/services.module.js';
import { AdminModule } from './admin/admin.module.js';
import { UploadModule } from './upload/upload.module.js';
import { TrackingModule } from './tracking/tracking.module.js';
import { ServiceRequestsModule } from './service-requests/service-requests.module.js';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    HealthModule,
    MapModule,
    ServicesModule,
    AdminModule,
    UploadModule,
    TrackingModule,
    ServiceRequestsModule,
    ConnectionsModule,
    TourismModule,
    ToursModule,
    FeedbackModule,
    AiModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}

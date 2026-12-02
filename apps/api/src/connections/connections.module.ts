import {ConnectionUpdatesGateway} from './connection-updates.gateway.js';
import {TrackingModule} from '../tracking/tracking.module.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ConnectionsController } from './connections.controller.js';
import { ConnectionsService } from './connections.service.js';
import { MobilePushModule } from '../service-requests/mobile-push.module.js';
@Module({
  imports: [AuthModule,TrackingModule,MobilePushModule],
  controllers: [ConnectionsController],
  providers: [ConnectionsService,ConnectionUpdatesGateway],
  exports: [ConnectionsService],
})
export class ConnectionsModule {}

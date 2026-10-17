import { Module } from '@nestjs/common';
import { RedisGeoService } from './redis-geo.service.js';
import { TrackingGateway } from './tracking.gateway.js';
import { WriteBehindService } from './write-behind.service.js';

@Module({
  imports: [],
  providers: [RedisGeoService, TrackingGateway, WriteBehindService],
  exports: [RedisGeoService, TrackingGateway],
})
export class TrackingModule {}

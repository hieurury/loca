import { SimulationState } from './simulation-state.js';
import {OnlinePresenceService} from './online-presence.service.js';
import { Module } from '@nestjs/common';
import { RedisGeoService } from './redis-geo.service.js';
import { TrackingGateway } from './tracking.gateway.js';
import { WriteBehindService } from './write-behind.service.js';

@Module({
  imports: [],
  providers: [SimulationState, RedisGeoService, OnlinePresenceService, TrackingGateway, WriteBehindService],
  exports: [SimulationState, RedisGeoService, TrackingGateway, OnlinePresenceService],
})
export class TrackingModule {}

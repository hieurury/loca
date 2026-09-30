import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module.js';
import { MapModule } from './map/map.module.js';

@Module({
  imports: [HealthModule, MapModule],
  controllers: [],
  providers: [],
})
export class AppModule { }

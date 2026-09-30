import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module.js';
import { AuthModule } from './auth/auth.module.js';
import { HealthModule } from './health/health.module.js';
import { MapModule } from './map/map.module.js';

@Module({
  imports: [DatabaseModule, AuthModule, HealthModule, MapModule],
  controllers: [],
  providers: [],
})
export class AppModule {}

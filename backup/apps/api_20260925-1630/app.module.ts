import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module.js';
import { AuthModule } from './auth/auth.module.js';
import { HealthModule } from './health/health.module.js';
import { MapModule } from './map/map.module.js';
import { ServicesModule } from './services/services.module.js';

@Module({
  imports: [DatabaseModule, AuthModule, HealthModule, MapModule, ServicesModule],
  controllers: [],
  providers: [],
})
export class AppModule {}

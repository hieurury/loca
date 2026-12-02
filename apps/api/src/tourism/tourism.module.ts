import { TourismPublicController } from './tourism.public.controller.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { TourismController } from './tourism.controller.js';
import { TourismService } from './tourism.service.js';
@Module({
  imports: [AuthModule],
  controllers: [TourismController, TourismPublicController],
  providers: [TourismService],
  exports: [TourismService],
})
export class TourismModule {}

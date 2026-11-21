import { Module } from '@nestjs/common';
import { BookingPushService } from './booking-push.service.js';

@Module({
  providers: [BookingPushService],
  exports: [BookingPushService],
})
export class MobilePushModule {}

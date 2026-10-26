import { AuthModule } from '../auth/auth.module.js';
import { BookingStore } from './persistence/booking-store.js';
import { BookingService } from './booking.service.js';
import { BookingController } from './booking.controller.js';
import { BookingGateway } from './booking.gateway.js';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  ServiceModuleConfigEntity,
  CustomerDemandEntity,
  ServiceRequestEntity,
  ServiceTripSessionEntity,
  ServiceCancellationEntity,
  UserPenaltyEntity,
} from './entities/index.js';

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([
      ServiceModuleConfigEntity,
      CustomerDemandEntity,
      ServiceRequestEntity,
      ServiceTripSessionEntity,
      ServiceCancellationEntity,
      UserPenaltyEntity,
    ]),
  ],
  controllers: [BookingController],
  providers: [BookingStore, BookingService, BookingGateway],
  exports: [TypeOrmModule],
})
export class ServiceRequestsModule { }

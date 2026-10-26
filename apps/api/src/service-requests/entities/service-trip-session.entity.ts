import { Entity, Column, PrimaryColumn, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, OneToOne, ManyToOne, JoinColumn, type Relation } from 'typeorm';
import { CustomerDemandStatus, TripSessionStatus, UserPenaltyType } from '../enums/service-request.enums.js';
import { ServiceRequestEntity } from './service-request.entity.js';

/** Compatibility mapping for existing schema; no new legacy public-demand workflow. */
@Entity('service_trip_sessions')
export class ServiceTripSessionEntity {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'request_id', type: 'uuid' }) requestId: string;
  @Column({ name: 'room_code', type: 'varchar', length: 100 }) roomCode: string;
  @Column({ name: 'status', type: 'enum', enum: TripSessionStatus, enumName: 'trip_session_status' }) status: TripSessionStatus;
  @Column({ name: 'driver_arrived_at', type: 'timestamptz', nullable: true }) driverArrivedAt: Date | null;
  @Column({ name: 'customer_confirmed_at', type: 'timestamptz', nullable: true }) customerConfirmedAt: Date | null;
  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true }) completedAt: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt: Date;
  @OneToOne(() => ServiceRequestEntity, request => request.tripSession, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'request_id' }) request: Relation<ServiceRequestEntity>;
}

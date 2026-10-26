import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToOne,
  OneToMany,
  JoinColumn,
  Index,
  type Relation,
} from 'typeorm';
import { UserEntity } from '../../auth/entities/user.entity.js';
import { ServiceEntity } from '../../services/entities/service.entity.js';
import { CustomerDemandEntity } from './customer-demand.entity.js';
import { ServiceTripSessionEntity } from './service-trip-session.entity.js';
import { ServiceCancellationEntity } from './service-cancellation.entity.js';
import {
  ServiceRequestDirection,
  ServiceRequestStatus,
} from '../enums/service-request.enums.js';

/**
 * Bảng SERVICE_REQUESTS
 * Giao dịch yêu cầu kết nối và trạng thái cuốc xe (30s countdown)
 */
@Entity('service_requests')
export class ServiceRequestEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    type: 'enum',
    enum: ServiceRequestDirection,
  })
  direction: ServiceRequestDirection;

  @Index('idx_service_requests_customer')
  @Column({ name: 'customer_id', type: 'uuid' })
  customerId: string;

  @Index('idx_service_requests_service')
  @Column({ name: 'service_id', type: 'uuid' })
  serviceId: string;

  @Index('idx_service_requests_provider')
  @Column({ name: 'provider_id', type: 'uuid' })
  providerId: string;

  @Column({ name: 'demand_id', type: 'uuid', nullable: true })
  demandId: string | null;

  @Column({
    name: 'pickup_location',
    type: 'geography',
    spatialFeatureType: 'Point',
    srid: 4326,
  })
  pickupLocation: string;

  @Column({ name: 'pickup_address', type: 'text' })
  pickupAddress: string;

  @Column({
    name: 'destination_location',
    type: 'geography',
    spatialFeatureType: 'Point',
    srid: 4326,
    nullable: true,
  })
  destinationLocation: string | null;

  @Column({ name: 'destination_address', type: 'text', nullable: true })
  destinationAddress: string | null;

  @Column({
    name: 'estimated_distance_m',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
  })
  estimatedDistanceM: number | null;

  @Column({ name: 'estimated_duration_s', type: 'int', nullable: true })
  estimatedDurationS: number | null;

  @Index('idx_service_requests_pending')
  @Column({
    type: 'enum',
    enum: ServiceRequestStatus,
    default: ServiceRequestStatus.PENDING_ACCEPTANCE,
  })
  status: ServiceRequestStatus;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  // Relations
  @ManyToOne(() => UserEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'customer_id' })
  customer: Relation<UserEntity>;

  @ManyToOne(() => ServiceEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'service_id' })
  service: Relation<ServiceEntity>;

  @ManyToOne(() => UserEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'provider_id' })
  provider: Relation<UserEntity>;

  @ManyToOne(() => CustomerDemandEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'demand_id' })
  demand: Relation<CustomerDemandEntity> | null;

  @OneToOne(() => ServiceTripSessionEntity, (session: ServiceTripSessionEntity) => session.request)
  tripSession: Relation<ServiceTripSessionEntity>;

  @OneToMany(() => ServiceCancellationEntity, (cancellation: ServiceCancellationEntity) => cancellation.request)
  cancellations: Relation<ServiceCancellationEntity>[];
}

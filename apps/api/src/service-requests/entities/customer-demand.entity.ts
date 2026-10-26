import { Entity, Column, PrimaryColumn, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, OneToOne, ManyToOne, JoinColumn, type Relation } from 'typeorm';
import { CustomerDemandStatus, TripSessionStatus, UserPenaltyType } from '../enums/service-request.enums.js';

/** Compatibility mapping for existing schema; no new legacy public-demand workflow. */
@Entity('customer_demands')
export class CustomerDemandEntity {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'customer_id', type: 'uuid' }) customerId: string;
  @Column({ name: 'module_code', type: 'varchar', length: 100 }) moduleCode: string;
  @Column({ name: 'pickup_location', type: 'geography', spatialFeatureType: 'Point', srid: 4326 }) pickupLocation: string;
  @Column({ name: 'pickup_address', type: 'text' }) pickupAddress: string;
  @Column({ name: 'destination_location', type: 'geography', spatialFeatureType: 'Point', srid: 4326, nullable: true }) destinationLocation: string | null;
  @Column({ name: 'destination_address', type: 'text', nullable: true }) destinationAddress: string | null;
  @Column({ name: 'note', type: 'varchar', length: 255, nullable: true }) note: string | null;
  @Column({ name: 'status', type: 'enum', enum: CustomerDemandStatus, enumName: 'customer_demand_status' }) status: CustomerDemandStatus;
  @Column({ name: 'expires_at', type: 'timestamptz' }) expiresAt: Date;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt: Date;
}

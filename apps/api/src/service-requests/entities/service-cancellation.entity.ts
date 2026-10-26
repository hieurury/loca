import { Entity, Column, PrimaryColumn, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, OneToOne, ManyToOne, JoinColumn, type Relation } from 'typeorm';
import { CustomerDemandStatus, TripSessionStatus, UserPenaltyType } from '../enums/service-request.enums.js';
import { ServiceRequestEntity } from './service-request.entity.js';

/** Compatibility mapping for existing schema; no new legacy public-demand workflow. */
@Entity('service_cancellations')
export class ServiceCancellationEntity {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'request_id', type: 'uuid' }) requestId: string;
  @Column({ name: 'cancelled_by', type: 'uuid' }) cancelledBy: string;
  @Column({ name: 'cancelled_role', type: 'varchar', length: 20 }) cancelledRole: string;
  @Column({ name: 'phase', type: 'varchar', length: 30 }) phase: string;
  @Column({ name: 'reason_code', type: 'varchar', length: 100 }) reasonCode: string;
  @Column({ name: 'reason_text', type: 'text', nullable: true }) reasonText: string | null;
  @Column({ name: 'is_penalty_applied', type: 'boolean' }) isPenaltyApplied: boolean;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
  @ManyToOne(() => ServiceRequestEntity, request => request.cancellations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'request_id' }) request: Relation<ServiceRequestEntity>;
}

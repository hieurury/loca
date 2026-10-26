import { Entity, Column, PrimaryColumn, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, OneToOne, ManyToOne, JoinColumn, type Relation } from 'typeorm';
import { CustomerDemandStatus, TripSessionStatus, UserPenaltyType } from '../enums/service-request.enums.js';

/** Compatibility mapping for existing schema; no new legacy public-demand workflow. */
@Entity('user_penalties')
export class UserPenaltyEntity {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'user_id', type: 'uuid' }) userId: string;
  @Column({ name: 'penalty_type', type: 'enum', enum: UserPenaltyType, enumName: 'user_penalty_type' }) penaltyType: UserPenaltyType;
  @Column({ name: 'reason', type: 'text' }) reason: string;
  @Column({ name: 'cancellation_id', type: 'uuid', nullable: true }) cancellationId: string | null;
  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true }) expiresAt: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
}

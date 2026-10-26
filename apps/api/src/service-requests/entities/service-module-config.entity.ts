import { Entity, Column, PrimaryColumn, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, OneToOne, ManyToOne, JoinColumn, type Relation } from 'typeorm';
import { CustomerDemandStatus, TripSessionStatus, UserPenaltyType } from '../enums/service-request.enums.js';

/** Compatibility mapping for existing schema; no new legacy public-demand workflow. */
@Entity('service_module_configs')
export class ServiceModuleConfigEntity {
  @PrimaryColumn({ name: 'service_id', type: 'uuid' }) serviceId: string;
  @PrimaryColumn({ name: 'module_code', type: 'varchar', length: 100 }) moduleCode: string;
  @Column({ name: 'is_enabled', type: 'boolean' }) isEnabled: boolean;
  @Column({ name: 'config_data', type: 'jsonb', nullable: true }) configData: Record<string, unknown> | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt: Date;
}

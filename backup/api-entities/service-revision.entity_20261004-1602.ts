import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  type Relation,
} from 'typeorm';
import { UserEntity } from '../../auth/entities/user.entity.js';
import { ServiceEntity } from './service.entity.js';
import { RevisionStatus, LocationType } from '../enums/services.enums.js';

@Entity('service_revisions')
export class ServiceRevisionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // FK → services.id
  @Index('idx_service_revisions_service_id')
  @Column({ name: 'service_id', type: 'uuid' })
  serviceId: string;

  @ManyToOne(() => ServiceEntity, (svc) => svc.revisions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'service_id' })
  service: Relation<ServiceEntity>;

  // Provider đã gửi đề xuất
  @Column({ name: 'submitted_by', type: 'uuid' })
  submittedBy: string;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'submitted_by' })
  submitter: Relation<UserEntity>;

  // --- Các trường nội dung đề xuất (mirror services) ---
  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'category_id', type: 'uuid' })
  categoryId: string;

  @Column({ name: 'avatar_url', type: 'text', nullable: true })
  avatarUrl: string | null;

  @Column({ name: 'cover_image_url', type: 'text', nullable: true })
  coverImageUrl: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  phone: string | null;

  @Column({ type: 'text', nullable: true })
  address: string | null;

  @Column({ type: 'text', nullable: true })
  location: string | null;

  @Column({
    name: 'location_type',
    type: 'enum',
    enum: LocationType,
    enumName: 'location_type',
    nullable: true,
  })
  locationType: LocationType | null;

  // --- Trạng thái revision ---
  @Column({
    type: 'enum',
    enum: RevisionStatus,
    enumName: 'revision_status',
    default: RevisionStatus.PENDING,
  })
  status: RevisionStatus;

  @Column({ name: 'rejection_reason', type: 'text', nullable: true })
  rejectionReason: string | null;

  // Admin đã review
  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewedBy: string | null;

  @ManyToOne(() => UserEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'reviewed_by' })
  reviewer: Relation<UserEntity> | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

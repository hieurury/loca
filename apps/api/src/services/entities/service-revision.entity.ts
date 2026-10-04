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
import { ServiceEntity } from './service.entity.js';
import { RevisionStatus } from '../enums/services.enums.js';

/**
 * Bảng SERVICE_REVISION — đề xuất chỉnh sửa nội dung dịch vụ.
 *
 * Khi dịch vụ đã được APPROVED, Provider muốn cập nhật thông tin phải gửi
 * một ServiceRevision. Admin review và approve/reject đề xuất đó.
 *
 * status:  PENDING | APPROVED | REJECTED | CANCELLED
 *
 * Quan hệ:
 *   N ServiceRevision → 1 Service
 *   reviewed_by là varchar (uuid ref) không tạo FK entity để tránh circular dependency
 *
 * Ràng buộc:
 *   Unique partial index: mỗi dịch vụ chỉ có 1 revision PENDING tại một thời điểm.
 */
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

  // --- Nội dung đề xuất (mirror các trường của services) ---
  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'avatar_url', type: 'text', nullable: true })
  avatarUrl: string | null;

  @Column({ name: 'background_url', type: 'text', nullable: true })
  backgroundUrl: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  website: string | null;

  @Column({ type: 'text', nullable: true })
  address: string | null;

  @Column({ name: 'base_location', type: 'text', nullable: true })
  baseLocation: string | null;

  // --- Trạng thái review ---
  @Column({
    type: 'enum',
    enum: RevisionStatus,
    enumName: 'revision_status',
    default: RevisionStatus.PENDING,
  })
  status: RevisionStatus;

  @Column({ name: 'rejection_reason', type: 'varchar', length: 1000, nullable: true })
  rejectionReason: string | null;

  // Admin đã review (uuid, không dùng TypeORM ManyToOne để tránh circular)
  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewedBy: string | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

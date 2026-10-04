import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  JoinColumn,
  Index,
  type Relation,
} from 'typeorm';
import { UserEntity } from '../../auth/entities/user.entity.js';
import { ServiceCategoryEntity } from './service-category.entity.js';
import { ServiceTypeEntity } from './service-type.entity.js';
import { ServiceRevisionEntity } from './service-revision.entity.js';
import { ServicePresenceEntity } from './service-presence.entity.js';
import { ServiceModerationEventEntity } from './service-moderation-event.entity.js';
import { ApprovalStatus } from '../enums/services.enums.js';

/**
 * Bảng SERVICES — thực thể dịch vụ cốt lõi.
 *
 * approval_status: PENDING | APPROVED | REJECTED | SUSPENDED
 *
 * Dữ liệu tách biệt sang các bảng chuyên dụng:
 *   - Trạng thái vận hành & GPS → SERVICE_PRESENCE
 *   - Lịch sử kiểm duyệt       → SERVICE_MODERATION_EVENT
 *   - Đề xuất chỉnh sửa        → SERVICE_REVISION
 *
 * Quan hệ:
 *   N Service → 1 User (owner)
 *   N Service → 1 ServiceCategory
 *   N Service → 1 ServiceType
 *   1 Service → N ServiceRevision
 *   1 Service → 1 ServicePresence
 *   1 Service → N ServiceModerationEvent
 */
@Entity('services')
export class ServiceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // FK → users.id (chủ sở hữu dịch vụ - Resource Ownership Model)
  @Index('idx_services_owner_id')
  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId: string;

  @ManyToOne(() => UserEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'owner_id' })
  owner: Relation<UserEntity>;

  // FK → service_types.id (loại hình dịch vụ)
  @Index('idx_services_service_type_id')
  @Column({ name: 'service_type_id', type: 'uuid' })
  serviceTypeId: string;

  @ManyToOne(() => ServiceTypeEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'service_type_id' })
  serviceType: Relation<ServiceTypeEntity>;

  // Thông tin nội dung dịch vụ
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

  /**
   * Tọa độ địa chỉ cố định của dịch vụ (địa điểm kinh doanh chính).
   * Khác với live_location trong SERVICE_PRESENCE (vị trí thời gian thực).
   * Lưu dạng WKT text, query thực tế dùng PostGIS ST_GeomFromText.
   * Format: 'POINT(longitude latitude)'
   */
  @Column({ name: 'base_location', type: 'text', nullable: true })
  baseLocation: string | null;

  // Trạng thái phê duyệt nội dung (Admin review)
  @Column({
    name: 'approval_status',
    type: 'enum',
    enum: ApprovalStatus,
    enumName: 'approval_status',
    default: ApprovalStatus.PENDING,
  })
  approvalStatus: ApprovalStatus;

  // Lý do từ chối lần gần nhất (hiển thị cho Provider)
  @Column({ name: 'rejection_reason', type: 'text', nullable: true })
  rejectionReason: string | null;

  // Thời hạn bị đình chỉ (nếu approval_status = SUSPENDED)
  @Column({ name: 'suspended_until', type: 'timestamptz', nullable: true })
  suspendedUntil: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt: Date | null;

  // Relations
  @OneToMany(() => ServiceRevisionEntity, (rev) => rev.service)
  revisions: Relation<ServiceRevisionEntity>[];

  @OneToOne(() => ServicePresenceEntity, (presence) => presence.service)
  presence: Relation<ServicePresenceEntity>;

  @OneToMany(() => ServiceModerationEventEntity, (event) => event.service)
  moderationEvents: Relation<ServiceModerationEventEntity>[];
}

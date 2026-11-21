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
import { ServiceTypeEntity } from './service-type.entity.js';
import { ServiceRevisionEntity } from './service-revision.entity.js';
import { ServiceProfileEntity } from './service-profile.entity.js';
import { ServicePresenceEntity } from './service-presence.entity.js';
import { ServiceModerationEventEntity } from './service-moderation-event.entity.js';
import { ServiceProfileStatus } from '../enums/services.enums.js';

/**
 * Bảng SERVICES — thực thể dịch vụ cốt lõi (khung định danh).
 *
 * Theo sơ đồ lớp mới, bảng này chỉ giữ:
 *   - Thông tin định danh & phân loại (owner, service_type)
 *   - Trạng thái đình chỉ từ Admin (suspended_until, suspended_at)
 *   - Thời điểm vòng đời (created_at, updated_at, deleted_at)
 *   - Con trỏ đến phiên bản hồ sơ được duyệt (published_profile_id)
 *
 * MIGRATION STRATEGY (giai đoạn chuyển tiếp):
 *   Các trường nội dung (name, description, avatar_url...) và approval_status
 *   hiện vẫn còn trong bảng để backward compat với services.service.ts.
 *   Chúng được đánh dấu @deprecated và sẽ bị xóa sau khi services.service.ts
 *   được refactor sang kiến trúc SERVICE_PROFILE ở task tiếp theo.
 *
 * Dữ liệu tách biệt sang các bảng chuyên dụng (mới):
 *   - Nội dung & xét duyệt   → SERVICE_PROFILE
 *   - Trạng thái vận hành & GPS → SERVICE_PRESENCE
 *   - Sự kiện đình chỉ       → SERVICE_MODERATION_EVENT
 *
 * Quan hệ:
 *   N Service → 1 User (owner)
 *   N Service → 1 ServiceType
 *   1 Service → N ServiceRevision (deprecated → migrate sang ServiceProfile)
 *   1 Service → N ServiceProfile (mới — phiên bản hồ sơ)
 *   1 Service → 1 ServicePresence
 *   1 Service → N ServiceModerationEvent
 */
@Entity('services')
export class ServiceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // FK → users.id (chủ sở hữu dịch vụ - Resource Ownership Model)
  @Index('idx_services_owner_id')
  @Column({ name: 'owner_id', type: 'uuid', nullable: false })
  ownerId: string;

  @ManyToOne(() => UserEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'owner_id' })
  owner: Relation<UserEntity>;

  // FK → service_types.id (loại hình dịch vụ)
  @Index('idx_services_service_type_id')
  @Column({ name: 'service_type_id', type: 'uuid', nullable: false })
  serviceTypeId: string;

  @ManyToOne(() => ServiceTypeEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'service_type_id' })
  serviceType: Relation<ServiceTypeEntity>;

  // ── Trường mới theo sơ đồ class diagram ────────────────────────────────────

  /**
   * Con trỏ đến phiên bản hồ sơ SERVICE_PROFILE đang được public (status = APPROVED).
   * null = dịch vụ chưa có phiên bản nào được duyệt (vừa tạo, đang chờ).
   */
  @Column({ name: 'published_profile_id', type: 'uuid', nullable: true })
  publishedProfileId: string | null;

  @OneToOne(() => ServiceProfileEntity, { nullable: true })
  @JoinColumn({ name: 'published_profile_id' })
  publishedProfile: Relation<ServiceProfileEntity> | null;

  // Thời điểm bị đình chỉ gần nhất (>= created_at)
  @Column({ name: 'suspended_at', type: 'timestamptz', nullable: true })
  suspendedAt: Date | null;

  // ── Trường cũ — deprecated, giữ để backward compat trong giai đoạn migration ──
  // TODO: Xóa các trường này sau khi services.service.ts được refactor sang ServiceProfileEntity

  /** @deprecated Chuyển sang SERVICE_PROFILE.name */
  @Column({ type: 'varchar', length: 255, nullable: true })
  name: string | null;

  /** @deprecated Chuyển sang SERVICE_PROFILE.description */
  @Column({ type: 'text', nullable: true })
  description: string | null;

  /** @deprecated Chuyển sang SERVICE_PROFILE.avatar_url */
  @Column({ name: 'avatar_url', type: 'text', nullable: true })
  avatarUrl: string | null;

  /** @deprecated Chuyển sang SERVICE_PROFILE.background_url */
  @Column({ name: 'background_url', type: 'text', nullable: true })
  backgroundUrl: string | null;

  /** @deprecated Chuyển sang SERVICE_PROFILE.phone */
  @Column({ type: 'varchar', length: 20, nullable: true })
  phone: string | null;

  /** @deprecated Chuyển sang SERVICE_PROFILE.website */
  @Column({ type: 'varchar', length: 255, nullable: true })
  website: string | null;

  /** @deprecated Chuyển sang SERVICE_PROFILE.address */
  @Column({ type: 'text', nullable: true })
  address: string | null;

  /**
   * @deprecated Chuyển sang SERVICE_PROFILE.base_location
   * Tọa độ địa chỉ cố định của dịch vụ (địa điểm kinh doanh chính).
   * null  → dịch vụ MOBILE (di động)
   * !null → dịch vụ FIXED (cố định)
   * Format: 'POINT(longitude latitude)'
   */
  @Column({ name: 'base_location', type: 'text', nullable: true })
  baseLocation: string | null;

  /**
   * @deprecated Trạng thái phê duyệt nội dung — sẽ được thay thế bởi
   * publishedProfileId (có giá trị = APPROVED) + SERVICE_PROFILE.status
   * SUSPENDED được thay bằng suspended_at/suspended_until
   */
  @Column({
    name: 'approval_status',
    type: 'enum',
    enum: ServiceProfileStatus,
    enumName: 'approval_status',
    default: ServiceProfileStatus.PENDING,
    nullable: true,
  })
  approvalStatus: ServiceProfileStatus | null;

  /**
   * Trạng thái bật/tắt hoạt động kinh doanh (Chủ dịch vụ / Admin điều khiển)
   * true = Đang mở cửa / Sẵn sàng phục vụ
   * false = Tạm đóng cửa / Tắt hoạt động
   */
  @Column({ name: 'is_active', type: 'boolean', default: false })
  isActive: boolean = false;

  /** @deprecated Chuyển sang SERVICE_PROFILE.rejection_reason */
  @Column({ name: 'rejection_reason', type: 'text', nullable: true })
  rejectionReason: string | null;

  // Thời hạn bị đình chỉ (null nếu không đang bị đình chỉ)
  @Column({ name: 'suspended_until', type: 'timestamptz', nullable: true })
  suspendedUntil: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt: Date | null;

  // Relations
  /** @deprecated Migrate sang profiles khi refactor services.service.ts */
  @OneToMany(() => ServiceRevisionEntity, (rev) => rev.service)
  revisions: Relation<ServiceRevisionEntity>[];

  @OneToMany(() => ServiceProfileEntity, (profile) => profile.service)
  profiles: Relation<ServiceProfileEntity>[];

  @OneToOne(() => ServicePresenceEntity, (presence) => presence.service)
  presence: Relation<ServicePresenceEntity>;

  @OneToMany(() => ServiceModerationEventEntity, (event) => event.service)
  moderationEvents: Relation<ServiceModerationEventEntity>[];
}

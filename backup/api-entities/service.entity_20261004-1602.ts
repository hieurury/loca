import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
  type Relation,
} from 'typeorm';
import { UserEntity } from '../../auth/entities/user.entity.js';
import {
  OperatingStatus,
  ApprovalStatus,
  LocationType,
} from '../enums/services.enums.js';


@Entity('services')
export class ServiceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // FK → users.id (chủ dịch vụ)
  @Index('idx_services_provider_id')
  @Column({ name: 'provider_id', type: 'uuid' })
  providerId: string;

  @ManyToOne(() => UserEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'provider_id' })
  provider: Relation<UserEntity>;

  // FK → service_categories.id (không dùng TypeORM entity vì category chưa có module)
  @Column({ name: 'category_id', type: 'uuid' })
  categoryId: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'avatar_url', type: 'text', nullable: true })
  avatarUrl: string | null;

  @Column({ name: 'cover_image_url', type: 'text', nullable: true })
  coverImageUrl: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  website: string | null;

  @Column({ name: 'service_type_slug', type: 'varchar', length: 64, nullable: true })
  serviceTypeSlug: string | null;

  @Column({ name: 'service_config', type: 'jsonb', default: {} })
  serviceConfig: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  address: string | null;

  /**
   * Toạ độ địa lý lưu dạng GEOGRAPHY(POINT,4326).
   * TypeORM không hỗ trợ native cho geography, lưu dạng string WKT hoặc GeoJSON.
   * Truy vấn không gian thực tế dùng raw query với ST_GeomFromText / ST_AsGeoJSON.
   */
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

  @Column({
    name: 'location_sharing_enabled',
    type: 'boolean',
    default: false,
  })
  locationSharingEnabled: boolean;

  @Column({ name: 'location_updated_at', type: 'timestamptz', nullable: true })
  locationUpdatedAt: Date | null;

  @Column({
    name: 'location_accuracy_m',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
  })
  locationAccuracyM: number | null;

  // Trạng thái vận hành (Provider toggle bình thường, không liên quan approval)
  @Column({
    type: 'enum',
    enum: OperatingStatus,
    enumName: 'operating_status',
    default: OperatingStatus.OFFLINE,
  })
  status: OperatingStatus;

  // Hẹn giờ tạm dừng hoạt động (nếu status = PAUSED)
  @Column({ name: 'paused_until', type: 'timestamptz', nullable: true })
  pausedUntil: Date | null;

  // Trạng thái phê duyệt nội dung
  @Column({
    name: 'approval_status',
    type: 'enum',
    enum: ApprovalStatus,
    enumName: 'approval_status',
    default: ApprovalStatus.PENDING,
  })
  approvalStatus: ApprovalStatus;

  // Lý do từ chối (hiển thị trực tiếp cho Provider)
  @Column({ name: 'rejection_reason', type: 'text', nullable: true })
  rejectionReason: string | null;

  // Admin đã duyệt / từ chối
  @Column({ name: 'approved_by', type: 'uuid', nullable: true })
  approvedBy: string | null;

  @ManyToOne(() => UserEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'approved_by' })
  approver: Relation<UserEntity> | null;

  @Column({ name: 'approved_at', type: 'timestamptz', nullable: true })
  approvedAt: Date | null;

  // Thông tin đình chỉ dịch vụ nếu vi phạm
  @Column({ name: 'suspension_reason', type: 'text', nullable: true })
  suspensionReason: string | null;

  @Column({ name: 'suspended_until', type: 'timestamptz', nullable: true })
  suspendedUntil: Date | null;

  @Column({ name: 'suspended_at', type: 'timestamptz', nullable: true })
  suspendedAt: Date | null;

  @Column({ name: 'suspended_by', type: 'uuid', nullable: true })
  suspendedBy: string | null;

  @ManyToOne(() => UserEntity, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'suspended_by' })
  suspender: Relation<UserEntity> | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt: Date | null;

  @OneToMany('ServiceRevisionEntity', 'service')
  revisions: any[];
}


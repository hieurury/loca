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
import { ServiceProfileStatus } from '../enums/services.enums.js';
import { UserEntity } from '../../auth/entities/user.entity.js';

/**
 * Bảng SERVICE_PROFILE — phiên bản hồ sơ dịch vụ.
 *
 * Mỗi lần Provider tạo mới hoặc cập nhật thông tin dịch vụ, hệ thống tạo ra
 * một bản ghi SERVICE_PROFILE mới với status = PENDING để Admin xét duyệt.
 * Điều này cho phép:
 *   - Lưu lịch sử chỉnh sửa (nhiều version)
 *   - Dịch vụ đã hoạt động vẫn hiển thị phiên bản cũ trong khi chờ duyệt phiên bản mới
 *   - Admin có thể reject phiên bản mới mà không ảnh hưởng phiên bản đang chạy
 *
 * Khi Admin APPROVED một phiên bản, services.published_profile_id sẽ được cập nhật
 * trỏ vào id của bản ghi này.
 *
 * status:  PENDING | APPROVED | REJECTED | CANCELLED
 *
 * Ràng buộc:
 *   - Mỗi dịch vụ chỉ có tối đa 1 phiên bản PENDING tại một thời điểm
 *     (enforced bằng partial unique index ở migration)
 *
 * Quan hệ:
 *   N ServiceProfile → 1 Service
 *   N ServiceProfile → 1 User (reviewed_by — Admin đã xét duyệt)
 *
 * Ghi chú: Cột base_location và address mang ý nghĩa khác nhau:
 *   - address:       Địa chỉ văn bản thân thiện do Provider nhập (có thể là tên quen thuộc)
 *   - base_location: Tọa độ GPS chính xác dạng POINT(lng lat)
 *     Nếu base_location là null → dịch vụ loại MOBILE (di động)
 *     Nếu base_location có giá trị → dịch vụ loại FIXED (cố định)
 */
@Entity('service_profiles')
export class ServiceProfileEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // FK → services.id
  @Index('idx_service_profiles_service_id')
  @Column({ name: 'service_id', type: 'uuid', nullable: false })
  serviceId: string;

  @ManyToOne(() => ServiceEntity, (svc) => svc.profiles, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'service_id' })
  service: Relation<ServiceEntity>;

  // Số thứ tự phiên bản (auto-increment theo từng dịch vụ, bắt đầu từ 1)
  @Column({ name: 'version_no', type: 'int', default: 1 })
  versionNo: number;

  // --- Nội dung hồ sơ dịch vụ ---
  @Column({ type: 'varchar', length: 255, nullable: true })
  name: string | null;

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

  /**
   * Địa chỉ văn bản thân thiện (do Provider nhập, không nhất thiết là tọa độ chính xác).
   * Ví dụ: "Số 12 Nguyễn Văn Linh, Ninh Kiều, Cần Thơ"
   */
  @Column({ type: 'text', nullable: true })
  address: string | null;

  /**
   * Tọa độ địa điểm kinh doanh cố định của dịch vụ.
   * null  → dịch vụ MOBILE (di động, không cố định địa điểm)
   * !null → dịch vụ FIXED (cố định)
   * Lưu dạng WKT text: 'POINT(longitude latitude)', query dùng PostGIS ST_GeomFromText.
   */
  @Column({ name: 'base_location', type: 'text', nullable: true })
  baseLocation: string | null;

  /** Public connection facts are approved with this exact profile version. */
  @Column({ name: 'connection_details', type: 'jsonb', default: () => "'{}'::jsonb" })
  connectionDetails: Record<string, unknown>;

  // --- Trạng thái xét duyệt ---
  @Column({
    type: 'enum',
    enum: ServiceProfileStatus,
    enumName: 'service_profile_status',
    default: ServiceProfileStatus.PENDING,
  })
  status: ServiceProfileStatus;

  // Lý do bị từ chối (điền khi status = REJECTED)
  @Column({ name: 'rejection_reason', type: 'varchar', length: 1000, nullable: true })
  rejectionReason: string | null;

  // Admin đã xét duyệt (FK → users.id)
  @Index('idx_service_profiles_reviewed_by')
  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewedBy: string | null;

  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'reviewed_by' })
  reviewedByUser: Relation<UserEntity> | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

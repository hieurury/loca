import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
  type Relation,
} from 'typeorm';
import { ModerationAction } from '../enums/services.enums.js';
import { ServiceEntity } from './service.entity.js';
import { UserEntity } from '../../auth/entities/user.entity.js';

/**
 * Bảng SERVICE_MODERATION_EVENT — sự kiện tác động lên dịch vụ từ Admin.
 *
 * Ghi lại các hành động đình chỉ (SUSPENDED) và gỡ đình chỉ (UNSUSPENDED)
 * được thực hiện bởi Admin khi dịch vụ có dấu hiệu vi phạm, bị báo cáo
 * hoặc có hành vi không hợp lý với điều khoản hoạt động.
 *
 * Lưu ý phân biệt với luồng xét duyệt hồ sơ:
 *   - Việc APPROVED / REJECTED hồ sơ dịch vụ ghi vào SERVICE_PROFILE.status
 *   - SERVICE_MODERATION_EVENT chỉ ghi sự kiện đình chỉ / gỡ đình chỉ
 *
 * action: SUSPENDED | UNSUSPENDED
 *
 * Append-only audit trail — không xóa record (onDelete: CASCADE theo service).
 *
 * Quan hệ:
 *   N ServiceModerationEvent → 1 Service
 *   N ServiceModerationEvent → 1 User (acted_by — Admin đã thực hiện)
 *
 * Ràng buộc:
 *   - acted_by: NOT NULL, FK → users.id (RESTRICT để bảo toàn lịch sử)
 *   - suspended_until: bắt buộc khi action = SUSPENDED, null khi = UNSUSPENDED
 */
@Entity('service_moderation_events')
export class ServiceModerationEventEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('idx_sme_service_id')
  @Column({ name: 'service_id', type: 'uuid', nullable: false })
  serviceId: string;

  @ManyToOne(() => ServiceEntity, (svc) => svc.moderationEvents, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'service_id' })
  service: Relation<ServiceEntity>;

  @Column({
    type: 'enum',
    enum: ModerationAction,
    enumName: 'moderation_action',
  })
  action: ModerationAction;

  // Lý do thực hiện (bắt buộc khi action = SUSPENDED, tùy chọn khi = UNSUSPENDED)
  @Column({ type: 'varchar', length: 1000, nullable: true })
  reason: string | null;

  // Thời hạn đình chỉ (bắt buộc khi action = SUSPENDED; null = vô thời hạn)
  @Column({ name: 'suspended_until', type: 'timestamptz', nullable: true })
  suspendedUntil: Date | null;

  // Admin đã thực hiện hành động (FK → users.id, ON DELETE RESTRICT để bảo toàn lịch sử)
  @Index('idx_sme_acted_by')
  @Column({ name: 'acted_by', type: 'uuid', nullable: false })
  actedBy: string;

  @ManyToOne(() => UserEntity, { onDelete: 'RESTRICT', nullable: false })
  @JoinColumn({ name: 'acted_by' })
  actedByUser: Relation<UserEntity>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

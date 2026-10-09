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
 * Bảng SERVICE_MODERATION_EVENT — lịch sử kiểm duyệt dịch vụ.
 *
 * Mỗi hành động kiểm duyệt (APPROVED, REJECTED, SUSPENDED, UNSUSPENDED) của Admin
 * đều được ghi lại thành một event không thể xóa (append-only audit trail).
 *
 * action:  APPROVED | REJECTED | SUSPENDED | UNSUSPENDED
 *
 * Thay thế cho:
 *   - Các cột rải rác trong services: approved_by, approved_at, suspension_reason,
 *     suspended_until, suspended_at, suspended_by
 *
 * Quan hệ:
 *   N ServiceModerationEvent → 1 Service
 *   N ServiceModerationEvent → 1 User (acted_by — Admin đã thực hiện)
 */
@Entity('service_moderation_events')
export class ServiceModerationEventEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('idx_sme_service_id')
  @Column({ name: 'service_id', type: 'uuid' })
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

  // Lý do: bắt buộc khi action = SUSPENDED, tùy chọn cho các action khác
  @Column({ type: 'varchar', length: 1000, nullable: true })
  reason: string | null;

  // Thời hạn đình chỉ (chỉ dùng khi action = SUSPENDED; null = vô thời hạn)
  @Column({ name: 'suspended_until', type: 'timestamptz', nullable: true })
  suspendedUntil: Date | null;

  // Admin đã thực hiện hành động (FK → users.id, ON DELETE RESTRICT để bảo toàn lịch sử)
  @Index('idx_sme_acted_by')
  @Column({ name: 'acted_by', type: 'uuid' })
  actedBy: string;

  @ManyToOne(() => UserEntity, { onDelete: 'RESTRICT', nullable: false })
  @JoinColumn({ name: 'acted_by' })
  actedByUser: Relation<UserEntity>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

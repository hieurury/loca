import {
  Entity,
  PrimaryColumn,
  Column,
  OneToOne,
  JoinColumn,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import { ServicePresenceStatus } from '../enums/services.enums.js';
import { ServiceEntity } from './service.entity.js';

/**
 * Bảng SERVICE_PRESENCE — trạng thái vận hành & vị trí thời gian thực của dịch vụ.
 *
 * Tách biệt khỏi bảng services để:
 *   - Tối ưu write throughput (cập nhật GPS liên tục không làm dirty bảng services)
 *   - Phân quyền read/write rõ ràng (Provider cập nhật presence; Admin không cần đụng)
 *
 * status:  AVAILABLE | BUSY | PAUSED | OFFLINE
 *
 * Quan hệ: 1-1 với ServiceEntity (service_id là PK đồng thời là FK → services.id)
 */
@Entity('service_presence')
export class ServicePresenceEntity {
  // PK đồng thời là FK → services.id (1-1)
  @PrimaryColumn({ name: 'service_id', type: 'uuid' })
  serviceId: string;

  @OneToOne(() => ServiceEntity, (svc) => svc.presence, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'service_id' })
  service: Relation<ServiceEntity>;

  @Column({
    type: 'enum',
    enum: ServicePresenceStatus,
    enumName: 'operating_status',
    default: ServicePresenceStatus.OFFLINE,
  })
  status: ServicePresenceStatus;

  // Thời hạn tạm dừng nếu status = PAUSED
  @Column({ name: 'paused_until', type: 'timestamptz', nullable: true })
  pausedUntil: Date | null;

  /**
   * Vị trí GPS thời gian thực (cho dịch vụ di động MOBILE).
   * Lưu dạng WKT text, query thực tế dùng PostGIS ST_GeomFromText.
   * Format: 'POINT(longitude latitude)'
   */
  @Column({ name: 'live_location', type: 'text', nullable: true })
  liveLocation: string | null;

  /**
   * Độ chính xác GPS (đơn vị: mét).
   * Dùng để lọc bỏ dữ liệu nhiễu không đáng tin cậy.
   */
  @Column({
    name: 'location_accuracy_m',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
  })
  locationAccuracyM: number | null;

  // Chia sẻ vị trí GPS hay không (Provider tự bật/tắt)
  @Column({ name: 'location_sharing_enabled', type: 'boolean', default: false })
  locationSharingEnabled: boolean;

  @Column({ name: 'location_updated_at', type: 'timestamptz', nullable: true })
  locationUpdatedAt: Date | null;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

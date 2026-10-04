import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToMany,
  type Relation,
} from 'typeorm';
import { ServiceTypeModuleEntity } from './service-type-module.entity.js';

/**
 * Bảng CONFIG_MODULE — danh sách các module tính năng/cấu hình của dịch vụ.
 *
 * Đây là bảng danh mục các module plug-and-play mà một dịch vụ có thể bật lên.
 *
 * Ví dụ module:
 *   - order_food:      Cho phép đặt món (Ẩm thực)
 *   - booking_service: Cho phép đặt lịch dịch vụ (Làm đẹp, Sức khỏe)
 *   - ride_hailing:    Cho phép gọi xe (Di chuyển)
 *   - delivery:        Cho phép giao tận nơi
 *
 * Quan hệ: 1 ConfigModule → N ServiceTypeModule (bảng nối với ServiceType)
 */
@Entity('config_modules')
export class ConfigModuleEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'sort_order', type: 'smallint', default: 99 })
  sortOrder: number;

  // Relations
  @OneToMany(() => ServiceTypeModuleEntity, (stm) => stm.configModule)
  serviceTypeModules: Relation<ServiceTypeModuleEntity>[];
}

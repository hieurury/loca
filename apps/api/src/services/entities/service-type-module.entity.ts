import {
  Entity,
  Column,
  ManyToOne,
  JoinColumn,
  PrimaryColumn,
  type Relation,
} from 'typeorm';
import { ServiceTypeEntity } from './service-type.entity.js';
import { ConfigModuleEntity } from './config-module.entity.js';

/**
 * Bảng SERVICE_TYPE_MODULE — bảng nối (N-N) giữa ServiceType và ConfigModule.
 *
 * Xác định module nào được bật mặc định cho một loại hình dịch vụ.
 * Ví dụ: ServiceType "Quán ăn" mặc định bật module "order_food" và "delivery".
 *
 * PK tổ hợp: (service_type_id, config_module_id)
 *
 * Quan hệ:
 *   N ServiceTypeModule → 1 ServiceType
 *   N ServiceTypeModule → 1 ConfigModule
 */
@Entity('service_type_modules')
export class ServiceTypeModuleEntity {
  @PrimaryColumn({ name: 'service_type_id', type: 'uuid' })
  serviceTypeId: string;

  @PrimaryColumn({ name: 'config_module_id', type: 'uuid' })
  configModuleId: string;

  @ManyToOne(() => ServiceTypeEntity, (type) => type.serviceTypeModules, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'service_type_id' })
  serviceType: Relation<ServiceTypeEntity>;

  @ManyToOne(() => ConfigModuleEntity, (mod) => mod.serviceTypeModules, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'config_module_id' })
  configModule: Relation<ConfigModuleEntity>;

  /**
   * Có bật sẵn (mặc định) cho loại hình dịch vụ này không?
   * Khi Provider tạo dịch vụ, chỉ các module có is_enabled = true mới được suggest bật.
   */
  @Column({ name: 'is_enabled', type: 'boolean', default: true })
  isEnabled: boolean;
}

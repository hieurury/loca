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
 * Xác định module nào được phép sử dụng cho một loại hình dịch vụ.
 * Ví dụ: ServiceType "Quán ăn" được cấp quyền dùng "order_food" và "delivery"; từng dịch vụ bật riêng.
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
   * Quyền khả dụng của module cho loại hình này, không phải giá trị mặc định đăng ký.
   * Runtime yêu cầu quyền này, module active và service_module_configs.is_enabled cùng hợp lệ.
   * Tắt quyền có thể ngăn mọi dịch vụ thuộc loại này tiếp nhận yêu cầu mới.
   */
  @Column({ name: 'is_enabled', type: 'boolean', default: true })
  isEnabled: boolean;
}

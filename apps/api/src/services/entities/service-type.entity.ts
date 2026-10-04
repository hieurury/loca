import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
  type Relation,
} from 'typeorm';
import { ServiceCategoryEntity } from './service-category.entity.js';
import { ServiceTypeModuleEntity } from './service-type-module.entity.js';

/**
 * Bảng SERVICE_TYPE — loại hình dịch vụ con trong một danh mục.
 *
 * Ví dụ: Trong danh mục "Ẩm thực" có các loại:
 *   - Quán ăn, Cafe, Quán nhậu, Fastfood, Thực phẩm/Tạp hóa
 *
 * Mỗi ServiceType có thể liên kết với một hoặc nhiều ConfigModule
 * thông qua bảng nối SERVICE_TYPE_MODULE.
 *
 * Quan hệ:
 *   N ServiceType → 1 ServiceCategory
 *   1 ServiceType → N ServiceTypeModule (module được bật mặc định)
 */
@Entity('service_types')
export class ServiceTypeEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'category_id', type: 'uuid' })
  categoryId: string;

  @ManyToOne(() => ServiceCategoryEntity, (cat) => cat.serviceTypes, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id' })
  category: Relation<ServiceCategoryEntity>;

  @Column({ type: 'varchar', length: 100, unique: true })
  slug: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'sort_order', type: 'smallint', default: 99 })
  sortOrder: number;

  // Relations
  @OneToMany(() => ServiceTypeModuleEntity, (stm) => stm.serviceType)
  serviceTypeModules: Relation<ServiceTypeModuleEntity>[];
}

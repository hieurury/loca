import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  type Relation,
} from 'typeorm';
import { ServiceTypeEntity } from './service-type.entity.js';

/**
 * Bảng SERVICE_CATEGORY — danh mục dịch vụ cấp cao nhất.
 *
 * Ví dụ: Ẩm thực, Làm đẹp, Sức khỏe, Sửa chữa, Di chuyển, Lưu trú, Giải trí, Tạp hóa.
 *
 * Quan hệ: 1 ServiceCategory → nhiều ServiceType (N).
 */
@Entity('service_categories')
export class ServiceCategoryEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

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

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  // Relations
  @OneToMany(() => ServiceTypeEntity, (type) => type.category)
  serviceTypes: Relation<ServiceTypeEntity>[];
}

import {
  Entity,
  PrimaryColumn,
  Column,
  OneToOne,
  JoinColumn,
  UpdateDateColumn,
  type Relation,
} from 'typeorm';
import { UserEntity } from './user.entity.js';

/**
 * Bảng USER_PROFILE — thông tin hiển thị / hồ sơ công khai của người dùng.
 * Quan hệ: 1-1 với UserEntity (user_id là PK đồng thời là FK → users.id).
 *
 * Gồm:
 *  - full_name: họ tên đầy đủ
 *  - avatar_url: ảnh đại diện
 *  - background_url: ảnh bìa
 *  - address: địa chỉ sinh hoạt
 *  - gender: giới tính
 *  - phone: số điện thoại liên hệ
 *  - updated_at: lần cập nhật hồ sơ gần nhất
 */
@Entity('user_profiles')
export class UserProfileEntity {
  // PK đồng thời là FK → users.id (1-1)
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId: string;

  @OneToOne(() => UserEntity, (user) => user.profile, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<UserEntity>;

  @Column({ name: 'full_name', type: 'varchar', length: 255 })
  fullName: string;

  @Column({ name: 'avatar_url', type: 'text', nullable: true })
  avatarUrl: string | null;

  @Column({ name: 'background_url', type: 'text', nullable: true })
  backgroundUrl: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  address: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  gender: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  phone: string | null;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

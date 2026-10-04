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
import { UserGender } from '../enums/auth.enums.js';

/**
 * Bảng USER_PROFILE — thông tin hiển thị / hồ sơ cá nhân của người dùng.
 * Quan hệ: 1-1 với UserEntity (user_id là PK đồng thời là FK → users.id).
 *
 * Gồm:
 *  - user_id: Khóa chính của bảng, khóa ngoại liên kết với bảng USER (UNIQUE, NOT NULL)
 *  - full_name: Họ và tên của người dùng (NOT NULL)
 *  - avatar_url: Liên kết ảnh đại diện trong hệ thống
 *  - background_url: Liên kết ảnh nền trong hệ thống
 *  - gender: Giới tính người dùng, enums(MALE, FEMALE)
 *  - phone: Số điện thoại liên hệ (LENGTH == 10)
 *  - updated_at: Thời gian cập nhật thông tin mới nhất
 */
@Entity('user_profiles')
export class UserProfileEntity {
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId: string;

  @OneToOne(() => UserEntity, (user) => user.profile, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<UserEntity>;

  @Column({ name: 'full_name', type: 'varchar', length: 255, nullable: false })
  fullName: string;

  @Column({ name: 'avatar_url', type: 'text', nullable: true })
  avatarUrl: string | null;

  @Column({ name: 'background_url', type: 'text', nullable: true })
  backgroundUrl: string | null;

  @Column({
    type: 'enum',
    enum: UserGender,
    enumName: 'user_gender',
    nullable: true,
  })
  gender: UserGender | null;

  @Column({ name: 'phone', type: 'varchar', length: 10, nullable: true })
  phone: string | null;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

import {
  Entity,
  PrimaryColumn,
  Column,
  OneToOne,
  JoinColumn,
  type Relation,
} from 'typeorm';
import { UserEntity } from './user.entity.js';

/**
 * Bảng USER_SECURITY — dữ liệu bảo mật tách biệt khỏi bảng users.
 * Quan hệ: 1-1 với UserEntity (user_id là PK đồng thời là FK → users.id).
 *
 * Gồm:
 *  - password_hash: mật khẩu đã băm bcrypt (salt 10)
 *  - failed_login_count: đếm số lần đăng nhập thất bại (chống brute force)
 *  - locked_until: thời hạn khóa tài khoản tạm thời
 *  - locked_reason: lý do khóa (admin ghi chú)
 *  - locked_by: admin đã khóa (uuid)
 *  - last_login_at: lần đăng nhập thành công gần nhất
 *  - password_changed_at: lần đổi mật khẩu gần nhất
 */
@Entity('user_security')
export class UserSecurityEntity {
  // PK đồng thời là FK → users.id (1-1)
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId: string;

  @OneToOne(() => UserEntity, (user) => user.security, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<UserEntity>;

  @Column({ name: 'password_hash', type: 'varchar', length: 255 })
  passwordHash: string;

  @Column({ name: 'failed_login_count', type: 'smallint', default: 0 })
  failedLoginCount: number;

  @Column({ name: 'locked_until', type: 'timestamptz', nullable: true })
  lockedUntil: Date | null;

  @Column({ name: 'locked_reason', type: 'varchar', length: 500, nullable: true })
  lockedReason: string | null;

  @Column({ name: 'locked_by', type: 'varchar', length: 36, nullable: true })
  lockedBy: string | null;

  @Column({ name: 'last_login_at', type: 'timestamptz', nullable: true })
  lastLoginAt: Date | null;

  @Column({ name: 'password_changed_at', type: 'timestamptz', nullable: true })
  passwordChangedAt: Date | null;
}

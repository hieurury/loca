import {
  Entity,
  PrimaryColumn,
  Column,
  OneToOne,
  ManyToOne,
  JoinColumn,
  type Relation,
} from 'typeorm';
import { UserEntity } from './user.entity.js';

/**
 * Bảng USER_SECURITY — dữ liệu bảo mật tách biệt khỏi bảng users.
 * Quan hệ: 1-1 với UserEntity (user_id là PK đồng thời là FK → users.id).
 *
 * Gồm:
 *  - user_id: Khóa chính đồng thời là khóa ngoại liên kết với bảng USER (UNIQUE, NOT NULL)
 *  - password_hash: Mật khẩu được băm ra để bảo mật (NOT NULL)
 *  - failed_login_count: Số lần đăng nhập thất bại (>= 0, default 0, hạn chế brute-force)
 *  - locked_until: Tài khoản sẽ bị khóa cho đến ngày này
 *  - locked_reason: Lý do tài khoản bị khóa
 *  - locked_by: Người thực hiện khóa tài khoản (khóa ngoại liên kết bảng USER - tài khoản ADMIN)
 *  - last_login_at: Lần đăng nhập vào gần nhất là ngày này
 *  - password_changed_at: Lần đổi mật khẩu gần nhất là ngày này
 */
@Entity('user_security')
export class UserSecurityEntity {
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId: string;

  @OneToOne(() => UserEntity, (user) => user.security, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<UserEntity>;

  @Column({ name: 'password_hash', type: 'varchar', length: 255, nullable: false })
  passwordHash: string;

  @Column({ name: 'failed_login_count', type: 'int', default: 0 })
  failedLoginCount: number;

  @Column({ name: 'locked_until', type: 'timestamptz', nullable: true })
  lockedUntil: Date | null;

  @Column({ name: 'locked_reason', type: 'varchar', length: 500, nullable: true })
  lockedReason: string | null;

  @Column({ name: 'locked_by', type: 'uuid', nullable: true })
  lockedBy: string | null;

  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'locked_by' })
  lockedByUser?: Relation<UserEntity> | null;

  @Column({ name: 'last_login_at', type: 'timestamptz', nullable: true })
  lastLoginAt: Date | null;

  @Column({ name: 'password_changed_at', type: 'timestamptz', nullable: true })
  passwordChangedAt: Date | null;
}

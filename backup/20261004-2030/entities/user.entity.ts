import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  OneToMany,
  OneToOne,
  type Relation,
} from 'typeorm';
import { UserRole, UserStatus } from '../enums/auth.enums.js';
import { RefreshTokenEntity } from './refresh-token.entity.js';
import { VerificationTokenEntity } from './verification-token.entity.js';
import { UserSecurityEntity } from './user-security.entity.js';
import { UserProfileEntity } from './user-profile.entity.js';

/**
 * Bảng USERS — thông tin tài khoản cốt lõi.
 * role:   ADMIN | USER
 * status: ACTIVE | LOCKED | PENDING_VERIFICATION | DEACTIVATED
 *
 * Dữ liệu bảo mật (mật khẩu, khóa tài khoản) tách sang USER_SECURITY.
 * Dữ liệu hiển thị (họ tên, avatar, địa chỉ) tách sang USER_PROFILE.
 */
@Entity('users')
export class UserEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255, unique: true, nullable: true })
  email: string | null;

  @Column({
    type: 'enum',
    enum: UserRole,
    enumName: 'user_role',
    default: UserRole.USER,
  })
  role: UserRole;

  @Column({ name: 'email_verified_at', type: 'timestamptz', nullable: true })
  emailVerifiedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt: Date | null;

  @Column({
    type: 'enum',
    enum: UserStatus,
    enumName: 'user_status',
    default: UserStatus.PENDING_VERIFICATION,
  })
  status: UserStatus;

  // Relations
  @OneToMany(() => RefreshTokenEntity, (token) => token.user)
  refreshTokens: Relation<RefreshTokenEntity>[];

  @OneToMany(() => VerificationTokenEntity, (token) => token.user)
  verificationTokens: Relation<VerificationTokenEntity>[];

  @OneToOne(() => UserSecurityEntity, (security) => security.user)
  security: Relation<UserSecurityEntity>;

  @OneToOne(() => UserProfileEntity, (profile) => profile.user)
  profile: Relation<UserProfileEntity>;
}

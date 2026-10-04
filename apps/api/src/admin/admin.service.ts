import {
  Injectable,
  Inject,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { UserEntity } from '../auth/entities/user.entity.js';
import { UserProfileEntity } from '../auth/entities/user-profile.entity.js';
import { UserSecurityEntity } from '../auth/entities/user-security.entity.js';
import { ServiceEntity } from '../services/entities/service.entity.js';
import { ServiceRevisionEntity } from '../services/entities/service-revision.entity.js';
import { AdminAuditLogEntity } from '../auth/entities/admin-audit-log.entity.js';
import { ServicesService } from '../services/services.service.js';
import {
  ApprovalStatus,
  OperatingStatus,
  RevisionStatus,
} from '../services/enums/services.enums.js';
import { UserRole, UserStatus } from '../auth/enums/auth.enums.js';
import {
  AdminQueryServicesDto,
  AdminQueryUsersDto,
  AdminRejectServiceDto,
} from './dto/admin.dto.js';

export interface DashboardStatsResult {
  services: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
    suspended: number;
  };
  users: {
    total: number;
    users: number;
    admins: number;
  };
  pendingRequests: number;
  unresolvedReports: number;
}

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(UserSecurityEntity)
    private readonly securityRepo: Repository<UserSecurityEntity>,
    @InjectRepository(UserProfileEntity)
    private readonly profileRepo: Repository<UserProfileEntity>,
    @InjectRepository(ServiceEntity)
    private readonly serviceRepo: Repository<ServiceEntity>,
    @InjectRepository(ServiceRevisionEntity)
    private readonly revisionRepo: Repository<ServiceRevisionEntity>,
    @InjectRepository(AdminAuditLogEntity)
    private readonly auditRepo: Repository<AdminAuditLogEntity>,
    @Inject(ServicesService)
    private readonly servicesService: ServicesService,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Thống kê tổng quan Dashboard từ dữ liệu thực tế trong CSDL
   */
  async getDashboardStats(): Promise<DashboardStatsResult> {
    const [serviceStats] = await this.dataSource.query(`
      SELECT
        count(*)::int AS total,
        count(*) FILTER (WHERE approval_status = 'PENDING')::int AS pending,
        count(*) FILTER (WHERE approval_status = 'APPROVED')::int AS approved,
        count(*) FILTER (WHERE approval_status = 'REJECTED')::int AS rejected,
        count(*) FILTER (WHERE approval_status = 'SUSPENDED')::int AS suspended
      FROM services
      WHERE deleted_at IS NULL
    `);

    const [userStats] = await this.dataSource.query(`
      SELECT
        count(*)::int AS total,
        count(*) FILTER (WHERE role = 'USER')::int AS users,
        count(*) FILTER (WHERE role = 'ADMIN')::int AS admins
      FROM users
      WHERE deleted_at IS NULL
    `);

    const [revisionStats] = await this.dataSource.query(`
      SELECT count(*)::int AS pending
      FROM service_revisions
      WHERE status = 'PENDING'
    `);

    const pendingRequests = (serviceStats?.pending || 0) + (revisionStats?.pending || 0);

    return {
      services: {
        total: serviceStats?.total || 0,
        pending: serviceStats?.pending || 0,
        approved: serviceStats?.approved || 0,
        rejected: serviceStats?.rejected || 0,
        suspended: serviceStats?.suspended || 0,
      },
      users: {
        total: userStats?.total || 0,
        users: userStats?.users || 0,
        admins: userStats?.admins || 0,
      },
      pendingRequests,
      unresolvedReports: 0,
    };
  }

  /**
   * Lấy danh sách dịch vụ thực tế (phân trang, bộ lọc, tìm kiếm)
   */
  async getServices(dto: AdminQueryServicesDto) {
    const page = Math.max(1, Number(dto.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(dto.limit) || 10));

    const query = this.dataSource
      .createQueryBuilder()
      .select([
        's.id AS id',
        's.name AS name',
        's.description AS description',
        's.avatar_url AS "avatarUrl"',
        's.background_url AS "coverImageUrl"',
        's.background_url AS "backgroundUrl"',
        's.rejection_reason AS "rejectionReason"',
        's.approval_status AS "approvalStatus"',
        'COALESCE(sp.status, \'OFFLINE\') AS "operatingStatus"',
        'c.id AS "categoryId"',
        'c.name AS "categoryName"',
        'c.slug AS "categorySlug"',
        'st.id AS "serviceTypeId"',
        'st.name AS "serviceTypeName"',
        'st.slug AS "serviceTypeSlug"',
        'p.full_name AS "providerName"',
        'u.email AS "providerEmail"',
        'p.phone AS "providerPhone"',
        's.owner_id AS "providerId"',
        's.address AS address',
        's.phone AS phone',
        's.website AS website',
        'sp.paused_until AS "pausedUntil"',
        's.suspended_until AS "suspendedUntil"',
        'ST_Y(s.base_location::geometry) AS latitude',
        'ST_X(s.base_location::geometry) AS longitude',
        's.created_at AS "createdAt"',
        's.updated_at AS "updatedAt"',
        `EXISTS (SELECT 1 FROM service_revisions sr WHERE sr.service_id = s.id AND sr.status = 'PENDING') AS "hasPendingRevision"`,
      ])
      .from('services', 's')
      .leftJoin('service_presence', 'sp', 'sp.service_id = s.id')
      .leftJoin('users', 'u', 'u.id = s.owner_id')
      .leftJoin('user_profiles', 'p', 'p.user_id = u.id')
      .leftJoin('service_types', 'st', 'st.id = s.service_type_id')
      .leftJoin('service_categories', 'c', 'c.id = st.category_id')
      .where('s.deleted_at IS NULL');

    if (dto.approvalStatus) {
      query.andWhere('s.approval_status = :approvalStatus', {
        approvalStatus: dto.approvalStatus,
      });
    }
    if (dto.operatingStatus) {
      query.andWhere('sp.status = :operatingStatus', {
        operatingStatus: dto.operatingStatus,
      });
    }
    if (dto.categoryId) {
      query.andWhere('c.id = :categoryId', {
        categoryId: dto.categoryId,
      });
    }
    if (dto.search) {
      query.andWhere(
        '(s.name ILIKE :search OR s.address ILIKE :search OR p.full_name ILIKE :search OR u.email ILIKE :search)',
        { search: `%${dto.search.trim()}%` },
      );
    }

    const total = await query.getCount();
    query.offset((page - 1) * limit).limit(limit).orderBy('s.created_at', 'DESC');

    const rawData = await query.getRawMany();
    const data = rawData.map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description || undefined,
      avatarUrl: item.avatarUrl || undefined,
      coverImageUrl: item.backgroundUrl || item.coverImageUrl || undefined,
      backgroundUrl: item.backgroundUrl || undefined,
      rejectionReason: item.rejectionReason || undefined,
      suspendedUntil: item.suspendedUntil || undefined,
      pausedUntil: item.pausedUntil || undefined,
      approvalStatus: item.approvalStatus,
      operatingStatus: item.operatingStatus,
      categoryId: item.categoryId || undefined,
      categoryName: item.categoryName || undefined,
      categorySlug: item.categorySlug || undefined,
      serviceTypeId: item.serviceTypeId || undefined,
      serviceTypeName: item.serviceTypeName || undefined,
      serviceTypeSlug: item.serviceTypeSlug || undefined,
      providerName: item.providerName || undefined,
      providerEmail: item.providerEmail || undefined,
      providerPhone: item.providerPhone || undefined,
      providerId: item.providerId || undefined,
      address: item.address || undefined,
      phone: item.phone || undefined,
      website: item.website || undefined,
      latitude: item.latitude != null ? Number(item.latitude) : undefined,
      longitude: item.longitude != null ? Number(item.longitude) : undefined,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      hasPendingRevision: Boolean(item.hasPendingRevision),
    }));

    return {
      data,
      total,
      page,
      limit,
    };
  }

  /**
   * Lấy chi tiết dịch vụ thực tế
   */
  async getServiceById(id: string) {
    const query = this.dataSource
      .createQueryBuilder()
      .select([
        's.id AS id',
        's.name AS name',
        's.description AS description',
        's.avatar_url AS "avatarUrl"',
        's.background_url AS "coverImageUrl"',
        's.background_url AS "backgroundUrl"',
        's.approval_status AS "approvalStatus"',
        'COALESCE(sp.status, \'OFFLINE\') AS "operatingStatus"',
        'sp.paused_until AS "pausedUntil"',
        's.rejection_reason AS "rejectionReason"',
        's.suspended_until AS "suspendedUntil"',
        'c.id AS "categoryId"',
        'c.name AS "categoryName"',
        'c.slug AS "categorySlug"',
        'st.id AS "serviceTypeId"',
        'st.name AS "serviceTypeName"',
        'st.slug AS "serviceTypeSlug"',
        'p.full_name AS "providerName"',
        'u.email AS "providerEmail"',
        'p.phone AS "providerPhone"',
        's.owner_id AS "providerId"',
        's.address AS address',
        's.phone AS phone',
        's.website AS website',
        'ST_Y(s.base_location::geometry) AS latitude',
        'ST_X(s.base_location::geometry) AS longitude',
        's.created_at AS "createdAt"',
        's.updated_at AS "updatedAt"',
      ])
      .from('services', 's')
      .leftJoin('service_presence', 'sp', 'sp.service_id = s.id')
      .leftJoin('users', 'u', 'u.id = s.owner_id')
      .leftJoin('user_profiles', 'p', 'p.user_id = u.id')
      .leftJoin('service_types', 'st', 'st.id = s.service_type_id')
      .leftJoin('service_categories', 'c', 'c.id = st.category_id')
      .where('s.id = :id AND s.deleted_at IS NULL', { id });

    const raw = await query.getRawOne();
    if (!raw) {
      throw new NotFoundException(`Dịch vụ #${id} không tồn tại`);
    }

    const pendingRev = await this.revisionRepo.findOne({
      where: { serviceId: id, status: RevisionStatus.PENDING },
      order: { createdAt: 'DESC' },
    });

    const moderationEvents = await this.dataSource.query(
      `SELECT
         id,
         action,
         reason,
         suspended_until AS "suspendedUntil",
         acted_by AS "actedBy",
         created_at AS "createdAt"
       FROM service_moderation_events
       WHERE service_id = $1
       ORDER BY created_at DESC`,
      [id],
    );

    return {
      id: raw.id,
      name: raw.name,
      description: raw.description || undefined,
      avatarUrl: raw.avatarUrl || undefined,
      coverImageUrl: raw.backgroundUrl || raw.coverImageUrl || undefined,
      backgroundUrl: raw.backgroundUrl || undefined,
      approvalStatus: raw.approvalStatus,
      operatingStatus: raw.operatingStatus,
      categoryId: raw.categoryId || undefined,
      categoryName: raw.categoryName || undefined,
      categorySlug: raw.categorySlug || undefined,
      serviceTypeId: raw.serviceTypeId || undefined,
      serviceTypeName: raw.serviceTypeName || undefined,
      serviceTypeSlug: raw.serviceTypeSlug || undefined,
      providerName: raw.providerName || undefined,
      providerEmail: raw.providerEmail || undefined,
      providerPhone: raw.providerPhone || undefined,
      providerId: raw.providerId || undefined,
      address: raw.address || undefined,
      phone: raw.phone || undefined,
      website: raw.website || undefined,
      latitude: raw.latitude != null ? Number(raw.latitude) : undefined,
      longitude: raw.longitude != null ? Number(raw.longitude) : undefined,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
      rejectionReason: raw.rejectionReason || undefined,
      suspendedUntil: raw.suspendedUntil || undefined,
      pausedUntil: raw.pausedUntil || undefined,
      hasPendingRevision: Boolean(pendingRev),
      moderationEvents: moderationEvents || [],
      pendingRevision: pendingRev
        ? {
            id: pendingRev.id,
            revisionStatus: pendingRev.status,
            changedFields: {
              name: pendingRev.name,
              description: pendingRev.description,
              avatarUrl: pendingRev.avatarUrl,
              backgroundUrl: pendingRev.backgroundUrl,
              phone: pendingRev.phone,
              address: pendingRev.address,
              baseLocation: pendingRev.baseLocation,
              website: pendingRev.website,
            },
            submittedAt: pendingRev.createdAt.toISOString(),
          }
        : undefined,
    };
  }

  /**
   * Lấy lịch sử kiểm duyệt (SERVICE_MODERATION_EVENT) của một dịch vụ
   */
  async getModerationEvents(serviceId: string) {
    return this.dataSource.query(
      `SELECT
         me.id,
         me.action,
         me.reason,
         me.suspended_until AS "suspendedUntil",
         me.acted_by AS "actedBy",
         u.email AS "actedByEmail",
         p.full_name AS "actedByName",
         me.created_at AS "createdAt"
       FROM service_moderation_events me
       LEFT JOIN users u ON u.id::text = me.acted_by::text
       LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE me.service_id::text = $1::text
       ORDER BY me.created_at DESC`,
      [serviceId],
    );
  }

  /**
   * Phê duyệt dịch vụ thật (tự động phân biệt dịch vụ mới hay bản sửa đổi)
   */
  async approveService(id: string, adminId: string) {
    const pendingRev = await this.revisionRepo.findOne({
      where: { serviceId: id, status: RevisionStatus.PENDING },
      order: { createdAt: 'DESC' },
    });
    if (pendingRev) {
      return this.servicesService.approveRevision(id, pendingRev.id, adminId);
    }
    return this.servicesService.approveService(id, adminId);
  }

  /**
   * Từ chối dịch vụ thật (tự động phân biệt dịch vụ mới hay bản sửa đổi)
   */
  async rejectService(id: string, adminId: string, dto: AdminRejectServiceDto) {
    const pendingRev = await this.revisionRepo.findOne({
      where: { serviceId: id, status: RevisionStatus.PENDING },
      order: { createdAt: 'DESC' },
    });
    if (pendingRev) {
      return this.servicesService.rejectRevision(id, pendingRev.id, adminId, {
        rejectionReason: dto.reason,
      });
    }
    return this.servicesService.rejectService(id, adminId, {
      rejectionReason: dto.reason,
    });
  }

  /**
   * Đình chỉ dịch vụ vi phạm bởi Admin
   */
  async suspendService(id: string, adminId: string, reason: string, suspendedUntil?: Date | string) {
    return this.servicesService.suspendService(id, adminId, {
      suspensionReason: reason,
      suspendedUntil: suspendedUntil ? new Date(suspendedUntil) : undefined,
    });
  }

  /**
   * Mở lại dịch vụ đã bị đình chỉ bởi Admin
   */
  async unsuspendService(id: string, adminId: string) {
    return this.servicesService.unsuspendService(id, adminId);
  }

  /**
   * Xóa mềm dịch vụ bởi Admin
   */
  async deleteService(id: string, adminId: string) {
    return this.servicesService.deleteServiceByAdmin(id, adminId);
  }

  /**
   * Thay đổi trạng thái vận hành dịch vụ bởi Admin
   */
  async updateOperatingStatus(id: string, adminId: string, status: OperatingStatus) {
    return this.servicesService.updateOperatingStatusByAdmin(id, adminId, status);
  }

  /**
   * Lấy danh sách người dùng thực tế (phân trang, bộ lọc, tìm kiếm)
   */
  async getUsers(dto: AdminQueryUsersDto) {
    const page = Math.max(1, Number(dto.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(dto.limit) || 10));

    const query = this.userRepo
      .createQueryBuilder('u')
      .leftJoinAndSelect('u.profile', 'p')
      .leftJoinAndSelect('u.security', 's')
      .where('u.deletedAt IS NULL');

    if (dto.role) {
      query.andWhere('u.role = :role', { role: dto.role });
    }
    if (dto.status) {
      query.andWhere('u.status = :status', { status: dto.status });
    }
    if (dto.search) {
      query.andWhere(
        '(p.fullName ILIKE :search OR u.email ILIKE :search OR p.phone ILIKE :search)',
        { search: `%${dto.search.trim()}%` },
      );
    }

    const total = await query.getCount();
    query.offset((page - 1) * limit).limit(limit).orderBy('u.createdAt', 'DESC');

    const users = await query.getMany();
    const data = users.map((u) => ({
      id: u.id,
      email: u.email,
      phone: u.profile?.phone ?? null,
      fullName: u.profile?.fullName ?? '',
      avatarUrl: u.profile?.avatarUrl ?? null,
      role: u.role,
      status: u.status,
      createdAt: u.createdAt.toISOString(),
      updatedAt: u.updatedAt.toISOString(),
    }));

    return {
      data,
      total,
      page,
      limit,
    };
  }

  /**
   * Lấy chi tiết người dùng thực tế
   */
  async getUserById(id: string) {
    const user = await this.userRepo.findOne({
      where: { id },
      relations: { profile: true, security: true },
    });
    if (!user) {
      throw new NotFoundException(`Người dùng #${id} không tồn tại`);
    }

    return {
      id: user.id,
      email: user.email,
      phone: user.profile?.phone ?? null,
      fullName: user.profile?.fullName ?? '',
      avatarUrl: user.profile?.avatarUrl ?? null,
      role: user.role,
      status: user.status,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    };
  }

  /**
   * Khóa tài khoản người dùng thật
   */
  async lockUser(id: string, adminId: string) {
    const user = await this.userRepo.findOne({
      where: { id },
      relations: { security: true },
    });
    if (!user) {
      throw new NotFoundException(`Người dùng #${id} không tồn tại`);
    }
    if (user.role === UserRole.ADMIN) {
      throw new BadRequestException('Không thể khóa tài khoản Quản trị viên');
    }

    user.status = UserStatus.LOCKED;
    await this.userRepo.save(user);

    if (user.security) {
      user.security.lockedUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      user.security.lockedReason = 'Admin lock';
      user.security.lockedBy = adminId;
      await this.securityRepo.save(user.security);
    }

    const log = this.auditRepo.create({
      adminId,
      action: 'lock_user',
      targetType: 'users',
      targetId: id,
      metadata: { reason: 'Admin lock' },
    });
    await this.auditRepo.save(log);

    return { success: true, message: 'Đã khóa tài khoản thành công' };
  }

  /**
   * Mở khóa tài khoản người dùng thật
   */
  async unlockUser(id: string, adminId: string) {
    const user = await this.userRepo.findOne({
      where: { id },
      relations: { security: true },
    });
    if (!user) {
      throw new NotFoundException(`Người dùng #${id} không tồn tại`);
    }

    user.status = UserStatus.ACTIVE;
    await this.userRepo.save(user);

    if (user.security) {
      user.security.failedLoginCount = 0;
      user.security.lockedUntil = null;
      user.security.lockedReason = null;
      user.security.lockedBy = null;
      await this.securityRepo.save(user.security);
    }

    const log = this.auditRepo.create({
      adminId,
      action: 'unlock_user',
      targetType: 'users',
      targetId: id,
      metadata: null,
    });
    await this.auditRepo.save(log);

    return { success: true, message: 'Đã mở khóa tài khoản thành công' };
  }
}

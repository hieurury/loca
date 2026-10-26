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
import { ServiceCategoryEntity } from '../services/entities/service-category.entity.js';
import { ServiceTypeEntity } from '../services/entities/service-type.entity.js';
import { ConfigModuleEntity } from '../services/entities/config-module.entity.js';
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
  UpdateUserRoleDto,
  CreateCategoryDto,
  UpdateCategoryDto,
  CreateServiceTypeDto,
  UpdateServiceTypeDto,
  CreateConfigModuleDto,
  UpdateConfigModuleDto,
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
    @InjectRepository(ServiceCategoryEntity)
    private readonly categoryRepo: Repository<ServiceCategoryEntity>,
    @InjectRepository(ServiceTypeEntity)
    private readonly serviceTypeRepo: Repository<ServiceTypeEntity>,
    @InjectRepository(ConfigModuleEntity)
    private readonly configModuleRepo: Repository<ConfigModuleEntity>,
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
        's.published_profile_id AS "publishedProfileId"',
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
        'ST_Y(COALESCE(sp.live_location::geometry, s.base_location::geometry)) AS latitude',
        'ST_X(COALESCE(sp.live_location::geometry, s.base_location::geometry)) AS longitude',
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
        's.published_profile_id AS "publishedProfileId"',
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
      publishedProfileId: raw.publishedProfileId,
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
       LEFT JOIN users u ON u.id = me.acted_by
       LEFT JOIN user_profiles p ON p.user_id = u.id
       WHERE me.service_id = $1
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

  /**
   * Xóa tài khoản người dùng (soft delete + set status DEACTIVATED)
   */
  async deleteUser(id: string, adminId: string) {
    if (id === adminId) {
      throw new BadRequestException('Không thể tự xóa tài khoản của chính mình');
    }

    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException(`Người dùng #${id} không tồn tại`);
    }

    if (user.role === UserRole.ADMIN) {
      throw new BadRequestException('Không thể xóa tài khoản Quản trị viên');
    }

    user.status = UserStatus.DEACTIVATED;
    await this.userRepo.save(user);
    await this.userRepo.softDelete(id);

    const log = this.auditRepo.create({
      adminId,
      action: 'delete_user',
      targetType: 'users',
      targetId: id,
      metadata: null,
    });
    await this.auditRepo.save(log);

    return { success: true, message: 'Đã xóa người dùng thành công' };
  }

  /**
   * Cập nhật vai trò người dùng (USER | ADMIN)
   */
  async updateUserRole(id: string, adminId: string, role: UserRole) {
    if (id === adminId) {
      throw new BadRequestException('Không thể tự thay đổi vai trò của chính mình');
    }

    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException(`Người dùng #${id} không tồn tại`);
    }

    const oldRole = user.role;
    user.role = role;
    const updated = await this.userRepo.save(user);

    const log = this.auditRepo.create({
      adminId,
      action: 'update_user_role',
      targetType: 'users',
      targetId: id,
      metadata: { oldRole, newRole: role },
    });
    await this.auditRepo.save(log);

    return {
      success: true,
      message: 'Cập nhật vai trò người dùng thành công',
      user: {
        id: updated.id,
        email: updated.email,
        role: updated.role,
        status: updated.status,
      },
    };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // CRUD Service Categories
  // ─────────────────────────────────────────────────────────────────────────────

  async getCategories() {
    return this.categoryRepo.find({
      order: { sortOrder: 'ASC', createdAt: 'ASC' },
      relations: { serviceTypes: true },
    });
  }

  async getCategoryById(id: string) {
    const category = await this.categoryRepo.findOne({
      where: { id },
      relations: { serviceTypes: true },
    });
    if (!category) {
      throw new NotFoundException(`Danh mục #${id} không tồn tại`);
    }
    return category;
  }

  async createCategory(dto: CreateCategoryDto, adminId: string) {
    const existing = await this.categoryRepo.findOne({ where: { slug: dto.slug } });
    if (existing) {
      throw new BadRequestException(`Slug '${dto.slug}' đã tồn tại`);
    }

    const category = this.categoryRepo.create({
      slug: dto.slug,
      name: dto.name,
      description: dto.description ?? null,
      isActive: dto.isActive !== undefined ? dto.isActive : true,
      sortOrder: dto.sortOrder ?? 99,
    });
    const saved = await this.categoryRepo.save(category);

    const log = this.auditRepo.create({
      adminId,
      action: 'create_service_category',
      targetType: 'service_categories',
      targetId: saved.id,
      metadata: { name: saved.name, slug: saved.slug },
    });
    await this.auditRepo.save(log);

    return saved;
  }

  async updateCategory(id: string, dto: UpdateCategoryDto, adminId: string) {
    const category = await this.categoryRepo.findOne({ where: { id } });
    if (!category) {
      throw new NotFoundException(`Danh mục #${id} không tồn tại`);
    }

    if (dto.slug && dto.slug !== category.slug) {
      const existing = await this.categoryRepo.findOne({ where: { slug: dto.slug } });
      if (existing) {
        throw new BadRequestException(`Slug '${dto.slug}' đã tồn tại`);
      }
      category.slug = dto.slug;
    }

    if (dto.name !== undefined) category.name = dto.name;
    if (dto.description !== undefined) category.description = dto.description ?? null;
    if (dto.isActive !== undefined) category.isActive = dto.isActive;
    if (dto.sortOrder !== undefined) category.sortOrder = dto.sortOrder;

    const saved = await this.categoryRepo.save(category);

    const log = this.auditRepo.create({
      adminId,
      action: 'update_service_category',
      targetType: 'service_categories',
      targetId: id,
      metadata: { changes: dto },
    });
    await this.auditRepo.save(log);

    return saved;
  }

  async deleteCategory(id: string, adminId: string) {
    const category = await this.categoryRepo.findOne({
      where: { id },
      relations: { serviceTypes: true },
    });
    if (!category) {
      throw new NotFoundException(`Danh mục #${id} không tồn tại`);
    }

    if (category.serviceTypes && category.serviceTypes.length > 0) {
      throw new BadRequestException('Danh mục đang chứa loại hình dịch vụ, không thể xóa');
    }

    await this.categoryRepo.remove(category);

    const log = this.auditRepo.create({
      adminId,
      action: 'delete_service_category',
      targetType: 'service_categories',
      targetId: id,
      metadata: { name: category.name, slug: category.slug },
    });
    await this.auditRepo.save(log);

    return { success: true, message: 'Đã xóa danh mục thành công' };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // CRUD Service Types
  // ─────────────────────────────────────────────────────────────────────────────

  async getServiceTypes(categoryId?: string) {
    const whereClause: any = {};
    if (categoryId) {
      whereClause.categoryId = categoryId;
    }
    return this.serviceTypeRepo.find({
      where: whereClause,
      order: { sortOrder: 'ASC' },
      relations: { category: true, serviceTypeModules: { configModule: true } },
    });
  }

  async getServiceTypeById(id: string) {
    const serviceType = await this.serviceTypeRepo.findOne({
      where: { id },
      relations: { category: true, serviceTypeModules: { configModule: true } },
    });
    if (!serviceType) {
      throw new NotFoundException(`Loại hình dịch vụ #${id} không tồn tại`);
    }
    return serviceType;
  }

  async createServiceType(dto: CreateServiceTypeDto, adminId: string) {
    const category = await this.categoryRepo.findOne({ where: { id: dto.categoryId } });
    if (!category) {
      throw new NotFoundException(`Danh mục #${dto.categoryId} không tồn tại`);
    }

    const existing = await this.serviceTypeRepo.findOne({ where: { slug: dto.slug } });
    if (existing) {
      throw new BadRequestException(`Slug '${dto.slug}' đã tồn tại`);
    }

    const serviceType = this.serviceTypeRepo.create({
      categoryId: dto.categoryId,
      slug: dto.slug,
      name: dto.name,
      description: dto.description ?? null,
      isActive: dto.isActive !== undefined ? dto.isActive : true,
      sortOrder: dto.sortOrder ?? 99,
    });
    const saved = await this.serviceTypeRepo.save(serviceType);

    const log = this.auditRepo.create({
      adminId,
      action: 'create_service_type',
      targetType: 'service_types',
      targetId: saved.id,
      metadata: { name: saved.name, slug: saved.slug, categoryId: dto.categoryId },
    });
    await this.auditRepo.save(log);

    return saved;
  }

  async updateServiceType(id: string, dto: UpdateServiceTypeDto, adminId: string) {
    const serviceType = await this.serviceTypeRepo.findOne({ where: { id } });
    if (!serviceType) {
      throw new NotFoundException(`Loại hình dịch vụ #${id} không tồn tại`);
    }

    if (dto.categoryId && dto.categoryId !== serviceType.categoryId) {
      const category = await this.categoryRepo.findOne({ where: { id: dto.categoryId } });
      if (!category) {
        throw new NotFoundException(`Danh mục #${dto.categoryId} không tồn tại`);
      }
      serviceType.categoryId = dto.categoryId;
    }

    if (dto.slug && dto.slug !== serviceType.slug) {
      const existing = await this.serviceTypeRepo.findOne({ where: { slug: dto.slug } });
      if (existing) {
        throw new BadRequestException(`Slug '${dto.slug}' đã tồn tại`);
      }
      serviceType.slug = dto.slug;
    }

    if (dto.name !== undefined) serviceType.name = dto.name;
    if (dto.description !== undefined) serviceType.description = dto.description ?? null;
    if (dto.isActive !== undefined) serviceType.isActive = dto.isActive;
    if (dto.sortOrder !== undefined) serviceType.sortOrder = dto.sortOrder;

    const saved = await this.serviceTypeRepo.save(serviceType);

    const log = this.auditRepo.create({
      adminId,
      action: 'update_service_type',
      targetType: 'service_types',
      targetId: id,
      metadata: { changes: dto },
    });
    await this.auditRepo.save(log);

    return saved;
  }

  async deleteServiceType(id: string, adminId: string) {
    const serviceType = await this.serviceTypeRepo.findOne({ where: { id } });
    if (!serviceType) {
      throw new NotFoundException(`Loại hình dịch vụ #${id} không tồn tại`);
    }

    const serviceCount = await this.serviceRepo.count({ where: { serviceTypeId: id } });
    if (serviceCount > 0) {
      throw new BadRequestException(`Loại hình này đang được sử dụng bởi ${serviceCount} dịch vụ, không thể xóa`);
    }

    await this.serviceTypeRepo.remove(serviceType);

    const log = this.auditRepo.create({
      adminId,
      action: 'delete_service_type',
      targetType: 'service_types',
      targetId: id,
      metadata: { name: serviceType.name, slug: serviceType.slug },
    });
    await this.auditRepo.save(log);

    return { success: true, message: 'Đã xóa loại hình dịch vụ thành công' };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // CRUD Config Modules
  // ─────────────────────────────────────────────────────────────────────────────

  async getConfigModules() {
    return this.configModuleRepo.find({
      order: { sortOrder: 'ASC' },
    });
  }

  async getConfigModuleById(id: string) {
    const module = await this.configModuleRepo.findOne({ where: { id } });
    if (!module) {
      throw new NotFoundException(`Config module #${id} không tồn tại`);
    }
    return module;
  }

  async createConfigModule(dto: CreateConfigModuleDto, adminId: string) {
    const existing = await this.configModuleRepo.findOne({ where: { code: dto.code } });
    if (existing) {
      throw new BadRequestException(`Code '${dto.code}' đã tồn tại`);
    }

    const module = this.configModuleRepo.create({
      code: dto.code,
      name: dto.name,
      description: dto.description ?? null,
      isActive: dto.isActive !== undefined ? dto.isActive : true,
      sortOrder: dto.sortOrder ?? 99,
    });
    const saved = await this.configModuleRepo.save(module);

    const log = this.auditRepo.create({
      adminId,
      action: 'create_config_module',
      targetType: 'config_modules',
      targetId: saved.id,
      metadata: { name: saved.name, code: saved.code },
    });
    await this.auditRepo.save(log);

    return saved;
  }

  async updateConfigModule(id: string, dto: UpdateConfigModuleDto, adminId: string) {
    const module = await this.configModuleRepo.findOne({ where: { id } });
    if (!module) {
      throw new NotFoundException(`Config module #${id} không tồn tại`);
    }

    if (dto.code && dto.code !== module.code) {
      const existing = await this.configModuleRepo.findOne({ where: { code: dto.code } });
      if (existing) {
        throw new BadRequestException(`Code '${dto.code}' đã tồn tại`);
      }
      module.code = dto.code;
    }

    if (dto.name !== undefined) module.name = dto.name;
    if (dto.description !== undefined) module.description = dto.description ?? null;
    if (dto.isActive !== undefined) module.isActive = dto.isActive;
    if (dto.sortOrder !== undefined) module.sortOrder = dto.sortOrder;

    const saved = await this.configModuleRepo.save(module);

    const log = this.auditRepo.create({
      adminId,
      action: 'update_config_module',
      targetType: 'config_modules',
      targetId: id,
      metadata: { changes: dto },
    });
    await this.auditRepo.save(log);

    return saved;
  }

  async deleteConfigModule(id: string, adminId: string) {
    const module = await this.configModuleRepo.findOne({ where: { id } });
    if (!module) {
      throw new NotFoundException(`Config module #${id} không tồn tại`);
    }

    await this.configModuleRepo.remove(module);

    const log = this.auditRepo.create({
      adminId,
      action: 'delete_config_module',
      targetType: 'config_modules',
      targetId: id,
      metadata: { name: module.name, code: module.code },
    });
    await this.auditRepo.save(log);

    return { success: true, message: 'Đã xóa config module thành công' };
  }
}


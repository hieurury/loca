import {
  Injectable,
  Inject,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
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
import { ServiceModuleConfigEntity } from '../service-requests/entities/service-module-config.entity.js';
import { ServiceTypeModuleEntity } from '../services/entities/service-type-module.entity.js';
import { ConfigModuleEntity } from '../services/entities/config-module.entity.js';
import { AdminAuditLogEntity } from '../auth/entities/admin-audit-log.entity.js';
import { ServicesService } from '../services/services.service.js';
import {
  ApprovalStatus,
  OperatingStatus,
  RevisionStatus,
} from '../services/enums/services.enums.js';
import { UserRole, UserStatus } from '../auth/enums/auth.enums.js';
import { emitUserSessionsRevoked } from '../auth/session-events.js';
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
  UpdateTypeModuleDto,
} from './dto/admin.dto.js';

export interface AdminPendingQueues {
  pendingServices: number;
  pendingRevisions: number;
  pendingApprovals: number;
  feedbackReports: number | null;
  connectionReports: number | null;
  tourismReports: number | null;
  bookingIncidents: number | null;
}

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
  unresolvedReports: number | null;
  queues?: AdminPendingQueues;
}

const assignableModuleCodes = new Set(['ride_hailing', 'order_food', 'delivery', 'booking_service', 'technical_assistance']);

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

  async getAuditLogs(pageInput?: string, limitInput?: string, action?: string, targetType?: string) {
    const page = Math.max(1, Math.min(100000, Math.floor(Number(pageInput) || 1)));
    const limit = Math.max(1, Math.min(100, Math.floor(Number(limitInput) || 25)));
    const query = this.auditRepo.createQueryBuilder('log')
      .orderBy('log.createdAt', 'DESC').addOrderBy('log.id', 'DESC')
      .skip((page - 1) * limit).take(limit);
    if (action?.trim()) query.andWhere('log.action = :action', { action: action.trim().slice(0, 100) });
    if (targetType?.trim()) query.andWhere('log.targetType = :targetType', { targetType: targetType.trim().slice(0, 50) });
    const [rows, total] = await query.getManyAndCount();
    const adminIds = [...new Set(rows.map(r => r.adminId).filter(Boolean))];
    const adminNames = new Map<string, string>();
    if (adminIds.length && typeof this.dataSource?.query === 'function') {
      const nameRows = await this.dataSource.query(
        `SELECT u.id, COALESCE(NULLIF(TRIM(p.full_name),''), u.email) AS name
         FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id
         WHERE u.id = ANY($1::uuid[])`,
        [adminIds],
      ).catch(() => []);
      for (const nr of nameRows || []) {
        if (nr?.id && nr?.name) adminNames.set(String(nr.id), String(nr.name));
      }
    }
    // Only expose audit fields intended for operators. Never forward arbitrary metadata.
    const data = rows.map(row => ({
      id: row.id, adminId: row.adminId,
      adminName: row.adminId ? (adminNames.get(row.adminId) || undefined) : undefined,
      action: row.action,
      deletedActorRefs: row.deletedActorRefs ?? {},
      targetType: row.targetType, targetId: row.targetId, createdAt: row.createdAt,
      metadata: this.auditMetadata(row.metadata),
    }));
    return { data, total, page, limit };
  }

  private auditMetadata(input: Record<string, unknown> | null) {
    if (!input) return null;
    const safe: Record<string, unknown> = {};
    if (typeof input.reason === 'string') safe.reason = input.reason;
    if (typeof input.outcome === 'string') safe.outcome = input.outcome;
    if (typeof input.sanction === 'string') safe.sanction = input.sanction;
    for (const key of ['oldRole', 'newRole']) if (input[key] === UserRole.USER || input[key] === UserRole.ADMIN) safe[key] = input[key];
    for (const key of ['previousEnabled', 'isEnabled']) if (typeof input[key] === 'boolean') safe[key] = input[key];
    return Object.keys(safe).length ? safe : null;
  }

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
      FROM service_profiles p
      JOIN services s ON s.id=p.service_id
      WHERE p.status = 'PENDING' AND s.deleted_at IS NULL AND s.approval_status <> 'PENDING'
    `);

    const pendingRequests =
      (serviceStats?.pending || 0) + (revisionStats?.pending || 0);

    // Never present an incomplete queue as zero when an optional schema is absent.
    const [reportSchemas] = await this.dataSource.query(`
      SELECT
        to_regclass('feedback.reports') IS NOT NULL AS feedback_ready,
        to_regclass('connection_workflows.reports') IS NOT NULL AS connection_ready,
        to_regclass('public.tourism_place_reports') IS NOT NULL AS tourism_ready,
        (to_regclass('booking.cancellations') IS NOT NULL AND to_regclass('booking.violations') IS NOT NULL) AS booking_ready,
        (to_regclass('feedback.reports') IS NOT NULL
          AND to_regclass('connection_workflows.reports') IS NOT NULL
          AND to_regclass('public.tourism_place_reports') IS NOT NULL) AS ready
    `);
    let unresolvedReports: number | null = null;
    let feedbackReports: number | null = null;
    let connectionReports: number | null = null;
    let tourismReports: number | null = null;
    let bookingIncidents: number | null = null;
    if (reportSchemas?.ready === true) {
      const [reportStats] = await this.dataSource.query(`
        SELECT
          (SELECT count(*) FROM feedback.reports WHERE status IN ('OPEN','APPEALED'))::int AS feedback_reports,
          (SELECT count(*) FROM connection_workflows.reports WHERE status IN ('OPEN','RESPONDED','APPEALED'))::int AS connection_reports,
          (SELECT count(*) FROM public.tourism_place_reports WHERE status IN ('PENDING','IN_REVIEW'))::int AS tourism_reports,
          (
            (SELECT count(*) FROM feedback.reports WHERE status IN ('OPEN','APPEALED'))
            + (SELECT count(*) FROM connection_workflows.reports WHERE status IN ('OPEN','APPEALED'))
            + (SELECT count(*) FROM public.tourism_place_reports WHERE status IN ('PENDING','IN_REVIEW'))
          )::int AS total
      `);
      unresolvedReports = reportStats?.total ?? null;
      if (reportStats?.feedback_reports !== undefined) feedbackReports = reportStats.feedback_reports;
      if (reportStats?.connection_reports !== undefined) connectionReports = reportStats.connection_reports;
      if (reportStats?.tourism_reports !== undefined) tourismReports = reportStats.tourism_reports;
    }
    if (reportSchemas?.booking_ready === true) {
      const [incidentStats] = await this.dataSource.query(`
        SELECT count(*)::int AS pending
        FROM booking.cancellations c
        WHERE COALESCE((c.data->>'afterMatching')::boolean, false) = true
          AND NOT EXISTS (SELECT 1 FROM booking.violations v WHERE v.request_id = c.request_id)
      `);
      bookingIncidents = incidentStats?.pending ?? 0;
    }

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
      unresolvedReports,
      queues: {
        pendingServices: serviceStats?.pending || 0,
        pendingRevisions: revisionStats?.pending || 0,
        pendingApprovals: pendingRequests,
        feedbackReports,
        connectionReports,
        tourismReports,
        bookingIncidents,
      },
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
        `CASE WHEN pub.base_location IS NULL AND s.base_location IS NULL THEN 'mobile' ELSE 'fixed' END AS "locationType"`,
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
        'sp.location_updated_at AS "locationUpdatedAt"',
        's.is_active AS "isActive"',
        `pub.connection_details->>'vehicleType' AS "vehicleType"`,
        'sp.paused_until AS "pausedUntil"',
        's.suspended_until AS "suspendedUntil"',
        'ST_Y(COALESCE(sp.live_location::geometry, s.base_location::geometry)) AS latitude',
        'ST_X(COALESCE(sp.live_location::geometry, s.base_location::geometry)) AS longitude',
        's.created_at AS "createdAt"',
        's.updated_at AS "updatedAt"',
        `EXISTS (SELECT 1 FROM service_profiles sr WHERE sr.service_id = s.id AND sr.status = 'PENDING') AS "hasPendingRevision"`,
      ])
      .from('services', 's')
      .leftJoin('service_presence', 'sp', 'sp.service_id = s.id')
      .leftJoin('service_profiles', 'pub', 'pub.id = s.published_profile_id')
      .leftJoin('users', 'u', 'u.id = s.owner_id')
      .leftJoin('user_profiles', 'p', 'p.user_id = u.id')
      .leftJoin('service_types', 'st', 'st.id = s.service_type_id')
      .leftJoin('service_categories', 'c', 'c.id = st.category_id')
      .where('s.deleted_at IS NULL');

    if (dto.review === 'pending') {
      query.andWhere("(s.approval_status = 'PENDING' OR EXISTS (SELECT 1 FROM service_profiles pending WHERE pending.service_id=s.id AND pending.status='PENDING'))");
    }
    if (dto.approvalStatus) {
      query.andWhere('s.approval_status = :approvalStatus', {
        approvalStatus: dto.approvalStatus,
      });
    }
    if (dto.operatingStatus) {
      query.andWhere("COALESCE(sp.status, 'OFFLINE') = :operatingStatus", {
        operatingStatus: dto.operatingStatus,
      });
    }
    if (dto.categoryId) {
      query.andWhere('c.id = :categoryId', {
        categoryId: dto.categoryId,
      });
    }
    if (dto.serviceTypeId) query.andWhere('st.id = :serviceTypeId', {serviceTypeId:dto.serviceTypeId});
    if (dto.locationType) query.andWhere(`(CASE WHEN pub.base_location IS NULL AND s.base_location IS NULL THEN 'mobile' ELSE 'fixed' END) = :locationType`, {locationType:dto.locationType});
    if (dto.search) {
      query.andWhere(
        '(s.name ILIKE :search OR s.address ILIKE :search OR s.phone ILIKE :search OR p.phone ILIKE :search OR p.full_name ILIKE :search OR u.email ILIKE :search)',
        { search: `%${dto.search.trim()}%` },
      );
    }

    const total = await query.getCount();
    query
      .offset((page - 1) * limit)
      .limit(limit)
      .orderBy('s.created_at', 'DESC');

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
      locationUpdatedAt: item.locationUpdatedAt || undefined,
      isActive: Boolean(item.isActive),
      vehicleType: item.vehicleType || undefined,
      pausedUntil: item.pausedUntil || undefined,
      approvalStatus: item.approvalStatus,
      operatingStatus: item.operatingStatus,
      locationType: item.locationType,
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
        's.suspended_at AS "suspendedAt"',
        'sp.location_updated_at AS "locationUpdatedAt"',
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
        'ST_Y(COALESCE(sp.live_location::geometry, s.base_location::geometry)) AS latitude',
        'ST_X(COALESCE(sp.live_location::geometry, s.base_location::geometry)) AS longitude',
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

    const current = await this.servicesService.getServiceById(id, undefined, UserRole.ADMIN);
    const hasProfilePending = Boolean(current.pendingProfile?.id);
    const effectivePendingRev =
      !hasProfilePending && current.hasPendingRevision ? pendingRev : null;
    return {
      id: raw.id,
      isActive: current.isActive,
      online: current.online,
      locationType: current.locationType,
      locationUpdatedAt: raw.locationUpdatedAt || undefined,
      modules: current.modules,
      enabledModules: current.enabledModules,
      connectionDetails: current.connectionDetails,
      pendingProfile: current.pendingProfile,
      suspendedAt: raw.suspendedAt || undefined,
      suspensionReason: moderationEvents.find((event: { action: string }) => event.action.toUpperCase() === 'SUSPENDED')?.reason,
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
      hasPendingRevision: Boolean(current.hasPendingRevision),
      moderationEvents: moderationEvents || [],
      pendingRevision: effectivePendingRev
        ? {
            id: effectivePendingRev.id,
            revisionStatus: effectivePendingRev.status,
            changedFields: {
              name: effectivePendingRev.name,
              description: effectivePendingRev.description,
              avatarUrl: effectivePendingRev.avatarUrl,
              backgroundUrl: effectivePendingRev.backgroundUrl,
              phone: effectivePendingRev.phone,
              address: effectivePendingRev.address,
              baseLocation: effectivePendingRev.baseLocation,
              website: effectivePendingRev.website,
            },
            submittedAt: effectivePendingRev.createdAt.toISOString(),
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
    const current = await this.servicesService.getServiceById(
      id,
      undefined,
      UserRole.ADMIN,
    );
    if (
      current.approvalStatus !== ApprovalStatus.PENDING &&
      current.pendingProfile?.id
    ) {
      return this.servicesService.approveRevision(
        id,
        current.pendingProfile.id,
        adminId,
      );
    }
    if (current.approvalStatus === ApprovalStatus.PENDING) {
      return this.servicesService.approveService(id, adminId);
    }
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
    const current = await this.servicesService.getServiceById(
      id,
      undefined,
      UserRole.ADMIN,
    );
    if (
      current.approvalStatus !== ApprovalStatus.PENDING &&
      current.pendingProfile?.id
    ) {
      return this.servicesService.rejectRevision(
        id,
        current.pendingProfile.id,
        adminId,
        {
          rejectionReason: dto.reason,
        },
      );
    }
    if (current.approvalStatus === ApprovalStatus.PENDING) {
      return this.servicesService.rejectService(id, adminId, {
        rejectionReason: dto.reason,
      });
    }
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
  async suspendService(
    id: string,
    adminId: string,
    reason: string,
    suspendedUntil?: Date | string,
  ) {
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
  async updateOperatingStatus(
    id: string,
    adminId: string,
    status: OperatingStatus,
  ) {
    return this.servicesService.updateOperatingStatusByAdmin(
      id,
      adminId,
      status,
    );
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
    query
      .offset((page - 1) * limit)
      .limit(limit)
      .orderBy('u.createdAt', 'DESC');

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

    const ownedServices = await this.dataSource.query(
      `SELECT id, name, avatar_url AS "avatarUrl", approval_status AS "approvalStatus"
       FROM services WHERE owner_id = $1 AND deleted_at IS NULL
       ORDER BY created_at DESC, id`,
      [id],
    );
    return {
      ownedServices,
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
    return this.dataSource.transaction(async manager => {
      await this.lockAccountAdministration(manager, adminId);
      const users = manager.getRepository(UserEntity);
      const user = await users.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!user) throw new NotFoundException(`Người dùng #${id} không tồn tại`);
      if (id === adminId || user.role === UserRole.ADMIN) throw new BadRequestException('Không thể khóa tài khoản Quản trị viên');
      const securityRepository = manager.getRepository(UserSecurityEntity);
      const security = await securityRepository.findOne({ where: { userId: id }, lock: { mode: 'pessimistic_write' } });
      if (!security) throw new ConflictException('Thiếu hồ sơ bảo mật; chưa thể khóa tài khoản an toàn');
      user.status = UserStatus.LOCKED;
      await users.save(user);
      security.lockedUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      security.lockedReason = 'Admin lock';
      security.lockedBy = adminId;
      await securityRepository.save(security);
      if (typeof manager.query === 'function') {
        try {
          await manager.query('UPDATE refresh_tokens SET revoked_at = clock_timestamp() WHERE user_id = $1 AND revoked_at IS NULL', [id]);
          const res = await manager.query("SELECT to_regclass('booking.push_devices') IS NOT NULL AS ready");
          if (res?.[0]?.ready) {
            await manager.query('DELETE FROM booking.push_devices WHERE user_id = $1', [id]);
          }
        } catch { /* ignore in unit mocks */ }
      }
      emitUserSessionsRevoked(id);
      const audit = manager.getRepository(AdminAuditLogEntity);
      await audit.save(audit.create({ adminId, action: 'lock_user', targetType: 'users', targetId: id, metadata: { reason: 'Admin lock' } }));
      return { success: true, message: 'Đã khóa tài khoản thành công' };
    });
  }

  async unlockUser(id: string, adminId: string) {
    return this.dataSource.transaction(async manager => {
      await this.lockAccountAdministration(manager, adminId);
      const users = manager.getRepository(UserEntity);
      const user = await users.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!user) throw new NotFoundException(`Người dùng #${id} không tồn tại`);
      user.status = UserStatus.ACTIVE;
      await users.save(user);
      const securityRepository = manager.getRepository(UserSecurityEntity);
      const security = await securityRepository.findOne({ where: { userId: id }, lock: { mode: 'pessimistic_write' } });
      if (security) {
        security.failedLoginCount = 0;
        security.lockedUntil = null;
        security.lockedReason = null;
        security.lockedBy = null;
        await securityRepository.save(security);
      }
      const audit = manager.getRepository(AdminAuditLogEntity);
      await audit.save(audit.create({ adminId, action: 'unlock_user', targetType: 'users', targetId: id, metadata: null }));
      return { success: true, message: 'Đã mở khóa tài khoản thành công' };
    });
  }

  /**
   * Xóa tài khoản người dùng (soft delete + set status DEACTIVATED)
   */
  async deleteUser(id: string, adminId: string, reason: string) {
    this.validateAccountReason(reason);
    if (id === adminId) throw new BadRequestException('Không thể tự xóa tài khoản của chính mình');
    return this.dataSource.transaction(async manager => {
      await this.lockAccountAdministration(manager, adminId);
      const users = manager.getRepository(UserEntity);
      const user = await users.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!user) throw new NotFoundException(`Người dùng #${id} không tồn tại`);
      if (user.role !== UserRole.USER) throw new BadRequestException('Không thể xóa tài khoản Quản trị viên');
      user.status = UserStatus.DEACTIVATED;
      await users.save(user);
      await users.softDelete(id);
      if (typeof manager.query === 'function') {
        try {
          await manager.query('UPDATE refresh_tokens SET revoked_at = clock_timestamp() WHERE user_id = $1 AND revoked_at IS NULL', [id]);
          const res = await manager.query("SELECT to_regclass('booking.push_devices') IS NOT NULL AS ready");
          if (res?.[0]?.ready) {
            await manager.query('DELETE FROM booking.push_devices WHERE user_id = $1', [id]);
          }
        } catch { /* ignore in unit mocks */ }
      }
      emitUserSessionsRevoked(id);
      const audit = manager.getRepository(AdminAuditLogEntity);
      await audit.save(audit.create({ adminId, action: 'delete_user', targetType: 'users', targetId: id,
        metadata: { reason: reason.trim() },
      }));
      return { success: true, message: 'Đã xóa mềm tài khoản; lịch sử liên quan được giữ nguyên' };
    });
  }

  private validateAccountReason(reason: unknown): asserts reason is string {
    if (typeof reason !== 'string' || !reason.trim() || reason.trim().length > 1000) {
      throw new BadRequestException('Cần lý do từ 1 đến 1000 ký tự');
    }
  }

  private async lockAccountAdministration(manager: import('typeorm').EntityManager, adminId: string) {
    // Role changes/deletions share one lock: the actor is re-read after prior decisions commit.
    await manager.query('SELECT pg_advisory_xact_lock(830180)');
    const actor = await manager.getRepository(UserEntity).findOne({
      where: { id: adminId, role: UserRole.ADMIN, status: UserStatus.ACTIVE },
      lock: { mode: 'pessimistic_read' },
    });
    if (!actor) throw new ForbiddenException('Cần quản trị viên đang hoạt động');
  }

  async updateUserRole(id: string, adminId: string, role: UserRole, reason: string, expectedRole?: UserRole) {
    this.validateAccountReason(reason);
    if (![UserRole.USER, UserRole.ADMIN].includes(role)) throw new BadRequestException('Vai trò không hợp lệ');
    if (id === adminId) throw new BadRequestException('Không thể tự thay đổi vai trò của chính mình');
    return this.dataSource.transaction(async manager => {
      await this.lockAccountAdministration(manager, adminId);
      const users = manager.getRepository(UserEntity);
      const user = await users.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!user) throw new NotFoundException(`Người dùng #${id} không tồn tại`);
      if (expectedRole !== undefined && user.role !== expectedRole) throw new ConflictException('Vai trò đã thay đổi; hãy tải lại tài khoản');
      const oldRole = user.role;
      if (oldRole === role) return { success: true, user: { id: user.id, role: user.role, status: user.status } };
      user.role = role;
      const updated = await users.save(user);
      const audit = manager.getRepository(AdminAuditLogEntity);
      await audit.save(audit.create({ adminId, action: 'update_user_role', targetType: 'users', targetId: id,
        metadata: { oldRole, newRole: role, reason: reason.trim() },
      }));
      return { success: true, message: 'Đã cập nhật vai trò', user: { id: updated.id, role: updated.role, status: updated.status } };
    });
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
    const existing = await this.categoryRepo.findOne({
      where: { slug: dto.slug },
    });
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
    return this.dataSource.transaction(async (manager) => {
      const category = await manager
        .getRepository(ServiceCategoryEntity)
        .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!category) {
        throw new NotFoundException(`Danh mục #${id} không tồn tại`);
      }

      if (dto.slug && dto.slug !== category.slug) {
        if (
          await manager
            .getRepository(ServiceTypeEntity)
            .exists({ where: { categoryId: id } })
        ) {
          throw new BadRequestException(
            'Danh mục đã có loại hình: không đổi mã phân loại; hãy đổi tên hiển thị hoặc lập phương án chuyển đổi riêng',
          );
        }
        const existing = await manager
          .getRepository(ServiceCategoryEntity)
          .findOne({ where: { slug: dto.slug } });
        if (existing) {
          throw new BadRequestException(`Slug '${dto.slug}' đã tồn tại`);
        }
        category.slug = dto.slug;
      }

      if (dto.name !== undefined) category.name = dto.name;
      if (dto.description !== undefined)
        category.description = dto.description ?? null;
      if (dto.isActive !== undefined) category.isActive = dto.isActive;
      if (dto.sortOrder !== undefined) category.sortOrder = dto.sortOrder;

      const saved = await manager
        .getRepository(ServiceCategoryEntity)
        .save(category);

      const log = manager.getRepository(AdminAuditLogEntity).create({
        adminId,
        action: 'update_service_category',
        targetType: 'service_categories',
        targetId: id,
        metadata: { changes: dto },
      });
      await manager.getRepository(AdminAuditLogEntity).save(log);

      return saved;
    });
  }

  async deleteCategory(id: string, adminId: string) {
    return this.dataSource.transaction(async (manager) => {
      const category = await manager.getRepository(ServiceCategoryEntity).findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!category) {
        throw new NotFoundException(`Danh mục #${id} không tồn tại`);
      }

      if (await manager.getRepository(ServiceTypeEntity).exists({ where: { categoryId: id } })) {
        throw new BadRequestException(
          'Danh mục đang chứa loại hình dịch vụ, không thể xóa',
        );
      }

      await manager.getRepository(ServiceCategoryEntity).remove(category);

      const log = manager.getRepository(AdminAuditLogEntity).create({
        adminId,
        action: 'delete_service_category',
        targetType: 'service_categories',
        targetId: id,
        metadata: { name: category.name, slug: category.slug },
      });
      await manager.getRepository(AdminAuditLogEntity).save(log);

      return { success: true, message: 'Đã xóa danh mục thành công' };
    });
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

  /** Assign a system capability or change an existing type permission. */
  async updateTypeModule(typeId: string, moduleId: string, dto: UpdateTypeModuleDto, adminId: string) {
    if (typeof dto.isEnabled !== 'boolean' || (dto.expectedEnabled !== null && typeof dto.expectedEnabled !== 'boolean') ||
        typeof dto.reason !== 'string' || !dto.reason.trim() || dto.reason.trim().length > 1000) {
      throw new BadRequestException('Cần trạng thái hợp lệ và lý do tối đa 1000 ký tự');
    }
    return this.dataSource.transaction(async manager => {
      const type = await manager.getRepository(ServiceTypeEntity).findOne({
        where: { id: typeId }, lock: { mode: 'pessimistic_write' },
      });
      if (!type) throw new NotFoundException('Không tìm thấy loại hình');
      const category = await manager.getRepository(ServiceCategoryEntity).findOne({
        where: { id: type.categoryId }, lock: { mode: 'pessimistic_read' },
      });
      const module = await manager.getRepository(ConfigModuleEntity).findOne({
        where: { id: moduleId }, lock: { mode: 'pessimistic_write' },
      });
      if (!module) throw new NotFoundException('Không tìm thấy chức năng');
      const repository = manager.getRepository(ServiceTypeModuleEntity);
      const existingGrant = await repository.findOne({
        where: { serviceTypeId: typeId, configModuleId: moduleId }, lock: { mode: 'pessimistic_write' },
      });
      if (!existingGrant && !dto.isEnabled) throw new BadRequestException('Loại hình chưa được gán chức năng này');
      if ((existingGrant?.isEnabled ?? null) !== dto.expectedEnabled) throw new ConflictException('Quyền đã thay đổi, hãy tải lại trước khi lưu');
      if (dto.isEnabled && (!type.isActive || !category?.isActive || !module.isActive)) {
        throw new BadRequestException('Danh mục, loại hình và chức năng phải đang hoạt động trước khi bật quyền');
      }
      if (dto.isEnabled && !assignableModuleCodes.has(module.code)) {
        throw new BadRequestException('Chức năng chưa được hệ thống hỗ trợ');
      }
      if (existingGrant?.isEnabled === dto.isEnabled) return existingGrant;
      const saved = await repository.save({
        serviceTypeId: typeId, configModuleId: moduleId, isEnabled: dto.isEnabled,
      });
      const audits = manager.getRepository(AdminAuditLogEntity);
      await audits.save(audits.create({ adminId, action: 'update_service_type_module',
        targetType: 'service_types', targetId: typeId,
        metadata: { reason: dto.reason.trim(), moduleId, moduleCode: module.code,
          previousEnabled: dto.expectedEnabled, isEnabled: dto.isEnabled },
      }));
      return saved;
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
    return this.dataSource.transaction(async (manager) => {
      const category = await manager.getRepository(ServiceCategoryEntity).findOne({
        where: { id: dto.categoryId },
        lock: { mode: 'pessimistic_read' },
      });
      if (!category) {
        throw new NotFoundException(`Danh mục #${dto.categoryId} không tồn tại`);
      }

      const existing = await manager.getRepository(ServiceTypeEntity).findOne({
        where: { slug: dto.slug },
      });
      if (existing) {
        throw new BadRequestException(`Slug '${dto.slug}' đã tồn tại`);
      }

      const serviceType = manager.getRepository(ServiceTypeEntity).create({
        categoryId: dto.categoryId,
        slug: dto.slug,
        name: dto.name,
        description: dto.description ?? null,
        isActive: dto.isActive !== undefined ? dto.isActive : true,
        sortOrder: dto.sortOrder ?? 99,
      });
      const saved = await manager.getRepository(ServiceTypeEntity).save(serviceType);

      const log = manager.getRepository(AdminAuditLogEntity).create({
        adminId,
        action: 'create_service_type',
        targetType: 'service_types',
        targetId: saved.id,
        metadata: {
          name: saved.name,
          slug: saved.slug,
          categoryId: dto.categoryId,
        },
      });
      await manager.getRepository(AdminAuditLogEntity).save(log);

      return saved;
    });
  }

  async updateServiceType(
    id: string,
    dto: UpdateServiceTypeDto,
    adminId: string,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const serviceType = await manager
        .getRepository(ServiceTypeEntity)
        .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!serviceType) {
        throw new NotFoundException(`Loại hình dịch vụ #${id} không tồn tại`);
      }

      const changesClassification =
        (dto.categoryId && dto.categoryId !== serviceType.categoryId) ||
        (dto.slug && dto.slug !== serviceType.slug);
      if (
        changesClassification &&
        (await manager.getRepository(ServiceEntity).exists({
          where: { serviceTypeId: id },
          withDeleted: true,
        }))
      ) {
        throw new BadRequestException(
          'Loại hình đã được sử dụng: không đổi mã hoặc danh mục; hãy đổi tên hiển thị hoặc lập phương án chuyển đổi riêng',
        );
      }

      if (dto.categoryId && dto.categoryId !== serviceType.categoryId) {
        const category = await manager
          .getRepository(ServiceCategoryEntity)
          .findOne({ where: { id: dto.categoryId }, lock: { mode: 'pessimistic_read' } });
        if (!category) {
          throw new NotFoundException(
            `Danh mục #${dto.categoryId} không tồn tại`,
          );
        }
        serviceType.categoryId = dto.categoryId;
      }

      if (dto.slug && dto.slug !== serviceType.slug) {
        const existing = await manager
          .getRepository(ServiceTypeEntity)
          .findOne({ where: { slug: dto.slug } });
        if (existing) {
          throw new BadRequestException(`Slug '${dto.slug}' đã tồn tại`);
        }
        serviceType.slug = dto.slug;
      }

      if (dto.name !== undefined) serviceType.name = dto.name;
      if (dto.description !== undefined)
        serviceType.description = dto.description ?? null;
      if (dto.isActive !== undefined) serviceType.isActive = dto.isActive;
      if (dto.sortOrder !== undefined) serviceType.sortOrder = dto.sortOrder;

      const saved = await manager
        .getRepository(ServiceTypeEntity)
        .save(serviceType);

      const log = manager.getRepository(AdminAuditLogEntity).create({
        adminId,
        action: 'update_service_type',
        targetType: 'service_types',
        targetId: id,
        metadata: { changes: dto },
      });
      await manager.getRepository(AdminAuditLogEntity).save(log);

      return saved;
    });
  }

  async deleteServiceType(id: string, adminId: string) {
    return this.dataSource.transaction(async (manager) => {
      const serviceType = await manager.getRepository(ServiceTypeEntity).findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!serviceType) {
        throw new NotFoundException(`Loại hình dịch vụ #${id} không tồn tại`);
      }

      const serviceCount = await manager.getRepository(ServiceEntity).count({
        where: { serviceTypeId: id },
        withDeleted: true,
      });
      if (serviceCount > 0) {
        throw new BadRequestException(
          `Loại hình này đang được sử dụng bởi ${serviceCount} dịch vụ, không thể xóa`,
        );
      }

      await manager.getRepository(ServiceTypeEntity).remove(serviceType);

      const log = manager.getRepository(AdminAuditLogEntity).create({
        adminId,
        action: 'delete_service_type',
        targetType: 'service_types',
        targetId: id,
        metadata: { name: serviceType.name, slug: serviceType.slug },
      });
      await manager.getRepository(AdminAuditLogEntity).save(log);

      return { success: true, message: 'Đã xóa loại hình dịch vụ thành công' };
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // CRUD Config Modules
  // ─────────────────────────────────────────────────────────────────────────────

  async getConfigModules() {
    const modules = await this.configModuleRepo.find({ order: { sortOrder: 'ASC' } });
    return modules.map(module => ({ ...module, assignable: assignableModuleCodes.has(module.code) }));
  }

  async getConfigModuleById(id: string) {
    const module = await this.configModuleRepo.findOne({ where: { id } });
    if (!module) {
      throw new NotFoundException(`Config module #${id} không tồn tại`);
    }
    return module;
  }

  async createConfigModule(dto: CreateConfigModuleDto, adminId: string) {
    const existing = await this.configModuleRepo.findOne({
      where: { code: dto.code },
    });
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
    return this.dataSource.transaction(async manager => {
      const modules = manager.getRepository(ConfigModuleEntity);
      const module = await modules.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!module) throw new NotFoundException(`Config module #${id} không tồn tại`);
      if (dto.code && dto.code !== module.code) {
        if (await manager.getRepository(ServiceTypeModuleEntity).exists({ where: { configModuleId: id } }) ||
            await manager.getRepository(ServiceModuleConfigEntity).exists({ where: { moduleCode: module.code } })) {
          throw new BadRequestException('Chức năng đã được liên kết: không đổi mã; hãy đổi tên hiển thị hoặc lập phương án chuyển đổi riêng');
        }
        if (await modules.findOne({ where: { code: dto.code } })) throw new BadRequestException(`Code '${dto.code}' đã tồn tại`);
        module.code = dto.code;
      }
      if (dto.name !== undefined) module.name = dto.name;
      if (dto.description !== undefined) module.description = dto.description ?? null;
      if (dto.isActive !== undefined) module.isActive = dto.isActive;
      if (dto.sortOrder !== undefined) module.sortOrder = dto.sortOrder;
      const saved = await modules.save(module);
      const audit = manager.getRepository(AdminAuditLogEntity);
      await audit.save(audit.create({ adminId, action: 'update_config_module', targetType: 'config_modules',
        targetId: id, metadata: { changes: dto },
      }));
      return saved;
    });
  }

  async deleteConfigModule(id: string, adminId: string) {
    return this.dataSource.transaction(async manager => {
      const modules = manager.getRepository(ConfigModuleEntity);
      const module = await modules.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!module) throw new NotFoundException(`Config module #${id} không tồn tại`);
      if (await manager.getRepository(ServiceTypeModuleEntity).exists({ where: { configModuleId: id } }) ||
          await manager.getRepository(ServiceModuleConfigEntity).exists({ where: { moduleCode: module.code } })) {
        throw new BadRequestException('Chức năng đã được liên kết, không thể xóa; hãy ngừng sử dụng để giữ lịch sử');
      }
      await modules.remove(module);
      const audit = manager.getRepository(AdminAuditLogEntity);
      await audit.save(audit.create({ adminId, action: 'delete_config_module', targetType: 'config_modules',
        targetId: id, metadata: { name: module.name, code: module.code },
      }));
      return { success: true, message: 'Đã xóa config module thành công' };
    });
  }
}

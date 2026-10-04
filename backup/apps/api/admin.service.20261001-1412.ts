import {
  Injectable,
  Inject,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { UserEntity } from '../auth/entities/user.entity.js';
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
  };
  users: {
    total: number;
    customers: number;
    providers: number;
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
        count(*) FILTER (WHERE approval_status = 'pending')::int AS pending,
        count(*) FILTER (WHERE approval_status = 'approved')::int AS approved,
        count(*) FILTER (WHERE approval_status = 'rejected')::int AS rejected
      FROM services
      WHERE deleted_at IS NULL
    `);

    const [userStats] = await this.dataSource.query(`
      SELECT
        count(*)::int AS total,
        count(*) FILTER (WHERE role = 'customer')::int AS customers,
        count(*) FILTER (WHERE role = 'provider')::int AS providers,
        count(*) FILTER (WHERE role = 'admin')::int AS admins
      FROM users
      WHERE deleted_at IS NULL
    `);

    const [revisionStats] = await this.dataSource.query(`
      SELECT count(*)::int AS pending
      FROM service_revisions
      WHERE status = 'pending'
    `);

    const pendingRequests = (serviceStats?.pending || 0) + (revisionStats?.pending || 0);

    return {
      services: {
        total: serviceStats?.total || 0,
        pending: serviceStats?.pending || 0,
        approved: serviceStats?.approved || 0,
        rejected: serviceStats?.rejected || 0,
      },
      users: {
        total: userStats?.total || 0,
        customers: userStats?.customers || 0,
        providers: userStats?.providers || 0,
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
        's.cover_image_url AS "coverImageUrl"',
        's.rejection_reason AS "rejectionReason"',
        's.approval_status AS "approvalStatus"',
        's.status AS "operatingStatus"',
        's.category_id AS "categoryId"',
        'c.name AS "categoryName"',
        'u.full_name AS "providerName"',
        's.provider_id AS "providerId"',
        's.address AS address',
        's.phone AS phone',
        'ST_Y(s.location::geometry) AS latitude',
        'ST_X(s.location::geometry) AS longitude',
        's.created_at AS "createdAt"',
        's.updated_at AS "updatedAt"',
        `EXISTS (SELECT 1 FROM service_revisions sr WHERE sr.service_id = s.id AND sr.status = 'pending') AS "hasPendingRevision"`,
      ])
      .from('services', 's')
      .leftJoin('users', 'u', 'u.id = s.provider_id')
      .leftJoin('service_categories', 'c', 'c.id = s.category_id')
      .where('s.deleted_at IS NULL');

    if (dto.approvalStatus) {
      query.andWhere('s.approval_status = :approvalStatus', {
        approvalStatus: dto.approvalStatus,
      });
    }
    if (dto.operatingStatus) {
      query.andWhere('s.status = :operatingStatus', {
        operatingStatus: dto.operatingStatus,
      });
    }
    if (dto.categoryId) {
      query.andWhere('s.category_id = :categoryId', {
        categoryId: dto.categoryId,
      });
    }
    if (dto.search) {
      query.andWhere(
        '(s.name ILIKE :search OR s.address ILIKE :search OR u.full_name ILIKE :search)',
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
      coverImageUrl: item.coverImageUrl || undefined,
      rejectionReason: item.rejectionReason || undefined,
      approvalStatus: item.approvalStatus,
      operatingStatus: item.operatingStatus,
      categoryId: item.categoryId || undefined,
      categoryName: item.categoryName || undefined,
      providerName: item.providerName || undefined,
      providerId: item.providerId || undefined,
      address: item.address || undefined,
      phone: item.phone || undefined,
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
        's.cover_image_url AS "coverImageUrl"',
        's.approval_status AS "approvalStatus"',
        's.status AS "operatingStatus"',
        's.category_id AS "categoryId"',
        'c.name AS "categoryName"',
        'u.full_name AS "providerName"',
        's.provider_id AS "providerId"',
        's.address AS address',
        's.phone AS phone',
        'ST_Y(s.location::geometry) AS latitude',
        'ST_X(s.location::geometry) AS longitude',
        's.created_at AS "createdAt"',
        's.updated_at AS "updatedAt"',
        's.rejection_reason AS "rejectionReason"',
      ])
      .from('services', 's')
      .leftJoin('users', 'u', 'u.id = s.provider_id')
      .leftJoin('service_categories', 'c', 'c.id = s.category_id')
      .where('s.id = :id AND s.deleted_at IS NULL', { id });

    const raw = await query.getRawOne();
    if (!raw) {
      throw new NotFoundException(`Dịch vụ #${id} không tồn tại`);
    }

    const pendingRev = await this.revisionRepo.findOne({
      where: { serviceId: id, status: RevisionStatus.PENDING },
      order: { createdAt: 'DESC' },
    });

    return {
      id: raw.id,
      name: raw.name,
      description: raw.description || undefined,
      avatarUrl: raw.avatarUrl || undefined,
      coverImageUrl: raw.coverImageUrl || undefined,
      approvalStatus: raw.approvalStatus,
      operatingStatus: raw.operatingStatus,
      categoryId: raw.categoryId || undefined,
      categoryName: raw.categoryName || undefined,
      providerName: raw.providerName || undefined,
      providerId: raw.providerId || undefined,
      address: raw.address || undefined,
      phone: raw.phone || undefined,
      latitude: raw.latitude != null ? Number(raw.latitude) : undefined,
      longitude: raw.longitude != null ? Number(raw.longitude) : undefined,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
      rejectionReason: raw.rejectionReason || undefined,
      hasPendingRevision: Boolean(pendingRev),
      pendingRevision: pendingRev
        ? {
            id: pendingRev.id,
            revisionStatus: pendingRev.status,
            changedFields: {
              name: pendingRev.name,
              description: pendingRev.description,
              categoryId: pendingRev.categoryId,
              avatarUrl: pendingRev.avatarUrl,
              coverImageUrl: pendingRev.coverImageUrl,
              phone: pendingRev.phone,
              address: pendingRev.address,
            },
            submittedAt: pendingRev.createdAt.toISOString(),
          }
        : undefined,
    };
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
      .where('u.deletedAt IS NULL');

    if (dto.role) {
      query.andWhere('u.role = :role', { role: dto.role });
    }
    if (dto.status) {
      query.andWhere('u.status = :status', { status: dto.status });
    }
    if (dto.search) {
      query.andWhere(
        '(u.fullName ILIKE :search OR u.email ILIKE :search OR u.phone ILIKE :search)',
        { search: `%${dto.search.trim()}%` },
      );
    }

    const total = await query.getCount();
    query.offset((page - 1) * limit).limit(limit).orderBy('u.createdAt', 'DESC');

    const users = await query.getMany();
    const data = users.map((u) => ({
      id: u.id,
      email: u.email,
      phone: u.phone,
      fullName: u.fullName,
      avatarUrl: u.avatarUrl,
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
    });
    if (!user) {
      throw new NotFoundException(`Người dùng #${id} không tồn tại`);
    }

    return {
      id: user.id,
      email: user.email,
      phone: user.phone,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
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
    });
    if (!user) {
      throw new NotFoundException(`Người dùng #${id} không tồn tại`);
    }
    if (user.role === UserRole.ADMIN) {
      throw new BadRequestException('Không thể khóa tài khoản Quản trị viên');
    }

    user.status = UserStatus.LOCKED;
    user.lockedUntil = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    await this.userRepo.save(user);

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
    });
    if (!user) {
      throw new NotFoundException(`Người dùng #${id} không tồn tại`);
    }

    user.status = UserStatus.ACTIVE;
    user.failedLoginCount = 0;
    user.lockedUntil = null;
    await this.userRepo.save(user);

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

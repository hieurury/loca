import {
  Injectable,
  Inject,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ServiceEntity } from './entities/service.entity.js';
import { ServiceRevisionEntity } from './entities/service-revision.entity.js';
import { AdminAuditLogEntity } from '../auth/entities/admin-audit-log.entity.js';
import { UserEntity } from '../auth/entities/user.entity.js';
import { UserRole } from '../auth/enums/auth.enums.js';
import {
  ApprovalStatus,
  RevisionStatus,
  OperatingStatus,
} from './enums/services.enums.js';
import {
  UpdateServiceDto,
  UpdateOperatingStatusDto,
  ReviewServiceDto,
  RejectRevisionDto,
  CreateServiceDto,
  NearbyServicesDto,
  SearchServicesDto,
} from './dto/services.dto.js';

/** Kiểu trả về khi Provider cập nhật dịch vụ */
export interface UpdateServiceResult {
  /** true = cập nhật trực tiếp; false = tạo revision đang chờ duyệt */
  directUpdate: boolean;
  message: string;
  service?: Partial<ServiceEntity>;
  revision?: Partial<ServiceRevisionEntity>;
}

@Injectable()
export class ServicesService {
  constructor(
    @InjectRepository(ServiceEntity)
    private readonly serviceRepo: Repository<ServiceEntity>,
    @InjectRepository(ServiceRevisionEntity)
    private readonly revisionRepo: Repository<ServiceRevisionEntity>,
    @InjectRepository(AdminAuditLogEntity)
    private readonly auditRepo: Repository<AdminAuditLogEntity>,
    private readonly dataSource: DataSource,
  ) {}

  // ─────────────────────────────────────────────────────────────────────────────
  // 1. Provider cập nhật thông tin dịch vụ
  //    Nhánh A: approval_status ∈ {pending, rejected} → cập nhật trực tiếp
  //    Nhánh B: approval_status = approved → tạo (hoặc ghi đè) revision
  // ─────────────────────────────────────────────────────────────────────────────
  async updateService(
    serviceId: string,
    providerId: string,
    dto: UpdateServiceDto,
  ): Promise<UpdateServiceResult> {
    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    if (service.providerId !== providerId) {
      throw new ForbiddenException('Bạn không có quyền chỉnh sửa dịch vụ này');
    }

    // ── Nhánh A: dịch vụ chưa được duyệt lần nào ──────────────────────────────
    if (
      service.approvalStatus === ApprovalStatus.PENDING ||
      service.approvalStatus === ApprovalStatus.REJECTED
    ) {
      if (dto.name !== undefined) service.name = dto.name;
      if (dto.description !== undefined) service.description = dto.description ?? null;
      if (dto.categoryId !== undefined) service.categoryId = dto.categoryId;
      if (dto.avatarUrl !== undefined) service.avatarUrl = dto.avatarUrl ?? null;
      if (dto.coverImageUrl !== undefined) service.coverImageUrl = dto.coverImageUrl ?? null;
      if (dto.phone !== undefined) service.phone = dto.phone ?? null;
      if (dto.address !== undefined) service.address = dto.address ?? null;
      if (dto.location !== undefined) service.location = dto.location ?? null;
      if (dto.locationType !== undefined) service.locationType = dto.locationType ?? null;

      // Reset về pending để Admin duyệt lại
      service.approvalStatus = ApprovalStatus.PENDING;
      service.rejectionReason = null;
      service.approvedBy = null;
      service.approvedAt = null;

      const saved = await this.serviceRepo.save(service);

      return {
        directUpdate: true,
        message: 'Thông tin dịch vụ đã được cập nhật và đang chờ phê duyệt',
        service: this.sanitizeService(saved),
      };
    }

    // ── Nhánh B: dịch vụ đang live (approved) → tạo / ghi đè revision ─────────
    // Tìm revision pending cũ (nếu có) để ghi đè, đảm bảo mỗi service chỉ có 1 pending
    let revision = await this.revisionRepo.findOne({
      where: { serviceId, status: RevisionStatus.PENDING },
    });

    const revisionData: Partial<ServiceRevisionEntity> = {
      serviceId,
      submittedBy: providerId,
      name: dto.name ?? service.name,
      description: dto.description !== undefined ? (dto.description ?? null) : service.description,
      categoryId: dto.categoryId ?? service.categoryId,
      avatarUrl: dto.avatarUrl !== undefined ? (dto.avatarUrl ?? null) : service.avatarUrl,
      coverImageUrl:
        dto.coverImageUrl !== undefined ? (dto.coverImageUrl ?? null) : service.coverImageUrl,
      phone: dto.phone !== undefined ? (dto.phone ?? null) : service.phone,
      address: dto.address !== undefined ? (dto.address ?? null) : service.address,
      location: dto.location !== undefined ? (dto.location ?? null) : service.location,
      locationType:
        dto.locationType !== undefined ? (dto.locationType ?? null) : service.locationType,
      status: RevisionStatus.PENDING,
      rejectionReason: null,
      reviewedBy: null,
      reviewedAt: null,
    };

    if (revision) {
      // Ghi đè revision cũ (giữ cùng id, cập nhật nội dung mới nhất)
      Object.assign(revision, revisionData);
    } else {
      revision = this.revisionRepo.create(revisionData);
    }

    const savedRevision = await this.revisionRepo.save(revision);

    // Dịch vụ gốc KHÔNG bị thay đổi, approval_status vẫn là 'approved'
    return {
      directUpdate: false,
      message:
        'Đề xuất chỉnh sửa đã được gửi. Dịch vụ của bạn vẫn hiển thị bình thường trong khi chờ Admin phê duyệt bản chỉnh sửa',
      revision: this.sanitizeRevision(savedRevision),
    };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 2. Provider toggle trạng thái vận hành (không liên quan approval)
  // ─────────────────────────────────────────────────────────────────────────────
  async updateOperatingStatus(
    serviceId: string,
    providerId: string,
    dto: UpdateOperatingStatusDto,
  ): Promise<Partial<ServiceEntity>> {
    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    if (service.providerId !== providerId) {
      throw new ForbiddenException('Bạn không có quyền thay đổi trạng thái dịch vụ này');
    }

    service.status = dto.status;
    const saved = await this.serviceRepo.save(service);
    return this.sanitizeService(saved);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 3a. Admin duyệt service đang approval_status = 'pending' (không có revision)
  // ─────────────────────────────────────────────────────────────────────────────
  async approveService(
    serviceId: string,
    adminId: string,
  ): Promise<Partial<ServiceEntity>> {
    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    if (service.approvalStatus !== ApprovalStatus.PENDING) {
      throw new BadRequestException(
        `Dịch vụ phải ở trạng thái 'pending' mới có thể duyệt trực tiếp (hiện tại: ${service.approvalStatus})`,
      );
    }

    service.approvalStatus = ApprovalStatus.APPROVED;
    service.status = OperatingStatus.AVAILABLE;
    service.approvedBy = adminId;
    service.approvedAt = new Date();
    service.rejectionReason = null;

    const saved = await this.serviceRepo.save(service);

    // Ghi audit log
    await this.writeAuditLog(adminId, 'approve_service', 'services', serviceId, null);

    return this.sanitizeService(saved);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 3b-reject. Admin từ chối service đang approval_status = 'pending'
  // ─────────────────────────────────────────────────────────────────────────────
  async rejectService(
    serviceId: string,
    adminId: string,
    dto: ReviewServiceDto,
  ): Promise<Partial<ServiceEntity>> {
    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    if (service.approvalStatus !== ApprovalStatus.PENDING) {
      throw new BadRequestException(
        `Dịch vụ phải ở trạng thái 'pending' mới có thể từ chối (hiện tại: ${service.approvalStatus})`,
      );
    }

    service.approvalStatus = ApprovalStatus.REJECTED;
    service.status = OperatingStatus.INACTIVE;
    service.rejectionReason = dto.rejectionReason ?? null;
    service.approvedBy = null;
    service.approvedAt = null;

    const saved = await this.serviceRepo.save(service);

    await this.writeAuditLog(adminId, 'reject_service', 'services', serviceId, {
      rejectionReason: dto.rejectionReason,
    });

    return this.sanitizeService(saved);
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 4b. Admin duyệt một service_revision đang pending
  //    → Copy nội dung từ revision sang services, không đổi approval_status
  // ─────────────────────────────────────────────────────────────────────────────
  async approveRevision(
    serviceId: string,
    revisionId: string,
    adminId: string,
  ): Promise<{ service: Partial<ServiceEntity>; revision: Partial<ServiceRevisionEntity> }> {
    const revision = await this.revisionRepo.findOne({
      where: { id: revisionId, serviceId },
    });

    if (!revision) {
      throw new NotFoundException(
        `Đề xuất chỉnh sửa #${revisionId} không tồn tại hoặc không thuộc dịch vụ #${serviceId}`,
      );
    }

    if (revision.status !== RevisionStatus.PENDING) {
      throw new BadRequestException(
        `Đề xuất chỉnh sửa phải ở trạng thái 'pending' (hiện tại: ${revision.status})`,
      );
    }

    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    // Dùng transaction để đảm bảo tính nhất quán
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Copy nội dung từ revision sang service
      service.name = revision.name;
      service.description = revision.description;
      service.categoryId = revision.categoryId;
      service.avatarUrl = revision.avatarUrl;
      service.coverImageUrl = revision.coverImageUrl;
      service.phone = revision.phone;
      service.address = revision.address;
      service.location = revision.location;
      service.locationType = revision.locationType;

      // Cập nhật người/thời điểm duyệt gần nhất — approval_status KHÔNG đổi (vẫn 'approved')
      service.approvedBy = adminId;
      service.approvedAt = new Date();

      const savedService = await queryRunner.manager.save(ServiceEntity, service);

      // Đánh dấu revision đã được duyệt
      revision.status = RevisionStatus.APPROVED;
      revision.reviewedBy = adminId;
      revision.reviewedAt = new Date();
      revision.rejectionReason = null;

      const savedRevision = await queryRunner.manager.save(ServiceRevisionEntity, revision);

      // Ghi audit log trong cùng transaction
      const auditLog = this.auditRepo.create({
        adminId,
        action: 'approve_service_revision',
        targetType: 'service_revisions',
        targetId: revisionId,
        metadata: { serviceId },
      });
      await queryRunner.manager.save(AdminAuditLogEntity, auditLog);

      await queryRunner.commitTransaction();

      return {
        service: this.sanitizeService(savedService),
        revision: this.sanitizeRevision(savedRevision),
      };
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 4c. Admin từ chối một service_revision
  //    → KHÔNG đụng vào services; set revision.status = rejected + rejection_reason
  //    → Cũng ghi rejection_reason vào services.rejection_reason để Provider thấy
  // ─────────────────────────────────────────────────────────────────────────────
  async rejectRevision(
    serviceId: string,
    revisionId: string,
    adminId: string,
    dto: RejectRevisionDto,
  ): Promise<{ service: Partial<ServiceEntity>; revision: Partial<ServiceRevisionEntity> }> {
    const revision = await this.revisionRepo.findOne({
      where: { id: revisionId, serviceId },
    });

    if (!revision) {
      throw new NotFoundException(
        `Đề xuất chỉnh sửa #${revisionId} không tồn tại hoặc không thuộc dịch vụ #${serviceId}`,
      );
    }

    if (revision.status !== RevisionStatus.PENDING) {
      throw new BadRequestException(
        `Đề xuất chỉnh sửa phải ở trạng thái 'pending' (hiện tại: ${revision.status})`,
      );
    }

    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Từ chối revision — live version của service KHÔNG thay đổi nội dung
      revision.status = RevisionStatus.REJECTED;
      revision.rejectionReason = dto.rejectionReason;
      revision.reviewedBy = adminId;
      revision.reviewedAt = new Date();

      const savedRevision = await queryRunner.manager.save(ServiceRevisionEntity, revision);

      /**
       * Ghi rejection_reason vào services để Provider thấy trên trang quản lý.
       * services.approval_status VẪN là 'approved' (live version không bị ảnh hưởng).
       * Provider có thể phân biệt đây là lý do từ chối bản chỉnh sửa (không phải dịch vụ gốc)
       * thông qua việc gọi GET /services/:id/revisions để xem lịch sử revision.
       */
      service.rejectionReason = `[Bản chỉnh sửa bị từ chối] ${dto.rejectionReason}`;
      const savedService = await queryRunner.manager.save(ServiceEntity, service);

      const auditLog = this.auditRepo.create({
        adminId,
        action: 'reject_service_revision',
        targetType: 'service_revisions',
        targetId: revisionId,
        metadata: { serviceId, rejectionReason: dto.rejectionReason },
      });
      await queryRunner.manager.save(AdminAuditLogEntity, auditLog);

      await queryRunner.commitTransaction();

      return {
        service: this.sanitizeService(savedService),
        revision: this.sanitizeRevision(savedRevision),
      };
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Utilities
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Lay danh sach revisions cua mot dich vu (de Provider/Admin xem lich su).
   * Bao mat IDOR: Chi chu dich vu (providerId === user.id) hoac admin moi xem duoc.
   * Provider khac nhan ForbiddenException de tranh lo su ton tai.
   */
  async getRevisions(serviceId: string, user: UserEntity): Promise<ServiceRevisionEntity[]> {
    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dich vu #${serviceId} khong ton tai`);
    }

    // Admin xem duoc moi revision; Provider chi xem revision cua dich vu minh so huu
    if (user.role !== UserRole.ADMIN && service.providerId !== user.id) {
      throw new ForbiddenException('Ban khong co quyen xem lich su chinh sua dich vu nay');
    }

    return this.revisionRepo.find({
      where: { serviceId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Lay thong tin chi tiet dich vu.
   * Bao mat A4: Neu dich vu chua duoc duyet (approval_status != 'approved'),
   * chi tra ve cho chu so huu hoac admin. Nguoi dung khac nhan 404.
   */
  async getServiceById(serviceId: string, requestingUserId?: string, requestingUserRole?: string): Promise<any> {
    const [service] = await this.dataSource.query(
      `
      SELECT
        s.id,
        s.provider_id AS "providerId",
        s.name,
        s.description,
        s.avatar_url AS "avatarUrl",
        s.cover_image_url AS "coverImageUrl",
        s.phone,
        s.website,
        s.address,
        ST_Y(s.location::geometry) AS "latitude",
        ST_X(s.location::geometry) AS "longitude",
        s.location_type AS "locationType",
        s.service_type_slug AS "serviceTypeSlug",
        s.service_config AS "serviceConfig",
        s.status AS "operatingStatus",
        s.approval_status AS "approvalStatus",
        s.rejection_reason AS "rejectionReason",
        s.category_id AS "categoryId",
        c.name AS "categoryName",
        c.slug AS "categorySlug",
        s.created_at AS "createdAt",
        s.updated_at AS "updatedAt"
      FROM services s
      LEFT JOIN service_categories c ON c.id = s.category_id
      WHERE s.id = $1 AND s.deleted_at IS NULL
    `,
      [serviceId],
    );

    if (!service) {
      throw new NotFoundException(`Dich vu #${serviceId} khong ton tai`);
    }

    // A4: Dich vu chua duoc duyet chi hien thi cho chu so huu hoac admin
    const isApproved = service.approvalStatus === 'approved';
    const isOwner = requestingUserId && service.providerId === requestingUserId;
    const isAdmin = requestingUserRole === 'admin';

    if (!isApproved && !isOwner && !isAdmin) {
      // Tra 404 thay vi 403 de tranh lo thong tin ton tai cua dich vu chua duyet
      throw new NotFoundException(`Dich vu #${serviceId} khong ton tai`);
    }

    return service;
  }

  /**
   * Quét các dịch vụ lân cận theo bán kính không gian PostGIS (ST_DWithin)
   */
  async getNearbyServices(dto: NearbyServicesDto) {
    const lat = dto.lat;
    const lng = dto.lng;
    const radiusMeters = Math.max(100, Math.min(50000, (dto.radius || 1.0) * 1000));
    const limit = Math.max(1, Math.min(100, dto.limit || 50));

    const params: any[] = [lng, lat, radiusMeters, limit];
    let filterClause = '';
    let paramIndex = 5;

    if (dto.category && dto.category.trim() !== '' && dto.category !== 'all') {
      const cat = dto.category.trim();
      params.push(cat);
      filterClause += ` AND (c.slug = $${paramIndex} OR c.id::text = $${paramIndex})`;
      paramIndex++;
    }

    if (dto.keyword && dto.keyword.trim() !== '') {
      params.push(`%${dto.keyword.trim()}%`);
      filterClause += ` AND (s.name ILIKE $${paramIndex} OR s.address ILIKE $${paramIndex} OR s.description ILIKE $${paramIndex})`;
      paramIndex++;
    }

    const query = `
      SELECT
        s.id,
        s.name,
        s.description,
        s.avatar_url AS "avatarUrl",
        s.cover_image_url AS "coverImageUrl",
        s.phone,
        s.website,
        s.address,
        ST_Y(s.location::geometry) AS "latitude",
        ST_X(s.location::geometry) AS "longitude",
        s.location_type AS "locationType",
        s.service_type_slug AS "serviceTypeSlug",
        s.service_config AS "serviceConfig",
        s.status AS "operatingStatus",
        s.approval_status AS "approvalStatus",
        s.category_id AS "categoryId",
        c.name AS "categoryName",
        c.slug AS "categorySlug",
        ROUND(ST_Distance(s.location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography)::numeric, 1) AS "distanceMeters",
        ROUND((ST_Distance(s.location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) / 1000)::numeric, 2) AS "distanceKm",
        s.created_at AS "createdAt"
      FROM services s
      LEFT JOIN service_categories c ON c.id = s.category_id
      WHERE s.deleted_at IS NULL
        AND s.approval_status = 'approved'
        AND ST_DWithin(s.location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)
        ${filterClause}
      ORDER BY ST_Distance(s.location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) ASC
      LIMIT $4
    `;

    const items = await this.dataSource.query(query, params);
    return {
      items,
      count: items.length,
      center: { lat, lng },
      radiusKm: dto.radius || 1.0,
    };
  }

  /**
   * Tìm kiếm dịch vụ theo từ khóa, lọc danh mục, phân trang và sắp xếp
   */
  async searchServices(dto: SearchServicesDto) {
    const page = Math.max(1, dto.page || 1);
    const limit = Math.max(1, Math.min(50, dto.limit || 20));
    const offset = (page - 1) * limit;

    const hasCoords = typeof dto.lat === 'number' && typeof dto.lng === 'number' && !isNaN(dto.lat) && !isNaN(dto.lng);
    const params: any[] = [];
    let paramIndex = 1;

    let distanceSelect = 'NULL AS "distanceMeters", NULL AS "distanceKm"';
    let distanceOrder = '';

    if (hasCoords) {
      params.push(dto.lng, dto.lat);
      distanceSelect = `
        ROUND(ST_Distance(s.location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography)::numeric, 1) AS "distanceMeters",
        ROUND((ST_Distance(s.location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) / 1000)::numeric, 2) AS "distanceKm"
      `;
      distanceOrder = `ST_Distance(s.location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) ASC,`;
      paramIndex = 3;
    }

    let filterClause = '';
    const countParams: any[] = [];
    let countIdx = 1;
    let countFilterClause = '';

    if (dto.category && dto.category.trim() !== '' && dto.category !== 'all') {
      const cat = dto.category.trim();
      params.push(cat);
      filterClause += ` AND (c.slug = $${paramIndex} OR c.id::text = $${paramIndex})`;
      paramIndex++;

      countParams.push(cat);
      countFilterClause += ` AND (c.slug = $${countIdx} OR c.id::text = $${countIdx})`;
      countIdx++;
    }

    const keywordStr = (dto.q || dto.keyword || '').trim();
    if (keywordStr !== '') {
      const kw = `%${keywordStr}%`;
      params.push(kw);
      filterClause += ` AND (s.name ILIKE $${paramIndex} OR s.address ILIKE $${paramIndex} OR s.description ILIKE $${paramIndex})`;
      paramIndex++;

      countParams.push(kw);
      countFilterClause += ` AND (s.name ILIKE $${countIdx} OR s.address ILIKE $${countIdx} OR s.description ILIKE $${countIdx})`;
      countIdx++;
    }

    const countRes = await this.dataSource.query(
      `
      SELECT COUNT(*)::int AS total
      FROM services s
      LEFT JOIN service_categories c ON c.id = s.category_id
      WHERE s.deleted_at IS NULL
        AND s.approval_status = 'approved'
        ${countFilterClause}
    `,
      countParams,
    );
    const total = countRes[0]?.total || 0;

    let orderBy = 's.created_at DESC';
    if (dto.sortBy === 'distance' && hasCoords) {
      orderBy = `ST_Distance(s.location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) ASC`;
    } else if (dto.sortBy === 'name') {
      orderBy = 's.name ASC';
    } else if (hasCoords) {
      orderBy = `${distanceOrder} s.created_at DESC`;
    }

    params.push(limit, offset);
    const dataQuery = `
      SELECT
        s.id,
        s.name,
        s.description,
        s.avatar_url AS "avatarUrl",
        s.cover_image_url AS "coverImageUrl",
        s.phone,
        s.website,
        s.address,
        ST_Y(s.location::geometry) AS "latitude",
        ST_X(s.location::geometry) AS "longitude",
        s.location_type AS "locationType",
        s.service_type_slug AS "serviceTypeSlug",
        s.service_config AS "serviceConfig",
        s.status AS "operatingStatus",
        s.approval_status AS "approvalStatus",
        s.category_id AS "categoryId",
        c.name AS "categoryName",
        c.slug AS "categorySlug",
        ${distanceSelect},
        s.created_at AS "createdAt"
      FROM services s
      LEFT JOIN service_categories c ON c.id = s.category_id
      WHERE s.deleted_at IS NULL
        AND s.approval_status = 'approved'
        ${filterClause}
      ORDER BY ${orderBy}
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;

    const items = await this.dataSource.query(dataQuery, params);
    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Xóa mềm dịch vụ bởi Admin
   */
  async deleteServiceByAdmin(serviceId: string, adminId: string): Promise<void> {
    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    service.deletedAt = new Date();
    service.status = OperatingStatus.INACTIVE;
    await this.serviceRepo.save(service);

    await this.writeAuditLog(adminId, 'delete_service', 'services', serviceId, null);
  }

  /**
   * Admin thay đổi trạng thái vận hành của dịch vụ (Hoạt động / Tạm ngưng)
   */
  async updateOperatingStatusByAdmin(
    serviceId: string,
    adminId: string,
    status: OperatingStatus,
  ): Promise<Partial<ServiceEntity>> {
    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    service.status = status;
    const saved = await this.serviceRepo.save(service);

    await this.writeAuditLog(adminId, 'admin_update_operating_status', 'services', serviceId, { status });

    return this.sanitizeService(saved);
  }

  private async writeAuditLog(
    adminId: string,
    action: string,
    targetType: string,
    targetId: string,
    metadata: Record<string, any> | null,
  ): Promise<void> {
    const log = this.auditRepo.create({ adminId, action, targetType, targetId, metadata });
    await this.auditRepo.save(log);
  }

  private sanitizeService(service: ServiceEntity): Partial<ServiceEntity> {
    return service;
  }

  private sanitizeRevision(revision: ServiceRevisionEntity): Partial<ServiceRevisionEntity> {
    return revision;
  }

  /**
   * Lay danh sach danh muc dich vu dang hoat dong.
   * Thu tu: dung sort_order tu CSDL (da duoc thiet lap qua seed_categories.sql).
   * Fallback CASE de tuong thich nguoc khi sort_order chua duoc cap nhat.
   */
  async getCategories() {
    return this.dataSource.query(`
      SELECT
        id,
        name,
        slug,
        icon_url AS "iconUrl",
        sort_order AS "sortOrder",
        is_active AS "isActive"
      FROM service_categories
      WHERE is_active = true
      ORDER BY
        sort_order ASC NULLS LAST,
        CASE slug
          WHEN 'di-chuyen'        THEN 1
          WHEN 'an-uong'          THEN 2
          WHEN 'thuc-pham'        THEN 3
          WHEN 'sua-chua'         THEN 4
          WHEN 'luu-tru'          THEN 5
          WHEN 'lam-dep-suc-khoe' THEN 6
          WHEN 'giao-duc-day-nghe' THEN 7
          WHEN 'the-thao-giai-tri' THEN 8
          WHEN 'dich-vu-khac'     THEN 9
          ELSE 99
        END,
        name ASC
    `);
  }

  /**
   * Dang ky dich vu moi cho nguoi dung.
   * A7: Dung QueryRunner transaction de dam bao tinh nhat quan:
   *   1. Insert services record.
   *   2. Nang cap role len 'provider' neu dang la 'customer'.
   *   Ca 2 buoc cung commit hoac cung rollback.
   */
  async createService(userId: string, dto: CreateServiceDto) {
    // Kiem tra danh muc hop le
    const categories = await this.dataSource.query(
      `SELECT id, name FROM service_categories WHERE id = $1 AND is_active = true`,
      [dto.categoryId],
    );
    if (!categories || categories.length === 0) {
      throw new BadRequestException('Danh muc dich vu khong ton tai hoac da ngung ho tro');
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Insert service record (bao gồm loại hình, cấu hình module và website)
      const [created] = await queryRunner.query(
        `INSERT INTO services (
          provider_id,
          category_id,
          name,
          description,
          avatar_url,
          cover_image_url,
          phone,
          website,
          address,
          location,
          location_type,
          service_type_slug,
          service_config,
          location_sharing_enabled,
          status,
          approval_status,
          created_at,
          updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9,
          ST_SetSRID(ST_MakePoint($10, $11), 4326)::geography,
          $12, $13, $14,
          false,
          'inactive',
          'pending',
          NOW(),
          NOW()
        ) RETURNING id, name, approval_status AS "approvalStatus", status AS "operatingStatus", created_at AS "createdAt"`,
        [
          userId,
          dto.categoryId,
          dto.name.trim(),
          dto.description?.trim() || null,
          dto.avatarUrl || null,
          dto.coverImageUrl || null,
          dto.phone?.trim() || null,
          dto.website?.trim() || null,
          dto.address.trim(),
          dto.longitude,
          dto.latitude,
          dto.locationType || 'fixed',
          dto.serviceTypeSlug || null,
          dto.serviceConfig ? JSON.stringify(dto.serviceConfig) : '{}',
        ],
      );

      // Nang cap role user -> provider neu dang la customer (cung transaction)
      await queryRunner.query(
        `UPDATE users SET role = 'provider', updated_at = NOW() WHERE id = $1 AND role = 'customer'`,
        [userId],
      );

      await queryRunner.commitTransaction();

      return {
        message: 'Ho so dang ky dich vu da duoc gui thanh cong. Vui long cho Ban Quan tri xet duyet.',
        service: {
          id: created.id,
          name: created.name,
          approvalStatus: created.approvalStatus,
          operatingStatus: created.operatingStatus,
          createdAt: created.createdAt,
        },
      };
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }
}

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

  /** Lấy danh sách revisions của một dịch vụ (để Provider/Admin xem lịch sử) */
  async getRevisions(serviceId: string): Promise<ServiceRevisionEntity[]> {
    return this.revisionRepo.find({
      where: { serviceId },
      order: { createdAt: 'DESC' },
    });
  }

  /** Lấy thông tin dịch vụ (bao gồm cả revision pending nếu có) */
  async getServiceById(serviceId: string): Promise<ServiceEntity> {
    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    return service;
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
   * Lấy danh sách danh mục dịch vụ đang hoạt động
   */
  async getCategories() {
    return this.dataSource.query(`
      SELECT id, name, slug, icon_url AS "iconUrl", is_active AS "isActive"
      FROM service_categories
      WHERE is_active = true
      ORDER BY CASE slug
        WHEN 'di-chuyen' THEN 1
        WHEN 'an-uong' THEN 2
        WHEN 'thuc-pham' THEN 3
        WHEN 'sua-chua' THEN 4
        WHEN 'luu-tru' THEN 5
        WHEN 'lam-dep-suc-khoe' THEN 6
        WHEN 'dich-vu-khac' THEN 7
        ELSE 99
      END, name ASC
    `);
  }

  /**
   * Đăng ký dịch vụ mới cho người dùng
   */
  async createService(userId: string, dto: CreateServiceDto) {
    // Kiểm tra danh mục hợp lệ
    const categories = await this.dataSource.query(
      `SELECT id, name FROM service_categories WHERE id = $1 AND is_active = true`,
      [dto.categoryId],
    );
    if (!categories || categories.length === 0) {
      throw new BadRequestException('Danh mục dịch vụ không tồn tại hoặc đã ngừng hỗ trợ');
    }

    // Insert service record
    const [created] = await this.dataSource.query(
      `INSERT INTO services (
        provider_id,
        category_id,
        name,
        description,
        avatar_url,
        cover_image_url,
        phone,
        address,
        location,
        location_type,
        location_sharing_enabled,
        status,
        approval_status,
        created_at,
        updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8,
        ST_SetSRID(ST_MakePoint($9, $10), 4326)::geography,
        $11,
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
        dto.address.trim(),
        dto.longitude,
        dto.latitude,
        dto.locationType || 'fixed',
      ],
    );

    // Tự động nâng cấp role user từ customer lên provider nếu đang là customer
    await this.dataSource.query(
      `UPDATE users SET role = 'provider', updated_at = NOW() WHERE id = $1 AND role = 'customer'`,
      [userId],
    );

    return {
      message: 'Hồ sơ đăng ký dịch vụ đã được gửi thành công. Vui lòng chờ Ban Quản trị xét duyệt.',
      service: {
        id: created.id,
        name: created.name,
        approvalStatus: created.approvalStatus,
        operatingStatus: created.operatingStatus,
        createdAt: created.createdAt,
      },
    };
  }
}

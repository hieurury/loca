import {
  Injectable,
  Inject,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ServiceEntity } from './entities/service.entity.js';
import { ServiceRevisionEntity } from './entities/service-revision.entity.js';
import { ServicePresenceEntity } from './entities/service-presence.entity.js';
import { ServiceModerationEventEntity } from './entities/service-moderation-event.entity.js';
import { AdminAuditLogEntity } from '../auth/entities/admin-audit-log.entity.js';
import { UserEntity } from '../auth/entities/user.entity.js';
import { UserRole } from '../auth/enums/auth.enums.js';
import {
  ApprovalStatus,
  RevisionStatus,
  ServicePresenceStatus,
  ModerationAction,
} from './enums/services.enums.js';
import {
  UpdateServiceDto,
  UpdateOperatingStatusDto,
  ReviewServiceDto,
  RejectRevisionDto,
  CreateServiceDto,
  NearbyServicesDto,
  SearchServicesDto,
  SuspendServiceDto,
  UpdatePresenceDto,
  GetMyServicesDto,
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
    @InjectRepository(ServicePresenceEntity)
    private readonly presenceRepo: Repository<ServicePresenceEntity>,
    @InjectRepository(ServiceModerationEventEntity)
    private readonly moderationRepo: Repository<ServiceModerationEventEntity>,
    @InjectRepository(AdminAuditLogEntity)
    private readonly auditRepo: Repository<AdminAuditLogEntity>,
    private readonly dataSource: DataSource,
  ) {}

  // ─────────────────────────────────────────────────────────────────────────────
  // 1. Provider cập nhật thông tin dịch vụ
  //    Nhánh A: approval_status ∈ {PENDING, REJECTED} → cập nhật trực tiếp
  //    Nhánh B: approval_status = APPROVED → tạo (hoặc ghi đè) revision
  // ─────────────────────────────────────────────────────────────────────────────
  async updateService(
    serviceId: string,
    ownerId: string,
    dto: UpdateServiceDto,
  ): Promise<UpdateServiceResult> {
    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    if (service.ownerId !== ownerId) {
      throw new ForbiddenException('Bạn không có quyền chỉnh sửa dịch vụ này');
    }

    if (service.approvalStatus === ApprovalStatus.SUSPENDED) {
      throw new ForbiddenException(
        'Dịch vụ đang bị đình chỉ bởi Ban Quản trị, không thể chỉnh sửa thông tin.',
      );
    }

    // ── Nhánh A: dịch vụ chưa được duyệt lần nào ──────────────────────────────
    if (
      service.approvalStatus === ApprovalStatus.PENDING ||
      service.approvalStatus === ApprovalStatus.REJECTED
    ) {
      if (dto.name !== undefined) service.name = dto.name;
      if (dto.description !== undefined) service.description = dto.description ?? null;
      if (dto.avatarUrl !== undefined) service.avatarUrl = dto.avatarUrl ?? null;
      if (dto.backgroundUrl !== undefined) service.backgroundUrl = dto.backgroundUrl ?? null;
      if (dto.coverImageUrl !== undefined) service.backgroundUrl = dto.coverImageUrl ?? null;
      if (dto.phone !== undefined) service.phone = dto.phone ?? null;
      if (dto.website !== undefined) service.website = dto.website ?? null;
      if (dto.address !== undefined) service.address = dto.address ?? null;
      if (dto.baseLocation !== undefined) service.baseLocation = dto.baseLocation ?? null;

      // Cập nhật loại hình dịch vụ nếu có
      if (dto.serviceTypeId) {
        service.serviceTypeId = dto.serviceTypeId;
      } else if (dto.serviceTypeSlug) {
        const [type] = await this.dataSource.query(
          `SELECT id FROM service_types WHERE slug = $1 AND is_active = true`,
          [dto.serviceTypeSlug],
        );
        if (type?.id) {
          service.serviceTypeId = type.id;
        }
      }

      // Reset về pending để Admin duyệt lại
      service.approvalStatus = ApprovalStatus.PENDING;
      service.rejectionReason = null;

      const saved = await this.serviceRepo.save(service);

      // Cập nhật tọa độ base_location nếu có latitude & longitude
      if (dto.latitude !== undefined && dto.longitude !== undefined) {
        await this.dataSource.query(
          `UPDATE services SET base_location = ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography WHERE id = $3`,
          [dto.longitude, dto.latitude, serviceId],
        );
      }

      return {
        directUpdate: true,
        message: 'Thông tin dịch vụ đã được cập nhật và đang chờ phê duyệt',
        service: saved,
      };
    }


    // ── Nhánh B: dịch vụ đang live (APPROVED) → tạo / ghi đè revision ─────────
    let revision = await this.revisionRepo.findOne({
      where: { serviceId, status: RevisionStatus.PENDING },
    });

    const revisionData: Partial<ServiceRevisionEntity> = {
      serviceId,
      name: dto.name ?? service.name,
      description: dto.description !== undefined ? (dto.description ?? null) : service.description,
      avatarUrl: dto.avatarUrl !== undefined ? (dto.avatarUrl ?? null) : service.avatarUrl,
      backgroundUrl: dto.backgroundUrl !== undefined ? (dto.backgroundUrl ?? null) : service.backgroundUrl,
      phone: dto.phone !== undefined ? (dto.phone ?? null) : service.phone,
      website: dto.website !== undefined ? (dto.website ?? null) : service.website,
      address: dto.address !== undefined ? (dto.address ?? null) : service.address,
      baseLocation: dto.baseLocation !== undefined ? (dto.baseLocation ?? null) : service.baseLocation,
      status: RevisionStatus.PENDING,
      rejectionReason: null,
      reviewedBy: null,
      reviewedAt: null,
    };

    if (revision) {
      Object.assign(revision, revisionData);
    } else {
      revision = this.revisionRepo.create(revisionData);
    }

    const savedRevision = await this.revisionRepo.save(revision);

    return {
      directUpdate: false,
      message:
        'Đề xuất chỉnh sửa đã được gửi. Dịch vụ của bạn vẫn hiển thị bình thường trong khi chờ Admin phê duyệt bản chỉnh sửa',
      revision: savedRevision,
    };
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 2. Provider toggle trạng thái vận hành (cập nhật SERVICE_PRESENCE)
  // ─────────────────────────────────────────────────────────────────────────────
  async updateOperatingStatus(
    serviceId: string,
    ownerId: string,
    dto: UpdateOperatingStatusDto,
  ): Promise<Partial<ServicePresenceEntity>> {
    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    if (service.ownerId !== ownerId) {
      throw new ForbiddenException('Bạn không có quyền thay đổi trạng thái dịch vụ này');
    }

    if (service.approvalStatus === ApprovalStatus.SUSPENDED) {
      throw new ForbiddenException(
        'Dịch vụ đang bị đình chỉ bởi Ban Quản trị, không thể thay đổi trạng thái hoạt động.',
      );
    }

    if (service.approvalStatus !== ApprovalStatus.APPROVED) {
      throw new BadRequestException(
        'Dịch vụ chưa được phê duyệt, không thể thay đổi trạng thái hoạt động.',
      );
    }

    // Cập nhật hoặc tạo mới bản ghi SERVICE_PRESENCE
    let presence = await this.presenceRepo.findOne({ where: { serviceId } });
    if (!presence) {
      presence = this.presenceRepo.create({ serviceId });
    }

    presence.status = dto.status;
    presence.pausedUntil =
      dto.status === ServicePresenceStatus.PAUSED && dto.pausedUntil
        ? new Date(dto.pausedUntil)
        : null;

    return this.presenceRepo.save(presence);
  }

  /**
   * Admin can thiệp cập nhật trạng thái vận hành dịch vụ
   */
  async updateOperatingStatusByAdmin(
    serviceId: string,
    adminId: string,
    status: ServicePresenceStatus,
  ): Promise<Partial<ServicePresenceEntity>> {
    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    let presence = await this.presenceRepo.findOne({ where: { serviceId } });
    if (!presence) {
      presence = this.presenceRepo.create({ serviceId });
    }

    presence.status = status;
    if (status !== ServicePresenceStatus.PAUSED) {
      presence.pausedUntil = null;
    }

    await this.writeAuditLog(adminId, 'update_operating_status_by_admin', 'services', serviceId, { status });

    return this.presenceRepo.save(presence);
  }

  /**
   * Cập nhật thông tin hiện diện & vị trí thời gian thực (SERVICE_PRESENCE)
   */
  async updatePresence(
    serviceId: string,
    ownerId: string,
    dto: UpdatePresenceDto,
  ): Promise<Partial<ServicePresenceEntity>> {
    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    if (service.ownerId !== ownerId) {
      throw new ForbiddenException('Bạn không có quyền thay đổi trạng thái dịch vụ này');
    }

    if (service.approvalStatus === ApprovalStatus.SUSPENDED) {
      throw new ForbiddenException(
        'Dịch vụ đang bị đình chỉ bởi Ban Quản trị, không thể cập nhật vị trí hoặc trạng thái.',
      );
    }

    if (service.approvalStatus !== ApprovalStatus.APPROVED) {
      throw new BadRequestException(
        'Dịch vụ chưa được phê duyệt, không thể cập nhật vị trí hoạt động.',
      );
    }

    let presence = await this.presenceRepo.findOne({ where: { serviceId } });
    if (!presence) {
      presence = this.presenceRepo.create({ serviceId });
    }

    if (dto.status !== undefined) {
      presence.status = dto.status;
      presence.pausedUntil =
        dto.status === ServicePresenceStatus.PAUSED && dto.pausedUntil
          ? new Date(dto.pausedUntil)
          : null;
    }

    if (dto.locationSharingEnabled !== undefined) {
      presence.locationSharingEnabled = dto.locationSharingEnabled;
    }

    if (dto.accuracyM !== undefined) {
      presence.locationAccuracyM = dto.accuracyM;
    }

    const saved = await this.presenceRepo.save(presence);

    if (typeof dto.latitude === 'number' && typeof dto.longitude === 'number') {
      await this.dataSource.query(
        `UPDATE service_presence
         SET live_location = ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography,
             location_updated_at = NOW()
         WHERE service_id = $1`,
        [serviceId, dto.longitude, dto.latitude],
      );
      saved.locationUpdatedAt = new Date();
    }

    return saved;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 3a. Admin duyệt service đang PENDING (không có revision)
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
        `Dịch vụ phải ở trạng thái 'PENDING' mới có thể duyệt trực tiếp (hiện tại: ${service.approvalStatus})`,
      );
    }

    service.approvalStatus = ApprovalStatus.APPROVED;
    service.rejectionReason = null;
    service.suspendedUntil = null;

    const saved = await this.serviceRepo.save(service);

    // Tạo (hoặc cập nhật) SERVICE_PRESENCE khi dịch vụ được approve lần đầu
    let presence = await this.presenceRepo.findOne({ where: { serviceId } });
    if (!presence) {
      presence = this.presenceRepo.create({
        serviceId,
        status: ServicePresenceStatus.AVAILABLE,
      });
      await this.presenceRepo.save(presence);
    }

    // Ghi sự kiện kiểm duyệt vào SERVICE_MODERATION_EVENT
    const event = this.moderationRepo.create({
      serviceId,
      action: ModerationAction.APPROVED,
      actedBy: adminId,
    });
    await this.moderationRepo.save(event);

    await this.writeAuditLog(adminId, 'approve_service', 'services', serviceId, null);

    return saved;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 3b-reject. Admin từ chối service đang PENDING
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
        `Dịch vụ phải ở trạng thái 'PENDING' mới có thể từ chối (hiện tại: ${service.approvalStatus})`,
      );
    }

    service.approvalStatus = ApprovalStatus.REJECTED;
    service.rejectionReason = dto.rejectionReason ?? null;

    const saved = await this.serviceRepo.save(service);

    // Ghi sự kiện kiểm duyệt vào SERVICE_MODERATION_EVENT (audit trail)
    const event = this.moderationRepo.create({
      serviceId,
      action: ModerationAction.REJECTED,
      reason: dto.rejectionReason,
      actedBy: adminId,
    });
    await this.moderationRepo.save(event);

    await this.writeAuditLog(adminId, 'reject_service', 'services', serviceId, {
      rejectionReason: dto.rejectionReason,
    });

    return saved;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 3c-suspend. Admin đình chỉ dịch vụ vi phạm chính sách
  // ─────────────────────────────────────────────────────────────────────────────
  async suspendService(
    serviceId: string,
    adminId: string,
    dto: SuspendServiceDto,
  ): Promise<Partial<ServiceEntity>> {
    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    if (service.approvalStatus !== ApprovalStatus.APPROVED) {
      throw new BadRequestException(
        `Chỉ có thể đình chỉ dịch vụ đang hoạt động (APPROVED). Hiện tại: ${service.approvalStatus}`,
      );
    }

    const suspendedUntil = dto.suspendedUntil ? new Date(dto.suspendedUntil) : null;

    service.approvalStatus = ApprovalStatus.SUSPENDED;
    service.suspendedUntil = suspendedUntil;

    const saved = await this.serviceRepo.save(service);

    // Tắt trạng thái vận hành (SERVICE_PRESENCE) khi bị đình chỉ
    const presence = await this.presenceRepo.findOne({ where: { serviceId } });
    if (presence) {
      presence.status = ServicePresenceStatus.OFFLINE;
      presence.pausedUntil = null;
      await this.presenceRepo.save(presence);
    }

    // Ghi sự kiện kiểm duyệt vào SERVICE_MODERATION_EVENT (audit trail)
    const event = this.moderationRepo.create({
      serviceId,
      action: ModerationAction.SUSPENDED,
      reason: dto.suspensionReason,
      suspendedUntil,
      actedBy: adminId,
    });
    await this.moderationRepo.save(event);

    await this.writeAuditLog(adminId, 'suspend_service', 'services', serviceId, {
      suspensionReason: dto.suspensionReason,
      suspendedUntil,
    });

    return saved;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 3d-unsuspend. Admin mở lại dịch vụ sau khi hết hạn hoặc khắc phục vi phạm
  // ─────────────────────────────────────────────────────────────────────────────
  async unsuspendService(
    serviceId: string,
    adminId: string,
  ): Promise<Partial<ServiceEntity>> {
    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    if (service.approvalStatus !== ApprovalStatus.SUSPENDED) {
      throw new BadRequestException(
        `Dịch vụ không ở trạng thái đình chỉ (SUSPENDED). Hiện tại: ${service.approvalStatus}`,
      );
    }

    service.approvalStatus = ApprovalStatus.APPROVED;
    service.suspendedUntil = null;

    const saved = await this.serviceRepo.save(service);

    // Khôi phục trạng thái vận hành về OFFLINE (Provider tự quyết định bật lại)
    let presence = await this.presenceRepo.findOne({ where: { serviceId } });
    if (!presence) {
      presence = this.presenceRepo.create({ serviceId });
    }
    presence.status = ServicePresenceStatus.OFFLINE;
    await this.presenceRepo.save(presence);

    // Ghi sự kiện kiểm duyệt vào SERVICE_MODERATION_EVENT (audit trail)
    const event = this.moderationRepo.create({
      serviceId,
      action: ModerationAction.UNSUSPENDED,
      actedBy: adminId,
    });
    await this.moderationRepo.save(event);

    await this.writeAuditLog(adminId, 'unsuspend_service', 'services', serviceId, null);

    return saved;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 4a. Admin duyệt một service_revision đang PENDING
  //    → Copy nội dung từ revision sang services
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
        `Đề xuất chỉnh sửa phải ở trạng thái 'PENDING' (hiện tại: ${revision.status})`,
      );
    }

    const service = await this.serviceRepo.findOne({ where: { id: serviceId } });
    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Copy nội dung từ revision sang service
      service.name = revision.name;
      service.description = revision.description;
      service.avatarUrl = revision.avatarUrl;
      service.backgroundUrl = revision.backgroundUrl;
      service.phone = revision.phone;
      service.website = revision.website;
      service.address = revision.address;
      service.baseLocation = revision.baseLocation;

      const savedService = await queryRunner.manager.save(ServiceEntity, service);

      revision.status = RevisionStatus.APPROVED;
      revision.reviewedBy = adminId;
      revision.reviewedAt = new Date();
      revision.rejectionReason = null;

      const savedRevision = await queryRunner.manager.save(ServiceRevisionEntity, revision);

      const auditLog = this.auditRepo.create({
        adminId,
        action: 'approve_service_revision',
        targetType: 'service_revisions',
        targetId: revisionId,
        metadata: { serviceId },
      });
      await queryRunner.manager.save(AdminAuditLogEntity, auditLog);

      await queryRunner.commitTransaction();

      return { service: savedService, revision: savedRevision };
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 4b. Admin từ chối một service_revision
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
        `Đề xuất chỉnh sửa phải ở trạng thái 'PENDING' (hiện tại: ${revision.status})`,
      );
    }

    const service = await this.serviceRepo.findOne({ where: { id: serviceId } });
    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      revision.status = RevisionStatus.REJECTED;
      revision.rejectionReason = dto.rejectionReason;
      revision.reviewedBy = adminId;
      revision.reviewedAt = new Date();

      const savedRevision = await queryRunner.manager.save(ServiceRevisionEntity, revision);

      // Ghi lý do từ chối vào services.rejection_reason để Provider thấy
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

      return { service: savedService, revision: savedRevision };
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
   * Lấy danh sách revisions của một dịch vụ.
   * Bảo mật IDOR: chỉ chủ dịch vụ (ownerId === user.id) hoặc admin mới xem được.
   */
  async getRevisions(serviceId: string, user: UserEntity): Promise<ServiceRevisionEntity[]> {
    const service = await this.serviceRepo.findOne({ where: { id: serviceId } });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    if (user.role !== UserRole.ADMIN && service.ownerId !== user.id) {
      throw new ForbiddenException('Bạn không có quyền xem lịch sử chỉnh sửa dịch vụ này');
    }

    return this.revisionRepo.find({
      where: { serviceId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Lấy danh sách dịch vụ thuộc sở hữu của Provider hiện tại
   */
  async getMyServices(userId: string, dto: GetMyServicesDto) {
    const page = Math.max(1, dto.page || 1);
    const limit = Math.max(1, Math.min(100, dto.limit || 20));
    const offset = (page - 1) * limit;

    const params: any[] = [userId, limit, offset];
    let filterClause = '';
    let paramIndex = 4;

    if (dto.approvalStatus) {
      params.push(dto.approvalStatus);
      filterClause += ` AND s.approval_status = $${paramIndex}`;
      paramIndex++;
    }

    if (dto.operatingStatus) {
      params.push(dto.operatingStatus);
      filterClause += ` AND sp.status = $${paramIndex}`;
      paramIndex++;
    }

    const countQuery = `
      SELECT COUNT(s.id)::int AS total
      FROM services s
      LEFT JOIN service_presence sp ON sp.service_id = s.id
      WHERE s.owner_id = $1 AND s.deleted_at IS NULL ${filterClause}
    `;

    const dataQuery = `
      SELECT
        s.id,
        s.owner_id AS "ownerId",
        s.name,
        s.description,
        s.avatar_url AS "avatarUrl",
        s.background_url AS "backgroundUrl",
        s.phone,
        s.website,
        s.address,
        ST_Y(s.base_location::geometry) AS "latitude",
        ST_X(s.base_location::geometry) AS "longitude",
        s.approval_status AS "approvalStatus",
        s.rejection_reason AS "rejectionReason",
        s.suspended_until AS "suspendedUntil",
        sp.status AS "operatingStatus",
        sp.paused_until AS "pausedUntil",
        sp.location_sharing_enabled AS "locationSharingEnabled",
        st.id AS "serviceTypeId",
        st.slug AS "serviceTypeSlug",
        st.name AS "serviceTypeName",
        sc.id AS "categoryId",
        sc.name AS "categoryName",
        sc.slug AS "categorySlug",
        s.created_at AS "createdAt",
        s.updated_at AS "updatedAt"
      FROM services s
      LEFT JOIN service_types st ON st.id = s.service_type_id
      LEFT JOIN service_categories sc ON sc.id = st.category_id
      LEFT JOIN service_presence sp ON sp.service_id = s.id
      WHERE s.owner_id = $1 AND s.deleted_at IS NULL ${filterClause}
      ORDER BY s.created_at DESC
      LIMIT $2 OFFSET $3
    `;

    const countParams = [userId, ...params.slice(3)];
    const [{ total }] = await this.dataSource.query(countQuery, countParams);
    const data = await this.dataSource.query(dataQuery, params);

    return {
      data,
      total: Number(total),
      page,
      limit,
      totalPages: Math.ceil(Number(total) / limit),
    };
  }

  /**
   * Provider xóa mềm dịch vụ của mình
   */
  async deleteService(serviceId: string, ownerId: string): Promise<{ success: boolean; message: string }> {
    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    if (service.ownerId !== ownerId) {
      throw new ForbiddenException('Bạn không có quyền xóa dịch vụ này');
    }

    await this.serviceRepo.softDelete(serviceId);

    const presence = await this.presenceRepo.findOne({ where: { serviceId } });
    if (presence) {
      presence.status = ServicePresenceStatus.OFFLINE;
      presence.pausedUntil = null;
      await this.presenceRepo.save(presence);
    }

    return {
      success: true,
      message: 'Dịch vụ đã được xóa thành công',
    };
  }

  /**
   * Provider hủy đề xuất chỉnh sửa đang chờ duyệt
   */
  async cancelRevision(
    serviceId: string,
    revisionId: string,
    ownerId: string,
  ): Promise<{ success: boolean; message: string; revision: Partial<ServiceRevisionEntity> }> {
    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    if (service.ownerId !== ownerId) {
      throw new ForbiddenException('Bạn không có quyền thao tác trên dịch vụ này');
    }

    const revision = await this.revisionRepo.findOne({
      where: { id: revisionId, serviceId },
    });

    if (!revision) {
      throw new NotFoundException(`Đề xuất chỉnh sửa #${revisionId} không tồn tại hoặc không thuộc dịch vụ này`);
    }

    if (revision.status !== RevisionStatus.PENDING) {
      throw new BadRequestException(
        `Chỉ có thể hủy đề xuất chỉnh sửa đang ở trạng thái PENDING. Hiện tại: ${revision.status}`,
      );
    }

    revision.status = RevisionStatus.CANCELLED;
    revision.rejectionReason = 'Đã hủy bởi chủ dịch vụ';
    const saved = await this.revisionRepo.save(revision);

    return {
      success: true,
      message: 'Đề xuất chỉnh sửa đã được hủy thành công',
      revision: saved,
    };
  }

  /**
   * Lấy thông tin chi tiết dịch vụ.
   * Bảo mật A4: dịch vụ chưa được duyệt chỉ hiển thị cho chủ sở hữu hoặc admin.
   */
  async getServiceById(serviceId: string, requestingUserId?: string, requestingUserRole?: string): Promise<any> {
    const [service] = await this.dataSource.query(
      `
      SELECT
        s.id,
        s.owner_id AS "ownerId",
        s.name,
        s.description,
        s.avatar_url AS "avatarUrl",
        s.background_url AS "backgroundUrl",
        s.phone,
        s.website,
        s.address,
        ST_Y(s.base_location::geometry) AS "latitude",
        ST_X(s.base_location::geometry) AS "longitude",
        s.approval_status AS "approvalStatus",
        s.rejection_reason AS "rejectionReason",
        s.suspended_until AS "suspendedUntil",
        sp.status AS "operatingStatus",
        sp.paused_until AS "pausedUntil",
        sp.location_sharing_enabled AS "locationSharingEnabled",
        st.id AS "serviceTypeId",
        st.slug AS "serviceTypeSlug",
        st.name AS "serviceTypeName",
        sc.id AS "categoryId",
        sc.name AS "categoryName",
        sc.slug AS "categorySlug",
        s.created_at AS "createdAt",
        s.updated_at AS "updatedAt"
      FROM services s
      LEFT JOIN service_types st ON st.id = s.service_type_id
      LEFT JOIN service_categories sc ON sc.id = st.category_id
      LEFT JOIN service_presence sp ON sp.service_id = s.id
      WHERE s.id = $1 AND s.deleted_at IS NULL
    `,
      [serviceId],
    );

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    const isApproved = service.approvalStatus === ApprovalStatus.APPROVED;
    const isOwner = requestingUserId && service.ownerId === requestingUserId;
    const isAdmin = requestingUserRole === UserRole.ADMIN;

    if (!isApproved && !isOwner && !isAdmin) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    return service;
  }

  /**
   * Quét các dịch vụ lân cận theo bán kính không gian PostGIS (ST_DWithin)
   * Sử dụng base_location thay vì location cũ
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
      filterClause += ` AND (sc.slug = $${paramIndex} OR sc.id::text = $${paramIndex})`;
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
        s.background_url AS "backgroundUrl",
        s.phone,
        s.website,
        s.address,
        ST_Y(COALESCE(CASE WHEN sp.location_sharing_enabled = true AND sp.live_location IS NOT NULL THEN sp.live_location ELSE NULL END, s.base_location)::geometry) AS "latitude",
        ST_X(COALESCE(CASE WHEN sp.location_sharing_enabled = true AND sp.live_location IS NOT NULL THEN sp.live_location ELSE NULL END, s.base_location)::geometry) AS "longitude",
        CASE WHEN sp.location_sharing_enabled = true AND sp.live_location IS NOT NULL THEN true ELSE false END AS "isLiveLocation",
        s.approval_status AS "approvalStatus",
        sp.status AS "operatingStatus",
        st.slug AS "serviceTypeSlug",
        st.name AS "serviceTypeName",
        sc.id AS "categoryId",
        sc.name AS "categoryName",
        sc.slug AS "categorySlug",
        ROUND(ST_Distance(COALESCE(CASE WHEN sp.location_sharing_enabled = true AND sp.live_location IS NOT NULL THEN sp.live_location ELSE NULL END, s.base_location), ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography)::numeric, 1) AS "distanceMeters",
        ROUND((ST_Distance(COALESCE(CASE WHEN sp.location_sharing_enabled = true AND sp.live_location IS NOT NULL THEN sp.live_location ELSE NULL END, s.base_location), ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) / 1000)::numeric, 2) AS "distanceKm",
        s.created_at AS "createdAt"
      FROM services s
      LEFT JOIN service_types st ON st.id = s.service_type_id
      LEFT JOIN service_categories sc ON sc.id = st.category_id
      LEFT JOIN service_presence sp ON sp.service_id = s.id
      WHERE s.deleted_at IS NULL
        AND s.approval_status = 'APPROVED'
        AND ST_DWithin(COALESCE(CASE WHEN sp.location_sharing_enabled = true AND sp.live_location IS NOT NULL THEN sp.live_location ELSE NULL END, s.base_location), ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)
        ${filterClause}
      ORDER BY ST_Distance(COALESCE(CASE WHEN sp.location_sharing_enabled = true AND sp.live_location IS NOT NULL THEN sp.live_location ELSE NULL END, s.base_location), ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) ASC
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
        ROUND(ST_Distance(s.base_location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography)::numeric, 1) AS "distanceMeters",
        ROUND((ST_Distance(s.base_location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) / 1000)::numeric, 2) AS "distanceKm"
      `;
      distanceOrder = `ST_Distance(s.base_location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) ASC,`;
      paramIndex = 3;
    }

    let filterClause = '';
    const countParams: any[] = [];
    let countIdx = 1;
    let countFilterClause = '';

    if (dto.category && dto.category.trim() !== '' && dto.category !== 'all') {
      const cat = dto.category.trim();
      params.push(cat);
      filterClause += ` AND (sc.slug = $${paramIndex} OR sc.id::text = $${paramIndex})`;
      paramIndex++;

      countParams.push(cat);
      countFilterClause += ` AND (sc.slug = $${countIdx} OR sc.id::text = $${countIdx})`;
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
      LEFT JOIN service_types st ON st.id = s.service_type_id
      LEFT JOIN service_categories sc ON sc.id = st.category_id
      WHERE s.deleted_at IS NULL
        AND s.approval_status = 'APPROVED'
        ${countFilterClause}
    `,
      countParams,
    );
    const total = countRes[0]?.total || 0;

    let orderBy = 's.created_at DESC';
    if (dto.sortBy === 'distance' && hasCoords) {
      orderBy = `ST_Distance(s.base_location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) ASC`;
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
        s.background_url AS "backgroundUrl",
        s.phone,
        s.website,
        s.address,
        ST_Y(s.base_location::geometry) AS "latitude",
        ST_X(s.base_location::geometry) AS "longitude",
        s.approval_status AS "approvalStatus",
        sp.status AS "operatingStatus",
        sp.paused_until AS "pausedUntil",
        st.slug AS "serviceTypeSlug",
        st.name AS "serviceTypeName",
        sc.id AS "categoryId",
        sc.name AS "categoryName",
        sc.slug AS "categorySlug",
        ${distanceSelect},
        s.created_at AS "createdAt"
      FROM services s
      LEFT JOIN service_types st ON st.id = s.service_type_id
      LEFT JOIN service_categories sc ON sc.id = st.category_id
      LEFT JOIN service_presence sp ON sp.service_id = s.id
      WHERE s.deleted_at IS NULL
        AND s.approval_status = 'APPROVED'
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
    const service = await this.serviceRepo.findOne({ where: { id: serviceId } });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    service.deletedAt = new Date();
    await this.serviceRepo.save(service);

    // Tắt presence khi xóa
    const presence = await this.presenceRepo.findOne({ where: { serviceId } });
    if (presence) {
      presence.status = ServicePresenceStatus.OFFLINE;
      await this.presenceRepo.save(presence);
    }

    await this.writeAuditLog(adminId, 'delete_service', 'services', serviceId, null);
  }

  /**
   * Lấy danh sách danh mục dịch vụ đang hoạt động kèm theo loại hình dịch vụ con và module cấu hình.
   */
  async getCategories() {
    const categories = await this.dataSource.query(`
      SELECT
        id,
        name,
        slug,
        description,
        sort_order AS "sortOrder",
        is_active AS "isActive"
      FROM service_categories
      WHERE is_active = true
      ORDER BY sort_order ASC NULLS LAST, name ASC
    `);

    const types = await this.dataSource.query(`
      SELECT
        st.id,
        st.category_id AS "categoryId",
        st.name,
        st.slug,
        st.description,
        st.sort_order AS "sortOrder",
        st.is_active AS "isActive",
        COALESCE(
          json_agg(
            json_build_object(
              'id', cm.id,
              'code', cm.code,
              'name', cm.name,
              'description', cm.description,
              'isEnabled', stm.is_enabled
            )
          ) FILTER (WHERE cm.id IS NOT NULL),
          '[]'
        ) AS modules
      FROM service_types st
      LEFT JOIN service_type_modules stm ON st.id = stm.service_type_id AND stm.is_enabled = true
      LEFT JOIN config_modules cm ON stm.config_module_id = cm.id AND cm.is_active = true
      WHERE st.is_active = true
      GROUP BY st.id
      ORDER BY st.sort_order ASC NULLS LAST, st.name ASC
    `);

    const typesByCategory = new Map<string, any[]>();
    for (const t of types) {
      if (!typesByCategory.has(t.categoryId)) {
        typesByCategory.set(t.categoryId, []);
      }
      typesByCategory.get(t.categoryId)!.push(t);
    }

    return categories.map((c: any) => ({
      ...c,
      types: typesByCategory.get(c.id) || [],
    }));
  }

  /**
   * Lấy danh sách các loại hình dịch vụ con (tùy chọn lọc theo categoryId hoặc categorySlug).
   */
  async getServiceTypes(categoryIdentifier?: string) {
    let whereClause = 'WHERE st.is_active = true';
    const params: any[] = [];
    if (categoryIdentifier) {
      params.push(categoryIdentifier.trim());
      whereClause += ` AND (st.category_id::text = $1 OR sc.slug = $1)`;
    }

    return this.dataSource.query(`
      SELECT
        st.id,
        st.category_id AS "categoryId",
        sc.name AS "categoryName",
        sc.slug AS "categorySlug",
        st.name,
        st.slug,
        st.description,
        st.sort_order AS "sortOrder",
        st.is_active AS "isActive",
        COALESCE(
          json_agg(
            json_build_object(
              'id', cm.id,
              'code', cm.code,
              'name', cm.name,
              'description', cm.description,
              'isEnabled', stm.is_enabled
            )
          ) FILTER (WHERE cm.id IS NOT NULL),
          '[]'
        ) AS modules
      FROM service_types st
      LEFT JOIN service_categories sc ON st.category_id = sc.id
      LEFT JOIN service_type_modules stm ON st.id = stm.service_type_id AND stm.is_enabled = true
      LEFT JOIN config_modules cm ON stm.config_module_id = cm.id AND cm.is_active = true
      ${whereClause}
      GROUP BY st.id, sc.id
      ORDER BY st.sort_order ASC NULLS LAST, st.name ASC
    `, params);
  }

  /**
   * Đăng ký dịch vụ mới cho người dùng.
   * Mô hình Resource Ownership:
   *   1. Tìm service_type_id theo serviceTypeId hoặc serviceTypeSlug.
   *   2. Insert services record (approval_status = PENDING).
   *   3. Tạo bản ghi service_presence khởi tạo (status = OFFLINE).
   */
  async createService(userId: string, dto: CreateServiceDto) {
    // Kiểm tra service_type hợp lệ
    let serviceTypeId = dto.serviceTypeId;

    if (!serviceTypeId && dto.serviceTypeSlug) {
      const [type] = await this.dataSource.query(
        `SELECT id FROM service_types WHERE slug = $1 AND is_active = true`,
        [dto.serviceTypeSlug],
      );
      if (!type) {
        throw new BadRequestException('Loại hình dịch vụ không tồn tại hoặc đã ngừng hỗ trợ');
      }
      serviceTypeId = type.id;
    }

    if (!serviceTypeId) {
      throw new BadRequestException('Vui lòng chọn loại hình dịch vụ cụ thể');
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Insert service record
      const [created] = await queryRunner.query(
        `INSERT INTO services (
          owner_id,
          service_type_id,
          name,
          description,
          avatar_url,
          background_url,
          phone,
          website,
          address,
          base_location,
          approval_status,
          created_at,
          updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9,
          ST_SetSRID(ST_MakePoint($10, $11), 4326)::geography,
          'PENDING',
          NOW(),
          NOW()
        ) RETURNING id, name, approval_status AS "approvalStatus", created_at AS "createdAt"`,
        [
          userId,
          serviceTypeId,
          dto.name.trim(),
          dto.description?.trim() || null,
          dto.avatarUrl || null,
          dto.backgroundUrl || dto.coverImageUrl || null,
          dto.phone?.trim() || null,
          dto.website?.trim() || null,
          dto.address.trim(),
          dto.longitude,
          dto.latitude,
        ],
      );

      // Tạo bản ghi service_presence khởi tạo
      await queryRunner.query(
        `INSERT INTO service_presence (service_id, status, location_sharing_enabled, updated_at)
         VALUES ($1, 'OFFLINE', false, NOW())`,
        [created.id],
      );

      await queryRunner.commitTransaction();

      return {
        message: 'Hồ sơ đăng ký dịch vụ đã được gửi thành công. Vui lòng chờ Ban Quản trị xét duyệt.',
        service: {
          id: created.id,
          name: created.name,
          approvalStatus: created.approvalStatus,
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
}

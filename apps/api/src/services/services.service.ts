import { allowedLocationTypes, assertProfileMovement, profileBaseLocation } from './service-movement.js';
import { emitRagSyncEvent } from '../ai/rag/rag-sync.events.js';
import { SimulationState } from '../tracking/simulation-state.js';
import {OnlinePresenceService} from '../tracking/online-presence.service.js';
import { MapService } from '../map/map.service.js';
import { resolveServiceAreaRoute } from './service-area-route.js';
import { validateConnectionDetails } from './connection-details.js';
import {
  profileSchemaForCategory,
  type ProfileSchema,
} from './profile-schema.js';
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
import { ServiceProfileEntity } from './entities/service-profile.entity.js';
import { ServiceRevisionEntity } from './entities/service-revision.entity.js';
import { ServicePresenceEntity } from './entities/service-presence.entity.js';
import { ServiceModerationEventEntity } from './entities/service-moderation-event.entity.js';
import { AdminAuditLogEntity } from '../auth/entities/admin-audit-log.entity.js';
import { UserEntity } from '../auth/entities/user.entity.js';
import { UserRole } from '../auth/enums/auth.enums.js';
import {
  ApprovalStatus,
  RevisionStatus,
  ServiceProfileStatus,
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
import { RedisGeoService } from '../tracking/redis-geo.service.js';
import { TrackingGateway } from '../tracking/tracking.gateway.js';
import {
  buildAreaFilterSql,
  buildLexicalMatchSql,
  detectLexicalExtensions,
  type LexicalExtensionFlags,
} from '../ai/tools/lexical-search.util.js';

export interface ServiceAiSearchParams {
  lat?: number;
  lng?: number;
  radiusKm?: number;
  categorySlug?: string;
  keyword?: string;
  province?: string;
  maxPrice?: number;
  mode?: 'planning' | 'realtime';
  limit?: number;
}

/** Kiểu trả về khi Provider cập nhật dịch vụ */
export interface UpdateServiceResult {
  /** true = cập nhật trực tiếp; false = tạo revision/profile đang chờ duyệt */
  directUpdate: boolean;
  message: string;
  service?: Partial<ServiceEntity>;
  profile?: Partial<ServiceProfileEntity>;
  revision?: Partial<ServiceRevisionEntity | ServiceProfileEntity>;
}

@Injectable()
export class ServicesService {
  constructor(
    @InjectRepository(ServiceEntity)
    private readonly serviceRepo: Repository<ServiceEntity>,
    @InjectRepository(ServiceProfileEntity)
    private readonly profileRepo: Repository<ServiceProfileEntity>,
    @InjectRepository(ServiceRevisionEntity)
    private readonly revisionRepo: Repository<ServiceRevisionEntity>,
    @InjectRepository(ServicePresenceEntity)
    private readonly presenceRepo: Repository<ServicePresenceEntity>,
    @InjectRepository(ServiceModerationEventEntity)
    private readonly moderationRepo: Repository<ServiceModerationEventEntity>,
    @InjectRepository(AdminAuditLogEntity)
    private readonly auditRepo: Repository<AdminAuditLogEntity>,
    private readonly dataSource: DataSource,
    private readonly redisGeoService: RedisGeoService,
    private readonly trackingGateway: TrackingGateway,
    @Inject(MapService) private readonly mapService?: MapService,
    @Inject(OnlinePresenceService) private readonly onlinePresence?: OnlinePresenceService,
    @Inject(SimulationState) private readonly simulation?: SimulationState,
  ) {}

  private locationPoint(geography:boolean) {
    const fallback=geography?'COALESCE(pub.base_location::geography, s.base_location, CASE WHEN sp.location_sharing_enabled = true THEN sp.live_location END)':'COALESCE(pub.base_location::geometry, s.base_location::geometry, CASE WHEN sp.location_sharing_enabled = true THEN sp.live_location::geometry END)';
    return this.simulation?.pointSql(fallback,!geography) ?? fallback;
  }

  async heartbeat(ownerId:string){return this.onlinePresence!.heartbeat(ownerId)}

  private async requireRideCapacityGrant(
    details: Record<string, unknown> | undefined,
    serviceTypeId: string,
    db: Pick<DataSource, 'query'>,
  ) {
    if (details?.rideCapacity === undefined) return;
    const [grant] = await db.query(`SELECT 1 FROM service_type_modules tm
      JOIN config_modules cm ON cm.id=tm.config_module_id
      WHERE tm.service_type_id=$1 AND tm.is_enabled AND cm.code IN ('ride_hailing','technical_assistance') AND cm.is_active`, [serviceTypeId]);
    if (!grant) throw new BadRequestException('Loại hình chưa được cấp chức năng tiếp nhận yêu cầu');
  }

  private async resolveConnectionDetails(value: unknown, category: string, publishedRoute: unknown = undefined) {
    const details = validateConnectionDetails(
      value,
      profileSchemaForCategory(category),
    );
    if (details.serviceAreaMode === 'route') {
      const requested = details.serviceRoute as { vehicle: string; waypoints: number[][] };
      const approved = publishedRoute as {
        vehicle?: string; waypoints?: number[][];
        geometry?: { type: string; coordinates: number[][] };
        distanceMeters?: number; durationSeconds?: number; pathSource?: string; waypointGeometryIndices?: number[];
      } | undefined;
      if (approved?.geometry?.type === 'LineString' &&
          approved.geometry.coordinates?.length >= 2 &&
          requested.vehicle === approved.vehicle &&
          JSON.stringify(requested.waypoints) === JSON.stringify(approved.waypoints)) {
        return { ...details, serviceRoute: {
          ...requested,
          geometry: approved.geometry,
          distanceMeters: approved.distanceMeters,
          durationSeconds: approved.durationSeconds,
          pathSource: approved.pathSource,
          waypointGeometryIndices: approved.waypointGeometryIndices,
        } };
      }
      if (!this.mapService && requested.vehicle !== 'boat')
        throw new BadRequestException('Dịch vụ chỉ đường chưa sẵn sàng');
      return resolveServiceAreaRoute(details, this.mapService!);
    }
    return details;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 1. Provider cập nhật thông tin dịch vụ (quản lý qua SERVICE_PROFILE)
  //    Nhánh A: Dịch vụ chưa live (chưa có published_profile_id) → cập nhật profile PENDING
  //    Nhánh B: Dịch vụ đang live (APPROVED) → tạo/cập nhật phiên bản profile PENDING mới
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

    const [currentType] = await this.dataSource.query(
      `SELECT st.id, st.slug, sc.slug AS "categorySlug" FROM service_types st
       JOIN service_categories sc ON sc.id = st.category_id WHERE st.id = $1`,
      [service.serviceTypeId],
    );
    if (
      (dto.serviceTypeId && dto.serviceTypeId !== service.serviceTypeId) ||
      (dto.serviceTypeSlug && dto.serviceTypeSlug !== currentType?.slug)
    ) {
      throw new BadRequestException(
        'Không đổi loại của hồ sơ hiện có; hãy đăng ký dịch vụ phù hợp riêng',
      );
    }
    const requestedRoute = (dto.connectionDetails as Record<string, any> | undefined)?.serviceRoute;
    const published = requestedRoute && service.publishedProfileId
      ? await this.profileRepo.findOne({ where: { id: service.publishedProfileId } })
      : null;
    const publishedRoute = published?.connectionDetails?.serviceRoute;
    const details =
      dto.connectionDetails === undefined
        ? undefined
        : await this.resolveConnectionDetails(
            dto.connectionDetails,
            currentType?.categorySlug,
            publishedRoute,
          );

    await this.requireRideCapacityGrant(details, service.serviceTypeId, this.dataSource);

    const isLive =
      Boolean(service.publishedProfileId) ||
      service.approvalStatus === ApprovalStatus.APPROVED;

    // ── Nhánh A: Dịch vụ chưa live (vừa tạo hoặc đang chờ duyệt / bị từ chối) ──
    if (!isLive) {
      let profile = await this.profileRepo.findOne({
        where: { serviceId },
        order: { versionNo: 'DESC' },
      });

      if (!profile || profile.status !== ServiceProfileStatus.PENDING) {
        const nextVersion = profile ? profile.versionNo + 1 : 1;
        profile = this.profileRepo.create({
          ...profile,
          id: undefined,
          serviceId,
          versionNo: nextVersion,
          status: ServiceProfileStatus.PENDING,
        });
      }

      if (dto.name !== undefined) profile.name = dto.name;
      if (dto.description !== undefined)
        profile.description = dto.description?.trim() || null;
      if (dto.avatarUrl !== undefined)
        profile.avatarUrl = dto.avatarUrl?.trim() || null;
      if (dto.backgroundUrl !== undefined)
        profile.backgroundUrl = dto.backgroundUrl?.trim() || null;
      if (dto.coverImageUrl !== undefined)
        profile.backgroundUrl = dto.coverImageUrl?.trim() || null;
      if (dto.phone !== undefined) profile.phone = dto.phone?.trim() || null;
      if (dto.website !== undefined)
        profile.website = dto.website?.trim() || null;
      if (dto.address !== undefined)
        profile.address = dto.address?.trim() || null;
      if (details !== undefined) profile.connectionDetails = details;
      profile.baseLocation = profileBaseLocation(profile.baseLocation, dto, currentType?.categorySlug, profile.connectionDetails ?? {}, currentType?.slug);
      profile.status = ServiceProfileStatus.PENDING;
      profile.rejectionReason = null;

      const savedProfile = await this.profileRepo.save(profile);

      // Sync legacy columns trên service để backward compat
      service.name = savedProfile.name;
      service.description = savedProfile.description;
      service.avatarUrl = savedProfile.avatarUrl;
      service.backgroundUrl = savedProfile.backgroundUrl;
      service.phone = savedProfile.phone;
      service.website = savedProfile.website;
      service.address = savedProfile.address;
      service.baseLocation = savedProfile.baseLocation;
      service.approvalStatus = ServiceProfileStatus.PENDING;
      service.rejectionReason = null;

      const saved = await this.serviceRepo.save(service);

      if (savedProfile.baseLocation !== null && dto.latitude !== undefined && dto.longitude !== undefined) {
        await this.dataSource.query(
          `UPDATE services SET base_location = ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography WHERE id = $3`,
          [dto.longitude, dto.latitude, serviceId],
        );
      }

      emitRagSyncEvent({
        sourceType: 'service',
        sourceId: serviceId,
        action: 'delete',
      });

      return {
        directUpdate: true,
        message: 'Thông tin dịch vụ đã được cập nhật và đang chờ phê duyệt',
        service: saved,
        profile: savedProfile,
        revision: savedProfile as any,
      };
    }

    // ── Nhánh B: Dịch vụ đang live (APPROVED) → tạo / cập nhật hồ sơ PENDING ──
    let pendingProfile = await this.profileRepo.findOne({
      where: { serviceId, status: ServiceProfileStatus.PENDING },
    });

    if (pendingProfile) {
      if (dto.name !== undefined) pendingProfile.name = dto.name;
      if (dto.description !== undefined)
        pendingProfile.description = dto.description?.trim() || null;
      if (dto.avatarUrl !== undefined)
        pendingProfile.avatarUrl = dto.avatarUrl?.trim() || null;
      if (dto.backgroundUrl !== undefined)
        pendingProfile.backgroundUrl = dto.backgroundUrl?.trim() || null;
      if (dto.coverImageUrl !== undefined)
        pendingProfile.backgroundUrl = dto.coverImageUrl?.trim() || null;
      if (dto.phone !== undefined)
        pendingProfile.phone = dto.phone?.trim() || null;
      if (dto.website !== undefined)
        pendingProfile.website = dto.website?.trim() || null;
      if (dto.address !== undefined)
        pendingProfile.address = dto.address?.trim() || null;
      if (details !== undefined) pendingProfile.connectionDetails = details;
      pendingProfile.baseLocation = profileBaseLocation(pendingProfile.baseLocation, dto, currentType?.categorySlug, pendingProfile.connectionDetails ?? {}, currentType?.slug);
      pendingProfile.rejectionReason = null;
    } else {
      const currentProfile = service.publishedProfileId
        ? await this.profileRepo.findOne({
            where: { id: service.publishedProfileId },
          })
        : null;
      const latestProfile = await this.profileRepo.findOne({
        where: { serviceId },
        order: { versionNo: 'DESC' },
      });
      const nextVersion = (latestProfile?.versionNo || 1) + 1;

      pendingProfile = this.profileRepo.create({
        serviceId,
        versionNo: nextVersion,
        name: dto.name ?? currentProfile?.name ?? service.name ?? '',
        description:
          dto.description !== undefined
            ? (dto.description?.trim() || null)
            : (currentProfile?.description ?? service.description),
        avatarUrl:
          dto.avatarUrl !== undefined
            ? (dto.avatarUrl?.trim() || null)
            : (currentProfile?.avatarUrl ?? service.avatarUrl),
        backgroundUrl:
          (dto.backgroundUrl ?? dto.coverImageUrl) !== undefined
            ? ((dto.backgroundUrl ?? dto.coverImageUrl)?.trim() || null)
            : (currentProfile?.backgroundUrl ?? service.backgroundUrl),
        phone:
          dto.phone !== undefined
            ? (dto.phone?.trim() || null)
            : (currentProfile?.phone ?? service.phone),
        website:
          dto.website !== undefined
            ? (dto.website?.trim() || null)
            : (currentProfile?.website ?? service.website),
        address:
          dto.address !== undefined
            ? (dto.address?.trim() || null)
            : (currentProfile?.address ?? service.address),
        baseLocation: profileBaseLocation(
          currentProfile ? currentProfile.baseLocation : service.baseLocation,
          dto, currentType?.categorySlug, details ?? currentProfile?.connectionDetails ?? {}, currentType?.slug,
        ),
        connectionDetails: details ?? currentProfile?.connectionDetails ?? {},
        status: ServiceProfileStatus.PENDING,
      });
    }

    const savedPendingProfile = await this.profileRepo.save(pendingProfile);

    // Backward compat với bảng legacy service_revisions nếu cần
    try {
      let legacyRev = await this.revisionRepo.findOne({
        where: { serviceId, status: RevisionStatus.PENDING },
      });
      const revData: Partial<ServiceRevisionEntity> = {
        serviceId,
        name: savedPendingProfile.name ?? '',
        description: savedPendingProfile.description,
        avatarUrl: savedPendingProfile.avatarUrl,
        backgroundUrl: savedPendingProfile.backgroundUrl,
        phone: savedPendingProfile.phone,
        website: savedPendingProfile.website,
        address: savedPendingProfile.address,
        baseLocation: savedPendingProfile.baseLocation,
        status: RevisionStatus.PENDING,
      };
      if (legacyRev) Object.assign(legacyRev, revData);
      else legacyRev = this.revisionRepo.create(revData);
      await this.revisionRepo.save(legacyRev);
    } catch {
      // bỏ qua nếu không dùng
    }

    return {
      directUpdate: false,
      message:
        'Đề xuất chỉnh sửa đã được gửi. Dịch vụ của bạn vẫn hiển thị bình thường trong khi chờ Admin phê duyệt bản chỉnh sửa',
      profile: savedPendingProfile,
      revision: savedPendingProfile as any,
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
    const result = await this.dataSource.transaction(async manager => {
    // Serialize with request creation, offers and acceptance before reading their state.
    await manager.query("SET LOCAL lock_timeout='5s'");
    await manager.query('SELECT pg_advisory_xact_lock(830121)');
    const serviceRepo = manager.getRepository(ServiceEntity);
    const presenceRepo = manager.getRepository(ServicePresenceEntity);
    const service = await serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    if (service.ownerId !== ownerId) {
      throw new ForbiddenException(
        'Bạn không có quyền thay đổi trạng thái dịch vụ này',
      );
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

    if(dto.isActive===undefined && dto.status===undefined)throw new BadRequestException('Cần chọn trạng thái hoạt động');
    const targetActive=dto.isActive ?? (dto.status!==ServicePresenceStatus.OFFLINE);
    let targetStatus=dto.status || (targetActive?ServicePresenceStatus.AVAILABLE:ServicePresenceStatus.OFFLINE);
    if(targetActive===(targetStatus===ServicePresenceStatus.OFFLINE))throw new BadRequestException('Trạng thái online và phục vụ không thống nhất');
    if (!targetActive || targetStatus !== ServicePresenceStatus.AVAILABLE) {
      const [waiting] = await manager.query(`SELECT (
        EXISTS(SELECT 1 FROM booking.requests r WHERE r.data->>'serviceId'=$1
          AND r.data->>'status'='PENDING_ACCEPTANCE'
          AND (r.data->>'expiresAt')::numeric>extract(epoch FROM clock_timestamp())*1000)
        OR EXISTS(SELECT 1 FROM booking.offers o JOIN booking.requests r ON r.id=o.request_id
          WHERE o.data->>'serviceId'=$1 AND o.data->>'status'='PENDING'
          AND r.data->>'status'='PENDING_OFFERS'
          AND (o.data->>'expiresAt')::numeric>extract(epoch FROM clock_timestamp())*1000
          AND (r.data->>'expiresAt')::numeric>extract(epoch FROM clock_timestamp())*1000)
        OR EXISTS(SELECT 1 FROM connection_workflows.sessions cs
          WHERE cs.kind='COLLECTION' AND cs.service_id::text=$1
          AND cs.status='PENDING'
          AND COALESCE((cs.data->>'expiresAt')::timestamptz, cs.created_at + interval '60 seconds') > clock_timestamp())
        OR EXISTS(SELECT 1 FROM connection_workflows.sessions cs
          WHERE cs.kind='COLLECTION' AND cs.status='PENDING' AND cs.service_id IS NULL
          AND EXISTS(SELECT 1 FROM jsonb_array_elements(COALESCE(cs.data->'offers','[]'::jsonb)) o
            WHERE o->>'serviceId'=$1 AND o->>'status'='PENDING'))
        ) AS pending`, [serviceId]);
      if (waiting?.pending) throw new ConflictException('Hãy phản hồi yêu cầu hoặc rút đề nghị đang chờ trước khi đổi trạng thái tiếp nhận.');
    }
    if (!targetActive) {
      const [activeDelivery] = await manager.query(
        `SELECT EXISTS(
          SELECT 1 FROM connection_workflows.sessions x
          JOIN services s ON s.id=$1
          WHERE x.kind='COLLECTION' AND x.provider_id=s.owner_id
            AND x.status IN ('ACCEPTED','PICKED_UP')
            AND EXISTS(SELECT 1 FROM service_module_configs mc WHERE mc.service_id=s.id AND mc.module_code='delivery' AND mc.is_enabled)
        ) AS busy`,
        [serviceId],
      );
      if (activeDelivery?.busy) {
        throw new ConflictException('Đang có đơn giao hàng đang thực hiện; vui lòng hoàn tất trước khi chuyển sang ngoại tuyến.');
      }
    }
    if(targetActive){
      const rows=await manager.query(`SELECT sc.slug AS "categorySlug",COALESCE((pub.connection_details->>'rideCapacity')::int,c.capacity_limit,1) AS capacity,(SELECT count(*)::int FROM booking.requests r WHERE r.data->>'serviceId'=s.id::text AND r.data->>'status'='ACCEPTED') AS occupied,(COALESCE(jsonb_array_length(c.occupied),0)>0 OR COALESCE((SELECT jsonb_array_length(mc.config_data->'occupied') FROM service_module_configs mc WHERE mc.service_id=s.id AND mc.module_code='technical_assistance'),0)>0) AS "hasStoredOccupied",EXISTS(SELECT 1 FROM connection_workflows.sessions x WHERE x.kind='COLLECTION' AND x.provider_id=s.owner_id AND x.status IN ('ACCEPTED','PICKED_UP') AND EXISTS(SELECT 1 FROM service_module_configs mc WHERE mc.service_id=s.id AND mc.module_code='delivery' AND mc.is_enabled)) AS "deliveryBusy" FROM services s JOIN service_types t ON t.id=s.service_type_id JOIN service_categories sc ON sc.id=t.category_id LEFT JOIN booking.capacity c ON c.service_id=s.id LEFT JOIN service_profiles pub ON pub.id=s.published_profile_id AND pub.service_id=s.id AND pub.status='APPROVED' WHERE s.id=$1`,[serviceId]);
      const row=rows?.[0];
      if(row && (row.deliveryBusy===true||Number(row.occupied)>=Number(row.capacity))){
        const isDeliveryOnlyBusy = row.deliveryBusy === true && Number(row.occupied) < Number(row.capacity);
        if(dto.status===ServicePresenceStatus.AVAILABLE || (!isDeliveryOnlyBusy && row.categorySlug!=='an-uong' && dto.status && dto.status!==ServicePresenceStatus.BUSY))throw new BadRequestException('Đang phục vụ hết khả năng tiếp nhận; không thể chuyển sang sẵn sàng');
        if(!isDeliveryOnlyBusy || dto.status !== ServicePresenceStatus.PAUSED) targetStatus=ServicePresenceStatus.BUSY;
      } else if(row?.hasStoredOccupied && Number(row.occupied)===0){
        await manager.query(`UPDATE booking.capacity SET occupied='[]'::jsonb WHERE service_id=$1`,[serviceId]);
        await manager.query(`UPDATE public.service_module_configs SET config_data=jsonb_set(COALESCE(config_data,'{}'::jsonb),'{occupied}','[]'::jsonb),updated_at=clock_timestamp() WHERE service_id=$1 AND module_code='technical_assistance' AND config_data ? 'occupied'`,[serviceId]);
      }
    }

    // Cập nhật bảng SERVICES
    service.isActive = targetActive;
    await serviceRepo.save(service);

    // Cập nhật hoặc tạo mới bản ghi SERVICE_PRESENCE
    let presence = await presenceRepo.findOne({ where: { serviceId } });
    if (!presence) {
      presence = presenceRepo.create({ serviceId });
    }

    presence.status = targetStatus;
    presence.pausedUntil =
      targetStatus === ServicePresenceStatus.PAUSED && dto.pausedUntil
        ? new Date(dto.pausedUntil)
        : null;

    const savedPresence = await presenceRepo.save(presence);
    return {
      ...savedPresence,
      isActive: service.isActive,
    } as Partial<ServicePresenceEntity> & {isActive:boolean};
    });
    if(result.isActive && ['AVAILABLE','BUSY','PAUSED'].includes(result.status!))await this.onlinePresence?.heartbeat(ownerId);else await this.onlinePresence?.stop([serviceId]);
    this.trackingGateway.broadcastServiceStatusChanged({serviceId,status:result.status!,isActive:result.isActive});
    return result;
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

    service.isActive =
      status === ServicePresenceStatus.AVAILABLE ||
      status === ServicePresenceStatus.BUSY || status === ServicePresenceStatus.PAUSED;
    await this.serviceRepo.save(service);

    let presence = await this.presenceRepo.findOne({ where: { serviceId } });
    if (!presence) {
      presence = this.presenceRepo.create({ serviceId });
    }

    presence.status = status;
    if (status !== ServicePresenceStatus.PAUSED) {
      presence.pausedUntil = null;
    }

    await this.writeAuditLog(
      adminId,
      'update_operating_status_by_admin',
      'services',
      serviceId,
      { status },
    );

    const saved = await this.presenceRepo.save(presence);
    // Administrative permission changes do not impersonate a connected owner.
    if(!service.isActive)await this.onlinePresence?.stop([serviceId]);
    this.trackingGateway.broadcastServiceStatusChanged({
      serviceId,
      status,
      isActive: service.isActive,
    });
    return saved;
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
      throw new ForbiddenException(
        'Bạn không có quyền thay đổi trạng thái dịch vụ này',
      );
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
      await this.updateOperatingStatus(serviceId,ownerId,{status:dto.status,pausedUntil:dto.pausedUntil});
      presence.status = dto.status;
      presence.pausedUntil =
        dto.status === ServicePresenceStatus.PAUSED && dto.pausedUntil
          ? new Date(dto.pausedUntil)
          : null;
    }

    if (dto.locationSharingEnabled !== undefined) {
      presence.locationSharingEnabled = dto.locationSharingEnabled;
    }

    if(dto.status!==undefined){service.isActive=['AVAILABLE','BUSY','PAUSED'].includes(dto.status);await this.serviceRepo.save(service);}
    const saved = await this.presenceRepo.save(presence);
    if(service.isActive && ['AVAILABLE','BUSY','PAUSED'].includes(saved.status))await this.onlinePresence?.heartbeat(ownerId);else await this.onlinePresence?.stop([serviceId]);

    // Vị trí dịch vụ di động chỉ nhận từ vị trí tài khoản (AccountLocationService) hoặc giả lập quản trị (KT62).
    return saved;
  }

  private async runModerationTx<T>(
    work: (tx: {
      serviceRepo: Repository<ServiceEntity>;
      profileRepo: Repository<ServiceProfileEntity>;
      revisionRepo: Repository<ServiceRevisionEntity>;
      presenceRepo: Repository<ServicePresenceEntity>;
      moderationRepo: Repository<ServiceModerationEventEntity>;
      auditRepo: Repository<AdminAuditLogEntity>;
      hasLockSupport: boolean;
      save: <E>(EntityClass: any, entity: E) => Promise<E>;
    }) => Promise<T>,
  ): Promise<T> {
    if (typeof this.dataSource?.createQueryRunner !== 'function') {
      return work({
        serviceRepo: this.serviceRepo,
        profileRepo: this.profileRepo,
        revisionRepo: this.revisionRepo,
        presenceRepo: this.presenceRepo,
        moderationRepo: this.moderationRepo,
        auditRepo: this.auditRepo,
        hasLockSupport: false,
        save: <E>(_EntityClass: any, entity: E) => Promise.resolve(entity),
      });
    }
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      const manager = queryRunner.manager as any;
      const hasLockSupport = typeof manager?.getRepository === 'function';
      const result = await work({
        serviceRepo: hasLockSupport
          ? manager.getRepository(ServiceEntity)
          : this.serviceRepo,
        profileRepo: hasLockSupport
          ? manager.getRepository(ServiceProfileEntity)
          : this.profileRepo,
        revisionRepo: hasLockSupport
          ? manager.getRepository(ServiceRevisionEntity)
          : this.revisionRepo,
        presenceRepo: hasLockSupport
          ? manager.getRepository(ServicePresenceEntity)
          : this.presenceRepo,
        moderationRepo: hasLockSupport
          ? manager.getRepository(ServiceModerationEventEntity)
          : this.moderationRepo,
        auditRepo: hasLockSupport
          ? manager.getRepository(AdminAuditLogEntity)
          : this.auditRepo,
        hasLockSupport,
        save: <E>(EntityClass: any, entity: E) =>
          manager.save(EntityClass, entity),
      });
      await queryRunner.commitTransaction();
      return result;
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 3a. Admin duyệt service đang PENDING (không có revision/profile phụ)
  // ─────────────────────────────────────────────────────────────────────────────
  async approveService(
    serviceId: string,
    adminId: string,
  ): Promise<Partial<ServiceEntity>> {
    const saved = await this.runModerationTx(async (tx) => {
      const service = await tx.serviceRepo.findOne({
        where: { id: serviceId },
        ...(tx.hasLockSupport ? { lock: { mode: 'pessimistic_write' } } : {}),
      });

      if (!service) {
        throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
      }

      if (service.approvalStatus !== ApprovalStatus.PENDING) {
        throw new BadRequestException(
          `Dịch vụ phải ở trạng thái 'PENDING' mới có thể duyệt trực tiếp (hiện tại: ${service.approvalStatus})`,
        );
      }

      // Cập nhật profile PENDING thành APPROVED
      const pendingProfile = await tx.profileRepo.findOne({
        where: { serviceId, status: ServiceProfileStatus.PENDING },
        order: { versionNo: 'DESC' },
        ...(tx.hasLockSupport ? { lock: { mode: 'pessimistic_write' } } : {}),
      });

      // A stale service flag must not publish an already reviewed profile.
      if (!pendingProfile) {
        const latestProfile = await tx.profileRepo.findOne({
          where: { serviceId },
          order: { versionNo: 'DESC' },
        });
        if (latestProfile) {
          throw new BadRequestException(
            'Không có hồ sơ đang chờ duyệt. Chủ dịch vụ cần gửi lại hồ sơ trước khi phê duyệt.',
          );
        }
      }

      if (pendingProfile) {
        assertProfileMovement(pendingProfile.baseLocation, pendingProfile.connectionDetails ?? {});
        pendingProfile.status = ServiceProfileStatus.APPROVED;
        pendingProfile.reviewedBy = adminId;
        pendingProfile.reviewedAt = new Date();
        pendingProfile.rejectionReason = null;
        await tx.profileRepo.save(pendingProfile);

        service.publishedProfileId = pendingProfile.id;
        service.name = pendingProfile.name;
        service.description = pendingProfile.description;
        service.avatarUrl = pendingProfile.avatarUrl;
        service.backgroundUrl = pendingProfile.backgroundUrl;
        service.phone = pendingProfile.phone;
        service.website = pendingProfile.website;
        service.address = pendingProfile.address;
        service.baseLocation = pendingProfile.baseLocation;
      }

      service.approvalStatus = ApprovalStatus.APPROVED;
      service.isActive = false;
      service.rejectionReason = null;
      service.suspendedUntil = null;
      service.suspendedAt = null;

      const savedService = await tx.serviceRepo.save(service);

      // Tạo (hoặc cập nhật) SERVICE_PRESENCE khi dịch vụ được approve lần đầu
      let presence = await tx.presenceRepo.findOne({ where: { serviceId } });
      if (!presence) {
        presence = tx.presenceRepo.create({
          serviceId,
          status: ServicePresenceStatus.OFFLINE,
        });
        await tx.presenceRepo.save(presence);
      }

      if (tx.auditRepo) {
        const auditLog = tx.auditRepo.create({
          adminId,
          action: 'approve_service',
          targetType: 'services',
          targetId: serviceId,
          metadata: null,
        });
        await tx.auditRepo.save(auditLog);
      }

      return savedService;
    });

    emitRagSyncEvent({
      sourceType: 'service',
      sourceId: serviceId,
      action: 'upsert',
    });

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
    const saved = await this.runModerationTx(async (tx) => {
      const service = await tx.serviceRepo.findOne({
        where: { id: serviceId },
        ...(tx.hasLockSupport ? { lock: { mode: 'pessimistic_write' } } : {}),
      });

      if (!service) {
        throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
      }

      if (service.approvalStatus !== ApprovalStatus.PENDING) {
        throw new BadRequestException(
          `Dịch vụ phải ở trạng thái 'PENDING' mới có thể từ chối (hiện tại: ${service.approvalStatus})`,
        );
      }

      // Cập nhật profile PENDING thành REJECTED
      const pendingProfile = await tx.profileRepo.findOne({
        where: { serviceId, status: ServiceProfileStatus.PENDING },
        order: { versionNo: 'DESC' },
        ...(tx.hasLockSupport ? { lock: { mode: 'pessimistic_write' } } : {}),
      });

      if (pendingProfile) {
        pendingProfile.status = ServiceProfileStatus.REJECTED;
        pendingProfile.rejectionReason = dto.rejectionReason ?? null;
        pendingProfile.reviewedBy = adminId;
        pendingProfile.reviewedAt = new Date();
        await tx.profileRepo.save(pendingProfile);
      }

      service.approvalStatus = ApprovalStatus.REJECTED;
      service.rejectionReason = dto.rejectionReason ?? null;

      const savedService = await tx.serviceRepo.save(service);

      const auditLog = tx.auditRepo.create({
        adminId,
        action: 'reject_service',
        targetType: 'services',
        targetId: serviceId,
        metadata: { rejectionReason: dto.rejectionReason },
      });
      await tx.auditRepo.save(auditLog);

      return savedService;
    });

    emitRagSyncEvent({
      sourceType: 'service',
      sourceId: serviceId,
      action: 'delete',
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
    const saved = await this.runModerationTx(async (tx) => {
      const service = await tx.serviceRepo.findOne({
        where: { id: serviceId },
        ...(tx.hasLockSupport ? { lock: { mode: 'pessimistic_write' } } : {}),
      });

      if (!service) {
        throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
      }

      if (service.approvalStatus !== ApprovalStatus.APPROVED) {
        throw new BadRequestException(
          `Chỉ có thể đình chỉ dịch vụ đang hoạt động (APPROVED). Hiện tại: ${service.approvalStatus}`,
        );
      }

      const suspendedUntil = dto.suspendedUntil
        ? new Date(dto.suspendedUntil)
        : null;

      service.approvalStatus = ApprovalStatus.SUSPENDED;
      service.suspendedAt = new Date();
      service.suspendedUntil = suspendedUntil;

      const savedService = await tx.serviceRepo.save(service);

      // Tắt tiếp nhận trực tuyến khi bị đình chỉ, nhưng bảo toàn quyết định tạm dừng PAUSED của chủ dịch vụ
      const presence = await tx.presenceRepo.findOne({ where: { serviceId } });
      if (presence) {
        if (presence.status !== ServicePresenceStatus.PAUSED) {
          presence.status = ServicePresenceStatus.OFFLINE;
        }
        presence.pausedUntil = null;
        await tx.presenceRepo.save(presence);
      }

      // Ghi sự kiện kiểm duyệt vào SERVICE_MODERATION_EVENT (audit trail)
      const event = tx.moderationRepo.create({
        serviceId,
        action: ModerationAction.SUSPENDED,
        reason: dto.suspensionReason,
        suspendedUntil,
        actedBy: adminId,
      });
      await tx.moderationRepo.save(event);

      const auditLog = tx.auditRepo.create({
        adminId,
        action: 'suspend_service',
        targetType: 'services',
        targetId: serviceId,
        metadata: {
          suspensionReason: dto.suspensionReason,
          suspendedUntil,
        },
      });
      await tx.auditRepo.save(auditLog);

      return savedService;
    });

    await this.onlinePresence?.stop([serviceId]);

    emitRagSyncEvent({
      sourceType: 'service',
      sourceId: serviceId,
      action: 'delete',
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
    const saved = await this.runModerationTx(async (tx) => {
      const service = await tx.serviceRepo.findOne({
        where: { id: serviceId },
        ...(tx.hasLockSupport ? { lock: { mode: 'pessimistic_write' } } : {}),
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
      service.suspendedAt = null;
      service.suspendedUntil = null;

      const savedService = await tx.serviceRepo.save(service);

      // Bảo toàn trạng thái PAUSED/OFFLINE hiện có; không tự mở nhận khách hay ghi đè quyết định tạm dừng của chủ
      let presence = await tx.presenceRepo.findOne({ where: { serviceId } });
      if (!presence) {
        presence = tx.presenceRepo.create({
          serviceId,
          status: ServicePresenceStatus.OFFLINE,
        });
        await tx.presenceRepo.save(presence);
      } else if (
        presence.status !== ServicePresenceStatus.PAUSED &&
        presence.status !== ServicePresenceStatus.OFFLINE
      ) {
        presence.status = ServicePresenceStatus.OFFLINE;
        await tx.presenceRepo.save(presence);
      }

      // Ghi sự kiện kiểm duyệt vào SERVICE_MODERATION_EVENT (audit trail)
      const event = tx.moderationRepo.create({
        serviceId,
        action: ModerationAction.UNSUSPENDED,
        actedBy: adminId,
      });
      await tx.moderationRepo.save(event);

      const auditLog = tx.auditRepo.create({
        adminId,
        action: 'unsuspend_service',
        targetType: 'services',
        targetId: serviceId,
        metadata: null,
      });
      await tx.auditRepo.save(auditLog);

      return savedService;
    });

    emitRagSyncEvent({
      sourceType: 'service',
      sourceId: serviceId,
      action: 'upsert',
    });

    return saved;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 4a. Admin duyệt một đề xuất chỉnh sửa (service_profiles hoặc service_revisions)
  // ─────────────────────────────────────────────────────────────────────────────
  async approveRevision(
    serviceId: string,
    revisionId: string,
    adminId: string,
  ): Promise<{
    service: Partial<ServiceEntity>;
    revision?: any;
    profile?: any;
  }> {
    const result = await this.runModerationTx(async (tx) => {
      const service = await tx.serviceRepo.findOne({
        where: { id: serviceId },
        ...(tx.hasLockSupport ? { lock: { mode: 'pessimistic_write' } } : {}),
      });
      if (!service) {
        throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
      }

      if (service.approvalStatus === ApprovalStatus.SUSPENDED) {
        throw new BadRequestException(
          'Không thể duyệt bản chỉnh sửa khi dịch vụ đang bị đình chỉ. Vui lòng gỡ đình chỉ trước.',
        );
      }

      const previouslyMobile = service.baseLocation == null;

      // 1. Kiểm tra trong service_profiles trước (có khóa ghi tránh duyệt song song)
      const profile = await tx.profileRepo.findOne({
        where: { id: revisionId, serviceId },
        ...(tx.hasLockSupport ? { lock: { mode: 'pessimistic_write' } } : {}),
      });

      let savedProfile: ServiceProfileEntity | null = null;
      let savedRevision: ServiceRevisionEntity | null = null;

      if (profile) {
        if (profile.status !== ServiceProfileStatus.PENDING) {
          throw new BadRequestException(
            `Hồ sơ dịch vụ phải ở trạng thái 'PENDING' (hiện tại: ${profile.status})`,
          );
        }

        assertProfileMovement(profile.baseLocation, profile.connectionDetails ?? {});
        profile.status = ServiceProfileStatus.APPROVED;
        profile.reviewedBy = adminId;
        profile.reviewedAt = new Date();
        profile.rejectionReason = null;

        service.publishedProfileId = profile.id;
        service.name = profile.name;
        service.description = profile.description;
        service.avatarUrl = profile.avatarUrl;
        service.backgroundUrl = profile.backgroundUrl;
        service.phone = profile.phone;
        service.website = profile.website;
        service.address = profile.address;
        service.baseLocation = profile.baseLocation;
        service.approvalStatus = ApprovalStatus.APPROVED;
      }

      // 2. Kiểm tra/sync bảng legacy service_revisions nếu có
      const revision = await tx.revisionRepo.findOne({
        where: profile
          ? { serviceId, status: RevisionStatus.PENDING }
          : { id: revisionId, serviceId },
        ...(tx.hasLockSupport ? { lock: { mode: 'pessimistic_write' } } : {}),
      });

      if (revision) {
        if (!profile && revision.status !== RevisionStatus.PENDING) {
          throw new BadRequestException(
            `Đề xuất chỉnh sửa phải ở trạng thái 'PENDING' (hiện tại: ${revision.status})`,
          );
        }
        revision.status = RevisionStatus.APPROVED;
        revision.reviewedBy = adminId;
        revision.reviewedAt = new Date();
        revision.rejectionReason = null;

        if (!profile) {
          service.name = revision.name;
          service.description = revision.description;
          service.avatarUrl = revision.avatarUrl;
          service.backgroundUrl = revision.backgroundUrl;
          service.phone = revision.phone;
          service.website = revision.website;
          service.address = revision.address;
          service.baseLocation = revision.baseLocation;
        }
      }

      if (!profile && !revision) {
        throw new NotFoundException(
          `Đề xuất chỉnh sửa #${revisionId} không tồn tại hoặc không thuộc dịch vụ #${serviceId}`,
        );
      }

      if (previouslyMobile !== (service.baseLocation == null)) {
        const presence = await tx.presenceRepo.findOne({ where: { serviceId } });
        if (presence) {
          presence.locationSharingEnabled = service.baseLocation == null;
          await tx.save(ServicePresenceEntity, presence);
        }
      }
      const savedService = await tx.save(ServiceEntity, service);

      if (profile) {
        savedProfile = await tx.save(ServiceProfileEntity, profile);
      }
      if (revision) {
        savedRevision = await tx.save(ServiceRevisionEntity, revision);
      }

      const auditLog = tx.auditRepo.create({
        adminId,
        action: 'approve_service_revision',
        targetType: 'service_profiles',
        targetId: revisionId,
        metadata: { serviceId },
      });
      await tx.save(AdminAuditLogEntity, auditLog);

      return {
        service: savedService,
        profile: savedProfile || undefined,
        revision: (savedProfile || savedRevision) as any,
      };
    });

    emitRagSyncEvent({
      sourceType: 'service',
      sourceId: serviceId,
      action: 'upsert',
    });

    return result;
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 4b. Admin từ chối một đề xuất chỉnh sửa
  // ─────────────────────────────────────────────────────────────────────────────
  async rejectRevision(
    serviceId: string,
    revisionId: string,
    adminId: string,
    dto: RejectRevisionDto,
  ): Promise<{
    service: Partial<ServiceEntity>;
    revision?: any;
    profile?: any;
  }> {
    return this.runModerationTx(async (tx) => {
      const service = await tx.serviceRepo.findOne({
        where: { id: serviceId },
        ...(tx.hasLockSupport ? { lock: { mode: 'pessimistic_write' } } : {}),
      });
      if (!service) {
        throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
      }

      const profile = await tx.profileRepo.findOne({
        where: { id: revisionId, serviceId },
        ...(tx.hasLockSupport ? { lock: { mode: 'pessimistic_write' } } : {}),
      });

      let savedProfile: ServiceProfileEntity | null = null;
      let savedRevision: ServiceRevisionEntity | null = null;

      if (profile) {
        if (profile.status !== ServiceProfileStatus.PENDING) {
          throw new BadRequestException(
            `Hồ sơ dịch vụ phải ở trạng thái 'PENDING' (hiện tại: ${profile.status})`,
          );
        }

        profile.status = ServiceProfileStatus.REJECTED;
        profile.rejectionReason = dto.rejectionReason;
        profile.reviewedBy = adminId;
        profile.reviewedAt = new Date();
      }

      const revision = await tx.revisionRepo.findOne({
        where: profile
          ? { serviceId, status: RevisionStatus.PENDING }
          : { id: revisionId, serviceId },
        ...(tx.hasLockSupport ? { lock: { mode: 'pessimistic_write' } } : {}),
      });

      if (revision) {
        if (!profile && revision.status !== RevisionStatus.PENDING) {
          throw new BadRequestException(
            `Đề xuất chỉnh sửa phải ở trạng thái 'PENDING' (hiện tại: ${revision.status})`,
          );
        }
        revision.status = RevisionStatus.REJECTED;
        revision.rejectionReason = dto.rejectionReason;
        revision.reviewedBy = adminId;
        revision.reviewedAt = new Date();
      }

      if (!profile && !revision) {
        throw new NotFoundException(
          `Đề xuất chỉnh sửa #${revisionId} không tồn tại hoặc không thuộc dịch vụ #${serviceId}`,
        );
      }

      if (profile) {
        savedProfile = await tx.save(ServiceProfileEntity, profile);
      }
      if (revision) {
        savedRevision = await tx.save(ServiceRevisionEntity, revision);
      }

      const rejectedInitialSubmission =
        !service.publishedProfileId && service.approvalStatus === ApprovalStatus.PENDING;
      if (rejectedInitialSubmission) {
        service.approvalStatus = ApprovalStatus.REJECTED;
        service.isActive = false;
      }
      service.rejectionReason = rejectedInitialSubmission
        ? dto.rejectionReason
        : `[Bản chỉnh sửa bị từ chối] ${dto.rejectionReason}`;
      const savedService = await tx.save(ServiceEntity, service);

      const auditLog = tx.auditRepo.create({
        adminId,
        action: 'reject_service_revision',
        targetType: 'service_profiles',
        targetId: revisionId,
        metadata: { serviceId, rejectionReason: dto.rejectionReason },
      });
      await tx.save(AdminAuditLogEntity, auditLog);

      return {
        service: savedService,
        profile: savedProfile || undefined,
        revision: (savedProfile || savedRevision) as any,
      };
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Utilities
  // ─────────────────────────────────────────────────────────────────────────────

  // ─────────────────────────────────────────────────────────────────────────────
  // Utilities
  // ─────────────────────────────────────────────────────────────────────────────

  /**
   * Lấy danh sách lịch sử phiên bản/hồ sơ của một dịch vụ (SERVICE_PROFILE).
   * Bảo mật IDOR: chỉ chủ dịch vụ (ownerId === user.id) hoặc admin mới xem được.
   */
  async getRevisions(serviceId: string, user: UserEntity): Promise<any[]> {
    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    if (user.role !== UserRole.ADMIN && service.ownerId !== user.id) {
      throw new ForbiddenException(
        'Bạn không có quyền xem lịch sử chỉnh sửa dịch vụ này',
      );
    }

    const profiles = await this.profileRepo.find({
      where: { serviceId },
      order: { versionNo: 'DESC', createdAt: 'DESC' },
    });

    if (profiles.length > 0) {
      return profiles;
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
        s.is_active AS "isActive",
        COALESCE(pub.name, pnd.name, s.name) AS name,
        COALESCE(pub.description, pnd.description, s.description) AS description,
        COALESCE(pnd.connection_details, pub.connection_details, '{}'::jsonb) AS "connectionDetails",
        COALESCE(pub.avatar_url, pnd.avatar_url, s.avatar_url) AS "avatarUrl",
        COALESCE(pub.background_url, pnd.background_url, s.background_url) AS "backgroundUrl",
        COALESCE(pub.phone, pnd.phone, s.phone) AS phone,
        COALESCE(pub.website, pnd.website, s.website) AS website,
        COALESCE(pub.address, pnd.address, s.address) AS address,
        ST_Y(COALESCE(pub.base_location::geometry, s.base_location::geometry)) AS "latitude",
        ST_X(COALESCE(pub.base_location::geometry, s.base_location::geometry)) AS "longitude",
        s.approval_status AS "approvalStatus",
        s.published_profile_id AS "publishedProfileId",
        pnd.id AS "pendingProfileId",
        CASE WHEN pnd.id IS NOT NULL THEN true ELSE false END AS "hasPendingRevision",
        s.rejection_reason AS "rejectionReason",
        s.suspended_until AS "suspendedUntil",
        s.suspended_at AS "suspendedAt",
        CASE
          WHEN s.approval_status = 'SUSPENDED'
            OR (s.suspended_until IS NOT NULL AND s.suspended_until > clock_timestamp())
          THEN (
            SELECT sme.reason
            FROM service_moderation_events sme
            WHERE sme.service_id = s.id AND sme.action::text = 'SUSPENDED'
            ORDER BY sme.created_at DESC
            LIMIT 1
          )
        END AS "suspensionReason",
        sp.status AS "operatingStatus",
        sp.paused_until AS "pausedUntil",
        sp.location_sharing_enabled AS "locationSharingEnabled",
        (pub.base_location IS NULL AND s.base_location IS NULL AND sp.location_sharing_enabled = true AND sp.live_location IS NOT NULL) AS "isLiveLocation",
        st.id AS "serviceTypeId",
        st.slug AS "serviceTypeSlug",
        st.name AS "serviceTypeName",
        sc.id AS "categoryId",
        sc.name AS "categoryName",
        sc.slug AS "categorySlug",
        s.created_at AS "createdAt",
        s.updated_at AS "updatedAt"
      FROM services s
      LEFT JOIN service_profiles pub ON pub.id = s.published_profile_id
      LEFT JOIN service_profiles pnd ON pnd.service_id = s.id AND pnd.status = 'PENDING'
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
  async deleteService(
    serviceId: string,
    ownerId: string,
  ): Promise<{ success: boolean; message: string }> {
    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    if (service.ownerId !== ownerId) {
      throw new ForbiddenException('Bạn không có quyền xóa dịch vụ này');
    }

    service.isActive = false;
    await this.serviceRepo.save(service);
    await this.serviceRepo.softDelete(serviceId);

    const presence = await this.presenceRepo.findOne({ where: { serviceId } });
    if (presence) {
      presence.status = ServicePresenceStatus.OFFLINE;
      presence.pausedUntil = null;
      await this.presenceRepo.save(presence);
    }
    await this.onlinePresence?.stop([serviceId]);
    this.trackingGateway?.broadcastServiceStatusChanged?.({
      serviceId,
      status: ServicePresenceStatus.OFFLINE,
      isActive: false,
    });

    emitRagSyncEvent({
      sourceType: 'service',
      sourceId: serviceId,
      action: 'delete',
    });

    return {
      success: true,
      message: 'Dịch vụ đã được xóa thành công',
    };
  }

  /**
   * Provider hủy đề xuất chỉnh sửa đang chờ duyệt (SERVICE_PROFILE / SERVICE_REVISION)
   */
  async cancelRevision(
    serviceId: string,
    revisionId: string,
    ownerId: string,
  ): Promise<{
    success: boolean;
    message: string;
    revision?: any;
    profile?: any;
  }> {
    return this.runModerationTx(async (tx) => {
      const service = await tx.serviceRepo.findOne({
        where: { id: serviceId },
        ...(tx.hasLockSupport ? { lock: { mode: 'pessimistic_write' } } : {}),
      });

      if (!service) {
        throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
      }

      if (service.ownerId !== ownerId) {
        throw new ForbiddenException(
          'Bạn không có quyền thao tác trên dịch vụ này',
        );
      }

      // 1. Kiểm tra trong service_profiles trước
      const profile = await tx.profileRepo.findOne({
        where: { id: revisionId, serviceId },
        ...(tx.hasLockSupport ? { lock: { mode: 'pessimistic_write' } } : {}),
      });

      if (profile) {
        if (profile.status !== ServiceProfileStatus.PENDING) {
          throw new BadRequestException(
            `Chỉ có thể hủy đề xuất chỉnh sửa đang ở trạng thái PENDING. Hiện tại: ${profile.status}`,
          );
        }

        profile.status = ServiceProfileStatus.CANCELLED;
        profile.rejectionReason = 'Đã hủy bởi chủ dịch vụ';
        const savedProfile = await tx.profileRepo.save(profile);

        // Đồng bộ hủy mọi bản ghi chờ trong bảng legacy service_revisions (KT30)
        const pendingLegacy = await tx.revisionRepo.find({
          where: { serviceId, status: RevisionStatus.PENDING },
        });
        for (const leg of pendingLegacy || []) {
          leg.status = RevisionStatus.CANCELLED;
          leg.rejectionReason = 'Đã hủy bởi chủ dịch vụ';
          await tx.revisionRepo.save(leg);
        }

        return {
          success: true,
          message: 'Đề xuất chỉnh sửa đã được hủy thành công',
          profile: savedProfile,
          revision: savedProfile,
        };
      }

      // 2. Fallback sang service_revisions legacy nếu có
      const revision = await tx.revisionRepo.findOne({
        where: { id: revisionId, serviceId },
        ...(tx.hasLockSupport ? { lock: { mode: 'pessimistic_write' } } : {}),
      });

      if (!revision) {
        throw new NotFoundException(
          `Đề xuất chỉnh sửa #${revisionId} không tồn tại hoặc không thuộc dịch vụ này`,
        );
      }

      if (revision.status !== RevisionStatus.PENDING) {
        throw new BadRequestException(
          `Chỉ có thể hủy đề xuất chỉnh sửa đang ở trạng thái PENDING. Hiện tại: ${revision.status}`,
        );
      }

      revision.status = RevisionStatus.CANCELLED;
      revision.rejectionReason = 'Đã hủy bởi chủ dịch vụ';
      const saved = await tx.revisionRepo.save(revision);

      // Đồng bộ hủy profile PENDING nếu có
      const pendingProfiles = await tx.profileRepo.find({
        where: { serviceId, status: ServiceProfileStatus.PENDING },
      });
      for (const p of pendingProfiles || []) {
        p.status = ServiceProfileStatus.CANCELLED;
        p.rejectionReason = 'Đã hủy bởi chủ dịch vụ';
        await tx.profileRepo.save(p);
      }

      return {
        success: true,
        message: 'Đề xuất chỉnh sửa đã được hủy thành công',
        revision: saved,
        profile: saved,
      };
    });
  }

  /**
   * Lấy thông tin chi tiết dịch vụ.
   * Bảo mật A4: dịch vụ chưa được duyệt chỉ hiển thị cho chủ sở hữu hoặc admin.
   */
  async getServiceById(
    serviceId: string,
    requestingUserId?: string,
    requestingUserRole?: string,
  ): Promise<any> {
    const [service] = await this.dataSource.query(
      `
      SELECT
        s.id,
        s.owner_id AS "ownerId",
        s.is_active AS "isActive",
        COALESCE(pub.name, s.name) AS name,
        COALESCE(pub.description, s.description) AS description,
        COALESCE(pub.connection_details, '{}'::jsonb) AS "connectionDetails",
        COALESCE(pub.avatar_url, s.avatar_url) AS "avatarUrl",
        COALESCE(pub.background_url, s.background_url) AS "backgroundUrl",
        COALESCE(pub.phone, s.phone) AS phone,
        COALESCE(pub.website, s.website) AS website,
        COALESCE(pub.address, s.address) AS address,
        CASE WHEN pub.base_location IS NULL AND s.base_location IS NULL THEN 'mobile' ELSE 'fixed' END AS "locationType",
        ST_Y(${this.locationPoint(false)}) AS "latitude",
        ST_X(${this.locationPoint(false)}) AS "longitude",
        s.approval_status AS "approvalStatus",
        s.published_profile_id AS "publishedProfileId",
        s.rejection_reason AS "rejectionReason",
        s.suspended_until AS "suspendedUntil",
        s.suspended_at AS "suspendedAt",
        CASE
          WHEN s.approval_status = 'SUSPENDED'
            OR (s.suspended_until IS NOT NULL AND s.suspended_until > clock_timestamp())
          THEN (
            SELECT sme.reason
            FROM service_moderation_events sme
            WHERE sme.service_id = s.id AND sme.action::text = 'SUSPENDED'
            ORDER BY sme.created_at DESC
            LIMIT 1
          )
        END AS "suspensionReason",
        sp.status AS "operatingStatus",
        sp.paused_until AS "pausedUntil",
        sp.location_sharing_enabled AS "locationSharingEnabled",
        (pub.base_location IS NULL AND s.base_location IS NULL AND sp.location_sharing_enabled = true AND sp.live_location IS NOT NULL) AS "isLiveLocation",
        st.id AS "serviceTypeId",
        st.slug AS "serviceTypeSlug",
        st.name AS "serviceTypeName",
        sc.id AS "categoryId",
        sc.name AS "categoryName",
        sc.slug AS "categorySlug",
        capabilities.modules,
        capabilities."enabledModules",
        s.created_at AS "createdAt",
        s.updated_at AS "updatedAt"
      FROM services s
      LEFT JOIN service_profiles pub ON pub.id = s.published_profile_id
      LEFT JOIN service_types st ON st.id = s.service_type_id
      LEFT JOIN service_categories sc ON sc.id = st.category_id
      LEFT JOIN service_presence sp ON sp.service_id = s.id
      CROSS JOIN LATERAL (
        SELECT COALESCE(array_agg(cm.code ORDER BY cm.code), ARRAY[]::varchar[]) AS modules,
          COALESCE(array_agg(cm.code ORDER BY cm.code) FILTER (WHERE sm.is_enabled), ARRAY[]::varchar[]) AS "enabledModules"
        FROM service_type_modules tm
        JOIN config_modules cm ON cm.id=tm.config_module_id AND cm.is_active
        LEFT JOIN service_module_configs sm ON sm.service_id=s.id AND sm.module_code=cm.code
        WHERE tm.service_type_id=st.id AND tm.is_enabled AND st.is_active AND sc.is_active
      ) capabilities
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

    if (isOwner || isAdmin) {
      const pendingProfile = await this.profileRepo.findOne({
        where: { serviceId, status: ServiceProfileStatus.PENDING },
        order: { versionNo: 'DESC' },
      });
      service.pendingProfile = pendingProfile;
      service.hasPendingRevision = Boolean(pendingProfile);
    }

    service.online=(await this.onlinePresence?.visibleIds() || []).includes(serviceId);
    if(!service.online)service.operatingStatus='OFFLINE';
    return service;
  }

  /**
   * Quét các dịch vụ lân cận theo bán kính không gian PostGIS (ST_DWithin)
   * Sử dụng base_location thay vì location cũ
   */
  async getNearbyServices(dto: NearbyServicesDto) {
    const lat = dto.lat;
    const lng = dto.lng;
    const radiusMeters = Math.max(
      100,
      Math.min(50000, (dto.radius || 1.0) * 1000),
    );
    const limit = Math.max(1, Math.min(100, dto.limit || 50));

    const params: any[] = [lng, lat, radiusMeters, limit];
    let filterClause = '';
    params.push(await this.onlinePresence?.visibleIds() || []);
    filterClause+=' AND s.id=ANY($5::uuid[])';
    let paramIndex = 6;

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
        COALESCE(pub.name, s.name) AS name,
        COALESCE(pub.description, s.description) AS description,
        COALESCE(pub.connection_details, '{}'::jsonb) AS "connectionDetails",
        COALESCE(pub.avatar_url, s.avatar_url) AS "avatarUrl",
        COALESCE(pub.background_url, s.background_url) AS "backgroundUrl",
        COALESCE(pub.phone, s.phone) AS phone,
        COALESCE(pub.website, s.website) AS website,
        COALESCE(pub.address, s.address) AS address,
        CASE WHEN pub.base_location IS NULL AND s.base_location IS NULL THEN 'mobile' ELSE 'fixed' END AS "locationType",
        ST_Y(${this.locationPoint(false)}) AS "latitude",
        ST_X(${this.locationPoint(false)}) AS "longitude",
        (pub.base_location IS NULL AND s.base_location IS NULL AND sp.location_sharing_enabled = true AND sp.live_location IS NOT NULL) AS "isLiveLocation",
        s.approval_status AS "approvalStatus",
        COALESCE(s.is_active, true) AS "isActive",
        COALESCE(sp.status, CASE WHEN s.is_active = false THEN 'OFFLINE'::operating_status ELSE 'AVAILABLE'::operating_status END) AS "operatingStatus",
        st.slug AS "serviceTypeSlug",
        st.name AS "serviceTypeName",
        sc.id AS "categoryId",
        sc.name AS "categoryName",
        sc.slug AS "categorySlug",
        ROUND(ST_Distance(${this.locationPoint(true)}, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography)::numeric, 1) AS "distanceMeters",
        ROUND((ST_Distance(${this.locationPoint(true)}, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) / 1000)::numeric, 2) AS "distanceKm",
        s.created_at AS "createdAt"
      FROM services s
      LEFT JOIN service_profiles pub ON pub.id = s.published_profile_id
      LEFT JOIN service_types st ON st.id = s.service_type_id
      LEFT JOIN service_categories sc ON sc.id = st.category_id
      LEFT JOIN service_presence sp ON sp.service_id = s.id
      WHERE s.deleted_at IS NULL
        AND s.approval_status = 'APPROVED'
        AND s.is_active = true
        AND (s.suspended_until IS NULL OR s.suspended_until <= NOW())
        AND ST_DWithin(${this.locationPoint(true)}, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)
        ${filterClause}
      ORDER BY ST_Distance(${this.locationPoint(true)}, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) ASC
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

    const hasCoords =
      typeof dto.lat === 'number' &&
      typeof dto.lng === 'number' &&
      !isNaN(dto.lat) &&
      !isNaN(dto.lng);
    const params: any[] = [];
    let paramIndex = 1;

    let distanceSelect = 'NULL AS "distanceMeters", NULL AS "distanceKm"';
    let distanceOrder = '';

    if (hasCoords) {
      params.push(dto.lng, dto.lat);
      distanceSelect = `
        ROUND(ST_Distance(${this.locationPoint(true)}, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography)::numeric, 1) AS "distanceMeters",
        ROUND((ST_Distance(${this.locationPoint(true)}, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) / 1000)::numeric, 2) AS "distanceKm"
      `;
      distanceOrder = `ST_Distance(${this.locationPoint(true)}, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) ASC,`;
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
      filterClause += ` AND (COALESCE(pub.name, s.name) ILIKE $${paramIndex} OR COALESCE(pub.address, s.address) ILIKE $${paramIndex} OR COALESCE(pub.description, s.description) ILIKE $${paramIndex})`;
      paramIndex++;

      countParams.push(kw);
      countFilterClause += ` AND (COALESCE(pub.name, s.name) ILIKE $${countIdx} OR COALESCE(pub.address, s.address) ILIKE $${countIdx} OR COALESCE(pub.description, s.description) ILIKE $${countIdx})`;
      countIdx++;
    }

    const includeOffline =
      dto.includeOffline === 'true' || dto.includeOffline === '1';
    const hasRadius =
      hasCoords &&
      typeof dto.radius === 'number' &&
      Number.isFinite(dto.radius) &&
      dto.radius > 0;
    if (hasRadius) {
      const radiusMeters = Math.min(dto.radius!, 500) * 1000;
      params.push(radiusMeters);
      filterClause += ` AND ST_DWithin(${this.locationPoint(true)}, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $${paramIndex})`;
      paramIndex++;

      countParams.push(dto.lng, dto.lat, radiusMeters);
      const cLng = countIdx++;
      const cLat = countIdx++;
      const cRad = countIdx++;
      countFilterClause += ` AND ST_DWithin(${this.locationPoint(true)}, ST_SetSRID(ST_MakePoint($${cLng}, $${cLat}), 4326)::geography, $${cRad})`;
    }

    const onlineIds = (await this.onlinePresence?.visibleIds()) || [];
    if (!includeOffline) {
      params.push(onlineIds);
      filterClause += ` AND s.id=ANY($${paramIndex++}::uuid[])`;
      countParams.push(onlineIds);
      countFilterClause += ` AND s.id=ANY($${countIdx++}::uuid[])`;
    }
    const onlineSet = new Set(onlineIds);
    const countRes = await this.dataSource.query(
      `
      SELECT COUNT(*)::int AS total
      FROM services s
      LEFT JOIN service_profiles pub ON pub.id = s.published_profile_id
      LEFT JOIN service_types st ON st.id = s.service_type_id
      LEFT JOIN service_categories sc ON sc.id = st.category_id
      LEFT JOIN service_presence sp ON sp.service_id = s.id
      WHERE s.deleted_at IS NULL
        AND s.approval_status = 'APPROVED'
        AND s.is_active = true
        AND (s.suspended_until IS NULL OR s.suspended_until <= NOW())
        ${countFilterClause}
    `,
      countParams,
    );
    const total = countRes[0]?.total || 0;

    let orderBy = 's.created_at DESC';
    if (dto.sortBy === 'distance' && hasCoords) {
      orderBy = `ST_Distance(${this.locationPoint(true)}, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) ASC NULLS LAST`;
    } else if (dto.sortBy === 'name') {
      orderBy = 'COALESCE(pub.name, s.name) ASC';
    } else if (hasCoords) {
      orderBy = `${distanceOrder} s.created_at DESC`;
    }

    params.push(limit, offset);
    const dataQuery = `
      SELECT
        s.id,
        COALESCE(pub.name, s.name) AS name,
        COALESCE(pub.description, s.description) AS description,
        COALESCE(pub.connection_details, '{}'::jsonb) AS "connectionDetails",
        COALESCE(pub.avatar_url, s.avatar_url) AS "avatarUrl",
        COALESCE(pub.background_url, s.background_url) AS "backgroundUrl",
        COALESCE(pub.background_url, s.background_url) AS "coverImageUrl",
        COALESCE(pub.phone, s.phone) AS phone,
        COALESCE(pub.website, s.website) AS website,
        COALESCE(pub.address, s.address) AS address,
        CASE WHEN pub.base_location IS NULL AND s.base_location IS NULL THEN 'mobile' ELSE 'fixed' END AS "locationType",
        ST_Y(${this.locationPoint(false)}) AS "latitude",
        ST_X(${this.locationPoint(false)}) AS "longitude",
        (pub.base_location IS NULL AND s.base_location IS NULL AND sp.location_sharing_enabled = true AND sp.live_location IS NOT NULL) AS "isLiveLocation",
        s.is_active AS "isActive",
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
      LEFT JOIN service_profiles pub ON pub.id = s.published_profile_id
      LEFT JOIN service_types st ON st.id = s.service_type_id
      LEFT JOIN service_categories sc ON sc.id = st.category_id
      LEFT JOIN service_presence sp ON sp.service_id = s.id
      WHERE s.deleted_at IS NULL
        AND s.approval_status = 'APPROVED'
        AND s.is_active = true
        AND (s.suspended_until IS NULL OR s.suspended_until <= NOW())
        ${filterClause}
      ORDER BY ${orderBy}
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;

    const rawItems = await this.dataSource.query(dataQuery, params);
    const items = rawItems.map((item: any) => ({
      ...item,
      online: onlineSet.has(item.id),
      distanceMeters:
        item.distanceMeters !== null && item.distanceMeters !== undefined
          ? Number(item.distanceMeters)
          : undefined,
      distanceKm:
        item.distanceKm !== null && item.distanceKm !== undefined
          ? Number(item.distanceKm)
          : undefined,
    }));
    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Tìm kiếm dịch vụ chỉ đọc phục vụ AI Agent (hỗ trợ cả chế độ planning và realtime)
   */
  async searchCatalogForPlanning(params: ServiceAiSearchParams = {}) {
    const mode: 'planning' | 'realtime' =
      params.mode === 'realtime' ? 'realtime' : 'planning';
    const limit = Math.max(1, Math.min(30, Math.round(params.limit ?? 15)));
    const radiusKm = Math.max(0.1, Math.min(100, Number(params.radiusKm ?? 25)));
    const radiusMeters = radiusKm * 1000;
    const hasCoords =
      typeof params.lat === 'number' &&
      typeof params.lng === 'number' &&
      Number.isFinite(params.lat) &&
      Number.isFinite(params.lng) &&
      Math.abs(params.lat) <= 90 &&
      Math.abs(params.lng) <= 180;

    let onlineIds: string[] = [];
    try {
      onlineIds = (await this.onlinePresence?.visibleIds()) ?? [];
    } catch {
      onlineIds = [];
    }

    if (mode === 'realtime' && onlineIds.length === 0) {
      return {
        items: [],
        count: 0,
        mode,
        retrievalMode: 'postgis_lexical' as const,
      };
    }

    const args: unknown[] = [];
    const bind = (value: unknown) => {
      args.push(value);
      return `$${args.length}`;
    };

    const onlineIdsParam = bind(onlineIds);
    const pointGeo = this.locationPoint(true);
    const pointGeom = this.locationPoint(false);

    const where: string[] = [
      's.deleted_at IS NULL',
      "s.approval_status = 'APPROVED'",
      '(s.suspended_until IS NULL OR s.suspended_until <= NOW())',
      "u.status = 'ACTIVE'",
      'u.deleted_at IS NULL',
      'st.is_active = true',
      'sc.is_active = true',
    ];

    if (mode === 'realtime') {
      where.push(`s.id = ANY(${onlineIdsParam}::uuid[])`);
    }

    let distanceSelect = 'NULL::float8 AS "distanceKm"';
    let distanceOrderExpr = '';
    if (hasCoords) {
      const lngParam = bind(params.lng);
      const latParam = bind(params.lat);
      const radiusParam = bind(radiusMeters);
      const originExpr = `ST_SetSRID(ST_MakePoint(${lngParam}, ${latParam}), 4326)::geography`;
      where.push(`${pointGeo} IS NOT NULL`);
      where.push(`ST_DWithin(${pointGeo}, ${originExpr}, ${radiusParam})`);
      distanceSelect = `ROUND((ST_Distance(${pointGeo}, ${originExpr}) / 1000)::numeric, 2)::float8 AS "distanceKm"`;
      distanceOrderExpr = `ST_Distance(${pointGeo}, ${originExpr}) ASC`;
    }

    const catSlug = params.categorySlug?.trim();
    if (catSlug && catSlug !== 'all') {
      const catParam = bind(catSlug);
      where.push(`(sc.slug = ${catParam} OR st.slug = ${catParam})`);
    }

    const provinceFilter = params.province?.trim();
    if (provinceFilter) {
      const extensions = await this.getLexicalExtensions();
      const areaSql = buildAreaFilterSql({
        expr: "coalesce(pub.address, s.address, '') || ' ' || coalesce(pub.connection_details->>'serviceArea', '')",
        area: provinceFilter,
        extensions,
        bind,
      });
      if (areaSql) {
        where.push(areaSql);
      }
    }

    if (
      typeof params.maxPrice === 'number' &&
      Number.isFinite(params.maxPrice) &&
      params.maxPrice >= 0
    ) {
      const priceParam = bind(params.maxPrice);
      where.push(
        `((pub.connection_details->>'priceFrom') IS NULL OR ((pub.connection_details->>'priceFrom') ~ '^[0-9]+(\\.[0-9]+)?$' AND (pub.connection_details->>'priceFrom')::numeric <= ${priceParam}))`,
      );
    }

    let lexicalScoreExpr = '';
    const keyword = params.keyword?.trim() ?? '';
    if (keyword) {
      const extensions = await this.getLexicalExtensions();
      const docExpr =
        "lower(coalesce(pub.name, s.name, '') || ' ' || coalesce(pub.description, s.description, '') || ' ' || coalesce(pub.address, s.address, '') || ' ' || coalesce(st.name, '') || ' ' || coalesce(sc.name, '') || ' ' || coalesce(pub.connection_details::text, ''))";
      const nameExpr = "lower(coalesce(pub.name, s.name, ''))";
      const lexical = buildLexicalMatchSql({
        docExpr,
        nameExpr,
        keyword,
        extensions,
        bind,
      });
      if (lexical) {
        where.push(lexical.whereSql);
        lexicalScoreExpr = lexical.scoreSql;
      }
    }

    const orderParts: string[] = [];
    if (lexicalScoreExpr) orderParts.push(`${lexicalScoreExpr} DESC`);
    if (distanceOrderExpr) orderParts.push(distanceOrderExpr);
    orderParts.push('"currentlyOnline" DESC');
    orderParts.push('COALESCE(pub.name, s.name) ASC');

    const limitParam = bind(limit);
    const query = `
      SELECT
        s.id,
        s.owner_id AS "ownerId",
        COALESCE(pub.name, s.name) AS name,
        COALESCE(pub.description, s.description) AS description,
        COALESCE(pub.connection_details, '{}'::jsonb) AS "connectionDetails",
        COALESCE(pub.phone, s.phone) AS phone,
        COALESCE(pub.website, s.website) AS website,
        COALESCE(pub.address, s.address) AS address,
        COALESCE(pub.avatar_url, s.avatar_url) AS "avatarUrl",
        COALESCE(pub.background_url, s.background_url) AS "coverImageUrl",
        CASE WHEN pub.base_location IS NULL AND s.base_location IS NULL THEN 'mobile' ELSE 'fixed' END AS "locationType",
        ST_Y(${pointGeom})::float8 AS "latitude",
        ST_X(${pointGeom})::float8 AS "longitude",
        COALESCE(s.is_active, false) AS "isActive",
        (s.id = ANY(${onlineIdsParam}::uuid[])) AS "currentlyOnline",
        CASE
          WHEN s.id = ANY(${onlineIdsParam}::uuid[])
            THEN COALESCE(sp.status::text, 'AVAILABLE')
          ELSE 'OFFLINE'
        END AS "operatingStatus",
        st.slug AS "serviceTypeSlug",
        st.name AS "serviceTypeName",
        sc.slug AS "categorySlug",
        sc.name AS "categoryName",
        ${distanceSelect},
        COUNT(*) OVER()::int AS "totalMatched"
      FROM services s
      JOIN users u ON u.id = s.owner_id
      LEFT JOIN service_profiles pub ON pub.id = s.published_profile_id
      JOIN service_types st ON st.id = s.service_type_id
      JOIN service_categories sc ON sc.id = st.category_id
      LEFT JOIN service_presence sp ON sp.service_id = s.id
      WHERE ${where.join(' AND ')}
      ORDER BY ${orderParts.join(', ')}
      LIMIT ${limitParam}
    `;

    const items = await this.dataSource.query(query, args);
    const totalCount =
      items.length > 0 && typeof items[0]?.totalMatched === 'number'
        ? items[0].totalMatched
        : items.length;
    return {
      items,
      count: items.length,
      totalCount,
      mode,
      retrievalMode: 'postgis_lexical' as const,
    };
  }

  private lexicalExtCache?: {
    checkedAt: number;
    flags: LexicalExtensionFlags;
  };

  private async getLexicalExtensions(): Promise<LexicalExtensionFlags> {
    const now = Date.now();
    if (this.lexicalExtCache && now - this.lexicalExtCache.checkedAt < 60_000) {
      return this.lexicalExtCache.flags;
    }
    const flags = await detectLexicalExtensions((sql) =>
      this.dataSource.query(sql),
    );
    this.lexicalExtCache = { checkedAt: now, flags };
    return flags;
  }

  /**
   * Xóa mềm dịch vụ bởi Admin
   */
  async deleteServiceByAdmin(
    serviceId: string,
    adminId: string,
  ): Promise<void> {
    const service = await this.serviceRepo.findOne({
      where: { id: serviceId },
    });

    if (!service) {
      throw new NotFoundException(`Dịch vụ #${serviceId} không tồn tại`);
    }

    service.isActive = false;
    service.deletedAt = new Date();
    await this.serviceRepo.save(service);

    // Tắt presence khi xóa
    const presence = await this.presenceRepo.findOne({ where: { serviceId } });
    if (presence) {
      presence.status = ServicePresenceStatus.OFFLINE;
      presence.pausedUntil = null;
      await this.presenceRepo.save(presence);
    }
    await this.onlinePresence?.stop([serviceId]);
    this.trackingGateway?.broadcastServiceStatusChanged?.({
      serviceId,
      status: ServicePresenceStatus.OFFLINE,
      isActive: false,
    });

    await this.writeAuditLog(
      adminId,
      'delete_service',
      'services',
      serviceId,
      null,
    );

    emitRagSyncEvent({
      sourceType: 'service',
      sourceId: serviceId,
      action: 'delete',
    });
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

    const categorySchemas = new Map<string, Readonly<ProfileSchema>>(
      categories.map((category: any) => [
        category.id,
        { ...profileSchemaForCategory(category.slug), allowedLocationTypes: allowedLocationTypes(category.slug) },
      ]),
    );
    const typesByCategory = new Map<string, any[]>();
    for (const t of types) {
      if (!typesByCategory.has(t.categoryId)) {
        typesByCategory.set(t.categoryId, []);
      }
      typesByCategory
        .get(t.categoryId)!
        .push({ ...t, ...categorySchemas.get(t.categoryId),allowedLocationTypes:allowedLocationTypes(categories.find((c:any)=>c.id===t.categoryId)?.slug,t.slug) });
    }

    return categories.map((c: any) => ({
      ...c,
      ...profileSchemaForCategory(c.slug),
      allowedLocationTypes: allowedLocationTypes(c.slug),
      types: typesByCategory.get(c.id) || [],
    }));
  }

  /**
   * Lấy danh sách các loại hình dịch vụ con (tùy chọn lọc theo categoryId hoặc categorySlug).
   */
  async getServiceTypes(categoryIdentifier?: string) {
    let whereClause = 'WHERE st.is_active = true AND sc.is_active = true';
    const params: any[] = [];
    if (categoryIdentifier) {
      params.push(categoryIdentifier.trim());
      whereClause += ` AND (st.category_id::text = $1 OR sc.slug = $1)`;
    }

    const types = await this.dataSource.query(
      `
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
      ORDER BY sc.sort_order ASC NULLS LAST, st.sort_order ASC NULLS LAST, st.name ASC
    `,
      params,
    );
    return types.map((type: any) => ({
      ...type,
      ...profileSchemaForCategory(type.categorySlug),
      allowedLocationTypes: allowedLocationTypes(type.categorySlug,type.slug),
    }));
  }

  /**
   * Đăng ký dịch vụ mới cho người dùng.
   * Mô hình Resource Ownership:
   *   1. Tìm service_type_id theo serviceTypeId hoặc serviceTypeSlug.
   *   2. Insert services record (approval_status = PENDING).
   *   3. Tạo bản ghi service_presence khởi tạo (status = OFFLINE).
   */
  async createService(userId: string, dto: CreateServiceDto) {
    const isMobile = dto.locationType === 'mobile';
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Kiểm tra service_type hợp lệ
      let serviceTypeId = dto.serviceTypeId;

      if (!serviceTypeId && dto.serviceTypeSlug) {
        const [type] = await queryRunner.query(
          `SELECT id FROM service_types WHERE slug = $1 AND is_active = true FOR SHARE`,
          [dto.serviceTypeSlug],
        );
        if (!type) {
          throw new BadRequestException(
            'Loại hình dịch vụ không tồn tại hoặc đã ngừng hỗ trợ',
          );
        }
        serviceTypeId = type.id;
      }

      if (!serviceTypeId) {
        throw new BadRequestException('Vui lòng chọn loại hình dịch vụ cụ thể');
      }

      // Hold taxonomy stable until the pending profile has been persisted.
      const [typeInfo] = await queryRunner.query(
        `SELECT st.id, st.slug, sc.slug AS "categorySlug" FROM service_types st JOIN service_categories sc ON sc.id = st.category_id
       WHERE st.id = $1 AND st.is_active = true AND sc.is_active = true FOR SHARE OF st, sc`,
        [serviceTypeId],
      );
      if (!typeInfo)
        throw new BadRequestException('Loại hình dịch vụ không còn hoạt động');
      const details = await this.resolveConnectionDetails(
        dto.connectionDetails,
        typeInfo.categorySlug,
      );
      profileBaseLocation(null, {...dto, locationType:dto.locationType ?? 'fixed'}, typeInfo.categorySlug, details, typeInfo.slug);
      await this.requireRideCapacityGrant(details, serviceTypeId, queryRunner);
      if (
        Object.keys(details).length &&
        !dto.phone?.trim() &&
        !dto.website?.trim()
      ) {
        throw new BadRequestException(
          'Cần số điện thoại hoặc website để khách liên hệ',
        );
      }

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
          is_active,
          created_at,
          updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9,
          CASE WHEN $12::boolean THEN NULL ELSE ST_SetSRID(ST_MakePoint($10, $11), 4326)::geography END,
          'PENDING',
          false,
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
          isMobile,
        ],
      );

      // Tạo bản ghi khởi tạo SERVICE_PROFILE (phiên bản 1, PENDING)
      await queryRunner.query(
        `INSERT INTO service_profiles (
          service_id,
          version_no,
          name,
          description,
          avatar_url,
          background_url,
          phone,
          website,
          address,
          base_location,
          connection_details,
          status,
          created_at
        ) VALUES (
          $1, 1, $2, $3, $4, $5, $6, $7, $8,
          CASE WHEN $12::boolean THEN NULL WHEN $9::double precision IS NOT NULL AND $10::double precision IS NOT NULL THEN 'POINT(' || $9::double precision || ' ' || $10::double precision || ')' ELSE NULL END,
          $11::jsonb,
          'PENDING',
          NOW()
        )`,
        [
          created.id,
          dto.name.trim(),
          dto.description?.trim() || null,
          dto.avatarUrl || null,
          dto.backgroundUrl || dto.coverImageUrl || null,
          dto.phone?.trim() || null,
          dto.website?.trim() || null,
          dto.address.trim(),
          dto.longitude,
          dto.latitude,
          JSON.stringify(details),
          isMobile,
        ],
      );

      // Tạo bản ghi service_presence khởi tạo
      await queryRunner.query(
        `INSERT INTO service_presence (
           service_id,
           status,
           live_location,
           location_sharing_enabled,
           location_updated_at,
           updated_at
         ) VALUES (
           $1,
           'OFFLINE',
           CASE WHEN $2 = true THEN ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography ELSE NULL END,
           $2,
           CASE WHEN $2 = true THEN NOW() ELSE NULL END,
           NOW()
         )`,
        [created.id, isMobile, dto.longitude, dto.latitude],
      );

      await queryRunner.commitTransaction();

      return {
        message:
          'Hồ sơ đăng ký dịch vụ đã được gửi thành công. Vui lòng chờ Ban Quản trị xét duyệt.',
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
    const log = this.auditRepo.create({
      adminId,
      action,
      targetType,
      targetId,
      metadata,
    });
    await this.auditRepo.save(log);
  }
}

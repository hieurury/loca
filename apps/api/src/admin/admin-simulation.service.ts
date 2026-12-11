import { BookingService } from '../service-requests/booking.service.js';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  HttpException,
  HttpStatus,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  SimulationState,
  validSimulationPoint,
  type SimulationPoint,
} from '../tracking/simulation-state.js';
import { OnlinePresenceService } from '../tracking/online-presence.service.js';
import { RedisGeoService } from '../tracking/redis-geo.service.js';
import { ServicesService } from '../services/services.service.js';
import { AdminService } from './admin.service.js';
import { MapService } from '../map/map.service.js';
import {
  loadControlledSimulationRoutes,
  type ControlledSimulationRoute,
} from './controlled-simulation-routes.js';
import {
  advanceMotion,
  motionStops,
  decodeRoute,
  meters,
  pathMetrics,
  routePoint,
  routeBearing,
} from './simulation-motion.js';

type Actor = { id: string; sessionId: string };
@Injectable()
export class AdminSimulationService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private queue: Promise<unknown> = Promise.resolve();
  private positionAvailableAt = 0;
  private motion = new Map<
    string,
    {
      path: ReturnType<typeof pathMetrics>;
      meters: number;
      speed: number;
      mode: 'configured' | 'manual' | 'published';
      status: 'running' | 'paused' | 'completed' | 'stopped';
      at: number;
      actor: Actor;
      stops: ReturnType<typeof motionStops>;
      nextStop: number;
      dwellRemaining: number;
      error?: string;
    }
  >();
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(SimulationState) private readonly state: SimulationState,
    @Inject(OnlinePresenceService)
    private readonly presence: OnlinePresenceService,
    @Inject(RedisGeoService) private readonly geo: RedisGeoService,
    @Inject(ServicesService) private readonly services: ServicesService,
    @Inject(AdminService) private readonly admin: AdminService,
    @Inject(MapService) private readonly maps: MapService,
    @Inject(BookingService) private readonly bookings: BookingService,
  ) {}
  private serial<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(work);
    this.queue = result.catch(() => {});
    return result;
  }
  private async audit(
    actor: Actor,
    action: string,
    targetId: string | null = null,
    metadata: unknown = {},
  ) {
    await this.db.query(
      `INSERT INTO admin_audit_logs(admin_id,action,target_type,target_id,metadata) VALUES($1,$2,'simulation',$3,$4::jsonb)`,
      [actor.id, action, targetId, JSON.stringify(metadata)],
    );
  }
  async list() {
    const users = await this.db
      .query(`SELECT u.id,u.email,p.full_name AS name,u.role,u.status,l.latitude::float8 AS lat,l.longitude::float8 AS lng
      FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id LEFT JOIN account_locations l ON l.user_id=u.id AND l.captured_at>clock_timestamp()-interval '60 seconds'
      AND EXISTS(SELECT 1 FROM refresh_tokens t WHERE t.id=l.session_id AND t.revoked_at IS NULL AND t.expires_at>clock_timestamp()) WHERE u.deleted_at IS NULL ORDER BY p.full_name,u.id`);
    const point = this.state.pointSql(
      'COALESCE(p.base_location::geometry,s.base_location::geometry,pr.live_location::geometry)',
      true,
    );
    const rows = await this.db
      .query(`SELECT s.id,s.owner_id AS "ownerId",s.name,s.approval_status AS "approvalStatus",s.is_active AS "isActive",pr.status,
      (p.base_location IS NULL AND s.base_location IS NULL) AS "isMobile",ST_Y(${point}) AS lat,ST_X(${point}) AS lng,
      p.connection_details->'serviceRoute'->'geometry' AS "routeGeometry" FROM services s LEFT JOIN service_profiles p ON p.id=s.published_profile_id
      LEFT JOIN service_presence pr ON pr.service_id=s.id WHERE s.deleted_at IS NULL ORDER BY s.name,s.id`);
    const online = new Set(await this.presence.onlineIds());
    let routes: ReturnType<typeof loadControlledSimulationRoutes> = new Map();
    let configuredRoutesError: string | null = null;
    try {
      routes = loadControlledSimulationRoutes();
    } catch {
      configuredRoutesError =
        'Chưa đọc được các điểm cấu hình riêng của hệ thống.';
    }
    const configured = new Map<string, ControlledSimulationRoute | undefined>(
      users.map((u: any) => [u.id, routes.get(String(u.email).toLowerCase())]),
    );
    return {
      ...this.state.summary(),
      positionRetryAfterMs: Math.max(
        0,
        (this.positionAvailableAt ?? 0) - Date.now(),
      ),
      configuredRoutesError,
      users: users.map(({ email, ...u }: any) => {
        const config = configured.get(u.id);
        const point = config?.waypoints[0];
        const override = this.state.accountPoint(u.id);
        const gps = validSimulationPoint(u);
        return {
          ...u,
          ...(!gps && point ? point : {}),
          ...override,
          configuredPoint: point ?? null,
          configuredRoute:
            config && config.waypoints.length > 1 ? config : null,
          locationSource: override
            ? 'admin_simulation'
            : gps
              ? 'gps'
              : point
                ? 'configuration'
                : 'unavailable',
        };
      }),
      services: rows.map((s: any) => {
        const config = configured.get(s.ownerId);
        const fallback =
          s.isMobile && !validSimulationPoint(s)
            ? config?.waypoints[0]
            : undefined;
        return {
          ...s,
          ...fallback,
          configuredRoute:
            config && config.waypoints.length > 1 ? config : null,
          locationSource:
            this.state.active() && this.state.services.has(s.id)
              ? 'admin_simulation'
              : fallback
                ? 'configuration'
                : validSimulationPoint(s)
                  ? s.isMobile
                    ? 'last_reported'
                    : 'registered'
                  : 'unavailable',
          online: online.has(s.id),
          motion: this.motion.get(s.id) ? this.motionState(s.id) : null,
        };
      }),
    };
  }
  private motionState(id: string) {
    const m = this.motion.get(id)!;
    return {
      status: m.status,
      speedKmh: m.speed,
      mode: m.mode,
      progress: m.path.total
        ? Math.min(100, Math.round((m.meters / m.path.total) * 100))
        : 0,
      route: m.path.points,
      error: m.error ?? null,
      dwellRemainingSeconds: Math.ceil(m.dwellRemaining ?? 0),
      currentStop: m.dwellRemaining > 0 ? m.stops[m.nextStop-1]?.label : null,
    };
  }
  async start(actor: Actor) {
    return this.serial(async () => {
      if (
        !this.state.active() &&
        (this.state.services.size ||
          this.state.accounts.size ||
          this.state.managed.size)
      )
        await this.clear();
      this.state.start(actor.id, actor.sessionId);
      await this.audit(actor, 'simulation_start');
      return this.list();
    });
  }
  async heartbeat(actor: Actor) {
    this.state.ping(actor.id, actor.sessionId);
    await this.presence.simulationHeartbeat([...this.state.managed]);
    return this.state.summary();
  }
  async stop(actor: Actor) {
    return this.serial(async () => {
      this.state.require(actor.id, actor.sessionId);
      await this.audit(actor, 'simulation_stop');
      await this.clear();
      return this.list();
    });
  }
  private async clear() {
    this.positionAvailableAt = 0;
    const changed = [...this.state.services.keys()],
      accounts = [...this.state.accounts.keys()],
      actor = this.state.controller(),
      ids = this.state.clear();
    this.motion.clear();
    await this.presence.stop(ids);
    if (actor)
      for (const account of accounts) {
        try {
          await this.bookings.clearSimulationPosition(actor, account);
        } catch {}
      }
    for (const id of changed) {
      try {
        const s = await this.services.getServiceById(id);
        if (Number.isFinite(s.latitude) && Number.isFinite(s.longitude))
          await this.geo.updateLocation({
            serviceId: id,
            lat: s.latitude,
            lng: s.longitude,
            simulation: true,
            status: s.operatingStatus,
            isActive: s.isActive,
          });
      } catch {}
    }
  }
  private async applyPoint(
    actor: Actor,
    kind: 'user' | 'service',
    id: string,
    p: SimulationPoint,
    movement?: { speedKmH: number; bearing: number },
  ) {
    if (!validSimulationPoint(p))
      throw new BadRequestException('Tọa độ không hợp lệ');
    this.state.require(actor.id, actor.sessionId);
    let owner = id;
    let selected: any;
    if (kind === 'service') {
      const [s] = await this.db.query(
        `SELECT s.id,s.owner_id AS "ownerId",(p.base_location IS NULL AND s.base_location IS NULL) AS mobile FROM services s LEFT JOIN service_profiles p ON p.id=s.published_profile_id WHERE s.id=$1 AND s.deleted_at IS NULL`,
        [id],
      );
      if (!s) throw new NotFoundException('Không tìm thấy dịch vụ');
      selected = s;
      owner = s.ownerId;
    } else {
      const [u] = await this.db.query(
        'SELECT id FROM users WHERE id=$1 AND deleted_at IS NULL',
        [id],
      );
      if (!u) throw new NotFoundException('Không tìm thấy tài khoản');
    }
    const mobile = await this.db.query(
      `SELECT s.id FROM services s LEFT JOIN service_profiles p ON p.id=s.published_profile_id WHERE s.owner_id=$1 AND s.deleted_at IS NULL AND p.base_location IS NULL AND s.base_location IS NULL`,
      [owner],
    );
    this.state.require(actor.id, actor.sessionId);
    if (kind === 'user' || selected.mobile) {
      this.state.setAccount(owner, p);
      for (const s of mobile) this.state.setService(s.id, p);
    } else this.state.setService(id, p);
    const changed =
      kind === 'user' || selected.mobile ? mobile.map((s: any) => s.id) : [id];
    for (const serviceId of changed)
      await this.geo.updateLocation({
        serviceId,
        lat: p.lat,
        lng: p.lng,
        simulation: true,
        updatedAt: Date.now(),
        ...movement,
      });
    if (kind === 'user' || selected.mobile) {
      const [ownerState] = await this.db.query(
        'SELECT status FROM users WHERE id=$1 AND deleted_at IS NULL',
        [owner],
      );
      if (ownerState?.status === 'ACTIVE')
        await this.bookings.simulationPosition(actor, owner, p);
    }
    return changed;
  }
  async position(
    actor: Actor,
    kind: 'user' | 'service',
    id: string,
    p: SimulationPoint,
  ) {
    return this.serial(async () => {
      this.state.require(actor.id, actor.sessionId);
      const remaining = (this.positionAvailableAt ?? 0) - Date.now();
      if (remaining > 0)
        throw new HttpException(
          {
            message: 'Chờ 3 giây giữa các lần đặt vị trí',
            retryAfterMs: remaining,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      const changed = await this.applyPoint(actor, kind, id, p);
      this.motion.delete(id);
      for (const serviceId of changed) this.motion.delete(serviceId);
      this.positionAvailableAt = Date.now() + 3000;
      await this.audit(actor, 'simulation_position', id, { kind });
      return this.list();
    });
  }
  async resetPoint(actor: Actor, kind: 'user' | 'service', id: string) {
    return this.serial(async () => {
      this.state.require(actor.id, actor.sessionId);
      let owner = id;
      let fixed = false;
      if (kind === 'service') {
        const [s] = await this.db.query(
          'SELECT s.owner_id AS owner,(p.base_location IS NOT NULL OR s.base_location IS NOT NULL) AS fixed FROM services s LEFT JOIN service_profiles p ON p.id=s.published_profile_id WHERE s.id=$1 AND s.deleted_at IS NULL',
          [id],
        );
        if (!s) throw new NotFoundException();
        owner = s.owner;
        fixed = s.fixed;
      }
      const rows = fixed
        ? [{ id }]
        : await this.db.query(
            'SELECT s.id FROM services s LEFT JOIN service_profiles p ON p.id=s.published_profile_id WHERE s.owner_id=$1 AND s.deleted_at IS NULL AND p.base_location IS NULL AND s.base_location IS NULL',
            [owner],
          );
      if (!fixed) {
        this.state.accounts.delete(owner);
        await this.bookings
          .clearSimulationPosition(actor, owner)
          .catch(() => {});
      }
      for (const row of rows) {
        this.state.services.delete(row.id);
        this.motion.delete(row.id);
      }
      for (const row of rows) {
        try {
          const s = await this.services.getServiceById(
            row.id,
            actor.id,
            'ADMIN',
          );
          if (Number.isFinite(s.latitude) && Number.isFinite(s.longitude))
            await this.geo.updateLocation({
              serviceId: row.id,
              lat: s.latitude,
              lng: s.longitude,
              simulation: true,
              status: s.operatingStatus,
              isActive: s.isActive,
            });
        } catch {}
      }
      await this.audit(actor, 'simulation_reset_position', id, { kind });
      return this.list();
    });
  }
  async serviceStatus(actor: Actor, id: string, status: string) {
    return this.serial(async () => {
      this.state.require(actor.id, actor.sessionId);
      if (!['AVAILABLE', 'BUSY', 'PAUSED', 'OFFLINE'].includes(status))
        throw new BadRequestException('Trạng thái không hợp lệ');
      await this.admin.updateOperatingStatus(id, actor.id, status as any);
      if (status === 'OFFLINE') {
        this.state.managed.delete(id);
        this.motion.delete(id);
        await this.presence.stop([id]);
      } else {
        this.state.managed.add(id);
        await this.presence.simulationHeartbeat([id]);
      }
      await this.audit(actor, 'simulation_service_status', id, { status });
      return this.list();
    });
  }
  async bulkServiceStatus(actor: Actor, status: 'AVAILABLE' | 'OFFLINE') {
    return this.serial(async () => {
      this.state.require(actor.id, actor.sessionId);
      if (!['AVAILABLE', 'OFFLINE'].includes(status))
        throw new BadRequestException('Trạng thái không hợp lệ');
      const rows: { id: string }[] =
        status === 'AVAILABLE'
          ? await this.db.query(
              `SELECT s.id
               FROM services s
               JOIN users u ON u.id = s.owner_id
               WHERE s.deleted_at IS NULL
                 AND s.approval_status = 'APPROVED'
                 AND (s.suspended_at IS NULL OR (s.suspended_until IS NOT NULL AND s.suspended_until <= NOW()))
                 AND u.status = 'ACTIVE'
                 AND u.deleted_at IS NULL`,
            )
          : await this.db.query(
              `SELECT id FROM services
               WHERE deleted_at IS NULL
                 AND (approval_status = 'APPROVED' OR is_active = true)`,
            );
      const ids = rows.map((r) => r.id);
      for (const id of ids) {
        await this.admin.updateOperatingStatus(id, actor.id, status as any);
      }
      if (status === 'OFFLINE') {
        for (const id of ids) {
          this.state.managed.delete(id);
          this.motion.delete(id);
        }
        if (ids.length) await this.presence.stop(ids);
      } else {
        for (const id of ids) {
          this.state.managed.add(id);
        }
        if (ids.length) await this.presence.simulationHeartbeat(ids);
      }
      await this.audit(actor, 'simulation_services_bulk_status', null, {
        status,
        count: ids.length,
      });
      return this.list();
    });
  }
  async accountStatus(actor: Actor, id: string, status: string) {
    this.state.require(actor.id, actor.sessionId);
    if (status === 'LOCKED') await this.admin.lockUser(id, actor.id);
    else if (status === 'ACTIVE') await this.admin.unlockUser(id, actor.id);
    else
      throw new BadRequestException(
        'Dùng trang quản lý tài khoản để thay đổi khác',
      );
    await this.audit(actor, 'simulation_account_status', id, { status });
    return this.list();
  }
  async startMotion(
    actor: Actor,
    id: string,
    speed: number,
    vehicle: string,
    waypoints?: SimulationPoint[],
    mode?: 'configured' | 'manual' | 'published',
  ) {
    return this.serial(async () => {
      this.state.require(actor.id, actor.sessionId);
      if (!Number.isFinite(speed) || speed < 1 || speed > 100)
        throw new BadRequestException('Tốc độ từ 1 đến 100 km/h');
      if (!['car', 'bike', 'boat'].includes(vehicle))
        throw new BadRequestException('Phương tiện không hợp lệ');
      if (!(await this.presence.onlineIds()).includes(id))
        throw new BadRequestException(
          'Bật trực tuyến trước khi chạy di chuyển',
        );
      const s = await this.services.getServiceById(id, actor.id, 'ADMIN');
      if (s.locationType === 'fixed') throw new BadRequestException('Dịch vụ Cố định không chạy di chuyển');
      const serviceRoute=s.connectionDetails?.serviceRoute;
      const isBoat=s.connectionDetails?.vehicleType==='boat' || serviceRoute?.vehicle==='boat';
      if (isBoat) vehicle='boat';
      else if (vehicle==='boat' && s.connectionDetails?.vehicleType) throw new BadRequestException('Phương tiện đường bộ không dùng đường thủy');
      if (mode === 'configured') {
        const [owner] = await this.db.query(
          'SELECT email FROM users WHERE id=$1 AND deleted_at IS NULL',
          [s.ownerId],
        );
        let configured;
        try {
          configured = loadControlledSimulationRoutes().get(
            String(owner?.email).toLowerCase(),
          );
        } catch {
          throw new BadRequestException(
            'Chưa đọc được các điểm cấu hình riêng của hệ thống',
          );
        }
        if (!configured || configured.waypoints.length < 2)
          throw new BadRequestException(
            'Tài khoản chưa có ít nhất hai điểm di chuyển được cấu hình',
          );
        waypoints = configured.waypoints;
        vehicle = isBoat ? 'boat' : configured.vehicle;
      } else if (mode === 'manual' && !waypoints) {
        throw new BadRequestException('Chọn điểm đến thủ công trên bản đồ');
      } else if (mode === 'published') waypoints = undefined;
      let points: SimulationPoint[] = [];
      let waypointGeometryIndices: number[] | undefined;
      let routeWaypoints: SimulationPoint[] = serviceRoute?.waypoints?.map(([lng,lat]:number[])=>({lat,lng})) ?? [];
      const matchesPublished=waypoints && JSON.stringify(waypoints)===JSON.stringify(routeWaypoints);
      if (mode !== 'manual' && matchesPublished && serviceRoute?.geometry?.type==='LineString') waypoints=undefined;
      if (s.connectionDetails?.movementPattern==='line' && mode!=='manual' && waypoints && !matchesPublished) throw new BadRequestException('Các điểm giả lập khác Tuyến đã công bố; hãy chọn chạy tuyến đã khai báo');
      if (waypoints) {
        if (
          waypoints.length < 2 ||
          waypoints.length > 30 ||
          waypoints.some((p) => !validSimulationPoint(p))
        )
          throw new BadRequestException('Cần 2–30 điểm hợp lệ');
        routeWaypoints=waypoints;
        waypointGeometryIndices=[0];
        if (vehicle === 'boat') { points = waypoints; waypointGeometryIndices=points.map((_,i)=>i); }
        else
          for (let i = 1; i < waypoints.length; i++) {
            const a = waypoints[i - 1],
              b = waypoints[i];
            const d = await this.maps.getDirections(
              `${a.lat},${a.lng}`,
              `${b.lat},${b.lng}`,
              vehicle,
            );
            const leg = decodeRoute(d?.routes?.[0]?.overview_polyline?.points);
            if (meters(a, leg[0]) > 250 || meters(b, leg.at(-1)!) > 250)
              throw new BadRequestException(
                'Tuyến đường cách điểm chọn quá xa',
              );
            if (points.length && meters(points.at(-1)!, leg[0]) > 25)
              throw new BadRequestException(
                'Các chặng đường chưa nối liền nhau',
              );
            points.push(...leg);
            waypointGeometryIndices.push(points.length-1);
          }
      } else {
        const geometry = serviceRoute?.geometry;
        waypointGeometryIndices=serviceRoute?.waypointGeometryIndices;
        if (
          geometry?.type !== 'LineString' ||
          !Array.isArray(geometry.coordinates)
        )
          throw new BadRequestException(
            'Dịch vụ chưa có tuyến phục vụ; chọn điểm đến trên bản đồ',
          );
        points = geometry.coordinates.map(([lng, lat]: number[]) => ({
          lat,
          lng,
        }));
      }
      if (points.length < 2 || points.some((p) => !validSimulationPoint(p)))
        throw new BadRequestException('Tuyến không hợp lệ');
      this.state.require(actor.id, actor.sessionId);
      const path = pathMetrics(points);
      if (path.total < 1) throw new BadRequestException('Tuyến quá ngắn');
      const stops=mode==='manual'?[]:motionStops(path,routeWaypoints,serviceRoute?.stops ?? [],waypointGeometryIndices);
      this.motion.set(id, {
        path,
        meters: 0,
        speed,
        mode: mode ?? (waypoints ? 'manual' : 'published'),
        status: 'running',
        at: Date.now(),
        actor, stops, nextStop: 0, dwellRemaining: 0,
      });
      await this.applyPoint(actor, 'service', id, points[0]);
      await this.audit(actor, 'simulation_motion_start', id, {
        speed,
        vehicle,
        mode: mode ?? (waypoints ? 'manual' : 'published'),
      });
      return this.list();
    });
  }
  async motionAction(actor: Actor, id: string, action: string, speed?: number) {
    return this.serial(async () => {
      this.state.require(actor.id, actor.sessionId);
      const m = this.motion.get(id);
      if (!m) throw new NotFoundException('Chưa có hành trình');
      if (speed !== undefined) {
        if (!Number.isFinite(speed) || speed < 1 || speed > 100)
          throw new BadRequestException('Tốc độ không hợp lệ');
        m.speed = speed;
      }
      if (action === 'pause') m.status = 'paused';
      else if (action === 'resume') {
        if (m.status === 'completed') { m.meters = 0; m.nextStop=0; m.dwellRemaining=0; }
        m.status = 'running';
      } else if (action === 'stop') m.status = 'stopped';
      else throw new BadRequestException('Thao tác không hợp lệ');
      m.at = Date.now();
      await this.audit(actor, 'simulation_motion_' + action, id);
      return this.list();
    });
  }
  onModuleInit() {
    this.timer = setInterval(() => {
      void this.serial(async () => {
        if (!this.state.active()) {
          if (
            this.state.services.size ||
            this.state.accounts.size ||
            this.state.managed.size
          )
            await this.clear();
          return;
        }
        for (const [id, m] of this.motion) {
          if (m.status !== 'running') continue;
          const now = Date.now();
          const step = advanceMotion(m, now);
          try {
            const p = routePoint(m.path, m.meters),
              previous = this.state.services.get(id) ?? p;
            await this.applyPoint(m.actor, 'service', id, p, {
              speedKmH: step.speedKmH,
              bearing: routeBearing(previous, p),
            });
            if (step.completed) m.status = 'completed';
          } catch {
            m.status = 'paused';
            m.error = 'Chưa cập nhật được vị trí; kiểm tra phiên và thử lại';
          }
        }
      }).catch(() => {});
    }, 1000);
    this.timer.unref?.();
  }
  async onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    await this.clear().catch(() => {});
  }
}

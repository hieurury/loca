import { verifyMedia } from '../feedback/feedback-media.js';
import { completedConnection, reportSelection } from '../feedback/report-options.js';
import {DEFAULT_CONNECTION_POLICIES, normalizeConnectionPolicy, validConnectionPolicy, type ConnectionPolicies} from './connection-policy.js';
import {chatOpen,visibleConnectionEvents} from './connection-chat.js';
import {OnlinePresenceService} from '../tracking/online-presence.service.js';
import { ConnectionUpdatesGateway } from './connection-updates.gateway.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  Optional,
  OnModuleInit, OnModuleDestroy,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { createHash, randomUUID } from 'node:crypto';
import { BookingPushService } from '../service-requests/booking-push.service.js';
import { mobileNotice } from '../service-requests/booking-alerts.js';
import {
  connectionUpdate,
  pendingConnectionNotices,
  reportDecisionNotices,
  reportFiledNotices,
} from './connection-mobile-notices.js';
import {
  ConnectionError,
  createSession,
  participant,
  reportAction,
  participantReport,
  text,
  transition,
  uuid,
  validateCommand,
  PREORDER_RESPONSE_SECONDS,
  type Actor,
  type Context,
  type Report,
  type Service,
  type Session,
} from './connection.domain.js';

@Injectable()
export class ConnectionsService implements OnModuleInit, OnModuleDestroy {
  private expirationTimer?: ReturnType<typeof setInterval>;
  private completionRunning=false;
  onModuleInit(){this.expirationTimer=setInterval(()=>{if(!this.completionRunning){this.completionRunning=true;void this.run(async (m,now)=>{const delivered=await this.completeDelivered(m,now);const readyIds=await this.completeReadyPreorders(m,now);return { serviceIds: delivered.serviceIds, sessionIds: [...delivered.sessionIds, ...readyIds] }}).then(({ serviceIds, sessionIds })=>{if(serviceIds.length)void this.online?.publishOperatingStatus?.(serviceIds);for(const sid of sessionIds)void this.updates?.changed(sid).catch(()=>{});}).catch(()=>undefined).finally(()=>{this.completionRunning=false})}},1000);this.expirationTimer.unref?.()}
  onModuleDestroy(){clearInterval(this.expirationTimer)}
  private async expirePending(m:EntityManager,now:string){
    const rows = await m.query(`SELECT data FROM connection_workflows.sessions
      WHERE status='PENDING' AND COALESCE((data->>'expiresAt')::timestamptz,
        created_at + make_interval(secs => CASE WHEN kind='PREORDER' THEN $2::int ELSE 60 END)) <= $1::timestamptz
      FOR UPDATE SKIP LOCKED`, [now, PREORDER_RESPONSE_SECONDS]);
    for (const row of rows) {
      const s = row.data as Session;
      s.status = 'CANCELLED';
      s.version++;
      s.updatedAt = now;
      s.expiredAt = now;
      s.cancellationReason = s.kind === 'PREORDER' ? 'Quán chưa phản hồi khi hết hạn xác nhận'
        : s.serviceId ? 'Dịch vụ không phản hồi' : 'Hết thời hạn công khai';
      s.offers = s.offers.map(o => ({...o, status: o.status === 'PENDING' ? 'INVALIDATED' : o.status}));
      await m.query(`UPDATE connection_workflows.sessions SET status=$2,version=$3,data=$4::jsonb,updated_at=$5 WHERE id=$1`,[s.id,s.status,s.version,JSON.stringify(s),now]);
      await m.query(`INSERT INTO connection_workflows.events(session_id,version,actor_id,type,data,created_at) VALUES($1,$2,$3,'expired',$4::jsonb,$5)`,[s.id,s.version,s.customerId,JSON.stringify({reason:s.cancellationReason,automatic:true}),now]);
      if (s.providerId) await this.push?.enqueue(m, [], [
        mobileNotice(s.customerId, s.id, s.kind === 'PREORDER' ? 'preorder' : 'delivery',
          'Yêu cầu đã hết hạn phản hồi', Date.parse(now)),
      ]);
      void this.updates?.changed(s.id).catch(() => {});
    }
  }
  private async completeDelivered(m:EntityManager, now:string) {
    const changed=new Set<string>();
    const sessionIds: string[] = [];
    const older=await m.query(`SELECT data FROM connection_workflows.sessions
      WHERE kind='COLLECTION' AND status='DELIVERED' AND NOT (data->'details' ? 'deliveredAt')
      ORDER BY updated_at LIMIT 50 FOR UPDATE SKIP LOCKED`);
    for(const {data:s} of older as {data:Session}[]){
      const next:Session={...s,details:{...s.details,deliveredAt:s.updatedAt,confirmBy:new Date(Date.parse(s.updatedAt)+72*60*60*1000).toISOString(),providerBusy:false}};
      await this.syncCollectionPresence(m,s,next,now);
      if(Array.isArray(s.details.autoBusyServiceIds))for(const id of s.details.autoBusyServiceIds)if(typeof id==='string')changed.add(id);
      await m.query('UPDATE connection_workflows.sessions SET data=$2::jsonb WHERE id=$1',[s.id,JSON.stringify(next)]);
      await m.query('DELETE FROM connection_workflows.positions WHERE session_id=$1',[s.id]);
    }
    const rows=await m.query(`SELECT s.data FROM connection_workflows.sessions s
      WHERE s.kind='COLLECTION' AND s.status='DELIVERED'
        AND COALESCE((s.data->'details'->>'confirmBy')::timestamptz,s.updated_at+interval '72 hours') <= $1::timestamptz
        AND NOT EXISTS(SELECT 1 FROM connection_workflows.reports r WHERE r.session_id=s.id AND r.reporter_id=s.customer_id AND r.status NOT IN ('DECIDED','CLOSED'))
      ORDER BY s.updated_at LIMIT 50 FOR UPDATE OF s SKIP LOCKED`,[now]);
    for(const {data:s} of rows as {data:Session}[]){
      // Recheck in a fresh statement after acquiring the session lock used by reporting.
      const [report]=await m.query("SELECT 1 FROM connection_workflows.reports WHERE session_id=$1 AND reporter_id=$2 AND status NOT IN ('DECIDED','CLOSED') LIMIT 1",[s.id,s.customerId]);
      if(report)continue;
      const next:Session={...s,status:'COMPLETED',version:s.version+1,updatedAt:now,details:{...s.details,providerBusy:false,completionMethod:'AUTO'}};
      await m.query("UPDATE connection_workflows.sessions SET status='COMPLETED',version=$2,data=$3::jsonb,updated_at=$4 WHERE id=$1",[s.id,next.version,JSON.stringify(next),now]);
      await m.query("INSERT INTO connection_workflows.events(session_id,version,actor_id,type,data,created_at) VALUES($1,$2,$3,'autoComplete',$4::jsonb,$5)",[s.id,next.version,s.customerId,JSON.stringify({automatic:true}),now]);
      sessionIds.push(s.id);
      if (this.push) {
        const recipients = [...new Set([s.customerId, s.providerId])].filter((id): id is string => !!id);
        await this.push.enqueue(m, [], recipients.map(id =>
          mobileNotice(id, s.id, 'delivery', 'Đơn giao hàng đã tự hoàn tất', Date.parse(now))));
      }
    }
    return { serviceIds: [...changed], sessionIds };
  }
  private async completeReadyPreorders(m: EntityManager, now: string) {
    const sessionIds: string[] = [];
    const rows = await m.query(`SELECT s.data FROM connection_workflows.sessions s
      WHERE s.kind='PREORDER' AND s.status='READY'
        AND COALESCE(s.data->'details'->>'receivedAt', '') = ''
        AND COALESCE((s.data->'details'->>'confirmBy')::timestamptz, s.updated_at + interval '72 hours') <= $1::timestamptz
        AND NOT EXISTS(SELECT 1 FROM connection_workflows.reports r WHERE r.session_id=s.id AND r.reporter_id=s.customer_id AND r.status NOT IN ('DECIDED','CLOSED'))
      ORDER BY s.updated_at LIMIT 50 FOR UPDATE OF s SKIP LOCKED`, [now]);
    for (const { data: s } of rows as { data: Session }[]) {
      // Recheck in a fresh statement after acquiring the session lock used by reporting.
      const [report] = await m.query("SELECT 1 FROM connection_workflows.reports WHERE session_id=$1 AND reporter_id=$2 AND status NOT IN ('DECIDED','CLOSED') LIMIT 1", [s.id, s.customerId]);
      if (report) continue;
      const next: Session = {
        ...s,
        status: 'READY',
        version: s.version + 1,
        updatedAt: now,
        details: { ...s.details, receivedAt: now, completionMethod: 'AUTO' },
      };
      await m.query("UPDATE connection_workflows.sessions SET status='READY',version=$2,data=$3::jsonb,updated_at=$4 WHERE id=$1", [s.id, next.version, JSON.stringify(next), now]);
      await m.query("INSERT INTO connection_workflows.events(session_id,version,actor_id,type,data,created_at) VALUES($1,$2,$3,'autoComplete',$4::jsonb,$5)", [s.id, next.version, s.customerId, JSON.stringify({ automatic: true }), now]);
      sessionIds.push(s.id);
      if (this.push) {
        const recipients = [...new Set([s.customerId, s.providerId])].filter((id): id is string => !!id);
        await this.push.enqueue(m, [], recipients.map(id =>
          mobileNotice(id, s.id, 'preorder', 'Đơn đặt món đã tự hoàn tất', Date.parse(now))));
      }
    }
    return sessionIds;
  }
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(OnlinePresenceService) private readonly online?:OnlinePresenceService,
    @Optional() @Inject(BookingPushService) private readonly push?: BookingPushService,
    @Optional() @Inject(ConnectionUpdatesGateway) private readonly updates?: ConnectionUpdatesGateway,
  ) {}
  private async ready(m: EntityManager) {
    const [r] =
      await m.query(`SELECT to_regclass('connection_workflows.sessions') IS NOT NULL AND to_regclass('connection_workflows.events') IS NOT NULL
   AND to_regclass('connection_workflows.positions') IS NOT NULL AND to_regclass('connection_workflows.commands') IS NOT NULL AND to_regclass('connection_workflows.reports') IS NOT NULL AS ready`);
    return r?.ready === true;
  }
  private async actor(m: EntityManager, id: string): Promise<Actor> {
    const [u] = await m.query(
      "SELECT id,role FROM users WHERE id=$1 AND deleted_at IS NULL AND status='ACTIVE'",
      [id],
    );
    if (!u) throw new ForbiddenException('Tài khoản không đủ điều kiện');
    return { id: u.id, admin: u.role === 'ADMIN' };
  }
  private async run<T>(
    action: (m: EntityManager, now: string) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.db.transaction(async (m) => {
        await m.query("SET LOCAL lock_timeout='5s'");
        await m.query("SET LOCAL statement_timeout='10s'");
        if (!(await this.ready(m)))
          throw new ServiceUnavailableException(
            'Chưa chuẩn bị dữ liệu kết nối mới; cần triển khai schema đã được duyệt',
          );
        const [clock] = await m.query('SELECT clock_timestamp() AS now');
        const now=new Date(clock.now).toISOString();
        await this.expirePending(m,now);
        return action(m, now);
      });
    } catch (e) {
      if (e instanceof ConnectionError)
        throw new HttpException(
          { message: e.message, code: e.code, ...(e.reason ? { reason: e.reason } : {}) },
          { INVALID: 400, FORBIDDEN: 403, CONFLICT: 409, NOT_FOUND: 404 }[
            e.code
          ],
        );
      const code = (e as { code?: string }).code;
      if (['42P01', '3F000', '42703'].includes(String(code)))
        throw new ServiceUnavailableException('Schema kết nối chưa sẵn sàng');
      if (['55P03', '40001', '40P01'].includes(String(code)))
        throw new ConflictException(
          'Dữ liệu đang được cập nhật; tải lại và thử lại',
        );
      throw e;
    }
  }
  private async replay<T>(
    m: EntityManager,
    actor: string,
    key: string,
    payload: unknown,
    action: () => Promise<T>,
  ): Promise<T> {
    if (typeof key !== 'string' || !/^[A-Za-z0-9_.:-]{8,120}$/.test(key))
      throw new BadRequestException('Cần idempotency-key từ 8 đến 120 ký tự');
    await m.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
      `${actor}:${key}`,
    ]);
    const [stored] = await m.query(
      'SELECT payload,result FROM connection_workflows.commands WHERE actor_id=$1 AND command_key=$2',
      [actor, key],
    );
    if (stored) {
      if (
        stored.result?.reporterId &&
        ![stored.result.reporterId, stored.result.subjectId].includes(actor) &&
        !(await this.actor(m, actor)).admin
      )
        throw new ForbiddenException('Không còn quyền xem phản ánh');
      if (canonical(stored.payload) !== canonical(payload))
        throw new ConflictException('Khóa thao tác đã dùng cho nội dung khác');
      return stored.result;
    }
    const result = await action();
    await m.query(
      'INSERT INTO connection_workflows.commands(actor_id,command_key,payload,result) VALUES($1,$2,$3::jsonb,$4::jsonb)',
      [actor, key, JSON.stringify(payload), JSON.stringify(result)],
    );
    return result;
  }
  /** Serialize admissions across all delivery profiles owned by one person. */
  private async collectionBusy(m:EntityManager,ownerId:string,lock=false):Promise<boolean>{
    if(lock)await m.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`collection-provider:${ownerId}`]);
    const [r]=await m.query(`SELECT EXISTS(SELECT 1 FROM connection_workflows.sessions WHERE kind='COLLECTION' AND provider_id=$1 AND status IN ('ACCEPTED','PICKED_UP')) AS busy`,[ownerId]);
    return r?.busy===true;
  }
  /** Presence and session change commit together; only restore states changed by this session. */
  private async syncCollectionPresence(m:EntityManager,current:Session,next:Session,now:string){
    if(next.kind!=='COLLECTION'||next.details.workflow!=='CONNECTION_ONLY'||!next.providerId)return;
    if(current.status!=='ACCEPTED'&&next.status==='ACCEPTED'){
      const rows=await m.query(`WITH changed AS (UPDATE service_presence p SET status='BUSY',updated_at=$2::timestamptz
        FROM services s WHERE p.service_id=s.id AND s.owner_id=$1 AND s.is_active AND s.deleted_at IS NULL
        AND p.status='AVAILABLE' AND EXISTS(SELECT 1 FROM service_module_configs mc WHERE mc.service_id=s.id AND mc.module_code='delivery' AND mc.is_enabled)
        RETURNING p.service_id AS id) SELECT id FROM changed`,[next.providerId,now]);
      next.details.autoBusyServiceIds=rows.map((r:any)=>r.id);next.details.autoBusyAt=now;
    }
    if((chatOpen(current)||current.status==='DELIVERED'&&!current.details.deliveredAt)&&['DELIVERED','COMPLETED'].includes(next.status)){
      await m.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`collection-provider:${next.providerId}`]);
      const ids=Array.isArray(current.details.autoBusyServiceIds)?current.details.autoBusyServiceIds:[];
      if(ids.length)await m.query(`UPDATE service_presence p SET status='AVAILABLE',updated_at=$3::timestamptz
        FROM services s WHERE p.service_id=s.id AND s.id=ANY($1::uuid[]) AND s.owner_id=$4
        AND s.is_active AND s.deleted_at IS NULL AND (s.suspended_at IS NULL OR s.suspended_until<=clock_timestamp())
        AND p.status='BUSY' AND p.updated_at=$2::timestamptz
        AND NOT EXISTS(SELECT 1 FROM connection_workflows.sessions x WHERE x.kind='COLLECTION' AND x.provider_id=$4 AND x.id<>$5 AND x.status IN ('ACCEPTED','PICKED_UP'))`,[ids,current.details.autoBusyAt,now,next.providerId,next.id]);
    }
  }
  private async service(
    m: EntityManager,
    id: unknown,
    kind: string,
  ): Promise<Service> {
    const [s] = await m.query(
      `SELECT s.id,s.owner_id AS "ownerId",to_jsonb(p)->>'name' AS "contactName",to_jsonb(p)->>'phone' AS "contactPhone",(
   s.deleted_at IS NULL AND s.is_active AND u.deleted_at IS NULL AND u.status='ACTIVE'
   AND (s.suspended_at IS NULL OR (s.suspended_until IS NOT NULL AND s.suspended_until<=clock_timestamp()))
   AND st.is_active AND cat.is_active AND p.status='APPROVED' AND p.service_id=s.id
   AND cm.is_active AND stm.is_enabled AND COALESCE(mc.is_enabled,false)) AS eligible
   FROM services s JOIN users u ON u.id=s.owner_id JOIN service_types st ON st.id=s.service_type_id JOIN service_categories cat ON cat.id=st.category_id
   LEFT JOIN service_profiles p ON p.id=s.published_profile_id LEFT JOIN config_modules cm ON cm.code=$2
   LEFT JOIN service_type_modules stm ON stm.service_type_id=st.id AND stm.config_module_id=cm.id
   LEFT JOIN service_module_configs mc ON mc.service_id=s.id AND mc.module_code=$2 WHERE s.id=$1`,
      [uuid(id, 'Dịch vụ'), kind === 'PREORDER' ? 'order_food' : 'delivery'],
    );
    if (!s) throw new NotFoundException('Không tìm thấy dịch vụ');
    const busy=kind==='COLLECTION'&&await this.collectionBusy(m,s.ownerId,true);
    if(busy)throw new ConflictException('Tài xế đang phục vụ một kết nối khác. Vui lòng chờ kết nối đó kết thúc');
    const acceptingIds = await this.online?.acceptingIds(kind === 'PREORDER');
    const accepting = acceptingIds ? acceptingIds.includes(s.id) : true;
    return { id: s.id, ownerId: s.ownerId, contact: s.contactName||s.contactPhone?{name:s.contactName||undefined,phone:s.contactPhone||undefined}:undefined, eligible: s.eligible === true, accepting };
  }
  private async load(m: EntityManager, id: unknown): Promise<Session> {
    const [r] = await m.query(
      'SELECT data FROM connection_workflows.sessions WHERE id=$1 FOR UPDATE',
      [uuid(id, 'Phiên')],
    );
    if (!r) throw new NotFoundException('Không tìm thấy phiên kết nối');
    return r.data;
  }
  private async readPolicies(m: EntityManager): Promise<ConnectionPolicies> {
    const [row] = await m.query("SELECT data FROM booking.policy WHERE module_code='ride_hailing'");
    const data = row?.data ?? {};
    return {
      order_food: normalizeConnectionPolicy('order_food', data.order_food),
      delivery: normalizeConnectionPolicy('delivery', data.delivery),
    };
  }

  async configurePolicy(actorId: string, module: string, policy: unknown) {
    if ((module !== 'order_food' && module !== 'delivery') || !validConnectionPolicy(module, policy))
      throw new BadRequestException('Chính sách dịch vụ không hợp lệ');
    return this.db.transaction(async m => {
      if (!(await this.actor(m, actorId)).admin) throw new ForbiddenException('Cần quyền quản trị');
      const [row] = await m.query("SELECT data FROM booking.policy WHERE module_code='ride_hailing' FOR UPDATE");
      if (!row) throw new ServiceUnavailableException('Thiếu dữ liệu chính sách dịch vụ');
      await m.query("UPDATE booking.policy SET data=jsonb_set(data,ARRAY[$1::text],$2::jsonb) WHERE module_code='ride_hailing'",
        [module, JSON.stringify(policy)]);
      await m.query(`INSERT INTO booking.audit(id,actor_id,action,subject_id,data)
        VALUES($1,$2,'service_policy',$3,$4)`, [
        randomUUID(), actorId, module, JSON.stringify({before: row.data[module] ?? DEFAULT_CONNECTION_POLICIES[module], after: policy}),
      ]);
      return { policy };
    });
  }

  async capabilities(actor: string) {
    return this.db.transaction(async (m) => {
      await this.actor(m, actor);
      return {
        schemaReady: await this.ready(m),
        kinds: ['PREORDER', 'COLLECTION'],
        policies: await this.readPolicies(m),
      };
    });
  }
  async services(actor: string) {
    return this.run(async (m) => {
      await this.actor(m, actor);
      const services =
        await m.query(`SELECT s.id,COALESCE(p.name,s.name) AS name,s.owner_id AS "ownerId",p.connection_details AS "connectionDetails",CASE WHEN sp.location_sharing_enabled AND sp.location_updated_at >= clock_timestamp() - interval '90 seconds' AND sp.status IN ('AVAILABLE','BUSY') THEN ST_Y(sp.live_location::geometry) END AS latitude,CASE WHEN sp.location_sharing_enabled AND sp.location_updated_at >= clock_timestamp() - interval '90 seconds' AND sp.status IN ('AVAILABLE','BUSY') THEN ST_X(sp.live_location::geometry) END AS longitude,
   COALESCE(jsonb_agg(cm.code ORDER BY cm.code) FILTER(WHERE cm.id IS NOT NULL),'[]'::jsonb) AS modules,
   COALESCE(jsonb_agg(cm.code ORDER BY cm.code) FILTER(WHERE mc.is_enabled),'[]'::jsonb) AS "enabledModules"
   FROM services s JOIN users u ON u.id=s.owner_id JOIN service_types st ON st.id=s.service_type_id JOIN service_categories cat ON cat.id=st.category_id
   JOIN service_profiles p ON p.id=s.published_profile_id AND p.service_id=s.id AND p.status='APPROVED'
   LEFT JOIN service_presence sp ON sp.service_id=s.id
   LEFT JOIN service_type_modules stm ON stm.service_type_id=st.id AND stm.is_enabled
   LEFT JOIN config_modules cm ON cm.id=stm.config_module_id AND cm.is_active AND cm.code IN ('order_food','delivery')
   LEFT JOIN service_module_configs mc ON mc.service_id=s.id AND mc.module_code=cm.code
   WHERE s.deleted_at IS NULL AND s.is_active AND u.deleted_at IS NULL AND u.status='ACTIVE' AND st.is_active AND cat.is_active
   AND (s.suspended_at IS NULL OR (s.suspended_until IS NOT NULL AND s.suspended_until<=clock_timestamp()))
   GROUP BY s.id,p.id,sp.location_sharing_enabled,sp.status,sp.live_location,sp.location_updated_at ORDER BY COALESCE(p.name,s.name),s.id LIMIT 500`);
      const occupied=await m.query(`SELECT DISTINCT provider_id AS owner FROM connection_workflows.sessions WHERE kind='COLLECTION' AND provider_id=ANY($1::uuid[]) AND status IN ('ACCEPTED','PICKED_UP')`,[[...new Set(services.map((s:any)=>s.ownerId))]]);
      const busyOwners=new Set<string>(occupied.map((r:any)=>r.owner));
      return { services:services.map((s:any)=>({...s,busy:busyOwners.has(s.ownerId)})), policies: await this.readPolicies(m) };
    });
  }
  async configure(actor: string, key: string, id: string, input: unknown) {
    return this.run(async (m) => {
      await this.actor(m, actor);
      if (!input || typeof input !== 'object' || Array.isArray(input))
        throw new BadRequestException('Cấu hình không hợp lệ');
      const c = input as Record<string, unknown>;
      if (
        Object.keys(c).some((k) => !['moduleCode', 'isEnabled'].includes(k)) ||
        !['order_food', 'delivery'].includes(String(c.moduleCode)) ||
        typeof c.isEnabled !== 'boolean'
      )
        throw new BadRequestException('Cấu hình module không hợp lệ');
      return this.replay(
        m,
        actor,
        key,
        { action: 'configure', id, ...c },
        async () => {
          const [s] = await m.query(
            'SELECT owner_id,service_type_id FROM services WHERE id=$1 AND deleted_at IS NULL FOR UPDATE',
            [uuid(id, 'Dịch vụ')],
          );
          if (!s || s.owner_id !== actor)
            throw new ForbiddenException('Dịch vụ không thuộc bạn');
          const [grant] = await m.query(
            `SELECT cm.code FROM config_modules cm JOIN service_type_modules stm ON stm.config_module_id=cm.id
    JOIN service_types st ON st.id=stm.service_type_id JOIN service_categories cat ON cat.id=st.category_id
    WHERE stm.service_type_id=$1 AND cm.code=$2 AND cm.is_active AND stm.is_enabled AND st.is_active AND cat.is_active`,
            [s.service_type_id, c.moduleCode],
          );
          if (c.isEnabled && !grant)
            throw new ForbiddenException(
              'Loại dịch vụ chưa được cấp module này',
            );
          await m.query(
            `INSERT INTO service_module_configs(service_id,module_code,is_enabled) VALUES($1,$2,$3)
    ON CONFLICT(service_id,module_code) DO UPDATE SET is_enabled=excluded.is_enabled,updated_at=clock_timestamp()`,
            [id, c.moduleCode, c.isEnabled],
          );
          return {
            serviceId: id,
            moduleCode: c.moduleCode,
            isEnabled: c.isEnabled,
          };
        },
      );
    });
  }
  private async sharedHandoffLocation(m: EntityManager, actorId: string, session: Session, command: Record<string, unknown>): Promise<Context['sharedHandoffLocation']> {
    const status = command.type === 'pickedUp' ? 'ACCEPTED' : command.type === 'delivered' ? 'PICKED_UP' : null;
    if (!status || command.location !== undefined || session.kind !== 'COLLECTION' ||
        session.details.workflow !== 'CONNECTION_ONLY' || session.status !== status ||
        session.providerId !== actorId || !session.serviceId || session.version !== command.expectedVersion) return;
    const [position] = await m.query(`SELECT al.latitude::double precision AS lat,
      al.longitude::double precision AS lng, al.accuracy::double precision AS accuracy,
      al.captured_at AS "reportedAt"
      FROM account_locations al
      JOIN refresh_tokens rt ON rt.id=al.session_id AND rt.user_id=al.user_id AND rt.revoked_at IS NULL AND rt.expires_at>clock_timestamp()
      JOIN services s ON s.id=$1 AND s.owner_id=al.user_id
      JOIN service_presence p ON p.service_id=s.id
      WHERE al.user_id=$2 AND s.is_active AND s.deleted_at IS NULL
        AND s.approval_status='APPROVED' AND (s.suspended_at IS NULL OR s.suspended_until<=clock_timestamp())
        AND p.status IN ('AVAILABLE','BUSY')`,
      [session.serviceId, actorId]);
    if (!position) return;
    return { lat: position.lat, lng: position.lng, accuracy: position.accuracy, reportedAt: new Date(position.reportedAt).getTime() };
  }

  async command(actorId: string, key: string, input: unknown) {
    let queued = false;
    const result = await this.run(async (m, now) => {
      const actor = await this.actor(m, actorId),
        c = validateCommand(input);
      const {location,...eventData}=c;
      const replayData=location===undefined?c:{...eventData,locationHash:createHash('sha256').update(canonical(location)).digest('hex')};
      return this.replay(m, actorId, key, replayData, async () => {
        let s: Session;
        let previous: Session | undefined;
        if (String(c.type).startsWith('create')) {
          const kind = c.type === 'createPreorder' ? 'PREORDER' : 'COLLECTION',
            service = c.serviceId
              ? await this.service(m, c.serviceId, kind)
              : undefined;
          if (c.linkedPreorderId) {
            const linked = await this.load(m, c.linkedPreorderId);
            if (linked.kind !== 'PREORDER' || linked.customerId !== actorId)
              throw new ForbiddenException('Phiếu đặt trước không thuộc bạn');
          }
          s = createSession(c, { actor, now, service, policies: await this.readPolicies(m) });
          await m.query(
            'INSERT INTO connection_workflows.sessions(id,kind,customer_id,service_id,provider_id,status,version,data,created_at,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$9)',
            [
              s.id,
              s.kind,
              s.customerId,
              s.serviceId,
              s.providerId,
              s.status,
              s.version,
              JSON.stringify(s),
              now,
            ],
          );
        } else {
          const current = await this.load(m, c.sessionId);
          previous = current;
          let service: Service | undefined;
          if (c.type === 'offer')
            service = await this.service(m, c.serviceId, current.kind);
          else if (c.type === 'selectOffer') {
            const o = current.offers.find((x) => x.id === c.offerId);
            if (!o) throw new ConflictException('Không tìm thấy đề nghị');
            service = await this.service(m, o.serviceId, current.kind);
          } else if (c.type === 'accept' && current.serviceId)
            service = await this.service(m, current.serviceId, current.kind);
          const sharedHandoffLocation = await this.sharedHandoffLocation(m, actorId, current, c);
          const [transitionClock]=await m.query('SELECT clock_timestamp() AS now');
          now=new Date(transitionClock.now).toISOString();
          s = transition(current, c, { actor, now, service, sharedHandoffLocation, policies: (c.type === 'delivered' || c.type === 'ready') ? await this.readPolicies(m) : undefined });
          await this.syncCollectionPresence(m,current,s,now);
          await m.query(
            'UPDATE connection_workflows.sessions SET service_id=$2,provider_id=$3,status=$4,version=$5,data=$6::jsonb,updated_at=$7 WHERE id=$1',
            [
              s.id,
              s.serviceId,
              s.providerId,
              s.status,
              s.version,
              JSON.stringify(s),
              now,
            ],
          );
        }
        await m.query(
          'INSERT INTO connection_workflows.events(session_id,version,actor_id,type,data,created_at) VALUES($1,$2,$3,$4,$5::jsonb,$6)',
          [s.id, s.version, actorId, String(c.type), JSON.stringify(eventData), now],
        );
        if (
          [
            'READY',
            'REJECTED',
            'CANCELLED',
            'COMPLETED',
            'DELIVERED',
            'NEEDS_RESOLUTION',
          ].includes(s.status)
        )
          await m.query(
            'DELETE FROM connection_workflows.positions WHERE session_id=$1',
            [s.id],
          );
        if (this.push) {
          const notices = pendingConnectionNotices(s);
          notices.push(...connectionUpdate(previous, s, String(c.type), actorId, now));
          queued = await this.push.enqueue(m, pendingConnectionNotices(previous), notices);
        }
        return project(s, actorId);
      });
    });
    if (queued) void this.push?.flush();
    const ids=(result.details as Record<string,unknown>|undefined)?.autoBusyServiceIds;
    if(Array.isArray(ids)&&['accept','selectOffer','endConnection','delivered','confirmReceived'].includes(String((input as any)?.type)))await this.online?.publishOperatingStatus?.(ids).catch(()=>undefined);
    return result;
  }
  async mine(actor: string) {
    return this.run(async (m) => {
      await this.actor(m, actor);
      const rows = await m.query(
        `SELECT data FROM connection_workflows.sessions WHERE customer_id=$1 OR provider_id=$1
   OR EXISTS(SELECT 1 FROM jsonb_array_elements(data->'offers') o WHERE o->>'providerId'=$1::text) ORDER BY updated_at DESC LIMIT 100`,
        [actor],
      );
      const chatIds=rows.map((r:any)=>r.data as Session).filter((s:Session)=>participant(s,actor)&&chatOpen(s)).map((s:Session)=>s.id);
      const counts=chatIds.length?await m.query(`SELECT session_id,count(*)::int AS incoming FROM connection_workflows.events WHERE session_id=ANY($1::uuid[]) AND type='message' AND actor_id<>$2 GROUP BY session_id`,[chatIds,actor]):[];
      const incoming=new Map(counts.map((r:any)=>[r.session_id,r.incoming]));
      const reports = await m.query(
        'SELECT data FROM connection_workflows.reports WHERE reporter_id=$1 OR subject_id=$1 ORDER BY created_at DESC LIMIT 100',
        [actor],
      );
      return {
        sessions: rows.map((r: any) => ({...project(r.data, actor),...(participant(r.data,actor)&&chatOpen(r.data)?{chat:{incomingCount:incoming.get(r.data.id)||0}}:{})})),
        reports: reports.map((r: any) => participantReport(r.data, actor)),
      };
    });
  }
  async detail(actorId: string, id: string) {
    return this.run(async (m) => {
      const actor = await this.actor(m, actorId),
        s = await this.load(m, id);
      if (
        !participant(s, actorId) &&
        !actor.admin &&
        !s.offers.some((o) => o.providerId === actorId) &&
        !(
          s.kind === 'COLLECTION' &&
          s.status === 'PENDING' &&
          !s.serviceId &&
          (await this.collectionProvider(m, actorId))
        )
      )
        throw new ForbiddenException('Bạn không tham gia phiên');
      if (!participant(s, actorId) && !actor.admin)
        return { session: project(s, actorId, false, s.kind==='COLLECTION'&&s.status==='PENDING'&&!s.serviceId&&await this.collectionProvider(m,actorId)), events: [] };
      const events = await m.query(
        `SELECT e.version,e.actor_id AS "actorId",
                COALESCE(NULLIF(TRIM(p.full_name),''),u.email) AS "actorName",
                e.type,e.data,e.created_at AS "createdAt"
         FROM connection_workflows.events e
         LEFT JOIN users u ON u.id=e.actor_id
         LEFT JOIN user_profiles p ON p.user_id=e.actor_id
         WHERE e.session_id=$1 ORDER BY e.version`,
        [id],
      );
      return {
        session: project(s, actorId, actor.admin),
        events:visibleConnectionEvents(s,actorId,actor.admin,events),
      };
    });
  }
  private async acceptingDeliveryProviders(
    m: EntityManager,
    actor: string,
  ): Promise<{ id: string; lat: number | null; lng: number | null }[]> {
    const busy = await this.collectionBusy(m, actor);
    if (busy) return [];
    const acceptingIds = await this.online?.acceptingIds(false);
    const rows = await m.query(
      `SELECT s.id,
              ST_Y(COALESCE(sp.live_location::geometry, s.base_location::geometry)) AS lat,
              ST_X(COALESCE(sp.live_location::geometry, s.base_location::geometry)) AS lng
       FROM services s
       JOIN service_types st ON st.id=s.service_type_id
       JOIN service_categories cat ON cat.id=st.category_id
       JOIN service_profiles p ON p.id=s.published_profile_id AND p.service_id=s.id AND p.status='APPROVED'
       JOIN service_type_modules stm ON stm.service_type_id=st.id AND stm.is_enabled
       JOIN config_modules cm ON cm.id=stm.config_module_id AND cm.code='delivery' AND cm.is_active
       JOIN service_module_configs mc ON mc.service_id=s.id AND mc.module_code=cm.code AND mc.is_enabled
       JOIN service_presence sp ON sp.service_id=s.id AND sp.status='AVAILABLE'
       WHERE s.owner_id=$1 AND s.deleted_at IS NULL AND s.is_active AND st.is_active AND cat.is_active
         AND (s.suspended_at IS NULL OR (s.suspended_until IS NOT NULL AND s.suspended_until<=clock_timestamp()))`,
      [actor],
    );
    return (rows || [])
      .filter((r: any) => !acceptingIds || acceptingIds.includes(r.id))
      .map((r: any) => ({
        id: String(r.id),
        lat: r.lat != null && Number.isFinite(Number(r.lat)) ? Number(r.lat) : null,
        lng: r.lng != null && Number.isFinite(Number(r.lng)) ? Number(r.lng) : null,
      }));
  }
  private async collectionProvider(
    m: EntityManager,
    actor: string,
  ): Promise<boolean> {
    const providers = await this.acceptingDeliveryProviders(m, actor);
    return providers.length > 0;
  }
  async discovery(actor: string, radarKmRaw?: string | number) {
    return this.run(async (m) => {
      await this.actor(m, actor);
      const providers = await this.acceptingDeliveryProviders(m, actor);
      if (!providers.length) return { sessions: [] };
      const parsedRadar = Number(radarKmRaw);
      const radiusKm = Number.isFinite(parsedRadar)
        ? Math.min(50, Math.max(0.1, parsedRadar))
        : 3;
      const rows = await m.query(
        "SELECT data FROM connection_workflows.sessions WHERE kind='COLLECTION' AND status='PENDING' AND service_id IS NULL AND customer_id<>$1 ORDER BY created_at DESC LIMIT 100",
        [actor],
      );
      const haversineKm = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
        const rad = (d: number) => (d * Math.PI) / 180;
        const dLat = rad(b.lat - a.lat);
        const dLng = rad(b.lng - a.lng);
        const x =
          Math.sin(dLat / 2) ** 2 +
          Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
        return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
      };
      const filtered = (rows || []).filter((r: any) => {
        const pickup = r.data?.details?.pickup as { lat?: number; lng?: number } | undefined;
        if (!pickup || !Number.isFinite(pickup.lat) || !Number.isFinite(pickup.lng)) {
          return false;
        }
        return providers.some((p) => {
          if (p.lat === null || p.lng === null) return false;
          return haversineKm({ lat: p.lat, lng: p.lng }, { lat: pickup.lat!, lng: pickup.lng! }) <= radiusKm;
        });
      });
      return { sessions: filtered.map((r: any) => project(r.data, actor, false, true)) };
    });
  }
  async positions(actorId: string, id: string) {
    return this.run(async (m) => {
      await this.actor(m, actorId);
      const s = await this.load(m, id);
      if (!participant(s, actorId))
        throw new ForbiddenException('Bạn không tham gia phiên');
      if (
        s.kind !== 'COLLECTION' ||
        !chatOpen(s)
      )
        return { positions: [] };
      const rows = await m.query(
        `SELECT actor_id AS "actorId",latitude AS lat,longitude AS lng,updated_at AS "updatedAt" FROM connection_workflows.positions WHERE session_id=$1 AND updated_at>clock_timestamp()-interval '30 seconds'`,
        [id],
      );
      return { positions: rows };
    });
  }
  async position(actorId: string, id: string, input: unknown, stop = false) {
    return this.run(async (m, now) => {
      await this.actor(m, actorId);
      const s = await this.load(m, id);
      if (s.providerId !== actorId || s.kind !== 'COLLECTION')
        throw new ForbiddenException(
          'Chỉ người nhận lấy–giao được chia sẻ vị trí của mình',
        );
      if (stop) {
        await m.query(
          'DELETE FROM connection_workflows.positions WHERE session_id=$1 AND actor_id=$2',
          [id, actorId],
        );
        return { sharing: false };
      }
      if (!chatOpen(s))
        throw new ConflictException('Phiên không còn chia sẻ vị trí');
      if (!input || typeof input !== 'object' || Array.isArray(input))
        throw new BadRequestException('Tọa độ không hợp lệ');
      const p = input as { lat: number; lng: number };
      if (
        Object.keys(p).some((k) => !['lat', 'lng'].includes(k)) ||
        !Number.isFinite(p.lat) ||
        !Number.isFinite(p.lng) ||
        Math.abs(p.lat) > 90 ||
        Math.abs(p.lng) > 180
      )
        throw new BadRequestException('Tọa độ không hợp lệ');
      await m.query(
        'INSERT INTO connection_workflows.positions(session_id,actor_id,latitude,longitude,updated_at) VALUES($1,$2,$3,$4,$5) ON CONFLICT(session_id,actor_id) DO UPDATE SET latitude=excluded.latitude,longitude=excluded.longitude,updated_at=excluded.updated_at',
        [id, actorId, p.lat, p.lng, now],
      );
      return { sharing: true, updatedAt: now };
    });
  }
  async report(actor: string, key: string, input: unknown) {
    let queued = false;
    const response = await this.run(async (m, now) => {
      await this.actor(m, actor);
      if (!input || typeof input !== 'object' || Array.isArray(input))
        throw new BadRequestException('Phản ánh không hợp lệ');
      const c = input as Record<string, unknown>;
      if (
        Object.keys(c).some(
          (k) =>
            !['sessionId', 'subjectId', 'statement', 'evidence', 'target', 'reason'].includes(k),
        )
      )
        throw new BadRequestException('Phản ánh có trường không được hỗ trợ');
      return this.replay(
        m,
        actor,
        key,
        { action: 'report', ...c },
        async () => {
          const s = await this.load(m, c.sessionId),
            subjectId = uuid(c.subjectId, 'Bên bị phản ánh');
          if (
            !participant(s, actor) ||
            !participant(s, subjectId) ||
            subjectId === actor
          )
            throw new ForbiddenException(
              'Chỉ phản ánh bên đối tác trong phiên',
            );
          const deliveryDispute = s.kind === 'COLLECTION' && s.status === 'DELIVERED' && actor === s.customerId;
          if (!deliveryDispute && !completedConnection(s))
            throw new ConflictException('Chỉ báo cáo sau khi kết nối hoàn tất');
          const customer = s.customerId === actor;
          let selection: ReturnType<typeof reportSelection> | undefined;
          if (c.target !== undefined) {
            const [category] = await m.query(
              'SELECT c.slug FROM services s JOIN service_types t ON t.id=s.service_type_id JOIN service_categories c ON c.id=t.category_id WHERE s.id=$1', [s.serviceId],
            );
            selection = reportSelection(category?.slug ?? null, customer, c.target, c.reason);
          }
          const statement = selection && selection.reason !== 'OTHER' && !c.statement
            ? selection.reasonLabel : text(c.statement, 'Nội dung phản ánh', 5000);
          if ((!selection || selection.reason === 'OTHER') && statement.length < 10)
            throw new BadRequestException('Nội dung cần ít nhất 10 ký tự');
          const evidence = c.evidence ?? [];
          if (!Array.isArray(evidence) || evidence.length > 10)
            throw new BadRequestException('Tối đa 10 nội dung chứng cứ');
          // The session row is already locked by load(); serialize one actor across
          // different sessions as well, so fresh command keys cannot bypass limits.
          await m.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [`connection-report:${actor}`]);
          const [existing] = await m.query(
            "SELECT id FROM connection_workflows.reports WHERE session_id=$1 AND reporter_id=$2 AND subject_id=$3 AND ($4 OR status<>'CLOSED') LIMIT 1",
            [s.id, actor, subjectId, !!selection],
          );
          if (existing) throw new ConflictException('Đã có báo cáo cho bên này trong phiên. Hãy theo dõi tiến trình xử lý hồ sơ hiện có.');
          const [rate] = await m.query(
            "SELECT count(*)::int AS total FROM connection_workflows.reports WHERE reporter_id=$1 AND created_at>=$2::timestamptz-interval '1 hour'",
            [actor, now],
          );
          if (Number(rate?.total || 0) >= 10)
            throw new HttpException('Bạn đã gửi nhiều báo cáo. Vui lòng thử lại sau.', 429);
          const hasMediaRefs = evidence.some((x) => typeof x === 'string' && x.startsWith('media:'));
          const report: Report = {
            id: randomUUID(),
            sessionId: s.id,
            reporterId: actor,
            subjectId,
            status: 'OPEN',
            version: 1,
            target: selection?.target ?? (customer ? 'SERVICE' : 'ACCOUNT'),
            ...selection,
            statement,
            evidence: selection || hasMediaRefs ? await verifyMedia(m, actor, evidence, "report") : evidence.map((x) => text(x, 'Chứng cứ', 2000)),
            createdAt: now,
            history: [],
          };
          await m.query(
            'INSERT INTO connection_workflows.reports(id,session_id,reporter_id,subject_id,status,version,data,created_at) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8)',
            [
              report.id,
              s.id,
              actor,
              subjectId,
              report.status,
              report.version,
              JSON.stringify(report),
              now,
            ],
          );
          if (this.push) {
            queued = await this.push.enqueue(
              m,
              [],
              reportFiledNotices(report, s.id, 'feedback_connection', now),
            );
          }
          return report;
        },
      );
    });
    if (queued) void this.push?.flush();
    return response;
  }
  async reports(actorId: string, admin = false, options: { page?: string; status?: string; search?: string; kind?: string; sessionId?: string } = {}) {
    return this.run(async (m) => {
      const actor = await this.actor(m, actorId);
      if (admin && !actor.admin)
        throw new ForbiddenException('Cần quyền quản trị');
      if (!admin) {
        const rows = await m.query(
          `SELECT r.data, COALESCE(profile.name, service.name) AS "serviceName"
           FROM connection_workflows.reports r
           LEFT JOIN connection_workflows.sessions session ON session.id=r.session_id
           LEFT JOIN services service ON service.id=session.service_id
           LEFT JOIN service_profiles profile ON profile.id=service.published_profile_id AND profile.service_id=service.id
           WHERE (r.reporter_id=$1 OR r.subject_id=$1) AND ($2::uuid IS NULL OR r.session_id=$2)
           ORDER BY r.created_at DESC,r.id DESC LIMIT 100`,
          [actorId, options.sessionId === undefined ? null : uuid(options.sessionId, 'Phiên')],
        );
        return {
          reports: rows.map((r: any) => ({
            ...participantReport(r.data, actorId),
            ...(r.serviceName ? { serviceName: r.serviceName } : {}),
          })),
        };
      }
      if ([options.page, options.status, options.search, options.kind].some(value => value !== undefined && typeof value !== 'string'))
        throw new BadRequestException('Bộ lọc báo cáo không hợp lệ');
      const page = options.page === undefined ? 1 : Number(options.page);
      const status = options.status || 'all';
      const search = (options.search || '').trim();
      const kind=options.kind||'';
      if(kind&&!['PREORDER','COLLECTION'].includes(kind))throw new BadRequestException('Hình thức kết nối không hợp lệ');
      if (!Number.isSafeInteger(page) || page < 1 || page > 1000000 ||
        !['all', 'pending', 'OPEN', 'RESPONDED', 'APPEALED', 'DECIDED', 'CLOSED'].includes(status) || search.length > 200)
        throw new BadRequestException('Bộ lọc báo cáo không hợp lệ');
      const params: unknown[] = [status, search, kind];
      const from = `FROM connection_workflows.reports r
        LEFT JOIN user_profiles reporter ON reporter.user_id=r.reporter_id
        LEFT JOIN user_profiles subject ON subject.user_id=r.subject_id
        LEFT JOIN connection_workflows.sessions session ON session.id=r.session_id
        LEFT JOIN services service ON service.id=session.service_id
        LEFT JOIN service_profiles profile ON profile.id=service.published_profile_id AND profile.service_id=service.id
        WHERE ($3='' OR session.kind=$3) AND ($1='all' OR ($1='pending' AND r.status IN ('OPEN','RESPONDED','APPEALED')) OR r.status=$1)
        AND ($2='' OR strpos(lower(concat_ws(' ',r.id::text,r.data->>'statement',reporter.full_name,subject.full_name,profile.name,service.name)),lower($2))>0)`;
      const [counts] = await m.query(`SELECT count(*)::int AS total ${from}`, params);
      const rows = await m.query(`SELECT r.data,
        reporter.full_name AS "reporterName", subject.full_name AS "subjectName",
        COALESCE(profile.name,service.name) AS "serviceName", session.kind AS "sessionKind",
        session.status AS "sessionStatus"
        ${from} ORDER BY r.created_at DESC,r.id DESC LIMIT 20 OFFSET $4`, [...params, (page - 1) * 20]);
      return {
        reports: rows.map(({ data, ...context }: any) => ({ ...data, ...context })),
        total: counts?.total || 0,
        page,
        limit: 20,
      };
    });
  }
  async reportCommand(
    actorId: string,
    key: string,
    id: string,
    input: unknown,
  ) {
    let queued = false;
    const response = await this.run(async (m, now) => {
      const actor = await this.actor(m, actorId);
      if (!input || typeof input !== 'object' || Array.isArray(input))
        throw new BadRequestException('Thao tác không hợp lệ');
      const c = input as Record<string, unknown>;
      const result = await this.replay(
        m,
        actorId,
        key,
        { action: 'reportAction', reportId: id, ...c },
        async () => {
          const [row] = await m.query(
            'SELECT data FROM connection_workflows.reports WHERE id=$1 FOR UPDATE',
            [uuid(id, 'Phản ánh')],
          );
          if (!row) throw new NotFoundException('Không tìm thấy phản ánh');
          const report = reportAction(row.data, c, { actor, now });
          await m.query(
            'UPDATE connection_workflows.reports SET status=$2,version=$3,data=$4::jsonb WHERE id=$1',
            [id, report.status, report.version, JSON.stringify(report)],
          );
          if (actor.admin && ['decide', 'reviewAppeal'].includes(String(c.type))) {
            await m.query(
              'INSERT INTO public.admin_audit_logs(admin_id,action,target_type,target_id,metadata) VALUES($1,$2,$3,$4,$5::jsonb)',
              [
                actorId,
                String(c.type) === 'decide' ? 'decide_connection_report' : 'review_connection_appeal',
                'connection_reports',
                id,
                JSON.stringify({
                  outcome: c.outcome,
                  sanction: c.sanction,
                  reason: c.statement,
                }),
              ],
            ).catch(() => {});
          }
          if (this.push) queued = await this.push.enqueue(m, [],
            reportDecisionNotices(report, report.sessionId, 'feedback_connection', String(c.type), actorId, now));
          return report;
        },
      );
      return actor.admin && ![result.reporterId, result.subjectId].includes(actorId) ? result : participantReport(result, actorId);
    });
    if (queued) void this.push?.flush();
    return response;
  }
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object')
    return (
      '{' +
      Object.keys(value)
        .sort()
        .map(
          (k) =>
            JSON.stringify(k) +
            ':' +
            canonical((value as Record<string, unknown>)[k]),
        )
        .join(',') +
      '}'
    );
  return JSON.stringify(value);
}
/** Eligible collection providers may preview endpoints; other nonparticipants see only coarse areas. Identity and competing offers stay private. */
export function project(
  s: Session,
  actor: string,
  admin = false,
  providerPreview = false,
): Record<string, unknown> {
  if (participant(s, actor) || admin)
    return {
      ...s,
      details:{...s.details,...(s.kind==='COLLECTION'&&s.details.workflow==='CONNECTION_ONLY'&&['DELIVERED','COMPLETED'].includes(s.status)?{providerBusy:false}:{})},
      offers:
        s.customerId === actor || admin
          ? s.offers
          : s.offers.filter((o) => o.providerId === actor),
    };
  const coarse = (p: unknown) => {
    const q = p as { lat: number; lng: number };
    if (!q || !Number.isFinite(q.lat) || !Number.isFinite(q.lng)) return null;
    return {
      lat: Math.round(q.lat * 100) / 100,
      lng: Math.round(q.lng * 100) / 100,
    };
  };
  return {
    id: s.id,
    kind: s.kind,
    status: s.status,
    version: s.version,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
    expiresAt: s.expiresAt,
    cancellationReason:s.cancellationReason,
    details: {
      workflow: s.details.workflow,
      summary: s.details.summary,
      ...(providerPreview?{pickup:coarse(s.details.pickup),dropoff:coarse(s.details.dropoff),estimate:s.details.estimate}:{}),
      pickupArea: coarse(s.details.pickup),
      dropoffArea: coarse(s.details.dropoff),
    },
    offers: s.offers.filter((o) => o.providerId === actor),
  };
}

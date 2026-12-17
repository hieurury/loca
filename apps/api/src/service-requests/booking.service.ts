import { Injectable, Inject, Optional, OnModuleInit, OnModuleDestroy, ForbiddenException, HttpException, BadRequestException, NotFoundException, ConflictException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {withinRequestRadar} from './request-discovery.js';
import { BookingStore } from './persistence/booking-store.js';
import { executeBooking, validBookingPolicy, DEFAULT_POLICY, type BookingPolicy, BookingError, type BookingCommand, type BookingState } from './domain/booking.js';
import { bookingUpdate, mobileNotice, pendingBookingAlerts } from './booking-alerts.js';
import { BookingPushService } from './booking-push.service.js';
import { BookingGateway } from './booking.gateway.js';

const commandFields: Record<string, string[]> = {
 create: ['type','serviceId','serviceTypeId','categoryId','pickup','destination','durationSeconds','requirement'], edit:['type','requestId','requirement','pickup','destination','durationSeconds'], offer: ['type','requestId','serviceId','radarKm'], accept:['type','requestId'], select:['type','offerId'], reject:['type','requestId','reason'], rejectOffer:['type','offerId'], withdrawOffer:['type','offerId'], cancel:['type','requestId','reason','expectedStatus'], progress:['type','requestId','progress','expectedStatus','point'], confirm:['type','requestId','point'], position:['type','requestId','point','source'], message:['type','requestId','text'], ready:['type','serviceId'],stopPosition:['type','requestId'],
};
@Injectable()
export class BookingService implements OnModuleInit, OnModuleDestroy {
 private expirationTimer?: ReturnType<typeof setInterval>;
 private expirationRunning = false;
 constructor(
   @Inject(BookingStore) private readonly store: BookingStore,
   @Optional() @Inject(BookingPushService) private readonly push?: BookingPushService,
   @Optional() @Inject(BookingGateway) private readonly gateway?: BookingGateway,
 ) {}
 onModuleInit() {
   this.expirationTimer = setInterval(() => {
     if (this.expirationRunning) return;
     this.expirationRunning = true;
     void this.sweepExpired().catch(() => undefined).finally(() => {
       this.expirationRunning = false;
     });
   }, 2000);
   this.expirationTimer.unref?.();
 }
 onModuleDestroy() {
   clearInterval(this.expirationTimer);
 }
 async sweepExpired(): Promise<boolean> {
   let changed = false;
   let queued = false;
   await this.store.transaction(async (s, now, _policy, m) => {
     const expiredRequests = Object.values(s.requests).filter(
       (r) =>
         r.status === 'EXPIRED' &&
         !(r as any).expiredNotifiedAt &&
         r.expiresAt <= now,
     );
     for (const r of expiredRequests) {
       (r as any).expiredNotifiedAt = now;
       changed = true;
       if (this.push) {
         const before = pendingBookingAlerts(
           { ...s, requests: { ...s.requests, [r.id]: { ...r, status: r.serviceId ? 'PENDING_ACCEPTANCE' : 'PENDING_OFFERS', expiresAt: now + 1000 } } },
           r.id,
           now,
         );
         const notices = [
           mobileNotice(r.customerId, r.id, 'booking', 'Yêu cầu đã hết hạn phản hồi', now),
         ];
         const q = await this.push.enqueue(m, before, notices);
         if (q) queued = true;
       }
     }
     const expiredOffers = Object.values(s.offers).filter(
       (o) => o.status === 'EXPIRED' && !(o as any).expiredNotifiedAt && o.expiresAt <= now,
     );
     for (const o of expiredOffers) {
       (o as any).expiredNotifiedAt = now;
       changed = true;
     }
   });
   if (queued) void this.push?.flush();
   if (changed) this.gateway?.changed();
   return changed;
 }
 private requestCategories(m:any){return m.query("SELECT id,name,slug FROM public.service_categories WHERE is_active AND slug<>'di-chuyen-van-tai' ORDER BY name,id");}
 private radius(value:unknown=3):number {
  const radius=Number(value);if(!Number.isFinite(radius)||radius<0.1||radius>50)throw new BadRequestException('Radar phải từ 0.1 đến 50 km');return radius;
 }
 private requestTypes(m:any){
  return m.query(`SELECT DISTINCT st.id,st.name,st.slug,c.id AS "categoryId",c.name AS "categoryName",c.slug AS "categorySlug"
    FROM service_types st JOIN service_categories c ON c.id=st.category_id AND c.is_active
    JOIN service_type_modules stm ON stm.service_type_id=st.id AND stm.is_enabled
    JOIN config_modules cm ON cm.id=stm.config_module_id AND cm.code=(CASE c.slug WHEN 'sua-chua-cuu-ho' THEN 'technical_assistance' ELSE 'ride_hailing' END) AND cm.is_active
    WHERE st.is_active ORDER BY c.name,st.name`);
 }
 async simulationPosition(admin:{id:string;sessionId:string},actor:string,point:{lat:number;lng:number}) {
  const snapshot=await this.snapshot(actor);
  for(const request of snapshot.requests.filter((r:any)=>r.status==='ACCEPTED')) {
    await this.command(actor,'admin-simulation-'+randomUUID(),{type:'position',requestId:request.id,point,source:'simulation'},admin);
  }
 }
 async clearSimulationPosition(admin:{id:string;sessionId:string},actor:string) {
  const snapshot=await this.snapshot(actor);
  for(const request of snapshot.requests.filter((r:any)=>r.status==='ACCEPTED'))await this.command(actor,'admin-simulation-reset-'+randomUUID(),{type:'stopPosition',requestId:request.id},admin);
 }
 async command(actor: string, key: string, input: unknown, simulationAdmin?: {id:string;sessionId:string}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new BadRequestException('Thao tác không hợp lệ');
  const cmd = { ...input } as Record<string, unknown>, fields = commandFields[String(cmd.type)];
  if (!fields || Object.keys(cmd).some(k => !fields.includes(k))) throw new BadRequestException('Thao tác hoặc dữ liệu không hợp lệ');
  for (const name of ['requestId','offerId','serviceId','serviceTypeId','categoryId']) if (cmd[name] !== undefined && (typeof cmd[name] !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cmd[name] as string))) throw new BadRequestException('Định danh không hợp lệ');
  if ((['edit','offer','accept','reject','cancel','confirm','progress','position','stopPosition','message'].includes(String(cmd.type)) && !cmd.requestId) || (['select','rejectOffer','withdrawOffer'].includes(String(cmd.type)) && !cmd.offerId) || (['offer','ready'].includes(String(cmd.type)) && !cmd.serviceId)) throw new BadRequestException('Thiếu định danh');
  if (cmd.type === 'position') {
   if (cmd.source !== undefined && !['gps','simulation'].includes(String(cmd.source))) throw new BadRequestException('Nguồn vị trí không hợp lệ');
   if (cmd.source !== 'gps' && ((!simulationAdmin && process.env.BOOKING_SIMULATION !== 'true')||process.env.NODE_ENV==='production')) throw new ForbiddenException('Giả lập vị trí chỉ được bật trong môi trường thử nghiệm');
  }
  try {
   let queued = false;
   const result = await this.store.transaction(async (s, now, policy, m) => {
    if(simulationAdmin){
      if(!['position','stopPosition'].includes(String(cmd.type))||(cmd.type==='position'&&cmd.source!=='simulation'))throw new ForbiddenException('Admin giả lập chỉ được phát vị trí qua nhánh này');
      const [admin]=await m.query(`SELECT u.id FROM public.users u JOIN public.refresh_tokens t ON t.user_id=u.id WHERE u.id=$1 AND u.role='ADMIN' AND u.status='ACTIVE' AND u.deleted_at IS NULL AND t.id=$2 AND t.revoked_at IS NULL AND t.expires_at>clock_timestamp()`,[simulationAdmin.id,simulationAdmin.sessionId]);
      if(!admin)throw new ForbiddenException('Phiên Admin không còn hiệu lực');
    }
    const [u] = await m.query("SELECT id FROM public.users WHERE id=$1 AND status='ACTIVE' AND deleted_at IS NULL", [actor]);
    if (!u) throw new ForbiddenException('Tài khoản không đủ điều kiện');
    if (['create','offer','accept','select'].includes(String(cmd.type)) && !s.commands[actor+':'+key]) {
     const priorRequest=cmd.requestId?s.requests[String(cmd.requestId)]:cmd.offerId?s.requests[s.offers[String(cmd.offerId)]?.requestId]:undefined;
     const direct=cmd.serviceId?s.services[String(cmd.serviceId)]:undefined;
     const cat=cmd.categoryId?(await this.requestCategories(m)).find((c:any)=>c.id===cmd.categoryId):undefined;
     const requestedType=cmd.serviceTypeId?(await this.requestTypes(m)).find((t:any)=>t.id===cmd.serviceTypeId):undefined;
     const assistance=priorRequest?.requestKind==='ASSISTANCE'||direct?.categorySlug==='sua-chua-cuu-ho'||cat?.slug==='sua-chua-cuu-ho'||requestedType?.categorySlug==='sua-chua-cuu-ho';
     const moduleCode=assistance?'technical_assistance':'ride_hailing';
     const [blocked] = await m.query("SELECT id FROM booking.restrictions WHERE user_id=$1 AND module_code=$2 AND action='booking' AND revoked_at IS NULL AND starts_at<=clock_timestamp() AND expires_at>clock_timestamp() LIMIT 1", [actor,moduleCode]);
     if(blocked) throw new ForbiddenException('Chức năng booking tạm hạn chế theo quyết định quản trị; tài khoản vẫn sử dụng được các chức năng khác.');
    }
    if(cmd.type==='progress' && !s.commands[actor+':'+key]){
      const r=s.requests[String(cmd.requestId)];
      if(r){
        const rows=await m.query(`SELECT c.slug FROM public.service_categories c LEFT JOIN public.service_types t ON t.category_id=c.id WHERE c.id=$1 OR t.id=$2`,[r.categoryId || null,r.serviceTypeId || null]);
        const slug=rows[0]?.slug;
        const expected=slug==='an-uong'?'READY':['di-chuyen','van-tai','di-chuyen-van-tai','sua-chua-cuu-ho'].includes(slug)?'ARRIVED':null;
        if(!expected || cmd.progress!==expected)throw new BadRequestException('Tiến độ không phù hợp danh mục');
      }
    }
    // The server derives semantics from authoritative taxonomy, never client flags.
    if(cmd.type==='create'){
      const service=cmd.serviceId?s.services[String(cmd.serviceId)]:undefined;
      const category=cmd.categoryId?(await this.requestCategories(m)).find((c:any)=>c.id===cmd.categoryId):undefined;
      const type=!service&&!category?(await this.requestTypes(m)).find((t:any)=>t.id===cmd.serviceTypeId):undefined;
      if((service?.categorySlug ?? category?.slug ?? type?.categorySlug)==='sua-chua-cuu-ho'){
        (cmd as any).requestKind='ASSISTANCE';
      }
    }
    if(cmd.type==='create'&&!cmd.serviceId){
     const types=await this.requestTypes(m);
     if(cmd.categoryId){const categories=await this.requestCategories(m);if(!categories.some((c:any)=>c.id===cmd.categoryId))throw new BadRequestException('Danh mục không còn hoạt động');}
     else if(!types.some((t:any)=>t.id===cmd.serviceTypeId))throw new BadRequestException('Loại dịch vụ không hỗ trợ yêu cầu công khai');
     if(typeof cmd.requirement!=='string'||!cmd.requirement.trim()||cmd.requirement.length>1000)throw new BadRequestException('Cần nội dung yêu cầu tối đa 1000 ký tự');
     if(![300,600,900].includes(Number(cmd.durationSeconds)))throw new BadRequestException('Chọn thời hạn 5, 10 hoặc 15 phút');
    }
    if(cmd.type==='edit' && !s.commands[actor+':'+key]){
      const request=s.requests[String(cmd.requestId)];const types=await this.requestTypes(m);
      if(!request || (request.categoryId ? !(await this.requestCategories(m)).some((c:any)=>c.id===request.categoryId) : !types.some((t:any)=>t.id===request.serviceTypeId)))throw new BadRequestException('Loại dịch vụ không còn hỗ trợ yêu cầu');
    }
    if(cmd.type==='offer' && !s.commands[actor+':'+key]){
     const request=s.requests[String(cmd.requestId)],service=s.services[String(cmd.serviceId)];
     if(!request||!service||service.ownerId!==actor||!withinRequestRadar(request,service,this.radius(cmd.radarKm ?? 50)))throw new ForbiddenException('Yêu cầu ngoài radar hoặc dịch vụ không đủ điều kiện');
    }
    const command = cmd as BookingCommand;
    if (!this.push || s.commands[actor+':'+key] ||
        !['create','edit','offer','accept','select','reject','rejectOffer','withdrawOffer','cancel','progress','confirm'].includes(command.type)) {
      return executeBooking(s, actor, key, command, now, policy);
    }
    const requestId = 'requestId' in command ? command.requestId
      : 'offerId' in command ? s.offers[command.offerId]?.requestId : undefined;
    const before = requestId ? pendingBookingAlerts(s, requestId, now) : [];
    const requestBefore = requestId ? structuredClone(s.requests[requestId]) : undefined;
    const bookingBefore = requestId ? structuredClone(s.bookings[requestId]) : undefined;
    const response = executeBooking(s, actor, key, command, now, policy);
    const affected = requestId ?? (command.type === 'create' ? (response as { id: string }).id : undefined);
    if (affected) {
      const after = pendingBookingAlerts(s, affected, now);
      after.push(...bookingUpdate(requestBefore, bookingBefore, s, affected, actor, now));
      queued = await this.push.enqueue(m, before, after);
    }
    return response;
   },actor+':'+key);
   if (queued) void this.push?.flush();
   return result;
  } catch (e) {
   if (e instanceof BookingError) throw new HttpException({ message: e.message, code: e.code }, { FORBIDDEN:403, NOT_FOUND:404, INVALID:400, CONFLICT:409, EXPIRED:409 }[e.code]);
   throw e;
  }
 }
 async snapshot(actor: string, radarKm:unknown=3) {
  const radius=this.radius(radarKm);
  return this.store.transaction(async(s, now, policy,m) => {
   await this.requireActive(actor,m);
   const ownServices = Object.values(s.services).filter(x => x.ownerId === actor);
   const ownServiceIds = new Set(ownServices.map(x => x.id));
   const hasOwnOffer = (r: any) => Object.values(s.offers).some(o => o.requestId === r.id && ownServiceIds.has(o.serviceId));
   const participant = (r: any) => r.customerId === actor || (r.serviceId && s.services[r.serviceId]?.ownerId === actor);
   const requests = Object.values(s.requests).filter(r => participant(r) || hasOwnOffer(r) || (r.status==='PENDING_OFFERS' && now<r.expiresAt && ownServices.some(x=>withinRequestRadar(r,x,radius))));
   const ids = new Set(requests.map(r=>r.id));
   return {
    serviceTypes:await this.requestTypes(m),
    requestCategories:await this.requestCategories(m),
    serverTime:now, policy, simulationEnabled:process.env.BOOKING_SIMULATION==='true'&&process.env.NODE_ENV!=='production',
    services:Object.values(s.services).map(x=>({id:x.id,name:x.name,serviceTypeId:x.serviceTypeId,categoryId:x.categoryId,categorySlug:x.categorySlug,enabledModules:x.enabledModules ?? [],operatingStatus:x.operatingStatus,mine:x.ownerId===actor,requestKind:x.categorySlug==='sua-chua-cuu-ho'?'ASSISTANCE':'RIDE',bookingEnabled:x.eligible&&x.enabled,publicRequestAvailable:x.eligible&&x.publicEnabled&&x.available&&(x.categorySlug==='an-uong'||x.occupied.length<x.limit),available:x.eligible&&x.enabled&&x.available&&x.operatingStatus!=='BUSY'&&(x.categorySlug==='an-uong'||x.occupied.length<x.limit),capacity:x.limit,remaining:Math.max(0,x.limit-x.occupied.length),point:x.point??null})),
    requests:requests.map(r=> participant(r) ? r : { ...r, customerId:undefined, eligibleServiceIds:ownServices.filter(x=>withinRequestRadar(r,x,radius)).map(x=>x.id) }),
    offers:Object.values(s.offers).filter(o=>ids.has(o.requestId) && (s.requests[o.requestId].customerId===actor || s.services[o.serviceId]?.ownerId===actor)),
    bookings:Object.values(s.bookings).filter(b=>participant(s.requests[b.requestId])),
    cancellations:Object.values(s.cancellations).filter(c=>s.requests[c.requestId] && participant(s.requests[c.requestId])).map(c=>({
      ...c,
      reason:c.reason?.trim() || (c.afterMatching?'Đã hủy sau khi kết nối':'Khách hàng chủ động hủy yêu cầu (không còn nhu cầu)'),
    })),
    positions:Object.fromEntries(Object.entries(s.positions).filter(([id])=>s.requests[id]?.status==='ACCEPTED' && participant(s.requests[id])).map(([id,positions])=>[id,Object.fromEntries(Object.entries(positions).filter(([,pos])=>now-pos.at<=30000))])),
   };
  });
 }
 async assess(actor:string, key:string, input:{requestId:string;responsibleId:string;qualified:boolean;applyRestriction:boolean;reason:string}) {
  if(!/^[a-zA-Z0-9_-]{8,100}$/.test(key) || !input || typeof input.qualified!=='boolean' || typeof input.applyRestriction!=='boolean' || !input.reason?.trim() || input.reason.length>1000) throw new BadRequestException('Quyết định không hợp lệ');
  return this.store.transaction(async(s,now,policy,m)=>{
   const [admin]=await m.query("SELECT id FROM users WHERE id=$1 AND role='ADMIN' AND status='ACTIVE' AND deleted_at IS NULL",[actor]);
   if(!admin)throw new ForbiddenException('Cần quyền quản trị');
   const identity=actor+':admin:'+key,payload=JSON.stringify(input),previous=s.commands[identity];
   if(previous){if(previous.payload!==payload)throw new BadRequestException('Mã thao tác đã dùng');return previous.result;}
   const c=s.cancellations[input.requestId], r=s.requests[input.requestId];
   if(!c||!r||!c.afterMatching)throw new BadRequestException('Chỉ xem xét vi phạm hủy sau ghép nối');
   if(actor===r.customerId || (r.serviceId && s.services[r.serviceId]?.ownerId===actor))throw new ForbiddenException('Bạn là bên liên quan trong phiên này, cần quản trị viên khác xét duyệt');
   if(input.responsibleId!==r.customerId && (!r.serviceId||s.services[r.serviceId]?.ownerId!==input.responsibleId))throw new BadRequestException('Người chịu trách nhiệm phải thuộc phiên');
   await m.query(`INSERT INTO booking.violations(request_id,responsible_id,qualified,reviewer_id,reason,reviewed_at) VALUES($1,$2,$3,$4,$5,to_timestamp($6/1000.0))
    ON CONFLICT(request_id,responsible_id) DO UPDATE SET qualified=excluded.qualified,reviewer_id=excluded.reviewer_id,reason=excluded.reason,reviewed_at=excluded.reviewed_at`,[r.id,input.responsibleId,input.qualified,actor,input.reason,now]);
   const [{count}]=await m.query(`SELECT count(*)::int AS count FROM booking.violations v JOIN booking.cancellations c ON c.request_id=v.request_id JOIN booking.requests request ON request.id=v.request_id
    WHERE COALESCE(request.data->>'requestKind','RIDE')=$4 AND v.responsible_id=$1 AND v.qualified AND (c.data->>'at')::float8>$2 AND (c.data->>'at')::float8<=$3`,[input.responsibleId,now-policy.violationWindowDays*86400000,now,r.requestKind ?? 'RIDE']);
   let restrictionId:string|null=null;
   if(input.applyRestriction){
    if(!input.qualified||count<policy.violationThreshold)throw new BadRequestException('Chưa đủ vi phạm xác nhận theo chính sách hiện hành');
    const id=randomUUID();const rows=await m.query(`INSERT INTO booking.restrictions(id,user_id,module_code,action,source_request_id,starts_at,expires_at,approved_by,reason)
      VALUES($1,$2,$8,'booking',$3,to_timestamp($4/1000.0),to_timestamp(($4+$7)/1000.0),$5,$6)
      ON CONFLICT(user_id,source_request_id) DO NOTHING RETURNING id`,[id,input.responsibleId,r.id,now,actor,input.reason,policy.restrictionMinutes*60000,r.requestKind==='ASSISTANCE'?'technical_assistance':'ride_hailing']);
    restrictionId=rows[0]?.id??(await m.query('SELECT id FROM booking.restrictions WHERE user_id=$1 AND source_request_id=$2',[input.responsibleId,r.id]))[0].id;
   }
   await m.query("INSERT INTO booking.audit(id,actor_id,action,subject_id,data) VALUES($1,$2,'assessment',$3,$4)",[randomUUID(),actor,r.id,JSON.stringify({...input,count,restrictionId})]);
   const result={count,restrictionId};s.commands[identity]={payload,result};return result;
  },actor+':admin:'+key);
 }
 async revoke(actor:string,id:string,reason:string) {
  if(!reason?.trim()||reason.length>1000)throw new BadRequestException('Cần lý do gỡ');
  return this.store.transaction(async(s,now,p,m)=>{
   const [admin]=await m.query("SELECT id FROM users WHERE id=$1 AND role='ADMIN' AND status='ACTIVE' AND deleted_at IS NULL",[actor]);
   if(!admin)throw new ForbiddenException('Cần quyền quản trị');
   const [target]=await m.query('SELECT id, user_id FROM booking.restrictions WHERE id=$1',[id]);
   if(!target)throw new NotFoundException('Không có hạn chế');
   if(target.user_id===actor)throw new ForbiddenException('Không thể tự gỡ hạn chế cho chính mình');
   const changed=await m.query('UPDATE booking.restrictions SET revoked_at=clock_timestamp(),revoked_by=$2,revocation_reason=$3 WHERE id=$1 AND revoked_at IS NULL RETURNING id',[id,actor,reason]);
   if(!changed.length){return {revoked:true};}
   await m.query("INSERT INTO booking.audit(id,actor_id,action,subject_id,data) VALUES($1,$2,'revocation',$3,$4)",[randomUUID(),actor,id,JSON.stringify({reason})]);
   return {revoked:true};
  });
 }
 private async requireActive(actor:string,m:any){
  const [u]=await m.query("SELECT id FROM users WHERE id=$1 AND status='ACTIVE' AND deleted_at IS NULL",[actor]);
  if(!u)throw new ForbiddenException('Tài khoản không đủ điều kiện');
 }
 async configurePolicy(actor:string,input:BookingPolicy){
  if(!input||Object.keys(input).length!==Object.keys(DEFAULT_POLICY).length||Object.keys(input).some(k=>!(k in DEFAULT_POLICY))||!validBookingPolicy(input))throw new BadRequestException('Chính sách không hợp lệ');
  return this.store.transaction(async(s,now,policy,m)=>{
   const [admin]=await m.query("SELECT id FROM users WHERE id=$1 AND role='ADMIN' AND status='ACTIVE' AND deleted_at IS NULL",[actor]);
   if(!admin)throw new ForbiddenException('Cần quyền quản trị');
   await m.query("UPDATE booking.policy SET data=data || $1::jsonb WHERE module_code='ride_hailing'",[JSON.stringify(input)]);
   await m.query("INSERT INTO booking.audit(id,actor_id,action,subject_id,data) VALUES($1,$2,'policy','ride_hailing',$3)",[randomUUID(),actor,JSON.stringify({before:policy,after:input})]);
   return {policy:input};
  });
 }
 async configuration(actor:string) {
  return this.store.transaction(async(s,now,policy,m)=>{
   const [user]=await m.query("SELECT role FROM users WHERE id=$1 AND status='ACTIVE' AND deleted_at IS NULL",[actor]);
   if(!user)throw new ForbiddenException('Tài khoản không đủ điều kiện');
   const services=await m.query(`SELECT s.id,s.name,cm.code AS "moduleCode",s.approval_status AS "approvalStatus",s.owner_id AS "ownerId",COALESCE((pub.connection_details->>'rideCapacity')::int,c.capacity_limit,1) AS capacity,coalesce(sm.is_enabled,false) AS enabled,
    coalesce(sm.config_data->'occupied',c.occupied,'[]'::jsonb) AS occupied FROM services s
    JOIN service_type_modules stm ON stm.service_type_id=s.service_type_id AND stm.is_enabled
    JOIN config_modules cm ON cm.id=stm.config_module_id AND cm.code=(CASE (SELECT cat.slug FROM service_types type JOIN service_categories cat ON cat.id=type.category_id WHERE type.id=s.service_type_id) WHEN 'sua-chua-cuu-ho' THEN 'technical_assistance' ELSE 'ride_hailing' END) AND cm.is_active
    LEFT JOIN booking.capacity c ON c.service_id=s.id
    LEFT JOIN service_profiles pub ON pub.id=s.published_profile_id AND pub.service_id=s.id AND pub.status='APPROVED'
    LEFT JOIN service_module_configs sm ON sm.service_id=s.id AND sm.module_code=cm.code
    WHERE s.deleted_at IS NULL AND (s.owner_id=$1 OR $2) ORDER BY s.name`,[actor,user.role==='ADMIN']);
   return {services:services.map((service:any)=>({...service,
     occupied:(Array.isArray(service.occupied)?service.occupied:[]).filter((id:string)=>!s.requests[id]||s.requests[id].status==='ACCEPTED'),
     pendingRequests:Object.values(s.requests).filter(r=>r.serviceId===service.id&&r.status==='PENDING_ACCEPTANCE').length,
     pendingOffers:Object.values(s.offers).filter(o=>o.serviceId===service.id&&o.status==='PENDING').length,
     activeBookings:Object.values(s.requests).filter(r=>r.serviceId===service.id&&r.status==='ACCEPTED').length,
    })),policy,admin:user.role==='ADMIN',
    cancellations:user.role==='ADMIN'?Object.values(s.cancellations).map(c=>{const req=s.requests[c.requestId];const svc=s.services[req?.serviceId??''];return {...c,customerId:req.customerId,providerId:svc?.ownerId,pickup:req.pickup??null,destination:req.destination??null,servicePoint:svc?.point??null,progress:req.progress??null}}):[],
    assessments:user.role==='ADMIN'?await m.query('SELECT * FROM booking.violations ORDER BY reviewed_at DESC'):[],
    audit:user.role==='ADMIN'?await m.query(`SELECT a.actor_id,COALESCE(NULLIF(TRIM(p.full_name),''),u.email) AS actor_name,a.action,a.subject_id,a.data,a.created_at FROM booking.audit a LEFT JOIN public.user_profiles p ON p.user_id=a.actor_id LEFT JOIN public.users u ON u.id=a.actor_id ORDER BY a.created_at DESC LIMIT 100`):[],
    restrictions:user.role==='ADMIN'?await m.query('SELECT * FROM booking.restrictions ORDER BY starts_at DESC'):[]};
  });
 }
 async configure(actor: string, id: string, input: {capacity: number; enabled: boolean}) {
  this.validateCapacity(input.capacity);
  return this.store.transaction(async (state, now, _policy, m) => {
   const row = await this.configurationActor(m, actor, id);
   if (row.owner_id !== actor) throw new ForbiddenException('Chỉ chủ dịch vụ được bật tiếp nhận yêu cầu');
   if (row.approval_status !== 'APPROVED') throw new ForbiddenException('Dịch vụ chưa được duyệt');
   const [current] = await m.query(`SELECT COALESCE((pub.connection_details->>'rideCapacity')::int,c.capacity_limit,1) AS capacity_limit
     FROM services s LEFT JOIN booking.capacity c ON c.service_id=s.id
     LEFT JOIN service_profiles pub ON pub.id=s.published_profile_id AND pub.service_id=s.id AND pub.status='APPROVED'
     WHERE s.id=$1`, [id]);
   if (input.capacity !== current?.capacity_limit)
    throw new ConflictException('Sức chứa trong hồ sơ chưa được duyệt hoặc đã thay đổi. Hãy tải lại.');
   if (!input.enabled && (
     Object.values(state.requests).some(r=>r.serviceId===id && r.status==='PENDING_ACCEPTANCE' && r.expiresAt>now) ||
     Object.values(state.offers).some(o=>o.serviceId===id && o.status==='PENDING' && o.expiresAt>now && state.requests[o.requestId]?.status==='PENDING_OFFERS' && state.requests[o.requestId]!.expiresAt>now)
   )) throw new ConflictException('Hãy phản hồi yêu cầu hoặc rút đề nghị đang chờ trước khi tắt tiếp nhận.');
   const moduleCode = row.module_code ?? 'ride_hailing';
   if (input.enabled && moduleCode === 'ride_hailing') {
    await m.query(`INSERT INTO booking.capacity(service_id,module_code,capacity_limit)
      VALUES($1,'ride_hailing',$2) ON CONFLICT(service_id) DO NOTHING`, [id, input.capacity]);
   }
   await m.query(`INSERT INTO service_module_configs(service_id,module_code,is_enabled)
     VALUES($1,$3,$2) ON CONFLICT(service_id,module_code)
     DO UPDATE SET is_enabled=EXCLUDED.is_enabled,updated_at=clock_timestamp()`, [id, input.enabled, moduleCode]);
   return { configured: true };
  });
 }

 private validateCapacity(capacity: number) {
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 100)
   throw new BadRequestException('Sức chứa phải là số nguyên từ 1 đến 100');
 }

 private async configurationActor(m: import('typeorm').EntityManager, actor: string, id: string) {
  const [row] = await m.query(`SELECT s.owner_id,s.approval_status,u.role,cm.code AS module_code FROM services s
   JOIN service_types t ON t.id=s.service_type_id AND t.is_active
   JOIN service_categories cat ON cat.id=t.category_id AND cat.is_active
   JOIN service_type_modules stm ON stm.service_type_id=t.id AND stm.is_enabled
   JOIN config_modules cm ON cm.id=stm.config_module_id AND cm.code=(CASE cat.slug WHEN 'sua-chua-cuu-ho' THEN 'technical_assistance' ELSE 'ride_hailing' END) AND cm.is_active
   CROSS JOIN users u WHERE s.id=$1 AND s.deleted_at IS NULL AND u.id=$2
     AND u.status='ACTIVE' AND u.deleted_at IS NULL FOR UPDATE OF s`, [id, actor]);
  if (!row) throw new ForbiddenException('Dịch vụ chưa được cấp quyền tiếp nhận hoặc tài khoản không hợp lệ');
  return row;
 }
 async positions(actor: string, id: string) {
  return this.store.transaction(async(s,now,p,m)=>{
   await this.requireActive(actor,m);
   const r=s.requests[id];
   if (!r || r.status!=='ACCEPTED' || (r.customerId!==actor && (!r.serviceId || s.services[r.serviceId]?.ownerId!==actor))) throw new ForbiddenException('Không có quyền xem vị trí phiên');
   return Object.fromEntries(Object.entries(s.positions[id]??{}).filter(([,pos])=>now-pos.at<=30000));
  });
 }

 async adminHistory(
  actor: string,
  query: { source?: string; status?: string; search?: string; page?: number; pageSize?: number } = {},
 ) {
  return this.store.transaction(async (s, _now, _policy, m) => {
   const [admin] = await m.query(
    "SELECT id FROM users WHERE id=$1 AND role='ADMIN' AND status='ACTIVE' AND deleted_at IS NULL",
    [actor],
   );
   if (!admin) throw new ForbiddenException('Cần quyền quản trị');

   const userRows: Array<{ id: string; full_name: string | null; email: string | null }> = await m.query(
    `SELECT u.id, p.full_name, u.email FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id`,
   );
   const userNames = new Map<string, string>(
    userRows.map((u) => [u.id, u.full_name?.trim() || u.email?.trim() || u.id.slice(0, 8)]),
   );

   const serviceRows: Array<{ id: string; name: string; owner_id: string; category_name: string | null; category_slug: string | null }> = await m.query(
    `SELECT s.id, COALESCE(pub.name, s.name) AS name, s.owner_id, c.name AS category_name, c.slug AS category_slug
     FROM services s
     LEFT JOIN service_profiles pub ON pub.id = s.published_profile_id
     LEFT JOIN service_types st ON st.id = s.service_type_id
     LEFT JOIN service_categories c ON c.id = st.category_id`,
   );
   const serviceMap = new Map(serviceRows.map((r) => [r.id, r]));

   const categoryRows: Array<{ id: string; name: string; slug: string }> = await m.query(
    `SELECT id, name, slug FROM service_categories`,
   );
   const categoryMap = new Map(categoryRows.map((c) => [c.id, c]));

   type HistorySummary = {
    source: 'request' | 'session';
    id: string;
    kind: string;
    kindLabel: string;
    status: string;
    customerId: string;
    customerName: string;
    providerId: string | null;
    providerName: string | null;
    serviceId: string | null;
    serviceName: string | null;
    summary: string;
    messageCount: number;
    createdAt: string;
    updatedAt: string;
   };

   const items: HistorySummary[] = [];

   for (const r of Object.values(s.requests)) {
    const svc = r.serviceId ? serviceMap.get(r.serviceId) : undefined;
    const b = s.bookings[r.id];
    const c = s.cancellations[r.id];
    const cat = r.categoryId ? categoryMap.get(r.categoryId) : undefined;
    const kind =
     r.requestKind === 'ASSISTANCE' || svc?.category_slug === 'sua-chua-cuu-ho' || cat?.slug === 'sua-chua-cuu-ho'
      ? 'ASSISTANCE'
      : 'RIDE';
    const kindLabel =
     kind === 'ASSISTANCE'
      ? 'Sửa chữa & Cứu hộ'
      : cat?.name || svc?.category_name || 'Di chuyển / Yêu cầu dịch vụ';
    const updatedMs = Math.max(
     r.createdAt || 0,
     b?.acceptedAt || 0,
     r.progressAt || 0,
     b?.customerConfirmedAt || 0,
     b?.providerConfirmedAt || 0,
     b?.completedAt || 0,
     r.cancelledAt || 0,
     r.rejectedAt || 0,
     c?.at || 0,
     ...(b?.messages ?? []).map((msg) => msg.at || 0),
    );
    items.push({
     source: 'request',
     id: r.id,
     kind,
     kindLabel,
     status: r.status,
     customerId: r.customerId,
     customerName: userNames.get(r.customerId) ?? r.customerId.slice(0, 8),
     providerId: svc?.owner_id ?? null,
     providerName: svc?.owner_id ? (userNames.get(svc.owner_id) ?? svc.owner_id.slice(0, 8)) : null,
     serviceId: r.serviceId,
     serviceName: svc?.name ?? null,
     summary: r.requirement?.trim() || (kind === 'ASSISTANCE' ? 'Yêu cầu hỗ trợ trực tiếp' : 'Kết nối dịch vụ'),
     messageCount: Array.isArray(b?.messages) ? b.messages.length : 0,
     createdAt: new Date(r.createdAt).toISOString(),
     updatedAt: new Date(updatedMs || r.createdAt).toISOString(),
    });
   }

   const [hasSessions] = await m.query("SELECT to_regclass('connection_workflows.sessions') IS NOT NULL AS ready");
   if (hasSessions?.ready) {
    const sessionRows: Array<{
     id: string;
     kind: string;
     customer_id: string;
     provider_id: string | null;
     service_id: string | null;
     status: string;
     data: any;
     created_at: string;
     updated_at: string;
     message_count: number;
    }> = await m.query(
     `SELECT s.id, s.kind, s.customer_id, s.provider_id, s.service_id, s.status, s.data, s.created_at, s.updated_at,
       COALESCE(ev.message_count, 0)::int AS message_count
      FROM connection_workflows.sessions s
      LEFT JOIN (
       SELECT session_id, COUNT(*)::int AS message_count
       FROM connection_workflows.events
       WHERE type = 'message'
       GROUP BY session_id
      ) ev ON ev.session_id = s.id
      ORDER BY s.updated_at DESC
      LIMIT 300`,
    );
    for (const row of sessionRows) {
     const svc = row.service_id ? serviceMap.get(row.service_id) : undefined;
     const workflow = row.data?.details?.workflow;
     const kind = row.kind === 'PREORDER' ? 'PREORDER' : workflow === 'CONNECTION_ONLY' ? 'CONNECTION_ONLY' : 'COLLECTION';
     const kindLabel =
      kind === 'PREORDER'
       ? 'Đặt món trước'
       : kind === 'CONNECTION_ONLY'
         ? 'Kết nối trực tiếp'
         : 'Giao nhận / Vận tải';
     const summary =
      row.data?.details?.itemSummary ||
      row.data?.details?.note ||
      row.data?.details?.items?.map((i: any) => `${i.name} x${i.quantity}`).join(', ') ||
      kindLabel;
     items.push({
      source: 'session',
      id: row.id,
      kind,
      kindLabel,
      status: row.status,
      customerId: row.customer_id,
      customerName: userNames.get(row.customer_id) ?? row.customer_id.slice(0, 8),
      providerId: row.provider_id,
      providerName: row.provider_id ? (userNames.get(row.provider_id) ?? row.provider_id.slice(0, 8)) : null,
      serviceId: row.service_id,
      serviceName: svc?.name ?? null,
      summary: String(summary).slice(0, 160),
      messageCount: Number(row.message_count) || 0,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
     });
    }
   }

   const sourceFilter = (query.source || '').trim().toLowerCase();
   const statusFilter = (query.status || '').trim().toUpperCase();
   const searchFilter = (query.search || '').trim().toLowerCase();

   const filtered = items
    .filter((item) => {
     if (sourceFilter && sourceFilter !== 'all') {
      if (sourceFilter === 'request' && item.source !== 'request') return false;
      if (sourceFilter === 'session' && item.source !== 'session') return false;
      if (['preorder', 'collection', 'connection_only', 'ride', 'assistance'].includes(sourceFilter) && item.kind.toLowerCase() !== sourceFilter) return false;
     }
     if (statusFilter && statusFilter !== 'ALL') {
      if (statusFilter === 'ACTIVE' && !['ACCEPTED', 'PICKED_UP', 'PENDING', 'PENDING_ACCEPTANCE', 'PENDING_OFFERS', 'READY', 'DELIVERED'].includes(item.status)) return false;
      else if (statusFilter === 'DONE' && !['COMPLETED', 'READY', 'DELIVERED'].includes(item.status)) return false;
      else if (statusFilter === 'CANCELLED' && !['CANCELLED', 'REJECTED', 'EXPIRED'].includes(item.status)) return false;
      else if (!['ACTIVE', 'DONE', 'CANCELLED'].includes(statusFilter) && item.status !== statusFilter) return false;
     }
     if (searchFilter) {
      const hay = `${item.id} ${item.customerName} ${item.providerName ?? ''} ${item.serviceName ?? ''} ${item.summary} ${item.kindLabel}`.toLowerCase();
      if (!hay.includes(searchFilter)) return false;
     }
     return true;
    })
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

   const pageSize = Math.max(1, Math.min(100, Number(query.pageSize) || 20));
   const page = Math.max(1, Number(query.page) || 1);
   const start = (page - 1) * pageSize;

   return {
    total: filtered.length,
    page,
    pageSize,
    items: filtered.slice(start, start + pageSize),
   };
  });
 }

 async adminHistoryDetail(actor: string, source: 'request' | 'session', id: string) {
  if (!['request', 'session'].includes(source)) throw new BadRequestException('Nguồn kết nối không hợp lệ');
  return this.store.transaction(async (s, _now, _policy, m) => {
   const [admin] = await m.query(
    "SELECT id FROM users WHERE id=$1 AND role='ADMIN' AND status='ACTIVE' AND deleted_at IS NULL",
    [actor],
   );
   if (!admin) throw new ForbiddenException('Cần quyền quản trị');

   const userRows: Array<{ id: string; full_name: string | null; email: string | null }> = await m.query(
    `SELECT u.id, p.full_name, u.email FROM users u LEFT JOIN user_profiles p ON p.user_id = u.id`,
   );
   const userNames = new Map<string, string>(
    userRows.map((u) => [u.id, u.full_name?.trim() || u.email?.trim() || u.id.slice(0, 8)]),
   );

   const serviceRows: Array<{ id: string; name: string; owner_id: string; category_name: string | null; category_slug: string | null }> = await m.query(
    `SELECT s.id, COALESCE(pub.name, s.name) AS name, s.owner_id, c.name AS category_name, c.slug AS category_slug
     FROM services s
     LEFT JOIN service_profiles pub ON pub.id = s.published_profile_id
     LEFT JOIN service_types st ON st.id = s.service_type_id
     LEFT JOIN service_categories c ON c.id = st.category_id`,
   );
   const serviceMap = new Map(serviceRows.map((r) => [r.id, r]));

   const roleOf = (actorId: string | null | undefined, customerId: string, providerId: string | null) => {
    if (!actorId) return 'Hệ thống';
    if (actorId === customerId) return 'Khách hàng';
    if (providerId && actorId === providerId) return 'Dịch vụ';
    return 'Quản trị / Khác';
   };

   if (source === 'request') {
    const r = s.requests[id];
    if (!r) throw new NotFoundException('Không tìm thấy yêu cầu kết nối');
    const b = s.bookings[id] ?? null;
    const c = s.cancellations[id] ?? null;
    const svc = r.serviceId ? serviceMap.get(r.serviceId) : undefined;
    const providerId = svc?.owner_id ?? null;
    const offers = Object.values(s.offers).filter((o) => o.requestId === id);

    const timeline: Array<{
     id: string;
     at: string;
     type: string;
     label: string;
     actorId: string | null;
     actorName: string;
     actorRole: string;
     detail?: string;
    }> = [];

    timeline.push({
     id: `create:${r.id}`,
     at: new Date(r.createdAt).toISOString(),
     type: 'create',
     label: 'Khách hàng tạo yêu cầu kết nối',
     actorId: r.customerId,
     actorName: userNames.get(r.customerId) ?? r.customerId.slice(0, 8),
     actorRole: 'Khách hàng',
     ...(r.requirement ? { detail: r.requirement } : {}),
    });

    for (const o of offers) {
     const oSvc = serviceMap.get(o.serviceId);
     const oOwner = oSvc?.owner_id ?? null;
     timeline.push({
      id: `offer:${o.id}`,
      at: new Date(o.createdAt).toISOString(),
      type: 'offer',
      label: `Dịch vụ gửi đề nghị nhận yêu cầu (${o.status})`,
      actorId: oOwner,
      actorName: oOwner ? (userNames.get(oOwner) ?? oOwner.slice(0, 8)) : (oSvc?.name ?? 'Dịch vụ'),
      actorRole: 'Dịch vụ',
      ...(oSvc?.name ? { detail: oSvc.name } : {}),
     });
    }

    if (b?.acceptedAt) {
     timeline.push({
      id: `accept:${r.id}`,
      at: new Date(b.acceptedAt).toISOString(),
      type: 'accept',
      label: 'Hai bên đã kết nối dịch vụ',
      actorId: providerId,
      actorName: providerId ? (userNames.get(providerId) ?? providerId.slice(0, 8)) : 'Hệ thống',
      actorRole: roleOf(providerId, r.customerId, providerId),
      ...(svc?.name ? { detail: svc.name } : {}),
     });
    }

    if (r.progress && r.progressAt) {
     timeline.push({
      id: `progress:${r.id}`,
      at: new Date(r.progressAt).toISOString(),
      type: 'progress',
      label: r.progress === 'READY' ? 'Quán xác nhận chuẩn bị xong món' : 'Dịch vụ xác nhận đã đến điểm hẹn',
      actorId: providerId,
      actorName: providerId ? (userNames.get(providerId) ?? providerId.slice(0, 8)) : 'Dịch vụ',
      actorRole: 'Dịch vụ',
     });
    }

    if (b?.customerConfirmedAt) {
     timeline.push({
      id: `confirm-customer:${r.id}`,
      at: new Date(b.customerConfirmedAt).toISOString(),
      type: 'confirm',
      label: r.requestKind === 'ASSISTANCE' ? 'Khách hàng xác nhận đã gặp nhau' : 'Khách hàng xác nhận hoàn tất',
      actorId: r.customerId,
      actorName: userNames.get(r.customerId) ?? r.customerId.slice(0, 8),
      actorRole: 'Khách hàng',
     });
    }

    if (b?.providerConfirmedAt) {
     timeline.push({
      id: `confirm-provider:${r.id}`,
      at: new Date(b.providerConfirmedAt).toISOString(),
      type: 'confirm',
      label: r.requestKind === 'ASSISTANCE' ? 'Dịch vụ xác nhận đã gặp nhau' : 'Dịch vụ xác nhận hoàn tất',
      actorId: providerId,
      actorName: providerId ? (userNames.get(providerId) ?? providerId.slice(0, 8)) : 'Dịch vụ',
      actorRole: 'Dịch vụ',
     });
    }

    if (b?.completedAt) {
     timeline.push({
      id: `complete:${r.id}`,
      at: new Date(b.completedAt).toISOString(),
      type: 'complete',
      label: 'Phiên kết nối hoàn tất',
      actorId: null,
      actorName: 'Hệ thống',
      actorRole: 'Hệ thống',
     });
    }

    if (r.rejectedAt) {
     timeline.push({
      id: `reject:${r.id}`,
      at: new Date(r.rejectedAt).toISOString(),
      type: 'reject',
      label: 'Dịch vụ từ chối yêu cầu',
      actorId: providerId,
      actorName: providerId ? (userNames.get(providerId) ?? providerId.slice(0, 8)) : 'Dịch vụ',
      actorRole: 'Dịch vụ',
      ...(r.rejectionReason ? { detail: r.rejectionReason } : {}),
     });
    }

    if (c || r.cancelledAt) {
     const cancelActor = c?.actorId ?? r.cancelledBy ?? null;
     timeline.push({
      id: `cancel:${r.id}`,
      at: new Date(c?.at ?? r.cancelledAt ?? r.createdAt).toISOString(),
      type: 'cancel',
      label: (c?.afterMatching ?? r.cancelledAfterMatching) ? 'Hủy kết nối sau khi ghép nối' : 'Hủy yêu cầu trước khi ghép nối',
      actorId: cancelActor,
      actorName: cancelActor ? (userNames.get(cancelActor) ?? cancelActor.slice(0, 8)) : 'Hệ thống',
      actorRole: roleOf(cancelActor, r.customerId, providerId),
      detail: c?.reason?.trim() || r.cancellationReason?.trim() || undefined,
     });
    }

    const messages = (b?.messages ?? []).map((msg) => ({
     id: msg.id,
     at: new Date(msg.at).toISOString(),
     actorId: msg.actorId,
     actorName: userNames.get(msg.actorId) ?? msg.actorId.slice(0, 8),
     actorRole: roleOf(msg.actorId, r.customerId, providerId),
     text: msg.text,
    }));

    for (const msg of messages) {
     timeline.push({
      id: `message:${msg.id}`,
      at: msg.at,
      type: 'message',
      label: 'Gửi tin nhắn trong kênh chat',
      actorId: msg.actorId,
      actorName: msg.actorName,
      actorRole: msg.actorRole,
      detail: msg.text,
     });
    }

    timeline.sort((a, bItem) => Date.parse(a.at) - Date.parse(bItem.at));

    return {
     source: 'request' as const,
     id: r.id,
     kind: r.requestKind === 'ASSISTANCE' || svc?.category_slug === 'sua-chua-cuu-ho' ? 'ASSISTANCE' : 'RIDE',
     kindLabel: r.requestKind === 'ASSISTANCE' || svc?.category_slug === 'sua-chua-cuu-ho' ? 'Sửa chữa & Cứu hộ' : (svc?.category_name || 'Di chuyển / Yêu cầu dịch vụ'),
     status: r.status,
     customerId: r.customerId,
     customerName: userNames.get(r.customerId) ?? r.customerId.slice(0, 8),
     providerId,
     providerName: providerId ? (userNames.get(providerId) ?? providerId.slice(0, 8)) : null,
     serviceId: r.serviceId,
     serviceName: svc?.name ?? null,
     summary: r.requirement?.trim() || '',
     pickup: r.pickup ?? null,
     destination: r.destination ?? null,
     createdAt: new Date(r.createdAt).toISOString(),
     timeline,
     messages,
    };
   }

   const [hasSessions] = await m.query("SELECT to_regclass('connection_workflows.sessions') IS NOT NULL AS ready");
   if (!hasSessions?.ready) throw new NotFoundException('Không có dữ liệu phiên kết nối');

   const [row] = await m.query(
    `SELECT id, kind, customer_id, provider_id, service_id, status, data, created_at, updated_at
     FROM connection_workflows.sessions WHERE id = $1`,
    [id],
   );
   if (!row) throw new NotFoundException('Không tìm thấy phiên kết nối');

   const eventRows: Array<{
    version: number;
    actor_id: string;
    type: string;
    data: any;
    created_at: string;
   }> = await m.query(
    `SELECT version, actor_id, type, data, created_at
     FROM connection_workflows.events
     WHERE session_id = $1
     ORDER BY version ASC`,
    [id],
   );

   const svc = row.service_id ? serviceMap.get(row.service_id) : undefined;
   const eventLabels: Record<string, string> = {
    create: 'Tạo yêu cầu kết nối',
    edit: 'Cập nhật thông tin yêu cầu',
    offer: 'Dịch vụ gửi đề nghị',
    withdrawOffer: 'Dịch vụ rút đề nghị',
    acceptOffer: 'Khách chọn đề nghị',
    accept: 'Dịch vụ chấp nhận kết nối',
    reject: 'Dịch vụ từ chối',
    cancel: 'Hủy kết nối',
    ready: 'Quán báo đã chuẩn bị xong',
    pickUp: 'Đã lấy hàng / đón khách',
    deliver: 'Đã giao hàng',
    complete: 'Hoàn tất phiên kết nối',
    endConnection: 'Kết thúc phiên kết nối',
    message: 'Gửi tin nhắn trong kênh chat',
    report: 'Gửi báo cáo kết nối',
   };

   const timeline = eventRows.map((ev) => {
    const detail =
     typeof ev.data?.text === 'string'
      ? ev.data.text
      : typeof ev.data?.reason === 'string'
        ? ev.data.reason
        : typeof ev.data?.terms === 'string'
          ? ev.data.terms
          : undefined;
    return {
     id: `${row.id}:${ev.version}`,
     at: new Date(ev.created_at).toISOString(),
     type: ev.type,
     label: eventLabels[ev.type] || ev.type,
     actorId: ev.actor_id,
     actorName: userNames.get(ev.actor_id) ?? ev.actor_id.slice(0, 8),
     actorRole: roleOf(ev.actor_id, row.customer_id, row.provider_id),
     ...(detail ? { detail } : {}),
    };
   });

   const messages = eventRows
    .filter((ev) => ev.type === 'message' && typeof ev.data?.text === 'string')
    .map((ev) => ({
     id: `${row.id}:${ev.version}`,
     at: new Date(ev.created_at).toISOString(),
     actorId: ev.actor_id,
     actorName: userNames.get(ev.actor_id) ?? ev.actor_id.slice(0, 8),
     actorRole: roleOf(ev.actor_id, row.customer_id, row.provider_id),
     text: String(ev.data.text),
    }));

   const workflow = row.data?.details?.workflow;
   const kind = row.kind === 'PREORDER' ? 'PREORDER' : workflow === 'CONNECTION_ONLY' ? 'CONNECTION_ONLY' : 'COLLECTION';
   const kindLabel =
    kind === 'PREORDER'
     ? 'Đặt món trước'
     : kind === 'CONNECTION_ONLY'
       ? 'Kết nối trực tiếp'
       : 'Giao nhận / Vận tải';

   return {
    source: 'session' as const,
    id: row.id,
    kind,
    kindLabel,
    status: row.status,
    customerId: row.customer_id,
    customerName: userNames.get(row.customer_id) ?? row.customer_id.slice(0, 8),
    providerId: row.provider_id,
    providerName: row.provider_id ? (userNames.get(row.provider_id) ?? row.provider_id.slice(0, 8)) : null,
    serviceId: row.service_id,
    serviceName: svc?.name ?? null,
    summary: String(row.data?.details?.itemSummary || row.data?.details?.note || '').trim(),
    pickup: row.data?.details?.pickup ?? null,
    destination: row.data?.details?.dropoff ?? null,
    createdAt: new Date(row.created_at).toISOString(),
    timeline,
    messages,
   };
  });
 }
}

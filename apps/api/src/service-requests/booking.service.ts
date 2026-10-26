import { Injectable, Inject, ForbiddenException, HttpException, BadRequestException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {withinRequestRadar} from './request-discovery.js';
import { BookingStore } from './persistence/booking-store.js';
import { executeBooking, validBookingPolicy, DEFAULT_POLICY, type BookingPolicy, BookingError, type BookingCommand, type BookingState } from './domain/booking.js';

const commandFields: Record<string, string[]> = {
 create: ['type','serviceId','serviceTypeId','pickup','destination','durationSeconds','requirement'], edit:['type','requestId','requirement','pickup','durationSeconds'], offer: ['type','requestId','serviceId','radarKm'], accept:['type','requestId'], select:['type','offerId'], reject:['type','requestId','reason'], rejectOffer:['type','offerId'], withdrawOffer:['type','offerId'], cancel:['type','requestId','reason','expectedStatus'], confirm:['type','requestId'], position:['type','requestId','point','source'], ready:['type','serviceId'],stopPosition:['type','requestId'],
};
@Injectable()
export class BookingService {
 constructor(@Inject(BookingStore) private readonly store: BookingStore) {}
 private radius(value:unknown=3):number {
  const radius=Number(value);if(!Number.isFinite(radius)||radius<0.1||radius>50)throw new BadRequestException('Radar phải từ 0.1 đến 50 km');return radius;
 }
 private requestTypes(m:any){
  return m.query(`SELECT DISTINCT st.id,st.name,st.slug,c.id AS "categoryId",c.name AS "categoryName",c.slug AS "categorySlug"
    FROM service_types st JOIN service_categories c ON c.id=st.category_id AND c.is_active
    JOIN service_type_modules stm ON stm.service_type_id=st.id AND stm.is_enabled
    JOIN config_modules cm ON cm.id=stm.config_module_id AND cm.code='ride_hailing' AND cm.is_active
    WHERE st.is_active ORDER BY c.name,st.name`);
 }
 async command(actor: string, key: string, input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new BadRequestException('Thao tác không hợp lệ');
  const cmd = input as Record<string, unknown>, fields = commandFields[String(cmd.type)];
  if (!fields || Object.keys(cmd).some(k => !fields.includes(k))) throw new BadRequestException('Thao tác hoặc dữ liệu không hợp lệ');
  for (const name of ['requestId','offerId','serviceId','serviceTypeId']) if (cmd[name] !== undefined && (typeof cmd[name] !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cmd[name] as string))) throw new BadRequestException('Định danh không hợp lệ');
  if ((['edit','offer','accept','reject','cancel','confirm','position','stopPosition'].includes(String(cmd.type)) && !cmd.requestId) || (['select','rejectOffer','withdrawOffer'].includes(String(cmd.type)) && !cmd.offerId) || (['offer','ready'].includes(String(cmd.type)) && !cmd.serviceId)) throw new BadRequestException('Thiếu định danh');
  if (cmd.type === 'position') {
   if (cmd.source !== undefined && !['gps','simulation'].includes(String(cmd.source))) throw new BadRequestException('Nguồn vị trí không hợp lệ');
   if (cmd.source !== 'gps' && (process.env.BOOKING_SIMULATION !== 'true'||process.env.NODE_ENV==='production')) throw new ForbiddenException('Giả lập vị trí chỉ được bật trong môi trường thử nghiệm');
  }
  try {
   return await this.store.transaction(async (s, now, policy, m) => {
    const [u] = await m.query("SELECT id FROM public.users WHERE id=$1 AND status='ACTIVE' AND deleted_at IS NULL", [actor]);
    if (!u) throw new ForbiddenException('Tài khoản không đủ điều kiện');
    if (['create','offer','accept','select'].includes(String(cmd.type)) && !s.commands[actor+':'+key]) {
     const [blocked] = await m.query("SELECT id FROM booking.restrictions WHERE user_id=$1 AND module_code='ride_hailing' AND action='booking' AND revoked_at IS NULL AND starts_at<=clock_timestamp() AND expires_at>clock_timestamp() LIMIT 1", [actor]);
     if(blocked) throw new ForbiddenException('Chức năng booking tạm hạn chế theo quyết định quản trị; tài khoản vẫn sử dụng được các chức năng khác.');
    }
    if(cmd.type==='create'&&!cmd.serviceId){
     const types=await this.requestTypes(m);
     if(!types.some((t:any)=>t.id===cmd.serviceTypeId))throw new BadRequestException('Loại dịch vụ không hỗ trợ yêu cầu công khai');
     if(typeof cmd.requirement!=='string'||!cmd.requirement.trim()||cmd.requirement.length>1000)throw new BadRequestException('Cần nội dung yêu cầu tối đa 1000 ký tự');
     if(![300,600,900].includes(Number(cmd.durationSeconds)))throw new BadRequestException('Chọn thời hạn 5, 10 hoặc 15 phút');
    }
    if(cmd.type==='edit' && !s.commands[actor+':'+key]){
      const request=s.requests[String(cmd.requestId)];const types=await this.requestTypes(m);
      if(!request||!types.some((t:any)=>t.id===request.serviceTypeId))throw new BadRequestException('Loại dịch vụ không còn hỗ trợ yêu cầu');
    }
    if(cmd.type==='offer' && !s.commands[actor+':'+key]){
     const request=s.requests[String(cmd.requestId)],service=s.services[String(cmd.serviceId)];
     if(!request||!service||service.ownerId!==actor||!withinRequestRadar(request,service,this.radius(cmd.radarKm)))throw new ForbiddenException('Yêu cầu ngoài radar hoặc dịch vụ không đủ điều kiện');
    }
    return executeBooking(s, actor, key, input as BookingCommand, now, policy);
   },actor+':'+key);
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
   const participant = (r: any) => r.customerId === actor || (r.serviceId && s.services[r.serviceId]?.ownerId === actor);
   const requests = Object.values(s.requests).filter(r => participant(r) || (r.status==='PENDING_OFFERS' && now<r.expiresAt && ownServices.some(x=>withinRequestRadar(r,x,radius))));
   const ids = new Set(requests.map(r=>r.id));
   return {
    serviceTypes:await this.requestTypes(m),
    serverTime:now, policy, simulationEnabled:process.env.BOOKING_SIMULATION==='true'&&process.env.NODE_ENV!=='production',
    services:Object.values(s.services).map(x=>({id:x.id,name:x.name,serviceTypeId:x.serviceTypeId,mine:x.ownerId===actor,bookingEnabled:x.eligible&&x.enabled,available:x.eligible&&x.enabled&&x.available&&x.occupied.length<x.limit,capacity:x.limit,remaining:Math.max(0,x.limit-x.occupied.length)})),
    requests:requests.map(r=> participant(r) ? r : { ...r, customerId:undefined, eligibleServiceIds:ownServices.filter(x=>withinRequestRadar(r,x,radius)).map(x=>x.id) }),
    offers:Object.values(s.offers).filter(o=>ids.has(o.requestId) && (s.requests[o.requestId].customerId===actor || s.services[o.serviceId]?.ownerId===actor)),
    bookings:Object.values(s.bookings).filter(b=>participant(s.requests[b.requestId])),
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
   if(input.responsibleId!==r.customerId && (!r.serviceId||s.services[r.serviceId]?.ownerId!==input.responsibleId))throw new BadRequestException('Người chịu trách nhiệm phải thuộc phiên');
   await m.query(`INSERT INTO booking.violations(request_id,responsible_id,qualified,reviewer_id,reason,reviewed_at) VALUES($1,$2,$3,$4,$5,to_timestamp($6/1000.0))
    ON CONFLICT(request_id,responsible_id) DO UPDATE SET qualified=excluded.qualified,reviewer_id=excluded.reviewer_id,reason=excluded.reason,reviewed_at=excluded.reviewed_at`,[r.id,input.responsibleId,input.qualified,actor,input.reason,now]);
   const [{count}]=await m.query(`SELECT count(*)::int AS count FROM booking.violations v JOIN booking.cancellations c ON c.request_id=v.request_id
    WHERE v.responsible_id=$1 AND v.qualified AND (c.data->>'at')::float8>$2 AND (c.data->>'at')::float8<=$3`,[input.responsibleId,now-policy.violationWindowDays*86400000,now]);
   let restrictionId:string|null=null;
   if(input.applyRestriction){
    if(!input.qualified||count<policy.violationThreshold)throw new BadRequestException('Chưa đủ vi phạm xác nhận theo chính sách hiện hành');
    const id=randomUUID();const rows=await m.query(`INSERT INTO booking.restrictions(id,user_id,module_code,action,source_request_id,starts_at,expires_at,approved_by,reason)
      VALUES($1,$2,'ride_hailing','booking',$3,to_timestamp($4/1000.0),to_timestamp(($4+$7)/1000.0),$5,$6)
      ON CONFLICT(user_id,source_request_id) DO NOTHING RETURNING id`,[id,input.responsibleId,r.id,now,actor,input.reason,policy.restrictionMinutes*60000]);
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
   const changed=await m.query('UPDATE booking.restrictions SET revoked_at=clock_timestamp(),revoked_by=$2,revocation_reason=$3 WHERE id=$1 AND revoked_at IS NULL RETURNING id',[id,actor,reason]);
   if(!changed.length){const [existing]=await m.query('SELECT id FROM booking.restrictions WHERE id=$1',[id]);if(!existing)throw new NotFoundException('Không có hạn chế');return {revoked:true};}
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
   await m.query("UPDATE booking.policy SET data=$1 WHERE module_code='ride_hailing'",[JSON.stringify(input)]);
   await m.query("INSERT INTO booking.audit(id,actor_id,action,subject_id,data) VALUES($1,$2,'policy','ride_hailing',$3)",[randomUUID(),actor,JSON.stringify({before:policy,after:input})]);
   return {policy:input};
  });
 }
 async configuration(actor:string) {
  return this.store.transaction(async(s,now,policy,m)=>{
   const [user]=await m.query("SELECT role FROM users WHERE id=$1 AND status='ACTIVE' AND deleted_at IS NULL",[actor]);
   if(!user)throw new ForbiddenException('Tài khoản không đủ điều kiện');
   const services=await m.query(`SELECT s.id,s.name,s.approval_status AS "approvalStatus",s.owner_id AS "ownerId",c.capacity_limit AS capacity,g.capacity_ceiling AS "capacityCeiling",coalesce(sm.is_enabled,false) AS enabled,
    coalesce(c.occupied,'[]'::jsonb) AS occupied FROM services s
    JOIN service_type_modules stm ON stm.service_type_id=s.service_type_id AND stm.is_enabled
    JOIN config_modules cm ON cm.id=stm.config_module_id AND cm.code='ride_hailing' AND cm.is_active
    LEFT JOIN booking.capacity c ON c.service_id=s.id
    LEFT JOIN booking.capacity_grants g ON g.service_id=s.id
    LEFT JOIN service_module_configs sm ON sm.service_id=s.id AND sm.module_code='ride_hailing'
    WHERE s.deleted_at IS NULL AND (s.owner_id=$1 OR $2) ORDER BY s.name`,[actor,user.role==='ADMIN']);
   return {services:services.map((service:any)=>({...service,
     pendingRequests:Object.values(s.requests).filter(r=>r.serviceId===service.id&&r.status==='PENDING_ACCEPTANCE').length,
     pendingOffers:Object.values(s.offers).filter(o=>o.serviceId===service.id&&o.status==='PENDING').length,
     activeBookings:Object.values(s.requests).filter(r=>r.serviceId===service.id&&r.status==='ACCEPTED').length,
    })),policy,admin:user.role==='ADMIN',
    cancellations:user.role==='ADMIN'?Object.values(s.cancellations).map(c=>({...c,customerId:s.requests[c.requestId].customerId,providerId:s.services[s.requests[c.requestId].serviceId??'']?.ownerId})):[],
    assessments:user.role==='ADMIN'?await m.query('SELECT * FROM booking.violations ORDER BY reviewed_at DESC'):[],
    audit:user.role==='ADMIN'?await m.query('SELECT actor_id,action,subject_id,data,created_at FROM booking.audit ORDER BY created_at DESC LIMIT 100'):[],
    restrictions:user.role==='ADMIN'?await m.query('SELECT * FROM booking.restrictions ORDER BY starts_at DESC'):[]};
  });
 }
 async configure(actor:string,id:string,input:{capacity:number;enabled:boolean;capacityCeiling?:number}) {
  if(!Number.isInteger(input.capacity)||input.capacity<1||input.capacity>100||typeof input.enabled!=='boolean')throw new BadRequestException('Capacity phải từ 1 đến 100');
  return this.store.transaction(async(s,now,p,m)=>{
   const [row]=await m.query(`SELECT s.owner_id,u.role FROM services s
    JOIN service_type_modules stm ON stm.service_type_id=s.service_type_id AND stm.is_enabled
    JOIN config_modules cm ON cm.id=stm.config_module_id AND cm.code='ride_hailing' AND cm.is_active CROSS JOIN users u
    WHERE s.id=$1 AND s.deleted_at IS NULL AND u.id=$2 AND u.status='ACTIVE' AND u.deleted_at IS NULL FOR UPDATE OF s`,[id,actor]);
   if(!row||(row.owner_id!==actor&&row.role!=='ADMIN'))throw new ForbiddenException('Không có quyền cấu hình dịch vụ');
   const [current]=await m.query('SELECT capacity_limit,occupied FROM booking.capacity WHERE service_id=$1 FOR UPDATE',[id]);
   const [grant]=await m.query('SELECT capacity_ceiling FROM booking.capacity_grants WHERE service_id=$1 FOR UPDATE',[id]);
   if(input.capacityCeiling!==undefined&&(row.role!=='ADMIN'||!Number.isInteger(input.capacityCeiling)||input.capacityCeiling<1||input.capacityCeiling>100))throw new ForbiddenException('Chỉ ADMIN được cấp giới hạn capacity hợp lệ');
   const ceiling=row.role==='ADMIN'?(input.capacityCeiling??grant?.capacity_ceiling??input.capacity):(grant?.capacity_ceiling??(current?.capacity_limit===input.capacity?current.capacity_limit:undefined));
   if(!ceiling||input.capacity>ceiling)throw new ForbiddenException('Capacity vượt giới hạn ADMIN cấp hoặc chưa được cấp giới hạn');
   const occupied=current?.occupied.length??0;
   if(ceiling<occupied)throw new BadRequestException('Giới hạn không được thấp hơn số phiên đang chiếm dụng');
   if(row.role==='ADMIN')await m.query('INSERT INTO booking.capacity_grants(service_id,capacity_ceiling,granted_by) VALUES($1,$2,$3) ON CONFLICT(service_id) DO UPDATE SET capacity_ceiling=excluded.capacity_ceiling,granted_by=excluded.granted_by,updated_at=clock_timestamp()',[id,ceiling,actor]);
   if(input.capacity<occupied)throw new BadRequestException('Không thể giảm capacity dưới số phiên đang chiếm dụng');
   await m.query(`INSERT INTO booking.capacity(service_id,module_code,capacity_limit) VALUES($1,'ride_hailing',$2)
    ON CONFLICT(service_id) DO UPDATE SET capacity_limit=excluded.capacity_limit`,[id,input.capacity]);
   await m.query(`INSERT INTO service_module_configs(service_id,module_code,is_enabled) VALUES($1,'ride_hailing',$2)
    ON CONFLICT(service_id,module_code) DO UPDATE SET is_enabled=excluded.is_enabled,updated_at=clock_timestamp()`,[id,input.enabled]);
   await m.query('INSERT INTO service_presence(service_id) VALUES($1) ON CONFLICT DO NOTHING',[id]);
   await m.query("INSERT INTO booking.audit(id,actor_id,action,subject_id,data) VALUES($1,$2,'capacity',$3,$4)",[randomUUID(),actor,id,JSON.stringify(input)]);
   return {configured:true};
  });
 }
 async positions(actor: string, id: string) {
  return this.store.transaction(async(s,now,p,m)=>{
   await this.requireActive(actor,m);
   const r=s.requests[id];
   if (!r || r.status!=='ACCEPTED' || (r.customerId!==actor && (!r.serviceId || s.services[r.serviceId]?.ownerId!==actor))) throw new ForbiddenException('Không có quyền xem vị trí phiên');
   return Object.fromEntries(Object.entries(s.positions[id]??{}).filter(([,pos])=>now-pos.at<=30000));
  });
 }
}

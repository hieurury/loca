import {describe,it,expect,vi} from 'vitest';
import {BookingService} from './booking.service.js';
import {executeBooking,emptyBookingState,DEFAULT_POLICY,type BookingRequest} from './domain/booking.js';
import {bookingUpdate} from './booking-alerts.js';
const ids={customer:'21500000-0000-4000-8000-000000000001',provider:'21500000-0000-4000-8000-000000000002',service:'21500000-0000-4000-8000-000000000003',type:'21500000-0000-4000-8000-000000000004',category:'21500000-0000-4000-8000-000000000005'};
function setup(){
 let state=emptyBookingState(); let time=1000;
 state.services[ids.service]={id:ids.service,ownerId:ids.provider,serviceTypeId:ids.type,categoryId:ids.category,categorySlug:'sua-chua-cuu-ho',eligible:true,enabled:true,publicEnabled:true,enabledModules:['technical_assistance'],available:true,operatingStatus:'AVAILABLE',limit:1,occupied:[],point:{lat:10,lng:105}};
 const query=vi.fn(async(sql:string)=>{
  if(sql.includes('booking.restrictions'))return [];
  if(sql.includes('CROSS JOIN users'))return [{owner_id:ids.provider,approval_status:'APPROVED',module_code:'technical_assistance'}];
  if(sql.includes('AS capacity_limit'))return [{capacity_limit:1}];
  if(sql.includes('SELECT id FROM public.users'))return [{id:ids.customer}];
  if(sql.includes('SELECT c.slug'))return [{slug:'sua-chua-cuu-ho'}];
  if(sql.includes('SELECT id,name,slug'))return [{id:ids.category,name:'Sửa chữa & Cứu hộ',slug:'sua-chua-cuu-ho'}];
  if(sql.includes('SELECT DISTINCT st.id'))return [{id:ids.type,categoryId:ids.category,categorySlug:'sua-chua-cuu-ho'}];
  return [];
 });
 const store={transaction:async(fn:any)=>{const draft=structuredClone(state);const result=await fn(draft,time,DEFAULT_POLICY,{query});state=draft;return result;}};
 const service=new BookingService(store as any);
 return {service,query,state:()=>state,tick:()=>time+=100};
}
const direct={type:'create',serviceId:ids.service,serviceTypeId:ids.type,pickup:{lat:10,lng:105},requirement:'Xe thủng lốp, cần vá tại chỗ'};
describe('Technical assistance uses one customer site with ride-style matching',()=>{
 it('derives assistance server-side, preserves caller data and safely retries',async()=>{
  const h=setup();const input=structuredClone(direct);
  const r=await h.service.command(ids.customer,'assistance_create',input) as BookingRequest;
  expect(r).toMatchObject({requestKind:'ASSISTANCE',pickup:direct.pickup,destination:null,status:'PENDING_ACCEPTANCE'});
  expect(input).toEqual(direct);
  expect(await h.service.command(ids.customer,'assistance_create',input)).toEqual(r);
  expect(Object.keys(h.state().requests)).toHaveLength(1);
  await expect(h.service.command(ids.customer,'assistance_forged',{...direct,requestKind:'RIDE'})).rejects.toMatchObject({status:400});
 });
 it('rejects second points and missing issues without residue',async()=>{
  const h=setup();
  for(const c of [{...direct,destination:{lat:11,lng:106}},{...direct,requirement:''}])
   await expect(h.service.command(ids.customer,'assistance_invalid',c)).rejects.toMatchObject({status:400});
  expect(h.state().requests).toEqual({});
 });
 it('checks public offers/capacity at selection and supports ARRIVED/meeting confirmation',async()=>{
  const h=setup();const r=await h.service.command(ids.customer,'assistance_public',{type:'create',categoryId:ids.category,pickup:direct.pickup,requirement:'Bảo trì máy lạnh',durationSeconds:300}) as BookingRequest;
  const o:any=await h.service.command(ids.provider,'assistance_offer',{type:'offer',requestId:r.id,serviceId:ids.service});
  await h.service.command(ids.customer,'assistance_select',{type:'select',offerId:o.id});
  expect(h.state().services[ids.service].occupied).toEqual([r.id]);
  const before=structuredClone(h.state().requests[r.id]);
  await h.service.command(ids.provider,'assistance_arrive',{type:'progress',requestId:r.id,progress:'ARRIVED',expectedStatus:'ACCEPTED'});
  expect(bookingUpdate(before,undefined,h.state(),r.id,ids.provider,1100)[0].notice).toBe('Người hỗ trợ đã đến chỗ khách');
  await expect(h.service.command(ids.provider,'assistance_wrong_stage',{type:'progress',requestId:r.id,progress:'READY',expectedStatus:'ACCEPTED'})).rejects.toMatchObject({status:400});
  await h.service.command(ids.customer,'assistance_customer_done',{type:'confirm',requestId:r.id});
  await h.service.command(ids.provider,'assistance_provider_done',{type:'confirm',requestId:r.id});
  expect(h.state().requests[r.id].status).toBe('COMPLETED');
  expect(h.state().services[ids.service].occupied).toEqual([]);
 });
 it('invalidates public offers on site edits and refuses two points on edit',async()=>{
  const h=setup();const r:any=await h.service.command(ids.customer,'assistance_public',{type:'create',categoryId:ids.category,pickup:direct.pickup,requirement:'Sửa quạt',durationSeconds:300});
  const o:any=await h.service.command(ids.provider,'assistance_offer',{type:'offer',requestId:r.id,serviceId:ids.service});
  await expect(h.service.command(ids.customer,'assistance_bad_edit',{type:'edit',requestId:r.id,pickup:direct.pickup,destination:{lat:12,lng:106},requirement:'Sửa quạt',durationSeconds:300})).rejects.toMatchObject({status:400});
  await h.service.command(ids.customer,'assistance_edit',{type:'edit',requestId:r.id,pickup:{lat:10.001,lng:105},destination:null,requirement:'Sửa quạt tại nhà',durationSeconds:300});
  expect(h.state().offers[o.id].status).toBe('INVALIDATED');
 });
 it('releases direct occupancy and restores availability immediately after both meeting confirmations',()=>{
  const h=setup(),s=h.state();const r:any=executeBooking(s,ids.customer,'assistance_direct',{...direct,type:'create',requestKind:'ASSISTANCE'},1000);
  executeBooking(s,ids.provider,'assistance_accept',{type:'accept',requestId:r.id},1001);
  s.services[ids.service].available=false;s.services[ids.service].operatingStatus='BUSY';
  expect(()=>executeBooking(s,ids.customer,'assistance_c_early',{type:'confirm',requestId:r.id},1002)).toThrow('Cần xác nhận đã đến chỗ khách trước khi xác nhận đã gặp nhau.');
  executeBooking(s,ids.provider,'assistance_arrived',{type:'progress',requestId:r.id,progress:'ARRIVED',expectedStatus:'ACCEPTED'},1002);
  executeBooking(s,ids.customer,'assistance_c_done',{type:'confirm',requestId:r.id},1003);
  executeBooking(s,ids.provider,'assistance_p_done',{type:'confirm',requestId:r.id},1004);
  expect(s.services[ids.service].occupied).toEqual([]);
  expect(s.services[ids.service].available).toBe(true);
 });
 it('keeps pending direct assistance eligible until the owner responds, then permits disabling',async()=>{
  const h=setup();const r:any=await h.service.command(ids.customer,'pending_config_create',direct);
  await expect(h.service.configure(ids.provider,ids.service,{capacity:1,enabled:false})).rejects.toMatchObject({status:409});
  expect(h.query.mock.calls.some(([sql])=>sql.includes('INSERT INTO service_module_configs'))).toBe(false);
  await h.service.command(ids.provider,'pending_config_accept',{type:'accept',requestId:r.id});
  await expect(h.service.configure(ids.provider,ids.service,{capacity:1,enabled:false})).resolves.toEqual({configured:true});
  expect(h.state().requests[r.id].status).toBe('ACCEPTED');
 });
 it('protects live offers but releases the configuration guard after withdrawal or expiry',async()=>{
  const h=setup();const r:any=await h.service.command(ids.customer,'pending_public_create',{type:'create',categoryId:ids.category,pickup:direct.pickup,requirement:'Sửa quạt',durationSeconds:300});
  const offer:any=await h.service.command(ids.provider,'pending_public_offer',{type:'offer',requestId:r.id,serviceId:ids.service});
  await expect(h.service.configure(ids.provider,ids.service,{capacity:1,enabled:false})).rejects.toMatchObject({status:409});
  await h.service.command(ids.provider,'pending_public_withdraw',{type:'withdrawOffer',offerId:offer.id});
  await expect(h.service.configure(ids.provider,ids.service,{capacity:1,enabled:false})).resolves.toEqual({configured:true});
  const directRequest:any=await h.service.command(ids.customer,'expired_direct_create',direct);
  h.state().requests[directRequest.id]!.expiresAt=999;
  await expect(h.service.configure(ids.provider,ids.service,{capacity:1,enabled:false})).resolves.toEqual({configured:true});
 });
 it('enables the reviewed assistance capacity without creating ride capacity/config rows',async()=>{
  const h=setup();await h.service.configure(ids.provider,ids.service,{capacity:1,enabled:true});
  expect(h.query.mock.calls.some(([sql])=>sql.includes('INSERT INTO booking.capacity'))).toBe(false);
  const call=(h.query.mock.calls as any[]).find(([sql])=>sql.includes('INSERT INTO service_module_configs'));
  expect(call[1]).toEqual([ids.service,true,'technical_assistance']);
 });
});

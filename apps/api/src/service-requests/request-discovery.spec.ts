import {describe,it,expect} from 'vitest';
import {withinRequestRadar} from './request-discovery.js';
import {BookingService} from './booking.service.js';
import {DEFAULT_POLICY,emptyBookingState,type BookingRequest,type ServiceCapacity} from './domain/booking.js';
const request:BookingRequest={id:'public',customerId:'customer',serviceId:null,serviceTypeId:'taxi',status:'PENDING_OFFERS',pickup:{lat:10.03,lng:105.77},destination:null,createdAt:0,expiresAt:100000,cancelledAt:null,requirement:'Cần xe đón tại cổng'};
const car:ServiceCapacity={id:'car',ownerId:'driver',serviceTypeId:'taxi',eligible:true,enabled:true,available:true,limit:1,occupied:[],point:{lat:10.031,lng:105.77}};
describe('Public request visibility',()=>{
 it('requires matching type, valid module, availability and provider radar',()=>{
  expect(withinRequestRadar(request,car,3)).toBe(true);
  for(const change of [{point:{lat:11,lng:105.77}},{serviceTypeId:'food'},{enabled:false},{eligible:false},{available:false},{occupied:['busy']},{ownerId:'customer'},{point:null}])
   expect(withinRequestRadar(request,{...car,...change},3)).toBe(false);
  expect(withinRequestRadar(request,car,0.1)).toBe(false);
 });
 it('only returns request locations to eligible providers and the requester',async()=>{
  const state=emptyBookingState();state.requests.public=request;state.services.car=car;
  const service=new BookingService({transaction:action=>action(state,1000,DEFAULT_POLICY,{query:async()=>[{id:'actor'}]})} as any);
  const eligible=await service.snapshot('driver',3);
  expect(eligible.requests).toHaveLength(1);expect(eligible.requests[0].customerId).toBeUndefined();
  expect((eligible.requests[0] as any).eligibleServiceIds).toEqual(['car']);
  expect((await service.snapshot('driver',0.1)).requests).toEqual([]);
  expect((await service.snapshot('unrelated',3)).requests).toEqual([]);
  expect((await service.snapshot('customer',3)).requests).toHaveLength(1);
  state.requests.public={...request,status:'CANCELLED'};
  expect((await service.snapshot('driver',3)).requests).toEqual([]);
 });
 it('rejects invalid radar bounds before reading storage',async()=>{
  const service=new BookingService({transaction(){throw Error('unexpected storage')}} as any);
  for(const radius of [0,51,NaN,'bad'])await expect(service.snapshot('driver',radius)).rejects.toMatchObject({status:400});
 });
 it('checks radar again on a forged offer command',async()=>{
  const state=emptyBookingState();const id='11111111-1111-4111-8111-111111111111',sid='22222222-2222-4222-8222-222222222222';
  state.requests[id]={...request,id};state.services[sid]={...car,id:sid,point:{lat:11,lng:105}};
  const service=new BookingService({transaction:action=>action(state,1000,DEFAULT_POLICY,{query:async()=>[{id:'driver'}]})} as any);
  await expect(service.command('driver','radar_test_123',{type:'offer',requestId:id,serviceId:sid,radarKm:3})).rejects.toMatchObject({status:403});
  expect(state.offers).toEqual({});
 });
 it('allows an offer within max radar when radarKm is omitted by an older client',async()=>{
  const state=emptyBookingState();const id='11111111-1111-4111-8111-111111111111',sid='22222222-2222-4222-8222-222222222222';
  state.requests[id]={...request,id};state.services[sid]={...car,id:sid,point:{lat:10.0625,lng:105.77}};
  const service=new BookingService({transaction:action=>action(state,1000,DEFAULT_POLICY,{query:async(sql:string)=>sql.includes('booking.restrictions')?[]:[{id:'driver'}]})} as any);
  const created:any=await service.command('driver','offer_no_radar_123',{type:'offer',requestId:id,serviceId:sid});
  expect(created.status).toBe('PENDING');
 });
 it('validates module-granted type, content and 5/10/15 minute public lifetime',async()=>{
  const typeId='33333333-3333-4333-8333-333333333333';const state=emptyBookingState();
  const service=new BookingService({transaction:action=>action(state,1000,DEFAULT_POLICY,{query:async(sql:string)=>sql.includes('SELECT DISTINCT st.id')?[{id:typeId,categoryId:'travel'}]:sql.includes('booking.restrictions')?[]:[{id:'customer'}]})} as any);
  const input={type:'create',serviceTypeId:typeId,pickup:{lat:10.03,lng:105.77},requirement:'Cần xe đón tại cổng',durationSeconds:600};
  for(const change of [{serviceTypeId:'44444444-4444-4444-8444-444444444444'},{requirement:''},{durationSeconds:30}])
   await expect(service.command('customer','invalid_case_123',{...input,...change})).rejects.toMatchObject({status:400});
  const result:any=await service.command('customer','public_valid_123',input);
  expect(result.status).toBe('PENDING_OFFERS');expect(result.serviceId).toBeNull();expect(result.requirement).toBe(input.requirement);expect(result.expiresAt-result.createdAt).toBe(600000);
 });

});

it('discovers parent category demand without requiring the ride-hailing module',()=>{
 const demand={...request,serviceTypeId:undefined,categoryId:'food'};
 expect(withinRequestRadar(demand,{...car,categoryId:'food',serviceTypeId:'bakery',enabled:false,publicEnabled:true},3)).toBe(true);
 expect(withinRequestRadar(demand,{...car,categoryId:'travel'},3)).toBe(false);
 expect(withinRequestRadar(demand,{...car,categoryId:'food',eligible:false},3)).toBe(false);
});

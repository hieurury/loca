import {describe,it,expect,vi} from 'vitest';
import {BookingService} from './booking.service.js';
import {DEFAULT_POLICY,emptyBookingState} from './domain/booking.js';
describe('Service Request API boundary',()=>{
 it('production rejects simulation even when flag is accidentally enabled',async()=>{
  const oldMode=process.env.NODE_ENV,oldFlag=process.env.BOOKING_SIMULATION;
  try{
   process.env.NODE_ENV='production';process.env.BOOKING_SIMULATION='true';
   const service=new BookingService({transaction(){throw new Error('Must not reach persistence')}} as any);
   await expect(service.command('actor','safe_key_123',{type:'position',requestId:'12100000-0000-4000-8000-000000000001',point:{lat:10,lng:105}})).rejects.toMatchObject({status:403});
  }finally{if(oldMode===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=oldMode;if(oldFlag===undefined)delete process.env.BOOKING_SIMULATION;else process.env.BOOKING_SIMULATION=oldFlag;}
 });
 it('read projections reject an inactive account even with an otherwise valid token',async()=>{
  const service=new BookingService({transaction:action=>action(emptyBookingState(),1000,DEFAULT_POLICY,{query:async()=>[]})} as any);
  await expect(service.snapshot('inactive')).rejects.toMatchObject({status:403});
  await expect(service.positions('inactive','12100000-0000-4000-8000-000000000001')).rejects.toMatchObject({status:403});
 });
 it('projects configured booking separately from temporary availability',async()=>{
  const state=emptyBookingState();
  const base={id:'ready',ownerId:'provider',serviceTypeId:'taxi',eligible:true,enabled:true,available:true,limit:1,occupied:[] as string[]};
  state.services.ready=base;
  state.services.disabled={...base,id:'disabled',enabled:false};
  state.services.busy={...base,id:'busy',available:false};
  state.services.ineligible={...base,id:'ineligible',eligible:false};
  const service=new BookingService({transaction:action=>action(state,1000,DEFAULT_POLICY,{query:async()=>[{id:'customer'}]})} as any);
  const result=await service.snapshot('customer');
  expect(result.services.map(s=>[s.id,s.bookingEnabled,s.available])).toEqual([
    ['ready',true,true],['disabled',false,false],['busy',true,false],['ineligible',false,false]
  ]);
 });
 it('keeps an-uong services eligible in radar and snapshot publicRequestAvailable even while occupied',async()=>{
  const state=emptyBookingState();
  state.services.food={id:'food',ownerId:'provider',serviceTypeId:'quan-com',categoryId:'cat-food',categorySlug:'an-uong',eligible:true,enabled:false,publicEnabled:true,available:true,point:{lat:10.03,lng:105.77},limit:1,occupied:['req-active']};
  state.requests.pub={id:'pub',customerId:'customer',categoryId:'cat-food',serviceId:null,status:'PENDING_OFFERS',pickup:{lat:10.031,lng:105.771},destination:null,requirement:'Cần quán ăn mở cửa',createdAt:900,expiresAt:5000,cancelledAt:null};
  const service=new BookingService({transaction:action=>action(state,1000,DEFAULT_POLICY,{query:async()=>[{id:'provider'}]})} as any);
  const result=await service.snapshot('provider',3);
  expect(result.services.find((s:any)=>s.id==='food')?.publicRequestAvailable).toBe(true);
  expect(result.requests.find((r:any)=>r.id==='pub')?.eligibleServiceIds).toEqual(['food']);
 });
});

describe('Ride capacity reviewed with the service profile', () => {
 it('only enables the module at the approved capacity and preserves existing occupancy', async () => {
  const query = vi.fn(async (sql:string) => {
   if (sql.includes('CROSS JOIN users')) return [{owner_id:'owner', approval_status:'APPROVED', role:'USER'}];
   if (sql.includes("pub.connection_details")) return [{capacity_limit:2}];
   return [];
  });
  const service = new BookingService({transaction: action => action(emptyBookingState(), 1000, DEFAULT_POLICY, {query})} as any);
  await expect(service.configure('owner','service',{capacity:3,enabled:true})).rejects.toMatchObject({status:409});
  expect(query.mock.calls.some(([sql])=>sql.includes('INSERT INTO booking.capacity'))).toBe(false);
  await expect(service.configure('owner','service',{capacity:2,enabled:true})).resolves.toEqual({configured:true});
  expect(query.mock.calls.find(([sql])=>sql.includes('INSERT INTO booking.capacity'))?.[0]).toContain('DO NOTHING');
 });
});

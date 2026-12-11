import {describe,it,expect} from 'vitest';
import {BookingService} from './booking.service.js';
import {emptyBookingState,DEFAULT_POLICY} from './domain/booking.js';
const requestId='11111111-1111-4111-8111-111111111111';
function fixture(slug:string){
 const state=emptyBookingState();
 state.requests[requestId]={id:requestId,customerId:'customer',serviceId:'shop',categoryId:'food',status:'ACCEPTED',pickup:{lat:10,lng:105},destination:null,createdAt:1,expiresAt:2,cancelledAt:null};
 state.services.shop={id:'shop',ownerId:'provider',serviceTypeId:'fruit',eligible:true,enabled:false,available:false,point:{lat:10,lng:105},limit:1,occupied:[requestId]};
 const service=new BookingService({transaction:async(action:any)=>{const draft=structuredClone(state);const result=await action(draft,1000,DEFAULT_POLICY,{query:async(sql:string)=>sql.includes('SELECT c.slug')?[{slug}]:[{id:'actor'}]});Object.assign(state,draft);return result}} as any);
 return {state,service};
}
describe('category progress commands',()=>{
 it.each([['an-uong','READY'],['di-chuyen','ARRIVED']])('accepts the provider milestone for %s',async(slug,progress)=>{
  const {state,service}=fixture(slug);
  await service.command('provider','progress_ok_123',{type:'progress',requestId,progress,expectedStatus:'ACCEPTED'});
  expect(state.requests[requestId].progress).toBe(progress);expect(state.requests[requestId].status).toBe('ACCEPTED');expect(state.services.shop.occupied).toEqual([requestId]);
 });
 it('rejects incompatible categories, forged fields, non-participants and closed sessions',async()=>{
  const {state,service}=fixture('an-uong');const cmd={type:'progress',requestId,progress:'READY',expectedStatus:'ACCEPTED'};
  await expect(service.command('provider','wrong_stage_123',{...cmd,progress:'ARRIVED'})).rejects.toMatchObject({status:400});
  await expect(service.command('provider','forged_field_123',{...cmd,customerId:'customer'})).rejects.toMatchObject({status:400});
  await expect(service.command('customer','wrong_actor_123',cmd)).rejects.toMatchObject({status:403});
  state.requests[requestId].status='CANCELLED';
  await expect(service.command('provider','closed_stage_123',cmd)).rejects.toMatchObject({status:409});
  expect(state.requests[requestId].progress).toBeUndefined();
 });
});

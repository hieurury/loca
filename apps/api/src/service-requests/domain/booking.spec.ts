import { describe, it, expect, beforeEach } from 'vitest';
import { DEFAULT_POLICY, validBookingPolicy, emptyBookingState, executeBooking, expireBookingSearch, type BookingState, type BookingRequest, type Offer, type Booking, type BookingCommand } from './booking.js';

describe('Service Request business invariants', () => {
  let state: BookingState, seq: number;
  const t = 1_000_000, pickup = { lat: 10.03, lng: 105.77 };
  const service = (id: string, ownerId: string, limit = 1) => ({ id, ownerId, serviceTypeId: 'ride', eligible: true, enabled: true, publicEnabled: true, available: true, limit, occupied: [] as string[] });
  function run(actor: string, cmd: BookingCommand, at = t, key = `command_${++seq}`): any {
    // Mirrors durable transaction rollback: errors must not leak partial changes.
    const draft = structuredClone(state); const result = executeBooking(draft, actor, key, cmd, at); state = draft; return result;
  }
  const direct = (key?: string): BookingRequest => run('customer', { type: 'create', serviceId: 'car', serviceTypeId: 'ride', pickup }, t, key);
  const publicRequest = (): BookingRequest => run('customer', { type: 'create', serviceTypeId: 'ride', pickup });
  beforeEach(() => { seq = 0; state = emptyBookingState(); state.services.car = service('car', 'driver'); state.services.car2 = service('car2', 'driver2'); });

  it('allows a ride with pickup alone and lets the owner add or remove its optional destination before connection',()=>{
    state.services.car.categoryId='mobility';
    const r=run('customer',{type:'create',categoryId:'mobility',pickup,requirement:'Cần xe đón',durationSeconds:300});expect(r.destination).toBeNull();
    const added=run('customer',{type:'edit',requestId:r.id,pickup,requirement:'Cần xe đón',durationSeconds:300,destination:{lat:10.04,lng:105.78}});expect(added.destination).toEqual({lat:10.04,lng:105.78});
    run('driver',{type:'offer',requestId:r.id,serviceId:'car'});
    const cleared=run('customer',{type:'edit',requestId:r.id,pickup,requirement:'Cần xe đón',durationSeconds:300,destination:null});expect(cleared.destination).toBeNull();expect(Object.values(state.offers)[0]?.status).toBe('INVALIDATED');expect(cleared.expiresAt).toBe(r.expiresAt);
  });
  it('does not restore availability when a completed public connection is confirmed again', () => {
    state.services.car.categoryId = 'mobility';
    const request = run('customer', { type: 'create', categoryId: 'mobility', pickup });
    const offer = run('driver', { type: 'offer', requestId: request.id, serviceId: 'car' });
    run('customer', { type: 'select', offerId: offer.id });
    run('customer', { type: 'confirm', requestId: request.id }, t + 1);
    const completed = run('driver', { type: 'confirm', requestId: request.id }, t + 2);

    state.services.car.available = false;
    const repeated = run('driver', { type: 'confirm', requestId: request.id }, t + 3);
    expect(repeated).toEqual(completed);
    expect(state.services.car.available).toBe(false);
  });

  it('persists provider progress without ending the session or freeing capacity, rejects outsiders and stale commands',()=>{
    const r=direct();run('driver',{type:'accept',requestId:r.id});
    const cmd={type:'progress' as const,requestId:r.id,progress:'ARRIVED' as const,expectedStatus:'ACCEPTED' as const};
    expect(()=>run('customer',cmd)).toThrow('quyền');expect(()=>run('driver2',cmd)).toThrow('quyền');
    const result=run('driver',cmd,t+10,'progress_key_123');
    expect(result).toMatchObject({status:'ACCEPTED',progress:'ARRIVED',progressAt:t+10});
    expect(run('driver',cmd,t+20,'progress_key_123')).toEqual(result);
    expect(run('driver',cmd,t+30).progressAt).toBe(t+10);
    expect(state.services.car.occupied).toEqual([r.id]);
    expect(()=>run('driver',{...cmd,progress:'READY'})).toThrow('Tiến độ');
    run('customer',{type:'confirm',requestId:r.id});
    expect(state.requests[r.id].status).toBe('ACCEPTED');
    run('driver',{type:'confirm',requestId:r.id});
    expect(()=>run('driver',cmd)).toThrow('thay đổi');
  });
  it('losing online eligibility does not cancel the matched request or prevent participant completion',()=>{
    const r=direct();run('driver',{type:'accept',requestId:r.id});
    state.services.car.eligible=false;state.services.car.available=false;
    expect(state.requests[r.id].status).toBe('ACCEPTED');expect(state.services.car.occupied).toEqual([r.id]);
    run('customer',{type:'confirm',requestId:r.id});expect(state.requests[r.id].status).toBe('ACCEPTED');
    run('driver',{type:'confirm',requestId:r.id});expect(state.requests[r.id].status).toBe('COMPLETED');
    expect(()=>run('driver',{type:'ready',serviceId:'car'})).toThrow('điều kiện');
  });
  it('requires an owned live request and a nonblank refusal reason, persisted idempotently',()=>{
    const r=direct();
    for(const reason of ['', '   ', 'a'.repeat(1001)])expect(()=>run('driver',{type:'reject',requestId:r.id,reason})).toThrow('lý do');
    expect(state.requests[r.id].status).toBe('PENDING_ACCEPTANCE');
    expect(()=>run('driver2',{type:'reject',requestId:r.id,reason:'Không thể đón'})).toThrow('quyền');
    const cmd={type:'reject' as const,requestId:r.id,reason:'  Đang bảo dưỡng xe.  '};
    const result=run('driver',cmd,t+100,'refusal_key_123');
    expect(result).toMatchObject({status:'REJECTED',rejectionReason:'Đang bảo dưỡng xe.',rejectedAt:t+100});
    expect(run('driver',cmd,t+200,'refusal_key_123')).toEqual(result);
    expect(()=>run('driver',{...cmd,reason:'Lý do khác'},t+200,'refusal_key_123')).toThrow('Mã thao tác');
    expect(state.services.car.occupied).toEqual([]);
  });
  it('cannot refuse an expired or already accepted request',()=>{
    const r=direct();expect(()=>run('driver',{type:'reject',requestId:r.id,reason:'Không thể đón'},r.expiresAt)).toThrow('hết hạn');
    run('driver',{type:'accept',requestId:r.id});
    expect(()=>run('driver',{type:'reject',requestId:r.id,reason:'Không thể đón'})).toThrow('xử lý');
  });
  it('allows pre-match cancellation without a reason and records fallback cancellation metadata',()=>{
    const r=publicRequest();const result=run('customer',{type:'cancel',requestId:r.id,expectedStatus:'PENDING_OFFERS'});
    expect(result).toMatchObject({reason:'',afterMatching:false});
    expect(state.requests[r.id]).toMatchObject({
      status:'CANCELLED',
      cancelledBy:'customer',
      cancelledAfterMatching:false,
      cancellationReason:'Khách hàng chủ động hủy yêu cầu (không còn nhu cầu)',
    });
    const d=direct();run('driver',{type:'accept',requestId:d.id});
    expect(()=>run('customer',{type:'cancel',requestId:d.id,expectedStatus:'ACCEPTED'})).toThrow('lý do');
  });
  it('edits a live public request without resetting its start time and invalidates old offers',()=>{
    const r=publicRequest();const offer:Offer=run('driver',{type:'offer',requestId:r.id,serviceId:'car'});
    const edit={type:'edit' as const,requestId:r.id,requirement:'Cần xe 4 chỗ',pickup:{lat:10.031,lng:105.771},durationSeconds:600};
    expect(()=>run('other',edit)).toThrow('quyền');
    const result=run('customer',edit,t+10000);
    expect(result).toMatchObject({id:r.id,createdAt:t,expiresAt:t+600000,requirement:'Cần xe 4 chỗ',pickup:edit.pickup});
    expect(state.offers[offer.id].status).toBe('INVALIDATED');expect(Object.keys(state.bookings)).toEqual([]);
    expect(()=>run('customer',{type:'select',offerId:offer.id})).toThrow();
    expect(()=>run('customer',edit,t+600001)).toThrow('hết hạn');
  });
  it('direct matching, reversed confirmations, retry and automatic capacity release after meeting', () => {
    const r = direct(); run('driver', { type: 'accept', requestId: r.id });
    expect(() => direct()).toThrow('hết khả năng');
    state.services.car.available = false;
    state.services.car.operatingStatus = 'BUSY';
    run('driver', { type: 'confirm', requestId: r.id }, t + 10);
    expect(state.requests[r.id].status).toBe('ACCEPTED');
    run('customer', { type: 'confirm', requestId: r.id }, t + 20);
    expect(state.requests[r.id].status).toBe('COMPLETED');
    const b = state.bookings[r.id];
    run('customer', { type: 'confirm', requestId: r.id }, t + 30);
    expect(state.bookings[r.id]).toEqual(b);
    expect(state.services.car.occupied).toEqual([]);
    expect(state.services.car.available).toBe(true);
    expect(direct().status).toBe('PENDING_ACCEPTANCE');
  });
  it('public offer submission never creates booking and explicit selection has one winner', () => {
    const r = publicRequest(); const a: Offer = run('driver', { type: 'offer', requestId: r.id, serviceId: 'car' });
    const b: Offer = run('driver2', { type: 'offer', requestId: r.id, serviceId: 'car2' });
    expect(Object.keys(state.bookings)).toHaveLength(0);
    run('customer', { type: 'select', offerId: a.id });
    expect(() => run('customer', { type: 'select', offerId: b.id })).toThrow();
    expect(state.offers[b.id].status).toBe('INVALIDATED');
    expect(Object.keys(state.bookings)).toHaveLength(1);
  });
  it('rejecting and withdrawing offers leave public request open', () => {
    const r = publicRequest(); const a: Offer = run('driver', { type: 'offer', requestId: r.id, serviceId: 'car' });
    run('driver', { type: 'withdrawOffer', offerId: a.id });
    const b: Offer = run('driver2', { type: 'offer', requestId: r.id, serviceId: 'car2' });
    run('customer', { type: 'rejectOffer', offerId: b.id });
    expect(state.requests[r.id].status).toBe('PENDING_OFFERS');
    expect(() => run('customer', { type: 'select', offerId: a.id })).toThrow();
  });
  it('server decision at exact direct deadline cannot match even before expiration worker', () => {
    const r = direct(); expect(() => run('driver', { type: 'accept', requestId: r.id }, r.expiresAt)).toThrow('hết hạn');
    expect(state.services.car.occupied).toEqual([]); expect(state.bookings[r.id]).toBeUndefined();
  });
  it('offer expiry is capped by request and rejects selection at exact boundary', () => {
    const r = publicRequest(); const a: Offer = run('driver', { type: 'offer', requestId: r.id, serviceId: 'car' }, r.expiresAt - 1000);
    expect(a.expiresAt).toBe(r.expiresAt);
    expect(() => run('customer', { type: 'select', offerId: a.id }, a.expiresAt)).toThrow();
  });
  it('discovery timeout never cancels accepted booking', () => {
    const r = direct(); run('driver', { type: 'accept', requestId: r.id }); expireBookingSearch(state, r.expiresAt + 1);
    expect(state.requests[r.id].status).toBe('ACCEPTED'); expect(state.services.car.occupied).toContain(r.id);
  });
  it('cancelling before or after matching never automatically penalizes and disallows later acceptance', () => {
    const r = direct(); run('customer', { type: 'cancel', requestId: r.id, reason: 'Đổi kế hoạch', expectedStatus: 'PENDING_ACCEPTANCE' });
    expect(state.cancellations[r.id].afterMatching).toBe(false);
    expect(() => run('driver', { type: 'accept', requestId: r.id })).toThrow();
    const r2 = direct(); run('driver', { type: 'accept', requestId: r2.id });
    state.services.car.available = false;
    state.services.car.operatingStatus = 'BUSY';
    run('driver', { type: 'cancel', requestId: r2.id, reason: 'Sự cố', expectedStatus: 'ACCEPTED' });
    expect(state.cancellations[r2.id].afterMatching).toBe(true); expect(state.services.car.occupied).toEqual([]);
    expect(state.services.car.available).toBe(true);
  });
  it('guest and unrelated account cannot match, confirm or access position command', () => {
    expect(() => run('', { type: 'create', serviceTypeId: 'ride', pickup })).toThrow('đăng nhập');
    const r = direct(); expect(() => run('outsider', { type: 'accept', requestId: r.id })).toThrow();
    run('driver', { type: 'accept', requestId: r.id });
    expect(() => run('outsider', { type: 'confirm', requestId: r.id })).toThrow();
    expect(() => run('outsider', { type: 'position', requestId: r.id, point: pickup })).toThrow();
  });
  it('private positions stop and are removed on completion or cancellation', () => {
    const r = direct(); run('driver', { type: 'accept', requestId: r.id }); run('driver', { type: 'position', requestId: r.id, point: pickup });
    run('customer', { type: 'confirm', requestId: r.id }); run('driver', { type: 'confirm', requestId: r.id });
    expect(state.positions[r.id]).toBeUndefined();
    expect(() => run('driver', { type: 'position', requestId: r.id, point: pickup })).toThrow();
    expect(() => run('customer', { type: 'cancel', requestId: r.id, reason: 'Late', expectedStatus: 'ACCEPTED' })).toThrow();
  });
  it('canonical idempotency replays original response and rejects reused key with different payload', () => {
    const r = direct('same_key_123'); const again = direct('same_key_123'); expect(again).toEqual(r);
    expect(Object.keys(state.requests)).toHaveLength(1);
    expect(() => run('customer', { type: 'create', serviceId: 'car2', serviceTypeId: 'ride', pickup }, t, 'same_key_123')).toThrow('nội dung khác');
  });
  it('capacity is per service and supports more than one booking', () => {
    state.services.car.limit = 2;
    const a = direct(), b = direct(), c = direct();
    run('driver', { type: 'accept', requestId: a.id }); run('driver', { type: 'accept', requestId: b.id });
    expect(() => run('driver', { type: 'accept', requestId: c.id })).toThrow();
    expect(state.bookings[c.id]).toBeUndefined();
    expect(() => run('driver', { type: 'ready', serviceId: 'car' })).toThrow('chưa xác nhận');
    expect(state.services.car2.occupied).toEqual([]);
  });
  it('invalid coordinates and unapproved public duration cannot be stored', () => {
    expect(() => run('customer', { type: 'create', serviceTypeId: 'ride', pickup: { lat: 91, lng: 0 } })).toThrow();
    expect(() => run('customer', { type: 'create', serviceTypeId: 'ride', pickup, durationSeconds: 59 })).toThrow();
    expect(Object.keys(state.requests)).toHaveLength(0);
  });
  it('releasing completed capacity retains another active connection', () => {
    state.services.car.limit=2;
    const a=direct(),b=direct();run('driver',{type:'accept',requestId:a.id});run('driver',{type:'accept',requestId:b.id});
    run('customer',{type:'confirm',requestId:a.id});run('driver',{type:'confirm',requestId:a.id});
    run('driver',{type:'ready',serviceId:'car'});
    expect(state.services.car.occupied).toEqual([b.id]);expect(state.requests[b.id].status).toBe('ACCEPTED');
  });
  it('stopping location sharing removes only the authenticated participant and command history holds no coordinates',()=>{
    const r=direct();run('driver',{type:'accept',requestId:r.id});
    run('driver',{type:'position',requestId:r.id,point:{lat:11.123456,lng:106.123456},source:'gps'},t,'gps_command_key');
    run('customer',{type:'position',requestId:r.id,point:pickup});
    run('driver',{type:'stopPosition',requestId:r.id});
    expect(state.positions[r.id].driver).toBeUndefined();expect(state.positions[r.id].customer).toBeDefined();
    expect(JSON.stringify(state.commands)).not.toContain('11.123456');
    expect(()=>run('outsider',{type:'stopPosition',requestId:r.id})).toThrow();
  });
  it('a stale cancellation cannot silently cross the matching boundary',()=>{
    const r=direct();run('driver',{type:'accept',requestId:r.id});
    expect(()=>run('customer',{type:'cancel',requestId:r.id,expectedStatus:'PENDING_ACCEPTANCE',reason:'Old screen'})).toThrow();
    expect(state.requests[r.id].status).toBe('ACCEPTED');expect(state.cancellations[r.id]).toBeUndefined();
  });
  it('policy rejects non-finite, fractional and inconsistent windows',()=>{
    expect(validBookingPolicy(DEFAULT_POLICY)).toBe(true);
    for(const patch of [{directSeconds:NaN},{restrictionMinutes:Infinity},{violationThreshold:1.5},{publicMinSeconds:901},{offerSeconds:0}])expect(validBookingPolicy({...DEFAULT_POLICY,...patch})).toBe(false);
  });

});

describe('Public parent-category requests',()=>{
 it('matches providers across different child types in the selected parent category',()=>{
  const state=emptyBookingState(),now=1000000;
  state.services.food={id:'food',ownerId:'provider',serviceTypeId:'bakery',categoryId:'food-category',eligible:true,enabled:false,publicEnabled:false,available:true,limit:1,occupied:[]};
  const request=executeBooking(state,'customer','create-key-001',{type:'create',categoryId:'food-category',pickup:{lat:10,lng:105},requirement:'Cần đồ ăn mang đến',durationSeconds:300},now,DEFAULT_POLICY) as BookingRequest;
  expect(request.serviceTypeId).toBeUndefined();expect(request.categoryId).toBe('food-category');
  expect(() => executeBooking(state,'provider','offer-key-001',{type:'offer',requestId:request.id,serviceId:'food'},now+1,DEFAULT_POLICY)).toThrow('Dịch vụ không nhận yêu cầu');
  state.services.food.publicEnabled = true;
  const offer=executeBooking(state,'provider','offer-key-001',{type:'offer',requestId:request.id,serviceId:'food'},now+1,DEFAULT_POLICY) as Offer;
  state.services.food.publicEnabled = false;
  expect(() => executeBooking(state,'customer','select-key-001',{type:'select',offerId:offer.id},now+2,DEFAULT_POLICY)).toThrow('Dịch vụ không nhận yêu cầu');
  state.services.food.publicEnabled = true;
  executeBooking(state,'customer','select-key-001',{type:'select',offerId:offer.id},now+2,DEFAULT_POLICY);
  expect(state.requests[request.id].status).toBe('ACCEPTED');
  executeBooking(state,'customer','confirm-customer-001',{type:'confirm',requestId:request.id},now+3,DEFAULT_POLICY);
  expect(state.requests[request.id].status).toBe('ACCEPTED');
  executeBooking(state,'provider','confirm-provider-001',{type:'confirm',requestId:request.id},now+4,DEFAULT_POLICY);
  expect(state.requests[request.id].status).toBe('COMPLETED');expect(state.services.food.occupied).toEqual([]);expect(state.services.food.available).toBe(true);
 });
 it('rejects a provider from another parent category',()=>{
  const state=emptyBookingState(),now=1000000;
  state.services.car={id:'car',ownerId:'provider',serviceTypeId:'taxi',categoryId:'travel',eligible:true,enabled:true,available:true,limit:1,occupied:[]};
  const r=executeBooking(state,'customer','create-key-001',{type:'create',categoryId:'food',pickup:{lat:10,lng:105},requirement:'Cần đồ ăn',durationSeconds:300},now,DEFAULT_POLICY) as BookingRequest;
  expect(()=>executeBooking(state,'provider','offer-key-001',{type:'offer',requestId:r.id,serviceId:'car'},now+1,DEFAULT_POLICY)).toThrow();
 });
 it('rejects mixing parent-category demand with a direct service',()=>{
  expect(()=>executeBooking(emptyBookingState(),'customer','create-key-001',{type:'create',categoryId:'food',serviceTypeId:'bakery',pickup:{lat:10,lng:105}},1000000,DEFAULT_POLICY)).toThrow();
 });
 it('allows an-uong services to accept concurrent public requests beyond single-slot limit',()=>{
  const state=emptyBookingState(),now=1000000;
  state.services.food={id:'food',ownerId:'provider',serviceTypeId:'quan-com',categoryId:'cat-food',categorySlug:'an-uong',eligible:true,enabled:false,publicEnabled:true,available:true,limit:1,occupied:[]};
  const r1=executeBooking(state,'cust-1','create-food-001',{type:'create',categoryId:'cat-food',pickup:{lat:10,lng:105},requirement:'Cần đặt 2 phần cơm',durationSeconds:300},now,DEFAULT_POLICY) as BookingRequest;
  const o1=executeBooking(state,'provider','offer-food-001',{type:'offer',requestId:r1.id,serviceId:'food'},now+1,DEFAULT_POLICY) as Offer;
  executeBooking(state,'cust-1','select-food-001',{type:'select',offerId:o1.id},now+2,DEFAULT_POLICY);
  expect(state.requests[r1.id].status).toBe('ACCEPTED');
  expect(state.services.food.occupied).toEqual([r1.id]);

  const r2=executeBooking(state,'cust-2','create-food-002',{type:'create',categoryId:'cat-food',pickup:{lat:10.001,lng:105.001},requirement:'Cần 1 phần bún bò',durationSeconds:300},now+3,DEFAULT_POLICY) as BookingRequest;
  const o2=executeBooking(state,'provider','offer-food-002',{type:'offer',requestId:r2.id,serviceId:'food'},now+4,DEFAULT_POLICY) as Offer;
  executeBooking(state,'cust-2','select-food-002',{type:'select',offerId:o2.id},now+5,DEFAULT_POLICY);
  expect(state.requests[r2.id].status).toBe('ACCEPTED');
  expect(state.services.food.occupied).toEqual([r1.id,r2.id]);
 });
});

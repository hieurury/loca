import { describe, it, expect, beforeEach } from 'vitest';
import { DEFAULT_POLICY, validBookingPolicy, emptyBookingState, executeBooking, expireBookingSearch, type BookingState, type BookingRequest, type Offer, type Booking, type BookingCommand } from './booking.js';

describe('Service Request business invariants', () => {
  let state: BookingState, seq: number;
  const t = 1_000_000, pickup = { lat: 10.03, lng: 105.77 };
  const service = (id: string, ownerId: string, limit = 1) => ({ id, ownerId, serviceTypeId: 'ride', eligible: true, enabled: true, available: true, limit, occupied: [] as string[] });
  function run(actor: string, cmd: BookingCommand, at = t, key = `command_${++seq}`): any {
    // Mirrors durable transaction rollback: errors must not leak partial changes.
    const draft = structuredClone(state); const result = executeBooking(draft, actor, key, cmd, at); state = draft; return result;
  }
  const direct = (key?: string): BookingRequest => run('customer', { type: 'create', serviceId: 'car', serviceTypeId: 'ride', pickup }, t, key);
  const publicRequest = (): BookingRequest => run('customer', { type: 'create', serviceTypeId: 'ride', pickup });
  beforeEach(() => { seq = 0; state = emptyBookingState(); state.services.car = service('car', 'driver'); state.services.car2 = service('car2', 'driver2'); });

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
  it('allows pre-match cancellation without a reason but keeps the matched requirement',()=>{
    const r=publicRequest();const result=run('customer',{type:'cancel',requestId:r.id,expectedStatus:'PENDING_OFFERS'});
    expect(result).toMatchObject({reason:'',afterMatching:false});expect(state.requests[r.id].status).toBe('CANCELLED');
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
  it('direct matching, reversed confirmations, retry and occupied capacity after meeting', () => {
    const r = direct(); run('driver', { type: 'accept', requestId: r.id });
    run('driver', { type: 'confirm', requestId: r.id }, t + 10);
    expect(state.requests[r.id].status).toBe('ACCEPTED');
    run('customer', { type: 'confirm', requestId: r.id }, t + 20);
    expect(state.requests[r.id].status).toBe('COMPLETED');
    const b = state.bookings[r.id];
    run('customer', { type: 'confirm', requestId: r.id }, t + 30);
    expect(state.bookings[r.id]).toEqual(b);
    expect(() => direct()).toThrow('hết khả năng');
    run('driver', { type: 'ready', serviceId: 'car' });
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
    run('driver', { type: 'cancel', requestId: r2.id, reason: 'Sự cố', expectedStatus: 'ACCEPTED' });
    expect(state.cancellations[r2.id].afterMatching).toBe(true); expect(state.services.car.occupied).toEqual([]);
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

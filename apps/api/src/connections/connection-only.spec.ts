import {describe,it,expect,vi} from 'vitest';
import {createSession,transition,validateCommand,type Session,type Context} from './connection.domain.js';
import {ConnectionsService,project} from './connections.service.js';
const customer='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',owner='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',other='cccccccc-cccc-4ccc-8ccc-cccccccccccc',serviceId='11111111-1111-4111-8111-111111111111';
const now='2026-11-10T10:00:00.000Z';
const context=(id=customer):Context=>({actor:{id,admin:false},now,service:{id:serviceId,ownerId:owner,eligible:true}});
const create=(direct=true)=>createSession({type:'createCollection',...(direct?{serviceId}:{}),summary:'Hai phần trái cây',pickup:{lat:10,lng:105},dropoff:{lat:11,lng:106},pickupAddress:'Tiệm trái cây',dropoffAddress:'Địa chỉ khách',terms:'Nhận lúc 17h; phí thỏa thuận 20.000đ'},direct?context():{...context(),service:undefined});
const act=(s:Session,type:string,id=owner,extra={})=>transition(s,validateCommand({type,sessionId:s.id,expectedVersion:s.version,...extra}),context(id));
describe('connection-only transport',()=>{
 it('creates a bounded connection and snapshots the direct agreement',()=>{const s=act(create(),'accept');expect(s.details.workflow).toBe('CONNECTION_ONLY');expect(s.details.providerBusy).toBe(true);expect(s.acceptedTerms).toContain('20.000đ');});
 it('public selection preserves the offer and invalidates alternatives',()=>{let s=create(false);s=act(s,'offer',owner,{serviceId,terms:'Phí 25.000đ, tới sau 5 phút'});s=act(s,'selectOffer',customer,{offerId:s.offers[0]!.id});expect(s.acceptedTerms).toBe('Phí 25.000đ, tới sau 5 phút');expect(s.details.providerBusy).toBe(true);});
 for(const command of ['resolve','cancel'])it(`rejects operational command ${command} after connection`,()=>{const s=act(create(),'accept');expect(()=>act(s,command,owner,{...(['cancel','resolve'].includes(command)?{reason:'Lý do'}:{})})).toThrow();});
 it('checks handoff proximity, closes at delivery and separately confirms receipt',()=>{
  const accepted=act(create(),'accept');
  expect(()=>act(accepted,'pickedUp',customer)).toThrow();
  expect(()=>act(accepted,'delivered')).toThrow();
  const sample={accuracy:12,capturedAt:Date.parse(now)};
  expect(()=>act(accepted,'pickedUp',owner,{location:{lat:10.1,lng:105,...sample}})).toThrow('150 m');
  expect(()=>act(accepted,'pickedUp',owner,{location:{lat:10,lng:105,...sample,capturedAt:Date.parse(now)-120000}})).toThrow('GPS mới');
  const picked=act(accepted,'pickedUp',owner,{location:{lat:10,lng:105,...sample}});
  expect(picked.status).toBe('PICKED_UP');
  expect(picked.details.pickedUpAt).toBe(now);
  expect(act(picked,'message',customer,{text:'Đang chờ hàng'}).status).toBe('PICKED_UP');
  const delivered=act(picked,'delivered',owner,{location:{lat:11,lng:106,...sample}});
  expect(delivered.status).toBe('DELIVERED');
  expect(delivered.details.providerBusy).toBe(false);
  expect(delivered.details.confirmBy).toBe('2026-11-13T10:00:00.000Z');
  expect(delivered.details.deliveryCheck).toEqual({checkedAt:now,distanceMeters:0,accuracyMeters:12});
  expect(()=>act(delivered,'message',customer,{text:'Sau khi giao'})).toThrow();
  expect(()=>act(delivered,'endConnection',owner,{reason:'Đã đóng'})).toThrow();
  expect(()=>act(delivered,'confirmReceived',owner)).toThrow();
  const completed=act(delivered,'confirmReceived',customer);
  expect(completed.status).toBe('COMPLETED');
  expect(completed.details).toMatchObject({pickedUpAt:now,deliveredAt:now});
  expect(completed.details.providerBusy).toBe(false);
  expect(()=>act(completed,'message',customer,{text:'Phiên đã đóng'})).toThrow();
  expect(act(picked,'endConnection',customer,{reason:'Dừng trao đổi'}).status).toBe('COMPLETED');
 });
 for(const actor of [customer,owner])it(`lets participant ${actor} close without claiming delivery and automatically releases provider`,()=>{const s=act(act(create(),'accept'),'endConnection',actor,{reason:'Đã trao đổi xong'});expect(s.status).toBe('COMPLETED');expect(s.details.endReason).toBe('Đã trao đổi xong');expect(s.details.providerBusy).toBe(false);expect(()=>act(s,'setAvailable',customer)).toThrow();expect(()=>act(s,'message',customer,{text:'Sau đóng'})).toThrow();});
 it('checks role, stage, version and end reason',()=>{const pending=create(),s=act(pending,'accept');expect(()=>act(s,'setAvailable')).toThrow();expect(()=>act(s,'endConnection',other,{reason:'x'})).toThrow();expect(()=>act(s,'endConnection',owner,{reason:' '})).toThrow();expect(()=>act(pending,'endConnection',customer,{reason:'x'})).toThrow();expect(()=>transition(s,{type:'endConnection',expectedVersion:1,reason:'x'},context(owner))).toThrow();});
 it('allows cancellation before connection and private messages only after connection',()=>{const p=create();expect(act(p,'cancel',customer).status).toBe('CANCELLED');expect(()=>act(p,'message',customer,{text:'private'})).toThrow();const s=act(p,'accept');expect(act(s,'message',customer,{text:'Liên hệ trong phòng'}).status).toBe('ACCEPTED');expect(()=>act(s,'message',other,{text:'private'})).toThrow();expect(project(s,other)).not.toHaveProperty('acceptedTerms');});
 it('records pickup for persisted sessions without the workflow marker',()=>{
  const s=create();
  delete s.details.workflow;
  const picked=act(act(s,'accept'),'pickedUp');
  expect(picked.status).toBe('PICKED_UP');
  expect(picked.details.pickedUpAt).toBe(now);
 });
 it('accepts a fresh shared measurement near pickup and rejects stale or inaccurate measurements', () => {
  const session = act(create(), 'accept');
  const shared = {lat: 10.0009, lng: 105, accuracy: 12, reportedAt: Date.parse(now)};
  const command = {type: 'pickedUp', expectedVersion: session.version};
  const withLocation = (sample: typeof shared) => transition(session, command, {...context(owner), sharedHandoffLocation: sample});

  expect(withLocation(shared).details.pickupCheck).toMatchObject({source: 'SHARED_SERVICE', distanceMeters: 100});
  expect(() => withLocation({...shared, reportedAt: shared.reportedAt - 60_001})).toThrow('GPS mới');
  expect(() => withLocation({...shared, accuracy: 101})).toThrow('Sai số GPS');
  expect(() => withLocation({...shared, lat: 10.002})).toThrow('150 m');
 });

 it('looks up shared location only for the assigned provider and service', async () => {
  const session = act(create(), 'accept');
  const query = vi.fn().mockResolvedValue([{lat: 10, lng: 105, accuracy: 10, reportedAt: new Date(now)}]);
  const service = Object.create(ConnectionsService.prototype);
  const command = { type: 'pickedUp', expectedVersion: session.version };

  await expect(service.sharedHandoffLocation({query}, customer, session, command)).resolves.toBeUndefined();
  await expect(service.sharedHandoffLocation({query}, owner, session, {...command, expectedVersion: 1})).resolves.toBeUndefined();
  expect(query).not.toHaveBeenCalled();
  await expect(service.sharedHandoffLocation({query}, owner, session, command)).resolves.toEqual({lat: 10, lng: 105, accuracy: 10, reportedAt: Date.parse(now)});
  expect(query.mock.calls[0]![1]).toEqual([serviceId, owner]);
 });
 it('uses a transaction-scoped owner lock for admission and queries busy across profiles',async()=>{const query=vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([{busy:true}]);const service=Object.create(ConnectionsService.prototype);expect(await service.collectionBusy({query},owner,true)).toBe(true);expect(query.mock.calls[0]![1]).toEqual([`collection-provider:${owner}`]);expect(query.mock.calls[0]![0]).toContain('pg_advisory_xact_lock');expect(query.mock.calls[1]![0]).toContain('provider_id=$1');expect(query.mock.calls[1]![0]).not.toContain('providerBusy');});
});

it('ignores obsolete busy flags in completed history without rewriting it',()=>{
 const s=act(act(create(),'accept'),'endConnection',owner,{reason:'Đã trao đổi'});s.details.providerBusy=true;
 expect((project(s,owner).details as any).providerBusy).toBe(false);expect(s.details.providerBusy).toBe(true);
});

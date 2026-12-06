import {describe,it,expect,vi} from 'vitest';
import {ConnectionsService} from './connections.service.js';
describe('automatic collection expiration',()=>{
 it('persists cancellation reason, invalidates offers and records one automatic event',async()=>{
  const data={id:'s',serviceId:'service',customerId:'customer',status:'PENDING',version:1,offers:[{status:'PENDING'}]};
  const query=vi.fn().mockResolvedValueOnce([{data}]).mockResolvedValue([]);
  const service=Object.create(ConnectionsService.prototype);
  await service.expirePending({query},'2026-11-03T12:01:00.000Z');
  expect(query.mock.calls[0]![0]).toContain('FOR UPDATE SKIP LOCKED');
  const persisted=JSON.parse(query.mock.calls[1]![1][3]);expect(persisted).toMatchObject({status:'CANCELLED',version:2,cancellationReason:'Dịch vụ không phản hồi',offers:[{status:'INVALIDATED'}]});
  expect(query.mock.calls[2]![0]).toContain("'expired'");
 });
 it('records an expired preorder separately from a manual cancellation', async () => {
  const data = {id:'s', kind:'PREORDER', serviceId:'shop', customerId:'customer', status:'PENDING', version:1, offers:[]};
  const query = vi.fn().mockResolvedValueOnce([{data}]).mockResolvedValue([]);
  const service = Object.create(ConnectionsService.prototype);
  const now = '2026-11-03T12:05:00.000Z';
  await service.expirePending({query}, now);
  expect(query.mock.calls[0]![1]).toEqual([now, 300]);
  expect(JSON.parse(query.mock.calls[1]![1][3])).toMatchObject({
    status:'CANCELLED', expiredAt:now, cancellationReason:'Quán chưa phản hồi khi hết hạn xác nhận',
  });
  expect(query.mock.calls[2]![0]).toContain("'expired'");
 });
 it('uses a public expiry reason when there is no selected service',async()=>{
  const data={id:'s',customerId:'customer',status:'PENDING',version:1,offers:[]};
  const query=vi.fn().mockResolvedValueOnce([{data}]).mockResolvedValue([]);
  const service=Object.create(ConnectionsService.prototype);
  await service.expirePending({query},'2026-11-03T12:10:00.000Z');
  expect(JSON.parse(query.mock.calls[1]![1][3]).cancellationReason).toBe('Hết thời hạn công khai');
 });
})

it('automatically completes due deliveries and leaves a newly reported delivery open for review',async()=>{
 const first={id:'due',customerId:'customer',version:4,status:'DELIVERED',details:{}};
 const second={...first,id:'reported'};
 const query=vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([{data:first},{data:second}])
  .mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([{exists:1}]);
 const service=Object.create(ConnectionsService.prototype);
 await service.completeDelivered({query},'2026-11-13T12:00:00.000Z');
 expect(query.mock.calls[1]![0]).toContain("interval '72 hours'");
 expect(query.mock.calls[1]![0]).toContain('FOR UPDATE OF s SKIP LOCKED');
 expect(JSON.parse(query.mock.calls[3]![1][2])).toMatchObject({status:'COMPLETED',version:5,details:{completionMethod:'AUTO',providerBusy:false}});
 expect(query.mock.calls[4]![0]).toContain("'autoComplete'");
 expect(query).toHaveBeenCalledTimes(6);
});

it('automatically completes due ready preorders and leaves a newly reported preorder open for review', async () => {
 const first = { id: 'due-food', kind: 'PREORDER', customerId: 'customer', providerId: 'shop', version: 3, status: 'READY', details: {} };
 const second = { ...first, id: 'reported-food' };
 const query = vi.fn()
  .mockResolvedValueOnce([{ data: first }, { data: second }])
  .mockResolvedValueOnce([])
  .mockResolvedValueOnce([])
  .mockResolvedValueOnce([])
  .mockResolvedValueOnce([{ exists: 1 }]);
 const service = Object.create(ConnectionsService.prototype);
 const now = '2026-12-03T04:00:00.000Z';
 await service.completeReadyPreorders({ query }, now);
 expect(query.mock.calls[0]![0]).toContain("s.kind='PREORDER' AND s.status='READY'");
 expect(query.mock.calls[0]![0]).toContain("interval '72 hours'");
 expect(query.mock.calls[0]![0]).toContain('FOR UPDATE OF s SKIP LOCKED');
 expect(JSON.parse(query.mock.calls[2]![1][2])).toMatchObject({
  status: 'READY',
  version: 4,
  details: { receivedAt: now, completionMethod: 'AUTO' },
 });
 expect(query.mock.calls[3]![0]).toContain("'autoComplete'");
 expect(query).toHaveBeenCalledTimes(5);
});

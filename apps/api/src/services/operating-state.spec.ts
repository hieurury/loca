import { describe, it, expect, vi } from 'vitest';
import { ServicesService } from './services.service.js';
import { ServiceEntity } from './entities/service.entity.js';
function fixture(category = 'di-chuyen', occupied = 0) {
  const record = {
    id: 'shop',
    ownerId: 'owner',
    approvalStatus: 'APPROVED',
    isActive: false,
  };
  const presence = { status: 'OFFLINE' };
  const heartbeat = vi.fn(async () => ({ serviceIds: ['shop'] })),
    stop = vi.fn(async () => {}),
    save = vi.fn(async (v: any) => v);
  const service = Object.assign(Object.create(ServicesService.prototype), {
    serviceRepo: { findOne: async () => record, save },
    presenceRepo: { findOne: async () => presence, save },
    dataSource: {
      query: async () => [{ categorySlug: category, occupied, capacity: 1 }],
    },
    onlinePresence: { heartbeat, stop },
    trackingGateway: { broadcastServiceStatusChanged: vi.fn() },
  });
  const query = vi.fn(async (sql: string) => sql.includes('AS pending') ? [{pending:false}] : [{categorySlug:category,occupied,capacity:1}]);
  service.dataSource.query = query;
  service.dataSource.transaction = async (action:any) => action({query:(...args:any[])=>service.dataSource.query(...args),getRepository:(entity:any)=>entity===ServiceEntity ? service.serviceRepo : service.presenceRepo});
  return { service, record, presence, heartbeat, stop, save, query };
}
describe('serving state separate from online permission', () => {
  it('new entities default offline, approval without existing presence also initializes OFFLINE', async () => {
    expect(new ServiceEntity().isActive).toBe(false);
    const f = fixture();
    f.record.approvalStatus = 'PENDING';
    Object.assign(f.service, {
      profileRepo: { findOne: async () => null },
      presenceRepo: {
        findOne: async () => null,
        create: (v: any) => v,
        save: f.save,
      },
      writeAuditLog: async () => {},
    });
    await f.service.approveService('shop', 'admin');
    expect(f.save).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'OFFLINE' }),
    );
    expect(f.heartbeat).not.toHaveBeenCalled();
  });
  it('pause remains online and does not change approval', async () => {
    const f = fixture();
    await f.service.updateOperatingStatus('shop', 'owner', {
      status: 'PAUSED',
    } as any);
    expect(f.record.isActive).toBe(true);
    expect(f.presence.status).toBe('PAUSED');
    expect(f.record.approvalStatus).toBe('APPROVED');
    expect(f.heartbeat).toHaveBeenCalledWith('owner');
  });
  it('refuses contradictory and empty updates without writes', async () => {
    const f = fixture();
    for (const dto of [
      {},
      { isActive: false, status: 'BUSY' },
      { isActive: true, status: 'OFFLINE' },
    ])
      await expect(
        f.service.updateOperatingStatus('shop', 'owner', dto as any),
      ).rejects.toMatchObject({ status: 400 });
    expect(f.save).not.toHaveBeenCalled();
  });
  it('cannot force full transport AVAILABLE, but can go online BUSY without canceling requests', async () => {
    const f = fixture('di-chuyen', 1);
    await expect(
      f.service.updateOperatingStatus('shop', 'owner', {
        status: 'AVAILABLE',
      } as any),
    ).rejects.toMatchObject({ status: 400 });
    await f.service.updateOperatingStatus('shop', 'owner', { isActive: true });
    expect(f.presence.status).toBe('BUSY');
    expect(f.record.isActive).toBe(true);
  });
  it('full food capacity cannot be overwritten with an immediate serving state', async () => {
    const f = fixture('an-uong', 1);
    await expect(
      f.service.updateOperatingStatus('shop', 'owner', {
        status: 'AVAILABLE',
      } as any),
    ).rejects.toMatchObject({ status: 400 });
    expect(f.save).not.toHaveBeenCalled();
  });
  it('crowded food still has its explicit BUSY state and owner permission checks', async () => {
    const f = fixture('an-uong');
    await expect(
      f.service.updateOperatingStatus('shop', 'stranger', {
        status: 'BUSY',
      } as any),
    ).rejects.toMatchObject({ status: 403 });
    await f.service.updateOperatingStatus('shop', 'owner', {
      status: 'BUSY',
    } as any);
    expect(f.presence.status).toBe('BUSY');
    expect(f.heartbeat).toHaveBeenCalledWith('owner');
  });
});

it('cannot force delivery AVAILABLE while an owner connection is active, even with larger generic capacity',async()=>{
 const f=fixture('van-chuyen');f.service.dataSource.query=async()=>[{categorySlug:'van-chuyen',occupied:0,capacity:10,deliveryBusy:true}];
 await expect(f.service.updateOperatingStatus('shop','owner',{status:'AVAILABLE'})).rejects.toMatchObject({status:400});expect(f.save).not.toHaveBeenCalled();
});


describe('pending matching protects owner availability',()=>{
 for(const dto of [{isActive:false},{status:'PAUSED'},{status:'BUSY'}])it(`refuses ${JSON.stringify(dto)} while a live direct request or offer is pending`,async()=>{
  const f=fixture('sua-chua-cuu-ho');
  f.query.mockImplementation(async(sql:string)=>sql.includes('AS pending')?[{pending:true}]:[]);
  await expect(f.service.updateOperatingStatus('shop','owner',dto as any)).rejects.toMatchObject({status:409});
  expect(f.save).not.toHaveBeenCalled();expect(f.stop).not.toHaveBeenCalled();expect(f.heartbeat).not.toHaveBeenCalled();
  const calls=f.query.mock.calls.map(c=>c[0]);expect(calls.indexOf('SELECT pg_advisory_xact_lock(830121)')).toBeLessThan(calls.findIndex(c=>c.includes('AS pending')));
 });
 it('allows offline after pending requests expire or become accepted',async()=>{
  const f=fixture('sua-chua-cuu-ho',1);
  await f.service.updateOperatingStatus('shop','owner',{isActive:false});
  expect(f.presence.status).toBe('OFFLINE');expect(f.stop).toHaveBeenCalledWith(['shop']);
 });
 it('locks two-sided service status while a connection is active and clears stale stored occupancy when switching to AVAILABLE',async()=>{
  const busy=fixture('sua-chua-cuu-ho',1);
  await expect(busy.service.updateOperatingStatus('shop','owner',{status:'PAUSED'} as any)).rejects.toMatchObject({status:400});
  expect(busy.save).not.toHaveBeenCalled();

  const stale=fixture('di-chuyen',0);
  stale.presence.status='BUSY';
  stale.query.mockImplementation(async(sql:string)=>{
   if(sql.includes('AS pending'))return [{pending:false}];
   if(sql.includes('hasStoredOccupied'))return [{categorySlug:'di-chuyen',occupied:0,capacity:1,hasStoredOccupied:true,deliveryBusy:false}];
   return [];
  });
  await stale.service.updateOperatingStatus('shop','owner',{status:'AVAILABLE'} as any);
  expect(stale.presence.status).toBe('AVAILABLE');
  expect(stale.query.mock.calls.some(([sql])=>sql.includes(`UPDATE booking.capacity SET occupied='[]'::jsonb`))).toBe(true);
  expect(stale.query.mock.calls.some(([sql])=>sql.includes(`UPDATE public.service_module_configs SET config_data`))).toBe(true);
 });
});

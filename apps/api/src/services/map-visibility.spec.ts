import { describe, expect, it, vi } from 'vitest';
import { ServicesService } from './services.service.js';
import { AdminService } from '../admin/admin.service.js';

describe('Map service visibility', () => {
  it('filters inactive services before nearby ordering and limit', async () => {
    const query = vi.fn().mockResolvedValue([]);
    const service = Object.assign(Object.create(ServicesService.prototype), { dataSource: { query } });
    await service.getNearbyServices({ lat: 10, lng: 105 });
    expect(query.mock.calls[0][0]).toMatch(/WHERE[\s\S]*s\.is_active = true[\s\S]*ORDER BY[\s\S]*LIMIT/);
  });
  it('uses the same active filter for search results and pagination count', async () => {
    const query = vi.fn().mockResolvedValueOnce([{ total: 0 }]).mockResolvedValueOnce([]);
    const service = Object.assign(Object.create(ServicesService.prototype), { dataSource: { query } });
    await service.searchServices({ q: 'taxi' });
    for (const [sql] of query.mock.calls) expect(sql).toContain('AND s.is_active = true');
  });
  it('turning off broadcasts visibility without discarding the last location', async () => {
    const presence = { status: 'AVAILABLE', liveLocation: 'last-reported-point', locationUpdatedAt: new Date() };
    const broadcastServiceStatusChanged = vi.fn();
    const service = Object.assign(Object.create(ServicesService.prototype), {
      serviceRepo: { findOne: async () => ({ ownerId: 'owner', approvalStatus: 'APPROVED', isActive: true }), save: async () => undefined },
      presenceRepo: { findOne: async () => presence, save: async (value: any) => value },
      trackingGateway: { broadcastServiceStatusChanged },
    });
    service.dataSource={transaction:async(action:any)=>action({query:async()=>[{pending:false}],getRepository:(entity:any)=>entity.name==='ServiceEntity'?service.serviceRepo:service.presenceRepo})};
    await service.updateOperatingStatus('service', 'owner', { isActive: false });
    expect(presence.liveLocation).toBe('last-reported-point');
    expect(broadcastServiceStatusChanged).toHaveBeenCalledWith({ serviceId: 'service', status: 'OFFLINE', isActive: false });
  });
  it('keeps inactive admin results and uses last reported position even when sharing is off', async () => {
    const builder: any = {};
    for (const name of ['select', 'from', 'leftJoin', 'where', 'andWhere', 'offset', 'limit', 'orderBy']) builder[name] = vi.fn().mockReturnValue(builder);
    builder.getCount = vi.fn().mockResolvedValue(1);
    builder.getRawMany = vi.fn().mockResolvedValue([{ id: 'offline', operatingStatus: 'OFFLINE', latitude: 10.03, longitude: 105.77 }]);
    const service = Object.assign(Object.create(AdminService.prototype), { dataSource: { createQueryBuilder: () => builder } });
    const result = await service.getServices({});
    const selects = builder.select.mock.calls[0][0].join(' ');
    expect(selects).toContain('COALESCE(sp.live_location::geometry, s.base_location::geometry)');
    expect(selects).not.toContain('location_sharing_enabled');
    expect(builder.where.mock.calls[0][0]).toBe('s.deleted_at IS NULL');
    expect(builder.andWhere).not.toHaveBeenCalled();
    expect(result.data[0]).toMatchObject({ id: 'offline', operatingStatus: 'OFFLINE', latitude: 10.03, longitude: 105.77 });
  });
});

describe('online visibility before pagination',()=>{
 it('requires the same fresh online ids in nearby, search rows and count',async()=>{
  const query=vi.fn(async(sql:string)=>sql.includes('COUNT(*)')?[{total:0}]:[]);
  const service=Object.assign(Object.create(ServicesService.prototype),{dataSource:{query},onlinePresence:{visibleIds:async()=>['live-service']}});
  await service.getNearbyServices({lat:10,lng:105,category:'an-uong'});
  await service.searchServices({q:'trái cây',lat:10,lng:105,category:'an-uong'});
  expect(query).toHaveBeenCalledTimes(3);
  for(const [sql,params] of query.mock.calls as any){expect(sql).toMatch(/s\.id=ANY\(\$\d+::uuid\[\]\)/);expect(params.some((p:any)=>Array.isArray(p)&&p[0]==='live-service')).toBe(true)}
 });
});

describe('administration is not a live owner session',()=>{
 it('does not mint an online lease when an admin changes operating permission',async()=>{
  const heartbeat=vi.fn(),stop=vi.fn();const presence={status:'OFFLINE'};
  const service=Object.assign(Object.create(ServicesService.prototype),{
   serviceRepo:{findOne:async()=>({id:'shop',ownerId:'owner',approvalStatus:'APPROVED',isActive:false}),save:async()=>{}},
   presenceRepo:{findOne:async()=>presence,save:async(value:any)=>value},
   onlinePresence:{heartbeat,stop},writeAuditLog:async()=>{},trackingGateway:{broadcastServiceStatusChanged:vi.fn()}
  });
  await service.updateOperatingStatusByAdmin('shop','admin','AVAILABLE' as any);
  expect(heartbeat).not.toHaveBeenCalled();expect(stop).not.toHaveBeenCalled();
 });
});

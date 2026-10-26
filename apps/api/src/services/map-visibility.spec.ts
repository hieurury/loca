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

import { expect, it, vi } from 'vitest';
import { WriteBehindService } from './write-behind.service.js';
import { RedisGeoService } from './redis-geo.service.js';

it('retries failed GPS writes without resending successful items', async () => {
  const items = ['a', 'b'].map(serviceId => ({ serviceId, latitude: 10, longitude: 105, lastUpdated: new Date() }));
  const pending = [...items];
  const geo = { drainDirtyServices: () => pending.splice(0), restoreDirtyServices: vi.fn(batch => pending.push(...batch)) };
  const query = vi.fn().mockRejectedValueOnce(new Error('database unavailable')).mockResolvedValue([]);
  const service = new WriteBehindService(geo as any, { query } as any);
  await service.flushToDatabase();
  expect(pending.map(x => x.serviceId)).toEqual(['a']);
  await service.flushToDatabase();
  expect(pending).toEqual([]);
  expect(query).toHaveBeenCalledTimes(3);
  expect(query.mock.calls[0][0]).toContain('location_updated_at <= $4');
});

it('a retry cannot overwrite a newer queued position', () => {
  const current = { lat: 11, lng: 106, updatedAt: new Date(2000) };
  const geo = Object.create(RedisGeoService.prototype);
  geo.dirtyServicesMap = new Map([['a', current]]);
  geo.restoreDirtyServices([{ serviceId: 'a', latitude: 10, longitude: 105, lastUpdated: new Date(1000) }]);
  expect(geo.dirtyServicesMap.get('a')).toEqual(current);
  geo.restoreDirtyServices([{ serviceId: 'b', latitude: 10, longitude: 105, lastUpdated: new Date(1000) }]);
  expect(geo.dirtyServicesMap.get('b').lat).toBe(10);
});

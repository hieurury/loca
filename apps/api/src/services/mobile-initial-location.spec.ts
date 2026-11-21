import { describe, it, expect, vi } from 'vitest';
import { ServicesService } from './services.service.js';
describe('initial mobile location', () => {
  for (const locationType of ['mobile', 'fixed'] as const) {
    it(`initializes ${locationType} sharing and starts offline`, async () => {
      const query = vi.fn(async (sql: string, _params?: unknown[]) => {
        if (sql.includes('SELECT st.id')) return [{ id: 'type', categorySlug: 'van-tai' }];
        if (sql.includes('INSERT INTO services')) return [{ id: 'service' }];
        return [];
      });
      const runner = { query, connect: vi.fn(), startTransaction: vi.fn(), commitTransaction: vi.fn(), rollbackTransaction: vi.fn(), release: vi.fn() };
      const service: any = Object.assign(Object.create(ServicesService.prototype), { dataSource: { createQueryRunner: () => runner }, resolveConnectionDetails: async () => ({}) });
      await service.createService('owner', { name: 'Shipper', address: 'Ninh Kiều', serviceTypeId: 'type', locationType, latitude: 10.03, longitude: 105.77 });
      const call = query.mock.calls.find(([sql]) => sql.includes('INSERT INTO service_presence'))!;
      expect(call[0]).toContain("'OFFLINE'");
      expect(call[0]).toMatch(/ELSE NULL END,\s*\$2,/);
      expect(call[1]).toEqual(['service', locationType === 'mobile', 105.77, 10.03]);
    });
  }
});

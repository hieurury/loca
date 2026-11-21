import { expect, it, vi } from 'vitest';
import { AdminService } from './admin.service.js';
import { OperatingStatus } from '../services/enums/services.enums.js';
it('applies category, type, location and missing-presence OFFLINE filters before pagination', async () => {
  const query: any = {};
  for (const method of [
    'select',
    'from',
    'leftJoin',
    'where',
    'andWhere',
    'offset',
    'limit',
    'orderBy',
  ])
    query[method] = vi.fn(() => query);
  query.getCount = vi.fn(async () => 1);
  query.getRawMany = vi.fn(async () => [
    { id: 'service', locationType: 'mobile', operatingStatus: 'OFFLINE' },
  ]);
  const service: any = Object.create(AdminService.prototype);
  service.dataSource = { createQueryBuilder: () => query };
  const result = await service.getServices({
    categoryId: 'category',
    serviceTypeId: 'type',
    locationType: 'mobile',
    operatingStatus: OperatingStatus.OFFLINE,
    search: '123',
  });
  expect(query.andWhere.mock.calls).toEqual(
    expect.arrayContaining([
      ['c.id = :categoryId', { categoryId: 'category' }],
      ['st.id = :serviceTypeId', { serviceTypeId: 'type' }],
      [
        expect.stringContaining("COALESCE(sp.status, 'OFFLINE')"),
        { operatingStatus: 'OFFLINE' },
      ],
      [
        expect.stringContaining('pub.base_location IS NULL AND s.base_location IS NULL'),
        { locationType: 'mobile' },
      ],
      [expect.stringContaining('s.phone ILIKE :search'), { search: '%123%' }],
    ]),
  );
  expect(result.data[0].locationType).toBe('mobile');
  expect(query.getCount.mock.invocationCallOrder[0]).toBeLessThan(
    query.limit.mock.invocationCallOrder[0],
  );
});

import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ToursService } from './tours.service.js';

const USER_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OTHER_USER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const TOUR_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const TOURISM_ID = '11111111-1111-4111-8111-111111111111';
const SERVICE_ID = '22222222-2222-4222-8222-222222222222';
const FAKE_ID = '99999999-9999-4999-8999-999999999999';

function makeServiceInstance(options: {
  queryMock?: ReturnType<typeof vi.fn>;
  onlineIds?: string[];
  tourismSearchMock?: ReturnType<typeof vi.fn>;
  serviceSearchMock?: ReturnType<typeof vi.fn>;
} = {}) {
  const queryMock = options.queryMock ?? vi.fn(async () => []);
  const onlinePresence = {
    visibleIds: vi.fn(async () => options.onlineIds ?? [SERVICE_ID]),
  };
  const tourismService = {
    searchPublicForAi:
      options.tourismSearchMock ??
      vi.fn(async () => ({
        features: [
          {
            id: TOURISM_ID,
            geometry: { type: 'Point', coordinates: [105.787, 10.033] },
            distanceKm: 1.2,
            properties: {
              name: 'Bến Ninh Kiều',
              address: 'Hai Bà Trưng, Ninh Kiều, Cần Thơ',
              categories: [{ name: 'Khu vực văn hóa' }],
              media: [{ url: '/uploads/ninh-kieu.jpg', is_cover: true }],
            },
          },
        ],
      })),
  };
  const servicesService = {
    searchCatalogForPlanning:
      options.serviceSearchMock ??
      vi.fn(async () => ({
        items: [
          {
            id: SERVICE_ID,
            name: 'Tiệm bánh mì Ngọc Ngân',
            address: 'Hưng Lợi, Ninh Kiều, Cần Thơ',
            categoryName: 'Ăn uống',
            serviceTypeName: 'Ăn sáng',
            longitude: 105.772,
            latitude: 10.028,
            avatarUrl: '/uploads/banh-mi.jpg',
            currentlyOnline: true,
            distanceKm: 0.5,
          },
        ],
      })),
  };

  const service = new ToursService(
    { query: queryMock } as any,
    tourismService as any,
    servicesService as any,
    onlinePresence as any,
  );
  return { service, queryMock, onlinePresence, tourismService, servicesService };
}

describe('ToursService (1-table tour_plans CRUD & verification)', () => {
  it('validates referenced entities against public LOCA tables and stores normalized snapshots', async () => {
    const insertedRow = {
      id: TOUR_ID,
      owner_id: USER_ID,
      title: 'Khám phá Cần Thơ 1 ngày',
      description: 'Lịch trình ăn sáng và dạo sông',
      area_name: 'Ninh Kiều, Cần Thơ',
      source: 'AI',
      status: 'ACTIVE',
      days_count: 1,
      stops_count: 2,
      days_json: [],
      created_at: new Date('2026-11-28T10:00:00Z'),
      updated_at: new Date('2026-11-28T10:00:00Z'),
    };

    const queryMock = vi.fn(async (sql: string, params?: unknown[]) => {
      if (sql.includes('FROM tourism_places p')) {
        return [
          {
            id: TOURISM_ID,
            name: 'Bến Ninh Kiều',
            address: 'Hai Bà Trưng, Cần Thơ',
            lng: 105.787,
            lat: 10.033,
            categoryName: 'Khu vực văn hóa',
            media: [{ url: '/uploads/ninh-kieu.jpg', is_cover: true }],
          },
        ];
      }
      if (sql.includes('FROM services s')) {
        return [
          {
            id: SERVICE_ID,
            name: 'Tiệm bánh mì Ngọc Ngân',
            address: 'Hưng Lợi, Cần Thơ',
            avatarUrl: '/uploads/banh-mi.jpg',
            coverImageUrl: null,
            categoryName: 'Ăn sáng',
            lng: 105.772,
            lat: 10.028,
          },
        ];
      }
      if (sql.includes('INSERT INTO tour_plans')) {
        const rawDays = typeof params?.[7] === 'string' ? params[7] : '[]';
        insertedRow.days_json = JSON.parse(rawDays);
        return [insertedRow];
      }
      return [];
    });

    const { service } = makeServiceInstance({
      queryMock,
      onlineIds: [SERVICE_ID],
    });

    const created = await service.create(USER_ID, {
      title: 'Khám phá Cần Thơ 1 ngày',
      description: 'Lịch trình ăn sáng và dạo sông',
      areaName: 'Ninh Kiều, Cần Thơ',
      source: 'AI',
      days: [
        {
          day: 1,
          title: 'Ngày 1 tại Ninh Kiều',
          stops: [
            {
              period: 'morning',
              entityType: 'service',
              entityId: SERVICE_ID,
              note: 'Ăn sáng bánh mì',
            },
            {
              period: 'evening',
              entityType: 'tourism',
              entityId: TOURISM_ID,
              note: 'Ngắm sông Hậu',
            },
          ],
        },
      ],
    });

    expect(created.id).toBe(TOUR_ID);
    expect(created.source).toBe('AI');
    expect(created.daysCount).toBe(1);
    expect(created.stopsCount).toBe(2);
    expect(created.previewThumbnailUrl).toBe('/uploads/banh-mi.jpg');
    expect(created.days[0]?.stops[0]).toMatchObject({
      order: 1,
      entityId: SERVICE_ID,
      currentlyOnline: true,
      available: true,
    });
    expect(created.days[0]?.stops[1]).toMatchObject({
      order: 2,
      entityId: TOURISM_ID,
      available: true,
    });
  });

  it('rejects fabricated or unpublished stop IDs with BadRequestException before inserting', async () => {
    const queryMock = vi.fn(async (sql: string) => {
      if (sql.includes('FROM services s')) return [];
      if (sql.includes('FROM tourism_places p')) return [];
      return [];
    });
    const { service } = makeServiceInstance({ queryMock });

    await expect(
      service.create(USER_ID, {
        title: 'Tour có điểm giả',
        days: [
          {
            day: 1,
            title: 'Ngày 1',
            stops: [
              {
                period: 'morning',
                entityType: 'service',
                entityId: FAKE_ID,
                note: 'Không có thật',
              },
            ],
          },
        ],
      }),
    ).rejects.toThrow(BadRequestException);

    expect(
      queryMock.mock.calls.some(([sql]) =>
        String(sql).includes('INSERT INTO tour_plans'),
      ),
    ).toBe(false);
  });

  it('enforces owner isolation and marks removed/hidden stops as available=false while preserving snapshots', async () => {
    const queryMock = vi.fn(async (sql: string, params?: unknown[]) => {
      if (sql.includes('FROM tour_plans') && params?.[1] === OTHER_USER_ID) {
        return [];
      }
      if (sql.includes('FROM tour_plans') && params?.[1] === USER_ID) {
        return [
          {
            id: TOUR_ID,
            owner_id: USER_ID,
            title: 'Tour cũ của tôi',
            description: null,
            area_name: 'Cần Thơ',
            source: 'MANUAL',
            status: 'ACTIVE',
            days_count: 1,
            stops_count: 2,
            days_json: [
              {
                day: 1,
                title: 'Ngày 1',
                stops: [
                  {
                    order: 1,
                    period: 'morning',
                    entityType: 'tourism',
                    entityId: TOURISM_ID,
                    name: 'Bến Ninh Kiều',
                    address: 'Hai Bà Trưng',
                    categoryName: 'Khu vực văn hóa',
                    coordinates: [105.787, 10.033],
                    thumbnailUrl: null,
                    note: '',
                  },
                  {
                    order: 2,
                    period: 'noon',
                    entityType: 'service',
                    entityId: SERVICE_ID,
                    name: 'Quán đã đóng',
                    address: 'Cần Thơ',
                    categoryName: 'Ăn uống',
                    coordinates: [105.772, 10.028],
                    thumbnailUrl: null,
                    note: '',
                  },
                ],
              },
            ],
            created_at: '2026-11-28T09:00:00Z',
            updated_at: '2026-11-28T09:00:00Z',
          },
        ];
      }
      if (sql.includes('FROM tourism_places p')) {
        return [
          {
            id: TOURISM_ID,
            name: 'Bến Ninh Kiều',
            address: 'Hai Bà Trưng, Cần Thơ',
            lng: 105.787,
            lat: 10.033,
            categoryName: 'Khu vực văn hóa',
            media: [{ url: '/uploads/ninh-kieu-new.jpg', is_cover: true }],
          },
        ];
      }
      if (sql.includes('FROM services s')) {
        // SERVICE_ID was unpublished or deleted later
        return [];
      }
      return [];
    });

    const { service } = makeServiceInstance({ queryMock });

    await expect(service.getById(OTHER_USER_ID, TOUR_ID)).rejects.toThrow(
      NotFoundException,
    );

    const detail = await service.getById(USER_ID, TOUR_ID);
    expect(detail.days[0]?.stops[0]).toMatchObject({
      entityId: TOURISM_ID,
      available: true,
      thumbnailUrl: '/uploads/ninh-kieu-new.jpg',
    });
    expect(detail.days[0]?.stops[1]).toMatchObject({
      entityId: SERVICE_ID,
      name: 'Quán đã đóng',
      available: false,
      currentlyOnline: false,
    });
  });

  it('degrades cleanly when tour_plans table is not migrated yet (42P01)', async () => {
    const queryMock = vi.fn(async () => {
      throw Object.assign(new Error('relation "tour_plans" does not exist'), {
        code: '42P01',
      });
    });
    const { service } = makeServiceInstance({ queryMock });

    await expect(service.listMine(USER_ID)).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('supports soft deletion and catalog search sorted by proximity', async () => {
    const queryMock = vi.fn(async (sql: string) => {
      if (sql.includes('UPDATE tour_plans') && sql.includes('deleted_at = NOW()')) {
        return [{ id: TOUR_ID }];
      }
      return [];
    });
    const { service } = makeServiceInstance({ queryMock });

    const del = await service.remove(USER_ID, TOUR_ID);
    expect(del).toEqual({ deleted: true, id: TOUR_ID });

    const catalog = await service.searchCatalog({ q: 'Ninh Kiều', kind: 'all' });
    expect(catalog.items).toHaveLength(2);
    expect(catalog.items[0]?.id).toBe(SERVICE_ID);
    expect(catalog.items[1]?.id).toBe(TOURISM_ID);
  });
});

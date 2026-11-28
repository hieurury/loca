import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { Reflector } from '@nestjs/core';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  ServiceUnavailableException,
  type ExecutionContext,
} from '@nestjs/common';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { TourismController } from './tourism.controller.js';
import { TourismService } from './tourism.service.js';
import {
  geometry,
  placeInput,
  profile,
  queryInput,
  publicationInput,
} from './tourism.validation.js';
import type { DataSource } from 'typeorm';
const actor = '11111111-1111-4111-8111-111111111111',
  id = '22222222-2222-4222-8222-222222222222';
const stamp = '2026-10-31T01:00:00.000Z';
const base = () => ({
  name: 'Bến tham quan',
  location: { type: 'Point', coordinates: [105.78, 10.03] },
});
const payload = () => ({ profile: base(), category_ids: [], media: [] });
function subject(route: (sql: string, args: unknown[]) => unknown = () => []) {
  const log: string[] = [];
  const query = vi.fn(async (sql: string, args: unknown[] = []) => {
    log.push(sql);
    if (sql.startsWith('SET LOCAL')) return [];
    if (sql.includes('FROM users')) return [{ id: actor }];
    if (sql.includes('to_regclass')) return [{ ready: true }];
    return route(sql, args);
  });
  const transaction = vi.fn(async (fn: (m: unknown) => Promise<unknown>) =>
    fn({ query }),
  );
  const service = new TourismService({ transaction } as unknown as DataSource);
  return { service, query, transaction, log };
}
describe('Tourism data validation', () => {
  it('accepts one mutable profile without requiring coordinates in a draft', () => {
    expect(
      profile({ name: 'Địa điểm' }, actor).location,
    ).toBeNull();
    expect(placeInput(payload(), actor)).toMatchObject({ category_ids: [] });
  });
  it('uses categories as the only classification and rejects retired place_kind', () => {
    expect(() => profile({name:'Địa điểm',place_kind:'ATTRACTION'}, actor)).toThrow(BadRequestException);
    expect(() => queryInput({place_kind:'ATTRACTION'})).toThrow(BadRequestException);
    expect(queryInput({category_id:id})).toMatchObject({category_id:id});
  });
  it('does not mutate request input', () => {
    const p = payload();
    placeInput(p, actor);
    expect(p.profile).toEqual(base());
  });
  it.each([
    { type: 'Point', coordinates: [181, 10] },
    { type: 'Point', coordinates: [100, 91] },
    { type: 'Point', coordinates: [100, 10, 1] },
    { type: 'Point', coordinates: ['100', 10] },
    { type: 'Point', coordinates: [NaN, 10] },
    {
      type: 'LineString',
      coordinates: [
        [1, 1],
        [2, 2],
      ],
    },
  ])('rejects invalid coordinates %j', (g) => {
    expect(() => geometry(g)).toThrow(BadRequestException);
  });
  it('accepts a closed boundary but rejects empty/open rings', () => {
    expect(
      geometry(
        {
          type: 'Polygon',
          coordinates: [
            [
              [1, 1],
              [2, 1],
              [2, 2],
              [1, 1],
            ],
          ],
        },
        true,
      ),
    ).toBeTruthy();
    for (const coordinates of [
      [],
      [
        [
          [1, 1],
          [2, 1],
          [2, 2],
          [3, 3],
        ],
      ],
    ])
      expect(() => geometry({ type: 'Polygon', coordinates }, true)).toThrow();
  });
  it('rejects unknown fields, privilege injection and revision/import fields', () => {
    for (const field of [
      'created_by',
      'publication_status',
      'version_no',
      'source_records',
    ])
      expect(() =>
        placeInput({ ...payload(), [field]: actor }, actor),
      ).toThrow();
    expect(() => profile({ ...base(), unknown: 1 }, actor)).toThrow();
  });
  it('requires a fresh timestamp and explicit related collections for PUT', () => {
    expect(() =>
      placeInput({ profile: base(), expected_updated_at: stamp }, actor, true),
    ).toThrow();
    expect(() =>
      placeInput(
        { ...payload(), expected_updated_at: 'yesterday' },
        actor,
        true,
      ),
    ).toThrow();
    expect(
      placeInput({ ...payload(), expected_updated_at: stamp }, actor, true),
    ).toBeTruthy();
  });
  it('rejects duplicate categories/media covers and unsafe URLs', () => {
    expect(() =>
      placeInput({ ...payload(), category_ids: [id, id] }, actor),
    ).toThrow();
    const image = {
      url: 'https://example.org/photo.jpg',
      usage_rights: 'Tự chụp',
      is_cover: true,
    };
    expect(() =>
      placeInput({ ...payload(), media: [image, image] }, actor),
    ).toThrow();
    expect(() =>
      placeInput(
        { ...payload(), media: [{ ...image, url: 'javascript:alert(1)' }] },
        actor,
      ),
    ).toThrow();
  });
  it('validates local opening hours and ranges', () => {
    expect(() =>
      profile(
        {
          ...base(),
          opening_hours: [
            {
              timezone: 'Bad/Zone',
              weekdays: [1],
              is_closed: false,
              opens_at: '09:00',
              closes_at: '18:00',
            },
          ],
        },
        actor,
      ),
    ).toThrow();
    expect(() =>
      profile(
        {
          ...base(),
          opening_hours: [
            { timezone: 'Asia/Ho_Chi_Minh', weekdays: [1, 1], is_closed: true },
          ],
        },
        actor,
      ),
    ).toThrow();
    expect(
      profile(
        {
          ...base(),
          opening_hours: [
            {
              timezone: 'Asia/Ho_Chi_Minh',
              weekdays: [1],
              is_closed: false,
              opens_at: '20:00',
              closes_at: '02:00',
            },
          ],
        },
        actor,
      ),
    ).toBeTruthy();
  });
  it('does not interpret missing prices as free', () => {
    expect(profile(base(), actor).admission).toBeUndefined();
    expect(() =>
      profile({ ...base(), admission: { kind: 'FREE' } }, actor),
    ).toThrow();
    expect(() =>
      profile(
        { ...base(), admission: { kind: 'UNKNOWN', minimum_amount: 0 } },
        actor,
      ),
    ).toThrow();
    expect(() =>
      profile(
        {
          ...base(),
          admission: {
            kind: 'PAID',
            currency: 'VND',
            minimum_amount: 10,
            maximum_amount: 5,
          },
        },
        actor,
      ),
    ).toThrow();
  });
  it('requires a reason to hide and disallows injected publication fields', () => {
    expect(() =>
      publicationInput({
        publication_status: 'HIDDEN',
        expected_updated_at: stamp,
      }),
    ).toThrow();
    expect(
      publicationInput({
        publication_status: 'PUBLISHED',
        expected_updated_at: stamp,
      }).hidden_reason,
    ).toBeNull();
  });
  it('bounds queries and rejects malformed spatial filters', () => {
    for (const q of [
      { limit: '1000' },
      { page: '-1' },
      { bbox: '1,2,NaN,3' },
      { bbox: '4,3,1,2' },
      { unknown: 1 },
    ])
      expect(() => queryInput(q)).toThrow();
    expect(queryInput({ bbox: '100,9,110,11' }).bbox).toEqual([
      100, 9, 110, 11,
    ]);
  });
});
describe('Tourism authorization and transactional commands', () => {
  it('protects every controller route with ADMIN role', () => {
    const guard = new RolesGuard(new Reflector());
    for (const role of ['USER', undefined, 'ADMIN']) {
      const ctx = {
        getHandler: () => TourismController.prototype.create,
        getClass: () => TourismController,
        switchToHttp: () => ({
          getRequest: () => ({ user: role ? { role } : undefined }),
        }),
      } as unknown as ExecutionContext;
      if (role === 'ADMIN') expect(guard.canActivate(ctx)).toBe(true);
      else expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    }
  });
  it('rechecks active admin in database even after controller guards', async () => {
    const { service, query } = subject();
    query.mockImplementation(async (sql) =>
      sql.includes('FROM users') ? [] : [],
    );
    await expect(service.create(actor, payload())).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(query.mock.calls.some(([s]) => s.includes('INSERT'))).toBe(false);
  });
  it('reports unapplied schema as 503 without startup migration', async () => {
    const { service, query } = subject();
    query.mockImplementation(async (sql) =>
      sql.includes('FROM users')
        ? [{ id: actor }]
        : sql.includes('to_regclass')
          ? [{ ready: false }]
          : [],
    );
    await expect(service.categories(actor)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(query.mock.calls.some(([s]) => /CREATE|ALTER/.test(s))).toBe(false);
  });
  it('rejects stale place edits before writing profile or media', async () => {
    const { service, log } = subject((sql) =>
      sql.startsWith('SELECT * FROM tourism_places')
        ? [{ id, updated_at: '2026-10-31T02:00:00.000Z' }]
        : [],
    );
    await expect(
      service.update(actor, id, { ...payload(), expected_updated_at: stamp }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(log.some((s) => /INSERT|DELETE|UPDATE tourism_/.test(s))).toBe(
      false,
    );
  });
  it('does not publish a profile missing coordinates/categories', async () => {
    const { service, log } = subject((sql) =>
      sql.startsWith('SELECT * FROM tourism_places')
        ? [{ id, updated_at: stamp }]
        : sql.includes(' AS valid')
          ? [{ valid: false }]
          : [],
    );
    await expect(
      service.publication(actor, id, {
        publication_status: 'PUBLISHED',
        expected_updated_at: stamp,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(log.some((s) => s.startsWith('UPDATE'))).toBe(false);
  });
  it('updates publication and last editor together inside one transaction', async () => {
    const { service, log, transaction } = subject((sql) =>
      sql.startsWith('SELECT * FROM tourism_places')
        ? [{ id, updated_at: stamp }]
        : sql.includes(' AS valid')
          ? [{ valid: true }]
          : sql.includes('AS profile')
            ? [{ id, publication_status: 'PUBLISHED' }]
            : [],
    );
    await expect(
      service.publication(actor, id, {
        publication_status: 'PUBLISHED',
        expected_updated_at: stamp,
      }),
    ).resolves.toMatchObject({ publication_status: 'PUBLISHED' });
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(log.filter((s) => s.startsWith('UPDATE'))).toHaveLength(2);
  });
  it('rejects foreign media IDs rather than moving them to another place', async () => {
    const { service, log } = subject((sql) =>
      sql.startsWith('INSERT INTO tourism_places') ? [{ id }] : [],
    );
    await expect(
      service.create(actor, {
        ...payload(),
        media: [
          { id, url: 'https://example.org/a.jpg', usage_rights: 'Tự chụp' },
        ],
      }),
    ).rejects.toThrow('Ảnh không thuộc');
    expect(log.some((s) => s.startsWith('INSERT INTO tourism_media'))).toBe(
      false,
    );
  });
  it('does not attach newly disabled categories', async () => {
    const { service } = subject((sql) =>
      sql.startsWith('INSERT INTO tourism_places')
        ? [{ id }]
        : sql.startsWith('SELECT id,is_active')
          ? [{ id, is_active: false }]
          : [],
    );
    await expect(
      service.create(actor, { ...payload(), category_ids: [id] }),
    ).rejects.toThrow('ngừng hoạt động');
  });
  it('does not forge another admin verification when creating', async () => {
    const { service, transaction } = subject();
    await expect(
      service.create(actor, {
        profile: {
          ...base(),
          verification: [
            {
              field_name: 'name',
              verified_by: id,
              verified_at: stamp,
              evidence_reference: 'Kiểm tra',
            },
          ],
        },
      }),
    ).rejects.toThrow('danh tính admin khác');
    expect(transaction).not.toHaveBeenCalled();
  });
  it('maps deferred constraint failures to a safe response without raw SQL', async () => {
    const { service, transaction } = subject();
    transaction.mockRejectedValueOnce({
      code: '23514',
      message: 'private SQL details',
    });
    await expect(service.categories(actor)).rejects.toThrow('Dữ liệu địa điểm');
  });
});

describe('Public tourism and contributions', () => {
  it('never exposes admin/editor identity in public GeoJSON', async () => {
    const { publicFeature } = await import('./tourism.service.js');
    const feature = publicFeature({
      id,
      created_by: actor,
      profile: {
        place_id: id,
        name: 'Điểm đến',
        location: { type: 'Point', coordinates: [105, 10] },
        verification: [
          {
            field_name: 'location',
            verified_by: actor,
            verified_at: stamp,
            evidence_reference: 'Nguồn công khai',
          },
        ],
      },
      categories: [{ id, name: 'Văn hóa', code: 'van-hoa', created_by: actor }],
      media: [{ id, url: 'https://example.org/photo.jpg', created_by: actor }],
    });
    expect(feature.geometry).toEqual({ type: 'Point', coordinates: [105, 10] });
    expect(JSON.stringify(feature)).not.toContain(actor);
    expect(feature.properties).not.toHaveProperty('place_id');
    expect(feature.properties).not.toHaveProperty('location');
  });
  it('hides draft detail from public readers', async () => {
    const { service } = subject((sql) =>
      sql.includes('AS profile') ? [{ id, publication_status: 'DRAFT' }] : [],
    );
    await expect(service.publicPlace(id)).rejects.toThrow('Không tìm thấy');
  });
  it('rejects anonymous publishing and malformed reports before database writes', async () => {
    const { service, transaction } = subject();
    await expect(
      service.report(actor, id, {
        id,
        reason: 'WRONG_LOCATION',
        description: '',
      }),
    ).rejects.toThrow();
    await expect(
      service.report(actor, id, {
        id,
        reason: 'OTHER',
        description: 'Sai',
        suggested_location: { type: 'Point', coordinates: [105, 10] },
      }),
    ).rejects.toThrow();
    expect(transaction).not.toHaveBeenCalled();
  });
  it('rejects oversized imports and duplicate update targets', async () => {
    const { service, transaction } = subject();
    await expect(service.importPreview(actor, { rows: [] })).rejects.toThrow();
    await expect(
      service.importApply(actor, {
        rows: Array.from({ length: 201 }, () => ({})),
      }),
    ).rejects.toThrow();
    await expect(
      service.importApply(actor, {
        rows: [
          { id, data: { ...payload(), expected_updated_at: stamp } },
          { id, data: { ...payload(), expected_updated_at: stamp } },
        ],
      }),
    ).rejects.toThrow('Một địa điểm');
    expect(transaction).not.toHaveBeenCalled();
  });
  it('matches public search query against address, administrative_area, and summary', async () => {
    const { service, log } = subject((sql) =>
      sql.includes('count(*)::int') ? [{ total: 0 }] : [],
    );
    await service.publicPlaces({ q: 'Bình Thủy' });
    const querySql = log.find((s) => s.includes('FROM tourism_places p JOIN tourism_place_profiles f'));
    expect(querySql).toBeTruthy();
    expect(querySql).toContain('f.address');
    expect(querySql).toContain('f.administrative_area::text');
    expect(querySql).toContain('f.summary');
  });
  it('prevents reopening a resolved report', async () => {
    const { service, log } = subject((sql) =>
      sql.startsWith('SELECT * FROM tourism_place_reports')
        ? [{ id, status: 'RESOLVED', updated_at: stamp }]
        : [],
    );
    await expect(
      service.resolveReport(actor, id, {
        status: 'IN_REVIEW',
        expected_updated_at: stamp,
      }),
    ).rejects.toThrow('đã đổi');
    expect(log.some((s) => s.startsWith('UPDATE tourism_place_reports'))).toBe(
      false,
    );
  });
});

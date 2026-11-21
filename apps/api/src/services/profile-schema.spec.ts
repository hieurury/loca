import { describe, expect, it, vi } from 'vitest';
import { profileSchemaForCategory, profileSchemaForKind } from './profile-schema.js';
import { validateConnectionDetails } from './connection-details.js';
import { ServicesService } from './services.service.js';

describe('Profile schema assignments independent of classification', () => {
  it('keeps mobility and freight classifications on the same profile structure', () => {
    for (const category of ['di-chuyen', 'van-tai']) {
      expect(profileSchemaForCategory(category)).toEqual({ profileKind: 'transport', profileSchemaVersion: 2 });
    }
  });
  it('accepts an authoritative schema descriptor without knowing a category slug', () => {
    expect(validateConnectionDetails({ schemaVersion: 2, group: 'food', menu: [{ name: 'Flan' }] }, profileSchemaForKind('food')))
      .toMatchObject({ schemaVersion: 2, profileKind: 'food', group: 'food', menu: [{ name: 'Flan' }] });
  });
  it('pins new snapshots while preserving v1 and v2 payload contracts', () => {
    expect(validateConnectionDetails({ schemaVersion: 1, group: 'food', highlights: 'Flan' }, 'an-uong'))
      .toMatchObject({ profileKind: 'food', schemaVersion: 1, highlights: 'Flan' });
    expect(validateConnectionDetails({ schemaVersion: 2, group: 'transport', vehicleType: 'boat' }, 'di-chuyen'))
      .toMatchObject({ profileKind: 'transport', schemaVersion: 2, vehicleType: 'boat' });
  });
  it('does not allow a client profile kind to override the server schema', () => {
    expect(() => validateConnectionDetails({ schemaVersion: 2, profileKind: 'transport', group: 'food' }, 'an-uong')).toThrow('Mẫu hồ sơ');
    expect(() => validateConnectionDetails({ schemaVersion: 2, profileKind: 'food', group: 'food' }, 'unknown')).toThrow();
  });
  it('supports common fields for unknown categories without food or transport capabilities', () => {
    expect(validateConnectionDetails({}, 'new-category')).toEqual({});
    expect(profileSchemaForCategory('constructor').profileKind).toBe('generic');
    expect(validateConnectionDetails({ schemaVersion: 2, group: 'generic', businessType: ' Dịch vụ mới ', languages: ['vi'] }, 'new-category'))
      .toEqual({ schemaVersion: 2, profileKind: 'generic', group: 'generic', businessType: 'Dịch vụ mới', languages: ['vi'] });
    for (const field of [{ menu: [] }, { vehicleType: 'car' }, { bookingEnabled: true }]) {
      expect(() => validateConnectionDetails({ schemaVersion: 2, group: 'generic', ...field }, 'new-category')).toThrow();
    }
  });
});

describe('Public catalog profile metadata', () => {
  it('excludes disabled parent categories and preserves module grants', async () => {
    const service: any = Object.create(ServicesService.prototype);
    service.dataSource = { query: vi.fn(async (sql: string, args: unknown[]) => {
      expect(sql).toContain('WHERE st.is_active = true AND sc.is_active = true');
      expect(args).toEqual(['di-chuyen']);
      return [{ id: 'type', categorySlug: 'di-chuyen', modules: [] }];
    }) };
    expect(await service.getServiceTypes('di-chuyen')).toEqual([
      { id: 'type', categorySlug: 'di-chuyen', modules: [], profileKind: 'transport', profileSchemaVersion: 2, allowedLocationTypes: ['mobile'] },
    ]);
  });
  it('provides schema metadata on parent and child without default-enabling a module', async () => {
    const service: any = Object.create(ServicesService.prototype);
    service.dataSource = { query: vi.fn()
      .mockResolvedValueOnce([{ id: 'cat', slug: 'an-uong' }])
      .mockResolvedValueOnce([{ id: 'type', categoryId: 'cat', modules: [] }]),
    };
    const [category] = await service.getCategories();
    expect(category.profileKind).toBe('food');
    expect(category.types[0]).toMatchObject({ profileKind: 'food', profileSchemaVersion: 2, modules: [] });
    expect(service.dataSource.query).toHaveBeenCalledTimes(2);
  });
});

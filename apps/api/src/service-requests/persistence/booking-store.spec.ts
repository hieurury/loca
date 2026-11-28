import { describe, expect, it, vi } from 'vitest';
import type { DataSource } from 'typeorm';
import type { OnlinePresenceService } from '../../tracking/online-presence.service.js';
import { BookingStore, deriveServiceCapabilities } from './booking-store.js';

describe('deriveServiceCapabilities', () => {
  it('enables ride_hailing when either booking.capacity or profile rideCapacity is present', () => {
    expect(
      deriveServiceCapabilities(['ride_hailing'], {
        category_slug: 'di-chuyen',
        has_ride_capacity_row: true,
        has_profile_ride_capacity: false,
      }),
    ).toEqual({ enabledModules: ['ride_hailing'], enabled: true, publicEnabled: true });

    expect(
      deriveServiceCapabilities(['ride_hailing'], {
        category_slug: 'di-chuyen',
        has_ride_capacity_row: false,
        has_profile_ride_capacity: true,
      }),
    ).toEqual({ enabledModules: ['ride_hailing'], enabled: true, publicEnabled: true });

    expect(
      deriveServiceCapabilities(['ride_hailing'], {
        category_slug: 'di-chuyen',
        has_ride_capacity_row: false,
        has_profile_ride_capacity: false,
      }),
    ).toEqual({ enabledModules: [], enabled: false, publicEnabled: false });
  });

  it('requires profile rideCapacity for technical_assistance and maps non-ride public modules cleanly', () => {
    expect(
      deriveServiceCapabilities(['technical_assistance'], {
        category_slug: 'sua-chua-cuu-ho',
        has_ride_capacity_row: true,
        has_profile_ride_capacity: false,
      }),
    ).toEqual({ enabledModules: [], enabled: false, publicEnabled: false });

    expect(
      deriveServiceCapabilities(['technical_assistance'], {
        category_slug: 'sua-chua-cuu-ho',
        has_ride_capacity_row: false,
        has_profile_ride_capacity: true,
      }),
    ).toEqual({ enabledModules: ['technical_assistance'], enabled: true, publicEnabled: true });

    expect(
      deriveServiceCapabilities(['order_food'], {
        category_slug: 'an-uong',
        has_ride_capacity_row: false,
        has_profile_ride_capacity: false,
      }),
    ).toEqual({ enabledModules: ['order_food'], enabled: false, publicEnabled: true });

    expect(
      deriveServiceCapabilities(['delivery'], {
        category_slug: 'van-tai',
        has_ride_capacity_row: false,
        has_profile_ride_capacity: false,
      }),
    ).toEqual({ enabledModules: ['delivery'], enabled: false, publicEnabled: true });

    expect(
      deriveServiceCapabilities(['order_food'], {
        category_slug: 'du-lich',
        has_ride_capacity_row: false,
        has_profile_ride_capacity: false,
      }),
    ).toEqual({ enabledModules: ['order_food'], enabled: false, publicEnabled: false });
  });
});

describe('BookingStore.transaction', () => {
  it('resolves online.visibleIds before opening the locked DB transaction and avoids CROSS JOIN LATERAL', async () => {
    const order: string[] = [];
    const sqlCalls: string[] = [];
    const query = vi.fn(async (sql: string) => {
      sqlCalls.push(sql);
      if (sql.includes("to_regclass('booking.requests')")) return [{ name: 'booking.requests' }];
      if (sql.includes('extract(epoch FROM clock_timestamp())')) return [{ now: 1_700_000_000_000 }];
      if (sql.includes('FROM public.services s LEFT JOIN booking.capacity c')) {
        return [
          {
            id: 'svc-1',
            name: 'Xe 1',
            owner_id: 'owner-1',
            service_type_id: 'type-1',
            category_id: 'cat-1',
            category_slug: 'di-chuyen',
            operating_status: 'AVAILABLE',
            capacity_limit: 1,
            occupied: [],
            has_ride_capacity_row: true,
            has_profile_ride_capacity: false,
            eligible: true,
            available: true,
            latitude: 10.03,
            longitude: 105.77,
          },
        ];
      }
      if (sql.includes('FROM public.service_module_configs selected')) {
        return [{ service_id: 'svc-1', module_code: 'ride_hailing' }];
      }
      if (sql.includes('FROM booking.policy')) return [{ data: {} }];
      return [];
    });

    const db = {
      transaction: vi.fn(async (fn: (m: { query: typeof query }) => Promise<unknown>) => {
        order.push('tx:start');
        return fn({ query });
      }),
    } as unknown as DataSource;

    const online = {
      visibleIds: vi.fn(async () => {
        order.push('visibleIds');
        return ['svc-1'];
      }),
    } as unknown as OnlinePresenceService;

    const store = new BookingStore(db, online);
    const service = await store.transaction((state) => state.services['svc-1']);

    expect(order).toEqual(['visibleIds', 'tx:start']);
    expect(sqlCalls.some((sql) => /CROSS\s+JOIN\s+LATERAL/i.test(sql))).toBe(false);
    expect(service).toMatchObject({
      id: 'svc-1',
      enabled: true,
      publicEnabled: true,
      enabledModules: ['ride_hailing'],
    });
  });
});

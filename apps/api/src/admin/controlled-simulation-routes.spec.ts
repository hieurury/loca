import { afterEach, describe, expect, it, vi } from 'vitest';
import * as controlled from './controlled-simulation-routes.js';
import { AdminSimulationService } from './admin-simulation.service.js';
import { SimulationState } from '../tracking/simulation-state.js';

afterEach(() => vi.restoreAllMocks());
describe('approved movement configuration', () => {
  it('shows configured initial user points without claiming GPS and preserves real GPS, overrides and fixed registration', async () => {
    const config = {
      vehicle: 'car' as const,
      waypoints: [{ lat: 10, lng: 105 }],
    };
    vi.spyOn(controlled, 'loadControlledSimulationRoutes').mockReturnValue(
      new Map([
        ['initial@example.invalid', config],
        ['gps@example.invalid', config],
        ['override@example.invalid', config],
      ]),
    );
    const query = vi
      .fn()
      .mockResolvedValueOnce([
        {
          id: 'initial',
          email: 'initial@example.invalid',
          lat: null,
          lng: null,
        },
        { id: 'gps', email: 'gps@example.invalid', lat: 11, lng: 106 },
        {
          id: '34a9dcf6-da42-4dd2-8491-9b227b6de8ba',
          email: 'override@example.invalid',
          lat: 11,
          lng: 106,
        },
        {
          id: 'missing',
          email: 'missing@example.invalid',
          lat: null,
          lng: null,
        },
      ])
      .mockResolvedValueOnce([
        { id: 'fixed', ownerId: 'initial', isMobile: false, lat: 12, lng: 107 },
        {
          id: 'mobile',
          ownerId: 'initial',
          isMobile: true,
          lat: null,
          lng: null,
        },
      ]);
    const state = new SimulationState();
    state.start('admin', 'session');
    state.setAccount('34a9dcf6-da42-4dd2-8491-9b227b6de8ba', {
      lat: 13,
      lng: 108,
    });
    const service: any = Object.assign(
      Object.create(AdminSimulationService.prototype),
      {
        db: { query },
        state,
        presence: { onlineIds: async () => [] },
        motion: new Map(),
      },
    );
    const result = await service.list();
    expect(result.users[0]).toMatchObject({
      lat: 10,
      lng: 105,
      locationSource: 'configuration',
      configuredRoute: null,
    });
    expect(result.users[1]).toMatchObject({
      lat: 11,
      lng: 106,
      locationSource: 'gps',
    });
    expect(result.users[2]).toMatchObject({
      lat: 13,
      lng: 108,
      locationSource: 'admin_simulation',
    });
    expect(result.users[3]).toMatchObject({
      lat: null,
      lng: null,
      locationSource: 'unavailable',
    });
    expect(result.services[0]).toMatchObject({
      lat: 12,
      lng: 107,
      locationSource: 'registered',
    });
    expect(result.services[1]).toMatchObject({
      lat: 10,
      lng: 105,
      locationSource: 'configuration',
    });
    expect(JSON.stringify(result)).not.toContain('@example.invalid');
  });
  it('attaches routes to existing owners and services without exposing account keys', async () => {
    const route = {
      waypoints: [
        { lat: 10, lng: 105 },
        { lat: 10.1, lng: 105.1 },
      ],
      vehicle: 'bike' as const,
    };
    vi.spyOn(controlled, 'loadControlledSimulationRoutes').mockReturnValue(
      new Map([['owner@example.invalid', route]]),
    );
    const query = vi
      .fn()
      .mockResolvedValueOnce([
        { id: 'owner', email: 'owner@example.invalid', name: 'Owner' },
      ])
      .mockResolvedValueOnce([{ id: 'service', ownerId: 'owner' }]);
    const service: any = Object.assign(
      Object.create(AdminSimulationService.prototype),
      {
        db: { query },
        state: new SimulationState(),
        presence: { onlineIds: async () => [] },
        motion: new Map(),
      },
    );
    const result = await service.list();
    expect(result.users[0].configuredRoute).toEqual(route);
    expect(result.services[0].configuredRoute).toEqual(route);
    expect(JSON.stringify(result)).not.toContain('owner@example.invalid');
    expect(result.users[0]).not.toHaveProperty('email');
  });
  it('preserves ordered shaping points and vehicle without returning passwords', () => {
    const routes =
      controlled.parseControlledSimulationRoutes(`| Vai trò | Email | Mật khẩu | Vị trí |
| Xích lô cấu hình | rider@example.invalid | private-fixture | Di động: 10, 105 đến 10.1, 105.1 |
| Du thuyền cấu hình | boat@example.invalid | private-fixture | đường thủy: 10.2, 105.2 -> 10.3, 105.3 -> 10.4, 105.4 |
| Cửa hàng | shop@example.invalid | private-fixture | 10, 105 |`);
    expect(routes.size).toBe(3);
    expect(routes.get('shop@example.invalid')?.waypoints).toEqual([
      { lat: 10, lng: 105 },
    ]);
    expect(routes.get('rider@example.invalid')).toEqual({
      vehicle: 'bike',
      waypoints: [
        { lat: 10, lng: 105 },
        { lat: 10.1, lng: 105.1 },
      ],
    });
    expect(routes.get('boat@example.invalid')?.vehicle).toBe('boat');
    expect(routes.get('boat@example.invalid')?.waypoints).toHaveLength(3);
    expect(JSON.stringify([...routes.values()])).not.toContain(
      'private-fixture',
    );
  });
  it('rejects invalid coordinates and duplicate account routes', () => {
    expect(() =>
      controlled.parseControlledSimulationRoutes(
        '| A | a@example.invalid | fixture | 91, 105 -> 10, 105 |',
      ),
    ).toThrow();
    expect(() =>
      controlled.parseControlledSimulationRoutes(
        '| A | a@example.invalid | fixture | 10, 105 -> 10.1, 105.1 |\n| A | a@example.invalid | fixture | 10, 105 -> 10.1, 105.1 |',
      ),
    ).toThrow();
  });
  for (const vehicle of ['boat', 'bike'] as const) {
    it(`configured ${vehicle} movement uses server points instead of client overrides`, async () => {
      const actor = {
        id: '34a9dcf6-da42-4dd2-8491-9b227b6de8ba',
        sessionId: 'session',
      };
      const id = '9ac43161-bb70-49d3-8a47-a397446a09e8';
      const waypoints =
        vehicle === 'boat'
          ? [
              { lat: 10, lng: 105 },
              { lat: 10.1, lng: 105.1 },
              { lat: 10.2, lng: 105.2 },
            ]
          : [
              { lat: 38.5, lng: -120.2 },
              { lat: 43.252, lng: -126.453 },
            ];
      vi.spyOn(controlled, 'loadControlledSimulationRoutes').mockReturnValue(
        new Map([['owner@example.invalid', { waypoints, vehicle }]]),
      );
      const state = new SimulationState();
      state.start(actor.id, actor.sessionId);
      const maps = {
        getDirections: vi.fn(async () => ({
          routes: [
            { overview_polyline: { points: '_p~iF~ps|U_ulLnnqC_mqNvxq`@' } },
          ],
        })),
      };
      const service: any = Object.assign(
        Object.create(AdminSimulationService.prototype),
        {
          state,
          queue: Promise.resolve(),
          motion: new Map(),
          maps,
          presence: { onlineIds: async () => [id] },
          services: { getServiceById: async () => ({ ownerId: 'owner' }) },
          db: { query: async () => [{ email: 'owner@example.invalid' }] },
          applyPoint: vi.fn(async () => {}),
          audit: vi.fn(async () => {}),
          list: vi.fn(async () => ({})),
        },
      );
      await service.startMotion(
        actor,
        id,
        12,
        'car',
        [
          { lat: 0, lng: 0 },
          { lat: 1, lng: 1 },
        ],
        'configured',
      );
      expect(service.applyPoint).toHaveBeenCalledWith(
        actor,
        'service',
        id,
        waypoints[0],
      );
      expect(service.motion.get(id).path.points.at(-1)).toEqual(
        waypoints.at(-1),
      );
      expect(service.motion.get(id).mode).toBe('configured');
      if (vehicle === 'boat') expect(maps.getDirections).not.toHaveBeenCalled();
      else
        expect(maps.getDirections).toHaveBeenCalledWith(
          '38.5,-120.2',
          '43.252,-126.453',
          'bike',
        );
    });
  }
});

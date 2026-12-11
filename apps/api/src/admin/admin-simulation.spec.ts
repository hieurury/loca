import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SimulationState,
  SIMULATION_LEASE_MS,
} from '../tracking/simulation-state.js';
import { AdminSimulationController } from './admin-simulation.controller.js';
import { AdminSimulationService } from './admin-simulation.service.js';
import { decodeRoute, pathMetrics, routePoint } from './simulation-motion.js';
import { BookingService } from '../service-requests/booking.service.js';
import {
  DEFAULT_POLICY,
  emptyBookingState,
} from '../service-requests/domain/booking.js';
const actor = {
  id: '34a9dcf6-da42-4dd2-8491-9b227b6de8ba',
  sessionId: 'current-session',
};
const account = 'a2a5f4ca-2acb-4d4a-ae8b-e5e7a152ed49',
  mobile = '9ac43161-bb70-49d3-8a47-a397446a09e8';
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});
describe('authenticated Admin simulation', () => {
  it('applies the first manual point immediately, cancels owned motion and rate-limits queued requests for three seconds', async () => {
    vi.useFakeTimers();
    const state = new SimulationState();
    state.start(actor.id, actor.sessionId);
    const applyPoint = vi.fn(async () => [mobile]);
    const service: any = Object.assign(
      Object.create(AdminSimulationService.prototype),
      {
        state,
        queue: Promise.resolve(),
        positionAvailableAt: 0,
        motion: new Map([[mobile, {}]]),
        applyPoint,
        audit: vi.fn(async () => {}),
        list: vi.fn(async () => ({})),
      },
    );
    const point = { lat: 10, lng: 105 };
    const results = await Promise.allSettled([
      service.position(actor, 'user', account, point),
      service.position(actor, 'user', account, point),
    ]);
    expect(results[0].status).toBe('fulfilled');
    expect(results[1]).toMatchObject({
      status: 'rejected',
      reason: { status: 429, response: { retryAfterMs: 3000 } },
    });
    expect(applyPoint).toHaveBeenCalledTimes(1);
    expect(service.motion.has(mobile)).toBe(false);
    vi.advanceTimersByTime(2999);
    await expect(
      service.position(actor, 'user', account, point),
    ).rejects.toMatchObject({ status: 429 });
    vi.advanceTimersByTime(1);
    await service.position(actor, 'user', account, point);
    expect(applyPoint).toHaveBeenCalledTimes(2);
  });
  it('cannot pass an Admin context through an ordinary position request body', async () => {
    const transaction = vi.fn();
    const booking = new BookingService({ transaction } as any);
    await expect(
      booking.command(account, 'simulation_body_key', {
        type: 'position',
        requestId: mobile,
        source: 'simulation',
        point: { lat: 10, lng: 105 },
        simulationAdmin: actor,
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(transaction).not.toHaveBeenCalled();
  });
  it('rechecks Admin role and live session before private simulation writes', async () => {
    const query = vi.fn(async () => []);
    const state = emptyBookingState();
    const booking = new BookingService({
      transaction: (work: any) => work(state, 1000, DEFAULT_POLICY, { query }),
    } as any);
    await expect(
      booking.command(
        account,
        'simulation_session_key',
        {
          type: 'position',
          requestId: mobile,
          source: 'simulation',
          point: { lat: 10, lng: 105 },
        },
        actor,
      ),
    ).rejects.toMatchObject({ status: 403 });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("u.role='ADMIN'"),
      [actor.id, actor.sessionId],
    );
    expect(state.commands).toEqual({});
  });
  it('controller always requires ADMIN, including reads and motion', () => {
    expect(Reflect.getMetadata('roles', AdminSimulationController)).toEqual([
      'ADMIN',
    ]);
    expect(
      Reflect.getMetadata('__guards__', AdminSimulationController).map(
        (g: any) => g.name,
      ),
    ).toEqual(['JwtAuthGuard', 'RolesGuard']);
  });
  it('is off initially, disabled in production and expires without an Admin heartbeat', () => {
    vi.useFakeTimers();
    const s = new SimulationState();
    expect(s.summary().active).toBe(false);
    expect(() => s.require(actor.id, actor.sessionId)).toThrow();
    s.start(actor.id, actor.sessionId);
    s.setAccount(account, { lat: 10, lng: 105 });
    expect(s.accountPoint(account)?.source).toBe('admin_simulation');
    expect(s.accountPoint(account)?.navigationEligible).toBe(true);
    expect(() => s.ping(actor.id, 'retired-session')).toThrow();
    vi.advanceTimersByTime(SIMULATION_LEASE_MS + 1);
    expect(s.accountPoint(account)).toBeNull();
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => s.start(actor.id, actor.sessionId)).toThrow();
  });
  it('rejects a different Admin session and generates only bounded SQL values before filtering', () => {
    const s = new SimulationState();
    s.start(actor.id, actor.sessionId);
    expect(() => s.start(actor.id, 'other-session')).toThrow();
    expect(() =>
      s.setService("id';DROP TABLE users;--", { lat: 10, lng: 105 }),
    ).toThrow();
    expect(() => s.setService(mobile, { lat: NaN, lng: 105 })).toThrow();
    expect(() => s.setService(mobile, { lat: 91, lng: 105 })).toThrow();
    s.setService(mobile, { lat: 10, lng: 105 });
    const sql = s.pointSql('original', false);
    expect(sql).toContain(`WHEN '${mobile}'::uuid`);
    expect(sql).toContain('ELSE original');
    s.clear();
    expect(s.pointSql('original', false)).toBe('original');
  });
  it('a new session clears expired account-only overrides before taking control', async () => {
    vi.useFakeTimers();
    const state = new SimulationState();
    state.start(actor.id, actor.sessionId);
    state.setAccount(account, { lat: 10, lng: 105 });
    vi.advanceTimersByTime(SIMULATION_LEASE_MS + 1);
    const service: any = Object.assign(
      Object.create(AdminSimulationService.prototype),
      {
        state,
        queue: Promise.resolve(),
        motion: new Map(),
        db: { query: vi.fn(async () => []) },
        presence: { stop: vi.fn(async () => {}) },
        bookings: { clearSimulationPosition: vi.fn(async () => {}) },
        list: vi.fn(async () => state.summary()),
      },
    );
    await service.start({ ...actor, sessionId: 'next-session' });
    expect(state.summary().active).toBe(true);
    expect(state.accountPoint(account)).toBeNull();
    expect(service.bookings.clearSimulationPosition).toHaveBeenCalledWith(
      actor,
      account,
    );
  });
  it('one owner override moves all owned MOBILE services without an owner login or account creation', async () => {
    const state = new SimulationState();
    state.start(actor.id, actor.sessionId);
    const query = vi.fn(async (sql: string) =>
      sql.includes('SELECT status')
        ? [{ status: 'ACTIVE' }]
        : sql.includes('AS mobile')
          ? [{ id: mobile, ownerId: account, mobile: true }]
          : sql.includes('WHERE s.owner_id')
            ? [{ id: mobile }]
            : [],
    );
    const updateLocation = vi.fn(),
      simulationPosition = vi.fn();
    const service: any = Object.assign(
      Object.create(AdminSimulationService.prototype),
      {
        state,
        db: { query },
        geo: { updateLocation },
        bookings: { simulationPosition },
      },
    );
    await service.applyPoint(actor, 'service', mobile, {
      lat: 10.02,
      lng: 105.7,
    });
    expect(state.accountPoint(account)?.lat).toBe(10.02);
    expect(state.services.get(mobile)).toEqual({ lat: 10.02, lng: 105.7 });
    expect(updateLocation).toHaveBeenCalledWith(
      expect.objectContaining({ simulation: true, serviceId: mobile }),
    );
    expect(simulationPosition).toHaveBeenCalledWith(actor, account, {
      lat: 10.02,
      lng: 105.7,
    });
    expect(
      query.mock.calls.every(([sql]) => !sql.includes('INSERT INTO users')),
    ).toBe(true);
  });
  it('a FIXED service override never relocates its owner account', async () => {
    const state = new SimulationState();
    state.start(actor.id, actor.sessionId);
    const query = vi.fn(async (sql: string) =>
      sql.includes('SELECT status')
        ? [{ status: 'ACTIVE' }]
        : sql.includes('AS mobile')
          ? [{ id: mobile, ownerId: account, mobile: false }]
          : [],
    );
    const service: any = Object.assign(
      Object.create(AdminSimulationService.prototype),
      {
        state,
        db: { query },
        geo: { updateLocation: vi.fn() },
        bookings: { simulationPosition: vi.fn() },
      },
    );
    await service.applyPoint(actor, 'service', mobile, { lat: 10, lng: 105 });
    expect(state.services.get(mobile)).toEqual({ lat: 10, lng: 105 });
    expect(state.accountPoint(account)).toBeNull();
  });
  it('route decoding and interpolation keep endpoints and reject malformed polylines', () => {
    const points = decodeRoute('_p~iF~ps|U_ulLnnqC_mqNvxq`@'),
      path = pathMetrics(points);
    expect(routePoint(path, 0)).toEqual(points[0]);
    expect(routePoint(path, path.total)).toEqual(points.at(-1));
    expect(routePoint(path, path.total / 2)).not.toEqual(points[0]);
    expect(() => decodeRoute('~')).toThrow();
  });
  it('bulkServiceStatus AVAILABLE activates offline approved services without filtering by is_active', async () => {
    const state = new SimulationState();
    state.start(actor.id, actor.sessionId);
    const offlineId = '33333333-3333-4333-8333-333333333333';
    const onlineId = '44444444-4444-4444-8444-444444444444';
    const query = vi.fn(async (sql: string) => {
      if (sql.includes('FROM services s') && sql.includes('JOIN users u')) {
        expect(sql).not.toContain('is_active = true');
        expect(sql).toContain("approval_status = 'APPROVED'");
        return [{ id: offlineId }, { id: onlineId }];
      }
      return [];
    });
    const updateOperatingStatus = vi.fn(async () => ({}));
    const simulationHeartbeat = vi.fn(async () => {});
    const stop = vi.fn(async () => {});
    const service: any = Object.assign(
      Object.create(AdminSimulationService.prototype),
      {
        state,
        motion: new Map(),
        queue: Promise.resolve(),
        db: { query },
        admin: { updateOperatingStatus },
        presence: { simulationHeartbeat, stop },
        list: vi.fn(async () => ({ ok: true })),
      },
    );
    await service.bulkServiceStatus(actor, 'AVAILABLE');
    expect(updateOperatingStatus).toHaveBeenCalledTimes(2);
    expect(updateOperatingStatus).toHaveBeenCalledWith(offlineId, actor.id, 'AVAILABLE');
    expect(updateOperatingStatus).toHaveBeenCalledWith(onlineId, actor.id, 'AVAILABLE');
    expect(simulationHeartbeat).toHaveBeenCalledWith([offlineId, onlineId]);
    expect(state.managed.has(offlineId)).toBe(true);
    expect(state.managed.has(onlineId)).toBe(true);
  });
});

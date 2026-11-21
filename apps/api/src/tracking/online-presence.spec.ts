import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  OnlinePresenceService,
  ONLINE_TTL_MS,
} from './online-presence.service.js';
function fixture() {
  const leases = new Map<string, number>();
  let enabled = true;
  const publishPresence = vi.fn(async () => {});
  const client = {
    status: 'ready',
    zrangebyscore: vi.fn(async () =>
      [...leases].filter(([, at]) => at > Date.now()).map(([id]) => id),
    ),
    zadd: vi.fn(async (_key: string, ...pairs: any[]) => {
      for (let i = 0; i < pairs.length; i += 2)
        leases.set(pairs[i + 1], pairs[i]);
    }),
    zrem: vi.fn(async (_key: string, ...ids: string[]) => {
      ids.forEach((id) => leases.delete(id));
    }),
    eval: vi.fn(async () => {
      const ids = [...leases]
        .filter(([, at]) => at <= Date.now())
        .map(([id]) => id);
      ids.forEach((id) => leases.delete(id));
      return ids;
    }),
  };
  const query = vi.fn(async (sql: string, params: any[]) => {
    if (sql.startsWith('UPDATE services')) {
      enabled = false;
      return [{ id: 'shop' }];
    }
    if (sql.startsWith('UPDATE service_presence')) return [];
    if (sql.includes('s.owner_id=$1'))
      return enabled && params[0] === 'owner'
        ? [{ id: 'shop', status: 'BUSY' }]
        : [];
    return enabled && params[0]?.includes('shop') ? [{ id: 'shop' }] : [];
  });
  const db = { query, transaction: async (fn: any) => fn({ query }) };
  const presence = new OnlinePresenceService(
    db as any,
    { getPresenceClient: () => client, publishPresence } as any,
  );
  return {
    presence,
    client,
    query,
    publishPresence,
    leases,
    disable: () => {
      enabled = false;
    },
  };
}
afterEach(() => vi.useRealTimers());
describe('online leases independent from service approval', () => {
  it('only an actual owner heartbeat establishes a lease; expiry hides without changing service permission', async () => {
    vi.useFakeTimers();
    const f = fixture();
    expect(await f.presence.visibleIds()).toEqual([]);
    expect((await f.presence.heartbeat('customer')).serviceIds).toEqual([]);
    expect((await f.presence.heartbeat('owner')).serviceIds).toEqual(['shop']);
    expect(f.publishPresence).toHaveBeenCalledWith({
      serviceId: 'shop',
      status: 'BUSY',
      isActive: true,
    });
    await vi.advanceTimersByTimeAsync(ONLINE_TTL_MS);
    expect(await f.presence.visibleIds()).toEqual([]);
    await f.presence.expire();
    expect(f.publishPresence).toHaveBeenLastCalledWith({
      serviceId: 'shop',
      status: 'OFFLINE',
      isActive: false,
    });
    expect(f.query.mock.calls.some(([sql]) => sql.startsWith('UPDATE'))).toBe(
      false,
    );
  });
  it('background renewals extend the lease, do not spam events and preserve BUSY', async () => {
    vi.useFakeTimers();
    const f = fixture();
    await f.presence.heartbeat('owner');
    await vi.advanceTimersByTimeAsync(60_000);
    await f.presence.heartbeat('owner');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await f.presence.visibleIds()).toEqual(['shop']);
    expect(f.publishPresence).toHaveBeenCalledTimes(1);
  });
  it('logout disables owner intent and drops leases without changing approval, positions or bookings', async () => {
    const f = fixture();
    await f.presence.heartbeat('owner');
    await f.presence.stopOwner('owner');
    expect(await f.presence.visibleIds()).toEqual([]);
    expect((await f.presence.heartbeat('owner')).serviceIds).toEqual([]);
    const writes = f.query.mock.calls.filter(([sql]) =>
      sql.startsWith('UPDATE'),
    );
    expect(writes[0][1]).toEqual(['owner']);
    expect(writes.map(([sql]) => sql).join(' ')).not.toMatch(
      /approval_status\s*=|booking\.|live_location\s*=/,
    );
  });
  it('an in-flight old heartbeat cannot resurrect a service switched off during its write', async () => {
    const f = fixture();
    const original = f.client.zadd.getMockImplementation()!;
    f.client.zadd.mockImplementationOnce(async (...args) => {
      await original(...args);
      f.disable();
    });
    expect((await f.presence.heartbeat('owner')).serviceIds).toEqual([]);
    expect(f.leases.size).toBe(0);
  });
  it('Redis failure fails closed and cannot publish online', async () => {
    const f = fixture();
    f.client.status = 'reconnecting';
    expect(await f.presence.visibleIds()).toEqual([]);
    await expect(f.presence.heartbeat('owner')).rejects.toMatchObject({
      status: 503,
    });
    expect(f.publishPresence).not.toHaveBeenCalled();
  });
});

import { TrackingGateway } from './tracking.gateway.js';
describe('tracking cannot bypass online presence', () => {
  it('refuses unauthenticated legacy location writes and filters old Redis geo results', async () => {
    const geo = {
      updateLocation: vi.fn(),
      getNearbyServices: vi.fn(async () => [
        { id: 'stale', meta: {} },
        { id: 'live', meta: {} },
      ]),
    };
    const online = { visibleIds: vi.fn(async () => ['live']) };
    const gateway = new TrackingGateway(geo as any, online as any);
    expect(
      (
        await gateway.handleDriverPing(
          {},
          { serviceId: 'forged', lat: 10, lng: 105 },
        )
      ).status,
    ).toBe('error');
    expect(geo.updateLocation).not.toHaveBeenCalled();
    const client = { emit: vi.fn() };
    const result = await gateway.handleSubscribeArea(client, {
      lat: 10,
      lng: 105,
    });
    expect(result.count).toBe(1);
    expect(client.emit).toHaveBeenCalledWith(
      'area:initial_live_services',
      expect.objectContaining({ items: [{ id: 'live', meta: {} }] }),
    );
  });
});

it('publishes the committed state without creating a new online lease',async()=>{
 const f=fixture();f.query.mockResolvedValue([{id:'shop',status:'AVAILABLE',isActive:true}]);
 await f.presence.publishOperatingStatus(['shop']);expect(f.client.zadd).not.toHaveBeenCalled();expect(f.publishPresence).toHaveBeenLastCalledWith({serviceId:'shop',status:'OFFLINE',isActive:false});
 f.leases.set('shop',Date.now()+90000);f.query.mockResolvedValue([{id:'shop',status:'BUSY',isActive:true}]);
 await f.presence.publishOperatingStatus(['shop']);expect(f.publishPresence).toHaveBeenLastCalledWith({serviceId:'shop',status:'BUSY',isActive:true});
});

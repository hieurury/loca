import { describe, expect, it, vi } from 'vitest';
import { AccountLocationService } from './account-location.service.js';
import type { AuthenticatedUser } from './strategies/jwt.strategy.js';

const user = { id: 'account', sessionId: 'active-session' } as AuthenticatedUser;
const sample = () => ({ lat: 10.1, lng: 105.2, accuracy: 15, capturedAt: Date.now() });

function service() {
  const query = vi.fn();
  const manager = { query };
  const db = { manager, transaction: vi.fn(async work => work(manager)) };
  return { location: new AccountLocationService(db as any), query, db };
}

describe('account position', () => {
  it('uses a fresh GPS sample for the active session instead of the configured point', async () => {
    const { location, query } = service();
    const position = sample();
    query.mockResolvedValueOnce([{ ready: true }]).mockResolvedValueOnce([position]);
    expect(await location.get(user)).toEqual({ location: { ...position, source: 'gps' } });
    expect(query.mock.calls[1][1]).toEqual([user.id, user.sessionId]);
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('never substitutes a service registration or old simulator point for account GPS', async () => {
    const { location, query } = service();
    query.mockResolvedValueOnce([{ ready: true }]).mockResolvedValueOnce([]);
    expect(await location.get(user)).toEqual({ location: null });
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('rejects stale samples and a write from a session retired after authorization', async () => {
    const { location, query, db } = service();
    await expect(location.save(user, { ...sample(), capturedAt: Date.now() - 61_000 })).rejects.toThrow();
    expect(db.transaction).not.toHaveBeenCalled();
    query.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    await expect(location.save(user, sample())).rejects.toThrow('Phiên đăng nhập không còn hiệu lực');
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('returns the position read back from the database after a write', async () => {
    const { location, query } = service();
    const newest = sample();
    query.mockResolvedValueOnce([]).mockResolvedValueOnce([{}]).mockResolvedValueOnce([{ ready: true }])
      .mockResolvedValueOnce([[],0]).mockResolvedValueOnce([]).mockResolvedValueOnce([newest]);
    expect(await location.save(user, { ...newest, lng: 105.5, capturedAt: newest.capturedAt - 1000 }))
      .toEqual({ location: { ...newest, source: 'gps' } });
    expect(query.mock.calls[3][0]).toContain('account_locations.captured_at<excluded.captured_at');
    expect(query.mock.calls[4][0]).toContain('profile.base_location IS NULL AND service.base_location IS NULL');
    expect(query.mock.calls[4][0]).toContain('location.session_id=$2');
    expect(query.mock.calls[4][1]).toEqual([user.id,user.sessionId]);
  });
  it('publishes accepted mobile GPS only after its database transaction commits', async () => {
    const {query,db} = service();
    const current=sample(); const moved={serviceId:'mobile',lat:current.lat,lng:current.lng,isActive:true,updatedAt:current.capturedAt};
    let committed=false;
    db.transaction.mockImplementation(async work=>{const result=await work(db.manager);committed=true;return result;});
    const updateLocation=vi.fn(async ()=>{expect(committed).toBe(true);});
    const location=new AccountLocationService(db as any,{updateLocation} as any);
    query.mockResolvedValueOnce([]).mockResolvedValueOnce([{}]).mockResolvedValueOnce([{ready:true}])
      .mockResolvedValueOnce([]).mockResolvedValueOnce([[moved],1]).mockResolvedValueOnce([current]);
    await location.save(user,current);
    expect(updateLocation).toHaveBeenCalledExactlyOnceWith(moved);
  });

});

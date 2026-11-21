import { afterEach, describe, expect, it, vi } from 'vitest';
import { TokenService } from './token.service.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';
import { UserStatus } from './enums/auth.enums.js';
import { UserSecurityEntity } from './entities/user-security.entity.js';
import { RefreshTokenEntity } from './entities/refresh-token.entity.js';

function fixture(status = UserStatus.ACTIVE, deletedAt: Date | null = null) {
  const user = { id: 'user', status, deletedAt };
  const record = { id: 'session', userId: 'user', deviceInfo: 'device', revokedAt: null };
  const repository: any = { findOne: vi.fn().mockResolvedValue(record), save: vi.fn().mockImplementation(async x => ({ id: 'new-session', ...x })), create: vi.fn(x => x), update: vi.fn().mockResolvedValue({affected:0}) };
  const users = { findOne: vi.fn().mockResolvedValue(user) };
  const manager = { query: vi.fn().mockResolvedValue([{ready:false}]), getRepository: vi.fn(entity => entity === RefreshTokenEntity ? repository : entity === UserSecurityEntity ? { findOne: async () => ({ passwordChangedAt: null }) } : users) };
  repository.manager = manager;
  repository.manager.transaction = vi.fn(action => action(manager));
  const jwt = { sign: vi.fn().mockReturnValue('signed') };
  return { service: new TokenService(jwt as any, repository), repository, users, jwt };
}

describe('refresh security', () => {
  it('consumes the locked token and persists its replacement in the same transaction', async () => {
    const { service, repository, jwt } = fixture();
    const result = await service.rotateRefreshToken('old');
    expect(repository.manager.transaction).toHaveBeenCalledOnce();
    expect(repository.findOne.mock.calls[1][0].lock).toEqual({ mode: 'pessimistic_write' });
    expect(repository.save).toHaveBeenCalledOnce();
    expect(repository.save.mock.calls[0][0]).toMatchObject({ id: 'session', revokedAt: null });
    expect(jwt.sign).toHaveBeenCalledWith(expect.objectContaining({ sid: 'session' }));
    expect(result.tokenPair.refreshToken).not.toBe('old');
  });
  it.each([UserStatus.DEACTIVATED, UserStatus.PENDING_VERIFICATION, UserStatus.LOCKED])('does not issue tokens for %s', async status => {
    const { service, repository, jwt } = fixture(status);
    await expect(service.rotateRefreshToken('old')).rejects.toThrow();
    expect(repository.save).not.toHaveBeenCalled();
    expect(jwt.sign).not.toHaveBeenCalled();
  });
  it('rejects a deleted account', async () => {
    const { service } = fixture(UserStatus.ACTIVE, new Date());
    await expect(service.rotateRefreshToken('old')).rejects.toThrow();
  });
  it('rejects an already consumed or expired token', async () => {
    const { service, repository } = fixture();
    repository.findOne.mockResolvedValue(null);
    await expect(service.rotateRefreshToken('old')).rejects.toThrow();
    expect(repository.save).not.toHaveBeenCalled();
  });
  it('retires previous sessions before issuing the newly logged-in session', async () => {
    const { service, repository, jwt } = fixture();
    await service.createTokenPair({ id:'user' } as any);
    expect(repository.update).toHaveBeenCalledWith(expect.objectContaining({ userId:'user' }), { revokedAt: expect.any(Date) });
    expect(repository.update.mock.invocationCallOrder[0]).toBeLessThan(repository.save.mock.invocationCallOrder[0]);
    expect(jwt.sign).toHaveBeenCalledWith(expect.objectContaining({ sid:'new-session' }));
  });
});

describe('JWT account eligibility', () => {
  const oldSecret = process.env.JWT_ACCESS_SECRET;
  afterEach(() => { if (oldSecret === undefined) delete process.env.JWT_ACCESS_SECRET; else process.env.JWT_ACCESS_SECRET = oldSecret; });
  it.each(Object.values(UserStatus))('checks %s on every authenticated request', async status => {
    process.env.JWT_ACCESS_SECRET = 'isolated-test-secret';
    const strategy = new JwtStrategy({ findOne: async () => ({ id: 'user', status }) } as any, { findOne: async () => ({ passwordChangedAt: null }) } as any, { existsBy: async () => true } as any);
    const result = strategy.validate({ sub: 'user', email: null, role: 'USER', sid: 'session' });
    if (status === UserStatus.ACTIVE) expect(await result).toMatchObject({ id: 'user' });
    else await expect(result).rejects.toThrow();
  });
});

describe('access token credential version', () => {
  it('rejects the previous version and accepts the new version within the same second', async () => {
    const before=process.env.JWT_ACCESS_SECRET;
    process.env.JWT_ACCESS_SECRET='isolated-constructor-secret';
    try {
      const now=new Date('2026-11-05T00:00:00.123Z');
      const strategy=new JwtStrategy({findOne:async()=>({id:'user',status:UserStatus.ACTIVE})} as any,{findOne:async()=>({passwordChangedAt:now})} as any,{existsBy:async({id}:{id:string})=> id==='current-session'} as any);
      const payload={sub:'user',email:null,role:'USER',sid:'current-session'};
      await expect(strategy.validate(payload)).rejects.toThrow();
      await expect(strategy.validate({...payload,credentialVersion:'2026-11-05T00:00:00.122Z'})).rejects.toThrow();
      await expect(strategy.validate({...payload,sid:'old-session',credentialVersion:now.toISOString()})).rejects.toThrow();
      expect(await strategy.validate({...payload,credentialVersion:now.toISOString()})).toMatchObject({id:'user'});
    } finally { if(before===undefined)delete process.env.JWT_ACCESS_SECRET;else process.env.JWT_ACCESS_SECRET=before; }
  });
});

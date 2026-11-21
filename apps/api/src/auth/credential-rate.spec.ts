import { expect, it, vi } from 'vitest';
import { CredentialRateGuard } from './credential-rate.guard.js';
const context = (email='person@example.invalid') => ({ switchToHttp: () => ({ getRequest: () => ({ip:'127.0.0.1',body:{email}}) }), getHandler: () => function forgotPassword(){} });
it('enforces distributed email limit and does not put email in Redis keys', async () => {
  const evalMock=vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(6);
  const guard=new CredentialRateGuard({getPresenceClient:()=>({status:'ready',eval:evalMock})} as any);
  await expect(guard.canActivate(context() as any)).rejects.toMatchObject({status:429});
  expect(JSON.stringify(evalMock.mock.calls)).not.toContain('person@example.invalid');
  expect(evalMock.mock.calls[0][0]).toContain("redis.call('EXPIRE'");
});
it('fails closed when Redis is unavailable', async () => {
  const guard=new CredentialRateGuard({getPresenceClient:()=>({status:'reconnecting'})} as any);
  await expect(guard.canActivate(context() as any)).rejects.toMatchObject({status:503});
});
it('allows requests below both limits', async () => {
  const guard=new CredentialRateGuard({getPresenceClient:()=>({status:'ready',eval:async()=>1})} as any);
  expect(await guard.canActivate(context() as any)).toBe(true);
});

it('applies the same login bucket to email and the legacy identifier', async () => {
  const evalMock = vi.fn().mockResolvedValue(1);
  const guard = new CredentialRateGuard({ getPresenceClient: () => ({ status: 'ready', eval: evalMock }) } as any);
  const login = (body: object) => ({
    switchToHttp: () => ({ getRequest: () => ({ ip: '127.0.0.1', body }) }),
    getHandler: () => function login() {},
  });
  await guard.canActivate(login({ email: 'test@example.invalid' }) as any);
  await guard.canActivate(login({ identifier: ' TEST@example.invalid ' }) as any);
  expect(evalMock.mock.calls[1][2]).toBe(evalMock.mock.calls[3][2]);
  expect(evalMock.mock.calls[1][2]).toContain('loca:auth:limit:login:email:');
});

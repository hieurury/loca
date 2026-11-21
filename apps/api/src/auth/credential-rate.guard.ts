import { CanActivate, ExecutionContext, HttpException, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { RedisGeoService } from '../tracking/redis-geo.service.js';

// Fixed-window counters and TTL are committed atomically across API instances.
const COUNT = `local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n`;
@Injectable()
export class CredentialRateGuard implements CanActivate {
  constructor(@Inject(RedisGeoService) private readonly geo: RedisGeoService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const action = context.getHandler().name;
    const client = this.geo.getPresenceClient();
    if (client.status !== 'ready') throw new ServiceUnavailableException('Tạm thời chưa thể xử lý xác thực. Vui lòng thử lại');
    const rawIdentity = request.body?.email ?? request.body?.identifier;
    const identity = typeof rawIdentity === 'string' ? rawIdentity.trim().toLowerCase() : '';
    const hash = (value: string) => createHash('sha256').update(value).digest('hex');
    // Do not trust client-controlled forwarded headers; Express supplies request.ip.
    const keys = [`loca:auth:limit:${action}:ip:${hash(request.ip ?? 'unknown')}`];
    if (identity) keys.push(`loca:auth:limit:${action}:email:${hash(identity)}`);
    try {
      for (const [index, key] of keys.entries()) {
        const count = Number(await client.eval(COUNT, 1, key, 900));
        const limit = index === 0 ? 30 : action === 'forgotPassword' ? 5 : 10;
        if (count > limit) throw new HttpException('Quá nhiều lần thử. Vui lòng thử lại sau 15 phút', 429);
      }
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new ServiceUnavailableException('Tạm thời chưa thể xử lý xác thực. Vui lòng thử lại');
    }
    return true;
  }
}

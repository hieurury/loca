import { createHash } from 'node:crypto';
import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Optional,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { RedisGeoService } from '../../tracking/redis-geo.service.js';
import { type AiConfig, loadAiConfig } from '../ai.config.js';
import { AI_CONFIG_TOKEN } from '../ai.dto.js';

const WINDOW_SECONDS = 60;
const WINDOW_MS = WINDOW_SECONDS * 1000;
const MAX_LOCAL_BUCKETS = 2_000;

const RATE_LIMIT_LUA = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
local ttl = redis.call('TTL', KEYS[1])
return { current, ttl }
`;

interface LocalBucket {
  count: number;
  resetAt: number;
}

type RequestWithUser = Request & {
  user?: {
    id?: string;
    role?: string;
  };
};

@Injectable()
export class AiRateLimitGuard implements CanActivate {
  private readonly localBuckets = new Map<string, LocalBucket>();

  constructor(
    @Optional()
    @Inject(RedisGeoService)
    private readonly redisGeo?: RedisGeoService,
    @Optional()
    @Inject(AI_CONFIG_TOKEN)
    private readonly configOverride?: AiConfig,
  ) {}

  private getConfig(): AiConfig {
    return this.configOverride ?? loadAiConfig();
  }

  private hashKey(raw: string): string {
    return createHash('sha256').update(raw).digest('hex').slice(0, 32);
  }

  private consumeLocalBucket(
    bucketKey: string,
    now: number,
  ): { count: number; retryAfterSeconds: number } {
    if (this.localBuckets.size >= MAX_LOCAL_BUCKETS) {
      for (const [k, v] of this.localBuckets.entries()) {
        if (v.resetAt <= now) {
          this.localBuckets.delete(k);
        }
      }
      if (this.localBuckets.size >= MAX_LOCAL_BUCKETS) {
        this.localBuckets.clear();
      }
    }

    const existing = this.localBuckets.get(bucketKey);
    if (!existing || existing.resetAt <= now) {
      const resetAt = now + WINDOW_MS;
      this.localBuckets.set(bucketKey, { count: 1, resetAt });
      return { count: 1, retryAfterSeconds: WINDOW_SECONDS };
    }

    existing.count += 1;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((existing.resetAt - now) / 1000),
    );
    return { count: existing.count, retryAfterSeconds };
  }

  private async incrementCounter(
    key: string,
  ): Promise<{ count: number; retryAfterSeconds: number }> {
    const client = this.redisGeo?.getPresenceClient();
    if (client && client.status === 'ready') {
      try {
        const res = await client.eval(
          RATE_LIMIT_LUA,
          1,
          key,
          String(WINDOW_SECONDS),
        );
        if (Array.isArray(res) && res.length >= 2) {
          const count = Number(res[0]);
          const ttl = Number(res[1]);
          if (Number.isFinite(count) && count >= 1) {
            const retryAfterSeconds =
              Number.isFinite(ttl) && ttl > 0 ? ttl : WINDOW_SECONDS;
            return { count, retryAfterSeconds };
          }
        }
      } catch {
        // Fallback smoothly to in-memory counter if Redis temporarily fails.
      }
    }

    return this.consumeLocalBucket(key, Date.now());
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const config = this.getConfig();
    if (!config.enabled) {
      // Let controller fail fast with HTTP 503 AI_DISABLED rather than HTTP 429.
      return true;
    }

    const http = context.switchToHttp();
    const req = http.getRequest<RequestWithUser>();
    const res = http.getResponse<Response>();

    const userId =
      typeof req.user?.id === 'string' && req.user.id.trim().length > 0
        ? req.user.id.trim()
        : null;

    const ip =
      (typeof req.ip === 'string' && req.ip.trim()) ||
      (typeof req.socket?.remoteAddress === 'string' &&
        req.socket.remoteAddress.trim()) ||
      'unknown';

    const limit = userId
      ? config.rateLimitUserPerMin
      : config.rateLimitGuestPerMin;
    const key = userId
      ? `loca:ai:rl:user:${this.hashKey(userId)}`
      : `loca:ai:rl:guest:${this.hashKey(ip)}`;

    const { count, retryAfterSeconds } = await this.incrementCounter(key);

    if (count > limit) {
      res?.setHeader?.('Retry-After', String(retryAfterSeconds));
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          code: 'RATE_LIMITED',
          message: `Bạn đã vượt quá giới hạn ${limit} lượt hỏi AI mỗi phút. Vui lòng thử lại sau ${retryAfterSeconds} giây.`,
          retryAfterSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}

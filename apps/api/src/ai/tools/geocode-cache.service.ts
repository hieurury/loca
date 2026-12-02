import { Inject, Injectable, Optional } from '@nestjs/common';
import { MapService } from '../../map/map.service.js';
import { RedisGeoService } from '../../tracking/redis-geo.service.js';
import { stripVietnameseDiacritics } from './lexical-search.util.js';

export interface GeocodeLookupResult {
  found: boolean;
  query: string;
  latitude: number | null;
  longitude: number | null;
  formattedAddress: string | null;
  cached: boolean;
  rateLimited?: boolean;
  error?: string;
}

interface CachedGeocodeValue {
  latitude: number;
  longitude: number;
  formattedAddress: string;
  expiresAt: number;
}

const CACHE_PREFIX = 'loca:ai:geocode:v1:';
const CACHE_TTL_SECONDS = 86_400;
const MAX_MEM_ENTRIES = 200;

@Injectable()
export class GeocodeCacheService {
  private readonly memCache = new Map<string, CachedGeocodeValue>();
  private readonly pending = new Map<string, Promise<GeocodeLookupResult>>();

  constructor(
    @Inject(MapService) private readonly mapService: MapService,
    @Optional() @Inject(RedisGeoService) private readonly redisGeo?: RedisGeoService,
  ) {}

  private normalizeKey(query: string): string {
    return stripVietnameseDiacritics(query).replace(/\s+/g, ' ');
  }

  private getReadyRedis() {
    try {
      const client = this.redisGeo?.getPresenceClient();
      return client && client.status === 'ready' ? client : null;
    } catch {
      return null;
    }
  }

  private readMemory(normKey: string): CachedGeocodeValue | null {
    const entry = this.memCache.get(normKey);
    if (!entry) return null;
    if (Date.now() >= entry.expiresAt) {
      this.memCache.delete(normKey);
      return null;
    }
    return entry;
  }

  private writeMemory(normKey: string, value: CachedGeocodeValue): void {
    if (this.memCache.size >= MAX_MEM_ENTRIES) {
      const oldestKey = this.memCache.keys().next().value;
      if (oldestKey !== undefined) this.memCache.delete(oldestKey);
    }
    this.memCache.set(normKey, value);
  }

  async lookup(rawQuery: string): Promise<GeocodeLookupResult> {
    const query = rawQuery.trim().slice(0, 200);
    const normKey = this.normalizeKey(query);
    if (!normKey) {
      return {
        found: false,
        query,
        latitude: null,
        longitude: null,
        formattedAddress: null,
        cached: false,
        error: 'Tên khu vực tìm kiếm không hợp lệ.',
      };
    }

    const memHit = this.readMemory(normKey);
    if (memHit) {
      return {
        found: true,
        query,
        latitude: memHit.latitude,
        longitude: memHit.longitude,
        formattedAddress: memHit.formattedAddress,
        cached: true,
      };
    }

    const redis = this.getReadyRedis();
    if (redis) {
      try {
        const raw = await redis.get(`${CACHE_PREFIX}${normKey}`);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<CachedGeocodeValue>;
          if (
            typeof parsed.latitude === 'number' &&
            typeof parsed.longitude === 'number'
          ) {
            const cachedVal: CachedGeocodeValue = {
              latitude: parsed.latitude,
              longitude: parsed.longitude,
              formattedAddress: parsed.formattedAddress || query,
              expiresAt: Date.now() + CACHE_TTL_SECONDS * 1000,
            };
            this.writeMemory(normKey, cachedVal);
            return {
              found: true,
              query,
              latitude: cachedVal.latitude,
              longitude: cachedVal.longitude,
              formattedAddress: cachedVal.formattedAddress,
              cached: true,
            };
          }
        }
      } catch {
        // Ignore transient Redis read errors and fall through to MapService.
      }
    }

    const inFlight = this.pending.get(normKey);
    if (inFlight) return inFlight;

    const work = (async (): Promise<GeocodeLookupResult> => {
      try {
        const resolved = await this.mapService.forwardGeocode(query);
        if (!resolved) {
          return {
            found: false,
            query,
            latitude: null,
            longitude: null,
            formattedAddress: null,
            cached: false,
          };
        }
        const entry: CachedGeocodeValue = {
          latitude: resolved.latitude,
          longitude: resolved.longitude,
          formattedAddress: resolved.formattedAddress || query,
          expiresAt: Date.now() + CACHE_TTL_SECONDS * 1000,
        };
        this.writeMemory(normKey, entry);

        const activeRedis = this.getReadyRedis();
        if (activeRedis) {
          try {
            await activeRedis.set(
              `${CACHE_PREFIX}${normKey}`,
              JSON.stringify({
                latitude: entry.latitude,
                longitude: entry.longitude,
                formattedAddress: entry.formattedAddress,
              }),
              'EX',
              CACHE_TTL_SECONDS,
            );
          } catch {
            // Do not fail lookup if Redis cache write fails.
          }
        }

        return {
          found: true,
          query,
          latitude: entry.latitude,
          longitude: entry.longitude,
          formattedAddress: entry.formattedAddress,
          cached: false,
        };
      } catch (err: any) {
        const status =
          typeof err?.getStatus === 'function'
            ? err.getStatus()
            : err?.status;
        if (status === 429) {
          return {
            found: false,
            query,
            latitude: null,
            longitude: null,
            formattedAddress: null,
            cached: false,
            rateLimited: true,
            error:
              'Dịch vụ bản đồ tạm thời giới hạn lượt định vị; hãy thử tìm trực tiếp theo tên địa danh.',
          };
        }
        return {
          found: false,
          query,
          latitude: null,
          longitude: null,
          formattedAddress: null,
          cached: false,
          error: 'Không thể định vị địa danh vào lúc này.',
        };
      }
    })();

    this.pending.set(normKey, work);
    try {
      return await work;
    } finally {
      this.pending.delete(normKey);
    }
  }
}

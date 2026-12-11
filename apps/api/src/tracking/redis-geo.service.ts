import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { Redis } from 'ioredis';

export class LocationPayload {
  simulation?: boolean;
  serviceId: string;
  lat: number;
  lng: number;
  bearing?: number;
  speedKmH?: number;
  status?: string;
  isActive?: boolean;
  name?: string;
  categorySlug?: string;
  updatedAt?: number;
}

export class NearbyGeoItem {
  id: string;
  latitude: number;
  longitude: number;
  distanceMeters: number;
  meta: Record<string, string>;
}

@Injectable()
export class RedisGeoService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisGeoService.name);
  private client: Redis;
  private pubClient: Redis;
  private subClient: Redis;

  private readonly GEO_KEY = 'loca:geo:services';
  private readonly META_PREFIX = 'loca:service:meta:';
  private readonly CHANNEL_LOCATION = 'loca:chan:location_updated';

  // Bộ đệm ghi nhớ các service đã cập nhật gần đây để Write-Behind worker đồng bộ về PostgreSQL
  private readonly dirtyServicesMap = new Map<string, { lat: number; lng: number; updatedAt: Date }>();

  constructor() {
    const host = process.env.REDIS_HOST || 'localhost';
    const port = Number(process.env.REDIS_PORT) || 6379;
    const password = process.env.REDIS_PASSWORD || undefined;

    this.client = new Redis({
      host,
      port,
      password,
      retryStrategy: (times) => Math.min(times * 100, 3000),
      maxRetriesPerRequest: null,
    });

    this.pubClient = this.client.duplicate();
    this.subClient = this.client.duplicate();

    this.client.on('connect', () => {
      this.logger.log(`Redis Geo Client đã kết nối thành công tới ${host}:${port}`);
    });

    this.client.on('error', (err) => {
      this.logger.warn(`Redis Geo Client cảnh báo kết nối: ${err.message}`);
    });
  }

  getPresenceClient(){return this.client;}
  async publishPresence(payload:{serviceId:string;status:string;isActive:boolean}){if(this.pubClient.status==='ready')await this.pubClient.publish('loca:chan:presence_changed',JSON.stringify({...payload,presenceOnly:true}));}
  onModuleInit() {
    this.logger.log('RedisGeoService đã sẵn sàng hoạt động.');
  }

  async onModuleDestroy() {
    await Promise.allSettled([
      this.client?.quit(),
      this.pubClient?.quit(),
      this.subClient?.quit(),
    ]);
  }

  /**
   * Cập nhật tọa độ tức thời của dịch vụ vào Redis Geo và Redis Hash
   */
  async updateLocation(payload: LocationPayload): Promise<void> {
    const { serviceId, lat, lng } = payload;
    if (typeof lat !== 'number' || typeof lng !== 'number') return;

    const sampleTime =
      typeof payload.updatedAt === 'number' && Number.isFinite(payload.updatedAt)
        ? payload.updatedAt
        : Date.now();
    const metaKey = `${this.META_PREFIX}${serviceId}`;

    try {
      const pipeline = this.client.pipeline();

      // 1. Cập nhật chỉ số không gian địa lý In-Memory
      pipeline.geoadd(this.GEO_KEY, lng, lat, serviceId);

      // 2. Cập nhật metadata với TTL 90s
      const metaObj: Record<string, string | number> = {
        lat,
        lng,
        bearing: payload.bearing ?? 0,
        speedKmH: payload.speedKmH ?? 0,
        status: payload.status ?? 'AVAILABLE',
        isActive: payload.isActive !== false ? 'true' : 'false',
        updatedAt: sampleTime,
      };
      if (payload.name) metaObj.name = payload.name;
      if (payload.categorySlug) metaObj.categorySlug = payload.categorySlug;

      pipeline.hset(metaKey, metaObj);
      pipeline.expire(metaKey, 90);

      // 3. Publish delta ra Redis Pub/Sub channel
      const pubPayload = JSON.stringify({ ...payload, updatedAt: sampleTime });
      pipeline.publish(this.CHANNEL_LOCATION, pubPayload);

      await pipeline.exec();

      // Đánh dấu dirty để worker đồng bộ về PostgreSQL
      if (!payload.simulation) this.dirtyServicesMap.set(serviceId, {
        lat,
        lng,
        updatedAt: new Date(sampleTime),
      });
    } catch (err: any) {
      this.logger.error(`Lỗi cập nhật Redis Geo cho service ${serviceId}: ${err?.message ?? err}`);
    }
  }

  /**
   * Tìm kiếm các dịch vụ trong bán kính radiusKm (Redis In-Memory)
   */
  async getNearbyServices(lat: number, lng: number, radiusKm: number): Promise<NearbyGeoItem[]> {
    try {
      // Dùng GEOSEARCH (Redis 6.2+) lấy các ID trong bán kính
      const results: any = await (this.client as any).geosearch(
        this.GEO_KEY,
        'FROMLONLAT',
        lng,
        lat,
        'BYRADIUS',
        radiusKm * 1000,
        'm',
        'ASC',
        'WITHCOORD',
        'WITHDIST',
      );

      if (!results || results.length === 0) return [];

      const items: NearbyGeoItem[] = [];
      const pipeline = this.client.pipeline();

      for (const res of results) {
        const id = res[0];
        pipeline.hgetall(`${this.META_PREFIX}${id}`);
      }

      const metaResults = await pipeline.exec();

      for (let i = 0; i < results.length; i++) {
        const [id, distStr, coords] = results[i];
        const meta = (metaResults?.[i]?.[1] as Record<string, string>) || {};

        items.push({
          id,
          distanceMeters: Math.round(Number(distStr) || 0),
          longitude: Number(coords[0]),
          latitude: Number(coords[1]),
          meta,
        });
      }

      return items;
    } catch (err: any) {
      this.logger.error(`Lỗi query Redis Geo search: ${err?.message ?? err}`);
      return [];
    }
  }

  /**
   * Lấy tọa độ trực tiếp của 1 service cụ thể từ Redis
   */
  async getServiceLocation(serviceId: string): Promise<{ lat: number; lng: number; meta: Record<string, string> } | null> {
    try {
      const [pos, meta] = await Promise.all([
        this.client.geopos(this.GEO_KEY, serviceId),
        this.client.hgetall(`${this.META_PREFIX}${serviceId}`),
      ]);

      if (!pos || !pos[0]) return null;
      return {
        lng: Number(pos[0][0]),
        lat: Number(pos[0][1]),
        meta: meta || {},
      };
    } catch (err) {
      return null;
    }
  }

  /**
   * Xóa một dịch vụ khỏi Redis khi offline hoặc hủy đăng ký
   */
  async removeService(serviceId: string): Promise<void> {
    try {
      await this.client
        .pipeline()
        .zrem(this.GEO_KEY, serviceId)
        .del(`${this.META_PREFIX}${serviceId}`)
        .exec();
      this.dirtyServicesMap.delete(serviceId);
    } catch (e) {
      // ignore
    }
  }

  /**
   * Trích xuất và làm sạch danh sách các service cần flush về PostgreSQL
   */
  restoreDirtyServices(items: Array<{serviceId:string; latitude:number; longitude:number; lastUpdated:Date}>): void {
    for (const item of items) {
      const current = this.dirtyServicesMap.get(item.serviceId);
      if (!current || current.updatedAt < item.lastUpdated) {
        this.dirtyServicesMap.set(item.serviceId, {
          lat: item.latitude, lng: item.longitude, updatedAt: item.lastUpdated,
        });
      }
    }
  }

  drainDirtyServices(): Array<{
    serviceId: string;
    latitude: number;
    longitude: number;
    lastUpdated: Date;
  }> {
    const list: Array<{
      serviceId: string;
      latitude: number;
      longitude: number;
      lastUpdated: Date;
    }> = [];

    for (const [serviceId, data] of this.dirtyServicesMap.entries()) {
      list.push({
        serviceId,
        latitude: data.lat,
        longitude: data.lng,
        lastUpdated: data.updatedAt,
      });
    }

    this.dirtyServicesMap.clear();
    return list;
  }

  /**
   * Trả về subscriber client để WebSocket Gateway lắng nghe Pub/Sub
   */
  getSubscriberClient(): Redis {
    return this.subClient;
  }
}

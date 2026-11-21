import {
  Inject,
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RedisGeoService } from './redis-geo.service.js';
export const ONLINE_TTL_MS = 90_000;
const KEY = 'loca:presence:online:v1';
@Injectable()
export class OnlinePresenceService implements OnModuleInit, OnModuleDestroy {
  private timer: ReturnType<typeof setInterval> | undefined;
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(RedisGeoService) private readonly geo: RedisGeoService,
  ) {}
  private client() {
    const client = this.geo.getPresenceClient();
    if (client.status !== 'ready')
      throw new ServiceUnavailableException(
        'Chưa đồng bộ được trạng thái trực tuyến',
      );
    return client;
  }
  async onlineIds(): Promise<string[]> {
    try {
      return await this.client().zrangebyscore(KEY, `(${Date.now()}`, '+inf');
    } catch {
      return [];
    }
  }
  async visibleIds(): Promise<string[]> {
    const ids = await this.onlineIds();
    if (!ids.length) return [];
    const rows = await this.db.query(
      `SELECT s.id FROM services s JOIN service_presence p ON p.service_id=s.id JOIN users u ON u.id=s.owner_id WHERE s.id=ANY($1::uuid[]) AND s.deleted_at IS NULL AND s.is_active=true AND s.approval_status='APPROVED' AND (s.suspended_until IS NULL OR s.suspended_until<=NOW()) AND p.status IN ('AVAILABLE','BUSY','PAUSED') AND u.status='ACTIVE' AND u.deleted_at IS NULL`,
      [ids],
    );
    return rows.map((r: any) => r.id);
  }
  async acceptingIds(allowBusyFood = true): Promise<string[]> {
    const ids=await this.visibleIds();if(!ids.length)return [];
    const rows=await this.db.query(`SELECT s.id FROM services s JOIN service_presence p ON p.service_id=s.id JOIN service_types t ON t.id=s.service_type_id JOIN service_categories c ON c.id=t.category_id WHERE s.id=ANY($1::uuid[]) AND (p.status='AVAILABLE' OR ($2::boolean AND p.status='BUSY' AND c.slug='an-uong'))`,[ids,allowBusyFood]);
    return rows.map((r:any)=>r.id);
  }
  /** Broadcast committed operating state without creating online presence. */
  async publishOperatingStatus(serviceIds:string[]){
    if(!serviceIds.length)return;
    const online=new Set(await this.onlineIds());
    const rows=await this.db.query(`SELECT s.id,s.is_active AS "isActive",p.status FROM services s JOIN service_presence p ON p.service_id=s.id WHERE s.id=ANY($1::uuid[])`,[serviceIds]);
    for(const row of rows)await this.geo.publishPresence({serviceId:row.id,status:online.has(row.id)?row.status:'OFFLINE',isActive:row.isActive&&online.has(row.id)});
  }
  async heartbeat(ownerId: string) {
    const rows = await this.db.query(
      `SELECT s.id,p.status FROM services s JOIN service_presence p ON p.service_id=s.id JOIN users u ON u.id=s.owner_id WHERE s.owner_id=$1 AND s.deleted_at IS NULL AND s.is_active=true AND s.approval_status='APPROVED' AND (s.suspended_until IS NULL OR s.suspended_until<=NOW()) AND p.status IN ('AVAILABLE','BUSY','PAUSED') AND u.status='ACTIVE' AND u.deleted_at IS NULL`,
      [ownerId],
    );
    const client = this.client(),
      known = new Set(await this.onlineIds());
    if (rows.length)
      await client.zadd(
        KEY,
        ...rows.flatMap((r: any) => [Date.now() + ONLINE_TTL_MS, r.id]),
      );
    // Recheck after the write: a concurrent explicit off/logout must win over an older heartbeat.
    const valid = new Set(await this.visibleIds());
    for (const r of rows) {
      if (!valid.has(r.id)) await client.zrem(KEY, r.id);
      else if (!known.has(r.id))
        await this.geo.publishPresence({
          serviceId: r.id,
          status: r.status,
          isActive: true,
        });
    }
    return {
      serviceIds: rows
        .filter((r: any) => valid.has(r.id))
        .map((r: any) => r.id),
      services: rows
        .filter((r: any) => valid.has(r.id))
        .map((r: any) => ({ id: r.id, status: r.status })),
      expiresInSeconds: ONLINE_TTL_MS / 1000,
    };
  }
  /** Only the guarded Admin simulation calls this; ordinary moderation never mints a lease. */
  async simulationHeartbeat(serviceIds:string[]) {
    if(!serviceIds.length)return;
    const rows=await this.db.query(`SELECT s.id,p.status FROM services s JOIN service_presence p ON p.service_id=s.id JOIN users u ON u.id=s.owner_id
      WHERE s.id=ANY($1::uuid[]) AND s.deleted_at IS NULL AND s.is_active AND s.approval_status='APPROVED'
        AND (s.suspended_until IS NULL OR s.suspended_until<=NOW()) AND p.status IN ('AVAILABLE','BUSY','PAUSED') AND u.status='ACTIVE' AND u.deleted_at IS NULL`,[serviceIds]);
    if(!rows.length)return;
    const known=new Set(await this.onlineIds());
    await this.client().zadd(KEY,...rows.flatMap((s:any)=>[Date.now()+ONLINE_TTL_MS,s.id]));
    const valid=new Set(await this.visibleIds());
    for(const s of rows){if(!valid.has(s.id))await this.client().zrem(KEY,s.id);else if(!known.has(s.id))await this.geo.publishPresence({serviceId:s.id,status:s.status,isActive:true});}
  }
  async stop(serviceIds: string[]) {
    if (!serviceIds.length) return;
    try {
      await this.client().zrem(KEY, ...serviceIds);
    } finally {
      for (const serviceId of serviceIds)
        await this.geo.publishPresence({
          serviceId,
          status: 'OFFLINE',
          isActive: false,
        });
    }
  }
  async stopOwner(ownerId: string) {
    const ids = await this.db.transaction(async (m) => {
      const rows = await m.query(
        `UPDATE services SET is_active=false WHERE owner_id=$1 AND deleted_at IS NULL RETURNING id`,
        [ownerId],
      );
      if (rows.length)
        await m.query(
          `UPDATE service_presence SET status='OFFLINE',paused_until=NULL,updated_at=NOW() WHERE service_id=ANY($1::uuid[])`,
          [rows.map((r: any) => r.id)],
        );
      return rows.map((r: any) => r.id);
    });
    await this.stop(ids);
  }
  async expire() {
    try {
      const expired = (await this.client().eval(
        `local ids=redis.call('ZRANGEBYSCORE',KEYS[1],'-inf',ARGV[1]);redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',ARGV[1]);return ids`,
        1,
        KEY,
        Date.now(),
      )) as string[];
      for (const serviceId of expired)
        if (!(await this.onlineIds()).includes(serviceId))
          await this.geo.publishPresence({
            serviceId,
            status: 'OFFLINE',
            isActive: false,
          });
    } catch {
      /* Queries already fail closed; retry cleanup after Redis reconnects. */
    }
  }
  onModuleInit() {
    this.timer = setInterval(() => void this.expire(), 10_000);
    this.timer.unref?.();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
}

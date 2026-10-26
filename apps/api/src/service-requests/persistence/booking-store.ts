import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { DEFAULT_POLICY, validBookingPolicy, emptyBookingState, expireBookingSearch, type BookingState, type BookingPolicy } from '../domain/booking.js';

/** PostgreSQL is authoritative. A transaction-level lock serializes this initial ride-hailing slice.
 * Deliberately bounded to a local MVP; per-request/service locks and retention are required before scaling.
 * No schema creation or migration is performed by application startup. */
@Injectable()
export class BookingStore {
  constructor(@Inject(DataSource) private readonly db: DataSource) {}
  async transaction<T>(action: (state: BookingState, now: number, policy: BookingPolicy, manager: EntityManager) => T | Promise<T>, commandIdentity?: string): Promise<T> {
    try { return await this.db.transaction(async m => {
      await m.query("SET LOCAL lock_timeout='5s'");
      await m.query("SET LOCAL statement_timeout='10s'");
      if (!(await m.query("SELECT to_regclass('booking.requests') AS name"))[0]?.name) throw new ServiceUnavailableException('Chưa chuẩn bị kho Service Request; không tự thay đổi CSDL.');
      await m.query('SELECT pg_advisory_xact_lock(830121)');
      const [{ now }] = await m.query('SELECT floor(extract(epoch FROM clock_timestamp())*1000)::float8 AS now');
      const state = emptyBookingState();
      for (const [table, key, target] of [
        ['requests', 'id', 'requests'], ['offers', 'id', 'offers'], ['bookings', 'request_id', 'bookings'], ['cancellations', 'request_id', 'cancellations'], ['positions', 'request_id', 'positions'],
      ] as const) for (const row of await m.query(`SELECT ${key} AS id, data FROM booking.${table}`)) (state[target] as Record<string, unknown>)[row.id] = row.data;
      for (const row of commandIdentity ? await m.query('SELECT identity,payload,result FROM booking.commands WHERE identity=$1',[commandIdentity]) : []) state.commands[row.identity] = { payload: row.payload, result: row.result };
      const rows = await m.query(`SELECT s.id, s.name, s.owner_id, s.service_type_id, c.capacity_limit, c.occupied,
        (s.deleted_at IS NULL AND s.is_active AND s.approval_status='APPROVED' AND
         (s.suspended_at IS NULL OR (s.suspended_until IS NOT NULL AND s.suspended_until<=clock_timestamp()))
         AND u.deleted_at IS NULL AND u.status='ACTIVE' AND st.is_active AND cat.is_active) AS eligible,
        (sm.is_enabled AND cm.is_active AND stm.is_enabled) AS enabled,
        (p.status='AVAILABLE') AS available,
        ST_Y((CASE WHEN p.location_sharing_enabled THEN p.live_location ELSE s.base_location END)::geometry) AS latitude,
        ST_X((CASE WHEN p.location_sharing_enabled THEN p.live_location ELSE s.base_location END)::geometry) AS longitude
        FROM booking.capacity c JOIN public.services s ON s.id=c.service_id
        JOIN public.users u ON u.id=s.owner_id JOIN public.service_types st ON st.id=s.service_type_id
        JOIN public.service_categories cat ON cat.id=st.category_id
        JOIN public.service_presence p ON p.service_id=s.id
        LEFT JOIN public.service_module_configs sm ON sm.service_id=s.id AND sm.module_code=c.module_code
        LEFT JOIN public.config_modules cm ON cm.code=c.module_code
        LEFT JOIN public.service_type_modules stm ON stm.service_type_id=s.service_type_id AND stm.config_module_id=cm.id
        ORDER BY s.id FOR UPDATE OF s,p,c`);
      for (const row of rows) state.services[row.id] = { name:row.name, id: row.id, ownerId: row.owner_id, serviceTypeId: row.service_type_id, eligible: row.eligible === true, enabled: row.enabled === true, available: row.available === true, point:row.latitude!=null&&row.longitude!=null?{lat:Number(row.latitude),lng:Number(row.longitude)}:null, limit: row.capacity_limit, occupied: row.occupied };
      const [config] = await m.query("SELECT data FROM booking.policy WHERE module_code='ride_hailing'");
      if (!config) throw new ServiceUnavailableException('Thiếu chính sách booking');
      const policy = { ...DEFAULT_POLICY, ...config.data } as BookingPolicy;
      if (!validBookingPolicy(policy)) throw new ServiceUnavailableException('Chính sách booking không hợp lệ');
      const before = structuredClone(state);
      expireBookingSearch(state, now);
      const result = await action(state, now, policy, m);
      for (const [table, key, target] of [
        ['requests', 'id', 'requests'], ['offers', 'id', 'offers'], ['bookings', 'request_id', 'bookings'], ['cancellations', 'request_id', 'cancellations'], ['positions', 'request_id', 'positions'],
      ] as const) {
        for (const [id, data] of Object.entries(state[target])) {
          if (JSON.stringify(data) === JSON.stringify(before[target][id])) continue;
          if (table === 'offers') await m.query('INSERT INTO booking.offers(id,request_id,data) VALUES($1,$2,$3) ON CONFLICT(id) DO UPDATE SET data=excluded.data', [id, (data as any).requestId, JSON.stringify(data)]);
          else await m.query(`INSERT INTO booking.${table}(${key},data) VALUES($1,$2) ON CONFLICT(${key}) DO UPDATE SET data=excluded.data`, [id, JSON.stringify(data)]);
        }
        for (const id of Object.keys(before[target])) if (!(id in state[target])) await m.query(`DELETE FROM booking.${table} WHERE ${key}=$1`, [id]);
      }
      for (const [id, cmd] of Object.entries(state.commands)) if (!before.commands[id]) await m.query('INSERT INTO booking.commands(identity,payload,result) VALUES($1,$2,$3)', [id, cmd.payload, JSON.stringify(cmd.result)]);
      for (const s of Object.values(state.services)) {
        const prev = before.services[s.id];
        if (JSON.stringify(s.occupied) !== JSON.stringify(prev.occupied)) await m.query('UPDATE booking.capacity SET occupied=$2 WHERE service_id=$1', [s.id, JSON.stringify(s.occupied)]);
        if (s.available !== prev.available || (s.occupied.length > prev.occupied.length && s.occupied.length >= s.limit)) {
          const status = s.available && s.occupied.length < s.limit ? 'AVAILABLE' : 'BUSY';
          await m.query('UPDATE public.service_presence SET status=$2, updated_at=clock_timestamp() WHERE service_id=$1', [s.id, status]);
        }
      }
      return result;
    }); } catch(error:any) {
      if(['55P03','57014','40P01','40001'].includes(error?.code))throw new ServiceUnavailableException('Booking đang bận xử lý. Hãy thử lại cùng thao tác; không gửi yêu cầu mới trùng lặp.');
      throw error;
    }
  }
}

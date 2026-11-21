import { acceptedRequestsByService } from './capacity-index.js';
import {OnlinePresenceService} from '../../tracking/online-presence.service.js';
import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { DEFAULT_POLICY, validBookingPolicy, emptyBookingState, expireBookingSearch, type BookingState, type BookingPolicy } from '../domain/booking.js';

/** PostgreSQL is authoritative. A transaction-level lock serializes this initial ride-hailing slice.
 * Deliberately bounded to a local MVP; per-request/service locks and retention are required before scaling.
 * No schema creation or migration is performed by application startup. */
@Injectable()
export class BookingStore {
  constructor(@Inject(DataSource) private readonly db: DataSource,@Inject(OnlinePresenceService) private readonly online:OnlinePresenceService) {}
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
      const onlineIds=await this.online.visibleIds();
      const rows = await m.query(`SELECT s.id, s.name, s.owner_id, s.service_type_id, st.category_id, cat.slug AS category_slug,p.status AS operating_status, COALESCE((pub.connection_details->>'rideCapacity')::int,c.capacity_limit,1) AS capacity_limit, COALESCE(technical.config_data->'occupied',c.occupied,'[]'::jsonb) AS occupied,
        (s.deleted_at IS NULL AND s.is_active AND s.approval_status='APPROVED' AND
         (s.suspended_at IS NULL OR (s.suspended_until IS NOT NULL AND s.suspended_until<=clock_timestamp()))
         AND u.deleted_at IS NULL AND u.status='ACTIVE' AND st.is_active AND cat.is_active AND s.id=ANY($1::uuid[])) AS eligible,
        (CASE cat.slug WHEN 'sua-chua-cuu-ho' THEN 'technical_assistance' ELSE 'ride_hailing' END = ANY(capabilities.codes)) AS enabled,
        capabilities.codes AS enabled_modules,
        (CASE cat.slug WHEN 'an-uong' THEN 'order_food' WHEN 'van-tai' THEN 'delivery'
          WHEN 'di-chuyen' THEN 'ride_hailing' WHEN 'sua-chua-cuu-ho' THEN 'technical_assistance' END = ANY(capabilities.codes)) AS public_enabled,
        (p.status='AVAILABLE' OR (p.status='BUSY' AND cat.slug='an-uong')) AS available,
        ST_Y((CASE WHEN p.location_sharing_enabled THEN p.live_location ELSE s.base_location END)::geometry) AS latitude,
        ST_X((CASE WHEN p.location_sharing_enabled THEN p.live_location ELSE s.base_location END)::geometry) AS longitude
        FROM public.services s LEFT JOIN booking.capacity c ON s.id=c.service_id
        LEFT JOIN public.service_module_configs technical ON technical.service_id=s.id AND technical.module_code='technical_assistance'
        LEFT JOIN public.service_profiles pub ON pub.id=s.published_profile_id AND pub.service_id=s.id AND pub.status='APPROVED'
        JOIN public.users u ON u.id=s.owner_id JOIN public.service_types st ON st.id=s.service_type_id
        JOIN public.service_categories cat ON cat.id=st.category_id
        JOIN public.service_presence p ON p.service_id=s.id
        CROSS JOIN LATERAL (
          SELECT ARRAY(SELECT selected.module_code FROM public.service_module_configs selected
            JOIN public.config_modules module ON module.code=selected.module_code AND module.is_active
            JOIN public.service_type_modules permission ON permission.config_module_id=module.id
              AND permission.service_type_id=st.id AND permission.is_enabled
            WHERE selected.service_id=s.id AND selected.is_enabled
              AND (selected.module_code NOT IN ('ride_hailing','technical_assistance') OR (selected.module_code='ride_hailing' AND c.service_id IS NOT NULL) OR pub.connection_details ? 'rideCapacity')) AS codes
        ) capabilities
        ORDER BY s.id FOR UPDATE OF s,p`,[onlineIds]);
      const accepted = acceptedRequestsByService(state.requests);
      for (const row of rows) state.services[row.id] = { name:row.name, id: row.id, ownerId: row.owner_id, serviceTypeId: row.service_type_id, categoryId:row.category_id,categorySlug:row.category_slug,operatingStatus:row.operating_status, eligible: row.eligible === true, enabled: row.enabled === true, publicEnabled: row.public_enabled === true, enabledModules: row.enabled_modules, available: row.available === true, point:row.latitude!=null&&row.longitude!=null?{lat:Number(row.latitude),lng:Number(row.longitude)}:null, limit: row.capacity_limit, occupied: [...new Set([...row.occupied,...(accepted.get(row.id) ?? [])])] };
      const [config] = await m.query("SELECT data FROM booking.policy WHERE module_code='ride_hailing'");
      if (!config) throw new ServiceUnavailableException('Thiếu chính sách booking');
      const policy = { ...DEFAULT_POLICY };
      for (const key of Object.keys(DEFAULT_POLICY) as (keyof BookingPolicy)[]) {
        if (config.data[key] !== undefined) policy[key] = config.data[key];
      }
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
        if (JSON.stringify(s.occupied) !== JSON.stringify(prev.occupied)) {
          if(s.categorySlug==='sua-chua-cuu-ho') await m.query("UPDATE public.service_module_configs SET config_data=jsonb_set(COALESCE(config_data,'{}'::jsonb),'{occupied}',$2::jsonb),updated_at=clock_timestamp() WHERE service_id=$1 AND module_code='technical_assistance'",[s.id,JSON.stringify(s.occupied)]);
          else await m.query('UPDATE booking.capacity SET occupied=$2 WHERE service_id=$1', [s.id, JSON.stringify(s.occupied)]);
        }
        if (s.available !== prev.available || (s.occupied.length > prev.occupied.length && s.occupied.length >= s.limit)) {
          const status = s.available && s.occupied.length < s.limit ? 'AVAILABLE' : 'BUSY';
          await m.query("UPDATE public.service_presence SET status=$2, updated_at=clock_timestamp() WHERE service_id=$1 AND status IN ('AVAILABLE','BUSY')", [s.id, status]);
        }
      }
      return result;
    }); } catch(error:any) {
      if(['55P03','57014','40P01','40001'].includes(error?.code))throw new ServiceUnavailableException('Booking đang bận xử lý. Hãy thử lại cùng thao tác; không gửi yêu cầu mới trùng lặp.');
      throw error;
    }
  }
}

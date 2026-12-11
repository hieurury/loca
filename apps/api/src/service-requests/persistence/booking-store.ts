import { acceptedRequestsByService } from './capacity-index.js';
import {OnlinePresenceService} from '../../tracking/online-presence.service.js';
import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { DEFAULT_POLICY, validBookingPolicy, emptyBookingState, expireBookingSearch, type BookingState, type BookingPolicy } from '../domain/booking.js';

const PUBLIC_CAPABILITY_BY_CATEGORY: Record<string, string> = {
  'an-uong': 'order_food',
  'van-tai': 'delivery',
  'di-chuyen': 'ride_hailing',
  'sua-chua-cuu-ho': 'technical_assistance',
};

/** Derives enabled modules and booking flags from raw module codes without triggering SQL LATERAL JIT. */
export function deriveServiceCapabilities(
  rawCodes: string[],
  row: { category_slug: string; has_ride_capacity_row?: boolean; has_profile_ride_capacity?: boolean },
): { enabledModules: string[]; enabled: boolean; publicEnabled: boolean } {
  const hasRideCapacityRow = row.has_ride_capacity_row === true;
  const hasProfileRideCapacity = row.has_profile_ride_capacity === true;
  const enabledModules = rawCodes.filter(
    (code) =>
      (code !== 'ride_hailing' && code !== 'technical_assistance') ||
      (code === 'ride_hailing' && hasRideCapacityRow) ||
      hasProfileRideCapacity,
  );
  const enabledCode = row.category_slug === 'sua-chua-cuu-ho' ? 'technical_assistance' : 'ride_hailing';
  const publicCode = PUBLIC_CAPABILITY_BY_CATEGORY[row.category_slug] ?? null;
  return {
    enabledModules,
    enabled: enabledModules.includes(enabledCode),
    publicEnabled: publicCode !== null && enabledModules.includes(publicCode),
  };
}

/** PostgreSQL is authoritative. A transaction-level lock serializes this initial ride-hailing slice.
 * Deliberately bounded to a local MVP; per-request/service locks and retention are required before scaling.
 * No schema creation or migration is performed by application startup. */
@Injectable()
export class BookingStore {
  constructor(@Inject(DataSource) private readonly db: DataSource,@Inject(OnlinePresenceService) private readonly online:OnlinePresenceService) {}
  async transaction<T>(action: (state: BookingState, now: number, policy: BookingPolicy, manager: EntityManager) => T | Promise<T>, commandIdentity?: string): Promise<T> {
    try {
      // Resolve Redis/presence visibility outside the advisory-locked transaction to avoid nested DB pool deadlocks.
      const onlineIds=await this.online.visibleIds();
      return await this.db.transaction(async m => {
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
      const rows = await m.query(`SELECT s.id, s.name, s.owner_id, s.service_type_id, st.category_id, cat.slug AS category_slug,p.status AS operating_status, COALESCE((pub.connection_details->>'rideCapacity')::int,c.capacity_limit,1) AS capacity_limit, COALESCE(technical.config_data->'occupied',c.occupied,'[]'::jsonb) AS occupied,
        (c.service_id IS NOT NULL) AS has_ride_capacity_row,
        COALESCE(pub.connection_details ? 'rideCapacity', false) AS has_profile_ride_capacity,
        (s.deleted_at IS NULL AND s.is_active AND s.approval_status='APPROVED' AND
         (s.suspended_at IS NULL OR (s.suspended_until IS NOT NULL AND s.suspended_until<=clock_timestamp()))
         AND u.deleted_at IS NULL AND u.status='ACTIVE' AND st.is_active AND cat.is_active AND s.id=ANY($1::uuid[])) AS eligible,
        (p.status='AVAILABLE' OR (p.status='BUSY' AND cat.slug='an-uong')) AS available,
        ST_Y((CASE WHEN p.location_sharing_enabled THEN p.live_location ELSE s.base_location END)::geometry) AS latitude,
        ST_X((CASE WHEN p.location_sharing_enabled THEN p.live_location ELSE s.base_location END)::geometry) AS longitude
        FROM public.services s LEFT JOIN booking.capacity c ON s.id=c.service_id
        LEFT JOIN public.service_module_configs technical ON technical.service_id=s.id AND technical.module_code='technical_assistance'
        LEFT JOIN public.service_profiles pub ON pub.id=s.published_profile_id AND pub.service_id=s.id AND pub.status='APPROVED'
        JOIN public.users u ON u.id=s.owner_id JOIN public.service_types st ON st.id=s.service_type_id
        JOIN public.service_categories cat ON cat.id=st.category_id
        JOIN public.service_presence p ON p.service_id=s.id
        ORDER BY s.id FOR UPDATE OF s,p`,[onlineIds]);
      const capabilityRows = await m.query(`SELECT selected.service_id, selected.module_code
        FROM public.service_module_configs selected
        JOIN public.services s ON s.id = selected.service_id
        JOIN public.config_modules module ON module.code = selected.module_code AND module.is_active
        JOIN public.service_type_modules permission ON permission.config_module_id = module.id
          AND permission.service_type_id = s.service_type_id AND permission.is_enabled
        WHERE selected.is_enabled`);
      const rawCodesByService = new Map<string, string[]>();
      for (const cap of capabilityRows) {
        const list = rawCodesByService.get(cap.service_id) ?? [];
        list.push(cap.module_code);
        rawCodesByService.set(cap.service_id, list);
      }
      const accepted = acceptedRequestsByService(state.requests);
      const storedOccupied = new Map<string, string[]>();
      for (const row of rows) {
        const rawOccupied = Array.isArray(row.occupied) ? [...row.occupied] : [];
        storedOccupied.set(row.id, rawOccupied);
        const activeOccupied = rawOccupied.filter((id: string) => !state.requests[id] || state.requests[id].status === 'ACCEPTED');
        const cleanedStaleFull = rawOccupied.length >= row.capacity_limit && activeOccupied.length < row.capacity_limit && row.category_slug !== 'an-uong' && row.operating_status === 'BUSY';
        const { enabledModules, enabled, publicEnabled } = deriveServiceCapabilities(rawCodesByService.get(row.id) ?? [], row);
        state.services[row.id] = { name:row.name, id: row.id, ownerId: row.owner_id, serviceTypeId: row.service_type_id, categoryId:row.category_id,categorySlug:row.category_slug,operatingStatus:cleanedStaleFull ? 'AVAILABLE' : row.operating_status, eligible: row.eligible === true, enabled, publicEnabled, enabledModules, available: cleanedStaleFull || row.available === true, point:row.latitude!=null&&row.longitude!=null?{lat:Number(row.latitude),lng:Number(row.longitude)}:null, limit: row.capacity_limit, occupied: [...new Set([...activeOccupied,...(accepted.get(row.id) ?? [])])] };
      }
      const [config] = await m.query("SELECT data FROM booking.policy WHERE module_code='ride_hailing'");
      if (!config) throw new ServiceUnavailableException('Thiếu chính sách booking');
      const policy = { ...DEFAULT_POLICY };
      for (const key of Object.keys(DEFAULT_POLICY) as (keyof BookingPolicy)[]) {
        if (config.data[key] !== undefined) policy[key] = config.data[key];
      }
      if (!validBookingPolicy(policy)) throw new ServiceUnavailableException('Chính sách booking không hợp lệ');
      const before = structuredClone(state);
      for (const [id, raw] of storedOccupied.entries()) {
        if (before.services[id]) {
          before.services[id].occupied = raw;
          if (raw.length >= before.services[id].limit && before.services[id].categorySlug !== 'an-uong') {
            const row = rows.find((r: any) => r.id === id);
            if (row) {
              before.services[id].available = row.available === true;
              before.services[id].operatingStatus = row.operating_status;
            }
          }
        }
      }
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
      const changedPresenceIds: string[] = [];
      for (const s of Object.values(state.services)) {
        const prev = before.services[s.id];
        if (JSON.stringify(s.occupied) !== JSON.stringify(prev.occupied)) {
          if(s.categorySlug==='sua-chua-cuu-ho') await m.query("UPDATE public.service_module_configs SET config_data=jsonb_set(COALESCE(config_data,'{}'::jsonb),'{occupied}',$2::jsonb),updated_at=clock_timestamp() WHERE service_id=$1 AND module_code='technical_assistance'",[s.id,JSON.stringify(s.occupied)]);
          else await m.query('UPDATE booking.capacity SET occupied=$2 WHERE service_id=$1', [s.id, JSON.stringify(s.occupied)]);
        }
        if (s.categorySlug !== 'an-uong' && (s.available !== prev.available || (s.occupied.length >= s.limit) !== (prev.occupied.length >= prev.limit))) {
          const status = s.available && s.occupied.length < s.limit ? 'AVAILABLE' : 'BUSY';
          await m.query("UPDATE public.service_presence SET status=$2, updated_at=clock_timestamp() WHERE service_id=$1 AND status IN ('AVAILABLE','BUSY')", [s.id, status]);
          changedPresenceIds.push(s.id);
        }
      }
      if (changedPresenceIds.length) {
        void this.online?.publishOperatingStatus?.(changedPresenceIds).catch(() => {});
      }
      return result;
    }); } catch(error:any) {
      if(['55P03','57014','40P01','40001'].includes(error?.code))throw new ServiceUnavailableException('Booking đang bận xử lý. Hãy thử lại cùng thao tác; không gửi yêu cầu mới trùng lặp.');
      throw error;
    }
  }
}

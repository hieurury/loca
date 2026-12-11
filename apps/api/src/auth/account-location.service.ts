import { SimulationState } from '../tracking/simulation-state.js';
import { BadRequestException, Inject, Injectable, Optional, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { RedisGeoService, type LocationPayload } from '../tracking/redis-geo.service.js';
import { IsInt, IsLatitude, IsLongitude, IsNumber, Max, Min } from 'class-validator';
import { DataSource, type EntityManager } from 'typeorm';
import type { AuthenticatedUser } from './strategies/jwt.strategy.js';

export class AccountLocationDto {
  @IsLatitude() lat: number;
  @IsLongitude() lng: number;
  @IsNumber() @Min(0) @Max(100) accuracy: number;
  @IsInt() @Min(1) capturedAt: number;
}

type AccountLocation = { lat: number; lng: number; source: 'gps' | 'simulation' | 'admin_simulation'; accuracy?: number; capturedAt?: number };
const MAX_AGE_MS = 60_000;

@Injectable()
export class AccountLocationService {
  constructor(@Inject(DataSource) private readonly db: DataSource,
    @Optional() private readonly geo?: RedisGeoService, @Optional() private readonly simulation?: SimulationState) {}

  async get(user: AuthenticatedUser) {
    return { location: await this.resolve(this.db.manager, user) };
  }

  async save(user: AuthenticatedUser, sample: AccountLocationDto) {
    const override=this.simulation?.accountPoint(user.id);
    if(override)return {location:override};
    const now = Date.now();
    if (!Number.isFinite(sample.lat) || !Number.isFinite(sample.lng) ||
        sample.capturedAt < now - MAX_AGE_MS || sample.capturedAt > now + 5000) {
      throw new BadRequestException('Vị trí GPS đã cũ hoặc không hợp lệ. Vui lòng lấy vị trí mới.');
    }
    let moved: LocationPayload[] = [];
    const result = await this.db.transaction(async manager => {
      // The account lock also serializes login, refresh, logout and GPS writes.
      await manager.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [user.id]);
      const [active] = await manager.query(`SELECT 1 FROM refresh_tokens
        WHERE id=$1 AND user_id=$2 AND revoked_at IS NULL AND expires_at>clock_timestamp()`, [user.sessionId, user.id]);
      if (!active) throw new UnauthorizedException('Phiên đăng nhập không còn hiệu lực');
      if (!await this.hasTable(manager)) throw new ServiceUnavailableException('Chưa thể đồng bộ vị trí. Vui lòng thử lại.');
      await manager.query(`INSERT INTO account_locations (user_id,session_id,latitude,longitude,accuracy,captured_at)
        VALUES ($1,$2,$3,$4,$5,to_timestamp($6::float8 / 1000))
        ON CONFLICT (user_id) DO UPDATE SET session_id=excluded.session_id,latitude=excluded.latitude,
          longitude=excluded.longitude,accuracy=excluded.accuracy,captured_at=excluded.captured_at
        WHERE account_locations.session_id<>excluded.session_id OR account_locations.captured_at<excluded.captured_at`,
      [user.id, user.sessionId, sample.lat, sample.lng, sample.accuracy, sample.capturedAt]);
      // The active account GPS is also the sole position of its mobile services.
      // Read back the accepted row: an out-of-order upload must never move them backwards.
      const [updated] = await manager.query(`UPDATE service_presence presence
        SET live_location=ST_SetSRID(ST_MakePoint(location.longitude,location.latitude),4326)::geography,
            location_accuracy_m=location.accuracy, location_updated_at=location.captured_at,
            location_sharing_enabled=true
        FROM services service LEFT JOIN service_profiles profile ON profile.id=service.published_profile_id,
             account_locations location
        WHERE presence.service_id=service.id AND service.owner_id=$1 AND location.user_id=$1
          AND location.session_id=$2 AND service.deleted_at IS NULL AND service.is_active=true
          AND presence.status IN ('AVAILABLE','BUSY','PAUSED')
          AND service.approval_status='APPROVED' AND profile.base_location IS NULL AND service.base_location IS NULL
        RETURNING service.id AS "serviceId", service.name, service.is_active AS "isActive", presence.status,
          location.latitude::float8 AS lat, location.longitude::float8 AS lng,
          extract(epoch FROM location.captured_at)::float8*1000 AS "updatedAt"`,
        [user.id,user.sessionId]);
      moved = Array.isArray(updated) ? updated : [];
      return { location: await this.resolve(manager, user, true) };
    });
    // Redis publishes one tracking event after the database transaction commits.
    // Its existing gateway filters public events against the online lease.
    for (const position of moved) {
      try { await this.geo?.updateLocation(position); } catch { /* GPS remains committed. */ }
    }
    return result;
  }

  private async hasTable(manager: EntityManager) {
    const [schema] = await manager.query("SELECT to_regclass('account_locations') IS NOT NULL AS ready");
    return schema?.ready === true;
  }

  private async resolve(manager: EntityManager, user: AuthenticatedUser, tableReady?: boolean): Promise<AccountLocation | null> {
    const override=this.simulation?.accountPoint(user.id);
    if(override)return override;
    if (tableReady ?? await this.hasTable(manager)) {
      const [sample] = await manager.query(`SELECT latitude AS lat,longitude AS lng,accuracy,
        extract(epoch FROM captured_at)::float8*1000 AS "capturedAt"
        FROM account_locations WHERE user_id=$1 AND session_id=$2
          AND captured_at >= clock_timestamp() - interval '60 seconds'`, [user.id, user.sessionId]);
      if (sample) return { ...sample, source: 'gps' };
    }
    // A service's registered/last simulated point is never the account's location.
    return null;
  }
}

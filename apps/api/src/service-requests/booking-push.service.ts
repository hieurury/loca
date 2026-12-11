import { Inject, Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { GoogleAuth } from 'google-auth-library';
import { DataSource, type EntityManager } from 'typeorm';
import type { BookingAlert } from './booking-alerts.js';

type PushAction = 'raise' | 'stop';
type PushEvent = BookingAlert & { action: PushAction };

@Injectable()
export class BookingPushService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BookingPushService.name);
  private readonly project = process.env.LOCA_FCM_PROJECT_ID?.trim();
  private readonly auth = new GoogleAuth({
    projectId: this.project,
    scopes: ['https://www.googleapis.com/auth/firebase.messaging'],
  });
  private timer?: ReturnType<typeof setInterval>;
  private flushing = false;
  private missingSchemaLogged = false;

  constructor(@Inject(DataSource) private readonly db: DataSource) {}

  onModuleInit() {
    if (!this.project) return;
    this.timer = setInterval(() => void this.flush(), 2000);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async register(actor: string, fid: string, sessionId: string) {
    if (!this.project || !await this.hasSchema(this.db.manager)) {
      throw new ServiceUnavailableException('Thông báo Android chưa được bật');
    }
    await this.db.transaction(async manager => {
      await manager.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [actor]);
      const [active] = await manager.query(`SELECT 1 FROM refresh_tokens
        WHERE id=$1 AND user_id=$2 AND revoked_at IS NULL AND expires_at>clock_timestamp()`, [sessionId, actor]);
      if (!active) throw new UnauthorizedException('Phiên đăng nhập không còn hiệu lực');
      await manager.query('DELETE FROM booking.push_devices WHERE user_id=$1 AND fid<>$2', [actor, fid]);
      await manager.query(`INSERT INTO booking.push_devices(fid, user_id) VALUES ($1, $2)
        ON CONFLICT (fid) DO UPDATE SET user_id=excluded.user_id, updated_at=now()`, [fid, actor]);
    });
  }

  async revoke(actor: string, fid: string) {
    if (await this.hasSchema(this.db.manager)) {
      await this.db.query('DELETE FROM booking.push_devices WHERE fid=$1 AND user_id=$2', [fid, actor]);
    }
  }

  async enqueue(m: EntityManager, before: BookingAlert[], after: BookingAlert[]) {
    if (!this.project) return false;
    const added = after.filter(alert => !before.some(old => old.id === alert.id));
    const closed = before.filter(alert => !after.some(current => current.id === alert.id));
    if ((!added.length && !closed.length) || !await this.hasSchema(m)) return false;

    for (const alert of closed) {
      await m.query("DELETE FROM booking.push_events WHERE alert_id=$1 AND action='raise'", [alert.id]);
      await this.insertEvent(m, alert, 'stop');
    }
    const standard = added.filter(alert => !alert.destination);
    const expanded = added.filter(alert => alert.destination);
    if (expanded.length) {
      const [schema] = await m.query(
        "SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='booking' AND table_name='push_events' AND column_name='destination') AS ready",
      );
      if (schema?.ready === true) {
        for (const alert of expanded) await this.insertExpandedEvent(m, alert);
      }
    }
    for (const alert of standard) await this.insertEvent(m, alert, 'raise');
    return true;
  }

  private async insertEvent(m: EntityManager, alert: BookingAlert, action: PushAction) {
    await m.query(
      `INSERT INTO booking.push_events(alert_id, action, request_id, user_id, kind, expires_at)
       VALUES ($1, $2, $3, $4, $5, to_timestamp($6::float8 / 1000))
       ON CONFLICT DO NOTHING`,
      [alert.id, action, alert.requestId, alert.recipient, alert.kind, alert.expiresAt],
    );
  }

  private async insertExpandedEvent(m: EntityManager, alert: BookingAlert) {
    await m.query(
      `INSERT INTO booking.push_events(alert_id, action, request_id, user_id, kind, expires_at, destination, notice, ring)
       VALUES ($1, 'raise', $2, $3, $4, to_timestamp($5::float8 / 1000), $6, $7, $8)
       ON CONFLICT DO NOTHING`,
      [alert.id, alert.requestId, alert.recipient, alert.kind, alert.expiresAt, alert.destination, alert.notice ?? '', alert.ring ?? true],
    );
  }

  private async hasSchema(m: EntityManager): Promise<boolean> {
    const [schema] = await m.query(
      "SELECT to_regclass('booking.push_devices') IS NOT NULL AND to_regclass('booking.push_events') IS NOT NULL AS ready",
    );
    return schema?.ready === true;
  }

  async flush() {
    if (!this.project || this.flushing) return;
    this.flushing = true;
    try {
      if (!await this.hasSchema(this.db.manager)) {
        if (!this.missingSchemaLogged) this.logger.warn('Chưa có schema thông báo đặt xe');
        this.missingSchemaLogged = true;
        return;
      }
      this.missingSchemaLogged = false;
      await this.db.query('DELETE FROM booking.push_events WHERE expires_at <= clock_timestamp()');
      const events: PushEvent[] = await this.db.transaction(async m => {
        const due = await m.query(
          `SELECT alert_id AS id, action, request_id AS "requestId", user_id AS recipient, kind,
                  floor(extract(epoch FROM expires_at) * 1000)::float8 AS "expiresAt",
                  COALESCE(to_jsonb(event)->>'destination', 'booking') AS destination,
                  COALESCE(to_jsonb(event)->>'notice', '') AS notice,
                  COALESCE((to_jsonb(event)->>'ring')::boolean, true) AS ring
           FROM booking.push_events event WHERE next_attempt_at <= clock_timestamp() AND expires_at > clock_timestamp()
           ORDER BY next_attempt_at LIMIT 20 FOR UPDATE SKIP LOCKED`,
        );
        for (const event of due) {
          await m.query(
            "UPDATE booking.push_events SET next_attempt_at=clock_timestamp() + interval '5 seconds' WHERE alert_id=$1 AND action=$2",
            [event.id, event.action],
          );
        }
        return due;
      });
      await Promise.allSettled(events.map(event => this.deliver(event)));
    } catch {
      this.logger.warn('Chưa xử lý được hàng đợi thông báo đặt xe');
    } finally {
      this.flushing = false;
    }
  }

  private async deliver(event: PushEvent) {
    try {
      const devices: { fid: string }[] = await this.db.query(
        `SELECT device.fid FROM booking.push_devices device
         JOIN booking.push_events event ON event.user_id=device.user_id
         JOIN public.users u ON u.id=device.user_id AND u.status='ACTIVE' AND u.deleted_at IS NULL
         WHERE event.alert_id=$1 AND event.action=$2 AND event.expires_at > clock_timestamp()`,
        [event.id, event.action],
      );
      const result = await Promise.allSettled(devices.map(({fid}) => this.send(event, fid)));
      if (result.some(response => response.status === 'rejected')) return;
      await this.db.query('DELETE FROM booking.push_events WHERE alert_id=$1 AND action=$2', [event.id, event.action]);
    } catch {
      this.logger.warn('Chưa gửi được một sự kiện thông báo đặt xe');
    }
  }

  private async send(event: PushEvent, fid: string) {
    const remaining = event.expiresAt - Date.now();
    if (remaining <= 0) return;
    try {
      const client = await this.auth.getClient();
      await client.request({
        method: 'POST',
        url: `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(this.project!)}/messages:send`,
        timeout: 3500,
        retry: false,
        data: {
          message: {
            fid,
            data: {
              locaType: 'booking_response',
              action: event.action,
              alertId: event.id,
              recipient: event.recipient,
              requestId: event.requestId,
              kind: event.kind,
              destination: event.destination ?? 'booking',
              notice: event.notice ?? '',
              ring: String(event.ring ?? true),
              expiresAt: String(event.expiresAt),
            },
            android: {
              priority: event.action === 'raise' ? 'high' : 'normal',
              ttl: `${Math.floor(remaining / 1000)}s`,
              restricted_package_name: 'com.loca.loca_mobile',
            },
          },
        },
      });
    } catch (error) {
      const failure = error as {
        code?: unknown;
        response?: { status?: number; data?: { error?: { details?: { errorCode?: string }[] } } };
      };
      const {response} = failure;
      const details = response?.data?.error?.details ?? [];
      const errorCodes = details.map((d) => d.errorCode).filter(Boolean);
      const isUnregistered = errorCodes.includes('UNREGISTERED');
      const isPermanentClientError =
        [400, 401, 403, 404].includes(Number(response?.status)) ||
        errorCodes.some((c) =>
          ['INVALID_ARGUMENT', 'SENDER_ID_MISMATCH', 'THIRD_PARTY_AUTH_ERROR'].includes(String(c)),
        );
      if (isUnregistered || errorCodes.includes('INVALID_ARGUMENT')) {
        await this.revoke(event.recipient, fid);
        return;
      }
      if (isPermanentClientError) {
        const code = errorCodes[0] ?? response?.status ?? '400';
        this.logger.warn(`FCM từ chối vĩnh viễn sự kiện thông báo đặt xe (${code}), bỏ qua thử lại`);
        return;
      }
      const code = typeof failure.code === 'string' && /^[A-Z0-9_]+$/.test(failure.code)
        ? failure.code : response?.status ?? 'chưa xác định';
      this.logger.warn(`FCM chưa nhận sự kiện thông báo đặt xe (${code})`);
      throw error;
    }
  }
}

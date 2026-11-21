import {
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

export type SimulationPoint = { lat: number; lng: number };
export const SIMULATION_LEASE_MS = 45_000;
export function validSimulationPoint(p: SimulationPoint) {
  return (
    Number.isFinite(p?.lat) &&
    Number.isFinite(p?.lng) &&
    Math.abs(p.lat) <= 90 &&
    Math.abs(p.lng) <= 180
  );
}
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
@Injectable()
export class SimulationState {
  private owner?: { id: string; sessionId: string; at: number };
  readonly services = new Map<string, SimulationPoint>();
  readonly accounts = new Map<string, SimulationPoint>();
  readonly managed = new Set<string>();
  available() {
    return (
      process.env.NODE_ENV !== 'production' &&
      process.env.LOCA_ADMIN_SIMULATION !== 'false'
    );
  }
  active() {
    return (
      this.available() &&
      !!this.owner &&
      Date.now() - this.owner.at < SIMULATION_LEASE_MS
    );
  }
  start(id: string, sessionId: string) {
    if (!this.available())
      throw new ForbiddenException(
        'Giả lập quản trị chưa được bật ở môi trường này',
      );
    if (
      this.active() &&
      (this.owner!.id !== id || this.owner!.sessionId !== sessionId)
    )
      throw new ConflictException(
        'Một phiên Admin khác đang điều khiển giả lập',
      );
    this.owner = { id, sessionId, at: Date.now() };
  }
  require(id: string, sessionId: string) {
    if (
      !this.available() ||
      !this.active() ||
      this.owner!.id !== id ||
      this.owner!.sessionId !== sessionId
    )
      throw new ForbiddenException(
        'Cần bật chế độ giả lập bằng phiên Admin hiện tại',
      );
  }
  ping(id: string, sessionId: string) {
    this.require(id, sessionId);
    this.owner!.at = Date.now();
  }
  summary() {
    return {
      available: this.available(),
      active: this.active(),
      adminId: this.active() ? this.owner!.id : null,
      expiresAt: this.active() ? this.owner!.at + SIMULATION_LEASE_MS : null,
      servicePoints: this.active() ? Object.fromEntries(this.services) : {},
      accountPoints: this.active() ? Object.fromEntries(this.accounts) : {},
    };
  }
  controller() {
    return this.owner
      ? { id: this.owner.id, sessionId: this.owner.sessionId }
      : null;
  }
  clear() {
    const ids = [...this.managed];
    this.owner = undefined;
    this.services.clear();
    this.accounts.clear();
    this.managed.clear();
    return ids;
  }
  setService(id: string, p: SimulationPoint) {
    if (!uuid.test(id) || !validSimulationPoint(p))
      throw new Error('Điểm mô phỏng không hợp lệ');
    this.services.set(id, { ...p });
  }
  setAccount(id: string, p: SimulationPoint) {
    if (!uuid.test(id) || !validSimulationPoint(p))
      throw new Error('Điểm mô phỏng không hợp lệ');
    this.accounts.set(id, { ...p });
  }
  accountPoint(id: string) {
    const p = this.active() ? this.accounts.get(id) : undefined;
    return p
      ? {
          ...p,
          source: 'admin_simulation' as const,
          accuracy: 5,
          capturedAt: Date.now(),
          navigationEligible: true,
        }
      : null;
  }
  /** Only validated UUIDs and finite, bounded numbers enter this generated SQL. No client SQL is accepted. */
  pointSql(fallback: string, geometry: boolean) {
    if (!this.active() || !this.services.size) return fallback;
    const type = geometry ? 'geometry' : 'geography';
    return `(CASE s.id ${[...this.services].map(([id, p]) => `WHEN '${id}'::uuid THEN ST_SetSRID(ST_MakePoint(${p.lng},${p.lat}),4326)::${type}`).join(' ')} ELSE ${fallback} END)`;
  }
}

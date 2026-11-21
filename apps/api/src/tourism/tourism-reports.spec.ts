import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { TourismService } from './tourism.service.js';
import { TourismController } from './tourism.controller.js';
const actor = '11111111-1111-4111-8111-111111111111';
const id = '22222222-2222-4222-8222-222222222222';
const stamp = '2026-11-02T08:00:00.000Z';
function harness(options: { activeAdmin?: boolean; ready?: boolean; report?: any; rows?: any[] } = {}) {
  const query = vi.fn(async (sql: string, args: any[] = []) => {
    if (sql.startsWith('SET LOCAL')) return [];
    if (sql.includes('FROM users')) return options.activeAdmin === false ? [] : [{ id: actor }];
    if (sql.includes('to_regclass')) return [{ ready: options.ready !== false }];
    if (sql.startsWith('SELECT count(*)::int AS total')) return [{ total: 273 }];
    if (sql.startsWith('SELECT r.*,')) return options.rows || [{ id, status: 'PENDING', description: 'Báo cáo cũ chưa được xem xét' }];
    if (sql.startsWith('SELECT * FROM tourism_place_reports')) return options.report ? [options.report] : [];
    if (sql.startsWith('UPDATE tourism_place_reports')) return [{ id, status: args[1], updated_at: stamp }];
    throw new Error('Unexpected query: ' + sql);
  });
  const transaction = vi.fn(async (callback: any) => callback({ query }));
  return { service: new TourismService({ transaction } as any), query, transaction };
}
describe('tourism report queue completeness', () => {
  it('passes every administrative filter from the controller to the service', () => {
    const service = { reports: vi.fn().mockReturnValue({ items: [] }) };
    const controller = new TourismController(service as any);
    const filters = { page: '14', limit: '20', status: 'PENDING', q: 'Bến' };
    controller.reports({ id: actor } as any, filters);
    expect(service.reports).toHaveBeenCalledWith(actor, filters);
  });
  it('makes old unresolved reports reachable beyond the former 200-row cap', async () => {
    const { service, query } = harness();
    expect(await service.reports(actor, { page: '14', limit: '20', status: 'PENDING', q: "bến' OR true --" })).toMatchObject({ total: 273, page: 14, limit: 20, items: [{ status: 'PENDING' }] });
    const listing = query.mock.calls.find(([sql]) => sql.startsWith('SELECT r.*,'))!;
    expect(listing[0]).toContain('LIMIT $3 OFFSET $4');
    expect(listing[0]).toContain('r.id DESC');
    expect(listing[0]).not.toContain('LIMIT 200');
    expect(listing[0]).not.toContain("bến' OR true --");
    expect(listing[1]).toEqual(['PENDING', "bến' OR true --", 20, 260]);
    const count = query.mock.calls.find(([sql]) => sql.startsWith('SELECT count(*)'))!;
    expect(count[1]).toEqual(['PENDING', "bến' OR true --"]);
  });
  it('rechecks active ADMIN authorization before listing private report content', async () => {
    const { service, query } = harness({ activeAdmin: false });
    await expect(service.reports(actor)).rejects.toMatchObject({ status: 403 });
    const authorization = query.mock.calls.find(([sql]) => sql.includes('FROM users'))!;
    expect(authorization[0]).toContain("role='ADMIN'");
    expect(authorization[0]).toContain("status='ACTIVE'");
    expect(query.mock.calls.some(([sql]) => sql.includes('FROM tourism_place_reports'))).toBe(false);
  });
  it('returns unavailable instead of an empty successful queue if tourism schema is absent', async () => {
    const { service } = harness({ ready: false });
    await expect(service.reports(actor)).rejects.toMatchObject({ status: 503 });
  });
  it.each([{ page: '0' }, { page: '1.5' }, { limit: '101' }, { status: 'OPEN' }, { q: ['unsafe'] }, { q: 'x'.repeat(201) }, { unknown: 'field' }])('rejects malformed queue options %j', options => {
    const { service, transaction } = harness();
    expect(() => service.reports(actor, options)).toThrow();
    expect(transaction).not.toHaveBeenCalled();
  });
});
describe('tourism report state preservation', () => {
  it('rejects a stale decision without writing a new state', async () => {
    const { service, query } = harness({ report: { id, status: 'IN_REVIEW', updated_at: '2026-11-02T09:00:00Z' } });
    await expect(service.resolveReport(actor, id, { status: 'RESOLVED', expected_updated_at: stamp, resolution_note: 'Đã đối chiếu và sửa vị trí' })).rejects.toMatchObject({ status: 409 });
    expect(query.mock.calls.some(([sql]) => sql.startsWith('UPDATE'))).toBe(false);
  });
  it('keeps a resolved report closed even with a matching version', async () => {
    const { service, query } = harness({ report: { id, status: 'RESOLVED', updated_at: stamp } });
    await expect(service.resolveReport(actor, id, { status: 'IN_REVIEW', expected_updated_at: stamp })).rejects.toMatchObject({ status: 409 });
    expect(query.mock.calls.some(([sql]) => sql.startsWith('UPDATE'))).toBe(false);
  });
});

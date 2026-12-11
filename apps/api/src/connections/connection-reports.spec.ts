import { describe, expect, it, vi } from 'vitest';
import { ConnectionsService } from './connections.service.js';
const CUSTOMER = '10000000-0000-4000-8000-000000000001',
  PROVIDER = '10000000-0000-4000-8000-000000000002',
  ADMIN = '10000000-0000-4000-8000-000000000003',
  SESSION = '10000000-0000-4000-8000-000000000005';
const NOW = '2026-11-02T10:00:00.000Z';
function harness(
  options: { rate?: number; admin?: boolean; reports?: any[]; status?: string } = {},
) {
  const reports = options.reports || [],
    keys = new Map<string, any>();
  const query = vi.fn(async (sql: string, args: any[] = []): Promise<any[]> => {
    if (sql.startsWith('SET LOCAL') || sql.startsWith('SELECT pg_advisory'))
      return [];
    if (sql.includes("to_regclass('connection_workflows.sessions')"))
      return [{ ready: true }];
    if (sql.includes('FOR UPDATE SKIP LOCKED')) return [];
    if (sql.startsWith('SELECT clock_timestamp')) return [{ now: NOW }];
    if (sql.startsWith('SELECT id,role FROM users'))
      return [{ id: args[0], role: options.admin ? 'ADMIN' : 'USER' }];
    if (sql.startsWith('SELECT payload,result'))
      return keys.has(args[1]) ? [keys.get(args[1])] : [];
    if (sql.startsWith('INSERT INTO connection_workflows.commands')) {
      keys.set(args[1], {
        payload: JSON.parse(args[2]),
        result: JSON.parse(args[3]),
      });
      return [];
    }
    if (sql.startsWith('SELECT data FROM connection_workflows.sessions'))
      return [
        { data: { id: SESSION, customerId: CUSTOMER, providerId: PROVIDER, kind: 'COLLECTION', status: options.status ?? 'COMPLETED' } },
      ];
    if (sql.startsWith('SELECT id FROM connection_workflows.reports'))
      return reports.length ? [{ id: 'existing-report' }] : [];
    if (
      sql.startsWith(
        'SELECT count(*)::int AS total FROM connection_workflows.reports WHERE reporter_id',
      )
    )
      return [{ total: options.rate || 0 }];
    if (sql.startsWith('INSERT INTO connection_workflows.reports')) {
      reports.push(JSON.parse(args[6]));
      return [];
    }
    if (
      sql.startsWith(
        'SELECT count(*)::int AS total FROM connection_workflows.reports r',
      )
    )
      return [{ total: reports.length }];
    if (
      sql.includes('WHERE (r.reporter_id=$1 OR r.subject_id=$1)') ||
      sql.startsWith(
        'SELECT data FROM connection_workflows.reports WHERE (reporter_id',
      )
    )
      return reports.map((data) => ({ data, serviceName: 'Dịch vụ' }));
    if (sql.startsWith('SELECT r.data,')) return reports;
    throw new Error('Unexpected query: ' + sql.slice(0, 100));
  });
  return {
    query,
    reports,
    service: new ConnectionsService({
      transaction: (action: any) => action({ query }),
    } as any),
  };
}
const input = {
  sessionId: SESSION,
  subjectId: PROVIDER,
  statement: 'Dịch vụ không thực hiện nội dung đã thống nhất',
  evidence: [],
};
describe('connection report abuse controls', () => {
  it('rejects active reports and keeps the delivery confirmation dispute available', async () => {
    await expect(harness({ status: 'ACCEPTED' }).service.report(CUSTOMER, 'report-active', input))
      .rejects.toMatchObject({ status: 409 });
    await expect(harness({ status: 'DELIVERED' }).service.report(CUSTOMER, 'report-delivered', input))
      .resolves.toMatchObject({ status: 'OPEN' });
    await expect(harness({ status: 'DELIVERED' }).service.report(PROVIDER, 'report-provider', { ...input, subjectId: CUSTOMER }))
      .rejects.toMatchObject({ status: 409 });
  });
  it('replays one command and rejects a duplicate sent with a fresh key', async () => {
    const { service, query } = harness();
    const first = await service.report(CUSTOMER, 'report-key-001', input);
    expect(await service.report(CUSTOMER, 'report-key-001', input)).toEqual(
      first,
    );
    await expect(
      service.report(CUSTOMER, 'report-key-002', input),
    ).rejects.toMatchObject({ status: 409 });
    expect(
      query.mock.calls.filter(([sql]) =>
        sql.startsWith('INSERT INTO connection_workflows.reports'),
      ),
    ).toHaveLength(1);
  });
  it('locks session and actor before duplicate/rate checks and insert', async () => {
    const { service, query } = harness();
    await service.report(CUSTOMER, 'report-key-001', input);
    const calls = query.mock.calls;
    const session = calls.findIndex(
      ([sql]) =>
        sql.startsWith('SELECT data FROM connection_workflows.sessions') &&
        sql.includes('FOR UPDATE'),
    );
    const actor = calls.findIndex(
      ([sql, args]) =>
        sql.startsWith('SELECT pg_advisory') &&
        args?.[0] === `connection-report:${CUSTOMER}`,
    );
    const duplicate = calls.findIndex(([sql]) =>
      sql.startsWith('SELECT id FROM connection_workflows.reports'),
    );
    const rate = calls.findIndex(([sql]) =>
      sql.startsWith(
        'SELECT count(*)::int AS total FROM connection_workflows.reports WHERE reporter_id',
      ),
    );
    const insert = calls.findIndex(([sql]) =>
      sql.startsWith('INSERT INTO connection_workflows.reports'),
    );
    expect(session).toBeGreaterThan(-1);
    expect(actor).toBeGreaterThan(session);
    expect(duplicate).toBeGreaterThan(actor);
    expect(rate).toBeGreaterThan(actor);
    expect(insert).toBeGreaterThan(rate);
  });
  it('rejects an eleventh hourly report before persisting it', async () => {
    const { service, query } = harness({ rate: 10 });
    await expect(
      service.report(CUSTOMER, 'report-key-011', input),
    ).rejects.toMatchObject({ status: 429 });
    expect(
      query.mock.calls.some(([sql]) => sql.startsWith('INSERT INTO')),
    ).toBe(false);
  });
});
describe('administrative report listing', () => {
  it('rejects non-admins before querying contextual names', async () => {
    const { service, query } = harness();
    await expect(service.reports(CUSTOMER, true)).rejects.toMatchObject({
      status: 403,
    });
    expect(
      query.mock.calls.some(([sql]) => sql.includes('LEFT JOIN user_profiles')),
    ).toBe(false);
  });
  it('paginates parameterized filters and provides admin context', async () => {
    const report = { id: 'report', statement: 'Complaint' };
    const { service, query } = harness({
      admin: true,
      reports: [
        {
          data: report,
          reporterName: 'Khách hàng',
          subjectName: 'Chủ dịch vụ',
          serviceName: 'Tiệm trái cây',
        },
      ],
    });
    expect(
      await service.reports(ADMIN, true, {
        page: '2',
        status: 'pending',
        search: "x' OR true --",
        kind:'COLLECTION',
      }),
    ).toMatchObject({
      total: 1,
      page: 2,
      limit: 20,
      reports: [{ ...report, serviceName: 'Tiệm trái cây' }],
    });
    const list = query.mock.calls.find(([sql]) =>
      sql.startsWith('SELECT r.data,'),
    )!;
    expect(list[0]).toContain('LIMIT 20 OFFSET $4');
    expect(list[0]).toContain('session.kind=$3');
    expect(list[0]).not.toContain("x' OR true --");
    expect(list[1]).toEqual(['pending', "x' OR true --", 'COLLECTION',20]);
  });
  it('rejects unknown session kinds for admin report filters',async()=>{const {service}=harness({admin:true});await expect(service.reports(ADMIN,true,{kind:'INVALID'})).rejects.toMatchObject({status:400})});
  it('keeps participant reports scoped to actor and omits admin profile joins', async () => {
    const { service, query } = harness();
    await service.reports(CUSTOMER);
    const list = query.mock.calls.find(([sql]) =>
      sql.includes('WHERE (r.reporter_id=$1 OR r.subject_id=$1)'),
    )!;
    expect(list[0]).toContain('WHERE (r.reporter_id=$1 OR r.subject_id=$1)');
    expect(list[0]).not.toContain("status<>'OPEN'");
    expect(list[1]).toEqual([CUSTOMER, null]);
    expect(
      query.mock.calls.some(([sql]) => sql.includes('LEFT JOIN user_profiles')),
    ).toBe(false);
  });
  it.each([
    { page: '0' },
    { page: '1.5' },
    { status: 'UNKNOWN' },
    { search: 'x'.repeat(201) },
    { search: ['x'] },
  ])('rejects invalid filter %j', async (options) => {
    const { service } = harness({ admin: true });
    await expect(
      service.reports(ADMIN, true, options as any),
    ).rejects.toMatchObject({ status: 400 });
  });
});

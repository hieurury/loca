import { expect, it, vi } from 'vitest';
import { AdminAnalyticsService } from './admin-analytics.service.js';
function setup(ready = true) {
  const query = vi.fn(async (sql: string) => {
    if (sql.includes('clock_timestamp()'))
      return [{ now: '2026-11-05T14:00:00Z', today: '2026-11-05' }];
    if (sql.includes('to_regclass')) return [{ ready }];
    if (sql.startsWith('SELECT ') && sql.includes('count(*)'))
      return [{ key: 'ACTIVE', count: 2 }];
    if (sql.startsWith('WITH days')) return [{ date: '2026-11-05', count: 0 }];
    return [];
  });
  const transaction = vi.fn(async (_level: string, fn: any) => fn({ query }));
  return {
    service: new AdminAnalyticsService({ transaction } as any),
    query,
    transaction,
  };
}
it('validates scope/range before opening a transaction', async () => {
  const { service, transaction } = setup();
  await expect(service.get('users; DROP TABLE users', 30)).rejects.toThrow();
  await expect(service.get('users', 1000)).rejects.toThrow();
  expect(transaction).not.toHaveBeenCalled();
});
it('returns unavailable instead of fabricated zero when optional schema is absent', async () => {
  const { service, query } = setup(false);
  const result = await service.get('tourism', 7);
  expect(result.cards.every((c) => c.total === null && !c.available)).toBe(
    true,
  );
  expect(
    query.mock.calls.some(([sql]) =>
      sql.includes('FROM public.tourism_places'),
    ),
  ).toBe(false);
});
it('uses one read-only snapshot and parameterized local calendar dates', async () => {
  const { service, transaction, query } = setup();
  const result = await service.get('users', 30);
  expect(transaction.mock.calls[0][0]).toBe('REPEATABLE READ');
  expect(query.mock.calls[0][0]).toBe('SET TRANSACTION READ ONLY');
  expect(result.cards[0].total).toBe(2);
  expect(result.cards[0].daily[0].count).toBe(0);
  expect(
    query.mock.calls.find(([sql]) => sql.startsWith('WITH days'))?.[0],
  ).toContain("AT TIME ZONE 'Asia/Ho_Chi_Minh'");
});
it('keeps correction profiles separate from new service requests without double counting', async () => {
  const { service, query } = setup();
  await service.get('services', 7);
  expect(
    query.mock.calls.find(
      ([sql]) =>
        sql.includes('FROM public.service_profiles') &&
        sql.startsWith('SELECT'),
    )?.[0],
  ).toContain("s.approval_status<>'PENDING'");
});
it('binds state and simultaneous criteria without leaking them into SQL and scopes filters to the selected source', async () => {
  const { service, query } = setup();
  const hostile = "x' OR 1=1 --";
  await service.get('overview', 7, {
    source: 'users',
    state: hostile,
    criteria: JSON.stringify({ role: 'ADMIN' }),
    period: 'created',
    from: '2026-11-01',
    to: '2026-11-05',
  });
  const call = query.mock.calls.find(
    ([sql]) => sql.startsWith('WITH days') && sql.includes('FROM public.users'),
  ) as unknown as [string, unknown[]];
  expect(call[0]).not.toContain(hostile);
  expect(call[1]).toContain(hostile);
  expect(call[1]).toContain('ADMIN');
  const other = query.mock.calls.find(
    ([sql]) =>
      sql.startsWith('WITH days') && sql.includes('FROM public.services'),
  ) as unknown as [string, unknown[]];
  expect(other[1]).not.toContain(hostile);
});
it('rejects malformed dates, oversized ranges and dimensions from another source', async () => {
  const { service, transaction } = setup();
  for (const filters of [
    { from: '2026-02-30', to: '2026-03-01' },
    { from: '2025-01-01', to: '2026-11-05' },
    { from: '2026-11-05', to: '2026-11-01' },
    { criteria: '{"type":"a"}' },
  ])
    await expect(
      service.get('users', 30, { source: 'users', ...filters }),
    ).rejects.toThrow();
  expect(transaction).not.toHaveBeenCalled();
});
it('groups only root requests and participant reports into the overview totals', async () => {
  const { service, query } = setup();
  const result = await service.get('overview', 7);
  expect(result.cards.map((card) => card.key)).toEqual([
    'services', 'users', 'tourism', 'serviceRequests', 'serviceReports', 'tourismReports',
  ]);
  const timelines = query.mock.calls.map(([sql]) => sql).filter((sql) => sql.startsWith('WITH days'));
  const requests = timelines.find((sql) => sql.includes('AS service_requests'));
  expect(requests).toContain('FROM booking.requests');
  expect(requests).toContain('FROM connection_workflows.sessions');
  expect(requests).not.toMatch(/booking\.(offers|bookings)/);
  const reports = timelines.find((sql) => sql.includes('AS service_reports'));
  expect(reports).toContain('FROM feedback.reports');
  expect(reports).toContain('FROM connection_workflows.reports');
  expect(reports).not.toMatch(/feedback\.reviews|tourism_place_reports/);
});

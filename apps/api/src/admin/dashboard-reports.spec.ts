import { describe, expect, it, vi } from 'vitest';
import { AdminService } from './admin.service.js';
function setup(ready: boolean, total = 0) {
  const admin: any = Object.create(AdminService.prototype);
  const query = vi.fn(async (sql: string) => {
    if (sql.includes('to_regclass')) return [{ ready }];
    if (sql.includes('FROM feedback.reports')) return [{ total }];
    if (sql.includes('FROM service_profiles')) return [{ pending: 2 }];
    if (sql.includes('FROM services')) return [{ total: 8, pending: 1, approved: 6, rejected: 0, suspended: 1 }];
    if (sql.includes('FROM users')) return [{ total: 10, users: 9, admins: 1 }];

    throw Error('Unexpected query');
  });
  admin.dataSource = { query };
  return { admin, query };
}
describe('Dashboard combines only complete report sources', () => {
  it('returns unknown and avoids counting when any report schema is missing', async () => {
    const { admin, query } = setup(false);
    const stats = await admin.getDashboardStats();
    expect(stats.unresolvedReports).toBeNull();
    expect(stats.pendingRequests).toBe(3);
    expect(query.mock.calls.filter(([sql]) => sql.includes('SELECT count(*) FROM feedback.reports'))).toHaveLength(0);
    expect(query.mock.calls.find(([sql]) => sql.includes('to_regclass'))?.[0]).toContain("to_regclass('public.tourism_place_reports')");
  });
  it('returns combined unresolved queue total with source-specific statuses', async () => {
    const { admin, query } = setup(true, 7);
    expect((await admin.getDashboardStats()).unresolvedReports).toBe(7);
    const sql = query.mock.calls.find(([sql]) => sql.includes('SELECT count(*) FROM feedback.reports'))?.[0];
    expect(sql).toContain("feedback.reports WHERE status IN ('OPEN','APPEALED')");
    expect(sql).toContain("connection_workflows.reports WHERE status IN ('OPEN','APPEALED')");
    expect(sql).toContain("tourism_place_reports WHERE status IN ('PENDING','IN_REVIEW')");
  });
  it('keeps a genuine empty queue as zero after all schemas are available', async () => {
    const { admin } = setup(true);
    expect((await admin.getDashboardStats()).unresolvedReports).toBe(0);
  });
  it('returns per-queue pending badge counts across services, reports and booking incidents', async () => {
    const admin: any = Object.create(AdminService.prototype);
    const query = vi.fn(async (sql: string) => {
      if (sql.includes('to_regclass')) return [{ ready: true, booking_ready: true }];
      if (sql.includes('FROM feedback.reports')) {
        return [{ total: 7, feedback_reports: 2, connection_reports: 3, tourism_reports: 2 }];
      }
      if (sql.includes('FROM booking.cancellations')) return [{ pending: 4 }];
      if (sql.includes('FROM service_profiles')) return [{ pending: 2 }];
      if (sql.includes('FROM services')) return [{ total: 8, pending: 1, approved: 6, rejected: 0, suspended: 1 }];
      if (sql.includes('FROM users')) return [{ total: 10, users: 9, admins: 1 }];
      throw Error('Unexpected query');
    });
    admin.dataSource = { query };
    const stats = await admin.getDashboardStats();
    expect(stats.queues).toEqual({
      pendingServices: 1,
      pendingRevisions: 2,
      pendingApprovals: 3,
      feedbackReports: 2,
      connectionReports: 3,
      tourismReports: 2,
      bookingIncidents: 4,
    });
  });
});

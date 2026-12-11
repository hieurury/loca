import { describe, it, expect, vi } from 'vitest';
import {
  requireReviewer,
  reviewInput,
  type FeedbackSource,
} from './feedback.domain.js';
import { FeedbackService } from './feedback.service.js';
const actor = '10000000-0000-4000-8000-000000000001',
  provider = '10000000-0000-4000-8000-000000000002',
  id = '10000000-0000-4000-8000-000000000003',
  service = '10000000-0000-4000-8000-000000000004';
const source = (): FeedbackSource => ({
  sourceKind: 'REQUEST',
  sourceId: id,
  serviceId: service,
  serviceName: 'Quán',
  customerId: actor,
  providerId: provider,
  status: 'COMPLETED',
  completed: true,
});
describe('verified interaction review eligibility', () => {
  it('accepts the completed customer only', () =>
    expect(() => requireReviewer(source(), actor)).not.toThrow());
  it('blocks outsiders', () =>
    expect(() => requireReviewer(source(), 'other')).toThrow('Chỉ khách'));
  it('blocks providers and self review', () => {
    expect(() => requireReviewer(source(), provider)).toThrow();
    expect(() =>
      requireReviewer({ ...source(), providerId: actor }, actor),
    ).toThrow();
  });
  it('blocks incomplete interactions and unassigned service', () => {
    expect(() =>
      requireReviewer({ ...source(), completed: false }, actor),
    ).toThrow();
    expect(() =>
      requireReviewer({ ...source(), serviceId: null }, actor),
    ).toThrow();
  });
  it.each([0, 6, 1.5, '5', NaN])('rejects rating %s', (rating) =>
    expect(() =>
      reviewInput({
        sourceKind: 'REQUEST',
        sourceId: id,
        rating,
        comment: 'Tốt',
      }),
    ).toThrow(),
  );
  it('rejects spoofed identity fields', () =>
    expect(() =>
      reviewInput({
        sourceKind: 'REQUEST',
        sourceId: id,
        rating: 5,
        comment: 'Tốt',
        reviewerId: provider,
      }),
    ).toThrow());
});
function harness(
  options: {
    prior?: boolean;
    customerConfirmed?: boolean;
    providerConfirmed?: boolean;
    active?: boolean;
    ready?: boolean;
  } = {},
) {
  const writes: string[] = [];
  const query = vi.fn(async (sql: string, args: any[] = []) => {
    if (sql.startsWith('SET ') || sql.startsWith('SELECT pg_advisory'))
      return [];
    if (sql.includes("to_regclass('feedback.reviews')"))
      return [{ ready: options.ready !== false }];
    if (sql.includes("to_regclass('feedback.reviews_direct_unique')"))
      return [{ ready: true }];
    if (sql.startsWith('SELECT s.name, s.owner_id'))
      return [{ ownerId: provider, name: 'Quán' }];
    if (sql.startsWith('SELECT id,role'))
      return options.active === false ? [] : [{ id: args[0], role: 'USER' }];
    if (sql.startsWith('SELECT payload,result')) return [];
    if (sql.startsWith('SELECT r.data,b.data'))
      return [
        {
          data: { customerId: actor, serviceId: service, status: 'COMPLETED' },
          booking: {
            customerConfirmedAt: options.customerConfirmed === false ? null : 1,
            providerConfirmedAt: options.providerConfirmed === false ? null : 2,
            completedAt: 3,
          },
        },
      ];
    if (sql.startsWith('SELECT owner_id,name'))
      return [{ owner_id: provider, name: 'Quán' }];
    if (sql.startsWith('SELECT id, rating, comment,'))
      return options.prior ? [{
        id, rating: 3, comment: 'Cũ', sourceKind: 'REQUEST', sourceId: source().sourceId,
        data: { ...source(), id, hidden: true, verified: true, media: ['retained'] },
      }] : [];
    if (sql.startsWith('INSERT') || sql.startsWith('UPDATE feedback.reviews')) {
      writes.push(sql);
      return [];
    }
    throw new Error('Unhandled SQL ' + sql);
  });
  return {
    service: new FeedbackService({
      transaction: async (fn: any) => fn({ query }),
    } as any),
    writes,
    query,
  };
}
const body = {
  sourceKind: 'REQUEST',
  sourceId: id,
  rating: 5,
  comment: 'Dịch vụ tốt',
};
describe('feedback authoritative persistence guards', () => {
  it('stores a direct review without reading a connection and rejects self reviews', async () => {
    const h = harness();
    const direct = { serviceId: service, rating: 4 };
    await expect(h.service.review(actor, 'direct-review-001', direct)).resolves.toMatchObject({
      sourceKind: 'SERVICE', serviceId: service, reviewerId: actor, providerId: provider, verified: false,
    });
    expect(h.query.mock.calls.some(([sql]) => sql.includes('booking.') || sql.includes('connection_workflows.'))).toBe(false);
    await expect(harness().service.review(provider, 'direct-review-003', direct)).rejects.toMatchObject({ status: 403 });
    await expect(h.service.report(actor, 'direct-report-001', { sourceKind: 'SERVICE', sourceId: service, reason: 'OTHER' })).rejects.toMatchObject({ status: 400 });
  });
  it('stores verified review for actual completed interaction', async () => {
    const h = harness();
    expect(await h.service.review(actor, 'review-key-001', body)).toMatchObject(
      { verified: true, serviceId: service, reviewerId: actor, hidden: false },
    );
    expect(h.writes).toHaveLength(2);
  });
  it('updates an existing review from the service page or a completed connection', async () => {
    const h = harness({ prior: true });
    for (const [index, input] of [body, { serviceId: service, rating: 4 }].entries()) {
      await expect(h.service.review(actor, 'edit-review-00'+index, input)).resolves.toMatchObject({
        id, rating: input.rating, sourceKind: 'REQUEST', verified: true, hidden: true, media: ['retained'],
      });
    }
    expect(h.writes.filter(sql => sql.startsWith('UPDATE feedback.reviews'))).toHaveLength(2);
    expect(h.writes.some(sql => sql.startsWith('INSERT INTO feedback.reviews'))).toBe(false);
  });
  it.each([{ customerConfirmed: false }, { providerConfirmed: false }])(
    'requires both durable confirmations %s',
    async (options) => {
      const h = harness(options);
      await expect(
        h.service.review(actor, 'review-key-003', body),
      ).rejects.toMatchObject({ status: 409 });
      expect(h.writes).toHaveLength(0);
    },
  );
  it('rejects an outsider despite submitting valid source ID', async () => {
    const h = harness();
    await expect(
      h.service.review(provider, 'review-key-004', body),
    ).rejects.toMatchObject({ status: 403 });
    expect(h.writes).toHaveLength(0);
  });
  it('fails closed while migration is not applied', async () => {
    const h = harness({ ready: false });
    await expect(
      h.service.review(actor, 'review-key-005', body),
    ).rejects.toMatchObject({ status: 503 });
    expect(h.writes).toHaveLength(0);
  });
  it('checks active actor on every write', async () => {
    const h = harness({ active: false });
    await expect(
      h.service.review(actor, 'review-key-006', body),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe('feedback reports and moderation authorization', () => {
  const report = {
    id,
    sessionId: id,
    sourceKind: 'REQUEST',
    sourceId: id,
    serviceId: service,
    reporterId: actor,
    subjectId: provider,
    status: 'OPEN',
    version: 1,
    statement: 'Có vấn đề với dịch vụ',
    evidence: [],
    createdAt: new Date().toISOString(),
    history: [],
  };
  function reportsHarness(role = 'USER', stored: any = report) {
    const writes: string[] = [];
    const query = vi.fn(async (sql: string, args: any[] = []) => {
      if (sql.startsWith('SET ') || sql.startsWith('SELECT pg_advisory'))
        return [];
      if (sql.includes("to_regclass('feedback.reviews')"))
        return [{ ready: true }];
      if (sql.startsWith('SELECT id,role')) return [{ id: args[0], role }];
      if (sql.startsWith('SELECT payload,result')) return [];
      if (sql.startsWith('SELECT data FROM feedback.reports'))
        return [{ data: structuredClone(stored) }];
      if (sql.startsWith('SELECT data FROM feedback.reviews'))
        return [{ data: { ...source(), reviewerId: actor, hidden: false } }];
      if (sql.startsWith('SELECT r.data,b.data'))
        return [
          {
            data: {
              customerId: actor,
              serviceId: service,
              status: 'CANCELLED',
            },
            booking: null,
          },
        ];
      if (sql.startsWith('SELECT owner_id,name'))
        return [{ owner_id: provider, name: 'Quán' }];
      if (sql.startsWith('SELECT id FROM feedback.reports'))
        return [{ id: 'existing-open' }];
      if (sql.startsWith('UPDATE') || sql.startsWith('INSERT')) {
        writes.push(sql);
        return [];
      }
      throw Error('Unhandled ' + sql);
    });
    return {
      service: new FeedbackService({
        transaction: async (fn: any) => fn({ query }),
      } as any),
      writes,
    };
  }
  it('rejects outsiders reading or acting on a report', async () => {
    const h = reportsHarness();
    await expect(
      h.service.action('outsider', 'action-key-001', id, {
        type: 'respond',
        expectedVersion: 1,
        statement: 'Tôi trả lời',
      }),
    ).rejects.toMatchObject({ status: 403 });
    expect(h.writes).toHaveLength(0);
  });
  it('rejects ordinary user decisions', async () => {
    const h = reportsHarness();
    await expect(
      h.service.action(actor, 'action-key-002', id, {
        type: 'decide',
        expectedVersion: 1,
        statement: 'Có đủ căn cứ xác minh',
        outcome: 'SUBSTANTIATED',
      }),
    ).rejects.toMatchObject({ status: 403 });
  });
  it('rejects involved administrator deciding own case', async () => {
    const h = reportsHarness('ADMIN');
    await expect(
      h.service.action(actor, 'action-key-003', id, {
        type: 'decide',
        expectedVersion: 1,
        statement: 'Có đủ căn cứ xác minh',
        outcome: 'SUBSTANTIATED',
      }),
    ).rejects.toMatchObject({ status: 403 });
  });
  it('rejects stale version and preserves report', async () => {
    const h = reportsHarness();
    await expect(
      h.service.action(actor, 'action-key-004', id, {
        type: 'respond',
        expectedVersion: 0,
        statement: 'Tôi trả lời',
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(h.writes).toHaveLength(0);
  });
  it('requires a reason for administrative decisions', async () => {
    const h = reportsHarness('ADMIN');
    await expect(
      h.service.action('admin', 'action-key-005', id, {
        type: 'decide',
        expectedVersion: 1,
        statement: '',
        outcome: 'SUBSTANTIATED',
      }),
    ).rejects.toMatchObject({ status: 400 });
  });
  it('allows a reasoned decision without automatic sanctions', async () => {
    const h = reportsHarness('ADMIN');
    const result = await h.service.action('admin', 'action-key-006', id, {
      type: 'decide',
      expectedVersion: 1,
      statement: 'Không đủ thông tin để kết luận',
      outcome: 'INSUFFICIENT_EVIDENCE',
    });
    expect(result).toMatchObject({ status: 'DECIDED', version: 2 });
    expect(h.writes.length).toBeGreaterThanOrEqual(2);
    expect(h.writes.some((s) => s.includes('admin_audit_logs'))).toBe(true);
    expect(h.writes.some((s) => s.includes('restriction'))).toBe(false);
  });
  it('allows a subject appeal retaining history', async () => {
    const h = reportsHarness('USER', {
      ...report,
      status: 'DECIDED',
      history: [
        {
          actorId: 'admin',
          type: 'decide',
          statement: 'Có đủ căn cứ xác minh',
          at: '2026-11-02',
          outcome: 'SUBSTANTIATED',
        },
      ],
    });
    const result = await h.service.action(provider, 'action-key-007', id, {
      type: 'appeal',
      expectedVersion: 1,
      statement: 'Có thông tin cần xem xét lại',
    });
    expect(result.status).toBe('APPEALED');
    expect(result.history).toHaveLength(2);
  });
  it('blocks duplicate open report with another key even after cancelled interaction', async () => {
    const h = reportsHarness();
    await expect(
      h.service.report(actor, 'report-key-001', {
        sourceKind: 'REQUEST',
        sourceId: id,
        reason: 'NO_SHOW',
        statement: 'Không gặp được bên cung cấp',
        evidence: [],
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(h.writes).toHaveLength(0);
  });
  it('rejects outsider reporting real interaction', async () => {
    const h = reportsHarness();
    await expect(
      h.service.report('outsider', 'report-key-002', {
        sourceKind: 'REQUEST',
        sourceId: id,
        reason: 'NO_SHOW',
        statement: 'Không gặp được bên cung cấp',
        evidence: [],
      }),
    ).rejects.toMatchObject({ status: 403 });
  });
  it('rejects arbitrary reasons and evidence overflow', async () => {
    const h = reportsHarness();
    await expect(
      h.service.report(actor, 'report-key-003', {
        sourceKind: 'REQUEST',
        sourceId: id,
        reason: 'LOCK_ACCOUNT',
        statement: 'Không gặp được',
      }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      h.service.report(actor, 'report-key-004', {
        sourceKind: 'REQUEST',
        sourceId: id,
        reason: 'NO_SHOW',
        statement: 'Không gặp được',
        evidence: Array(11).fill('abc'),
      }),
    ).rejects.toMatchObject({ status: 400 });
  });
  it('rejects ordinary users and involved admins moderating reviews', async () => {
    const h = reportsHarness();
    await expect(
      h.service.moderate(actor, id, {
        hidden: true,
        expectedHidden: false,
        reason: 'Xem xét nội dung',
      }),
    ).rejects.toMatchObject({ status: 403 });
    const a = reportsHarness('ADMIN');
    await expect(
      a.service.moderate(actor, id, {
        hidden: true,
        expectedHidden: false,
        reason: 'Xem xét nội dung',
      }),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe('public review privacy and stale moderation', () => {
  it('returns only public review projection and rejects unpublished service', async () => {
    const query = vi.fn(async (sql: string) => {
      if (sql.startsWith('SET')) return [];
      if (sql.includes("to_regclass('feedback.reviews')"))
        return [{ ready: true }];
      if (sql.startsWith('SELECT s.name, s.owner_id')) return [{ ownerId: provider }];
      if (sql.includes("to_regclass('feedback.reviews_direct_unique')"))
        return [{ ready: true }];
      if (sql.startsWith('SELECT r.id, r.rating, r.comment'))
        return [
          {
            id,
            rating: 5,
            comment: 'Tốt',
            createdAt: '2026-11-02',
            verified: true,
            reviewerName: 'Người đánh giá',
            reviewerAvatarUrl: '/uploads/avatar.png',
          },
        ];
      if (sql.startsWith('SELECT count')) return [{ count: 1, average: 5 }];
      throw Error('Unhandled ' + sql);
    });
    const svc = new FeedbackService({
      transaction: async (fn: any) => fn({ query }),
    } as any);
    const result = await svc.publicReviews(service);
    expect(result.reviews[0]).not.toHaveProperty('reviewerId');
    expect(result.reviews[0]).not.toHaveProperty('sourceId');
    expect(result.reviews[0]).toMatchObject({
      reviewerName: 'Người đánh giá',
      reviewerAvatarUrl: '/uploads/avatar.png',
    });
    query.mockImplementation(async (sql: string) => {
      if (sql.startsWith('SET')) return [];
      if (sql.includes('to_regclass')) return [{ ready: true }];
      return [];
    });
    await expect(svc.publicReviews(service)).rejects.toMatchObject({
      status: 404,
    });
  });
  it('rejects stale moderation without appending a duplicate audit', async () => {
    const writes: string[] = [];
    const query = vi.fn(async (sql: string, args: any[]) => {
      if (sql.startsWith('SET')) return [];
      if (sql.includes('to_regclass')) return [{ ready: true }];
      if (sql.startsWith('SELECT id,role'))
        return [{ id: args[0], role: 'ADMIN' }];
      if (sql.startsWith('SELECT data FROM feedback.reviews'))
        return [
          { data: { reviewerId: actor, providerId: provider, hidden: true } },
        ];
      writes.push(sql);
      return [];
    });
    const svc = new FeedbackService({
      transaction: async (fn: any) => fn({ query }),
    } as any);
    await expect(
      svc.moderate('unrelated-admin', id, {
        hidden: true,
        expectedHidden: false,
        reason: 'Nội dung vi phạm',
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(writes).toHaveLength(0);
  });
});

describe('feedback listing bounds and administration metadata', () => {
  it('validates pagination and filters before querying', async () => {
    const svc = new FeedbackService({ transaction: vi.fn() } as any);
    await expect(svc.admin(actor, { page: 0 })).rejects.toMatchObject({
      status: 400,
    });
    await expect(svc.admin(actor, { limit: 101 })).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      svc.admin(actor, { hidden: 'anything' }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(svc.admin(actor, { status: 'INVALID' })).rejects.toMatchObject(
      { status: 400 },
    );
    await expect(svc.admin(actor,{rating:'6'})).rejects.toMatchObject({status:400});
    await expect(svc.admin(actor,{reviewSource:'UNKNOWN'})).rejects.toMatchObject({status:400});
  });
  it('returns total counts, filter parameters and moderation history to admin', async () => {
    const query = vi.fn(async (sql: string, args: any[] = []) => {
      if (sql.startsWith('SET')) return [];
      if (sql.includes('to_regclass')) return [{ ready: true }];
      if (sql.startsWith('SELECT id,role'))
        return [{ id: actor, role: 'ADMIN' }];
      if (sql.startsWith('SELECT data FROM feedback.reports')) {
        expect(args).toEqual(['OPEN', 'Quán', '', 10, 10]);
        return [];
      }
      if (sql.startsWith('SELECT data FROM feedback.reviews')) {
        expect(args).toEqual(['Quán', 'true', 2, 'CONNECTION', 10, 10]);
        return [{ data: { id, rating: 1, hidden: true } }];
      }
      if (sql.startsWith('SELECT count')) return [{ count: 25 }];
      if (sql.startsWith('SELECT actor_id'))
        return [
          {
            actorId: 'admin',
            data: { hidden: true, reason: 'Nội dung không phù hợp' },
            createdAt: '2026-11-02',
          },
        ];
      throw Error('Unhandled ' + sql);
    });
    const svc = new FeedbackService({
      transaction: async (fn: any) => fn({ query }),
    } as any);
    const result = await svc.admin(actor, {
      page: 2,
      limit: 10,
      status: 'OPEN',
      q: 'Quán',
      hidden: 'true',
      rating:'2',reviewSource:'CONNECTION',
    });
    expect(result.pagination).toEqual({
      page: 2,
      limit: 10,
      reportsTotal: 25,
      reviewsTotal: 25,
    });
    expect(result.reviews[0].moderationHistory[0].reason).toBe(
      'Nội dung không phù hợp',
    );
  });
});

describe('one reporting workflow per source and meaningful reasons', () => {
  it('routes connection reports to the existing workflow without querying or writing feedback', async () => {
    const db = { transaction: vi.fn() };
    const svc = new FeedbackService(db as any);
    await expect(
      svc.report(actor, 'report-key-new', {
        sourceKind: 'CONNECTION',
        sourceId: id,
        reason: 'OTHER',
        statement: 'Có vấn đề cần được xem xét',
        evidence: [],
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(db.transaction).not.toHaveBeenCalled();
  });
  it('rejects short trimmed report, response and moderation reasons before storage', async () => {
    const db = { transaction: vi.fn() };
    const svc = new FeedbackService(db as any);
    await expect(
      svc.report(actor, 'report-key-new', {
        sourceKind: 'REQUEST',
        sourceId: id,
        reason: 'OTHER',
        statement: '   ngắn   ',
      }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      svc.action(actor, 'action-key-new', id, {
        type: 'respond',
        expectedVersion: 1,
        statement: '   ngắn   ',
      }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      svc.moderate(actor, id, {
        hidden: true,
        expectedHidden: false,
        reason: '   ngắn   ',
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(db.transaction).not.toHaveBeenCalled();
  });
});

describe('notifications feed for reported subject and decisions', () => {
  it('includes OPEN reports filed against subject without leaking reporter or statement, plus decisions and service moderation events', async () => {
    const query = vi.fn(async (sql: string) => {
      if (sql.startsWith('SELECT id,role')) return [{ id: provider, role: 'USER' }];
      if (sql.includes("to_regclass('feedback.reports')")) {
        return [{ feedback_ready: true, connection_ready: true, moderation_ready: true }];
      }
      if (sql.includes('FROM feedback.reports')) {
        return [
          {
            id: 'rep-req-1',
            sourceId: 'sess-req-1',
            reporterId: actor,
            subjectId: provider,
            status: 'OPEN',
            createdAt: '2026-12-09T00:05:00.000Z',
            data: {
              target: 'SERVICE',
              serviceName: 'Sửa chữa chú Ba',
              statement: 'Bí mật của người báo cáo không được lộ',
              reason: 'INAPPROPRIATE_BEHAVIOR',
              reporterName: 'Người gửi ẩn danh',
              createdAt: '2026-12-09T00:05:00.000Z',
              history: [
                {
                  type: 'decide',
                  outcome: 'SUBSTANTIATED',
                  sanction: 'Cảnh cáo dịch vụ và theo dõi vi phạm',
                  at: '2026-12-09T00:10:00.000Z',
                  statement: 'Admin lý do',
                },
              ],
            },
          },
        ];
      }
      if (sql.includes('FROM connection_workflows.reports')) {
        return [];
      }
      if (sql.includes('FROM service_moderation_events')) {
        return [
          {
            id: 'mod-1',
            serviceId: service,
            action: 'SUSPENDED',
            reason: 'Vi phạm nhiều lần',
            at: '2026-12-09T00:12:00.000Z',
            serviceName: 'Sửa chữa chú Ba',
          },
        ];
      }
      throw Error('Unhandled ' + sql);
    });
    const svc = new FeedbackService({
      transaction: async (fn: any) => fn({ query }),
    } as any);
    const res = await svc.notifications(provider);
    expect(res.items.map((x) => x.kind)).toEqual([
      'SERVICE_SUSPENDED',
      'REPORT_DECIDED',
      'REPORT_FILED',
    ]);
    const serialized = JSON.stringify(res);
    expect(serialized).not.toContain('Bí mật của người báo cáo');
    expect(serialized).not.toContain('Người gửi ẩn danh');
    expect(serialized).not.toContain('INAPPROPRIATE_BEHAVIOR');
    expect(res.items[2]).toMatchObject({
      kind: 'REPORT_FILED',
      tone: 'warning',
      title: 'Dịch vụ của bạn bị báo cáo',
      sourceKind: 'REQUEST',
      sourceId: 'sess-req-1',
      target: 'SERVICE',
    });
    expect(res.items[1]).toMatchObject({
      kind: 'REPORT_DECIDED',
      outcome: 'SUBSTANTIATED',
      sanction: 'Cảnh cáo dịch vụ và theo dõi vi phạm',
    });
  });

  it('skips optional schemas cleanly when tables are not installed', async () => {
    const query = vi.fn(async (sql: string) => {
      if (sql.startsWith('SELECT id,role')) return [{ id: provider, role: 'USER' }];
      if (sql.includes("to_regclass('feedback.reports')")) {
        return [{ feedback_ready: false, connection_ready: false, moderation_ready: false }];
      }
      throw Error('Unhandled ' + sql);
    });
    const svc = new FeedbackService({
      transaction: async (fn: any) => fn({ query }),
    } as any);
    await expect(svc.notifications(provider)).resolves.toEqual({ items: [] });
  });

  it('emits success unlock notification when an appeal is accepted via reviewAppeal', async () => {
    const query = vi.fn(async (sql: string) => {
      if (sql.startsWith('SELECT id,role')) return [{ id: provider, role: 'USER' }];
      if (sql.includes("to_regclass('feedback.reports')")) {
        return [{ feedback_ready: true, connection_ready: false, moderation_ready: false }];
      }
      if (sql.includes('FROM feedback.reports')) {
        return [
          {
            id: 'rep-appeal-ok',
            sourceId: 'sess-req-2',
            reporterId: actor,
            subjectId: provider,
            status: 'CLOSED',
            createdAt: '2026-12-09T00:05:00.000Z',
            data: {
              target: 'SERVICE',
              serviceName: 'Sửa chữa chú Ba',
              statement: 'Khiếu nại',
              createdAt: '2026-12-09T00:05:00.000Z',
              history: [
                {
                  type: 'decide',
                  outcome: 'SUBSTANTIATED',
                  sanction: 'Đình chỉ hoạt động dịch vụ tạm thời',
                  at: '2026-12-09T00:10:00.000Z',
                  statement: 'Quyết định ban đầu',
                },
                {
                  type: 'reviewAppeal',
                  outcome: 'UNSUBSTANTIATED',
                  sanction: 'Gỡ đình chỉ và mở lại hoạt động dịch vụ',
                  at: '2026-12-09T00:20:00.000Z',
                  statement: 'Kháng cáo hợp lệ',
                },
              ],
            },
          },
        ];
      }
      throw Error('Unhandled ' + sql);
    });
    const svc = new FeedbackService({
      transaction: async (fn: any) => fn({ query }),
    } as any);
    const res = await svc.notifications(provider);
    const appealItem = res.items.find((x) => x.kind === 'REPORT_APPEAL_DECIDED');
    expect(appealItem).toMatchObject({
      kind: 'REPORT_APPEAL_DECIDED',
      tone: 'success',
      title: 'Kháng cáo được chấp thuận',
      outcome: 'UNSUBSTANTIATED',
      sanction: 'Gỡ đình chỉ và mở lại hoạt động dịch vụ',
    });
    expect(appealItem?.message).toContain(
      'Khôi phục: Gỡ đình chỉ và mở lại hoạt động dịch vụ',
    );
  });
});

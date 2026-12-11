import { describe, expect, it } from 'vitest';
import { connectionUpdate, pendingConnectionNotices, reportDecisionNotices, reportFiledNotices } from './connection-mobile-notices.js';
import type { Session } from './connection.domain.js';

const now = '2026-11-17T09:00:00.000Z';
const deadline = '2026-11-17T09:01:00.000Z';
const preorder: Session = {
  id: 'order', kind: 'PREORDER', customerId: 'customer', serviceId: 'service',
  providerId: 'provider', status: 'PENDING', version: 1, createdAt: now, updatedAt: now,
  expiresAt: deadline, details: {}, offers: [],
};

describe('mobile updates from local service connections', () => {
  it('rings for the shop, then routes acceptance and prepared status to the customer', () => {
    expect(pendingConnectionNotices(preorder)).toEqual([
      expect.objectContaining({id:'order', recipient:'provider', destination:'preorder', expiresAt:Date.parse(deadline)}),
    ]);
    const accepted = {...preorder, status:'ACCEPTED' as const};
    expect(pendingConnectionNotices(accepted)).toEqual([]);
    expect(connectionUpdate(preorder, accepted, 'accept', 'provider', now)).toEqual([
      expect.objectContaining({recipient:'customer', destination:'preorder', ring:false}),
    ]);
    expect(connectionUpdate(accepted, {...accepted,status:'READY'}, 'ready', 'provider', now)).toEqual([
      expect.objectContaining({recipient:'customer', destination:'preorder', notice:'Cửa hàng đã chuẩn bị xong món'}),
    ]);
  });

  it('routes a delivery offer only to the customer and sends chat without exposing its content', () => {
    const delivery: Session = {
      ...preorder, kind:'COLLECTION', providerId:null, serviceId:null, offers:[
        {id:'offer', serviceId:'other', providerId:'driver', terms:'Địa chỉ riêng', status:'PENDING'},
      ],
    };
    expect(pendingConnectionNotices(delivery)).toEqual([
      expect.objectContaining({id:'offer', recipient:'customer', destination:'delivery'}),
    ]);
    const matched = {...delivery, providerId:'driver', status:'ACCEPTED' as const};
    expect(connectionUpdate(matched, matched, 'message', 'customer', now)).toEqual([
      expect.objectContaining({recipient:'driver', destination:'delivery_chat', notice:'Có tin nhắn mới trong kết nối'}),
    ]);
  });

  it('routes moderation outcomes to both participants and skips non-decision actions', () => {
    const report = {reporterId:'customer',subjectId:'provider'};
    expect(reportDecisionNotices(report, 'order', 'feedback_connection', 'appeal', 'customer', now)).toEqual([]);
    expect(reportDecisionNotices(report, 'order', 'feedback_connection', 'reviewAppeal', 'admin', now))
      .toEqual([
        expect.objectContaining({recipient:'customer', destination:'feedback_connection'}),
        expect.objectContaining({recipient:'provider', destination:'feedback_connection'}),
      ]);
  });

  it('notifies the reported subject when a report is filed for SERVICE or ACCOUNT and skips self-report', () => {
    expect(
      reportFiledNotices(
        { reporterId: 'customer', subjectId: 'provider', target: 'SERVICE' },
        'req-1',
        'feedback_request',
        now,
      ),
    ).toEqual([
      expect.objectContaining({
        recipient: 'provider',
        requestId: 'req-1',
        destination: 'feedback_request',
        notice: 'Dịch vụ của bạn có báo cáo mới đang chờ xem xét',
      }),
    ]);

    expect(
      reportFiledNotices(
        { reporterId: 'provider', subjectId: 'customer', target: 'ACCOUNT' },
        'sess-1',
        'feedback_connection',
        now,
      ),
    ).toEqual([
      expect.objectContaining({
        recipient: 'customer',
        requestId: 'sess-1',
        destination: 'feedback_connection',
        notice: 'Tài khoản của bạn có báo cáo mới đang chờ xem xét',
      }),
    ]);

    expect(
      reportFiledNotices(
        { reporterId: 'same', subjectId: 'same', target: 'ACCOUNT' },
        'req-2',
        'feedback_request',
        now,
      ),
    ).toEqual([]);
  });
});

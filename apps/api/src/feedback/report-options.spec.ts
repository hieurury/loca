import { describe, expect, it } from 'vitest';
import { completedConnection, reportOptions, reportSelection } from './report-options.js';
import { reviewInput } from './feedback.domain.js';
import { reportAction, type Report } from '../connections/connection.domain.js';

describe('feedback after a completed connection', () => {
  it('requires actual receipt for a ready preorder', () => {
    const preorder = { kind: 'PREORDER', status: 'READY', details: {} };
    expect(completedConnection(preorder)).toBe(false);
    expect(completedConnection({ ...preorder, details: { receivedAt: '2026-11-13T10:00:00Z' } })).toBe(true);
  });

  it('offers category and role-specific reasons with Other', () => {
    expect(reportOptions('an-uong', true, 'SERVICE').map(x => x.code))
      .toEqual(expect.arrayContaining(['PRICE_MISMATCH', 'FOOD_NOT_PREPARED', 'LATE', 'OTHER']));
    expect(reportOptions('an-uong', false, 'ACCOUNT').map(x => x.code))
      .toContain('FOOD_NOT_COLLECTED');
    expect(reportOptions('di-chuyen', true, 'SERVICE').map(x => x.code))
      .toContain('TRAFFIC_VIOLATION');
    expect(reportOptions('van-tai', false, 'ACCOUNT').map(x => x.code))
      .toContain('DELIVERY_REFUSED');
    expect(() => reportSelection('an-uong', false, 'SERVICE', 'OTHER')).toThrow();
    expect(() => reportSelection('di-chuyen', true, 'SERVICE', 'FOOD_NOT_PREPARED')).toThrow();
  });

  it('accepts a star-only review', () => {
    expect(reviewInput({ sourceKind: 'REQUEST', sourceId: 'id', rating: 4 })).toMatchObject({ rating: 4, comment: '' });
  });

  it('requires a recorded measure for upheld reports and reserves appeal for the subject', () => {
    const current: Report = {
      id: 'r', sessionId: 's', reporterId: 'a', subjectId: 'b', target: 'SERVICE',
      reasonLabel: 'Khác', statement: 'Báo cáo hợp lệ', status: 'OPEN',
      version: 1, evidence: [], history: [], createdAt: '',
    };
    const admin = { actor: { id: 'admin', admin: true }, now: '' };
    const decision = { type: 'decide', expectedVersion: 1, statement: 'Đã xác minh', outcome: 'SUBSTANTIATED' };
    expect(() => reportAction(current, decision, admin)).toThrow(/biện pháp/);
    const decided = reportAction(current, { ...decision, sanction: 'Nhắc nhở' }, admin);
    expect(decided.history[0]?.sanction).toBe('Nhắc nhở');
    const appeal = { type: 'appeal', expectedVersion: 2, statement: 'Đề nghị xem xét lại' };
    expect(() => reportAction(decided, appeal, { actor: { id: 'a', admin: false }, now: '' })).toThrow();
    expect(reportAction(decided, appeal, { actor: { id: 'b', admin: false }, now: '' }).status).toBe('APPEALED');
  });
});

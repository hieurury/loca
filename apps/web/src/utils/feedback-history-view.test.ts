import { describe, expect, it } from 'vitest'
import {
  buildFeedbackReportView,
  type FeedbackHistoryReport,
} from './feedback-history-view'

describe('buildFeedbackReportView', () => {
  it('formats reporter view with real reporter name, content, and latest appeal review', () => {
    const report: FeedbackHistoryReport = {
      id: '78625826-37fc-4ca3-8c86-dcec140585b5',
      sourceKind: 'REQUEST',
      sourceStatus: 'COMPLETED',
      serviceName: 'Sửa chữa chú Ba',
      status: 'CLOSED',
      reporterId: 'customer-1',
      reporterName: 'Võ Minh Hiếu',
      subjectId: 'provider-1',
      subjectName: 'Chú Ba',
      target: 'SERVICE',
      reason: 'INAPPROPRIATE_BEHAVIOR',
      reasonLabel: 'Ứng xử không phù hợp',
      statement: 'Thái độ khi sửa chữa chưa phù hợp.',
      createdAt: '2026-12-08T17:02:25.000Z',
      evidence: ['media:00000000-0000-4000-8000-000000000001'],
      history: [
        {
          type: 'decide',
          outcome: 'SUBSTANTIATED',
          at: '2026-12-08T17:10:00.000Z',
          statement: 'Đúng các vấn đề đã báo cáo',
          sanction: 'Cảnh cáo dịch vụ',
        },
        {
          actorId: 'provider-1',
          type: 'appeal',
          at: '2026-12-08T17:15:00.000Z',
          statement: 'Tôi đã trao đổi lại với khách.',
        },
        {
          type: 'reviewAppeal',
          outcome: 'SUBSTANTIATED',
          at: '2026-12-08T17:20:00.000Z',
          statement: 'Giữ nguyên kết quả xác minh.',
          sanction: 'Đình chỉ tạm thời dịch vụ 3 ngày',
        },
      ],
    }

    const view = buildFeedbackReportView(report, {
      id: 'customer-1',
      fullName: 'Võ Minh Hiếu',
    })

    expect(view.shortCode).toBe('#78625826')
    expect(view.isReporter).toBe(true)
    expect(view.isSubject).toBe(false)
    expect(view.roleLabel).toBe('Bạn là người báo cáo')
    expect(view.targetLabel).toBe('Dịch vụ')
    expect(view.sourceLabel).toBe('Yêu cầu dịch vụ')
    expect(view.sourceStatusLabel).toBe('Đã hoàn tất')
    expect(view.statusBadge).toEqual({
      label: 'Đã có quyết định cuối cùng',
      tone: 'neutral',
    })
    expect(view.reporterInfo).toEqual({
      name: 'Võ Minh Hiếu',
      tag: 'Bạn',
      masked: false,
    })
    expect(view.subjectInfo).toEqual({
      name: 'Sửa chữa chú Ba',
      secondary: 'Chủ dịch vụ: Chú Ba',
      tag: 'Dịch vụ',
    })
    expect(view.reasonText).toBe('Ứng xử không phù hợp')
    expect(view.statementText).toBe('Thái độ khi sửa chữa chưa phù hợp.')
    expect(view.isContentMasked).toBe(false)
    expect(view.adminConfirmation).toEqual({
      isAppealReview: true,
      isAppealAccepted: false,
      heading: 'Kết quả xét kháng cáo từ Quản trị viên',
      outcomeCode: 'SUBSTANTIATED',
      outcomeLabel: 'Bác kháng cáo · Có căn cứ',
      outcomeTone: 'danger',
      measureKind: 'SANCTION',
      measureLabel: 'Hình thức xử lý / phạt',
      statement: 'Giữ nguyên kết quả xác minh.',
      sanction: 'Đình chỉ tạm thời dịch vụ 3 ngày',
      at: '2026-12-08T17:20:00.000Z',
    })
    expect(view.timeline).toHaveLength(3)
    expect(view.showTimeline).toBe(true)
    expect(view.canSubmitAction).toBe(false)
  })

  it('formats reported subject view with privacy masking, clear admin confirmation, and sanction', () => {
    const report: FeedbackHistoryReport = {
      id: 'aa11bb22-37fc-4ca3-8c86-dcec140585b5',
      sourceKind: 'REQUEST',
      serviceName: 'Sửa chữa chú Ba',
      status: 'DECIDED',
      version: 2,
      reporterId: 'customer-1',
      subjectId: 'provider-1',
      target: 'SERVICE',
      statement: '',
      evidence: [],
      createdAt: '2026-12-08T17:02:25.000Z',
      history: [
        {
          type: 'decide',
          outcome: 'SUBSTANTIATED',
          at: '2026-12-08T17:10:00.000Z',
          statement: 'Đúng các vấn đề đã báo cáo',
          sanction: 'Khóa tài khoản',
        },
      ],
    }

    const view = buildFeedbackReportView(report, {
      id: 'provider-1',
      fullName: 'Chú Ba',
    })

    expect(view.isReporter).toBe(false)
    expect(view.isSubject).toBe(true)
    expect(view.roleLabel).toBe('Bạn là bên bị báo cáo')
    expect(view.reporterInfo).toEqual({
      name: 'Tài khoản đối tác trong phiên',
      tag: 'Ẩn danh bảo mật',
      masked: true,
    })
    expect(view.subjectInfo).toEqual({
      name: 'Sửa chữa chú Ba',
      secondary: '',
      tag: 'Dịch vụ của bạn',
    })
    expect(view.isContentMasked).toBe(true)
    expect(view.adminConfirmation).toEqual({
      isAppealReview: false,
      isAppealAccepted: false,
      heading: 'Thông tin Quản trị viên đã xác nhận',
      outcomeCode: 'SUBSTANTIATED',
      outcomeLabel: 'Có căn cứ',
      outcomeTone: 'danger',
      measureKind: 'SANCTION',
      measureLabel: 'Hình thức xử lý / phạt',
      statement: 'Đúng các vấn đề đã báo cáo',
      sanction: 'Khóa tài khoản',
      at: '2026-12-08T17:10:00.000Z',
    })
    expect(view.showTimeline).toBe(false)
    expect(view.canRespond).toBe(true)
    expect(view.canSubmitAction).toBe(true)
  })

  it('handles OPEN report and minimal CONNECTION report safely', () => {
    const openConnReport: FeedbackHistoryReport = {
      id: 'cc33dd44-0000-4000-8000-000000000009',
      status: 'OPEN',
      version: 1,
      reporterId: 'customer-1',
      subjectId: 'provider-1',
      target: 'ACCOUNT',
      statement: '',
      createdAt: '2026-12-08T17:02:25.000Z',
      history: [],
    }

    const view = buildFeedbackReportView(openConnReport, {
      id: 'provider-1',
      fullName: 'Tài khoản B',
    })

    expect(view.title).toBe('Báo cáo phiên kết nối')
    expect(view.sourceLabel).toBe('Kết nối địa phương')
    expect(view.targetLabel).toBe('Tài khoản')
    expect(view.statusBadge).toEqual({
      label: 'Chờ Admin xem xét',
      tone: 'warning',
    })
    expect(view.subjectInfo).toEqual({
      name: 'Tài khoản B',
      secondary: '',
      tag: 'Tài khoản của bạn',
    })
    expect(view.adminConfirmation).toBeNull()
    expect(view.showTimeline).toBe(false)
    expect(view.canRespond).toBe(false)
    expect(view.canSubmitAction).toBe(false)
  })

  it('formats accepted appeal with RESTORE measure kind and success outcome badge', () => {
    const acceptedReport: FeedbackHistoryReport = {
      id: 'ee55ff66-0000-4000-8000-000000000010',
      sourceKind: 'REQUEST',
      serviceName: 'Sửa chữa chú Ba',
      status: 'CLOSED',
      reporterId: 'customer-1',
      subjectId: 'provider-1',
      target: 'ACCOUNT',
      statement: '',
      createdAt: '2026-12-08T17:02:25.000Z',
      history: [
        {
          type: 'decide',
          outcome: 'SUBSTANTIATED',
          at: '2026-12-08T17:05:00.000Z',
          statement: 'Quyết định ban đầu.',
          sanction: 'Tạm khóa tài khoản',
        },
        {
          actorId: 'provider-1',
          type: 'appeal',
          at: '2026-12-08T17:09:00.000Z',
          statement: 'Gửi thêm chứng từ kháng cáo.',
        },
        {
          type: 'reviewAppeal',
          outcome: 'UNSUBSTANTIATED',
          at: '2026-12-08T17:15:00.000Z',
          statement: 'Đã xác minh lại, không có vi phạm.',
          sanction: 'Mở khóa tài khoản',
        },
      ],
    }

    const view = buildFeedbackReportView(acceptedReport, {
      id: 'provider-1',
      fullName: 'Chú Ba',
    })

    expect(view.adminConfirmation).toEqual({
      isAppealReview: true,
      isAppealAccepted: true,
      heading: 'Kết quả xét kháng cáo từ Quản trị viên',
      outcomeCode: 'UNSUBSTANTIATED',
      outcomeLabel: 'Chấp thuận kháng cáo · Không có căn cứ',
      outcomeTone: 'success',
      measureKind: 'RESTORE',
      measureLabel: 'Hình thức mở khóa / khôi phục',
      statement: 'Đã xác minh lại, không có vi phạm.',
      sanction: 'Mở khóa tài khoản',
      at: '2026-12-08T17:15:00.000Z',
    })
    expect(view.timeline[2]).toMatchObject({
      isRestore: true,
      measurePrefix: 'Khôi phục / mở khóa',
      outcomeLabel: 'Chấp thuận kháng cáo · Không có căn cứ',
      outcomeTone: 'success',
      sanction: 'Mở khóa tài khoản',
    })
  })
})

import {
  feedbackEvents,
  feedbackOutcomes,
  feedbackReasons,
  feedbackStatus,
} from './feedback'

export type FeedbackHistoryEntry = {
  actorId?: string
  type: string
  outcome?: string
  at: string
  statement: string
  sanction?: string
}

export type FeedbackHistoryReport = {
  id: string
  sessionId?: string
  sourceId?: string
  sourceKind?: string
  sourceStatus?: string
  serviceName?: string
  status: string
  version?: number
  reporterId: string
  reporterName?: string
  subjectId: string
  subjectName?: string
  target?: string
  reason?: string
  reasonLabel?: string
  statement: string
  createdAt: string
  evidence?: string[]
  history?: FeedbackHistoryEntry[]
}

export type FeedbackTone = 'danger' | 'warning' | 'success' | 'info' | 'neutral'

export type FeedbackPartyInfo = {
  name: string
  secondary?: string
  tag: string
  masked?: boolean
}

export type FeedbackAdminConfirmation = {
  isAppealReview: boolean
  isAppealAccepted: boolean
  heading: string
  outcomeCode: string
  outcomeLabel: string
  outcomeTone: FeedbackTone
  measureKind: 'RESTORE' | 'SANCTION'
  measureLabel: string
  statement: string
  sanction: string
  at: string
}

export type FeedbackTimelineItem = {
  key: string
  type: string
  title: string
  actorLabel: string
  isAdmin: boolean
  isRestore: boolean
  measurePrefix: string
  outcomeLabel: string
  outcomeTone?: FeedbackTone
  statement: string
  sanction: string
  at: string
}

export type FeedbackReportView = {
  shortCode: string
  isReporter: boolean
  isSubject: boolean
  roleLabel: string
  targetKind: 'SERVICE' | 'ACCOUNT' | 'GENERAL'
  targetLabel: string
  sourceLabel: string
  sourceStatusLabel: string
  statusBadge: {
    label: string
    tone: FeedbackTone
  }
  title: string
  reasonText: string
  reporterInfo: FeedbackPartyInfo
  subjectInfo: FeedbackPartyInfo
  statementText: string
  isContentMasked: boolean
  adminConfirmation: FeedbackAdminConfirmation | null
  timeline: FeedbackTimelineItem[]
  showTimeline: boolean
  canRespond: boolean
  canSubmitAction: boolean
}

function resolveOutcomeTone(outcome?: string): FeedbackTone {
  if (outcome === 'SUBSTANTIATED') return 'danger'
  if (outcome === 'UNSUBSTANTIATED') return 'success'
  return 'warning'
}

function resolveStatusBadge(status: string): { label: string; tone: FeedbackTone } {
  if (status === 'OPEN') return { label: 'Chờ Admin xem xét', tone: 'warning' }
  if (status === 'APPEALED') return { label: 'Đang xét kháng cáo', tone: 'warning' }
  if (status === 'CLOSED') return { label: 'Đã có quyết định cuối cùng', tone: 'neutral' }
  return { label: 'Admin đã ra quyết định', tone: 'info' }
}

function resolveTimelineTitle(type: string): string {
  if (type === 'decide') return 'Quyết định ban đầu'
  if (type === 'reviewAppeal') return 'Kết quả xét kháng cáo'
  if (type === 'respond') return 'Giải trình'
  if (type === 'appeal') return 'Kháng cáo'
  return feedbackEvents[type] || 'Cập nhật xử lý'
}

/**
 * Chuẩn hóa dữ liệu hiển thị cho từng hồ sơ trong hộp thoại Theo dõi báo cáo.
 */
export function buildFeedbackReportView(
  report: FeedbackHistoryReport,
  viewer?: { id?: string | null; fullName?: string | null } | null,
): FeedbackReportView {
  const viewerId = viewer?.id || ''
  const isReporter = !!viewerId && report.reporterId === viewerId
  const isSubject = !!viewerId && report.subjectId === viewerId

  const roleLabel = isReporter
    ? 'Bạn là người báo cáo'
    : isSubject
      ? 'Bạn là bên bị báo cáo'
      : 'Người tham gia phiên'

  const targetKind: 'SERVICE' | 'ACCOUNT' | 'GENERAL' =
    report.target === 'SERVICE'
      ? 'SERVICE'
      : report.target === 'ACCOUNT'
        ? 'ACCOUNT'
        : 'GENERAL'

  const targetLabel =
    targetKind === 'SERVICE'
      ? 'Dịch vụ'
      : targetKind === 'ACCOUNT'
        ? 'Tài khoản'
        : 'Phiên kết nối'

  const sourceLabel =
    report.sourceKind === 'REQUEST' ? 'Yêu cầu dịch vụ' : 'Kết nối địa phương'

  const sourceStatusLabel = report.sourceStatus
    ? feedbackStatus[report.sourceStatus] ?? report.sourceStatus
    : ''

  const serviceName = report.serviceName?.trim() || ''
  const subjectName = report.subjectName?.trim() || ''
  const reasonText =
    report.reasonLabel?.trim() ||
    (report.reason ? feedbackReasons[report.reason] ?? report.reason : '')

  const title = serviceName || reasonText || 'Báo cáo phiên kết nối'

  const reporterInfo: FeedbackPartyInfo = isReporter
    ? {
        name:
          report.reporterName?.trim() ||
          viewer?.fullName?.trim() ||
          'Tài khoản của bạn',
        tag: 'Bạn',
        masked: false,
      }
    : {
        name: 'Tài khoản đối tác trong phiên',
        tag: 'Ẩn danh bảo mật',
        masked: true,
      }

  let subjectInfo: FeedbackPartyInfo
  if (targetKind === 'SERVICE') {
    subjectInfo = {
      name: serviceName || 'Dịch vụ trong phiên',
      secondary: subjectName ? `Chủ dịch vụ: ${subjectName}` : '',
      tag: isSubject ? 'Dịch vụ của bạn' : 'Dịch vụ',
    }
  } else if (targetKind === 'ACCOUNT') {
    subjectInfo = {
      name:
        subjectName ||
        (isSubject
          ? viewer?.fullName?.trim() || 'Tài khoản của bạn'
          : 'Tài khoản đối tác'),
      secondary: serviceName ? `Liên quan: ${serviceName}` : '',
      tag: isSubject ? 'Tài khoản của bạn' : 'Tài khoản',
    }
  } else {
    subjectInfo = {
      name: serviceName || subjectName || 'Bên liên quan trong phiên',
      secondary: serviceName && subjectName ? subjectName : '',
      tag: isSubject ? 'Bạn' : '',
    }
  }

  const statementText = report.statement?.trim() || ''
  const isContentMasked =
    !isReporter &&
    !statementText &&
    !reasonText &&
    !(report.evidence && report.evidence.length > 0)

  const history = Array.isArray(report.history) ? report.history : []
  const reversed = [...history].reverse()
  const appealDecision = reversed.find((entry) => entry.type === 'reviewAppeal')
  const initialDecision = reversed.find((entry) => entry.type === 'decide')
  const latestDecision = appealDecision || initialDecision

  const latestOutcomeCode = latestDecision?.outcome ?? ''
  const isAppealReview = latestDecision?.type === 'reviewAppeal'
  const isAppealAccepted =
    isAppealReview &&
    (latestOutcomeCode === 'UNSUBSTANTIATED' ||
      latestOutcomeCode === 'INSUFFICIENT_EVIDENCE')

  function resolveDecisionOutcomeDisplay(
    type: string,
    outcome?: string,
  ): { label: string; tone?: FeedbackTone } {
    if (!outcome) return { label: '' }
    const base = feedbackOutcomes[outcome] ?? outcome
    if (type === 'reviewAppeal') {
      if (outcome === 'SUBSTANTIATED') {
        return { label: `Bác kháng cáo · ${base}`, tone: 'danger' }
      }
      if (
        outcome === 'UNSUBSTANTIATED' ||
        outcome === 'INSUFFICIENT_EVIDENCE'
      ) {
        return { label: `Chấp thuận kháng cáo · ${base}`, tone: 'success' }
      }
    }
    return { label: base, tone: resolveOutcomeTone(outcome) }
  }

  const latestOutcomeDisplay = latestDecision
    ? resolveDecisionOutcomeDisplay(
        latestDecision.type,
        latestDecision.outcome,
      )
    : { label: '', tone: 'warning' as FeedbackTone }

  const adminConfirmation: FeedbackAdminConfirmation | null = latestDecision
    ? {
        isAppealReview,
        isAppealAccepted,
        heading: isAppealReview
          ? 'Kết quả xét kháng cáo từ Quản trị viên'
          : 'Thông tin Quản trị viên đã xác nhận',
        outcomeCode: latestOutcomeCode,
        outcomeLabel: latestOutcomeDisplay.label || 'Đã xem xét',
        outcomeTone: latestOutcomeDisplay.tone ?? 'warning',
        measureKind: isAppealAccepted ? 'RESTORE' : 'SANCTION',
        measureLabel: isAppealAccepted
          ? 'Hình thức mở khóa / khôi phục'
          : 'Hình thức xử lý / phạt',
        statement: latestDecision.statement?.trim() || '',
        sanction: latestDecision.sanction?.trim() || '',
        at: latestDecision.at,
      }
    : null

  const timeline: FeedbackTimelineItem[] = history.map((entry, index) => {
    const isAdmin = entry.type === 'decide' || entry.type === 'reviewAppeal'
    const isRestore =
      entry.type === 'reviewAppeal' &&
      (entry.outcome === 'UNSUBSTANTIATED' ||
        entry.outcome === 'INSUFFICIENT_EVIDENCE')
    const outcomeDisplay = resolveDecisionOutcomeDisplay(
      entry.type,
      entry.outcome,
    )
    return {
      key: `${entry.type}-${entry.at}-${index}`,
      type: entry.type,
      title: resolveTimelineTitle(entry.type),
      actorLabel: isAdmin
        ? 'Quản trị viên'
        : (viewerId && entry.actorId === viewerId) || isSubject
          ? 'Bạn (Bên bị báo cáo)'
          : 'Bên liên quan',
      isAdmin,
      isRestore,
      measurePrefix: isRestore ? 'Khôi phục / mở khóa' : 'Hình thức xử lý',
      outcomeLabel: outcomeDisplay.label,
      outcomeTone: outcomeDisplay.tone,
      statement: entry.statement?.trim() || '',
      sanction: entry.sanction?.trim() || '',
      at: entry.at,
    }
  })

  const showTimeline =
    timeline.length > 1 || (timeline.length === 1 && !timeline[0].isAdmin)

  const decidedEntry = history.find((entry) => entry.type === 'decide')
  const canRespond =
    !!decidedEntry &&
    !history.some(
      (entry) => entry.type === 'respond' && entry.at >= decidedEntry.at,
    )

  const canSubmitAction = report.status === 'DECIDED' && isSubject

  return {
    shortCode: `#${(report.id || '').slice(0, 8).toUpperCase()}`,
    isReporter,
    isSubject,
    roleLabel,
    targetKind,
    targetLabel,
    sourceLabel,
    sourceStatusLabel,
    statusBadge: resolveStatusBadge(report.status),
    title,
    reasonText,
    reporterInfo,
    subjectInfo,
    statementText,
    isContentMasked,
    adminConfirmation,
    timeline,
    showTimeline,
    canRespond,
    canSubmitAction,
  }
}

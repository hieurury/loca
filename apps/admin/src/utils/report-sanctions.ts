export type ReportSanctionTarget = 'SERVICE' | 'ACCOUNT'
export type ReportResolutionMode =
  | 'SANCTION'
  | 'APPEAL_UPHOLD'
  | 'APPEAL_RESTORE'

export const OTHER_SANCTION_CODE = 'OTHER'

export interface ReportSanctionOption {
  code: string
  label: string
  description: string
}

export interface ResolveReportTargetInput {
  target?: string | null
  serviceId?: string | null
  serviceName?: string | null
  subjectId?: string | null
  sessionCustomerId?: string | null
  sessionProviderId?: string | null
  sessionServiceId?: string | null
}

export function resolveReportTarget(
  input: ResolveReportTargetInput | null | undefined,
): ReportSanctionTarget {
  const normalizedTarget = input?.target?.trim().toUpperCase()
  if (normalizedTarget === 'SERVICE') return 'SERVICE'
  if (normalizedTarget === 'ACCOUNT') return 'ACCOUNT'

  if (
    input?.subjectId &&
    input?.sessionCustomerId &&
    input.subjectId === input.sessionCustomerId
  ) {
    return 'ACCOUNT'
  }
  if (
    input?.subjectId &&
    input?.sessionProviderId &&
    input.subjectId === input.sessionProviderId &&
    (input.sessionServiceId || input.serviceId)
  ) {
    return 'SERVICE'
  }
  if (input?.serviceId || input?.sessionServiceId) {
    return 'SERVICE'
  }
  return 'ACCOUNT'
}

export function targetDisplayLabel(target: ReportSanctionTarget): string {
  return target === 'SERVICE' ? 'Dịch vụ' : 'Tài khoản'
}

const SERVICE_SANCTION_OPTIONS: readonly ReportSanctionOption[] = [
  {
    code: 'SERVICE_REMIND',
    label: 'Nhắc nhở dịch vụ và yêu cầu chấn chỉnh',
    description:
      'Ghi nhận nhắc nhở chủ cơ sở cải thiện quy trình và thái độ phục vụ.',
  },
  {
    code: 'SERVICE_WARN',
    label: 'Cảnh cáo dịch vụ và theo dõi vi phạm',
    description:
      'Ghi nhận cảnh cáo đối với dịch vụ và theo dõi trường hợp tái phạm.',
  },
  {
    code: 'SERVICE_REQUIRE_UPDATE',
    label: 'Yêu cầu dịch vụ cập nhật / chỉnh sửa thông tin',
    description:
      'Yêu cầu đính chính giá niêm yết, vị trí hoặc mô tả hoạt động của dịch vụ.',
  },
  {
    code: 'SERVICE_PAUSE_REQUESTS',
    label: 'Tạm ngưng tiếp nhận yêu cầu / tạm ẩn dịch vụ',
    description:
      'Đề nghị tạm dừng nhận yêu cầu mới hoặc tạm ẩn dịch vụ cho đến khi khắc phục.',
  },
  {
    code: 'SERVICE_SUSPEND_TEMP',
    label: 'Đình chỉ hoạt động dịch vụ tạm thời',
    description:
      'Đình chỉ hoạt động dịch vụ có thời hạn theo mức độ vi phạm.',
  },
  {
    code: 'SERVICE_SUSPEND_PERM',
    label: 'Đình chỉ hoạt động dịch vụ vĩnh viễn',
    description:
      'Chấm dứt hoạt động của dịch vụ trên hệ thống đối với vi phạm nghiêm trọng.',
  },
  {
    code: OTHER_SANCTION_CODE,
    label: 'Biện pháp khác (tự nhập)',
    description: 'Nhập biện pháp xử lý cụ thể dành cho dịch vụ bị báo cáo.',
  },
]

const ACCOUNT_SANCTION_OPTIONS: readonly ReportSanctionOption[] = [
  {
    code: 'ACCOUNT_REMIND',
    label: 'Nhắc nhở tài khoản tuân thủ quy định',
    description:
      'Nhắc nhở người dùng tuân thủ quy tắc ứng xử và cam kết kết nối.',
  },
  {
    code: 'ACCOUNT_WARN',
    label: 'Cảnh cáo tài khoản và ghi nhận vi phạm',
    description:
      'Cảnh cáo tài khoản và lưu lịch sử để xem xét khi tái phạm.',
  },
  {
    code: 'ACCOUNT_RESTRICT_CONNECTIONS',
    label: 'Hạn chế quyền tạo yêu cầu / kết nối tạm thời',
    description:
      'Hạn chế tài khoản gửi yêu cầu hoặc tạo kết nối mới trong thời gian xác định.',
  },
  {
    code: 'ACCOUNT_LOCK_TEMP',
    label: 'Tạm khóa tài khoản',
    description: 'Khóa tài khoản tạm thời theo mức độ vi phạm.',
  },
  {
    code: 'ACCOUNT_LOCK_PERM',
    label: 'Khóa tài khoản vĩnh viễn',
    description:
      'Khóa tài khoản vĩnh viễn đối với vi phạm nghiêm trọng hoặc tái phạm nhiều lần.',
  },
  {
    code: OTHER_SANCTION_CODE,
    label: 'Biện pháp khác (tự nhập)',
    description: 'Nhập biện pháp xử lý cụ thể dành cho tài khoản bị báo cáo.',
  },
]

const SERVICE_APPEAL_RESTORE_OPTIONS: readonly ReportSanctionOption[] = [
  {
    code: 'SERVICE_UNSUSPEND',
    label: 'Gỡ đình chỉ và mở lại hoạt động dịch vụ',
    description:
      'Khôi phục trạng thái hoạt động bình thường cho dịch vụ sau khi chấp thuận kháng cáo.',
  },
  {
    code: 'SERVICE_RESTORE_REQUESTS',
    label: 'Mở lại quyền tiếp nhận yêu cầu / hiển thị dịch vụ',
    description:
      'Cho phép dịch vụ hiển thị trở lại và tiếp nhận yêu cầu mới.',
  },
  {
    code: 'SERVICE_CLEAR_WARNING',
    label: 'Hủy cảnh cáo / xóa nhắc nhở đối với dịch vụ',
    description:
      'Thu hồi ghi nhận cảnh cáo hoặc nhắc nhở từ quyết định ban đầu.',
  },
  {
    code: 'SERVICE_NO_SANCTION',
    label: 'Khôi phục trạng thái bình thường của dịch vụ (không áp dụng chế tài)',
    description:
      'Xác nhận dịch vụ không vi phạm và không áp dụng chế tài.',
  },
  {
    code: OTHER_SANCTION_CODE,
    label: 'Biện pháp khôi phục khác (tự nhập)',
    description: 'Nhập hình thức mở khóa hoặc khôi phục cụ thể cho dịch vụ.',
  },
]

const ACCOUNT_APPEAL_RESTORE_OPTIONS: readonly ReportSanctionOption[] = [
  {
    code: 'ACCOUNT_UNLOCK',
    label: 'Mở khóa tài khoản',
    description:
      'Mở khóa và khôi phục quyền đăng nhập, sử dụng hệ thống cho tài khoản.',
  },
  {
    code: 'ACCOUNT_RESTORE_CONNECTIONS',
    label: 'Gỡ hạn chế quyền tạo yêu cầu / kết nối của tài khoản',
    description:
      'Khôi phục đầy đủ quyền tạo yêu cầu và kết nối cho tài khoản.',
  },
  {
    code: 'ACCOUNT_CLEAR_WARNING',
    label: 'Hủy cảnh cáo / xóa nhắc nhở đối với tài khoản',
    description:
      'Thu hồi ghi nhận cảnh cáo hoặc vi phạm từ quyết định trước đó.',
  },
  {
    code: 'ACCOUNT_NO_SANCTION',
    label: 'Khôi phục trạng thái bình thường của tài khoản (không áp dụng chế tài)',
    description:
      'Xác nhận tài khoản không vi phạm và không áp dụng chế tài.',
  },
  {
    code: OTHER_SANCTION_CODE,
    label: 'Biện pháp khôi phục khác (tự nhập)',
    description: 'Nhập hình thức mở khóa hoặc khôi phục cụ thể cho tài khoản.',
  },
]

const SERVICE_APPEAL_KEEP_OPTION: ReportSanctionOption = {
  code: 'SERVICE_KEEP_INITIAL',
  label: 'Giữ nguyên biện pháp xử lý ban đầu đối với dịch vụ',
  description:
    'Giữ nguyên quyết định và chế tài đã ban hành trước khi kháng cáo đối với dịch vụ.',
}

const ACCOUNT_APPEAL_KEEP_OPTION: ReportSanctionOption = {
  code: 'ACCOUNT_KEEP_INITIAL',
  label: 'Giữ nguyên biện pháp xử lý ban đầu đối với tài khoản',
  description:
    'Giữ nguyên quyết định và chế tài đã ban hành trước khi kháng cáo đối với tài khoản.',
}

export function reportSanctionOptions(
  target: ReportSanctionTarget,
  mode: ReportResolutionMode = 'SANCTION',
): ReportSanctionOption[] {
  if (mode === 'APPEAL_RESTORE') {
    return target === 'SERVICE'
      ? [...SERVICE_APPEAL_RESTORE_OPTIONS]
      : [...ACCOUNT_APPEAL_RESTORE_OPTIONS]
  }
  if (mode === 'APPEAL_UPHOLD') {
    return target === 'SERVICE'
      ? [SERVICE_APPEAL_KEEP_OPTION, ...SERVICE_SANCTION_OPTIONS]
      : [ACCOUNT_APPEAL_KEEP_OPTION, ...ACCOUNT_SANCTION_OPTIONS]
  }
  return target === 'SERVICE'
    ? [...SERVICE_SANCTION_OPTIONS]
    : [...ACCOUNT_SANCTION_OPTIONS]
}

export function composeReportSanction(input: {
  target: ReportSanctionTarget
  mode?: ReportResolutionMode
  presetCode: string
  detailNote?: string
  customText?: string
}): string {
  if (!input.presetCode) return ''
  if (input.presetCode === OTHER_SANCTION_CODE) {
    return (input.customText ?? '').trim()
  }
  const matched = reportSanctionOptions(
    input.target,
    input.mode ?? 'SANCTION',
  ).find((option) => option.code === input.presetCode)
  if (!matched) return ''
  const note = (input.detailNote ?? '').trim()
  return note ? `${matched.label} — ${note}` : matched.label
}

export function outcomeOptionLabels(
  isAppeal: boolean,
): Record<'SUBSTANTIATED' | 'UNSUBSTANTIATED' | 'INSUFFICIENT_EVIDENCE', string> {
  if (isAppeal) {
    return {
      SUBSTANTIATED: 'Bác kháng cáo — Báo cáo có căn cứ',
      UNSUBSTANTIATED: 'Chấp thuận kháng cáo — Không có căn cứ',
      INSUFFICIENT_EVIDENCE: 'Chấp thuận kháng cáo — Chưa đủ căn cứ',
    }
  }
  return {
    SUBSTANTIATED: 'Có căn cứ',
    UNSUBSTANTIATED: 'Không có căn cứ',
    INSUFFICIENT_EVIDENCE: 'Chưa đủ căn cứ',
  }
}

export function resolveResolutionMode(
  isAppeal: boolean,
  outcome: string,
): ReportResolutionMode | null {
  if (isAppeal) {
    return outcome === 'SUBSTANTIATED' ? 'APPEAL_UPHOLD' : 'APPEAL_RESTORE'
  }
  return outcome === 'SUBSTANTIATED' ? 'SANCTION' : null
}

export function isAppealAcceptedEntry(
  entry?: { type?: string; outcome?: string } | null,
): boolean {
  return (
    entry?.type === 'reviewAppeal' &&
    (entry.outcome === 'UNSUBSTANTIATED' ||
      entry.outcome === 'INSUFFICIENT_EVIDENCE')
  )
}

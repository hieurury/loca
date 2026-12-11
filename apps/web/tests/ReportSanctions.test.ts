import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRenderer, h, nextTick, ref } from 'vue'
import {
  OTHER_SANCTION_CODE,
  composeReportSanction,
  isAppealAcceptedEntry,
  outcomeOptionLabels,
  reportSanctionOptions,
  resolveReportTarget,
  resolveResolutionMode,
  type ReportResolutionMode,
  type ReportSanctionTarget,
} from '../../admin/src/utils/report-sanctions'
import ReportSanctionSelector from '../../admin/src/ui/components/ReportSanctionSelector.vue'

type Host = {
  type: string
  text: string
  props: Record<string, any>
  style: Record<string, any>
  children: Host[]
  parent?: Host
  value?: unknown
  [key: string]: any
}

function node(type: string, text = ''): Host {
  return {
    type,
    text,
    props: {},
    style: {},
    children: [],
    tagName: type.toUpperCase(),
    addEventListener() {},
    removeEventListener() {},
    getRootNode: () => ({ activeElement: null }),
    get options() {
      return this.children.filter((n: Host) => n.type === 'option')
    },
  }
}

const renderer = createRenderer<Host, Host>({
  createElement: (type) => node(type),
  createText: (value) => node('text', value),
  createComment: (value) => node('comment', value),
  setText: (host, value) => {
    host.text = value
  },
  setElementText: (host, value) => {
    host.text = value
    host.children = []
  },
  patchProp: (host, key, _old, value) => {
    host.props[key] = value
  },
  insert: (child, parent, anchor) => {
    if (child.parent) {
      child.parent.children.splice(child.parent.children.indexOf(child), 1)
    }
    child.parent = parent
    const index = anchor ? parent.children.indexOf(anchor) : -1
    if (index < 0) parent.children.push(child)
    else parent.children.splice(index, 0, child)
  },
  remove: (host) => {
    if (host.parent) {
      host.parent.children.splice(host.parent.children.indexOf(host), 1)
    }
  },
  parentNode: (host) => host.parent ?? null,
  nextSibling: (host) =>
    host.parent?.children[host.parent.children.indexOf(host) + 1] ?? null,
})

const all = (host: Host): Host[] => [host, ...host.children.flatMap(all)]
const text = (host: Host): string =>
  host.type === 'comment' ? '' : host.text + host.children.map(text).join('')
const flush = async () => {
  for (let i = 0; i < 8; i++) await nextTick()
}

const apps: Array<{ unmount(): void }> = []

beforeEach(() => {
  vi.stubGlobal('Document', class {})
  vi.stubGlobal('ShadowRoot', class {})
})

afterEach(() => {
  apps.splice(0).forEach((app) => app.unmount())
  vi.unstubAllGlobals()
})

describe('report-sanctions helper logic', () => {
  it('resolves explicit targets and falls back cleanly for legacy reports', () => {
    expect(resolveReportTarget({ target: 'SERVICE', serviceId: null })).toBe(
      'SERVICE',
    )
    expect(resolveReportTarget({ target: 'ACCOUNT', serviceId: 'svc-1' })).toBe(
      'ACCOUNT',
    )
    expect(
      resolveReportTarget({
        subjectId: 'cust-1',
        sessionCustomerId: 'cust-1',
        sessionProviderId: 'prov-1',
        sessionServiceId: 'svc-1',
      }),
    ).toBe('ACCOUNT')
    expect(
      resolveReportTarget({
        subjectId: 'prov-1',
        sessionCustomerId: 'cust-1',
        sessionProviderId: 'prov-1',
        sessionServiceId: 'svc-1',
      }),
    ).toBe('SERVICE')
    expect(resolveReportTarget({ serviceId: 'svc-1' })).toBe('SERVICE')
    expect(resolveReportTarget({})).toBe('ACCOUNT')
  })

  it('offers exclusively service-related measures for SERVICE target without account locking', () => {
    const opts = reportSanctionOptions('SERVICE')
    expect(opts.length).toBeGreaterThanOrEqual(5)
    expect(opts.some((o) => o.code === 'SERVICE_SUSPEND_TEMP')).toBe(true)
    expect(opts.some((o) => o.code === OTHER_SANCTION_CODE)).toBe(true)
    for (const opt of opts) {
      const combined = `${opt.label} ${opt.description}`.toLowerCase()
      expect(combined).not.toContain('khóa tài khoản')
      expect(combined).not.toContain('tài khoản')
    }
  })

  it('offers exclusively account-related measures for ACCOUNT target without service suspension', () => {
    const opts = reportSanctionOptions('ACCOUNT')
    expect(opts.length).toBeGreaterThanOrEqual(5)
    expect(opts.some((o) => o.code === 'ACCOUNT_LOCK_TEMP')).toBe(true)
    expect(opts.some((o) => o.code === OTHER_SANCTION_CODE)).toBe(true)
    for (const opt of opts) {
      const combined = `${opt.label} ${opt.description}`.toLowerCase()
      expect(combined).not.toContain('đình chỉ hoạt động dịch vụ')
      expect(combined).not.toContain('dịch vụ')
    }
  })

  it('composes preset-only, preset with note, custom OTHER text, and rejects mismatched preset/target', () => {
    expect(
      composeReportSanction({
        target: 'SERVICE',
        presetCode: 'SERVICE_WARN',
      }),
    ).toBe('Cảnh cáo dịch vụ và theo dõi vi phạm')

    expect(
      composeReportSanction({
        target: 'ACCOUNT',
        presetCode: 'ACCOUNT_LOCK_TEMP',
        detailNote: ' 7 ngày ',
      }),
    ).toBe('Tạm khóa tài khoản — 7 ngày')

    expect(
      composeReportSanction({
        target: 'SERVICE',
        presetCode: OTHER_SANCTION_CODE,
        customText: '  Tạm ẩn bảng giá 3 ngày  ',
      }),
    ).toBe('Tạm ẩn bảng giá 3 ngày')

    expect(
      composeReportSanction({
        target: 'SERVICE',
        presetCode: 'ACCOUNT_LOCK_PERM',
      }),
    ).toBe('')
  })

  it('provides target-strict APPEAL_RESTORE and APPEAL_UPHOLD options and mode helpers', () => {
    const serviceRestore = reportSanctionOptions('SERVICE', 'APPEAL_RESTORE')
    expect(serviceRestore.some((o) => o.code === 'SERVICE_UNSUSPEND')).toBe(true)
    for (const opt of serviceRestore) {
      expect(`${opt.label} ${opt.description}`.toLowerCase()).not.toContain(
        'tài khoản',
      )
    }

    const accountRestore = reportSanctionOptions('ACCOUNT', 'APPEAL_RESTORE')
    expect(accountRestore.some((o) => o.code === 'ACCOUNT_UNLOCK')).toBe(true)
    for (const opt of accountRestore) {
      expect(`${opt.label} ${opt.description}`.toLowerCase()).not.toContain(
        'dịch vụ',
      )
    }

    const serviceUphold = reportSanctionOptions('SERVICE', 'APPEAL_UPHOLD')
    expect(serviceUphold[0]?.code).toBe('SERVICE_KEEP_INITIAL')
    const accountUphold = reportSanctionOptions('ACCOUNT', 'APPEAL_UPHOLD')
    expect(accountUphold[0]?.code).toBe('ACCOUNT_KEEP_INITIAL')

    expect(
      composeReportSanction({
        target: 'ACCOUNT',
        mode: 'APPEAL_RESTORE',
        presetCode: 'ACCOUNT_UNLOCK',
        detailNote: 'Kháng cáo hợp lệ',
      }),
    ).toBe('Mở khóa tài khoản — Kháng cáo hợp lệ')

    expect(outcomeOptionLabels(false).SUBSTANTIATED).toBe('Có căn cứ')
    expect(outcomeOptionLabels(true).UNSUBSTANTIATED).toBe(
      'Chấp thuận kháng cáo — Không có căn cứ',
    )
    expect(resolveResolutionMode(false, 'SUBSTANTIATED')).toBe('SANCTION')
    expect(resolveResolutionMode(false, 'UNSUBSTANTIATED')).toBeNull()
    expect(resolveResolutionMode(true, 'SUBSTANTIATED')).toBe('APPEAL_UPHOLD')
    expect(resolveResolutionMode(true, 'UNSUBSTANTIATED')).toBe(
      'APPEAL_RESTORE',
    )
    expect(
      isAppealAcceptedEntry({ type: 'reviewAppeal', outcome: 'UNSUBSTANTIATED' }),
    ).toBe(true)
    expect(
      isAppealAcceptedEntry({ type: 'reviewAppeal', outcome: 'SUBSTANTIATED' }),
    ).toBe(false)
    expect(
      isAppealAcceptedEntry({ type: 'decide', outcome: 'UNSUBSTANTIATED' }),
    ).toBe(false)
  })
})

describe('ReportSanctionSelector.vue', () => {
  it('renders target-specific options, handles OTHER validation, and resets on target or resetKey/modelValue changes', async () => {
    const root = node('root')
    const modelValue = ref('')
    const target = ref<ReportSanctionTarget>('SERVICE')
    const resetKey = ref('report-1')
    const incompleteEvents: boolean[] = []

    const app = renderer.createApp({
      setup: () => () =>
        h(ReportSanctionSelector, {
          modelValue: modelValue.value,
          target: target.value,
          targetName: 'Sửa chữa chú Ba',
          required: true,
          resetKey: resetKey.value,
          'onUpdate:modelValue': (val: string) => {
            modelValue.value = val
          },
          onIncompleteChange: (incomplete: boolean) => {
            incompleteEvents.push(incomplete)
          },
        }),
    })
    app.mount(root)
    apps.push(app)
    await flush()

    const selectEl = () => all(root).find((n) => n.type === 'select')!
    const optionTexts = () => selectEl().options.map((o) => text(o).trim())

    expect(optionTexts()).toContain('Đình chỉ hoạt động dịch vụ tạm thời')
    expect(optionTexts()).not.toContain('Tạm khóa tài khoản')

    // Select preset + supplementary detail note
    selectEl().props['onUpdate:modelValue']('SERVICE_SUSPEND_TEMP')
    await flush()
    expect(modelValue.value).toBe('Đình chỉ hoạt động dịch vụ tạm thời')
    expect(incompleteEvents.at(-1)).toBe(false)

    const noteInput = all(root).find((n) => n.type === 'input')!
    noteInput.props['onUpdate:modelValue']('Đình chỉ 7 ngày')
    await flush()
    expect(modelValue.value).toBe(
      'Đình chỉ hoạt động dịch vụ tạm thời — Đình chỉ 7 ngày',
    )

    // Switching target to ACCOUNT resets previous selection & swaps option list
    target.value = 'ACCOUNT'
    await flush()
    expect(modelValue.value).toBe('')
    expect(optionTexts()).toContain('Tạm khóa tài khoản')
    expect(optionTexts()).not.toContain('Đình chỉ hoạt động dịch vụ tạm thời')

    // Selecting OTHER requires custom input before becoming complete
    selectEl().props['onUpdate:modelValue'](OTHER_SANCTION_CODE)
    await flush()
    expect(incompleteEvents.at(-1)).toBe(true)
    expect(modelValue.value).toBe('')

    const customArea = all(root).find((n) => n.type === 'textarea')!
    customArea.props['onUpdate:modelValue']('Yêu cầu xác minh danh tính lại')
    await flush()
    expect(incompleteEvents.at(-1)).toBe(false)
    expect(modelValue.value).toBe('Yêu cầu xác minh danh tính lại')

    // Resetting modelValue externally clears custom field and emits incomplete=false
    modelValue.value = ''
    await flush()
    expect(all(root).find((n) => n.type === 'textarea')).toBeUndefined()
    expect(incompleteEvents.at(-1)).toBe(false)

    // Select again then switch resetKey -> clears cleanly
    selectEl().props['onUpdate:modelValue']('ACCOUNT_LOCK_TEMP')
    await flush()
    expect(modelValue.value).toBe('Tạm khóa tài khoản')
    resetKey.value = 'report-2'
    await flush()
    expect(modelValue.value).toBe('')
  })

  it('switches UI labels and option sets across SANCTION, APPEAL_UPHOLD, and APPEAL_RESTORE modes', async () => {
    const root = node('root')
    const modelValue = ref('')
    const target = ref<ReportSanctionTarget>('SERVICE')
    const mode = ref<ReportResolutionMode>('APPEAL_UPHOLD')

    const app = renderer.createApp({
      setup: () => () =>
        h(ReportSanctionSelector, {
          modelValue: modelValue.value,
          target: target.value,
          mode: mode.value,
          targetName: 'Sửa chữa chú Ba',
          required: true,
          'onUpdate:modelValue': (val: string) => {
            modelValue.value = val
          },
        }),
    })
    app.mount(root)
    apps.push(app)
    await flush()

    const selectEl = () => all(root).find((n) => n.type === 'select')!
    const optionTexts = () => selectEl().options.map((o) => text(o).trim())

    expect(text(root)).toContain('Biện pháp xử lý sau kháng cáo')
    expect(optionTexts()).toContain(
      'Giữ nguyên biện pháp xử lý ban đầu đối với dịch vụ',
    )

    selectEl().props['onUpdate:modelValue']('SERVICE_KEEP_INITIAL')
    await flush()
    expect(modelValue.value).toBe(
      'Giữ nguyên biện pháp xử lý ban đầu đối với dịch vụ',
    )

    // Switch mode to APPEAL_RESTORE -> resets previous choice and swaps to unlock/unsuspend presets
    mode.value = 'APPEAL_RESTORE'
    await flush()
    expect(modelValue.value).toBe('')
    expect(text(root)).toContain('Hình thức mở khóa / khôi phục')
    expect(optionTexts()).toContain('Gỡ đình chỉ và mở lại hoạt động dịch vụ')

    target.value = 'ACCOUNT'
    await flush()
    expect(optionTexts()).toContain('Mở khóa tài khoản')
    selectEl().props['onUpdate:modelValue']('ACCOUNT_UNLOCK')
    await flush()
    expect(modelValue.value).toBe('Mở khóa tài khoản')
  })
})

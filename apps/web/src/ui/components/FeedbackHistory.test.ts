import { parse, NodeTypes, type TemplateChildNode } from '@vue/compiler-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRenderer, h, nextTick, reactive, ref } from 'vue'
import type { FeedbackHistoryReport } from '../../utils/feedback-history-view'

const mock = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}))

const auth = reactive({
  isAuthenticated: true,
  user: { id: 'provider-1', fullName: 'Chú Ba' },
})

vi.mock('../../services/api', () => ({
  API_BASE_URL: 'http://localhost:3000',
  api: {
    get: mock.get,
    post: mock.post,
  },
}))
vi.mock('../../store/auth', () => ({
  useAuthStore: () => auth,
}))

import FeedbackHistory from './FeedbackHistory.vue'

type Host = {
  type: string
  text: string
  props: Record<string, any>
  style: Record<string, any>
  children: Host[]
  parent?: Host
  open?: boolean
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
    open: false,
    showModal() {
      this.open = true
    },
    close() {
      this.open = false
    },
    contains: () => false,
    addEventListener() {},
    removeEventListener() {},
    getRootNode: () => ({ activeElement: null }),
  }
}

function insert(child: Host, parent: Host, anchor?: Host | null) {
  if (child.parent) {
    child.parent.children.splice(child.parent.children.indexOf(child), 1)
  }
  child.parent = parent
  const index = anchor ? parent.children.indexOf(anchor) : -1
  if (index < 0) parent.children.push(child)
  else parent.children.splice(index, 0, child)
}

let dialogRoot: Host

function staticHost(ast: TemplateChildNode): Host {
  if (ast.type === NodeTypes.TEXT) return node('text', ast.content)
  if (ast.type === NodeTypes.COMMENT) return node('comment', ast.content)
  if (ast.type !== NodeTypes.ELEMENT) {
    throw new Error('Unexpected dynamic node in static HTML')
  }
  const result = node(ast.tag)
  for (const attribute of ast.props) {
    if (attribute.type === NodeTypes.ATTRIBUTE) {
      result.props[attribute.name] = attribute.value?.content ?? ''
    }
  }
  ast.children.forEach((child) => insert(staticHost(child), result))
  return result
}

const renderer = createRenderer<Host, Host>({
  querySelector: () => dialogRoot,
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
  insert,
  insertStaticContent(content, parent, anchor) {
    const children = parse(content).children.map(staticHost)
    if (!children.length) children.push(node('text'))
    children.forEach((child) => insert(child, parent, anchor))
    return [children[0]!, children.at(-1)!]
  },
  remove(host) {
    if (host?.parent) {
      host.parent.children.splice(host.parent.children.indexOf(host), 1)
    }
  },
  parentNode: (host) => host?.parent ?? null,
  nextSibling: (host) =>
    host?.parent?.children[host.parent.children.indexOf(host) + 1] ?? null,
})

const all = (host: Host): Host[] => [host, ...host.children.flatMap(all)]
const text = (host: Host): string =>
  host.type === 'comment' ? '' : host.text + host.children.map(text).join('')

async function flush() {
  for (let i = 0; i < 8; i++) {
    await Promise.resolve()
    await nextTick()
  }
}

describe('FeedbackHistory', () => {
  const apps: Array<{ unmount: () => void }> = []

  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('Document', class {})
    vi.stubGlobal('ShadowRoot', class {})
    auth.isAuthenticated = true
    auth.user = { id: 'provider-1', fullName: 'Chú Ba' }
    dialogRoot = node('body')
  })

  afterEach(() => {
    apps.splice(0).forEach((app) => app.unmount())
    vi.unstubAllGlobals()
  })

  function mountHistory() {
    const root = node('root')
    const instance = ref<InstanceType<typeof FeedbackHistory>>()
    const app = renderer.createApp({
      setup: () => () => h(FeedbackHistory, { ref: instance }),
    })
    app.mount(root)
    apps.push(app)
    return { root, instance }
  }

  it('renders clear subject view with admin confirmation, sanction callout, and submits explanation', async () => {
    const subjectReport: FeedbackHistoryReport = {
      id: '78625826-37fc-4ca3-8c86-dcec140585b5',
      sourceKind: 'REQUEST',
      sourceStatus: 'COMPLETED',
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

    mock.get.mockResolvedValue({
      reports: [subjectReport],
      pagination: { reportsTotal: 1 },
    })
    mock.post.mockResolvedValue({})

    const { instance } = mountHistory()
    instance.value?.open({ sourceKind: 'REQUEST', sourceId: 'req-1' })
    await flush()

    const rendered = text(dialogRoot)
    expect(rendered).toContain('Theo dõi báo cáo')
    expect(rendered).toContain('Sửa chữa chú Ba')
    expect(rendered).toContain('Bạn là bên bị báo cáo')
    expect(rendered).toContain('Tài khoản đối tác trong phiên')
    expect(rendered).toContain('Ẩn danh bảo mật')
    expect(rendered).toContain('Dịch vụ của bạn')
    expect(rendered).toContain('Thông tin Quản trị viên đã xác nhận')
    expect(rendered).toContain('Có căn cứ')
    expect(rendered).toContain('Đúng các vấn đề đã báo cáo')
    expect(rendered).toContain('Hình thức xử lý / phạt')
    expect(rendered).toContain('Khóa tài khoản')
    expect(rendered).toContain('0 / 10+ ký tự')

    const respondBtn = () =>
      all(dialogRoot).find(
        (n) => n.type === 'button' && text(n).includes('Gửi giải trình'),
      )!
    expect(respondBtn().props.disabled).toBe(true)

    const statement = 'Giải trình chi tiết về sự cố đã khắc phục'
    const textarea = all(dialogRoot).find((n) => n.type === 'textarea')!
    textarea.props['onUpdate:modelValue'](statement)
    await flush()

    expect(text(dialogRoot)).toContain(`${statement.length} / 10+ ký tự`)
    expect(respondBtn().props.disabled).toBe(false)

    await respondBtn().props.onClick()
    await flush()

    expect(mock.post).toHaveBeenCalledWith(
      '/feedback/reports/78625826-37fc-4ca3-8c86-dcec140585b5/actions',
      {
        type: 'respond',
        statement: 'Giải trình chi tiết về sự cố đã khắc phục',
        expectedVersion: 2,
      },
      expect.objectContaining({
        headers: expect.objectContaining({ 'Idempotency-Key': expect.any(String) }),
      }),
    )
    expect(text(dialogRoot)).toContain('Đã gửi giải trình.')
  })

  it('renders reporter view with real reporter details, timeline, and latest appeal review without appeal form', async () => {
    auth.user = { id: 'customer-1', fullName: 'Võ Minh Hiếu' }
    const reporterReport: FeedbackHistoryReport = {
      id: 'aa11bb22-37fc-4ca3-8c86-dcec140585b5',
      sourceKind: 'REQUEST',
      sourceStatus: 'COMPLETED',
      serviceName: 'Sửa chữa chú Ba',
      status: 'CLOSED',
      reporterId: 'customer-1',
      reporterName: 'Võ Minh Hiếu',
      subjectId: 'provider-1',
      subjectName: 'Chú Ba',
      target: 'SERVICE',
      reasonLabel: 'Ứng xử không phù hợp',
      statement: 'Thái độ khi sửa chữa chưa phù hợp.',
      evidence: ['media:00000000-0000-4000-8000-000000000001'],
      createdAt: '2026-12-08T17:02:25.000Z',
      history: [
        {
          type: 'decide',
          outcome: 'SUBSTANTIATED',
          at: '2026-12-08T17:10:00.000Z',
          statement: 'Đúng các vấn đề đã báo cáo',
          sanction: 'Cảnh cáo dịch vụ',
        },
        {
          type: 'reviewAppeal',
          outcome: 'SUBSTANTIATED',
          at: '2026-12-08T17:25:00.000Z',
          statement: 'Giữ nguyên kết quả sau kháng cáo.',
          sanction: 'Đình chỉ tạm thời dịch vụ 3 ngày',
        },
      ],
    }

    mock.get.mockResolvedValue({
      reports: [reporterReport],
      pagination: { reportsTotal: 1 },
    })

    const { instance } = mountHistory()
    instance.value?.open({ sourceKind: 'REQUEST', sourceId: 'req-1' })
    await flush()

    const rendered = text(dialogRoot)
    expect(rendered).toContain('Bạn là người báo cáo')
    expect(rendered).toContain('Võ Minh Hiếu')
    expect(rendered).toContain('Ứng xử không phù hợp')
    expect(rendered).toContain('Thái độ khi sửa chữa chưa phù hợp.')
    expect(rendered).toContain('Minh chứng đính kèm (1)')
    expect(rendered).toContain('Kết quả xét kháng cáo từ Quản trị viên')
    expect(rendered).toContain('Bác kháng cáo · Có căn cứ')
    expect(rendered).toContain('Đình chỉ tạm thời dịch vụ 3 ngày')
    expect(rendered).toContain('Diễn biến xử lý & giải trình (2)')
    expect(rendered).not.toContain('Gửi kháng cáo')
  })

  it('renders accepted appeal unlock/restore callout and outcome label', async () => {
    const restoredReport: FeedbackHistoryReport = {
      id: 'bb22cc33-37fc-4ca3-8c86-dcec140585b5',
      sourceKind: 'REQUEST',
      serviceName: 'Sửa chữa chú Ba',
      status: 'CLOSED',
      reporterId: 'customer-1',
      subjectId: 'provider-1',
      target: 'SERVICE',
      statement: '',
      createdAt: '2026-12-08T17:02:25.000Z',
      history: [
        {
          type: 'decide',
          outcome: 'SUBSTANTIATED',
          at: '2026-12-08T17:05:00.000Z',
          statement: 'Quyết định ban đầu.',
          sanction: 'Đình chỉ hoạt động dịch vụ tạm thời',
        },
        {
          actorId: 'provider-1',
          type: 'appeal',
          at: '2026-12-08T17:09:00.000Z',
          statement: 'Đã bổ sung bằng chứng.',
        },
        {
          type: 'reviewAppeal',
          outcome: 'UNSUBSTANTIATED',
          at: '2026-12-08T17:15:00.000Z',
          statement: 'Kháng cáo có cơ sở, chấp thuận mở lại.',
          sanction: 'Gỡ đình chỉ và mở lại hoạt động dịch vụ',
        },
      ],
    }

    mock.get.mockResolvedValue({
      reports: [restoredReport],
      pagination: { reportsTotal: 1 },
    })

    const { instance } = mountHistory()
    instance.value?.open({ sourceKind: 'REQUEST', sourceId: 'req-2' })
    await flush()

    const rendered = text(dialogRoot)
    expect(rendered).toContain('Chấp thuận kháng cáo · Không có căn cứ')
    expect(rendered).toContain('Hình thức mở khóa / khôi phục')
    expect(rendered).toContain('Gỡ đình chỉ và mở lại hoạt động dịch vụ')
    expect(rendered).toContain(
      'Khôi phục / mở khóa: Gỡ đình chỉ và mở lại hoạt động dịch vụ',
    )
  })
})

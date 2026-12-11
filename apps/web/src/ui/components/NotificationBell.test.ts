import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRenderer, h, nextTick, reactive } from 'vue'
import type { UserNotificationItem } from '../../utils/user-notifications'

const mock = vi.hoisted(() => ({
  get: vi.fn(),
  subscribe: vi.fn(() => vi.fn()),
}))

const auth = reactive({
  isAuthenticated: true,
  accessToken: 'token-1',
  user: { id: 'user-1', fullName: 'Chú Ba' },
})

vi.mock('../../services/api', () => ({
  api: { get: mock.get },
}))
vi.mock('../../services/connection-updates', () => ({
  subscribeConnectionUpdates: mock.subscribe,
}))
vi.mock('../../store/auth', () => ({
  useAuthStore: () => auth,
}))

import NotificationBell from './NotificationBell.vue'

type Host = {
  type: string
  text: string
  props: Record<string, any>
  style: Record<string, any>
  children: Host[]
  parent?: Host
  contains?: (other: any) => boolean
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
    contains: () => false,
    getRootNode: () => ({ activeElement: null }),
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
  for (let i = 0; i < 8; i++) {
    await Promise.resolve()
    await nextTick()
  }
}

const apps: Array<{ unmount(): void }> = []
let storageMap: Map<string, string>

beforeEach(() => {
  vi.clearAllMocks()
  storageMap = new Map<string, string>()
  auth.isAuthenticated = true
  auth.accessToken = 'token-1'
  auth.user = { id: 'user-1', fullName: 'Chú Ba' }
  vi.stubGlobal('Document', class {})
  vi.stubGlobal('ShadowRoot', class {})
  vi.stubGlobal('document', {
    visibilityState: 'visible',
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })
  vi.stubGlobal('window', {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    localStorage: {
      getItem: (k: string) => storageMap.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storageMap.set(k, v)
      },
      removeItem: (k: string) => {
        storageMap.delete(k)
      },
      clear: () => {
        storageMap.clear()
      },
      key: (i: number) => Array.from(storageMap.keys())[i] ?? null,
      get length() {
        return storageMap.size
      },
    },
  })
})

afterEach(() => {
  apps.splice(0).forEach((app) => app.unmount())
  vi.unstubAllGlobals()
})

describe('NotificationBell.vue', () => {
  const sampleItems: UserNotificationItem[] = [
    {
      id: 'report-filed:r1',
      kind: 'REPORT_FILED',
      tone: 'warning',
      title: 'Dịch vụ của bạn bị báo cáo',
      message: 'Dịch vụ "Sửa chữa chú Ba" có một báo cáo mới đang chờ quản trị viên xem xét.',
      at: '2026-12-09T00:05:00.000Z',
      sourceKind: 'REQUEST',
      sourceId: 'sess-1',
      reportId: 'r1',
      target: 'SERVICE',
    },
    {
      id: 'report-decision:r2:decide:2026-12-09T00:06:00.000Z',
      kind: 'REPORT_DECIDED',
      tone: 'danger',
      title: 'Có kết quả xử lý báo cáo',
      message: 'Kết quả: Có căn cứ · Biện pháp: Cảnh cáo dịch vụ',
      at: '2026-12-09T00:06:00.000Z',
      sourceKind: 'CONNECTION',
      sourceId: 'sess-2',
      reportId: 'r2',
      target: 'SERVICE',
    },
  ]

  function mountBell() {
    const root = node('root')
    const events: Array<[string, any]> = []
    const app = renderer.createApp({
      setup: () => () =>
        h(NotificationBell, {
          onOpenFeedback: (scope: any) => events.push(['open-feedback', scope]),
          onOpenProfile: () => events.push(['open-profile', null]),
          onOpened: () => events.push(['opened', null]),
        }),
    })
    app.mount(root)
    apps.push(app)
    return { root, events }
  }

  it('loads notifications, opens list, marks clicked item as seen, marks all read, and resets across account switch', async () => {
    mock.get.mockResolvedValueOnce({ items: sampleItems })
    const { root, events } = mountBell()
    await flush()

    expect(mock.get).toHaveBeenCalledWith('/feedback/notifications')
    const badge = () =>
      all(root).find((n) => String(n.props.class || '').includes('map-notif-badge'))
    expect(text(badge()!).trim()).toBe('2')

    const bellBtn = all(root).find(
      (n) => n.type === 'button' && n.props['aria-label'] === 'Thông báo',
    )!
    mock.get.mockResolvedValueOnce({ items: sampleItems })
    bellBtn.props.onClick()
    await flush()

    expect(events).toContainEqual(['opened', null])
    expect(text(root)).toContain('Dịch vụ của bạn bị báo cáo')
    expect(text(root)).toContain('Có kết quả xử lý báo cáo')

    const itemBtns = all(root).filter(
      (n) =>
        n.type === 'button' &&
        String(n.props.class || '').includes('map-notif-item'),
    )
    expect(itemBtns).toHaveLength(2)
    itemBtns[0]!.props.onClick()
    await flush()

    expect(events.at(-1)).toEqual([
      'open-feedback',
      { sourceKind: 'REQUEST', sourceId: 'sess-1' },
    ])
    expect(text(badge()!).trim()).toBe('1')

    // Reopen and mark all remaining as read
    mock.get.mockResolvedValueOnce({ items: sampleItems })
    bellBtn.props.onClick()
    await flush()
    const markAllBtn = all(root).find(
      (n) => n.type === 'button' && text(n).includes('Đánh dấu đã đọc'),
    )!
    markAllBtn.props.onClick()
    await flush()
    expect(badge()).toBeUndefined()

    // Account switch reloads cleanly for new user without leaking old items
    const user2Items: UserNotificationItem[] = [
      {
        id: 'report-filed:r-u2',
        kind: 'REPORT_FILED',
        tone: 'warning',
        title: 'Tài khoản của bạn bị báo cáo',
        message: 'Tài khoản của bạn có một báo cáo mới đang chờ xem xét.',
        at: '2026-12-09T00:10:00.000Z',
        sourceKind: 'CONNECTION',
        sourceId: 'sess-u2',
      },
    ]
    mock.get.mockResolvedValueOnce({ items: user2Items })
    auth.user = { id: 'user-2', fullName: 'Khách B' }
    await flush()

    expect(text(badge()!).trim()).toBe('1')
    expect(text(root)).not.toContain('Sửa chữa chú Ba')
  })
})

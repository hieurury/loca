import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createRenderer, h, nextTick, reactive } from 'vue'

const mock = vi.hoisted(() => ({
  capabilities: vi.fn(),
  services: vi.fn(),
  auth: {
    isAuthenticated: true,
    user: { id: 'customer-1', services: [] as Array<{ id: string }> },
  },
}))

vi.mock('../../store/auth', () => ({ useAuthStore: () => mock.auth }))
vi.mock('../../services/local-connections', () => ({
  localConnections: {
    capabilities: mock.capabilities,
    services: mock.services,
  },
}))
vi.mock('../../utils/live-address', () => ({
  useLiveAddress: () => ({
    address: { value: '' },
    message: { value: '' },
    loading: { value: false },
  }),
}))

import ServiceDetailBottomPanel from './ServiceDetailBottomPanel.vue'

type Node = {
  type: string
  text: string
  props: Record<string, any>
  children: Node[]
  parent?: Node
}

const node = (type: string, text = ''): Node => ({
  type,
  text,
  props: {},
  children: [],
})

const renderer = createRenderer<Node, Node>({
  createElement: node,
  createText: (t) => node('text', t),
  createComment: (t) => node('comment', t),
  setText: (n, t) => {
    n.text = t
  },
  setElementText: (n, t) => {
    n.text = t
    n.children = []
  },
  patchProp: (n, k, _p, v) => {
    n.props[k] = v
  },
  insert: (n, p, a) => {
    if (n.parent) n.parent.children.splice(n.parent.children.indexOf(n), 1)
    n.parent = p
    const i = a ? p.children.indexOf(a) : -1
    if (i < 0) p.children.push(n)
    else p.children.splice(i, 0, n)
  },
  remove: (n) => {
    if (n.parent) n.parent.children.splice(n.parent.children.indexOf(n), 1)
  },
  parentNode: (n) => n.parent!,
  nextSibling: (n) => n.parent?.children[n.parent.children.indexOf(n) + 1] || null,
})

const all = (n: Node): Node[] => [n, ...n.children.flatMap(all)]
const text = (n: Node): string => n.text + n.children.map(text).join('')
const flush = async () => {
  for (let i = 0; i < 8; i++) await nextTick()
}

let app: ReturnType<typeof renderer.createApp> | undefined

beforeEach(() => {
  vi.stubGlobal('Document', class {})
  vi.stubGlobal('ShadowRoot', class {})
  vi.stubGlobal('document', { hidden: false })
  mock.auth.isAuthenticated = true
  mock.auth.user = { id: 'customer-1', services: [] }
  mock.capabilities.mockResolvedValue({ schemaReady: true, kinds: ['COLLECTION'] })
})

afterEach(() => {
  app?.unmount()
  vi.useRealTimers()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

describe('ServiceDetailBottomPanel delivery action availability', () => {
  it('reloads connection modules when a delivery service transitions from OFFLINE to AVAILABLE in place', async () => {
    const svc = reactive({
      id: 'ship-1',
      name: 'Giao hàng Ninh Kiều',
      ownerId: 'provider-1',
      categorySlug: 'van-chuyen',
      categoryName: 'Vận chuyển',
      latitude: 10.03,
      longitude: 105.77,
      distanceMeters: 500,
      isActive: false,
      online: false,
      operatingStatus: 'OFFLINE',
    })

    mock.services
      .mockResolvedValueOnce({ services: [] })
      .mockResolvedValueOnce({
        services: [{ id: 'ship-1', name: 'Giao hàng Ninh Kiều', enabledModules: ['delivery'] }],
      })

    const root = node('root')
    app = renderer.createApp({
      render: () =>
        h(ServiceDetailBottomPanel, {
          isOpen: true,
          service: svc as any,
          bookingEnabled: false,
          bookingAvailable: false,
        }),
    })
    app.mount(root)
    await flush()

    expect(all(root).some((n) => n.type === 'button' && text(n).includes('Đặt giao hàng'))).toBe(false)

    Object.assign(svc, { isActive: true, online: true, operatingStatus: 'AVAILABLE' })
    await flush()

    const deliveryBtn = all(root).find((n) => n.type === 'button' && text(n).includes('Đặt giao hàng'))
    expect(deliveryBtn).toBeDefined()
    expect(deliveryBtn?.props.disabled).toBe(false)
  })

  it('retries once after a transient module fetch failure and shows the delivery button', async () => {
    vi.useFakeTimers()
    const svc = reactive({
      id: 'ship-2',
      name: 'Giao hàng Ninh Kiều',
      ownerId: 'provider-1',
      categorySlug: 'van-chuyen',
      categoryName: 'Vận chuyển',
      latitude: 10.03,
      longitude: 105.77,
      distanceMeters: 500,
      isActive: true,
      online: true,
      operatingStatus: 'AVAILABLE',
    })

    mock.services
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        services: [{ id: 'ship-2', name: 'Giao hàng Ninh Kiều', enabledModules: ['delivery'] }],
      })

    const root = node('root')
    app = renderer.createApp({
      render: () =>
        h(ServiceDetailBottomPanel, {
          isOpen: true,
          service: svc as any,
          bookingEnabled: false,
          bookingAvailable: false,
        }),
    })
    app.mount(root)
    await flush()

    expect(all(root).some((n) => n.type === 'button' && text(n).includes('Đặt giao hàng'))).toBe(false)

    await vi.advanceTimersByTimeAsync(1500)
    await flush()

    const deliveryBtn = all(root).find((n) => n.type === 'button' && text(n).includes('Đặt giao hàng'))
    expect(deliveryBtn).toBeDefined()
    expect(deliveryBtn?.props.disabled).toBe(false)
  })
})

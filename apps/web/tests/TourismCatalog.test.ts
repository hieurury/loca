import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { renderer, node, all, text, flush } from './helpers/renderer'

const api = vi.hoisted(() => ({ get: vi.fn() }))
const serviceApiService = vi.hoisted(() => ({
  getCategories: vi.fn(),
  searchServices: vi.fn(),
  getServiceById: vi.fn(),
}))

vi.mock('../src/services/api', () => ({ api, API_BASE_URL: 'http://localhost:3000' }))
vi.mock('../src/services/service.service', () => ({ serviceApiService }))
vi.mock('../src/utils/development-location', () => ({
  resolveDevelopmentLocation: vi.fn().mockResolvedValue(null),
}))
vi.mock('vue-router', () => ({
  RouterLink: {
    props: ['to'],
    setup: (_: unknown, { slots }: any) => () => h('a', slots.default?.()),
  },
}))

import Catalog from '../src/pages/TourismCatalogPage.vue'

let app: ReturnType<typeof renderer.createApp>

const feature = (name: string, distanceMeters = 1200) => ({
  type: 'Feature',
  id: name,
  geometry: { type: 'Point', coordinates: [105.78, 10.03] },
  properties: {
    name,
    address: 'Ninh Kiều, Cần Thơ',
    summary: `Mô tả ${name}`,
    distance_meters: distanceMeters,
    categories: [{ id: 't1', code: 'khu-du-lich', name: 'Khu du lịch' }],
    media: [],
  },
})

const serviceItem = (name: string, distanceMeters = 800) => ({
  id: `svc-${name}`,
  name,
  description: `Dịch vụ ${name}`,
  address: 'Đường 3/2, Cần Thơ',
  latitude: 10.03,
  longitude: 105.77,
  locationType: 'fixed',
  isActive: true,
  online: true,
  operatingStatus: 'AVAILABLE',
  approvalStatus: 'APPROVED',
  categoryId: 'sc1',
  categoryName: 'Ăn uống',
  categorySlug: 'an-uong',
  distanceMeters,
})

beforeEach(() => {
  api.get.mockReset()
  serviceApiService.getCategories.mockReset()
  serviceApiService.searchServices.mockReset()
  serviceApiService.getCategories.mockResolvedValue([
    {
      id: 'sc1',
      name: 'Ăn uống',
      slug: 'an-uong',
      isActive: true,
      serviceTypes: [{ id: 'st1', name: 'Quán ăn nhỏ (không được hiển thị trong cây)' }],
    },
  ])
  serviceApiService.searchServices.mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    limit: 50,
    totalPages: 1,
  })
  vi.stubGlobal('Document', class {})
  vi.stubGlobal('ShadowRoot', class {})
  vi.stubGlobal('document', { activeElement: null })
  vi.stubGlobal('window', {
    scrollTo: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })
})

afterEach(() => {
  app?.unmount()
  vi.unstubAllGlobals()
})

async function mount() {
  const root = node('root')
  app = renderer.createApp({ render: () => h(Catalog) })
  app.mount(root)
  await flush()
  await flush()
  return root
}

it('does not let an earlier response overwrite a newer search', async () => {
  let first!: (v: any) => void
  let second!: (v: any) => void
  let count = 0
  api.get.mockImplementation((path: string) => {
    if (path.endsWith('categories')) return Promise.resolve([])
    if (path.startsWith('/geocode/reverse')) return Promise.resolve({ address: 'Ninh Kiều, Cần Thơ' })
    return new Promise((resolve) => {
      if (count++ === 0) first = resolve
      else second = resolve
    })
  })
  const root = await mount()
  all(root).find((n) => n.type === 'input')!.props['onUpdate:modelValue']('new')
  all(root).find((n) => n.type === 'form')!.props.onSubmit({ preventDefault() {} })
  second({ features: [feature('Newest')], total: 1 })
  await flush()
  first({ features: [feature('Stale')], total: 1 })
  await flush()
  expect(text(root)).toContain('Newest')
  expect(text(root)).not.toContain('Stale')
})

it('paginates results and resets to page one for a new search', async () => {
  const many = Array.from({ length: 14 }, (_, i) => feature(`Place ${i + 1}`, (i + 1) * 200))
  api.get.mockImplementation(async (path: string) => {
    if (path.endsWith('categories')) return []
    if (path.startsWith('/geocode/reverse')) return { address: 'Ninh Kiều, Cần Thơ' }
    return { features: many, total: many.length }
  })
  const root = await mount()
  expect(text(root)).toContain('1–12 / 14')
  all(root).find((n) => n.type === 'button' && text(n).trim() === 'Trang sau')!.props.onClick()
  await flush()
  expect(text(root)).toContain('13–14 / 14')
  all(root).find((n) => n.type === 'form')!.props.onSubmit({ preventDefault() {} })
  await flush()
  expect(text(root)).toContain('1–12 / 14')
})

it('shows an error with retry instead of a false empty result on server failure', async () => {
  api.get.mockImplementation((path: string) => {
    if (path.endsWith('categories')) return Promise.resolve([])
    if (path.startsWith('/geocode/reverse')) return Promise.resolve({ address: 'Ninh Kiều, Cần Thơ' })
    return Promise.reject(new Error('unavailable'))
  })
  const root = await mount()
  expect(text(root)).toContain('Chưa tải được dữ liệu danh mục')
  expect(text(root)).toContain('Thử lại')
  expect(text(root)).not.toContain('Chưa có đối tượng phù hợp')
})

it('renders tourism & service category tree without service types, shows distance, and opens detail modal on click', async () => {
  api.get.mockImplementation(async (path: string) => {
    if (path.endsWith('categories')) {
      return [{ id: 't1', code: 'khu-du-lich', name: 'Khu du lịch', is_active: true }]
    }
    if (path.startsWith('/geocode/reverse')) return { address: 'Đường 3/2, Ninh Kiều, Cần Thơ' }
    return { features: [feature('Bến Ninh Kiều', 1500)], total: 1 }
  })
  serviceApiService.searchServices.mockResolvedValue({
    items: [serviceItem('Tiệm Trái Cây Miền Tây', 650)],
    total: 1,
    page: 1,
    limit: 50,
    totalPages: 1,
  })
  const root = await mount()
  const rendered = text(root)
  expect(rendered).not.toContain('Tất cả danh mục')
  expect(rendered).toContain('Khu du lịch')
  expect(rendered).toContain('Ăn uống')
  expect(rendered).not.toContain('Quán ăn nhỏ (không được hiển thị trong cây)')
  expect(rendered).toContain('1.5 km')

  const cards = all(root).filter((n) => n.type === 'article')
  expect(cards.length).toBe(1)
  cards[0]!.props.onClick()
  await flush()
  expect(text(root)).toContain('Xem trên bản đồ')

  // Chuyển sang nhánh Dịch vụ trong cây thư mục
  const serviceBtn = all(root).find((n) => n.type === 'button' && text(n).trim() === 'Dịch vụ')
  serviceBtn!.props.onClick()
  await flush()
  expect(text(root)).toContain('Tiệm Trái Cây Miền Tây')
  expect(text(root)).toContain('650 m')
})

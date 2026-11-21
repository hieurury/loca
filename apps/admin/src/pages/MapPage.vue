<script setup lang="ts">
import { computed, nextTick, onActivated, onDeactivated, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { ArrowUpRight, ChevronRight, Compass, Layers, LocateFixed, MapPin, Minus, Plus, RefreshCw, Search, SlidersHorizontal, Users, X } from 'lucide-vue-next'
import { useAdminAuthStore } from '../store/auth'
import { useSystemMapStore, validPoint, type MapPlace, type MapPoint } from '../store/system-map'
import { adminService, type ServiceItem, type ServiceDetail, type UserItem } from '../services/admin.service'
import { getCategoryConfig } from '../constants/categories'
import { hideBasemapPois } from '../../../../packages/map-ui/src/basemap'
import { serviceMarkerIconPath } from '../../../../packages/map-ui/src/service-marker-icon'
import ConnectionFacts from '../ui/components/ConnectionFacts.vue'
import '@goongmaps/goong-js/dist/goong-js.css'

defineOptions({ name: 'SystemMapPage' })

const center: MapPoint = [105.7824, 10.0342]
const defaultZoom = 13.5
const auth = useAdminAuthStore()
const store = useSystemMapStore()
const container = ref<HTMLElement>()
const selectionPanel = ref<HTMLElement>()
const ready = ref(false)
const mapError = ref(false)
const active = ref(false)
const layer = ref<'all' | 'users' | 'tourism'>('all')
const showUsers = computed(() => layer.value !== 'tourism')
const showTourism = computed(() => layer.value !== 'users')
const ownership = ref('')
const category = ref('')
const operating = ref('')
const publication = ref('')
const placeCategory = ref('')
const search = ref('')
const filtersOpen = ref(false)
const listOpen = ref(false)
const selectedKey = ref('')
const detail = shallowRef<ServiceDetail>()
const detailLoading = ref(false)
const detailError = ref(false)
let detailEpoch = 0
let map: any
let sdk: any
let themeObserver: MutationObserver | undefined
let resizeObserver: ResizeObserver | undefined
let timer: ReturnType<typeof setInterval> | undefined
let dark = false
let mapEpoch = 0

type Entry =
  | { kind: 'service'; key: string; title: string; point: MapPoint | null; service: ServiceItem }
  | { kind: 'user'; key: string; title: string; point: null; user: UserItem }
  | { kind: 'place'; key: string; title: string; point: MapPoint | null; place: MapPlace }

const labels: Record<string, string> = {
  AVAILABLE: 'Có thể tiếp nhận', BUSY: 'Đang bận', PAUSED: 'Tạm dừng', OFFLINE: 'Ngoại tuyến',
  APPROVED: 'Đã duyệt', PENDING: 'Chờ duyệt', REJECTED: 'Từ chối', SUSPENDED: 'Đình chỉ',
  ACTIVE: 'Hoạt động', LOCKED: 'Đã khóa', DEACTIVATED: 'Vô hiệu hóa', PENDING_VERIFICATION: 'Chờ xác thực',
  PUBLISHED: 'Công khai', HIDDEN: 'Đã ẩn', DRAFT: 'Bản nháp', OPEN: 'Đang hoạt động',
  TEMPORARILY_CLOSED: 'Tạm đóng cửa', CLOSED: 'Ngừng hoạt động', UNKNOWN: 'Chưa xác minh',
}
const label = (value?: string) => value ? labels[value.toUpperCase()] ?? value : 'Chưa có dữ liệu'
const normalize = (value: string) => value.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd')
const matches = (...values: (string | null | undefined)[]) =>
  normalize(values.filter(Boolean).join(' ')).includes(normalize(search.value.trim()))

function serviceStatus(service: ServiceItem) {
  return store.live[service.id]?.status ?? (service.isActive === false ? 'OFFLINE' : service.operatingStatus)?.toUpperCase()
}
function servicePoint(service: ServiceItem) {
  const event = store.live[service.id]
  const persisted = Date.parse(service.locationUpdatedAt ?? '') || 0
  return event?.point && (event.at ?? 0) >= persisted ? event.point : validPoint(service.longitude, service.latitude)
}

const byOwner = computed(() => {
  const result = new Map<string, ServiceItem[]>()
  for (const service of store.services) {
    if (!service.providerId) continue
    const owned = result.get(service.providerId) ?? []
    owned.push(service)
    result.set(service.providerId, owned)
  }
  return result
})
const categories = computed(() => [...new Map(store.services.filter(s => s.categoryId).map(s => [s.categoryId!, s.categoryName ?? 'Dịch vụ'])).entries()])
const tourismCategories = computed(() => [...new Map(store.places.flatMap(place => place.categories.map(c => [c.id, c.name] as const))).entries()])
const entries = computed<Entry[]>(() => {
  const places = showTourism.value ? store.places.filter(p =>
    (!publication.value || p.publication_status === publication.value) &&
    (!placeCategory.value || p.categories.some(c => c.id === placeCategory.value)) &&
    matches(p.profile.name, p.profile.address, ...p.categories.map(c => c.name)),
  ).map((place): Entry => ({
    kind: 'place', key: 'place:' + place.id, title: place.profile.name,
    point: validPoint(place.profile.location?.coordinates[0], place.profile.location?.coordinates[1]), place,
  })) : []
  if (!showUsers.value) return places

  const result: Entry[] = []
  const ownershipKnown = !store.errors.includes('dịch vụ') || store.services.length > 0
  if (ownership.value !== 'without') {
    for (const service of store.services) {
      if ((category.value && category.value !== service.categoryId) ||
        (operating.value && operating.value !== serviceStatus(service)) ||
        !matches(service.name, service.providerName, service.categoryName, service.address)) continue
      result.push({ kind: 'service', key: 'service:' + service.id, title: service.name, point: servicePoint(service), service })
    }
  }
  if (!category.value && !operating.value && (!ownership.value || ownershipKnown)) {
    for (const user of store.users) {
      const hasService = byOwner.value.has(user.id)
      if ((ownership.value === 'with' && !hasService) || (ownership.value === 'without' && hasService) ||
        !matches(user.fullName, user.email)) continue
      result.push({ kind: 'user', key: 'user:' + user.id, title: user.fullName || user.email || 'Tài khoản', point: null, user })
    }
  }
  return [...result, ...places]
})
const selected = computed(() => entries.value.find(entry => entry.key === selectedKey.value))
const visiblePins = computed(() => entries.value.filter(entry => entry.point).length)
const filtersActive = computed(() => Boolean(
  (showUsers.value && (ownership.value || category.value || operating.value)) ||
  (showTourism.value && (publication.value || placeCategory.value)),
))
watch(search, value => { if (value.trim()) listOpen.value = true })
const weekdays = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật']
function openingHoursText(hour: NonNullable<MapPlace['profile']['opening_hours']>[number]) {
  const days = hour.weekdays?.map(day => weekdays[day - 1]).filter(Boolean).join(', ')
  const time = hour.is_closed ? 'Đóng cửa' : [hour.opens_at, hour.closes_at].filter(Boolean).join('–')
  const dates = [hour.valid_from, hour.valid_to].filter(Boolean).join(' – ')
  return [days, time, dates, hour.note].filter(Boolean).join(' · ')
}
const liveLabel = computed(() => store.connected ? 'Nhận cập nhật trực tiếp' : store.updatedAt ? 'Đang dùng dữ liệu đã tải' : 'Đang kết nối')
const locationTime = computed(() => {
  const item = selected.value
  if (item?.kind !== 'service') return ''
  const time = Math.max(store.live[item.service.id]?.at ?? 0, Date.parse(item.service.locationUpdatedAt ?? '') || 0)
  return time ? new Date(time).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : ''
})
const routeGeometry = computed(() => {
  const geometry = detail.value?.connectionDetails?.serviceRoute?.geometry
  return geometry?.type === 'LineString' && Array.isArray(geometry.coordinates) &&
    geometry.coordinates.length >= 2 && geometry.coordinates.every((p: unknown) => Array.isArray(p) && validPoint(p[0], p[1]))
    ? geometry : null
})

function changeLayer(value: typeof layer.value) {
  if (layer.value === value) return
  layer.value = value

}
function resetFilters() {
  ownership.value = category.value = operating.value = publication.value = placeCategory.value = search.value = ''
}
function subtitle(entry: Entry) {
  if (entry.kind === 'user') {
    if (store.errors.includes('dịch vụ')) return 'Chưa xác minh dịch vụ sở hữu'
    const count = byOwner.value.get(entry.user.id)?.length ?? 0
    return count ? `${count} dịch vụ` : 'Chưa có dịch vụ'
  }
  if (entry.kind === 'service') return [entry.service.categoryName, entry.service.providerName].filter(Boolean).join(' · ')
  return entry.place.categories.map(c => c.name).join(', ') || 'Địa điểm du lịch'
}
function link(entry: Entry) {
  if (entry.kind === 'place') return { path: '/tourism', query: { place: entry.place.id } }
  return entry.kind === 'service' ? '/services/' + entry.service.id : '/users/' + entry.user.id
}

const tourismIcon = '<path d="M3 10h18L12 3 3 10Zm2 10h14M7 11v6m5-6v6m5-6v6"/>'
const markers = new Map<string, { marker: any; button: HTMLButtonElement; signature: string; point: MapPoint }>()
function markerArt(entry: Exclude<Entry, { kind: 'user' }>) {
  const config = entry.kind === 'service' ? getCategoryConfig(entry.service.categorySlug) : undefined
  const color = config?.color ?? '#27675d'
  const icon = entry.kind === 'service'
    ? serviceMarkerIconPath({ serviceTypeSlug: entry.service.serviceTypeSlug, connectionDetails: { vehicleType: entry.service.vehicleType } }) ?? config?.svgInnerPath
    : tourismIcon
  const glyph = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>`
  const mobile = entry.kind === 'service' && (entry.service.locationType?.toLowerCase() === 'mobile' || !!store.live[entry.service.id]?.point)
  return { color, mobile, html: mobile || entry.kind === 'place' ? glyph :
    `<svg width="34" height="44" viewBox="0 0 34 44"><path d="M17 42.5S2.5 26.5 2.5 15.5a14.5 14.5 0 1 1 29 0c0 11-14.5 27-14.5 27Z" fill="${color}" stroke="white" stroke-width="2.4"/><g transform="translate(8 7)">${glyph}</g></svg>` }
}
function syncMarkers() {
  if (!map || !ready.value || !active.value) return
  const shown = new Set<string>()
  for (const entry of entries.value) {
    if (entry.kind === 'user' || !entry.point) continue
    const art = markerArt(entry)
    const signature = art.html + art.color
    shown.add(entry.key)
    let item = markers.get(entry.key)
    if (item && item.signature !== signature) {
      item.marker.remove()
      item = undefined
    }
    if (!item) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'system-map-marker ' + (art.mobile ? 'is-mobile' : entry.kind === 'place' ? 'is-place' : 'is-fixed')
      button.style.setProperty('--marker-color', art.color)
      button.innerHTML = art.html
      button.addEventListener('click', event => {
        event.stopPropagation()
        const current = entries.value.find(row => row.key === entry.key)
        if (current) focus(current)
      })
      const marker = new sdk.Marker({ element: button, anchor: art.mobile || entry.kind === 'place' ? 'center' : 'bottom' }).setLngLat(entry.point).addTo(map)
      item = { marker, button, signature, point: entry.point }
      markers.set(entry.key, item)
    } else if (item.point[0] !== entry.point[0] || item.point[1] !== entry.point[1]) {
      item.marker.setLngLat(entry.point)
      item.point = entry.point
    }
    item.button.title = entry.title
    item.button.setAttribute('aria-label', entry.title)
    item.button.setAttribute('aria-pressed', String(entry.key === selectedKey.value))
  }
  for (const [key, item] of markers) {
    if (!shown.has(key)) {
      item.marker.remove()
      markers.delete(key)
    }
  }
}

function closeSelection() {
  selectedKey.value = ''
  detailEpoch++
  detail.value = undefined
  detailLoading.value = false
  detailError.value = false
  drawRoute()
}
function panelPadding() {
  const panel = selectionPanel.value
  if (!panel) return { top: 36, right: 36, bottom: 36, left: 36 }
  if (window.matchMedia('(max-width: 1000px)').matches) {
    return { top: 36, right: 36, bottom: panel.offsetHeight + 24, left: 36 }
  }
  return { top: 36, right: panel.offsetWidth + 32, bottom: 36, left: 36 }
}
async function focus(entry: Entry) {
  if (selectedKey.value !== entry.key) {
    closeSelection()
    selectedKey.value = entry.key
    if (entry.kind === 'service') void loadFacts(entry)
  }
  if (!entry.point || !map || !ready.value) return
  await nextTick()
  if (selectedKey.value !== entry.key || !map || !active.value) return
  map.resize()
  const padding = panelPadding()
  map.easeTo({ center: entry.point, zoom: entry.kind === 'place' ? 16 : 16.5, offset: [(padding.left - padding.right) / 2, (padding.top - padding.bottom) / 2], duration: 520 })
}
async function loadFacts(entry: Extract<Entry, { kind: 'service' }>) {
  if (detailLoading.value) return
  const id = entry.service.id
  const revision = ++detailEpoch
  detailLoading.value = true
  detailError.value = false
  try {
    const [service, profiles] = await Promise.all([adminService.getService(id), adminService.getServiceProfiles(id)])
    if (revision !== detailEpoch) return
    const published = profiles.find(p => p.id === service.publishedProfileId) ??
      profiles.find(p => p.status?.toUpperCase() === 'APPROVED')
    detail.value = { ...service, connectionDetails: published?.connectionDetails ?? service.connectionDetails }
  } catch {
    if (revision === detailEpoch) detailError.value = true
  } finally {
    if (revision === detailEpoch) detailLoading.value = false
  }
}
function drawRoute() {
  if (!map || !ready.value || !map.getStyle()?.layers) return
  const geometry = routeGeometry.value
  const data = { type: 'FeatureCollection', features: geometry ? [{ type: 'Feature', properties: {}, geometry }] : [] }
  const source = map.getSource('loca-admin-route')
  if (source) source.setData(data)
  else if (geometry) {
    map.addSource('loca-admin-route', { type: 'geojson', data })
    map.addLayer({ id: 'loca-admin-route', type: 'line', source: 'loca-admin-route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#25a88f', 'line-width': 5 } })
  }
}
function fitRoute() {
  if (!map || !routeGeometry.value) return
  const bounds = new sdk.LngLatBounds()
  for (const point of routeGeometry.value.coordinates) bounds.extend(point)
  map.fitBounds(bounds, { padding: panelPadding(), maxZoom: 16, duration: 520 })
}

function getThemedStyleUrl(): string {
  const tilesKey = import.meta.env.VITE_GOONG_MAPTILES_KEY || 'K08aFsn1NctLNmRcZQOivVE5rb9LZCwDiji2YG51'
  const isDark = document.documentElement.classList.contains('dark')
  const style = isDark ? 'goong_map_dark' : 'goong_map_web'
  return `https://tiles.goong.io/assets/${style}.json?api_key=${tilesKey}`
}

function applyStyle() {
  if (!map?.getStyle()?.layers) return
  hideBasemapPois(map)
  ready.value = true
  mapError.value = false
  syncMarkers()
  drawRoute()
}

async function initMap() {
  const revision = ++mapEpoch
  mapError.value = false
  ready.value = false
  try {
    const imported = await import('@goongmaps/goong-js')
    if (!container.value || revision !== mapEpoch) return
    sdk = imported.default ?? imported
    dark = document.documentElement.classList.contains('dark')
    sdk.accessToken = new URL(getThemedStyleUrl()).searchParams.get('api_key')
    map = new sdk.Map({ container: container.value, style: getThemedStyleUrl(), center, zoom: defaultZoom })
    map.on('style.load', applyStyle)
    map.on('load', applyStyle)
    map.on('error', () => { if (!ready.value) mapError.value = true })
    themeObserver = new MutationObserver(() => {
      const next = document.documentElement.classList.contains('dark')
      if (next === dark) return
      dark = next
      map?.setStyle(getThemedStyleUrl())
    })
    themeObserver.observe(document.documentElement, { attributeFilter: ['class'] })
    resizeObserver = new ResizeObserver(() => { if (active.value) map?.resize() })
    resizeObserver.observe(container.value)
  } catch {
    if (revision === mapEpoch) mapError.value = true
  }
}
function destroyMap() {
  mapEpoch++
  themeObserver?.disconnect()
  resizeObserver?.disconnect()
  for (const item of markers.values()) item.marker.remove()
  markers.clear()
  map?.remove()
  map = undefined
}
async function retryMap() {
  destroyMap()
  await initMap()
}
function resetCamera() { map?.easeTo({ center, zoom: defaultZoom, duration: 520 }) }

onActivated(async () => {
  active.value = true
  store.useAccount(auth.user?.id ?? '')
  void store.refresh()
  void store.connect()
  timer ??= setInterval(() => {
    if (active.value) void store.refresh()
    void store.connect()
  }, 5_000)
  await nextTick()
  if (!active.value) return
  if (!map) await initMap()
  else {
    map.resize()
    syncMarkers()
  }
})
function pause() {
  active.value = false
}
watch(() => auth.user?.id, id => {
  closeSelection()
  resetFilters()
  store.useAccount(id ?? '')
  if (!id) return
  if (active.value) void store.refresh()
  void store.connect()
})
onDeactivated(pause)
onBeforeUnmount(() => {
  pause()
  clearInterval(timer)
  store.useAccount('')
  destroyMap()
})
watch([entries, selectedKey], () => {
  if (selectedKey.value && !selected.value) closeSelection()
  syncMarkers()
})
watch(routeGeometry, drawRoute)
</script>

<template>
  <section class="system-map" :class="{ 'has-selection': selected }" aria-label="Bản đồ hệ thống" @keydown.esc="closeSelection">
    <div class="map-workspace">
    <div ref="container" class="system-map-canvas"></div>

    <aside class="system-map-tools" aria-label="Tìm và lọc đối tượng">
      <div class="map-tool-surface">
        <div class="map-layers" role="group" aria-label="Lớp bản đồ">
          <button type="button" :aria-pressed="layer === 'all'" @click="changeLayer('all')"><Layers :size="17" /> Tất cả</button>
          <button type="button" :aria-pressed="layer === 'users'" @click="changeLayer('users')"><Users :size="17" /> Người dùng</button>
          <button type="button" :aria-pressed="layer === 'tourism'" @click="changeLayer('tourism')"><Compass :size="17" /> Du lịch</button>
        </div>
        <div class="map-search-row">
          <label class="map-search"><Search :size="16" /><input v-model="search" aria-label="Tìm trên bản đồ" :placeholder="layer === 'tourism' ? 'Tìm địa điểm du lịch' : layer === 'users' ? 'Tìm tài khoản hoặc dịch vụ' : 'Tìm tài khoản, dịch vụ, địa điểm'"></label>
          <button type="button" class="admin-button" :class="{ 'map-filter-active': filtersActive }" :aria-expanded="filtersOpen" @click="filtersOpen = !filtersOpen"><SlidersHorizontal :size="16" /> Lọc</button>
        </div>
        <div v-if="filtersOpen" class="map-filter-panel">
          <template v-if="showUsers">
            <h3 v-if="layer === 'all'">Người dùng và dịch vụ</h3>
            <label>Quyền sở hữu dịch vụ
              <select v-model="ownership" @change="if (ownership === 'without') { category = ''; operating = '' }">
                <option value="">Tất cả tài khoản</option><option value="with">Có dịch vụ</option><option value="without">Chưa có dịch vụ</option>
              </select>
            </label>
            <template v-if="ownership !== 'without'">
              <label>Danh mục dịch vụ<select v-model="category"><option value="">Tất cả danh mục</option><option v-for="[id, name] in categories" :key="id" :value="id">{{ name }}</option></select></label>
              <label>Trạng thái tiếp nhận<select v-model="operating"><option value="">Tất cả trạng thái</option><option v-for="key in ['AVAILABLE', 'BUSY', 'PAUSED', 'OFFLINE']" :key="key" :value="key">{{ label(key) }}</option></select></label>
            </template>
          </template>
          <template v-if="showTourism">
            <h3 v-if="layer === 'all'">Du lịch</h3>
            <label>Trạng thái công khai<select v-model="publication"><option value="">Tất cả trạng thái</option><option v-for="key in ['PUBLISHED', 'DRAFT', 'HIDDEN']" :key="key" :value="key">{{ label(key) }}</option></select></label>
            <label>Phân loại du lịch<select v-model="placeCategory"><option value="">Tất cả phân loại</option><option v-for="[id, name] in tourismCategories" :key="id" :value="id">{{ name }}</option></select></label>
          </template>
          <button type="button" class="admin-button" @click="resetFilters">Đặt lại</button>
        </div>
        <div class="map-list-heading">
          <span>{{ visiblePins }} điểm trên bản đồ</span>
          <button type="button" :aria-expanded="listOpen" @click="listOpen = !listOpen">{{ listOpen ? 'Ẩn danh sách' : 'Danh sách' }} ({{ entries.length }})</button>
        </div>
      </div>
      <div v-if="listOpen" class="map-tool-surface map-entity-list">
        <p v-if="!entries.length">{{ store.loading ? 'Đang tải dữ liệu…' : 'Không có kết quả phù hợp.' }}</p>
        <button v-for="entry in entries" :key="entry.key" type="button" :aria-pressed="selectedKey === entry.key" @click="focus(entry)">
          <span><strong>{{ entry.title }}</strong><small>{{ subtitle(entry) }}{{ entry.kind !== 'user' && !entry.point ? ' · Chưa có tọa độ' : '' }}</small></span>
          <ChevronRight :size="16" />
        </button>
      </div>
    </aside>

    <div v-if="mapError" class="map-feedback map-tool-surface" role="alert">
      Không tải được bản đồ nền. <button class="admin-button" @click="retryMap">Thử lại</button>
    </div>
    <div v-if="store.errors.length" class="map-source-warning map-tool-surface" role="status">Chưa đồng bộ: {{ store.errors.join(', ') }}.</div>
    <div class="map-live map-tool-surface"><span :class="{ connected: store.connected }"></span>{{ liveLabel }}</div>
    <div class="map-controls map-tool-surface" aria-label="Điều khiển bản đồ">
      <button type="button" aria-label="Phóng to" title="Phóng to" @click="map?.zoomIn()"><Plus :size="18" /></button>
      <button type="button" aria-label="Thu nhỏ" title="Thu nhỏ" @click="map?.zoomOut()"><Minus :size="18" /></button>
      <button type="button" aria-label="Về Cần Thơ" title="Về Cần Thơ" @click="resetCamera"><LocateFixed :size="18" /></button>
      <button type="button" aria-label="Đồng bộ dữ liệu" title="Đồng bộ dữ liệu" :disabled="store.loading" @click="store.refresh(true)"><RefreshCw :size="17" /></button>
    </div>

    </div>

    <aside v-if="selected" ref="selectionPanel" class="map-selection map-tool-surface" :aria-label="selected.title">
      <header>
        <div><small>{{ selected.kind === 'user' ? 'Tài khoản' : subtitle(selected) }}</small><h2>{{ selected.title }}</h2></div>
        <button type="button" aria-label="Đóng thông tin" @click="closeSelection"><X :size="18" /></button>
      </header>
      <div class="map-selection-body" :key="selected.key">
        <dl v-if="selected.kind === 'service'" class="map-status-grid">
          <div><dt>Tiếp nhận</dt><dd :data-state="serviceStatus(selected.service)">{{ label(serviceStatus(selected.service)) }}</dd></div>
          <div><dt>Phê duyệt</dt><dd :data-state="selected.service.approvalStatus.toUpperCase()">{{ label(selected.service.approvalStatus) }}</dd></div>
        </dl>
        <dl v-else-if="selected.kind === 'place'" class="map-status-grid">
          <div><dt>Hoạt động</dt><dd :data-state="selected.place.profile.operation_status">{{ label(selected.place.profile.operation_status) }}</dd></div>
          <div><dt>Công khai</dt><dd :data-state="selected.place.publication_status">{{ label(selected.place.publication_status) }}</dd></div>
        </dl>
        <dl v-else class="map-status-grid">
          <div><dt>Trạng thái</dt><dd :data-state="selected.user.status.toUpperCase()">{{ label(selected.user.status) }}</dd></div>
          <div><dt>Vai trò</dt><dd>{{ selected.user.role.toUpperCase() === 'ADMIN' ? 'Quản trị viên' : 'Người dùng' }}</dd></div>
        </dl>

        <section v-if="selected.kind === 'service' || selected.kind === 'place'" class="map-info-block">
          <h3><MapPin :size="15" /> Vị trí</h3>
          <p>{{ (selected.kind === 'service' ? selected.service.address : selected.place.profile.address) || (selected.point ? 'Có điểm trên bản đồ' : 'Chưa có vị trí hiển thị') }}</p>
          <small v-if="locationTime">Báo cáo lúc {{ locationTime }}</small>
          <button v-if="routeGeometry" type="button" class="admin-button" @click="fitRoute">Xem toàn tuyến phục vụ</button>
        </section>
        <section v-else class="map-info-block">
          <h3>Dịch vụ sở hữu</h3>
          <p v-if="!byOwner.get(selected.user.id)?.length">{{ subtitle(selected) }}. Tài khoản chưa có vị trí hiển thị trên bản đồ.</p>
          <button v-for="service in byOwner.get(selected.user.id) ?? []" :key="service.id" class="map-owned-service" type="button"
            @click="category = ''; operating = ''; search = ''; focus({ kind: 'service', key: 'service:' + service.id, title: service.name, service, point: servicePoint(service) })">
            {{ service.name }} <ChevronRight :size="15" />
          </button>
        </section>

        <template v-if="selected.kind === 'service'">
          <p v-if="detailLoading" role="status">Đang tải hồ sơ dịch vụ…</p>
          <div v-else-if="detailError" class="map-info-block" role="alert">
            <p>Chưa tải được hồ sơ.</p>
            <button type="button" class="admin-button" @click="loadFacts(selected)">Thử lại</button>
          </div>
          <template v-else-if="detail">
            <section v-if="detail.hasPendingRevision || detail.suspensionReason || detail.rejectionReason" class="map-info-block map-review-block">
              <h3>Lưu ý xét duyệt</h3>
              <p v-if="detail.hasPendingRevision">Có hồ sơ thay đổi đang chờ duyệt.</p>
              <p v-if="detail.suspensionReason || detail.rejectionReason">{{ detail.suspensionReason || detail.rejectionReason }}</p>
            </section>
            <ConnectionFacts :details="detail.connectionDetails" :show-route-preview="false" grouped />
            <section v-if="detail.connectionDetails?.rideCapacity || detail.phone || detail.website" class="map-info-block">
              <h3>Liên hệ và tiếp nhận</h3>
              <dl class="map-contact">
                <div v-if="detail.connectionDetails?.rideCapacity"><dt>Sức chứa đặt xe</dt><dd>{{ detail.connectionDetails.rideCapacity }} chuyến đồng thời</dd></div>
                <div v-if="detail.phone"><dt>Điện thoại</dt><dd>{{ detail.phone }}</dd></div>
                <div v-if="detail.website"><dt>Trang web</dt><dd>{{ detail.website }}</dd></div>
              </dl>
            </section>
            <section v-if="detail.description" class="map-info-block"><h3>Giới thiệu</h3><p>{{ detail.description }}</p></section>
          </template>
        </template>
        <template v-else-if="selected.kind === 'place'">
          <section class="map-info-block">
            <h3>Giờ tham quan</h3>
            <ul v-if="selected.place.profile.opening_hours?.length">
              <li v-for="(hour, index) in selected.place.profile.opening_hours" :key="index">{{ openingHoursText(hour) }}</li>
            </ul>
            <p v-else>Chưa có giờ tham quan.</p>
          </section>
          <section v-if="selected.place.profile.summary || selected.place.profile.description" class="map-info-block">
            <h3>Giới thiệu</h3><p>{{ selected.place.profile.summary || selected.place.profile.description }}</p>
          </section>
        </template>
      </div>
      <footer><RouterLink class="admin-button map-primary" :to="link(selected)">Xem hồ sơ đầy đủ <ArrowUpRight :size="15" /></RouterLink></footer>
    </aside>
  </section>
</template>

<style scoped>
.system-map { display: grid; grid-template-columns: minmax(0, 1fr); position: relative; height: 100%; min-height: 0; isolation: isolate; overflow: hidden; background: var(--bg-surface-subtle); }

.map-workspace { position: relative; min-width: 0; min-height: 0; }
.system-map-canvas { position: absolute; inset: 0; }
.system-map-tools { position: absolute; z-index: 2; top: 16px; left: 16px; width: min(352px, calc(100% - 32px)); display: grid; gap: 8px; }
.map-tool-surface { border: 1px solid var(--border-hover); border-radius: 10px; background: var(--bg-surface); color: var(--text-main); box-shadow: 0 5px 18px #09191426; }
.map-layers, .map-search-row, .map-list-heading { display: flex; align-items: center; gap: 6px; padding: 8px; }
.map-layers { border-bottom: 1px solid var(--border-subtle); }
.map-layers button { flex: 1; min-height: 36px; display: inline-flex; align-items: center; justify-content: center; gap: 8px; border-radius: 6px; font-weight: 600; }
.map-layers button[aria-pressed=true], .map-primary { background: var(--color-primary); color: white; border-color: transparent; }
.map-primary:hover { background: var(--color-primary-hover); }
.map-search { min-width: 0; flex: 1; display: flex; gap: 8px; align-items: center; border: 1px solid var(--border-hover); border-radius: 6px; padding: 0 8px; color: var(--text-muted); }
.map-search svg { flex-shrink: 0; }
.map-search input { width: 100%; min-height: 36px; padding: 0; background: transparent; color: var(--text-main); font-size: 13px; }
.map-search:focus-within { outline: 2px solid var(--color-primary); }
.map-search input:focus-visible { outline: none; }
.map-filter-active { background: var(--color-primary-subtle); }
.map-filter-panel { display: grid; gap: 10px; padding: 10px 12px; border-block: 1px solid var(--border-subtle); }
.map-filter-panel h3 { font-size: 13px; font-weight: 600; }
.map-filter-panel label { display: grid; gap: 4px; font-size: 12px; color: var(--text-muted); }
.map-filter-panel select { width: 100%; min-height: 36px; border-radius: 6px; border: 1px solid var(--border-hover); padding: 6px 8px; color: var(--text-main); background: var(--bg-surface-subtle); }
.map-filter-panel > button { justify-self: end; }
.map-list-heading { justify-content: space-between; color: var(--text-muted); font-size: 12px; padding: 0 10px 8px; }
.map-list-heading button { color: var(--text-main); min-height: 30px; padding-inline: 6px; border-radius: 4px; font-weight: 600; }
.map-entity-list { max-height: min(48vh, 400px); overflow: auto; padding: 4px; }
.map-entity-list p { margin: 10px; color: var(--text-muted); }
.map-entity-list button, .map-owned-service { display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; padding: 8px; text-align: left; border-radius: 6px; }
.map-entity-list button small { display: block; color: var(--text-muted); font-size: 12px; }
.map-entity-list button:hover, .map-entity-list button[aria-pressed=true], .map-owned-service:hover, .map-list-heading button:hover { background: var(--bg-surface-subtle); }
.map-controls { position: absolute; z-index: 2; right: 16px; bottom: 40px; display: grid; padding: 3px; }
.has-selection .map-controls { right: 384px; }
.map-controls button, .map-selection header button { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 6px; }
.map-controls button:hover, .map-selection header button:hover { background: var(--bg-surface-subtle); }
.map-controls button:disabled { opacity: .5; }
.map-live, .map-source-warning, .map-feedback { position: absolute; z-index: 2; font-size: 12px; padding: 6px 10px; }
.map-live { left: 16px; bottom: 28px; display: flex; align-items: center; gap: 7px; }
.map-live span { width: 8px; height: 8px; border-radius: 50%; background: #b58943; }
.map-live .connected { background: #28a989; }
.map-source-warning { left: 16px; bottom: 66px; }
.map-feedback { left: 50%; top: 50%; transform: translate(-50%, -50%); display: flex; align-items: center; gap: 8px; }
.map-selection { position: absolute; z-index: 3; inset: 16px 16px auto auto; display: flex; flex-direction: column; width: 352px; height: min(620px, calc(100% - 32px)); overflow: hidden; font-size: 13px; }
.map-selection header { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; padding: 14px 16px; border-bottom: 1px solid var(--border-subtle); }
.map-selection header button { flex-shrink: 0; width: 30px; height: 30px; }
.map-selection small { color: var(--text-muted); font-size: 12px; }
.map-selection h2 { margin-top: 2px; font-weight: 650; font-size: 18px; line-height: 1.35; overflow-wrap: anywhere; }
.map-selection-body { display: grid; align-content: start; gap: 10px; flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 12px 16px; }
.map-selection footer { padding: 10px 16px; border-top: 1px solid var(--border-subtle); }
.map-selection footer a { width: 100%; justify-content: space-between; }
.map-status-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.map-status-grid div, .map-info-block { background: var(--bg-surface-subtle); border: 1px solid var(--border-subtle); border-radius: 8px; padding: 10px 12px; }
.map-status-grid dt, .map-contact dt { color: var(--text-muted); font-size: 12px; }
.map-status-grid dd { margin-top: 4px; font-weight: 650; overflow-wrap: anywhere; }
.map-status-grid dd:is([data-state="AVAILABLE"], [data-state="APPROVED"], [data-state="OPEN"], [data-state="ACTIVE"], [data-state="PUBLISHED"]) { color: var(--map-status-positive, #11695d); }
.map-status-grid dd:is([data-state="BUSY"], [data-state="PENDING"], [data-state="PAUSED"], [data-state="TEMPORARILY_CLOSED"]) { color: var(--map-status-attention, #80580d); }
:global(.dark .map-selection) { --map-status-positive: #9adfc5; --map-status-attention: #efc879; }
.map-info-block h3 { display: flex; align-items: center; gap: 6px; font-size: 14px; font-weight: 600; }
.map-info-block p, .map-info-block ul, .map-info-block small, .map-info-block > button, .map-contact { margin-top: 6px; overflow-wrap: anywhere; }
.map-info-block small { display: block; }
.map-info-block li + li, .map-contact div + div { margin-top: 6px; }
.map-owned-service { background: var(--bg-surface); }
.map-owned-service:hover { background: var(--color-primary-subtle); }
.map-review-block { border-inline-start: 3px solid var(--map-status-attention, #80580d); }
.system-map :deep(.system-map-marker) { display: grid; place-items: center; color: white; cursor: pointer; border: 0; }
.system-map :deep(.system-map-marker.is-mobile), .system-map :deep(.system-map-marker.is-place) {
  width: 34px; height: 34px; border-radius: 50%; border: 2px solid white; background: var(--marker-color); box-shadow: 0 2px 6px #0005;
}
.system-map :deep(.system-map-marker.is-place) { border-radius: 8px; }
.system-map :deep(.system-map-marker[aria-pressed=true]) { z-index: 1; outline: 2px solid var(--marker-color); outline-offset: 3px; border-radius: 10px; }
@media (max-width: 1000px) {
  .map-selection { inset: auto 10px 10px; width: auto; height: min(370px, 52%); }
  .map-selection header { padding-block: 10px; }
  .has-selection .system-map-tools { max-height: calc(48% - 20px); overflow: auto; }
  .has-selection .map-controls { right: 10px; bottom: calc(min(370px, 52%) + 22px); }
}
@media (max-width: 620px) {
  .system-map-tools { top: 10px; left: 10px; width: min(330px, calc(100% - 20px)); }
  .map-controls { right: 10px; }
  .map-entity-list { max-height: 30vh; }
}
</style>

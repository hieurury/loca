<script setup lang="ts">
/**
 * MapPage.vue — Bản đồ hệ thống Admin (Cần Thơ)
 * 
 * - Bản đồ chiếm trọn 100% diện tích làm việc, tọa độ mặc định tại TP. Cần Thơ.
 * - Đồng bộ 100% UI Marker Teardrop Pin (AuthMapPanel) và Thẻ Popover thông tin từ apps/web (GoongMap.vue).
 * - Bộ lọc đối tượng: Tất cả | Người dùng | Dịch vụ.
 * - Tự động đồng bộ màu bản đồ theo theme app (Sáng / Tối).
 * - Nhóm lọc danh mục dịch vụ chuẩn hóa từ SERVICE_CATALOG.
 */
import { ref, computed, onMounted, onBeforeUnmount, nextTick, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  Search,
  Filter,
  Plus,
  Minus,
  RotateCcw,
  RefreshCw,
  Store,
  User as UserIcon,
  ExternalLink,
  X,
  List,
  ChevronRight,
  Loader2,
  AlertTriangle,
} from 'lucide-vue-next'
import { adminService, type ServiceItem, type UserItem } from '../services/admin.service.js'
import { SERVICE_CATALOG } from '../constants/service-catalog.js'
import { getCategoryConfig } from '../constants/categories.js'
import '@goongmaps/goong-js/dist/goong-js.css'

const router = useRouter()

// ============================================================
// Cấu hình bản đồ — Mặc định tại Cần Thơ
// ============================================================
const CAN_THO_CENTER: [number, number] = [105.7824, 10.0342]
const DEFAULT_ZOOM = 13.5

const mapContainer = ref<HTMLElement | null>(null)
let mapInstance: any = null
let goongModule: any = null
let activeMarkers: any[] = []
let themeObserver: MutationObserver | null = null

const mapReady = ref(false)
const mapError = ref<string | null>(null)
const isRetrying = ref(false)
const isLoadingData = ref(false)

// ============================================================
// Dữ liệu & Bộ lọc
// ============================================================
export type EntityFilter = 'all' | 'users' | 'services'
const activeEntityFilter = ref<EntityFilter>('all')

const services = ref<ServiceItem[]>([])
const users = ref<UserItem[]>([])

const searchQuery = ref('')
const selectedCategory = ref<string>('ALL')
const selectedOperatingStatus = ref<string>('ALL')

const isFilterOpen = ref(false)
const isListOpen = ref(false)
const selectedItem = ref<{ type: 'service' | 'user'; data: any } | null>(null)

// Tọa độ mẫu quanh Cần Thơ cho người dùng
const CAN_THO_USER_POINTS: [number, number][] = [
  [105.7692, 10.0315], // ĐH Cần Thơ Khu 2
  [105.7865, 10.0340], // Bến Ninh Kiều
  [105.7780, 10.0410], // Cái Khế
  [105.7605, 10.0275], // Hưng Lợi
  [105.7720, 10.0380], // Xuân Khánh
  [105.7910, 10.0250], // Hưng Phú
  [105.7530, 10.0450], // An Hòa
  [105.7650, 10.0520], // Bình Thủy
  [105.7795, 10.0180], // Ba Láng
  [105.7480, 10.0210], // An Bình
]

interface MapUserItem extends UserItem {
  latitude: number
  longitude: number
}

const mappedUsers = computed<MapUserItem[]>(() => {
  return users.value.map((u, idx) => {
    const point = CAN_THO_USER_POINTS[idx % CAN_THO_USER_POINTS.length]
    const offset = ((u.id.charCodeAt(0) % 10) - 5) * 0.0012
    return {
      ...u,
      longitude: Number((point[0] + offset).toFixed(6)),
      latitude: Number((point[1] + offset * 0.8).toFixed(6)),
    }
  })
})

// 1. Lọc dịch vụ theo tìm kiếm & danh mục (độc lập với tab đang active)
const matchingServices = computed(() => {
  return services.value.filter(s => {
    if (searchQuery.value.trim()) {
      const q = searchQuery.value.toLowerCase().trim()
      const matchName = s.name?.toLowerCase().includes(q)
      const matchAddr = s.address?.toLowerCase().includes(q)
      const matchCat = s.categoryName?.toLowerCase().includes(q)
      if (!matchName && !matchAddr && !matchCat) return false
    }

    if (selectedCategory.value !== 'ALL') {
      const catSlug = s.categorySlug || ''
      const catName = s.categoryName || ''
      const matchCat =
        catSlug === selectedCategory.value ||
        catName.toLowerCase().includes(selectedCategory.value.toLowerCase())
      if (!matchCat) return false
    }

    if (selectedOperatingStatus.value !== 'ALL') {
      const opUpper = (s.operatingStatus || '').toUpperCase()
      if (opUpper !== selectedOperatingStatus.value) return false
    }

    return true
  })
})

// Dịch vụ có tọa độ hợp lệ để ghim lên bản đồ
const allValidGeoServices = computed(() => {
  return matchingServices.value.filter(
    s => typeof s.longitude === 'number' && typeof s.latitude === 'number' && !isNaN(s.longitude) && !isNaN(s.latitude)
  )
})

// 2. Lọc người dùng theo tìm kiếm (độc lập với tab đang active)
const matchingUsers = computed(() => {
  return mappedUsers.value.filter(u => {
    if (searchQuery.value.trim()) {
      const q = searchQuery.value.toLowerCase().trim()
      const matchName = u.fullName?.toLowerCase().includes(q)
      const matchEmail = u.email?.toLowerCase().includes(q)
      const matchPhone = u.phone?.toLowerCase().includes(q)
      if (!matchName && !matchEmail && !matchPhone) return false
    }
    return true
  })
})

// 3. Phân loại theo activeEntityFilter (all | users | services) để render lên Map & Drawer
const displayedServices = computed(() => {
  if (activeEntityFilter.value === 'users') return []
  return allValidGeoServices.value
})

const displayedUsers = computed(() => {
  if (activeEntityFilter.value === 'services') return []
  return matchingUsers.value
})

const totalActiveEntities = computed(() => {
  return displayedServices.value.length + displayedUsers.value.length
})

// ============================================================
// Đồng bộ Theme tự động
// ============================================================
function getThemedStyleUrl(): string {
  const tilesKey = import.meta.env.VITE_GOONG_MAPTILES_KEY || 'K08aFsn1NctLNmRcZQOivVE5rb9LZCwDiji2YG51'
  const isDark = document.documentElement.classList.contains('dark')
  const style = isDark ? 'goong_map_dark' : 'goong_map_web'
  return `https://tiles.goong.io/assets/${style}.json?api_key=${tilesKey}`
}

function updateMapTheme() {
  if (!mapInstance) return
  const newStyleUrl = getThemedStyleUrl()
  mapInstance.setStyle(newStyleUrl)
  mapInstance.once('style.load', () => {
    renderAllMarkers()
  })
}

function setupThemeObserver() {
  if (themeObserver) {
    themeObserver.disconnect()
  }
  themeObserver = new MutationObserver(mutations => {
    for (const mutation of mutations) {
      if (mutation.type === 'attributes' && mutation.attributeName === 'class') {
        updateMapTheme()
        break
      }
    }
  })
  themeObserver.observe(document.documentElement, { attributes: true })
}

// ============================================================
// Khởi tạo bản đồ Goong Map
// ============================================================
async function initMap() {
  mapError.value = null
  mapReady.value = false

  await nextTick()
  await new Promise(resolve => setTimeout(resolve, 50))

  if (!mapContainer.value) {
    mapError.value = 'Không tìm thấy vùng chứa bản đồ.'
    return
  }

  try {
    // @ts-ignore
    const rawGoong = await import('@goongmaps/goong-js')
    goongModule = rawGoong.default ?? rawGoong

    const tilesKey = import.meta.env.VITE_GOONG_MAPTILES_KEY || 'K08aFsn1NctLNmRcZQOivVE5rb9LZCwDiji2YG51'
    if (!tilesKey) {
      mapError.value = 'Chưa cấu hình VITE_GOONG_MAPTILES_KEY.'
      return
    }

    goongModule.accessToken = tilesKey

    mapInstance = new goongModule.Map({
      container: mapContainer.value,
      style: getThemedStyleUrl(),
      center: CAN_THO_CENTER,
      zoom: DEFAULT_ZOOM,
      attributionControl: false,
    })

    mapInstance.on('load', () => {
      mapReady.value = true
      mapInstance.resize()
      renderAllMarkers()
    })

    mapInstance.on('error', (e: any) => {
      console.warn('Goong Map notice:', e)
    })

    window.addEventListener('resize', handleResize)
    setupThemeObserver()
  } catch (err: any) {
    console.error('Lỗi khởi tạo Goong Map:', err)
    mapError.value = `Không thể tải bản đồ: ${err.message || 'Lỗi không xác định'}`
  }
}

function handleResize() {
  if (mapInstance) {
    mapInstance.resize()
  }
}

// ============================================================
// RENDER MARKER & POPUP CHUẨN AuthMapPanel & GoongMap (User Web)
// ============================================================
function clearMarkers() {
  activeMarkers.forEach(m => m.remove())
  activeMarkers = []
}

function renderAllMarkers() {
  if (!mapInstance || !goongModule || !mapReady.value) return

  clearMarkers()

  // 1. Render Service Markers
  displayedServices.value.forEach(svc => {
    renderServiceMarker(svc)
  })

  // 2. Render User Markers
  displayedUsers.value.forEach(user => {
    renderUserMarker(user)
  })
}

function truncateString(str: string, maxLen = 14): string {
  if (!str) return ''
  return str.length > maxLen ? str.slice(0, maxLen - 1) + '…' : str
}

function safeImageUrl(url?: string | null): string {
  if (!url) return ''
  const trimmed = url.trim()
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return trimmed
  }
  return ''
}

/**
 * Render chuỗi SVG cho Service Marker theo chuẩn Base duy nhất của AuthMapPanel.vue:
 * - Kích thước 34x44, tỷ lệ ghim Teardrop thon gọn: M 17,42.5 ...
 * - Thân ghim mang màu nhận diện của từng danh mục
 * - Viền trắng sắc nét (#FFFFFF, 2.4px)
 * - Tâm có vòng tròn màu trắng đặc (R=9)
 * - Icon vector đại diện danh mục sắc nét ở tâm
 */
function renderServicePinSvg(service: ServiceItem, filterId: string): string {
  const catConfig = getCategoryConfig(service.categorySlug)
  const color = catConfig.color || '#0F6E56'

  return `
    <svg width="34" height="44" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg" class="loca-svc-pin-svg">
      <defs>
        <filter id="${filterId}" x="-25%" y="-15%" width="150%" height="135%">
          <feDropShadow dx="0" dy="2.6" stdDeviation="2.2" flood-color="#000000" flood-opacity="0.28"/>
        </filter>
      </defs>
      <path
        d="M 17,42.5 C 17,42.5 2.5,26.5 2.5,15.5 A 14.5,14.5 0 1,1 31.5,15.5 C 31.5,26.5 17,42.5 17,42.5 Z"
        fill="${color}"
        stroke="#FFFFFF"
        stroke-width="2.4"
        stroke-linecap="round"
        stroke-linejoin="round"
        filter="url(#${filterId})"
      />
      <circle cx="17" cy="15.5" r="9" fill="#FFFFFF"/>
      <g transform="translate(9.5, 8)" style="color: ${color};">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
          ${catConfig.svgInnerPath}
        </svg>
      </g>
    </svg>
  `
}

/**
 * Render HTML cho Thẻ Popover chi tiết dịch vụ đồng bộ 100% với GoongMap.vue:
 * Cover Background, Badges, Avatar, Name, Description, Address, Phone, và Nút hành động.
 */
function renderServicePopupHtml(service: ServiceItem): string {
  const catConfig = getCategoryConfig(service.categorySlug)
  const avatar = safeImageUrl(service.avatarUrl) || safeImageUrl(catConfig.avatarDefault) || ''
  const cover = safeImageUrl(service.coverImageUrl) || safeImageUrl(catConfig.coverDefault) || ''
  const isOpen = (service.operatingStatus || '').toLowerCase() === 'available'
  const safeName = escapeHtml(service.name)
  const safeAddress = escapeHtml(service.address || 'Khu vực Cần Thơ')
  const safePhone = escapeHtml(service.phone || '')
  const safeDesc = escapeHtml(service.description || 'Cơ sở cung cấp dịch vụ chất lượng trên nền tảng LOCA.')
  const safeShortName = escapeHtml(catConfig.shortName)
  const safeServiceId = escapeHtml(service.id)
  const coverStyle = cover ? `background-image: url('${cover}');` : 'background: #0F172A;'

  return `
    <div class="loca-svc-popup-card">
      <div class="loca-svc-popup-cover" style="${coverStyle}">
        <div class="loca-svc-popup-cover-overlay"></div>
        <div class="loca-svc-popup-badges">
          <span class="loca-svc-cat-badge" style="background-color: ${escapeHtml(catConfig.color)};">
            ${safeShortName}
          </span>
          <span class="loca-svc-status-badge ${isOpen ? 'is-open' : 'is-closed'}">
            <span class="loca-svc-status-dot"></span>
            <span>${isOpen ? 'Đang mở' : 'Tạm dừng'}</span>
          </span>
        </div>
      </div>

      <div class="loca-svc-popup-content">
        <div class="loca-svc-popup-header-row">
          ${avatar ? `<img src="${avatar}" class="loca-svc-popup-avatar" alt="${safeName}" />` : ''}
          <div class="loca-svc-popup-info">
            <h4 class="loca-svc-popup-name" title="${safeName}">${safeName}</h4>
            <div class="loca-svc-popup-meta-row">
              <span class="text-[11px] text-[var(--text-muted)]">${safeShortName}</span>
            </div>
          </div>
        </div>

        <p class="loca-svc-popup-desc">${safeDesc}</p>

        <div class="loca-svc-popup-details">
          <div class="loca-svc-popup-detail-row">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="loca-svc-popup-icon"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
            <span class="loca-svc-popup-address" title="${safeAddress}">${safeAddress}</span>
          </div>
          ${safePhone ? `
          <div class="loca-svc-popup-detail-row">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="loca-svc-popup-icon"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
            <span class="loca-svc-popup-phone">${safePhone}</span>
          </div>` : ''}
        </div>

        <a href="/services/${safeServiceId}" class="loca-svc-popup-action-btn">
          <span>Xem chi tiết cơ sở</span>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </a>
      </div>
    </div>
  `
}

function renderServiceMarker(service: ServiceItem) {
  const lng = service.longitude!
  const lat = service.latitude!
  const filterId = `loca-svc-sh-${service.id}`

  const root = document.createElement('div')
  root.className = 'loca-map-marker-anchor loca-svc-marker-root'
  root.style.width = '34px'
  root.style.height = '44px'

  const inner = document.createElement('div')
  inner.className = 'loca-svc-marker-inner'

  inner.innerHTML = `
    <div class="loca-svc-ground-shadow"></div>
    <div class="loca-svc-pin-wrap">
      ${renderServicePinSvg(service, filterId)}
    </div>
    <div class="loca-svc-label-pill">
      <span class="loca-svc-label-text">${escapeHtml(truncateString(service.name, 16))}</span>
    </div>
  `

  root.appendChild(inner)

  root.addEventListener('mouseenter', () => {
    inner.classList.add('is-target-focus')
  })
  root.addEventListener('mouseleave', () => {
    inner.classList.remove('is-target-focus')
  })

  const popup = new goongModule.Popup({
    offset: 52,
    closeButton: true,
    className: 'loca-service-popup',
  }).setHTML(renderServicePopupHtml(service))

  const marker = new goongModule.Marker({
    element: root,
    anchor: 'bottom',
    draggable: false,
  })
    .setLngLat([lng, lat])
    .setPopup(popup)
    .addTo(mapInstance)

  root.addEventListener('click', (ev) => {
    ev.stopPropagation()
    selectedItem.value = { type: 'service', data: service }
  })

  activeMarkers.push(marker)
}

/**
 * Render chuỗi SVG cho User Marker đồng bộ chuẩn AuthMapPanel:
 * Teardrop Pin màu xanh dương #2563EB, viền trắng, tâm tròn trắng, icon User
 */
function renderUserPinSvg(user: MapUserItem, filterId: string): string {
  const pinColor = '#2563EB'

  return `
    <svg width="34" height="44" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg" class="loca-other-user-pin-svg">
      <defs>
        <filter id="${filterId}" x="-25%" y="-15%" width="150%" height="135%">
          <feDropShadow dx="0" dy="2.6" stdDeviation="2.2" flood-color="#000000" flood-opacity="0.28"/>
        </filter>
      </defs>
      <path
        d="M 17,42.5 C 17,42.5 2.5,26.5 2.5,15.5 A 14.5,14.5 0 1,1 31.5,15.5 C 31.5,26.5 17,42.5 17,42.5 Z"
        fill="${pinColor}"
        stroke="#FFFFFF"
        stroke-width="2.4"
        stroke-linecap="round"
        stroke-linejoin="round"
        filter="url(#${filterId})"
      />
      <circle cx="17" cy="15.5" r="9" fill="#FFFFFF"/>
      <g transform="translate(9.5, 8)" style="color: ${pinColor};">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
          <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/>
          <circle cx="12" cy="7" r="4"/>
        </svg>
      </g>
    </svg>
  `
}

/**
 * Render HTML cho Thẻ Popover chi tiết người dùng
 */
function renderUserPopupHtml(user: MapUserItem): string {
  const safeName = escapeHtml(user.fullName || 'Người dùng LOCA')
  const safeEmail = escapeHtml(user.email || '')
  const safePhone = escapeHtml(user.phone || '')
  const safeRole = translateUserRole(user.role)
  const safeUserId = escapeHtml(user.id)
  const avatar = safeImageUrl(user.avatarUrl)

  return `
    <div class="loca-svc-popup-card">
      <div class="loca-svc-popup-cover" style="background: linear-gradient(135deg, #1E3A8A 0%, #3B82F6 100%);">
        <div class="loca-svc-popup-cover-overlay"></div>
        <div class="loca-svc-popup-badges">
          <span class="loca-svc-cat-badge" style="background-color: #2563EB;">
            ${safeRole}
          </span>
          <span class="loca-svc-status-badge is-open">
            <span class="loca-svc-status-dot" style="background-color: #38BDF8; box-shadow: 0 0 5px #38BDF8;"></span>
            <span>Cần Thơ</span>
          </span>
        </div>
      </div>

      <div class="loca-svc-popup-content">
        <div class="loca-svc-popup-header-row">
          ${avatar 
            ? `<img src="${avatar}" class="loca-svc-popup-avatar" alt="${safeName}" />` 
            : `<div class="loca-svc-popup-avatar flex items-center justify-center bg-blue-100 text-blue-700 font-bold text-sm">
                ${safeName.charAt(0).toUpperCase()}
               </div>`
          }
          <div class="loca-svc-popup-info">
            <h4 class="loca-svc-popup-name" title="${safeName}">${safeName}</h4>
            <div class="loca-svc-popup-meta-row">
              <span class="text-[11px] text-[var(--text-muted)]">${safeRole}</span>
            </div>
          </div>
        </div>

        <div class="loca-svc-popup-details">
          ${safeEmail ? `
          <div class="loca-svc-popup-detail-row">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="loca-svc-popup-icon"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
            <span class="loca-svc-popup-address" title="${safeEmail}">${safeEmail}</span>
          </div>` : ''}
          ${safePhone ? `
          <div class="loca-svc-popup-detail-row">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="loca-svc-popup-icon"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
            <span class="loca-svc-popup-phone">${safePhone}</span>
          </div>` : ''}
        </div>

        <a href="/users/${safeUserId}" class="loca-svc-popup-action-btn" style="background-color: #2563EB;">
          <span>Xem hồ sơ người dùng</span>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </a>
      </div>
    </div>
  `
}

function renderUserMarker(user: MapUserItem) {
  const lng = user.longitude
  const lat = user.latitude
  const filterId = `loca-usr-sh-${user.id}`

  const root = document.createElement('div')
  root.className = 'loca-map-marker-anchor loca-svc-marker-root'
  root.style.width = '34px'
  root.style.height = '44px'

  const inner = document.createElement('div')
  inner.className = 'loca-svc-marker-inner'

  inner.innerHTML = `
    <div class="loca-svc-ground-shadow"></div>
    <div class="loca-svc-pin-wrap">
      ${renderUserPinSvg(user, filterId)}
    </div>
    <div class="loca-svc-label-pill" style="background: rgba(30, 58, 138, 0.92);">
      <span class="loca-svc-label-text">${escapeHtml(truncateString(user.fullName || 'Người dùng', 14))}</span>
    </div>
  `

  root.appendChild(inner)

  root.addEventListener('mouseenter', () => {
    inner.classList.add('is-target-focus')
  })
  root.addEventListener('mouseleave', () => {
    inner.classList.remove('is-target-focus')
  })

  const popup = new goongModule.Popup({
    offset: 52,
    closeButton: true,
    className: 'loca-service-popup',
  }).setHTML(renderUserPopupHtml(user))

  const marker = new goongModule.Marker({
    element: root,
    anchor: 'bottom',
    draggable: false,
  })
    .setLngLat([lng, lat])
    .setPopup(popup)
    .addTo(mapInstance)

  root.addEventListener('click', (ev) => {
    ev.stopPropagation()
    selectedItem.value = { type: 'user', data: user }
  })

  activeMarkers.push(marker)
}

function escapeHtml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function translateUserRole(role: string): string {
  const r = (role || '').toUpperCase()
  if (r === 'ADMIN') return 'Quản trị viên'
  if (r === 'PROVIDER') return 'Nhà cung cấp'
  return 'Khách hàng'
}

// ============================================================
// Tải dữ liệu từ Backend
// ============================================================
async function loadData() {
  isLoadingData.value = true
  try {
    const [svcRes, userRes] = await Promise.all([
      adminService.getServices({ limit: 100 }).catch(() => ({ data: [] })),
      adminService.getUsers({ limit: 100 }).catch(() => ({ data: [] })),
    ])
    services.value = svcRes.data || []
    users.value = userRes.data || []

    if (mapReady.value) {
      renderAllMarkers()
    }
  } catch (err) {
    console.error('Không thể tải dữ liệu bản đồ:', err)
  } finally {
    isLoadingData.value = false
  }
}

watch([activeEntityFilter, displayedServices, displayedUsers], () => {
  if (mapReady.value) {
    renderAllMarkers()
  }
})

function focusEntity(item: { type: 'service' | 'user'; data: any }) {
  selectedItem.value = item
  const lng = item.data.longitude
  const lat = item.data.latitude
  if (lng && lat && mapInstance) {
    mapInstance.flyTo({
      center: [lng, lat],
      zoom: 15.5,
      essential: true,
      duration: 1000,
    })
  }
}

function zoomIn() {
  if (mapInstance) mapInstance.zoomIn()
}
function zoomOut() {
  if (mapInstance) mapInstance.zoomOut()
}
function resetViewCanTho() {
  if (mapInstance) {
    mapInstance.flyTo({ center: CAN_THO_CENTER, zoom: DEFAULT_ZOOM, duration: 800 })
  }
}

async function retryInit() {
  if (mapInstance) {
    mapInstance.remove()
    mapInstance = null
  }
  isRetrying.value = true
  await initMap()
  await loadData()
  isRetrying.value = false
}

onMounted(async () => {
  await initMap()
  await loadData()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
  if (themeObserver) {
    themeObserver.disconnect()
    themeObserver = null
  }
  clearMarkers()
  if (mapInstance) {
    mapInstance.remove()
    mapInstance = null
  }
})
</script>

<template>
  <!-- Wrapper chính: 100% diện tích, view mặc định Cần Thơ -->
  <div class="relative w-full h-full select-none overflow-hidden bg-[var(--bg-app)]">

    <!-- ============================================================
         1. BẢN ĐỒ TOÀN MÀN HÌNH (LỚP NỀN DƯỚI CÙNG)
         ============================================================ -->
    <div
      ref="mapContainer"
      class="absolute inset-0 w-full h-full"
      style="z-index: 0;"
    />

    <!-- ============================================================
         2. OVERLAY LOADING & LỖI
         ============================================================ -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition duration-200 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="!mapReady && !mapError"
        class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[var(--bg-app)]"
        style="z-index: 10;"
      >
        <Loader2 class="w-8 h-8 animate-spin text-[#0F6E56]" />
        <p class="text-xs text-[var(--text-muted)] font-medium">Đang tải bản đồ Cần Thơ...</p>
      </div>
    </Transition>

    <div
      v-if="mapError"
      class="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center bg-[var(--bg-app)]"
      style="z-index: 15;"
    >
      <AlertTriangle class="w-10 h-10 text-amber-500" />
      <div>
        <p class="text-sm font-semibold text-[var(--text-main)] mb-1">Không thể nạp bản đồ Goong</p>
        <p class="text-xs text-[var(--text-muted)] max-w-sm">{{ mapError }}</p>
      </div>
      <button
        type="button"
        class="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium bg-[#0F6E56] text-white hover:bg-[#08503E] transition-colors cursor-pointer"
        :disabled="isRetrying"
        @click="retryInit"
      >
        <RefreshCw class="w-3.5 h-3.5" :class="isRetrying && 'animate-spin'" />
        {{ isRetrying ? 'Đang thử lại...' : 'Thử lại' }}
      </button>
    </div>

    <!-- ============================================================
         3. FLOATING TOP-LEFT: BỘ LỌC ĐỐI TƯỢNG VÀ THANH TÌM KIẾM
         ============================================================ -->
    <div
      class="absolute top-4 left-4 z-20 flex flex-col gap-2 max-w-[calc(100vw-2rem)] sm:max-w-md w-full pointer-events-none"
    >
      <!-- Hàng 1: Switch Đối tượng (Tất cả / Người dùng / Dịch vụ) -->
      <div class="flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--border-subtle)] shadow-md pointer-events-auto">
        <button
          type="button"
          :class="[
            'flex-1 py-1.5 px-3 rounded text-xs font-semibold transition-all duration-150 cursor-pointer text-center',
            activeEntityFilter === 'all'
              ? 'bg-[#0F6E56] text-white shadow-xs'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)]',
          ]"
          @click="activeEntityFilter = 'all'"
        >
          Tất cả ({{ allValidGeoServices.length + matchingUsers.length }})
        </button>
        <button
          type="button"
          :class="[
            'flex-1 py-1.5 px-3 rounded text-xs font-semibold transition-all duration-150 cursor-pointer text-center flex items-center justify-center gap-1.5',
            activeEntityFilter === 'users'
              ? 'bg-[#2563EB] text-white shadow-xs'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)]',
          ]"
          @click="activeEntityFilter = 'users'"
        >
          <UserIcon class="w-3.5 h-3.5" />
          <span>Người dùng ({{ matchingUsers.length }})</span>
        </button>
        <button
          type="button"
          :class="[
            'flex-1 py-1.5 px-3 rounded text-xs font-semibold transition-all duration-150 cursor-pointer text-center flex items-center justify-center gap-1.5',
            activeEntityFilter === 'services'
              ? 'bg-[#0F6E56] text-white shadow-xs'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)]',
          ]"
          @click="activeEntityFilter = 'services'"
        >
          <Store class="w-3.5 h-3.5" />
          <span>Dịch vụ ({{ allValidGeoServices.length }})</span>
        </button>
      </div>

      <!-- Hàng 2: Tìm kiếm + Lọc danh mục + Drawer danh sách -->
      <div class="flex items-center gap-1.5 p-1.5 rounded-lg bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--border-subtle)] shadow-md pointer-events-auto">
        <div class="relative flex-1 min-w-0">
          <Search class="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
          <input
            v-model="searchQuery"
            type="text"
            :placeholder="activeEntityFilter === 'users' ? 'Tìm theo tên, email, sđt người dùng...' : 'Tìm cơ sở, danh mục, người dùng...'"
            class="w-full pl-8 pr-3 py-1.5 bg-[var(--bg-app)] text-[var(--text-main)] text-xs rounded border border-[var(--border-subtle)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#0F6E56]"
          />
          <button
            v-if="searchQuery"
            type="button"
            class="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-main)]"
            @click="searchQuery = ''"
          >
            <X class="w-3.5 h-3.5" />
          </button>
        </div>

        <!-- Nút Lọc Danh mục & Vận hành -->
        <button
          type="button"
          :class="[
            'inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium border transition-colors cursor-pointer shrink-0',
            isFilterOpen || selectedCategory !== 'ALL' || selectedOperatingStatus !== 'ALL'
              ? 'bg-[#0F6E56] text-white border-[#0F6E56]'
              : 'bg-[var(--bg-app)] text-[var(--text-main)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-subtle)]',
          ]"
          title="Bộ lọc danh mục"
          @click="isFilterOpen = !isFilterOpen"
        >
          <Filter class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">Lọc</span>
          <span
            v-if="selectedCategory !== 'ALL' || selectedOperatingStatus !== 'ALL'"
            class="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block ml-0.5"
          />
        </button>

        <!-- Nút Toggle Drawer danh sách -->
        <button
          type="button"
          :class="[
            'inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-medium border transition-colors cursor-pointer shrink-0',
            isListOpen
              ? 'bg-[#0F6E56] text-white border-[#0F6E56]'
              : 'bg-[var(--bg-app)] text-[var(--text-main)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-subtle)]',
          ]"
          title="Danh sách mục trên bản đồ"
          @click="isListOpen = !isListOpen"
        >
          <List class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">{{ totalActiveEntities }}</span>
        </button>
      </div>

      <!-- Popover Bộ lọc Danh mục & Vận hành -->
      <Transition
        enter-active-class="transition duration-150 ease-out"
        enter-from-class="opacity-0 -translate-y-2"
        enter-to-class="opacity-100 translate-y-0"
        leave-active-class="transition duration-100 ease-in"
        leave-from-class="opacity-100 translate-y-0"
        leave-to-class="opacity-0 -translate-y-2"
      >
        <div
          v-if="isFilterOpen"
          class="p-3 rounded-lg bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--border-subtle)] shadow-lg flex flex-col gap-2.5 pointer-events-auto"
        >
          <div class="flex items-center justify-between pb-1.5 border-b border-[var(--border-subtle)]">
            <span class="text-xs font-semibold text-[var(--text-main)]">Nhóm lọc danh mục</span>
            <button
              type="button"
              class="text-[11px] text-[var(--text-muted)] hover:text-[#0F6E56] cursor-pointer"
              @click="selectedCategory = 'ALL'; selectedOperatingStatus = 'ALL'; searchQuery = ''"
            >
              Đặt lại
            </button>
          </div>

          <!-- Lọc danh mục chuẩn hóa từ SERVICE_CATALOG -->
          <div>
            <label class="block text-[11px] font-medium text-[var(--text-muted)] mb-1.5">Danh mục dịch vụ</label>
            <div class="grid grid-cols-2 gap-1 max-h-44 overflow-y-auto pr-1">
              <button
                type="button"
                :class="[
                  'px-2 py-1 rounded text-[11px] font-medium text-left truncate transition-colors cursor-pointer border',
                  selectedCategory === 'ALL'
                    ? 'bg-[#0F6E56] text-white border-[#0F6E56]'
                    : 'bg-[var(--bg-app)] text-[var(--text-main)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-subtle)]',
                ]"
                @click="selectedCategory = 'ALL'"
              >
                Tất cả danh mục
              </button>
              <button
                v-for="cat in SERVICE_CATALOG"
                :key="cat.slug"
                type="button"
                :class="[
                  'px-2 py-1 rounded text-[11px] font-medium text-left truncate transition-colors cursor-pointer border',
                  selectedCategory === cat.slug
                    ? 'bg-[#0F6E56] text-white border-[#0F6E56]'
                    : 'bg-[var(--bg-app)] text-[var(--text-main)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-subtle)]',
                ]"
                @click="selectedCategory = cat.slug"
              >
                {{ cat.name }}
              </button>
            </div>
          </div>

          <!-- Trạng thái vận hành -->
          <div>
            <label class="block text-[11px] font-medium text-[var(--text-muted)] mb-1">Trạng thái vận hành</label>
            <div class="grid grid-cols-3 gap-1">
              <button
                v-for="op in [
                  { id: 'ALL', label: 'Tất cả' },
                  { id: 'AVAILABLE', label: 'Đang mở' },
                  { id: 'PAUSED', label: 'Tạm dừng' },
                ]"
                :key="op.id"
                type="button"
                :class="[
                  'px-2 py-1 rounded text-[11px] font-medium text-center truncate transition-colors cursor-pointer border',
                  selectedOperatingStatus === op.id
                    ? 'bg-[#0F6E56] text-white border-[#0F6E56]'
                    : 'bg-[var(--bg-app)] text-[var(--text-main)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-subtle)]',
                ]"
                @click="selectedOperatingStatus = op.id"
              >
                {{ op.label }}
              </button>
            </div>
          </div>
        </div>
      </Transition>

      <!-- Panel danh sách nhanh các mục trên bản đồ -->
      <Transition
        enter-active-class="transition duration-150 ease-out"
        enter-from-class="opacity-0 -translate-y-2"
        enter-to-class="opacity-100 translate-y-0"
        leave-active-class="transition duration-100 ease-in"
        leave-from-class="opacity-100 translate-y-0"
        leave-to-class="opacity-0 -translate-y-2"
      >
        <div
          v-if="isListOpen"
          class="max-h-80 overflow-y-auto p-2 rounded-lg bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--border-subtle)] shadow-lg flex flex-col gap-1 pointer-events-auto"
        >
          <div class="flex items-center justify-between px-2 py-1 border-b border-[var(--border-subtle)] mb-1">
            <span class="text-xs font-semibold text-[var(--text-main)]">
              Danh sách hiển thị ({{ totalActiveEntities }})
            </span>
            <button
              type="button"
              class="text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              @click="isListOpen = false"
            >
              <X class="w-3.5 h-3.5" />
            </button>
          </div>

          <div
            v-if="!totalActiveEntities"
            class="p-4 text-center text-xs text-[var(--text-muted)]"
          >
            Không có đối tượng nào phù hợp với bộ lọc hiện tại.
          </div>

          <!-- Danh sách Dịch vụ -->
          <div
            v-for="s in displayedServices"
            :key="'svc-' + s.id"
            :class="[
              'p-2 rounded cursor-pointer transition-colors border text-left flex items-start justify-between gap-2',
              selectedItem?.type === 'service' && selectedItem?.data.id === s.id
                ? 'bg-[#0F6E56]/10 border-[#0F6E56]'
                : 'bg-[var(--bg-app)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-subtle)]',
            ]"
            @click="focusEntity({ type: 'service', data: s })"
          >
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full bg-[#0F6E56] shrink-0" />
                <p class="text-xs font-semibold text-[var(--text-main)] truncate">{{ s.name }}</p>
              </div>
              <p class="text-[10px] text-[var(--text-muted)] truncate mt-0.5">{{ s.address || 'Khu vực Cần Thơ' }}</p>
            </div>
            <router-link
              :to="`/services/${s.id}`"
              class="p-1 rounded text-[var(--text-muted)] hover:text-[#0F6E56] hover:bg-[var(--bg-surface)] shrink-0"
              title="Xem trang chi tiết"
              @click.stop
            >
              <ExternalLink class="w-3 h-3" />
            </router-link>
          </div>

          <!-- Danh sách Người dùng -->
          <div
            v-for="u in displayedUsers"
            :key="'usr-' + u.id"
            :class="[
              'p-2 rounded cursor-pointer transition-colors border text-left flex items-start justify-between gap-2',
              selectedItem?.type === 'user' && selectedItem?.data.id === u.id
                ? 'bg-[#2563EB]/10 border-[#2563EB]'
                : 'bg-[var(--bg-app)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-subtle)]',
            ]"
            @click="focusEntity({ type: 'user', data: u })"
          >
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <span class="w-2 h-2 rounded-full bg-[#2563EB] shrink-0" />
                <p class="text-xs font-semibold text-[var(--text-main)] truncate">{{ u.fullName || 'Người dùng LOCA' }}</p>
              </div>
              <p class="text-[10px] text-[var(--text-muted)] truncate mt-0.5">{{ u.email || u.phone || 'Cần Thơ' }}</p>
            </div>
            <router-link
              :to="`/users/${u.id}`"
              class="p-1 rounded text-[var(--text-muted)] hover:text-[#2563EB] hover:bg-[var(--bg-surface)] shrink-0"
              title="Xem hồ sơ người dùng"
              @click.stop
            >
              <ExternalLink class="w-3 h-3" />
            </router-link>
          </div>
        </div>
      </Transition>
    </div>

    <!-- ============================================================
         4. FLOATING BOTTOM-RIGHT: ĐIỀU HƯỚNG BẢN ĐỒ & RESET CẦN THƠ
         ============================================================ -->
    <div
      class="absolute bottom-6 right-4 z-20 flex flex-col gap-1.5 pointer-events-auto"
    >
      <div class="flex flex-col rounded-lg bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--border-subtle)] shadow-md overflow-hidden">
        <button
          type="button"
          class="p-2 text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] transition-colors border-b border-[var(--border-subtle)] cursor-pointer"
          title="Phóng to"
          @click="zoomIn"
        >
          <Plus class="w-4 h-4" />
        </button>
        <button
          type="button"
          class="p-2 text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
          title="Thu nhỏ"
          @click="zoomOut"
        >
          <Minus class="w-4 h-4" />
        </button>
      </div>

      <button
        type="button"
        class="p-2 rounded-lg bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--border-subtle)] shadow-md text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
        title="Về trung tâm Cần Thơ"
        @click="resetViewCanTho"
      >
        <RotateCcw class="w-4 h-4" />
      </button>

      <button
        type="button"
        class="p-2 rounded-lg bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--border-subtle)] shadow-md text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
        :class="isLoadingData && 'text-[#0F6E56]'"
        title="Tải lại dữ liệu"
        :disabled="isLoadingData"
        @click="loadData"
      >
        <RefreshCw class="w-4 h-4" :class="isLoadingData && 'animate-spin'" />
      </button>
    </div>

    <!-- ============================================================
         5. FLOATING BOTTOM-LEFT: CHÚ THÍCH PHÂN LOẠI
         ============================================================ -->
    <div
      class="absolute bottom-6 left-4 z-20 flex flex-col gap-2 max-w-xs pointer-events-auto"
    >
      <div class="flex items-center gap-3 px-3 py-1.5 rounded-lg bg-[var(--bg-surface)]/90 backdrop-blur-md border border-[var(--border-subtle)] shadow-md text-[11px]">
        <div class="flex items-center gap-1.5">
          <span class="w-2.5 h-2.5 rounded-full bg-[#0F6E56]" />
          <span class="text-[var(--text-main)] font-medium">Dịch vụ ({{ allValidGeoServices.length }})</span>
        </div>
        <div class="flex items-center gap-1.5">
          <span class="w-2.5 h-2.5 rounded-full bg-[#2563EB]" />
          <span class="text-[var(--text-main)] font-medium">Người dùng ({{ matchingUsers.length }})</span>
        </div>
      </div>
    </div>

  </div>
</template>

<style>
/* ==========================================================================
   CSS ĐỒNG BỘ 100% TỪ GOONGMAP.VUE (APPS/WEB)
   - Teardrop Drop Pin Marker (AuthMapPanel)
   - Ground Shadow
   - Label Pill
   - Service & User Popover Cards
   ========================================================================== */

/* 1. MARKER ROOT & INNER */
.loca-map-marker-anchor {
  position: absolute !important;
  top: 0 !important;
  left: 0 !important;
  width: 34px !important;
  height: 44px !important;
  display: flex !important;
  align-items: flex-end !important;
  justify-content: center !important;
  cursor: pointer !important;
  user-select: none !important;
  pointer-events: auto !important;
  will-change: transform !important;
  z-index: 10 !important;
}

.loca-svc-marker-inner {
  position: relative;
  width: 34px;
  height: 44px;
  display: flex;
  flex-direction: column;
  align-items: center;
  transform: translateY(0) scale(1);
  transition: transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1);
  transform-origin: 50% 100%;
}

.loca-svc-marker-inner.is-target-focus {
  transform: scale(1.15) translateY(-3px) !important;
  z-index: 35 !important;
}

.loca-svc-pin-wrap {
  position: relative;
  z-index: 3;
  width: 34px;
  height: 44px;
  display: block;
}

.loca-svc-pin-svg,
.loca-other-user-pin-svg {
  width: 34px;
  height: 44px;
  display: block;
}

/* 2. GROUND SHADOW */
.loca-svc-ground-shadow {
  position: absolute;
  bottom: -2px;
  left: 50%;
  transform: translateX(-50%);
  width: 14px;
  height: 4px;
  border-radius: 9999px;
  background: rgba(0, 0, 0, 0.35);
  filter: blur(1.2px);
  z-index: 1;
  transition: transform 0.25s ease, opacity 0.25s ease;
}

.loca-svc-marker-inner.is-target-focus .loca-svc-ground-shadow {
  transform: translateX(-50%) scale(0.75);
  opacity: 0.2;
}

/* 3. LABEL PILL DƯỚI CHÂN GHIM */
.loca-svc-label-pill {
  position: absolute;
  top: 42px;
  left: 50%;
  transform: translateX(-50%);
  padding: 2px 7px;
  border-radius: 6px;
  white-space: nowrap;
  font-family: inherit;
  font-size: 10px;
  font-weight: 600;
  z-index: 5;
  transition: all 0.28s cubic-bezier(0.34, 1.56, 0.64, 1);
  background: rgba(15, 23, 42, 0.9);
  color: #FFFFFF;
  border: 1px solid rgba(255, 255, 255, 0.15);
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.35);
  pointer-events: none;
}

.loca-svc-marker-inner.is-target-focus .loca-svc-label-pill {
  transform: translateX(-50%) scale(1.08) translateY(2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45);
  border-color: rgba(255, 255, 255, 0.35);
  color: #FFFFFF;
}

/* 4. POPOVER CONTAINER & CARD CHI TIẾT (GOONG MAP) */
.loca-service-popup .mapboxgl-popup-content,
.loca-service-popup .goongjs-popup-content {
  border-radius: 16px !important;
  background: transparent !important;
  padding: 0 !important;
  box-shadow: none !important;
  border: none !important;
  overflow: visible !important;
  width: auto !important;
}

.loca-service-popup .mapboxgl-popup-close-button,
.loca-service-popup .goongjs-popup-close-button {
  font-size: 14px !important;
  width: 22px !important;
  height: 22px !important;
  background: rgba(0, 0, 0, 0.65) !important;
  color: #FFFFFF !important;
  border-radius: 9999px !important;
  top: 6px !important;
  right: 6px !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  border: 1px solid rgba(255, 255, 255, 0.25) !important;
  cursor: pointer !important;
  z-index: 10 !important;
  transition: all 0.2s ease !important;
  padding: 0 !important;
  line-height: 1 !important;
}

.loca-service-popup .mapboxgl-popup-close-button:hover,
.loca-service-popup .goongjs-popup-close-button:hover {
  background: rgba(0, 0, 0, 0.85) !important;
  transform: scale(1.1) !important;
}

.loca-service-popup .mapboxgl-popup-tip,
.loca-service-popup .goongjs-popup-tip {
  border-top-color: var(--bg-surface) !important;
}

.loca-svc-popup-card {
  width: 260px;
  background: var(--bg-surface);
  color: var(--text-main);
  border-radius: 16px;
  border: 1px solid var(--border-subtle);
  overflow: hidden;
  font-family: inherit;
  box-shadow: 0 16px 36px rgba(0, 0, 0, 0.35), 0 0 0 1px rgba(255, 255, 255, 0.05);
}

.loca-svc-popup-cover {
  position: relative;
  width: 100%;
  height: 82px;
  background-size: cover;
  background-position: center;
  background-color: #0F172A;
}

.loca-svc-popup-cover-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.72) 100%);
}

.loca-svc-popup-badges {
  position: absolute;
  top: 8px;
  left: 8px;
  display: flex;
  align-items: center;
  gap: 5px;
  z-index: 2;
}

.loca-svc-cat-badge {
  padding: 2.5px 7px;
  border-radius: 6px;
  font-size: 9.5px;
  font-weight: 700;
  color: #FFFFFF;
  letter-spacing: -0.01em;
  box-shadow: 0 2px 5px rgba(0,0,0,0.35);
}

.loca-svc-status-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2.5px 6.5px;
  border-radius: 6px;
  font-size: 9px;
  font-weight: 600;
  background: rgba(15, 23, 42, 0.75);
  backdrop-filter: blur(4px);
  color: #F8FAFC;
}

.loca-svc-status-badge.is-open .loca-svc-status-dot {
  background-color: #10B981;
  box-shadow: 0 0 5px #10B981;
}

.loca-svc-status-badge.is-closed .loca-svc-status-dot {
  background-color: #94A3B8;
}

.loca-svc-status-dot {
  width: 5px;
  height: 5px;
  border-radius: 9999px;
}

.loca-svc-popup-content {
  padding: 8px 12px 12px 12px;
}

.loca-svc-popup-header-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: -24px;
  margin-bottom: 7px;
  position: relative;
  z-index: 3;
}

.loca-svc-popup-avatar {
  width: 42px;
  height: 42px;
  border-radius: 12px;
  object-fit: cover;
  border: 2.5px solid var(--bg-surface);
  box-shadow: 0 4px 10px rgba(0,0,0,0.28);
  background-color: var(--bg-surface-subtle);
  flex-shrink: 0;
}

.loca-svc-popup-info {
  flex: 1;
  min-width: 0;
  padding-top: 14px;
}

.loca-svc-popup-name {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--text-main);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.3;
}

.loca-svc-popup-meta-row {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 2px;
  font-size: 10.5px;
}

.loca-svc-popup-desc {
  font-size: 11px;
  color: var(--text-muted);
  line-height: 1.4;
  margin-bottom: 8px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.loca-svc-popup-details {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 10px;
  padding: 6px 8px;
  border-radius: 8px;
  background: var(--bg-surface-subtle);
}

.loca-svc-popup-detail-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 10.5px;
  color: var(--text-main);
}

.loca-svc-popup-icon {
  flex-shrink: 0;
  color: var(--text-muted);
}

.loca-svc-popup-address,
.loca-svc-popup-phone {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.loca-svc-popup-action-btn {
  width: 100%;
  padding: 7px 10px;
  border-radius: 8px;
  font-size: 11.5px;
  font-weight: 700;
  background-color: #0F6E56;
  color: #FFFFFF;
  text-decoration: none;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  box-shadow: 0 2px 6px rgba(15, 110, 86, 0.25);
}

.loca-svc-popup-action-btn:hover {
  background-color: #08503E;
  transform: translateY(-1px);
  box-shadow: 0 4px 10px rgba(15, 110, 86, 0.35);
  color: #FFFFFF;
}
</style>

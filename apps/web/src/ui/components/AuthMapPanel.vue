<script setup lang="ts">
/**
 * AuthMapPanel.vue — Bản đồ trình diễn đồng bộ UI & API với không gian bản đồ LOCA
 *
 * Kịch bản tuần hoàn 4 luồng nghiệp vụ trên dữ liệu ảo:
 *  - Luồng 1: Chọn dịch vụ, mở popover hệ thống và bật dẫn đường kèm NavigationHudBar
 *  - Luồng 2: Quét dịch vụ theo bán kính Radar 500m -> 1km qua MapRightControls & vòng phủ thực tế
 *  - Luồng 3: Dịch vụ lưu động di chuyển thực tế dọc tuyến đường từ API /directions
 *  - Luồng 4: Phát yêu cầu công khai (.loca-request-bubble) và ghép nối tuyến đường đón/hỗ trợ
 */
import { ref, shallowRef, watch, onUnmounted } from 'vue'
import GoongMap, { type NearbyUserItem } from './GoongMap.vue'
import MapRightControls from './MapRightControls.vue'
import NavigationHudBar from './NavigationHudBar.vue'
import { mapService, type DirectionsResult } from '../../services/map.service'
import type { NearbyServiceItem } from '../../services/service.service'
import type { NavigationSessionState } from '../../services/navigation.service'
import { distanceM } from '../../utils/map-markers'
import '../styles/map-workspace.css'

// ═══════════════════════════════════════════════════════════════
// TỌA ĐỘ VÀ DỮ LIỆU DEMO ẢO (KHÔNG DÙNG TÀI KHOẢN / DỊCH VỤ HỆ THỐNG)
// ═══════════════════════════════════════════════════════════════
const USER_1_COORD: [number, number] = [105.768891, 10.030778]
const CENTER_1: [number, number] = [105.77105, 10.0302]
const ZOOM_1 = 15.8

const TARGET_1_ID = '00000000-0000-4000-8000-000000000101'
const SERVICES_1: NearbyServiceItem[] = [
  {
    id: TARGET_1_ID,
    name: 'Bánh mì Cô Năm',
    address: '142 Đường 30/4, Ninh Kiều',
    latitude: 10.029098,
    longitude: 105.771577,
    locationType: 'fixed',
    categoryId: 'an-uong',
    categorySlug: 'an-uong',
    serviceTypeSlug: 'tiem-banh-mi',
    operatingStatus: 'AVAILABLE',
    approvalStatus: 'APPROVED',
    isActive: true,
    distanceMeters: 410,
  },
  {
    id: '00000000-0000-4000-8000-000000000102',
    name: 'Cà phê vợt Hẻm 51',
    address: '51 Đường 3/2, Ninh Kiều',
    latitude: 10.031292,
    longitude: 105.773152,
    locationType: 'fixed',
    categoryId: 'an-uong',
    categorySlug: 'an-uong',
    serviceTypeSlug: 'quan-ca-phe',
    operatingStatus: 'AVAILABLE',
    approvalStatus: 'APPROVED',
    isActive: true,
    distanceMeters: 480,
  },
  {
    id: '00000000-0000-4000-8000-000000000103',
    name: 'Hủ tiếu Chú Bảy',
    address: '48 Đường 3/2, Ninh Kiều',
    latitude: 10.03108,
    longitude: 105.77322,
    locationType: 'fixed',
    categoryId: 'an-uong',
    categorySlug: 'an-uong',
    serviceTypeSlug: 'tiem-bun-pho',
    operatingStatus: 'BUSY',
    approvalStatus: 'APPROVED',
    isActive: true,
    distanceMeters: 520,
  },
  {
    id: '00000000-0000-4000-8000-000000000104',
    name: 'Sửa khóa Quốc Khánh',
    address: '136 Đường 30/4, Ninh Kiều',
    latitude: 10.029173,
    longitude: 105.771332,
    locationType: 'fixed',
    categoryId: 'sua-chua-cuu-ho',
    categorySlug: 'sua-chua-cuu-ho',
    serviceTypeSlug: 'sua-chua-gia-dung',
    operatingStatus: 'AVAILABLE',
    approvalStatus: 'APPROVED',
    isActive: true,
    distanceMeters: 310,
  },
]

const USER_2_COORD: [number, number] = [105.755809, 10.034488]
const SERVICES_2_500M: NearbyServiceItem[] = [
  {
    id: '00000000-0000-4000-8000-000000000201',
    name: 'Cơm tấm Cô Mai',
    address: 'Đường Nguyễn Văn Cừ, Ninh Kiều',
    latitude: 10.033658,
    longitude: 105.754983,
    locationType: 'fixed',
    categoryId: 'an-uong',
    categorySlug: 'an-uong',
    serviceTypeSlug: 'quan-com',
    operatingStatus: 'AVAILABLE',
    approvalStatus: 'APPROVED',
    isActive: true,
    distanceMeters: 130,
  },
  {
    id: '00000000-0000-4000-8000-000000000202',
    name: 'Trà tắc 68',
    address: 'Hẻm 68 Nguyễn Văn Cừ, Ninh Kiều',
    latitude: 10.035471,
    longitude: 105.755542,
    locationType: 'fixed',
    categoryId: 'an-uong',
    categorySlug: 'an-uong',
    serviceTypeSlug: 'quan-cafe-tra-sua',
    operatingStatus: 'AVAILABLE',
    approvalStatus: 'APPROVED',
    isActive: true,
    distanceMeters: 115,
  },
  {
    id: '00000000-0000-4000-8000-000000000203',
    name: 'Điện nước Minh Hòa',
    address: 'Đường 3/2, Ninh Kiều',
    latitude: 10.034923,
    longitude: 105.758319,
    locationType: 'fixed',
    categoryId: 'sua-chua-cuu-ho',
    categorySlug: 'sua-chua-cuu-ho',
    serviceTypeSlug: 'dien-nuoc-dan-dung',
    operatingStatus: 'AVAILABLE',
    approvalStatus: 'APPROVED',
    isActive: true,
    distanceMeters: 280,
  },
  {
    id: '00000000-0000-4000-8000-000000000204',
    name: 'Bún riêu đồng quê',
    address: 'Đường Trần Hoàng Na, Ninh Kiều',
    latitude: 10.036538,
    longitude: 105.755468,
    locationType: 'fixed',
    categoryId: 'an-uong',
    categorySlug: 'an-uong',
    serviceTypeSlug: 'tiem-bun-pho',
    operatingStatus: 'AVAILABLE',
    approvalStatus: 'APPROVED',
    isActive: true,
    distanceMeters: 230,
  },
  {
    id: '00000000-0000-4000-8000-000000000205',
    name: 'Xe ôm Anh Hòa',
    address: 'Khu vực Nguyễn Văn Cừ',
    latitude: 10.031953,
    longitude: 105.754096,
    locationType: 'mobile',
    isLiveLocation: true,
    categoryId: 'di-chuyen',
    categorySlug: 'di-chuyen',
    serviceTypeSlug: 'di-chuyen-xe-om',
    operatingStatus: 'AVAILABLE',
    approvalStatus: 'APPROVED',
    isActive: true,
    distanceMeters: 340,
  },
]

const TARGET_2_ID = '00000000-0000-4000-8000-000000000206'
const SERVICES_2_1KM: NearbyServiceItem[] = [
  ...SERVICES_2_500M,
  {
    id: TARGET_2_ID,
    name: 'Vá vỏ Quốc Lộ',
    address: 'Đường 30/4 nối dài',
    latitude: 10.030002,
    longitude: 105.752818,
    locationType: 'mobile',
    isLiveLocation: true,
    categoryId: 'sua-chua-cuu-ho',
    categorySlug: 'sua-chua-cuu-ho',
    serviceTypeSlug: 'va-lop-luu-dong',
    operatingStatus: 'AVAILABLE',
    approvalStatus: 'APPROVED',
    isActive: true,
    distanceMeters: 610,
  },
  {
    id: '00000000-0000-4000-8000-000000000207',
    name: 'Xe tải Thanh Sơn',
    address: 'Đường 3/2, Ninh Kiều',
    latitude: 10.036891,
    longitude: 105.758217,
    locationType: 'mobile',
    isLiveLocation: true,
    categoryId: 'van-tai',
    categorySlug: 'van-tai',
    serviceTypeSlug: 'van-tai-cho-hang',
    operatingStatus: 'AVAILABLE',
    approvalStatus: 'APPROVED',
    isActive: true,
    distanceMeters: 540,
  },
  {
    id: '00000000-0000-4000-8000-000000000208',
    name: 'Lẩu mắm Dì Tư',
    address: 'Khu dân cư 91B, Ninh Kiều',
    latitude: 10.030974,
    longitude: 105.75167,
    locationType: 'fixed',
    categoryId: 'an-uong',
    categorySlug: 'an-uong',
    serviceTypeSlug: 'quan-nhau-bbq',
    operatingStatus: 'AVAILABLE',
    approvalStatus: 'APPROVED',
    isActive: true,
    distanceMeters: 590,
  },
]

const DRIVER_3_START: [number, number] = [105.78421, 10.03165]
const USER_3_COORD: [number, number] = [105.78725, 10.03382]
const CENTER_3: [number, number] = [105.78575, 10.03275]
const DRIVER_3_ID = '00000000-0000-4000-8000-000000000301'
const DRIVER_3_BASE: NearbyServiceItem = {
  id: DRIVER_3_ID,
  name: 'Xe ôm Anh Khoa',
  address: 'Đại lộ Hòa Bình, Ninh Kiều',
  latitude: DRIVER_3_START[1],
  longitude: DRIVER_3_START[0],
  locationType: 'mobile',
  isLiveLocation: true,
  categoryId: 'di-chuyen',
  categorySlug: 'di-chuyen',
  serviceTypeSlug: 'di-chuyen-xe-om',
  operatingStatus: 'AVAILABLE',
  approvalStatus: 'APPROVED',
  isActive: true,
  distanceMeters: 720,
}

const USER_4_COORD: [number, number] = [105.768795, 10.030595]
const CHOSEN_4_COORD: [number, number] = [105.76695, 10.03165]
const CHOSEN_4_ID = '00000000-0000-4000-8000-000000000401'
const SERVICES_4: NearbyServiceItem[] = [
  {
    id: CHOSEN_4_ID,
    name: 'Vá lốp Hoàng Gia',
    address: 'Hẻm 51, Đường 3/2, Ninh Kiều',
    latitude: CHOSEN_4_COORD[1],
    longitude: CHOSEN_4_COORD[0],
    locationType: 'mobile',
    isLiveLocation: true,
    categoryId: 'sua-chua-cuu-ho',
    categorySlug: 'sua-chua-cuu-ho',
    serviceTypeSlug: 'va-lop-luu-dong',
    operatingStatus: 'AVAILABLE',
    approvalStatus: 'APPROVED',
    isActive: true,
    distanceMeters: 233,
  },
  {
    id: '00000000-0000-4000-8000-000000000402',
    name: 'Sửa xe Tấn Tài',
    address: 'Đường 3/2, Ninh Kiều',
    latitude: 10.03198,
    longitude: 105.77092,
    locationType: 'fixed',
    categoryId: 'sua-chua-cuu-ho',
    categorySlug: 'sua-chua-cuu-ho',
    serviceTypeSlug: 'sua-chua-bao-duong-xe',
    operatingStatus: 'AVAILABLE',
    approvalStatus: 'APPROVED',
    isActive: true,
    distanceMeters: 520,
  },
  {
    id: '00000000-0000-4000-8000-000000000403',
    name: 'Cứu hộ Thanh Bình',
    address: 'Đường 30/4, Ninh Kiều',
    latitude: 10.02892,
    longitude: 105.77024,
    locationType: 'mobile',
    isLiveLocation: true,
    categoryId: 'sua-chua-cuu-ho',
    categorySlug: 'sua-chua-cuu-ho',
    serviceTypeSlug: 'cuu-ho-phuong-tien',
    operatingStatus: 'AVAILABLE',
    approvalStatus: 'APPROVED',
    isActive: true,
    distanceMeters: 480,
  },
]

const FALLBACK_ROUTE_1: DirectionsResult = {
  coordinates: [
    USER_1_COORD,
    [105.76942, 10.03048],
    [105.77001, 10.03011],
    [105.77064, 10.02972],
    [105.77112, 10.02939],
    [105.771577, 10.029098],
  ],
  distanceMeters: 878,
  durationSeconds: 228,
  distanceText: '878 m',
  durationText: '4 phút',
  vehicle: 'bike',
}

const FALLBACK_ROUTE_3: DirectionsResult = {
  coordinates: [
    DRIVER_3_START,
    [105.78485, 10.03212],
    [105.78548, 10.03258],
    [105.78612, 10.03304],
    [105.78671, 10.03344],
    USER_3_COORD,
  ],
  distanceMeters: 727,
  durationSeconds: 164,
  distanceText: '727 m',
  durationText: '3 phút',
  vehicle: 'bike',
}

const FALLBACK_ROUTE_4: DirectionsResult = {
  coordinates: [
    CHOSEN_4_COORD,
    [105.76755, 10.0313],
    [105.76818, 10.03095],
    USER_4_COORD,
  ],
  distanceMeters: 233,
  durationSeconds: 87,
  distanceText: '233 m',
  durationText: '1 phút',
  vehicle: 'bike',
}

// ═══════════════════════════════════════════════════════════════
// STATE ĐIỀU PHỐI UI HỆ THỐNG & VÒNG ĐỜI
// ═══════════════════════════════════════════════════════════════
function createEmptyNavSession(): NavigationSessionState {
  return {
    isActive: false,
    isLoading: false,
    service: null,
    originCoords: null,
    destinationCoords: null,
    vehicle: 'bike',
    routeCoordinates: [],
    distanceMeters: 0,
    durationSeconds: 0,
    distanceText: '',
    durationText: '',
    vehicleLeg: null,
    legs: [],
    isNearApproach: false,
    lastRerouteTime: 0,
    lastRerouteTarget: null,
    errorMessage: null,
  }
}

const mapRef = ref<InstanceType<typeof GoongMap> | null>(null)
const mapInstance = shallowRef<any>(null)
const demoServices = ref<NearbyServiceItem[]>([])
const demoConnectionMarkers = ref<NearbyUserItem[]>([])
const navigatingServiceId = ref<string | null>(null)
const selectedRadius = ref<number | null>(null)
const serviceRevealKey = ref('idle')
const demoNavSession = ref<NavigationSessionState>(createEmptyNavSession())

const directionsCache = new Map<string, DirectionsResult>()
let isAlive = true
let loopStarted = false
const activeTimers: ReturnType<typeof setTimeout>[] = []

function waitMs(ms: number): Promise<void> {
  return new Promise(resolve => {
    const timer = setTimeout(resolve, ms)
    activeTimers.push(timer)
  })
}

function lockMapInteractions(map: any) {
  ;[
    'scrollZoom',
    'boxZoom',
    'dragRotate',
    'dragPan',
    'keyboard',
    'doubleClickZoom',
    'touchZoomRotate',
  ].forEach(handler => {
    try {
      map?.[handler]?.disable()
    } catch {}
  })
}

/**
 * Gọi API GET /directions của hệ thống và lưu cache trong phiên để tái sử dụng ở các vòng lặp sau.
 */
async function fetchRealDirections(
  origin: [number, number],
  destination: [number, number],
  fallback: DirectionsResult,
  vehicle: 'bike' | 'car' = 'bike',
): Promise<DirectionsResult> {
  const key = `${origin[0].toFixed(5)},${origin[1].toFixed(5)}->${destination[0].toFixed(5)},${destination[1].toFixed(5)}:${vehicle}`
  const cached = directionsCache.get(key)
  if (cached) return cached

  try {
    const res = await mapService.getDirections(origin, destination, vehicle)
    if (res && res.coordinates.length >= 2) {
      directionsCache.set(key, res)
      return res
    }
  } catch {
    // Chỉ fallback nếu backend không phản hồi hoặc đang giới hạn tần suất tạm thời
  }
  return fallback
}

/**
 * Căn khung tuyến đường theo kích thước cột bản đồ bên trái, trừ vùng HUD và thanh công cụ phải.
 */
function fitDemoBounds(coords: [number, number][], hasBottomHud: boolean) {
  const map = mapInstance.value || mapRef.value?.getMapInstance()
  if (!map || !coords.length) return
  try {
    map.resize()
    let minLng = coords[0][0]
    let maxLng = coords[0][0]
    let minLat = coords[0][1]
    let maxLat = coords[0][1]
    for (const [lng, lat] of coords) {
      if (lng < minLng) minLng = lng
      if (lng > maxLng) maxLng = lng
      if (lat < minLat) minLat = lat
      if (lat > maxLat) maxLat = lat
    }
    const container = map.getContainer() as HTMLElement | undefined
    const width = container?.clientWidth || 540
    const height = container?.clientHeight || 720
    const hudHeight = hasBottomHud
      ? container?.closest('.map-page')?.querySelector('.map-navigation-hud .navigation-panel')?.getBoundingClientRect().height || 185
      : 0
    const rightPad = Math.min(88, Math.max(48, Math.round(width * 0.16)))
    const leftPad = Math.min(56, Math.max(36, Math.round(width * 0.1)))
    const bottomPad = Math.min(height - 160, hasBottomHud ? Math.round(hudHeight + 56) : 96)
    map.fitBounds(
      [
        [minLng, minLat],
        [maxLng, maxLat],
      ],
      {
        padding: { top: 84, bottom: Math.max(84, bottomPad), left: leftPad, right: rightPad },
        maxZoom: 16.4,
        duration: 900,
      },
    )
  } catch {}
}

function calcBearing(from: [number, number], to: [number, number]): number {
  const rad = Math.PI / 180
  const dLng = (to[0] - from[0]) * rad
  const lat1 = from[1] * rad
  const lat2 = to[1] * rad
  const y = Math.sin(dLng) * Math.cos(lat2)
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng)
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360
}

/**
 * Rút trích các điểm dừng dọc polyline từ API sao cho mỗi bước trượt dài 35m–160m,
 * bảo đảm GoongMap kích hoạt cả mượt marker (glideMarker) và mũi tên hướng (.is-moving).
 */
function buildRouteWaypoints(coords: [number, number][]): { coord: [number, number]; rawIndex: number }[] {
  if (coords.length <= 1) return coords.map((coord, rawIndex) => ({ coord, rawIndex }))
  const result: { coord: [number, number]; rawIndex: number }[] = [{ coord: coords[0], rawIndex: 0 }]
  let last = coords[0]
  for (let i = 1; i < coords.length - 1; i++) {
    const pt = coords[i]
    const d = distanceM(last, pt)
    if (d >= 45 && d <= 180) {
      result.push({ coord: pt, rawIndex: i })
      last = pt
    } else if (d > 180) {
      const steps = Math.ceil(d / 130)
      for (let s = 1; s < steps; s++) {
        const t = s / steps
        const mid: [number, number] = [last[0] + (pt[0] - last[0]) * t, last[1] + (pt[1] - last[1]) * t]
        result.push({ coord: mid, rawIndex: i })
      }
      result.push({ coord: pt, rawIndex: i })
      last = pt
    }
  }
  const tail = coords[coords.length - 1]
  if (distanceM(last, tail) >= 5) {
    result.push({ coord: tail, rawIndex: coords.length - 1 })
  }
  return result
}

function formatShortDistance(meters: number): string {
  if (meters < 1000) return `${Math.max(10, Math.round(meters / 10) * 10)} m`
  return `${(meters / 1000).toFixed(1)} km`
}

function clearScenarioState() {
  const api = mapRef.value
  api?.clearSelectedService(false)
  api?.clearRoute()
  api?.hideCoverageCircle()
  demoNavSession.value = createEmptyNavSession()
  navigatingServiceId.value = null
  selectedRadius.value = null
  demoConnectionMarkers.value = []
  demoServices.value = []
}

async function moveCamera(center: [number, number], zoom: number, duration = 1200) {
  const map = mapInstance.value || mapRef.value?.getMapInstance()
  if (!map) return
  try {
    map.flyTo({ center, zoom, speed: 0.7, curve: 1.25, duration, essential: true })
  } catch {}
  await waitMs(duration + 80)
}

// ═══════════════════════════════════════════════════════════════
// LUỒNG 1: CHỌN DỊCH VỤ, POPOVER HỆ THỐNG & CHỈ ĐƯỜNG + HUD
// ═══════════════════════════════════════════════════════════════
async function runScenario1() {
  const api = mapRef.value
  if (!api || !isAlive) return

  api.clearUserLocation()
  api.setUserLocation(USER_1_COORD, false, 18, true, '')
  demoServices.value = SERVICES_1
  serviceRevealKey.value = 's1-list'
  await waitMs(1500)
  if (!isAlive) return

  api.selectService(TARGET_1_ID, true)
  const routePromise = fetchRealDirections(
    USER_1_COORD,
    [105.771577, 10.029098],
    FALLBACK_ROUTE_1,
    'bike',
  )
  await waitMs(2300)
  if (!isAlive) return

  const route = await routePromise
  if (!isAlive) return

  api.clearSelectedService(false)
  navigatingServiceId.value = TARGET_1_ID
  demoNavSession.value = {
    ...createEmptyNavSession(),
    isActive: true,
    service: SERVICES_1[0],
    originCoords: USER_1_COORD,
    destinationCoords: [105.771577, 10.029098],
    vehicle: 'bike',
    routeCoordinates: route.coordinates,
    distanceMeters: route.distanceMeters,
    durationSeconds: route.durationSeconds,
    distanceText: route.distanceText,
    durationText: route.durationText,
  }
  api.drawRoute(route.coordinates, false)
  fitDemoBounds(route.coordinates, true)
  await waitMs(4000)
}

// ═══════════════════════════════════════════════════════════════
// LUỒNG 2: QUÉT BÁN KÍNH RADAR 500M -> 1KM QUA MAPRIGHTCONTROLS
// ═══════════════════════════════════════════════════════════════
async function runScenario2() {
  const api = mapRef.value
  if (!api || !isAlive) return

  api.clearUserLocation()
  await moveCamera(USER_2_COORD, 15.85, 1150)
  if (!isAlive) return

  api.setUserLocation(USER_2_COORD, false, 16, true, '')
  selectedRadius.value = 0.5
  api.showCoverageCircle(USER_2_COORD, 0.5, 0)
  demoServices.value = SERVICES_2_500M
  serviceRevealKey.value = 's2-500m'
  await waitMs(2400)
  if (!isAlive) return

  selectedRadius.value = 1
  const steps = 10
  for (let i = 1; i <= steps; i++) {
    if (!isAlive) return
    api.showCoverageCircle(USER_2_COORD, 0.5 + (0.5 * i) / steps, 0)
    await waitMs(45)
  }
  const map = mapInstance.value || api.getMapInstance()
  try {
    map?.easeTo({ center: USER_2_COORD, zoom: 14.95, duration: 900, essential: true })
  } catch {}
  demoServices.value = SERVICES_2_1KM
  serviceRevealKey.value = 's2-1km'
  await waitMs(1700)
  if (!isAlive) return

  api.selectService(TARGET_2_ID, false)
  await waitMs(2200)
}

// ═══════════════════════════════════════════════════════════════
// LUỒNG 3: DỊCH VỤ DI ĐỘNG DI CHUYỂN THỰC TẾ DỌC LỘ TRÌNH API
// ═══════════════════════════════════════════════════════════════
async function runScenario3() {
  const api = mapRef.value
  if (!api || !isAlive) return

  api.clearUserLocation()
  const route = await fetchRealDirections(DRIVER_3_START, USER_3_COORD, FALLBACK_ROUTE_3, 'bike')
  if (!isAlive) return

  await moveCamera(CENTER_3, 15.8, 1150)
  if (!isAlive) return

  api.setUserLocation(USER_3_COORD, false, 15, true, '')
  const rawCoords = route.coordinates
  const startCoord = rawCoords[0] || DRIVER_3_START
  const initBearing = rawCoords.length > 1 ? calcBearing(startCoord, rawCoords[1]) : 45
  demoServices.value = [
    {
      ...DRIVER_3_BASE,
      longitude: startCoord[0],
      latitude: startCoord[1],
      bearing: initBearing,
      speedKmH: 26,
      locationSampleAt: Date.now(),
      distanceMeters: route.distanceMeters,
    },
  ]
  serviceRevealKey.value = 's3-driver'

  api.drawBookingRoutes(
    [
      {
        coordinates: rawCoords,
        role: 'driver',
        label: DRIVER_3_BASE.name,
        distanceText: route.distanceText,
        durationText: route.durationText,
      },
    ],
    false,
  )
  fitDemoBounds(rawCoords, false)
  await waitMs(1300)
  if (!isAlive) return

  const waypoints = buildRouteWaypoints(rawCoords)
  for (let i = 1; i < waypoints.length; i++) {
    if (!isAlive) return
    const prev = waypoints[i - 1]
    const next = waypoints[i]
    const bearing = calcBearing(prev.coord, next.coord)
    const remainingCoords = [next.coord, ...rawCoords.slice(next.rawIndex + 1)]
    const ratio = (waypoints.length - 1 - i) / Math.max(1, waypoints.length - 1)
    const remMeters = Math.max(0, Math.round(route.distanceMeters * ratio))
    const remMinutes = Math.max(1, Math.ceil((route.durationSeconds * ratio) / 60))

    demoServices.value = [
      {
        ...DRIVER_3_BASE,
        longitude: next.coord[0],
        latitude: next.coord[1],
        bearing,
        speedKmH: 26,
        locationSampleAt: Date.now(),
        distanceMeters: remMeters,
      },
    ]

    if (remainingCoords.length >= 2) {
      api.drawBookingRoutes(
        [
          {
            coordinates: remainingCoords,
            role: 'driver',
            label: DRIVER_3_BASE.name,
            distanceText: formatShortDistance(remMeters),
            durationText: `${remMinutes} phút`,
          },
        ],
        false,
      )
    } else {
      api.clearRoute()
    }
    await waitMs(2380)
  }
  await waitMs(1200)
}

// ═══════════════════════════════════════════════════════════════
// LUỒNG 4: YÊU CẦU CÔNG KHAI & GHÉP NỐI TRÊN LỘ TRÌNH THẬT
// ═══════════════════════════════════════════════════════════════
async function runScenario4() {
  const api = mapRef.value
  if (!api || !isAlive) return

  api.clearUserLocation()
  await moveCamera(USER_4_COORD, 15.55, 1150)
  if (!isAlive) return

  api.setUserLocation(USER_4_COORD, false, 15, true, '')
  selectedRadius.value = 1
  api.showCoverageCircle(USER_4_COORD, 1, 0)
  demoConnectionMarkers.value = [
    {
      id: '00000000-0000-4000-8000-000000000499',
      name: 'Yêu cầu công khai',
      latitude: USER_4_COORD[1],
      longitude: USER_4_COORD[0],
      markerKind: 'request',
      requestOwner: true,
      requestType: 'Sửa chữa & Cứu hộ',
      activityLabel: 'Xe máy thủng lốp gần ngã tư, cần vá tại chỗ',
    },
  ]
  const routePromise = fetchRealDirections(CHOSEN_4_COORD, USER_4_COORD, FALLBACK_ROUTE_4, 'bike')
  await waitMs(1500)
  if (!isAlive) return

  demoServices.value = SERVICES_4
  serviceRevealKey.value = 's4-offers'
  await waitMs(1700)
  if (!isAlive) return

  api.selectService(CHOSEN_4_ID, false)
  await waitMs(2000)
  if (!isAlive) return

  const route = await routePromise
  if (!isAlive) return

  api.clearSelectedService(false)
  api.drawBookingRoutes(
    [
      {
        coordinates: route.coordinates,
        role: 'driver',
        label: 'Vá lốp Hoàng Gia',
        distanceText: route.distanceText,
        durationText: route.durationText,
      },
    ],
    false,
  )
  fitDemoBounds(route.coordinates, false)
  await waitMs(3200)
}

async function runMasterLoop() {
  while (isAlive) {
    await runScenario1()
    if (!isAlive) break
    clearScenarioState()

    await runScenario2()
    if (!isAlive) break
    clearScenarioState()

    await runScenario3()
    if (!isAlive) break
    clearScenarioState()

    await runScenario4()
    if (!isAlive) break
    clearScenarioState()
    await moveCamera(CENTER_1, ZOOM_1, 1100)
  }
}

function handleMapLoad(map: any) {
  mapInstance.value = map
  lockMapInteractions(map)
  if (!loopStarted) {
    loopStarted = true
    void runMasterLoop()
  }
}

watch(
  () => mapRef.value?.isMapLoaded,
  loaded => {
    if (loaded && !loopStarted) {
      const map = mapRef.value?.getMapInstance()
      if (map) handleMapLoad(map)
    }
  },
)

onUnmounted(() => {
  isAlive = false
  activeTimers.forEach(clearTimeout)
  activeTimers.length = 0
  clearScenarioState()
})
</script>

<template>
  <div
    data-map-workspace
    inert
    aria-hidden="true"
    class="map-page auth-demo-workspace relative w-full h-full overflow-hidden select-none bg-(--bg-app)"
  >
    <GoongMap
      ref="mapRef"
      :center="CENTER_1"
      :zoom="ZOOM_1"
      :services="demoServices"
      :service-reveal-key="serviceRevealKey"
      :navigating-service-id="navigatingServiceId"
      :connection-markers="demoConnectionMarkers"
      @load="handleMapLoad"
    >
      <template #right>
        <MapRightControls
          :map-tiles-key="mapRef?.activeTilesKey || ''"
          :current-zoom="mapRef?.currentZoom ?? ZOOM_1"
          :is-locating="false"
          :is-at-user-location="true"
          :selected-radius="selectedRadius"
          :show-radius="true"
          :map-type="'street'"
        />
      </template>
    </GoongMap>

    <NavigationHudBar :session="demoNavSession" />

    <!-- Lớp chắn giữ bản đồ trình diễn ở chế độ chỉ xem -->
    <div class="auth-map-shield" />
  </div>
</template>

<style scoped>
.auth-demo-workspace :deep(.min-h-screen) {
  min-height: 100%;
}

.auth-demo-workspace :deep(.map-navigation-hud) {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 16px;
}

.auth-map-shield {
  position: absolute;
  inset: 0;
  z-index: 90;
  background: transparent;
  pointer-events: auto;
  cursor: default;
}
</style>

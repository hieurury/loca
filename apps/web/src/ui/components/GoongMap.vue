<script setup lang="ts">
import { ref, onMounted, onUnmounted, shallowRef, watch } from 'vue'
import goongjs from '@goongmaps/goong-js'
import '@goongmaps/goong-js/dist/goong-js.css'
import { mapService, type MapConfigResponse } from '../../services/map.service'
import { createGeoJSONCircle } from '../../utils/geo'
import { useThemeStore } from '../../store/theme'
import mapsGif from '@/assets/images/gif/maps.gif'
import mapErrorGif from '@/assets/images/gif/map_error.gif'
import { RotateCcw } from 'lucide-vue-next'
import gsap from 'gsap'
import { getCategoryConfig } from '../../constants/categories'
import type { NearbyServiceItem } from '../../services/service.service'
import { escapeHtml, safeImageUrl } from '../../utils/html'

export type MapTypeMode = 'street' | 'satellite'

export interface NearbyUserItem {
  id: string
  name: string
  role?: 'customer' | 'driver' | 'provider' | string
  avatarUrl?: string
  latitude: number
  longitude: number
  status?: 'online' | 'busy' | 'offline'
  activityLabel?: string
}

interface Props {
  /**
   * Cấu hình bản đồ. Nếu không truyền, component sẽ tự gọi api mapService.getMap()
   */
  config?: MapConfigResponse | null
  /**
   * Tọa độ khởi tạo [kinh độ, vĩ độ] (nếu muốn ghi đè cấu hình mặc định)
   */
  center?: [number, number]
  /**
   * Mức độ phóng to khởi tạo (nếu muốn ghi đè cấu hình mặc định)
   */
  zoom?: number
  /**
   * Hiển thị navigation control mặc định của Goong JS hay không
   */
  showDefaultNavigation?: boolean
  /**
   * Chế độ bản đồ: 'street' (Đường phố) hoặc 'satellite' (Vệ tinh)
   */
  mapType?: MapTypeMode
  /**
   * Danh sách dịch vụ cần hiển thị ghim (markers) trên bản đồ
   */
  services?: NearbyServiceItem[]
  /**
   * ID của dịch vụ đang được chọn / xem chi tiết
   */
  selectedServiceId?: string | null
  /**
   * Danh sách người dùng khác / tài xế lân cận hiển thị trên bản đồ
   */
  otherUsers?: NearbyUserItem[]
  /**
   * ID của dịch vụ đang trong phiên điều hướng active (nếu có)
   * Khi đang điều hướng, bản đồ sẽ ẩn toàn bộ các marker khác, chỉ giữ lại marker 'Bạn' và điểm đến này
   */
  navigatingServiceId?: string | null
}

const props = withDefaults(defineProps<Props>(), {
  config: null,
  center: undefined,
  zoom: undefined,
  showDefaultNavigation: false,
  mapType: 'street',
  services: () => [],
  selectedServiceId: null,
  otherUsers: () => [],
  navigatingServiceId: null,
})

const emit = defineEmits<{
  (e: 'load', map: any): void
  (e: 'click', event: { lng: number; lat: number; originalEvent: MouseEvent }): void
  (e: 'moveend', event: { center: [number, number]; zoom: number }): void
  (e: 'error', message: string): void
  (e: 'select-service', service: NearbyServiceItem): void
  (e: 'unselect-service'): void
  (e: 'detail-service', service: NearbyServiceItem): void
  (e: 'navigate-loca', service: NearbyServiceItem): void
  (e: 'navigate-external', service: NearbyServiceItem): void
  (e: 'select-user', user: NearbyUserItem): void
}>()

const themeStore = useThemeStore()

const mapContainer = ref<HTMLDivElement | null>(null)
const mapInstance = shallowRef<any>(null)
const isLoading = ref(true)
const isMapLoaded = ref(false)
const errorMessage = ref<string | null>(null)
const currentCenter = ref<[number, number]>([105.83991, 21.02800])
const currentZoom = ref<number>(12)

const activeTilesKey = ref<string>('')
const currentAppliedStyleUrl = ref<string>('')
const pendingStyleUrl = ref<string | null>(null)
let isInitializingMap = false

// Lưu lại trạng thái khung nhìn trước khi target để tự động zoom out về vị trí cũ
let previousViewport: { center: [number, number]; zoom: number } | null = null

// Vị trí người dùng thực tế từ GPS & Marker
const userLocation = ref<[number, number] | null>(null)
const userAccuracy = ref<number | null>(null)
const userMarkerInstance = shallowRef<any>(null)

// Vòng tròn độ bao phủ
const coverageRadius = ref<number>(1.0)
const isCoverageVisible = ref(false)
let autoHideTimer: any = null

const COVERAGE_SOURCE_ID = 'loca-coverage-source'
const COVERAGE_FILL_LAYER_ID = 'loca-coverage-fill'
const COVERAGE_STROKE_LAYER_ID = 'loca-coverage-stroke'

// Tuyến đường điều hướng (Navigation Route Layers)
const ROUTE_SOURCE_ID = 'loca-navigation-route-source'
const ROUTE_CASING_LAYER_ID = 'loca-navigation-route-casing'
const ROUTE_INNER_LAYER_ID = 'loca-navigation-route-inner'
let activeRouteCoords: [number, number][] = []

// Đường kết nối từ vị trí off-road ra tuyến đường giao thông gần nhất (Snap Road Access Connector)
const ROAD_CONNECTOR_SOURCE_ID = 'loca-road-connector-source'
const ROAD_CONNECTOR_CASING_ID = 'loca-road-connector-casing'
const ROAD_CONNECTOR_LINE_ID = 'loca-road-connector-line'
const ROAD_CONNECTOR_POINT_CASING_ID = 'loca-road-connector-point-casing'
const ROAD_CONNECTOR_POINT_INNER_ID = 'loca-road-connector-point-inner'

let snapPillMarkerInstance: any = null

/**
 * Tính toán URL style bản đồ Goong theo loại và theme hiện tại
 */
function getStyleUrl(key: string, type: MapTypeMode, isDark: boolean): string {
  if (type === 'satellite') {
    return `https://tiles.goong.io/assets/goong_satellite.json?api_key=${key}`
  }
  const assetName = isDark ? 'goong_map_dark' : 'goong_map_web'
  return `https://tiles.goong.io/assets/${assetName}.json?api_key=${key}`
}

/**
 * Khởi tạo hoặc cập nhật layer vòng tròn độ bao phủ
 */
function initCoverageLayers() {
  const map = mapInstance.value
  if (!map) return

  if (!map.getSource(COVERAGE_SOURCE_ID)) {
    map.addSource(COVERAGE_SOURCE_ID, {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: [],
      },
    })
  }

  if (!map.getLayer(COVERAGE_FILL_LAYER_ID)) {
    map.addLayer({
      id: COVERAGE_FILL_LAYER_ID,
      type: 'fill',
      source: COVERAGE_SOURCE_ID,
      paint: {
        'fill-color': '#0F6E56',
        'fill-opacity': 0,
      },
    })
  }

  if (!map.getLayer(COVERAGE_STROKE_LAYER_ID)) {
    map.addLayer({
      id: COVERAGE_STROKE_LAYER_ID,
      type: 'line',
      source: COVERAGE_SOURCE_ID,
      paint: {
        'line-color': '#0F6E56',
        'line-width': 1.5,
        'line-opacity': 0,
        'line-dasharray': [2, 2],
      },
    })
  }
}

/**
 * Vẽ vòng tròn bao phủ với bán kính và tâm xác định
 */
function renderCoverageCircle(center: [number, number], radiusKm: number) {
  const map = mapInstance.value
  if (!map) return

  initCoverageLayers()

  const source = map.getSource(COVERAGE_SOURCE_ID)
  if (source) {
    const circleFeature = createGeoJSONCircle(center, radiusKm)
    source.setData(circleFeature)
  }

  if (map.getLayer(COVERAGE_FILL_LAYER_ID)) {
    map.setPaintProperty(COVERAGE_FILL_LAYER_ID, 'fill-opacity', 0.16)
  }
  if (map.getLayer(COVERAGE_STROKE_LAYER_ID)) {
    map.setPaintProperty(COVERAGE_STROKE_LAYER_ID, 'line-opacity', 0.75)
  }
  isCoverageVisible.value = true
}

/**
 * Hiển thị vòng tròn độ bao phủ quanh tọa độ GPS người dùng và tự ẩn sau khoảng thời gian quy định.
 * Tuyệt đối không vẽ nếu chưa có tọa độ GPS hợp lệ.
 */
function showCoverageCircle(coords?: [number, number], radiusKm?: number, autoHideSeconds = 5) {
  const targetCenter = coords || userLocation.value
  if (!targetCenter) {
    // Chưa có vị trí GPS người dùng, không vẽ bừa bãi
    return
  }

  if (radiusKm !== undefined) {
    coverageRadius.value = radiusKm
  }

  renderCoverageCircle(targetCenter, coverageRadius.value)

  if (autoHideTimer) {
    clearTimeout(autoHideTimer)
    autoHideTimer = null
  }

  if (autoHideSeconds > 0) {
    autoHideTimer = setTimeout(() => {
      hideCoverageCircle()
    }, autoHideSeconds * 1000)
  }
}

/**
 * Làm mờ và ẩn vòng tròn độ bao phủ
 */
function hideCoverageCircle() {
  const map = mapInstance.value
  if (!map) return

  isCoverageVisible.value = false

  try {
    if (map.getLayer(COVERAGE_FILL_LAYER_ID)) {
      map.setPaintProperty(COVERAGE_FILL_LAYER_ID, 'fill-opacity', 0)
    }
    if (map.getLayer(COVERAGE_STROKE_LAYER_ID)) {
      map.setPaintProperty(COVERAGE_STROKE_LAYER_ID, 'line-opacity', 0)
    }
  } catch (e) {
    // Bỏ qua nếu map đang bận hoặc layer chưa tải
  }
}

/**
 * Khởi tạo hoặc tái tạo layers vẽ tuyến đường điều hướng
 */
function initRouteLayers() {
  const map = mapInstance.value
  if (!map) return

  if (!map.getSource(ROUTE_SOURCE_ID)) {
    map.addSource(ROUTE_SOURCE_ID, {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: [],
      },
    })
  }

  // Lớp viền ngoài màu trắng tạo độ tương phản cao trên mọi nền bản đồ
  if (!map.getLayer(ROUTE_CASING_LAYER_ID)) {
    map.addLayer({
      id: ROUTE_CASING_LAYER_ID,
      type: 'line',
      source: ROUTE_SOURCE_ID,
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': '#FFFFFF',
        'line-width': 8,
        'line-opacity': 0.95,
      },
    })
  }

  // Lớp ruột tuyến đường màu xanh nhận diện thương hiệu LOCA Teal 600
  if (!map.getLayer(ROUTE_INNER_LAYER_ID)) {
    map.addLayer({
      id: ROUTE_INNER_LAYER_ID,
      type: 'line',
      source: ROUTE_SOURCE_ID,
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': '#0F6E56',
        'line-width': 5,
        'line-opacity': 1,
      },
    })
  }
}

/**
 * Chiếu điểm P lên đoạn thẳng AB, trả về tọa độ điểm hình chiếu vuông góc (kẹp trong đoạn [A, B])
 */
function projectPointOnSegment(
  p: [number, number],
  a: [number, number],
  b: [number, number],
): [number, number] {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) return [a[0], a[1]]

  let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq
  t = Math.max(0, Math.min(1, t))
  return [a[0] + t * dx, a[1] + t * dy]
}

/**
 * Tính khoảng cách (mét) giữa 2 tọa độ theo công thức Haversine
 */
function calculateHaversineMeters(c1: [number, number], c2: [number, number]): number {
  const R = 6371e3
  const dLat = ((c2[1] - c1[1]) * Math.PI) / 180
  const dLng = ((c2[0] - c1[0]) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((c1[1] * Math.PI) / 180) *
      Math.cos((c2[1] * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}

interface NearestRoadResult {
  nearestPoint: [number, number]
  distanceMeters: number
  roadName: string
}

/**
 * Tìm điểm tiếp cận và con đường gần nhất từ một tọa độ bằng cách truy vấn vector features đường bộ trên canvas bản đồ
 */
function findNearestRoadPoint(
  map: any,
  originLngLat: [number, number],
  searchRadiusPixels = 360,
): NearestRoadResult | null {
  if (!map || typeof map.project !== 'function' || typeof map.queryRenderedFeatures !== 'function') {
    return null
  }

  const centerPt = map.project(originLngLat)
  const bbox: [[number, number], [number, number]] = [
    [centerPt.x - searchRadiusPixels, centerPt.y - searchRadiusPixels],
    [centerPt.x + searchRadiusPixels, centerPt.y + searchRadiusPixels],
  ]

  let features: any[] = []
  try {
    features = map.queryRenderedFeatures(bbox)
  } catch {
    return null
  }

  if (!features || features.length === 0) return null

  let bestDist = Infinity
  let bestPoint: [number, number] | null = null
  let bestRoadName = ''

  for (const f of features) {
    if (!f.geometry) continue
    const geomType = f.geometry.type
    if (geomType !== 'LineString' && geomType !== 'MultiLineString') continue

    const sourceLayer = f.layer?.['source-layer'] || ''
    const layerId = f.layer?.id || ''
    const isRoad =
      sourceLayer === 'streets' ||
      sourceLayer === 'road' ||
      layerId.startsWith('road-') ||
      layerId.startsWith('tunnel-') ||
      layerId.startsWith('bridge-')

    if (!isRoad) continue
    if (
      layerId.includes('runway') ||
      layerId.includes('aeroway') ||
      layerId.includes('ferry') ||
      layerId.includes('-case')
    ) {
      continue
    }

    const lines: [number, number][][] =
      geomType === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates

    for (const line of lines) {
      for (let i = 0; i < line.length - 1; i++) {
        const pA = line[i]
        const pB = line[i + 1]
        const proj = projectPointOnSegment(originLngLat, pA, pB)
        const dist = calculateHaversineMeters(originLngLat, proj)

        if (dist < bestDist) {
          bestDist = dist
          bestPoint = proj
          bestRoadName =
            f.properties?.name ||
            f.properties?.name_vi ||
            f.properties?.name_latin ||
            f.properties?.ref ||
            ''
        }
      }
    }
  }

  // Điểm nằm ngoài đường (off-road) nếu cách từ 8m đến 380m
  if (bestPoint && bestDist >= 8 && bestDist <= 380) {
    return {
      nearestPoint: bestPoint,
      distanceMeters: Math.round(bestDist),
      roadName: bestRoadName,
    }
  }

  return null
}

/**
 * Khởi tạo các layer đường nét đứt kết nối ra tuyến đường gần nhất
 */
function initRoadConnectorLayers() {
  const map = mapInstance.value
  if (!map) return

  if (!map.getSource(ROAD_CONNECTOR_SOURCE_ID)) {
    map.addSource(ROAD_CONNECTOR_SOURCE_ID, {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: [],
      },
    })
  }

  if (!map.getLayer(ROAD_CONNECTOR_CASING_ID)) {
    map.addLayer({
      id: ROAD_CONNECTOR_CASING_ID,
      type: 'line',
      source: ROAD_CONNECTOR_SOURCE_ID,
      filter: ['==', '$type', 'LineString'],
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': '#FFFFFF',
        'line-width': 5.5,
        'line-opacity': 0.9,
      },
    })
  }

  if (!map.getLayer(ROAD_CONNECTOR_LINE_ID)) {
    map.addLayer({
      id: ROAD_CONNECTOR_LINE_ID,
      type: 'line',
      source: ROAD_CONNECTOR_SOURCE_ID,
      filter: ['==', '$type', 'LineString'],
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': '#0F6E56',
        'line-width': 3,
        'line-dasharray': [2, 2.5],
        'line-opacity': 1,
      },
    })
  }

  if (!map.getLayer(ROAD_CONNECTOR_POINT_CASING_ID)) {
    map.addLayer({
      id: ROAD_CONNECTOR_POINT_CASING_ID,
      type: 'circle',
      source: ROAD_CONNECTOR_SOURCE_ID,
      filter: ['==', '$type', 'Point'],
      paint: {
        'circle-radius': 6.5,
        'circle-color': '#FFFFFF',
        'circle-opacity': 0.95,
      },
    })
  }

  if (!map.getLayer(ROAD_CONNECTOR_POINT_INNER_ID)) {
    map.addLayer({
      id: ROAD_CONNECTOR_POINT_INNER_ID,
      type: 'circle',
      source: ROAD_CONNECTOR_SOURCE_ID,
      filter: ['==', '$type', 'Point'],
      paint: {
        'circle-radius': 4.5,
        'circle-color': '#0F6E56',
        'circle-opacity': 1,
      },
    })
  }
}

/**
 * Xóa đường kết nối ra tuyến đường gần nhất
 */
function clearRoadConnector() {
  if (snapPillMarkerInstance) {
    snapPillMarkerInstance.remove()
    snapPillMarkerInstance = null
  }
  const map = mapInstance.value
  if (!map) return
  const source = map.getSource(ROAD_CONNECTOR_SOURCE_ID)
  if (source) {
    source.setData({
      type: 'FeatureCollection',
      features: [],
    })
  }
}

/**
 * Cập nhật đường kẻ đi ra tuyến đường gần nhất:
 * 1. Khi đang trong phiên điều hướng: Nối vị trí của Bạn ra điểm xuất phát của tuyến đường (nếu > 6m).
 * 2. Khi ở chế độ bình thường: Chiếu vị trí Bạn ra tim/mép đường gần nhất, kèm chấm snap và nhãn cự ly.
 */
/**
 * Cập nhật góc xoay của nhãn cự ly để luôn chạy song song dọc theo thân đường kẻ
 */
function updateConnectorLabelRotation() {
  if (
    !snapPillMarkerInstance ||
    !mapInstance.value ||
    !userLocation.value ||
    !activeRouteCoords ||
    activeRouteCoords.length === 0
  ) {
    return
  }

  const map = mapInstance.value
  const startRouteCoord = activeRouteCoords[0]
  const pA = map.project(userLocation.value)
  const pB = map.project(startRouteCoord)
  const dx = pB.x - pA.x
  const dy = pB.y - pA.y
  let angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI

  // Giữ cho chữ luôn thuận chiều đọc (không bị lộn ngược đầu)
  if (angleDeg > 90) {
    angleDeg -= 180
  } else if (angleDeg < -90) {
    angleDeg += 180
  }

  const pillEl = snapPillMarkerInstance
    .getElement()
    ?.querySelector('.loca-road-snap-pill') as HTMLElement | null
  if (pillEl) {
    pillEl.style.transform = `rotate(${angleDeg.toFixed(1)}deg)`
  }
}

/**
 * Cập nhật đường kẻ đi ra tuyến đường gần nhất:
 * CHỈ hiển thị khi người dùng đang trong phiên Điều hướng (activeRouteCoords.length > 0).
 * Nhãn cự ly được đặt tại trung điểm và xoay nghiêng nằm dọc theo thân đường kẻ.
 */
function updateUserRoadConnector() {
  const map = mapInstance.value
  if (!map || !isMapLoaded.value) return

  // CHỈ hiển thị khi đang trong phiên điều hướng active
  if (!activeRouteCoords || activeRouteCoords.length === 0 || !userLocation.value) {
    clearRoadConnector()
    return
  }

  const startRouteCoord = activeRouteCoords[0]
  const distFromStart = calculateHaversineMeters(userLocation.value, startRouteCoord)

  // Nếu người dùng đã đứng ngay trên mặt đường (< 6m) hoặc quá xa (> 500m), không vẽ connector
  if (distFromStart < 6 || distFromStart > 500) {
    clearRoadConnector()
    return
  }

  initRoadConnectorLayers()

  const features: any[] = [
    {
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [userLocation.value, startRouteCoord],
      },
      properties: { role: 'start_access' },
    },
    {
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: startRouteCoord,
      },
      properties: { role: 'start_junction' },
    },
  ]

  const source = map.getSource(ROAD_CONNECTOR_SOURCE_ID)
  if (source) {
    source.setData({
      type: 'FeatureCollection',
      features,
    })
  }

  // Tọa độ trung điểm của đoạn nối
  const midPoint: [number, number] = [
    (userLocation.value[0] + startRouteCoord[0]) / 2,
    (userLocation.value[1] + startRouteCoord[1]) / 2,
  ]

  // Tính góc xoay dọc theo đường kẻ
  const pA = map.project(userLocation.value)
  const pB = map.project(startRouteCoord)
  const dx = pB.x - pA.x
  const dy = pB.y - pA.y
  let angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI
  if (angleDeg > 90) {
    angleDeg -= 180
  } else if (angleDeg < -90) {
    angleDeg += 180
  }

  const distMetersRounded = Math.round(distFromStart)
  const nearestRoad = findNearestRoadPoint(map, userLocation.value)
  const roadSuffix = nearestRoad?.roadName ? ` ra ${nearestRoad.roadName}` : ' ra đường'
  const labelText = `» ${distMetersRounded}m${roadSuffix}`

  if (!snapPillMarkerInstance) {
    const wrap = document.createElement('div')
    wrap.className = 'loca-road-snap-marker-wrap'

    const pill = document.createElement('div')
    pill.className = 'loca-road-snap-pill'
    pill.style.transform = `rotate(${angleDeg.toFixed(1)}deg)`
    pill.innerHTML = `
      <span class="loca-road-snap-text">${escapeHtml(labelText)}</span>
    `
    wrap.appendChild(pill)

    snapPillMarkerInstance = new goongjs.Marker({
      element: wrap,
      anchor: 'center',
    })
      .setLngLat(midPoint)
      .addTo(map)
  } else {
    snapPillMarkerInstance.setLngLat(midPoint)
    const textEl = snapPillMarkerInstance.getElement()?.querySelector('.loca-road-snap-text')
    if (textEl) {
      textEl.textContent = labelText
    }
    const pillEl = snapPillMarkerInstance
      .getElement()
      ?.querySelector('.loca-road-snap-pill') as HTMLElement | null
    if (pillEl) {
      pillEl.style.transform = `rotate(${angleDeg.toFixed(1)}deg)`
    }
  }
}

/**
 * Vẽ tuyến đường điều hướng lên bản đồ
 */
function drawRoute(coordinates: [number, number][], fit = true) {
  const map = mapInstance.value
  if (!map || !coordinates || coordinates.length === 0) return
  activeRouteCoords = [...coordinates]

  initRouteLayers()

  const geojson = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates,
        },
        properties: {},
      },
    ],
  }

  const source = map.getSource(ROUTE_SOURCE_ID)
  if (source) {
    source.setData(geojson)
  }

  if (fit) {
    fitRouteBounds(coordinates)
  }

  // Vẽ thêm đường nối nét đứt ra tuyến đường gần nhất
  updateUserRoadConnector()
}

/**
 * Xóa tuyến đường điều hướng khỏi bản đồ
 */
function clearRoute() {
  activeRouteCoords = []
  const map = mapInstance.value
  if (!map) return

  const source = map.getSource(ROUTE_SOURCE_ID)
  if (source) {
    source.setData({
      type: 'FeatureCollection',
      features: [],
    })
  }

  // Khôi phục lại đường nối ra tuyến đường gần nhất cho người dùng
  updateUserRoadConnector()
}

/**
 * Cập nhật điểm nối cuối cùng của tuyến đường tới xe lưu động đang di chuyển
 */
function updateRouteTail(newDestCoords: [number, number]) {
  if (!activeRouteCoords || activeRouteCoords.length === 0) return
  const map = mapInstance.value
  if (!map) return

  // Co giãn điểm chốt cuối bám sát tọa độ mới của xe
  activeRouteCoords[activeRouteCoords.length - 1] = newDestCoords

  const source = map.getSource(ROUTE_SOURCE_ID)
  if (source) {
    source.setData({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'LineString',
            coordinates: activeRouteCoords,
          },
          properties: {},
        },
      ],
    })
  }
}

/**
 * Căn chỉnh góc nhìn bản đồ bao trọn tuyến đường điều hướng
 */
function fitRouteBounds(coordinates: [number, number][]) {
  const map = mapInstance.value
  if (!map || !coordinates || coordinates.length === 0) return

  let minLng = coordinates[0][0]
  let maxLng = coordinates[0][0]
  let minLat = coordinates[0][1]
  let maxLat = coordinates[0][1]

  for (const [lng, lat] of coordinates) {
    if (lng < minLng) minLng = lng
    if (lng > maxLng) maxLng = lng
    if (lat < minLat) minLat = lat
    if (lat > maxLat) maxLat = lat
  }

  map.fitBounds(
    [
      [minLng, minLat],
      [maxLng, maxLat],
    ],
    {
      padding: { top: 90, bottom: 90, left: 60, right: 60 },
      maxZoom: 16.5,
      duration: 1000,
    },
  )
}

let userMarkerDomElement: HTMLDivElement | null = null

/**
 * Kích hoạt hiệu ứng animation nảy nhún đàn hồi GSAP khi target vào marker người dùng
 */
function playUserMarkerAnimation() {
  if (!userMarkerDomElement) return
  const pinSvg = userMarkerDomElement.querySelector<HTMLElement>('.loca-user-pin-svg')
  const shadow = userMarkerDomElement.querySelector<HTMLElement>('.loca-user-ground-shadow')

  if (!pinSvg) return

  gsap.killTweensOf([pinSvg, shadow].filter(Boolean))

  const tl = gsap.timeline()

  // 1. Hiệu ứng nảy rơi (Bounce Drop): nhấc lên 20px và rơi xuống nảy đàn hồi
  tl.fromTo(
    pinSvg,
    { y: -22, scale: 0.92 },
    { y: 0, scale: 1, duration: 0.72, ease: 'bounce.out' }
  )

  // 2. Hiệu ứng bóng tiếp đất: thu nhỏ khi ghim lên cao và nở ra khi chạm đất
  if (shadow) {
    tl.fromTo(
      shadow,
      { scale: 0.4, opacity: 0.1 },
      { scale: 1, opacity: 0.35, duration: 0.72, ease: 'power2.out' },
      0
    )
  }
}

/**
 * Tạo thẻ DOM HTML cho Marker vị trí người dùng ("Bạn")
 * Đồng bộ 100% hình học, kích thước (34x44), hiệu ứng và style từ AuthMapPanel.vue
 */
function createUserMarkerElement(): HTMLDivElement {
  const root = document.createElement('div')
  root.className = 'loca-map-marker-anchor loca-user-marker-root'
  root.style.width = '34px'
  root.style.height = '44px'
  root.title = 'Vị trí của bạn'

  const inner = document.createElement('div')
  inner.className = 'loca-user-marker-inner is-visible'

  inner.innerHTML = `
    <div class="loca-user-pulse-ring-1"></div>
    <div class="loca-user-ground-shadow"></div>
    <div class="loca-user-pin-svg">
      <svg width="34" height="44" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <filter id="upin-sh-main" x="-25%" y="-15%" width="150%" height="135%">
            <feDropShadow dx="0" dy="2.5" stdDeviation="2" flood-color="#000000" flood-opacity="0.3"/>
          </filter>
        </defs>
        <path d="M 17,42.5 C 17,42.5 2.5,26.5 2.5,15.5 A 14.5,14.5 0 1,1 31.5,15.5 C 31.5,26.5 17,42.5 17,42.5 Z"
          fill="#0F6E56" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"
          filter="url(#upin-sh-main)"/>
        <circle cx="17" cy="15.5" r="4.5" fill="#FFFFFF"/>
      </svg>
    </div>
    <div class="loca-user-badge">Bạn</div>
  `

  root.appendChild(inner)

  // Gắn animation tương tác hover/click
  root.addEventListener('mouseenter', () => {
    inner.classList.add('is-user-focus')
  })

  root.addEventListener('mouseleave', () => {
    inner.classList.remove('is-user-focus')
  })

  root.addEventListener('click', () => {
    playUserMarkerAnimation()
  })

  userMarkerDomElement = root
  return root
}

/**
 * Khởi tạo hoặc cập nhật Marker vị trí người dùng.
 * Marker gắn chặt cố định vào tọa độ GPS thực (draggable: false).
 */
function createOrUpdateUserMarker(
  coords: [number, number],
  accuracy?: number,
  signalLabel?: string,
  triggerBounce = false,
) {
  const map = mapInstance.value
  if (!map) return

  const popupHtml = `
    <div class="loca-popup-card">
      <div class="loca-popup-header">
        <span class="loca-popup-pulse-dot"></span>
        <span class="loca-popup-title">Vị trí GPS của bạn</span>
      </div>
      <div class="loca-popup-body">
        <div class="loca-popup-row">
          <span class="loca-popup-label">Tọa độ:</span>
          <span class="loca-popup-val">${coords[1].toFixed(5)}°B, ${coords[0].toFixed(5)}°Đ</span>
        </div>
        ${signalLabel ? `
        <div class="loca-popup-row">
          <span class="loca-popup-label">Tín hiệu:</span>
          <span class="loca-popup-val-acc">${signalLabel}</span>
        </div>` : (accuracy ? `
        <div class="loca-popup-row">
          <span class="loca-popup-label">Sai số:</span>
          <span class="loca-popup-val-acc">±${Math.round(accuracy)}m</span>
        </div>` : '')}
      </div>
    </div>
  `

  if (!userMarkerInstance.value) {
    const el = createUserMarkerElement()
    const marker = new goongjs.Marker({
      element: el,
      anchor: 'bottom', // Đui nhọn (bottom-center) cắm chính xác tuyệt đối vào tọa độ GPS
      draggable: false, // Bắt buộc false: vị trí thuần GPS, không cho kéo thả sai lệch
    })

    const popup = new goongjs.Popup({
      offset: 48, // Nổi phía trên đỉnh đầu tròn của ghim
      closeButton: false,
      className: 'loca-user-popup',
    }).setHTML(popupHtml)

    marker.setPopup(popup)
    marker.setLngLat(coords).addTo(map)
    userMarkerInstance.value = marker

    // Kích hoạt animation một lần duy nhất khi marker vừa xuất hiện lần đầu trên bản đồ
    setTimeout(() => {
      playUserMarkerAnimation()
    }, 150)
  } else {
    // Cập nhật tọa độ thực tế một cách êm dịu, không giật nảy
    userMarkerInstance.value.setLngLat(coords)
    const popup = userMarkerInstance.value.getPopup()
    if (popup) {
      popup.setHTML(popupHtml)
    }
    if (triggerBounce) {
      playUserMarkerAnimation()
    }
  }
}

/**
 * Cập nhật thông tin popup và độ chính xác mà không làm dịch chuyển vị trí marker
 * (Dùng khi người dùng đứng yên trong vùng đệm deadband để chống rung giật)
 */
function updateUserMarkerInfo(
  coords: [number, number],
  accuracy?: number,
  signalLabel?: string,
) {
  if (accuracy !== undefined) {
    userAccuracy.value = accuracy
  }
  if (!userMarkerInstance.value) {
    createOrUpdateUserMarker(coords, accuracy, signalLabel, false)
    return
  }
  const popup = userMarkerInstance.value.getPopup()
  if (popup) {
    const popupHtml = `
      <div class="loca-popup-card">
        <div class="loca-popup-header">
          <span class="loca-popup-pulse-dot"></span>
          <span class="loca-popup-title">Vị trí GPS của bạn</span>
        </div>
        <div class="loca-popup-body">
          <div class="loca-popup-row">
            <span class="loca-popup-label">Tọa độ:</span>
            <span class="loca-popup-val">${coords[1].toFixed(5)}°B, ${coords[0].toFixed(5)}°Đ</span>
          </div>
          ${signalLabel ? `
          <div class="loca-popup-row">
            <span class="loca-popup-label">Tín hiệu:</span>
            <span class="loca-popup-val-acc">${signalLabel}</span>
          </div>` : (accuracy ? `
          <div class="loca-popup-row">
            <span class="loca-popup-label">Sai số:</span>
            <span class="loca-popup-val-acc">±${Math.round(accuracy)}m</span>
          </div>` : '')}
        </div>
      </div>
    `
    popup.setHTML(popupHtml)
  }
}

/**
 * Cập nhật vị trí người dùng chính xác từ GPS và điều hướng bản đồ
 */
function setUserLocation(
  coords: [number, number],
  fly = true,
  accuracy?: number,
  triggerAnimation = false,
  signalLabel?: string,
) {
  userLocation.value = coords
  if (accuracy !== undefined) {
    userAccuracy.value = accuracy
  }
  const map = mapInstance.value
  if (!map) return

  createOrUpdateUserMarker(coords, accuracy, signalLabel, triggerAnimation && !fly)

  if (fly) {
    try {
      map.flyTo({
        center: coords,
        zoom: 16,
        essential: true,
      })
    } catch (err) {
      console.warn('GoongMap: Bỏ qua lỗi flyTo khi setUserLocation:', err)
    }
    // Khi fly tới đích, kích hoạt target animation
    setTimeout(() => {
      playUserMarkerAnimation()
    }, 450)
  }

  // Tự động kiểm tra và vẽ đường kẻ nối ra tuyến đường gần nhất nếu đứng off-road
  updateUserRoadConnector()
}

/**
 * Xóa marker vị trí người dùng khi chưa có GPS hoặc mất quyền
 */
function clearUserLocation() {
  userLocation.value = null
  userAccuracy.value = null
  if (userMarkerInstance.value) {
    userMarkerInstance.value.remove()
    userMarkerInstance.value = null
  }
  hideCoverageCircle()
}

// ─── Quản lý Service Markers & Popovers (Đồng bộ phong cách AuthMapScene) ─────
interface ServiceMarkerEntry {
  marker: any
  popup: any
  el: HTMLElement
  service: NearbyServiceItem
  animFrameId?: number | null
}

const serviceMarkersMap = new Map<string, ServiceMarkerEntry>()
const activeSelectedServiceId = ref<string | null>(props.selectedServiceId)

function truncateString(str: string, maxLen = 14): string {
  if (!str) return ''
  return str.length > maxLen ? str.slice(0, maxLen - 1) + '…' : str
}

function formatDistanceLabel(meters?: number): string {
  if (meters === undefined || meters === null) return ''
  if (meters < 1000) return `Cách ${Math.round(meters)}m`
  return `Cách ${(meters / 1000).toFixed(1)}km`
}

/**
 * Render chuỗi SVG cho Service Marker theo chuẩn Base duy nhất của AuthMapPanel.vue:
 * - Kích thước chuẩn 34x44, tỷ lệ ghim Teardrop thon gọn thanh lịch: M 17,42.5 ...
 * - Thân ghim mang màu nhận diện của từng danh mục (categories.ts)
 * - Viền trắng sắc nét tương phản cao (#FFFFFF, 2.4px)
 * - Tâm có vòng tròn màu trắng đặc (R=9) làm nền tôn bật icon
 * - Icon Lucide vector đại diện danh mục sắc nét ở tâm mang màu của danh mục
 */
function renderServicePinSvg(service: NearbyServiceItem, isSelected: boolean): string {
  const catConfig = getCategoryConfig(service.categorySlug)
  const color = catConfig.color
  const filterId = `loca-svc-pin-sh-${service.id}`

  return `
    <svg width="34" height="44" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg" class="loca-svc-pin-svg">
      <defs>
        <filter id="${filterId}" x="-25%" y="-15%" width="150%" height="135%">
          <feDropShadow dx="0" dy="${isSelected ? '3.5' : '2.6'}" stdDeviation="${isSelected ? '2.8' : '2.2'}" flood-color="#000000" flood-opacity="${isSelected ? '0.36' : '0.26'}"/>
        </filter>
      </defs>
      <!-- Base Teardrop Pin thân màu danh mục, viền trắng chuẩn AuthMapPanel -->
      <path
        d="M 17,42.5 C 17,42.5 2.5,26.5 2.5,15.5 A 14.5,14.5 0 1,1 31.5,15.5 C 31.5,26.5 17,42.5 17,42.5 Z"
        fill="${color}"
        stroke="#FFFFFF"
        stroke-width="${isSelected ? '2.8' : '2.4'}"
        stroke-linecap="round"
        stroke-linejoin="round"
        filter="url(#${filterId})"
      />
      <!-- Tâm tròn màu trắng sắc nét -->
      <circle cx="17" cy="15.5" r="9" fill="#FFFFFF"/>
      <!-- Icon vector đại diện danh mục màu theo danh mục ở tâm -->
      <g transform="translate(9.5, 8)" style="color: ${color};">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
          ${catConfig.svgInnerPath}
        </svg>
      </g>
    </svg>
  `
}

/**
 * Render HTML cho The Popup chi tiet dich vu voi day du Avatar, Background Cover, Badges va Thong tin.
 * Toan bo gia tri dong tu server phai qua escapeHtml de ngan XSS luu tru.
 * Khong hien thi rating/reviews gia - chi hien khi co du lieu that tu backend.
 */
function renderServicePopupHtml(service: NearbyServiceItem): string {
  const catConfig = getCategoryConfig(service.categorySlug)
  const avatar = safeImageUrl(service.avatarUrl) || safeImageUrl(catConfig.avatarDefault) || ''
  const cover = safeImageUrl(service.coverImageUrl) || safeImageUrl(catConfig.coverDefault) || ''
  const isOpen = service.isActive !== false && (service.operatingStatus === 'available' || service.operatingStatus === 'AVAILABLE')
  const distLabel = service.distanceMeters !== undefined ? formatDistanceLabel(service.distanceMeters) : ''
  const isMobile = service.isLiveLocation || service.locationType === 'mobile'

  const safeName = escapeHtml(service.name)
  const safeAddress = escapeHtml(service.address)
  const safePhone = escapeHtml(service.phone)
  const safeDesc = escapeHtml(service.description) || 'Chưa có thông tin giới thiệu chi tiết.'
  const safeShortName = escapeHtml(catConfig.shortName)
  const safeDistLabel = escapeHtml(distLabel)
  const safeServiceId = escapeHtml(service.id)
  const coverStyle = cover ? `background-image: url('${cover}');` : ''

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
            <span>${isOpen ? 'Đang hoạt động' : 'Tạm nghỉ'}</span>
          </span>
          ${isMobile ? `
          <span class="loca-svc-mobile-badge">
            <span class="loca-svc-mobile-pulse"></span>
            <span>Lưu động</span>
          </span>` : ''}
        </div>
      </div>

      <div class="loca-svc-popup-content">
        <div class="loca-svc-popup-header-row">
          ${avatar ? `<img src="${avatar}" class="loca-svc-popup-avatar" alt="${safeName}" />` : ''}
          <div class="loca-svc-popup-info">
            <h4 class="loca-svc-popup-name" title="${safeName}">${safeName}</h4>
            <div class="loca-svc-popup-meta-row">
              ${safeDistLabel ? `
              <div class="loca-svc-popup-distance">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>
                <span>${safeDistLabel}</span>
              </div>` : ''}
              <span class="loca-svc-popup-type-hint">${escapeHtml(service.locationType === 'mobile' ? 'Xe lưu động' : 'Điểm cố định')}</span>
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

        <div class="loca-svc-popup-actions-row">
          <button type="button" class="loca-svc-popup-action-btn loca-svc-popup-nav-btn" data-action="navigate-loca" data-service-id="${safeServiceId}">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>
            <span>Chỉ đường</span>
          </button>
          <button type="button" class="loca-svc-popup-action-btn loca-svc-popup-detail-btn" data-action="detail" data-service-id="${safeServiceId}">
            <span>Chi tiết</span>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
          </button>
          <button type="button" class="loca-svc-popup-icon-btn loca-svc-popup-ext-btn" data-action="navigate-external" data-service-id="${safeServiceId}" title="Mở bản đồ ngoài (Google Maps)">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
          </button>
        </div>
      </div>
    </div>
  `
}

/**
 * Tạo thẻ DOM HTML cho Service Marker
 * Đặt nhãn tên ở phía dưới chân ghim chuẩn AuthMapPanel.vue
 * Hỗ trợ Toggle: Click lại marker đang chọn sẽ đóng popover & untarget
 */
function createServiceMarkerElement(service: NearbyServiceItem, isSelected: boolean): HTMLElement {
  const catConfig = getCategoryConfig(service.categorySlug)
  const root = document.createElement('div')
  root.className = 'loca-map-marker-anchor loca-svc-marker-root'
  root.style.width = '34px'
  root.style.height = '44px'
  root.setAttribute('data-service-id', service.id)
  root.title = `${service.name} (${catConfig.shortName})`

  const inner = document.createElement('div')
  inner.className = `loca-svc-marker-inner is-visible ${isSelected ? 'is-target-focus' : ''}`

  inner.innerHTML = `
    <div class="loca-svc-ground-shadow"></div>
    <div class="loca-svc-pin-wrap ${isSelected ? 'is-target-pin' : ''}">
      ${renderServicePinSvg(service, isSelected)}
    </div>
    <div class="loca-svc-label-pill ${isSelected ? 'is-target-label' : ''}">
      <span class="loca-svc-label-text">${escapeHtml(truncateString(service.name, 18))}</span>
    </div>
  `

  root.appendChild(inner)

  // Tương tác hover
  root.addEventListener('mouseenter', () => {
    if (activeSelectedServiceId.value !== service.id) {
      inner.classList.add('is-target-focus')
    }
  })

  root.addEventListener('mouseleave', () => {
    if (activeSelectedServiceId.value !== service.id) {
      inner.classList.remove('is-target-focus')
    }
  })

  // Thao tác Toggle: Nếu đang target marker này, click lại sẽ tắt popover và untarget
  root.addEventListener('click', (ev) => {
    ev.stopPropagation()
    if (activeSelectedServiceId.value === service.id) {
      clearSelectedService(true)
      emit('unselect-service')
    } else {
      selectService(service.id, true)
      emit('select-service', service)
    }
  })

  return root
}

// ─── Quản lý Other Users (Bảo mật: Chỉ hiển thị tài xế khi hệ thống kích hoạt) ───────────────
interface OtherUserMarkerEntry {
  marker: any
  popup: any
  el: HTMLElement
  user: NearbyUserItem
}

const otherUserMarkersMap = new Map<string, OtherUserMarkerEntry>()

function renderOtherUserPinSvg(user: NearbyUserItem): string {
  const pinColor = '#2563EB'
  const filterId = `loca-driver-sh-${user.id}`

  return `
    <svg width="34" height="44" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg" class="loca-other-user-pin-svg">
      <defs>
        <filter id="${filterId}" x="-25%" y="-15%" width="150%" height="135%">
          <feDropShadow dx="0" dy="2.6" stdDeviation="2.2" flood-color="#000000" flood-opacity="0.28"/>
        </filter>
      </defs>
      <!-- Base Teardrop Pin đồng bộ chuẩn AuthMapPanel -->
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
          <path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>
        </svg>
      </g>
    </svg>
  `
}

function calcDistKm(c1: [number, number], c2: [number, number]): number {
  const R = 6371
  const dLat = ((c2[1] - c1[1]) * Math.PI) / 180
  const dLon = ((c2[0] - c1[0]) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((c1[1] * Math.PI) / 180) *
      Math.cos((c2[1] * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}

function renderOtherUserPopupHtml(user: NearbyUserItem): string {
  const roleLabel = 'Tài xế trực tuyến'
  let distStr = ''
  if (userLocation.value) {
    const dKm = calcDistKm(userLocation.value, [user.longitude, user.latitude])
    distStr = dKm < 1 ? `Cách ${Math.round(dKm * 1000)}m` : `Cách ${dKm.toFixed(1)}km`
  }

  return `
    <div class="loca-other-user-popup-card">
      <div class="loca-other-user-popup-header">
        <div class="loca-other-user-avatar-wrap">
          ${user.avatarUrl ? `<img src="${user.avatarUrl}" class="loca-other-user-avatar" alt="${user.name}" />` : `
          <div class="loca-other-user-avatar-placeholder">${user.name.charAt(0).toUpperCase()}</div>`}
          <span class="loca-other-user-status-dot"></span>
        </div>
        <div class="loca-other-user-info">
          <h4 class="loca-other-user-name">${user.name}</h4>
          <span class="loca-other-user-role">${roleLabel}</span>
        </div>
      </div>
      ${distStr ? `
      <div class="loca-other-user-dist">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        <span>${distStr}</span>
      </div>` : ''}
    </div>
  `
}

function createOtherUserMarkerElement(user: NearbyUserItem): HTMLElement {
  const root = document.createElement('div')
  root.className = 'loca-map-marker-anchor loca-other-user-marker-root'
  root.style.width = '34px'
  root.style.height = '44px'
  root.setAttribute('data-user-id', user.id)
  root.title = `${user.name} (Tài xế trực tuyến)`

  const inner = document.createElement('div')
  inner.className = 'loca-svc-marker-inner is-visible'

  inner.innerHTML = `
    <div class="loca-svc-ground-shadow"></div>
    <div class="loca-svc-pin-wrap">
      ${renderOtherUserPinSvg(user)}
    </div>
    <div class="loca-svc-label-pill">
      <span class="loca-svc-label-text">${escapeHtml(truncateString(user.name, 14))}</span>
    </div>
  `

  root.appendChild(inner)

  root.addEventListener('click', (ev) => {
    ev.stopPropagation()
    emit('select-user', user)
  })

  return root
}

function updateOtherUserMarkers() {
  const map = mapInstance.value
  if (!map) return

  // BẢO MẬT & QUYỀN RIÊNG TƯ:
  // Khách hàng không cung cấp dịch vụ luôn được private và KHÔNG BAO GIỜ hiển thị công khai.
  // Chỉ tài xế / đối tác được hệ thống kích hoạt chế độ trực tuyến trong luồng đặt phương tiện mới có thể hiển thị.
  const eligibleUsers = (props.otherUsers || []).filter(
    (u) => u.role === 'driver' && u.status === 'online'
  )

  const currentIds = new Set(eligibleUsers.map((u) => u.id))

  for (const [id, entry] of otherUserMarkersMap.entries()) {
    if (!currentIds.has(id)) {
      entry.marker.remove()
      otherUserMarkersMap.delete(id)
    }
  }

  for (const user of eligibleUsers) {
    if (typeof user.latitude !== 'number' || typeof user.longitude !== 'number') continue
    const coords: [number, number] = [user.longitude, user.latitude]

    if (otherUserMarkersMap.has(user.id)) {
      const entry = otherUserMarkersMap.get(user.id)!
      entry.user = user
      entry.marker.setLngLat(coords)
      entry.popup.setHTML(renderOtherUserPopupHtml(user))
    } else {
      const el = createOtherUserMarkerElement(user)
      const marker = new goongjs.Marker({
        element: el,
        anchor: 'bottom',
        draggable: false,
      })

      const popup = new goongjs.Popup({
        offset: 46,
        closeButton: false,
        className: 'loca-other-user-popup',
      }).setHTML(renderOtherUserPopupHtml(user))

      marker.setPopup(popup)
      marker.setLngLat(coords).addTo(map)
      otherUserMarkersMap.set(user.id, { marker, popup, el, user })
    }
  }
}

/**
 * Cập nhật danh sách ghim dịch vụ trên bản đồ dựa theo props.services
 */
/**
 * Trượt mượt mà tọa độ của Marker dịch vụ di động bằng JavaScript lerp (requestAnimationFrame)
 * Chạy trực tiếp qua marker.setLngLat native của GoongJS, đảm bảo xe lướt mượt mà dọc đường phố
 * và hoàn toàn KHÔNG bị trôi lệch, giật lắc khi người dùng zoom hoặc pan bản đồ.
 */
function smoothGlideMarker(entry: ServiceMarkerEntry, targetCoords: [number, number], durationMs = 2300) {
  if (entry.animFrameId) {
    cancelAnimationFrame(entry.animFrameId)
    entry.animFrameId = null
  }

  const currentLngLat = entry.marker.getLngLat()
  if (!currentLngLat) {
    entry.marker.setLngLat(targetCoords)
    return
  }

  const startLng = currentLngLat.lng
  const startLat = currentLngLat.lat
  const [endLng, endLat] = targetCoords

  const dLng = endLng - startLng
  const dLat = endLat - startLat

  // Tính khoảng cách ước lượng theo mét
  const distMeters = Math.hypot(
    dLng * 111320 * Math.cos((startLat * Math.PI) / 180),
    dLat * 110574,
  )

  // Nếu vị trí gần như đứng yên (< 0.1m) không cần render lại
  if (distMeters < 0.1) return

  // Nếu vị trí nhảy quá xa (> 300m - khởi tạo/reset chặng) -> cập nhật tức thì không animate
  if (distMeters > 300) {
    entry.marker.setLngLat(targetCoords)
    return
  }

  const startTime = performance.now()

  function step(now: number) {
    const elapsed = now - startTime
    const progress = Math.min(1, elapsed / durationMs)
    // Chuyển động tuyến tính (linear) phản ánh chính xác vận tốc đều đặn của xe
    const curLng = startLng + dLng * progress
    const curLat = startLat + dLat * progress
    entry.marker.setLngLat([curLng, curLat])

    if (progress < 1) {
      entry.animFrameId = requestAnimationFrame(step)
    } else {
      entry.marker.setLngLat(targetCoords)
      entry.animFrameId = null
    }
  }

  entry.animFrameId = requestAnimationFrame(step)
}

function updateServiceMarkers() {
  const map = mapInstance.value
  if (!map) return

  const currentIds = new Set((props.services || []).map((s) => s.id))

  // 1. Xóa các marker không còn nằm trong props.services
  for (const [id, entry] of serviceMarkersMap.entries()) {
    if (!currentIds.has(id)) {
      if (entry.animFrameId) {
        cancelAnimationFrame(entry.animFrameId)
        entry.animFrameId = null
      }
      entry.marker.remove()
      serviceMarkersMap.delete(id)
    }
  }

  // 2. Thêm mới hoặc cập nhật marker hiện tại
  for (const service of props.services || []) {
    if (typeof service.latitude !== 'number' || typeof service.longitude !== 'number') continue
    const coords: [number, number] = [service.longitude, service.latitude]
    const isSelected = activeSelectedServiceId.value === service.id

    if (serviceMarkersMap.has(service.id)) {
      const entry = serviceMarkersMap.get(service.id)!
      entry.service = service
      if (service.isLiveLocation || service.locationType === 'mobile') {
        smoothGlideMarker(entry, coords, 2300)
      } else {
        entry.marker.setLngLat(coords)
      }
      entry.popup.setHTML(renderServicePopupHtml(service))
    } else {
      const el = createServiceMarkerElement(service, isSelected)
      const marker = new goongjs.Marker({
        element: el,
        anchor: 'bottom',
        draggable: false,
      })

      const popup = new goongjs.Popup({
        offset: 54,
        closeButton: true,
        className: 'loca-service-popup',
      }).setHTML(renderServicePopupHtml(service))

      // Lắng nghe đóng popup bằng nút 'X' để untarget và zoom out về góc nhìn cũ
      popup.on('close', () => {
        if (activeSelectedServiceId.value === service.id) {
          clearSelectedService(true)
          emit('unselect-service')
        }
      })

      marker.setPopup(popup)
      marker.setLngLat(coords).addTo(map)

      serviceMarkersMap.set(service.id, {
        marker,
        popup,
        el,
        service,
      })

      if (isSelected) {
        marker.togglePopup()
      }
    }
  }

  // Áp dụng trạng thái ẩn marker nếu đang trong phiên điều hướng active
  if (props.navigatingServiceId) {
    applyNavigationMarkerVisibility(props.navigatingServiceId)
  }
}

/**
 * Cập nhật lại màu nền Pin khi Theme hệ thống thay đổi (Sáng/Tối)
 */
function updateAllServiceMarkerThemes() {
  for (const [id, entry] of serviceMarkersMap.entries()) {
    const isSelected = activeSelectedServiceId.value === id
    const pinWrap = entry.el.querySelector('.loca-svc-pin-svg-wrap')
    if (pinWrap) {
      pinWrap.innerHTML = renderServicePinSvg(entry.service, isSelected)
    }
  }
}

/**
 * Chọn và highlight một marker dịch vụ, mở popup thông tin:
 * - Lưu lại góc nhìn trước đó (center, zoom)
 * - Tự động zoom in lại gần marker (zoom 16.5)
 * - Làm mờ tất cả các marker dịch vụ khác trên bản đồ (dimming)
 */
function selectService(serviceId: string, autoZoom = true) {
  const map = mapInstance.value
  if (!map) return

  // Lưu góc nhìn trước đó nếu chưa lưu
  if (!previousViewport) {
    const center = map.getCenter()
    previousViewport = {
      center: [center.lng, center.lat],
      zoom: map.getZoom(),
    }
  }

  activeSelectedServiceId.value = serviceId

  serviceMarkersMap.forEach((entry, id) => {
    const isThisSelected = id === serviceId
    const inner = entry.el.querySelector<HTMLElement>('.loca-svc-marker-inner')
    const pinWrap = entry.el.querySelector<HTMLElement>('.loca-svc-pin-svg-wrap')
    const labelPill = entry.el.querySelector<HTMLElement>('.loca-svc-label-pill')

    if (isThisSelected) {
      entry.el.classList.add('is-selected', 'is-target')
      entry.el.classList.remove('is-dimmed')
      if (inner) inner.classList.add('is-target-focus')
      if (labelPill) labelPill.classList.add('is-target-label')
      if (pinWrap) {
        pinWrap.innerHTML = renderServicePinSvg(entry.service, true)
      }
      const popup = entry.marker.getPopup()
      if (popup && !popup.isOpen()) {
        entry.marker.togglePopup()
      }
    } else {
      entry.el.classList.remove('is-selected', 'is-target')
      entry.el.classList.add('is-dimmed')
      if (inner) inner.classList.remove('is-target-focus')
      if (labelPill) labelPill.classList.remove('is-target-label')
      if (pinWrap) {
        pinWrap.innerHTML = renderServicePinSvg(entry.service, false)
      }
    }
  })

  // Làm mờ nhẹ marker người dùng
  if (userMarkerDomElement) {
    userMarkerDomElement.classList.add('is-dimmed-subtle')
  }

  // Tự động bay/zoom lại gần marker với animation êm ái, từ tốn
  if (autoZoom) {
    const targetEntry = serviceMarkersMap.get(serviceId)
    if (targetEntry) {
      map.flyTo({
        center: [targetEntry.service.longitude, targetEntry.service.latitude],
        zoom: 16.2,
        speed: 0.65,
        curve: 1.3,
        duration: 1200,
        essential: true,
      })
    }
  }
}

/**
 * Bay đến vị trí của một dịch vụ và kích hoạt popup
 */
function flyToService(serviceId: string, zoom = 16) {
  const entry = serviceMarkersMap.get(serviceId)
  if (!entry) return
  const coords: [number, number] = [entry.service.longitude, entry.service.latitude]
  flyTo(coords, zoom)
  selectService(serviceId, false)
}

/**
 * Hủy chọn dịch vụ và đóng popup:
 * - Khôi phục độ rõ cho tất cả các marker
 * - Tự động zoom out về lại góc nhìn và độ phóng to cũ êm ái
 */
function clearSelectedService(autoZoomOut = true) {
  const map = mapInstance.value
  activeSelectedServiceId.value = null

  serviceMarkersMap.forEach((entry) => {
    entry.el.classList.remove('is-selected', 'is-target', 'is-dimmed')
    const inner = entry.el.querySelector<HTMLElement>('.loca-svc-marker-inner')
    const pinWrap = entry.el.querySelector<HTMLElement>('.loca-svc-pin-svg-wrap')
    const labelPill = entry.el.querySelector<HTMLElement>('.loca-svc-label-pill')
    if (inner) inner.classList.remove('is-target-focus')
    if (labelPill) labelPill.classList.remove('is-target-label')
    if (pinWrap) {
      pinWrap.innerHTML = renderServicePinSvg(entry.service, false)
    }
    const popup = entry.marker.getPopup()
    if (popup && popup.isOpen()) {
      popup.remove()
    }
  })

  if (userMarkerDomElement) {
    userMarkerDomElement.classList.remove('is-dimmed-subtle')
  }

  // Phục hồi lại góc nhìn trước đó với chuyển động êm dịu
  if (autoZoomOut && previousViewport && map) {
    map.flyTo({
      center: previousViewport.center,
      zoom: previousViewport.zoom,
      speed: 0.65,
      curve: 1.3,
      duration: 1100,
      essential: true,
    })
    previousViewport = null
  }
}

// Xử lý sự kiện click các nút hành động bên trong thẻ Popup dịch vụ
function handlePopupActionClick(e: MouseEvent) {
  const target = (e.target as HTMLElement)?.closest('[data-action]')
  if (target) {
    const action = target.getAttribute('data-action')
    const svcId = target.getAttribute('data-service-id')
    if (svcId) {
      const entry = serviceMarkersMap.get(svcId)
      if (entry) {
        if (action === 'navigate-loca') {
          emit('navigate-loca', entry.service)
        } else if (action === 'navigate-external') {
          emit('navigate-external', entry.service)
        } else if (action === 'detail') {
          emit('detail-service', entry.service)
        }
      }
    }
  }
}

// Theo dõi props thay đổi để cập nhật marker đồng bộ
watch(
  () => props.services,
  () => {
    updateServiceMarkers()
  },
  { deep: true },
)

watch(
  () => props.selectedServiceId,
  (newId) => {
    if (newId) {
      selectService(newId)
    } else {
      clearSelectedService()
    }
  },
)

watch(
  () => props.otherUsers,
  () => {
    updateOtherUserMarkers()
  },
  { deep: true },
)

watch(
  () => themeStore.isDark,
  () => {
    updateAllServiceMarkerThemes()
  },
)

/**
 * Ẩn toàn bộ marker dịch vụ và người dùng khác khi đang bật chế độ chỉ đường.
 * Chỉ giữ lại duy nhất 2 ghim: Marker vị trí của "Bạn" và Marker điểm đến (navigatingId).
 */
function applyNavigationMarkerVisibility(navigatingId: string | null) {
  for (const [id, entry] of serviceMarkersMap.entries()) {
    if (!navigatingId) {
      entry.el.classList.remove('is-nav-hidden')
    } else {
      if (id === navigatingId) {
        entry.el.classList.remove('is-nav-hidden')
      } else {
        entry.el.classList.add('is-nav-hidden')
      }
    }
  }

  // Đóng toàn bộ popover khi bắt đầu điều hướng để không che khuất lộ trình
  if (navigatingId) {
    serviceMarkersMap.forEach((entry) => {
      const popup = entry.marker.getPopup()
      if (popup && popup.isOpen()) {
        popup.remove()
      }
    })
  }

  for (const [, entry] of otherUserMarkersMap.entries()) {
    if (!navigatingId) {
      entry.el.classList.remove('is-nav-hidden')
    } else {
      entry.el.classList.add('is-nav-hidden')
    }
  }
}

watch(
  () => props.navigatingServiceId,
  (newNavId) => {
    applyNavigationMarkerVisibility(newNavId || null)
  },
  { immediate: true },
)

/**
 * Đổi style bản đồ linh hoạt và sạch sẽ với { diff: false }
 */
function setMapStyle(styleUrl: string) {
  if (!styleUrl || styleUrl === currentAppliedStyleUrl.value) return
  currentAppliedStyleUrl.value = styleUrl

  const map = mapInstance.value
  if (map) {
    try {
      map.setStyle(styleUrl, { diff: false })
    } catch (e) {
      console.error('Error changing map style:', e)
    }
  } else {
    pendingStyleUrl.value = styleUrl
  }
}

/**
 * Khởi tạo bản đồ Goong JS
 */
async function initMap(cfg: MapConfigResponse) {
  if (!mapContainer.value || isInitializingMap) return
  isInitializingMap = true

  try {
    const effectiveTilesKey = cfg.mapTilesKey || import.meta.env.VITE_GOONG_MAPTILES_KEY || 'K08aFsn1NctLNmRcZQOivVE5rb9LZCwDiji2YG51'
    if (!effectiveTilesKey) {
      throw new Error('Chưa có Goong MapTiles Key. Vui lòng kiểm tra cấu hình server.')
    }

    // Nếu đã có instance cũ, dọn sạch trước để ngăn chặn tuyệt đối lỗi 2 bản đồ đè nhau
    if (mapInstance.value) {
      try {
        if (userMarkerInstance.value) {
          userMarkerInstance.value.remove()
          userMarkerInstance.value = null
        }
        mapInstance.value.remove()
      } catch (e) {
        console.warn('Lỗi khi hủy map instance cũ:', e)
      }
      mapInstance.value = null
    }

    activeTilesKey.value = effectiveTilesKey
    goongjs.accessToken = effectiveTilesKey

    const initialCenter = props.center || cfg.defaultCenter || [105.83991, 21.02800]
    const initialZoom = props.zoom ?? cfg.defaultZoom ?? 12

    const targetStyle = cfg.styleUrl && cfg.mapTilesKey ? cfg.styleUrl : getStyleUrl(effectiveTilesKey, props.mapType, themeStore.isDark)
    currentAppliedStyleUrl.value = targetStyle

    const map = new goongjs.Map({
      container: mapContainer.value,
      style: targetStyle,
      center: initialCenter,
      zoom: initialZoom,
    })

    // Gán ngay lập tức để toàn bộ watcher và component cha nhận diện bản đồ đã tồn tại
    mapInstance.value = map
    isInitializingMap = false

    if (props.showDefaultNavigation) {
      map.addControl(new goongjs.NavigationControl(), 'top-right')
    }

    map.on('load', () => {
      isLoading.value = false
      isMapLoaded.value = true
      currentCenter.value = [map.getCenter().lng, map.getCenter().lat]
      currentZoom.value = map.getZoom()

      initCoverageLayers()
      initRoadConnectorLayers()

      // Chỉ cắm marker nếu đã có tọa độ GPS thật của người dùng
      if (userLocation.value) {
        createOrUpdateUserMarker(userLocation.value, userAccuracy.value || undefined)
        updateUserRoadConnector()
      }

      // Cắm các marker dịch vụ lân cận đã tải
      updateServiceMarkers()
      // Cắm các marker người dùng khác lân cận
      updateOtherUserMarkers()

      if (pendingStyleUrl.value) {
        const target = pendingStyleUrl.value
        pendingStyleUrl.value = null
        setMapStyle(target)
      }

      emit('load', map)
    })

    map.on('style.load', () => {
      initCoverageLayers()
      initRoadConnectorLayers()
      if (isCoverageVisible.value && userLocation.value) {
        renderCoverageCircle(userLocation.value, coverageRadius.value)
      }
      if (userLocation.value) {
        // Tái tạo lại marker an toàn sau khi style bản đồ thay đổi
        if (userMarkerInstance.value) {
          userMarkerInstance.value.remove()
          userMarkerInstance.value = null
        }
        createOrUpdateUserMarker(userLocation.value, userAccuracy.value || undefined)
      }
      updateServiceMarkers()
      updateOtherUserMarkers()
      updateUserRoadConnector()
    })

    map.on('click', (e: any) => {
      // Nếu đang có marker dịch vụ được target, click ra nền bản đồ sẽ tự động tắt popover và zoom out về vị trí cũ
      if (activeSelectedServiceId.value) {
        clearSelectedService(true)
        emit('unselect-service')
      }

      emit('click', {
        lng: e.lngLat.lng,
        lat: e.lngLat.lat,
        originalEvent: e.originalEvent,
      })
    })

    map.on('moveend', () => {
      if (map) {
        const center = map.getCenter()
        currentCenter.value = [center.lng, center.lat]
        currentZoom.value = map.getZoom()
        emit('moveend', {
          center: currentCenter.value,
          zoom: currentZoom.value,
        })
        // Cập nhật lại đường kẻ ra đường lộ khi camera di chuyển hoặc zoom thay đổi
        updateUserRoadConnector()
      }
    })

    map.on('move', () => {
      // Giữ cho nhãn cự ly luôn bám sát góc xoay của đường kẻ khi di chuyển/xoay bản đồ
      updateConnectorLabelRotation()
    })

    map.on('webglcontextlost', (e: any) => {
      console.error('GoongMap WebGL Context Lost:', e)
      const msg = 'Mất kết nối WebGL đồ họa bản đồ. Vui lòng thử lại.'
      errorMessage.value = msg
      emit('error', msg)
    })

    map.on('error', (e: any) => {
      const errObj = e?.error || e
      const errMsg = errObj?.message || String(errObj || '')

      // Phân loại các lỗi không gây gián đoạn (Non-fatal runtime errors):
      // - Lỗi NetworkError / Abort do camera chuyển động nhanh (flyTo, pan, zoom) khiến browser hủy request tile trung gian
      // - Lỗi tải tile đơn lẻ (404, status 0, timeout)
      // - Lỗi sprite / font glyphs phụ
      const isAbortOrNetworkGlitch =
        errMsg.includes('NetworkError') ||
        errMsg.includes('abort') ||
        errMsg.includes('Failed to fetch') ||
        errMsg.includes('Load failed')

      const isTileOrAssetError =
        Boolean(e?.sourceId) ||
        Boolean(e?.tile) ||
        errMsg.includes('tile') ||
        errMsg.includes('sprite') ||
        errMsg.includes('glyph')

      // Nếu bản đồ đã tải xong (isMapLoaded) và chỉ là lỗi tài nguyên tile/mạng nhất thời trong lúc người dùng điều hướng:
      if (isMapLoaded.value && (isAbortOrNetworkGlitch || isTileOrAssetError)) {
        console.warn('GoongMap: Bỏ qua lỗi tài nguyên tile/mạng nhất thời khi điều hướng:', errMsg)
        emit('error', errMsg)
        return
      }

      // Ngược lại, nếu chưa load xong bản đồ (lỗi khởi tạo style/key ban đầu) hoặc lỗi crash hệ thống:
      console.error('GoongMap Runtime Error:', e)
      const finalMsg = errMsg || 'Có lỗi xảy ra trong quá trình tải bản đồ'
      errorMessage.value = finalMsg
      emit('error', finalMsg)
    })
  } catch (err: any) {
    console.error('GoongMap Init Error:', err)
    const errText = err?.message || 'Không thể khởi tạo bản đồ Goong Map'
    errorMessage.value = errText
    isLoading.value = false
    isInitializingMap = false
    emit('error', errText)
  }
}

/**
 * Xử lý khi người dùng nhấn "Thử lại" trên giao diện báo lỗi
 */
async function handleRetry() {
  errorMessage.value = null
  isMapLoaded.value = false
  if (mapInstance.value) {
    try {
      if (userMarkerInstance.value) {
        userMarkerInstance.value.remove()
        userMarkerInstance.value = null
      }
      mapInstance.value.remove()
    } catch (e) {
      console.warn('Lỗi khi hủy map instance cũ khi thử lại:', e)
    }
    mapInstance.value = null
  }
  isInitializingMap = false
  await loadAndBootstrap()
}

/**
 * Tải cấu hình và bootstrap bản đồ
 */
async function loadAndBootstrap() {
  if (mapInstance.value || isInitializingMap) return
  isLoading.value = true
  errorMessage.value = null

  try {
    let resolvedConfig = props.config
    if (!resolvedConfig) {
      const rawConfig = await mapService.getMap()
      const styleUrl = getStyleUrl(rawConfig.mapTilesKey, props.mapType, themeStore.isDark)
      resolvedConfig = {
        ...rawConfig,
        styleUrl,
      }
    }
    await initMap(resolvedConfig)
  } catch (err: any) {
    errorMessage.value = err?.message || 'Không thể lấy dữ liệu cấu hình từ API server'
    isLoading.value = false
  }
}

// Tự động đồng bộ giao diện bản đồ khi Theme hệ thống thay đổi
watch(
  () => themeStore.isDark,
  (isDark) => {
    if (props.mapType === 'street' && activeTilesKey.value) {
      const targetStyle = getStyleUrl(activeTilesKey.value, 'street', isDark)
      setMapStyle(targetStyle)
    }
  },
)

// Tự động đồng bộ khi chuyển chế độ bản đồ (Đường phố / Vệ tinh)
watch(
  () => props.mapType,
  (newType) => {
    if (activeTilesKey.value) {
      const targetStyle = getStyleUrl(activeTilesKey.value, newType, themeStore.isDark)
      setMapStyle(targetStyle)
    }
  },
)

// Quan sát khi props config được cập nhật từ ngoài
watch(
  () => props.config,
  (newCfg) => {
    if (newCfg) {
      if (!mapInstance.value && !isInitializingMap) {
        initMap(newCfg)
      } else if (newCfg.styleUrl) {
        setMapStyle(newCfg.styleUrl)
      }
    }
  },
  { deep: true },
)

// Điều hướng nhanh đến tọa độ bất kỳ với tốc độ êm dịu, mượt mà
function flyTo(coords: [number, number], targetZoom = 16) {
  if (!coords || typeof coords[0] !== 'number' || typeof coords[1] !== 'number' || isNaN(coords[0]) || isNaN(coords[1])) {
    console.warn('GoongMap: Tọa độ không hợp lệ khi gọi flyTo:', coords)
    return
  }
  if (mapInstance.value) {
    try {
      mapInstance.value.flyTo({
        center: coords,
        zoom: targetZoom,
        speed: 0.65,
        curve: 1.3,
        duration: 1200,
        essential: true,
      })
    } catch (e) {
      console.warn('GoongMap: Bỏ qua lỗi flyTo:', e)
    }
  }
}

// Phóng to
function zoomIn() {
  if (mapInstance.value) {
    mapInstance.value.zoomIn()
  }
}

// Thu nhỏ
function zoomOut() {
  if (mapInstance.value) {
    mapInstance.value.zoomOut()
  }
}

// Khôi phục góc nhìn hướng Bắc
function resetNorth() {
  if (mapInstance.value) {
    mapInstance.value.resetNorth()
  }
}

onMounted(() => {
  loadAndBootstrap()
  document.addEventListener('click', handlePopupActionClick)
})

onUnmounted(() => {
  document.removeEventListener('click', handlePopupActionClick)
  if (autoHideTimer) {
    clearTimeout(autoHideTimer)
    autoHideTimer = null
  }
  if (userMarkerInstance.value) {
    userMarkerInstance.value.remove()
    userMarkerInstance.value = null
  }
  serviceMarkersMap.forEach((entry) => {
    if (entry.animFrameId) {
      cancelAnimationFrame(entry.animFrameId)
      entry.animFrameId = null
    }
    entry.marker.remove()
  })
  serviceMarkersMap.clear()
  otherUserMarkersMap.forEach((entry) => {
    entry.marker.remove()
  })
  otherUserMarkersMap.clear()
  if (mapInstance.value) {
    mapInstance.value.remove()
    mapInstance.value = null
  }
})

function updateLiveServiceMarker(
  serviceId: string,
  coords: [number, number],
  _bearing?: number,
  _speedKmH?: number,
  meta?: any,
) {
  if (serviceMarkersMap.has(serviceId)) {
    const entry = serviceMarkersMap.get(serviceId)!
    smoothGlideMarker(entry, coords, 1600)
    if (meta && entry.service) {
      Object.assign(entry.service, meta)
    }
  }
}

// Expose các phương thức hữu ích ra bên ngoài qua template ref
defineExpose({
  getMapInstance: () => mapInstance.value,
  flyTo,
  flyToService,
  selectService,
  clearSelectedService,
  getServiceMarkersCount: () => serviceMarkersMap.size,
  updateLiveServiceMarker,
  drawRoute,
  clearRoute,
  updateRouteTail,
  fitRouteBounds,
  zoomIn,
  zoomOut,
  resetNorth,
  setMapStyle,
  setUserLocation,
  updateUserMarkerInfo,
  clearUserLocation,
  updateUserRoadConnector,
  playUserMarkerAnimation,
  showCoverageCircle,
  hideCoverageCircle,
  getUserLocation: () => userLocation.value,
  isLoading,
  isMapLoaded,
  retry: handleRetry,
  currentCenter,
  currentZoom,
  coverageRadius,
  isCoverageVisible,
  activeTilesKey,
  currentAppliedStyleUrl,
})
</script>

<template>
  <div class="relative w-full h-full min-h-screen overflow-hidden select-none bg-(--bg-app) text-(--text-main)">
    <!-- Khung canvas chứa bản đồ Goong -->
    <div ref="mapContainer" class="absolute inset-0 w-full h-full z-0" />

    <!-- Trạng thái đang tải (Chỉ gồm GIF và chữ 'Đang tải bản đồ', không khối bọc ngoài) -->
    <Transition name="loca-loading-fade">
      <div
        v-if="isLoading"
        class="absolute inset-0 z-50 flex flex-col items-center justify-center bg-(--bg-app)/80 backdrop-blur-md select-none pointer-events-auto"
      >
        <!-- Hỗ trợ slot #loading cho phép tùy biến nếu muốn -->
        <slot name="loading" :is-loading="isLoading">
          <div class="flex flex-col items-center justify-center text-center">
            <!-- Ảnh GIF bản đồ không gian động trực tiếp -->
            <img
              :src="mapsGif"
              alt="Đang tải bản đồ"
              class="w-28 h-28 sm:w-32 sm:h-32 object-contain pointer-events-none select-none drop-shadow-sm"
            />
            <!-- Phần text duy nhất: Đang tải bản đồ -->
            <span class="text-sm sm:text-base font-medium text-(--text-main) mt-2 tracking-wide">
              Đang tải bản đồ
            </span>
          </div>
        </slot>
      </div>
    </Transition>

    <!-- Trạng thái lỗi nếu không tải được bản đồ hoặc thiếu key (Tương tự như giao diện Đang tải bản đồ) -->
    <Transition name="loca-loading-fade">
      <div
        v-if="errorMessage && !isLoading"
        class="absolute inset-0 z-50 flex flex-col items-center justify-center bg-(--bg-app)/80 backdrop-blur-md select-none pointer-events-auto p-6"
      >
        <!-- Hỗ trợ slot #error cho phép tùy biến nếu muốn -->
        <slot name="error" :error-message="errorMessage" :retry="handleRetry">
          <div class="flex flex-col items-center justify-center text-center max-w-sm">
            <!-- Ảnh GIF báo lỗi bản đồ không gian tương tự như maps.gif -->
            <img
              :src="mapErrorGif"
              alt="Không thể tải bản đồ"
              class="w-28 h-28 sm:w-32 sm:h-32 object-contain pointer-events-none select-none drop-shadow-sm"
            />
            <!-- Tiêu đề lỗi duy nhất: Không thể tải bản đồ -->
            <span class="text-sm sm:text-base font-medium text-(--text-main) mt-2 tracking-wide">
              Không thể tải bản đồ
            </span>
            <!-- Mô tả lỗi ngắn gọn tinh tế -->
            <p v-if="errorMessage" class="text-xs text-(--text-muted) mt-1 max-w-xs text-center leading-relaxed">
              {{ errorMessage }}
            </p>
            <!-- Nút Thử lại chuẩn Design System -->
            <button
              type="button"
              class="mt-4 px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-semibold bg-[#0F6E56] hover:bg-[#08503E] active:scale-95 text-white rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-2 group"
              @click="handleRetry"
            >
              <RotateCcw class="w-4 h-4 group-hover:-rotate-45 transition-transform duration-200" />
              <span>Thử lại</span>
            </button>
          </div>
        </slot>
      </div>
    </Transition>

    <!-- HỆ THỐNG SLOTS MỞ RỘNG (Giao diện đè lên bản đồ) -->
    <div class="absolute inset-0 pointer-events-none z-10">
      <!-- Slot Top: Thanh Navigation nổi phía trên toàn bộ chiều rộng -->
      <div v-if="$slots['top']" class="absolute top-4 inset-x-4 pointer-events-auto z-40">
        <slot
          name="top"
          :map="mapInstance"
          :is-loading="isLoading"
          :fly-to="flyTo"
          :center="currentCenter"
          :zoom="currentZoom"
          :user-location="userLocation"
        />
      </div>

      <!-- Slot Top-Left -->
      <div v-if="$slots['top-left']" class="absolute top-4 left-4 pointer-events-auto">
        <slot
          name="top-left"
          :map="mapInstance"
          :is-loading="isLoading"
          :fly-to="flyTo"
          :center="currentCenter"
          :zoom="currentZoom"
          :set-map-style="setMapStyle"
        />
      </div>

      <!-- Slot Top-Center -->
      <div v-if="$slots['top-center']" class="absolute top-4 left-1/2 -translate-x-1/2 pointer-events-auto">
        <slot
          name="top-center"
          :map="mapInstance"
          :is-loading="isLoading"
          :center="currentCenter"
          :zoom="currentZoom"
          :set-map-style="setMapStyle"
        />
      </div>

      <!-- Slot Top-Right -->
      <div v-if="$slots['top-right']" class="absolute top-4 right-4 pointer-events-auto flex flex-col gap-2">
        <slot
          name="top-right"
          :map="mapInstance"
          :zoom-in="zoomIn"
          :zoom-out="zoomOut"
          :reset-north="resetNorth"
          :fly-to="flyTo"
          :center="currentCenter"
          :zoom="currentZoom"
          :set-map-style="setMapStyle"
        />
      </div>

      <!-- Slot Right: Bộ điều khiển bên phải -->
      <div v-if="$slots['right']" class="absolute top-1/2 -translate-y-1/2 right-4 pointer-events-auto flex flex-col gap-2">
        <slot
          name="right"
          :map="mapInstance"
          :zoom-in="zoomIn"
          :zoom-out="zoomOut"
          :reset-north="resetNorth"
          :fly-to="flyTo"
          :center="currentCenter"
          :zoom="currentZoom"
          :set-map-style="setMapStyle"
          :set-user-location="setUserLocation"
          :clear-user-location="clearUserLocation"
          :show-coverage-circle="showCoverageCircle"
          :hide-coverage-circle="hideCoverageCircle"
          :user-location="userLocation"
          :coverage-radius="coverageRadius"
        />
      </div>

      <!-- Slot Bottom-Left -->
      <div v-if="$slots['bottom-left']" class="absolute bottom-4 left-4 pointer-events-auto">
        <slot
          name="bottom-left"
          :map="mapInstance"
          :center="currentCenter"
          :zoom="currentZoom"
        />
      </div>

      <!-- Slot Bottom-Right -->
      <div v-if="$slots['bottom-right']" class="absolute bottom-6 right-4 pointer-events-auto flex flex-col gap-2">
        <slot
          name="bottom-right"
          :map="mapInstance"
          :zoom-in="zoomIn"
          :zoom-out="zoomOut"
          :reset-north="resetNorth"
          :fly-to="flyTo"
          :center="currentCenter"
          :zoom="currentZoom"
          :set-map-style="setMapStyle"
        />
      </div>

      <!-- Slot Bottom -->
      <div v-if="$slots['bottom']" class="absolute bottom-0 inset-x-0 pointer-events-auto">
        <slot
          name="bottom"
          :map="mapInstance"
          :fly-to="flyTo"
          :center="currentCenter"
          :zoom="currentZoom"
        />
      </div>

      <!-- Slot Mặc định -->
      <slot
        :map="mapInstance"
        :is-loading="isLoading"
        :fly-to="flyTo"
        :zoom-in="zoomIn"
        :zoom-out="zoomOut"
        :reset-north="resetNorth"
        :center="currentCenter"
        :zoom="currentZoom"
        :set-map-style="setMapStyle"
      />
    </div>
  </div>
</template>

<style>
/* ==========================================================================
   1. USER MARKER (BẠN) - CHUẨN BASE THEO AuthMapPanel.vue
   ========================================================================== */
.loca-map-marker-anchor {
  position: absolute !important;
  top: 0 !important;
  left: 0 !important;
  display: flex !important;
  align-items: flex-end !important;
  justify-content: center !important;
  cursor: pointer !important;
  user-select: none !important;
  pointer-events: auto !important;
  will-change: transform !important;
  z-index: 10 !important;
}

.loca-user-marker-inner {
  position: relative;
  width: 34px;
  height: 44px;
  display: flex;
  flex-direction: column;
  align-items: center;
  opacity: 1;
  transform: scale(1);
  transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
  transform-origin: 50% 100%;
}

.loca-user-marker-inner.is-user-focus {
  transform: scale(1.15) translateY(-3px);
  z-index: 25;
}

.loca-user-pin-svg {
  position: relative;
  z-index: 3;
  width: 34px;
  height: 44px;
  display: block;
}

.loca-user-ground-shadow {
  position: absolute;
  bottom: -2px;
  left: 50%;
  transform: translateX(-50%);
  width: 16px;
  height: 4px;
  border-radius: 9999px;
  background: rgba(0, 0, 0, 0.35);
  filter: blur(1.2px);
  z-index: 1;
}

.loca-user-pulse-ring-1 {
  position: absolute;
  bottom: -5px;
  left: 50%;
  transform: translateX(-50%);
  width: 24px;
  height: 10px;
  border-radius: 9999px;
  border: 1.5px solid rgba(15, 110, 86, 0.7);
  background: radial-gradient(ellipse, rgba(15, 110, 86, 0.25) 0%, rgba(15, 110, 86, 0) 70%);
  animation: loca-user-radar 2.4s ease-out infinite;
  z-index: 0;
}

@keyframes loca-user-radar {
  0%   { transform: translateX(-50%) scale(0.6); opacity: 0.8; }
  75%  { transform: translateX(-50%) scale(2.4); opacity: 0.05; }
  100% { transform: translateX(-50%) scale(2.4); opacity: 0; }
}

.loca-user-badge {
  position: absolute;
  top: -18px;
  left: 50%;
  transform: translateX(-50%);
  background: #0F6E56;
  color: #FFFFFF;
  font-size: 9.5px;
  font-weight: 700;
  padding: 1.5px 6.5px;
  border-radius: 5px;
  white-space: nowrap;
  font-family: 'Inter', -apple-system, sans-serif;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
  border: 1px solid rgba(255, 255, 255, 0.25);
  z-index: 4;
}

/* ==========================================================================
   2. SERVICE MARKERS BASE - ĐỒNG BỘ 1 DẠNG CHUẨN DUY NHẤT AuthMapPanel.vue
   ========================================================================== */
.loca-svc-marker-inner {
  position: relative;
  width: 34px;
  height: 44px;
  display: flex;
  flex-direction: column;
  align-items: center;
  opacity: 1;
  transform: translateY(0) scale(1);
  transition: transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.28s ease;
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

.loca-svc-pin-svg {
  width: 34px;
  height: 44px;
  display: block;
}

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

/* Nhãn tên cơ sở dạng Pill bên dưới chân ghim */
.loca-svc-label-pill {
  position: absolute;
  top: 42px;
  left: 50%;
  transform: translateX(-50%);
  padding: 2px 7px;
  border-radius: 6px;
  white-space: nowrap;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  font-size: 10px;
  font-weight: 600;
  z-index: 5;
  transition: all 0.28s cubic-bezier(0.34, 1.56, 0.64, 1);
  background: rgba(15, 23, 42, 0.9);
  color: #E2E8F0;
  border: 1px solid rgba(255, 255, 255, 0.15);
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.35);
  pointer-events: none;
}

.loca-svc-marker-inner.is-target-focus .loca-svc-label-pill,
.loca-svc-label-pill.is-target-label {
  transform: translateX(-50%) scale(1.08) translateY(2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45);
  border-color: rgba(255, 255, 255, 0.35);
  color: #FFFFFF;
}

/* ==========================================================================
   3. SERVICE MARKER FOCUS & DIMMING
   LƯU Ý: TUYỆT ĐỐI KHÔNG set transform lên .loca-svc-marker-root vì GoongJS dùng
   style="transform: translate(X, Y)" để cắm tọa độ địa lý. Mọi transform (scale)
   bắt buộc phải thực hiện trên thẻ con .loca-svc-marker-inner.
   ========================================================================== */
.loca-svc-marker-root {
  cursor: pointer;
  transition: opacity 0.45s ease, filter 0.45s ease;
}

.loca-svc-marker-root.is-dimmed {
  opacity: 0.38 !important;
  filter: grayscale(30%) opacity(0.9) !important;
  pointer-events: auto;
}

.loca-svc-marker-root.is-dimmed .loca-svc-marker-inner {
  transform: scale(0.92);
  transition: transform 0.45s cubic-bezier(0.25, 1, 0.5, 1);
}

.loca-svc-marker-root.is-target {
  opacity: 1 !important;
  z-index: 50 !important;
}

.loca-svc-marker-root.is-target .loca-svc-marker-inner {
  transform: scale(1.12);
  filter: drop-shadow(0 10px 24px rgba(0, 0, 0, 0.4));
  transition: transform 0.45s cubic-bezier(0.25, 1, 0.5, 1);
}

.loca-user-marker-anchor.is-dimmed-subtle {
  opacity: 0.65 !important;
  transition: opacity 0.45s ease;
}

/* ==========================================================================
   4. POPOVER CARD CHI TIẾT DỊCH VỤ (AVATAR, COVER, BADGES, INFO)
   ========================================================================== */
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
  font-size: 15px !important;
  color: #FFFFFF !important;
  background: rgba(0, 0, 0, 0.55) !important;
  backdrop-filter: blur(6px) !important;
  width: 24px !important;
  height: 24px !important;
  border-radius: 9999px !important;
  top: 8px !important;
  right: 8px !important;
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

/* Ẩn ghim bản đồ khi điều hướng (chỉ giữ lại vị trí của Bạn & Điểm đến) */
.loca-map-marker-anchor.is-nav-hidden {
  display: none !important;
  opacity: 0 !important;
  visibility: hidden !important;
  pointer-events: none !important;
}

.loca-road-snap-marker-wrap {
  pointer-events: none;
  display: flex;
  align-items: center;
  justify-content: center;
}

.loca-road-snap-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  padding: 1.5px 8px;
  border-radius: 9999px;
  background: var(--bg-surface, #ffffff);
  color: #0F6E56;
  font-family: 'Inter', system-ui, sans-serif;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: -0.01em;
  border: 1px solid rgba(15, 110, 86, 0.35);
  box-shadow: 0 2px 8px -1px rgba(0, 0, 0, 0.2), 0 0 0 1px rgba(255, 255, 255, 0.45);
  pointer-events: none;
  white-space: nowrap;
  transform-origin: center center;
  user-select: none;
  transition: transform 0.08s ease-out;
}

.loca-svc-popup-card {
  width: 284px;
  background: var(--bg-surface);
  color: var(--text-main);
  border-radius: 18px;
  border: 1px solid var(--border-subtle);
  overflow: hidden;
  font-family: 'Inter', system-ui, -apple-system, sans-serif;
  box-shadow: 0 18px 40px -8px rgba(0, 0, 0, 0.38), 0 0 0 1px rgba(255, 255, 255, 0.08);
}

.loca-svc-popup-cover {
  position: relative;
  width: 100%;
  height: 94px;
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

.loca-svc-popup-rating {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: #F59E0B;
  font-weight: 700;
}

.loca-svc-popup-rating .rating-count {
  font-size: 9.5px;
  color: var(--text-muted);
  font-weight: 400;
}

.loca-svc-popup-meta-divider {
  color: var(--border-subtle);
  font-size: 9px;
}

.loca-svc-mobile-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2.5px 6.5px;
  border-radius: 6px;
  font-size: 9px;
  font-weight: 600;
  background: rgba(16, 185, 129, 0.25);
  border: 1px solid rgba(16, 185, 129, 0.4);
  color: #34D399;
  backdrop-filter: blur(4px);
}

.loca-svc-mobile-pulse {
  width: 5px;
  height: 5px;
  border-radius: 9999px;
  background-color: #10B981;
  box-shadow: 0 0 6px #10B981;
  animation: loca-ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;
}

@keyframes loca-ping {
  75%, 100% {
    transform: scale(2);
    opacity: 0;
  }
}

.loca-svc-popup-type-hint {
  font-size: 10px;
  color: var(--text-muted);
  font-weight: 500;
  margin-left: 2px;
}

.loca-svc-popup-distance {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1.5px 6px;
  border-radius: 6px;
  background: rgba(15, 110, 86, 0.12);
  font-weight: 700;
  color: #0F6E56;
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

.loca-svc-popup-actions-row {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 4px;
}

.loca-svc-popup-action-btn {
  padding: 6.5px 8px;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  border: none;
}

.loca-svc-popup-nav-btn {
  flex: 1.2;
  background-color: #0F6E56;
  color: #FFFFFF;
  box-shadow: 0 2px 6px rgba(15, 110, 86, 0.25);
}

.loca-svc-popup-nav-btn:hover {
  background-color: #08503E;
  transform: translateY(-1px);
  box-shadow: 0 4px 10px rgba(15, 110, 86, 0.35);
}

.loca-svc-popup-detail-btn {
  flex: 1;
  background-color: var(--bg-surface-subtle);
  color: var(--text-main);
  border: 1px solid var(--border-subtle);
}

.loca-svc-popup-detail-btn:hover {
  background-color: rgba(15, 110, 86, 0.08);
  color: #0F6E56;
  border-color: rgba(15, 110, 86, 0.3);
}

.loca-svc-popup-icon-btn {
  width: 29px;
  height: 29px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background: var(--bg-surface-subtle);
  border: 1px solid var(--border-subtle);
  color: var(--text-muted);
  cursor: pointer;
  transition: all 0.2s ease;
  flex-shrink: 0;
}

.loca-svc-popup-icon-btn:hover {
  background: rgba(0, 0, 0, 0.08);
  color: var(--text-main);
  border-color: var(--text-muted);
}

/* ==========================================================================
   4. USER POPUP & GOONG CONTROLS
   ========================================================================== */
.loca-user-popup .mapboxgl-popup-content,
.loca-user-popup .goongjs-popup-content {
  border-radius: 12px !important;
  background: var(--bg-surface) !important;
  color: var(--text-main) !important;
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.25) !important;
  border: 1px solid var(--border-subtle) !important;
  padding: 8px 12px !important;
  min-width: 150px;
}

.loca-user-popup .mapboxgl-popup-tip,
.loca-user-popup .goongjs-popup-tip {
  border-top-color: var(--bg-surface) !important;
}

.loca-popup-card {
  font-family: inherit;
  line-height: 1.4;
}

.loca-popup-header {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
  padding-bottom: 5px;
  border-bottom: 1px solid var(--border-subtle);
}

.loca-popup-pulse-dot {
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  background-color: #0F6E56;
  box-shadow: 0 0 6px #0F6E56;
  display: inline-block;
  flex-shrink: 0;
}

.loca-popup-title {
  font-size: 12px;
  font-weight: 700;
  color: #0F6E56;
  letter-spacing: -0.01em;
}

.loca-popup-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 11px;
}

.loca-popup-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.loca-popup-label {
  color: var(--text-muted);
  font-size: 10.5px;
}

.loca-popup-val {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-main);
}

.loca-popup-val-acc {
  font-size: 10.5px;
  font-weight: 600;
  color: #0F6E56;
  background: rgba(15, 110, 86, 0.1);
  padding: 1px 5px;
  border-radius: 4px;
}

/* Watermark & controls */
.mapboxgl-ctrl-bottom-right,
.mapboxgl-ctrl-bottom-left {
  z-index: 5 !important;
}

.mapboxgl-ctrl-attrib {
  background-color: var(--bg-surface-glass) !important;
  color: var(--text-muted) !important;
  font-size: 10px !important;
  border-radius: 6px !important;
  padding: 2px 6px !important;
  border: 1px solid var(--border-subtle) !important;
  backdrop-filter: blur(8px) !important;
}

.mapboxgl-ctrl-attrib a {
  color: var(--color-primary) !important;
  font-weight: 500 !important;
  text-decoration: none !important;
}

.loca-loading-fade-enter-active,
.loca-loading-fade-leave-active {
  transition: opacity 0.4s ease, transform 0.4s cubic-bezier(0.16, 1, 0.3, 1);
}

.loca-loading-fade-enter-from,
.loca-loading-fade-leave-to {
  opacity: 0;
  transform: scale(0.97);
}
</style>


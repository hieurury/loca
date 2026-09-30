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
})

const emit = defineEmits<{
  (e: 'load', map: any): void
  (e: 'click', event: { lng: number; lat: number; originalEvent: MouseEvent }): void
  (e: 'moveend', event: { center: [number, number]; zoom: number }): void
  (e: 'error', message: string): void
  (e: 'select-service', service: NearbyServiceItem): void
  (e: 'detail-service', service: NearbyServiceItem): void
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

let userMarkerDomElement: HTMLDivElement | null = null

/**
 * Render chuỗi SVG cho Teardrop Marker Pin (đầu tròn, đui nhọn).
 * Thiết kế theo mẫu template chuẩn, mở rộng linh hoạt:
 * - Màu chủ đạo hệ thống Teal 600 (#0F6E56)
 * - Đặc ruột, không có icon bên trong (cho marker user)
 * - Viền tương phản sắc nét thích ứng với cả Theme Sáng, Theme Tối và Ảnh Vệ Tinh
 */
function renderTeardropMarkerSvg(options: {
  color?: string
  gradientTop?: string
  gradientBottom?: string
  strokeColor?: string
  width?: number
  height?: number
  isSolid?: boolean
  innerIconSvg?: string
  hasCenterDot?: boolean
} = {}): string {
  const {
    color = '#0F6E56',
    gradientTop = '#189877',
    gradientBottom = '#0A4E3D',
    strokeColor = '#FFFFFF',
    width = 36,
    height = 48,
    isSolid = true,
    innerIconSvg = '',
    hasCenterDot = true,
  } = options

  const gradId = 'loca-user-pin-gradient'

  return `
    <svg width="${width}" height="${height}" viewBox="0 0 36 48" fill="none" xmlns="http://www.w3.org/2000/svg" class="loca-teardrop-svg">
      <defs>
        <linearGradient id="${gradId}" x1="18" y1="2" x2="18" y2="46.5" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="${gradientTop}" />
          <stop offset="60%" stop-color="${color}" />
          <stop offset="100%" stop-color="${gradientBottom}" />
        </linearGradient>
        <filter id="loca-pin-drop-shadow" x="-30%" y="-15%" width="160%" height="140%">
          <feDropShadow dx="0" dy="3.5" stdDeviation="2.5" flood-color="#000000" flood-opacity="0.32" />
        </filter>
      </defs>

      <!-- Thân ghim Teardrop: đầu tròn R=15.5, đui nhọn chạm đáy tại (18, 46.5) -->
      <path
        d="M 18,46.5 C 18,46.5 2.5,28 2.5,16.5 A 15.5,15.5 0 1,1 33.5,16.5 C 33.5,28 18,46.5 18,46.5 Z"
        fill="${isSolid ? `url(#${gradId})` : '#FFFFFF'}"
        stroke="${strokeColor}"
        stroke-width="2.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        filter="url(#loca-pin-drop-shadow)"
      />

      <!-- Vệt sáng vòm 3D tạo chiều sâu phản quang tinh xảo trên đỉnh -->
      <path
        d="M 8.5,15 C 8.5,9.5 12.5,5.5 18,5.5"
        stroke="rgba(255, 255, 255, 0.45)"
        stroke-width="1.8"
        stroke-linecap="round"
        fill="none"
      />

      <!-- Chấm tròn trắng ở tâm nhận diện người dùng chính xác theo hình 1 -->
      ${hasCenterDot ? `
        <circle cx="18" cy="16.5" r="3.6" fill="#FFFFFF" />
      ` : ''}

      ${!isSolid && innerIconSvg ? `
        <g transform="translate(9, 7.5)">
          ${innerIconSvg}
        </g>
      ` : ''}
    </svg>
  `
}

/**
 * Kích hoạt hiệu ứng animation nảy nhún đàn hồi GSAP khi target vào marker
 */
function playUserMarkerAnimation() {
  if (!userMarkerDomElement) return
  const pinWrap = userMarkerDomElement.querySelector<HTMLElement>('.loca-pin-svg-wrap')
  const shadow = userMarkerDomElement.querySelector<HTMLElement>('.loca-marker-ground-shadow')
  const pulse = userMarkerDomElement.querySelector<HTMLElement>('.loca-marker-ground-pulse')

  if (!pinWrap) return

  // Dừng các tween trước đó nếu đang chạy
  gsap.killTweensOf([pinWrap, shadow, pulse].filter(Boolean))

  const tl = gsap.timeline()

  // 1. Hiệu ứng nảy rơi (Bounce Drop): nhấc lên 24px và rơi xuống nảy đàn hồi
  tl.fromTo(
    pinWrap,
    { y: -26, scale: 0.9 },
    { y: 0, scale: 1, duration: 0.75, ease: 'bounce.out' }
  )

  // 2. Hiệu ứng bóng tiếp đất: thu nhỏ khi ghim lên cao và nở ra khi chạm đất
  if (shadow) {
    tl.fromTo(
      shadow,
      { scale: 0.4, opacity: 0.1 },
      { scale: 1, opacity: 0.38, duration: 0.75, ease: 'power2.out' },
      0
    )
  }

  // 3. Sóng radar phát ra từ mũi nhọn tiếp đất khi ghim chạm đáy
  if (pulse) {
    tl.fromTo(
      pulse,
      { scale: 0.3, opacity: 0.95 },
      { scale: 2.8, opacity: 0, duration: 0.85, ease: 'power2.out' },
      0.25
    )
  }
}

/**
 * Tạo thẻ DOM HTML cho Marker vị trí người dùng dạng Vector SVG Teardrop
 * Thẻ root có width: 36px, height: 48px, anchor: 'bottom'
 * Mũi nhọn đui ghim (18px, 48px) cắm chính xác 100% vào tọa độ GPS thực tế.
 */
function createUserMarkerElement(): HTMLDivElement {
  const el = document.createElement('div')
  el.className = 'loca-user-marker-root'
  el.title = 'Vị trí của bạn'

  el.innerHTML = `
    <div class="loca-marker-container">
      <div class="loca-marker-ground-pulse"></div>
      <div class="loca-marker-ground-shadow"></div>
      <div class="loca-pin-svg-wrap">
        <div class="loca-user-label-pill">Bạn</div>
        ${renderTeardropMarkerSvg({
          isSolid: true,
          color: '#0F6E56',
          gradientTop: '#189877',
          gradientBottom: '#0A4E3D',
          strokeColor: '#FFFFFF',
          width: 36,
          height: 48,
          hasCenterDot: true,
        })}
      </div>
    </div>
  `

  const pinWrap = el.querySelector<HTMLElement>('.loca-pin-svg-wrap')

  // Gắn animation tương tác hover mượt mà với GSAP
  el.addEventListener('mouseenter', () => {
    if (pinWrap) {
      gsap.to(pinWrap, { y: -5, scale: 1.1, duration: 0.25, ease: 'back.out(2)' })
    }
  })

  el.addEventListener('mouseleave', () => {
    if (pinWrap) {
      gsap.to(pinWrap, { y: 0, scale: 1, duration: 0.25, ease: 'power2.out' })
    }
  })

  // Khi click vào marker -> kích hoạt animation target
  el.addEventListener('click', () => {
    playUserMarkerAnimation()
  })

  userMarkerDomElement = el
  return el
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
 * Render chuỗi SVG cho Service Marker theo đúng template của AuthMapScene & hình ảnh người dùng mong muốn:
 * - Dạng Teardrop Drop Pin liền khối mềm mại: Đầu tròn R=16.5, đui nhọn chạm đất tại (0, 14)
 * - Nền mang màu nhận diện của từng danh mục
 * - Viền trắng dày (#FFFFFF, 2.5px) nổi bật
 * - Icon Lucide vector đại diện danh mục màu trắng tinh ở tâm
 */
function renderServicePinSvg(service: NearbyServiceItem, isSelected: boolean): string {
  const catConfig = getCategoryConfig(service.categorySlug)
  const bg = catConfig.color
  const iconColor = '#FFFFFF'
  const strokeWidth = isSelected ? '3.2' : '2.5'

  return `
    <svg width="42" height="52" viewBox="-21 -36 42 52" fill="none" xmlns="http://www.w3.org/2000/svg" class="loca-svc-pin-svg ${isSelected ? 'is-pin-selected' : ''}">
      <defs>
        <filter id="loca-svc-shadow-${service.id}" x="-30%" y="-20%" width="160%" height="160%">
          <feDropShadow dx="0" dy="3.5" stdDeviation="2.5" flood-color="#000000" flood-opacity="0.38"/>
        </filter>
      </defs>

      <!-- Pin Teardrop Liền khối: Đầu tròn R=16.5, đui nhọn chạm đất tại (0, 14) -->
      <path
        d="M 0,14 C 0,14 -16.5,-1.5 -16.5,-18 A 16.5,16.5 0 1,1 16.5,-18 C 16.5,-1.5 0,14 0,14 Z"
        fill="${bg}"
        stroke="#FFFFFF"
        stroke-width="${strokeWidth}"
        stroke-linecap="round"
        stroke-linejoin="round"
        filter="url(#loca-svc-shadow-${service.id})"
      />

      <!-- Vệt sáng phản quang vòm trên -->
      <path
        d="M -9,-18 A 9,9 0 0,1 0,-27"
        stroke="rgba(255, 255, 255, 0.45)"
        stroke-width="1.6"
        stroke-linecap="round"
        fill="none"
      />

      <!-- Icon Lucide Vector màu trắng tinh sắc nét ở tâm -->
      <g transform="translate(-10, -28)" color="${iconColor}">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          ${catConfig.svgInnerPath}
        </svg>
      </g>
    </svg>
  `
}

/**
 * Render HTML cho Thẻ Popup chi tiết dịch vụ khi click marker
 */
function renderServicePopupHtml(service: NearbyServiceItem): string {
  const catConfig = getCategoryConfig(service.categorySlug)
  const avatar = service.avatarUrl || catConfig.avatarDefault
  const cover = service.coverImageUrl || catConfig.coverDefault
  const isOpen = service.operatingStatus === 'available'

  return `
    <div class="loca-svc-popup-card">
      <div class="loca-svc-popup-cover" style="background-image: url('${cover}');">
        <div class="loca-svc-popup-cover-overlay"></div>
        <div class="loca-svc-popup-badges">
          <span class="loca-svc-cat-badge" style="background-color: ${catConfig.color};">
            ${catConfig.shortName}
          </span>
          <span class="loca-svc-status-badge ${isOpen ? 'is-open' : 'is-closed'}">
            <span class="loca-svc-status-dot"></span>
            <span>${isOpen ? 'Đang phục vụ' : 'Tạm nghỉ'}</span>
          </span>
        </div>
      </div>

      <div class="loca-svc-popup-content">
        <div class="loca-svc-popup-header-row">
          <img src="${avatar}" class="loca-svc-popup-avatar" alt="${service.name}" />
          <div class="loca-svc-popup-info">
            <h4 class="loca-svc-popup-name" title="${service.name}">${service.name}</h4>
            ${service.distanceMeters !== undefined ? `
            <div class="loca-svc-popup-distance">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>
              <span>${formatDistanceLabel(service.distanceMeters)}</span>
            </div>` : ''}
          </div>
        </div>

        <p class="loca-svc-popup-desc">${service.description || 'Chưa có thông tin giới thiệu chi tiết.'}</p>

        <div class="loca-svc-popup-details">
          <div class="loca-svc-popup-detail-row">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="loca-svc-popup-icon"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
            <span class="loca-svc-popup-address" title="${service.address}">${service.address}</span>
          </div>
          ${service.phone ? `
          <div class="loca-svc-popup-detail-row">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="loca-svc-popup-icon"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
            <span class="loca-svc-popup-phone">${service.phone}</span>
          </div>` : ''}
        </div>

        <button type="button" class="loca-svc-popup-action-btn" data-service-id="${service.id}">
          Xem chi tiết cơ sở
        </button>
      </div>
    </div>
  `
}

/**
 * Tạo thẻ DOM HTML cho Service Marker
 * Đặt nhãn tên ở phía dưới chân ghim (như hình mẫu: Sữa đậu nành, Xe cafe Hoàng Minh, Mì trộn Mahi)
 */
function createServiceMarkerElement(service: NearbyServiceItem, isSelected: boolean): HTMLElement {
  const catConfig = getCategoryConfig(service.categorySlug)
  const el = document.createElement('div')
  el.className = `loca-svc-marker-root ${isSelected ? 'is-selected' : ''}`
  el.setAttribute('data-service-id', service.id)
  el.title = `${service.name} (${catConfig.shortName})`

  el.innerHTML = `
    <div class="loca-svc-pulse-a" style="background-color: ${catConfig.color}"></div>
    <div class="loca-svc-pulse-b" style="background-color: ${catConfig.color}"></div>
    <div class="loca-svc-pin-svg-wrap">
      ${renderServicePinSvg(service, isSelected)}
    </div>
    <div class="loca-svc-label-pill">
      ${truncateString(service.name, 18)}
    </div>
    <div class="loca-svc-ground-shadow"></div>
  `

  el.addEventListener('click', (ev) => {
    ev.stopPropagation()
    selectService(service.id)
    emit('select-service', service)
  })

  return el
}

// ─── Quản lý Other Users (Người dùng khác / Tài xế xung quanh) ───────────────
interface OtherUserMarkerEntry {
  marker: any
  popup: any
  el: HTMLElement
  user: NearbyUserItem
}

const otherUserMarkersMap = new Map<string, OtherUserMarkerEntry>()

function renderOtherUserPinSvg(user: NearbyUserItem): string {
  const isDriver = user.role === 'driver'
  const pinColor = isDriver ? '#2563EB' : '#0284C7'

  return `
    <svg width="34" height="44" viewBox="-17 -30 34 44" fill="none" xmlns="http://www.w3.org/2000/svg" class="loca-other-user-pin-svg">
      <defs>
        <filter id="loca-user-shadow-${user.id}" x="-30%" y="-20%" width="160%" height="160%">
          <feDropShadow dx="0" dy="2.5" stdDeviation="2" flood-color="#000000" flood-opacity="0.32"/>
        </filter>
      </defs>

      <!-- Pin Teardrop Shape -->
      <path
        d="M 0,12 C 0,12 -13.5,-1 -13.5,-15 A 13.5,13.5 0 1,1 13.5,-15 C 13.5,-1 0,12 0,12 Z"
        fill="${pinColor}"
        stroke="#FFFFFF"
        stroke-width="2.2"
        stroke-linecap="round"
        stroke-linejoin="round"
        filter="url(#loca-user-shadow-${user.id})"
      />

      <!-- Icon User Lucide màu trắng -->
      <g transform="translate(-7, -22)" color="#FFFFFF">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/>
          <circle cx="12" cy="7" r="4"/>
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
  const roleLabel = user.role === 'driver' ? 'Tài xế trực tuyến' : (user.activityLabel || 'Thành viên cộng đồng')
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
  const el = document.createElement('div')
  el.className = 'loca-other-user-marker-root'
  el.setAttribute('data-user-id', user.id)
  el.title = `${user.name} (${user.role === 'driver' ? 'Tài xế' : 'Người dùng'})`

  el.innerHTML = `
    <div class="loca-other-user-pin-svg-wrap">
      ${renderOtherUserPinSvg(user)}
    </div>
    <div class="loca-other-user-label-pill">
      ${truncateString(user.name, 14)}
    </div>
  `

  el.addEventListener('click', (ev) => {
    ev.stopPropagation()
    emit('select-user', user)
  })

  return el
}

function updateOtherUserMarkers() {
  const map = mapInstance.value
  if (!map) return

  const currentIds = new Set((props.otherUsers || []).map((u) => u.id))

  for (const [id, entry] of otherUserMarkersMap.entries()) {
    if (!currentIds.has(id)) {
      entry.marker.remove()
      otherUserMarkersMap.delete(id)
    }
  }

  for (const user of props.otherUsers || []) {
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
        offset: 44,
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
function updateServiceMarkers() {
  const map = mapInstance.value
  if (!map) return

  const currentIds = new Set((props.services || []).map((s) => s.id))

  // 1. Xóa các marker không còn nằm trong props.services
  for (const [id, entry] of serviceMarkersMap.entries()) {
    if (!currentIds.has(id)) {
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
      entry.marker.setLngLat(coords)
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
 * Chọn và highlight một marker dịch vụ, mở popup thông tin
 */
function selectService(serviceId: string) {
  activeSelectedServiceId.value = serviceId
  const map = mapInstance.value
  if (!map) return

  serviceMarkersMap.forEach((entry, id) => {
    const isThisSelected = id === serviceId
    const pinWrap = entry.el.querySelector('.loca-svc-pin-svg-wrap')

    if (isThisSelected) {
      entry.el.classList.add('is-selected')
      if (pinWrap) {
        pinWrap.innerHTML = renderServicePinSvg(entry.service, true)
      }
      const popup = entry.marker.getPopup()
      if (popup && !popup.isOpen()) {
        entry.marker.togglePopup()
      }
    } else {
      if (entry.el.classList.contains('is-selected')) {
        entry.el.classList.remove('is-selected')
        if (pinWrap) {
          pinWrap.innerHTML = renderServicePinSvg(entry.service, false)
        }
      }
    }
  })
}

/**
 * Bay đến vị trí của một dịch vụ và kích hoạt popup
 */
function flyToService(serviceId: string, zoom = 16) {
  const entry = serviceMarkersMap.get(serviceId)
  if (!entry) return
  const coords: [number, number] = [entry.service.longitude, entry.service.latitude]
  flyTo(coords, zoom)
  selectService(serviceId)
}

/**
 * Hủy chọn dịch vụ và đóng popup
 */
function clearSelectedService() {
  activeSelectedServiceId.value = null
  serviceMarkersMap.forEach((entry) => {
    entry.el.classList.remove('is-selected')
    const pinWrap = entry.el.querySelector('.loca-svc-pin-svg-wrap')
    if (pinWrap) {
      pinWrap.innerHTML = renderServicePinSvg(entry.service, false)
    }
    const popup = entry.marker.getPopup()
    if (popup && popup.isOpen()) {
      popup.remove()
    }
  })
}

// Xử lý sự kiện click nút xem chi tiết bên trong thẻ Popup
function handlePopupActionClick(e: MouseEvent) {
  const target = (e.target as HTMLElement)?.closest('.loca-svc-popup-action-btn')
  if (target) {
    const svcId = target.getAttribute('data-service-id')
    if (svcId) {
      const entry = serviceMarkersMap.get(svcId)
      if (entry) {
        emit('detail-service', entry.service)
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

      // Chỉ cắm marker nếu đã có tọa độ GPS thật của người dùng
      if (userLocation.value) {
        createOrUpdateUserMarker(userLocation.value, userAccuracy.value || undefined)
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
    })

    map.on('click', (e: any) => {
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
      }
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

// Điều hướng nhanh đến tọa độ bất kỳ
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

// Expose các phương thức hữu ích ra bên ngoài qua template ref
defineExpose({
  getMapInstance: () => mapInstance.value,
  flyTo,
  flyToService,
  selectService,
  clearSelectedService,
  getServiceMarkersCount: () => serviceMarkersMap.size,
  zoomIn,
  zoomOut,
  resetNorth,
  setMapStyle,
  setUserLocation,
  updateUserMarkerInfo,
  clearUserLocation,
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
   LOCA TEARDROP USER MARKER (SVG VECTOR, THEME-ADAPTIVE, GSAP ANIMATED)
   ========================================================================== */

/* Root marker container: width: 36px, height: 48px
 * Anchor 'bottom' của Goong JS cắm điểm (18px, 48px) vào đúng tọa độ GPS */
.loca-user-marker-root {
  position: absolute !important;
  top: 0 !important;
  left: 0 !important;
  width: 36px !important;
  height: 48px !important;
  display: flex !important;
  align-items: flex-end !important;
  justify-content: center !important;
  cursor: pointer !important;
  user-select: none !important;
  pointer-events: auto !important;
  will-change: transform !important;
  z-index: 10 !important;
}

.loca-marker-container {
  position: relative;
  width: 36px;
  height: 48px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  pointer-events: none;
}

/* Khung bọc SVG được GSAP điều khiển nhún nảy đàn hồi */
.loca-pin-svg-wrap {
  width: 36px;
  height: 48px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  transform-origin: 50% 100%;
  pointer-events: none;
  will-change: transform;
  position: relative;
}

/* User Pin Pill "Bạn" phía trên ghim chuẩn theo hình 1 */
.loca-user-label-pill {
  position: absolute;
  top: -16px;
  left: 50%;
  transform: translateX(-50%);
  background: #0F6E56;
  color: #FFFFFF;
  font-family: Inter, system-ui, -apple-system, sans-serif;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.45);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
  white-space: nowrap;
  pointer-events: none;
  letter-spacing: 0.02em;
  z-index: 10;
}

.loca-teardrop-svg {
  width: 36px;
  height: 48px;
  overflow: visible;
  display: block;
}

/* Bóng elip chân cắm tiếp xúc mặt đất */
.loca-marker-ground-shadow {
  position: absolute;
  bottom: -2px;
  left: 50%;
  transform: translateX(-50%);
  width: 16px;
  height: 5px;
  border-radius: 9999px;
  background: rgba(0, 0, 0, 0.38);
  filter: blur(1.2px);
  transform-origin: center center;
  pointer-events: none;
}

/* Sóng radar vi mô phát ra từ đui nhọn tiếp đất */
.loca-marker-ground-pulse {
  position: absolute;
  bottom: -5px;
  left: 50%;
  transform: translateX(-50%);
  width: 24px;
  height: 10px;
  border-radius: 9999px;
  border: 1.5px solid rgba(15, 110, 86, 0.65);
  background: radial-gradient(ellipse, rgba(15, 110, 86, 0.3) 0%, rgba(15, 110, 86, 0) 70%);
  transform-origin: center center;
  pointer-events: none;
}

/* ==========================================================================
   LOCA POPUP THÔNG TIN VỊ TRÍ CHUẨN GLASSMORPHISM
   ========================================================================== */

.loca-user-popup .mapboxgl-popup-content {
  border-radius: 14px !important;
  background: var(--bg-surface) !important;
  color: var(--text-main) !important;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28) !important;
  border: 1px solid var(--border-subtle) !important;
  padding: 10px 14px !important;
  min-width: 170px;
}

.loca-user-popup .mapboxgl-popup-tip {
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

/* Tinh chỉnh style thanh watermark và thuộc tính Goong Map cho hài hòa với cả Theme Sáng và Tối */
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

/* Hiệu ứng chuyển cảnh mượt mà cho Loading Overlay */
.loca-loading-fade-enter-active,
.loca-loading-fade-leave-active {
  transition: opacity 0.4s ease, transform 0.4s cubic-bezier(0.16, 1, 0.3, 1);
}

.loca-loading-fade-enter-from,
.loca-loading-fade-leave-to {
  opacity: 0;
  transform: scale(0.97);
}

/* ==========================================================================
   SERVICE MARKERS (AUTH DEMO STYLE - PIN TRÒN ĐUI NHỌN + ICON + PILL BADGE)
   ========================================================================== */

.loca-svc-marker-root {
  position: absolute !important;
  top: 0 !important;
  left: 0 !important;
  width: 48px !important;
  height: 64px !important;
  display: flex !important;
  flex-direction: column !important;
  align-items: center !important;
  justify-content: flex-end !important;
  cursor: pointer !important;
  user-select: none !important;
  pointer-events: auto !important;
  will-change: transform !important;
  z-index: 8 !important;
  transform-origin: 50% 100% !important;
}

.loca-svc-marker-root:hover {
  z-index: 15 !important;
}

.loca-svc-marker-root.is-selected {
  z-index: 20 !important;
}

/* Floating Label Pill ở dưới chân ghim theo đúng hình 1 */
.loca-svc-label-pill {
  position: absolute;
  top: calc(100% + 2px);
  left: 50%;
  transform: translateX(-50%);
  padding: 3px 8px;
  border-radius: 6px;
  font-family: Inter, system-ui, -apple-system, sans-serif;
  font-size: 11px;
  font-weight: 600;
  color: #FFFFFF;
  background: rgba(15, 23, 42, 0.92);
  border: 1px solid rgba(255, 255, 255, 0.15);
  white-space: nowrap;
  letter-spacing: -0.01em;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45);
  pointer-events: none;
  transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
  z-index: 5;
}

.loca-svc-marker-root:hover .loca-svc-label-pill {
  transform: translateX(-50%) translateY(2px) scale(1.05);
  z-index: 25;
}

.loca-svc-marker-root.is-selected .loca-svc-label-pill {
  transform: translateX(-50%) translateY(3px) scale(1.08);
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.55);
  border-color: rgba(255, 255, 255, 0.35);
  z-index: 30;
}

/* ==========================================================================
   OTHER USERS MARKERS (NGƯỜI DÙNG KHÁC / TÀI XẾ XUNG QUANH)
   ========================================================================== */
.loca-other-user-marker-root {
  position: absolute !important;
  top: 0 !important;
  left: 0 !important;
  width: 36px !important;
  height: 48px !important;
  display: flex !important;
  flex-direction: column !important;
  align-items: center !important;
  justify-content: flex-end !important;
  cursor: pointer !important;
  user-select: none !important;
  pointer-events: auto !important;
  will-change: transform !important;
  z-index: 7 !important;
  transform-origin: 50% 100% !important;
}

.loca-other-user-marker-root:hover {
  z-index: 18 !important;
}

.loca-other-user-pin-svg-wrap {
  width: 34px;
  height: 44px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  transform-origin: 50% 100%;
  pointer-events: none;
  transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
  will-change: transform;
}

.loca-other-user-marker-root:hover .loca-other-user-pin-svg-wrap {
  transform: translateY(-3px) scale(1.08);
}

.loca-other-user-label-pill {
  position: absolute;
  top: calc(100% + 2px);
  left: 50%;
  transform: translateX(-50%);
  padding: 2.5px 7px;
  border-radius: 6px;
  font-family: Inter, system-ui, -apple-system, sans-serif;
  font-size: 10px;
  font-weight: 600;
  color: #FFFFFF;
  background: rgba(15, 23, 42, 0.9);
  border: 1px solid rgba(255, 255, 255, 0.12);
  white-space: nowrap;
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.35);
  pointer-events: none;
  z-index: 5;
}

/* Popup cho người dùng khác */
.loca-other-user-popup .mapboxgl-popup-content,
.loca-other-user-popup .goongjs-popup-content {
  border-radius: 12px !important;
  background: var(--bg-surface) !important;
  color: var(--text-main) !important;
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.25) !important;
  border: 1px solid var(--border-subtle) !important;
  padding: 8px 12px !important;
  min-width: 150px;
}

.loca-other-user-popup-header {
  display: flex;
  align-items: center;
  gap: 8px;
}

.loca-other-user-avatar-wrap {
  position: relative;
  width: 28px;
  height: 28px;
  border-radius: 9999px;
  flex-shrink: 0;
}

.loca-other-user-avatar {
  width: 28px;
  height: 28px;
  border-radius: 9999px;
  object-fit: cover;
}

.loca-other-user-avatar-placeholder {
  width: 28px;
  height: 28px;
  border-radius: 9999px;
  background: #0284C7;
  color: #FFFFFF;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 700;
}

.loca-other-user-status-dot {
  position: absolute;
  bottom: 0;
  right: 0;
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  background: #10B981;
  border: 1.5px solid var(--bg-surface);
}

.loca-other-user-name {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-main);
  line-height: 1.2;
}

.loca-other-user-role {
  font-size: 10px;
  color: var(--text-muted);
}

.loca-other-user-dist {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 10.5px;
  color: #0F6E56;
  font-weight: 600;
  margin-top: 4px;
  padding-top: 4px;
  border-top: 1px solid var(--border-subtle);
}

/* Khung bọc SVG của Service Pin */
.loca-svc-pin-svg-wrap {
  width: 46px;
  height: 58px;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  transform-origin: 50% 100%;
  pointer-events: none;
  transition: transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1);
  will-change: transform;
}

.loca-svc-marker-root:hover .loca-svc-pin-svg-wrap {
  transform: translateY(-4px) scale(1.08);
}

.loca-svc-marker-root.is-selected .loca-svc-pin-svg-wrap {
  transform: translateY(-6px) scale(1.15);
}

.loca-svc-pin-svg {
  width: 46px;
  height: 58px;
  overflow: visible;
  display: block;
}

/* Radar pulse rings khi selected (Giống hệt ams-ring-a, ams-ring-b trong AuthMapScene) */
.loca-svc-pulse-a,
.loca-svc-pulse-b {
  position: absolute;
  bottom: 0;
  left: 50%;
  border-radius: 9999px;
  transform: translate(-50%, 50%);
  pointer-events: none;
  opacity: 0;
}

.loca-svc-marker-root.is-selected .loca-svc-pulse-a {
  width: 50px;
  height: 50px;
  animation: loca-svc-ring-a 1.9s ease-out infinite;
}

.loca-svc-marker-root.is-selected .loca-svc-pulse-b {
  width: 36px;
  height: 36px;
  animation: loca-svc-ring-b 1.9s ease-out 0.35s infinite;
}

@keyframes loca-svc-ring-a {
  0% { transform: translate(-50%, 50%) scale(0.4); opacity: 0.35; }
  70% { transform: translate(-50%, 50%) scale(1.5); opacity: 0.08; }
  100% { transform: translate(-50%, 50%) scale(1.8); opacity: 0; }
}

@keyframes loca-svc-ring-b {
  0% { transform: translate(-50%, 50%) scale(0.4); opacity: 0.45; }
  70% { transform: translate(-50%, 50%) scale(1.3); opacity: 0.1; }
  100% { transform: translate(-50%, 50%) scale(1.5); opacity: 0; }
}

/* Bóng tiếp xúc mặt đất */
.loca-svc-ground-shadow {
  position: absolute;
  bottom: -2px;
  left: 50%;
  transform: translateX(-50%);
  width: 18px;
  height: 5px;
  border-radius: 9999px;
  background: rgba(0, 0, 0, 0.35);
  filter: blur(1.2px);
  pointer-events: none;
  transition: transform 0.28s ease, opacity 0.28s ease;
}

.loca-svc-marker-root:hover .loca-svc-ground-shadow {
  transform: translateX(-50%) scale(0.85);
  opacity: 0.25;
}

.loca-svc-marker-root.is-selected .loca-svc-ground-shadow {
  transform: translateX(-50%) scale(0.75);
  opacity: 0.2;
}

/* ==========================================================================
   SERVICE POPOVER CARD
   ========================================================================== */

.loca-service-popup .mapboxgl-popup-content,
.loca-service-popup .goongjs-popup-content {
  border-radius: 14px !important;
  background: transparent !important;
  padding: 0 !important;
  box-shadow: 0 16px 36px -6px rgba(0, 0, 0, 0.35) !important;
  border: none !important;
  overflow: hidden !important;
  width: 270px !important;
}

.loca-service-popup .mapboxgl-popup-close-button,
.loca-service-popup .goongjs-popup-close-button {
  font-size: 16px !important;
  color: #FFFFFF !important;
  right: 8px !important;
  top: 8px !important;
  width: 24px !important;
  height: 24px !important;
  border-radius: 9999px !important;
  background: rgba(0, 0, 0, 0.45) !important;
  backdrop-filter: blur(4px) !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  z-index: 10 !important;
  transition: background 0.15s ease !important;
}

.loca-service-popup .mapboxgl-popup-close-button:hover,
.loca-service-popup .goongjs-popup-close-button:hover {
  background: rgba(0, 0, 0, 0.7) !important;
}

.loca-service-popup .mapboxgl-popup-tip,
.loca-service-popup .goongjs-popup-tip {
  border-top-color: var(--bg-surface) !important;
}

.loca-svc-popup-card {
  background: var(--bg-surface);
  color: var(--text-main);
  border-radius: 14px;
  border: 1px solid var(--border-subtle);
  overflow: hidden;
  font-family: Inter, system-ui, -apple-system, sans-serif;
}

.loca-svc-popup-cover {
  position: relative;
  width: 100%;
  height: 84px;
  background-size: cover;
  background-position: center;
  background-color: #1e293b;
}

.loca-svc-popup-cover-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.65) 100%);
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
  padding: 2px 7px;
  border-radius: 6px;
  font-size: 9.5px;
  font-weight: 700;
  color: #FFFFFF;
  letter-spacing: -0.01em;
  box-shadow: 0 1px 3px rgba(0,0,0,0.3);
}

.loca-svc-status-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  border-radius: 6px;
  font-size: 9px;
  font-weight: 600;
  background: rgba(15, 23, 42, 0.7);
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
  padding: 10px 12px 12px 12px;
}

.loca-svc-popup-header-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: -24px;
  margin-bottom: 8px;
  position: relative;
  z-index: 3;
}

.loca-svc-popup-avatar {
  width: 40px;
  height: 40px;
  border-radius: 9999px;
  object-fit: cover;
  border: 2.5px solid var(--bg-surface);
  box-shadow: 0 3px 8px rgba(0,0,0,0.22);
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

.loca-svc-popup-distance {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 10.5px;
  font-weight: 600;
  color: var(--color-primary);
  margin-top: 1px;
}

.loca-svc-popup-desc {
  font-size: 11px;
  color: var(--text-muted);
  line-height: 1.4;
  margin-bottom: 8px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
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
  font-weight: 600;
  background-color: var(--color-primary);
  color: #FFFFFF;
  border: none;
  cursor: pointer;
  transition: all 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.loca-svc-popup-action-btn:hover {
  background-color: var(--color-primary-hover);
  transform: translateY(-1px);
}
</style>


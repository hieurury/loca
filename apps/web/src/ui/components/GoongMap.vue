<script setup lang="ts">
import { routeMarkers } from '../../utils/service-route-stops'
import { buildGoogleMapsDirectionsUrl } from '../../utils/google-maps-route'
import { ensureWaterwayChevronImage, isWaterwayRoute, WATERWAY_CHEVRON_IMAGE_ID } from '../../utils/waterway-route-chevron'
import { api, API_BASE_URL } from "../../services/api";
import {deliveryLegColor,deliveryMarkerColor} from '../../utils/delivery-presentation'
import { hideBasemapPois } from '../../utils/basemap'
import {serviceStatus} from '../../utils/service-status'
import { clusterByPixelRadius, computeSpiderOffsets } from '../../utils/marker-spiderfy'
import { ref, onMounted, onUnmounted, shallowRef, watch } from 'vue'
import { bookingMapPadding,detailMapOffset } from '../../utils/map-layout'
import {requestBubbleHtml} from '../../utils/request-bubble'
import goongjs from '@goongmaps/goong-js'
import '@goongmaps/goong-js/dist/goong-js.css'
import { mapService, type MapConfigResponse } from '../../services/map.service'
import { createGeoJSONCircle } from '../../utils/geo'
import { useThemeStore } from '../../store/theme'
import { RotateCcw, MapPin, MapPinned } from 'lucide-vue-next'
import { getCategoryConfig } from '../../constants/categories'
import type { NearbyServiceItem } from '../../services/service.service'
import { serviceApiService } from '../../services/service.service'
import { reverseMapAddress, useLiveAddress } from '../../utils/live-address'
import { escapeHtml } from '../../utils/html'
import { serviceMarkerIconPath } from '../../utils/service-marker-icon'
import { glideMarker as smoothGlideMarker } from '../../utils/marker-glide'
import { sampleMotion, motionLabel, representedOwnServices, visibleLabels, nearbyVisualEntries, distanceM, type Motion } from '../../utils/map-markers'
import {
  buildFallbackTourLegs,
  buildTourLegsFromDirections,
  buildTourPolylineCoordinates,
  buildTourRouteRequestPoints,
  computeMarkerNudgeOffsets,
  computeVisibleTourLegBadgeIds,
  formatTourTotalSummary,
  haversineTourMeters,
  isValidTourCoords,
  TOUR_PERIOD_LABELS,
  TOUR_STOP_LABEL_MIN_ZOOM,
  tourStopColor,
  type TourMapStop,
  type TourRenderedLeg,
  type TourRouteSummaryPayload,
} from '../../utils/tour-map'

export type MapTypeMode = 'street' | 'satellite'

export interface NearbyUserItem {
  id: string
  name: string
  role?: 'customer' | 'driver' | 'provider' | string
  markerKind?: 'vehicle' | 'pickup' | 'destination' | 'request' | 'provider'
  completedPickup?: boolean
  draggable?: boolean
  requestOwner?: boolean
  requestType?: string
  serviceTypeSlug?: string
  categorySlug?: string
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
  showServices?:boolean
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
  serviceRevealKey?: string
  /**
   * ID của dịch vụ đang được chọn / xem chi tiết
   */
  serviceRoute?: { movementPattern?: string; vehicle?: string; pathSource?: string; geometry: {type: string; coordinates: number[][]}; waypoints?: number[][]; stops?: unknown[] } | null
  selectedServiceId?: string | null
  /**
   * Danh sách người dùng khác / tài xế lân cận hiển thị trên bản đồ
   */
  pointPicking?: boolean
  routeActionsEnabled?: boolean
  otherUsers?: NearbyUserItem[]
  /** Authorized request projections, booking points and locally selected meeting points. */
  deliveryRouteSummary?: {point:[number,number];text:string}|null
  connectionMarkers?: NearbyUserItem[]
  activeOwnServices?: { id: string; name: string }[]
  /** Owner management stays available for approved services while offline. */
  approvedOwnServices?: { id: string; name: string; isActive?: boolean; status?: string }[]
  isAuthenticated?: boolean
  hideUserMarker?: boolean
  userPositionNote?: string
  connectionNavigation?: any
  connectionExclusive?: boolean
  /**
   * ID của dịch vụ đang trong phiên điều hướng active (nếu có)
   * Khi đang điều hướng, bản đồ sẽ ẩn toàn bộ các marker khác, chỉ giữ lại marker 'Bạn' và điểm đến này
   */
  navigatingServiceId?: string | null
  tourStops?: TourMapStop[]
  activeTourStopKey?: string | null
  tourOrigin?: [number, number] | null
  tourVehicle?: 'bike' | 'car'
  hideTourOverlay?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  showServices:true,
  config: null,
  center: undefined,
  zoom: undefined,
  showDefaultNavigation: false,
  mapType: 'street',
  services: () => [],
  selectedServiceId: null,
  otherUsers: () => [],
  connectionMarkers: () => [],
  navigatingServiceId: null,
  tourStops: () => [],
  activeTourStopKey: null,
  tourOrigin: null,
  tourVehicle: 'bike',
  hideTourOverlay: false,
})

const emit = defineEmits<{
  (e: 'load', map: any): void
  (e: 'click', event: { lng: number; lat: number; originalEvent: MouseEvent }): void
  (e: 'delivery-point-drag', value:{field:'pickup'|'dropoff';point:{lat:number;lng:number}}):void
  (e: 'moveend', event: { center: [number, number]; zoom: number }): void
  (e: 'error', message: string): void
  (e: 'select-service', service: NearbyServiceItem): void
  (e: 'unselect-service'): void
  (e: 'detail-service', service: NearbyServiceItem): void
  (e: 'navigate-loca', service: NearbyServiceItem): void
  (e: 'navigate-external', service: NearbyServiceItem): void
  (e: 'route-request', value:{kind:'ride'|'delivery';start:[number,number];end:[number,number]}):void
  (e: 'select-user', user: NearbyUserItem): void
  (e: 'toggle-own-service', serviceId: string): void
  (e: 'open-profile'): void
  (e: 'select-tour-stop', stop: TourMapStop): void
  (e: 'select-tour-leg', leg: TourRenderedLeg): void
  (e: 'detail-tour-stop', stop: TourMapStop): void
  (e: 'navigate-tour-stop', stop: TourMapStop): void
  (e: 'tour-route-summary', summary: TourRouteSummaryPayload | null): void
}>()

const themeStore = useThemeStore()

const mapInstanceId=crypto.randomUUID()
const mapContainer = ref<HTMLDivElement | null>(null)
watch(()=>props.pointPicking,active=>{
 mapContainer.value?.querySelectorAll<HTMLElement>('.mapboxgl-marker,.goongjs-marker').forEach(el=>{el.inert=!!active})
})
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
const selfAddress = useLiveAddress(()=>({id:'self',point:userLocation.value,enabled:!!userLocation.value}))

// Vòng tròn độ bao phủ
const coverageRadius = ref<number>(1.0)
const isCoverageVisible = ref(false)
let autoHideTimer: any = null

const COVERAGE_SOURCE_ID = 'loca-coverage-source'
const COVERAGE_FILL_LAYER_ID = 'loca-coverage-fill'
const COVERAGE_STROKE_LAYER_ID = 'loca-coverage-stroke'

// Tuyến đường điều hướng (Navigation Route Layers)

const SERVICE_ROUTE_SOURCE='loca-service-area-route'
type RouteMarkerItem = ReturnType<typeof routeMarkers>[number] & {
  waypointIndex: number
  id?: string
  description?: string
  imageUrls?: string[]
  activities?: string[]
  dwellSeconds?: number | null
}
type ServingStopEntry = { marker: any; el: HTMLElement; stop: RouteMarkerItem }
let servingStopMarkers: ServingStopEntry[] = []
let activeStopPopup: any = null
let renderedStopsSignature = ''
const stopAddressCache = new Map<string, string>()
const stopActivityLabels: Record<string, string> = {
  pickup: 'Đón khách',
  dropoff: 'Trả khách',
  rest: 'Dừng nghỉ',
}

function stopImageUrl(url: string): string | null {
  try {
    const u = new URL(url, API_BASE_URL)
    return ['https:', 'http:'].includes(u.protocol) ? u.href : null
  } catch {
    return null
  }
}

function stopCoordKey(point: [number, number]) {
  return `${point[0].toFixed(4)},${point[1].toFixed(4)}`
}

function clearStopPopup() {
  const closing = activeStopPopup
  activeStopPopup = null
  closing?.remove()
  servingStopMarkers.forEach(({ el }) => el.classList.remove('is-active-stop'))
}

function clearServingStops() {
  clearStopPopup()
  servingStopMarkers.forEach(({ marker }) => marker.remove())
  servingStopMarkers = []
  renderedStopsSignature = ''
}

function resolveStopNavigateTarget(stop: RouteMarkerItem, resolvedAddress: string): NearbyServiceItem {
  const sid = activeSelectedServiceId.value || props.selectedServiceId
  const activeSvc =
    (sid && (serviceMarkersMap.get(sid)?.service || props.services.find(s => s.id === sid))) ||
    null
  const fallbackAddr = resolvedAddress || `${stop.point[1].toFixed(5)}, ${stop.point[0].toFixed(5)}`
  const vehicleType: 'bike' | 'car' =
    activeSvc && /bike|xe-om|ôm/i.test(`${activeSvc.serviceTypeSlug || ''} ${activeSvc.name || ''}`)
      ? 'bike'
      : 'car'
  const navigationStop = {
    waypointIndex: stop.waypointIndex,
    label: stop.label,
    number: stop.number,
    color: stop.color,
    latitude: stop.point[1],
    longitude: stop.point[0],
    address: fallbackAddr,
    ...(activeSvc && Number.isFinite(activeSvc.latitude) && Number.isFinite(activeSvc.longitude)
      ? {
          vehicleId: activeSvc.id,
          vehicleName: activeSvc.name,
          vehicleLatitude: activeSvc.latitude,
          vehicleLongitude: activeSvc.longitude,
          vehicleType,
        }
      : {}),
  }
  if (activeSvc) {
    return {
      ...activeSvc,
      name: `${activeSvc.name} - ${stop.label}`,
      address: fallbackAddr,
      latitude: stop.point[1],
      longitude: stop.point[0],
      locationType: 'fixed',
      isLiveLocation: false,
      navigationStop,
    }
  }
  return {
    id: sid || `route-stop-${stop.waypointIndex}`,
    name: stop.label,
    address: fallbackAddr,
    latitude: stop.point[1],
    longitude: stop.point[0],
    locationType: 'fixed',
    isLiveLocation: false,
    navigationStop,
    operatingStatus: 'available',
    approvalStatus: 'approved',
    categoryId: 'transport',
    categorySlug: 'transport',
    isActive: true,
  }
}

function openStopPopup(entry: ServingStopEntry, focusCamera = true) {
  const map = mapInstance.value
  if (!map) return
  clearStopPopup()
  const stop = entry.stop
  const pt: [number, number] = [stop.point[0], stop.point[1]]
  entry.el.classList.add('is-active-stop')
  if (focusCamera) {
    focusDetailLocation(pt, false)
  }

  const card = document.createElement('div')
  card.className = 'loca-stop-card'

  const head = document.createElement('div')
  head.className = 'loca-stop-head'
  const numBadge = document.createElement('span')
  numBadge.className = 'loca-stop-num'
  numBadge.style.background = stop.color
  numBadge.textContent = stop.number
  const heading = document.createElement('div')
  heading.className = 'loca-stop-heading'
  const titleEl = document.createElement('strong')
  titleEl.className = 'loca-stop-title'
  titleEl.textContent = stop.label
  const subtitleEl = document.createElement('span')
  subtitleEl.className = 'loca-stop-subtitle'
  subtitleEl.textContent =
    stop.number === 'A'
      ? 'Điểm xuất phát'
      : stop.number === 'B'
        ? 'Điểm kết thúc'
        : `Điểm dừng số ${stop.number}`
  heading.append(titleEl, subtitleEl)
  head.append(numBadge, heading)
  card.append(head)

  const key = stopCoordKey(pt)
  let resolvedAddress = stopAddressCache.get(key) || ''
  const addrRow = document.createElement('p')
  addrRow.className = 'loca-stop-address'
  addrRow.textContent = resolvedAddress || 'Đang xác định địa chỉ...'
  card.append(addrRow)

  const chips: string[] = []
  const activityText = (stop.activities || [])
    .map(a => stopActivityLabels[a])
    .filter(Boolean)
    .join(' · ')
  if (activityText) chips.push(activityText)
  if (stop.number !== 'A' && stop.number !== 'B') {
    chips.push(
      stop.dwellSeconds == null
        ? 'Chưa khai báo thời gian dừng'
        : `Dừng dự kiến ${stop.dwellSeconds} giây`,
    )
  }
  if (chips.length) {
    const chipsWrap = document.createElement('div')
    chipsWrap.className = 'loca-stop-chips'
    for (const label of chips) {
      const chip = document.createElement('span')
      chip.className = 'loca-stop-chip'
      chip.textContent = label
      chipsWrap.append(chip)
    }
    card.append(chipsWrap)
  }

  if (stop.description) {
    const descEl = document.createElement('p')
    descEl.className = 'loca-stop-desc'
    descEl.textContent = stop.description
    card.append(descEl)
  }

  const imageUrls = (stop.imageUrls || [])
    .map(url => stopImageUrl(url))
    .filter((u): u is string => Boolean(u))
  if (imageUrls.length) {
    const imagesEl = document.createElement('div')
    imagesEl.className = 'loca-stop-images'
    for (const href of imageUrls) {
      const img = document.createElement('img')
      img.className = 'loca-stop-thumb'
      img.src = href
      img.alt = `Ảnh ${stop.label}`
      img.loading = 'lazy'
      img.addEventListener('error', () => {
        const fallback = document.createElement('span')
        fallback.className = 'loca-stop-img-fallback'
        fallback.textContent = 'Chưa tải được ảnh điểm đón'
        img.replaceWith(fallback)
      })
      imagesEl.append(img)
    }
    card.append(imagesEl)
  }

  const actionsEl = document.createElement('div')
  actionsEl.className = 'loca-stop-actions'
  const navBtn = document.createElement('button')
  navBtn.type = 'button'
  navBtn.className = 'loca-stop-nav-btn'
  navBtn.setAttribute('data-action', 'navigate-stop')
  navBtn.textContent = 'Chỉ đường'
  navBtn.addEventListener('click', ev => {
    ev.stopPropagation()
    const target = resolveStopNavigateTarget(stop, resolvedAddress)
    clearStopPopup()
    emit('navigate-loca', target)
  })
  actionsEl.append(navBtn)
  card.append(actionsEl)

  const popup = new goongjs.Popup({
    className: 'loca-stop-popup',
    offset: [0, -28],
    closeButton: true,
    closeOnClick: true,
    maxWidth: '300px',
  })
    .setLngLat(pt)
    .setDOMContent(card)
    .addTo(map)

  popup.on('close', () => {
    if (activeStopPopup === popup) {
      activeStopPopup = null
      entry.el.classList.remove('is-active-stop')
    }
  })

  activeStopPopup = popup

  if (!resolvedAddress) {
    void reverseMapAddress(pt)
      .then(addr => {
        stopAddressCache.set(key, addr)
        resolvedAddress = addr
        if (activeStopPopup === popup) {
          addrRow.textContent = addr
        }
      })
      .catch(() => {
        if (activeStopPopup === popup && !resolvedAddress) {
          addrRow.textContent = `${pt[1].toFixed(5)}, ${pt[0].toFixed(5)}`
        }
      })
  }
}

function focusServingStop(waypointIndex: number) {
  const map = mapInstance.value
  if (!map) return
  if (!servingStopMarkers.length && props.serviceRoute?.waypoints) {
    renderServingStops(map)
  }
  const found =
    servingStopMarkers.find(entry => entry.stop.waypointIndex === waypointIndex) ||
    servingStopMarkers[waypointIndex] ||
    servingStopMarkers[0]
  if (found) {
    openStopPopup(found, true)
  }
}

function renderServingStops(map: any) {
  const route = props.serviceRoute
  if (!route?.waypoints) {
    clearServingStops()
    return
  }
  const markers = routeMarkers(route, route.movementPattern) as RouteMarkerItem[]
  const signature = JSON.stringify({
    pattern: route.movementPattern ?? null,
    markers: markers.map(m => [m.waypointIndex, m.point, m.label, m.number, m.description ?? '', m.dwellSeconds ?? null, m.activities ?? [], m.imageUrls ?? []]),
  })
  if (signature === renderedStopsSignature && servingStopMarkers.length === markers.length) {
    return
  }
  clearServingStops()
  renderedStopsSignature = signature
  for (const marker of markers) {
    const flag = document.createElement('button')
    flag.type = 'button'
    flag.className = 'loca-serving-stop'
    flag.style.background = marker.color
    flag.textContent = marker.number
    flag.title = marker.label
    flag.setAttribute('aria-label', marker.label)
    const entry: ServingStopEntry = { marker: null, el: flag, stop: marker }
    flag.addEventListener('click', ev => {
      ev.stopPropagation()
      openStopPopup(entry, true)
    })
    entry.marker = new goongjs.Marker({
      element: flag,
      anchor: 'bottom',
      offset: marker.number === 'B' ? [16, 0] : [0, 0],
    })
      .setLngLat(marker.point)
      .addTo(map)
    servingStopMarkers.push(entry)
  }
}
watch(
  () => props.navigatingServiceId,
  navId => {
    if (navId) {
      clearStopPopup()
      clearTourPopup()
    }
  },
)
function renderServiceRoute(){
 const map=mapInstance.value;if(!map)return
 renderServingStops(map)
 const geometry=props.serviceRoute?.geometry
 const coords=geometry?.type==='LineString'&&Array.isArray(geometry.coordinates)?geometry.coordinates:[]
 const valid=coords.length>=2&&coords.every(p=>p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0]!)<=180&&Math.abs(p[1]!)<=90)
 const waterway=valid&&isWaterwayRoute(props.serviceRoute)
 const data:any={type:'FeatureCollection',features:valid?[{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:coords}}]:[]}
 const source=map.getSource(SERVICE_ROUTE_SOURCE)
 if(source)source.setData(data)
 else if(map.isStyleLoaded()){
  map.addSource(SERVICE_ROUTE_SOURCE,{type:'geojson',data})
  map.addLayer({id:SERVICE_ROUTE_SOURCE+'-casing',type:'line',source:SERVICE_ROUTE_SOURCE,paint:{'line-color':'#ffffff','line-width':8,'line-opacity':.9}})
  map.addLayer({id:SERVICE_ROUTE_SOURCE+'-line',type:'line',source:SERVICE_ROUTE_SOURCE,layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#0f766e','line-width':4}})
 }
 if(map.getSource(SERVICE_ROUTE_SOURCE)){
  if(waterway){
   ensureWaterwayChevronImage(map)
   if(!map.getLayer(SERVICE_ROUTE_SOURCE+'-waterway-arrows')){
    map.addLayer({
     id:SERVICE_ROUTE_SOURCE+'-waterway-arrows',
     type:'symbol',
     source:SERVICE_ROUTE_SOURCE,
     layout:{
      'symbol-placement':'line',
      'symbol-spacing':22,
      'icon-image':WATERWAY_CHEVRON_IMAGE_ID,
      'icon-size':1,
      'icon-allow-overlap':true,
      'icon-ignore-placement':true,
      'icon-rotation-alignment':'map',
      'icon-pitch-alignment':'map',
      'icon-keep-upright':false,
     },
    })
   }
  }
  const lineVis=waterway?'none':'visible'
  const arrowVis=waterway?'visible':'none'
  if(map.getLayer(SERVICE_ROUTE_SOURCE+'-casing'))map.setLayoutProperty(SERVICE_ROUTE_SOURCE+'-casing','visibility',lineVis)
  if(map.getLayer(SERVICE_ROUTE_SOURCE+'-line'))map.setLayoutProperty(SERVICE_ROUTE_SOURCE+'-line','visibility',lineVis)
  if(map.getLayer(SERVICE_ROUTE_SOURCE+'-waterway-arrows'))map.setLayoutProperty(SERVICE_ROUTE_SOURCE+'-waterway-arrows','visibility',arrowVis)
 }
}
watch(()=>props.serviceRoute,()=>{renderServiceRoute();if(props.serviceRoute&&mapInstance.value){const bounds=new goongjs.LngLatBounds();for(const p of props.serviceRoute.geometry.coordinates)bounds.extend(p as [number,number]);if(!bounds.isEmpty())mapInstance.value.fitBounds(bounds,{padding:bookingMapPadding(window.innerWidth,window.innerHeight,mapInstance.value.getContainer()?.closest('.map-page')?.querySelector('.service-detail')?.getBoundingClientRect()),maxZoom:16,duration:500})}},{deep:true})

const ROUTE_SOURCE_ID = 'loca-navigation-route-source'
const ROUTE_CASING_LAYER_ID = 'loca-navigation-route-casing'
const ROUTE_INNER_LAYER_ID = 'loca-navigation-route-inner'
let activeRouteCoords: [number, number][] = []
let activeBookingRoutes: {coordinates: [number, number][]; role?: string}[] = []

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
let routeActionPopup:any=null,routeSelectionLocked=false
let selectedRouteCoordinates:[number,number][]=[]
const SELECTED_ROUTE_SOURCE='loca-selected-route'
function clearRouteSelection(force=false){if(routeSelectionLocked&&!force)return;const map=mapInstance.value;if(map?.getLayer(ROUTE_INNER_LAYER_ID))map.setPaintProperty(ROUTE_INNER_LAYER_ID,'line-opacity',1);if(map?.getLayer(ROUTE_CASING_LAYER_ID))map.setPaintProperty(ROUTE_CASING_LAYER_ID,'line-opacity',.95);routeSelectionLocked=false;selectedRouteCoordinates=[];routeActionPopup?.remove();routeActionPopup=null;mapInstance.value?.getSource(SELECTED_ROUTE_SOURCE)?.setData({type:'FeatureCollection',features:[]})}
function selectRouteForRequest(e:any){
 const map=mapInstance.value;if(!props.routeActionsEnabled||!map?.getLayer(ROUTE_INNER_LAYER_ID))return false
 const hits=map.queryRenderedFeatures([[e.point.x-7,e.point.y-7],[e.point.x+7,e.point.y+7]],{layers:[ROUTE_INNER_LAYER_ID,...(map.getLayer('loca-selected-route-inner')?['loca-selected-route-inner']:[])]});if(!hits.length)return false
 const index=Number(hits[0].properties?.legIndex||0),selectedColor=activeBookingRoutes.length?deliveryLegColor(activeBookingRoutes[index]?.role):'#087D78',coords=hits[0].layer.id==='loca-selected-route-inner'?selectedRouteCoordinates:activeBookingRoutes.length?activeBookingRoutes[index]?.coordinates:activeRouteCoords
 if(!coords||coords.length<2)return false
 clearRouteSelection(true)
 selectedRouteCoordinates=coords.map((p:[number,number])=>[...p] as [number,number])
 if(!map.getSource(SELECTED_ROUTE_SOURCE))map.addSource(SELECTED_ROUTE_SOURCE,{type:'geojson',data:{type:'FeatureCollection',features:[]}})
 if(!map.getLayer('loca-selected-route-border'))map.addLayer({id:'loca-selected-route-border',type:'line',source:SELECTED_ROUTE_SOURCE,layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#49e9cf','line-width':9,'line-opacity':.95}},ROUTE_INNER_LAYER_ID)
 if(!map.getLayer('loca-selected-route-inner'))map.addLayer({id:'loca-selected-route-inner',type:'line',source:SELECTED_ROUTE_SOURCE,layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#0F6E56','line-width':5}})
 map.setPaintProperty('loca-selected-route-border','line-color','#ffffff');map.setPaintProperty('loca-selected-route-inner','line-color',selectedColor);map.setPaintProperty(ROUTE_INNER_LAYER_ID,'line-opacity',.2);if(map.getLayer(ROUTE_CASING_LAYER_ID))map.setPaintProperty(ROUTE_CASING_LAYER_ID,'line-opacity',.25);
 map.getSource(SELECTED_ROUTE_SOURCE).setData({type:'Feature',properties:{legIndex:index},geometry:{type:'LineString',coordinates:coords}})
 const root=document.createElement('div');root.className='route-request-menu';root.addEventListener('click',event=>event.stopPropagation());root.addEventListener('mousedown',event=>event.stopPropagation());root.setAttribute('aria-label','Thao tác tuyến đường')
 const parent=document.createElement('button');parent.type='button';parent.textContent='Yêu cầu dịch vụ';parent.setAttribute('aria-expanded','false');parent.setAttribute('aria-haspopup','menu')
 const submenu=document.createElement('div');submenu.hidden=true;submenu.setAttribute('role','menu');submenu.setAttribute('aria-label','Loại yêu cầu dịch vụ')
 for(const [kind,label] of [['ride','Yêu cầu di chuyển'],['delivery','Yêu cầu vận chuyển']] as const){const button=document.createElement('button');button.type='button';button.textContent=label;button.setAttribute('role','menuitem');button.onclick=()=>{routeSelectionLocked=true;routeActionPopup?.remove();routeActionPopup=null;emit('route-request',{kind,start:[...coords[0]!] as [number,number],end:[...coords[coords.length-1]!] as [number,number]})};submenu.append(button)}
 parent.onclick=()=>{submenu.hidden=!submenu.hidden;parent.setAttribute('aria-expanded',String(!submenu.hidden));if(!submenu.hidden)(submenu.firstChild as HTMLElement)?.focus()}
 const gmapButton=document.createElement('button');gmapButton.type='button';gmapButton.className='route-open-gmaps';gmapButton.textContent='Mở bằng Google Maps';gmapButton.onclick=()=>{const url=buildGoogleMapsDirectionsUrl(coords,userLocation.value);if(url)window.open(url,'_blank','noopener,noreferrer');clearRouteSelection(true)}
 root.append(parent,submenu,gmapButton);root.onkeydown=ev=>{if(ev.key==='Escape'){clearRouteSelection(true);ev.stopPropagation()}}
 routeActionPopup=new goongjs.Popup({closeButton:true,closeOnClick:false,offset:10,className:'loca-route-action-popup',maxWidth:'228px'}).setLngLat(e.lngLat).setDOMContent(root).addTo(map)
 return true
}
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
      filter: ['==', '$type', 'LineString'],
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
      filter: ['==', '$type', 'LineString'],
      layout: {
        'line-cap': 'round',
        'line-join': 'round',
      },
      paint: {
        'line-color': ['coalesce', ['get', 'color'], '#0F6E56'],
        'line-width': 5,
        'line-opacity': 1,
      },
    })
  }

  const pointCasingId = `${ROUTE_SOURCE_ID}-point-casing`
  if (!map.getLayer(pointCasingId)) {
    map.addLayer({
      id: pointCasingId,
      type: 'circle',
      source: ROUTE_SOURCE_ID,
      filter: ['==', '$type', 'Point'],
      paint: {
        'circle-radius': 7.5,
        'circle-color': '#FFFFFF',
        'circle-opacity': 0.95,
      },
    })
  }

  const pointInnerId = `${ROUTE_SOURCE_ID}-point-inner`
  if (!map.getLayer(pointInnerId)) {
    map.addLayer({
      id: pointInnerId,
      type: 'circle',
      source: ROUTE_SOURCE_ID,
      filter: ['==', '$type', 'Point'],
      paint: {
        'circle-radius': 5,
        'circle-color': ['coalesce', ['get', 'color'], '#0F6E56'],
        'circle-opacity': 1,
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
  if(props.connectionExclusive || activeBookingRoutes.length){clearRoadConnector();return;}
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
let navDestinationMarker: any = null
let routeLegMarkers: any[] = []

function clearRouteLegMarkers() {
  routeLegMarkers.forEach(marker => marker.remove())
  routeLegMarkers = []
}

function clearNavigationDestinationMarker() {
  navDestinationMarker?.remove()
  navDestinationMarker = null
}

function setNavigationDestinationMarker(
  target: {
    point: [number, number]
    label: string
    number?: string
    color?: string
    forceMarker?: boolean
  } | null,
) {
  clearNavigationDestinationMarker()
  const map = mapInstance.value
  if (!map || !target || !Number.isFinite(target.point[0]) || !Number.isFinite(target.point[1])) return
  if (!target.forceMarker && !target.number) {
    for (const entry of serviceMarkersMap.values()) {
      const hidden =
        entry.el.classList.contains('is-nav-hidden') ||
        entry.el.classList.contains('is-focus-hidden') ||
        entry.el.classList.contains('is-tour-hidden') ||
        entry.el.classList.contains('is-self-represented')
      if (hidden) continue
      const p = entry.marker.getLngLat()
      if (distanceM([p.lng, p.lat], target.point) < 15) return
    }
  }
  const wrap = document.createElement('div')
  wrap.className = 'loca-nav-dest-marker'
  if (target.number) {
    const flag = document.createElement('span')
    flag.className = 'loca-serving-stop is-nav-dest-flag'
    flag.style.background = target.color || '#0f766e'
    flag.textContent = target.number
    wrap.append(flag)
  } else {
    const pin = document.createElement('span')
    pin.className = 'loca-nav-dest-pin'
    pin.innerHTML = renderLocaTeardropPinSvg(
      target.color || '#0F6E56',
      '<circle cx="17" cy="15.5" r="4.5" fill="var(--marker-on-color)" />',
      true,
    )
    wrap.append(pin)
  }
  if (target.label) {
    const pill = document.createElement('span')
    pill.className = 'loca-nav-dest-pill'
    pill.textContent = target.label
    wrap.append(pill)
  }
  navDestinationMarker = new goongjs.Marker({
    element: wrap,
    anchor: 'bottom',
  })
    .setLngLat(target.point)
    .addTo(map)
}

function drawRoute(coordinates: [number, number][], fit = true) {
  const map = mapInstance.value
  if (!map || !coordinates || coordinates.length === 0) return
  clearRouteSelection(true)
  clearRouteLegMarkers()
  activeBookingRoutes = []
  activeRouteCoords = [...coordinates]

  initRouteLayers()

  const features: any[] = [
    {
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates,
      },
      properties: {},
    },
    {
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: coordinates[0],
      },
      properties: { endpoint: 'start' },
    },
  ]
  if (coordinates.length > 1) {
    features.push({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: coordinates[coordinates.length - 1],
      },
      properties: { endpoint: 'end' },
    })
  }

  const geojson = {
    type: 'FeatureCollection',
    features,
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

let connectionArrow:any=null, connectionPeer:any=null, previousConnectionView:any=null;
let lastConnectionScene:any=null;
function clearConnectionNavigation(){
  deliverySummaryMarker?.remove();
  connectionArrow?.remove();connectionPeer?.remove();connectionArrow=null;connectionPeer=null;
  const map=mapInstance.value;
  if(map){
    map.dragPan?.enable();map.scrollZoom?.enable();map.doubleClickZoom?.enable();map.touchZoomRotate?.enable();map.keyboard?.enable();
    if(previousConnectionView){
      map.easeTo({...previousConnectionView,padding:{top:0,bottom:0,left:0,right:0},duration:600});
    }
  }
  previousConnectionView=null;lastConnectionScene=null;clearRoute();
}
function renderConnectionNavigation(){
  const map=mapInstance.value, scene=props.connectionNavigation;
  if(!map)return;
  if(!props.connectionExclusive){
    if(previousConnectionView)clearConnectionNavigation();
    else{map.dragPan?.enable();map.scrollZoom?.enable();map.doubleClickZoom?.enable();map.touchZoomRotate?.enable();map.keyboard?.enable();}
    return;
  }
  if(!map.isStyleLoaded())return;
  if(!previousConnectionView)previousConnectionView={center:map.getCenter(),zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing()};
  if(!scene){
    map.dragPan.disable();map.scrollZoom.disable();map.doubleClickZoom.disable();map.touchZoomRotate.disable();map.keyboard.disable();
    deliverySummaryMarker?.remove();
  connectionArrow?.remove();connectionPeer?.remove();connectionArrow=null;connectionPeer=null;clearRoute();return;
  }
  if(!previousConnectionView)previousConnectionView={center:map.getCenter(),zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing()};
  hideCoverageCircle();
  map.dragPan.disable();map.scrollZoom.disable();map.doubleClickZoom.disable();map.touchZoomRotate.disable();map.keyboard.disable();
  if(scene.own){
    if(!connectionArrow){
      const el=document.createElement('div');el.className='connection-navigation-arrow';el.setAttribute('aria-label','Vị trí điều hướng của bạn');
      el.innerHTML='<svg width="48" height="48" viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="M20 3L35 35L20 28L5 35L20 3Z" fill="currentColor" stroke="white" stroke-width="3" stroke-linejoin="round"/></svg>';
      connectionArrow=new goongjs.Marker({element:el,anchor:'center',rotationAlignment:'map',pitchAlignment:'map'}).setLngLat(scene.own).addTo(map);
    }
    connectionArrow.setLngLat(scene.own).setRotation(scene.bearing || 0);
  }else{connectionArrow?.remove();connectionArrow=null;}
  if(scene.peer){
    if(!connectionPeer){const el=document.createElement('div');el.className='connection-navigation-peer';el.innerHTML='<span class="connection-peer-dot"></span><span class="connection-peer-label"></span>';connectionPeer=new goongjs.Marker({element:el,anchor:'center'}).setLngLat(scene.peer).addTo(map);}
    connectionPeer.setLngLat(scene.peer);
    connectionPeer.getElement().querySelector('.connection-peer-label').textContent=scene.peerLabel;
  }else{connectionPeer?.remove();connectionPeer=null;}
  if(scene.coordinates?.length>1)drawRoute(scene.coordinates,false);else clearRoute();
  const changed=!lastConnectionScene || scene.id!==lastConnectionScene.id || scene.following!==lastConnectionScene.following;
  if(scene.following && scene.own){
    // Center is the actor's coordinate, with no sidebar padding in this dedicated scene.
    if(changed || JSON.stringify(scene.own)!==JSON.stringify(lastConnectionScene?.own) || Math.abs(scene.bearing-(lastConnectionScene?.bearing || 0))>1)
      map.easeTo({center:scene.own,zoom:17.5,pitch:55,bearing:scene.bearing || 0,padding:{top:0,bottom:0,left:0,right:0},duration:changed?900:450,essential:true});
  }else if(!scene.following && changed){
    const points=[scene.own,scene.peer,...(scene.coordinates || [])].filter(Boolean);
    if(points.length){map.resize();const bounds=new goongjs.LngLatBounds(points[0],points[0]);points.forEach((point:any)=>bounds.extend(point));map.fitBounds(bounds,{padding:{top:200,bottom:Math.min(window.innerHeight*.42,320),left:64,right:64},pitch:0,bearing:0,maxZoom:16.5,duration:700});}
  }
  lastConnectionScene={...scene};
}
watch(()=>[props.connectionNavigation,props.connectionExclusive],renderConnectionNavigation,{deep:true});

function rightSidebarLeftEdge(): number | undefined {
  const page = mapInstance.value?.getContainer()?.closest('.map-page')
  const sidebar = Array.from<Element>(page?.querySelectorAll('.ai-sidebar') || [])
    .find((el) => el.getClientRects().length > 0)
  if (!sidebar) return undefined
  const rect = sidebar.getBoundingClientRect()
  if (rect.left <= window.innerWidth / 2) return undefined
  return rect.left
}

const TOUR_APPROACH_SOURCE_ID = 'loca-tour-approach-source'
const TOUR_APPROACH_CASING_ID = 'loca-tour-approach-casing'
const TOUR_APPROACH_LINE_ID = 'loca-tour-approach-line'
const TOUR_ROUTE_SOURCE_ID = 'loca-tour-route-source'
const TOUR_ROUTE_CASING_ID = 'loca-tour-route-casing'
const TOUR_ROUTE_LINE_ID = 'loca-tour-route-line'
const TOUR_ROUTE_FALLBACK_LINE_ID = 'loca-tour-route-fallback-line'

type TourMarkerEntry = {
  key: string
  stop: TourMapStop
  marker: any
  el: HTMLElement
  innerEl: HTMLElement
  labelEl: HTMLElement
}

type TourLegBadgeEntry = {
  id: string
  leg: TourRenderedLeg
  marker: any
  rootEl: HTMLElement
  btnEl: HTMLButtonElement
}

let tourMarkers: TourMarkerEntry[] = []
let tourLegBadgeEntries: TourLegBadgeEntry[] = []
let tourRenderedLegs: TourRenderedLeg[] = []
let activeTourPopup: any = null
let lastRenderedTourSignature = ''
let lastStopsRouteKey = ''
let lastFetchedOriginCoords: [number, number] | null = null
let tourRouteSeq = 0
let tourRouteAbortController: AbortController | null = null
let tourLayoutRafId: number | null = null
const boundTourCursorMaps = new WeakSet<any>()

function effectiveTourOrigin(): [number, number] | null {
  if (isValidTourCoords(props.tourOrigin)) {
    return [props.tourOrigin[0], props.tourOrigin[1]]
  }
  if (isValidTourCoords(userLocation.value)) {
    return [userLocation.value[0], userLocation.value[1]]
  }
  return null
}

function clearTourPopup() {
  const closing = activeTourPopup
  activeTourPopup = null
  closing?.remove()
}

function clearTourLegBadges() {
  tourLegBadgeEntries.forEach(({ marker }) => marker.remove())
  tourLegBadgeEntries = []
}

function syncTourBaseMarkerVisibility() {
  const validStops = (props.tourStops || []).filter((s) => isValidTourCoords(s.coordinates))
  const tourActive = Boolean(!props.hideTourOverlay && validStops.length > 0)
  const tourStopIds = new Set(validStops.map((s) => s.entityId))
  const selectedId = activeSelectedServiceId.value ?? props.selectedServiceId
  const navId = props.navigatingServiceId
  for (const [id, entry] of serviceMarkersMap.entries()) {
    const keepForNav = Boolean(navId && id === navId)
    const keepNonTourSelection = Boolean(selectedId && id === selectedId && !tourStopIds.has(id))
    const hide = tourActive && !keepForNav && !keepNonTourSelection
    entry.el.classList.toggle('is-tour-hidden', hide)
    if (hide) {
      closeServicePopup(entry.popup)
    }
  }
}

function initTourRouteLayers(map: any) {
  if (!map || !map.isStyleLoaded()) return

  if (!map.getSource(TOUR_APPROACH_SOURCE_ID)) {
    map.addSource(TOUR_APPROACH_SOURCE_ID, {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    })
  }
  if (!map.getLayer(TOUR_APPROACH_CASING_ID)) {
    map.addLayer({
      id: TOUR_APPROACH_CASING_ID,
      type: 'line',
      source: TOUR_APPROACH_SOURCE_ID,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#ffffff', 'line-width': 6.5, 'line-opacity': 0.9 },
    })
  }
  if (!map.getLayer(TOUR_APPROACH_LINE_ID)) {
    map.addLayer({
      id: TOUR_APPROACH_LINE_ID,
      type: 'line',
      source: TOUR_APPROACH_SOURCE_ID,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#2563EB',
        'line-width': 3.5,
        'line-dasharray': [2.2, 1.4],
        'line-opacity': 0.94,
      },
    })
  }

  if (!map.getSource(TOUR_ROUTE_SOURCE_ID)) {
    map.addSource(TOUR_ROUTE_SOURCE_ID, {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
    })
  }
  if (!map.getLayer(TOUR_ROUTE_CASING_ID)) {
    map.addLayer({
      id: TOUR_ROUTE_CASING_ID,
      type: 'line',
      source: TOUR_ROUTE_SOURCE_ID,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#ffffff',
        'line-width': [
          'case',
          ['==', ['get', 'isHighlighted'], true],
          9,
          ['==', ['get', 'hasFocus'], true],
          5.5,
          7.5,
        ],
        'line-opacity': [
          'case',
          ['==', ['get', 'isHighlighted'], true],
          0.96,
          ['==', ['get', 'hasFocus'], true],
          0.32,
          0.88,
        ],
      },
    })
  }
  if (!map.getLayer(TOUR_ROUTE_LINE_ID)) {
    map.addLayer({
      id: TOUR_ROUTE_LINE_ID,
      type: 'line',
      source: TOUR_ROUTE_SOURCE_ID,
      filter: ['!=', ['get', 'isFallback'], true],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['coalesce', ['get', 'legColor'], '#0F6E56'],
        'line-width': [
          'case',
          ['==', ['get', 'isHighlighted'], true],
          5.5,
          ['==', ['get', 'hasFocus'], true],
          3,
          4.2,
        ],
        'line-opacity': [
          'case',
          ['==', ['get', 'isHighlighted'], true],
          0.98,
          ['==', ['get', 'hasFocus'], true],
          0.22,
          0.86,
        ],
      },
    })
  }
  if (!map.getLayer(TOUR_ROUTE_FALLBACK_LINE_ID)) {
    map.addLayer({
      id: TOUR_ROUTE_FALLBACK_LINE_ID,
      type: 'line',
      source: TOUR_ROUTE_SOURCE_ID,
      filter: ['==', ['get', 'isFallback'], true],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['coalesce', ['get', 'legColor'], '#0F6E56'],
        'line-width': [
          'case',
          ['==', ['get', 'isHighlighted'], true],
          4.5,
          ['==', ['get', 'hasFocus'], true],
          2.6,
          3.5,
        ],
        'line-dasharray': [2, 1.4],
        'line-opacity': [
          'case',
          ['==', ['get', 'isHighlighted'], true],
          0.94,
          ['==', ['get', 'hasFocus'], true],
          0.22,
          0.82,
        ],
      },
    })
  }

  if (!boundTourCursorMaps.has(map)) {
    boundTourCursorMaps.add(map)
    for (const layerId of [
      TOUR_APPROACH_LINE_ID,
      TOUR_ROUTE_LINE_ID,
      TOUR_ROUTE_FALLBACK_LINE_ID,
    ]) {
      map.on('mouseenter', layerId, () => {
        if (map.getCanvas()) map.getCanvas().style.cursor = 'pointer'
      })
      map.on('mouseleave', layerId, () => {
        if (map.getCanvas()) map.getCanvas().style.cursor = ''
      })
    }
  }
}

function clearTourOverlay() {
  if (tourLayoutRafId !== null) {
    cancelAnimationFrame(tourLayoutRafId)
    tourLayoutRafId = null
  }
  if (tourRouteAbortController) {
    tourRouteAbortController.abort()
    tourRouteAbortController = null
  }
  tourRouteSeq += 1
  lastStopsRouteKey = ''
  lastFetchedOriginCoords = null
  tourRenderedLegs = []
  clearTourPopup()
  clearTourLegBadges()
  tourMarkers.forEach(({ marker }) => marker.remove())
  tourMarkers = []
  lastRenderedTourSignature = ''

  const map = mapInstance.value
  const routeSrc = map?.getSource?.(TOUR_ROUTE_SOURCE_ID)
  if (routeSrc) {
    routeSrc.setData({ type: 'FeatureCollection', features: [] })
  }
  const approachSrc = map?.getSource?.(TOUR_APPROACH_SOURCE_ID)
  if (approachSrc) {
    approachSrc.setData({ type: 'FeatureCollection', features: [] })
  }
  syncTourBaseMarkerVisibility()
  emit('tour-route-summary', null)
}

function openTourLegPopup(leg: TourRenderedLeg, lngLat?: [number, number]) {
  const map = mapInstance.value
  if (!map) return
  clearTourPopup()

  const card = document.createElement('div')
  card.className = 'loca-tour-card is-leg-card'

  const kicker = document.createElement('span')
  kicker.className = 'loca-tour-leg-popup-kicker'
  if (leg.kind === 'approach') kicker.classList.add('is-approach')
  kicker.textContent =
    leg.kind === 'approach'
      ? 'Đường tới điểm xuất phát'
      : `Chặng ${leg.fromOrder} → ${leg.toOrder}`

  const titleEl = document.createElement('strong')
  titleEl.className = 'loca-tour-card-title'
  titleEl.textContent = `${leg.fromLabel} → ${leg.toLabel}`

  const metricsRow = document.createElement('div')
  metricsRow.className = 'loca-tour-leg-popup-metrics'
  const vehicleLabel = props.tourVehicle === 'car' ? 'Ô tô' : 'Xe máy'
  const durationPrefix = leg.isFallback ? 'ước tính ' : 'dự kiến '
  metricsRow.textContent = `${leg.distanceText} · ${durationPrefix}${leg.durationText} (${vehicleLabel})`

  const actions = document.createElement('div')
  actions.className = 'loca-tour-card-actions'

  const navBtn = document.createElement('button')
  navBtn.type = 'button'
  navBtn.className = 'loca-tour-btn is-primary'
  navBtn.textContent = 'Chỉ đường'
  navBtn.addEventListener('click', (ev) => {
    ev.stopPropagation()
    clearTourPopup()
    emit('navigate-tour-stop', leg.toStop)
  })

  const detailBtn = document.createElement('button')
  detailBtn.type = 'button'
  detailBtn.className = 'loca-tour-btn'
  detailBtn.textContent = 'Chi tiết'
  detailBtn.addEventListener('click', (ev) => {
    ev.stopPropagation()
    clearTourPopup()
    emit('detail-tour-stop', leg.toStop)
  })

  actions.append(navBtn, detailBtn)
  card.append(kicker, titleEl, metricsRow, actions)

  const anchorPoint = lngLat ?? leg.midpoint
  emit('select-tour-leg', leg)
  const popup = new goongjs.Popup({
    className: 'loca-tour-popup',
    offset: [0, -14],
    closeButton: true,
    closeOnClick: true,
    maxWidth: '300px',
  })
    .setLngLat(anchorPoint)
    .setDOMContent(card)
    .addTo(map)

  popup.on('close', () => {
    if (activeTourPopup === popup) {
      activeTourPopup = null
    }
  })

  activeTourPopup = popup
}

function handleTourRouteLineClick(e: any): boolean {
  const map = mapInstance.value
  if (!map || props.hideTourOverlay || !tourRenderedLegs.length) return false
  const layers = [
    TOUR_APPROACH_LINE_ID,
    TOUR_ROUTE_LINE_ID,
    TOUR_ROUTE_FALLBACK_LINE_ID,
  ].filter((id) => Boolean(map.getLayer(id)))
  if (!layers.length) return false

  const hits = map.queryRenderedFeatures(
    [
      [e.point.x - 6, e.point.y - 6],
      [e.point.x + 6, e.point.y + 6],
    ],
    { layers },
  )
  if (!hits?.length) return false
  const legId = hits[0]?.properties?.legId
  const leg = tourRenderedLegs.find((l) => l.id === legId)
  if (!leg) return false

  const clickLngLat: [number, number] | undefined =
    e?.lngLat && Number.isFinite(e.lngLat.lng) && Number.isFinite(e.lngLat.lat)
      ? [e.lngLat.lng, e.lngLat.lat]
      : undefined
  openTourLegPopup(leg, clickLngLat)
  return true
}

function openTourStopPopup(entry: TourMarkerEntry, focusCamera = true) {
  const map = mapInstance.value
  if (!map) return
  clearTourPopup()
  const stop = entry.stop
  const pt: [number, number] = [stop.coordinates[0], stop.coordinates[1]]
  if (focusCamera) {
    focusDetailLocation(pt, false)
  }

  const card = document.createElement('div')
  card.className = 'loca-tour-card'

  const head = document.createElement('div')
  head.className = 'loca-tour-card-head'
  const badge = document.createElement('span')
  badge.className = 'loca-tour-card-num'
  badge.style.background = tourStopColor(stop)
  badge.textContent = String(stop.order)
  const heading = document.createElement('div')
  heading.className = 'loca-tour-card-title-wrap'
  const titleEl = document.createElement('strong')
  titleEl.className = 'loca-tour-card-title'
  titleEl.textContent = stop.name
  const subEl = document.createElement('span')
  subEl.className = 'loca-tour-card-sub'
  const periodLabel = TOUR_PERIOD_LABELS[stop.period] || 'Linh hoạt'
  const statusText =
    stop.available === false
      ? 'Không còn khả dụng'
      : stop.entityType === 'tourism'
        ? 'Điểm du lịch LOCA'
        : stop.currentlyOnline
          ? 'Đang mở trực tuyến'
          : 'Chưa mở trực tuyến'
  subEl.textContent = `Ngày ${stop.day} · ${periodLabel} · ${statusText}`
  heading.append(titleEl, subEl)
  head.append(badge, heading)
  card.append(head)

  if (stop.address) {
    const addr = document.createElement('p')
    addr.className = 'loca-tour-card-addr'
    addr.textContent = stop.address
    card.append(addr)
  }
  if (stop.note) {
    const noteEl = document.createElement('p')
    noteEl.className = 'loca-tour-card-note'
    noteEl.textContent = stop.note.replace(/\*\*/g, '').trim()
    card.append(noteEl)
  }

  const actions = document.createElement('div')
  actions.className = 'loca-tour-card-actions'

  const navBtn = document.createElement('button')
  navBtn.type = 'button'
  navBtn.className = 'loca-tour-btn is-primary'
  navBtn.textContent = 'Chỉ đường'
  navBtn.addEventListener('click', (ev) => {
    ev.stopPropagation()
    clearTourPopup()
    emit('navigate-tour-stop', stop)
  })

  const detailBtn = document.createElement('button')
  detailBtn.type = 'button'
  detailBtn.className = 'loca-tour-btn'
  detailBtn.textContent = 'Chi tiết'
  detailBtn.addEventListener('click', (ev) => {
    ev.stopPropagation()
    clearTourPopup()
    emit('detail-tour-stop', stop)
  })

  actions.append(navBtn, detailBtn)
  card.append(actions)

  const popup = new goongjs.Popup({
    className: 'loca-tour-popup',
    offset: [0, -48],
    closeButton: true,
    closeOnClick: true,
    maxWidth: '300px',
  })
    .setLngLat(pt)
    .setDOMContent(card)
    .addTo(map)

  popup.on('close', () => {
    if (activeTourPopup === popup) {
      activeTourPopup = null
    }
  })

  activeTourPopup = popup
}

function fitTourStops() {
  const stops = (props.tourStops || []).filter((s) => isValidTourCoords(s.coordinates))
  if (!stops.length) return

  const pts: [number, number][] = []
  for (const leg of tourRenderedLegs) {
    for (const c of leg.coordinates) {
      pts.push(c)
    }
  }
  if (!pts.length) {
    for (const c of buildTourPolylineCoordinates(stops)) {
      pts.push(c)
    }
  }

  const origin = effectiveTourOrigin()
  const firstStop = stops[0]
  if (
    origin &&
    firstStop &&
    haversineTourMeters(origin, firstStop.coordinates) <= 30_000
  ) {
    pts.push(origin)
  }

  if (pts.length === 1 && pts[0]) {
    focusDetailLocation(pts[0], false)
  } else if (pts.length > 1) {
    fitBookingPoints(pts)
  }
}

function updateTourVisualLayout() {
  const map = mapInstance.value
  if (!map || props.hideTourOverlay || !tourMarkers.length) return
  const zoom = map.getZoom()

  const projectedNodes: Array<{ key: string; x: number; y: number; fixed?: boolean }> = []
  const markerPixels = new Map<string, { x: number; y: number }>()

  for (const entry of tourMarkers) {
    const p = map.project(entry.stop.coordinates)
    const pt = { x: p.x, y: p.y }
    markerPixels.set(entry.key, pt)
    projectedNodes.push({ key: entry.key, x: pt.x, y: pt.y })
  }

  const origin = effectiveTourOrigin()
  let originPx: { x: number; y: number } | null = null
  if (origin && !props.hideUserMarker) {
    const p = map.project(origin)
    originPx = { x: p.x, y: p.y }
    projectedNodes.push({ key: '__self__', x: p.x, y: p.y, fixed: true })
  }

  const nudges = computeMarkerNudgeOffsets(projectedNodes, 32, 18)
  const labelBoxes: { id: string; x: number; y: number; width: number; priority: number }[] = []

  if (originPx) {
    labelBoxes.push({ id: '__self__', x: originPx.x, y: originPx.y + 30, width: 120, priority: 100 })
  }

  for (const entry of tourMarkers) {
    const pt = markerPixels.get(entry.key)
    const n = nudges[entry.key] ?? { dx: 0, dy: 0 }
    entry.innerEl.style.setProperty('--tour-nudge-x', `${n.dx}px`)
    entry.innerEl.style.setProperty('--tour-nudge-y', `${n.dy}px`)
    if (pt) {
      const isSelected = props.activeTourStopKey === entry.key
      labelBoxes.push({
        id: entry.key,
        x: pt.x + n.dx,
        y: pt.y + n.dy + 14,
        width: Math.min(144, entry.stop.name.length * 6.8 + 18),
        priority: isSelected ? 95 : Math.max(10, 80 - entry.stop.order),
      })
    }
  }

  const visibleLabelIds =
    zoom >= TOUR_STOP_LABEL_MIN_ZOOM ? visibleLabels(labelBoxes) : new Set<string>()
  for (const entry of tourMarkers) {
    const showLabel =
      visibleLabelIds.has(entry.key) ||
      (zoom >= 13 && props.activeTourStopKey === entry.key)
    entry.innerEl.classList.toggle('is-label-visible', showLabel)
  }

  if (!tourLegBadgeEntries.length) return

  const obstaclesPx: Array<{ x: number; y: number; radiusX: number; radiusY: number }> = []
  if (originPx) {
    obstaclesPx.push({ x: originPx.x, y: originPx.y, radiusX: 28, radiusY: 28 })
  }
  for (const entry of tourMarkers) {
    const pt = markerPixels.get(entry.key)
    if (!pt) continue
    const n = nudges[entry.key] ?? { dx: 0, dy: 0 }
    obstaclesPx.push({
      x: pt.x + n.dx,
      y: pt.y + n.dy - 19,
      radiusX: 22,
      radiusY: 24,
    })
    if (entry.innerEl.classList.contains('is-label-visible')) {
      obstaclesPx.push({
        x: pt.x + n.dx,
        y: pt.y + n.dy + 14,
        radiusX: 66,
        radiusY: 13,
      })
    }
  }

  const legsInput = tourLegBadgeEntries.map((badge) => {
    const startCoords = badge.leg.coordinates[0] ?? badge.leg.midpoint
    const endCoords =
      badge.leg.coordinates[badge.leg.coordinates.length - 1] ?? badge.leg.midpoint
    const startPx = map.project(startCoords)
    const endPx = map.project(endCoords)
    const midPx = map.project(badge.leg.midpoint)
    const approxWidth = Math.max(96, Math.min(176, badge.btnEl.textContent?.length ? badge.btnEl.textContent.length * 6.4 + 28 : 126))
    return {
      id: badge.id,
      kind: badge.leg.kind,
      startPx: { x: startPx.x, y: startPx.y },
      endPx: { x: endPx.x, y: endPx.y },
      midPx: { x: midPx.x, y: midPx.y },
      widthPx: approxWidth,
      heightPx: 28,
    }
  })

  const visibleBadgeIds = computeVisibleTourLegBadgeIds({
    zoom,
    legs: legsInput,
    obstaclesPx,
  })

  for (const badge of tourLegBadgeEntries) {
    const isVisible = visibleBadgeIds.has(badge.id)
    badge.btnEl.classList.toggle('is-visible', isVisible)
    badge.btnEl.setAttribute('aria-hidden', String(!isVisible))
    badge.btnEl.tabIndex = isVisible ? 0 : -1
  }
}

function scheduleTourVisualLayout() {
  if (tourLayoutRafId !== null) return
  tourLayoutRafId = requestAnimationFrame(() => {
    tourLayoutRafId = null
    updateTourVisualLayout()
  })
}

const TOUR_DAY_COLORS = ['#0F6E56', '#2563EB', '#D97706', '#7C3AED', '#0891B2'] as const

const TOUR_PERIOD_LEG_COLORS: Record<TourMapStop['period'], string> = {
  morning: '#D97706',
  noon: '#EA580C',
  afternoon: '#0F6E56',
  evening: '#4F46E5',
  any: '#0F6E56',
}

function getTourLegColor(leg: TourRenderedLeg, allTourLegs: TourRenderedLeg[]): string {
  if (leg.kind === 'approach') return '#2563EB'
  // 1. Multi-day overview: one consistent semantic color per Day
  const distinctDays = new Set(allTourLegs.map((l) => l.toStop.day))
  if (distinctDays.size > 1) {
    const dayIndex = Math.max(0, leg.toStop.day - 1)
    return TOUR_DAY_COLORS[dayIndex % TOUR_DAY_COLORS.length]!
  }
  // 2. Single-day view: one consistent semantic color per Period (Sáng / Trưa / Chiều / Tối)
  const period = leg.toStop.period ?? 'any'
  return TOUR_PERIOD_LEG_COLORS[period] ?? '#0F6E56'
}

function isTourLegRelatedToActiveStop(leg: TourRenderedLeg, activeKey: string | null): boolean {
  if (!activeKey) return false
  if (leg.toStop.key === activeKey) return true
  const activeStop = tourMarkers.find((m) => m.key === activeKey)?.stop
  return Boolean(activeStop && leg.fromOrder === activeStop.order)
}

function buildTourRouteFeatures(legs: TourRenderedLeg[], activeKey: string | null) {
  const tourLegs = legs.filter((l) => l.kind === 'tour' && l.coordinates.length >= 2)
  const hasFocus = Boolean(activeKey && tourLegs.some((l) => isTourLegRelatedToActiveStop(l, activeKey)))
  // Sort highlighted leg last so Mapbox renders it on top of dimmed legs
  const features = tourLegs.map((l) => {
    const isHighlighted = hasFocus && isTourLegRelatedToActiveStop(l, activeKey)
    const legColor = getTourLegColor(l, tourLegs)
    return {
      type: 'Feature',
      properties: {
        legId: l.id,
        isFallback: l.isFallback,
        legColor,
        hasFocus,
        isHighlighted,
      },
      geometry: { type: 'LineString', coordinates: l.coordinates },
    }
  })
  features.sort((a, b) => Number(a.properties.isHighlighted) - Number(b.properties.isHighlighted))
  return { features, hasFocus }
}

function syncTourRouteHighlight() {
  const map = mapInstance.value
  if (!map || !tourRenderedLegs.length) return
  const activeKey = props.activeTourStopKey ?? null
  const { features, hasFocus } = buildTourRouteFeatures(tourRenderedLegs, activeKey)
  map.getSource(TOUR_ROUTE_SOURCE_ID)?.setData({
    type: 'FeatureCollection',
    features,
  })
  for (const badge of tourLegBadgeEntries) {
    const isRelated = !hasFocus || isTourLegRelatedToActiveStop(badge.leg, activeKey)
    badge.btnEl.classList.toggle('is-dimmed', hasFocus && !isRelated)
    badge.btnEl.classList.toggle('is-highlighted', hasFocus && isRelated)
  }
}

function applyTourLegsToMap(legs: TourRenderedLeg[]) {
  const map = mapInstance.value
  if (!map) return
  initTourRouteLayers(map)

  const approachFeatures = legs
    .filter((l) => l.kind === 'approach' && l.coordinates.length >= 2)
    .map((l) => ({
      type: 'Feature',
      properties: { legId: l.id, isFallback: l.isFallback },
      geometry: { type: 'LineString', coordinates: l.coordinates },
    }))
  const tourLegsOnly = legs.filter((l) => l.kind === 'tour' && l.coordinates.length >= 2)
  const activeKey = props.activeTourStopKey ?? null
  const { features: tourFeatures, hasFocus } = buildTourRouteFeatures(legs, activeKey)

  map.getSource(TOUR_APPROACH_SOURCE_ID)?.setData({
    type: 'FeatureCollection',
    features: approachFeatures,
  })
  map.getSource(TOUR_ROUTE_SOURCE_ID)?.setData({
    type: 'FeatureCollection',
    features: tourFeatures,
  })

  clearTourLegBadges()
  for (const leg of legs) {
    if (leg.distanceMeters < 15) continue
    const legColor =
      leg.kind === 'approach'
        ? '#2563EB'
        : getTourLegColor(leg, tourLegsOnly)
    const root = document.createElement('div')
    root.className = 'loca-tour-leg-marker-root'

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = `loca-tour-leg-badge ${leg.kind === 'approach' ? 'is-approach' : 'is-tour'}`
    btn.style.setProperty('--leg-badge-color', legColor)
    const isRelated = !hasFocus || isTourLegRelatedToActiveStop(leg, activeKey)
    if (hasFocus && !isRelated) btn.classList.add('is-dimmed')
    if (hasFocus && isRelated) btn.classList.add('is-highlighted')
    if (leg.isFallback) btn.classList.add('is-fallback')

    const dot = document.createElement('span')
    dot.className = 'loca-tour-leg-dot'
    dot.style.background = legColor
    btn.append(dot)

    const tagEl = document.createElement('span')
    tagEl.className = 'loca-tour-leg-tag'
    tagEl.style.color = legColor
    tagEl.textContent =
      leg.kind === 'approach'
        ? `Bạn → ${leg.toOrder}`
        : `${leg.fromOrder}→${leg.toOrder}`

    const metricEl = document.createElement('span')
    metricEl.className = 'loca-tour-leg-metrics'
    const prefix = leg.isFallback ? '~' : ''
    metricEl.textContent = `${leg.distanceText} · ${prefix}${leg.durationText}`

    btn.append(tagEl, metricEl)
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation()
      openTourLegPopup(leg)
    })

    root.append(btn)
    const marker = new goongjs.Marker({
      element: root,
      anchor: 'center',
    })
      .setLngLat(leg.midpoint)
      .addTo(map)

    tourLegBadgeEntries.push({
      id: leg.id,
      leg,
      marker,
      rootEl: root,
      btnEl: btn,
    })
  }

  updateTourVisualLayout()
}

async function refreshTourDirections(
  stops: TourMapStop[],
  fitAfterRoute: boolean,
  forceRefresh = false,
) {
  const origin = effectiveTourOrigin()
  const vehicle: 'bike' | 'car' = props.tourVehicle === 'car' ? 'car' : 'bike'
  const { points } = buildTourRouteRequestPoints(stops, origin)
  const stopsKey = JSON.stringify([
    vehicle,
    stops.map((s) => `${s.key}:${s.order}:${s.coordinates[0].toFixed(5)},${s.coordinates[1].toFixed(5)}`),
  ])

  const originUnchanged =
    (!origin && !lastFetchedOriginCoords) ||
    Boolean(
      origin &&
        lastFetchedOriginCoords &&
        haversineTourMeters(origin, lastFetchedOriginCoords) < 50,
    )

  if (!forceRefresh && stopsKey === lastStopsRouteKey && originUnchanged && tourRenderedLegs.length) {
    applyTourLegsToMap(tourRenderedLegs)
    if (fitAfterRoute) fitTourStops()
    return
  }

  if (tourRouteAbortController) {
    tourRouteAbortController.abort()
    tourRouteAbortController = null
  }
  const reqSeq = ++tourRouteSeq

  if (points.length < 2) {
    lastStopsRouteKey = stopsKey
    lastFetchedOriginCoords = origin ? [origin[0], origin[1]] : null
    tourRenderedLegs = []
    applyTourLegsToMap([])
    emit('tour-route-summary', null)
    if (fitAfterRoute) fitTourStops()
    return
  }

  const fallbackLegs = buildFallbackTourLegs(stops, origin, vehicle)
  tourRenderedLegs = fallbackLegs
  applyTourLegsToMap(fallbackLegs)
  if (fitAfterRoute) {
    fitTourStops()
  }
  emit('tour-route-summary', formatTourTotalSummary(fallbackLegs, { loading: true }))

  const controller = new AbortController()
  tourRouteAbortController = controller

  try {
    const result = await mapService.getMultiStopDirections(points, vehicle, controller.signal)
    if (reqSeq !== tourRouteSeq || controller.signal.aborted || props.hideTourOverlay) {
      return
    }
    lastStopsRouteKey = stopsKey
    lastFetchedOriginCoords = origin ? [origin[0], origin[1]] : null
    if (result && result.legs.length > 0) {
      const realLegs = buildTourLegsFromDirections(stops, origin, result)
      tourRenderedLegs = realLegs
      applyTourLegsToMap(realLegs)
      emit('tour-route-summary', formatTourTotalSummary(realLegs, { loading: false }))
    } else {
      emit('tour-route-summary', formatTourTotalSummary(fallbackLegs, { loading: false }))
    }
  } catch (err: any) {
    if (err?.name === 'AbortError' || controller.signal.aborted || reqSeq !== tourRouteSeq) {
      return
    }
    lastStopsRouteKey = stopsKey
    lastFetchedOriginCoords = origin ? [origin[0], origin[1]] : null
    emit('tour-route-summary', formatTourTotalSummary(fallbackLegs, { loading: false }))
  } finally {
    if (tourRouteAbortController === controller) {
      tourRouteAbortController = null
    }
  }
}

function buildTourPinKindTitle(stop: TourMapStop): string {
  if (stop.available === false) return 'Không còn khả dụng'
  if (stop.entityType === 'tourism') return 'Điểm du lịch LOCA'
  return stop.currentlyOnline === false ? 'Dịch vụ chưa trực tuyến' : 'Dịch vụ đang mở'
}

function renderTourOverlay(fit = false, forceRoute = false) {
  const map = mapInstance.value
  if (!map) return
  if (props.hideTourOverlay) {
    clearTourOverlay()
    return
  }
  const stops = (props.tourStops || []).filter((s) => isValidTourCoords(s.coordinates))
  if (stops.length === 0) {
    clearTourOverlay()
    return
  }

  initTourRouteLayers(map)
  syncTourBaseMarkerVisibility()

  const nextSignature = JSON.stringify(
    stops.map((s) => [s.key, s.order, s.coordinates, s.currentlyOnline, s.available, s.name]),
  )
  if (nextSignature !== lastRenderedTourSignature || tourMarkers.length !== stops.length) {
    clearTourPopup()
    tourMarkers.forEach(({ marker }) => marker.remove())
    tourMarkers = []
    lastRenderedTourSignature = nextSignature

    for (const stop of stops) {
      const root = document.createElement('div')
      root.className = 'loca-tour-marker-root'

      const innerBtn = document.createElement('button')
      innerBtn.type = 'button'
      innerBtn.className = 'loca-tour-pin-inner'
      if (stop.order === 1) innerBtn.classList.add('is-start-stop')
      if (stop.entityType === 'tourism') innerBtn.classList.add('is-tourism')
      else innerBtn.classList.add('is-service')
      if (stop.entityType === 'service' && stop.currentlyOnline === false) {
        innerBtn.classList.add('is-offline')
      }
      if (stop.available === false) {
        innerBtn.classList.add('is-unavailable')
      }
      if (props.activeTourStopKey === stop.key) {
        innerBtn.classList.add('is-active-tour-stop')
      }
      const pinColor = tourStopColor(stop)
      innerBtn.style.setProperty('--tour-pin-color', pinColor)
      innerBtn.title = `${stop.order}. ${stop.name} · ${buildTourPinKindTitle(stop)}`
      innerBtn.setAttribute('aria-label', `Chặng ${stop.order}: ${stop.name}`)

      const pinWrap = document.createElement('span')
      pinWrap.className = 'loca-tour-pin-svg-wrap'
      pinWrap.innerHTML = renderLocaTeardropPinSvg(
        pinColor,
        `<text x="17" y="20" text-anchor="middle" fill="#ffffff" font-size="13.5" font-weight="800" font-family="inherit">${escapeHtml(String(stop.order))}</text>`,
        props.activeTourStopKey === stop.key,
      )

      const labelEl = document.createElement('span')
      labelEl.className = 'loca-tour-pin-label'
      labelEl.textContent = stop.name

      innerBtn.append(pinWrap, labelEl)
      root.append(innerBtn)

      const entry: TourMarkerEntry = {
        key: stop.key,
        stop,
        marker: null,
        el: root,
        innerEl: innerBtn,
        labelEl,
      }
      innerBtn.addEventListener('click', (ev) => {
        ev.stopPropagation()
        emit('select-tour-stop', stop)
        openTourStopPopup(entry, true)
      })
      entry.marker = new goongjs.Marker({
        element: root,
        anchor: 'bottom',
      })
        .setLngLat(stop.coordinates)
        .addTo(map)
      tourMarkers.push(entry)
    }
  } else {
    for (const entry of tourMarkers) {
      entry.innerEl.classList.toggle(
        'is-active-tour-stop',
        props.activeTourStopKey === entry.key,
      )
    }
  }

  void refreshTourDirections(stops, fit, forceRoute)
}

function focusTourStop(entityId: string, order?: number) {
  const entry =
    (order !== undefined
      ? tourMarkers.find((m) => m.stop.entityId === entityId && m.stop.order === order)
      : undefined) || tourMarkers.find((m) => m.stop.entityId === entityId)
  if (entry) {
    openTourStopPopup(entry, true)
  }
}

watch(
  () => props.tourStops,
  (next, prev) => {
    const prevCount = prev?.length ?? 0
    const nextCount = next?.length ?? 0
    const nextKeys = JSON.stringify((next || []).map((s) => `${s.key}:${s.order}`))
    const prevKeys = JSON.stringify((prev || []).map((s) => `${s.key}:${s.order}`))
    const changed = nextKeys !== prevKeys || (nextCount > 0 && prevCount === 0)
    renderTourOverlay(changed && nextCount > 0)
  },
  { deep: true },
)

watch(
  () => props.activeTourStopKey,
  (activeKey) => {
    for (const entry of tourMarkers) {
      entry.innerEl.classList.toggle('is-active-tour-stop', activeKey === entry.key)
    }
    syncTourRouteHighlight()
    scheduleTourVisualLayout()
  },
)

watch(
  () => props.tourVehicle,
  () => {
    if ((props.tourStops || []).length > 0 && !props.hideTourOverlay) {
      renderTourOverlay(false, true)
    }
  },
)

watch(
  () => props.tourOrigin,
  (next) => {
    if (!props.hideTourOverlay && (props.tourStops || []).length > 0) {
      const origin = isValidTourCoords(next) ? next : effectiveTourOrigin()
      const movedFar =
        Boolean(origin && !lastFetchedOriginCoords) ||
        Boolean(
          origin &&
            lastFetchedOriginCoords &&
            haversineTourMeters(origin, lastFetchedOriginCoords) >= 50,
        )
      if (movedFar) {
        renderTourOverlay(false, true)
      } else {
        scheduleTourVisualLayout()
      }
    }
  },
  { deep: true },
)

watch(
  () => props.hideTourOverlay,
  (hidden) => {
    if (hidden) {
      clearTourOverlay()
    } else if ((props.tourStops || []).length > 0) {
      renderTourOverlay(false, true)
    } else {
      syncTourBaseMarkerVisibility()
    }
  },
)

function bookingPadding() {
  const container=mapInstance.value?.getContainer();
  const page=container?.closest('.map-page');
  const panel=Array.from<Element>(page?.querySelectorAll('.request-hub,.connection-panel,.tour-sidebar') || [])
    .find(element=>element.getClientRects().length>0)?.getBoundingClientRect();
  const toolbar=page?.querySelector('.map-top-stack')?.getBoundingClientRect();
  const dock=Array.from<Element>(page?.querySelectorAll('.map-navigation-hud .navigation-panel,.tour-map-banner') || [])
    .find(element=>element.getClientRects().length>0)?.getBoundingClientRect();
  return bookingMapPadding(window.innerWidth,window.innerHeight,panel,toolbar?.bottom,dock?.top,rightSidebarLeftEdge());
}
function fitBookingPoints(points: [number, number][]) {
  const map = mapInstance.value
  if (!map || !points.length) return
  // Sync canvas dimensions before fitting; viewport resize can precede Goong resize handling.
  map.resize()
  const bounds = new goongjs.LngLatBounds(points[0], points[0])
  points.forEach(point => bounds.extend(point))
  map.fitBounds(bounds, {padding: bookingPadding(),
    maxZoom: 16.5, duration: 800})
}

/** Independent preview legs: never join unrelated endpoints into a single line. */
let deliverySummaryMarker:any=null
function updateDeliverySummary(){deliverySummaryMarker?.remove();deliverySummaryMarker=null;const map=mapInstance.value,v=props.deliveryRouteSummary;if(!map||!v)return;const el=document.createElement('div');el.className='delivery-route-label';el.textContent=v.text;deliverySummaryMarker=new goongjs.Marker({element:el,anchor:'bottom'}).setLngLat(v.point).addTo(map)}
watch(()=>props.deliveryRouteSummary,updateDeliverySummary,{deep:true})
function drawBookingRoutes(routes: {coordinates: [number, number][]; role?: string; label?: string; distanceText?: string; durationText?: string}[], fit = true) {
  const map = mapInstance.value
  if (!map) return
  activeRouteCoords = []
  activeBookingRoutes = routes
  clearRouteLegMarkers()
  updateDeliverySummary()
  clearRoadConnector()
  initRouteLayers()
  const legs = routes.filter(r => r.coordinates.length > 1)
  const features: any[] = []
  legs.forEach((r, legIndex) => {
    const color = deliveryLegColor(r.role)
    features.push({
      type: 'Feature',
      properties: { legIndex, color },
      geometry: { type: 'LineString', coordinates: r.coordinates },
    })
    features.push({
      type: 'Feature',
      properties: { legIndex, color, endpoint: 'start' },
      geometry: { type: 'Point', coordinates: r.coordinates[0] },
    })
    features.push({
      type: 'Feature',
      properties: { legIndex, color, endpoint: 'end' },
      geometry: { type: 'Point', coordinates: r.coordinates[r.coordinates.length - 1] },
    })
  })
  map.getSource(ROUTE_SOURCE_ID)?.setData({ type: 'FeatureCollection', features })
  if (!props.deliveryRouteSummary) {
    legs.forEach((r, legIndex) => {
      const metrics = [r.distanceText, r.durationText].filter(Boolean).join(' · ')
      if (!metrics && !r.label) return
      const ratio = legs.length > 1 ? (legIndex % 2 === 1 ? 0.58 : 0.42) : 0.5
      const coordIdx = Math.min(r.coordinates.length - 1, Math.max(0, Math.floor((r.coordinates.length - 1) * ratio)))
      const pt = r.coordinates[coordIdx]
      if (!pt) return
      const el = document.createElement('div')
      el.className = 'loca-route-leg-badge'
      el.style.setProperty('--leg-color', deliveryLegColor(r.role))
      const dot = document.createElement('span')
      dot.className = 'loca-route-leg-dot'
      el.append(dot)
      if (r.label) {
        const nameEl = document.createElement('strong')
        nameEl.className = 'loca-route-leg-name'
        nameEl.textContent = r.label
        el.append(nameEl)
      }
      if (metrics) {
        const metricEl = document.createElement('span')
        metricEl.className = 'loca-route-leg-metrics'
        metricEl.textContent = metrics
        el.append(metricEl)
      }
      routeLegMarkers.push(new goongjs.Marker({ element: el, anchor: 'center' }).setLngLat(pt).addTo(map))
    })
  }
  const points = legs.flatMap(r => r.coordinates)
  if (fit && points.length) {
    map.resize()
    const bounds = new goongjs.LngLatBounds(points[0], points[0])
    points.forEach(point => bounds.extend(point))
    map.fitBounds(bounds, {padding: bookingPadding(),
      maxZoom: 16.5, duration: 800})
  }
}

/**
 * Xóa tuyến đường điều hướng khỏi bản đồ
 */
function clearRoute() {
  clearRouteSelection()
  clearRouteLegMarkers()
  clearNavigationDestinationMarker()
  activeBookingRoutes = []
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
    const features: any[] = [
      {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: activeRouteCoords,
        },
        properties: {},
      },
      {
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: activeRouteCoords[0],
        },
        properties: { endpoint: 'start' },
      },
    ]
    if (activeRouteCoords.length > 1) {
      features.push({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: activeRouteCoords[activeRouteCoords.length - 1],
        },
        properties: { endpoint: 'end' },
      })
    }
    source.setData({
      type: 'FeatureCollection',
      features,
    })
  }
}

/**
 * Căn chỉnh góc nhìn bản đồ bao trọn tuyến đường điều hướng
 */
function fitRouteBounds(coordinates: [number, number][]) {
  const map = mapInstance.value
  if (!map || !coordinates || coordinates.length === 0) return
  // A viewport resize can reach this handler before the SDK updates its canvas.
  map.resize()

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
      padding: (()=>{
        const page=map.getContainer()?.closest('.map-page');
        const dock=page?.querySelector('.map-navigation-hud .navigation-panel')?.getBoundingClientRect();
        if(!dock)return {top:90,bottom:90,left:60,right:60};
        const toolbar=page?.querySelector('.map-top-stack')?.getBoundingClientRect();
        const padding=bookingMapPadding(window.innerWidth,window.innerHeight,null,toolbar?.bottom,dock.top);
        return {...padding,left:window.innerWidth<768?32:60,right:96};
      })(),
      maxZoom: 16.5,
      duration: 1000,
    },
  )
}

let userMarkerDomElement: HTMLDivElement | null = null
let userMotion: Motion | undefined
const ownGlide: { marker: any; animFrameId?: number | null; targetCoords?: [number, number] } = { marker: null }
function resetSelfMotion() {
  if (ownGlide.animFrameId) cancelAnimationFrame(ownGlide.animFrameId)
  ownGlide.animFrameId = null
  ownGlide.targetCoords = undefined
  ownGlide.marker = null
  userMotion = undefined
  userMarkerDomElement = null
}
function representedServices() {
  const active = props.activeOwnServices || []
  return representedOwnServices(active, active.map(s => s.id), props.hideUserMarker ? null : userLocation.value)
}
function accessibleMarker(root: HTMLElement, label: string) {
  root.inert = !!props.pointPicking
  root.title = label
  root.setAttribute('role', 'button')
  root.setAttribute('aria-label', label)
  root.tabIndex = 0
  root.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); root.click() } })
}
function refreshSelfAppearance() {
  if (!userMarkerDomElement) return
  const own = representedServices()
  const atPickup = userLocation.value && props.connectionMarkers?.find(p=>!p.draggable&&p.markerKind==='pickup'&&distanceM(userLocation.value!,[p.longitude,p.latitude])<5)
  const ownRequest = userLocation.value && props.connectionMarkers?.find(p=>p.markerKind==='request'&&p.requestOwner&&distanceM(userLocation.value!,[p.longitude,p.latitude])<5)
  const hasRequest = !!ownRequest
  const label = props.userPositionNote ? `Bạn · ${props.userPositionNote.toLocaleLowerCase('vi')}`
    : hasRequest ? 'Bạn · Đang yêu cầu'
    : atPickup && atPickup.completedPickup ? 'Bạn · Đã lấy hàng'
    : atPickup && atPickup.name === 'Vị trí yêu cầu' ? 'Bạn · Vị trí yêu cầu'
    : atPickup ? 'Bạn · Điểm đón' : 'Bạn'
  const state = motionLabel(userMotion)
  userMarkerDomElement.classList.toggle('is-moving', state === 'Đang di chuyển')
  userMarkerDomElement.style.setProperty('--marker-heading', `${(userMotion?.bearing || 0) - (mapInstance.value?.getBearing() || 0)}deg`)
  userMarkerDomElement.title = `${label} · ${state}`
  userMarkerDomElement.setAttribute('aria-label', `${label} · ${state}`)
  const badge = userMarkerDomElement.querySelector('.loca-user-badge')
  if (badge) badge.textContent = label
  const count=userMarkerDomElement.querySelector<HTMLElement>('.loca-own-service-count')
  if(count){count.hidden=!own.length;count.textContent=String(own.length);count.title=`${own.length} dịch vụ đang hoạt động`}
  userMarkerDomElement.setAttribute('aria-label',`${label}${own.length ? ` · ${own.length} dịch vụ đang hoạt động` : ''} · ${state}`)
  let bubble=userMarkerDomElement.querySelector<HTMLElement>('.loca-request-bubble')
  if(ownRequest){
    if(!bubble){bubble=document.createElement('div');bubble.className='loca-request-bubble';userMarkerDomElement.appendChild(bubble);
      bubble.addEventListener('click',event=>{event.stopPropagation();const current=props.connectionMarkers?.find(p=>p.markerKind==='request'&&p.requestOwner&&userLocation.value&&distanceM(userLocation.value,[p.longitude,p.latitude])<5);if(current)emit('select-user',current)})}
    const html=requestBubbleHtml(ownRequest.requestType || 'Yêu cầu dịch vụ',ownRequest.activityLabel || '');
    if(bubble.innerHTML!==html)bubble.innerHTML=html;
  }else bubble?.remove()
}


/**
 * Focus vị trí bản thân khi người dùng chủ động yêu cầu; không bounce khi nhận GPS.
 */
function playUserMarkerAnimation() { userMarkerDomElement?.focus({ preventScroll: true }) }

/**
 * Tạo thẻ DOM HTML cho Marker vị trí người dùng ("Bạn")
 * Đĩa định vị riêng, nhãn Bạn và hướng chuyển động; không dùng ghim dịch vụ trùng vị trí.
 */
function createUserMarkerElement(): HTMLDivElement {
  const root = document.createElement('div')
  root.className = 'loca-map-marker-anchor loca-user-marker-root'
  accessibleMarker(root, 'Vị trí của bạn')
  root.addEventListener('click', updateUserPopup)
  root.innerHTML = `<div class="loca-user-marker-inner"><span class="loca-marker-heading" aria-hidden="true"><svg viewBox="0 0 20 16"><path d="M10 1 18 14 10 11 2 14Z" fill="var(--marker-color,var(--color-primary))" stroke="var(--marker-outline)" stroke-width="2" stroke-linejoin="round"/></svg></span><span class="loca-self-disc"><span class="loca-self-dot"></span></span><span class="loca-own-service-count" hidden></span><span class="loca-user-badge">Bạn</span></div>`
  userMarkerDomElement = root
  return root
}

/**
 * Khởi tạo hoặc cập nhật Marker vị trí người dùng.
 * Marker gắn chặt cố định vào tọa độ GPS thực (draggable: false).
 */
let userSignal = ''
let userPopupAccuracy: number | undefined
function manageableOwnServices(){return props.approvedOwnServices ?? props.activeOwnServices ?? []}
function userPopupHtml() {
  const address = selfAddress.address.value || (selfAddress.loading.value ? 'Đang cập nhật địa chỉ…' : 'Chưa xác định được địa chỉ')
  const accuracy = Number.isFinite(userPopupAccuracy) && !userSignal.includes('mô phỏng')
    ? `Sai số khoảng ${Math.round(userPopupAccuracy!)} m` : ''
  const positionInfo = [props.userPositionNote || (userSignal.includes('mô phỏng') ? 'Vị trí mô phỏng' : ''), accuracy].filter(Boolean).join(' · ')
  const services = manageableOwnServices()
  const activeSet = new Set((props.activeOwnServices || []).map(s => s.id))
  const covered = userMarkerInstance.value ? entriesNearPosition(userMarkerInstance.value.getLngLat()).filter(e=>!services.some(s=>s.id===e.service.id)) : []
  const nearby = covered.length ? `<div class="loca-marker-stack"><p>Dịch vụ cùng vị trí</p>${covered.map(e=>`<button type="button" data-action="detail" data-service-id="${escapeHtml(e.service.id)}">${escapeHtml(e.service.name)}</button>`).join('')}</div>` : ''
  const servicesHtml = services.length ? `<div class="loca-self-services">${services.map(service => {
    const isOn = 'isActive' in service ? service.isActive !== false : activeSet.has(service.id)
    const statusText = isOn ? 'Đang bật' : 'Đang tắt'
    return `<div class="loca-self-service-row"><button type="button" class="loca-self-manage-btn" data-action="detail" data-service-id="${escapeHtml(service.id)}"><strong>${escapeHtml(service.name)}</strong><span>${statusText} · Quản lý</span></button><button type="button" class="loca-self-toggle-btn ${isOn ? 'is-on' : 'is-off'}" data-action="toggle-own-service" data-service-id="${escapeHtml(service.id)}" aria-pressed="${isOn}">${isOn ? 'Tắt' : 'Bật'}</button></div>`
  }).join('')}</div>` : ''
  const profileHtml = props.isAuthenticated ? `<div class="loca-self-footer"><button type="button" class="loca-self-profile-btn" data-action="open-profile">Hồ sơ cá nhân</button></div>` : ''
  return `<div class="loca-popup-card loca-self-popup">${nearby}<div class="loca-popup-header"><span class="loca-popup-title">Vị trí của bạn</span></div><div class="loca-popup-body"><p class="loca-self-value">${escapeHtml(address)}</p>${positionInfo ? `<p class="loca-popup-label">${escapeHtml(positionInfo)}</p>` : ''}${servicesHtml}${profileHtml}</div></div>`
}
const popupHtmlCache=new WeakMap<object,string>()
function updatePopupHtml(popup:any,html:string){if(popup&&popupHtmlCache.get(popup)!==html){popup.setHTML(html);popupHtmlCache.set(popup,html)}}
function updateUserPopup() {updatePopupHtml(userMarkerInstance.value?.getPopup(),userPopupHtml())}
watch(()=>[selfAddress.address.value,selfAddress.loading.value],updateUserPopup)
watch(() => [props.activeOwnServices,props.approvedOwnServices,props.hideUserMarker,props.isAuthenticated], () => {updateUserPopup();refreshSelfAppearance();syncServiceFocus()}, { deep: true })
watch(() => props.userPositionNote, () => {
  updateUserPopup()
  refreshSelfAppearance()
  updateOtherUserMarkers()
})

function createOrUpdateUserMarker(
  coords: [number, number],
  accuracy?: number,
  signalLabel?: string,
  triggerBounce = false,
) {
  const map = mapInstance.value
  if (!map) return

  if (signalLabel !== undefined) userSignal = signalLabel
  if (accuracy !== undefined) userPopupAccuracy = accuracy
  userMotion = sampleMotion(userMotion, coords, Date.now())
  const popupHtml = userPopupHtml()

  if (!userMarkerInstance.value) {
    const el = createUserMarkerElement()
    el.addEventListener('click', updateUserPopup)
    const marker = new goongjs.Marker({
      element: el,
      anchor: 'center',
      draggable: false, // Bắt buộc false: vị trí thuần GPS, không cho kéo thả sai lệch
    })

    const popup = new goongjs.Popup({
      offset: 30,
      closeButton: false,
      className: 'loca-user-popup',
      maxWidth: 'min(320px, calc(100vw - 48px))',
    }).setHTML(popupHtml)

    marker.setPopup(popup)
    marker.setLngLat(coords).addTo(map)
    userMarkerInstance.value = marker
    ownGlide.marker = marker
    ownGlide.targetCoords = coords

  } else {
    // Cập nhật tọa độ thực tế một cách êm dịu, không giật nảy
    smoothGlideMarker(ownGlide, coords)
    const popup = userMarkerInstance.value.getPopup()
    if (popup) {
      updatePopupHtml(popup,popupHtml)
    }
    if (triggerBounce) {
      playUserMarkerAnimation()
    }
  }
  refreshSelfAppearance()
  updateServiceMarkers()
  updateOtherUserMarkers()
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
    if (signalLabel !== undefined) userSignal = signalLabel
    if (accuracy !== undefined) userPopupAccuracy = accuracy
    const popupHtml = userPopupHtml()
    updatePopupHtml(popup,popupHtml)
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
    if (triggerAnimation) playUserMarkerAnimation()
  }

  updateServiceMarkers()
  // Tự động kiểm tra và vẽ đường kẻ nối ra tuyến đường gần nhất nếu đứng off-road
  updateUserRoadConnector()
}

/**
 * Xóa marker vị trí người dùng khi chưa có GPS hoặc mất quyền
 */
function clearUserLocation() {
  userSignal = ''; userPopupAccuracy = undefined;
  userLocation.value = null
  userAccuracy.value = null
  if (userMarkerInstance.value) {
    resetSelfMotion()
    userMarkerInstance.value.remove()
    userMarkerInstance.value = null
  }
  updateServiceMarkers()
  hideCoverageCircle()
}

// ─── Quản lý Service Markers & Popovers (Đồng bộ phong cách AuthMapScene) ─────
interface ServiceMarkerEntry {
  marker: any
  popup: any
  el: HTMLElement
  service: NearbyServiceItem
  animFrameId?: number | null
  targetCoords?: [number, number]
  motion?: Motion
  sampleAt?: number
}

const serviceMarkersMap = new Map<string, ServiceMarkerEntry>()
let rebuildingServiceMarker = false
const activeSelectedServiceId = ref<string | null>(props.selectedServiceId)
const popupCloseTimers = new Map<any,ReturnType<typeof setTimeout>>()
function closeServicePopup(popup:any) {
  if(!popup?.isOpen() || popupCloseTimers.has(popup))return
  popup.getElement()?.classList.add('is-closing')
  popupCloseTimers.set(popup,setTimeout(()=>{popupCloseTimers.delete(popup);popup.remove()},130))
}
function cancelPopupClose(popup:any) {
  const timer=popupCloseTimers.get(popup);if(timer)clearTimeout(timer)
  popupCloseTimers.delete(popup);popup?.getElement()?.classList.remove('is-closing')
}
function syncServiceFocus() {
 const selected=activeSelectedServiceId.value,navigating=props.navigatingServiceId,ownIds=new Set(representedServices().map(s=>s.id))
 for(const [id,entry] of serviceMarkersMap){
  const hidden=!!selected&&id!==selected&&id!==navigating,self=ownIds.has(id)&&id!==navigating
  entry.el.classList.toggle('is-focus-hidden',hidden)
  entry.el.classList.toggle('is-self-represented',self)
  entry.el.setAttribute('aria-hidden',String(hidden||self))
  entry.el.tabIndex=hidden||self?-1:0
  if(hidden)closeServicePopup(entry.popup)
 }
 syncTourBaseMarkerVisibility()
}
watch(()=>props.serviceRevealKey,()=>{let index=0;for(const entry of serviceMarkersMap.values()){const inner=entry.el.querySelector<HTMLElement>('.loca-svc-marker-inner');if(!inner)continue;inner.classList.remove('is-entering');inner.style.setProperty('--marker-enter-delay',`${Math.min(index++,12)*45}ms`);void inner.offsetWidth;inner.classList.add('is-entering')}})
onUnmounted(()=>{for(const timer of popupCloseTimers.values())clearTimeout(timer);popupCloseTimers.clear()})

let markerLayoutTimer: ReturnType<typeof setTimeout> | undefined
function scheduleMarkerLayout() {
  if (markerLayoutTimer) return
  markerLayoutTimer = setTimeout(() => { markerLayoutTimer = undefined; layoutMarkerLabels() }, 120)
}
function entriesNearPosition(position: {lng:number;lat:number}) {
  const map = mapInstance.value
  if (!map) return []
  const p = map.project(position)
  return nearbyVisualEntries([...serviceMarkersMap.values()].filter(other=>!other.el.classList.contains('is-self-represented')&&!other.el.classList.contains('is-focus-hidden')),p,other=>map.project(other.marker.getLngLat()))
}
function nearbyMarkerEntries(id: string) {
  const entry = serviceMarkersMap.get(id)
  return entry ? entriesNearPosition(entry.marker.getLngLat()) : []
}
function positionRequestBubble(root:HTMLElement,coords:[number,number]) {
 const bubble=root.querySelector<HTMLElement>('.loca-request-bubble'),map=mapInstance.value;if(!bubble||!map)return;
 const atPickup=props.connectionMarkers?.some(marker=>marker.markerKind==='pickup'&&distanceM(coords,[marker.longitude,marker.latitude])<5);
 bubble.style.bottom=`calc(100% + ${atPickup?44:16}px)`;
 const point=map.project(coords),width=map.getContainer().clientWidth,height=map.getContainer().clientHeight;
 bubble.hidden=point.x<0||point.x>width||point.y<0||point.y>height;
 const half=bubble.getBoundingClientRect().width/2;
 const center=Math.max(half+16,Math.min(width-half-16,point.x));
 bubble.style.setProperty('--request-bubble-shift',`${center-point.x}px`);
}
function layoutMarkerLabels() {
  const map = mapInstance.value
  if (!map) return
  refreshSelfAppearance()
  for (const entry of serviceMarkersMap.values()) entry.el.style.setProperty('--marker-heading', `${(entry.motion?.bearing || 0) - map.getBearing()}deg`)
  const boxes: {id:string;x:number;y:number;width:number;priority:number}[] = []
  if (userMarkerInstance.value && !props.hideUserMarker) {
    const p = map.project(userMarkerInstance.value.getLngLat())
    if(userMarkerDomElement)positionRequestBubble(userMarkerDomElement,[userMarkerInstance.value.getLngLat().lng,userMarkerInstance.value.getLngLat().lat])
    boxes.push({id:'self',x:p.x,y:p.y+34,width:160,priority:100})
  }
  const entries = [...serviceMarkersMap.values()].filter(e=>!e.el.classList.contains('is-self-represented')&&!e.el.classList.contains('is-focus-hidden')&&!e.el.classList.contains('is-tour-hidden'))
  const spiderOffsetById = new Map<string, { dx: number; dy: number }>()
  if (map.getZoom() >= 14.5) {
    const spiderGroups = clusterByPixelRadius(entries, e => map.project(e.marker.getLngLat()), 34)
    for (const group of spiderGroups) {
      if (group.items.length < 2) {
        spiderOffsetById.set(group.items[0]!.service.id, { dx: 0, dy: 0 })
        continue
      }
      const sorted = [...group.items].sort((a, b) => a.service.id.localeCompare(b.service.id))
      const offsets = computeSpiderOffsets(sorted.length, 38)
      sorted.forEach((item, idx) => {
        spiderOffsetById.set(item.service.id, offsets[idx] || { dx: 0, dy: 0 })
      })
    }
  }
  for (const entry of entries) {
    const prioritized = activeSelectedServiceId.value === entry.service.id || props.navigatingServiceId === entry.service.id
    const p = map.project(entry.marker.getLngLat())
    const offset = spiderOffsetById.get(entry.service.id) || { dx: 0, dy: 0 }
    const inner = entry.el.querySelector<HTMLElement>('.loca-svc-marker-inner')
    if (inner) {
      inner.style.setProperty('--spider-x', `${offset.dx}px`)
      inner.style.setProperty('--spider-y', `${offset.dy}px`)
    }
    boxes.push({id:entry.service.id,x:p.x+offset.dx,y:p.y+offset.dy+(prioritized?-34:32),width:Math.min(160,entry.service.name.length*7+16),priority:prioritized?90:0})
    const badge=entry.el.querySelector<HTMLElement>('.loca-marker-count')
    if(badge) {badge.hidden=true}
  }
  for (const entry of otherUserMarkersMap.values()) {
    positionRequestBubble(entry.el,[entry.marker.getLngLat().lng,entry.marker.getLngLat().lat])
    const p=map.project(entry.marker.getLngLat());const meeting=entry.user.markerKind==='pickup'||entry.user.markerKind==='destination'
    boxes.push({id:'peer:'+entry.user.id,x:p.x,y:p.y+(meeting?-34:32),width:Math.min(180,entry.user.name.length*7+16),priority:meeting?80:10})
  }
  const visible = visibleLabels(boxes)
  for (const entry of otherUserMarkersMap.values()) entry.el.classList.toggle('is-label-hidden',!visible.has('peer:'+entry.user.id))
  for(const entry of entries) {
    const prioritized = activeSelectedServiceId.value === entry.service.id || props.navigatingServiceId === entry.service.id
    entry.el.classList.toggle('is-label-hidden', (map.getZoom()<14 && !prioritized) || !visible.has(entry.service.id))
  }
}
const markerMotionTimer = setInterval(() => {
  refreshSelfAppearance()
  for (const entry of serviceMarkersMap.values()) {
    const state = motionLabel(entry.motion)
    entry.el.classList.toggle('is-moving', state === 'Đang di chuyển')
    entry.el.title = `${entry.service.name} · ${serviceStatus(entry.service).label} · ${entry.service.isLiveLocation || entry.service.locationType === 'mobile' ? state : 'Địa điểm cố định'}`
    entry.el.setAttribute('aria-label', entry.el.title)
  }
  scheduleMarkerLayout()
}, 1000)


function truncateString(str: string, maxLen = 14): string {
  if (!str) return ''
  return str.length > maxLen ? str.slice(0, maxLen - 1) + '…' : str
}

function formatDistanceLabel(meters?: number): string {
  if (meters === undefined || meters === null) return ''
  if (meters < 1000) return `Cách ${Math.round(meters)}m`
  return `Cách ${(meters / 1000).toFixed(1)}km`
}

const OFFLINE_MARKER_COLOR = '#6B7280'

function isServiceOffline(service: NearbyServiceItem): boolean {
  return (
    service.isActive === false ||
    service.online === false ||
    service.operatingStatus?.toUpperCase() === 'OFFLINE'
  )
}

function servicePinColor(service: NearbyServiceItem): string {
  return isServiceOffline(service)
    ? OFFLINE_MARKER_COLOR
    : getCategoryConfig(service.categorySlug).color
}

/** Shared LOCA fixed-location teardrop pin SVG so fixed places, tour stops, pickups, and destinations share one consistent visual language. */
function renderLocaTeardropPinSvg(
  pinColor: string,
  innerSvgOrText: string,
  isSelected = false,
): string {
  return `<svg width="34" height="44" viewBox="0 0 34 44" fill="none" class="loca-svc-pin-svg"><path d="M17 42.5S2.5 26.5 2.5 15.5a14.5 14.5 0 1 1 29 0c0 11-14.5 27-14.5 27Z" fill="${pinColor}" stroke="var(--marker-outline)" stroke-width="${isSelected ? 3 : 2.4}"/>${innerSvgOrText}</svg>`
}

/** Dịch vụ cố định dùng pin; dịch vụ live/mobile dùng đĩa và hướng riêng. */
function renderServicePinSvg(service: NearbyServiceItem, isSelected: boolean): string {
  const category = getCategoryConfig(service.categorySlug)
  const pinColor = servicePinColor(service)
  const icon = serviceMarkerIconPath(service) ?? category.svgInnerPath
  if (service.isLiveLocation || service.locationType === 'mobile') return `<span class="loca-mobile-disc" style="--marker-color:${pinColor}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icon}</svg></span>`
  return renderLocaTeardropPinSvg(
    pinColor,
    `<g transform="translate(8 7)" style="color:var(--marker-on-color)"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icon}</svg></g>`,
    isSelected,
  )
}

/**
 * Render HTML cho The Popup chi tiet dich vu voi day du Avatar, Background Cover, Badges va Thong tin.
 * Toan bo gia tri dong tu server phai qua escapeHtml de ngan XSS luu tru.
 * Khong hien thi rating/reviews gia - chi hien khi co du lieu that tu backend.
 */
const popupRatings = new Map<string, { count: number; average: number }>();
async function refreshPopupRating(service: NearbyServiceItem, popup: any) {
  try {
    const { summary } = await api.get<{ summary: { count: number; average: number } }>(
      `/feedback/services/${service.id}/reviews?limit=1`, { skipAuth: true },
    );
    if (!summary || !Number.isFinite(summary.average) || !Number.isInteger(summary.count)) return;
    if (serviceMarkersMap.get(service.id)?.popup !== popup || !popup.isOpen()) return;
    popupRatings.set(service.id, summary);
    updatePopupHtml(popup, renderServicePopupHtml(serviceMarkersMap.get(service.id)!.service));
  } catch { /* Rating is optional when feedback is unavailable. */ }
}
function renderServicePopupHtml(service: NearbyServiceItem): string {
  const category = getCategoryConfig(service.categorySlug)
  const own = props.activeOwnServices?.some(s=>s.id===service.id)
  const state = serviceStatus(service)
  const rating = popupRatings.get(service.id)
  const ratingHtml = !rating ? '' : rating.count
    ? `<p class="service-preview-rating"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.9-6.2-3.3-6.2 3.3 1.2-6.9-5-4.9 6.9-1Z" fill="#f5b629" stroke="#996000" stroke-linejoin="round"/></svg><span>${rating.average.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} / 5 sao · ${rating.count} đánh giá</span></p>`
    : '<p class="service-preview-rating">Chưa có đánh giá</p>'
  const id = escapeHtml(service.id)
  const distance = !own && service.distanceMeters != null ? ` · ${escapeHtml(formatDistanceLabel(service.distanceMeters))}` : ''
  const stack = nearbyMarkerEntries(service.id).map(entry => entry.service)
  const stackHtml = stack.length>1 ? `<div class="loca-marker-stack"><p>${stack.length} dịch vụ gần nhau</p>${stack.map(other=>`<button type="button" data-action="detail" data-service-id="${escapeHtml(other.id)}">${escapeHtml(other.name)}</button>`).join('')}</div>` : ''
  const outOfRadarHtml = service.outOfRadar
    ? '<span class="service-preview-out-of-radar">Ngoài phạm vi của bạn</span>'
    : ''
  return `<div class="service-preview">${stackHtml}
    <p class="service-preview-category">${escapeHtml(category.shortName)}${distance}</p>
    ${outOfRadarHtml}
    <h4>${escapeHtml(service.name)}</h4>
    <p class="service-preview-status">${own ? 'Dịch vụ của bạn · ' : ''}${escapeHtml(state.label)}</p>
    ${ratingHtml}
    <div class="service-preview-actions">
      <button type="button" data-action="detail" data-service-id="${id}">${own ? 'Quản lý dịch vụ' : 'Chi tiết'}</button>
${own && service.locationType === 'mobile' ? '' : `<button type="button" class="primary" data-action="navigate-loca" data-service-id="${id}">Chỉ đường</button>`}
    </div>
  </div>`
}

/**
 * Tạo thẻ DOM HTML cho Service Marker
 * Đặt nhãn tên ở phía dưới chân ghim chuẩn AuthMapPanel.vue
 * Hỗ trợ Toggle: Click lại marker đang chọn sẽ đóng popover & untarget
 */
function renderServiceLabelPillHtml(service: NearbyServiceItem): string {
  const outTag = service.outOfRadar
    ? '<span class="loca-svc-out-of-radar">Ngoài phạm vi của bạn</span>'
    : ''
  return `<span class="loca-svc-label-text">${escapeHtml(truncateString(service.name, 18))}</span>${outTag}`
}

function createServiceMarkerElement(service: NearbyServiceItem, isSelected: boolean): HTMLElement {
  const catConfig = getCategoryConfig(service.categorySlug)
  const offline = isServiceOffline(service)
  const outOfRadar = Boolean(service.outOfRadar)
  const root = document.createElement('div')
  root.className = 'loca-map-marker-anchor loca-svc-marker-root'
  root.style.setProperty('--marker-color', servicePinColor(service))
  root.setAttribute('data-service-id', service.id)
  accessibleMarker(root, `${service.name} (${catConfig.shortName})${outOfRadar ? ' · Ngoài phạm vi của bạn' : ''}`)
  root.classList.toggle('is-mobile', !!(service.isLiveLocation || service.locationType === 'mobile'))
  root.classList.toggle('is-offline', offline)
  root.classList.toggle('is-out-of-radar', outOfRadar)

  const inner = document.createElement('div')
  inner.className = `loca-svc-marker-inner is-visible ${isSelected ? 'is-target-focus' : ''}`

  inner.innerHTML = `
    <span class="loca-marker-heading" aria-hidden="true"><svg viewBox="0 0 20 16"><path d="M10 1 18 14 10 11 2 14Z" fill="var(--marker-color,var(--color-primary))" stroke="var(--marker-outline)" stroke-width="2" stroke-linejoin="round"/></svg></span><span class="loca-marker-count" hidden></span><span class="loca-serving-badge" hidden aria-hidden="true"></span>
    <div class="loca-svc-pin-wrap ${isSelected ? 'is-target-pin' : ''}">
      ${renderServicePinSvg(service, isSelected)}
    </div>
    <div class="loca-svc-label-pill ${isSelected ? 'is-target-label' : ''}">
      ${renderServiceLabelPillHtml(service)}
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
      emit('select-service', serviceMarkersMap.get(service.id)?.service || service)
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
  animFrameId?: number | null
  targetCoords?: [number,number]
}

const otherUserMarkersMap = new Map<string, OtherUserMarkerEntry>()

function renderOtherUserPinSvg(_user: NearbyUserItem): string {
  if (_user.id.startsWith('delivery-')) {
    const path = _user.markerKind==='provider'
      ? '<path d="M3 6h12v11H3zM15 10h4l3 4v3h-7"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>'
      : _user.markerKind==='destination'
      ? '<path d="M5 21V3m0 1h14l-3 4 3 4H5"/>'
      : '<path d="m3 7 9-5 9 5v10l-9 5-9-5Zm0 0 9 5 9-5M12 12v10"/>'
    return `<span class="loca-mobile-disc delivery-disc"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${path}</svg></span>`
  }
  if (_user.markerKind === 'request') return `<span class="loca-mobile-disc loca-person-disc"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg></span>`
  if (_user.markerKind === 'vehicle' || _user.markerKind === 'provider') return renderServicePinSvg({id:_user.id,name:_user.name,serviceTypeSlug:_user.serviceTypeSlug,categorySlug:_user.categorySlug || 'di-chuyen',isLiveLocation:true} as NearbyServiceItem,false)
  if (_user.markerKind === 'pickup') return `<span class="loca-fixed-pin-wrap">${renderLocaTeardropPinSvg('#0F6E56', '<circle cx="17" cy="15.5" r="4.5" fill="var(--marker-on-color)" />', true)}</span>`
  if (_user.markerKind === 'destination') return `<span class="loca-fixed-pin-wrap">${renderLocaTeardropPinSvg('#B44D40', '<g transform="translate(9 8)" style="color:var(--marker-on-color)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4m0 1h13l-3 4 3 4H5"/></svg></g>', true)}</span>`
  return `<span class="loca-mobile-disc loca-person-disc"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg></span>`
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
  const roleLabel = escapeHtml(user.activityLabel || 'Tài xế trực tuyến')
  let distStr = ''
  if (userLocation.value) {
    const dKm = calcDistKm(userLocation.value, [user.longitude, user.latitude])
    distStr = dKm < 1 ? `Cách ${Math.round(dKm * 1000)}m` : `Cách ${dKm.toFixed(1)}km`
  }

  return `
    <div class="loca-other-user-popup-card">
      <div class="loca-other-user-popup-header">
        <div class="loca-other-user-avatar-wrap">
          ${user.avatarUrl ? `<img src="${escapeHtml(user.avatarUrl)}" class="loca-other-user-avatar" alt="${escapeHtml(user.name)}" />` : `
          <div class="loca-other-user-avatar-placeholder">${escapeHtml(user.name.charAt(0).toUpperCase())}</div>`}
          <span class="loca-other-user-status-dot"></span>
        </div>
        <div class="loca-other-user-info">
          <h4 class="loca-other-user-name">${escapeHtml(user.name)}</h4>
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
  root.classList.add('is-mobile')
  root.classList.toggle('is-meeting-point',user.markerKind==='pickup'||user.markerKind==='destination')
  root.classList.toggle('is-completed-pickup', user.completedPickup === true)
  root.setAttribute('data-user-id', user.id)
  if(user.id.startsWith('delivery-')){root.classList.add('is-delivery-marker');root.style.setProperty('--delivery-marker-color',deliveryMarkerColor(user.markerKind))}
  accessibleMarker(root, `${user.name} (${user.activityLabel || 'Vị trí được chia sẻ'})`)

  const inner = document.createElement('div')
  inner.className = 'loca-svc-marker-inner is-visible'

  inner.innerHTML = `
    <div class="loca-svc-ground-shadow"></div>
    <div class="loca-svc-pin-wrap">
      ${renderOtherUserPinSvg(user)}
    </div>
    ${user.markerKind==='request' ? '' : `<div class="loca-svc-label-pill">
      <span class="loca-svc-label-text">${escapeHtml(truncateString(user.name, 14))}</span>
    </div>`}
  `

  root.appendChild(inner)
  if(user.markerKind==='request'){
    const bubble=document.createElement('div');bubble.className='loca-request-bubble';bubble.innerHTML=requestBubbleHtml(user.requestType || user.name,user.activityLabel || '');root.appendChild(bubble)
  }
  root.addEventListener('click', (ev) => {
    ev.stopPropagation()
    emit('select-user', otherUserMarkersMap.get(user.id)?.user || user)
  })

  return root
}

function updateOtherUserMarkers() {
  const map = mapInstance.value
  if (!map) return

  // BẢO MẬT & QUYỀN RIÊNG TƯ:
  // Ordinary customer locations stay private. Consented public request points come only from the server-filtered request projection.
  const eligibleUsers = (props.otherUsers || []).filter(
    (u) => u.role === 'driver' && u.status === 'online'
  ).concat((props.connectionMarkers || []).filter(p=>p.draggable||p.id.startsWith('request-detail-')||p.id.startsWith('pickup-')||!((p.markerKind==='pickup'||(p.markerKind==='request'&&p.requestOwner))&&!props.hideUserMarker&&!props.userPositionNote&&userLocation.value&&distanceM(userLocation.value,[p.longitude,p.latitude])<5)))

  const currentIds = new Set(eligibleUsers.map((u) => u.id))

  for (const [id, entry] of otherUserMarkersMap.entries()) {
    if (!currentIds.has(id)) {
      if (entry.animFrameId) cancelAnimationFrame(entry.animFrameId)
      entry.marker.remove()
      otherUserMarkersMap.delete(id)
    }
  }

  for (const user of eligibleUsers) {
    if (typeof user.latitude !== 'number' || typeof user.longitude !== 'number') continue
    const coords: [number, number] = [user.longitude, user.latitude]

    if (otherUserMarkersMap.has(user.id)) {
      const entry = otherUserMarkersMap.get(user.id)!
      if (entry.user.markerKind !== user.markerKind || entry.user.serviceTypeSlug !== user.serviceTypeSlug) {
        const glyph=entry.el.querySelector('.loca-svc-pin-wrap');if(glyph)glyph.innerHTML=renderOtherUserPinSvg(user)
      }
      entry.user = user
      if(user.id.startsWith('delivery-'))entry.el.style.setProperty('--delivery-marker-color',deliveryMarkerColor(user.markerKind))
      const bubble=entry.el.querySelector<HTMLElement>('.loca-request-bubble');
      if(bubble){const html=requestBubbleHtml(user.requestType || user.name,user.activityLabel || '');if(bubble.innerHTML!==html)bubble.innerHTML=html;}
      const label = entry.marker.getElement()?.querySelector('.loca-svc-label-text')
      if (label) label.textContent = user.name
      entry.marker.getElement().title = `${user.name} (${user.activityLabel || ''})`
      entry.el.setAttribute('aria-label',entry.el.title)
      entry.el.classList.toggle('is-meeting-point',user.markerKind==='pickup'||user.markerKind==='destination')
      entry.el.classList.toggle('is-completed-pickup', user.completedPickup === true)
      entry.marker.setDraggable?.(user.draggable===true)
      if (user.markerKind === 'vehicle') smoothGlideMarker(entry,coords)
      else entry.marker.setLngLat(coords)
      updatePopupHtml(entry.popup,renderOtherUserPopupHtml(user))
    } else {
      const el = createOtherUserMarkerElement(user)
      const marker = new goongjs.Marker({
        element: el,
        anchor: 'center',
        draggable: user.draggable === true,
      })

      const popup = new goongjs.Popup({
        offset: 30,
        closeButton: false,
        className: 'loca-other-user-popup',
      }).setHTML(renderOtherUserPopupHtml(user))

      marker.on('dragend',()=>{const current=props.connectionMarkers?.find(p=>p.id===user.id);if(!current?.draggable)return;const p=marker.getLngLat();emit('delivery-point-drag',{field:user.id==='delivery-pickup'?'pickup':'dropoff',point:{lat:p.lat,lng:p.lng}})})
      if(user.markerKind!=='request')marker.setPopup(popup)
      marker.setLngLat(coords).addTo(map)
      otherUserMarkersMap.set(user.id, { marker, popup, el, user })
    }
  }
  scheduleMarkerLayout()
}

/**
 * Cập nhật danh sách ghim dịch vụ trên bản đồ dựa theo props.services
 */
/**
 * Trượt mượt mà tọa độ của Marker dịch vụ di động bằng JavaScript lerp (requestAnimationFrame)
 * Chạy trực tiếp qua marker.setLngLat native của GoongJS, đảm bảo xe lướt mượt mà dọc đường phố
 * và hoàn toàn KHÔNG bị trôi lệch, giật lắc khi người dùng zoom hoặc pan bản đồ.
 */

function updateServiceMarkers() {
  const map = mapInstance.value
  if (!map) return

  const currentIds = new Set((props.services || []).map((s) => s.id))
  if(activeSelectedServiceId.value&&serviceMarkersMap.has(activeSelectedServiceId.value)&&!currentIds.has(activeSelectedServiceId.value)){clearSelectedService(false);emit('unselect-service')}
  let entranceIndex=0
  const ownIds = new Set(representedServices().map(s => s.id))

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

    const existing = serviceMarkersMap.get(service.id)
    const mobile = !!(service.isLiveLocation || service.locationType === 'mobile')
    if (existing && existing.el.classList.contains('is-mobile') !== mobile) {
      if (existing.animFrameId) cancelAnimationFrame(existing.animFrameId)
      rebuildingServiceMarker = true
      existing.marker.remove()
      serviceMarkersMap.delete(service.id)
      rebuildingServiceMarker = false
    }
    if (serviceMarkersMap.has(service.id)) {
      const entry = serviceMarkersMap.get(service.id)!
      entry.service = service
      const wasOffline = entry.el.classList.contains('is-offline')
      const offline = isServiceOffline(service)
      const wasOutOfRadar = entry.el.classList.contains('is-out-of-radar')
      const outOfRadar = Boolean(service.outOfRadar)
      entry.el.classList.toggle('is-offline', offline)
      entry.el.classList.toggle('is-out-of-radar', outOfRadar)
      entry.el.style.setProperty('--marker-color', servicePinColor(service))
      if (wasOffline !== offline) {
        const pinWrap = entry.el.querySelector('.loca-svc-pin-wrap')
        if (pinWrap) pinWrap.innerHTML = renderServicePinSvg(service, isSelected)
      }
      if (wasOutOfRadar !== outOfRadar) {
        const pill = entry.el.querySelector('.loca-svc-label-pill')
        if (pill) pill.innerHTML = renderServiceLabelPillHtml(service)
      }
      const changed = entry.motion && (entry.motion.point[0] !== coords[0] || entry.motion.point[1] !== coords[1])
      if (changed || service.locationSampleAt && service.locationSampleAt !== entry.sampleAt) {
        entry.motion = sampleMotion(entry.motion, coords, service.locationSampleAt || Date.now(), service.bearing, service.speedKmH)
        entry.sampleAt = service.locationSampleAt
      }
      if (ownIds.has(service.id)) {
        if (entry.animFrameId) cancelAnimationFrame(entry.animFrameId)
        entry.animFrameId = null
        entry.targetCoords = coords
        entry.marker.setLngLat(coords)
      } else if (service.isLiveLocation || service.locationType === 'mobile') {
        smoothGlideMarker(entry, coords, 2300)
      } else {
        entry.marker.setLngLat(coords)
      }
      updatePopupHtml(entry.popup,renderServicePopupHtml(service))
    } else {
      const el = createServiceMarkerElement(service, isSelected)
      const entering=el.querySelector<HTMLElement>('.loca-svc-marker-inner');if(entering){entering.classList.add('is-entering');entering.style.setProperty('--marker-enter-delay',`${Math.min(entranceIndex++,12)*45}ms`)}
      const marker = new goongjs.Marker({
        element: el,
        anchor: service.isLiveLocation || service.locationType === 'mobile' ? 'center' : 'bottom',
        draggable: false,
      })

      const popup = new goongjs.Popup({
        offset: service.isLiveLocation || service.locationType === 'mobile' ? 30 : 48,
        closeButton: true,
        className: 'loca-service-popup',
        maxWidth: '304px',
      }).setHTML(renderServicePopupHtml(service))

      // Lắng nghe đóng popup bằng nút 'X' để untarget và zoom out về góc nhìn cũ
      popup.on('close', () => {
        popupRatings.delete(service.id);
        const timer=popupCloseTimers.get(popup);if(timer){clearTimeout(timer);popupCloseTimers.delete(popup);return}
        if (activeSelectedServiceId.value === service.id && !rebuildingServiceMarker) {
          clearSelectedService(true)
          emit('unselect-service')
        }
      })

      popup.on('open', () => {
        const current = serviceMarkersMap.get(service.id)?.service || service;
        popupRatings.delete(current.id);
        updatePopupHtml(popup, renderServicePopupHtml(current));
        void refreshPopupRating(current, popup);
      })
      marker.setPopup(popup)
      marker.setLngLat(coords).addTo(map)

      serviceMarkersMap.set(service.id, {
        marker,
        popup,
        el,
        service,
        targetCoords: coords,
        motion: sampleMotion(undefined, coords, service.locationSampleAt || Date.now(), service.bearing, service.speedKmH),
        sampleAt: service.locationSampleAt,
      })

      if (isSelected) {
        marker.togglePopup()
      }
    }
  }

  for (const [id, entry] of serviceMarkersMap) {
    const state = motionLabel(entry.motion)
    entry.el.classList.toggle('is-self-represented', ownIds.has(id) && id !== props.navigatingServiceId)
    const stateBadge=entry.el.querySelector<HTMLElement>('.loca-serving-badge'),serving=serviceStatus(entry.service);
    if(stateBadge){stateBadge.hidden=!serving.badge;stateBadge.innerHTML=serving.badge?`<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="12" cy="12" r="9"/>${serving.badge==='pause'?'<path d="M9 8v8M15 8v8"/>':'<path d="M12 7v5l3 2"/>'}</svg>`:'';}

    entry.el.classList.toggle('is-moving', state === 'Đang di chuyển')
    entry.el.style.setProperty('--marker-heading', `${(entry.motion?.bearing || 0) - (mapInstance.value?.getBearing() || 0)}deg`)
    entry.el.title = `${entry.service.name} · ${serviceStatus(entry.service).label} · ${entry.service.isLiveLocation || entry.service.locationType === 'mobile' ? state : 'Địa điểm cố định'}`
    entry.el.setAttribute('aria-label', entry.el.title)
  }
  syncServiceFocus()
  refreshSelfAppearance()
  scheduleMarkerLayout()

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
    const pinWrap = entry.el.querySelector('.loca-svc-pin-wrap')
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
  syncServiceFocus()
  scheduleMarkerLayout()

  serviceMarkersMap.forEach((entry, id) => {
    const isThisSelected = id === serviceId
    const inner = entry.el.querySelector<HTMLElement>('.loca-svc-marker-inner')
    const pinWrap = entry.el.querySelector<HTMLElement>('.loca-svc-pin-wrap')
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
      cancelPopupClose(popup)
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
function focusDetailLocation(coords:[number,number],rememberViewport=true) {
  const map=mapInstance.value;
  if(!map || !coords.every(Number.isFinite))return;
  if(rememberViewport && !previousViewport){const center=map.getCenter();previousViewport={center:[center.lng,center.lat],zoom:map.getZoom()};}
  map.resize();
  const page=map.getContainer()?.closest('.map-page');
  const panel=Array.from<Element>(page?.querySelectorAll('.request-hub,.service-detail,.connection-panel,.tour-sidebar') || [])
    .find(element=>element.getClientRects().length>0)?.getBoundingClientRect();
  const toolbar=page?.querySelector('.map-top-stack')?.getBoundingClientRect();
  map.easeTo({center:coords,offset:detailMapOffset(window.innerWidth,window.innerHeight,panel,toolbar?.bottom,rightSidebarLeftEdge()),duration:600});
}

function flyToService(serviceId: string, zoom = 16) {
  const entry = serviceMarkersMap.get(serviceId)
  if (!entry) return
  const coords: [number, number] = [entry.service.longitude, entry.service.latitude]
  const rightLeft = rightSidebarLeftEdge()
  let offset: [number, number] | undefined
  if (rightLeft !== undefined && window.innerWidth >= 768) {
    const page = mapInstance.value?.getContainer()?.closest('.map-page')
    const panel = Array.from<Element>(page?.querySelectorAll('.request-hub,.service-detail,.connection-panel,.map-results,.tourism-panel,.tour-sidebar') || [])
      .find((element) => element.getClientRects().length > 0)?.getBoundingClientRect()
    const toolbar = page?.querySelector('.map-top-stack')?.getBoundingClientRect()
    offset = detailMapOffset(window.innerWidth, window.innerHeight, panel ?? null, toolbar?.bottom, rightLeft)
  }
  flyTo(coords, zoom, offset)
  selectService(serviceId, false)
}

/**
 * Hủy chọn dịch vụ và đóng popup:
 * - Khôi phục độ rõ cho tất cả các marker
 * - Tự động zoom out về lại góc nhìn và độ phóng to cũ êm ái
 */
function clearSelectedService(autoZoomOut = true) {
  const hadSelection=!!activeSelectedServiceId.value
  const map = mapInstance.value
  activeSelectedServiceId.value = null
  clearServingStops()
  const servingSource=map?.getSource(SERVICE_ROUTE_SOURCE) as any
  servingSource?.setData({type:'FeatureCollection',features:[]})
  scheduleMarkerLayout()
  serviceMarkersMap.forEach((entry) => {
    entry.el.classList.remove('is-selected', 'is-target', 'is-dimmed')
    const inner = entry.el.querySelector<HTMLElement>('.loca-svc-marker-inner')
    const pinWrap = entry.el.querySelector<HTMLElement>('.loca-svc-pin-wrap')
    const labelPill = entry.el.querySelector<HTMLElement>('.loca-svc-label-pill')
    if (inner) inner.classList.remove('is-target-focus')
    if (labelPill) labelPill.classList.remove('is-target-label')
    if (pinWrap) {
      pinWrap.innerHTML = renderServicePinSvg(entry.service, false)
    }
    const popup = entry.marker.getPopup()
    if (popup && popup.isOpen()) closeServicePopup(popup)
  })
  syncServiceFocus()

  if (userMarkerDomElement) {
    userMarkerDomElement.classList.remove('is-dimmed-subtle')
  }

  // Phục hồi lại góc nhìn trước đó với chuyển động êm dịu
  if (hadSelection && autoZoomOut && previousViewport && map) {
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
async function handlePopupActionClick(e: MouseEvent) {
  const target = (e.target as HTMLElement)?.closest('[data-action]')
  if (target) {
    const action = target.getAttribute('data-action')
    if (action === 'open-profile') {
      e.stopPropagation()
      userMarkerInstance.value?.getPopup()?.remove()
      emit('open-profile')
      return
    }
    const svcId = target.getAttribute('data-service-id')
    if (svcId) {
      if (action === 'toggle-own-service' && manageableOwnServices().some(s => s.id === svcId)) {
        e.stopPropagation()
        emit('toggle-own-service', svcId)
        return
      }
      const entry = serviceMarkersMap.get(svcId)
      if (!entry && action === 'detail' && manageableOwnServices().some(s=>s.id===svcId)) {
        e.stopPropagation()
        try {const service=await serviceApiService.getServiceById(svcId);if(manageableOwnServices().some(s=>s.id===svcId)&&service.approvalStatus?.toUpperCase()==='APPROVED'){userMarkerInstance.value?.getPopup()?.remove();emit('detail-service',service)}} catch {emit('error','Không tải được dịch vụ của bạn. Vui lòng thử lại.')}
        return
      }
      if (entry) {
        e.stopPropagation()
        if (action === 'navigate-loca') {
          emit('navigate-loca', entry.service)
        } else if (action === 'navigate-external') {
          emit('navigate-external', entry.service)
        } else if (action === 'detail') {
          userMarkerInstance.value?.getPopup()?.remove()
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
  () => [props.otherUsers, props.connectionMarkers],
  () => {
    updateOtherUserMarkers()
    refreshSelfAppearance()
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
        entry.el.classList.remove(
          'is-nav-hidden',
          'is-focus-hidden',
          'is-tour-hidden',
          'is-self-represented',
        )
        entry.el.setAttribute('aria-hidden', 'false')
        entry.el.tabIndex = 0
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

  if (!navigatingId) {
    syncServiceFocus()
    syncTourBaseMarkerVisibility()
  }
  scheduleMarkerLayout()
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
          resetSelfMotion()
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
      hideBasemapPois(map)
      isLoading.value = false
      isMapLoaded.value = true
      currentCenter.value = [map.getCenter().lng, map.getCenter().lat]
      currentZoom.value = map.getZoom()

      initCoverageLayers()
      initRoadConnectorLayers()
      if (activeBookingRoutes.length) drawBookingRoutes(activeBookingRoutes, false)
      else if (activeRouteCoords.length) drawRoute(activeRouteCoords, false)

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
      renderServiceRoute()
      renderTourOverlay(false)
      renderConnectionNavigation()
    })

    map.on('style.load', () => {
      hideBasemapPois(map)
      renderServiceRoute()
      if(props.connectionExclusive)renderConnectionNavigation()
      initCoverageLayers()
      initRoadConnectorLayers()
      initTourRouteLayers(map)
      if ((props.tourStops || []).length > 0 && !props.hideTourOverlay) {
        if (tourRenderedLegs.length > 0) {
          applyTourLegsToMap(tourRenderedLegs)
        } else {
          renderTourOverlay(false)
        }
      }
      if (activeBookingRoutes.length) drawBookingRoutes(activeBookingRoutes, false)
      else if (activeRouteCoords.length) drawRoute(activeRouteCoords, false)
      if (isCoverageVisible.value && userLocation.value) {
        renderCoverageCircle(userLocation.value, coverageRadius.value)
      }
      if (userLocation.value) {
        // Tái tạo lại marker an toàn sau khi style bản đồ thay đổi
        if (userMarkerInstance.value) {
          resetSelfMotion()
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
      if(props.pointPicking){emit('click',{lng:e.lngLat.lng,lat:e.lngLat.lat,originalEvent:e.originalEvent});return}
      if(props.connectionExclusive)return
      if(selectRouteForRequest(e))return
      if(handleTourRouteLineClick(e))return
      clearRouteSelection(true)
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
        scheduleTourVisualLayout()
      }
    })

    map.on('move', () => {
      scheduleMarkerLayout()
      scheduleTourVisualLayout()
      // Giữ cho nhãn cự ly luôn bám sát góc xoay của đường kẻ khi di chuyển/xoay bản đồ
      updateConnectorLabelRotation()
    })

    map.on('zoom', () => {
      scheduleTourVisualLayout()
    })

    map.on('zoomend', () => {
      scheduleTourVisualLayout()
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
        resetSelfMotion()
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
function flyTo(coords: [number, number], targetZoom = 16, offset?: [number, number]) {
  if (!coords || typeof coords[0] !== 'number' || typeof coords[1] !== 'number' || isNaN(coords[0]) || isNaN(coords[1])) {
    console.warn('GoongMap: Tọa độ không hợp lệ khi gọi flyTo:', coords)
    return
  }
  if (mapInstance.value) {
    try {
      mapInstance.value.flyTo({
        center: coords,
        zoom: targetZoom,
        ...(offset ? { offset } : {}),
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
  clearTourOverlay()
  clearServingStops()
  clearRouteLegMarkers()
  clearNavigationDestinationMarker()
  clearRouteSelection(true)
  deliverySummaryMarker?.remove();
  connectionArrow?.remove();connectionPeer?.remove();
  document.removeEventListener('click', handlePopupActionClick)
  if (autoHideTimer) {
    clearTimeout(autoHideTimer)
    autoHideTimer = null
  }
  if (userMarkerInstance.value) {
    resetSelfMotion()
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
  if (ownGlide.animFrameId) cancelAnimationFrame(ownGlide.animFrameId)
  clearInterval(markerMotionTimer)
  if (markerLayoutTimer) clearTimeout(markerLayoutTimer)
  otherUserMarkersMap.forEach((entry) => {
    if (entry.animFrameId) cancelAnimationFrame(entry.animFrameId)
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
    entry.motion = sampleMotion(entry.motion, coords, Date.now(), _bearing, _speedKmH)
    smoothGlideMarker(entry, coords)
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
  focusServingStop,
  focusTourStop,
  clearTourPopup,
  fitTourStops,
  setNavigationDestinationMarker,
  getServiceMarkersCount: () => serviceMarkersMap.size,
  updateLiveServiceMarker,
  clearRouteSelection:()=>clearRouteSelection(true),
  drawRoute,
  drawBookingRoutes,
  fitBookingPoints,
  focusDetailLocation,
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
  <div class="relative w-full h-full min-h-screen overflow-clip select-none bg-(--bg-app) text-(--text-main)">
    <!-- Khung canvas chứa bản đồ Goong -->
    <div ref="mapContainer" :data-map-instance="mapInstanceId" :class="{'booking-waiting-map': hideUserMarker,'discovery-services-hidden': !showServices}" class="absolute inset-0 w-full h-full z-0" />

    <!-- Trạng thái đang tải (Chỉ gồm GIF và chữ 'Đang tải bản đồ', không khối bọc ngoài) -->
    <Transition name="loca-loading-fade">
      <div
        v-if="isLoading"
        class="absolute inset-0 z-50 flex flex-col items-center justify-center bg-(--bg-app)/80 backdrop-blur-md select-none pointer-events-auto"
      >
        <!-- Hỗ trợ slot #loading cho phép tùy biến nếu muốn -->
        <slot name="loading" :is-loading="isLoading">
          <div class="flex flex-col items-center justify-center text-center">
            <div class="map-loading-symbol" aria-hidden="true"><MapPin :size="32" /></div>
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
            <div class="map-loading-symbol map-loading-error" aria-hidden="true"><MapPinned :size="32" /></div>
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
      <div v-if="$slots['right']" class="map-controls-slot absolute top-1/2 -translate-y-1/2 right-4 pointer-events-auto flex flex-col gap-2">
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
/* Map coordinates belong to Goong's root transform. Only inner glyphs may transform. */
.loca-map-marker-anchor { position:absolute;top:0;left:0;display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;pointer-events:auto;width:var(--marker-hit);height:var(--marker-hit);z-index:var(--marker-z-peer); }
.loca-map-marker-anchor:focus-visible { outline:2px solid var(--color-primary);outline-offset:4px;border-radius:var(--radius-sm); }
.loca-user-marker-root { z-index:var(--marker-z-self)!important; }
.loca-user-marker-inner,.loca-svc-marker-inner { position:relative;display:flex;align-items:center;justify-content:center;width:var(--marker-hit);height:var(--marker-hit); }
.loca-svc-marker-inner { translate:var(--spider-x, 0px) var(--spider-y, 0px); transition:translate 220ms cubic-bezier(0.22,1,0.36,1); }
.loca-self-disc { position:relative;display:grid;place-items:center;width:var(--marker-self);height:var(--marker-self);border-radius:var(--radius-full);background:var(--color-primary);border:3px solid var(--marker-outline);box-shadow:0 0 0 2px var(--color-primary),var(--shadow-card); }
.loca-self-dot { width:12px;height:12px;border:3px solid var(--marker-on-color);border-radius:var(--radius-full); }
.loca-user-badge,.loca-svc-label-pill { position:absolute;top:calc(100% + var(--marker-gap));left:50%;transform:translateX(-50%);max-width:200px;overflow:hidden;text-overflow:ellipsis;padding:4px 8px;border-radius:var(--radius-sm);white-space:nowrap;font-size:var(--marker-label);font-weight:600;background:var(--bg-surface);color:var(--text-main);box-shadow:var(--shadow-card);pointer-events:none; }
.loca-own-service-count{position:absolute;right:-6px;top:-7px;min-width:20px;height:20px;padding:0 4px;display:flex;align-items:center;justify-content:center;border:2px solid var(--bg-surface);border-radius:50%;background:var(--color-primary);color:var(--marker-on-color);font-size:11px;font-weight:700;line-height:1;pointer-events:none}.loca-own-service-count[hidden]{display:none}
.loca-user-badge { color:var(--marker-on-color);background:var(--color-primary);font-weight:700; }
.loca-mobile-disc { display:grid;place-items:center;width:var(--marker-disc);height:var(--marker-disc);border-radius:var(--radius-full);background:var(--marker-color,var(--bg-surface));color:var(--marker-on-color);border:2px solid var(--marker-outline);box-shadow:var(--shadow-card); }
.loca-mobile-disc svg { width:var(--marker-icon);height:var(--marker-icon); }
.loca-person-disc { background:var(--bg-surface);color:var(--text-main); }
.loca-svc-pin-wrap { position:relative;display:block; }
.loca-svc-pin-svg { display:block; }
.loca-marker-heading { display:none;position:absolute;inset:0;transform:rotate(var(--marker-heading,0deg));pointer-events:none; }
.is-moving .loca-marker-heading { display:block; }
.loca-marker-heading svg { position:absolute;left:50%;top:calc(-1 * var(--marker-pointer-outset));transform:translateX(-50%);width:var(--marker-pointer-width);height:var(--marker-pointer-height);overflow:visible; }
.is-moving .loca-self-dot { width:14px;height:14px;border:0;border-radius:0;background:var(--marker-on-color);clip-path:polygon(50% 0,100% 100%,50% 75%,0 100%);transform:rotate(var(--marker-heading,0deg)); }
.loca-svc-marker-root:not(.is-mobile) .loca-marker-heading { display:none; }
.loca-svc-marker-root.is-target { z-index:var(--marker-z-selected)!important; }
.loca-other-user-marker-root.is-meeting-point .loca-svc-label-pill,.loca-svc-marker-root.is-target .loca-svc-label-pill { top:auto;bottom:calc(100% + var(--marker-gap)); }
.loca-svc-marker-root.is-target .loca-mobile-disc { box-shadow:0 0 0 2px var(--text-main),var(--shadow-card); }
.loca-svc-marker-root.is-offline .loca-svc-label-pill { color:var(--text-muted);border:1px solid var(--border-subtle); }
.loca-svc-marker-root.is-offline .loca-svc-pin-svg { opacity:.92; }
.loca-svc-marker-root.is-out-of-radar .loca-svc-label-pill { display:flex;flex-direction:column;align-items:center;gap:2px;white-space:nowrap;border:1px solid #f59e0b; }
.loca-svc-out-of-radar { display:inline-block;font-size:10px;line-height:1.25;font-weight:700;color:#b45309;background:#fffbeb;padding:1px 6px;border-radius:999px; }
.dark .loca-svc-out-of-radar { color:#fde68a;background:#451a03; }
.service-preview-out-of-radar { display:inline-block;margin:2px 0 4px;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;color:#b45309;background:#fffbeb;border:1px solid #fcd34d; }
.dark .service-preview-out-of-radar { color:#fde68a;background:#451a03;border-color:#92400e; }
.is-label-hidden .loca-svc-label-pill { visibility:hidden; }
.loca-serving-badge{position:absolute;left:-5px;top:-7px;width:19px;height:19px;display:flex;align-items:center;justify-content:center;border:2px solid var(--bg-surface);border-radius:50%;background:var(--bg-surface);color:var(--text-main);pointer-events:none}.loca-serving-badge[hidden]{display:none}
.is-self-represented { display:none!important; }
.loca-marker-count { position:absolute;right:-4px;top:-4px;z-index:2;min-width:20px;height:20px;padding:0 4px;border-radius:var(--radius-full);background:var(--bg-surface);color:var(--text-main);font-size:var(--marker-label);font-weight:700;box-shadow:var(--shadow-card);text-align:center; }
.loca-marker-count[hidden] { display:none; }
.loca-marker-stack { display:grid;gap:4px;margin-bottom:8px; }
.loca-marker-stack button,.loca-self-popup button { text-align:left;padding:8px;border-radius:var(--radius-sm);background:var(--bg-surface-subtle);color:var(--text-main);font-weight:600;cursor:pointer; }
@media (prefers-reduced-motion:reduce) { .loca-map-marker-anchor * { animation:none!important;transition:none!important; } }

.loca-service-popup .mapboxgl-popup-content,
.loca-service-popup .goongjs-popup-content{padding:0;background:var(--bg-surface);border-radius:var(--radius-md);box-shadow:var(--shadow-card);overflow:hidden}
.loca-service-popup .mapboxgl-popup-close-button,
.loca-service-popup .goongjs-popup-close-button{top:8px;right:8px;width:32px;height:32px;font-size:18px;color:var(--text-muted);background:var(--bg-surface);border-radius:var(--radius-sm);cursor:pointer}
.loca-service-popup .mapboxgl-popup-close-button:hover,
.loca-service-popup .goongjs-popup-close-button:hover{background:var(--bg-surface-subtle)}
.loca-service-popup .mapboxgl-popup-tip,
.loca-service-popup .goongjs-popup-tip{border-top-color:var(--bg-surface)}
.service-preview{width:256px;max-width:calc(100vw - 48px);padding:16px;color:var(--text-main);font-family:inherit}
.service-preview-category{padding-right:24px;font-size:12px;color:var(--text-muted)}
.service-preview h4{margin:8px 24px 8px 0;font-size:15px;font-weight:600;line-height:1.4;overflow-wrap:anywhere}
.loca-serving-stop {
  display: grid; place-items: center; box-sizing: border-box;
  width: 29px; height: 26px; padding: 0 4px 6px 0;
  border: 0; cursor: pointer; pointer-events: auto;
  clip-path: polygon(0 0, 100% 0, 79% 36%, 100% 73%, 55% 73%, 55% 100%, 45% 100%, 45% 73%, 0 73%);
  background: #075f55; color: white; font-size: 11px; font-weight: 700;
  transition: transform 140ms ease, filter 140ms ease;
}
.loca-serving-stop:hover,
.loca-serving-stop:focus-visible {
  transform: scale(1.12);
  outline: none;
}
.loca-serving-stop.is-active-stop {
  transform: scale(1.18);
  filter: drop-shadow(0 2px 5px rgba(15, 23, 42, 0.45));
  z-index: 6;
}
/* Any open map popup is the active user target and must always sit above all markers */
.mapboxgl-popup,
.goongjs-popup,
.loca-tour-popup,
.loca-service-popup,
.loca-stop-popup,
.loca-route-action-popup,
.loca-user-popup,
.loca-other-user-popup {
  z-index: 86 !important;
}
.loca-stop-popup {
  z-index: 86 !important;
}
.loca-stop-popup .mapboxgl-popup-content,
.loca-stop-popup .goongjs-popup-content {
  padding: 12px 14px;
  background: var(--bg-surface, #ffffff);
  color: var(--text-main, #0f172a);
  border-radius: var(--radius-md, 12px);
  box-shadow: var(--shadow-card, 0 12px 28px rgba(15, 23, 42, 0.18));
  border: 1px solid var(--border-subtle, #e2e8f0);
  min-width: 225px;
  max-width: 290px;
}
.loca-stop-popup .mapboxgl-popup-close-button,
.loca-stop-popup .goongjs-popup-close-button {
  top: 6px;
  right: 6px;
  width: 28px;
  height: 28px;
  font-size: 17px;
  color: var(--text-muted, #64748b);
  border-radius: 6px;
  cursor: pointer;
}
.loca-stop-popup .mapboxgl-popup-tip,
.loca-stop-popup .goongjs-popup-tip {
  border-top-color: var(--bg-surface, #ffffff) !important;
}
.loca-stop-card {
  display: grid;
  gap: 8px;
  font-family: inherit;
}
.loca-stop-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-right: 22px;
}
.loca-stop-num {
  flex: none;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.loca-stop-heading {
  display: grid;
  gap: 1px;
  min-width: 0;
}
.loca-stop-title {
  font-size: 13.5px;
  font-weight: 700;
  line-height: 1.3;
  color: var(--text-main, #0f172a);
  overflow-wrap: anywhere;
}
.loca-stop-subtitle {
  font-size: 11px;
  color: var(--text-muted, #64748b);
}
.loca-stop-address {
  margin: 0;
  font-size: 12px;
  line-height: 1.4;
  color: var(--text-main, #334155);
  overflow-wrap: anywhere;
}
.loca-stop-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.loca-stop-chip {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--bg-surface-subtle, rgba(15, 118, 110, 0.08));
  color: var(--color-primary, #0f766e);
}
.loca-stop-desc {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  color: var(--text-muted, #475569);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.loca-stop-images {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.loca-stop-thumb {
  width: 82px;
  height: 56px;
  object-fit: cover;
  border-radius: 6px;
  border: 1px solid var(--border-subtle, #e2e8f0);
}
.loca-stop-img-fallback {
  font-size: 11px;
  color: var(--text-muted, #64748b);
}
.loca-stop-actions {
  display: flex;
  justify-content: flex-end;
  padding-top: 2px;
}
.loca-stop-nav-btn {
  width: 100%;
  padding: 7px 12px;
  border: 0;
  border-radius: 8px;
  background: var(--color-primary, #0f766e);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 120ms ease;
}
.loca-stop-nav-btn:hover {
  opacity: 0.92;
}
.service-preview-status{font-size:12px;color:var(--text-muted)}
.service-preview-rating{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--text-muted)}
.service-preview-rating svg{flex-shrink:0}
.service-preview-actions{display:flex;gap:8px;margin-top:16px}
.service-preview-actions button{flex:1;padding:8px;border-radius:var(--radius-sm);background:var(--bg-surface-subtle);font-size:14px;font-weight:600;cursor:pointer}
.service-preview-actions button:hover{background:var(--border-subtle)}
.service-preview-actions .primary{background:var(--color-primary);color:white}
.service-preview-actions .primary:hover{background:var(--color-primary-hover)}
.service-preview-actions button:focus-visible{outline:2px solid var(--color-primary);outline-offset:2px}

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

.loca-user-popup .mapboxgl-popup-content,
.loca-user-popup .goongjs-popup-content {
  border-radius: var(--radius-md);
  background: var(--bg-surface);
  color: var(--text-main);
  box-shadow: var(--shadow-card);
  border: 1px solid var(--border-subtle);
  padding: 8px 12px;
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


<style scoped>
.booking-waiting-map :deep(.loca-user-marker-root) { display: none; }
</style>

<style scoped>
:deep(.connection-navigation-arrow) { color:var(--color-primary-hover); width:48px; height:48px; filter:drop-shadow(0 2px 4px var(--bg-app)); }
:deep(.connection-navigation-peer) { position:relative; display:grid; place-items:center; width:24px; height:24px; }
:deep(.connection-peer-dot) { width:20px; height:20px; border:4px solid var(--bg-surface); background:var(--color-accent); border-radius:var(--radius-full); box-shadow:var(--shadow-card); }
:deep(.connection-peer-label) { position:absolute; top:28px; white-space:nowrap; padding:4px 8px; border-radius:var(--radius-sm); background:var(--bg-surface); color:var(--text-main); font-size:12px; box-shadow:var(--shadow-card); }
</style>

<style>
.loca-self-popup{min-width:240px;max-width:min(320px,calc(100vw - 48px))}
.loca-self-popup .loca-popup-title{color:var(--text-main);font-size:14px}
.loca-self-popup .loca-popup-body{gap:12px;padding-top:4px}
.loca-self-popup .loca-popup-label{font-size:12px}
.loca-self-value{font-size:14px;line-height:1.5;color:var(--text-main);margin-top:4px;overflow-wrap:anywhere}
.loca-self-services{border-top:1px solid var(--border-subtle);padding-top:12px}
</style>

<style>
.loca-svc-marker-root{transition:opacity 160ms ease,visibility 160ms ease}
.loca-svc-marker-root.is-focus-hidden,.loca-svc-marker-root.is-tour-hidden{opacity:0!important;visibility:hidden!important;pointer-events:none!important}
.loca-svc-marker-root.is-target{z-index:var(--marker-z-selected)!important}
.loca-service-popup{transition:opacity 130ms ease;z-index:81}
.loca-service-popup.is-closing{opacity:0;pointer-events:none}
.loca-svc-marker-inner.is-entering{animation:loca-service-arrive 320ms cubic-bezier(0.22,1,0.36,1) var(--marker-enter-delay,0ms) backwards}
@keyframes loca-service-arrive{from{opacity:0;transform:translateY(10px) scale(.82)}to{opacity:1;transform:translateY(0) scale(1)}}
.loca-svc-marker-root.is-target .loca-svc-pin-svg{animation:loca-pin-settle 360ms cubic-bezier(0.22,1,0.36,1)}
@keyframes loca-pin-settle{0%{transform:translateY(-6px) scale(1.06)}60%{transform:translateY(1px) scale(.98)}100%{transform:translateY(0) scale(1)}}
@media(prefers-reduced-motion:reduce){.loca-svc-marker-root,.loca-service-popup{transition:none}.loca-svc-marker-inner.is-entering,.loca-svc-marker-root.is-target .loca-svc-pin-svg{animation:none}}
</style>

<style scoped>
.discovery-services-hidden :deep(.loca-svc-marker-root),.discovery-services-hidden :deep(.loca-service-popup){visibility:hidden!important;pointer-events:none!important}
</style>

<style> .delivery-route-label{white-space:nowrap;padding:9px 12px;border-radius:10px;background:var(--bg-surface,#fff);color:var(--text-main,#173b33);box-shadow:0 2px 12px #0002;font-size:12px;font-weight:650;pointer-events:none} </style>

<style>
.route-request-menu{min-width:205px;padding:4px;background:var(--bg-surface,#fff);color:var(--text-main,#183b34);font:13px/1.5 inherit}.route-request-menu button{display:block;width:100%;text-align:left;padding:11px 12px;cursor:pointer;border-radius:5px}.route-request-menu button:hover,.route-request-menu button:focus-visible{background:var(--bg-surface-subtle,#edf5f1);outline:2px solid var(--color-primary,#0f6e56)}.route-request-menu [role=menu]{border-top:1px solid var(--border-subtle,#d9e5df);margin-top:4px;padding-top:4px}
</style>

<style>
.loca-route-action-popup .mapboxgl-popup-content,.loca-route-action-popup .goongjs-popup-content{padding:8px!important;border-radius:10px!important;background:var(--bg-surface,#fff);box-shadow:0 4px 18px #0002;min-width:0!important}.loca-route-action-popup .mapboxgl-popup-close-button{right:3px;top:3px;width:24px;height:24px;font-size:16px}.route-request-menu{min-width:180px;padding:0;font-family:inherit;font-size:13px}.route-request-menu>button{padding:10px 28px 10px 10px;font-weight:650}.route-request-menu .route-open-gmaps{border-top:1px solid var(--border-subtle,#d9e5df);margin-top:4px;padding:10px;color:var(--map-primary-text,#0f6e56);border-radius:0 0 5px 5px}.route-request-menu [role=menu]{padding-top:4px}.route-request-menu [role=menu] button{padding:9px 10px}.is-delivery-marker .delivery-disc{background:var(--delivery-marker-color);color:white;border:3px solid white;box-shadow:0 2px 6px #0003}.is-delivery-marker .loca-svc-label-pill{border:1px solid var(--delivery-marker-color);color:var(--delivery-marker-color);font-weight:650}.is-delivery-marker .loca-svc-label-pill:after{border-top-color:var(--delivery-marker-color)}
</style>
<style>
.dark .is-delivery-marker .loca-svc-label-pill{color:#f0f7f3;border-color:color-mix(in srgb,var(--delivery-marker-color) 65%,white)}
.is-delivery-marker.is-completed-pickup { opacity: .48; filter: saturate(.35); }
.loca-nav-dest-marker {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  pointer-events: none;
  z-index: 7;
}
.loca-nav-dest-dot {
  width: 18px;
  height: 18px;
  border-radius: 999px;
  background: #0f766e;
  border: 3px solid #ffffff;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.35);
}
.is-nav-dest-flag {
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.35);
}
.loca-nav-dest-pill {
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--bg-surface, #ffffff);
  color: var(--text-main, #0f172a);
  font-size: 11.5px;
  font-weight: 700;
  white-space: nowrap;
  max-width: 190px;
  overflow: hidden;
  text-overflow: ellipsis;
  border: 1px solid rgba(15, 118, 110, 0.35);
  box-shadow: var(--shadow-card, 0 4px 14px rgba(15, 23, 42, 0.18));
}
.loca-route-leg-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  background: var(--bg-surface, #ffffff);
  color: var(--text-main, #0f172a);
  border: 1.5px solid var(--leg-color, #0f766e);
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.18);
  font-size: 11.5px;
  line-height: 1.3;
  white-space: nowrap;
  pointer-events: none;
}
.loca-route-leg-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: var(--leg-color, #0f766e);
  flex: none;
}
.loca-route-leg-name {
  font-weight: 700;
}
.loca-route-leg-metrics {
  font-weight: 600;
  color: var(--leg-color, #0f766e);
}
.dark .loca-nav-dest-pill,
.dark .loca-route-leg-badge {
  background: #0f172a;
  color: #f8fafc;
}
.loca-pickup-point-disc {
  background: #0F6E56;
  color: #ffffff;
  border: 2.5px solid #ffffff;
  box-shadow: var(--shadow-card, 0 4px 12px rgba(15, 23, 42, 0.25));
}
.loca-dest-point-disc {
  background: #B44D40;
  color: #ffffff;
  border: 2.5px solid #ffffff;
  box-shadow: var(--shadow-card, 0 4px 12px rgba(15, 23, 42, 0.25));
}
.loca-tour-marker-root {
  pointer-events: none;
  z-index: 6;
}
.loca-tour-marker-root:has(.is-active-tour-stop),
.loca-tour-marker-root:has(.loca-tour-pin-inner:hover) {
  z-index: 12;
}
.loca-tour-pin-inner {
  position: relative;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  pointer-events: auto;
  transform-origin: center bottom;
  transform: translate(var(--tour-nudge-x, 0px), var(--tour-nudge-y, 0px)) scale(var(--tour-pin-scale, 1));
  transition: transform 0.16s ease;
}
.loca-tour-pin-inner:hover,
.loca-tour-pin-inner.is-active-tour-stop {
  --tour-pin-scale: 1.12;
}
.loca-tour-pin-svg-wrap,
.loca-fixed-pin-wrap,
.loca-nav-dest-pin {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  filter: drop-shadow(0 3px 6px rgba(15, 23, 42, 0.28));
  transition: filter 0.16s ease;
}
.loca-tour-pin-inner.is-active-tour-stop .loca-tour-pin-svg-wrap,
.loca-tour-pin-inner:hover .loca-tour-pin-svg-wrap {
  filter: drop-shadow(0 4px 10px rgba(15, 23, 42, 0.36));
}
.loca-tour-pin-drop {
  position: relative;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 999px;
  background: var(--tour-pin-color, #0F6E56);
  color: #ffffff;
  border: 2.5px solid #ffffff;
  font-size: 13px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  box-shadow: 0 3px 10px rgba(15, 23, 42, 0.34);
  transition: box-shadow 0.16s ease;
}
.loca-tour-pin-inner.is-start-stop .loca-tour-pin-drop {
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.28), 0 3px 10px rgba(15, 23, 42, 0.34);
}
.loca-tour-pin-inner:hover .loca-tour-pin-drop,
.loca-tour-pin-inner.is-active-tour-stop .loca-tour-pin-drop {
  box-shadow: 0 0 0 4px color-mix(in srgb, var(--tour-pin-color, #0F6E56) 30%, transparent), 0 4px 14px rgba(15, 23, 42, 0.36);
}
.loca-tour-pin-kind {
  position: absolute;
  top: -3px;
  right: -3px;
  width: 11px;
  height: 11px;
  border-radius: 999px;
  border: 2px solid #ffffff;
  background: #0F6E56;
}
.loca-tour-pin-inner.is-tourism .loca-tour-pin-kind {
  background: #0F6E56;
}
.loca-tour-pin-inner.is-service .loca-tour-pin-kind {
  background: #10B981;
}
.loca-tour-pin-inner.is-offline .loca-tour-pin-drop,
.loca-tour-pin-inner.is-unavailable .loca-tour-pin-drop {
  background: #64748B;
}
.loca-tour-pin-inner.is-offline .loca-tour-pin-kind,
.loca-tour-pin-inner.is-unavailable .loca-tour-pin-kind {
  background: #94A3B8;
}
.loca-tour-pin-tip {
  width: 0;
  height: 0;
  margin-top: -1px;
  border-left: 6px solid transparent;
  border-right: 6px solid transparent;
  border-top: 7px solid var(--tour-pin-color, #0F6E56);
  filter: drop-shadow(0 2px 2px rgba(15, 23, 42, 0.25));
}
.loca-tour-pin-inner.is-offline .loca-tour-pin-tip,
.loca-tour-pin-inner.is-unavailable .loca-tour-pin-tip {
  border-top-color: #64748B;
}
.loca-tour-pin-label {
  position: absolute;
  top: calc(100% + 4px);
  left: 50%;
  transform: translateX(-50%);
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--bg-surface, #ffffff);
  color: var(--text-main, #0f172a);
  border: 1px solid var(--border-subtle, #cbd5e1);
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.16);
  font-size: 11px;
  font-weight: 650;
  white-space: nowrap;
  max-width: 138px;
  overflow: hidden;
  text-overflow: ellipsis;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.14s ease;
}
.loca-tour-pin-inner.is-label-visible .loca-tour-pin-label {
  opacity: 1;
}
.loca-tour-leg-marker-root {
  pointer-events: none;
  z-index: 4;
}
.loca-tour-leg-marker-root:has(.loca-tour-leg-badge.is-visible) {
  z-index: 7;
}
.loca-tour-leg-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 8px;
  border-radius: 999px;
  background: var(--bg-surface, #ffffff);
  color: var(--text-main, #0f172a);
  border: 1px solid rgba(15, 110, 86, 0.42);
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.16);
  font-size: 11px;
  line-height: 1.2;
  white-space: nowrap;
  cursor: pointer;
  pointer-events: none;
  opacity: 0;
  transform: scale(0.92);
  transition: opacity 0.16s ease, transform 0.16s ease, border-color 0.16s ease;
}
.loca-tour-leg-badge.is-visible {
  opacity: 1;
  pointer-events: auto;
  transform: scale(1);
  border-color: color-mix(in srgb, var(--leg-badge-color, #0F6E56) 45%, transparent);
}
.loca-tour-leg-badge.is-visible.is-dimmed {
  opacity: 0.34;
}
.loca-tour-leg-badge.is-visible.is-highlighted {
  border-color: var(--leg-badge-color, #0F6E56);
  box-shadow: 0 3px 12px rgba(15, 23, 42, 0.22);
}
.loca-tour-leg-badge.is-visible:hover {
  opacity: 1;
  border-color: var(--leg-badge-color, #0F6E56);
  transform: scale(1.04);
}
.loca-tour-leg-badge.is-approach {
  border-color: rgba(37, 99, 235, 0.48);
}
.loca-tour-leg-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: #2563EB;
  flex: none;
}
.loca-tour-leg-tag {
  font-weight: 700;
  color: #0F6E56;
}
.loca-tour-leg-badge.is-approach .loca-tour-leg-tag {
  color: #2563EB;
}
.loca-tour-leg-metrics {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.dark .loca-tour-pin-label,
.dark .loca-tour-leg-badge {
  background: #0f172a;
  color: #f8fafc;
  border-color: rgba(148, 163, 184, 0.35);
}
.loca-tour-leg-popup-kicker {
  display: inline-block;
  width: fit-content;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(15, 110, 86, 0.12);
  color: #0F6E56;
  font-size: 11px;
  font-weight: 700;
}
.loca-tour-leg-popup-kicker.is-approach {
  background: rgba(37, 99, 235, 0.12);
  color: #2563EB;
}
.loca-tour-leg-popup-metrics {
  font-size: 12.5px;
  font-weight: 650;
  color: var(--text-main, #0f172a);
  font-variant-numeric: tabular-nums;
}
.loca-tour-popup :is(.mapboxgl-popup-content, .goongjs-popup-content) {
  padding: 14px 14px 13px !important;
  border-radius: 14px !important;
  background: var(--bg-surface, #ffffff);
  color: var(--text-main, #0f172a);
  border: 1px solid var(--border-subtle, #e2e8f0);
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.2);
}
.loca-tour-popup :is(.mapboxgl-popup-tip, .goongjs-popup-tip) {
  border-top-color: var(--bg-surface, #ffffff);
}
.loca-tour-popup :is(.mapboxgl-popup-close-button, .goongjs-popup-close-button) {
  top: 10px;
  right: 10px;
  width: 26px;
  height: 26px;
  padding: 0;
  display: grid;
  place-items: center;
  border-radius: 7px;
  font-size: 16px;
  line-height: 1;
  color: var(--text-muted, #64748b);
  background: transparent;
  cursor: pointer;
}
.loca-tour-popup :is(.mapboxgl-popup-close-button, .goongjs-popup-close-button):hover {
  background: var(--bg-surface-subtle, #f1f5f9);
  color: var(--text-main, #0f172a);
}
.loca-tour-card {
  display: grid;
  gap: 8px;
  min-width: 236px;
  font-family: inherit;
}
.loca-tour-card-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-right: 28px;
}
.loca-tour-card-num {
  flex: none;
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 999px;
  color: #ffffff;
  font-size: 12px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.loca-tour-card-title-wrap {
  min-width: 0;
  display: grid;
  gap: 2px;
}
.loca-tour-card-title {
  font-size: 13.5px;
  font-weight: 700;
  line-height: 1.3;
  color: var(--text-main, #0f172a);
}
.loca-tour-card-sub {
  font-size: 11.5px;
  line-height: 1.3;
  color: var(--text-muted, #64748b);
}
.loca-tour-card-addr,
.loca-tour-card-note {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  color: var(--text-secondary, #334155);
}
.loca-tour-card-note {
  padding: 7px 9px;
  border-radius: 8px;
  background: var(--bg-surface-subtle, #f1f5f9);
}
.loca-tour-card-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 2px;
}
.loca-tour-btn {
  flex: 1;
  min-height: 34px;
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle, #cbd5e1);
  background: var(--bg-surface-subtle, #f8fafc);
  color: var(--text-main, #0f172a);
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
}
.loca-tour-btn.is-primary {
  background: #0F6E56;
  border-color: #0F6E56;
  color: #ffffff;
}
</style>

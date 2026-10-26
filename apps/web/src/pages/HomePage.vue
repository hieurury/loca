<script setup lang="ts">
import '../ui/styles/map-workspace.css'
import { computed, ref, onMounted, onUnmounted, watch, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import ConnectionNavigation from '../ui/components/ConnectionNavigation.vue'
import { connectionLock } from '../services/connection-lock'
import ServiceConnectionPanel from '../ui/components/ServiceConnectionPanel.vue'
import GoongMap from '../ui/components/GoongMap.vue'
import MapRightControls, { type MapTypeMode } from '../ui/components/MapRightControls.vue'
import MapTopNavbar from '../ui/components/MapTopNavbar.vue'
import CategoryFilterBar from '../ui/components/CategoryFilterBar.vue'
import ServicesResultsDrawer from '../ui/components/ServicesResultsDrawer.vue'
import ServiceDetailBottomPanel from '../ui/components/ServiceDetailBottomPanel.vue'
import NavigationHudBar from '../ui/components/NavigationHudBar.vue'
import ExternalNavWarningModal from '../ui/components/ExternalNavWarningModal.vue'
import { mapService, type MapConfigResponse } from '../services/map.service'
import { serviceApiService, type NearbyServiceItem } from '../services/service.service'
import { trackingSocketService } from '../services/tracking.socket'
import { navigationService, type VehicleType } from '../services/navigation.service'
import { useAuthStore } from '../store/auth'
import { resolveDevelopmentLocation } from '../utils/development-location'
import { useThemeStore } from '../store/theme'
import { defaultGpsStabilizer } from '../utils/gps-filter'
import { simulatedBookingLocation } from '../utils/booking-location'
import { Store } from 'lucide-vue-next'

const router = useRouter()
const themeStore = useThemeStore()
const authStore = useAuthStore()
const activeOwnServices = computed(() => (authStore.user?.services || []).filter(s => s.isActive === true && s.approvalStatus?.toUpperCase() === 'APPROVED').map(s => ({id:s.id,name:s.name})))
const route=useRoute()
const connectionPanel=ref<InstanceType<typeof ServiceConnectionPanel>|null>(null)
const pickingConnectionPoint=ref<'pickup'|'destination'|null>(null)
const privateSession=ref<any>(null)
const connectionScene=ref<any>(null)
const connectionExclusive=computed(()=>!!privateSession.value || !!connectionLock.value)
const waitingMap=ref<any>(null)
let focusedWaitingKey=""
const connectionPanelOpen=ref(false)
const bookingServices=ref<any[]>([])
const detailBooking=computed(()=>bookingServices.value.find(s=>s.id===selectedServiceForDetail.value?.id))
const connectionMapReady=ref(false)
const draftConnectionMarkers=ref<any[]>([])
let focusedDraftKey='',draftFocusGeneration=0
async function handleDraftPoints(points:any[]){
 draftConnectionMarkers.value=points
 const pickup=points.length===1 && points[0]?.markerKind==='pickup' ? points[0] : null
 if(!pickup){focusedDraftKey='';draftFocusGeneration++;return}
 const key=`${pickup.longitude},${pickup.latitude}`
 if(key===focusedDraftKey)return
 focusedDraftKey=key;const generation=++draftFocusGeneration
 await nextTick()
 if(generation===draftFocusGeneration && connectionPanelOpen.value && !waitingMap.value && !bookingPreviewRoutes.value.length)mapRef.value?.focusDetailLocation([pickup.longitude,pickup.latitude],false)
}
const publicRequestMarkers=ref<any[]>([])
const waitingMarkers=computed(()=>{
 const session=waitingMap.value
 if(!session)return []
 const markers=[{id:'waiting-customer',name:'Bạn',activityLabel:'Vị trí của bạn',latitude:session.customer.lat,longitude:session.customer.lng,role:'customer'}]
 const service=session.service
 if(Number.isFinite(service?.latitude)&&Number.isFinite(service?.longitude))markers.push({id:'waiting-service',name:'Phương tiện',activityLabel:service.name,latitude:service.latitude,longitude:service.longitude,role:'provider'})
 return markers
})
function refitWaitingMap(){
 focusedWaitingKey="";
 if(waitingMap.value)focusWaitingMap();
 else if(bookingPreviewRoutes.value.length)mapRef.value?.drawBookingRoutes(bookingPreviewRoutes.value,true);
 else if(isDetailBottomPanelOpen.value && selectedServiceForDetail.value)mapRef.value?.focusDetailLocation([selectedServiceForDetail.value.longitude,selectedServiceForDetail.value.latitude]);
 else if(connectionPanelOpen.value && draftConnectionMarkers.value.length===1){const pickup=draftConnectionMarkers.value[0];mapRef.value?.focusDetailLocation([pickup.longitude,pickup.latitude],false);}
}
function focusWaitingMap(){
 if(!connectionMapReady.value||!waitingMap.value)return
 const key=JSON.stringify([waitingMap.value.request.id,waitingMarkers.value.map(m=>[m.latitude,m.longitude])])
 if(key===focusedWaitingKey)return
 focusedWaitingKey=key
 mapRef.value?.hideCoverageCircle()
 mapRef.value?.fitBookingPoints(waitingMarkers.value.map(m=>[m.longitude,m.latitude] as [number,number]))
 if(bookingPreviewRoutes.value.length)mapRef.value?.drawBookingRoutes(bookingPreviewRoutes.value,false)
}
watch(waitingMarkers,()=>{if(!waitingMap.value){focusedWaitingKey="";return} focusWaitingMap()})
const privateMarkers=computed(()=>{
 if(connectionExclusive.value)return []
 if(waitingMap.value)return waitingMarkers.value

 if(!privateSession.value)return [...draftConnectionMarkers.value,...publicRequestMarkers.value]
 const {request,positions,actorId}=privateSession.value
 return [{id:'pickup-'+request.id,name:'Điểm hẹn',activityLabel:'Điểm đón đã chọn',latitude:request.pickup.lat,longitude:request.pickup.lng,role:'customer'},...Object.entries(positions).map(([id,p]:any)=>({id,name:id===actorId?'Bạn trong phiên':'Bên đã kết nối',activityLabel:'Vị trí riêng trong kết nối',latitude:p.point.lat,longitude:p.point.lng,role:'provider'}))]
})
const bookingPreviewRoutes=ref<any[]>([])
let previewViewportKey = ''
watch(connectionPanelOpen, open => { if (!open) previewViewportKey = '';else {isDetailBottomPanelOpen.value=false;isDrawerOpen.value=false;mapRef.value?.clearSelectedService(false);} })
function previewConnectionRoutes(routes:any[]) {
 bookingPreviewRoutes.value=routes
 if(routes.length){
   const key=JSON.stringify(routes.map(r=>[r.role,r.coordinates?.at(-1)]))
   mapRef.value?.drawBookingRoutes(routes,key!==previewViewportKey)
   previewViewportKey=key
 }
 else if(!privateSession.value && !navigationSession.value.isActive)mapRef.value?.clearRoute()
}
function connectionRoute(coordinates:any){if(privateSession.value)return;if(coordinates)mapRef.value?.drawRoute(coordinates,true);else if(!navigationSession.value.isActive)mapRef.value?.clearRoute()}
function startBooking(service:NearbyServiceItem){if(connectionExclusive.value)return;handleCloseDetailBottomPanel();handleStopNavigation();connectionPanel.value?.start(service)}
function focusPrivateConnection(){ /* The navigation scene controls camera after ACCEPTED. */ }
watch(()=>privateSession.value?.request.id,id=>{
 if(!id){connectionScene.value=null;return}
 handleStopNavigation()
 isExternalModalOpen.value=false
 isDrawerOpen.value=false
 isDetailBottomPanelOpen.value=false
 pickingConnectionPoint.value=null
 focusPrivateConnection()
})
function pickConnectionPoint(point:{lat:number;lng:number}){if(pickingConnectionPoint.value)connectionPanel.value?.pickPoint({lat:point.lat,lng:point.lng})}
watch(()=>route.query.connections,()=>{if(route.query.connections)connectionPanel.value?.openActivity()})

const mapConfig = ref<MapConfigResponse | null>(null)
const mapRef = ref<InstanceType<typeof GoongMap> | null>(null)
const currentZoom = ref<number>(12)
const isLocating = ref<boolean>(false)
const isAtUserLocation = ref<boolean>(false)
const currentRadius = ref<number | null>(3.0)
const currentMapType = ref<MapTypeMode>('street')

// Khu vực khám phá mặc định; không phải vị trí GPS của người dùng.
const FIXED_USER_COORDS: [number, number] = [105.768795, 10.030595]
const userCoords = ref<[number, number] | null>(null)
const currentUserPoint = computed(() => userCoords.value ? { lng: userCoords.value[0], lat: userCoords.value[1] } : null)
const userAccuracy = ref<number | null>(null)
const gpsQualityLabel = ref<string>(simulatedBookingLocation?.label || 'Chưa bật định vị')
let watchPositionId: number | null = null

// Dịch vụ, Tìm kiếm và Bộ lọc
let liveServicesTimer: ReturnType<typeof setInterval> | null = null
const activeCategory = ref<string>('all')
const nearbyServices = ref<NearbyServiceItem[]>([])
const isLoadingServices = ref<boolean>(false)
const selectedServiceId = ref<string | null>(null)
const selectedServiceForDetail = ref<NearbyServiceItem | null>(null)
const isDetailBottomPanelOpen = ref<boolean>(false)
const isDrawerOpen = ref<boolean>(false)
const searchKeyword = ref<string>('')

// Trạng thái Điều hướng Navigation
const navigationSession = navigationService.session
const isExternalModalOpen = ref<boolean>(false)
const pendingExternalService = ref<NearbyServiceItem | null>(null)


/**
 * Tính khoảng cách (km) giữa 2 tọa độ địa lý (Haversine Formula)
 */
function calculateDistanceKm(c1: [number, number], c2: [number, number]): number {
  const R = 6371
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

/**
 * Tính toán URL style bản đồ Goong theo loại và theme hiện tại
 */
function computeStyleUrl(key: string, type: MapTypeMode, isDark: boolean): string {
  if (type === 'satellite') {
    return `https://tiles.goong.io/assets/goong_satellite.json?api_key=${key}`
  }
  const assetName = isDark ? 'goong_map_dark' : 'goong_map_web'
  return `https://tiles.goong.io/assets/${assetName}.json?api_key=${key}`
}

/** GPS chỉ được yêu cầu sau hành động định vị rõ ràng của người dùng. */
function startGeolocationTracking(flyOnFirstFix = true) {
  if (!navigator.geolocation) return
  isLocating.value = true
  navigator.geolocation.getCurrentPosition(position => {
    const coords: [number, number] = [position.coords.longitude, position.coords.latitude]
    userCoords.value = coords
    userAccuracy.value = position.coords.accuracy
    gpsQualityLabel.value = 'GPS của bạn'
    isLocating.value = false
    isAtUserLocation.value = true
    mapRef.value?.setUserLocation(coords, flyOnFirstFix && !privateSession.value, position.coords.accuracy, true, gpsQualityLabel.value)
    if(currentRadius.value!==null)mapRef.value?.showCoverageCircle(coords,currentRadius.value,position.coords.accuracy)
    fetchNearbyServices()
  }, () => {
    isLocating.value = false
    isAtUserLocation.value = false
    gpsQualityLabel.value = 'Chưa lấy được GPS; bạn vẫn có thể chọn điểm trên bản đồ'
  }, {enableHighAccuracy:true,timeout:15000,maximumAge:5000})
}

let developmentLocationGeneration = 0
watch(() => JSON.stringify([authStore.user?.id, authStore.user?.services?.map(s => [s.id, s.approvalStatus, s.isActive])]), async () => {
  if (!simulatedBookingLocation) return
  const generation = ++developmentLocationGeneration
  userCoords.value = null
  mapRef.value?.clearUserLocation()
  try {
    const point = await resolveDevelopmentLocation(authStore.user, serviceApiService.getServiceById)
    if (generation !== developmentLocationGeneration) return
    if (!point) { gpsQualityLabel.value = 'Chưa chọn được vị trí provider mô phỏng'; return }
    userCoords.value = [point.lng, point.lat]
    gpsQualityLabel.value = point.label
    userAccuracy.value = null
    mapRef.value?.setUserLocation(userCoords.value, !connectionExclusive.value, undefined, false, point.label)
    fetchNearbyServices(true)
  } catch {
    if (generation === developmentLocationGeneration) gpsQualityLabel.value = 'Chưa tải được vị trí provider mô phỏng'
  }
}, { immediate: true })

let unbindMove: (() => void) | null = null
let unbindStatus: (() => void) | null = null
let stopWatchSocket: (() => void) | null = null

onMounted(async () => {
  window.addEventListener("resize", refitWaitingMap)
  if(route.query.connections)connectionPanel.value?.openActivity()
  try {
    const rawConfig = await mapService.getMap()
    const initialStyleUrl = computeStyleUrl(
      rawConfig.mapTilesKey,
      currentMapType.value,
      themeStore.isDark,
    )
    mapConfig.value = {
      ...rawConfig,
      defaultCenter: FIXED_USER_COORDS,
      styleUrl: initialStyleUrl,
    }
  } catch (err) {
    console.error('Failed to load map config in HomePage:', err)
  }

  // Tự động hỏi quyền vị trí GPS từ người dùng khi vừa vào ứng dụng
  // Không tự xin GPS khi tải bản đồ.

  // Tải danh sách dịch vụ mặc định quanh khu vực
  fetchNearbyServices()

  // Kết nối Socket.io Real-time Tracking (Redis Geo backend)
  trackingSocketService.connect()

  // Lắng nghe sự kiện di chuyển thời gian thực từ WebSocket
  unbindMove = trackingSocketService.onServiceMoved(async (evt) => {
    if (evt.isActive === false) {
      nearbyServices.value = nearbyServices.value.filter((s) => s.id !== evt.serviceId)
      if (selectedServiceId.value === evt.serviceId) handleUnselectServiceFromMap()
      return
    }
    if (simulatedBookingLocation && authStore.user?.services?.some(s => s.id === evt.serviceId)) {
      userCoords.value = [evt.lng, evt.lat]
      mapRef.value?.setUserLocation(userCoords.value, false, undefined, false, 'Vị trí dịch vụ của bạn · GPS mô phỏng')
    }
    // 1. Cập nhật chuyển động trượt êm mượt (lerp 60fps) trên GoongMap
    // Coordinate/heading updates below are reconciled once by GoongMap.

    // 2. Đồng bộ tọa độ trong mảng nearbyServices
    const existingIndex = nearbyServices.value.findIndex((s) => s.id === evt.serviceId)
    if (existingIndex !== -1) {
      const svc = nearbyServices.value[existingIndex]
      svc.latitude = evt.lat
      svc.longitude = evt.lng
      svc.isLiveLocation = true
      svc.locationSampleAt = evt.updatedAt || Date.now()
      if (evt.bearing !== undefined) svc.bearing = evt.bearing
      if (evt.speedKmH !== undefined) svc.speedKmH = evt.speedKmH
    } else {
      // Xe mới vào vùng quan sát -> nạp bổ sung ngầm không giật màn hình
      fetchNearbyServices(true)
    }

    if (selectedServiceForDetail.value?.id === evt.serviceId) {
      Object.assign(selectedServiceForDetail.value,{latitude:evt.lat,longitude:evt.lng,isLiveLocation:true,locationSampleAt:evt.updatedAt||Date.now()})
    }
    // 3. Nếu người dùng đang trong phiên điều hướng trực tiếp đến xe này
    if (
      navigationSession.value.isActive &&
      navigationSession.value.service?.id === evt.serviceId
    ) {
      const rerouted = await navigationService.handleServiceMoved(evt.serviceId, [evt.lng, evt.lat])
      if (rerouted && navigationSession.value.routeCoordinates.length > 0) {
        mapRef.value?.drawRoute(navigationSession.value.routeCoordinates, false)
      } else {
        // Cập nhật điểm chốt cuối bám sát xe đang lăn bánh (Elastic Tail)
        mapRef.value?.updateRouteTail([evt.lng, evt.lat])
      }
    }
  })

  // Lắng nghe thay đổi trạng thái hoạt động (mở/đóng cửa)
  unbindStatus = trackingSocketService.onStatusChanged((evt) => {
    const owned = authStore.user?.services?.find(s => s.id === evt.serviceId)
    if (owned) { if (evt.isActive !== undefined) owned.isActive = evt.isActive; if (evt.status) owned.status = evt.status }
    const existing = nearbyServices.value.find((s) => s.id === evt.serviceId)
    if (evt.isActive === false) {
      nearbyServices.value = nearbyServices.value.filter((s) => s.id !== evt.serviceId)
      if (selectedServiceId.value === evt.serviceId && !owned) handleUnselectServiceFromMap()
      return
    }
    if (existing) {
      existing.operatingStatus = evt.status
      if (evt.isActive !== undefined) existing.isActive = evt.isActive
    } else if (evt.isActive === true) {
      fetchNearbyServices(true)
    }
  })

  // Thiết lập cơ chế Polling thông minh (Adaptive Polling):
  // Khi WebSocket online: Polling mỗi 20s để đồng bộ dữ liệu tĩnh (reviews, giá, sao)
  // Khi WebSocket offline/mất mạng: Tự động fallback polling 3s để không mất dấu xe
  function setupAdaptivePolling() {
    if (liveServicesTimer) {
      clearInterval(liveServicesTimer)
    }
    const interval = trackingSocketService.isConnected.value ? 20000 : 3000
    liveServicesTimer = setInterval(() => {
      fetchNearbyServices(true)
    }, interval)
  }

  setupAdaptivePolling()
  stopWatchSocket = watch(
    () => trackingSocketService.isConnected.value,
    (connected) => {
      console.log(`[LOCA Real-Time] Chế độ kết nối: ${connected ? 'WebSocket (Redis Real-time)' : 'HTTP Polling Fallback'}`)
      setupAdaptivePolling()
      if (connected && userCoords.value) {
        trackingSocketService.subscribeArea(userCoords.value[1], userCoords.value[0], currentRadius.value || 5.0)
      }
    },
  )
})

onUnmounted(() => {
  developmentLocationGeneration++
  window.removeEventListener("resize", refitWaitingMap)
  if (liveServicesTimer) {
    clearInterval(liveServicesTimer)
    liveServicesTimer = null
  }
  if (unbindMove) unbindMove()
  if (unbindStatus) unbindStatus()
  if (stopWatchSocket) stopWatchSocket()
  trackingSocketService.disconnect()
  if (watchPositionId !== null && navigator.geolocation) {
    navigator.geolocation.clearWatch(watchPositionId)
    watchPositionId = null
  }
  defaultGpsStabilizer.reset()
})

// Tự động đồng bộ giao diện bản đồ đường phố khi theme hệ thống thay đổi
watch(
  () => themeStore.isDark,
  (isDark) => {
    if (currentMapType.value === 'street' && mapConfig.value?.mapTilesKey) {
      const targetStyleUrl = computeStyleUrl(mapConfig.value.mapTilesKey, 'street', isDark)
      mapRef.value?.setMapStyle(targetStyleUrl)
    }
  },
)

function handleZoomIn() {
  mapRef.value?.zoomIn()
}

function handleZoomOut() {
  mapRef.value?.zoomOut()
}

function handleResetNorth() {
  mapRef.value?.resetNorth()
}

function handleChangeStyle(styleUrl: string) {
  mapRef.value?.setMapStyle(styleUrl)
}

function handleChangeMapType(type: MapTypeMode) {
  currentMapType.value = type
}

function handleMoveEnd(evt: { center: [number, number]; zoom: number }) {
  currentZoom.value = evt.zoom
  // Kiểm tra xem góc nhìn hiện tại của bản đồ có đang ở gần vị trí GPS người dùng không
  if (userCoords.value) {
    const dist = calculateDistanceKm(evt.center, userCoords.value)
    isAtUserLocation.value = dist < 0.3 // Trong bán kính 300m coi như đang ở vị trí người dùng
  } else {
    isAtUserLocation.value = false
  }
}

function handleMapLoad(map: any) {
  if (map) {
    connectionMapReady.value=true
    currentZoom.value = map.getZoom()
    // Nếu đã nhận được tọa độ GPS trước khi map hoàn tất tải, cắm marker ngay
    if (userCoords.value && mapRef.value) {
      mapRef.value.setUserLocation(
        userCoords.value,
        true,
        userAccuracy.value || undefined,
        true,
        gpsQualityLabel.value
      )
      if (currentRadius.value !== null) {
        mapRef.value.showCoverageCircle(userCoords.value, currentRadius.value, 5)
      }
    }
    focusPrivateConnection()
    focusWaitingMap()
    if(bookingPreviewRoutes.value.length)mapRef.value?.drawBookingRoutes(bookingPreviewRoutes.value)
    // Tự động tải danh sách dịch vụ lân cận ngay khi map sẵn sàng
    fetchNearbyServices()
  }
}

/**
 * Xử lý khi người dùng nhấn nút "Vị trí của tôi" trên thanh điều khiển:
 * Nếu đã có tọa độ GPS: Bay ngay về vị trí đó tức thì và kích hoạt animation nảy marker
 * Nếu chưa có: Khởi động luồng định vị GPS từ đầu
 */
function handleLocateMe() {
  if (userCoords.value && mapRef.value) {
    mapRef.value.flyTo(userCoords.value, 16)
    isAtUserLocation.value = true
    mapRef.value.playUserMarkerAnimation()
    if (currentRadius.value !== null) {
      mapRef.value.showCoverageCircle(userCoords.value, currentRadius.value, 5)
    }
    // Không gọi lại startGeolocationTracking để tránh tạo watcher mới gây giật marker
  } else if (!simulatedBookingLocation) {
    startGeolocationTracking(true)
  }
}

function handleChangeRadius(radiusKm: number | null) {
  currentRadius.value = radiusKm
  if (!mapRef.value) return

  if (radiusKm === null) {
    mapRef.value.hideCoverageCircle()
  } else if (userCoords.value) {
    mapRef.value.showCoverageCircle(userCoords.value, radiusKm, 5)
  }
  fetchNearbyServices()
}

/**
 * Tải danh sách dịch vụ trong phạm vi bán kính và theo danh mục đang chọn
 * silent: true = cập nhật ngầm không bật cờ loading toàn màn hình (dùng cho realtime polling)
 */
async function fetchNearbyServices(silent = false) {
  // Mặc định tọa độ người dùng LOCA: 10.030595, 105.768795
  const coords = userCoords.value || [105.768795, 10.030595]
  if (!silent) {
    isLoadingServices.value = true
  }
  try {
    const res = await serviceApiService.getNearbyServices({
      lat: coords[1],
      lng: coords[0],
      radius: currentRadius.value !== null ? currentRadius.value : 5.0,
      category: activeCategory.value === 'all' ? undefined : activeCategory.value,
      keyword: searchKeyword.value.trim() || undefined,
      limit: 60,
    })
    nearbyServices.value = (res.items || []).filter((service) => service.isActive !== false)
    if (!silent) {
      console.log(`[LOCA Map] Đã nạp thành công ${nearbyServices.value.length} dịch vụ lân cận quanh tọa độ [${coords[1]}, ${coords[0]}]:`, nearbyServices.value.map(s => `${s.name} (${s.latitude}, ${s.longitude})`))
    }
  } catch (err) {
    console.error('[LOCA Map] Lỗi kết nối khi tải danh sách dịch vụ lân cận:', err)
  } finally {
    if (!silent) {
      isLoadingServices.value = false
    }
  }
}

function handleSelectCategory(catSlug: string) {
  activeCategory.value = catSlug
  // Sidebar bên trái chỉ tự động hiện khi dùng bộ lọc (khác 'all')
  if (catSlug !== 'all') {
    isDrawerOpen.value = true
  } else if (!searchKeyword.value.trim()) {
    isDrawerOpen.value = false
  }
  fetchNearbyServices()
}

function handleSearch(query: string) {
  searchKeyword.value = query
  // Sidebar bên trái chỉ tự động hiện khi đang tìm kiếm
  if (query.trim()) {
    isDrawerOpen.value = true
  } else if (activeCategory.value === 'all') {
    isDrawerOpen.value = false
  }
  fetchNearbyServices()
}

function handleClearSearch() {
  searchKeyword.value = ''
  if (activeCategory.value === 'all') {
    isDrawerOpen.value = false
  }
  fetchNearbyServices()
}

function handleSelectServiceFromDrawer(svc: NearbyServiceItem) {
  if(connectionExclusive.value)return
  connectionPanel.value?.closePanel()
  selectedServiceId.value = svc.id
  selectedServiceForDetail.value = svc
  mapRef.value?.flyToService(svc.id, 16.5)
}

function handleSelectServiceFromMap(svc: NearbyServiceItem) {
  if(connectionExclusive.value)return
  selectedServiceId.value = svc.id
  selectedServiceForDetail.value = svc
}

function handleOwnerServiceUpdated(service:NearbyServiceItem) {
  if(selectedServiceForDetail.value?.id===service.id)Object.assign(selectedServiceForDetail.value,service)
  const owned=authStore.user?.services?.find(s=>s.id===service.id)
  if(owned){owned.isActive=service.isActive;if(service.operatingStatus)owned.status=service.operatingStatus}
  fetchNearbyServices(true)
}
function handleUnselectServiceFromMap() {
  if(isDetailBottomPanelOpen.value && authStore.user?.services?.some(s=>s.id===selectedServiceForDetail.value?.id))return
  selectedServiceId.value = null
  selectedServiceForDetail.value = null
  isDetailBottomPanelOpen.value = false
}

async function handleDetailServiceFromMap(svc: NearbyServiceItem) {
  if(connectionExclusive.value)return
  connectionPanel.value?.closePanel()
  selectedServiceId.value = svc.id
  selectedServiceForDetail.value = svc
  isDetailBottomPanelOpen.value = true
  await nextTick()
  mapRef.value?.focusDetailLocation([svc.longitude,svc.latitude])
}

function handleCloseDetailBottomPanel() {
  isDetailBottomPanelOpen.value = false
  // Khi đóng Bottom Panel chi tiết, tự động untarget marker và zoom out lại như cũ
  mapRef.value?.clearSelectedService(true)
  selectedServiceId.value = null
  selectedServiceForDetail.value = null
}

function handleTabNavigate(tabId: string) {
  if(connectionExclusive.value)return
  connectionPanel.value?.closePanel()
  isDetailBottomPanelOpen.value=false
  if (tabId === 'services') isDrawerOpen.value = !isDrawerOpen.value
  else if(tabId === 'explore') isDrawerOpen.value=false
}

function handleLanguageChange(lang: 'vi' | 'en') {
  console.log('Đổi ngôn ngữ giao diện:', lang)
}

function handleUserAction(action: 'profile' | 'bookmarks' | 'settings' | 'logout') {
  if (action === 'profile') {
    router.push('/profile')
  }
}

/**
 * Bắt đầu điều hướng In-App LOCA
 */
async function handleStartNavigateLoca(service: NearbyServiceItem) {
  if(connectionExclusive.value)return
  // Đóng Bottom Sheet chi tiết để giải phóng không gian quan sát
  isDetailBottomPanelOpen.value = false
  // Đóng Drawer danh sách dịch vụ nếu đang mở
  isDrawerOpen.value = false

  const origin = userCoords.value || FIXED_USER_COORDS
  try {
    const success = await navigationService.startNavigation(service, origin, 'bike')
    if (success && navigationSession.value.routeCoordinates.length > 0) {
      mapRef.value?.drawRoute(navigationSession.value.routeCoordinates, true)
    }
  } catch (err) {
    console.error('[LOCA Navigation] Lỗi khởi tạo tuyến đường:', err)
  }
}

/**
 * Hủy bỏ phiên điều hướng
 */
function handleStopNavigation() {
  navigationService.stopNavigation()
  mapRef.value?.clearRoute()
}

/**
 * Đổi phương tiện di chuyển (xe máy / ô tô)
 */
async function handleSwitchVehicle(vehicle: VehicleType) {
  const success = await navigationService.switchVehicle(vehicle)
  if (success && navigationSession.value.routeCoordinates.length > 0) {
    mapRef.value?.drawRoute(navigationSession.value.routeCoordinates, false)
  }
}

/**
 * Xử lý yêu cầu điều hướng bằng bản đồ ngoài (Google Maps)
 */
function handleRequestExternalNav(service: NearbyServiceItem) {
  if (service.locationType === 'mobile') {
    // Dịch vụ lưu động: Hiển thị cảnh báo rủi ro mất dấu do xe di chuyển
    pendingExternalService.value = service
    isExternalModalOpen.value = true
  } else {
    // Dịch vụ cố định: Mở trực tiếp
    openExternalGoogleMaps(service)
  }
}

/**
 * Mở Google Maps điều hướng tọa độ
 */
function openExternalGoogleMaps(service: NearbyServiceItem) {
  const url = `https://www.google.com/maps/dir/?api=1&destination=${service.latitude},${service.longitude}`
  window.open(url, '_blank')
  isExternalModalOpen.value = false
  pendingExternalService.value = null
}
</script>

<template>
  <div data-map-workspace class="map-page relative w-screen h-screen overflow-hidden bg-(--bg-app) text-(--text-main)" :class="{ 'service-detail-open': isDetailBottomPanelOpen, 'map-panel-open': connectionPanelOpen || isDetailBottomPanelOpen || isDrawerOpen }">
    <!-- Bản đồ Goong Map toàn màn hình -->
    <GoongMap
      ref="mapRef"
      :config="mapConfig"
      :map-type="currentMapType"
      :active-own-services="activeOwnServices"
      :owned-services="(authStore.user?.services || []).map(s=>({id:s.id,name:s.name}))"
      :services="connectionExclusive || waitingMap || bookingPreviewRoutes.length ? [] : nearbyServices"
      :hide-user-marker="!!waitingMap || connectionExclusive"
      :connection-navigation="connectionScene"
      :connection-exclusive="connectionExclusive"
      :connection-markers="privateMarkers"
      @select-user="user => { if(user.id.startsWith('public-request-'))connectionPanel?.focusRequest(user.id.slice(15)); }"
      :selected-service-id="connectionExclusive ? null : selectedServiceId"
      :navigating-service-id="!connectionExclusive && navigationSession.isActive ? (navigationSession.service?.id || null) : null"
      @load="handleMapLoad"
      @click="pickConnectionPoint"
      @moveend="handleMoveEnd"
      @select-service="handleSelectServiceFromMap"
      @unselect-service="handleUnselectServiceFromMap"
      @detail-service="handleDetailServiceFromMap"
      @navigate-loca="handleStartNavigateLoca"
      @navigate-external="handleRequestExternalNav"
    >
      <!-- THANH NAVIGATION NỔI & BỘ LỌC DANH MỤC TRÊN ĐỈNH -->
      <template #top>
        <div v-if="!connectionExclusive" class="map-top-stack flex flex-col items-center gap-2.5">
          <MapTopNavbar
            :active-tab="isDrawerOpen ? 'services' : 'explore'"
            :user-location="userCoords"
            :search-keyword="searchKeyword"
            @navigate="handleTabNavigate"
            @search="handleSearch"
            @clear-search="handleClearSearch"
            @change-language="handleLanguageChange"
            @user-action="handleUserAction"
          />

          <!-- THANH FILTER DANH MỤC NHANH (Category Filter Bar) -->
          <CategoryFilterBar
            v-if="!privateSession && !waitingMap && !bookingPreviewRoutes.length"
            :active-category="activeCategory"
            :total-count="nearbyServices.length"
            @select-category="handleSelectCategory"
          />
        </div>
      </template>

      <!-- NÚT MỞ DRAWER DANH SÁCH CƠ SỞ (Chỉ hiện khi đang tìm kiếm hoặc dùng bộ lọc và không mở Bottom Panel) -->
      <template #bottom-left>
        <button
          v-if="!privateSession && !connectionPanelOpen && (Boolean(searchKeyword.trim()) || activeCategory !== 'all') && !isDetailBottomPanelOpen"
          type="button"
          class="flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-(--bg-surface) border border-(--border-subtle) text-xs font-bold text-(--text-main) shadow-sm hover:bg-(--bg-surface) transition-all cursor-pointer pointer-events-auto group"
          title="Mở danh sách các cơ sở dịch vụ trong khu vực"
          @click="isDrawerOpen = !isDrawerOpen"
        >
          <Store class="w-4 h-4 text-[#0F6E56] group-hover:scale-110 transition-transform" />
          <span>Danh sách</span>
          <span
            v-if="nearbyServices.length > 0"
            class="px-1.5 py-0.2 rounded-full text-[10.5px] bg-[#0F6E56] text-white font-black"
          >
            {{ nearbyServices.length }}
          </span>
        </button>
      </template>

      <!-- BỘ ĐIỀU KHIỂN BÊN PHẢI MÀN HÌNH (Zoom, Định vị, Toggle Độ bao phủ, Toggle Loại bản đồ, Theme) -->
      <template #right>
        <MapRightControls v-if="!connectionExclusive"
          :map-tiles-key="mapConfig?.mapTilesKey || ''"
          :current-zoom="currentZoom"
          :is-locating="isLocating"
          :is-at-user-location="isAtUserLocation"
          :selected-radius="currentRadius"
          :map-type="currentMapType"
          @zoom-in="handleZoomIn"
          @zoom-out="handleZoomOut"
          @reset-north="handleResetNorth"
          @locate-me="handleLocateMe"
          @change-radius="handleChangeRadius"
          @change-map-type="handleChangeMapType"
          @change-style="handleChangeStyle"
        />
      </template>
    </GoongMap>

    <ServiceConnectionPanel ref="connectionPanel" :radar-km="currentRadius" @public-requests="publicRequestMarkers=$event" @booking-services="bookingServices=$event" @waiting-map="waitingMap=$event" :current-location="currentUserPoint" :service-locations="nearbyServices" @preview-routes="previewConnectionRoutes" @panel-state="connectionPanelOpen=$event" @pick-point="pickingConnectionPoint=$event" @focus-meeting="mapRef?.flyTo([$event.lng,$event.lat],16)" @draft-points="handleDraftPoints" @map-session="privateSession=$event" @route="connectionRoute" />
    <ConnectionNavigation v-if="privateSession" :session="privateSession" @scene="connectionScene=$event" @confirm="connectionPanel?.confirmActive()" @cancel="connectionPanel?.cancelActive($event)" @share-location="connectionPanel?.shareActive()" @stop-sharing="connectionPanel?.stopSharingActive()" />
    <div v-else-if="connectionLock" class="connection-restoring" role="status">Đang khôi phục kết nối. Các chức năng khác tạm khóa đến khi đồng bộ xong.</div>
    <div v-if="pickingConnectionPoint && !connectionExclusive" class="absolute left-1/2 bottom-24 -translate-x-1/2 z-40 bg-(--bg-surface) text-(--text-main) shadow-lg rounded-md px-4 py-3 text-sm" role="status">Chạm bản đồ để chọn {{pickingConnectionPoint==='pickup'?'điểm đón':'điểm đến'}}</div>

    <!-- DRAWER KẾT QUẢ TÌM KIẾM & DANH SÁCH DỊCH VỤ (Chỉ hiện khi tìm kiếm hoặc dùng bộ lọc; không đè Bottom Panel) -->
    <ServicesResultsDrawer
      :is-open="!connectionExclusive && !connectionPanelOpen && !privateSession && !isDetailBottomPanelOpen && isDrawerOpen"
      :services="nearbyServices"
      :is-loading="isLoadingServices"
      :selected-service-id="connectionExclusive ? null : selectedServiceId"
      :active-category="activeCategory"
      :current-radius="currentRadius"
      :search-keyword="searchKeyword"
      :is-bottom-panel-open="isDetailBottomPanelOpen"
      @close="isDrawerOpen = false"
      @select-service="handleSelectServiceFromDrawer"
      @clear-search="handleClearSearch"
      @change-radius="handleChangeRadius"
    />

    <!-- KHUNG CHỨA BOTTOM SHEET HIỂN THỊ CHI TIẾT DỊCH VỤ ĐANG TARGET -->
    <ServiceDetailBottomPanel
      :is-open="!connectionExclusive && !connectionPanelOpen && !privateSession && isDetailBottomPanelOpen"
      :service="selectedServiceForDetail"
      :booking-enabled="detailBooking?.bookingEnabled === true"
      :booking-available="detailBooking?.available === true"
      :is-sidebar-open="isDrawerOpen && (Boolean(searchKeyword.trim()) || activeCategory !== 'all')"
      @close="handleCloseDetailBottomPanel"
      @updated="handleOwnerServiceUpdated"
      @request-service="startBooking"
      @navigate-loca="handleStartNavigateLoca"
      @navigate-external="handleRequestExternalNav"
    />

    <!-- THANH HUD ĐIỀU HƯỚNG NỔI PHÍA DƯỚI BẢN ĐỒ (THAY THẾ BOTTOM DETAIL PANEL) -->
    <NavigationHudBar v-if="!connectionExclusive"
      :session="navigationSession"
      @stop="handleStopNavigation"
      @switch-vehicle="handleSwitchVehicle"
      @navigate-external="handleRequestExternalNav"
    />

    <!-- MODAL CẢNH BÁO KHI ĐIỀU HƯỚNG BẢN ĐỒ NGOÀI CHO DỊCH VỤ LƯU ĐỘNG -->
    <ExternalNavWarningModal
      :is-open="!connectionExclusive && isExternalModalOpen"
      :service="pendingExternalService"
      @close="isExternalModalOpen = false"
      @use-loca="service => { isExternalModalOpen = false; handleStartNavigateLoca(service) }"
      @proceed-external="openExternalGoogleMaps"
    />
  </div>
</template>
<style scoped>
/* Details replace the preview so two cards never overlap on narrow maps. */
.service-detail-open :deep(.loca-service-popup),.service-detail-open :deep(.loca-user-popup){display:none}
.connection-restoring { position:absolute; bottom:24px; left:16px; right:16px; padding:16px; border-radius:var(--radius-md); background:var(--bg-surface); z-index:60; color:var(--text-main); }
</style>

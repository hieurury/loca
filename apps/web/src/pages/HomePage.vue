<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import { useRouter } from 'vue-router'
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
import { useThemeStore } from '../store/theme'
import { defaultGpsStabilizer } from '../utils/gps-filter'
import { Store } from 'lucide-vue-next'

const router = useRouter()
const themeStore = useThemeStore()

const mapConfig = ref<MapConfigResponse | null>(null)
const mapRef = ref<InstanceType<typeof GoongMap> | null>(null)
const currentZoom = ref<number>(12)
const isLocating = ref<boolean>(false)
const isAtUserLocation = ref<boolean>(false)
const currentRadius = ref<number | null>(3.0)
const currentMapType = ref<MapTypeMode>('street')

// Tọa độ người dùng cố định LOCA theo yêu cầu: 10.030595, 105.768795 (Ninh Kiều, Cần Thơ)
const FIXED_USER_COORDS: [number, number] = [105.768795, 10.030595]
const userCoords = ref<[number, number] | null>(FIXED_USER_COORDS)
const userAccuracy = ref<number | null>(5.0)
const gpsQualityLabel = ref<string>('Vị trí cố định LOCA')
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

/**
 * Tạm thời chưa dùng GPS người dùng, dùng vị trí cố định do người dùng gán: 10.030595, 105.768795
 */
function startGeolocationTracking(flyOnFirstFix = true) {
  userCoords.value = FIXED_USER_COORDS
  userAccuracy.value = 5.0
  gpsQualityLabel.value = 'Vị trí cố định (10.030595, 105.768795)'
  isLocating.value = false
  isAtUserLocation.value = true

  if (mapRef.value) {
    mapRef.value.setUserLocation(
      FIXED_USER_COORDS,
      flyOnFirstFix,
      5.0,
      true,
      gpsQualityLabel.value,
    )
    if (currentRadius.value !== null) {
      mapRef.value.showCoverageCircle(FIXED_USER_COORDS, currentRadius.value, 5)
    }
  }
}

let unbindMove: (() => void) | null = null
let unbindStatus: (() => void) | null = null
let stopWatchSocket: (() => void) | null = null

onMounted(async () => {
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
  startGeolocationTracking(true)

  // Tải danh sách dịch vụ mặc định quanh khu vực
  fetchNearbyServices()

  // Kết nối Socket.io Real-time Tracking (Redis Geo backend)
  trackingSocketService.connect()

  // Lắng nghe sự kiện di chuyển thời gian thực từ WebSocket
  unbindMove = trackingSocketService.onServiceMoved(async (evt) => {
    // 1. Cập nhật chuyển động trượt êm mượt (lerp 60fps) trên GoongMap
    mapRef.value?.updateLiveServiceMarker(evt.serviceId, [evt.lng, evt.lat], evt.bearing, evt.speedKmH)

    // 2. Đồng bộ tọa độ trong mảng nearbyServices
    const existingIndex = nearbyServices.value.findIndex((s) => s.id === evt.serviceId)
    if (existingIndex !== -1) {
      const svc = nearbyServices.value[existingIndex]
      svc.latitude = evt.lat
      svc.longitude = evt.lng
      svc.isLiveLocation = true
      if (evt.bearing !== undefined) svc.bearing = evt.bearing
      if (evt.speedKmH !== undefined) svc.speedKmH = evt.speedKmH
    } else {
      // Xe mới vào vùng quan sát -> nạp bổ sung ngầm không giật màn hình
      fetchNearbyServices(true)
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
    const existing = nearbyServices.value.find((s) => s.id === evt.serviceId)
    if (existing) {
      existing.operatingStatus = evt.status
      existing.isActive = evt.isActive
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
  } else {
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
    nearbyServices.value = res.items || []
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
  selectedServiceId.value = svc.id
  selectedServiceForDetail.value = svc
  mapRef.value?.flyToService(svc.id, 16.5)
}

function handleSelectServiceFromMap(svc: NearbyServiceItem) {
  selectedServiceId.value = svc.id
  selectedServiceForDetail.value = svc
}

function handleUnselectServiceFromMap() {
  selectedServiceId.value = null
  selectedServiceForDetail.value = null
  isDetailBottomPanelOpen.value = false
}

function handleDetailServiceFromMap(svc: NearbyServiceItem) {
  selectedServiceId.value = svc.id
  selectedServiceForDetail.value = svc
  isDetailBottomPanelOpen.value = true
}

function handleCloseDetailBottomPanel() {
  isDetailBottomPanelOpen.value = false
  // Khi đóng Bottom Panel chi tiết, tự động untarget marker và zoom out lại như cũ
  mapRef.value?.clearSelectedService(true)
  selectedServiceId.value = null
  selectedServiceForDetail.value = null
}

function handleTabNavigate(tabId: string) {
  if (tabId === 'services') {
    isDrawerOpen.value = !isDrawerOpen.value
  }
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
  <div class="relative w-screen h-screen overflow-hidden bg-(--bg-app) text-(--text-main)">
    <!-- Bản đồ Goong Map toàn màn hình -->
    <GoongMap
      ref="mapRef"
      :config="mapConfig"
      :map-type="currentMapType"
      :services="nearbyServices"
      :selected-service-id="selectedServiceId"
      :navigating-service-id="navigationSession.isActive ? (navigationSession.service?.id || null) : null"
      @load="handleMapLoad"
      @moveend="handleMoveEnd"
      @select-service="handleSelectServiceFromMap"
      @unselect-service="handleUnselectServiceFromMap"
      @detail-service="handleDetailServiceFromMap"
      @navigate-loca="handleStartNavigateLoca"
      @navigate-external="handleRequestExternalNav"
    >
      <!-- THANH NAVIGATION NỔI & BỘ LỌC DANH MỤC TRÊN ĐỈNH -->
      <template #top>
        <div class="flex flex-col items-center gap-2.5">
          <MapTopNavbar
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
            :active-category="activeCategory"
            :total-count="nearbyServices.length"
            @select-category="handleSelectCategory"
          />
        </div>
      </template>

      <!-- NÚT MỞ DRAWER DANH SÁCH CƠ SỞ (Chỉ hiện khi đang tìm kiếm hoặc dùng bộ lọc và không mở Bottom Panel) -->
      <template #bottom-left>
        <button
          v-if="(Boolean(searchKeyword.trim()) || activeCategory !== 'all') && !isDetailBottomPanelOpen"
          type="button"
          class="flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-(--bg-surface)/90 backdrop-blur-md border border-(--border-subtle) text-xs font-bold text-(--text-main) shadow-lg hover:shadow-xl hover:bg-(--bg-surface) transition-all cursor-pointer pointer-events-auto group"
          title="Mở danh sách các cơ sở dịch vụ trong khu vực"
          @click="isDrawerOpen = !isDrawerOpen"
        >
          <Store class="w-4 h-4 text-[#0F6E56] group-hover:scale-110 transition-transform" />
          <span>Danh sách cơ sở</span>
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
        <MapRightControls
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

    <!-- DRAWER KẾT QUẢ TÌM KIẾM & DANH SÁCH DỊCH VỤ (Chỉ hiện khi tìm kiếm hoặc dùng bộ lọc; không đè Bottom Panel) -->
    <ServicesResultsDrawer
      :is-open="isDrawerOpen && (Boolean(searchKeyword.trim()) || activeCategory !== 'all')"
      :services="nearbyServices"
      :is-loading="isLoadingServices"
      :selected-service-id="selectedServiceId"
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
      :is-open="isDetailBottomPanelOpen"
      :service="selectedServiceForDetail"
      :is-sidebar-open="isDrawerOpen && (Boolean(searchKeyword.trim()) || activeCategory !== 'all')"
      @close="handleCloseDetailBottomPanel"
      @navigate-loca="handleStartNavigateLoca"
      @navigate-external="handleRequestExternalNav"
    />

    <!-- THANH HUD ĐIỀU HƯỚNG NỔI PHÍA DƯỚI BẢN ĐỒ (THAY THẾ BOTTOM DETAIL PANEL) -->
    <NavigationHudBar
      :session="navigationSession"
      @stop="handleStopNavigation"
      @switch-vehicle="handleSwitchVehicle"
      @navigate-external="handleRequestExternalNav"
    />

    <!-- MODAL CẢNH BÁO KHI ĐIỀU HƯỚNG BẢN ĐỒ NGOÀI CHO DỊCH VỤ LƯU ĐỘNG -->
    <ExternalNavWarningModal
      :is-open="isExternalModalOpen"
      :service="pendingExternalService"
      @cancel="isExternalModalOpen = false"
      @confirm="pendingExternalService && openExternalGoogleMaps(pendingExternalService)"
    />
  </div>
</template>
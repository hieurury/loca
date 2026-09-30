<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import GoongMap from '../ui/components/GoongMap.vue'
import MapRightControls, { type MapTypeMode } from '../ui/components/MapRightControls.vue'
import MapTopNavbar from '../ui/components/MapTopNavbar.vue'
import CategoryFilterBar from '../ui/components/CategoryFilterBar.vue'
import ServicesResultsDrawer from '../ui/components/ServicesResultsDrawer.vue'
import ServiceDetailBottomPanel from '../ui/components/ServiceDetailBottomPanel.vue'
import { mapService, type MapConfigResponse } from '../services/map.service'
import { serviceApiService, type NearbyServiceItem } from '../services/service.service'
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
const currentRadius = ref<number | null>(1.0)
const currentMapType = ref<MapTypeMode>('street')

// Tọa độ GPS chính xác và tin cậy tuyệt đối từ thiết bị (mặc định khu vực ĐH Cần Thơ)
const userCoords = ref<[number, number] | null>([105.7680, 10.0320])
const userAccuracy = ref<number | null>(null)
const gpsQualityLabel = ref<string>('')
let watchPositionId: number | null = null
let isFirstFix = true

// Dịch vụ, Tìm kiếm và Bộ lọc
const activeCategory = ref<string>('all')
const nearbyServices = ref<NearbyServiceItem[]>([])
const isLoadingServices = ref<boolean>(false)
const selectedServiceId = ref<string | null>(null)
const selectedServiceForDetail = ref<NearbyServiceItem | null>(null)
const isDetailBottomPanelOpen = ref<boolean>(false)
const isDrawerOpen = ref<boolean>(false)
const searchKeyword = ref<string>('')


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
 * Khởi động theo dõi vị trí GPS duy nhất, tích hợp bộ lọc thông minh chống giật lắc (GpsSignalStabilizer)
 * - Loại bỏ các mẫu ngoại lai (outliers) có sai số quá lớn (> 140m)
 * - Vùng đệm đứng yên (Deadband ~ 8m): giữ marker cố định vững chắc, không rung giật
 * - Làm mịn tọa độ (EMA): giúp marker di chuyển êm dịu khi người dùng di chuyển thật
 */
function startGeolocationTracking(flyOnFirstFix = true) {
  if (!navigator.geolocation) {
    console.warn('Trình duyệt không hỗ trợ Geolocation API.')
    return
  }

  // Nếu watcher đã đang hoạt động, chỉ cần điều hướng nếu cần
  if (watchPositionId !== null) {
    if (userCoords.value && flyOnFirstFix && mapRef.value) {
      mapRef.value.flyTo(userCoords.value, 16)
      isAtUserLocation.value = true
      mapRef.value.playUserMarkerAnimation()
    }
    return
  }

  isLocating.value = true

  watchPositionId = navigator.geolocation.watchPosition(
    (pos) => {
      // Đưa dữ liệu qua bộ lọc ổn định tín hiệu chuyên sâu
      const filtered = defaultGpsStabilizer.filter(pos)

      // Nếu mẫu bị loại bỏ (sai số quá lớn hoặc bước nhảy phi lý) -> Giữ nguyên trạng thái cũ
      if (!filtered) {
        console.warn('Tọa độ GPS bị loại bỏ do độ chính xác thấp hoặc tín hiệu không ổn định (accuracy:', pos.coords.accuracy, 'm)')
        isLocating.value = false
        return
      }

      userCoords.value = filtered.coords
      userAccuracy.value = filtered.accuracy
      gpsQualityLabel.value = filtered.qualityLabel
      isLocating.value = false

      if (isFirstFix) {
        isFirstFix = false
        isAtUserLocation.value = true
        mapRef.value?.setUserLocation(
          filtered.coords,
          flyOnFirstFix,
          filtered.accuracy,
          true, // Kích hoạt animation nảy khi marker vừa xuất hiện lần đầu
          filtered.qualityLabel,
        )
        if (currentRadius.value !== null) {
          mapRef.value?.showCoverageCircle(filtered.coords, currentRadius.value, 5)
        }
        fetchNearbyServices()
      } else {
        // Cập nhật các lần tiếp theo:
        if (filtered.isStationary) {
          // Người dùng đứng yên: CỐ ĐỊNH MARKER 100%, chỉ cập nhật nội dung popup, chống giật lắc
          mapRef.value?.updateUserMarkerInfo(
            filtered.coords,
            filtered.accuracy,
            filtered.qualityLabel,
          )
        } else if (filtered.isPositionChanged) {
          // Người dùng di chuyển thật: Cập nhật marker êm ái, không flyTo và không kích hoạt animation nảy
          mapRef.value?.setUserLocation(
            filtered.coords,
            false,
            filtered.accuracy,
            false,
            filtered.qualityLabel,
          )
        }
      }
    },
    (err) => {
      console.warn('Lỗi định vị Geolocation từ trình duyệt:', err.message)
      isLocating.value = false
    },
    {
      enableHighAccuracy: true,
      timeout: 20000,
      maximumAge: 1000,
    },
  )
}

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
      styleUrl: initialStyleUrl,
    }
  } catch (err) {
    console.error('Failed to load map config in HomePage:', err)
  }

  // Tự động hỏi quyền vị trí GPS từ người dùng khi vừa vào ứng dụng
  startGeolocationTracking(true)

  // Tải danh sách dịch vụ mặc định quanh khu vực
  fetchNearbyServices()
})

onUnmounted(() => {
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
 */
async function fetchNearbyServices() {
  const coords = userCoords.value || [105.7824, 10.0342] // Fallback Cần Thơ nếu chưa có tọa độ GPS
  isLoadingServices.value = true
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
  } catch (err) {
    console.warn('HomePage: Không thể tải danh sách dịch vụ lân cận:', err)
  } finally {
    isLoadingServices.value = false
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
      @load="handleMapLoad"
      @moveend="handleMoveEnd"
      @select-service="handleSelectServiceFromMap"
      @unselect-service="handleUnselectServiceFromMap"
      @detail-service="handleDetailServiceFromMap"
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
    />
  </div>
</template>
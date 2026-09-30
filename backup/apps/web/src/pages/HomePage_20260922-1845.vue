<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import GoongMap from '../ui/components/GoongMap.vue'
import MapRightControls, { type MapTypeMode } from '../ui/components/MapRightControls.vue'
import { mapService, type MapConfigResponse } from '../services/map.service'
import { useThemeStore } from '../store/theme'

const themeStore = useThemeStore()

const mapConfig = ref<MapConfigResponse | null>(null)
const mapRef = ref<InstanceType<typeof GoongMap> | null>(null)
const currentZoom = ref<number>(12)
const isLocating = ref<boolean>(false)
const isAtUserLocation = ref<boolean>(false)
const currentRadius = ref<number | null>(1.0)
const currentMapType = ref<MapTypeMode>('street')

// Tọa độ GPS chính xác và tin cậy tuyệt đối từ thiết bị
const userCoords = ref<[number, number] | null>(null)
const userAccuracy = ref<number | null>(null)
let watchPositionId: number | null = null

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
 * Áp dụng tọa độ GPS thực tế lên bản đồ
 */
function applyGpsPosition(pos: GeolocationPosition, fly: boolean) {
  const coords: [number, number] = [pos.coords.longitude, pos.coords.latitude]
  userCoords.value = coords
  userAccuracy.value = pos.coords.accuracy
  isLocating.value = false
  isAtUserLocation.value = true

  if (mapRef.value) {
    // Cắm marker đúng tọa độ GPS thực tế
    mapRef.value.setUserLocation(coords, fly, pos.coords.accuracy)
    if (currentRadius.value !== null) {
      mapRef.value.showCoverageCircle(coords, currentRadius.value, 5)
    }
  }
}

/**
 * Bắt đầu luồng lấy vị trí GPS thuần túy, chính xác và tin cậy
 * Tuyệt đối không gán cứng tọa độ mặc định giả khi chưa có GPS thực tế
 */
function startGeolocationTracking(fly = true) {
  if (!navigator.geolocation) {
    console.warn('Trình duyệt không hỗ trợ Geolocation API.')
    return
  }

  isLocating.value = true

  // Tầng 1: Yêu cầu định vị GPS độ chính xác cao
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      applyGpsPosition(pos, fly)
      setupGpsWatcher()
    },
    (err) => {
      console.warn('GPS chính xác cao gặp vấn đề, thử chế độ định vị mạng:', err.message)
      // Tầng 2: Fallback sang mạng Wi-Fi / IP với timeout rộng hơn (15s)
      navigator.geolocation.getCurrentPosition(
        (fallbackPos) => {
          applyGpsPosition(fallbackPos, fly)
          setupGpsWatcher()
        },
        (fallbackErr) => {
          console.warn('Không thể nhận tọa độ GPS từ trình duyệt:', fallbackErr.message)
          isLocating.value = false
          // Giữ userCoords = null, TUYỆT ĐỐI KHÔNG CẮM MARKER GIẢ Ở HÀ NỘI HAY TÂM MẶC ĐỊNH
        },
        {
          enableHighAccuracy: false,
          timeout: 15000,
          maximumAge: 30000,
        },
      )
    },
    {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0,
    },
  )
}

/**
 * Đăng ký theo dõi vị trí GPS liên tục theo thời gian thực
 */
function setupGpsWatcher() {
  if (!navigator.geolocation || watchPositionId !== null) return

  watchPositionId = navigator.geolocation.watchPosition(
    (pos) => {
      const coords: [number, number] = [pos.coords.longitude, pos.coords.latitude]
      userCoords.value = coords
      userAccuracy.value = pos.coords.accuracy
      // Cập nhật marker theo bước di chuyển thực tế (không ép flyTo liên tục để tránh giật khung hình)
      mapRef.value?.setUserLocation(coords, false, pos.coords.accuracy)
    },
    (err) => {
      console.warn('Lỗi cập nhật tọa độ GPS liên tục:', err.message)
    },
    {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 5000,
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
})

onUnmounted(() => {
  if (watchPositionId !== null && navigator.geolocation) {
    navigator.geolocation.clearWatch(watchPositionId)
    watchPositionId = null
  }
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
      mapRef.value.setUserLocation(userCoords.value, true, userAccuracy.value || undefined)
      if (currentRadius.value !== null) {
        mapRef.value.showCoverageCircle(userCoords.value, currentRadius.value, 5)
      }
    }
  }
}

/**
 * Xử lý khi người dùng nhấn nút "Vị trí của tôi" trên thanh điều khiển:
 * Nếu đã có tọa độ GPS: Bay ngay về vị trí đó tức thì
 * Nếu chưa có: Gọi yêu cầu cấp quyền và lấy tọa độ GPS từ đầu
 */
function handleLocateMe() {
  if (userCoords.value && mapRef.value) {
    mapRef.value.flyTo(userCoords.value, 16)
    isAtUserLocation.value = true
    mapRef.value.playUserMarkerAnimation()
    if (currentRadius.value !== null) {
      mapRef.value.showCoverageCircle(userCoords.value, currentRadius.value, 5)
    }
    // Làm mới ngầm tọa độ GPS
    startGeolocationTracking(false)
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
}
</script>

<template>
  <div class="relative w-screen h-screen overflow-hidden bg-(--bg-app) text-(--text-main)">
    <!-- Bản đồ Goong Map toàn màn hình -->
    <GoongMap
      ref="mapRef"
      :config="mapConfig"
      :map-type="currentMapType"
      @load="handleMapLoad"
      @moveend="handleMoveEnd"
    >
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
  </div>
</template>
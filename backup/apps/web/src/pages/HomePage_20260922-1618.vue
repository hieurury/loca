<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import GoongMap from '../ui/components/GoongMap.vue'
import MapRightControls, { type MapTypeMode } from '../ui/components/MapRightControls.vue'
import { mapService, type MapConfigResponse } from '../services/map.service'
import { useThemeStore } from '../store/theme'

const themeStore = useThemeStore()

const mapConfig = ref<MapConfigResponse | null>(null)
const mapRef = ref<InstanceType<typeof GoongMap> | null>(null)
const currentZoom = ref<number>(12)
const isLocating = ref<boolean>(false)
const currentRadius = ref<number | null>(1.0)
const currentMapType = ref<MapTypeMode>('street')
const userCoords = ref<[number, number] | null>(null)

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
 * Yêu cầu quyền vị trí và định vị người dùng trên bản đồ
 */
function requestUserLocation(fly = true) {
  if (!navigator.geolocation) {
    console.warn('Geolocation không được hỗ trợ trên trình duyệt này')
    return
  }

  isLocating.value = true
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const coords: [number, number] = [pos.coords.longitude, pos.coords.latitude]
      userCoords.value = coords
      isLocating.value = false

      if (mapRef.value) {
        // Đặt marker định vị người dùng
        mapRef.value.setUserLocation(coords, fly)
        // Nếu đang bật bán kính bao phủ, hiển thị và tự ẩn sau 5 giây
        if (currentRadius.value !== null) {
          mapRef.value.showCoverageCircle(coords, currentRadius.value, 5)
        }
      }
    },
    (err) => {
      console.warn('Không thể lấy vị trí người dùng:', err.message)
      isLocating.value = false
    },
    {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0,
    },
  )
}

onMounted(async () => {
  try {
    const rawConfig = await mapService.getMap()
    // Đồng bộ style ban đầu theo theme hiện tại của hệ thống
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

  // Tự động hỏi quyền vị trí từ người dùng khi vào ứng dụng
  requestUserLocation(true)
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
}

function handleMapLoad(map: any) {
  if (map) {
    currentZoom.value = map.getZoom()
    // Nếu đã có tọa độ vị trí trước khi map load xong, cập nhật lên map
    if (userCoords.value && mapRef.value) {
      mapRef.value.setUserLocation(userCoords.value, true)
      if (currentRadius.value !== null) {
        mapRef.value.showCoverageCircle(userCoords.value, currentRadius.value, 5)
      }
    }
  }
}

function handleLocateMe() {
  requestUserLocation(true)
}

function handleChangeRadius(radiusKm: number | null) {
  currentRadius.value = radiusKm
  if (!mapRef.value) return

  if (radiusKm === null) {
    mapRef.value.hideCoverageCircle()
  } else {
    mapRef.value.showCoverageCircle(userCoords.value || undefined, radiusKm, 5)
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
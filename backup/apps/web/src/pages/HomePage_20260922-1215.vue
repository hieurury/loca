<script setup lang="ts">
import { ref, onMounted } from 'vue'
import GoongMap from '../ui/components/GoongMap.vue'
import MapRightControls from '../ui/components/MapRightControls.vue'
import { mapService, type MapConfigResponse } from '../services/map.service'

const mapConfig = ref<MapConfigResponse | null>(null)
const mapRef = ref<InstanceType<typeof GoongMap> | null>(null)
const currentZoom = ref<number>(12)
const isLocating = ref<boolean>(false)
const currentRadius = ref<number>(1.0)
const userCoords = ref<[number, number] | null>(null)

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
        // Hiển thị vòng tròn độ bao phủ và tự ẩn sau 5 giây
        mapRef.value.showCoverageCircle(coords, currentRadius.value, 5)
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
    mapConfig.value = await mapService.getMap()
  } catch (err) {
    console.error('Failed to load map config in HomePage:', err)
  }

  // Tự động hỏi quyền vị trí từ người dùng khi vào ứng dụng
  requestUserLocation(true)
})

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

function handleMoveEnd(evt: { center: [number, number]; zoom: number }) {
  currentZoom.value = evt.zoom
}

function handleMapLoad(map: any) {
  if (map) {
    currentZoom.value = map.getZoom()
    // Nếu đã có tọa độ vị trí trước khi map load xong, cập nhật lên map
    if (userCoords.value && mapRef.value) {
      mapRef.value.setUserLocation(userCoords.value, true)
      mapRef.value.showCoverageCircle(userCoords.value, currentRadius.value, 5)
    }
  }
}

function handleLocateMe() {
  requestUserLocation(true)
}

function handleChangeRadius(radiusKm: number) {
  currentRadius.value = radiusKm
  if (mapRef.value) {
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
      @load="handleMapLoad"
      @moveend="handleMoveEnd"
    >
      <!-- BỘ ĐIỀU KHIỂN BÊN PHẢI MÀN HÌNH (Zoom, Định vị, Độ bao phủ, Loại bản đồ, Theme) -->
      <template #right>
        <MapRightControls
          :map-tiles-key="mapConfig?.mapTilesKey || ''"
          :current-zoom="currentZoom"
          :is-locating="isLocating"
          :selected-radius="currentRadius"
          @zoom-in="handleZoomIn"
          @zoom-out="handleZoomOut"
          @reset-north="handleResetNorth"
          @locate-me="handleLocateMe"
          @change-radius="handleChangeRadius"
          @change-style="handleChangeStyle"
        />
      </template>
    </GoongMap>
  </div>
</template>
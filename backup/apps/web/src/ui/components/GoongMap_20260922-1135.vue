<script setup lang="ts">
import { ref, onMounted, onUnmounted, shallowRef, watch } from 'vue'
import goongjs from '@goongmaps/goong-js'
import '@goongmaps/goong-js/dist/goong-js.css'
import { mapService, type MapConfigResponse } from '../../services/map.service'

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
}

const props = withDefaults(defineProps<Props>(), {
  config: null,
  center: undefined,
  zoom: undefined,
  showDefaultNavigation: false,
})

const emit = defineEmits<{
  (e: 'load', map: any): void
  (e: 'click', event: { lng: number; lat: number; originalEvent: MouseEvent }): void
  (e: 'moveend', event: { center: [number, number]; zoom: number }): void
  (e: 'error', message: string): void
}>()

const mapContainer = ref<HTMLDivElement | null>(null)
const mapInstance = shallowRef<any>(null)
const isLoading = ref(true)
const errorMessage = ref<string | null>(null)
const currentCenter = ref<[number, number]>([105.83991, 21.02800])
const currentZoom = ref<number>(12)

/**
 * Khởi tạo bản đồ Goong JS
 */
async function initMap(cfg: MapConfigResponse) {
  if (!mapContainer.value) return

  try {
    if (!cfg.mapTilesKey) {
      throw new Error('Chưa có Goong MapTiles Key. Vui lòng kiểm tra cấu hình server.')
    }

    goongjs.accessToken = cfg.mapTilesKey

    const initialCenter = props.center || cfg.defaultCenter || [105.83991, 21.02800]
    const initialZoom = props.zoom ?? cfg.defaultZoom ?? 12

    const map = new goongjs.Map({
      container: mapContainer.value,
      style: cfg.styleUrl || `https://tiles.goong.io/assets/goong_map_web.json?api_key=${cfg.mapTilesKey}`,
      center: initialCenter,
      zoom: initialZoom,
    })

    if (props.showDefaultNavigation) {
      map.addControl(new goongjs.NavigationControl(), 'top-right')
    }

    map.on('load', () => {
      isLoading.value = false
      mapInstance.value = map
      currentCenter.value = [map.getCenter().lng, map.getCenter().lat]
      currentZoom.value = map.getZoom()
      emit('load', map)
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

    map.on('error', (e: any) => {
      console.error('GoongMap Runtime Error:', e)
      const err = e?.error?.message || 'Có lỗi xảy ra trong quá trình tải bản đồ'
      errorMessage.value = err
      emit('error', err)
    })
  } catch (err: any) {
    console.error('GoongMap Init Error:', err)
    const errText = err?.message || 'Không thể khởi tạo bản đồ Goong Map'
    errorMessage.value = errText
    isLoading.value = false
    emit('error', errText)
  }
}

/**
 * Tải cấu hình và bootstrap bản đồ
 */
async function loadAndBootstrap() {
  isLoading.value = true
  errorMessage.value = null

  try {
    let resolvedConfig = props.config
    if (!resolvedConfig) {
      resolvedConfig = await mapService.getMap()
    }
    await initMap(resolvedConfig)
  } catch (err: any) {
    errorMessage.value = err?.message || 'Không thể lấy dữ liệu cấu hình từ API server'
    isLoading.value = false
  }
}

// Điều hướng nhanh đến tọa độ bất kỳ
function flyTo(coords: [number, number], targetZoom = 15) {
  if (mapInstance.value) {
    mapInstance.value.flyTo({
      center: coords,
      zoom: targetZoom,
      essential: true,
    })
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

// Đổi style bản đồ linh hoạt (Street, Satellite, Dark...)
function setMapStyle(styleUrl: string) {
  if (mapInstance.value) {
    try {
      mapInstance.value.setStyle(styleUrl)
    } catch (e) {
      console.error('Error changing map style:', e)
    }
  }
}

// Quan sát khi props config được cập nhật từ ngoài
watch(
  () => props.config,
  (newCfg) => {
    if (newCfg && !mapInstance.value) {
      initMap(newCfg)
    }
  },
  { deep: true },
)

onMounted(() => {
  loadAndBootstrap()
})

onUnmounted(() => {
  if (mapInstance.value) {
    mapInstance.value.remove()
    mapInstance.value = null
  }
})

// Expose các phương thức hữu ích ra bên ngoài qua template ref
defineExpose({
  getMapInstance: () => mapInstance.value,
  flyTo,
  zoomIn,
  zoomOut,
  resetNorth,
  setMapStyle,
  isLoading,
  currentCenter,
  currentZoom,
})
</script>

<template>
  <div class="relative w-full h-full min-h-screen overflow-hidden select-none bg-[var(--bg-app)] text-[var(--text-main)]">
    <!-- Khung canvas chứa bản đồ Goong -->
    <div ref="mapContainer" class="absolute inset-0 w-full h-full z-0" />

    <!-- Trạng thái đang tải (Loading Skeleton / Overlay) -->
    <div
      v-if="isLoading"
      class="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[var(--bg-app)]/75 backdrop-blur-md transition-opacity duration-300"
    >
      <div class="flex flex-col items-center gap-3">
        <div class="w-10 h-10 border-[3px] border-[#0F6E56]/20 border-t-[#0F6E56] rounded-full animate-spin" />
        <span class="text-sm font-medium text-[var(--text-main)] tracking-wide">Đang khởi tạo bản đồ...</span>
      </div>
    </div>

    <!-- Trạng thái lỗi nếu không tải được bản đồ hoặc thiếu key -->
    <div
      v-if="errorMessage && !isLoading"
      class="absolute inset-0 z-50 flex flex-col items-center justify-center p-6 bg-[var(--bg-app)]/85 backdrop-blur-md"
    >
      <div class="max-w-md w-full glass-panel rounded-2xl p-6 shadow-2xl text-center">
        <div class="w-12 h-12 mx-auto mb-4 rounded-full bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-500">
          <svg xmlns="http://www.w3.org/2000/svg" class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <h3 class="text-base font-semibold text-[var(--text-main)] mb-2">Không thể tải bản đồ</h3>
        <p class="text-sm text-[var(--text-muted)] mb-6 leading-relaxed">{{ errorMessage }}</p>
        <button
          class="px-5 py-2.5 text-sm font-medium bg-[#0F6E56] hover:bg-[#08503E] text-white rounded-xl shadow-md transition-colors cursor-pointer"
          @click="loadAndBootstrap"
        >
          Thử lại
        </button>
      </div>
    </div>

    <!-- HỆ THỐNG SLOTS MỞ RỘNG (Giao diện đè lên bản đồ) -->
    <!-- Cung cấp scoped props để component cha dễ dàng tương tác với bản đồ -->
    <div class="absolute inset-0 pointer-events-none z-10">
      <!-- Slot Top-Left: Phù hợp cho Search Bar, Thanh tìm kiếm, Logo, Bộ lọc nhanh -->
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

      <!-- Slot Top-Center: Phù hợp cho Banner, Thông báo trạng thái, Lộ trình tóm tắt -->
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

      <!-- Slot Top-Right: Phù hợp cho Nút điều hướng, Đổi kiểu bản đồ, Đăng nhập / User -->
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

      <!-- Slot Right: Phù hợp cho thanh Control bên phải màn hình -->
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
        />
      </div>

      <!-- Slot Bottom-Left: Phù hợp cho Tọa độ GPS, Thước tỷ lệ, Thông tin hệ số zoom -->
      <div v-if="$slots['bottom-left']" class="absolute bottom-4 left-4 pointer-events-auto">
        <slot
          name="bottom-left"
          :map="mapInstance"
          :center="currentCenter"
          :zoom="currentZoom"
        />
      </div>

      <!-- Slot Bottom-Right: Phù hợp cho Nút định vị vị trí hiện tại (Locate Me), Zoom controls -->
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

      <!-- Slot Bottom: Phù hợp cho Bottom Sheet, Danh sách thẻ địa điểm/dịch vụ vuốt ngang -->
      <div v-if="$slots['bottom']" class="absolute bottom-0 inset-x-0 pointer-events-auto">
        <slot
          name="bottom"
          :map="mapInstance"
          :fly-to="flyTo"
          :center="currentCenter"
          :zoom="currentZoom"
        />
      </div>

      <!-- Slot Mặc định (Tự do đặt component hoặc popover đè lên bất kỳ vị trí nào) -->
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
</style>

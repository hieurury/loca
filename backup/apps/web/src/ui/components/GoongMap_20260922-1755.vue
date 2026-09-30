<script setup lang="ts">
import { ref, onMounted, onUnmounted, shallowRef, watch } from 'vue'
import goongjs from '@goongmaps/goong-js'
import '@goongmaps/goong-js/dist/goong-js.css'
import { mapService, type MapConfigResponse } from '../../services/map.service'
import { createGeoJSONCircle } from '../../utils/geo'
import { useThemeStore } from '../../store/theme'
import mapsGif from '@/assets/images/gif/maps.gif'

export type MapTypeMode = 'street' | 'satellite'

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
}

const props = withDefaults(defineProps<Props>(), {
  config: null,
  center: undefined,
  zoom: undefined,
  showDefaultNavigation: false,
  mapType: 'street',
})

const emit = defineEmits<{
  (e: 'load', map: any): void
  (e: 'click', event: { lng: number; lat: number; originalEvent: MouseEvent }): void
  (e: 'moveend', event: { center: [number, number]; zoom: number }): void
  (e: 'error', message: string): void
}>()

const themeStore = useThemeStore()

const mapContainer = ref<HTMLDivElement | null>(null)
const mapInstance = shallowRef<any>(null)
const isLoading = ref(true)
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

/**
 * Tạo thẻ DOM HTML cho Marker vị trí người dùng với cấu trúc 5 tầng cao cấp.
 * Thẻ root có width/height 52px, position: absolute, top: 0, left: 0
 * đảm bảo anchor 'center' của Goong JS cắm chính xác 100% vào tọa độ GPS
 * và di chuyển mượt mà cùng bản đồ khi kéo/zoom.
 */
function createUserMarkerElement(): HTMLDivElement {
  const el = document.createElement('div')
  el.className = 'loca-user-marker-root'
  el.title = 'Vị trí GPS của bạn'

  el.innerHTML = `
    <div class="loca-marker-container">
      <div class="loca-marker-sonar"></div>
      <div class="loca-marker-sonar-secondary"></div>
      <div class="loca-marker-halo"></div>
      <div class="loca-marker-shield">
        <div class="loca-marker-core">
          <div class="loca-marker-glare"></div>
          <div class="loca-marker-dot"></div>
        </div>
      </div>
    </div>
  `
  return el
}

/**
 * Khởi tạo hoặc cập nhật Marker vị trí người dùng.
 * Marker gắn chặt cố định vào tọa độ GPS thực (draggable: false).
 */
function createOrUpdateUserMarker(coords: [number, number], accuracy?: number) {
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
        ${accuracy ? `
        <div class="loca-popup-row">
          <span class="loca-popup-label">Sai số:</span>
          <span class="loca-popup-val-acc">±${Math.round(accuracy)}m</span>
        </div>` : ''}
      </div>
    </div>
  `

  if (!userMarkerInstance.value) {
    const el = createUserMarkerElement()
    const marker = new goongjs.Marker({
      element: el,
      anchor: 'center',
      draggable: false, // Bắt buộc false: vị trí thuần GPS, không cho kéo thả sai lệch
    })

    const popup = new goongjs.Popup({
      offset: 28,
      closeButton: false,
      className: 'loca-user-popup',
    }).setHTML(popupHtml)

    marker.setPopup(popup)
    marker.setLngLat(coords).addTo(map)
    userMarkerInstance.value = marker
  } else {
    userMarkerInstance.value.setLngLat(coords)
    const popup = userMarkerInstance.value.getPopup()
    if (popup) {
      popup.setHTML(popupHtml)
    }
  }
}

/**
 * Cập nhật vị trí người dùng chính xác từ GPS và điều hướng bản đồ
 */
function setUserLocation(coords: [number, number], fly = true, accuracy?: number) {
  userLocation.value = coords
  if (accuracy !== undefined) {
    userAccuracy.value = accuracy
  }
  const map = mapInstance.value
  if (!map) return

  createOrUpdateUserMarker(coords, accuracy)

  if (fly) {
    map.flyTo({
      center: coords,
      zoom: 16,
      essential: true,
    })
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
    if (!cfg.mapTilesKey) {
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

    activeTilesKey.value = cfg.mapTilesKey
    goongjs.accessToken = cfg.mapTilesKey

    const initialCenter = props.center || cfg.defaultCenter || [105.83991, 21.02800]
    const initialZoom = props.zoom ?? cfg.defaultZoom ?? 12

    const targetStyle = cfg.styleUrl || getStyleUrl(cfg.mapTilesKey, props.mapType, themeStore.isDark)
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
      currentCenter.value = [map.getCenter().lng, map.getCenter().lat]
      currentZoom.value = map.getZoom()

      initCoverageLayers()

      // Chỉ cắm marker nếu đã có tọa độ GPS thật của người dùng
      if (userLocation.value) {
        createOrUpdateUserMarker(userLocation.value, userAccuracy.value || undefined)
      }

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
    isInitializingMap = false
    emit('error', errText)
  }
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

onMounted(() => {
  loadAndBootstrap()
})

onUnmounted(() => {
  if (autoHideTimer) {
    clearTimeout(autoHideTimer)
    autoHideTimer = null
  }
  if (userMarkerInstance.value) {
    userMarkerInstance.value.remove()
    userMarkerInstance.value = null
  }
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
  setUserLocation,
  clearUserLocation,
  showCoverageCircle,
  hideCoverageCircle,
  getUserLocation: () => userLocation.value,
  isLoading,
  currentCenter,
  currentZoom,
  coverageRadius,
  isCoverageVisible,
  activeTilesKey,
  currentAppliedStyleUrl,
})
</script>

<template>
  <div class="relative w-full h-full min-h-screen overflow-hidden select-none bg-[var(--bg-app)] text-[var(--text-main)]">
    <!-- Khung canvas chứa bản đồ Goong -->
    <div ref="mapContainer" class="absolute inset-0 w-full h-full z-0" />

    <!-- Trạng thái đang tải (Loading Overlay cao cấp với maps.gif) -->
    <Transition name="loca-loading-fade">
      <div
        v-if="isLoading"
        class="absolute inset-0 z-50 flex flex-col items-center justify-center bg-(--bg-app)/80 backdrop-blur-md select-none pointer-events-auto"
      >
        <!-- Hỗ trợ slot #loading cho phép component cha tùy biến nếu muốn -->
        <slot name="loading" :is-loading="isLoading">
          <div class="loca-loading-card flex flex-col items-center px-8 py-7 rounded-3xl shadow-2xl border border-white/40 dark:border-white/10 max-w-72.5 text-center transform transition-all duration-300">
            <!-- Khung chứa ảnh GIF bản đồ động -->
            <div class="relative w-28 h-28 sm:w-32 sm:h-32 rounded-2xl overflow-hidden flex items-center justify-center bg-teal-500/5 dark:bg-teal-500/10 p-2 border border-teal-600/10 dark:border-teal-400/20 shadow-inner">
              <img
                :src="mapsGif"
                alt="Đang tải bản đồ"
                class="w-full h-full object-contain pointer-events-none drop-shadow-sm select-none"
              />
            </div>

            <!-- Tiêu đề và mô tả trạng thái -->
            <h3 class="text-[15px] font-semibold text-(--text-main) mt-4 tracking-tight">
              Đang tải bản đồ...
            </h3>
            <p class="text-xs text-(--text-muted) mt-1 font-normal leading-relaxed">
              Khởi tạo không gian & dữ liệu vị trí
            </p>

            <!-- Thanh tiến trình vi mô (Micro progress indicator) với dải màu thương hiệu Teal & Coral -->
            <div class="w-20 h-1 mt-4 bg-teal-500/15 dark:bg-teal-500/25 rounded-full overflow-hidden">
              <div class="loca-loading-bar h-full rounded-full" />
            </div>
          </div>
        </slot>
      </div>
    </Transition>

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
    <div class="absolute inset-0 pointer-events-none z-10">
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
   LOCA ULTRA-PREMIUM GPS USER MARKER (DESIGN SYSTEM: TEAL 600 / 5-LAYER GLOW)
   ========================================================================== */

/* Root marker container: cố định chính xác 52px x 52px
 * Khóa chặt vị trí top: 0, left: 0 và tuyệt đối tuân theo transform của Goong JS */
.loca-user-marker-root {
  position: absolute !important;
  top: 0 !important;
  left: 0 !important;
  width: 52px !important;
  height: 52px !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer !important;
  user-select: none !important;
  pointer-events: auto !important;
  will-change: transform !important;
  z-index: 10 !important;
}

.loca-marker-container {
  position: relative;
  width: 52px;
  height: 52px;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}

/* Tầng 1: Sóng xung Radar Sonar chính phát xung chu kỳ 2.4s */
.loca-marker-sonar {
  position: absolute;
  width: 52px;
  height: 52px;
  border-radius: 9999px;
  background: radial-gradient(circle, rgba(15, 110, 86, 0.35) 0%, rgba(15, 110, 86, 0.08) 60%, rgba(15, 110, 86, 0) 100%);
  border: 1.5px solid rgba(15, 110, 86, 0.5);
  animation: loca-sonar-pulse 2.4s cubic-bezier(0.1, 0.8, 0.3, 1) infinite;
}

/* Tầng 1.2: Sóng phụ lệch pha tạo độ sâu sinh động */
.loca-marker-sonar-secondary {
  position: absolute;
  width: 52px;
  height: 52px;
  border-radius: 9999px;
  border: 1px solid rgba(15, 110, 86, 0.3);
  animation: loca-sonar-pulse 2.4s cubic-bezier(0.1, 0.8, 0.3, 1) infinite 1.2s;
}

/* Tầng 2: Hào quang mờ phát sáng tĩnh (Glass Aura Halo) */
.loca-marker-halo {
  position: absolute;
  width: 28px;
  height: 28px;
  border-radius: 9999px;
  background: rgba(15, 110, 86, 0.22);
  box-shadow: 0 0 16px rgba(15, 110, 86, 0.5), inset 0 0 8px rgba(15, 110, 86, 0.25);
  backdrop-filter: blur(2px);
}

/* Tầng 3: Vành bảo vệ nổi khối 3D trắng ngọc trai */
.loca-marker-shield {
  position: relative;
  width: 22px;
  height: 22px;
  border-radius: 9999px;
  background: #FFFFFF;
  box-shadow: 0 3px 12px rgba(0, 0, 0, 0.35), 0 0 0 1px rgba(0, 0, 0, 0.08);
  display: flex;
  align-items: center;
  justify-content: center;
}

/* Tầng 4: Lõi ngọc lục bảo Teal 600 đa chiều */
.loca-marker-core {
  position: relative;
  width: 14px;
  height: 14px;
  border-radius: 9999px;
  background: linear-gradient(145deg, #189877 0%, #0F6E56 55%, #084C3B 100%);
  box-shadow: inset 0 1px 2px rgba(255, 255, 255, 0.45), 0 1px 4px rgba(0, 0, 0, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
}

/* Tầng 5: Ánh kim điểm sáng phản quang (Specular Glare) tạo vòm 3D */
.loca-marker-glare {
  position: absolute;
  top: 1.5px;
  left: 2px;
  width: 4.5px;
  height: 3px;
  border-radius: 9999px;
  background: rgba(255, 255, 255, 0.85);
  transform: rotate(-30deg);
}

/* Điểm tâm cực tiểu trắng phản chiếu */
.loca-marker-dot {
  width: 3.5px;
  height: 3.5px;
  border-radius: 9999px;
  background-color: #FFFFFF;
  box-shadow: 0 0 2px rgba(0, 0, 0, 0.4);
}

@keyframes loca-sonar-pulse {
  0% {
    transform: scale(0.45);
    opacity: 0.95;
  }
  65% {
    opacity: 0.45;
  }
  100% {
    transform: scale(1.75);
    opacity: 0;
  }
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

.loca-loading-card {
  background: var(--bg-surface-glass);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}

.loca-loading-bar {
  background: linear-gradient(90deg, #0F6E56, #189877, #D85A30);
  background-size: 200% 100%;
  animation: loca-bar-shimmer 1.8s ease-in-out infinite;
}

@keyframes loca-bar-shimmer {
  0% {
    background-position: 100% 0;
  }
  50% {
    background-position: 0% 0;
  }
  100% {
    background-position: -100% 0;
  }
}
</style>

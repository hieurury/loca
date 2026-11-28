<script setup lang="ts">
import { computed } from 'vue'
import {
  Plus,
  Minus,
  Compass,
  Map as MapIcon,
  Satellite,
  Sun,
  Moon,
  LocateFixed,
  Radar,
  Loader2,
} from 'lucide-vue-next'
import { useThemeStore, type ThemeMode } from '../../store/theme'
import { formatRadius } from '../../utils/geo'

export type MapTypeMode = 'street' | 'satellite'

interface Props {
  showRadius?:boolean
  mapTilesKey?: string
  currentZoom?: number
  isLocating?: boolean
  isAtUserLocation?: boolean
  selectedRadius?: number | null
  mapType?: MapTypeMode
}

const props = withDefaults(defineProps<Props>(), {
  showRadius:true,
  mapTilesKey: '',
  currentZoom: 12,
  isLocating: false,
  isAtUserLocation: false,
  selectedRadius: 1.0,
  mapType: 'street',
})

const emit = defineEmits<{
  (e: 'zoom-in'): void
  (e: 'zoom-out'): void
  (e: 'reset-north'): void
  (e: 'locate-me'): void
  (e: 'change-radius', radiusKm: number | null): void
  (e: 'change-map-type', type: MapTypeMode): void
  (e: 'change-style', styleUrl: string, type: MapTypeMode): void
  (e: 'change-theme', theme: ThemeMode): void
}>()

const themeStore = useThemeStore()

// Vòng tuần hoàn chuyển đổi bán kính: 1km (mặc định) -> 3km -> 5km -> 10km -> 500m -> Toàn bản đồ -> 1km
const RADIUS_CYCLE: (number | null)[] = [1.0, 3.0, 5.0, 10.0, 0.5, null]

/**
 * Tạo URL style bản đồ Goong theo loại và theme hiện tại
 */
function getMapStyleUrl(type: MapTypeMode, isDark: boolean): string {
  const key = props.mapTilesKey
  if (type === 'satellite') {
    return `https://tiles.goong.io/assets/goong_satellite.json?api_key=${key}`
  }
  const assetName = isDark ? 'goong_map_dark' : 'goong_map_web'
  return `https://tiles.goong.io/assets/${assetName}.json?api_key=${key}`
}

/**
 * Chuyển đổi bán kính bao phủ dạng toggle tuần hoàn, không dùng modal
 */
function handleToggleRadius() {
  const current = props.selectedRadius ?? null
  const currentIndex = RADIUS_CYCLE.indexOf(current)
  const nextIndex = (currentIndex + 1) % RADIUS_CYCLE.length
  const nextRadius = RADIUS_CYCLE[nextIndex]

  emit('change-radius', nextRadius)
}

/**
 * Chuyển đổi loại bản đồ 1-chạm giữa Đường phố và Vệ tinh, không dùng modal
 */
function handleToggleMapType() {
  const nextType: MapTypeMode = props.mapType === 'street' ? 'satellite' : 'street'
  emit('change-map-type', nextType)

  const targetStyleUrl = getMapStyleUrl(nextType, themeStore.isDark)
  emit('change-style', targetStyleUrl, nextType)
}

/**
 * Đổi theme hệ thống (Sáng / Tối) và đồng bộ style bản đồ nếu đang ở chế độ Đường phố
 */
function handleToggleTheme() {
  themeStore.toggleTheme()
  emit('change-theme', themeStore.currentTheme)

  // Nếu đang ở chế độ đường phố, tự động đồng bộ giao diện bản đồ sáng / tối
  if (props.mapType === 'street') {
    const targetStyleUrl = getMapStyleUrl('street', themeStore.isDark)
    emit('change-style', targetStyleUrl, 'street')
  }
}

function handleLocate() {
  emit('locate-me')
}

const currentRadiusBadge = computed(() => {
  if (props.selectedRadius === null || props.selectedRadius === undefined) {
    return null
  }
  if (props.selectedRadius === 0.5) return '500m'
  return `${props.selectedRadius}km`
})

const radiusTooltip = computed(() => {
  if (props.selectedRadius === null || props.selectedRadius === undefined) {
    return 'Toàn bản đồ (Nhấn để bật 1km)'
  }
  return `Bán kính: ${formatRadius(props.selectedRadius)} (Nhấn để đổi)`
})

const locateTooltip = computed(() => {
  if (props.isLocating) return 'Đang tìm vị trí của bạn...'
  if (props.isAtUserLocation) return 'Đang ở vị trí của bạn (Nhấn để làm mới)'
  return 'Quay về vị trí của tôi'
})
</script>

<template>
  <div class="map-controls" aria-label="Công cụ bản đồ">
    <div class="map-control-group">
      <button type="button" title="Phóng to" aria-label="Phóng to" @click="emit('zoom-in')"><Plus :size="20" /></button>
      <button type="button" title="Thu nhỏ" aria-label="Thu nhỏ" @click="emit('zoom-out')"><Minus :size="20" /></button>
    </div>
    <div class="map-control-group">
      <button type="button" title="Khôi phục hướng Bắc" aria-label="Khôi phục hướng Bắc" @click="emit('reset-north')"><Compass :size="20" /></button>
      <button type="button" :title="locateTooltip" :aria-label="locateTooltip" :aria-pressed="isAtUserLocation" :disabled="isLocating" @click="handleLocate"><Loader2 v-if="isLocating" :size="20" class="animate-spin" /><LocateFixed v-else :size="20" /></button>
    </div>
    <div class="map-control-group">
      <button v-if="showRadius" type="button" class="map-radar-button" :title="radiusTooltip" :aria-label="radiusTooltip" :aria-pressed="selectedRadius != null" @click="handleToggleRadius"><Radar :size="20" /><span v-if="currentRadiusBadge" class="map-radius-label">{{currentRadiusBadge}}</span></button>
      <button type="button" :title="mapType === 'satellite' ? 'Chuyển sang bản đồ Đường phố' : 'Chuyển sang ảnh Vệ tinh'" aria-label="Chuyển loại bản đồ" :aria-pressed="mapType === 'satellite'" @click="handleToggleMapType"><Satellite v-if="mapType === 'satellite'" :size="20" /><MapIcon v-else :size="20" /></button>
      <button type="button" :title="themeStore.isDark ? 'Dùng giao diện sáng' : 'Dùng giao diện tối'" :aria-label="themeStore.isDark ? 'Dùng giao diện sáng' : 'Dùng giao diện tối'" @click="handleToggleTheme"><Sun v-if="themeStore.isDark" :size="20" /><Moon v-else :size="20" /></button>
    </div>
  </div>
</template>

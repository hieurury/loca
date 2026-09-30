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
  mapTilesKey?: string
  currentZoom?: number
  isLocating?: boolean
  isAtUserLocation?: boolean
  selectedRadius?: number | null
  mapType?: MapTypeMode
}

const props = withDefaults(defineProps<Props>(), {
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

// Vòng tuần hoàn chuyển đổi bán kính: 1km (mặc định) -> 3km -> 10km -> 500m -> Tắt -> 1km
const RADIUS_CYCLE: (number | null)[] = [1.0, 3.0, 10.0, 0.5, null]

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

const formattedZoom = computed(() => {
  return Math.round(props.currentZoom || 12)
})

const currentRadiusBadge = computed(() => {
  if (props.selectedRadius === null || props.selectedRadius === undefined) {
    return null
  }
  if (props.selectedRadius === 0.5) return '500m'
  return `${props.selectedRadius}km`
})

const radiusTooltip = computed(() => {
  if (props.selectedRadius === null || props.selectedRadius === undefined) {
    return 'Bán kính: Tắt (Nhấn để bật 1km)'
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
  <div class="relative z-30 select-none">
    <!-- KHỐI ĐIỀU KHIỂN CHÍNH (DỌC, NỀN KÍNH FROSTED GLASS) -->
    <div class="glass-panel relative z-50 flex flex-col items-center rounded-2xl p-1.5 shadow-xl">
      <!-- 1. CỤM ZOOM -->
      <!-- Nút Phóng to -->
      <div class="relative group">
        <button
          type="button"
          class="w-10 h-10 flex items-center justify-center rounded-xl text-(--text-main) hover:text-[#0F6E56] hover:bg-(--bg-surface-subtle) active:scale-95 transition-all cursor-pointer"
          title="Phóng to"
          aria-label="Phóng to"
          @click="emit('zoom-in')"
        >
          <Plus class="w-5 h-5" />
        </button>
        <span class="pointer-events-none absolute right-full top-1/2 -translate-y-1/2 mr-2 hidden group-hover:flex items-center px-2 py-1 text-xs font-medium bg-(--bg-surface) text-(--text-main) border border-(--border-subtle) rounded-lg shadow-lg whitespace-nowrap z-50">
          Phóng to
        </span>
      </div>

      <!-- Chỉ số Zoom -->
      <div class="py-1 text-[11px] font-semibold text-(--text-muted) tracking-wider">
        {{ formattedZoom }}x
      </div>

      <!-- Nút Thu nhỏ -->
      <div class="relative group">
        <button
          type="button"
          class="w-10 h-10 flex items-center justify-center rounded-xl text-(--text-main) hover:text-[#0F6E56] hover:bg-(--bg-surface-subtle) active:scale-95 transition-all cursor-pointer"
          title="Thu nhỏ"
          aria-label="Thu nhỏ"
          @click="emit('zoom-out')"
        >
          <Minus class="w-5 h-5" />
        </button>
        <span class="pointer-events-none absolute right-full top-1/2 -translate-y-1/2 mr-2 hidden group-hover:flex items-center px-2 py-1 text-xs font-medium bg-(--bg-surface) text-(--text-main) border border-(--border-subtle) rounded-lg shadow-lg whitespace-nowrap z-50">
          Thu nhỏ
        </span>
      </div>

      <!-- Nút Khôi phục hướng Bắc / La bàn -->
      <div class="relative group">
        <button
          type="button"
          class="w-10 h-10 flex items-center justify-center rounded-xl text-(--text-main) hover:text-[#D85A30] hover:bg-(--bg-surface-subtle) active:scale-95 transition-all cursor-pointer"
          title="Khôi phục hướng Bắc"
          aria-label="Khôi phục hướng Bắc"
          @click="emit('reset-north')"
        >
          <Compass class="w-5 h-5" />
        </button>
        <span class="pointer-events-none absolute right-full top-1/2 -translate-y-1/2 mr-2 hidden group-hover:flex items-center px-2 py-1 text-xs font-medium bg-(--bg-surface) text-(--text-main) border border-(--border-subtle) rounded-lg shadow-lg whitespace-nowrap z-50">
          Về hướng Bắc
        </span>
      </div>

      <!-- ĐƯỜNG PHÂN CÁCH NHẸ -->
      <div class="w-7 h-px bg-(--border-subtle) my-1.5" />

      <!-- 2. NÚT ĐỊNH VỊ VỊ TRÍ HIỆN TẠI (LOCATE ME) -->
      <div class="relative group">
        <button
          type="button"
          class="w-10 h-10 flex items-center justify-center rounded-xl active:scale-95 transition-all cursor-pointer"
          :class="[
            isLocating || isAtUserLocation
              ? 'text-[#0F6E56] bg-[#0F6E56]/15 ring-1 ring-[#0F6E56]/30'
              : 'text-(--text-main) hover:text-[#0F6E56] hover:bg-(--bg-surface-subtle)',
          ]"
          :title="locateTooltip"
          :aria-label="locateTooltip"
          :disabled="isLocating"
          @click="handleLocate"
        >
          <Loader2 v-if="isLocating" class="w-5 h-5 animate-spin text-[#0F6E56]" />
          <LocateFixed v-else class="w-5 h-5" />
        </button>
        <span class="pointer-events-none absolute right-full top-1/2 -translate-y-1/2 mr-2 hidden group-hover:flex items-center px-2 py-1 text-xs font-medium bg-(--bg-surface) text-(--text-main) border border-(--border-subtle) rounded-lg shadow-lg whitespace-nowrap z-50">
          {{ locateTooltip }}
        </span>
      </div>

      <!-- 3. NÚT PHẠM VI BAO PHỦ (COVERAGE RADIUS TOGGLE TRỰC TIẾP) -->
      <div class="relative group">
        <button
          type="button"
          class="relative w-10 h-10 flex items-center justify-center rounded-xl active:scale-95 transition-all cursor-pointer"
          :class="[
            selectedRadius !== null && selectedRadius !== undefined
              ? 'text-[#0F6E56] bg-[#0F6E56]/15 ring-1 ring-[#0F6E56]/30'
              : 'text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle)',
          ]"
          :title="radiusTooltip"
          aria-label="Phạm vi bao phủ"
          @click="handleToggleRadius"
        >
          <Radar class="w-5 h-5" />

          <!-- Badge thể hiện nấc bán kính hiện tại khi đang bật -->
          <span
            v-if="currentRadiusBadge"
            class="absolute -bottom-1 -right-1 px-1 py-0.2 text-[9px] font-bold rounded-md border bg-[#0F6E56] text-white border-(--bg-surface) shadow-xs leading-none"
          >
            {{ currentRadiusBadge }}
          </span>
        </button>
        <span class="pointer-events-none absolute right-full top-1/2 -translate-y-1/2 mr-2 hidden group-hover:flex items-center px-2 py-1 text-xs font-medium bg-(--bg-surface) text-(--text-main) border border-(--border-subtle) rounded-lg shadow-lg whitespace-nowrap z-50">
          {{ radiusTooltip }}
        </span>
      </div>

      <!-- 4. NÚT CHỌN LOẠI BẢN ĐỒ (ĐƯỜNG PHỐ / VỆ TINH TOGGLE TRỰC TIẾP) -->
      <div class="relative group">
        <button
          type="button"
          class="w-10 h-10 flex items-center justify-center rounded-xl active:scale-95 transition-all cursor-pointer"
          :class="[
            mapType === 'satellite'
              ? 'text-[#0F6E56] bg-[#0F6E56]/15 ring-1 ring-[#0F6E56]/30'
              : 'text-(--text-main) hover:text-[#0F6E56] hover:bg-(--bg-surface-subtle)',
          ]"
          :title="mapType === 'satellite' ? 'Chuyển sang bản đồ Đường phố' : 'Chuyển sang ảnh Vệ tinh'"
          aria-label="Chuyển loại bản đồ"
          @click="handleToggleMapType"
        >
          <Satellite v-if="mapType === 'satellite'" class="w-5 h-5 text-[#0F6E56]" />
          <MapIcon v-else class="w-5 h-5" />
        </button>
        <span class="pointer-events-none absolute right-full top-1/2 -translate-y-1/2 mr-2 hidden group-hover:flex items-center px-2 py-1 text-xs font-medium bg-(--bg-surface) text-(--text-main) border border-(--border-subtle) rounded-lg shadow-lg whitespace-nowrap z-50">
          {{ mapType === 'satellite' ? 'Bản đồ Vệ tinh (Nhấn để sang Đường phố)' : 'Bản đồ Đường phố (Nhấn để sang Vệ tinh)' }}
        </span>
      </div>

      <!-- ĐƯỜNG PHÂN CÁCH NHẸ -->
      <div class="w-7 h-px bg-(--border-subtle) my-1.5" />

      <!-- 5. NÚT CHUYỂN ĐỔI THEME (SÁNG / TỐI - ĐỒNG BỘ VỚI BẢN ĐỒ ĐƯỜNG PHỐ) -->
      <div class="relative group">
        <button
          type="button"
          class="w-10 h-10 flex items-center justify-center rounded-xl text-(--text-main) hover:text-[#D85A30] hover:bg-(--bg-surface-subtle) active:scale-95 transition-all cursor-pointer"
          :title="themeStore.isDark ? 'Chuyển sang Theme Sáng' : 'Chuyển sang Theme Tối'"
          :aria-label="themeStore.isDark ? 'Chuyển sang Theme Sáng' : 'Chuyển sang Theme Tối'"
          @click="handleToggleTheme"
        >
          <Sun v-if="themeStore.isDark" class="w-5 h-5 text-amber-400 transition-transform duration-200 rotate-0 hover:rotate-45" />
          <Moon v-else class="w-5 h-5 text-[#0F6E56] transition-transform duration-200 rotate-0 hover:-rotate-12" />
        </button>
        <span class="pointer-events-none absolute right-full top-1/2 -translate-y-1/2 mr-2 hidden group-hover:flex items-center px-2 py-1 text-xs font-medium bg-(--bg-surface) text-(--text-main) border border-(--border-subtle) rounded-lg shadow-lg whitespace-nowrap z-50">
          {{ themeStore.isDark ? 'Giao diện Sáng' : 'Giao diện Tối' }}
        </span>
      </div>
    </div>
  </div>
</template>

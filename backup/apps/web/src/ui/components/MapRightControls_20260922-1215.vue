<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  Plus,
  Minus,
  Compass,
  Layers,
  Sun,
  Moon,
  Check,
  LocateFixed,
  Radar,
  Loader2,
} from 'lucide-vue-next'
import { useThemeStore, type ThemeMode } from '../../store/theme'
import { formatRadius } from '../../utils/geo'

interface Props {
  mapTilesKey?: string
  currentZoom?: number
  isLocating?: boolean
  selectedRadius?: number
}

const props = withDefaults(defineProps<Props>(), {
  mapTilesKey: '',
  currentZoom: 12,
  isLocating: false,
  selectedRadius: 1.0,
})

const emit = defineEmits<{
  (e: 'zoom-in'): void
  (e: 'zoom-out'): void
  (e: 'reset-north'): void
  (e: 'locate-me'): void
  (e: 'change-radius', radiusKm: number): void
  (e: 'change-style', styleUrl: string, styleId: string): void
  (e: 'change-theme', theme: ThemeMode): void
}>()

const themeStore = useThemeStore()

// State quản lý popup
const isLayerMenuOpen = ref(false)
const isRadiusMenuOpen = ref(false)
const selectedStyleId = ref<'web' | 'satellite' | 'dark'>('web')

// Các kiểu bản đồ Goong
interface MapStyleOption {
  id: 'web' | 'satellite' | 'dark'
  title: string
  description: string
  assetName: string
}

const mapStyles: MapStyleOption[] = [
  {
    id: 'web',
    title: 'Đường phố',
    description: 'Bản đồ vector chi tiết',
    assetName: 'goong_map_web',
  },
  {
    id: 'satellite',
    title: 'Vệ tinh',
    description: 'Ảnh vệ tinh thực địa',
    assetName: 'goong_satellite',
  },
  {
    id: 'dark',
    title: 'Ban đêm',
    description: 'Bản đồ tối dịu mắt',
    assetName: 'goong_map_dark',
  },
]

// Các mức độ bao phủ
interface RadiusOption {
  value: number
  label: string
  description: string
}

const radiusOptions: RadiusOption[] = [
  { value: 0.5, label: '500m', description: 'Bán kính đi bộ lân cận' },
  { value: 1.0, label: '1km', description: 'Mặc định (xe đạp / đi bộ)' },
  { value: 3.0, label: '3km', description: 'Khu vực phường / trung tâm' },
  { value: 10.0, label: '10km', description: 'Toàn đô thị / vùng rộng' },
]

function toggleLayerMenu() {
  isLayerMenuOpen.value = !isLayerMenuOpen.value
  if (isLayerMenuOpen.value) {
    isRadiusMenuOpen.value = false
  }
}

function toggleRadiusMenu() {
  isRadiusMenuOpen.value = !isRadiusMenuOpen.value
  if (isRadiusMenuOpen.value) {
    isLayerMenuOpen.value = false
  }
}

function closeAllMenus() {
  isLayerMenuOpen.value = false
  isRadiusMenuOpen.value = false
}

function selectMapStyle(style: MapStyleOption) {
  selectedStyleId.value = style.id
  isLayerMenuOpen.value = false

  const key = props.mapTilesKey
  const styleUrl = `https://tiles.goong.io/assets/${style.assetName}.json?api_key=${key}`
  emit('change-style', styleUrl, style.id)
}

function selectRadius(option: RadiusOption) {
  isRadiusMenuOpen.value = false
  emit('change-radius', option.value)
}

function handleToggleTheme() {
  closeAllMenus()
  themeStore.toggleTheme()
  emit('change-theme', themeStore.currentTheme)

  // Nếu người dùng không ở chế độ vệ tinh, tự động đồng bộ phong cách bản đồ phù hợp
  if (selectedStyleId.value !== 'satellite') {
    const targetStyleId = themeStore.isDark ? 'dark' : 'web'
    const targetOption = mapStyles.find((s) => s.id === targetStyleId)
    if (targetOption) {
      selectMapStyle(targetOption)
    }
  }
}

function handleLocate() {
  closeAllMenus()
  emit('locate-me')
}

const formattedZoom = computed(() => {
  return Math.round(props.currentZoom || 12)
})

const currentRadiusLabel = computed(() => {
  return formatRadius(props.selectedRadius)
})
</script>

<template>
  <div class="relative z-30 select-none">
    <!-- NỀN TRONG SUỐT BẮT CLICK-OUTSIDE ĐỂ ĐÓNG POPUP -->
    <div
      v-if="isLayerMenuOpen || isRadiusMenuOpen"
      class="fixed inset-0 z-40 bg-transparent"
      @click="closeAllMenus"
    />

    <!-- KHỐI ĐIỀU KHIỂN CHÍNH (CỐ ĐỊNH, DỌC, NỀN KÍNH) -->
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
        <!-- Tooltip -->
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
        <!-- Tooltip -->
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
        <!-- Tooltip -->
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
            isLocating
              ? 'text-[#0F6E56] bg-[#0F6E56]/15'
              : 'text-(--text-main) hover:text-[#0F6E56] hover:bg-(--bg-surface-subtle)',
          ]"
          title="Định vị vị trí của tôi"
          aria-label="Định vị vị trí của tôi"
          :disabled="isLocating"
          @click="handleLocate"
        >
          <Loader2 v-if="isLocating" class="w-5 h-5 animate-spin text-[#0F6E56]" />
          <LocateFixed v-else class="w-5 h-5" />
        </button>
        <!-- Tooltip -->
        <span class="pointer-events-none absolute right-full top-1/2 -translate-y-1/2 mr-2 hidden group-hover:flex items-center px-2 py-1 text-xs font-medium bg-(--bg-surface) text-(--text-main) border border-(--border-subtle) rounded-lg shadow-lg whitespace-nowrap z-50">
          Vị trí của tôi
        </span>
      </div>

      <!-- 3. NÚT ĐỘ BAO PHỦ (COVERAGE RADIUS) -->
      <div class="relative group">
        <button
          type="button"
          class="relative w-10 h-10 flex items-center justify-center rounded-xl active:scale-95 transition-all cursor-pointer"
          :class="[
            isRadiusMenuOpen
              ? 'bg-[#0F6E56] text-white shadow-md'
              : 'text-(--text-main) hover:text-[#0F6E56] hover:bg-(--bg-surface-subtle)',
          ]"
          title="Bán kính bao phủ"
          aria-label="Bán kính bao phủ"
          @click="toggleRadiusMenu"
        >
          <Radar class="w-5 h-5" />
          <!-- Badge nhỏ ghi bán kính hiện tại (vd 1km) -->
          <span
            class="absolute -bottom-1 -right-1 px-1 py-0.2 text-[9px] font-bold rounded-md border"
            :class="[
              isRadiusMenuOpen
                ? 'bg-white text-[#0F6E56] border-white'
                : 'bg-[#0F6E56] text-white border-(--bg-surface)',
            ]"
          >
            {{ currentRadiusLabel }}
          </span>
        </button>
        <!-- Tooltip -->
        <span
          v-if="!isRadiusMenuOpen"
          class="pointer-events-none absolute right-full top-1/2 -translate-y-1/2 mr-2 hidden group-hover:flex items-center px-2 py-1 text-xs font-medium bg-(--bg-surface) text-(--text-main) border border-(--border-subtle) rounded-lg shadow-lg whitespace-nowrap z-50"
        >
          Bán kính: {{ currentRadiusLabel }}
        </span>

        <!-- POPUP ĐỘ BAO PHỦ NỔI SANG TRÁI VỚI MŨI TÊN KẾT NỐI -->
        <div
          v-if="isRadiusMenuOpen"
          class="absolute right-[calc(100%+14px)] top-1/2 -translate-y-1/2 w-64 glass-panel p-3 rounded-2xl shadow-2xl z-50 animate-in fade-in slide-in-from-right-2"
        >
          <!-- MŨI TÊN KẾT NỐI TRỎ VÀO NÚT BẤM -->
          <div class="pointer-events-none absolute -right-2 top-1/2 -translate-y-1/2 w-0 h-0 border-y-[7px] border-y-transparent border-l-8 border-l-(--border-subtle)">
            <div class="absolute -top-1.5 -left-2 w-0 h-0 border-y-[6px] border-y-transparent border-l-[7px] border-l-(--bg-surface-glass)" />
          </div>

          <div class="flex items-center justify-between pb-2 mb-2 border-b border-(--border-subtle)">
            <div class="flex items-center gap-2">
              <Radar class="w-4 h-4 text-[#0F6E56]" />
              <span class="text-xs font-semibold uppercase tracking-wider text-(--text-main)">Bán kính bao phủ</span>
            </div>
            <button
              type="button"
              class="text-xs text-(--text-muted) hover:text-(--text-main) cursor-pointer"
              @click="isRadiusMenuOpen = false"
            >
              Đóng
            </button>
          </div>

          <div class="flex flex-col gap-1.5">
            <button
              v-for="opt in radiusOptions"
              :key="opt.value"
              type="button"
              class="flex items-center justify-between w-full p-2 rounded-xl text-left transition-all duration-150 cursor-pointer"
              :class="[
                selectedRadius === opt.value
                  ? 'bg-[#0F6E56]/10 text-[#0F6E56] border border-[#0F6E56]/40 font-medium'
                  : 'hover:bg-(--bg-surface-subtle) text-(--text-main) border border-transparent',
              ]"
              @click="selectRadius(opt)"
            >
              <div class="flex flex-col">
                <span class="text-sm font-semibold leading-tight">{{ opt.label }}</span>
                <span class="text-[11px] text-(--text-muted) mt-0.5">{{ opt.description }}</span>
              </div>
              <Check v-if="selectedRadius === opt.value" class="w-4 h-4 text-[#0F6E56] shrink-0" />
            </button>
          </div>
        </div>
      </div>

      <!-- 4. NÚT CHỌN LOẠI BẢN ĐỒ -->
      <div class="relative group">
        <button
          type="button"
          class="w-10 h-10 flex items-center justify-center rounded-xl active:scale-95 transition-all cursor-pointer"
          :class="[
            isLayerMenuOpen
              ? 'bg-[#0F6E56] text-white shadow-md'
              : 'text-(--text-main) hover:text-[#0F6E56] hover:bg-(--bg-surface-subtle)',
          ]"
          title="Chọn loại bản đồ"
          aria-label="Chọn loại bản đồ"
          @click="toggleLayerMenu"
        >
          <Layers class="w-5 h-5" />
        </button>
        <!-- Tooltip -->
        <span
          v-if="!isLayerMenuOpen"
          class="pointer-events-none absolute right-full top-1/2 -translate-y-1/2 mr-2 hidden group-hover:flex items-center px-2 py-1 text-xs font-medium bg-(--bg-surface) text-(--text-main) border border-(--border-subtle) rounded-lg shadow-lg whitespace-nowrap z-50"
        >
          Chọn loại bản đồ
        </span>

        <!-- POPUP LOẠI BẢN ĐỒ NỔI SANG TRÁI VỚI MŨI TÊN KẾT NỐI -->
        <div
          v-if="isLayerMenuOpen"
          class="absolute right-[calc(100%+14px)] top-1/2 -translate-y-1/2 w-64 glass-panel p-3 rounded-2xl shadow-2xl z-50 animate-in fade-in slide-in-from-right-2"
        >
          <!-- MŨI TÊN KẾT NỐI TRỎ VÀO NÚT BẤM -->
          <div class="pointer-events-none absolute -right-2 top-1/2 -translate-y-1/2 w-0 h-0 border-y-[7px] border-y-transparent border-l-8 border-l-(--border-subtle)">
            <div class="absolute -top-1.5 -left-2 w-0 h-0 border-y-[6px] border-y-transparent border-l-[7px] border-l-(--bg-surface-glass)" />
          </div>

          <div class="flex items-center justify-between pb-2 mb-2 border-b border-(--border-subtle)">
            <div class="flex items-center gap-2">
              <Layers class="w-4 h-4 text-[#0F6E56]" />
              <span class="text-xs font-semibold uppercase tracking-wider text-(--text-main)">Loại bản đồ</span>
            </div>
            <button
              type="button"
              class="text-xs text-(--text-muted) hover:text-(--text-main) cursor-pointer"
              @click="isLayerMenuOpen = false"
            >
              Đóng
            </button>
          </div>

          <div class="flex flex-col gap-1.5">
            <button
              v-for="style in mapStyles"
              :key="style.id"
              type="button"
              class="flex items-center justify-between w-full p-2 rounded-xl text-left transition-all duration-150 cursor-pointer"
              :class="[
                selectedStyleId === style.id
                  ? 'bg-[#0F6E56]/10 text-[#0F6E56] border border-[#0F6E56]/40 font-medium'
                  : 'hover:bg-(--bg-surface-subtle) text-(--text-main) border border-transparent',
              ]"
              @click="selectMapStyle(style)"
            >
              <div class="flex flex-col">
                <span class="text-sm leading-tight">{{ style.title }}</span>
                <span class="text-[11px] text-(--text-muted) mt-0.5">{{ style.description }}</span>
              </div>
              <Check v-if="selectedStyleId === style.id" class="w-4 h-4 text-[#0F6E56] shrink-0" />
            </button>
          </div>
        </div>
      </div>

      <!-- ĐƯỜNG PHÂN CÁCH NHẸ -->
      <div class="w-7 h-px bg-(--border-subtle) my-1.5" />

      <!-- 5. NÚT CHUYỂN ĐỔI THEME (SÁNG / TỐI) -->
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
        <!-- Tooltip -->
        <span class="pointer-events-none absolute right-full top-1/2 -translate-y-1/2 mr-2 hidden group-hover:flex items-center px-2 py-1 text-xs font-medium bg-(--bg-surface) text-(--text-main) border border-(--border-subtle) rounded-lg shadow-lg whitespace-nowrap z-50">
          {{ themeStore.isDark ? 'Giao diện Sáng' : 'Giao diện Tối' }}
        </span>
      </div>
    </div>
  </div>
</template>

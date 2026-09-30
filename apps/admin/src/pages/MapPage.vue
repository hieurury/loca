<script setup lang="ts">
/**
 * MapPage.vue — Bản đồ giám sát hệ thống phẳng tối giản
 * Sử dụng bộ màu nền tảng Teal 600 / Coral 400
 */
import { ref, onMounted, onBeforeUnmount, computed, watch } from 'vue'
import {
  Activity,
  Grid3x3,
  Map as MapIcon,
  Flame,
  Loader2,
  AlertTriangle,
} from 'lucide-vue-next'

type ViewMode = 'status' | 'category' | 'density' | 'region'

interface ViewModeConfig {
  id: ViewMode
  label: string
  icon: any
}

const viewModes: ViewModeConfig[] = [
  { id: 'status', label: 'Trạng thái', icon: Activity },
  { id: 'category', label: 'Danh mục', icon: Grid3x3 },
  { id: 'density', label: 'Mật độ', icon: Flame },
  { id: 'region', label: 'Khu vực', icon: MapIcon },
]

const activeMode = ref<ViewMode>('status')

let mapInstance: any = null
const mapContainer = ref<HTMLElement | null>(null)
const mapReady = ref(false)
const mapError = ref<string | null>(null)

async function initMap() {
  try {
    // @ts-ignore
    const goong = (await import('@goongmaps/goong-js')).default
    const tilesKey = import.meta.env.VITE_GOONG_MAPTILES_KEY || ''

    if (!tilesKey || tilesKey === 'your_goong_maptiles_key_here') {
      mapError.value = 'Chưa cấu hình VITE_GOONG_MAPTILES_KEY trong apps/admin/.env'
      return
    }

    goong.accessToken = import.meta.env.VITE_GOONG_API_KEY || ''

    const isDarkMode = document.documentElement.classList.contains('dark')
    const mapStyle = isDarkMode ? 'goong_map_dark' : 'goong_map_web'

    mapInstance = new goong.Map({
      container: mapContainer.value!,
      style: `https://tiles.goong.io/assets/${mapStyle}.json?api_key=${tilesKey}`,
      center: [105.8412, 21.0245],
      zoom: 12,
    })

    mapInstance.on('load', () => {
      mapReady.value = true
    })
  } catch (err: any) {
    mapError.value = `Không thể khởi tạo Goong Map: ${err.message}`
  }
}

onMounted(() => initMap())

onBeforeUnmount(() => {
  if (mapInstance) {
    mapInstance.remove()
    mapInstance = null
  }
})
</script>

<template>
  <div class="h-full flex flex-col gap-3 select-none" style="min-height: calc(100vh - 110px);">
    <!-- THANH CHUYỂN VIEW MODE PHẲNG -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <div>
        <h1 class="text-xl font-bold tracking-tight text-[var(--text-main)]">
          Bản đồ hệ thống
        </h1>
        <p class="text-xs text-[var(--text-muted)] mt-0.5">
          Giám sát vị trí các cơ sở dịch vụ trên nền tảng
        </p>
      </div>

      <div class="flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
        <button
          v-for="mode in viewModes"
          :key="mode.id"
          type="button"
          :class="[
            'inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer',
            activeMode === mode.id
              ? 'bg-[#0F6E56] text-white font-semibold'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)]',
          ]"
          @click="activeMode = mode.id"
        >
          <component :is="mode.icon" class="w-3.5 h-3.5" />
          <span>{{ mode.label }}</span>
        </button>
      </div>
    </div>

    <!-- KHUNG BẢN ĐỒ -->
    <div class="relative flex-1 rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <!-- Lỗi -->
      <div
        v-if="mapError"
        class="absolute inset-0 flex flex-col items-center justify-center p-6 text-center z-20 bg-[var(--bg-surface)]"
      >
        <AlertTriangle class="w-8 h-8 text-amber-500 mb-2" />
        <p class="text-xs text-[var(--text-muted)] max-w-sm">{{ mapError }}</p>
      </div>

      <!-- Container Map -->
      <div ref="mapContainer" class="w-full h-full" />

      <!-- Loading -->
      <div
        v-if="!mapReady && !mapError"
        class="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[var(--bg-surface)]/80 backdrop-blur-xs z-10"
      >
        <Loader2 class="w-6 h-6 animate-spin text-[#0F6E56]" />
        <span class="text-xs text-[var(--text-muted)]">Đang tải bản đồ...</span>
      </div>

      <!-- Badge chế độ nhỏ góc trái -->
      <div
        v-if="mapReady"
        class="absolute top-3 left-3 z-10 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-main)] shadow-xs"
      >
        Hà Nội • Chế độ: {{ viewModes.find(m => m.id === activeMode)?.label }}
      </div>
    </div>
  </div>
</template>

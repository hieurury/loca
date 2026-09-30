<script setup lang="ts">
/**
 * MapPage.vue — Bản đồ tổng quan hệ thống (Admin-only)
 * Dùng @goongmaps/goong-js (cùng SDK với apps/web).
 * Hỗ trợ nhiều view mode qua pattern Strategy — thêm mode mới chỉ cần thêm vào viewModes array.
 */
import { ref, onMounted, onBeforeUnmount, computed, watch } from 'vue'
import { Layers, Activity, Grid3x3, Map, Flame } from 'lucide-vue-next'

// ============================================================
// View Mode — Strategy pattern
// ============================================================
type ViewMode = 'status' | 'category' | 'density' | 'region'

interface ViewModeConfig {
  id: ViewMode
  label: string
  icon: any
  description: string
}

const viewModes: ViewModeConfig[] = [
  { id: 'status',   label: 'Trạng thái',    icon: Activity,  description: 'Xem theo trạng thái hoạt động (available/busy/inactive/offline)' },
  { id: 'category', label: 'Danh mục',      icon: Grid3x3,   description: 'Xem theo danh mục dịch vụ' },
  { id: 'density',  label: 'Mật độ',        icon: Flame,     description: 'Heatmap mật độ dịch vụ trên bản đồ' },
  { id: 'region',   label: 'Khu vực',       icon: Map,       description: 'Xem theo khu vực địa lý' },
]

const activeMode = ref<ViewMode>('status')

// ============================================================
// Map lifecycle
// ============================================================
let mapInstance: any = null
const mapContainer = ref<HTMLElement | null>(null)
const mapReady = ref(false)
const mapError = ref<string | null>(null)

async function initMap() {
  try {
    // @ts-ignore — goong-js không có TS types chính thức
    const goong = (await import('@goongmaps/goong-js')).default
    const tilesKey = import.meta.env.VITE_GOONG_MAPTILES_KEY || ''

    if (!tilesKey || tilesKey === 'your_goong_maptiles_key_here') {
      mapError.value = 'Chưa cấu hình VITE_GOONG_MAPTILES_KEY trong .env'
      return
    }

    goong.accessToken = import.meta.env.VITE_GOONG_API_KEY || ''

    mapInstance = new goong.Map({
      container: mapContainer.value!,
      style: `https://tiles.goong.io/assets/goong_map_dark.json?api_key=${tilesKey}`,
      center: [105.8412, 21.0245], // Hà Nội
      zoom: 11,
    })

    mapInstance.on('load', () => {
      mapReady.value = true
      applyViewMode(activeMode.value)
    })
  } catch (err) {
    mapError.value = `Không thể khởi tạo bản đồ: ${(err as Error).message}`
  }
}

function applyViewMode(mode: ViewMode) {
  if (!mapReady.value) return
  // TODO: Implement từng mode khi có data thật
  // Mode strategy: mỗi mode sẽ add/remove layers tương ứng
  console.log(`[AdminMap] Applying view mode: ${mode}`)
}

watch(activeMode, (mode) => applyViewMode(mode))

onMounted(() => initMap())

onBeforeUnmount(() => {
  if (mapInstance) {
    mapInstance.remove()
    mapInstance = null
  }
})

const activeModeConfig = computed(() => viewModes.find(m => m.id === activeMode.value)!)
</script>

<template>
  <div class="h-full flex flex-col gap-4" style="height: calc(100vh - 80px);">
    <!-- View mode toggle bar -->
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-2">
        <Layers class="w-4 h-4 text-[var(--color-primary)]" />
        <span class="text-sm font-medium text-[var(--text-main)]">Chế độ xem:</span>
        <p class="text-xs text-[var(--text-muted)]">{{ activeModeConfig.description }}</p>
      </div>

      <!-- Mode tabs -->
      <div class="flex items-center gap-1 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] p-1 shadow-[var(--shadow-card)]">
        <button
          v-for="mode in viewModes"
          :key="mode.id"
          :class="[
            'flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] text-xs font-medium admin-transition',
            activeMode === mode.id
              ? 'bg-[var(--color-primary)] text-white shadow-sm'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)]',
          ]"
          :title="mode.description"
          @click="activeMode = mode.id"
        >
          <component :is="mode.icon" class="w-3.5 h-3.5" />
          {{ mode.label }}
        </button>
      </div>
    </div>

    <!-- Map container -->
    <div class="relative flex-1 rounded-[var(--radius-md)] overflow-hidden border border-[var(--border-subtle)] shadow-[var(--shadow-card)]">
      <!-- Error state -->
      <div
        v-if="mapError"
        class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[var(--bg-surface)]"
      >
        <Map class="w-12 h-12 text-[var(--text-disabled)]" />
        <p class="text-sm text-[var(--text-muted)] max-w-xs text-center">{{ mapError }}</p>
        <p class="text-xs text-[var(--text-disabled)]">Cấu hình key trong <code class="font-mono bg-[var(--bg-surface-subtle)] px-1 py-0.5 rounded">apps/admin/.env</code></p>
      </div>

      <!-- Map -->
      <div ref="mapContainer" class="absolute inset-0" />

      <!-- Loading overlay -->
      <div
        v-if="!mapReady && !mapError"
        class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[var(--bg-surface)]"
      >
        <svg class="w-8 h-8 animate-spin text-[var(--color-primary)]" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
        </svg>
        <p class="text-sm text-[var(--text-muted)]">Đang tải bản đồ hệ thống...</p>
      </div>

      <!-- Mode overlay badge -->
      <div
        v-if="mapReady"
        class="absolute top-3 left-3 flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--radius-sm)] glass-panel text-xs font-medium text-[var(--text-main)]"
      >
        <component :is="activeModeConfig.icon" class="w-3.5 h-3.5 text-[var(--color-primary)]" />
        {{ activeModeConfig.label }}
      </div>
    </div>
  </div>
</template>

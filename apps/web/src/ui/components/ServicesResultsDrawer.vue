<script setup lang="ts">
/**
 * ServicesResultsDrawer.vue — Panel danh sách dịch vụ tìm kiếm và theo bán kính
 * Thiết kế chuẩn Design System LOCA:
 * - Dạng Drawer nổi bên trái bản đồ (Frosted Glassmorphism)
 * - Tương tác 2 chiều với Marker trên bản đồ (Hover/Click -> Fly to marker & open popup)
 * - Hiển thị badge danh mục theo màu và icon chuẩn hóa
 */
import { computed } from 'vue'
import {
  X,
  MapPin,
  Navigation,
  Search,
  Store,
  Loader2,
} from 'lucide-vue-next'
import type { NearbyServiceItem } from '../../services/service.service'
import { getCategoryConfig } from '../../constants/categories'

interface Props {
  isOpen: boolean
  services: NearbyServiceItem[]
  isLoading?: boolean
  selectedServiceId?: string | null
  activeCategory?: string
  currentRadius?: number | null
  searchKeyword?: string
  isBottomPanelOpen?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  isLoading: false,
  selectedServiceId: null,
  activeCategory: 'all',
  currentRadius: 1.0,
  searchKeyword: '',
  isBottomPanelOpen: false,
})

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select-service', service: NearbyServiceItem): void
  (e: 'clear-search'): void
  (e: 'change-radius', radiusKm: number): void
}>()

function formatDistance(meters?: number): string {
  if (meters === undefined || meters === null) return ''
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${(meters / 1000).toFixed(1)} km`
}

const radiusLabel = computed(() => {
  if (props.currentRadius === null) return 'Toàn bản đồ'
  return `${props.currentRadius} km`
})
</script>

<template>
  <Transition name="drawer-slide">
    <aside
      v-if="isOpen"
      :class="[
        'map-results fixed top-36 left-4 z-30 w-88 sm:w-96 max-w-[calc(100vw-32px)] flex flex-col rounded-md bg-(--bg-surface)  border border-(--border-subtle) shadow-sm  overflow-hidden transition-all duration-300 pointer-events-auto',
        isBottomPanelOpen ? 'bottom-92 lg:bottom-6' : 'bottom-6',
      ]"
      aria-label="Danh sách kết quả dịch vụ"
    >
      <!-- HEADER -->
      <div class="map-results-heading p-4 border-b border-(--border-subtle) flex items-center justify-between gap-3 bg-(--bg-surface)">
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <Store class="w-4 h-4 text-(--color-primary)" />
            <h3 class="font-bold text-sm sm:text-base text-(--text-main) truncate">
              {{ searchKeyword ? 'Kết quả tìm kiếm' : 'Dịch vụ trong khu vực' }}
            </h3>
          </div>
          <p class="text-xs text-(--text-muted) mt-0.5">
            Tìm thấy <strong class="text-(--text-main)">{{ services.length }}</strong> cơ sở
            <span v-if="currentRadius !== null">trong bán kính {{ radiusLabel }}</span>
          </p>
        </div>

        <!-- Nút đóng -->
        <button
          type="button"
          class="p-1.5 rounded-lg text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle) transition-colors cursor-pointer"
          title="Đóng bảng danh sách"
          @click="emit('close')"
        >
          <X class="w-4 h-4" />
        </button>
      </div>

      <!-- SEARCH KEYWORD BADGE (Nếu đang tìm kiếm từ khóa) -->
      <div
        v-if="searchKeyword"
        class="px-4 py-2 bg-(--bg-surface-subtle) border-b border-(--border-subtle) flex items-center justify-between gap-2"
      >
        <div class="flex items-center gap-1.5 text-xs text-(--text-main) min-w-0">
          <Search class="w-3.5 h-3.5 text-(--text-muted) shrink-0" />
          <span class="text-(--text-muted)">Từ khóa:</span>
          <span class="font-semibold truncate">"{{ searchKeyword }}"</span>
        </div>
        <button
          type="button"
          class="text-[11px] text-(--color-primary) hover:underline flex items-center gap-0.5 cursor-pointer font-medium"
          @click="emit('clear-search')"
        >
          Xóa tìm kiếm
        </button>
      </div>

      <!-- BODY: DANH SÁCH THẺ DỊCH VỤ -->
      <div class="flex-1 overflow-y-auto p-3 space-y-2.5">
        <!-- Đang tải dữ liệu -->
        <div v-if="isLoading" class="py-12 flex flex-col items-center justify-center text-center gap-2">
          <Loader2 class="w-7 h-7 text-(--color-primary) animate-spin" />
          <span class="text-xs text-(--text-muted)">Đang quét dịch vụ xung quanh...</span>
        </div>

        <!-- Không có kết quả nào -->
        <div
          v-else-if="services.length === 0"
          class="py-12 px-4 flex flex-col items-center justify-center text-center gap-2.5"
        >
          <div class="w-12 h-12 rounded-full bg-(--bg-surface-subtle) flex items-center justify-center text-(--text-muted)">
            <Store class="w-6 h-6 stroke-1.5" />
          </div>
          <h4 class="font-bold text-sm text-(--text-main)">Không tìm thấy dịch vụ nào</h4>
          <p class="text-xs text-(--text-muted) max-w-xs leading-relaxed">
            Chưa có cơ sở nào phù hợp trong phạm vi hiện tại. Bạn hãy thử mở rộng bán kính tìm kiếm:
          </p>
          <div class="flex items-center gap-2 mt-2">
            <button
              type="button"
              class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-(--bg-surface-subtle) hover:bg-(--border-subtle) text-(--text-main) border border-(--border-subtle) cursor-pointer transition-colors"
              @click="emit('change-radius', 3.0)"
            >
              Mở rộng 3 km
            </button>
            <button
              type="button"
              class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-(--color-primary) hover:bg-(--color-primary-hover) text-white cursor-pointer transition-colors shadow-sm"
              @click="emit('change-radius', 10.0)"
            >
              Mở rộng 10 km
            </button>
          </div>
        </div>

        <!-- Danh sách thẻ dịch vụ -->
        <article
          v-for="svc in services"
          :key="svc.id"
          :class="[
            'map-result-card group p-3 rounded-md border transition-all duration-200 cursor-pointer relative overflow-hidden',
            selectedServiceId === svc.id
              ? 'bg-(--bg-surface) border-[#0F6E56] ring-2 ring-[#0F6E56]/20 shadow-md'
              : 'bg-(--bg-surface) hover:bg-(--bg-surface-subtle) border-(--border-subtle) shadow-sm hover:shadow',
          ]"
          :aria-label="svc.name"
          :aria-pressed="selectedServiceId === svc.id"
          role="button"
          tabindex="0"
          @keydown.enter.prevent="emit('select-service', svc)"
          @keydown.space.prevent="emit('select-service', svc)"
          @click="emit('select-service', svc)"
        >
          <!-- Thẻ category & khoảng cách hàng trên cùng -->
          <div class="flex items-center justify-between gap-2 mb-2">
            <div class="flex items-center gap-1.5">
              <!-- Category Badge -->
              <span
                class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium text-(--text-muted)"

              >
                <component
                  :is="getCategoryConfig(svc.categorySlug).iconComponent"
                  class="w-3 h-3"
                />
                <span>{{ getCategoryConfig(svc.categorySlug).shortName }}</span>
              </span>

              <!-- Status dot -->
              <span
                class="inline-flex items-center gap-1 text-[10px] font-medium text-(--text-muted)"
              >
                <span
                  class="w-1.5 h-1.5 rounded-full"
                  :class="svc.isActive !== false && svc.operatingStatus.toLowerCase() === 'available' ? 'bg-[#10B981]' : 'bg-(--text-muted)'"
                />
                {{ svc.isActive !== false && svc.operatingStatus.toLowerCase() === 'available' ? (svc.locationType === 'mobile' || svc.isLiveLocation ? 'Sẵn sàng' : 'Mở cửa') : 'Tạm nghỉ' }}
              </span>
            </div>

            <!-- Khoảng cách -->
            <div
              v-if="svc.distanceMeters !== undefined"
              class="flex items-center gap-1 text-xs font-bold text-(--text-main)"
            >
              <Navigation class="w-3 h-3" />
              <span>{{ formatDistance(svc.distanceMeters) }}</span>
            </div>
          </div>

          <!-- Thông tin chính: Avatar + Tên + Mô tả -->
          <div class="flex items-start gap-3">
            <img
              :src="svc.avatarUrl || getCategoryConfig(svc.categorySlug).avatarDefault"
              :alt="svc.name"
              class="w-12 h-12 rounded-md object-cover border border-(--border-subtle) shrink-0 bg-(--bg-surface-subtle)"
            />

            <div class="flex-1 min-w-0">
              <h4 class="font-bold text-sm text-(--text-main) group-hover:text-(--color-primary) transition-colors truncate">
                {{ svc.name }}
              </h4>
              <p v-if="svc.description" class="text-xs text-(--text-muted) line-clamp-1 mt-0.5">
                {{ svc.description }}
              </p>
              <div class="flex items-center gap-1 text-xs text-(--text-muted) mt-1 truncate">
                <MapPin class="w-3.5 h-3.5 shrink-0 text-(--text-muted)" />
                <span class="truncate">{{ svc.locationType === 'mobile' || svc.isLiveLocation ? 'Vị trí hiện tại trên bản đồ' : svc.address }}</span>
              </div>

            </div>
          </div>
        </article>
      </div>
    </aside>
  </Transition>
</template>

<style scoped>
aside{box-shadow:var(--shadow-card);border-radius:var(--radius-md)}
button:focus-visible,article:focus-visible{outline:2px solid var(--color-primary);outline-offset:-2px}

/* Hiệu ứng trượt Drawer mượt mà */
.drawer-slide-enter-active,
.drawer-slide-leave-active {
  transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.35s ease;
}

.drawer-slide-enter-from,
.drawer-slide-leave-to {
  transform: translateX(-105%);
  opacity: 0;
}
</style>

<script setup lang="ts">
/**
 * ServicesResultsDrawer.vue — Panel danh sách dịch vụ tìm kiếm và theo bán kính
 * Thiết kế chuẩn Design System LOCA:
 * - Dạng Drawer nổi bên trái bản đồ (Frosted Glassmorphism)
 * - Tương tác 2 chiều với Marker trên bản đồ (Hover/Click -> Fly to marker & open popup)
 * - Hiển thị badge danh mục theo màu và icon chuẩn hóa
 */
import {serviceStatus} from '../../utils/service-status'
import { computed, ref } from 'vue'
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
  errorMessage?: string | null
  selectedServiceId?: string | null
  activeCategory?: string
  currentRadius?: number | null
  searchKeyword?: string
  isBottomPanelOpen?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  isLoading: false,
  errorMessage: null,
  selectedServiceId: null,
  activeCategory: 'all',
  currentRadius: 1.0,
  searchKeyword: '',
  isBottomPanelOpen: false,
})

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'retry'): void
  (e: 'select-service', service: NearbyServiceItem): void
  (e: 'clear-search'): void
  (e: 'change-radius', radiusKm: number): void
}>()

const brokenImages=ref<Record<string,boolean>>({})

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

        <!-- Lỗi tải danh sách dịch vụ -->
        <div
          v-else-if="errorMessage"
          role="alert"
          class="py-10 px-4 flex flex-col items-center justify-center text-center gap-2.5"
        >
          <h4 class="font-bold text-sm text-(--text-main)">Chưa tải được danh sách dịch vụ</h4>
          <p class="text-xs text-(--text-muted) max-w-xs leading-relaxed">
            {{ errorMessage }}
          </p>
          <button
            type="button"
            class="mt-1 px-3.5 py-2 rounded-lg text-xs font-semibold bg-(--color-primary) hover:bg-(--color-primary-hover) text-white cursor-pointer transition-colors"
            @click="emit('retry')"
          >
            Thử lại
          </button>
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
          <div class="result-identity">
            <img v-if="svc.avatarUrl && !brokenImages[svc.id]" :src="svc.avatarUrl" :alt="svc.name" @error="brokenImages[svc.id]=true" class="result-avatar"/>
            <div v-else class="result-avatar-empty" aria-label="Dịch vụ chưa có ảnh đại diện"><Store :size="23"/></div>
            <div class="result-heading"><h4>{{svc.name}}</h4><span class="result-category"><component :is="getCategoryConfig(svc.categorySlug).iconComponent" :size="13"/>{{getCategoryConfig(svc.categorySlug).shortName}}</span></div>
          </div>
          <p v-if="svc.description" class="result-summary">{{svc.description}}</p>
          <p class="result-address"><MapPin :size="13"/><span>{{svc.locationType==='mobile'||svc.isLiveLocation?'Vị trí hiện tại trên bản đồ':svc.address}}</span></p>
          <div class="result-footer"><span class="result-status"><i :class="{'is-open':serviceStatus(svc).accepting}"/>{{serviceStatus(svc).label}}</span><span v-if="svc.distanceMeters!==undefined" class="result-distance"><Navigation :size="12"/>{{formatDistance(svc.distanceMeters)}}</span></div>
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

<style scoped>
.map-results{width:360px!important;top:144px!important;border-radius:12px!important;box-shadow:0 4px 18px #0001!important}
.map-results-heading{padding:18px 20px!important}.map-results-heading h3{font-size:16px;font-weight:650}
.map-results .map-result-card{border:0!important;border-radius:0!important;box-shadow:none!important;padding:16px 8px!important;border-bottom:1px solid var(--border-subtle)!important;background:transparent}
.map-results .map-result-card[aria-pressed=true]{background:var(--bg-surface-subtle)!important;box-shadow:inset 3px 0 var(--map-primary-text)!important}
.result-avatar-empty{width:56px;height:56px;flex:none;border-radius:8px;display:grid;place-items:center;background:var(--bg-surface-subtle);color:var(--text-muted)}
.map-result-card img{width:56px;height:56px;border:0}.map-result-card h4{font-size:14px;line-height:20px}.map-result-card p{line-height:18px}
@media(max-width:767px){.map-results{top:180px!important;max-height:calc(100dvh - 200px)}}
</style>

<style scoped>
.result-identity{display:flex;align-items:center;gap:12px}.result-heading{min-width:0}.result-heading h4{font-size:15px;line-height:21px;font-weight:650;color:var(--text-main);margin:0}.result-category{display:flex;align-items:center;gap:5px;margin-top:5px;color:var(--text-muted);font-size:11px}.result-summary{font-size:12px;line-height:18px;color:var(--text-muted);margin:12px 0 8px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.result-address{display:flex;align-items:flex-start;gap:5px;font-size:12px;color:var(--text-muted);line-height:18px}.result-address svg{flex:none;margin-top:2px}.result-footer{display:flex;align-items:center;justify-content:space-between;margin-top:12px;font-size:11px;color:var(--text-muted)}.result-status,.result-distance{display:flex;align-items:center;gap:5px}.result-status i{width:5px;height:5px;border-radius:50%;background:var(--text-muted)}.result-status i.is-open{background:var(--map-primary-text)}.result-distance{font-weight:600;color:var(--text-main)}.result-avatar{object-fit:cover;border-radius:8px;flex:none}
</style>

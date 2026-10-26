<script setup lang="ts">
/**
 * NavigationHudBar.vue — Khung điều hướng nổi phía dưới màn hình (Bottom Navigation Panel)
 * Thay thế vị trí của phần chi tiết dịch vụ (ServiceDetailBottomPanel) khi đang trong phiên chỉ đường.
 * Chuẩn Design System LOCA:
 * - Dock ở phía dưới màn hình (bottom-3 sm:bottom-4), căn giữa màn hình với hiệu ứng trượt mượt mà
 * - Frosted Glassmorphism sang trọng (bg-surface/95, backdrop-blur-2xl, border-subtle, shadow-2xl)
 * - Tương phản cao, tự động thích ứng chế độ Sáng / Tối (Dark / Light mode)
 * - Hiển thị tên dịch vụ đích, địa chỉ, loại hình (Lưu động / Cố định)
 * - Chỉ số cự ly (km/m) và thời gian dự kiến (phút) to rõ, dễ quan sát khi di chuyển
 * - Bộ chuyển đổi phương tiện Xe máy / Ô tô trực quan dạng Pill tabs
 * - Cảnh báo cự ly gần (<100m) sinh động với hiệu ứng tiếp cận
 * - Nút "Dừng chỉ đường" nổi bật và nút "Google Maps" tiện lợi
 */
import { computed } from 'vue'
import {useLiveAddress} from '../../utils/live-address'
import {
  X,
  Bike,
  Car,
  Radio,
  MapPin,
  CheckCircle2,
  Loader2,
  ExternalLink,
} from 'lucide-vue-next'
import type { NavigationSessionState } from '../../services/navigation.service'
import type { NearbyServiceItem } from '../../services/service.service'
import { getCategoryConfig } from '../../constants/categories'

interface Props {
  session: NavigationSessionState
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (e: 'stop'): void
  (e: 'switch-vehicle', vehicle: 'bike' | 'car'): void
  (e: 'navigate-external', service: NearbyServiceItem): void
}>()

const isMobileService = computed(() => {
  return props.session.service?.locationType === 'mobile' || props.session.service?.isLiveLocation === true
})

const liveAddress=useLiveAddress(()=>({id:props.session.service?.id || '',point:props.session.service?.isLiveLocation && Number.isFinite(props.session.service.longitude) && Number.isFinite(props.session.service.latitude) ? [props.session.service.longitude,props.session.service.latitude] : null,enabled:props.session.isActive && isMobileService.value}));
const displayAddress=computed(()=>isMobileService.value ? liveAddress.address.value || liveAddress.message.value || (liveAddress.loading.value?'Đang cập nhật địa chỉ…':'Vị trí hiện tại trên bản đồ') : props.session.service?.address || '');
const catConfig = computed(() => {
  if (!props.session.service) return null
  return getCategoryConfig(props.session.service.categorySlug)
})

function handleStop() {
  emit('stop')
}

function handleSwitch(vehicle: 'bike' | 'car') {
  emit('switch-vehicle', vehicle)
}

function handleExternal() {
  if (props.session.service) {
    emit('navigate-external', props.session.service)
  }
}
</script>

<template>
  <Transition name="bottom-hud-slide">
    <div
      v-if="session.isActive"
      class="map-navigation-hud fixed bottom-3 sm:bottom-4 left-0 right-0 z-40 pointer-events-none flex justify-center px-3 sm:px-4 select-none"
    >
      <div
        :class="[
          'pointer-events-auto w-full max-w-165 flex flex-col p-3.5 sm:p-4 rounded-2xl bg-(--bg-surface)/95 backdrop-blur-2xl border shadow-2xl transition-all duration-300',
          session.isNearApproach
            ? 'border-emerald-500/60 shadow-emerald-500/20 ring-2 ring-emerald-500/30'
            : 'border-(--border-subtle) shadow-black/30',
        ]"
        role="region"
        aria-label="Bảng điều hướng hành trình"
      >
        <!-- HÀNG TRÊN: TÊN ĐÍCH ĐẾN, BADGE, ĐỊA CHỈ & NÚT DỪNG -->
        <div class="flex items-center justify-between gap-3 pb-2.5 border-b border-(--border-subtle)/60">
          <div class="flex items-center gap-2.5 min-w-0">
            <!-- Icon nhận diện loại dịch vụ -->
            <div
              :class="[
                'w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-white shadow-sm transition-transform',
                isMobileService ? 'bg-amber-500 shadow-amber-500/25' : 'bg-[#0F6E56] shadow-[#0F6E56]/25',
              ]"
            >
              <Radio v-if="isMobileService" class="w-4.5 h-4.5 animate-pulse" />
              <MapPin v-else class="w-4.5 h-4.5" />
            </div>

            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-xs sm:text-sm font-bold text-(--text-main) truncate max-w-65 sm:max-w-95 block">
                  {{ session.service?.name || 'Điểm dịch vụ' }}
                </span>
                <span
                  v-if="isMobileService"
                  class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0 border border-amber-500/30 flex items-center gap-1"
                >
                  <span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping"></span>
                  Lưu động
                </span>
                <span
                  v-else-if="catConfig"
                  class="px-2 py-0.5 rounded-full text-[10px] font-semibold text-white shrink-0"
                  :style="{ backgroundColor: catConfig.color }"
                >
                  {{ catConfig.shortName }}
                </span>
              </div>
              <span v-if="displayAddress" class="text-[11px] text-(--text-muted) truncate block mt-0.5" :title="displayAddress">
                {{ displayAddress }}
              </span>
            </div>
          </div>

          <!-- NÚT DỪNG ĐIỀU HƯỚNG NHANH -->
          <button
            type="button"
            class="px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 transition-colors border border-rose-500/25 shrink-0 cursor-pointer text-xs font-bold"
            title="Dừng điều hướng"
            @click="handleStop"
          >
            <X class="w-3.5 h-3.5" />
            <span class="hidden sm:inline">Dừng</span>
          </button>
        </div>

        <!-- HÀNG GIỮA: CHỈ SỐ ETA (THỜI GIAN, KHOẢNG CÁCH) & BỘ CHỌN PHƯƠNG TIỆN -->
        <div class="flex items-center justify-between gap-3 pt-3">
          <!-- Khối chỉ số Thời gian & Quãng đường -->
          <div class="flex items-baseline gap-2 sm:gap-3 min-w-0">
            <div v-if="session.isLoading" class="flex items-center gap-2 text-xs sm:text-sm text-(--text-muted) py-1">
              <Loader2 class="w-4 h-4 animate-spin text-[#0F6E56]" />
              <span class="font-medium">Đang tối ưu lộ trình...</span>
            </div>
            <template v-else>
              <div class="flex items-baseline gap-1">
                <span class="text-2xl sm:text-3xl font-black text-[#0F6E56] dark:text-emerald-400 leading-none tracking-tight">
                  {{ session.durationText ? session.durationText.split(' ')[0] : '--' }}
                </span>
                <span class="text-xs sm:text-sm font-bold text-(--text-muted)">
                  {{ session.durationText ? session.durationText.split(' ').slice(1).join(' ') : 'phút' }}
                </span>
              </div>
              <span class="text-(--border-subtle) font-bold text-base">•</span>
              <div class="flex items-baseline gap-1">
                <span class="text-base sm:text-lg font-extrabold text-(--text-main)">
                  {{ session.distanceText || '-- km' }}
                </span>
              </div>
            </template>
          </div>

          <!-- Nhóm chọn phương tiện di chuyển & Nút Google Maps -->
          <div class="flex items-center gap-2 shrink-0">
            <!-- Nhóm chọn phương tiện -->
            <div class="flex items-center bg-(--bg-surface-subtle) p-0.5 rounded-xl border border-(--border-subtle)">
              <!-- Nút Xe máy -->
              <button
                type="button"
                :class="[
                  'flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer',
                  session.vehicle === 'bike'
                    ? 'bg-[#0F6E56] text-white shadow-xs'
                    : 'text-(--text-muted) hover:text-(--text-main)',
                ]"
                :disabled="session.isLoading"
                @click="handleSwitch('bike')"
              >
                <Bike class="w-3.5 h-3.5" />
                <span class="hidden sm:inline">Xe máy</span>
              </button>

              <!-- Nút Ô tô -->
              <button
                type="button"
                :class="[
                  'flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer',
                  session.vehicle === 'car'
                    ? 'bg-[#0F6E56] text-white shadow-xs'
                    : 'text-(--text-muted) hover:text-(--text-main)',
                ]"
                :disabled="session.isLoading"
                @click="handleSwitch('car')"
              >
                <Car class="w-3.5 h-3.5" />
                <span class="hidden sm:inline">Ô tô</span>
              </button>
            </div>

            <!-- Nút Bản đồ ngoài (Google Maps) -->
            <button
              type="button"
              class="w-8 h-8 rounded-xl flex items-center justify-center bg-(--bg-surface-subtle) hover:bg-(--border-subtle)/40 text-(--text-muted) hover:text-(--text-main) border border-(--border-subtle) transition-colors cursor-pointer"
              title="Mở bằng Google Maps"
              @click="handleExternal"
            >
              <ExternalLink class="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <!-- THÔNG BÁO CỰ LY GẦN (<100m) HOẶC DỊCH VỤ LƯU ĐỘNG LIVE -->
        <div
          v-if="session.isNearApproach"
          class="mt-2.5 pt-2 border-t border-emerald-500/20 flex items-center justify-between gap-2 text-xs text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-500/10 px-3 py-1.5 rounded-xl"
        >
          <div class="flex items-center gap-1.5 min-w-0">
            <CheckCircle2 class="w-4 h-4 text-emerald-500 shrink-0" />
            <span class="truncate">Bạn đã đến rất gần điểm đến (khoảng cách &lt; 100m)</span>
          </div>
          <span class="font-mono text-emerald-700 dark:text-emerald-300 font-black shrink-0">
            {{ session.distanceMeters }} m
          </span>
        </div>
        <div
          v-else-if="isMobileService"
          class="mt-2.5 pt-2 border-t border-amber-500/20 flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400 font-medium bg-amber-500/10 px-3 py-1.5 rounded-xl"
        >
          <Radio class="w-3.5 h-3.5 animate-pulse text-amber-500 shrink-0" />
          <span class="truncate">Lộ trình tự động bám sát theo vị trí xe di chuyển thời gian thực</span>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.bottom-hud-slide-enter-active,
.bottom-hud-slide-leave-active {
  transition: all 0.35s cubic-bezier(0.16, 1, 0.3, 1);
}

.bottom-hud-slide-enter-from,
.bottom-hud-slide-leave-to {
  opacity: 0;
  transform: translateY(28px) scale(0.97);
}
</style>

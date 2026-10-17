<script setup lang="ts">
/**
 * NavigationHudBar.vue — Thanh HUD điều hướng nổi trên đỉnh bản đồ
 * Chuẩn Design System LOCA:
 * - Giao diện Frosted Glassmorphism bo cong hiện đại (rounded-2xl)
 * - Tương phản cao, hỗ trợ cả giao diện Sáng / Tối
 * - Hiển thị Thời gian (phút), Khoảng cách (km/m), Tên dịch vụ
 * - Chuyển đổi phương tiện Xe máy / Ô tô
 * - Trạng thái cự ly gần (<100m) với badge sinh động
 * - Nút Hủy điều hướng tiện lợi
 */
import { computed } from 'vue'
import {
  X,
  Bike,
  Car,
  Radio,
  MapPin,
  CheckCircle2,
  Loader2,
} from 'lucide-vue-next'
import type { NavigationSessionState } from '../../services/navigation.service'

interface Props {
  session: NavigationSessionState
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (e: 'stop'): void
  (e: 'switch-vehicle', vehicle: 'bike' | 'car'): void
}>()

const isMobileService = computed(() => {
  return props.session.service?.locationType === 'mobile'
})
</script>

<template>
  <Transition name="hud-slide-down">
    <div
      v-if="session.isActive"
      class="fixed top-20 sm:top-22 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-130 sm:max-w-[calc(100vw-32px)] z-40 pointer-events-auto select-none"
    >
      <div
        :class="[
          'flex flex-col p-3 rounded-2xl bg-(--bg-surface)/95 backdrop-blur-2xl border shadow-2xl transition-all duration-300',
          session.isNearApproach
            ? 'border-emerald-500/60 shadow-emerald-500/15 ring-2 ring-emerald-500/30'
            : 'border-(--border-subtle) shadow-black/25',
        ]"
      >
        <!-- HÀNG TRÊN: TÊN DỊCH VỤ & NÚT THOÁT -->
        <div class="flex items-center justify-between gap-2 pb-2 border-b border-(--border-subtle)/50">
          <div class="flex items-center gap-2 min-w-0">
            <!-- Icon nhận diện loại dịch vụ -->
            <div
              :class="[
                'w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-white shadow-sm',
                isMobileService ? 'bg-amber-500' : 'bg-[#0F6E56]',
              ]"
            >
              <Radio v-if="isMobileService" class="w-4 h-4 animate-pulse" />
              <MapPin v-else class="w-4 h-4" />
            </div>

            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="text-xs font-bold text-(--text-main) truncate block">
                  {{ session.service?.name || 'Điểm dịch vụ' }}
                </span>
                <span
                  v-if="isMobileService"
                  class="px-1.5 py-0.2 rounded text-[9.5px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0 border border-amber-500/30"
                >
                  Lưu động
                </span>
              </div>
              <span class="text-[10.5px] text-(--text-muted) truncate block">
                {{ session.service?.address || 'Cần Thơ' }}
              </span>
            </div>
          </div>

          <!-- NÚT DỪNG / THOÁT ĐIỀU HƯỚNG -->
          <button
            type="button"
            class="w-7 h-7 rounded-lg flex items-center justify-center bg-(--bg-surface-subtle) hover:bg-rose-500/15 text-(--text-muted) hover:text-rose-500 transition-colors border border-(--border-subtle) shrink-0 cursor-pointer"
            title="Dừng điều hướng"
            @click="emit('stop')"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <!-- HÀNG DƯỚI: THỜI GIAN, KHOẢNG CÁCH & ĐỔI PHƯƠNG TIỆN -->
        <div class="flex items-center justify-between pt-2.5">
          <!-- Khối chỉ số Thời gian & Quãng đường -->
          <div class="flex items-baseline gap-2.5">
            <div v-if="session.isLoading" class="flex items-center gap-1.5 text-xs text-(--text-muted)">
              <Loader2 class="w-3.5 h-3.5 animate-spin text-[#0F6E56]" />
              <span>Đang tính lộ trình...</span>
            </div>
            <template v-else>
              <div class="flex items-baseline gap-1">
                <span class="text-xl sm:text-2xl font-black text-[#0F6E56] leading-none">
                  {{ session.durationText ? session.durationText.split(' ')[0] : '--' }}
                </span>
                <span class="text-xs font-semibold text-(--text-muted)">
                  {{ session.durationText ? session.durationText.split(' ').slice(1).join(' ') : 'phút' }}
                </span>
              </div>
              <span class="text-(--border-subtle)">•</span>
              <span class="text-xs sm:text-sm font-bold text-(--text-main)">
                {{ session.distanceText || '-- km' }}
              </span>
            </template>
          </div>

          <!-- Nhóm chọn phương tiện di chuyển -->
          <div class="flex items-center bg-(--bg-surface-subtle) p-0.5 rounded-xl border border-(--border-subtle) shrink-0">
            <!-- Nút Xe máy -->
            <button
              type="button"
              :class="[
                'flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer',
                session.vehicle === 'bike'
                  ? 'bg-[#0F6E56] text-white shadow-xs'
                  : 'text-(--text-muted) hover:text-(--text-main)',
              ]"
              :disabled="session.isLoading"
              @click="emit('switch-vehicle', 'bike')"
            >
              <Bike class="w-3.5 h-3.5" />
              <span class="hidden sm:inline">Xe máy</span>
            </button>

            <!-- Nút Ô tô -->
            <button
              type="button"
              :class="[
                'flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer',
                session.vehicle === 'car'
                  ? 'bg-[#0F6E56] text-white shadow-xs'
                  : 'text-(--text-muted) hover:text-(--text-main)',
              ]"
              :disabled="session.isLoading"
              @click="emit('switch-vehicle', 'car')"
            >
              <Car class="w-3.5 h-3.5" />
              <span class="hidden sm:inline">Ô tô</span>
            </button>
          </div>
        </div>

        <!-- THÔNG BÁO CỰ LY GẦN (<100m) -->
        <div
          v-if="session.isNearApproach"
          class="mt-2.5 pt-2 border-t border-emerald-500/20 flex items-center justify-between gap-2 text-xs text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-500/10 px-2.5 py-1.5 rounded-lg"
        >
          <div class="flex items-center gap-1.5">
            <CheckCircle2 class="w-4 h-4 text-emerald-500 shrink-0" />
            <span>Bạn đã đến rất gần cơ sở (khoảng cách &lt; 100m)</span>
          </div>
          <span class="font-mono text-emerald-700 dark:text-emerald-300">
            {{ session.distanceMeters }} m
          </span>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.hud-slide-down-enter-active,
.hud-slide-down-leave-active {
  transition: all 0.35s cubic-bezier(0.16, 1, 0.3, 1);
}

.hud-slide-down-enter-from,
.hud-slide-down-leave-to {
  opacity: 0;
  transform: translateY(-20px) scale(0.96);
}
</style>

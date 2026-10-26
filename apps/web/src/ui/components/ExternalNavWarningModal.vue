<script setup lang="ts">
/**
 * ExternalNavWarningModal.vue — Hộp thoại cảnh báo rủi ro khi điều hướng bằng ứng dụng ngoài cho Dịch vụ Di động
 * Chuẩn Design System LOCA:
 * - Hộp thoại Modal nổi căn giữa màn hình với phông nền mờ backdrop-blur
 * - Phù hợp nhận diện thương hiệu với icon cảnh báo nổi bật
 * - Rõ ràng giữa 2 lựa chọn: Khuyên dùng LOCA In-App Real-time vs Vẫn mở Google Maps
 */
import { AlertTriangle, Navigation, ExternalLink, X } from 'lucide-vue-next'
import type { NearbyServiceItem } from '../../services/service.service'

interface Props {
  isOpen: boolean
  service: NearbyServiceItem | null
}

defineProps<Props>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'use-loca', service: NearbyServiceItem): void
  (e: 'proceed-external', service: NearbyServiceItem): void
}>()
</script>

<template>
  <Transition name="modal-fade">
    <div
      v-if="isOpen && service"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs pointer-events-auto"
      role="dialog"
      aria-modal="true"
    >
      <div
        class="map-external-dialog relative w-full max-w-md p-6 rounded-2xl bg-(--bg-surface) border border-(--border-subtle) shadow-2xl shadow-black/40 flex flex-col gap-4 text-(--text-main) select-none"
      >
        <!-- NÚT ĐÓNG X -->
        <button
          type="button"
          class="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle) transition-colors cursor-pointer"
          aria-label="Đóng thông báo bản đồ ngoài"
          @click="emit('close')"
        >
          <X class="w-4 h-4" />
        </button>

        <!-- HEADER CẢNH BÁO -->
        <div class="flex items-center gap-3">
          <div class="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30">
            <AlertTriangle class="w-6 h-6" />
          </div>
          <div class="min-w-0">
            <h3 class="text-base font-bold text-(--text-main) leading-tight">
              Vị trí xe có thể thay đổi
            </h3>
            <p class="text-xs text-(--text-muted) truncate">
              {{ service.name }}
            </p>
          </div>
        </div>

        <p class="map-external-copy">Google Maps chỉ nhận vị trí xe tại thời điểm mở. Bạn có thể tiếp tục dùng LOCA để theo dõi vị trí mới khi xe di chuyển.</p>

        <!-- CÁC HÀNH ĐỘNG LỰA CHỌN -->
        <div class="flex flex-col gap-2 pt-1">
          <!-- Nút khuyến khích: Điều hướng LOCA -->
          <button
            type="button"
            class="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-[#0F6E56] hover:bg-[#08503E] shadow-sm hover:shadow-md transition-all cursor-pointer"
            @click="emit('use-loca', service)"
          >
            <Navigation class="w-4 h-4" />
            <span>Theo dõi trên LOCA</span>
          </button>

          <!-- Nút phụ: Vẫn mở ứng dụng ngoài -->
          <button
            type="button"
            class="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-(--text-muted) hover:text-(--text-main) bg-(--bg-surface-subtle) hover:bg-(--border-subtle)/40 border border-(--border-subtle) transition-all cursor-pointer"
            @click="emit('proceed-external', service)"
          >
            <ExternalLink class="w-3.5 h-3.5" />
            <span>Mở Google Maps</span>
          </button>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.modal-fade-enter-active,
.modal-fade-leave-active {
  transition: opacity 0.25s ease;
}
.modal-fade-enter-from,
.modal-fade-leave-to {
  opacity: 0;
}
</style>

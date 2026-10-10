<script setup lang="ts">
/**
 * ActionModal.vue — Custom Popup / Dialog thông báo và xác nhận chuẩn Design System
 * Sử dụng cho:
 *   - Thông báo thành công (Đăng ký dịch vụ, cập nhật thông tin)
 *   - Xác nhận hành động (Hủy yêu cầu, xóa dịch vụ)
 *   - Thông báo cảnh báo / lỗi
 */
import { computed } from 'vue'
import {
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Info,
  Loader2,
  X,
} from 'lucide-vue-next'

const props = withDefaults(
  defineProps<{
    isOpen: boolean
    type?: 'success' | 'confirm' | 'danger' | 'info'
    title: string
    message: string
    confirmText?: string
    cancelText?: string
    isLoading?: boolean
    showCancel?: boolean
  }>(),
  {
    type: 'success',
    confirmText: 'Xác nhận',
    cancelText: 'Hủy bỏ',
    isLoading: false,
    showCancel: undefined,
  },
)

const emit = defineEmits<{
  (e: 'confirm'): void
  (e: 'cancel'): void
  (e: 'close'): void
}>()

const isCancelVisible = computed(() => {
  if (props.showCancel !== undefined) return props.showCancel
  return props.type === 'confirm' || props.type === 'danger'
})

function handleOverlayClick(e: MouseEvent) {
  if (e.target === e.currentTarget && !props.isLoading) {
    emit('close')
  }
}
</script>

<template>
  <Transition
    enter-active-class="transition duration-200 ease-out"
    enter-from-class="opacity-0"
    enter-to-class="opacity-100"
    leave-active-class="transition duration-150 ease-in"
    leave-from-class="opacity-100"
    leave-to-class="opacity-0"
  >
    <div
      v-if="isOpen"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      @click="handleOverlayClick"
    >
      <Transition
        enter-active-class="transition duration-200 ease-out"
        enter-from-class="opacity-0 scale-95 translate-y-2"
        enter-to-class="opacity-100 scale-100 translate-y-0"
        leave-active-class="transition duration-150 ease-in"
        leave-from-class="opacity-100 scale-100 translate-y-0"
        leave-to-class="opacity-0 scale-95 translate-y-2"
      >
        <div
          v-if="isOpen"
          class="relative w-full max-w-md bg-(--bg-surface) border border-(--border-subtle) rounded-xl shadow-2xl p-6 text-(--text-main) overflow-hidden"
          role="dialog"
          aria-modal="true"
        >
          <!-- Nút đóng góc phải -->
          <button
            v-if="!isLoading"
            type="button"
            @click="emit('close')"
            class="absolute top-4 right-4 p-1.5 rounded-lg text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle) transition-colors cursor-pointer"
            aria-label="Đóng"
          >
            <X class="w-4 h-4" />
          </button>

          <!-- Thân Modal -->
          <div class="flex flex-col sm:flex-row items-center sm:items-start gap-4">
            <!-- Icon nhận diện -->
            <div class="shrink-0">
              <div
                v-if="type === 'success'"
                class="w-12 h-12 rounded-full flex items-center justify-center bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-900/60 text-[#0F6E56]"
              >
                <CheckCircle2 class="w-6 h-6 stroke-[2.2]" />
              </div>

              <div
                v-else-if="type === 'confirm'"
                class="w-12 h-12 rounded-full flex items-center justify-center bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900/60 text-amber-600 dark:text-amber-400"
              >
                <AlertTriangle class="w-6 h-6 stroke-[2.2]" />
              </div>

              <div
                v-else-if="type === 'danger'"
                class="w-12 h-12 rounded-full flex items-center justify-center bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400"
              >
                <AlertCircle class="w-6 h-6 stroke-[2.2]" />
              </div>

              <div
                v-else
                class="w-12 h-12 rounded-full flex items-center justify-center bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-900/60 text-sky-600 dark:text-sky-400"
              >
                <Info class="w-6 h-6 stroke-[2.2]" />
              </div>
            </div>

            <!-- Nội dung văn bản -->
            <div class="flex-1 text-center sm:text-left space-y-1.5 pt-0.5">
              <h3 class="text-base sm:text-lg font-bold text-(--text-main) leading-snug">
                {{ title }}
              </h3>
              <p class="text-xs sm:text-sm text-(--text-muted) leading-relaxed">
                {{ message }}
              </p>
            </div>
          </div>

          <!-- Khu vực Nút bấm hành động -->
          <div class="mt-6 flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5 pt-2">
            <button
              v-if="isCancelVisible"
              type="button"
              :disabled="isLoading"
              @click="emit('cancel')"
              class="w-full sm:w-auto px-4 py-2.5 rounded-lg border border-(--border-subtle) text-xs sm:text-sm font-semibold text-(--text-main) hover:bg-(--bg-surface-subtle) active:scale-95 transition-all cursor-pointer disabled:opacity-50"
            >
              {{ cancelText }}
            </button>

            <button
              type="button"
              :disabled="isLoading"
              @click="emit('confirm')"
              class="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-xs sm:text-sm font-bold text-white shadow-xs active:scale-95 transition-all cursor-pointer disabled:opacity-50"
              :class="[
                type === 'danger'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-[#0F6E56] hover:bg-[#08503E]',
              ]"
            >
              <Loader2 v-if="isLoading" class="w-4 h-4 animate-spin" />
              <span>{{ confirmText }}</span>
            </button>
          </div>
        </div>

      </Transition>
    </div>
  </Transition>
</template>

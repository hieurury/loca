<script setup lang="ts">
/**
 * ConfirmDialog.vue — Hộp thoại xác nhận thao tác tối giản
 * Sử dụng màu sắc thương hiệu Teal 600 / Coral 400, viền phẳng, không bóng bẩy
 */
import { computed, onMounted, onUnmounted } from 'vue'
import {
  AlertTriangle,
  Info,
  XCircle,
  CheckCircle2,
  Lock,
  Unlock,
  Loader2,
  X,
} from 'lucide-vue-next'

type DialogVariant = 'danger' | 'warning' | 'info' | 'success'

interface Props {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  confirmDisabled?: boolean
  cancelLabel?: string
  variant?: DialogVariant
  iconType?: 'default' | 'lock' | 'unlock' | 'approve' | 'reject'
  loading?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  confirmLabel: 'Xác nhận',
  cancelLabel: 'Hủy bỏ',
  variant: 'warning',
  iconType: 'default',
  loading: false,
})

const emit = defineEmits<{
  confirm: []
  cancel: []
}>()

const iconComponent = computed(() => {
  if (props.iconType === 'lock') return Lock
  if (props.iconType === 'unlock') return Unlock
  if (props.iconType === 'approve') return CheckCircle2
  if (props.iconType === 'reject') return XCircle

  if (props.variant === 'danger') return XCircle
  if (props.variant === 'success') return CheckCircle2
  if (props.variant === 'info') return Info
  return AlertTriangle
})

const variantStyles = computed(() => {
  switch (props.variant) {
    case 'danger':
      return {
        iconBg: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400',
        confirmBtn: 'bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white',
      }
    case 'success':
      return {
        iconBg: 'bg-teal-50 text-[#11695D] dark:bg-teal-950/40 dark:text-teal-400',
        confirmBtn: 'bg-[#11695D] hover:bg-[#0B5148] active:scale-98 text-white',
      }
    case 'info':
      return {
        iconBg: 'bg-teal-50 text-[#11695D] dark:bg-teal-950/40 dark:text-teal-400',
        confirmBtn: 'bg-[#11695D] hover:bg-[#0B5148] active:scale-98 text-white',
      }
    case 'warning':
    default:
      return {
        iconBg: 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400',
        confirmBtn: 'bg-amber-800 hover:bg-amber-900 active:scale-98 text-white',
      }
  }
})

function handleKeydown(e: KeyboardEvent) {
  if (props.open && e.key === 'Escape' && !props.loading) {
    emit('cancel')
  }
}

onMounted(() => window.addEventListener('keydown', handleKeydown))
onUnmounted(() => window.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <Teleport to="body">
    <Transition name="confirm-modal">
      <div
        v-if="open"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="title"
      >
        <!-- Backdrop mờ nhẹ tối giản -->
        <div
          class="fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity"
          @click="!loading && emit('cancel')"
        />

        <!-- Panel hộp thoại -->
        <div
          class="relative w-full max-w-md overflow-hidden rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-lg p-6 z-10"
        >
          <!-- Nút Đóng -->
          <button
            v-if="!loading"
            type="button"
            class="absolute top-4 right-4 p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
            aria-label="Đóng"
            @click="emit('cancel')"
          >
            <X class="w-4 h-4" />
          </button>

          <!-- Icon & Tiêu đề -->
          <div class="flex items-start gap-3.5">
            <div
              :class="[
                'w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border border-black/5 dark:border-white/5',
                variantStyles.iconBg,
              ]"
            >
              <component :is="iconComponent" class="w-5 h-5" />
            </div>

            <div class="flex-1 pt-0.5 pr-6">
              <h3 class="text-base font-semibold text-[var(--text-main)]">
                {{ title }}
              </h3>
              <p class="mt-1.5 text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
                {{ message }}
              </p>
            </div>
          </div>

          <!-- Slot bổ sung -->
          <div v-if="$slots.default" class="mt-4">
            <slot />
          </div>

          <!-- Các nút hành động -->
          <div class="flex items-center justify-end gap-2.5 mt-6 pt-3 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              :disabled="loading"
              class="px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] disabled:opacity-50 transition-colors cursor-pointer"
              @click="emit('cancel')"
            >
              {{ cancelLabel }}
            </button>
            <button
              type="button"
              :disabled="loading || confirmDisabled"
              :class="[
                'inline-flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm font-medium rounded-lg disabled:opacity-50 transition-colors cursor-pointer',
                variantStyles.confirmBtn,
              ]"
              @click="emit('confirm')"
            >
              <Loader2 v-if="loading" class="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>{{ loading ? 'Đang thực hiện...' : confirmLabel }}</span>
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.confirm-modal-enter-active,
.confirm-modal-leave-active {
  transition: opacity 0.15s ease-out, transform 0.15s ease-out;
}

.confirm-modal-enter-from,
.confirm-modal-leave-to {
  opacity: 0;
  transform: scale(0.98);
}
</style>

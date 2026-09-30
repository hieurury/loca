<script setup lang="ts">
/**
 * ConfirmDialog.vue — Dialog xác nhận bắt buộc trước mọi hành động có tác động dữ liệu
 * Theo SRS: approve, reject, lock, unlock đều phải qua component này.
 */
import { computed } from 'vue'
import { AlertTriangle, Info, XCircle } from 'lucide-vue-next'

interface Props {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'danger' | 'warning' | 'info'
  loading?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  confirmLabel: 'Xác nhận',
  cancelLabel: 'Hủy',
  variant: 'warning',
  loading: false,
})

const emit = defineEmits<{
  confirm: []
  cancel: []
}>()

const icon = computed(() => {
  if (props.variant === 'danger') return XCircle
  if (props.variant === 'info') return Info
  return AlertTriangle
})

const iconColor = computed(() => {
  if (props.variant === 'danger') return 'text-red-500'
  if (props.variant === 'info') return 'text-blue-500'
  return 'text-yellow-500'
})

const confirmBtnStyle = computed(() => {
  if (props.variant === 'danger') return 'bg-red-600 hover:bg-red-700 text-white'
  if (props.variant === 'info') return 'bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white'
  return 'bg-yellow-500 hover:bg-yellow-600 text-white'
})
</script>

<template>
  <Teleport to="body">
    <Transition name="dialog-fade">
      <div
        v-if="open"
        class="fixed inset-0 z-[9999] flex items-center justify-center p-4"
        @click.self="!loading && emit('cancel')"
      >
        <!-- Backdrop -->
        <div class="absolute inset-0 bg-black/50 backdrop-blur-sm" />

        <!-- Dialog panel -->
        <div
          class="relative w-full max-w-md rounded-[var(--radius-lg)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-dropdown)] p-6"
          style="animation: dialog-in 0.2s cubic-bezier(0.4, 0, 0.2, 1)"
        >
          <!-- Icon + Title -->
          <div class="flex items-start gap-4 mb-4">
            <div class="shrink-0 mt-0.5">
              <component :is="icon" :class="['w-6 h-6', iconColor]" />
            </div>
            <div>
              <h3 class="text-base font-semibold text-[var(--text-main)]">{{ title }}</h3>
              <p class="mt-1 text-sm text-[var(--text-muted)] leading-relaxed">{{ message }}</p>
            </div>
          </div>

          <!-- Actions -->
          <div class="flex justify-end gap-3 mt-6">
            <button
              :disabled="loading"
              class="px-4 py-2 text-sm font-medium rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] disabled:opacity-50 admin-transition"
              @click="emit('cancel')"
            >
              {{ cancelLabel }}
            </button>
            <button
              :disabled="loading"
              :class="['px-4 py-2 text-sm font-medium rounded-[var(--radius-sm)] disabled:opacity-60 admin-transition', confirmBtnStyle]"
              @click="emit('confirm')"
            >
              <span v-if="loading" class="inline-flex items-center gap-2">
                <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                </svg>
                Đang xử lý...
              </span>
              <span v-else>{{ confirmLabel }}</span>
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.dialog-fade-enter-active,
.dialog-fade-leave-active {
  transition: opacity 0.2s;
}
.dialog-fade-enter-from,
.dialog-fade-leave-to {
  opacity: 0;
}

@keyframes dialog-in {
  from {
    opacity: 0;
    transform: scale(0.96) translateY(8px);
  }
  to {
    opacity: 1;
    transform: scale(1) translateY(0);
  }
}
</style>

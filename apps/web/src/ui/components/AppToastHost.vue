<script setup lang="ts">
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-vue-next'
import { dismissToast, toasts, type ToastKind } from '../../utils/toast'

const iconByType: Record<ToastKind, any> = {
  error: AlertCircle,
  warning: AlertTriangle,
  success: CheckCircle2,
  info: Info,
}
</script>

<template>
  <Teleport to="body">
    <section
      v-if="toasts.length"
      class="loca-toast-stack"
      aria-label="Thông báo hệ thống"
      aria-live="polite"
    >
      <TransitionGroup name="loca-toast">
        <div
          v-for="item in toasts"
          :key="`${item.id}:${item.pulseKey}`"
          class="loca-toast-card"
          :class="`is-${item.type}`"
          :role="item.type === 'error' || item.type === 'warning' ? 'alert' : 'status'"
        >
          <component :is="iconByType[item.type]" class="loca-toast-icon" :size="20" aria-hidden="true" />
          <div class="loca-toast-copy">
            <strong>{{ item.title }}</strong>
            <p>{{ item.message }}</p>
          </div>
          <button
            type="button"
            class="loca-toast-close"
            aria-label="Đóng thông báo"
            @click="dismissToast(item.id)"
          >
            <X :size="16" />
          </button>
        </div>
      </TransitionGroup>
    </section>
  </Teleport>
</template>

<style scoped>
.loca-toast-stack {
  position: fixed;
  top: max(18px, env(safe-area-inset-top));
  right: max(18px, env(safe-area-inset-right));
  z-index: 9999;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: min(380px, calc(100vw - 32px));
  pointer-events: none;
}

.loca-toast-card {
  pointer-events: auto;
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--bg-surface, #ffffff);
  color: var(--text-main, #1f2937);
  border: 1px solid var(--border-subtle, #e2e8f0);
  border-left: 4px solid var(--color-primary, #0f6e56);
  box-shadow: 0 14px 32px -8px rgb(15 23 42 / 24%), 0 2px 6px rgb(15 23 42 / 10%);
  animation: loca-toast-pop 0.24s cubic-bezier(0.16, 1, 0.3, 1);
}

.loca-toast-card.is-error {
  border-left-color: #dc2626;
  border-color: color-mix(in srgb, #dc2626 30%, var(--border-subtle, #e2e8f0));
}

.loca-toast-card.is-error .loca-toast-icon {
  color: #dc2626;
}

.loca-toast-card.is-warning {
  border-left-color: #d97706;
  border-color: color-mix(in srgb, #d97706 30%, var(--border-subtle, #e2e8f0));
}

.loca-toast-card.is-warning .loca-toast-icon {
  color: #d97706;
}

.loca-toast-card.is-success {
  border-left-color: var(--color-primary, #0f6e56);
}

.loca-toast-card.is-success .loca-toast-icon {
  color: var(--color-primary, #0f6e56);
}

.loca-toast-card.is-info .loca-toast-icon {
  color: var(--color-primary, #0f6e56);
}

.loca-toast-icon {
  flex: none;
  margin-top: 1px;
}

.loca-toast-copy {
  min-width: 0;
  flex: 1;
}

.loca-toast-copy strong {
  display: block;
  font-size: 13.5px;
  font-weight: 700;
  line-height: 1.35;
}

.loca-toast-copy p {
  margin: 3px 0 0;
  font-size: 13px;
  line-height: 1.45;
  color: var(--text-muted, #475569);
  overflow-wrap: anywhere;
}

.loca-toast-close {
  flex: none;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  margin: -4px -6px 0 0;
  border-radius: 6px;
  color: var(--text-muted, #64748b);
  cursor: pointer;
  background: transparent;
  border: 0;
}

.loca-toast-close:hover {
  background: var(--bg-surface-subtle, #f1f5f9);
  color: var(--text-main, #0f172a);
}

.loca-toast-enter-active,
.loca-toast-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.loca-toast-enter-from,
.loca-toast-leave-to {
  opacity: 0;
  transform: translateY(-10px) scale(0.97);
}

@keyframes loca-toast-pop {
  0% {
    opacity: 0;
    transform: translateY(-8px) scale(0.96);
  }
  70% {
    transform: translateY(0) scale(1.015);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@media (max-width: 640px) {
  .loca-toast-stack {
    left: 16px;
    right: 16px;
    width: auto;
  }
}

@media (prefers-reduced-motion: reduce) {
  .loca-toast-card,
  .loca-toast-enter-active,
  .loca-toast-leave-active {
    animation: none;
    transition: none;
  }
}
</style>

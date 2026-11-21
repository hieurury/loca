<script setup lang="ts">
import { Timer } from 'lucide-vue-next'
import { countdownClock } from '../../utils/delivery-presentation'

defineProps<{ seconds: number; duration: number; label: string; compact?: boolean }>()
</script>

<template>
  <div class="response-deadline" :class="{ compact, 'is-urgent': seconds <= 15 }"
    role="timer" :aria-label="label + ' còn lại'" aria-live="off">
    <Timer :size="compact ? 14 : 24" aria-hidden="true" />
    <div class="deadline-reading">
      <span>{{ seconds > 0 ? label : 'Đã hết thời gian' }}</span>
      <strong>{{ countdownClock(seconds) }}</strong>
    </div>
    <span v-if="!compact" class="deadline-unit">{{ seconds > 0 ? 'còn lại' : 'chờ cập nhật' }}</span>
    <progress v-if="!compact" :value="seconds" :max="duration" :aria-label="label" />
  </div>
</template>

<style scoped>
.response-deadline {
  --deadline-color: var(--map-primary-text, var(--color-primary));
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  padding: 16px;
  border: 1px solid var(--color-primary);
  border-radius: 12px;
  background: var(--bg-surface);
  color: var(--deadline-color);
  font-variant-numeric: tabular-nums;
}
.deadline-reading { display: grid; gap: 2px; }
.deadline-reading span, .deadline-unit { font-size: 12px; }
.deadline-reading strong { font-size: 34px; line-height: 1.15; letter-spacing: -.02em; }
.deadline-unit { margin-left: auto; }
progress { width: 100%; height: 5px; border: 0; border-radius: 4px; overflow: hidden; accent-color: var(--deadline-color); }
progress::-webkit-progress-bar { background: var(--bg-surface-subtle); }
progress::-webkit-progress-value { background: var(--deadline-color); }
.is-urgent { --deadline-color: #b42318; border-color: var(--deadline-color); }
:global(.dark) .is-urgent { --deadline-color: #ffb4ab; }
.compact { padding: 0; border: 0; background: transparent; gap: 6px; }
.compact .deadline-reading { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px; }
.compact .deadline-reading strong { font-size: 13px; letter-spacing: normal; }
</style>

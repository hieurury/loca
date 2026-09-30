<script setup lang="ts">
/**
 * StatusBadge.vue — Badge hiển thị trạng thái nhất quán trong toàn Admin
 */
import { computed } from 'vue'

type Variant = 'pending' | 'approved' | 'rejected' | 'active' | 'locked' | 'available' | 'busy' | 'inactive' | 'offline' | 'default'

interface Props {
  status: string
  variant?: Variant
  size?: 'sm' | 'md'
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'default',
  size: 'sm',
})

const config: Record<string, { label: string; cls: string }> = {
  pending:   { label: 'Chờ duyệt',    cls: 'bg-[var(--color-warning-subtle)] text-[var(--color-warning)]' },
  approved:  { label: 'Đã duyệt',     cls: 'bg-[var(--color-success-subtle)] text-[var(--color-success)]' },
  rejected:  { label: 'Bị từ chối',   cls: 'bg-[var(--color-danger-subtle)] text-[var(--color-danger)]' },
  active:    { label: 'Hoạt động',    cls: 'bg-[var(--color-success-subtle)] text-[var(--color-success)]' },
  locked:    { label: 'Đã khóa',      cls: 'bg-[var(--color-danger-subtle)] text-[var(--color-danger)]' },
  available: { label: 'Sẵn sàng',     cls: 'bg-[var(--color-success-subtle)] text-[var(--color-success)]' },
  busy:      { label: 'Đang bận',     cls: 'bg-[var(--color-warning-subtle)] text-[var(--color-warning)]' },
  inactive:  { label: 'Không hoạt động', cls: 'bg-[var(--bg-surface-subtle)] text-[var(--text-muted)]' },
  offline:   { label: 'Offline',      cls: 'bg-[var(--bg-surface-subtle)] text-[var(--text-disabled)]' },
  pending_verification: { label: 'Chờ xác thực', cls: 'bg-[var(--color-info-subtle)] text-[var(--color-info)]' },
  default:   { label: '',             cls: 'bg-[var(--bg-surface-subtle)] text-[var(--text-muted)]' },
}

const resolved = computed(() => config[props.status] ?? config['default'])
const sizeClass = computed(() => props.size === 'md' ? 'px-3 py-1 text-xs' : 'px-2 py-0.5 text-xs')
</script>

<template>
  <span :class="['inline-flex items-center rounded-full font-medium', sizeClass, resolved.cls]">
    {{ resolved.label || status }}
  </span>
</template>

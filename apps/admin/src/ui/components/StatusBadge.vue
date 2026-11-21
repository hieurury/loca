<script setup lang="ts">
/**
 * StatusBadge.vue — Badge trạng thái tối giản chuẩn Design System LOCA
 * Không emoji, không hiệu ứng nhấp nháy rườm rà, sử dụng màu đơn sắc và chấm chỉ báo phẳng
 */
import { computed } from 'vue'

interface Props {
  status: string
  label?: string
  size?: 'sm' | 'md'
  showDot?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  size: 'sm',
  showDot: true,
})

interface BadgeStyle {
  label: string
  bg: string
  text: string
  border: string
  dot: string
}

const config: Record<string, BadgeStyle> = {
  // Service Approval Status
  pending: {
    label: 'Chờ duyệt',
    bg: 'bg-amber-50 dark:bg-amber-950/40',
    text: 'text-amber-700 dark:text-amber-400',
    border: 'border-amber-200 dark:border-amber-900/50',
    dot: 'bg-amber-500',
  },
  approved: {
    label: 'Đã duyệt',
    bg: 'bg-emerald-50 dark:bg-emerald-950/40',
    text: 'text-emerald-700 dark:text-emerald-400',
    border: 'border-emerald-200 dark:border-emerald-900/50',
    dot: 'bg-emerald-500',
  },
  rejected: {
    label: 'Bị từ chối',
    bg: 'bg-rose-50 dark:bg-rose-950/40',
    text: 'text-rose-700 dark:text-rose-400',
    border: 'border-rose-200 dark:border-rose-900/50',
    dot: 'bg-rose-500',
  },
  suspended: {
    label: 'Đình chỉ',
    bg: 'bg-red-50 dark:bg-red-950/40',
    text: 'text-red-700 dark:text-red-400',
    border: 'border-red-200 dark:border-red-900/50',
    dot: 'bg-red-500',
  },
  // Operating Status
  available: {
    label: 'Hoạt động',
    bg: 'bg-emerald-50 dark:bg-emerald-950/40',
    text: 'text-emerald-700 dark:text-emerald-400',
    border: 'border-emerald-200 dark:border-emerald-900/50',
    dot: 'bg-emerald-500',
  },
  busy: {
    label: 'Bận',
    bg: 'bg-amber-50 dark:bg-amber-950/40',
    text: 'text-amber-700 dark:text-amber-400',
    border: 'border-amber-200 dark:border-amber-900/50',
    dot: 'bg-amber-500',
  },
  paused: {
    label: 'Tạm dừng',
    bg: 'bg-orange-50 dark:bg-orange-950/40',
    text: 'text-orange-700 dark:text-orange-400',
    border: 'border-orange-200 dark:border-orange-900/50',
    dot: 'bg-orange-500',
  },
  inactive: {
    label: 'Tạm ngưng',
    bg: 'bg-slate-100 dark:bg-slate-800',
    text: 'text-slate-600 dark:text-slate-400',
    border: 'border-slate-200 dark:border-slate-700',
    dot: 'bg-slate-400',
  },
  unactivated: {
    label: 'Chưa kích hoạt',
    bg: 'bg-slate-100 dark:bg-slate-800/60',
    text: 'text-slate-500 dark:text-slate-400',
    border: 'border-slate-200 dark:border-slate-700',
    dot: 'bg-slate-400',
  },
  offline: {
    label: 'Ngoại tuyến',
    bg: 'bg-slate-100 dark:bg-slate-800',
    text: 'text-slate-600 dark:text-slate-400',
    border: 'border-slate-200 dark:border-slate-700',
    dot: 'bg-slate-400',
  },
  // User Status
  active: {
    label: 'Hoạt động',
    bg: 'bg-emerald-50 dark:bg-emerald-950/40',
    text: 'text-emerald-700 dark:text-emerald-400',
    border: 'border-emerald-200 dark:border-emerald-900/50',
    dot: 'bg-emerald-500',
  },
  locked: {
    label: 'Đã khóa',
    bg: 'bg-rose-50 dark:bg-rose-950/40',
    text: 'text-rose-700 dark:text-rose-400',
    border: 'border-rose-200 dark:border-rose-900/50',
    dot: 'bg-rose-500',
  },
  pending_verification: {
    label: 'Chờ kích hoạt',
    bg: 'bg-amber-50 dark:bg-amber-950/40',
    text: 'text-amber-700 dark:text-amber-400',
    border: 'border-amber-200 dark:border-amber-900/50',
    dot: 'bg-amber-500',
  },
  deactivated: {
    label: 'Đã hủy',
    bg: 'bg-slate-100 dark:bg-slate-800',
    text: 'text-slate-500 dark:text-slate-400',
    border: 'border-slate-200 dark:border-slate-700',
    dot: 'bg-slate-400',
  },
  // Roles
  admin: {
    label: 'Quản trị viên',
    bg: 'bg-slate-100 dark:bg-slate-800',
    text: 'text-slate-800 dark:text-slate-200',
    border: 'border-slate-300 dark:border-slate-700',
    dot: 'bg-slate-700 dark:bg-slate-300',
  },
  user: {
    label: 'Người dùng',
    bg: 'bg-teal-50 dark:bg-teal-950/40',
    text: 'text-[#11695D] dark:text-teal-400',
    border: 'border-teal-200 dark:border-teal-900/50',
    dot: 'bg-[#11695D]',
  },
  provider: {
    label: 'Nhà cung cấp',
    bg: 'bg-teal-50 dark:bg-teal-950/40',
    text: 'text-[#11695D] dark:text-teal-400',
    border: 'border-teal-200 dark:border-teal-900/50',
    dot: 'bg-[#11695D]',
  },
  customer: {
    label: 'Khách hàng',
    bg: 'bg-slate-100 dark:bg-slate-800',
    text: 'text-slate-600 dark:text-slate-400',
    border: 'border-slate-200 dark:border-slate-700',
    dot: 'bg-slate-400',
  },
  has_revision: {
    label: 'Bản sửa đổi chờ duyệt',
    bg: 'bg-amber-50 dark:bg-amber-950/40',
    text: 'text-amber-800 dark:text-amber-300',
    border: 'border-amber-300 dark:border-amber-800',
    dot: 'bg-amber-500',
  },
  default: {
    label: '',
    bg: 'bg-slate-100 dark:bg-slate-800',
    text: 'text-slate-600 dark:text-slate-400',
    border: 'border-slate-200 dark:border-slate-700',
    dot: 'bg-slate-400',
  },
}

const resolved = computed(() => {
  const raw = props.status || ''
  const key = raw.toLowerCase()
  return config[key] ?? config[raw] ?? config['default']
})
const sizeClasses = computed(() =>
  props.size === 'md'
    ? 'px-2.5 py-1 text-xs gap-1.5'
    : 'px-2 py-0.5 text-[11px] gap-1.5'
)
</script>

<template>
  <span
    :class="[
      'inline-flex items-center rounded font-medium border select-none transition-colors',
      sizeClasses,
      resolved.bg,
      resolved.text,
      resolved.border,
    ]"
  >
    <span
      v-if="showDot"
      :class="['inline-flex rounded-full h-1.5 w-1.5 shrink-0', resolved.dot]"
    />
    <span>{{ label ?? (resolved.label || status) }}</span>
  </span>
</template>

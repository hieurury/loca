<script setup lang="ts">
/**
 * DataTable.vue — Bảng dữ liệu phẳng tối giản cho Admin
 * Sử dụng viền phẳng, hover subtle, sticky header, phân trang tinh gọn
 */
import { computed } from 'vue'
import {
  Inbox,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from 'lucide-vue-next'

export interface Column {
  key: string
  label: string
  width?: string
  align?: 'left' | 'center' | 'right'
}

interface Props {
  columns: Column[]
  rows: Record<string, any>[]
  loading?: boolean
  emptyTitle?: string
  emptyDescription?: string
  page?: number
  pageSize?: number
  total?: number
  showPagination?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  emptyTitle: 'Không có dữ liệu',
  emptyDescription: 'Không tìm thấy mục nào phù hợp.',
  page: 1,
  pageSize: 10,
  total: 0,
  showPagination: false,
})

const emit = defineEmits<{
  (e: 'rowClick', row: Record<string, any>): void
  (e: 'update:page', newPage: number): void
}>()

const totalPages = computed(() => {
  if (!props.total || !props.pageSize) return 1
  return Math.ceil(props.total / props.pageSize)
})

const startRecord = computed(() => {
  if (props.rows.length === 0) return 0
  return (props.page - 1) * props.pageSize + 1
})

const endRecord = computed(() => {
  return Math.min(props.page * props.pageSize, props.total || props.rows.length)
})

const visiblePages = computed(() => {
  const pages: (number | string)[] = []
  const total = totalPages.value
  const current = props.page

  if (total <= 5) {
    for (let i = 1; i <= total; i++) pages.push(i)
  } else {
    pages.push(1)
    if (current > 3) pages.push('...')
    const start = Math.max(2, current - 1)
    const end = Math.min(total - 1, current + 1)
    for (let i = start; i <= end; i++) {
      if (!pages.includes(i)) pages.push(i)
    }
    if (current < total - 2) pages.push('...')
    if (!pages.includes(total)) pages.push(total)
  }
  return pages
})

function goToPage(p: number | string) {
  if (typeof p !== 'number') return
  if (p >= 1 && p <= totalPages.value && p !== props.page) {
    emit('update:page', p)
  }
}
</script>

<template>
  <div class="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden flex flex-col transition-colors">
    <!-- Khung bảng -->
    <div class="w-full overflow-x-auto">
      <table class="w-full text-left text-sm border-collapse">
        <!-- HEADER -->
        <thead>
          <tr class="sticky top-0 z-10 border-b border-[var(--border-subtle)] bg-[var(--bg-table-header)]">
            <th
              v-for="col in columns"
              :key="col.key"
              :class="[
                'px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] select-none',
                col.align === 'center' ? 'text-center' : col.align === 'right' ? 'text-right' : 'text-left',
              ]"
              :style="col.width ? { width: col.width } : {}"
            >
              {{ col.label }}
            </th>
          </tr>
        </thead>

        <!-- BODY -->
        <tbody class="divide-y divide-[var(--border-subtle)]">
          <!-- LOADING -->
          <tr v-if="loading">
            <td :colspan="columns.length" class="py-12 text-center">
              <div class="flex flex-col items-center justify-center gap-2">
                <Loader2 class="w-6 h-6 animate-spin text-[#0F6E56]" />
                <span class="text-xs text-[var(--text-muted)]">Đang tải dữ liệu...</span>
              </div>
            </td>
          </tr>

          <!-- EMPTY -->
          <tr v-else-if="rows.length === 0">
            <td :colspan="columns.length" class="py-12 text-center">
              <div class="flex flex-col items-center justify-center max-w-sm mx-auto px-4 text-[var(--text-muted)]">
                <Inbox class="w-8 h-8 mb-2 stroke-1" />
                <p class="text-xs font-medium text-[var(--text-main)]">{{ emptyTitle }}</p>
                <p class="text-xs text-[var(--text-muted)] mt-0.5">{{ emptyDescription }}</p>
              </div>
            </td>
          </tr>

          <!-- ROWS -->
          <template v-else>
            <tr
              v-for="(row, index) in rows"
              :key="row.id || index"
              class="hover:bg-[var(--bg-table-row-hover)] transition-colors cursor-pointer"
              @click="emit('rowClick', row)"
            >
              <td
                v-for="col in columns"
                :key="col.key"
                :class="[
                  'px-4 py-2.5 text-[var(--text-main)] text-xs sm:text-sm align-middle',
                  col.align === 'center' ? 'text-center' : col.align === 'right' ? 'text-right' : 'text-left',
                ]"
              >
                <slot :name="`cell-${col.key}`" :value="row[col.key]" :row="row">
                  {{ row[col.key] ?? '—' }}
                </slot>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>

    <!-- FOOTER PHÂN TRANG -->
    <div
      v-if="showPagination && total > 0"
      class="flex flex-col sm:flex-row items-center justify-between gap-2.5 px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-xs text-[var(--text-muted)]"
    >
      <div>
        Hiển thị <span class="font-medium text-[var(--text-main)]">{{ startRecord }}</span> - <span class="font-medium text-[var(--text-main)]">{{ endRecord }}</span> trên <span class="font-medium text-[var(--text-main)]">{{ total }}</span>
      </div>

      <div class="flex items-center gap-1">
        <button
          type="button"
          :disabled="page <= 1"
          class="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer text-xs"
          @click="goToPage(page - 1)"
        >
          <ChevronLeft class="w-3.5 h-3.5" />
          <span>Trước</span>
        </button>

        <template v-for="(p, idx) in visiblePages" :key="idx">
          <span
            v-if="p === '...'"
            class="px-1.5 py-1 text-[var(--text-muted)] cursor-default select-none"
          >
            …
          </span>
          <button
            v-else
            type="button"
            :class="[
              'min-w-7 h-7 px-2 py-1 rounded text-xs font-medium transition-colors cursor-pointer text-center',
              p === page
                ? 'bg-[#0F6E56] text-white border border-[#0F6E56]'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)] text-[var(--text-main)]'
            ]"
            @click="goToPage(p)"
          >
            {{ p }}
          </button>
        </template>

        <button
          type="button"
          :disabled="page >= totalPages"
          class="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer text-xs"
          @click="goToPage(page + 1)"
        >
          <span>Sau</span>
          <ChevronRight class="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  </div>
</template>

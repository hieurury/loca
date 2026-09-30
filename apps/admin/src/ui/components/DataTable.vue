<script setup lang="ts">
/**
 * DataTable.vue — Bảng dữ liệu phẳng tối giản cho Admin
 * Sử dụng viền phẳng, hover subtle, phân trang tinh gọn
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
  rowClick: [row: Record<string, any>]
  'update:page': [newPage: number]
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

function goToPage(p: number) {
  if (p >= 1 && p <= totalPages.value && p !== props.page) {
    emit('update:page', p)
  }
}
</script>

<template>
  <div class="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden flex flex-col transition-colors">
    <!-- Khung bảng -->
    <div class="w-full overflow-x-auto">
      <table class="w-full text-left text-sm border-collapse">
        <!-- HEADER -->
        <thead>
          <tr class="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]">
            <th
              v-for="col in columns"
              :key="col.key"
              :class="[
                'px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] select-none',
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
              class="hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
              @click="emit('rowClick', row)"
            >
              <td
                v-for="col in columns"
                :key="col.key"
                :class="[
                  'px-4 py-3 text-[var(--text-main)] text-xs sm:text-sm align-middle',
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
          class="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          @click="goToPage(page - 1)"
        >
          <ChevronLeft class="w-3.5 h-3.5" />
          <span>Trước</span>
        </button>

        <span class="px-2 font-medium text-[var(--text-main)]">
          {{ page }} / {{ totalPages }}
        </span>

        <button
          type="button"
          :disabled="page >= totalPages"
          class="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          @click="goToPage(page + 1)"
        >
          <span>Sau</span>
          <ChevronRight class="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  </div>
</template>

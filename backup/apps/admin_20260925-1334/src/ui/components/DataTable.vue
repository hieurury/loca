<script setup lang="ts">
/**
 * DataTable.vue — Bảng dữ liệu dùng chung cho Admin
 * Scaffold: hỗ trợ columns, rows, loading state, empty state.
 * TODO: thêm pagination, sort, selection khi cần.
 */
interface Column {
  key: string
  label: string
  width?: string
  align?: 'left' | 'center' | 'right'
}

interface Props {
  columns: Column[]
  rows: Record<string, unknown>[]
  loading?: boolean
  emptyText?: string
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  emptyText: 'Không có dữ liệu',
})

const emit = defineEmits<{
  rowClick: [row: Record<string, unknown>]
}>()
</script>

<template>
  <div class="w-full overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]">
    <!-- Loading state -->
    <div v-if="loading" class="flex items-center justify-center py-16">
      <svg class="w-6 h-6 animate-spin text-[var(--color-primary)]" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
      </svg>
    </div>

    <!-- Table -->
    <table v-else class="w-full text-sm">
      <thead>
        <tr class="border-b border-[var(--border-subtle)]">
          <th
            v-for="col in columns"
            :key="col.key"
            :class="[
              'px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)] bg-[var(--bg-surface-subtle)]',
              col.align === 'center' ? 'text-center' : col.align === 'right' ? 'text-right' : 'text-left',
            ]"
            :style="col.width ? { width: col.width } : {}"
          >
            {{ col.label }}
          </th>
        </tr>
      </thead>
      <tbody>
        <template v-if="rows.length === 0">
          <tr>
            <td :colspan="columns.length" class="text-center py-12 text-[var(--text-muted)]">
              {{ emptyText }}
            </td>
          </tr>
        </template>
        <tr
          v-for="(row, i) in rows"
          :key="i"
          class="border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-surface-subtle)] cursor-pointer admin-transition"
          @click="emit('rowClick', row)"
        >
          <td
            v-for="col in columns"
            :key="col.key"
            :class="[
              'px-4 py-3 text-[var(--text-main)]',
              col.align === 'center' ? 'text-center' : col.align === 'right' ? 'text-right' : 'text-left',
            ]"
          >
            <slot :name="`cell-${col.key}`" :value="row[col.key]" :row="row">
              {{ row[col.key] ?? '—' }}
            </slot>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

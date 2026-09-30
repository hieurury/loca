<script setup lang="ts">
/**
 * ServicesPage.vue — Danh sách dịch vụ phẳng tối giản
 * Sử dụng bộ màu nền tảng Teal 600 / Coral 400
 */
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Search,
  Layers,
  RotateCcw,
} from 'lucide-vue-next'
import DataTable, { type Column } from '@/ui/components/DataTable.vue'
import StatusBadge from '@/ui/components/StatusBadge.vue'
import {
  adminService,
  type ServiceItem,
  type ApprovalStatus,
  type OperatingStatus,
} from '@/services/admin.service'

const route = useRoute()
const router = useRouter()

// Filter states
const searchQuery = ref('')
const approvalFilter = ref<ApprovalStatus | ''>('')
const operatingFilter = ref<OperatingStatus | ''>('')

// Data & Pagination
const services = ref<ServiceItem[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = 10
const loading = ref(false)

const quickTabs = [
  { id: '', label: 'Tất cả' },
  { id: 'pending', label: 'Chờ duyệt' },
  { id: 'approved', label: 'Đã duyệt' },
  { id: 'rejected', label: 'Bị từ chối' },
]

function selectQuickTab(tabId: string) {
  approvalFilter.value = tabId as ApprovalStatus | ''
  page.value = 1
  fetchServices()
}

watch(
  () => route.query.status,
  (status) => {
    if (status && ['pending', 'approved', 'rejected'].includes(status as string)) {
      approvalFilter.value = status as ApprovalStatus
    }
    fetchServices()
  },
  { immediate: true }
)

async function fetchServices() {
  loading.value = true
  try {
    const res = await adminService.getServices({
      page: page.value,
      limit: pageSize,
      ...(approvalFilter.value ? { approvalStatus: approvalFilter.value as ApprovalStatus } : {}),
      ...(operatingFilter.value ? { operatingStatus: operatingFilter.value as OperatingStatus } : {}),
      ...(searchQuery.value.trim() ? { search: searchQuery.value.trim() } : {}),
    })
    services.value = res.data
    total.value = res.total
  } catch (err) {
    console.error('Lỗi tải danh sách dịch vụ:', err)
  } finally {
    loading.value = false
  }
}

function resetFilters() {
  searchQuery.value = ''
  approvalFilter.value = ''
  operatingFilter.value = ''
  page.value = 1
  fetchServices()
}

const columns: Column[] = [
  { key: 'name', label: 'Tên cơ sở dịch vụ', width: '30%' },
  { key: 'providerName', label: 'Chủ cơ sở', width: '20%' },
  { key: 'categoryName', label: 'Danh mục', width: '16%' },
  { key: 'approvalStatus', label: 'Phê duyệt', width: '14%', align: 'center' },
  { key: 'operatingStatus', label: 'Hoạt động', width: '12%', align: 'center' },
  { key: 'hasPendingRevision', label: 'Sửa đổi', width: '8%', align: 'center' },
]

function handleRowClick(row: Record<string, any>) {
  router.push(`/services/${row.id}`)
}

let searchTimer: ReturnType<typeof setTimeout>
function onSearchInput() {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    fetchServices()
  }, 350)
}
</script>

<template>
  <div class="space-y-4 select-none max-w-6xl">
    <!-- TIÊU ĐỀ -->
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
      <div>
        <h1 class="text-xl font-bold tracking-tight text-[var(--text-main)]">
          Quản lý dịch vụ
        </h1>
        <p class="text-xs text-[var(--text-muted)] mt-0.5">
          Kiểm duyệt và theo dõi trạng thái cơ sở dịch vụ trên bản đồ
        </p>
      </div>

      <span class="text-xs text-[var(--text-muted)]">
        Tổng số: <strong class="text-[var(--text-main)]">{{ total }}</strong> dịch vụ
      </span>
    </div>

    <!-- TABS NHANH -->
    <div class="flex items-center gap-1 border-b border-[var(--border-subtle)] pb-2 overflow-x-auto">
      <button
        v-for="tab in quickTabs"
        :key="tab.id"
        type="button"
        :class="[
          'px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer',
          approvalFilter === tab.id
            ? 'bg-[#0F6E56] text-white font-semibold'
            : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)]',
        ]"
        @click="selectQuickTab(tab.id)"
      >
        {{ tab.label }}
      </button>
    </div>

    <!-- BỘ LỌC TÌM KIẾM -->
    <div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2">
      <div class="flex flex-col sm:flex-row items-center gap-2">
        <div class="relative flex-1 w-full">
          <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--text-muted)]">
            <Search class="w-4 h-4" />
          </div>
          <input
            v-model="searchQuery"
            type="search"
            placeholder="Tìm theo tên dịch vụ, chủ đối tác..."
            class="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[#0F6E56] transition-colors"
            @input="onSearchInput"
          />
        </div>

        <div class="flex items-center gap-2 w-full sm:w-auto">
          <select
            v-model="operatingFilter"
            class="w-full sm:w-40 py-1.5 px-2.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] focus:outline-none focus:border-[#0F6E56] transition-colors cursor-pointer"
            @change="fetchServices"
          >
            <option value="">Tất cả hoạt động</option>
            <option value="available">Đang hoạt động</option>
            <option value="busy">Bận</option>
            <option value="inactive">Tạm ngưng</option>
            <option value="offline">Ngoại tuyến</option>
          </select>

          <button
            type="button"
            class="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer shrink-0"
            title="Đặt lại"
            @click="resetFilters"
          >
            <RotateCcw class="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>

    <!-- DATATABLE -->
    <DataTable
      :columns="columns"
      :rows="services"
      :loading="loading"
      :page="page"
      :page-size="pageSize"
      :total="total"
      :show-pagination="true"
      @row-click="handleRowClick"
      @update:page="(p) => { page = p; fetchServices(); }"
    >
      <template #cell-name="{ row }">
        <div class="py-0.5">
          <p class="font-medium text-xs sm:text-sm text-[var(--text-main)] hover:text-[#0F6E56] transition-colors">
            {{ row.name }}
          </p>
          <p class="text-[11px] text-[var(--text-muted)] line-clamp-1">
            {{ row.address || 'Chưa cập nhật địa chỉ' }}
          </p>
        </div>
      </template>

      <template #cell-providerName="{ value }">
        <span class="text-xs text-[var(--text-main)]">
          {{ value || '—' }}
        </span>
      </template>

      <template #cell-categoryName="{ value }">
        <span class="text-xs text-[var(--text-muted)]">
          {{ value || 'Khác' }}
        </span>
      </template>

      <template #cell-approvalStatus="{ value }">
        <StatusBadge :status="value" />
      </template>

      <template #cell-operatingStatus="{ value }">
        <StatusBadge :status="value" />
      </template>

      <template #cell-hasPendingRevision="{ value }">
        <span
          v-if="value"
          class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900/50"
        >
          Có sửa đổi
        </span>
        <span v-else class="text-[var(--text-disabled)] text-xs">—</span>
      </template>
    </DataTable>
  </div>
</template>

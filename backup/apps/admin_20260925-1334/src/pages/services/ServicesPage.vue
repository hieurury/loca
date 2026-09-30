<script setup lang="ts">
/**
 * ServicesPage.vue — Danh sách dịch vụ với filter
 * Sub-routes /services, /services/pending, /services/reported đều dùng trang này.
 * filterPreset từ route meta để pre-filter tương ứng.
 */
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Search, Filter, Plus } from 'lucide-vue-next'
import DataTable from '@/ui/components/DataTable.vue'
import StatusBadge from '@/ui/components/StatusBadge.vue'
import {
  adminService,
  type ServiceItem,
  type ApprovalStatus,
  type OperatingStatus,
} from '@/services/admin.service'

const route = useRoute()
const router = useRouter()

// Filter state
const searchQuery = ref('')
const approvalFilter = ref<ApprovalStatus | ''>('')
const operatingFilter = ref<OperatingStatus | ''>('')

// Data
const services = ref<ServiceItem[]>([])
const total = ref(0)
const page = ref(1)
const limit = 20
const loading = ref(false)

// Pre-filter từ route meta
const filterPreset = computed(() => route.meta?.filterPreset as string | undefined)
watch(filterPreset, (preset) => {
  if (preset === 'pending') {
    approvalFilter.value = 'pending'
  } else {
    approvalFilter.value = ''
  }
  fetchServices()
}, { immediate: true })

async function fetchServices() {
  loading.value = true
  try {
    const res = await adminService.getServices({
      page: page.value,
      limit,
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

const columns = [
  { key: 'name', label: 'Tên dịch vụ', width: '25%' },
  { key: 'providerName', label: 'Nhà cung cấp', width: '18%' },
  { key: 'categoryName', label: 'Danh mục', width: '14%' },
  { key: 'approvalStatus', label: 'Trạng thái duyệt', width: '14%', align: 'center' as const },
  { key: 'operatingStatus', label: 'Trạng thái HĐ', width: '14%', align: 'center' as const },
  { key: 'hasPendingRevision', label: 'Revision', width: '10%', align: 'center' as const },
]

function handleRowClick(row: Record<string, unknown>) {
  router.push(`/services/${row.id}`)
}

let searchTimer: ReturnType<typeof setTimeout>
function onSearchInput() {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(fetchServices, 350)
}
</script>

<template>
  <div class="space-y-4">
    <!-- Filter bar -->
    <div class="flex flex-wrap items-center gap-3">
      <!-- Search -->
      <div class="relative flex-1 min-w-48">
        <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
        <input
          v-model="searchQuery"
          type="search"
          placeholder="Tìm tên dịch vụ, nhà cung cấp..."
          class="w-full pl-9 pr-4 py-2 text-sm rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--color-primary)] admin-transition"
          @input="onSearchInput"
        />
      </div>

      <!-- Approval status filter -->
      <div class="flex items-center gap-1.5">
        <Filter class="w-4 h-4 text-[var(--text-muted)]" />
        <select
          v-model="approvalFilter"
          class="text-sm py-2 px-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[var(--color-primary)] admin-transition"
          @change="fetchServices"
        >
          <option value="">Tất cả trạng thái duyệt</option>
          <option value="pending">Chờ duyệt</option>
          <option value="approved">Đã duyệt</option>
          <option value="rejected">Bị từ chối</option>
        </select>
      </div>

      <!-- Operating status filter -->
      <select
        v-model="operatingFilter"
        class="text-sm py-2 px-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[var(--color-primary)] admin-transition"
        @change="fetchServices"
      >
        <option value="">Tất cả trạng thái HĐ</option>
        <option value="available">Sẵn sàng</option>
        <option value="busy">Đang bận</option>
        <option value="inactive">Không HĐ</option>
        <option value="offline">Offline</option>
      </select>

      <span class="text-xs text-[var(--text-muted)] ml-auto">
        Tổng: <strong class="text-[var(--text-main)]">{{ total }}</strong> dịch vụ
      </span>
    </div>

    <!-- Table -->
    <DataTable
      :columns="columns"
      :rows="(services as Record<string, unknown>[])"
      :loading="loading"
      empty-text="Không có dịch vụ nào phù hợp"
      @row-click="handleRowClick"
    >
      <template #cell-approvalStatus="{ value }">
        <StatusBadge :status="value as string" />
      </template>
      <template #cell-operatingStatus="{ value }">
        <StatusBadge :status="value as string" />
      </template>
      <template #cell-hasPendingRevision="{ value }">
        <span
          v-if="value"
          class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--color-info-subtle)] text-[var(--color-info)]"
        >
          Có revision
        </span>
        <span v-else class="text-[var(--text-disabled)] text-xs">—</span>
      </template>
    </DataTable>
  </div>
</template>

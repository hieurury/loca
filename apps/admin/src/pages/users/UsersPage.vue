<script setup lang="ts">
/**
 * UsersPage.vue — Danh sách người dùng tối giản
 * Sử dụng bộ màu nền tảng Teal 600 / Coral 400
 */
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import {
  Search,
  Users,
  RotateCcw,
} from 'lucide-vue-next'
import DataTable, { type Column } from '@/ui/components/DataTable.vue'
import StatusBadge from '@/ui/components/StatusBadge.vue'
import { adminService, type UserItem, type UserRole, type UserStatus } from '@/services/admin.service'

const router = useRouter()

const searchQuery = ref('')
const roleFilter = ref<UserRole | ''>('')
const statusFilter = ref<UserStatus | ''>('')

const users = ref<UserItem[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = 10
const loading = ref(false)

const roleTabs = [
  { id: '', label: 'Tất cả' },
  { id: 'customer', label: 'Khách hàng' },
  { id: 'provider', label: 'Nhà cung cấp' },
  { id: 'admin', label: 'Quản trị viên' },
]

function selectRoleTab(role: string) {
  roleFilter.value = role as UserRole | ''
  page.value = 1
  fetchUsers()
}

async function fetchUsers() {
  loading.value = true
  try {
    const res = await adminService.getUsers({
      page: page.value,
      limit: pageSize,
      ...(roleFilter.value ? { role: roleFilter.value as UserRole } : {}),
      ...(statusFilter.value ? { status: statusFilter.value as UserStatus } : {}),
      ...(searchQuery.value.trim() ? { search: searchQuery.value.trim() } : {}),
    })
    users.value = res.data
    total.value = res.total
  } catch (err) {
    console.error('Lỗi tải danh sách người dùng:', err)
  } finally {
    loading.value = false
  }
}

onMounted(fetchUsers)

function resetFilters() {
  searchQuery.value = ''
  roleFilter.value = ''
  statusFilter.value = ''
  page.value = 1
  fetchUsers()
}

const columns: Column[] = [
  { key: 'fullName', label: 'Thành viên', width: '30%' },
  { key: 'email', label: 'Email', width: '24%' },
  { key: 'phone', label: 'Số điện thoại', width: '18%' },
  { key: 'role', label: 'Vai trò', width: '14%', align: 'center' },
  { key: 'status', label: 'Trạng thái', width: '14%', align: 'center' },
]

function handleRowClick(row: Record<string, any>) {
  router.push(`/users/${row.id}`)
}

let searchTimer: ReturnType<typeof setTimeout>
function onSearchInput() {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    fetchUsers()
  }, 350)
}
</script>

<template>
  <div class="space-y-4 select-none max-w-6xl">
    <!-- TIÊU ĐỀ -->
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
      <div>
        <h1 class="text-xl font-bold tracking-tight text-[var(--text-main)]">
          Tài khoản người dùng
        </h1>
        <p class="text-xs text-[var(--text-muted)] mt-0.5">
          Danh sách khách hàng và đối tác nhà cung cấp dịch vụ
        </p>
      </div>

      <span class="text-xs text-[var(--text-muted)]">
        Tổng số: <strong class="text-[var(--text-main)]">{{ total }}</strong> tài khoản
      </span>
    </div>

    <!-- TABS VAI TRÒ -->
    <div class="flex items-center gap-1 border-b border-[var(--border-subtle)] pb-2 overflow-x-auto">
      <button
        v-for="tab in roleTabs"
        :key="tab.id"
        type="button"
        :class="[
          'px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer',
          roleFilter === tab.id
            ? 'bg-[#0F6E56] text-white font-semibold'
            : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)]',
        ]"
        @click="selectRoleTab(tab.id)"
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
            placeholder="Tìm theo họ tên, email, số điện thoại..."
            class="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[#0F6E56] transition-colors"
            @input="onSearchInput"
          />
        </div>

        <div class="flex items-center gap-2 w-full sm:w-auto">
          <select
            v-model="statusFilter"
            class="w-full sm:w-40 py-1.5 px-2.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] focus:outline-none focus:border-[#0F6E56] transition-colors cursor-pointer"
            @change="fetchUsers"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="locked">Đã khóa</option>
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
      :rows="users"
      :loading="loading"
      :page="page"
      :page-size="pageSize"
      :total="total"
      :show-pagination="true"
      @row-click="handleRowClick"
      @update:page="(p) => { page = p; fetchUsers(); }"
    >
      <template #cell-fullName="{ row }">
        <div class="flex items-center gap-2.5 py-0.5">
          <div class="w-7 h-7 rounded-full bg-teal-50 dark:bg-teal-950/60 text-[#0F6E56] dark:text-teal-400 font-bold text-xs flex items-center justify-center shrink-0 border border-teal-200 dark:border-teal-800">
            {{ (row.fullName || 'U').charAt(0).toUpperCase() }}
          </div>
          <div>
            <p class="font-medium text-xs sm:text-sm text-[var(--text-main)] hover:text-[#0F6E56] transition-colors">
              {{ row.fullName || 'Người dùng' }}
            </p>
          </div>
        </div>
      </template>

      <template #cell-email="{ value }">
        <span class="text-xs text-[var(--text-muted)]">
          {{ value || '—' }}
        </span>
      </template>

      <template #cell-phone="{ value }">
        <span class="text-xs text-[var(--text-muted)] font-mono">
          {{ value || '—' }}
        </span>
      </template>

      <template #cell-role="{ value }">
        <StatusBadge :status="value" />
      </template>

      <template #cell-status="{ value }">
        <StatusBadge :status="value" />
      </template>
    </DataTable>
  </div>
</template>

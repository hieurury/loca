<script setup lang="ts">
/**
 * UsersPage.vue — Danh sách người dùng với filter role + status
 */
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { Search, Filter } from 'lucide-vue-next'
import DataTable from '@/ui/components/DataTable.vue'
import StatusBadge from '@/ui/components/StatusBadge.vue'
import { adminService, type UserItem, type UserRole, type UserStatus } from '@/services/admin.service'

const router = useRouter()

const searchQuery = ref('')
const roleFilter = ref<UserRole | ''>('')
const statusFilter = ref<UserStatus | ''>('')

const users = ref<UserItem[]>([])
const total = ref(0)
const loading = ref(false)

async function fetchUsers() {
  loading.value = true
  try {
    const res = await adminService.getUsers({
      page: 1,
      limit: 50,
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

const columns = [
  { key: 'fullName', label: 'Họ tên', width: '25%' },
  { key: 'email', label: 'Email', width: '25%' },
  { key: 'phone', label: 'Số điện thoại', width: '15%' },
  { key: 'role', label: 'Vai trò', width: '12%', align: 'center' as const },
  { key: 'status', label: 'Trạng thái', width: '12%', align: 'center' as const },
  { key: 'createdAt', label: 'Ngày tạo', width: '11%' },
]

function handleRowClick(row: Record<string, unknown>) {
  router.push(`/users/${row.id}`)
}

const roleLabels: Record<string, string> = {
  customer: 'Khách hàng',
  provider: 'Nhà cung cấp',
  admin: 'Admin',
}

let searchTimer: ReturnType<typeof setTimeout>
function onSearchInput() {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(fetchUsers, 350)
}
</script>

<template>
  <div class="space-y-4">
    <!-- Filter bar -->
    <div class="flex flex-wrap items-center gap-3">
      <div class="relative flex-1 min-w-48">
        <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
        <input
          v-model="searchQuery"
          type="search"
          placeholder="Tìm tên, email, số điện thoại..."
          class="w-full pl-9 pr-4 py-2 text-sm rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--color-primary)] admin-transition"
          @input="onSearchInput"
        />
      </div>
      <div class="flex items-center gap-1.5">
        <Filter class="w-4 h-4 text-[var(--text-muted)]" />
        <select
          v-model="roleFilter"
          class="text-sm py-2 px-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[var(--color-primary)] admin-transition"
          @change="fetchUsers"
        >
          <option value="">Tất cả vai trò</option>
          <option value="customer">Khách hàng</option>
          <option value="provider">Nhà cung cấp</option>
          <option value="admin">Admin</option>
        </select>
      </div>
      <select
        v-model="statusFilter"
        class="text-sm py-2 px-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[var(--color-primary)] admin-transition"
        @change="fetchUsers"
      >
        <option value="">Tất cả trạng thái</option>
        <option value="active">Hoạt động</option>
        <option value="locked">Đã khóa</option>
        <option value="pending_verification">Chờ xác thực</option>
      </select>
      <span class="text-xs text-[var(--text-muted)] ml-auto">
        Tổng: <strong class="text-[var(--text-main)]">{{ total }}</strong> người dùng
      </span>
    </div>

    <!-- Table -->
    <DataTable
      :columns="columns"
      :rows="(users as Record<string, unknown>[])"
      :loading="loading"
      empty-text="Không có người dùng nào phù hợp"
      @row-click="handleRowClick"
    >
      <template #cell-role="{ value }">
        <span class="text-xs font-medium text-[var(--text-muted)]">{{ roleLabels[value as string] || value }}</span>
      </template>
      <template #cell-status="{ value }">
        <StatusBadge :status="value as string" />
      </template>
      <template #cell-createdAt="{ value }">
        <span class="text-xs text-[var(--text-muted)]">{{ new Date(value as string).toLocaleDateString('vi-VN') }}</span>
      </template>
    </DataTable>
  </div>
</template>

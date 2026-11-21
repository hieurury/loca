<script setup lang="ts">
/**
 * UsersPage.vue — Quản lý tài khoản người dùng
 * Bố cục phẳng, căn chỉnh gọn gàng, đầy đủ thông tin ngày tạo
 */
import { ref, onMounted, onUnmounted } from 'vue'
import {
  RotateCcw, ArrowRight,
} from 'lucide-vue-next'
import DataTable, { type Column } from '@/ui/components/DataTable.vue'
import StatusBadge from '@/ui/components/StatusBadge.vue'
import { adminService, type UserItem, type UserRole, type UserStatus } from '@/services/admin.service'

import ServiceArtwork from '@/ui/components/ServiceArtwork.vue'
import defaultAvatar from '@/assets/default-user-avatar.png'
import AdminAnalytics from '@/ui/components/AdminAnalytics.vue'

const error = ref('')
let requestVersion = 0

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
  { id: 'USER', label: 'Người dùng' },
  { id: 'ADMIN', label: 'Quản trị viên' },
]

function selectRoleTab(role: string) {
  roleFilter.value = role as UserRole | ''
  page.value = 1
  fetchUsers()
}

async function fetchUsers() {
  const version = ++requestVersion
  loading.value = true
  error.value = ''
  try {
    const res = await adminService.getUsers({
      page: page.value,
      limit: pageSize,
      ...(roleFilter.value ? { role: roleFilter.value as UserRole } : {}),
      ...(statusFilter.value ? { status: statusFilter.value as UserStatus } : {}),
      ...(searchQuery.value.trim() ? { search: searchQuery.value.trim() } : {}),
    })
    if (version !== requestVersion) return
    users.value = res.data
    total.value = res.total
  } catch (err) {
    if (version === requestVersion) error.value = err instanceof Error ? err.message : 'Không thể tải người dùng.'
  } finally {
    if (version === requestVersion) loading.value = false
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

function formatDate(isoString?: string): string {
  if (!isoString) return '—'
  try {
    const date = new Date(isoString)
    return date.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
  } catch {
    return '—'
  }
}

const columns: Column[] = [
  { key: 'fullName', label: 'Tài khoản', width: '33%' },
  { key: 'phone', label: 'Điện thoại', width: '13%' },
  { key: 'role', label: 'Vai trò', width: '13%' },
  { key: 'status', label: 'Trạng thái', width: '15%' },
  { key: 'createdAt', label: 'Ngày tạo', width: '12%' },
  { key: 'actions', label: '', width: '14%', align: 'right' },
]

let searchTimer: ReturnType<typeof setTimeout>
function onSearchInput() {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    fetchUsers()
  }, 350)
}
onUnmounted(() => { requestVersion++; clearTimeout(searchTimer) })
</script>

<template>
  <div class="admin-page users-page">
    <header class="admin-heading">
      <div><h1>Người dùng</h1><p v-if="!loading && !error">{{ total }} tài khoản</p></div>
    </header>
    <AdminAnalytics scope="users" />
    <section class="users-register" aria-label="Danh sách tài khoản">
      <div class="users-tabs" role="group" aria-label="Vai trò">
        <button v-for="tab in roleTabs" :key="tab.id" type="button" :aria-pressed="roleFilter === tab.id" @click="selectRoleTab(tab.id)">{{ tab.label }}</button>
      </div>
      <div class="admin-filterbar" role="search" aria-label="Bộ lọc người dùng">
        <label class="admin-filter admin-filter--search">Tìm người dùng<input v-model="searchQuery" class="admin-input" type="search" placeholder="Họ tên, email hoặc điện thoại" @input="onSearchInput" /></label>
        <label class="admin-filter">Trạng thái<select v-model="statusFilter" class="admin-input" @change="page = 1; fetchUsers()"><option value="">Tất cả</option><option value="ACTIVE">Hoạt động</option><option value="PENDING_VERIFICATION">Chờ xác thực</option><option value="LOCKED">Bị khóa</option><option value="DEACTIVATED">Vô hiệu hóa</option></select></label>
        <button type="button" class="admin-button" @click="resetFilters"><RotateCcw :size="16" /> Đặt lại</button>
      </div>
      <div v-if="error" class="admin-notice admin-error" role="alert">{{ error }} <button class="admin-button" @click="fetchUsers">Thử lại</button></div>
      <DataTable v-else :columns="columns" :rows="users" :loading="loading" :page="page" :page-size="pageSize" :total="total" show-pagination empty-title="Không có tài khoản phù hợp" empty-description="" @update:page="p => { page = p; fetchUsers() }">
        <template #cell-fullName="{ row }">
          <div class="user-identity">
            <ServiceArtwork :src="row.avatarUrl" :fallback-src="defaultAvatar" />
            <div><RouterLink :to="'/users/' + row.id">{{ row.fullName || 'Tài khoản chưa đặt tên' }}</RouterLink><small v-if="row.email">{{ row.email }}</small></div>
          </div>
        </template>
        <template #cell-phone="{ value }">{{ value || '—' }}</template>
        <template #cell-createdAt="{ value }">{{ formatDate(value) }}</template>
        <template #cell-role="{ value }"><StatusBadge :status="value" /></template>
        <template #cell-status="{ value }"><StatusBadge :status="value" /></template>
        <template #cell-actions="{ row }"><RouterLink class="admin-button user-detail-link" :to="'/users/' + row.id" :aria-label="'Chi tiết ' + (row.fullName || row.email || 'tài khoản')">Chi tiết <ArrowRight :size="15" /></RouterLink></template>
      </DataTable>
    </section>
  </div>
</template>

<style scoped>
.users-page .admin-heading { margin-bottom: 16px; }
.users-register { border: 1px solid var(--border-subtle); border-radius: 10px; background: var(--bg-surface); padding: 14px; min-width: 0; }
.users-tabs { display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 12px; }
.users-tabs button { padding: 7px 12px; min-height: 36px; border-radius: 6px; color: var(--text-muted); }
.users-tabs button[aria-pressed=true] { color: var(--text-main); background: var(--color-primary-subtle); font-weight: 600; }
.user-identity { display: flex; align-items: center; gap: 10px; overflow-wrap: anywhere; }
.user-identity a { font-weight: 650; }
.user-identity small { display: block; color: var(--text-muted); margin-top: 3px; }
.users-register :deep(thead), .users-register :deep(tbody tr:hover) { background: var(--bg-surface-subtle); }
.users-register :deep(table) { min-width: 760px; }
.user-detail-link { white-space: nowrap; }
.user-detail-link svg { flex-shrink: 0; }
</style>

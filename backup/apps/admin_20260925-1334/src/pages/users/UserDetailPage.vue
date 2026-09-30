<script setup lang="ts">
/**
 * UserDetailPage.vue — Chi tiết người dùng + Hành động khóa/mở khóa
 * Theo SRS: Khóa/mở khóa PHẢI có confirm dialog, không cho phép 1-click.
 */
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, Lock, Unlock, AlertTriangle, Shield } from 'lucide-vue-next'
import { adminService, type UserItem } from '@/services/admin.service'
import StatusBadge from '@/ui/components/StatusBadge.vue'
import ConfirmDialog from '@/ui/components/ConfirmDialog.vue'

const route = useRoute()
const router = useRouter()

const user = ref<UserItem | null>(null)
const loading = ref(true)
const actionLoading = ref(false)
const error = ref<string | null>(null)

const showLockConfirm = ref(false)
const showUnlockConfirm = ref(false)

onMounted(async () => {
  try {
    user.value = await adminService.getUser(route.params.id as string)
  } catch (err: any) {
    error.value = err.message || 'Không thể tải thông tin người dùng'
  } finally {
    loading.value = false
  }
})

const isLocked = computed(() => user.value?.status === 'locked')
const canLock = computed(() => user.value && user.value.status === 'active')
const canUnlock = computed(() => user.value && user.value.status === 'locked')

async function handleLock() {
  if (!user.value) return
  actionLoading.value = true
  try {
    await adminService.lockUser(user.value.id)
    user.value = { ...user.value, status: 'locked' }
  } catch (err: any) {
    alert(`Lỗi khóa tài khoản: ${err.message}`)
  } finally {
    actionLoading.value = false
    showLockConfirm.value = false
  }
}

async function handleUnlock() {
  if (!user.value) return
  actionLoading.value = true
  try {
    await adminService.unlockUser(user.value.id)
    user.value = { ...user.value, status: 'active' }
  } catch (err: any) {
    alert(`Lỗi mở khóa tài khoản: ${err.message}`)
  } finally {
    actionLoading.value = false
    showUnlockConfirm.value = false
  }
}

const roleLabels: Record<string, string> = {
  customer: 'Khách hàng',
  provider: 'Nhà cung cấp',
  admin: 'Quản trị viên',
}
</script>

<template>
  <div class="space-y-6 max-w-2xl">
    <!-- Back -->
    <button
      class="flex items-center gap-2 text-sm text-[var(--text-muted)] hover:text-[var(--text-main)] admin-transition"
      @click="router.back()"
    >
      <ArrowLeft class="w-4 h-4" />
      Quay lại danh sách
    </button>

    <!-- Loading -->
    <div v-if="loading" class="space-y-4">
      <div class="h-6 w-48 bg-[var(--bg-surface-subtle)] rounded animate-pulse" />
      <div class="h-48 bg-[var(--bg-surface-subtle)] rounded-[var(--radius-md)] animate-pulse" />
    </div>

    <!-- Error -->
    <div v-else-if="error" class="flex items-center gap-3 p-4 rounded-[var(--radius-md)] bg-[var(--color-danger-subtle)] text-[var(--color-danger)]">
      <AlertTriangle class="w-5 h-5 shrink-0" />
      {{ error }}
    </div>

    <template v-else-if="user">
      <!-- User card -->
      <div class="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[var(--radius-md)] p-6 shadow-[var(--shadow-card)]">
        <div class="flex items-start gap-4 mb-5">
          <!-- Avatar -->
          <div class="w-14 h-14 rounded-full bg-[var(--color-primary-subtle)] flex items-center justify-center shrink-0">
            <span class="text-xl font-bold text-[var(--color-primary)]">
              {{ user.fullName.charAt(0).toUpperCase() }}
            </span>
          </div>
          <div class="flex-1">
            <div class="flex items-center gap-2 flex-wrap">
              <h2 class="text-lg font-semibold text-[var(--text-main)]">{{ user.fullName }}</h2>
              <Shield v-if="user.role === 'admin'" class="w-4 h-4 text-[var(--color-primary)]" />
            </div>
            <p class="text-sm text-[var(--text-muted)]">{{ user.email || user.phone || '—' }}</p>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-xs font-medium text-[var(--text-muted)] bg-[var(--bg-surface-subtle)] px-2 py-1 rounded-full border border-[var(--border-subtle)]">
              {{ roleLabels[user.role] || user.role }}
            </span>
            <StatusBadge :status="user.status" size="md" />
          </div>
        </div>

        <div class="grid grid-cols-2 gap-4 text-sm border-t border-[var(--border-subtle)] pt-4">
          <div>
            <p class="text-[var(--text-muted)] text-xs mb-0.5">ID</p>
            <p class="font-mono text-xs text-[var(--text-main)]">{{ user.id }}</p>
          </div>
          <div>
            <p class="text-[var(--text-muted)] text-xs mb-0.5">Email</p>
            <p class="text-[var(--text-main)]">{{ user.email || '—' }}</p>
          </div>
          <div>
            <p class="text-[var(--text-muted)] text-xs mb-0.5">Số điện thoại</p>
            <p class="text-[var(--text-main)]">{{ user.phone || '—' }}</p>
          </div>
          <div>
            <p class="text-[var(--text-muted)] text-xs mb-0.5">Ngày tạo</p>
            <p class="text-[var(--text-main)]">{{ new Date(user.createdAt).toLocaleDateString('vi-VN') }}</p>
          </div>
        </div>
      </div>

      <!-- Action buttons — Khóa/Mở khóa -->
      <div
        v-if="user.role !== 'admin'"
        class="flex items-center gap-3 p-4 rounded-[var(--radius-md)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
      >
        <div class="flex-1">
          <p class="text-sm font-medium text-[var(--text-main)]">Quản lý trạng thái tài khoản</p>
          <p class="text-xs text-[var(--text-muted)] mt-0.5">
            Khóa tài khoản sẽ ngăn người dùng đăng nhập. Hành động này cần xác nhận.
          </p>
        </div>
        <button
          v-if="canLock"
          id="btn-lock-user"
          class="flex items-center gap-2 px-4 py-2 rounded-[var(--radius-sm)] text-sm font-medium bg-[var(--color-danger)] hover:bg-red-700 text-white admin-transition"
          @click="showLockConfirm = true"
        >
          <Lock class="w-4 h-4" />
          Khóa tài khoản
        </button>
        <button
          v-if="canUnlock"
          id="btn-unlock-user"
          class="flex items-center gap-2 px-4 py-2 rounded-[var(--radius-sm)] text-sm font-medium bg-[var(--color-success)] hover:bg-green-700 text-white admin-transition"
          @click="showUnlockConfirm = true"
        >
          <Unlock class="w-4 h-4" />
          Mở khóa tài khoản
        </button>
      </div>
    </template>

    <!-- ConfirmDialog — Khóa tài khoản -->
    <ConfirmDialog
      :open="showLockConfirm"
      title="Xác nhận khóa tài khoản"
      :message="`Bạn sắp khóa tài khoản của '${user?.fullName}'. Người dùng sẽ không thể đăng nhập cho đến khi tài khoản được mở khóa.`"
      confirm-label="Khóa tài khoản"
      variant="danger"
      :loading="actionLoading"
      @confirm="handleLock"
      @cancel="showLockConfirm = false"
    />

    <!-- ConfirmDialog — Mở khóa tài khoản -->
    <ConfirmDialog
      :open="showUnlockConfirm"
      title="Xác nhận mở khóa tài khoản"
      :message="`Bạn sắp mở khóa tài khoản của '${user?.fullName}'. Người dùng sẽ có thể đăng nhập trở lại.`"
      confirm-label="Mở khóa"
      variant="info"
      :loading="actionLoading"
      @confirm="handleUnlock"
      @cancel="showUnlockConfirm = false"
    />
  </div>
</template>

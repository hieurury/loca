<script setup lang="ts">
/**
 * UserDetailPage.vue — Chi tiết tài khoản người dùng
 * Bố cục phẳng chuyên nghiệp, trực quan, loại bỏ các chi tiết thừa
 */
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  Lock,
  Unlock,
  AlertTriangle,
  Mail,
  Phone,
  Calendar,
  Fingerprint,
} from 'lucide-vue-next'
import { adminService, type UserItem } from '@/services/admin.service'
import StatusBadge from '@/ui/components/StatusBadge.vue'
import ConfirmDialog from '@/ui/components/ConfirmDialog.vue'

const route = useRoute()
const router = useRouter()

const user = ref<UserItem | null>(null)
const loading = ref(true)
const actionLoading = ref(false)
const error = ref<string | null>(null)

// Dialog states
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

const canLock = computed(() => user.value && (user.value.status === 'ACTIVE' || user.value.status === 'active') && user.value.role !== 'ADMIN' && user.value.role !== 'admin')
const canUnlock = computed(() => user.value && (user.value.status === 'LOCKED' || user.value.status === 'locked'))

async function handleLock() {
  if (!user.value) return
  actionLoading.value = true
  try {
    await adminService.lockUser(user.value.id)
    user.value = { ...user.value, status: 'LOCKED' }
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
    user.value = { ...user.value, status: 'ACTIVE' }
  } catch (err: any) {
    alert(`Lỗi mở khóa tài khoản: ${err.message}`)
  } finally {
    actionLoading.value = false
    showUnlockConfirm.value = false
  }
}

const userInitial = computed(() => {
  if (!user.value?.fullName) return 'U'
  return user.value.fullName.trim().charAt(0).toUpperCase()
})

function formatDateTime(isoString?: string): string {
  if (!isoString) return '—'
  try {
    const date = new Date(isoString)
    return date.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return '—'
  }
}
</script>

<template>
  <div class="space-y-4 w-full select-none">
    <!-- NÚT QUAY LẠI -->
    <div>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
        @click="router.back()"
      >
        <ArrowLeft class="w-3.5 h-3.5 text-[#0F6E56]" />
        <span>Quay lại danh sách người dùng</span>
      </button>
    </div>

    <!-- LOADING SKELETON -->
    <div v-if="loading" class="space-y-3">
      <div class="h-6 w-48 bg-[var(--bg-surface-subtle)] rounded animate-pulse" />
      <div class="h-44 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded animate-pulse" />
    </div>

    <!-- ERROR -->
    <div
      v-else-if="error"
      class="flex items-center gap-2 p-3 rounded border border-rose-200 dark:border-rose-900/50 bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 text-xs"
    >
      <AlertTriangle class="w-4 h-4 shrink-0" />
      <span>{{ error }}</span>
    </div>

    <!-- CHI TIẾT TÀI KHOẢN -->
    <template v-else-if="user">
      <!-- THẺ THÔNG TIN CHÍNH -->
      <div class="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5">
        <!-- HEADER NGANG PHẲNG -->
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border-subtle)]">
          <div class="flex items-center gap-3.5">
            <div class="w-12 h-12 rounded-full bg-teal-50 dark:bg-teal-950/60 text-[#0F6E56] dark:text-teal-400 font-bold text-lg flex items-center justify-center shrink-0 border border-teal-200 dark:border-teal-800">
              {{ userInitial }}
            </div>
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <h1 class="text-base sm:text-lg font-bold text-[var(--text-main)]">
                  {{ user.fullName }}
                </h1>
                <StatusBadge :status="user.role" />
                <StatusBadge :status="user.status" />
              </div>
              <p class="text-xs text-[var(--text-muted)] mt-0.5">
                Mã định danh: <span class="font-mono text-[var(--text-main)]">{{ user.id }}</span>
              </p>
            </div>
          </div>

          <div class="text-xs text-[var(--text-muted)] sm:text-right shrink-0">
            <span class="block">Tạo lúc</span>
            <span class="font-medium text-[var(--text-main)]">{{ formatDateTime(user.createdAt) }}</span>
          </div>
        </div>

        <!-- LƯỚI THÔNG TIN CHI TIẾT (2 CỘT) -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div class="p-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]">
            <span class="text-[var(--text-muted)] flex items-center gap-1.5 mb-1 font-medium">
              <Mail class="w-3.5 h-3.5 text-[#0F6E56]" />
              Địa chỉ Email
            </span>
            <p class="font-medium text-[var(--text-main)] truncate">
              {{ user.email || 'Chưa thiết lập email' }}
            </p>
          </div>

          <div class="p-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]">
            <span class="text-[var(--text-muted)] flex items-center gap-1.5 mb-1 font-medium">
              <Phone class="w-3.5 h-3.5 text-[#0F6E56]" />
              Số điện thoại
            </span>
            <p class="font-medium font-mono text-[var(--text-main)]">
              {{ user.phone || 'Chưa có số điện thoại' }}
            </p>
          </div>

          <div class="p-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]">
            <span class="text-[var(--text-muted)] flex items-center gap-1.5 mb-1 font-medium">
              <Calendar class="w-3.5 h-3.5 text-[#0F6E56]" />
              Cập nhật gần nhất
            </span>
            <p class="font-medium text-[var(--text-main)]">
              {{ formatDateTime(user.updatedAt) }}
            </p>
          </div>

          <div class="p-3 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]">
            <span class="text-[var(--text-muted)] flex items-center gap-1.5 mb-1 font-medium">
              <Fingerprint class="w-3.5 h-3.5 text-[#0F6E56]" />
              Phân quyền tài khoản
            </span>
            <p class="font-medium text-[var(--text-main)] uppercase tracking-wide">
              {{ user.role }}
            </p>
          </div>
        </div>
      </div>

      <!-- QUẢN TRỊ TRẠNG THÁI QUYỀN TRUY CẬP -->
      <div
        v-if="user.role !== 'admin' && user.role !== 'ADMIN'"
        class="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div>
          <p class="text-xs font-semibold text-[var(--text-main)]">Trạng thái quyền truy cập</p>
          <p class="text-xs text-[var(--text-muted)] mt-0.5">
            Khóa tài khoản sẽ ngăn người dùng đăng nhập và thực hiện thao tác trên hệ thống.
          </p>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <button
            v-if="canLock"
            type="button"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium text-rose-600 hover:text-white bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-600 border border-rose-200 dark:border-rose-900/50 transition-colors cursor-pointer"
            @click="showLockConfirm = true"
          >
            <Lock class="w-3.5 h-3.5" />
            <span>Khóa tài khoản</span>
          </button>

          <button
            v-if="canUnlock"
            type="button"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium text-white bg-[#0F6E56] hover:bg-[#08503E] transition-colors cursor-pointer"
            @click="showUnlockConfirm = true"
          >
            <Unlock class="w-3.5 h-3.5" />
            <span>Mở khóa tài khoản</span>
          </button>
        </div>
      </div>
    </template>

    <!-- CONFIRM KHÓA -->
    <ConfirmDialog
      :open="showLockConfirm"
      title="Xác nhận khóa tài khoản"
      :message="`Bạn có chắc muốn khóa quyền truy cập của tài khoản '${user?.fullName}' không?`"
      confirm-label="Khóa tài khoản"
      variant="danger"
      icon-type="lock"
      :loading="actionLoading"
      @confirm="handleLock"
      @cancel="showLockConfirm = false"
    />

    <!-- CONFIRM MỞ KHÓA -->
    <ConfirmDialog
      :open="showUnlockConfirm"
      title="Xác nhận mở khóa tài khoản"
      :message="`Bạn có chắc muốn khôi phục quyền truy cập cho tài khoản '${user?.fullName}' không?`"
      confirm-label="Mở khóa"
      variant="success"
      icon-type="unlock"
      :loading="actionLoading"
      @confirm="handleUnlock"
      @cancel="showUnlockConfirm = false"
    />
  </div>
</template>

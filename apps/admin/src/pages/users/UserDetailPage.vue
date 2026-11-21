<script setup lang="ts">
/**
 * UserDetailPage.vue — Chi tiết tài khoản người dùng
 * Bố cục phẳng chuyên nghiệp, trực quan, loại bỏ các chi tiết thừa
 */
import { ref, computed, watch, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, ArrowRight, Lock, Unlock, Shield, Store, UserRound } from 'lucide-vue-next'
import { adminService, type UserDetail } from '@/services/admin.service'
import StatusBadge from '@/ui/components/StatusBadge.vue'
import ServiceArtwork from '@/ui/components/ServiceArtwork.vue'
import defaultAvatar from '@/assets/default-user-avatar.png'
import defaultServiceAvatar from '@/assets/default-service-avatar.png'
import ConfirmDialog from '@/ui/components/ConfirmDialog.vue'
import { useAdminAuthStore } from '@/store/auth'

const auth = useAdminAuthStore()
const route = useRoute(), router = useRouter()
const user = ref<UserDetail | null>(null), loading = ref(true), actionLoading = ref(false)
const error = ref<string | null>(null), actionError = ref(''), notice = ref('')
const roleTarget = ref<'USER'|'ADMIN'>('USER'), roleReason = ref(''), deleteReason = ref('')
const showRoleConfirm = ref(false), showDeleteConfirm = ref(false)
const showLockConfirm = ref(false), showUnlockConfirm = ref(false)
let targetGeneration = 0
const canManageRole = computed(() => user.value && user.value.id !== auth.user?.id && ['USER','ADMIN'].includes(user.value.role))
const canDelete = computed(() => user.value && user.value.id !== auth.user?.id && user.value.role === 'USER')
const canonicalRole = computed(() => user.value?.role === 'ADMIN' ? 'ADMIN' : 'USER')
const canLock = computed(() => user.value && ['ACTIVE','active'].includes(user.value.status) && !['ADMIN','admin'].includes(user.value.role))
const canUnlock = computed(() => user.value && ['LOCKED','locked'].includes(user.value.status))
function currentTarget(id: string, generation: number) {
  return generation === targetGeneration && String(route.params.id) === id
}
async function loadUser(value = route.params.id) {
  const id = String(value), generation = ++targetGeneration
  user.value = null
  loading.value = true
  actionLoading.value = false
  error.value = null
  actionError.value = ''
  notice.value = ''
  roleReason.value = ''
  deleteReason.value = ''
  roleTarget.value = 'USER'
  showRoleConfirm.value = false
  showDeleteConfirm.value = false
  showLockConfirm.value = false
  showUnlockConfirm.value = false
  try {
    const result = await adminService.getUser(id)
    if (!currentTarget(id, generation)) return
    user.value = result
    roleTarget.value = result.role === 'ADMIN' ? 'USER' : 'ADMIN'
  } catch (e) {
    if (currentTarget(id, generation)) error.value = e instanceof Error ? e.message : 'Không thể tải tài khoản.'
  } finally {
    if (currentTarget(id, generation)) loading.value = false
  }
}
watch(() => route.params.id, loadUser, { immediate: true })
onUnmounted(() => { targetGeneration++ })

async function handleRole() {
  if (!user.value || actionLoading.value || !canManageRole.value || roleTarget.value === canonicalRole.value || !roleReason.value.trim()) return
  const id = user.value.id, generation = targetGeneration, nextRole = roleTarget.value, expectedRole = canonicalRole.value, reason = roleReason.value.trim()
  actionLoading.value = true
  actionError.value = ''
  notice.value = ''
  try {
    await adminService.updateUserRole(id, nextRole, expectedRole, reason)
    if (!currentTarget(id, generation)) return
    const refreshed = await adminService.getUser(id)
    if (!currentTarget(id, generation)) return
    user.value = refreshed
    roleReason.value = ''
    roleTarget.value = refreshed.role === 'ADMIN' ? 'USER' : 'ADMIN'
    notice.value = 'Đã cập nhật vai trò tài khoản.'
  } catch (e) {
    if (currentTarget(id, generation)) actionError.value = e instanceof Error ? e.message : 'Không thể đổi vai trò.'
  } finally {
    if (currentTarget(id, generation)) { actionLoading.value = false; showRoleConfirm.value = false }
  }
}
async function handleDelete() {
  if (!user.value || actionLoading.value || !canDelete.value || !deleteReason.value.trim()) return
  const id = user.value.id, generation = targetGeneration, reason = deleteReason.value.trim()
  actionLoading.value = true
  actionError.value = ''
  try {
    await adminService.deleteUser(id, reason)
    if (currentTarget(id, generation)) await router.push('/users')
  } catch (e) {
    if (currentTarget(id, generation)) actionError.value = e instanceof Error ? e.message : 'Không thể xóa mềm tài khoản.'
  } finally {
    if (currentTarget(id, generation)) { actionLoading.value = false; showDeleteConfirm.value = false }
  }
}
async function handleLock() {
  if (!user.value || actionLoading.value || !canLock.value) return
  const id = user.value.id, generation = targetGeneration
  actionLoading.value = true
  actionError.value = ''
  try {
    await adminService.lockUser(id)
    if (currentTarget(id, generation) && user.value?.id === id) user.value = { ...user.value, status: 'LOCKED' }
  } catch (e) {
    if (currentTarget(id, generation)) actionError.value = e instanceof Error ? e.message : 'Không thể khóa tài khoản.'
  } finally {
    if (currentTarget(id, generation)) { actionLoading.value = false; showLockConfirm.value = false }
  }
}
async function handleUnlock() {
  if (!user.value || actionLoading.value || !canUnlock.value) return
  const id = user.value.id, generation = targetGeneration
  actionLoading.value = true
  actionError.value = ''
  try {
    await adminService.unlockUser(id)
    if (currentTarget(id, generation) && user.value?.id === id) user.value = { ...user.value, status: 'ACTIVE' }
  } catch (e) {
    if (currentTarget(id, generation)) actionError.value = e instanceof Error ? e.message : 'Không thể mở khóa tài khoản.'
  } finally {
    if (currentTarget(id, generation)) { actionLoading.value = false; showUnlockConfirm.value = false }
  }
}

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
      timeZone: 'Asia/Ho_Chi_Minh',
    })
  } catch {
    return '—'
  }
}
</script>

<template>
  <div class="admin-page user-detail">
    <RouterLink class="user-back" to="/users"><ArrowLeft :size="16" /> Danh sách người dùng</RouterLink>
    <p v-if="loading" class="admin-empty" role="status">Đang tải tài khoản…</p>
    <div v-else-if="error" class="admin-notice admin-error" role="alert">{{ error }} <button class="admin-button" @click="loadUser()">Thử lại</button></div>

    <template v-else-if="user">
      <header class="user-card user-heading">
        <ServiceArtwork :src="user.avatarUrl" :fallback-src="defaultAvatar" />
        <div>
          <h1>{{ user.fullName || 'Tài khoản chưa đặt tên' }}</h1>
          <div class="user-actions"><StatusBadge :status="user.role" size="md" /><StatusBadge :status="user.status" size="md" /></div>
        </div>
      </header>
      <p v-if="actionError" class="admin-notice admin-error" role="alert">{{ actionError }}</p>
      <p v-if="notice" class="admin-notice" role="status">{{ notice }}</p>
      <div class="user-columns">
        <div class="user-stack">
          <section class="user-card">
            <h2><UserRound :size="18" /> Hồ sơ tài khoản</h2>
            <dl class="user-facts">
              <div><dt>Email</dt><dd>{{ user.email || 'Chưa có email' }}</dd></div>
              <div><dt>Điện thoại</dt><dd>{{ user.phone || 'Chưa có số điện thoại' }}</dd></div>
              <div><dt>Ngày tạo</dt><dd>{{ formatDateTime(user.createdAt) }}</dd></div>
              <div><dt>Cập nhật</dt><dd>{{ formatDateTime(user.updatedAt) }}</dd></div>
              <div class="user-id"><dt>Mã tài khoản</dt><dd>{{ user.id }}</dd></div>
            </dl>
          </section>
          <section class="user-card">
            <h2><Store :size="18" /> Dịch vụ sở hữu <span v-if="user.ownedServices" class="user-count">{{ user.ownedServices.length }}</span></h2>
            <p v-if="!user.ownedServices" class="admin-muted">Chưa tải được danh sách dịch vụ.</p>
            <p v-else-if="!user.ownedServices.length" class="admin-muted">Tài khoản chưa sở hữu dịch vụ.</p>
            <RouterLink v-for="service in user.ownedServices" :key="service.id" :to="'/services/' + service.id" class="owned-service">
              <ServiceArtwork :src="service.avatarUrl" :fallback-src="defaultServiceAvatar" />
              <strong>{{ service.name }}</strong>
              <StatusBadge :status="service.approvalStatus" />
              <ArrowRight :size="15" />
            </RouterLink>
          </section>
        </div>
        <aside class="user-stack" aria-label="Quản trị tài khoản">
          <section class="user-card">
            <h2><Shield :size="18" /> Quyền truy cập</h2>
            <StatusBadge :status="user.status" size="md" />
            <button v-if="canLock" type="button" class="admin-button danger" :disabled="actionLoading" @click="showLockConfirm = true"><Lock :size="16" /> Khóa tài khoản</button>
            <button v-if="canUnlock" type="button" class="admin-button user-primary" :disabled="actionLoading" @click="showUnlockConfirm = true"><Unlock :size="16" /> Mở khóa tài khoản</button>
          </section>
          <details v-if="canManageRole" class="user-card">
            <summary>Đổi vai trò</summary>
            <form class="account-form" @submit.prevent="!actionLoading && roleTarget !== canonicalRole && roleReason.trim() && (showRoleConfirm = true)">
              <label>Vai trò mới<select v-model="roleTarget" class="admin-input" :disabled="actionLoading"><option value="USER">Người dùng</option><option value="ADMIN">Quản trị viên</option></select></label>
              <label>Lý do đổi vai trò<textarea v-model="roleReason" class="admin-input" rows="3" required maxlength="1000" :disabled="actionLoading" /></label>
              <button class="admin-button" :disabled="actionLoading || roleTarget === canonicalRole || !roleReason.trim()">Xem lại thay đổi</button>
            </form>
          </details>
          <details v-if="canDelete" class="user-card user-danger">
            <summary>Xóa mềm tài khoản</summary>
            <form class="account-form" @submit.prevent="!actionLoading && deleteReason.trim() && (showDeleteConfirm = true)">
              <p>Tài khoản sẽ ngừng truy cập. Lịch sử hoạt động được giữ lại.</p>
              <label>Lý do xóa<textarea v-model="deleteReason" class="admin-input" rows="3" required maxlength="1000" :disabled="actionLoading" /></label>
              <button class="admin-button danger" :disabled="actionLoading || !deleteReason.trim()">Xóa mềm tài khoản</button>
            </form>
          </details>
        </aside>
      </div>
    </template>
    <ConfirmDialog :open="showRoleConfirm" title="Xác nhận đổi vai trò" :message="`Đổi vai trò của ${user?.fullName} (${user?.email||user?.id}) thành ${roleTarget==='ADMIN'?'Quản trị viên với toàn quyền quản trị':'Người dùng, gỡ quyền quản trị'}? Lý do: ${roleReason}`" confirm-label="Xác nhận đổi vai trò" variant="warning" :loading="actionLoading" @confirm="handleRole" @cancel="showRoleConfirm=false"/>
    <ConfirmDialog :open="showDeleteConfirm" title="Xác nhận xóa mềm tài khoản" :message="`Xóa mềm ${user?.fullName} (${user?.email||user?.id})? Tài khoản sẽ ngừng truy cập; lịch sử được giữ nguyên. Lý do: ${deleteReason}`" confirm-label="Xóa mềm tài khoản" variant="danger" :loading="actionLoading" @confirm="handleDelete" @cancel="showDeleteConfirm=false"/>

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

<style scoped>
.user-detail, .user-stack { display: grid; gap: 14px; min-width: 0; }
.user-back { display: inline-flex; align-items: center; gap: 8px; width: fit-content; color: var(--text-muted); }
.user-card { display: grid; justify-items: start; gap: 12px; padding: 16px; min-width: 0; border: 1px solid var(--border-subtle); border-radius: 10px; background: var(--bg-surface); }
.user-card h2 { display: flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 650; }
.user-heading { display: flex; align-items: center; gap: 14px; }
.user-heading :deep(.service-artwork) { width: 64px; height: 64px; }
.user-heading h1 { font-size: clamp(20px, 3vw, 28px); font-weight: 650; overflow-wrap: anywhere; }
.user-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.user-columns { display: grid; grid-template-columns: minmax(0, 1fr) minmax(280px, 340px); align-items: start; gap: 14px; }
.user-facts { width: 100%; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.user-facts > div { padding: 10px; border-radius: 6px; background: var(--bg-surface-subtle); }
.user-facts dt, .account-form p { color: var(--text-muted); font-size: 13px; }
.user-facts dd { margin-top: 3px; overflow-wrap: anywhere; }
.user-id { grid-column: 1 / -1; }
.owned-service { width: 100%; display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: center; gap: 8px; padding: 6px; border-radius: 6px; overflow-wrap: anywhere; }
.owned-service:hover, .user-count { background: var(--bg-surface-subtle); }
.owned-service :deep(.service-artwork) { width: 36px; height: 36px; }
.user-count { border-radius: 5px; padding: 2px 6px; font-size: 12px; }
.user-card summary { cursor: pointer; font-weight: 600; }
.account-form { display: grid; justify-items: start; gap: 12px; width: 100%; margin-top: 12px; }
.account-form label { display: grid; gap: 5px; width: 100%; }
.user-primary { background: var(--color-primary); color: white; }
.user-primary:hover { background: var(--color-primary-hover); }
.user-danger summary { color: var(--color-danger); }
@media (max-width: 950px) { .user-columns { grid-template-columns: 1fr; } }
</style>

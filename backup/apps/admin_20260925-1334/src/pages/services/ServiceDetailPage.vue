<script setup lang="ts">
/**
 * ServiceDetailPage.vue — Chi tiết dịch vụ + Hành động duyệt/từ chối
 * Theo SRS: tất cả hành động có tác động dữ liệu PHẢI qua ConfirmDialog.
 * Khi dịch vụ có revision pending → hiển thị rõ "Đang duyệt REVISION" chứ không phải dịch vụ gốc.
 */
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, CheckCircle, XCircle, RefreshCw, AlertTriangle } from 'lucide-vue-next'
import { adminService, type ServiceDetail } from '@/services/admin.service'
import StatusBadge from '@/ui/components/StatusBadge.vue'
import ConfirmDialog from '@/ui/components/ConfirmDialog.vue'

const route = useRoute()
const router = useRouter()

const service = ref<ServiceDetail | null>(null)
const loading = ref(true)
const actionLoading = ref(false)
const error = ref<string | null>(null)

// Confirm dialogs
const showApproveConfirm = ref(false)
const showRejectConfirm = ref(false)
const rejectReason = ref('')

onMounted(async () => {
  try {
    service.value = await adminService.getService(route.params.id as string)
  } catch (err: any) {
    error.value = err.message || 'Không thể tải thông tin dịch vụ'
  } finally {
    loading.value = false
  }
})

const isRevisionContext = computed(() => service.value?.hasPendingRevision && service.value?.pendingRevision)
const approveLabel = computed(() =>
  isRevisionContext.value ? 'Duyệt REVISION' : 'Duyệt dịch vụ'
)

async function handleApprove() {
  if (!service.value) return
  actionLoading.value = true
  try {
    await adminService.approveService(service.value.id)
    router.push('/services')
  } catch (err: any) {
    alert(`Lỗi duyệt dịch vụ: ${err.message}`)
  } finally {
    actionLoading.value = false
    showApproveConfirm.value = false
  }
}

async function handleReject() {
  if (!service.value || !rejectReason.value.trim()) return
  actionLoading.value = true
  try {
    await adminService.rejectService(service.value.id, rejectReason.value.trim())
    router.push('/services')
  } catch (err: any) {
    alert(`Lỗi từ chối dịch vụ: ${err.message}`)
  } finally {
    actionLoading.value = false
    showRejectConfirm.value = false
  }
}
</script>

<template>
  <div class="space-y-6 max-w-3xl">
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
      <div class="h-32 bg-[var(--bg-surface-subtle)] rounded-[var(--radius-md)] animate-pulse" />
    </div>

    <!-- Error -->
    <div v-else-if="error" class="flex items-center gap-3 p-4 rounded-[var(--radius-md)] bg-[var(--color-danger-subtle)] text-[var(--color-danger)]">
      <AlertTriangle class="w-5 h-5 shrink-0" />
      {{ error }}
    </div>

    <template v-else-if="service">
      <!-- Revision context warning -->
      <div
        v-if="isRevisionContext"
        class="flex items-start gap-3 p-4 rounded-[var(--radius-md)] bg-[var(--color-info-subtle)] border border-[var(--color-info)]/20"
      >
        <RefreshCw class="w-5 h-5 text-[var(--color-info)] shrink-0 mt-0.5" />
        <div>
          <p class="text-sm font-semibold text-[var(--color-info)]">Dịch vụ này có REVISION đang chờ duyệt</p>
          <p class="text-xs text-[var(--color-info)]/80 mt-0.5">
            Hành động duyệt/từ chối bên dưới sẽ áp dụng cho REVISION (không phải dịch vụ gốc).
            Dữ liệu hiển thị là thông tin của revision đang pending.
          </p>
        </div>
      </div>

      <!-- Service info card -->
      <div class="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[var(--radius-md)] p-6 shadow-[var(--shadow-card)]">
        <div class="flex items-start justify-between mb-4">
          <div>
            <h2 class="text-lg font-semibold text-[var(--text-main)]">{{ service.name }}</h2>
            <p class="text-sm text-[var(--text-muted)] mt-0.5">ID: {{ service.id }}</p>
          </div>
          <div class="flex items-center gap-2">
            <StatusBadge :status="service.approvalStatus" size="md" />
            <StatusBadge :status="service.operatingStatus" size="md" />
          </div>
        </div>

        <div class="grid grid-cols-2 gap-4 text-sm">
          <div>
            <p class="text-[var(--text-muted)] text-xs mb-0.5">Nhà cung cấp</p>
            <p class="text-[var(--text-main)] font-medium">{{ service.providerName || '—' }}</p>
          </div>
          <div>
            <p class="text-[var(--text-muted)] text-xs mb-0.5">Danh mục</p>
            <p class="text-[var(--text-main)] font-medium">{{ service.categoryName || '—' }}</p>
          </div>
          <div>
            <p class="text-[var(--text-muted)] text-xs mb-0.5">Địa chỉ</p>
            <p class="text-[var(--text-main)]">{{ service.address || '—' }}</p>
          </div>
          <div>
            <p class="text-[var(--text-muted)] text-xs mb-0.5">Điện thoại</p>
            <p class="text-[var(--text-main)]">{{ service.phone || '—' }}</p>
          </div>
          <div class="col-span-2">
            <p class="text-[var(--text-muted)] text-xs mb-0.5">Mô tả</p>
            <p class="text-[var(--text-main)]">{{ service.description || '—' }}</p>
          </div>
          <div v-if="service.rejectionReason" class="col-span-2">
            <p class="text-[var(--text-muted)] text-xs mb-0.5">Lý do từ chối trước đó</p>
            <p class="text-[var(--color-danger)] text-sm">{{ service.rejectionReason }}</p>
          </div>
        </div>
      </div>

      <!-- Revision details if any -->
      <div
        v-if="service.pendingRevision"
        class="bg-[var(--bg-surface)] border border-[var(--color-info)]/20 rounded-[var(--radius-md)] p-5"
      >
        <h3 class="text-sm font-semibold text-[var(--text-main)] mb-3">Thông tin Revision đang pending</h3>
        <div class="text-xs text-[var(--text-muted)] space-y-1">
          <p>Revision ID: <code class="font-mono text-[var(--text-main)]">{{ service.pendingRevision.id }}</code></p>
          <p>Trạng thái: <StatusBadge :status="service.pendingRevision.revisionStatus" /></p>
          <p>Nộp lúc: {{ new Date(service.pendingRevision.submittedAt).toLocaleString('vi-VN') }}</p>
        </div>
        <div class="mt-3">
          <p class="text-xs text-[var(--text-muted)] mb-1.5">Các trường thay đổi:</p>
          <pre class="text-xs font-mono bg-[var(--bg-surface-subtle)] rounded p-3 overflow-x-auto text-[var(--text-main)]">{{ JSON.stringify(service.pendingRevision.changedFields, null, 2) }}</pre>
        </div>
      </div>

      <!-- Action buttons — CHỈ hiện khi cần hành động -->
      <div
        v-if="service.approvalStatus === 'pending' || service.hasPendingRevision"
        class="flex items-center gap-3 pt-2"
      >
        <!-- Approve -->
        <button
          id="btn-approve-service"
          :class="[
            'flex items-center gap-2 px-5 py-2.5 rounded-[var(--radius-sm)] text-sm font-semibold admin-transition',
            'bg-[var(--color-success)] hover:bg-green-700 text-white',
          ]"
          @click="showApproveConfirm = true"
        >
          <CheckCircle class="w-4 h-4" />
          {{ approveLabel }}
        </button>

        <!-- Reject -->
        <button
          id="btn-reject-service"
          :class="[
            'flex items-center gap-2 px-5 py-2.5 rounded-[var(--radius-sm)] text-sm font-semibold admin-transition',
            'bg-[var(--color-danger)] hover:bg-red-700 text-white',
          ]"
          @click="showRejectConfirm = true"
        >
          <XCircle class="w-4 h-4" />
          Từ chối
        </button>
      </div>
    </template>

    <!-- ConfirmDialog — Duyệt -->
    <ConfirmDialog
      :open="showApproveConfirm"
      :title="`Xác nhận ${approveLabel}`"
      :message="isRevisionContext
        ? `Bạn sắp duyệt REVISION của dịch vụ '${service?.name}'. Thông tin dịch vụ sẽ được cập nhật theo revision này.`
        : `Bạn sắp duyệt dịch vụ '${service?.name}'. Dịch vụ sẽ được hiển thị trên nền tảng sau khi duyệt.`"
      :confirm-label="approveLabel"
      variant="info"
      :loading="actionLoading"
      @confirm="handleApprove"
      @cancel="showApproveConfirm = false"
    />

    <!-- ConfirmDialog — Từ chối (kèm lý do) -->
    <Teleport to="body">
      <Transition name="dialog-fade">
        <div
          v-if="showRejectConfirm"
          class="fixed inset-0 z-[9999] flex items-center justify-center p-4"
          @click.self="!actionLoading && (showRejectConfirm = false)"
        >
          <div class="absolute inset-0 bg-black/50 backdrop-blur-sm" />
          <div class="relative w-full max-w-md rounded-[var(--radius-lg)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-dropdown)] p-6">
            <div class="flex items-start gap-4 mb-4">
              <XCircle class="w-6 h-6 text-red-500 shrink-0 mt-0.5" />
              <div>
                <h3 class="text-base font-semibold text-[var(--text-main)]">Xác nhận từ chối dịch vụ</h3>
                <p class="mt-1 text-sm text-[var(--text-muted)]">
                  Nhập lý do từ chối để thông báo cho nhà cung cấp.
                </p>
              </div>
            </div>
            <textarea
              v-model="rejectReason"
              placeholder="Lý do từ chối (bắt buộc)..."
              rows="3"
              class="w-full px-3 py-2 text-sm rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--color-primary)] resize-none mb-4"
            />
            <div class="flex justify-end gap-3">
              <button
                :disabled="actionLoading"
                class="px-4 py-2 text-sm rounded-[var(--radius-sm)] border border-[var(--border-subtle)] text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] admin-transition"
                @click="showRejectConfirm = false"
              >
                Hủy
              </button>
              <button
                :disabled="!rejectReason.trim() || actionLoading"
                class="px-4 py-2 text-sm font-medium rounded-[var(--radius-sm)] bg-red-600 hover:bg-red-700 text-white disabled:opacity-50 admin-transition"
                @click="handleReject"
              >
                {{ actionLoading ? 'Đang xử lý...' : 'Xác nhận từ chối' }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

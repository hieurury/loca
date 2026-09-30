<script setup lang="ts">
/**
 * ServiceDetailPage.vue — Chi tiết dịch vụ tối giản
 * Sử dụng bộ màu nền tảng Teal 600 / Coral 400
 */
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  MapPin,
  Phone,
  User,
  Tag,
  FileText,
} from 'lucide-vue-next'
import { adminService, type ServiceDetail } from '@/services/admin.service'
import StatusBadge from '@/ui/components/StatusBadge.vue'
import ConfirmDialog from '@/ui/components/ConfirmDialog.vue'

const route = useRoute()
const router = useRouter()

const service = ref<ServiceDetail | null>(null)
const loading = ref(true)
const actionLoading = ref(false)
const error = ref<string | null>(null)

// Dialog states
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

const isRevisionContext = computed(() => !!(service.value?.hasPendingRevision && service.value?.pendingRevision))
const approveLabel = computed(() => isRevisionContext.value ? 'Duyệt bản sửa đổi (Revision)' : 'Phê duyệt dịch vụ')

async function handleApprove() {
  if (!service.value) return
  actionLoading.value = true
  try {
    await adminService.approveService(service.value.id)
    router.push('/services')
  } catch (err: any) {
    alert(`Lỗi phê duyệt: ${err.message}`)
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
    alert(`Lỗi từ chối: ${err.message}`)
  } finally {
    actionLoading.value = false
    showRejectConfirm.value = false
  }
}
</script>

<template>
  <div class="space-y-4 max-w-3xl select-none">
    <!-- NÚT QUAY LẠI -->
    <div>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
        @click="router.back()"
      >
        <ArrowLeft class="w-3.5 h-3.5 text-[#0F6E56]" />
        <span>Quay lại danh sách</span>
      </button>
    </div>

    <!-- LOADING -->
    <div v-if="loading" class="space-y-3">
      <div class="h-6 w-48 bg-[var(--bg-surface-subtle)] rounded animate-pulse" />
      <div class="h-48 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl animate-pulse" />
    </div>

    <!-- ERROR -->
    <div
      v-else-if="error"
      class="flex items-center gap-2 p-3 rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 text-xs"
    >
      <AlertTriangle class="w-4 h-4 shrink-0" />
      <span>{{ error }}</span>
    </div>

    <!-- CHI TIẾT -->
    <template v-else-if="service">
      <!-- CẢNH BÁO REVISION -->
      <div
        v-if="isRevisionContext"
        class="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-2"
      >
        <h3 class="text-xs font-bold text-amber-800 dark:text-amber-300">
          Dịch vụ có Bản sửa đổi thông tin (Revision) đang chờ xét duyệt
        </h3>
        <p class="text-xs text-amber-700 dark:text-amber-400">
          Khi phê duyệt, các trường thông tin thay đổi sẽ được cập nhật vào hồ sơ dịch vụ.
        </p>
        <div v-if="service.pendingRevision" class="pt-2">
          <div class="rounded-lg bg-[var(--bg-surface)] border border-amber-200 dark:border-amber-900/40 p-2.5 text-xs font-mono text-[var(--text-main)] overflow-x-auto">
            <pre>{{ JSON.stringify(service.pendingRevision.changedFields, null, 2) }}</pre>
          </div>
        </div>
      </div>

      <!-- CARD THÔNG TIN DỊCH VỤ -->
      <div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5">
        <div class="flex items-start justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
          <div>
            <h2 class="text-lg font-bold text-[var(--text-main)]">
              {{ service.name }}
            </h2>
            <p class="text-xs font-mono text-[var(--text-muted)] mt-0.5">
              ID: {{ service.id }} • Tạo lúc: {{ new Date(service.createdAt).toLocaleDateString('vi-VN') }}
            </p>
          </div>

          <div class="flex items-center gap-1.5">
            <StatusBadge :status="service.approvalStatus" size="md" />
            <StatusBadge :status="service.operatingStatus" size="md" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
          <div>
            <span class="text-xs text-[var(--text-muted)] flex items-center gap-1 mb-0.5">
              <User class="w-3.5 h-3.5 text-[#0F6E56]" />
              Chủ sở hữu
            </span>
            <p class="font-medium text-[var(--text-main)]">{{ service.providerName || '—' }}</p>
          </div>

          <div>
            <span class="text-xs text-[var(--text-muted)] flex items-center gap-1 mb-0.5">
              <Tag class="w-3.5 h-3.5 text-[#0F6E56]" />
              Danh mục
            </span>
            <p class="font-medium text-[var(--text-main)]">{{ service.categoryName || '—' }}</p>
          </div>

          <div class="sm:col-span-2">
            <span class="text-xs text-[var(--text-muted)] flex items-center gap-1 mb-0.5">
              <MapPin class="w-3.5 h-3.5 text-[#0F6E56]" />
              Địa chỉ
            </span>
            <p class="text-[var(--text-main)]">{{ service.address || '—' }}</p>
          </div>

          <div>
            <span class="text-xs text-[var(--text-muted)] flex items-center gap-1 mb-0.5">
              <Phone class="w-3.5 h-3.5 text-[#0F6E56]" />
              Điện thoại
            </span>
            <p class="text-[var(--text-main)] font-mono">{{ service.phone || '—' }}</p>
          </div>

          <div>
            <span class="text-xs text-[var(--text-muted)] flex items-center gap-1 mb-0.5">
              <MapPin class="w-3.5 h-3.5 text-[#0F6E56]" />
              Tọa độ GPS
            </span>
            <p class="text-[var(--text-main)] font-mono text-xs">
              {{ service.latitude ? `${service.latitude}, ${service.longitude}` : 'Chưa định vị' }}
            </p>
          </div>

          <div class="sm:col-span-2">
            <span class="text-xs text-[var(--text-muted)] flex items-center gap-1 mb-0.5">
              <FileText class="w-3.5 h-3.5 text-[#0F6E56]" />
              Mô tả
            </span>
            <p class="text-[var(--text-main)] text-xs leading-relaxed bg-[var(--bg-surface-subtle)] p-2.5 rounded-lg border border-[var(--border-subtle)]">
              {{ service.description || 'Chưa có mô tả.' }}
            </p>
          </div>

          <div v-if="service.rejectionReason" class="sm:col-span-2">
            <span class="text-xs font-semibold text-rose-600 dark:text-rose-400 mb-0.5 block">
              Lý do từ chối trước:
            </span>
            <p class="text-rose-700 dark:text-rose-300 text-xs bg-rose-50 dark:bg-rose-950/40 p-2.5 rounded-lg border border-rose-200 dark:border-rose-900/50">
              {{ service.rejectionReason }}
            </p>
          </div>
        </div>

        <!-- NÚT THAO TÁC -->
        <div
          v-if="service.approvalStatus === 'pending' || service.hasPendingRevision"
          class="flex items-center justify-end gap-2.5 pt-4 border-t border-[var(--border-subtle)]"
        >
          <button
            type="button"
            class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium text-rose-600 hover:text-white bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-600 border border-rose-200 dark:border-rose-900/50 transition-colors cursor-pointer"
            @click="showRejectConfirm = true"
          >
            <XCircle class="w-4 h-4" />
            <span>Từ chối</span>
          </button>

          <button
            type="button"
            class="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#0F6E56] hover:bg-[#08503E] active:scale-98 transition-colors cursor-pointer"
            @click="showApproveConfirm = true"
          >
            <CheckCircle2 class="w-4 h-4" />
            <span>{{ approveLabel }}</span>
          </button>
        </div>
      </div>
    </template>

    <!-- CONFIRM DUYỆT -->
    <ConfirmDialog
      :open="showApproveConfirm"
      :title="`Xác nhận ${approveLabel}`"
      :message="isRevisionContext
        ? `Bạn có chắc muốn duyệt bản sửa đổi của dịch vụ '${service?.name}'?`
        : `Bạn có chắc muốn phê duyệt cơ sở '${service?.name}' xuất hiện trên bản đồ?`"
      :confirm-label="approveLabel"
      variant="success"
      icon-type="approve"
      :loading="actionLoading"
      @confirm="handleApprove"
      @cancel="showApproveConfirm = false"
    />

    <!-- CONFIRM TỪ CHỐI -->
    <ConfirmDialog
      :open="showRejectConfirm"
      title="Xác nhận từ chối"
      message="Nhập lý do từ chối để thông báo cho đối tác:"
      confirm-label="Từ chối dịch vụ"
      variant="danger"
      icon-type="reject"
      :loading="actionLoading"
      @confirm="handleReject"
      @cancel="showRejectConfirm = false"
    >
      <div class="mt-2.5">
        <textarea
          v-model="rejectReason"
          rows="3"
          placeholder="Lý do từ chối (bắt buộc)..."
          class="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-rose-500 resize-none transition-colors"
        />
      </div>
    </ConfirmDialog>
  </div>
</template>

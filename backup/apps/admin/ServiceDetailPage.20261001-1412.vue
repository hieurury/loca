<script setup lang="ts">
/**
 * ServiceDetailPage.vue — Chi tiết dịch vụ chuẩn nghiệp vụ Admin
 * Tuân thủ bộ màu chuẩn Teal 600 (#0F6E56) / Coral 400 (#D85A30)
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
  Trash2,
  Power,
  ImageIcon,
  ShieldCheck,
  Calendar,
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
const successToast = ref<string | null>(null)

// Dialog states
const showApproveConfirm = ref(false)
const showRejectConfirm = ref(false)
const showDeleteConfirm = ref(false)
const showToggleStatusConfirm = ref(false)
const rejectReason = ref('')

function showToast(msg: string) {
  successToast.value = msg
  setTimeout(() => {
    successToast.value = null
  }, 3500)
}

async function loadData() {
  loading.value = true
  try {
    service.value = await adminService.getService(route.params.id as string)
  } catch (err: any) {
    error.value = err.message || 'Không thể tải thông tin dịch vụ'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadData()
})

const isRevisionContext = computed(() => !!(service.value?.hasPendingRevision && service.value?.pendingRevision))
const approveLabel = computed(() => isRevisionContext.value ? 'Duyệt bản sửa đổi (Revision)' : 'Phê duyệt dịch vụ')

async function handleApprove() {
  if (!service.value) return
  actionLoading.value = true
  try {
    await adminService.approveService(service.value.id)
    showToast('Đã phê duyệt dịch vụ thành công!')
    await loadData()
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
    showToast('Đã từ chối dịch vụ thành công!')
    await loadData()
  } catch (err: any) {
    alert(`Lỗi từ chối: ${err.message}`)
  } finally {
    actionLoading.value = false
    showRejectConfirm.value = false
  }
}

async function handleDelete() {
  if (!service.value) return
  actionLoading.value = true
  try {
    await adminService.deleteService(service.value.id)
    showDeleteConfirm.value = false
    router.push('/services')
  } catch (err: any) {
    alert(`Lỗi xóa dịch vụ: ${err.message}`)
    actionLoading.value = false
  }
}

async function handleToggleStatus() {
  if (!service.value || service.value.approvalStatus !== 'approved') return
  actionLoading.value = true
  const nextStatus = service.value.operatingStatus === 'available' ? 'inactive' : 'available'
  try {
    await adminService.updateOperatingStatus(service.value.id, nextStatus)
    showToast(`Đã chuyển trạng thái vận hành sang: ${nextStatus === 'available' ? 'Hoạt động' : 'Tạm dừng'}`)
    await loadData()
  } catch (err: any) {
    alert(`Lỗi cập nhật trạng thái: ${err.message}`)
  } finally {
    actionLoading.value = false
    showToggleStatusConfirm.value = false
  }
}
</script>

<template>
  <div class="space-y-5 max-w-4xl select-none pb-12">
    <!-- TOAST NOTIFICATION -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="transform -translate-y-2 opacity-0"
      enter-to-class="transform translate-y-0 opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="transform translate-y-0 opacity-100"
      leave-to-class="transform -translate-y-2 opacity-0"
    >
      <div
        v-if="successToast"
        class="fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white shadow-xl text-xs font-semibold"
      >
        <CheckCircle2 class="w-4 h-4 shrink-0" />
        <span>{{ successToast }}</span>
      </div>
    </Transition>

    <!-- NÚT QUAY LẠI VÀ THANH ĐIỀU HƯỚNG TRÊN CÙNG -->
    <div class="flex items-center justify-between">
      <button
        type="button"
        class="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[#0F6E56] transition-colors cursor-pointer"
        @click="router.back()"
      >
        <ArrowLeft class="w-4 h-4" />
        <span>Quay lại danh sách dịch vụ</span>
      </button>

      <div v-if="service" class="flex items-center gap-2">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-600 hover:text-rose-700 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100/70 border border-rose-200 dark:border-rose-900/50 transition-colors cursor-pointer"
          title="Xóa hồ sơ dịch vụ này"
          @click="showDeleteConfirm = true"
        >
          <Trash2 class="w-3.5 h-3.5" />
          <span>Xóa dịch vụ</span>
        </button>
      </div>
    </div>

    <!-- LOADING STATE -->
    <div v-if="loading" class="space-y-4">
      <div class="h-44 w-full bg-[var(--bg-surface-subtle)] rounded-2xl animate-pulse" />
      <div class="h-64 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl animate-pulse" />
    </div>

    <!-- ERROR STATE -->
    <div
      v-else-if="error"
      class="flex items-center gap-2.5 p-4 rounded-xl bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400 text-xs border border-rose-200 dark:border-rose-900/50"
    >
      <AlertTriangle class="w-5 h-5 shrink-0" />
      <span>{{ error }}</span>
    </div>

    <!-- NỘI DUNG CHI TIẾT DỊCH VỤ -->
    <template v-else-if="service">
      <!-- CẢNH BÁO REVISION ĐANG CHỜ DUYỆT -->
      <div
        v-if="isRevisionContext"
        class="rounded-xl border border-amber-300 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-2 shadow-sm"
      >
        <div class="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
          <AlertTriangle class="w-4 h-4 text-amber-600 shrink-0" />
          <span>Dịch vụ này có Bản sửa đổi thông tin (Revision) đang chờ kiểm duyệt</span>
        </div>
        <p class="text-xs text-amber-700 dark:text-amber-400 leading-relaxed">
          Đối tác đã gửi yêu cầu cập nhật thông tin. Khi quản trị viên bấm phê duyệt, các trường thay đổi bên dưới sẽ được áp dụng trực tiếp lên hồ sơ hiển thị.
        </p>
        <div v-if="service.pendingRevision" class="pt-2">
          <div class="rounded-lg bg-[var(--bg-surface)] border border-amber-200 dark:border-amber-900/50 p-3 text-xs font-mono text-[var(--text-main)] overflow-x-auto max-h-48">
            <pre>{{ JSON.stringify(service.pendingRevision.changedFields, null, 2) }}</pre>
          </div>
        </div>
      </div>

      <!-- BANNER / COVER & HEADER -->
      <div class="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden shadow-sm">
        <!-- ẢNH BÌA HOẶC GRADIENT -->
        <div class="h-44 sm:h-52 w-full relative bg-slate-800 overflow-hidden">
          <img
            v-if="service.coverImageUrl"
            :src="service.coverImageUrl"
            :alt="service.name"
            class="w-full h-full object-cover"
          />
          <div v-else class="w-full h-full bg-gradient-to-r from-slate-800 via-[#0F6E56]/40 to-slate-900 flex items-center justify-center">
            <ImageIcon class="w-12 h-12 text-slate-600/60" />
          </div>

          <!-- AVATAR NỔI BẬT NẰM Ở GÓC TRÁI DƯỚI BÌA -->
          <div class="absolute -bottom-2 left-6 transform translate-y-1/3">
            <div class="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border-4 border-[var(--bg-surface)] bg-slate-700 overflow-hidden shadow-md">
              <img
                v-if="service.avatarUrl"
                :src="service.avatarUrl"
                :alt="service.name"
                class="w-full h-full object-cover"
              />
              <div v-else class="w-full h-full flex items-center justify-center bg-slate-800 text-white font-bold text-2xl">
                {{ service.name.charAt(0).toUpperCase() }}
              </div>
            </div>
          </div>

          <!-- CHIP TRẠNG THÁI GÓC PHẢI -->
          <div class="absolute top-4 right-4 flex items-center gap-2 bg-black/40 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/10">
            <StatusBadge :status="service.approvalStatus" size="md" />
            <span
              v-if="service.approvalStatus !== 'approved'"
              class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-500/20 text-slate-300 border border-slate-500/30"
            >
              Chưa kích hoạt
            </span>
            <StatusBadge v-else :status="service.operatingStatus" size="md" />
          </div>
        </div>

        <!-- THÔNG TIN ĐẦU HỒ SƠ -->
        <div class="pt-12 sm:pt-14 p-6 space-y-4">
          <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <div class="flex items-center gap-2">
                <h1 class="text-xl sm:text-2xl font-bold text-[var(--text-main)]">
                  {{ service.name }}
                </h1>
                <span
                  v-if="service.categoryName"
                  class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#0F6E56]/10 text-[#0F6E56] border border-[#0F6E56]/20"
                >
                  {{ service.categoryName }}
                </span>
              </div>
              <p class="text-xs font-mono text-[var(--text-muted)] mt-1">
                Mã dịch vụ: {{ service.id }}
              </p>
            </div>

            <!-- TOGGLE TRẠNG THÁI VẬN HÀNH (KHI ĐÃ DUYỆT) -->
            <div v-if="service.approvalStatus === 'approved'" class="flex items-center gap-2 bg-[var(--bg-surface-subtle)] p-2 rounded-xl border border-[var(--border-subtle)]">
              <div class="text-right">
                <div class="text-[11px] text-[var(--text-muted)] font-medium">Trạng thái vận hành</div>
                <div class="text-xs font-semibold" :class="service.operatingStatus === 'available' ? 'text-emerald-500' : 'text-slate-400'">
                  {{ service.operatingStatus === 'available' ? 'Đang mở cửa' : 'Tạm ngưng nhận khách' }}
                </div>
              </div>
              <button
                type="button"
                class="p-2 rounded-lg transition-colors cursor-pointer border"
                :class="service.operatingStatus === 'available' 
                  ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30 hover:bg-emerald-500/20' 
                  : 'bg-slate-500/10 text-slate-400 border-slate-500/30 hover:bg-slate-500/20'"
                :title="service.operatingStatus === 'available' ? 'Bấm để Tạm ngưng' : 'Bấm để Mở lại'"
                @click="showToggleStatusConfirm = true"
              >
                <Power class="w-4 h-4" />
              </button>
            </div>
            <div v-else class="text-xs text-[var(--text-muted)] bg-[var(--bg-surface-subtle)] px-3 py-2 rounded-xl border border-[var(--border-subtle)]">
              💡 Vận hành bị khóa: Cần được <strong class="text-amber-500">Phê duyệt</strong> trước khi kích hoạt trên bản đồ.
            </div>
          </div>

          <!-- LÝ DO TỪ CHỐI NẾU BỊ TỪ CHỐI -->
          <div
            v-if="service.rejectionReason"
            class="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/40 p-4 space-y-1"
          >
            <span class="text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
              <XCircle class="w-4 h-4 text-rose-600" />
              Lý do từ chối hồ sơ:
            </span>
            <p class="text-xs text-rose-700 dark:text-rose-300 leading-relaxed font-mono">
              {{ service.rejectionReason }}
            </p>
          </div>

          <!-- CHI TIẾT TRƯỜNG DỮ LIỆU -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 text-xs sm:text-sm">
            <div class="space-y-1 p-3 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)]">
              <span class="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5 font-medium">
                <User class="w-3.5 h-3.5 text-[#0F6E56]" />
                Chủ cơ sở (Đối tác)
              </span>
              <p class="font-semibold text-[var(--text-main)] text-sm">
                {{ service.providerName || 'Chưa liên kết' }}
              </p>
            </div>

            <div class="space-y-1 p-3 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)]">
              <span class="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5 font-medium">
                <Phone class="w-3.5 h-3.5 text-[#0F6E56]" />
                Số điện thoại liên hệ
              </span>
              <p class="font-semibold text-[var(--text-main)] text-sm font-mono">
                {{ service.phone || 'Chưa cung cấp' }}
              </p>
            </div>

            <div class="space-y-1 p-3 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)]">
              <span class="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5 font-medium">
                <MapPin class="w-3.5 h-3.5 text-[#0F6E56]" />
                Địa chỉ hoạt động
              </span>
              <p class="font-medium text-[var(--text-main)]">
                {{ service.address || 'Chưa cung cấp địa chỉ chi tiết' }}
              </p>
            </div>

            <div class="space-y-1 p-3 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)]">
              <span class="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5 font-medium">
                <MapPin class="w-3.5 h-3.5 text-[#0F6E56]" />
                Tọa độ GPS (Vĩ độ, Kinh độ)
              </span>
              <p class="font-mono text-xs text-[var(--text-main)]">
                {{ service.latitude ? `${service.latitude}, ${service.longitude}` : 'Chưa định vị tọa độ' }}
              </p>
            </div>

            <div class="space-y-1 p-3 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)]">
              <span class="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5 font-medium">
                <Calendar class="w-3.5 h-3.5 text-[#0F6E56]" />
                Ngày khởi tạo hồ sơ
              </span>
              <p class="font-medium text-[var(--text-main)]">
                {{ new Date(service.createdAt).toLocaleString('vi-VN') }}
              </p>
            </div>

            <div class="space-y-1 p-3 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)]">
              <span class="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5 font-medium">
                <ShieldCheck class="w-3.5 h-3.5 text-[#0F6E56]" />
                Người kiểm duyệt
              </span>
              <p class="font-medium text-[var(--text-main)]">
                {{ service.reviewedBy ? `Admin (ID: ${service.reviewedBy})` : 'Chưa có' }}
              </p>
            </div>

            <div class="md:col-span-2 space-y-1 p-3 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)]">
              <span class="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5 font-medium">
                <FileText class="w-3.5 h-3.5 text-[#0F6E56]" />
                Mô tả giới thiệu dịch vụ
              </span>
              <p class="text-[var(--text-main)] text-xs leading-relaxed whitespace-pre-wrap">
                {{ service.description || 'Chưa có mô tả cho dịch vụ này.' }}
              </p>
            </div>
          </div>

          <!-- NÚT PHÊ DUYỆT / TỪ CHỐI -->
          <div
            v-if="service.approvalStatus === 'pending' || service.hasPendingRevision"
            class="flex items-center justify-end gap-3 pt-5 border-t border-[var(--border-subtle)]"
          >
            <button
              type="button"
              class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:text-white bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-600 border border-rose-200 dark:border-rose-900/50 transition-all cursor-pointer shadow-sm"
              @click="showRejectConfirm = true"
            >
              <XCircle class="w-4 h-4" />
              <span>Từ chối hồ sơ</span>
            </button>

            <button
              type="button"
              class="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#0F6E56] hover:bg-[#08503E] active:scale-98 transition-all cursor-pointer shadow-sm"
              @click="showApproveConfirm = true"
            >
              <CheckCircle2 class="w-4 h-4" />
              <span>{{ approveLabel }}</span>
            </button>
          </div>
        </div>
      </div>
    </template>

    <!-- CONFIRM DUYỆT -->
    <ConfirmDialog
      :open="showApproveConfirm"
      :title="`Xác nhận ${approveLabel}`"
      :message="isRevisionContext
        ? `Bạn có chắc chắn muốn duyệt bản sửa đổi của dịch vụ '${service?.name}'? Thông tin mới sẽ cập nhật ngay lập tức.`
        : `Bạn có chắc muốn phê duyệt cơ sở '${service?.name}'? Dịch vụ sẽ tự động chuyển sang trạng thái Hoạt động trên bản đồ.`"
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
      title="Từ chối hồ sơ dịch vụ"
      message="Vui lòng nêu rõ lý do từ chối để đối tác nắm rõ và điều chỉnh:"
      confirm-label="Xác nhận từ chối"
      variant="danger"
      icon-type="reject"
      :loading="actionLoading"
      @confirm="handleReject"
      @cancel="showRejectConfirm = false"
    >
      <div class="mt-3">
        <textarea
          v-model="rejectReason"
          rows="3"
          placeholder="Ví dụ: Giấy phép kinh doanh chưa rõ nét, địa chỉ không có thật trên bản đồ..."
          class="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-rose-500 resize-none transition-colors"
        />
      </div>
    </ConfirmDialog>

    <!-- CONFIRM XÓA DỊCH VỤ -->
    <ConfirmDialog
      :open="showDeleteConfirm"
      title="Xóa hồ sơ dịch vụ"
      :message="`Bạn có chắc chắn muốn xóa hồ sơ dịch vụ '${service?.name}'? Thao tác này sẽ gỡ bỏ dịch vụ khỏi hệ thống.`"
      confirm-label="Xóa hồ sơ vĩnh viễn"
      variant="danger"
      icon-type="reject"
      :loading="actionLoading"
      @confirm="handleDelete"
      @cancel="showDeleteConfirm = false"
    />

    <!-- CONFIRM TOGGLE VẬN HÀNH -->
    <ConfirmDialog
      :open="showToggleStatusConfirm"
      :title="service?.operatingStatus === 'available' ? 'Tạm ngưng dịch vụ' : 'Mở lại hoạt động dịch vụ'"
      :message="service?.operatingStatus === 'available' 
        ? `Bạn có chắc muốn tạm ngưng dịch vụ '${service?.name}'? Khách hàng sẽ thấy cơ sở tạm đóng cửa trên bản đồ.`
        : `Bạn có chắc muốn mở lại hoạt động cho dịch vụ '${service?.name}'?`"
      :confirm-label="service?.operatingStatus === 'available' ? 'Tạm ngưng' : 'Mở hoạt động'"
      :variant="service?.operatingStatus === 'available' ? 'danger' : 'success'"
      icon-type="default"
      :loading="actionLoading"
      @confirm="handleToggleStatus"
      @cancel="showToggleStatusConfirm = false"
    />
  </div>
</template>

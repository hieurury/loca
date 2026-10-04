<script setup lang="ts">
/**
 * ServiceDetailPage.vue — Chi tiết dịch vụ chuẩn nghiệp vụ Admin LOCA
 * Thiết kế chuẩn Design System: Teal 600 (#0F6E56) / Coral 400 (#D85A30)
 * Hiển thị đầy đủ: Thông tin cơ bản, Phân loại con, Module cấu hình, Kiểu vị trí,
 * Website, Chủ cơ sở, Tọa độ bản đồ, Quản lý phê duyệt / từ chối chi tiết.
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
  Globe,
  Navigation,
  Store,
  ExternalLink,
  Layers,
  Check,
  Sliders,
  Mail,
  Clock,
  Car,
  AlertCircle,
} from 'lucide-vue-next'
import { adminService, type ServiceDetail } from '@/services/admin.service'
import StatusBadge from '@/ui/components/StatusBadge.vue'
import ConfirmDialog from '@/ui/components/ConfirmDialog.vue'
import {
  findServiceTypeBySlug,
  getCategoryBySlug,
  CONFIG_MODULE_MAP,
} from '@/constants/service-catalog'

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
const showSuspendModal = ref(false)
const showUnsuspendConfirm = ref(false)
const rejectReason = ref('')
const suspendReason = ref('')
const suspendDays = ref<number | ''>(7)

// Các gợi ý lý do từ chối nhanh
const quickRejectReasons = [
  'Địa chỉ không có thật hoặc không xác định được trên bản đồ.',
  'Số điện thoại liên hệ không đúng hoặc không liên lạc được.',
  'Hình ảnh đại diện / ảnh bìa vi phạm tiêu chuẩn hoặc không rõ nét.',
  'Thông tin dịch vụ chưa đầy đủ hoặc không khớp với ngành nghề kinh doanh.',
  'Cơ sở dịch vụ bị trùng lặp với hồ sơ đã đăng ký trước đó.',
]

// Các gợi ý lý do đình chỉ nhanh
const quickSuspendReasons = [
  'Vi phạm nghiêm trọng tiêu chuẩn cộng đồng hoặc quy định an toàn dịch vụ.',
  'Nhiều phản ánh, khiếu nại tiêu cực từ khách hàng chưa được khắc phục.',
  'Thông tin hoạt động, bảng giá hoặc định vị sai lệch nghiêm trọng với thực tế.',
  'Yêu cầu đình chỉ kiểm tra từ cơ quan chức năng hoặc ban quản trị hệ thống.',
]

function selectQuickRejectReason(reason: string) {
  rejectReason.value = reason
}

function selectQuickSuspendReason(reason: string) {
  suspendReason.value = reason
}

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
const approveLabel = computed(() => (isRevisionContext.value ? 'Duyệt bản sửa đổi (Revision)' : 'Phê duyệt dịch vụ'))

// Loại hình dịch vụ con chi tiết từ Catalog
const serviceTypeInfo = computed(() => {
  if (!service.value?.serviceTypeSlug) return null
  return findServiceTypeBySlug(service.value.serviceTypeSlug)
})

// Danh mục chi tiết từ Catalog
const categoryInfo = computed(() => {
  if (!service.value?.categorySlug) return null
  return getCategoryBySlug(service.value.categorySlug)
})

// Danh sách các module đã được bật trong cấu hình
const activeConfigModules = computed(() => {
  if (!service.value?.serviceConfig) return []
  const cfg = service.value.serviceConfig
  return Object.keys(cfg).map((modId) => {
    const def = CONFIG_MODULE_MAP[modId]
    return {
      id: modId,
      label: def?.label || modId,
      description: def?.description || '',
      values: cfg[modId],
    }
  })
})

// Google Maps link
const mapUrl = computed(() => {
  if (!service.value?.latitude || !service.value?.longitude) return null
  return `https://www.google.com/maps/search/?api=1&query=${service.value.latitude},${service.value.longitude}`
})

async function handleApprove() {
  if (!service.value) return
  actionLoading.value = true
  try {
    await adminService.approveService(service.value.id)
    showToast('Đã phê duyệt dịch vụ thành công! Cơ sở đã sẵn sàng hoạt động.')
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
    showToast('Đã từ chối dịch vụ thành công! Lý do đã được cập nhật.')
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
  if (!service.value || (service.value.approvalStatus !== 'approved' && service.value.approvalStatus !== 'APPROVED')) return
  actionLoading.value = true
  const current = (service.value.operatingStatus || '').toLowerCase()
  const nextStatus = current === 'available' ? 'OFFLINE' : 'AVAILABLE'
  try {
    await adminService.updateOperatingStatus(service.value.id, nextStatus as any)
    showToast(`Đã chuyển trạng thái vận hành sang: ${nextStatus === 'AVAILABLE' ? 'Đang mở cửa' : 'Tạm nghỉ'}`)
    await loadData()
  } catch (err: any) {
    alert(`Lỗi cập nhật trạng thái: ${err.message}`)
  } finally {
    actionLoading.value = false
    showToggleStatusConfirm.value = false
  }
}

async function handleSuspend() {
  if (!service.value || !suspendReason.value.trim()) return
  actionLoading.value = true
  let suspendedUntil: string | undefined
  if (suspendDays.value && Number(suspendDays.value) > 0) {
    const d = new Date()
    d.setDate(d.getDate() + Number(suspendDays.value))
    suspendedUntil = d.toISOString()
  }
  try {
    await adminService.suspendService(service.value.id, suspendReason.value.trim(), suspendedUntil)
    showToast('Đã đình chỉ dịch vụ thành công!')
    showSuspendModal.value = false
    suspendReason.value = ''
    await loadData()
  } catch (err: any) {
    alert(`Lỗi đình chỉ dịch vụ: ${err.message}`)
  } finally {
    actionLoading.value = false
  }
}

async function handleUnsuspend() {
  if (!service.value) return
  actionLoading.value = true
  try {
    await adminService.unsuspendService(service.value.id)
    showToast('Đã hủy đình chỉ và khôi phục hoạt động cho dịch vụ!')
    showUnsuspendConfirm.value = false
    await loadData()
  } catch (err: any) {
    alert(`Lỗi hủy đình chỉ: ${err.message}`)
  } finally {
    actionLoading.value = false
  }
}
</script>

<template>
  <div class="space-y-6 max-w-5xl select-none pb-24">
    <!-- TOAST THÔNG BÁO -->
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
        class="fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#0F6E56] text-white shadow-xl text-xs font-semibold"
      >
        <CheckCircle2 class="w-4 h-4 shrink-0" />
        <span>{{ successToast }}</span>
      </div>
    </Transition>

    <!-- NÚT QUAY LẠI VÀ THANH CÔNG CỤ TRÊN CÙNG -->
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
        <!-- Nút Đình chỉ khi dịch vụ đang APPROVED -->
        <button
          v-if="service.approvalStatus === 'APPROVED' || service.approvalStatus === 'approved'"
          type="button"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-amber-700 dark:text-amber-300 hover:text-amber-800 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100/70 border border-amber-200 dark:border-amber-900/50 transition-colors cursor-pointer"
          title="Đình chỉ tạm thời cơ sở dịch vụ"
          @click="showSuspendModal = true"
        >
          <AlertTriangle class="w-3.5 h-3.5 text-amber-600" />
          <span>Đình chỉ dịch vụ</span>
        </button>

        <!-- Nút Hủy đình chỉ khi dịch vụ đang SUSPENDED -->
        <button
          v-if="service.approvalStatus === 'SUSPENDED' || service.approvalStatus === 'suspended'"
          type="button"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#0F6E56] hover:bg-[#08503E] transition-colors cursor-pointer shadow-xs"
          title="Hủy đình chỉ và khôi phục hoạt động cho dịch vụ"
          @click="showUnsuspendConfirm = true"
        >
          <CheckCircle2 class="w-3.5 h-3.5" />
          <span>Hủy đình chỉ / Mở lại</span>
        </button>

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
      <!-- ════════════════════════════════════════════════════════════════ -->
      <!-- 0. KHỐI CẢNH BÁO NỔI BẬT KHI CƠ SỞ BỊ ĐÌNH CHỈ (SUSPENDED)      -->
      <!-- ════════════════════════════════════════════════════════════════ -->
      <div
        v-if="service.approvalStatus === 'SUSPENDED' || service.approvalStatus === 'suspended'"
        class="rounded-2xl border-2 border-red-500/40 bg-red-50/70 dark:bg-red-950/30 p-5 shadow-sm space-y-3"
      >
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="space-y-1.5">
            <div class="flex items-center gap-2 text-sm font-bold text-red-800 dark:text-red-300">
              <AlertCircle class="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
              <span>CƠ SỞ NÀY ĐANG BỊ ĐÌNH CHỈ HOẠT ĐỘNG (SUSPENDED)</span>
            </div>
            <p class="text-xs text-red-700 dark:text-red-300/90 leading-relaxed max-w-2xl">
              <strong>Lý do đình chỉ:</strong> {{ service.suspensionReason || 'Không có lý do chi tiết' }}
            </p>
            <div class="flex flex-wrap items-center gap-4 text-xs text-red-600 dark:text-red-400 font-medium">
              <span class="flex items-center gap-1">
                <Clock class="w-3.5 h-3.5" />
                Thời hạn đình chỉ: <strong>{{ service.suspendedUntil ? new Date(service.suspendedUntil).toLocaleString('vi-VN') : 'Vô thời hạn (cho đến khi mở lại thủ công)' }}</strong>
              </span>
              <span v-if="service.suspendedAt" class="flex items-center gap-1">
                <Calendar class="w-3.5 h-3.5" />
                Đình chỉ lúc: {{ new Date(service.suspendedAt).toLocaleString('vi-VN') }}
              </span>
            </div>
          </div>

          <button
            type="button"
            class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-[#0F6E56] hover:bg-[#08503E] transition-all cursor-pointer shadow-sm shrink-0"
            @click="showUnsuspendConfirm = true"
          >
            <CheckCircle2 class="w-4 h-4" />
            <span>Hủy đình chỉ / Mở lại cơ sở</span>
          </button>
        </div>
      </div>

      <!-- ════════════════════════════════════════════════════════════════ -->
      <!-- 1. KHỐI ACTION KIỂM DUYỆT NỔI BẬT DÀNH RIÊNG CHO HỒ SƠ PENDING  -->
      <!-- ════════════════════════════════════════════════════════════════ -->
      <div
        v-if="service.approvalStatus === 'PENDING' || service.approvalStatus === 'pending' || isRevisionContext"
        class="rounded-2xl border-2 border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-950/20 p-5 shadow-sm space-y-4"
      >
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="space-y-1">
            <div class="flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-300">
              <Clock class="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                {{ isRevisionContext ? 'HỒ SƠ CÓ BẢN SỬA ĐỔI ĐANG CHỜ PHÊ DUYỆT' : 'HỒ SƠ ĐĂNG KÝ MỚI ĐANG CHỜ PHÊ DUYỆT' }}
              </span>
            </div>
            <p class="text-xs text-emerald-700 dark:text-emerald-400/90 leading-relaxed max-w-2xl">
              Vui lòng rà soát kỹ thông tin cơ sở, địa chỉ kinh doanh, số điện thoại và loại hình dịch vụ trước khi quyết định.
              Sau khi phê duyệt, dịch vụ sẽ được kích hoạt công khai trên bản đồ LOCA.
            </p>
          </div>

          <!-- CẶP NÚT PHÊ DUYỆT & TỪ CHỐI RÕ RÀNG -->
          <div class="flex items-center gap-3 shrink-0">
            <button
              type="button"
              class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 bg-white dark:bg-gray-900 border border-rose-300 dark:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 active:scale-98 transition-all cursor-pointer shadow-xs"
              @click="showRejectConfirm = true"
            >
              <XCircle class="w-4 h-4 text-rose-500" />
              <span>Từ chối hồ sơ</span>
            </button>

            <button
              type="button"
              class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-[#0F6E56] hover:bg-[#08503E] active:scale-98 transition-all cursor-pointer shadow-md"
              @click="showApproveConfirm = true"
            >
              <CheckCircle2 class="w-4 h-4" />
              <span>{{ approveLabel }}</span>
            </button>
          </div>
        </div>

        <!-- Chi tiết thay đổi nếu là revision -->
        <div v-if="service.pendingRevision" class="pt-2 border-t border-emerald-200 dark:border-emerald-900/40">
          <p class="text-xs font-semibold text-emerald-800 dark:text-emerald-300 mb-1.5">Các trường dữ liệu yêu cầu thay đổi:</p>
          <div class="rounded-xl bg-white dark:bg-gray-900 border border-emerald-200 dark:border-emerald-900/50 p-3 text-xs font-mono text-[var(--text-main)] overflow-x-auto max-h-40">
            <pre>{{ JSON.stringify(service.pendingRevision.changedFields, null, 2) }}</pre>
          </div>
        </div>
      </div>

      <!-- ════════════════════════════════════════════════════════════════ -->
      <!-- 2. THẺ CHÍNH: BANNER COVER, AVATAR & HEADER THÔNG TIN TỔNG QUAN -->
      <!-- ════════════════════════════════════════════════════════════════ -->
      <div class="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden shadow-sm">
        <!-- ẢNH BÌA -->
        <div class="h-44 sm:h-56 w-full relative bg-slate-800 overflow-hidden">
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
          <div class="absolute top-4 right-4 flex items-center gap-2 bg-black/50 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/10">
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
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="text-xl sm:text-2xl font-bold text-[var(--text-main)]">
                  {{ service.name }}
                </h1>
                <!-- Danh mục chính -->
                <span
                  v-if="service.categoryName"
                  class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#0F6E56]/10 text-[#0F6E56] border border-[#0F6E56]/20"
                >
                  {{ service.categoryName }}
                </span>
                <!-- Phân loại con -->
                <span
                  v-if="serviceTypeInfo"
                  class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800"
                >
                  {{ serviceTypeInfo.label }}
                </span>
                <!-- Kiểu vị trí -->
                <span
                  class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium"
                  :class="service.locationType === 'mobile'
                    ? 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800'
                    : 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'"
                >
                  <component :is="service.locationType === 'mobile' ? Car : Store" class="w-3 h-3" />
                  <span>{{ service.locationType === 'mobile' ? 'Vị trí Di động' : 'Địa điểm Cố định' }}</span>
                </span>
              </div>
              <p class="text-xs font-mono text-[var(--text-muted)] mt-1">
                ID: {{ service.id }}
              </p>
            </div>

            <!-- TOGGLE TRẠNG THÁI VẬN HÀNH (KHI ĐÃ DUYỆT) -->
            <div v-if="service.approvalStatus === 'approved'" class="flex items-center gap-2 bg-[var(--bg-surface-subtle)] p-2 rounded-xl border border-[var(--border-subtle)] shrink-0">
              <div class="text-right">
                <div class="text-[11px] text-[var(--text-muted)] font-medium">Trạng thái vận hành</div>
                <div class="text-xs font-semibold" :class="service.operatingStatus === 'available' ? 'text-emerald-500' : 'text-slate-400'">
                  {{ service.operatingStatus === 'available' ? 'Đang mở cửa' : 'Tạm nghỉ nhận khách' }}
                </div>
              </div>
              <button
                type="button"
                class="p-2 rounded-lg transition-colors cursor-pointer border"
                :class="service.operatingStatus === 'available' 
                  ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30 hover:bg-emerald-500/20' 
                  : 'bg-slate-500/10 text-slate-400 border-slate-500/30 hover:bg-slate-500/20'"
                :title="service.operatingStatus === 'available' ? 'Bấm để Tạm nghỉ' : 'Bấm để Mở lại'"
                @click="showToggleStatusConfirm = true"
              >
                <Power class="w-4 h-4" />
              </button>
            </div>
            <div v-else class="text-xs text-[var(--text-muted)] bg-[var(--bg-surface-subtle)] px-3 py-2 rounded-xl border border-[var(--border-subtle)]">
              🔒 Vận hành bị khóa: Cần được <strong class="text-[#0F6E56]">Phê duyệt</strong> trước khi kích hoạt trên bản đồ.
            </div>
          </div>

          <!-- LÝ DO TỪ CHỐI NẾU BỊ TỪ CHỐI -->
          <div
            v-if="service.rejectionReason"
            class="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/40 p-4 space-y-1"
          >
            <span class="text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
              <AlertCircle class="w-4 h-4 text-rose-600" />
              Lý do hồ sơ bị từ chối:
            </span>
            <p class="text-xs text-rose-700 dark:text-rose-300 leading-relaxed font-mono">
              {{ service.rejectionReason }}
            </p>
          </div>
        </div>
      </div>

      <!-- ════════════════════════════════════════════════════════════════ -->
      <!-- 3. CÁC THẺ CHI TIẾT THÔNG TIN: ĐẦY ĐỦ, RÕ RÀNG VÀ KHOA HỌC     -->
      <!-- ════════════════════════════════════════════════════════════════ -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
        <!-- KHỐI A: PHÂN LOẠI & MÔ HÌNH HOẠT ĐỘNG -->
        <div class="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3.5 shadow-xs">
          <div class="flex items-center gap-2 pb-2 border-b border-[var(--border-subtle)]">
            <Layers class="w-4 h-4 text-[#0F6E56]" />
            <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Phân loại & Mô hình hoạt động
            </h3>
          </div>

          <div class="space-y-3 text-xs">
            <div class="flex items-center justify-between">
              <span class="text-[var(--text-muted)]">Danh mục chính:</span>
              <span class="font-semibold text-[var(--text-main)]">{{ service.categoryName || 'Chưa phân loại' }}</span>
            </div>

            <div class="flex items-center justify-between">
              <span class="text-[var(--text-muted)]">Loại hình dịch vụ cụ thể:</span>
              <span class="font-semibold text-[#0F6E56]">{{ serviceTypeInfo?.label || service.serviceTypeSlug || 'Mặc định' }}</span>
            </div>

            <div class="flex items-center justify-between">
              <span class="text-[var(--text-muted)]">Hình thức định vị:</span>
              <span class="font-medium text-[var(--text-main)]">
                {{ service.locationType === 'mobile' ? 'Dịch vụ Di động (Xe/Thợ di chuyển)' : 'Địa điểm Cố định (Cửa hàng/Văn phòng)' }}
              </span>
            </div>

            <div class="flex items-center justify-between">
              <span class="text-[var(--text-muted)]">Website / Mạng xã hội:</span>
              <span v-if="service.website" class="font-medium">
                <a
                  :href="service.website.startsWith('http') ? service.website : `https://${service.website}`"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="text-[#0F6E56] hover:underline inline-flex items-center gap-1 truncate max-w-[200px]"
                >
                  <Globe class="w-3 h-3 shrink-0" />
                  <span class="truncate">{{ service.website }}</span>
                  <ExternalLink class="w-3 h-3 shrink-0" />
                </a>
              </span>
              <span v-else class="text-[var(--text-muted)] italic">Chưa cung cấp</span>
            </div>
          </div>
        </div>

        <!-- KHỐI B: CẤU HÌNH MODULE DỊCH VỤ (SERVICE MODULES) -->
        <div class="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3.5 shadow-xs">
          <div class="flex items-center gap-2 pb-2 border-b border-[var(--border-subtle)]">
            <Sliders class="w-4 h-4 text-[#0F6E56]" />
            <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Tính năng & Module dịch vụ đã bật
            </h3>
          </div>

          <div v-if="activeConfigModules.length" class="space-y-2.5">
            <div
              v-for="mod in activeConfigModules"
              :key="mod.id"
              class="p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50/40 dark:bg-emerald-950/20 flex items-start gap-2.5"
            >
              <div class="w-5 h-5 rounded-full bg-[#0F6E56] text-white flex items-center justify-center shrink-0 mt-0.5">
                <Check class="w-3 h-3" />
              </div>
              <div class="min-w-0 flex-1 text-xs">
                <div class="font-bold text-[var(--text-main)]">{{ mod.label }}</div>
                <div class="text-[11px] text-[var(--text-muted)] leading-relaxed mt-0.5">{{ mod.description }}</div>
                <!-- Chi tiết giá trị config -->
                <div v-if="Object.keys(mod.values || {}).length" class="mt-1 pt-1 border-t border-emerald-200/60 dark:border-emerald-900/30 flex flex-wrap gap-2 text-[10px]">
                  <span
                    v-for="(val, k) in mod.values"
                    :key="k"
                    class="px-1.5 py-0.5 rounded bg-white dark:bg-gray-800 text-[var(--text-muted)] font-mono border border-[var(--border-subtle)]"
                  >
                    {{ k }}: <strong class="text-[var(--text-main)]">{{ val === true ? 'Có' : val === false ? 'Không' : val }}</strong>
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div v-else class="text-xs text-[var(--text-muted)] italic py-3 text-center">
            Cơ sở này hoạt động theo mô hình tiêu chuẩn (không bật module mở rộng).
          </div>
        </div>

        <!-- KHỐI C: ĐỊA CHỈ & TỌA ĐỘ BẢN ĐỒ -->
        <div class="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3.5 shadow-xs">
          <div class="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
            <div class="flex items-center gap-2">
              <MapPin class="w-4 h-4 text-[#0F6E56]" />
              <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Địa điểm & Tọa độ bản đồ
              </h3>
            </div>
            <a
              v-if="mapUrl"
              :href="mapUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F6E56] hover:underline"
            >
              <span>Xem trên Google Maps</span>
              <ExternalLink class="w-3 h-3" />
            </a>
          </div>

          <div class="space-y-3 text-xs">
            <div>
              <span class="text-[var(--text-muted)] block mb-1">Địa chỉ chi tiết:</span>
              <p class="font-medium text-[var(--text-main)] leading-relaxed bg-[var(--bg-surface-subtle)] p-2.5 rounded-xl border border-[var(--border-subtle)]">
                {{ service.address || 'Chưa cung cấp địa chỉ' }}
              </p>
            </div>

            <div class="grid grid-cols-2 gap-3 font-mono text-[11px]">
              <div class="bg-[var(--bg-surface-subtle)] p-2 rounded-lg border border-[var(--border-subtle)]">
                <span class="text-[var(--text-muted)] block text-[10px]">Vĩ độ (Lat):</span>
                <span class="text-[var(--text-main)] font-semibold">{{ service.latitude ?? '—' }}</span>
              </div>
              <div class="bg-[var(--bg-surface-subtle)] p-2 rounded-lg border border-[var(--border-subtle)]">
                <span class="text-[var(--text-muted)] block text-[10px]">Kinh độ (Lng):</span>
                <span class="text-[var(--text-main)] font-semibold">{{ service.longitude ?? '—' }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- KHỐI D: THÔNG TIN ĐỐI TÁC (CHỦ CƠ SỞ) & LIÊN HỆ -->
        <div class="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3.5 shadow-xs">
          <div class="flex items-center gap-2 pb-2 border-b border-[var(--border-subtle)]">
            <User class="w-4 h-4 text-[#0F6E56]" />
            <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Thông tin chủ cơ sở (Đối tác)
            </h3>
          </div>

          <div class="space-y-3 text-xs">
            <div class="flex items-center justify-between">
              <span class="text-[var(--text-muted)]">Họ và tên:</span>
              <span class="font-semibold text-[var(--text-main)]">{{ service.providerName || 'Chưa liên kết' }}</span>
            </div>

            <div class="flex items-center justify-between">
              <span class="text-[var(--text-muted)]">Email đăng ký:</span>
              <span class="font-medium text-[var(--text-main)]">{{ service.providerEmail || 'Chưa cập nhật' }}</span>
            </div>

            <div class="flex items-center justify-between">
              <span class="text-[var(--text-muted)]">Số điện thoại liên hệ:</span>
              <span class="font-mono font-semibold text-[#0F6E56]">{{ service.phone || service.providerPhone || 'Chưa có' }}</span>
            </div>

            <div class="flex items-center justify-between">
              <span class="text-[var(--text-muted)]">Ngày tạo hồ sơ:</span>
              <span class="font-mono text-[var(--text-main)]">{{ new Date(service.createdAt).toLocaleString('vi-VN') }}</span>
            </div>

            <div v-if="service.approverName || service.approvedAt" class="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between">
              <span class="text-[var(--text-muted)]">Kiểm duyệt bởi:</span>
              <span class="font-medium text-emerald-600 dark:text-emerald-400">
                {{ service.approverName || 'Ban Quản trị' }} ({{ service.approvedAt ? new Date(service.approvedAt).toLocaleDateString('vi-VN') : '' }})
              </span>
            </div>
          </div>
        </div>

        <!-- KHỐI E: MÔ TẢ GIỚI THIỆU CHI TIẾT (FULL WIDTH) -->
        <div class="md:col-span-2 p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3.5 shadow-xs">
          <div class="flex items-center gap-2 pb-2 border-b border-[var(--border-subtle)]">
            <FileText class="w-4 h-4 text-[#0F6E56]" />
            <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Mô tả giới thiệu dịch vụ
            </h3>
          </div>

          <p class="text-xs sm:text-sm text-[var(--text-main)] leading-relaxed whitespace-pre-wrap bg-[var(--bg-surface-subtle)] p-4 rounded-xl border border-[var(--border-subtle)]">
            {{ service.description || 'Chưa có mô tả chi tiết cho cơ sở dịch vụ này.' }}
          </p>
        </div>
      </div>

      <!-- ════════════════════════════════════════════════════════════════ -->
      <!-- 4. THANH HÀNH ĐỘNG DƯỚI ĐÁY CỐ ĐỊNH (STICKY BOTTOM BAR)         -->
      <!-- ════════════════════════════════════════════════════════════════ -->
      <div
        v-if="service.approvalStatus === 'pending' || isRevisionContext"
        class="fixed bottom-0 left-0 right-0 z-40 bg-[var(--bg-surface)]/95 backdrop-blur-md border-t border-[var(--border-subtle)] p-4 shadow-2xl flex items-center justify-between max-w-5xl mx-auto rounded-t-2xl"
      >
        <div class="flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <span class="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
          <span>Hồ sơ đang chờ duyệt</span>
        </div>

        <div class="flex items-center gap-3">
          <button
            type="button"
            class="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-rose-600 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-600 hover:text-white border border-rose-200 dark:border-rose-900/50 transition-all cursor-pointer shadow-xs"
            @click="showRejectConfirm = true"
          >
            <XCircle class="w-4 h-4" />
            <span>Từ chối hồ sơ</span>
          </button>

          <button
            type="button"
            class="inline-flex items-center gap-2 px-6 py-2 rounded-xl text-xs font-bold text-white bg-[#0F6E56] hover:bg-[#08503E] active:scale-98 transition-all cursor-pointer shadow-md"
            @click="showApproveConfirm = true"
          >
            <CheckCircle2 class="w-4 h-4" />
            <span>{{ approveLabel }}</span>
          </button>
        </div>
      </div>
    </template>

    <!-- ════════════════════════════════════════════════════════════════ -->
    <!-- DIALOGS & MODALS                                                 -->
    <!-- ════════════════════════════════════════════════════════════════ -->

    <!-- CONFIRM DUYỆT HỒ SƠ -->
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

    <!-- MODAL TỪ CHỐI HỒ SƠ VỚI GỢI Ý LÝ DO NHANH -->
    <ConfirmDialog
      :open="showRejectConfirm"
      title="Từ chối hồ sơ đăng ký dịch vụ"
      message="Vui lòng nêu rõ lý do từ chối để đối tác nắm rõ và điều chỉnh lại hồ sơ:"
      confirm-label="Xác nhận từ chối"
      variant="danger"
      icon-type="reject"
      :loading="actionLoading"
      @confirm="handleReject"
      @cancel="showRejectConfirm = false"
    >
      <div class="mt-4 space-y-3">
        <!-- Nút chọn nhanh lý do -->
        <div>
          <span class="text-[11px] font-semibold text-[var(--text-muted)] block mb-1.5">Gợi ý lý do phổ biến (Click để chọn nhanh):</span>
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="(r, idx) in quickRejectReasons"
              :key="idx"
              type="button"
              @click="selectQuickRejectReason(r)"
              class="px-2.5 py-1 rounded-lg text-[11px] border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] hover:border-rose-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors text-left cursor-pointer"
            >
              {{ r }}
            </button>
          </div>
        </div>

        <div>
          <span class="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">Nội dung lý do từ chối (*):</span>
          <textarea
            v-model="rejectReason"
            rows="3"
            placeholder="Nhập lý do chi tiết để gửi tới đối tác..."
            class="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-rose-500 resize-none transition-colors"
          />
        </div>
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
      :title="service?.operatingStatus === 'available' ? 'Tạm nghỉ dịch vụ' : 'Mở lại hoạt động dịch vụ'"
      :message="service?.operatingStatus === 'available' 
        ? `Bạn có chắc muốn tạm nghỉ dịch vụ '${service?.name}'? Khách hàng sẽ thấy cơ sở tạm đóng cửa trên bản đồ.`
        : `Bạn có chắc muốn mở lại hoạt động cho dịch vụ '${service?.name}'?`"
      :confirm-label="service?.operatingStatus === 'available' ? 'Tạm nghỉ' : 'Mở hoạt động'"
      :variant="service?.operatingStatus === 'available' ? 'danger' : 'success'"
      icon-type="default"
      :loading="actionLoading"
      @confirm="handleToggleStatus"
      @cancel="showToggleStatusConfirm = false"
    />

    <!-- CONFIRM HỦY ĐÌNH CHỈ DỊCH VỤ -->
    <ConfirmDialog
      :open="showUnsuspendConfirm"
      title="Hủy đình chỉ dịch vụ"
      :message="`Bạn có chắc chắn muốn hủy đình chỉ và khôi phục hoạt động cho dịch vụ '${service?.name}'? Sau khi khôi phục, dịch vụ sẽ có thể tiếp tục mở cửa và hiển thị bình thường trên LOCA.`"
      confirm-label="Khôi phục hoạt động"
      variant="success"
      icon-type="approve"
      :loading="actionLoading"
      @confirm="handleUnsuspend"
      @cancel="showUnsuspendConfirm = false"
    />

    <!-- MODAL ĐÌNH CHỈ DỊCH VỤ (KÈM LÝ DO & THỜI HẠN) -->
    <ConfirmDialog
      :open="showSuspendModal"
      title="Đình chỉ tạm thời cơ sở dịch vụ"
      message="Đình chỉ dịch vụ sẽ ngay lập tức ẩn cơ sở khỏi kết quả tìm kiếm và bản đồ LOCA. Vui lòng nêu rõ lý do và thời hạn áp dụng:"
      confirm-label="Xác nhận đình chỉ"
      variant="danger"
      icon-type="reject"
      :loading="actionLoading"
      @confirm="handleSuspend"
      @cancel="showSuspendModal = false"
    >
      <div class="mt-4 space-y-3">
        <!-- Nút chọn nhanh lý do -->
        <div>
          <span class="text-[11px] font-semibold text-[var(--text-muted)] block mb-1.5">Gợi ý lý do đình chỉ:</span>
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="(r, idx) in quickSuspendReasons"
              :key="idx"
              type="button"
              @click="selectQuickSuspendReason(r)"
              class="px-2.5 py-1 rounded-lg text-[11px] border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] hover:border-amber-400 hover:text-amber-600 transition-colors text-left cursor-pointer"
            >
              {{ r }}
            </button>
          </div>
        </div>

        <div>
          <span class="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">Nội dung lý do đình chỉ (*):</span>
          <textarea
            v-model="suspendReason"
            rows="3"
            placeholder="Nhập lý do chi tiết để thông báo cho chủ cơ sở..."
            class="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-amber-500 resize-none transition-colors"
          />
        </div>

        <div>
          <span class="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">Thời hạn đình chỉ:</span>
          <select
            v-model="suspendDays"
            class="w-full px-3 py-2 text-xs rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] focus:outline-none focus:border-amber-500 transition-colors cursor-pointer"
          >
            <option :value="3">3 ngày (tạm ngưng ngắn hạn)</option>
            <option :value="7">7 ngày (1 tuần)</option>
            <option :value="14">14 ngày (2 tuần)</option>
            <option :value="30">30 ngày (1 tháng)</option>
            <option value="">Vô thời hạn (cho đến khi mở lại thủ công)</option>
          </select>
        </div>
      </div>
    </ConfirmDialog>
  </div>
</template>

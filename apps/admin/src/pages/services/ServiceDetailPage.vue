<script setup lang="ts">
import ConnectionFacts from '@/ui/components/ConnectionFacts.vue'
/**
 * ServiceDetailPage.vue — Chi tiết dịch vụ chuẩn nghiệp vụ Admin LOCA
 * Thiết kế chuẩn Design System: Teal 600 (#0F6E56) / Coral 400 (#D85A30)
 * Bố cục 2 cột (Thông tin chính + Action Panel sticky), bo góc phẳng chuẩn radius.sm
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
  Calendar,
  Globe,
  Store,
  ExternalLink,
  Layers,
  Check,
  Sliders,
  Clock,
  Car,
  AlertCircle,
  History,
  GitCompare,
  ChevronDown,
  ChevronUp,
} from 'lucide-vue-next'
import { adminService, type ServiceDetail, type ServiceProfileItem } from '@/services/admin.service'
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
const profiles = ref<ServiceProfileItem[]>([])
const expandedProfileId = ref<string | null>(null)
const targetProfileIdForAction = ref<string | null>(null)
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

function toggleExpandProfile(id: string) {
  expandedProfileId.value = expandedProfileId.value === id ? null : id
}

function promptApproveProfile(pid: string) {
  targetProfileIdForAction.value = pid
  showApproveConfirm.value = true
}

function promptRejectProfile(pid: string) {
  targetProfileIdForAction.value = pid
  showRejectConfirm.value = true
}

function hasFieldChanged(field: keyof ServiceProfileItem, p1?: ServiceProfileItem | null, p2?: ServiceProfileItem | null) {
  if (!p1 || !p2) return false
  return String(p1[field] ?? '').trim() !== String(p2[field] ?? '').trim()
}

async function loadData() {
  loading.value = true
  error.value = null
  try {
    service.value = await adminService.getService(route.params.id as string)
    try {
      profiles.value = await adminService.getServiceProfiles(route.params.id as string)
      const pnd = profiles.value.find((p) => p.status === 'PENDING' || p.status === 'pending')
      if (pnd) {
        expandedProfileId.value = pnd.id
      }
    } catch {
      profiles.value = []
      throw new Error('Không thể tải lịch sử hồ sơ để kiểm duyệt. Vui lòng thử lại.')
    }
  } catch (err: any) {
    error.value = err.message || 'Không thể tải thông tin dịch vụ'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadData()
})

const publishedProfile = computed(() =>
  profiles.value.find((p) => p.id === service.value?.publishedProfileId),
)
const pendingProfile = computed(() =>
  profiles.value.find((p) => p.status === 'PENDING' || p.status === 'pending') || (service.value?.pendingProfile as ServiceProfileItem | undefined),
)
const isRevisionContext = computed(() =>
  Boolean((service.value?.hasPendingRevision || pendingProfile.value) && service.value?.publishedProfileId),
)
const approveLabel = computed(() => (isRevisionContext.value ? 'Duyệt bản sửa đổi' : 'Phê duyệt dịch vụ'))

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
    const targetPid = targetProfileIdForAction.value || pendingProfile.value?.id
    if (targetPid && targetPid !== service.value.id) {
      await adminService.approveProfile(service.value.id, targetPid)
    } else {
      await adminService.approveService(service.value.id)
    }
    showToast('Đã phê duyệt hồ sơ dịch vụ thành công! Phiên bản mới đã kích hoạt.')
    await loadData()
  } catch (err: any) {
    alert(`Lỗi phê duyệt: ${err.message}`)
  } finally {
    actionLoading.value = false
    showApproveConfirm.value = false
    targetProfileIdForAction.value = null
  }
}

async function handleReject() {
  if (!service.value || !rejectReason.value.trim()) return
  actionLoading.value = true
  try {
    const targetPid = targetProfileIdForAction.value || pendingProfile.value?.id
    if (targetPid && targetPid !== service.value.id) {
      await adminService.rejectProfile(service.value.id, targetPid, rejectReason.value.trim())
    } else {
      await adminService.rejectService(service.value.id, rejectReason.value.trim())
    }
    showToast('Đã từ chối hồ sơ dịch vụ! Lý do đã được cập nhật.')
    await loadData()
  } catch (err: any) {
    alert(`Lỗi từ chối: ${err.message}`)
  } finally {
    actionLoading.value = false
    showRejectConfirm.value = false
    targetProfileIdForAction.value = null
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
  <div class="mb-4"><RouterLink :to="{path:'/booking',query:{serviceId:String(route.params.id)}}" class="text-primary font-semibold">Cấu hình tiếp nhận & giới hạn đặt xe</RouterLink></div>
  <div class="space-y-4 w-full select-none pb-16">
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
        class="fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded bg-[#0F6E56] text-white shadow-xl text-xs font-semibold"
      >
        <CheckCircle2 class="w-4 h-4 shrink-0" />
        <span>{{ successToast }}</span>
      </div>
    </Transition>

    <!-- NÚT QUAY LẠI TRÊN CÙNG -->
    <div>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[#0F6E56] transition-colors cursor-pointer"
        @click="router.back()"
      >
        <ArrowLeft class="w-3.5 h-3.5" />
        <span>Quay lại danh sách dịch vụ</span>
      </button>
    </div>

    <!-- LOADING STATE -->
    <div v-if="loading" class="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div class="lg:col-span-2 space-y-4">
        <div class="h-44 w-full bg-[var(--bg-surface-subtle)] rounded animate-pulse" />
        <div class="h-64 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded animate-pulse" />
      </div>
      <div class="h-80 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded animate-pulse" />
    </div>

    <!-- ERROR STATE -->
    <div
      v-else-if="error"
      class="flex items-center gap-2.5 p-3 rounded bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400 text-xs border border-rose-200 dark:border-rose-900/50"
    >
      <AlertTriangle class="w-4 h-4 shrink-0" />
      <span>{{ error }}</span>
    </div>

    <!-- NỘI DUNG CHI TIẾT DỊCH VỤ (BỐ CỤC 2 CỘT) -->
    <template v-else-if="service">
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        <!-- ════════════════════════════════════════════════════════════════ -->
        <!-- CỘT TRÁI (2 CỘT): THÔNG TIN CƠ SỞ & LỊCH SỬ PHIÊN BẢN HỒ SƠ     -->
        <!-- ════════════════════════════════════════════════════════════════ -->
        <div class="lg:col-span-2 space-y-4">
          <!-- CẢNH BÁO ĐÌNH CHỈ (NẾU CÓ) -->
          <div
            v-if="service.approvalStatus === 'SUSPENDED' || service.approvalStatus === 'suspended'"
            class="rounded border border-red-500/40 bg-red-50/70 dark:bg-red-950/30 p-4 space-y-2"
          >
            <div class="flex items-center gap-2 text-xs font-bold text-red-800 dark:text-red-300">
              <AlertCircle class="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
              <span>CƠ SỞ ĐANG BỊ ĐÌNH CHỈ HOẠT ĐỘNG (SUSPENDED)</span>
            </div>
            <p class="text-xs text-red-700 dark:text-red-300/90 leading-relaxed">
              <strong>Lý do:</strong> {{ service.suspensionReason || 'Không có lý do chi tiết' }}
            </p>
            <div class="flex flex-wrap items-center gap-3 text-[11px] text-red-600 dark:text-red-400">
              <span class="flex items-center gap-1">
                <Clock class="w-3 h-3" />
                Thời hạn: <strong>{{ service.suspendedUntil ? new Date(service.suspendedUntil).toLocaleString('vi-VN') : 'Vô thời hạn' }}</strong>
              </span>
              <span v-if="service.suspendedAt" class="flex items-center gap-1">
                <Calendar class="w-3 h-3" />
                Đình chỉ lúc: {{ new Date(service.suspendedAt).toLocaleString('vi-VN') }}
              </span>
            </div>
          </div>

          <!-- CẢNH BÁO HỒ SƠ CHỜ DUYỆT (NẾU CÓ) -->
          <div
            v-if="service.approvalStatus === 'PENDING' || service.approvalStatus === 'pending' || isRevisionContext"
            class="rounded border border-amber-400/40 bg-amber-50/60 dark:bg-amber-950/20 p-4 space-y-2"
          >
            <div class="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
              <Clock class="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                {{ isRevisionContext ? 'HỒ SƠ CÓ BẢN SỬA ĐỔI ĐANG CHỜ PHÊ DUYỆT' : 'HỒ SƠ ĐĂNG KÝ MỚI ĐANG CHỜ PHÊ DUYỆT' }}
              </span>
            </div>
            <p class="text-xs text-amber-700 dark:text-amber-300/90 leading-relaxed">
              Vui lòng rà soát kỹ thông tin cơ sở, địa chỉ kinh doanh và số điện thoại trước khi phê duyệt kích hoạt trên bản đồ LOCA.
            </p>
          </div>

          <!-- THẺ BANNER COVER, AVATAR & TIÊU ĐỀ CƠ SỞ -->
          <div class="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            <!-- ẢNH BÌA -->
            <div class="h-36 sm:h-44 w-full relative bg-slate-800 overflow-hidden">
              <img
                v-if="service.coverImageUrl"
                :src="service.coverImageUrl"
                :alt="service.name"
                class="w-full h-full object-cover"
              />
              <div v-else class="w-full h-full bg-slate-900 flex items-center justify-center">
                <ImageIcon class="w-8 h-8 text-slate-600" />
              </div>

              <!-- AVATAR GỐI GÓC DƯỚI BÌA -->
              <div class="absolute -bottom-2 left-5 transform translate-y-1/3">
                <div class="w-16 h-16 sm:w-18 sm:h-18 rounded border-2 border-[var(--bg-surface)] bg-slate-700 overflow-hidden shadow-sm">
                  <img
                    v-if="service.avatarUrl"
                    :src="service.avatarUrl"
                    :alt="service.name"
                    class="w-full h-full object-cover"
                  />
                  <div v-else class="w-full h-full flex items-center justify-center bg-slate-800 text-white font-bold text-xl">
                    {{ service.name.charAt(0).toUpperCase() }}
                  </div>
                </div>
              </div>
            </div>

            <!-- THÔNG TIN TIÊU ĐỀ -->
            <div class="pt-10 p-5 space-y-3">
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="text-lg sm:text-xl font-bold text-[var(--text-main)]">
                  {{ service.name }}
                </h1>
                <span
                  v-if="service.categoryName"
                  class="px-2 py-0.5 rounded text-xs font-medium bg-[#0F6E56]/10 text-[#0F6E56] border border-[#0F6E56]/20"
                >
                  {{ service.categoryName }}
                </span>
                <span
                  v-if="serviceTypeInfo"
                  class="px-2 py-0.5 rounded text-xs font-medium bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800"
                >
                  {{ serviceTypeInfo.label }}
                </span>
                <span
                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium"
                  :class="service.locationType === 'mobile'
                    ? 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800'
                    : 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'"
                >
                  <component :is="service.locationType === 'mobile' ? Car : Store" class="w-3 h-3" />
                  <span>{{ service.locationType === 'mobile' ? 'Di động' : 'Cố định' }}</span>
                </span>
              </div>

              <!-- LÝ DO TỪ CHỐI NẾU CÓ -->
              <div
                v-if="service.rejectionReason"
                class="rounded border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/40 p-3 space-y-1 text-xs"
              >
                <span class="font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                  <AlertCircle class="w-3.5 h-3.5 text-rose-600" />
                  Lý do bị từ chối trước đó:
                </span>
                <p class="text-rose-700 dark:text-rose-300 leading-relaxed font-mono">
                  {{ service.rejectionReason }}
                </p>
              </div>
            </div>
          </div>

          <!-- LƯỚI THÔNG TIN CHI TIẾT (2 CỘT) -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <!-- ĐỊA CHỈ & TỌA ĐỘ -->
            <div class="p-4 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5">
              <div class="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
                <div class="flex items-center gap-1.5">
                  <MapPin class="w-3.5 h-3.5 text-[#0F6E56]" />
                  <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Địa chỉ & Tọa độ
                  </h3>
                </div>
                <a
                  v-if="mapUrl"
                  :href="mapUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F6E56] hover:underline"
                >
                  <span>Bản đồ</span>
                  <ExternalLink class="w-2.5 h-2.5" />
                </a>
              </div>

              <div class="space-y-2 text-xs">
                <div>
                  <span class="text-[var(--text-muted)] block text-[11px]">Địa chỉ:</span>
                  <p class="font-medium text-[var(--text-main)] mt-0.5">
                    {{ service.address || 'Chưa cung cấp địa chỉ' }}
                  </p>
                </div>
                <div class="grid grid-cols-2 gap-2 font-mono text-[11px] pt-1">
                  <div class="bg-[var(--bg-surface-subtle)] p-1.5 rounded border border-[var(--border-subtle)]">
                    <span class="text-[var(--text-muted)] text-[10px] block">Lat:</span>
                    <span class="font-medium text-[var(--text-main)]">{{ service.latitude ?? '—' }}</span>
                  </div>
                  <div class="bg-[var(--bg-surface-subtle)] p-1.5 rounded border border-[var(--border-subtle)]">
                    <span class="text-[var(--text-muted)] text-[10px] block">Lng:</span>
                    <span class="font-medium text-[var(--text-main)]">{{ service.longitude ?? '—' }}</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- CHỦ CƠ SỞ & LIÊN HỆ -->
            <div class="p-4 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5">
              <div class="flex items-center gap-1.5 pb-2 border-b border-[var(--border-subtle)]">
                <User class="w-3.5 h-3.5 text-[#0F6E56]" />
                <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Chủ cơ sở & Liên hệ
                </h3>
              </div>

              <div class="space-y-2 text-xs">
                <div class="flex items-center justify-between">
                  <span class="text-[var(--text-muted)]">Chủ sở hữu:</span>
                  <span class="font-medium text-[var(--text-main)]">{{ service.providerName || 'Chưa liên kết' }}</span>
                </div>
                <div class="flex items-center justify-between">
                  <span class="text-[var(--text-muted)]">Email:</span>
                  <span class="font-medium text-[var(--text-main)] truncate max-w-[150px]">{{ service.providerEmail || '—' }}</span>
                </div>
                <div class="flex items-center justify-between">
                  <span class="text-[var(--text-muted)]">Số điện thoại:</span>
                  <span class="font-mono font-medium text-[#0F6E56]">{{ service.phone || service.providerPhone || '—' }}</span>
                </div>
                <div class="flex items-center justify-between">
                  <span class="text-[var(--text-muted)]">Website:</span>
                  <a
                    v-if="service.website"
                    :href="service.website.startsWith('http') ? service.website : `https://${service.website}`"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-[#0F6E56] hover:underline truncate max-w-[150px]"
                  >
                    {{ service.website }}
                  </a>
                  <span v-else class="text-[var(--text-muted)]">—</span>
                </div>
              </div>
            </div>
          </div>

          <!-- MÔ TẢ GIỚI THIỆU -->
          <div class="p-4 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2">
            <div class="flex items-center gap-1.5 pb-1 border-b border-[var(--border-subtle)]">
              <FileText class="w-3.5 h-3.5 text-[#0F6E56]" />
              <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Mô tả giới thiệu dịch vụ
              </h3>
            </div>
            <p class="text-xs text-[var(--text-main)] leading-relaxed whitespace-pre-wrap">
              {{ service.description || 'Chưa có mô tả chi tiết cho cơ sở dịch vụ này.' }}
            </p>
          </div>

          <!-- LỊCH SỬ CÁC PHIÊN BẢN HỒ SƠ (SERVICE PROFILES & VERSIONING) -->
          <div class="p-4 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
            <div class="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
              <div class="flex items-center gap-2">
                <History class="w-3.5 h-3.5 text-[#0F6E56]" />
                <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Lịch sử các phiên bản hồ sơ
                </h3>
                <span class="px-1.5 py-0.2 rounded text-[10px] font-bold bg-[#0F6E56]/10 text-[#0F6E56]">
                  {{ profiles.length }} phiên bản
                </span>
              </div>
              <span class="text-[11px] text-[var(--text-muted)]">
                Hồ sơ đang phát sóng: <strong class="font-mono text-[#0F6E56]">{{ publishedProfile ? `v${publishedProfile.versionNo}` : 'Chưa kích hoạt' }}</strong>
              </span>
            </div>

            <div v-if="profiles.length" class="space-y-2.5">
              <div
                v-for="prof in profiles"
                :key="prof.id"
                class="rounded border transition-colors overflow-hidden"
                :class="{
                  'border-emerald-500/50 bg-emerald-50/20 dark:bg-emerald-950/15': prof.id === service.publishedProfileId,
                  'border-amber-500/50 bg-amber-50/20 dark:bg-amber-950/15': prof.status === 'PENDING' || prof.status === 'pending',
                  'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]': prof.id !== service.publishedProfileId && prof.status !== 'PENDING' && prof.status !== 'pending'
                }"
              >
                <!-- HEADER PHIÊN BẢN -->
                <div
                  class="p-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                  @click="toggleExpandProfile(prof.id)"
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    <span class="px-2 py-0.5 rounded text-xs font-bold font-mono bg-white dark:bg-gray-800 border border-[var(--border-subtle)] text-[var(--text-main)]">
                      v{{ prof.versionNo }}
                    </span>
                    <div class="min-w-0">
                      <div class="flex items-center gap-2">
                        <span class="font-bold text-xs text-[var(--text-main)] truncate">{{ prof.name }}</span>
                        <span
                          v-if="prof.id === service.publishedProfileId"
                          class="px-1.5 py-0.2 rounded text-[10px] font-bold bg-emerald-600 text-white"
                        >
                          Đang phát sóng
                        </span>
                        <span
                          v-else-if="prof.status === 'PENDING' || prof.status === 'pending'"
                          class="px-1.5 py-0.2 rounded text-[10px] font-bold bg-amber-500 text-white"
                        >
                          Chờ duyệt
                        </span>
                        <span
                          v-else-if="prof.status === 'REJECTED' || prof.status === 'rejected'"
                          class="px-1.5 py-0.2 rounded text-[10px] font-medium bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400"
                        >
                          Bị từ chối
                        </span>
                      </div>
                      <div class="text-[10px] text-[var(--text-muted)] mt-0.5">
                        Tạo: {{ new Date(prof.createdAt).toLocaleString('vi-VN') }}
                      </div>
                    </div>
                  </div>

                  <div class="flex items-center gap-2 shrink-0">
                    <template v-if="prof.status === 'PENDING' || prof.status === 'pending'">
                      <button
                        type="button"
                        class="px-2 py-1 rounded text-xs font-medium text-rose-600 bg-white dark:bg-gray-900 border border-rose-300 dark:border-rose-800 hover:bg-rose-50 transition cursor-pointer"
                        @click.stop="promptRejectProfile(prof.id)"
                      >
                        Từ chối
                      </button>
                      <button
                        type="button"
                        class="px-2.5 py-1 rounded text-xs font-semibold text-white bg-[#0F6E56] hover:bg-[#08503E] transition cursor-pointer"
                        @click.stop="promptApproveProfile(prof.id)"
                      >
                        Duyệt
                      </button>
                    </template>
                    <component :is="expandedProfileId === prof.id ? ChevronUp : ChevronDown" class="w-4 h-4 text-[var(--text-muted)]" />
                  </div>
                </div>

                <!-- CHI TIẾT EXPANDED & DIFF VIEW -->
                <div v-if="expandedProfileId === prof.id" class="p-3 pt-2 border-t border-[var(--border-subtle)] space-y-3 text-xs bg-white/60 dark:bg-gray-900/40">
                  <!-- DIFF VIEW SO SÁNH VỚI BẢN PUBLISHED -->
                  <div v-if="(prof.status === 'PENDING' || prof.status === 'pending') && publishedProfile && prof.id !== publishedProfile.id" class="rounded border border-amber-300 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 p-2.5 space-y-2">
                    <div class="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300 text-xs">
                      <GitCompare class="w-3.5 h-3.5 text-amber-600" />
                      <span>So sánh với phiên bản đang phát sóng (v{{ publishedProfile.versionNo }}):</span>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                      <div class="p-2 rounded bg-white dark:bg-gray-800 border border-emerald-200 dark:border-emerald-900/40 space-y-0.5">
                        <span class="font-bold text-emerald-700 dark:text-emerald-400 block mb-1">Đang phát sóng:</span>
                        <div>Tên: <strong class="text-[var(--text-main)]">{{ publishedProfile.name }}</strong></div>
                        <div>Địa chỉ: <span class="text-[var(--text-muted)]">{{ publishedProfile.address || '—' }}</span></div>
                        <div>SĐT: <span class="text-[var(--text-muted)] font-mono">{{ publishedProfile.phone || '—' }}</span></div>
                      </div>

                      <div class="p-2 rounded bg-white dark:bg-gray-800 border border-amber-300 dark:border-amber-800 space-y-0.5">
                        <span class="font-bold text-amber-700 dark:text-amber-400 block mb-1">Đề xuất mới:</span>
                        <div :class="{ 'text-amber-600 font-bold': hasFieldChanged('name', prof, publishedProfile) }">
                          Tên: <strong>{{ prof.name }}</strong>
                        </div>
                        <div :class="{ 'text-amber-600 font-bold': hasFieldChanged('address', prof, publishedProfile) }">
                          Địa chỉ: <span>{{ prof.address || '—' }}</span>
                        </div>
                        <div :class="{ 'text-amber-600 font-bold font-mono': hasFieldChanged('phone', prof, publishedProfile) }">
                          SĐT: <span>{{ prof.phone || '—' }}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div v-if="Object.keys(prof.connectionDetails || {}).length || (publishedProfile && Object.keys(publishedProfile.connectionDetails || {}).length)" class="p-3 border border-[var(--border-subtle)] rounded-md">
                    <p class="text-xs font-semibold">Thông tin kết nối của phiên bản v{{prof.versionNo}}</p>
                    <ConnectionFacts :details="prof.connectionDetails" />
                    <div v-if="publishedProfile && prof.id !== publishedProfile.id">
                      <p class="text-xs font-semibold">Đối chiếu bản đang công khai</p>
                      <ConnectionFacts :details="publishedProfile.connectionDetails" />
                      <p v-if="!Object.keys(publishedProfile.connectionDetails || {}).length" class="text-xs">Bản công khai chưa có thông tin chuyên biệt.</p>
                    </div>
                  </div>
                  <!-- CHI TIẾT TRƯỜNG THÔNG TIN -->
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <span class="text-[var(--text-muted)] block text-[11px]">Địa chỉ:</span>
                      <span class="font-medium text-[var(--text-main)]">{{ prof.address || 'Chưa cung cấp' }}</span>
                    </div>
                    <div>
                      <span class="text-[var(--text-muted)] block text-[11px]">Số điện thoại:</span>
                      <span class="font-mono font-medium text-[var(--text-main)]">{{ prof.phone || 'Chưa cung cấp' }}</span>
                    </div>
                    <div v-if="prof.rejectionReason" class="sm:col-span-2">
                      <span class="text-rose-600 font-bold block text-[11px]">Lý do từ chối:</span>
                      <span class="text-rose-600">{{ prof.rejectionReason }}</span>
                    </div>
                  </div>

                  <div v-if="prof.description" class="pt-1.5 border-t border-[var(--border-subtle)]">
                    <span class="text-[var(--text-muted)] block text-[11px] mb-0.5">Mô tả:</span>
                    <p class="text-[var(--text-main)] text-xs leading-relaxed">{{ prof.description }}</p>
                  </div>
                </div>
              </div>
            </div>

            <div v-else class="text-center py-4 text-xs text-[var(--text-muted)] italic">
              Chưa có phiên bản hồ sơ nào được lưu trong service_profiles.
            </div>
          </div>
        </div>

        <!-- ════════════════════════════════════════════════════════════════ -->
        <!-- CỘT PHẢI (1 CỘT): ACTION PANEL KIỂM SOÁT NGHIỆP VỤ (STICKY)      -->
        <!-- ════════════════════════════════════════════════════════════════ -->
        <div class="lg:col-span-1 space-y-4 lg:sticky lg:top-4">
          <!-- THẺ KIỂM SOÁT HÀNH ĐỘNG -->
          <div class="p-4 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4">
            <h3 class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] pb-2 border-b border-[var(--border-subtle)]">
              Quản trị & Hành động
            </h3>

            <!-- TRẠNG THÁI KIỂM DUYỆT -->
            <div class="space-y-1.5">
              <span class="text-xs text-[var(--text-muted)] block">Trạng thái phê duyệt:</span>
              <div class="flex items-center gap-2">
                <StatusBadge :status="service.approvalStatus" size="md" />
                <span
                  v-if="service.hasPendingRevision"
                  class="px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400 border border-amber-200 dark:border-amber-900/50"
                >
                  Có bản sửa đổi
                </span>
              </div>
            </div>

            <!-- VẬN HÀNH (TOGGLE NẾU ĐÃ APPROVED) -->
            <div class="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
              <span class="text-xs text-[var(--text-muted)] block">Trạng thái vận hành:</span>
              <div v-if="service.approvalStatus === 'APPROVED' || service.approvalStatus === 'approved'" class="flex items-center justify-between bg-[var(--bg-surface-subtle)] p-2 rounded border border-[var(--border-subtle)]">
                <div>
                  <div class="text-xs font-semibold" :class="(service.operatingStatus || '').toLowerCase() === 'available' ? 'text-emerald-500' : 'text-slate-400'">
                    {{ (service.operatingStatus || '').toLowerCase() === 'available' ? 'Đang mở cửa' : 'Tạm nghỉ nhận khách' }}
                  </div>
                </div>
                <button
                  type="button"
                  class="p-1.5 rounded transition-colors cursor-pointer border"
                  :class="(service.operatingStatus || '').toLowerCase() === 'available'
                    ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30 hover:bg-emerald-500/20' 
                    : 'bg-slate-500/10 text-slate-400 border-slate-500/30 hover:bg-slate-500/20'"
                  :title="(service.operatingStatus || '').toLowerCase() === 'available' ? 'Bấm để Tạm nghỉ' : 'Bấm để Mở lại'"
                  @click="showToggleStatusConfirm = true"
                >
                  <Power class="w-3.5 h-3.5" />
                </button>
              </div>
              <div v-else class="text-xs text-[var(--text-muted)] italic">
                Cần được phê duyệt trước khi vận hành.
              </div>
            </div>

            <!-- CỤM NÚT THAO TÁC PHÊ DUYỆT / TỪ CHỐI / ĐÌNH CHỈ -->
            <div class="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
              <!-- NẾU ĐANG CHỜ DUYỆT HOẶC CÓ REVISION -->
              <template v-if="service.approvalStatus === 'PENDING' || service.approvalStatus === 'pending' || isRevisionContext">
                <button
                  type="button"
                  class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded text-xs font-bold text-white bg-[#0F6E56] hover:bg-[#08503E] transition-colors cursor-pointer"
                  @click="showApproveConfirm = true"
                >
                  <CheckCircle2 class="w-4 h-4" />
                  <span>{{ approveLabel }}</span>
                </button>

                <button
                  type="button"
                  class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded text-xs font-semibold text-rose-600 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-600 hover:text-white border border-rose-200 dark:border-rose-900/50 transition-colors cursor-pointer"
                  @click="showRejectConfirm = true"
                >
                  <XCircle class="w-4 h-4" />
                  <span>Từ chối hồ sơ</span>
                </button>
              </template>

              <!-- NẾU ĐÃ APPROVED: NÚT ĐÌNH CHỈ -->
              <template v-else-if="service.approvalStatus === 'APPROVED' || service.approvalStatus === 'approved'">
                <button
                  type="button"
                  class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 border border-amber-200 dark:border-amber-900/50 transition-colors cursor-pointer"
                  @click="showSuspendModal = true"
                >
                  <AlertTriangle class="w-4 h-4 text-amber-600" />
                  <span>Đình chỉ dịch vụ</span>
                </button>
              </template>

              <!-- NẾU ĐANG SUSPENDED: NÚT HỦY ĐÌNH CHỈ -->
              <template v-else-if="service.approvalStatus === 'SUSPENDED' || service.approvalStatus === 'suspended'">
                <button
                  type="button"
                  class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded text-xs font-bold text-white bg-[#0F6E56] hover:bg-[#08503E] transition-colors cursor-pointer"
                  @click="showUnsuspendConfirm = true"
                >
                  <CheckCircle2 class="w-4 h-4" />
                  <span>Hủy đình chỉ / Mở lại</span>
                </button>
              </template>

              <!-- XÓA CƠ SỞ -->
              <button
                type="button"
                class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                @click="showDeleteConfirm = true"
              >
                <Trash2 class="w-3.5 h-3.5" />
                <span>Xóa cơ sở</span>
              </button>
            </div>

            <!-- THÔNG TIN HỆ THỐNG PHỤ -->
            <div class="pt-2 border-t border-[var(--border-subtle)] space-y-1 text-[11px] text-[var(--text-muted)]">
              <div>Mã: <span class="font-mono text-[var(--text-main)]">{{ service.id }}</span></div>
              <div>Tạo: <span class="text-[var(--text-main)]">{{ new Date(service.createdAt).toLocaleDateString('vi-VN') }}</span></div>
              <div v-if="service.approverName">
                Duyệt bởi: <span class="text-[var(--text-main)]">{{ service.approverName }}</span>
              </div>
            </div>
          </div>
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
              class="px-2.5 py-1 rounded text-[11px] border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] hover:border-rose-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors text-left cursor-pointer"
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
            class="w-full px-3 py-2 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-rose-500 resize-none transition-colors"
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
              class="px-2.5 py-1 rounded text-[11px] border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] hover:border-amber-400 hover:text-amber-600 transition-colors text-left cursor-pointer"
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
            class="w-full px-3 py-2 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-amber-500 resize-none transition-colors"
          />
        </div>

        <div>
          <span class="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">Thời hạn đình chỉ:</span>
          <select
            v-model="suspendDays"
            class="w-full px-3 py-2 text-xs rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] focus:outline-none focus:border-amber-500 transition-colors cursor-pointer"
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

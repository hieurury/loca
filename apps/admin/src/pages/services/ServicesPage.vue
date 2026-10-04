<script setup lang="ts">
/**
 * ServicesPage.vue — Quản trị dịch vụ chuyên nghiệp LOCA
 * Chuẩn Design System LOCA: Bộ màu Teal 600 / Coral 400, Dark Slate, Flat Borders
 * Tích hợp đầy đủ CRUD: Xem chi tiết (Modal + Page), Phê duyệt, Từ chối kèm lý do mẫu,
 * Tạm dừng / Kích hoạt lại vận hành, Xóa mềm dịch vụ.
 * Đầy đủ thông tin: Phân loại con, Module cấu hình, Kiểu vị trí (Cố định/Di động), Website, GPS.
 */
import { ref, watch, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Search,
  RotateCcw,
  Eye,
  CheckCircle2,
  XCircle,
  Trash2,
  MapPin,
  Phone,
  User,
  Tag,
  FileText,
  Clock,
  AlertCircle,
  AlertTriangle,
  X,
  Store,
  Power,
  Globe,
  Navigation,
  ExternalLink,
  Layers,
  Sparkles,
  ShieldCheck,
  Check,
  Calendar,
  PhoneCall,
  Utensils,
  Truck,
  Zap,
} from 'lucide-vue-next'
import DataTable, { type Column } from '@/ui/components/DataTable.vue'
import StatusBadge from '@/ui/components/StatusBadge.vue'
import ConfirmDialog from '@/ui/components/ConfirmDialog.vue'
import {
  adminService,
  type ServiceItem,
  type ServiceDetail,
  type ApprovalStatus,
  type OperatingStatus,
} from '@/services/admin.service'
import {
  findServiceTypeBySlug,
  CONFIG_MODULE_MAP,
} from '@/constants/service-catalog'

const route = useRoute()
const router = useRouter()

// Filter states
const searchQuery = ref('')
const approvalFilter = ref<ApprovalStatus | ''>('')
const operatingFilter = ref<OperatingStatus | ''>('')
const locationFilter = ref<'all' | 'fixed' | 'mobile'>('all')

// Data & Pagination
const services = ref<ServiceItem[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = 10
const loading = ref(false)

// Toast notification state
const toastMessage = ref<{ type: 'success' | 'error'; text: string } | null>(null)
let toastTimer: ReturnType<typeof setTimeout>
function showToast(type: 'success' | 'error', text: string) {
  clearTimeout(toastTimer)
  toastMessage.value = { type, text }
  toastTimer = setTimeout(() => {
    toastMessage.value = null
  }, 4500)
}

// Dialog & Action states
const actionLoading = ref(false)

// Quick Preview Modal state
const previewModalOpen = ref(false)
const previewLoading = ref(false)
const selectedDetail = ref<ServiceDetail | null>(null)

// Action Targets
const targetService = ref<ServiceItem | null>(null)
const showApproveConfirm = ref(false)
const showRejectModal = ref(false)
const showDeleteConfirm = ref(false)
const showSuspendModal = ref(false)
const showUnsuspendConfirm = ref(false)
const rejectReason = ref('')
const suspendReason = ref('')
const suspendDays = ref<number | ''>(7)

// Preset lý do từ chối nhanh
const REJECTION_PRESETS = [
  'Hình ảnh đại diện / ảnh bìa chưa rõ biển hiệu, chất lượng thấp hoặc vi phạm quy chuẩn.',
  'Địa chỉ kinh doanh hoặc toạ độ ghim trên bản đồ chưa chính xác với thực tế.',
  'Thông tin liên hệ (số điện thoại / chủ cơ sở) không thể kết nối để xác thực.',
  'Loại hình dịch vụ đăng ký không phù hợp với phân loại ngành nghề lựa chọn.',
  'Thiếu giấy phép kinh doanh / chứng chỉ hành nghề bắt buộc theo quy định.',
]

// Preset lý do đình chỉ nhanh
const SUSPENSION_PRESETS = [
  'Vi phạm quy định an toàn hoặc tiêu chuẩn cộng đồng LOCA.',
  'Nhiều phản ánh, khiếu nại tiêu cực từ khách hàng chưa được khắc phục.',
  'Thông tin hoạt động, bảng giá hoặc toạ độ vị trí sai lệch so với thực tế.',
  'Yêu cầu tạm đình chỉ xác minh từ cơ quan chức năng hoặc quản trị viên.',
]

function applyRejectPreset(preset: string) {
  rejectReason.value = preset
}

function applySuspendPreset(preset: string) {
  suspendReason.value = preset
}

const quickTabs = [
  { id: '', label: 'Tất cả' },
  { id: 'PENDING', label: 'Chờ duyệt' },
  { id: 'APPROVED', label: 'Đã duyệt' },
  { id: 'SUSPENDED', label: 'Đình chỉ' },
  { id: 'REJECTED', label: 'Bị từ chối' },
]

function selectQuickTab(tabId: string) {
  approvalFilter.value = tabId as ApprovalStatus | ''
  page.value = 1
  fetchServices()
}

watch(
  () => route.query.status,
  (status) => {
    if (status) {
      const upper = (status as string).toUpperCase()
      if (['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'].includes(upper)) {
        approvalFilter.value = upper as ApprovalStatus
      }
    }
    fetchServices()
  },
  { immediate: true }
)

async function fetchServices() {
  loading.value = true
  try {
    const res = await adminService.getServices({
      page: page.value,
      limit: pageSize,
      ...(approvalFilter.value ? { approvalStatus: approvalFilter.value as ApprovalStatus } : {}),
      ...(operatingFilter.value ? { operatingStatus: operatingFilter.value as OperatingStatus } : {}),
      ...(locationFilter.value !== 'all' ? { locationType: locationFilter.value } : {}),
      ...(searchQuery.value.trim() ? { search: searchQuery.value.trim() } : {}),
    })
    services.value = res.data
    total.value = res.total
  } catch (err: any) {
    showToast('error', `Lỗi tải danh sách: ${err.message || 'Không thể kết nối máy chủ'}`)
  } finally {
    loading.value = false
  }
}

function resetFilters() {
  searchQuery.value = ''
  approvalFilter.value = ''
  operatingFilter.value = ''
  locationFilter.value = 'all'
  page.value = 1
  fetchServices()
}

let searchTimer: ReturnType<typeof setTimeout>
function onSearchInput() {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    fetchServices()
  }, 350)
}

// Bảng cột hiển thị đầy đủ, cân đối
const columns: Column[] = [
  { key: 'service', label: 'Cơ sở dịch vụ', width: '32%' },
  { key: 'categoryInfo', label: 'Phân loại', width: '15%' },
  { key: 'providerName', label: 'Chủ sở hữu', width: '14%' },
  { key: 'approvalStatus', label: 'Kiểm duyệt', width: '11%', align: 'center' },
  { key: 'operatingStatus', label: 'Vận hành', width: '10%', align: 'center' },
  { key: 'createdAt', label: 'Ngày gửi', width: '8%', align: 'center' },
  { key: 'actions', label: 'Thao tác', width: '10%', align: 'center' },
]

// ─── CRUD ACTIONS ────────────────────────────────────────────────────────────

// 1. Chuyển sang trang chi tiết đầy đủ
function navigateToDetail(id: string) {
  router.push(`/services/${id}`)
}

// 2. Mở Modal Xem nhanh
async function openDetailModal(row: ServiceItem | any) {
  previewModalOpen.value = true
  previewLoading.value = true
  selectedDetail.value = null
  try {
    selectedDetail.value = await adminService.getService(row.id)
  } catch (err: any) {
    showToast('error', `Không thể tải chi tiết #${row.name}: ${err.message}`)
    previewModalOpen.value = false
  } finally {
    previewLoading.value = false
  }
}

// 3. Phê duyệt (Approve)
function triggerApprove(row: ServiceItem | any) {
  targetService.value = row as ServiceItem
  showApproveConfirm.value = true
}

async function handleApproveConfirm() {
  if (!targetService.value) return
  actionLoading.value = true
  const sName = targetService.value.name
  try {
    await adminService.approveService(targetService.value.id)
    showToast('success', `Đã phê duyệt dịch vụ "${sName}" thành công! Trạng thái đã chuyển sang Hoạt động.`)
    showApproveConfirm.value = false
    targetService.value = null
    if (previewModalOpen.value) {
      previewModalOpen.value = false
    }
    await fetchServices()
  } catch (err: any) {
    showToast('error', `Lỗi duyệt: ${err.message || 'Thao tác thất bại'}`)
  } finally {
    actionLoading.value = false
  }
}

// 4. Từ chối (Reject)
function triggerReject(row: ServiceItem | any) {
  targetService.value = row as ServiceItem
  rejectReason.value = ''
  showRejectModal.value = true
}

async function handleRejectConfirm() {
  if (!targetService.value) return
  if (!rejectReason.value.trim()) {
    showToast('error', 'Vui lòng nhập lý do từ chối')
    return
  }
  actionLoading.value = true
  const sName = targetService.value.name
  try {
    await adminService.rejectService(targetService.value.id, rejectReason.value.trim())
    showToast('success', `Đã từ chối dịch vụ "${sName}". Lý do đã được lưu và gửi đến đối tác.`)
    showRejectModal.value = false
    targetService.value = null
    if (previewModalOpen.value) {
      previewModalOpen.value = false
    }
    await fetchServices()
  } catch (err: any) {
    showToast('error', `Lỗi từ chối: ${err.message || 'Thao tác thất bại'}`)
  } finally {
    actionLoading.value = false
  }
}

// 5. Toggle trạng thái vận hành
async function handleToggleOperatingStatus(row: ServiceItem | any) {
  if (row.approvalStatus !== 'approved') return
  const nextStatus: OperatingStatus = row.operatingStatus === 'available' ? 'inactive' : 'available'
  const actionText = nextStatus === 'available' ? 'kích hoạt hoạt động' : 'tạm ngưng'
  try {
    await adminService.updateOperatingStatus(row.id, nextStatus)
    showToast('success', `Đã chuyển cơ sở "${row.name}" sang ${actionText}`)
    await fetchServices()
  } catch (err: any) {
    showToast('error', `Lỗi cập nhật trạng thái: ${err.message}`)
  }
}

// 6. Xóa dịch vụ
function triggerDelete(row: ServiceItem | any) {
  targetService.value = row as ServiceItem
  showDeleteConfirm.value = true
}

async function handleDeleteConfirm() {
  if (!targetService.value) return
  actionLoading.value = true
  const sName = targetService.value.name
  try {
    await adminService.deleteService(targetService.value.id)
    showToast('success', `Đã xóa cơ sở "${sName}" khỏi hệ thống.`)
    showDeleteConfirm.value = false
    targetService.value = null
    if (previewModalOpen.value) {
      previewModalOpen.value = false
    }
    await fetchServices()
  } catch (err: any) {
    showToast('error', `Lỗi xóa dịch vụ: ${err.message}`)
  } finally {
    actionLoading.value = false
  }
}

// 7. Đình chỉ dịch vụ (Suspend)
function triggerSuspend(row: ServiceItem | any) {
  targetService.value = row as ServiceItem
  suspendReason.value = ''
  suspendDays.value = 7
  showSuspendModal.value = true
}

async function handleSuspendConfirm() {
  if (!targetService.value) return
  if (!suspendReason.value.trim()) {
    showToast('error', 'Vui lòng nhập lý do đình chỉ cơ sở')
    return
  }
  actionLoading.value = true
  const sName = targetService.value.name
  let suspendedUntil: string | undefined
  if (suspendDays.value && Number(suspendDays.value) > 0) {
    const d = new Date()
    d.setDate(d.getDate() + Number(suspendDays.value))
    suspendedUntil = d.toISOString()
  }
  try {
    await adminService.suspendService(targetService.value.id, suspendReason.value.trim(), suspendedUntil)
    showToast('success', `Đã đình chỉ dịch vụ "${sName}". Cơ sở đã tạm dừng hiển thị trên LOCA.`)
    showSuspendModal.value = false
    targetService.value = null
    if (previewModalOpen.value) {
      previewModalOpen.value = false
    }
    await fetchServices()
  } catch (err: any) {
    showToast('error', `Lỗi đình chỉ: ${err.message || 'Thao tác thất bại'}`)
  } finally {
    actionLoading.value = false
  }
}

// 8. Hủy đình chỉ dịch vụ (Unsuspend)
function triggerUnsuspend(row: ServiceItem | any) {
  targetService.value = row as ServiceItem
  showUnsuspendConfirm.value = true
}

async function handleUnsuspendConfirm() {
  if (!targetService.value) return
  actionLoading.value = true
  const sName = targetService.value.name
  try {
    await adminService.unsuspendService(targetService.value.id)
    showToast('success', `Đã hủy đình chỉ và khôi phục hoạt động cho "${sName}"!`)
    showUnsuspendConfirm.value = false
    targetService.value = null
    if (previewModalOpen.value) {
      previewModalOpen.value = false
    }
    await fetchServices()
  } catch (err: any) {
    showToast('error', `Lỗi hủy đình chỉ: ${err.message || 'Thao tác thất bại'}`)
  } finally {
    actionLoading.value = false
  }
}

// Helper lấy tên loại hình con
function getSubTypeName(typeSlug?: string): string | null {
  if (!typeSlug) return null
  const found = findServiceTypeBySlug(typeSlug)
  return found ? found.label : typeSlug
}

// Helper lấy danh sách config module đã bật
function getActiveConfigModules(config?: Record<string, any>) {
  if (!config || typeof config !== 'object') return []
  return Object.entries(config)
    .filter(([_, val]) => {
      if (typeof val === 'boolean') return val
      if (typeof val === 'object' && val !== null) {
        return (val as any).enabled !== false
      }
      return Boolean(val)
    })
    .map(([key, val]) => {
      const def = CONFIG_MODULE_MAP[key]
      return {
        key,
        label: def?.label || key,
        description: def?.description || '',
        data: val,
      }
    })
}
</script>

<template>
  <div class="space-y-4 select-none max-w-7xl relative pb-12">
    <!-- TOAST NOTIFICATION -->
    <Transition
      enter-active-class="transition duration-300 ease-out"
      enter-from-class="transform -translate-y-2 opacity-0"
      enter-to-class="transform translate-y-0 opacity-100"
      leave-active-class="transition duration-200 ease-in"
      leave-from-class="transform translate-y-0 opacity-100"
      leave-to-class="transform -translate-y-2 opacity-0"
    >
      <div
        v-if="toastMessage"
        class="fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-lg text-xs font-medium max-w-md"
        :class="[
          toastMessage.type === 'success'
            ? 'bg-emerald-50 dark:bg-emerald-950 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
            : 'bg-rose-50 dark:bg-rose-950 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200'
        ]"
      >
        <CheckCircle2 v-if="toastMessage.type === 'success'" class="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <AlertCircle v-else class="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
        <span class="flex-1">{{ toastMessage.text }}</span>
        <button @click="toastMessage = null" class="p-0.5 hover:opacity-70 cursor-pointer">
          <X class="w-3.5 h-3.5" />
        </button>
      </div>
    </Transition>

    <!-- TIÊU ĐỀ & TỔNG QUAN -->
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
      <div>
        <h1 class="text-xl font-bold tracking-tight text-[var(--text-main)] flex items-center gap-2">
          <span>Quản lý dịch vụ</span>
          <span class="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-teal-50 dark:bg-teal-950/40 text-[#0F6E56] dark:text-teal-400 border border-teal-200 dark:border-teal-900/50">
            Hệ thống LOCA
          </span>
        </h1>
        <p class="text-xs text-[var(--text-muted)] mt-0.5">
          Kiểm duyệt hồ sơ đăng ký, phê duyệt hoặc từ chối, giám sát thông tin chi tiết và vị trí cơ sở
        </p>
      </div>

      <div class="flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <span>Tổng số: <strong class="text-[var(--text-main)]">{{ total }}</strong> cơ sở</span>
      </div>
    </div>

    <!-- TABS NHANH -->
    <div class="flex items-center gap-1 border-b border-[var(--border-subtle)] pb-2 overflow-x-auto">
      <button
        v-for="tab in quickTabs"
        :key="tab.id"
        type="button"
        :class="[
          'px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer',
          approvalFilter === tab.id
            ? 'bg-[#0F6E56] text-white font-semibold shadow-xs'
            : 'text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)]',
        ]"
        @click="selectQuickTab(tab.id)"
      >
        {{ tab.label }}
      </button>
    </div>

    <!-- BỘ LỌC TÌM KIẾM -->
    <div class="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2">
      <div class="flex flex-col sm:flex-row items-center gap-2">
        <!-- Ô tìm kiếm -->
        <div class="relative flex-1 w-full">
          <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--text-muted)]">
            <Search class="w-4 h-4" />
          </div>
          <input
            v-model="searchQuery"
            type="search"
            placeholder="Tìm theo tên dịch vụ, địa chỉ, số điện thoại hoặc tên chủ sở hữu..."
            class="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[#0F6E56] transition-colors"
            @input="onSearchInput"
          />
        </div>

        <!-- Lọc Vận hành -->
        <div class="flex items-center gap-2 w-full sm:w-auto">
          <select
            v-model="operatingFilter"
            class="w-full sm:w-40 py-2 px-2.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] focus:outline-none focus:border-[#0F6E56] transition-colors cursor-pointer"
            @change="fetchServices"
          >
            <option value="">Tất cả vận hành</option>
            <option value="AVAILABLE">Đang hoạt động</option>
            <option value="BUSY">Bận</option>
            <option value="PAUSED">Tạm dừng</option>
            <option value="OFFLINE">Ngoại tuyến</option>
          </select>

          <!-- Lọc Hình thức vị trí -->
          <select
            v-model="locationFilter"
            class="w-full sm:w-36 py-2 px-2.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] focus:outline-none focus:border-[#0F6E56] transition-colors cursor-pointer"
            @change="fetchServices"
          >
            <option value="all">Mọi hình thức</option>
            <option value="FIXED">Cố định</option>
            <option value="MOBILE">Di động</option>
          </select>

          <button
            type="button"
            class="p-2 rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer shrink-0"
            title="Đặt lại bộ lọc"
            @click="resetFilters"
          >
            <RotateCcw class="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>

    <!-- DATATABLE CHÍNH -->
    <DataTable
      :columns="columns"
      :rows="services"
      :loading="loading"
      :page="page"
      :page-size="pageSize"
      :total="total"
      :show-pagination="true"
      @update:page="(p) => { page = p; fetchServices(); }"
    >
      <!-- Cột 1: Cơ sở dịch vụ (Thumbnail + Tên + Badge Phân loại con & Vị trí + Địa chỉ + Phone) -->
      <template #cell-service="{ row }">
        <div class="flex items-start gap-3 py-1.5">
          <!-- Thumbnail -->
          <div class="w-11 h-11 rounded-xl overflow-hidden bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] shrink-0 flex items-center justify-center mt-0.5">
            <img
              v-if="row.avatarUrl"
              :src="row.avatarUrl"
              :alt="row.name"
              class="w-full h-full object-cover"
              loading="lazy"
            />
            <Store v-else class="w-5 h-5 text-[var(--text-muted)]" />
          </div>

          <!-- Thông tin text -->
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                @click="navigateToDetail(row.id)"
                class="font-semibold text-xs sm:text-sm text-[var(--text-main)] hover:text-[#0F6E56] transition-colors truncate text-left cursor-pointer"
                title="Bấm để xem chi tiết đầy đủ"
              >
                {{ row.name }}
              </button>

              <!-- Badge Sửa đổi -->
              <span
                v-if="row.hasPendingRevision"
                class="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900/50 shrink-0"
              >
                Bản sửa đổi
              </span>

              <!-- Badge Loại vị trí -->
              <span
                v-if="row.locationType === 'mobile'"
                class="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[10px] font-medium bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-900/50"
                title="Dịch vụ lưu động / Tận nơi"
              >
                <Navigation class="w-2.5 h-2.5" />
                Di động
              </span>
              <span
                v-else
                class="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                title="Cơ sở có địa chỉ cố định"
              >
                <MapPin class="w-2.5 h-2.5 text-slate-500" />
                Cố định
              </span>
            </div>

            <!-- Phân loại con (nếu có) -->
            <p v-if="getSubTypeName(row.serviceTypeSlug)" class="text-[11px] text-[#0F6E56] font-medium mt-0.5 truncate flex items-center gap-1">
              <Sparkles class="w-3 h-3 shrink-0" />
              <span>{{ getSubTypeName(row.serviceTypeSlug) }}</span>
            </p>

            <!-- Địa chỉ -->
            <p class="text-[11px] text-[var(--text-muted)] truncate flex items-center gap-1 mt-0.5">
              <MapPin class="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
              <span class="truncate">{{ row.address || 'Chưa cập nhật địa chỉ' }}</span>
            </p>

            <!-- Phone + Website -->
            <div class="flex items-center gap-2 mt-0.5 text-[10px] text-[var(--text-muted)] font-mono">
              <span v-if="row.phone" class="flex items-center gap-0.5">
                <Phone class="w-2.5 h-2.5 shrink-0" />
                {{ row.phone }}
              </span>
              <a
                v-if="row.website"
                :href="row.website"
                target="_blank"
                rel="noopener noreferrer"
                class="hover:text-[#0F6E56] flex items-center gap-0.5 underline truncate max-w-[120px]"
                @click.stop
              >
                <Globe class="w-2.5 h-2.5 shrink-0" />
                Website
              </a>
            </div>
          </div>
        </div>
      </template>

      <!-- Cột 2: Phân loại danh mục -->
      <template #cell-categoryInfo="{ row }">
        <div class="space-y-1 py-1">
          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--bg-surface-subtle)] text-[var(--text-main)] border border-[var(--border-subtle)]">
            <Tag class="w-3 h-3 text-[#0F6E56]" />
            <span class="truncate">{{ row.categoryName || 'Chưa phân loại' }}</span>
          </span>

          <!-- Hiển thị nhanh số lượng modules cấu hình -->
          <div v-if="getActiveConfigModules(row.serviceConfig).length > 0" class="flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
            <Layers class="w-3 h-3 text-teal-600" />
            <span>{{ getActiveConfigModules(row.serviceConfig).length }} tính năng bật</span>
          </div>
        </div>
      </template>

      <!-- Cột 3: Chủ sở hữu -->
      <template #cell-providerName="{ row }">
        <div class="py-1 min-w-0">
          <div class="flex items-center gap-1 text-xs font-medium text-[var(--text-main)] truncate">
            <User class="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
            <span class="truncate">{{ row.providerName || 'Chưa liên kết' }}</span>
          </div>
          <p v-if="row.providerEmail" class="text-[10px] text-[var(--text-muted)] font-mono truncate pl-4">
            {{ row.providerEmail }}
          </p>
        </div>
      </template>

      <!-- Cột 4: Kiểm duyệt -->
      <template #cell-approvalStatus="{ value, row }">
        <div class="flex flex-col items-center gap-1 py-1">
          <StatusBadge :status="value" />
          <span
            v-if="(value === 'SUSPENDED' || value === 'suspended') && row.suspensionReason"
            class="text-[10px] text-red-600 dark:text-red-400 truncate max-w-[130px]"
            :title="'Lý do đình chỉ: ' + row.suspensionReason + (row.suspendedUntil ? (' - Hạn: ' + new Date(row.suspendedUntil).toLocaleDateString('vi-VN')) : '')"
          >
            {{ row.suspensionReason }}
          </span>
          <span
            v-else-if="(value === 'REJECTED' || value === 'rejected') && row.rejectionReason"
            class="text-[10px] text-rose-600 dark:text-rose-400 truncate max-w-[130px]"
            :title="row.rejectionReason"
          >
            {{ row.rejectionReason }}
          </span>
          <span
            v-else-if="(value === 'APPROVED' || value === 'approved') && row.approverName"
            class="text-[9px] text-[var(--text-muted)] truncate max-w-[120px]"
            :title="'Duyệt bởi: ' + row.approverName"
          >
            Bởi {{ row.approverName }}
          </span>
        </div>
      </template>

      <!-- Cột 5: Vận hành -->
      <template #cell-operatingStatus="{ row }">
        <div class="flex flex-col items-center gap-1 py-1">
          <!-- Khi chưa duyệt, bị từ chối hoặc đang bị đình chỉ: BẮT BUỘC hiển thị 'Chưa kích hoạt' -->
          <template v-if="row.approvalStatus !== 'APPROVED' && row.approvalStatus !== 'approved'">
            <StatusBadge :status="row.approvalStatus === 'SUSPENDED' || row.approvalStatus === 'suspended' ? 'suspended' : 'unactivated'" />
            <span class="text-[9px] text-[var(--text-muted)]">
              {{ row.approvalStatus === 'SUSPENDED' || row.approvalStatus === 'suspended' ? 'Đang đình chỉ' : 'Cần duyệt trước' }}
            </span>
          </template>

          <!-- Khi đã duyệt: Hiển thị trạng thái hoạt động thực tế + Toggle -->
          <template v-else>
            <div class="flex items-center gap-1.5">
              <StatusBadge :status="row.operatingStatus" />
              <button
                type="button"
                @click="handleToggleOperatingStatus(row)"
                :title="row.operatingStatus === 'available' || row.operatingStatus === 'AVAILABLE' ? 'Bấm để Tạm ngưng' : 'Bấm để Kích hoạt'"
                class="p-1 rounded hover:bg-[var(--bg-surface-subtle)] text-[var(--text-muted)] hover:text-[#0F6E56] transition-colors cursor-pointer"
              >
                <Power class="w-3.5 h-3.5" :class="row.operatingStatus === 'available' || row.operatingStatus === 'AVAILABLE' ? 'text-emerald-500' : 'text-slate-400'" />
              </button>
            </div>
          </template>
        </div>
      </template>

      <!-- Cột 6: Ngày đăng ký -->
      <template #cell-createdAt="{ value }">
        <span class="text-xs text-[var(--text-muted)] font-mono">
          {{ value ? new Date(value).toLocaleDateString('vi-VN') : '—' }}
        </span>
      </template>

      <!-- Cột 7: Thao tác (Actions) - CÓ NÚT DUYỆT & TỪ CHỐI TRỰC TIẾP TO RÕ -->
      <template #cell-actions="{ row }">
        <div class="flex items-center justify-center gap-1.5 py-1" @click.stop>
          <!-- NẾU CHỜ DUYỆT HOẶC CÓ REVISION: HIỂN THỊ NÚT DUYỆT / TỪ CHỐI TO RÕ TRỰC TIẾP -->
          <template v-if="row.approvalStatus === 'PENDING' || row.approvalStatus === 'pending' || row.hasPendingRevision">
            <!-- Nút Phê duyệt -->
            <button
              type="button"
              @click="triggerApprove(row)"
              class="px-2.5 py-1 rounded-lg text-xs font-semibold text-white bg-[#0F6E56] hover:bg-[#08503E] active:scale-95 shadow-xs transition-all flex items-center gap-1 cursor-pointer"
              title="Phê duyệt kích hoạt cơ sở"
            >
              <CheckCircle2 class="w-3.5 h-3.5" />
              <span>Duyệt</span>
            </button>

            <!-- Nút Từ chối -->
            <button
              type="button"
              @click="triggerReject(row)"
              class="px-2 py-1 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-900/50 active:scale-95 transition-all flex items-center gap-1 cursor-pointer"
              title="Từ chối hồ sơ kèm lý do"
            >
              <XCircle class="w-3.5 h-3.5" />
              <span>Từ chối</span>
            </button>

            <!-- Xem chi tiết trang đầy đủ -->
            <button
              type="button"
              @click="navigateToDetail(row.id)"
              class="p-1 rounded-lg text-[var(--text-muted)] hover:text-[#0F6E56] hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors cursor-pointer"
              title="Mở hồ sơ chi tiết"
            >
              <Eye class="w-4 h-4" />
            </button>
          </template>

          <!-- NẾU ĐÃ DUYỆT, ĐÃ ĐÌNH CHỈ HOẶC BỊ TỪ CHỐI -->
          <template v-else>
            <!-- Xem trang chi tiết đầy đủ -->
            <button
              type="button"
              @click="navigateToDetail(row.id)"
              class="px-2.5 py-1 rounded-lg text-xs font-medium text-[var(--text-main)] hover:text-[#0F6E56] bg-[var(--bg-surface-subtle)] hover:bg-teal-50 dark:hover:bg-teal-950/40 border border-[var(--border-subtle)] transition-colors flex items-center gap-1 cursor-pointer"
              title="Xem hồ sơ chi tiết"
            >
              <Eye class="w-3.5 h-3.5" />
              <span>Chi tiết</span>
            </button>

            <!-- Nút xem nhanh preview modal -->
            <button
              type="button"
              @click="openDetailModal(row)"
              class="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
              title="Xem nhanh trong modal"
            >
              <FileText class="w-4 h-4" />
            </button>

            <!-- Nút Đình chỉ (khi đang APPROVED) -->
            <button
              v-if="row.approvalStatus === 'APPROVED' || row.approvalStatus === 'approved'"
              type="button"
              @click="triggerSuspend(row)"
              class="p-1 rounded-lg text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors cursor-pointer"
              title="Đình chỉ tạm thời cơ sở"
            >
              <AlertTriangle class="w-4 h-4" />
            </button>

            <!-- Nút Hủy đình chỉ (khi đang SUSPENDED) -->
            <button
              v-if="row.approvalStatus === 'SUSPENDED' || row.approvalStatus === 'suspended'"
              type="button"
              @click="triggerUnsuspend(row)"
              class="px-2 py-1 rounded-lg text-xs font-semibold text-white bg-[#0F6E56] hover:bg-[#08503E] transition-all flex items-center gap-1 cursor-pointer shadow-xs"
              title="Khôi phục hoạt động cho cơ sở"
            >
              <CheckCircle2 class="w-3.5 h-3.5" />
              <span>Mở lại</span>
            </button>

            <!-- Xóa cơ sở -->
            <button
              type="button"
              @click="triggerDelete(row)"
              class="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
              title="Xóa cơ sở"
            >
              <Trash2 class="w-4 h-4" />
            </button>
          </template>
        </div>
      </template>
    </DataTable>

    <!-- ════════════════════════════════════════════════════════════════ -->
    <!-- MODAL XEM NHANH CHI TIẾT DỊCH VỤ (NÂNG CẤP ĐẦY ĐỦ THÔNG TIN) -->
    <!-- ════════════════════════════════════════════════════════════════ -->
    <div
      v-if="previewModalOpen"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      @click.self="previewModalOpen = false"
    >
      <div class="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl flex flex-col">
        <!-- Header modal -->
        <div class="flex items-center justify-between p-4 border-b border-[var(--border-subtle)] sticky top-0 bg-[var(--bg-surface)] z-10">
          <div class="flex items-center gap-2">
            <Store class="w-5 h-5 text-[#0F6E56]" />
            <div>
              <h2 class="text-sm font-bold text-[var(--text-main)]">Hồ sơ xem nhanh cơ sở dịch vụ</h2>
              <p class="text-[10px] text-[var(--text-muted)]">Thông tin tổng hợp chuẩn hóa LOCA</p>
            </div>
          </div>
          <button
            @click="previewModalOpen = false"
            class="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <!-- Body modal -->
        <div class="p-5 space-y-4 flex-1">
          <!-- Loading state -->
          <div v-if="previewLoading" class="py-16 text-center text-xs text-[var(--text-muted)]">
            Đang tải dữ liệu chi tiết...
          </div>

          <template v-else-if="selectedDetail">
            <!-- Cover image + Avatar header -->
            <div class="relative rounded-xl overflow-hidden aspect-video max-h-48 bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)]">
              <img
                v-if="selectedDetail.coverImageUrl"
                :src="selectedDetail.coverImageUrl"
                :alt="selectedDetail.name"
                class="w-full h-full object-cover"
              />
              <div v-else class="w-full h-full flex items-center justify-center text-xs text-[var(--text-muted)]">
                Chưa có ảnh bìa
              </div>

              <!-- Avatar overlay góc dưới -->
              <div class="absolute bottom-3 left-3 w-14 h-14 rounded-xl overflow-hidden border-2 border-white dark:border-gray-800 shadow-md bg-[var(--bg-surface)]">
                <img
                  v-if="selectedDetail.avatarUrl"
                  :src="selectedDetail.avatarUrl"
                  :alt="selectedDetail.name"
                  class="w-full h-full object-cover"
                />
                <div v-else class="w-full h-full flex items-center justify-center text-[var(--text-muted)]">
                  <Store class="w-6 h-6" />
                </div>
              </div>
            </div>

            <!-- Tên & Trạng thái -->
            <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-1 border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h3 class="text-base font-bold text-[var(--text-main)]">{{ selectedDetail.name }}</h3>
                <p class="text-xs text-[var(--text-muted)] font-mono mt-0.5">ID: {{ selectedDetail.id }}</p>
              </div>

              <div class="flex items-center gap-1.5">
                <StatusBadge :status="selectedDetail.approvalStatus" size="md" />
                <StatusBadge
                  :status="selectedDetail.approvalStatus === 'approved' ? selectedDetail.operatingStatus : 'unactivated'"
                  size="md"
                />
              </div>
            </div>

            <!-- Thông tin phân loại & Mô hình -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[var(--bg-surface-subtle)] p-3 rounded-xl border border-[var(--border-subtle)]">
              <div>
                <span class="text-[var(--text-muted)] flex items-center gap-1 mb-0.5">
                  <Tag class="w-3.5 h-3.5 text-[#0F6E56]" />
                  Danh mục chính
                </span>
                <p class="font-medium text-[var(--text-main)]">{{ selectedDetail.categoryName || 'Chưa phân loại' }}</p>
              </div>

              <div>
                <span class="text-[var(--text-muted)] flex items-center gap-1 mb-0.5">
                  <Sparkles class="w-3.5 h-3.5 text-[#0F6E56]" />
                  Loại hình con
                </span>
                <p class="font-medium text-[var(--text-main)]">{{ getSubTypeName(selectedDetail.serviceTypeSlug) || 'Chưa định cấu hình' }}</p>
              </div>

              <div>
                <span class="text-[var(--text-muted)] flex items-center gap-1 mb-0.5">
                  <Navigation class="w-3.5 h-3.5 text-[#0F6E56]" />
                  Hình thức vị trí
                </span>
                <p class="font-medium text-[var(--text-main)]">
                  {{ selectedDetail.locationType === 'mobile' ? '🚗 Dịch vụ di động / Tận nơi' : '📍 Cơ sở cố định' }}
                </p>
              </div>

              <div>
                <span class="text-[var(--text-muted)] flex items-center gap-1 mb-0.5">
                  <Globe class="w-3.5 h-3.5 text-[#0F6E56]" />
                  Website / Mạng xã hội
                </span>
                <p v-if="selectedDetail.website">
                  <a
                    :href="selectedDetail.website"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-[#0F6E56] hover:underline flex items-center gap-1 truncate"
                  >
                    <span>{{ selectedDetail.website }}</span>
                    <ExternalLink class="w-3 h-3 shrink-0" />
                  </a>
                </p>
                <p v-else class="text-[var(--text-muted)]">Chưa cập nhật</p>
              </div>
            </div>

            <!-- Các Module tính năng đã bật (Service Config) -->
            <div v-if="getActiveConfigModules(selectedDetail.serviceConfig).length > 0" class="space-y-1.5">
              <span class="text-xs font-semibold text-[var(--text-main)] flex items-center gap-1">
                <Layers class="w-3.5 h-3.5 text-[#0F6E56]" />
                Tính năng cấu hình đã kích hoạt:
              </span>
              <div class="flex flex-wrap gap-1.5">
                <div
                  v-for="mod in getActiveConfigModules(selectedDetail.serviceConfig)"
                  :key="mod.key"
                  class="px-2.5 py-1 rounded-lg text-xs bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900/50 text-[#0F6E56] dark:text-teal-300 flex items-center gap-1.5"
                >
                  <Check class="w-3 h-3 text-emerald-600 shrink-0" />
                  <span class="font-medium">{{ mod.label }}</span>
                </div>
              </div>
            </div>

            <!-- Thông tin bảng lưới: Chủ sở hữu & Liên hệ -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span class="text-[var(--text-muted)] flex items-center gap-1 mb-0.5">
                  <User class="w-3.5 h-3.5 text-[#0F6E56]" />
                  Chủ cơ sở
                </span>
                <p class="font-medium text-[var(--text-main)]">{{ selectedDetail.providerName || 'Chưa cập nhật' }}</p>
                <p v-if="selectedDetail.providerEmail" class="text-[11px] text-[var(--text-muted)] font-mono mt-0.5">
                  {{ selectedDetail.providerEmail }}
                </p>
              </div>

              <div>
                <span class="text-[var(--text-muted)] flex items-center gap-1 mb-0.5">
                  <Phone class="w-3.5 h-3.5 text-[#0F6E56]" />
                  Số điện thoại dịch vụ
                </span>
                <p class="text-[var(--text-main)] font-mono font-medium">{{ selectedDetail.phone || 'Chưa có số' }}</p>
              </div>

              <div class="sm:col-span-2">
                <span class="text-[var(--text-muted)] flex items-center gap-1 mb-0.5">
                  <MapPin class="w-3.5 h-3.5 text-[#0F6E56]" />
                  Địa chỉ kinh doanh
                </span>
                <p class="text-[var(--text-main)] font-medium">{{ selectedDetail.address || 'Chưa có địa chỉ' }}</p>
                <p v-if="selectedDetail.latitude" class="text-[11px] text-[var(--text-muted)] font-mono mt-0.5 flex items-center gap-1">
                  <span>GPS: {{ selectedDetail.latitude }}, {{ selectedDetail.longitude }}</span>
                  <a
                    :href="`https://www.google.com/maps?q=${selectedDetail.latitude},${selectedDetail.longitude}`"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-[#0F6E56] hover:underline flex items-center gap-0.5 ml-2"
                  >
                    Xem trên Google Maps <ExternalLink class="w-2.5 h-2.5" />
                  </a>
                </p>
              </div>

              <div class="sm:col-span-2">
                <span class="text-[var(--text-muted)] flex items-center gap-1 mb-0.5">
                  <FileText class="w-3.5 h-3.5 text-[#0F6E56]" />
                  Mô tả giới thiệu
                </span>
                <p class="text-[var(--text-main)] bg-[var(--bg-surface-subtle)] p-2.5 rounded-lg border border-[var(--border-subtle)] leading-relaxed">
                  {{ selectedDetail.description || 'Chưa có mô tả.' }}
                </p>
              </div>

              <!-- Lý do từ chối nếu có -->
              <div v-if="selectedDetail.rejectionReason" class="sm:col-span-2">
                <span class="text-rose-600 dark:text-rose-400 font-semibold flex items-center gap-1 mb-0.5">
                  <AlertCircle class="w-3.5 h-3.5" />
                  Lý do từ chối:
                </span>
                <p class="text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 p-2.5 rounded-lg border border-rose-200 dark:border-rose-900/50">
                  {{ selectedDetail.rejectionReason }}
                </p>
              </div>
            </div>
          </template>
        </div>

        <!-- Footer modal: Nút thao tác trực tiếp -->
        <div
          v-if="selectedDetail"
          class="flex items-center justify-between p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] sticky bottom-0"
        >
          <div class="flex items-center gap-2">
            <!-- Nút đến trang chi tiết đầy đủ -->
            <button
              type="button"
              @click="navigateToDetail(selectedDetail.id)"
              class="px-3 py-1.5 text-xs font-semibold text-[#0F6E56] hover:bg-teal-50 dark:hover:bg-teal-950/40 rounded-lg transition-colors cursor-pointer flex items-center gap-1 border border-teal-200 dark:border-teal-900/50"
            >
              <span>Xem trang đầy đủ</span>
              <ExternalLink class="w-3 h-3" />
            </button>

            <!-- Xóa cơ sở -->
            <button
              type="button"
              @click="triggerDelete(selectedDetail)"
              class="px-2.5 py-1.5 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
            >
              Xóa cơ sở
            </button>
          </div>

          <div class="flex items-center gap-2">
            <button
              v-if="selectedDetail.approvalStatus === 'pending' || selectedDetail.hasPendingRevision"
              type="button"
              @click="triggerReject(selectedDetail)"
              class="px-3.5 py-1.5 text-xs font-medium text-rose-600 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-600 hover:text-white border border-rose-200 dark:border-rose-900/50 rounded-lg transition-colors cursor-pointer"
            >
              Từ chối
            </button>

            <button
              v-if="selectedDetail.approvalStatus === 'pending' || selectedDetail.hasPendingRevision"
              type="button"
              @click="triggerApprove(selectedDetail)"
              class="px-4 py-1.5 text-xs font-semibold text-white bg-[#0F6E56] hover:bg-[#08503E] rounded-lg transition-colors cursor-pointer shadow-xs"
            >
              Phê duyệt cơ sở
            </button>

            <button
              type="button"
              @click="previewModalOpen = false"
              class="px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] rounded-lg cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- CONFIRM DUYỆT -->
    <ConfirmDialog
      :open="showApproveConfirm"
      title="Xác nhận phê duyệt dịch vụ"
      :message="targetService?.hasPendingRevision
        ? `Bạn có chắc muốn duyệt bản sửa đổi của cơ sở '${targetService?.name}'?`
        : `Bạn có chắc muốn phê duyệt cơ sở '${targetService?.name}'? Cơ sở sẽ lập tức được kích hoạt hiển thị trên bản đồ LOCA.`"
      confirm-label="Phê duyệt ngay"
      variant="success"
      icon-type="approve"
      :loading="actionLoading"
      @confirm="handleApproveConfirm"
      @cancel="showApproveConfirm = false"
    />

    <!-- MODAL TỪ CHỐI KÈM LÝ DO MẪU (PRESET QUICK BUTTONS) -->
    <ConfirmDialog
      :open="showRejectModal"
      title="Từ chối phê duyệt cơ sở"
      message="Vui lòng cung cấp lý do từ chối để đối tác biết và điều chỉnh hồ sơ:"
      confirm-label="Xác nhận từ chối"
      variant="danger"
      icon-type="reject"
      :loading="actionLoading"
      @confirm="handleRejectConfirm"
      @cancel="showRejectModal = false"
    >
      <div class="mt-3 space-y-2.5">
        <!-- Preset lý do mẫu nhanh -->
        <div>
          <label class="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">
            Gợi ý lý do nhanh (bấm để chọn):
          </label>
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="(preset, idx) in REJECTION_PRESETS"
              :key="idx"
              type="button"
              @click="applyRejectPreset(preset)"
              class="text-[11px] text-left px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] hover:border-rose-400 hover:text-rose-600 transition-colors cursor-pointer leading-tight"
            >
              {{ preset }}
            </button>
          </div>
        </div>

        <div>
          <label class="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">
            Nội dung lý do gửi cho đối tác:
          </label>
          <textarea
            v-model="rejectReason"
            rows="3"
            placeholder="Nhập chi tiết lý do từ chối hoặc chọn nhanh từ danh sách trên..."
            class="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-rose-500 resize-none transition-colors"
          />
        </div>
      </div>
    </ConfirmDialog>

    <!-- CONFIRM XÓA DỊCH VỤ -->
    <ConfirmDialog
      :open="showDeleteConfirm"
      title="Xác nhận xóa cơ sở"
      :message="`Bạn có chắc chắn muốn xóa cơ sở '${targetService?.name}'? Thao tác này sẽ ẩn cơ sở khỏi hệ thống và bản đồ.`"
      confirm-label="Xóa cơ sở"
      variant="danger"
      :loading="actionLoading"
      @confirm="handleDeleteConfirm"
      @cancel="showDeleteConfirm = false"
    />

    <!-- MODAL ĐÌNH CHỈ CƠ SỞ (KÈM LÝ DO & THỜI HẠN) -->
    <ConfirmDialog
      :open="showSuspendModal"
      title="Đình chỉ tạm thời cơ sở dịch vụ"
      message="Đình chỉ dịch vụ sẽ ẩn cơ sở khỏi kết quả tìm kiếm và bản đồ LOCA. Vui lòng cung cấp lý do và thời hạn áp dụng:"
      confirm-label="Xác nhận đình chỉ"
      variant="danger"
      icon-type="reject"
      :loading="actionLoading"
      @confirm="handleSuspendConfirm"
      @cancel="showSuspendModal = false"
    >
      <div class="mt-3 space-y-2.5">
        <!-- Preset lý do mẫu nhanh -->
        <div>
          <label class="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">
            Gợi ý lý do đình chỉ (bấm để chọn nhanh):
          </label>
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="(preset, idx) in SUSPENSION_PRESETS"
              :key="idx"
              type="button"
              @click="applySuspendPreset(preset)"
              class="text-[11px] text-left px-2.5 py-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] hover:border-amber-400 hover:text-amber-600 transition-colors cursor-pointer leading-tight"
            >
              {{ preset }}
            </button>
          </div>
        </div>

        <div>
          <label class="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">
            Nội dung lý do đình chỉ (*):
          </label>
          <textarea
            v-model="suspendReason"
            rows="3"
            placeholder="Nhập chi tiết lý do đình chỉ cơ sở..."
            class="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-amber-500 resize-none transition-colors"
          />
        </div>

        <div>
          <label class="text-[11px] font-semibold text-[var(--text-muted)] block mb-1">
            Thời hạn đình chỉ:
          </label>
          <select
            v-model="suspendDays"
            class="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] focus:outline-none focus:border-amber-500 transition-colors cursor-pointer"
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

    <!-- CONFIRM HỦY ĐÌNH CHỈ CƠ SỞ -->
    <ConfirmDialog
      :open="showUnsuspendConfirm"
      title="Khôi phục hoạt động cho cơ sở"
      :message="`Bạn có chắc chắn muốn hủy đình chỉ và khôi phục hoạt động cho cơ sở '${targetService?.name}'? Sau khi khôi phục, cơ sở có thể tiếp tục mở cửa và hiển thị bình thường trên LOCA.`"
      confirm-label="Khôi phục hoạt động"
      variant="success"
      icon-type="approve"
      :loading="actionLoading"
      @confirm="handleUnsuspendConfirm"
      @cancel="showUnsuspendConfirm = false"
    />
  </div>
</template>

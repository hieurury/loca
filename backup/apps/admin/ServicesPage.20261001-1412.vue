<script setup lang="ts">
/**
 * ServicesPage.vue — Quản trị dịch vụ chuyên nghiệp
 * Chuẩn Design System LOCA: Bộ màu Teal 600 / Coral 400, Dark Slate, Flat Borders
 * Tích hợp đầy đủ CRUD: Xem chi tiết (Modal + Page), Phê duyệt, Từ chối kèm lý do,
 * Tạm dừng / Kích hoạt lại vận hành, Xóa mềm dịch vụ.
 */
import { ref, watch } from 'vue'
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

const route = useRoute()
const router = useRouter()

// Filter states
const searchQuery = ref('')
const approvalFilter = ref<ApprovalStatus | ''>('')
const operatingFilter = ref<OperatingStatus | ''>('')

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
  }, 4000)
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
const rejectReason = ref('')
const showDeleteConfirm = ref(false)

const quickTabs = [
  { id: '', label: 'Tất cả' },
  { id: 'pending', label: 'Chờ duyệt' },
  { id: 'approved', label: 'Đã duyệt' },
  { id: 'rejected', label: 'Bị từ chối' },
]

function selectQuickTab(tabId: string) {
  approvalFilter.value = tabId as ApprovalStatus | ''
  page.value = 1
  fetchServices()
}

watch(
  () => route.query.status,
  (status) => {
    if (status && ['pending', 'approved', 'rejected'].includes(status as string)) {
      approvalFilter.value = status as ApprovalStatus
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
  { key: 'service', label: 'Cơ sở dịch vụ', width: '28%' },
  { key: 'providerName', label: 'Chủ cơ sở', width: '15%' },
  { key: 'categoryName', label: 'Danh mục', width: '13%' },
  { key: 'approvalStatus', label: 'Phê duyệt', width: '12%', align: 'center' },
  { key: 'operatingStatus', label: 'Vận hành', width: '12%', align: 'center' },
  { key: 'createdAt', label: 'Ngày gửi', width: '10%', align: 'center' },
  { key: 'actions', label: 'Thao tác', width: '10%', align: 'center' },
]

// ─── CRUD ACTIONS ────────────────────────────────────────────────────────────

// 1. Xem chi tiết (Modal xem nhanh)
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

// 2. Phê duyệt (Approve)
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
    showToast('success', `Đã phê duyệt cơ sở '${sName}' thành công. Trạng thái đã chuyển sang Hoạt động!`)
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

// 3. Từ chối (Reject)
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
    showToast('success', `Đã từ chối dịch vụ '${sName}'. Lý do đã được thông báo tới đối tác.`)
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

// 4. Toggle trạng thái vận hành (Hoạt động / Tạm ngưng) cho dịch vụ ĐÃ DUYỆT
async function handleToggleOperatingStatus(row: ServiceItem | any) {
  if (row.approvalStatus !== 'approved') return
  const nextStatus: OperatingStatus = row.operatingStatus === 'available' ? 'inactive' : 'available'
  const actionText = nextStatus === 'available' ? 'kích hoạt hoạt động' : 'tạm ngưng'
  try {
    await adminService.updateOperatingStatus(row.id, nextStatus)
    showToast('success', `Đã chuyển cơ sở '${row.name}' sang ${actionText}`)
    await fetchServices()
  } catch (err: any) {
    showToast('error', `Lỗi cập nhật trạng thái: ${err.message}`)
  }
}

// 5. Xóa dịch vụ (Delete)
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
    showToast('success', `Đã xóa cơ sở '${sName}' khỏi hệ thống.`)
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
          <span class="text-xs px-2 py-0.5 rounded-full font-semibold bg-teal-50 dark:bg-teal-950/40 text-[#0F6E56] dark:text-teal-400 border border-teal-200 dark:border-teal-900/50">
            Hệ thống LOCA
          </span>
        </h1>
        <p class="text-xs text-[var(--text-muted)] mt-0.5">
          Kiểm duyệt hồ sơ đăng ký, quản lý trạng thái vận hành và thông tin cơ sở trên bản đồ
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

        <div class="flex items-center gap-2 w-full sm:w-auto">
          <select
            v-model="operatingFilter"
            class="w-full sm:w-44 py-2 px-2.5 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] focus:outline-none focus:border-[#0F6E56] transition-colors cursor-pointer"
            @change="fetchServices"
          >
            <option value="">Tất cả trạng thái vận hành</option>
            <option value="available">Đang hoạt động</option>
            <option value="busy">Bận</option>
            <option value="inactive">Tạm ngưng / Chưa kích hoạt</option>
            <option value="offline">Ngoại tuyến</option>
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
      <!-- Cột Cơ sở dịch vụ (Avatar thumbnail + Tên + Địa chỉ + Phone) -->
      <template #cell-service="{ row }">
        <div class="flex items-center gap-3 py-1">
          <!-- Thumbnail -->
          <div class="w-10 h-10 rounded-xl overflow-hidden bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] shrink-0 flex items-center justify-center">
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
            <div class="flex items-center gap-2">
              <button
                type="button"
                @click="openDetailModal(row)"
                class="font-semibold text-xs sm:text-sm text-[var(--text-main)] hover:text-[#0F6E56] transition-colors truncate text-left cursor-pointer"
              >
                {{ row.name }}
              </button>
              <span
                v-if="row.hasPendingRevision"
                class="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900/50 shrink-0"
              >
                Bản sửa đổi
              </span>
            </div>

            <p class="text-[11px] text-[var(--text-muted)] truncate flex items-center gap-1 mt-0.5">
              <MapPin class="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
              <span class="truncate">{{ row.address || 'Chưa cập nhật địa chỉ' }}</span>
            </p>

            <p v-if="row.phone" class="text-[10px] text-[var(--text-muted)] font-mono flex items-center gap-1 mt-0.5">
              <Phone class="w-2.5 h-2.5 shrink-0 text-[var(--text-muted)]" />
              <span>{{ row.phone }}</span>
            </p>
          </div>
        </div>
      </template>

      <!-- Cột Chủ sở hữu -->
      <template #cell-providerName="{ value }">
        <div class="flex items-center gap-1.5 py-1">
          <User class="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
          <span class="text-xs font-medium text-[var(--text-main)] truncate">
            {{ value || 'Chưa liên kết' }}
          </span>
        </div>
      </template>

      <!-- Cột Danh mục -->
      <template #cell-categoryName="{ value }">
        <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-[var(--bg-surface-subtle)] text-[var(--text-muted)] border border-[var(--border-subtle)]">
          <Tag class="w-3 h-3 text-[#0F6E56]" />
          <span>{{ value || 'Chưa phân loại' }}</span>
        </span>
      </template>

      <!-- Cột Phê duyệt -->
      <template #cell-approvalStatus="{ value, row }">
        <div class="flex flex-col items-center gap-1">
          <StatusBadge :status="value" />
          <span
            v-if="value === 'rejected' && row.rejectionReason"
            class="text-[10px] text-rose-600 dark:text-rose-400 truncate max-w-[140px]"
            :title="row.rejectionReason"
          >
            Lý do: {{ row.rejectionReason }}
          </span>
        </div>
      </template>

      <!-- Cột Vận hành (Giải quyết triệt để hiểu nhầm khi chưa duyệt) -->
      <template #cell-operatingStatus="{ row }">
        <div class="flex flex-col items-center gap-1">
          <!-- Khi chưa duyệt hoặc bị từ chối: BẮT BUỘC hiển thị 'Chưa kích hoạt' -->
          <template v-if="row.approvalStatus !== 'approved'">
            <StatusBadge status="unactivated" />
            <span class="text-[10px] text-[var(--text-muted)]">Cần duyệt trước</span>
          </template>

          <!-- Khi đã duyệt: Hiển thị trạng thái hoạt động thực tế + Toggle -->
          <template v-else>
            <div class="flex items-center gap-1.5">
              <StatusBadge :status="row.operatingStatus" />
              <button
                type="button"
                @click="handleToggleOperatingStatus(row)"
                :title="row.operatingStatus === 'available' ? 'Bấm để Tạm ngưng' : 'Bấm để Kích hoạt'"
                class="p-1 rounded hover:bg-[var(--bg-surface-subtle)] text-[var(--text-muted)] hover:text-[#0F6E56] transition-colors cursor-pointer"
              >
                <Power class="w-3.5 h-3.5" :class="row.operatingStatus === 'available' ? 'text-emerald-500' : 'text-slate-400'" />
              </button>
            </div>
          </template>
        </div>
      </template>

      <!-- Cột Ngày đăng ký -->
      <template #cell-createdAt="{ value }">
        <span class="text-xs text-[var(--text-muted)] font-mono">
          {{ value ? new Date(value).toLocaleDateString('vi-VN') : '—' }}
        </span>
      </template>

      <!-- Cột Thao tác (Actions) -->
      <template #cell-actions="{ row }">
        <div class="flex items-center justify-center gap-1" @click.stop>
          <!-- Nút Xem chi tiết -->
          <button
            type="button"
            @click="openDetailModal(row)"
            class="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[#0F6E56] hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors cursor-pointer"
            title="Xem chi tiết cơ sở"
          >
            <Eye class="w-4 h-4" />
          </button>

          <!-- Nút Phê duyệt (chỉ hiện khi pending hoặc có revision) -->
          <button
            v-if="row.approvalStatus === 'pending' || row.hasPendingRevision"
            type="button"
            @click="triggerApprove(row)"
            class="p-1.5 rounded-lg text-emerald-600 hover:text-white hover:bg-emerald-600 transition-colors cursor-pointer"
            title="Phê duyệt cơ sở"
          >
            <CheckCircle2 class="w-4 h-4" />
          </button>

          <!-- Nút Từ chối (chỉ hiện khi pending hoặc có revision) -->
          <button
            v-if="row.approvalStatus === 'pending' || row.hasPendingRevision"
            type="button"
            @click="triggerReject(row)"
            class="p-1.5 rounded-lg text-rose-500 hover:text-white hover:bg-rose-600 transition-colors cursor-pointer"
            title="Từ chối cơ sở"
          >
            <XCircle class="w-4 h-4" />
          </button>

          <!-- Nút Xóa cơ sở -->
          <button
            type="button"
            @click="triggerDelete(row)"
            class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
            title="Xóa cơ sở"
          >
            <Trash2 class="w-4 h-4" />
          </button>
        </div>
      </template>
    </DataTable>

    <!-- ════════════════════════════════════════════════════════════════ -->
    <!-- MODAL XEM NHANH CHI TIẾT DỊCH VỤ -->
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
            <h2 class="text-sm font-bold text-[var(--text-main)]">Hồ sơ chi tiết cơ sở dịch vụ</h2>
          </div>
          <button
            @click="previewModalOpen = false"
            class="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <!-- Body modal -->
        <div class="p-5 space-y-5 flex-1">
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

            <!-- Thông tin bảng lưới -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div>
                <span class="text-[var(--text-muted)] flex items-center gap-1 mb-0.5">
                  <User class="w-3.5 h-3.5 text-[#0F6E56]" />
                  Chủ sở hữu
                </span>
                <p class="font-medium text-[var(--text-main)]">{{ selectedDetail.providerName || 'Chưa cập nhật' }}</p>
              </div>

              <div>
                <span class="text-[var(--text-muted)] flex items-center gap-1 mb-0.5">
                  <Tag class="w-3.5 h-3.5 text-[#0F6E56]" />
                  Danh mục
                </span>
                <p class="font-medium text-[var(--text-main)]">{{ selectedDetail.categoryName || 'Chưa phân loại' }}</p>
              </div>

              <div class="sm:col-span-2">
                <span class="text-[var(--text-muted)] flex items-center gap-1 mb-0.5">
                  <MapPin class="w-3.5 h-3.5 text-[#0F6E56]" />
                  Địa chỉ kinh doanh
                </span>
                <p class="text-[var(--text-main)] font-medium">{{ selectedDetail.address || 'Chưa có địa chỉ' }}</p>
              </div>

              <div>
                <span class="text-[var(--text-muted)] flex items-center gap-1 mb-0.5">
                  <Phone class="w-3.5 h-3.5 text-[#0F6E56]" />
                  Số điện thoại liên hệ
                </span>
                <p class="text-[var(--text-main)] font-mono font-medium">{{ selectedDetail.phone || 'Chưa có số' }}</p>
              </div>

              <div>
                <span class="text-[var(--text-muted)] flex items-center gap-1 mb-0.5">
                  <MapPin class="w-3.5 h-3.5 text-[#0F6E56]" />
                  Tọa độ GPS
                </span>
                <p class="text-[var(--text-main)] font-mono text-[11px]">
                  {{ selectedDetail.latitude ? `${selectedDetail.latitude}, ${selectedDetail.longitude}` : 'Chưa định vị' }}
                </p>
              </div>

              <div class="sm:col-span-2">
                <span class="text-[var(--text-muted)] flex items-center gap-1 mb-0.5">
                  <FileText class="w-3.5 h-3.5 text-[#0F6E56]" />
                  Mô tả hoạt động
                </span>
                <p class="text-[var(--text-main)] bg-[var(--bg-surface-subtle)] p-2.5 rounded-lg border border-[var(--border-subtle)] leading-relaxed">
                  {{ selectedDetail.description || 'Chưa có mô tả.' }}
                </p>
              </div>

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
          <button
            type="button"
            @click="triggerDelete(selectedDetail)"
            class="px-3 py-1.5 text-xs text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
          >
            Xóa cơ sở
          </button>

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
              class="px-4 py-1.5 text-xs font-semibold text-white bg-[#0F6E56] hover:bg-[#08503E] rounded-lg transition-colors cursor-pointer"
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
      title="Xác nhận phê duyệt"
      :message="targetService?.hasPendingRevision
        ? `Bạn có chắc muốn duyệt bản sửa đổi của cơ sở '${targetService?.name}'?`
        : `Bạn có chắc muốn phê duyệt cơ sở '${targetService?.name}'? Cơ sở sẽ lập tức được kích hoạt hiển thị trên bản đồ.`"
      confirm-label="Phê duyệt ngay"
      variant="success"
      icon-type="approve"
      :loading="actionLoading"
      @confirm="handleApproveConfirm"
      @cancel="showApproveConfirm = false"
    />

    <!-- MODAL TỪ CHỐI KÈM LÝ DO -->
    <ConfirmDialog
      :open="showRejectModal"
      title="Từ chối phê duyệt"
      message="Vui lòng cung cấp lý do từ chối để gửi thông báo rõ ràng cho nhà cung cấp:"
      confirm-label="Xác nhận từ chối"
      variant="danger"
      icon-type="reject"
      :loading="actionLoading"
      @confirm="handleRejectConfirm"
      @cancel="showRejectModal = false"
    >
      <div class="mt-2.5">
        <textarea
          v-model="rejectReason"
          rows="3"
          placeholder="VD: Hình ảnh đại diện chưa rõ biển hiệu, địa chỉ không khớp với giấy phép đăng ký..."
          class="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] placeholder-[var(--text-muted)] focus:outline-none focus:border-rose-500 resize-none transition-colors"
        />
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
  </div>
</template>

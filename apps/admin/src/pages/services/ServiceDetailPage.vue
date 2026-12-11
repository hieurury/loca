<script setup lang="ts">
import ConnectionFacts from '@/ui/components/ConnectionFacts.vue'
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, ArrowUpRight, CheckCircle2, AlertTriangle, MapPin, User, Trash2, Power, History, ChevronDown, ChevronUp, Layers } from 'lucide-vue-next'
import { adminService, type ServiceDetail, type ServiceProfileItem } from '@/services/admin.service'
import StatusBadge from '@/ui/components/StatusBadge.vue'
import ServiceArtwork from '@/ui/components/ServiceArtwork.vue'
import defaultServiceAvatar from '@/assets/default-service-avatar.png'
import defaultServiceCover from '@/assets/default-service-cover.png'
import ConfirmDialog from '@/ui/components/ConfirmDialog.vue'
import { CONFIG_MODULE_MAP } from '@/constants/service-catalog'
import { serviceReviewState } from '../../utils/service-review'

const route = useRoute()
const router = useRouter()

const service = ref<ServiceDetail | null>(null)
const profiles = ref<ServiceProfileItem[]>([])
const expandedProfileId = ref<string | null>(null)
const targetProfileForAction = ref<ServiceProfileItem | null>(null)
const loading = ref(true)
const actionLoading = ref(false)
const error = ref<string | null>(null)
const profilesError = ref(false)
let loadEpoch = 0
const isApproved = computed(() => service.value?.approvalStatus.toUpperCase() === 'APPROVED')
const isSuspended = computed(() => service.value?.approvalStatus.toUpperCase() === 'SUSPENDED')
const acceptsOperation = computed(() => service.value?.isActive ??
  (['AVAILABLE', 'BUSY', 'PAUSED'].includes(service.value?.operatingStatus?.toUpperCase() ?? '')))
const operatingLabel = computed(() => ({
  AVAILABLE: 'Có thể tiếp nhận', BUSY: 'Đang bận', PAUSED: 'Tạm dừng', OFFLINE: 'Ngoại tuyến',
}[service.value?.operatingStatus?.toUpperCase() ?? ''] ?? 'Chưa có dữ liệu'))
const dateTime = (value?: string) => value ? new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—'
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

const actionError = ref<string | null>(null)

function showToast(msg: string) {
  actionError.value = null
  successToast.value = msg
  setTimeout(() => {
    successToast.value = null
  }, 3500)
}

function showActionError(msg: string) {
  actionError.value = msg
}

function formatProfileLocation(baseLocation: unknown): string {
  if (!baseLocation) return 'Di động (không cố định tọa độ)'
  if (typeof baseLocation === 'string') {
    const match = baseLocation.match(/POINT\s*\(\s*([-+]?\d+(?:\.\d+)?)\s+([-+]?\d+(?:\.\d+)?)\s*\)/i)
    if (match) {
      return `Cố định (${Number(match[2]).toFixed(5)}, ${Number(match[1]).toFixed(5)})`
    }
    return baseLocation
  }
  return 'Cố định'
}

function toggleExpandProfile(id: string) {
  expandedProfileId.value = expandedProfileId.value === id ? null : id
}

function promptApproveProfile(profile: ServiceProfileItem) {
  targetProfileForAction.value = profile
  showApproveConfirm.value = true
}

function promptRejectProfile(profile: ServiceProfileItem) {
  rejectReason.value = ''
  targetProfileForAction.value = profile
  showRejectConfirm.value = true
}

function openRejectModal() {
  rejectReason.value = ''
  targetProfileForAction.value = null
  showRejectConfirm.value = true
}

function closeRejectModal() {
  showRejectConfirm.value = false
  targetProfileForAction.value = null
  rejectReason.value = ''
}

function openSuspendModal() {
  suspendReason.value = ''
  showSuspendModal.value = true
}

function closeSuspendModal() {
  showSuspendModal.value = false
  suspendReason.value = ''
}

async function loadData() {
  const epoch = ++loadEpoch
  const id = String(route.params.id)
  loading.value = true
  error.value = null
  profilesError.value = false
  const [result, history] = await Promise.allSettled([adminService.getService(id), adminService.getServiceProfiles(id)])
  if (epoch !== loadEpoch) return
  if (result.status === 'fulfilled') {
    service.value = result.value
    profiles.value = history.status === 'fulfilled' ? history.value : []
    profilesError.value = history.status === 'rejected'
    expandedProfileId.value = profiles.value.find(profile => profile.status?.toUpperCase() === 'PENDING')?.id ?? result.value.pendingProfile?.id ?? null
  } else {
    service.value = null
    error.value = result.reason instanceof Error ? result.reason.message : 'Không thể tải thông tin dịch vụ.'
  }
  loading.value = false
}
watch(() => route.params.id, loadData, { immediate: true })

const publishedProfile = computed(() =>
  profiles.value.find((p) => p.id === service.value?.publishedProfileId),
)
const reviewState = computed(() => serviceReviewState(service.value, profiles.value, profilesError.value))
const pendingProfile = computed(() => reviewState.value.pendingProfile)
const isRevisionContext = computed(() => reviewState.value.isRevision)
const approveLabel = computed(() => (isRevisionContext.value ? 'Duyệt bản sửa đổi' : 'Phê duyệt dịch vụ'))

const profileRows = computed(() => {
  const current = profiles.value.filter(profile => profile.id)
  const pending = pendingProfile.value
  return pending?.id && !current.some(profile => profile.id === pending.id) ? [pending, ...current] : current
})
const canReview = computed(() => reviewState.value.canReview)
const activeConfigModules = computed(() => (service.value?.modules ?? []).map(code => ({
  code,
  label: CONFIG_MODULE_MAP[code]?.label ?? code,
  enabled: service.value?.enabledModules?.includes(code) ?? false,
})))
const facts = computed(() => publishedProfile.value?.connectionDetails ?? service.value?.connectionDetails)
const mapUrl = computed(() => {
  if (!Number.isFinite(service.value?.latitude) || !Number.isFinite(service.value?.longitude)) return null
  return `https://www.google.com/maps/search/?api=1&query=${service.value?.latitude},${service.value?.longitude}`
})

async function handleApprove() {
  if (!service.value) return
  actionLoading.value = true
  try {
    const target = targetProfileForAction.value ?? pendingProfile.value
    if (target && Number.isInteger(target.versionNo)) {
      await adminService.approveProfile(service.value.id, target.id)
    } else {
      await adminService.approveService(service.value.id)
    }
    showToast('Đã phê duyệt hồ sơ dịch vụ thành công! Phiên bản mới đã kích hoạt.')
    await loadData()
  } catch (err: any) {
    showActionError(`Lỗi phê duyệt: ${err.message}`)
  } finally {
    actionLoading.value = false
    showApproveConfirm.value = false
    targetProfileForAction.value = null
  }
}

async function handleReject() {
  if (!service.value || !rejectReason.value.trim()) return
  actionLoading.value = true
  try {
    const target = targetProfileForAction.value ?? pendingProfile.value
    if (target && Number.isInteger(target.versionNo)) {
      await adminService.rejectProfile(service.value.id, target.id, rejectReason.value.trim())
    } else {
      await adminService.rejectService(service.value.id, rejectReason.value.trim())
    }
    showToast('Đã từ chối hồ sơ dịch vụ! Lý do đã được cập nhật.')
    closeRejectModal()
    await loadData()
  } catch (err: any) {
    showActionError(`Lỗi từ chối: ${err.message}`)
  } finally {
    actionLoading.value = false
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
    showActionError(`Lỗi xóa dịch vụ: ${err.message}`)
    actionLoading.value = false
  }
}

async function handleToggleStatus() {
  if (!service.value || (service.value.approvalStatus !== 'approved' && service.value.approvalStatus !== 'APPROVED')) return
  actionLoading.value = true
  const nextStatus = acceptsOperation.value ? 'OFFLINE' : 'AVAILABLE'
  try {
    await adminService.updateOperatingStatus(service.value.id, nextStatus as any)
    showToast(`Đã chuyển trạng thái vận hành sang: ${nextStatus === 'AVAILABLE' ? 'Cho phép hoạt động' : 'Đã tắt hoạt động'}`)
    await loadData()
  } catch (err: any) {
    showActionError(`Lỗi cập nhật trạng thái: ${err.message}`)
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
    closeSuspendModal()
    await loadData()
  } catch (err: any) {
    showActionError(`Lỗi đình chỉ dịch vụ: ${err.message}`)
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
    showActionError(`Lỗi hủy đình chỉ: ${err.message}`)
  } finally {
    actionLoading.value = false
  }
}
</script>

<template>
  <div class="admin-page service-detail">
    <RouterLink class="service-back" to="/services"><ArrowLeft :size="16" /> Danh sách dịch vụ</RouterLink>
    <p v-if="successToast" class="admin-notice service-success" role="status">{{ successToast }}</p>
    <p v-if="actionError" class="admin-notice admin-error" role="alert">{{ actionError }}</p>
    <p v-if="loading" class="admin-empty" role="status">Đang tải hồ sơ dịch vụ…</p>
    <div v-else-if="error" class="admin-notice admin-error" role="alert">{{ error }} <button class="admin-button" @click="loadData">Thử lại</button></div>
    <template v-else-if="service">
      <header class="service-hero">
        <ServiceArtwork :src="service.coverImageUrl" :fallback-src="defaultServiceCover" cover />
        <div class="service-hero-main">
          <ServiceArtwork :src="service.avatarUrl" :fallback-src="defaultServiceAvatar" />
          <div><h1>{{ service.name }}</h1><p>{{ [service.categoryName, service.serviceTypeName, service.locationType?.toLowerCase() === 'mobile' ? 'Di động' : service.locationType ? 'Cố định' : ''].filter(Boolean).join(' · ') }}</p></div>
        </div>
      </header>

      <div class="detail-layout">
        <div class="detail-content">
          <div v-if="isSuspended ? service.suspensionReason : service.rejectionReason" class="detail-card detail-attention">
            <h2>{{ isSuspended ? 'Lý do đình chỉ' : 'Lý do từ chối' }}</h2>
            <p>{{ isSuspended ? service.suspensionReason : service.rejectionReason }}</p>
          </div>
          <section v-if="canReview || profileRows.length || profilesError" class="detail-card" :class="canReview ? 'detail-attention' : 'detail-history'">
            <div class="detail-heading">
              <h2><History :size="18" /> {{ canReview ? 'Hồ sơ cần xét duyệt' : 'Phiên bản hồ sơ' }}</h2>
              <StatusBadge v-if="publishedProfile" status="approved" :label="'Bản công khai v' + publishedProfile.versionNo" />
            </div>
            <p v-if="profilesError" class="detail-muted" role="status">Chưa tải được lịch sử phiên bản. <button class="admin-button" @click="loadData">Thử lại</button></p>
            <div v-for="profile in profileRows" :key="profile.id" class="version">
              <button type="button" class="version-toggle" :aria-expanded="expandedProfileId === profile.id" @click="toggleExpandProfile(profile.id)">
                <strong>{{ Number.isInteger(profile.versionNo) ? 'v' + profile.versionNo + ' · ' : '' }}{{ profile.name }}</strong>
                <StatusBadge :status="profile.status" />
                <component :is="expandedProfileId === profile.id ? ChevronUp : ChevronDown" :size="16" />
              </button>
              <div v-if="expandedProfileId === profile.id" class="version-body">
                <p class="detail-muted">Gửi lúc {{ dateTime(profile.createdAt) }}</p>
                <div v-if="profile.status?.toUpperCase() === 'PENDING' && publishedProfile && profile.id !== publishedProfile.id" class="detail-pair">
                  <div v-for="item in [{ label: 'Đang công khai', data: publishedProfile }, { label: 'Đề xuất', data: profile }]" :key="item.label" class="detail-block">
                    <h3>{{ item.label }}</h3>
                    <ServiceArtwork :src="item.data.backgroundUrl" :fallback-src="defaultServiceCover" cover />
                    <div class="profile-name"><ServiceArtwork :src="item.data.avatarUrl" :fallback-src="defaultServiceAvatar" /><strong>{{ item.data.name }}</strong></div>
                    <p>{{ item.data.address || 'Chưa có địa chỉ' }}</p>
                    <p class="detail-muted">Vị trí gốc: {{ formatProfileLocation(item.data.baseLocation) }}</p>
                    <p v-if="item.data.phone">{{ item.data.phone }}</p>
                    <p v-if="item.data.website">Website: {{ item.data.website }}</p>
                    <p v-if="item.data.description">{{ item.data.description }}</p>
                    <p v-if="item.data.connectionDetails?.rideCapacity">{{service?.categorySlug==='sua-chua-cuu-ho'?'Khả năng hỗ trợ':'Sức chứa đặt xe'}} · {{ item.data.connectionDetails.rideCapacity }} {{service?.categorySlug==='sua-chua-cuu-ho'?'yêu cầu hỗ trợ':'chuyến'}} đồng thời</p>
                    <ConnectionFacts :details="item.data.connectionDetails" />
                  </div>
                </div>
                <template v-else>
                  <ServiceArtwork :src="profile.backgroundUrl" :fallback-src="defaultServiceCover" cover />
                  <div class="profile-name"><ServiceArtwork :src="profile.avatarUrl" :fallback-src="defaultServiceAvatar" /><span>{{ profile.address || 'Chưa có địa chỉ' }}</span></div>
                  <p class="detail-muted">Vị trí gốc: {{ formatProfileLocation(profile.baseLocation) }}</p>
                  <p v-if="profile.phone">{{ profile.phone }}</p>
                  <p v-if="profile.website">Website: {{ profile.website }}</p>
                  <p v-if="profile.description">{{ profile.description }}</p>
                  <p v-if="profile.connectionDetails?.rideCapacity">{{service?.categorySlug==='sua-chua-cuu-ho'?'Khả năng hỗ trợ':'Sức chứa đặt xe'}} · {{ profile.connectionDetails.rideCapacity }} {{service?.categorySlug==='sua-chua-cuu-ho'?'yêu cầu hỗ trợ':'chuyến'}} đồng thời</p>
                  <ConnectionFacts :details="profile.connectionDetails" />
                </template>
                <p v-if="profile.rejectionReason" class="admin-error">{{ profile.rejectionReason }}</p>
                <div v-if="profile.status?.toUpperCase() === 'PENDING'" class="detail-actions">
                  <button type="button" class="admin-button detail-primary" @click="promptApproveProfile(profile)">Duyệt phiên bản</button>
                  <button type="button" class="admin-button danger" @click="promptRejectProfile(profile)">Từ chối</button>
                </div>
              </div>
            </div>
          </section>

          <section v-if="facts && Object.keys(facts).length" class="detail-card">
            <h2>Hồ sơ phục vụ</h2>
            <p v-if="facts.rideCapacity">Sức chứa đã duyệt · <strong>{{ facts.rideCapacity }} {{service?.categorySlug==='sua-chua-cuu-ho'?'yêu cầu hỗ trợ':'chuyến'}} đồng thời</strong></p>
            <ConnectionFacts :details="facts" grouped />
          </section>
          <div class="detail-pair">
            <section class="detail-card">
              <h2><MapPin :size="18" /> Vị trí</h2>
              <p>{{ service.address || 'Chưa có địa chỉ' }}</p>
              <p v-if="service.locationUpdatedAt" class="detail-muted">Báo vị trí lúc {{ dateTime(service.locationUpdatedAt) }}</p>
              <a v-if="mapUrl" :href="mapUrl" target="_blank" rel="noopener noreferrer" class="admin-button">Mở vị trí <ArrowUpRight :size="15" /></a>
              <p v-else class="detail-muted">Chưa có tọa độ.</p>
            </section>
            <section class="detail-card">
              <h2><User :size="18" /> Chủ sở hữu và liên hệ</h2>
              <RouterLink v-if="service.providerId" :to="'/users/' + service.providerId">{{ service.providerName || 'Xem tài khoản' }} ↗</RouterLink>
              <p v-else>{{ service.providerName || 'Chưa có thông tin chủ sở hữu' }}</p>
              <p v-if="service.providerEmail">{{ service.providerEmail }}</p>
              <p v-if="service.phone">Điện thoại dịch vụ · {{ service.phone }}</p>
              <p v-if="service.providerPhone && service.providerPhone !== service.phone">Điện thoại chủ sở hữu · {{ service.providerPhone }}</p>
              <p v-if="service.website">{{ service.website }}</p>
            </section>
          </div>
          <section v-if="service.description" class="detail-card"><h2>Giới thiệu</h2><p>{{ service.description }}</p></section>
          <section v-if="service.moderationEvents?.length" class="detail-card">
            <h2>Lịch sử kiểm duyệt</h2>
            <div v-for="event in service.moderationEvents" :key="event.id" class="detail-block">
              <strong>{{ ({ SUSPENDED: 'Đình chỉ', UNSUSPENDED: 'Gỡ đình chỉ', APPROVE: 'Phê duyệt', REJECT: 'Từ chối' })[event.action.toUpperCase()] || event.action }}</strong>
              <p class="detail-muted">{{ dateTime(event.createdAt) }}</p><p v-if="event.reason">{{ event.reason }}</p>
            </div>
          </section>
        </div>

        <aside class="detail-content" aria-label="Vận hành và kiểm duyệt">
          <section class="detail-card">
            <h2>Vận hành và kiểm duyệt</h2>
            <dl class="detail-state">
              <div><dt>Kiểm duyệt</dt><dd><StatusBadge :status="service.approvalStatus" size="md" /></dd></div>
              <div><dt>Chế độ tiếp nhận</dt><dd><StatusBadge :status="service.operatingStatus || 'offline'" :label="operatingLabel" size="md" /></dd></div>
              <div v-if="service.online !== undefined"><dt>Hiện diện</dt><dd><StatusBadge :status="service.online ? 'active' : 'offline'" :label="service.online ? 'Trực tuyến' : 'Ngoại tuyến'" /></dd></div>
            </dl>
            <p v-if="isSuspended && service.suspendedUntil" class="detail-muted">Đình chỉ đến {{ dateTime(service.suspendedUntil) }}</p>
            <div v-if="canReview && !pendingProfile" class="detail-actions">
              <button type="button" class="admin-button detail-primary" @click="showApproveConfirm = true">{{ approveLabel }}</button>
              <button type="button" class="admin-button danger" @click="openRejectModal">Từ chối hồ sơ</button>
            </div>
            <button v-if="isApproved" type="button" class="admin-button" @click="showToggleStatusConfirm = true"><Power :size="16" />{{ acceptsOperation ? 'Tắt hoạt động' : 'Cho phép hoạt động' }}</button>
            <button v-if="isApproved && !canReview" type="button" class="admin-button detail-warning" @click="openSuspendModal"><AlertTriangle :size="16" /> Đình chỉ dịch vụ</button>
            <button v-if="isSuspended" type="button" class="admin-button detail-primary" @click="showUnsuspendConfirm = true">Gỡ đình chỉ</button>
          </section>
          <section class="detail-card">
            <h2><Layers :size="18" /> Module dịch vụ</h2>
            <div v-for="module in activeConfigModules" :key="module.code" class="detail-module"><strong>{{ module.label }}</strong><StatusBadge :status="module.enabled ? 'active' : 'inactive'" :label="module.enabled ? 'Đã bật' : 'Chưa bật'" /></div>
            <p v-if="!activeConfigModules.length" class="detail-muted">{{ service.modules ? 'Loại hình chưa được cấp module.' : 'Chưa có dữ liệu module.' }}</p>
          </section>
          <section class="detail-card">
            <h2>Thông tin hệ thống</h2>
            <p class="detail-muted">Tạo lúc {{ dateTime(service.createdAt) }}</p>
            <p class="detail-muted">Cập nhật {{ dateTime(service.updatedAt) }}</p>
            <p class="detail-id">{{ service.id }}</p>
            <button type="button" class="admin-button danger" @click="showDeleteConfirm = true"><Trash2 :size="15" /> Xóa dịch vụ</button>
          </section>
        </aside>
      </div>
    </template>

    <!-- CONFIRM DUYỆT HỒ SƠ -->
    <ConfirmDialog
      :open="showApproveConfirm"
      :title="`Xác nhận ${approveLabel}`"
      :message="isRevisionContext
        ? `Bạn có chắc chắn muốn duyệt bản sửa đổi của dịch vụ '${service?.name}'? Thông tin mới sẽ cập nhật ngay lập tức.`
        : `Bạn có chắc muốn phê duyệt cơ sở '${service?.name}'? Hồ sơ được phê duyệt để dịch vụ có thể hoạt động.`"
      :confirm-label="approveLabel"
      variant="success"
      icon-type="approve"
      :loading="actionLoading"
      @confirm="handleApprove"
      @cancel="showApproveConfirm = false; targetProfileForAction = null"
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
      :confirm-disabled="!rejectReason.trim()"
      @confirm="handleReject"
      @cancel="closeRejectModal"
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
      :title="acceptsOperation ? 'Tắt hoạt động dịch vụ' : 'Cho phép dịch vụ hoạt động'"
      :message="acceptsOperation ? 'Dịch vụ sẽ chuyển sang ngoại tuyến.' : 'Chủ dịch vụ có thể tiếp tục bật trực tuyến để nhận yêu cầu.'"
      :confirm-label="acceptsOperation ? 'Tắt hoạt động' : 'Cho phép hoạt động'"
      :variant="acceptsOperation ? 'danger' : 'success'"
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
      :confirm-disabled="!suspendReason.trim()"
      @confirm="handleSuspend"
      @cancel="closeSuspendModal"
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

<style scoped>
.service-detail { display: grid; gap: 14px; padding-bottom: 24px; }
.service-back { display: inline-flex; width: fit-content; align-items: center; gap: 7px; color: var(--text-muted); }
.service-hero, .detail-card { overflow: hidden; border: 1px solid var(--border-subtle); border-radius: 10px; background: var(--bg-surface); }
.service-hero-main { display: flex; align-items: center; gap: 14px; padding: 18px; }
.service-hero-main :deep(.service-artwork) { width: 64px; height: 64px; }
.service-hero h1 { font-size: clamp(21px, 3vw, 28px); font-weight: 650; line-height: 1.2; }
.service-hero p, .detail-muted, .detail-state dt, .detail-history { order: 1; }
.detail-id { color: var(--text-muted); }
.service-hero p { margin-top: 5px; font-size: 13px; }
.detail-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(270px, 340px); gap: 14px; align-items: start; }
.detail-content { display: grid; gap: 14px; min-width: 0; }
.detail-card { display: grid; justify-items: start; gap: 10px; padding: 15px; min-width: 0; overflow-wrap: anywhere; }
.detail-card h2, .detail-heading { display: flex; align-items: center; gap: 8px; }
.detail-card h2 { font-size: 16px; font-weight: 650; }
.detail-heading { justify-content: space-between; width: 100%; flex-wrap: wrap; }
.detail-card > .connection-facts, .version, .detail-pair, .detail-state { width: 100%; }
.detail-attention { border-inline-start: 3px solid #b78c38; }
.detail-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.detail-block, .version-body, .detail-state > div { border-radius: 7px; background: var(--bg-surface-subtle); padding: 10px; min-width: 0; }
.detail-block h3 { font-weight: 650; margin-bottom: 6px; }
.detail-state { display: grid; gap: 6px; }
.detail-state dt { order: -1; }
.detail-state > div, .detail-module, .version-toggle { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.detail-module { width: 100%; padding: 8px 0; border-bottom: 1px solid var(--border-subtle); }
.detail-module strong { font-size: 13px; }
.detail-history { order: 1; }
.detail-id { font-size: 12px; overflow-wrap: anywhere; }
.detail-primary { background: var(--color-primary); border-color: transparent; color: white; }
.detail-primary:hover { background: var(--color-primary-hover); }
.detail-warning { border-color: #a88647; }
.detail-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.version { border: 1px solid var(--border-subtle); border-radius: 8px; }
.version-toggle { width: 100%; text-align: left; padding: 10px; min-height: 42px; }
.version-toggle strong { flex: 1; font-weight: 600; }
.version-body { display: grid; gap: 8px; }
.profile-name { display: flex; align-items: center; gap: 8px; margin-block: 6px; }
.service-success { color: var(--text-main); background: var(--color-primary-subtle); margin: 0; }
@media (max-width: 1040px) { .detail-layout { grid-template-columns: 1fr; } }
@media (max-width: 620px) { .detail-pair { grid-template-columns: 1fr; } }
</style>

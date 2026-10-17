<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import {
  Compass,
  Store,
  Sun,
  Moon,
  RotateCcw,
  LogOut,
  Mail,
  Phone,
  Calendar,
  CheckCircle2,
  Clock,
  Pencil,
  Trash2,
  Plus,
  KeyRound,
  MapPin,
  ExternalLink,
  Coffee,
  X,
  Eye,
  EyeOff,
  Camera,
  Upload,
  Power,
} from 'lucide-vue-next'
import { useAuthStore } from '../store/auth.js'
import { useThemeStore } from '../store/theme.js'
import { serviceApiService } from '../services/service.service.js'
import { api } from '../services/api.js'
import ActionModal from '../ui/components/ActionModal.vue'

const router = useRouter()
const authStore = useAuthStore()
const themeStore = useThemeStore()

// Trạng thái trang
const isLoading = ref(true)
const isRefreshing = ref(false)
const notificationMessage = ref<string | null>(null)

// Helper định dạng đường dẫn ảnh (hỗ trợ cả blob URL, full URL và relative uploads URL)
function resolveImageUrl(url?: string | null): string {
  if (!url) return ''
  if (url.startsWith('blob:') || url.startsWith('data:')) return url
  if (url.startsWith('http://') || url.startsWith('https://')) return url
  if (url.startsWith('/uploads/')) {
    const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'
    return `${apiBase}${url}`
  }
  return url
}

// Tab quản lý dịch vụ: 'active' | 'pending'
const serviceTab = ref<'active' | 'pending'>('active')

// Quản lý Tải ảnh trực tiếp trên Card (Upload & Review trước khi lưu)
const avatarFileInputRef = ref<HTMLInputElement | null>(null)
const bgFileInputRef = ref<HTMLInputElement | null>(null)

const pendingAvatarFile = ref<File | null>(null)
const pendingAvatarPreview = ref<string | null>(null)

const pendingBgFile = ref<File | null>(null)
const pendingBgPreview = ref<string | null>(null)

const isUploadingImages = ref(false)

// Modal chỉnh sửa thông tin cá nhân
const isEditProfileOpen = ref(false)
const isSavingProfile = ref(false)
const editAvatarFileInputRef = ref<HTMLInputElement | null>(null)
const editBgFileInputRef = ref<HTMLInputElement | null>(null)
const editModalAvatarFile = ref<File | null>(null)
const editModalAvatarPreview = ref<string | null>(null)
const editModalBgFile = ref<File | null>(null)
const editModalBgPreview = ref<string | null>(null)

const editForm = ref({
  fullName: '',
  phone: '',
  avatarUrl: '',
  backgroundUrl: '',
})

// Modal đổi mật khẩu
const isChangePasswordOpen = ref(false)
const isSavingPassword = ref(false)
const showCurrentPassword = ref(false)
const showNewPassword = ref(false)
const showConfirmPassword = ref(false)
const passwordForm = ref({
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
})

// Custom Popup / ActionModal (Hủy yêu cầu / Thông báo thành công)
const modalState = ref<{
  isOpen: boolean
  type: 'success' | 'confirm' | 'danger' | 'info'
  title: string
  message: string
  confirmText: string
  cancelText?: string
  isLoading?: boolean
  targetServiceId?: string
  targetServiceName?: string
  targetRevisionId?: string
  isRevisionOnly?: boolean
}>({
  isOpen: false,
  type: 'confirm',
  title: '',
  message: '',
  confirmText: 'Đồng ý',
  cancelText: 'Hủy bỏ',
  isLoading: false,
})

function showNotification(msg: string) {
  notificationMessage.value = msg
  setTimeout(() => {
    notificationMessage.value = null
  }, 3500)
}

// Khởi tạo và nạp dữ liệu
onMounted(async () => {
  if (!authStore.isAuthenticated) {
    router.replace('/login?redirect=/profile')
    return
  }
  try {
    await authStore.refreshProfile()
  } catch (err) {
    console.error('Lỗi khi tải thông tin hồ sơ:', err)
  } finally {
    isLoading.value = false
  }
})

// Computed dữ liệu người dùng
const currentUser = computed(() => authStore.user)
const userServices = computed(() => authStore.user?.services || [])
const activeServices = computed(() =>
  userServices.value.filter(
    (s: any) => s.approvalStatus === 'APPROVED' || s.approvalStatus === 'approved',
  ),
)
const pendingServices = computed(() =>
  userServices.value.filter(
    (s: any) =>
      s.approvalStatus === 'PENDING' ||
      s.approvalStatus === 'pending' ||
      s.approvalStatus === 'REJECTED' ||
      s.approvalStatus === 'rejected' ||
      s.approvalStatus === 'SUSPENDED' ||
      s.approvalStatus === 'suspended' ||
      Boolean(s.hasPendingRevision),
  ),
)
const hasServices = computed(() => userServices.value.length > 0)
const hasPending = computed(() => pendingServices.value.length > 0)

const joinDateFormatted = computed(() => {
  if (!currentUser.value?.createdAt) return '2026'
  const date = new Date(currentUser.value.createdAt)
  return `Tháng ${date.getMonth() + 1}, ${date.getFullYear()}`
})

const userInitial = computed(() => {
  if (!currentUser.value?.fullName) return 'U'
  return currentUser.value.fullName.trim().charAt(0).toUpperCase()
})

const roleText = computed(() => {
  if (currentUser.value?.role === 'ADMIN' || currentUser.value?.role === 'admin') {
    return 'Quản trị viên'
  }
  if (hasServices.value) {
    return 'Nhà cung cấp dịch vụ'
  }
  return 'Thành viên LOCA'
})

// Hành động Navigation & Header
async function handleRefreshData() {
  if (isRefreshing.value) return
  isRefreshing.value = true
  try {
    await authStore.refreshProfile()
    showNotification('Đã làm mới dữ liệu hồ sơ thành công')
  } catch (err: any) {
    showNotification('Không thể làm mới dữ liệu: ' + (err.message || 'Lỗi mạng'))
  } finally {
    setTimeout(() => {
      isRefreshing.value = false
    }, 450)
  }
}

async function handleLogout() {
  await authStore.logout()
  router.push('/')
}

function handleRegisterService() {
  router.push('/services/register')
}

function handleEditService(serviceId?: string) {
  if (serviceId) {
    router.push(`/services/register?edit=${serviceId}`)
  } else {
    router.push('/services/register')
  }
}

// Computed URL ảnh đại diện & ảnh bìa hiển thị (ưu tiên bản review xem trước nếu có)
const hasPendingImages = computed(() => !!pendingAvatarFile.value || !!pendingBgFile.value)

const effectiveAvatarUrl = computed(() => {
  if (pendingAvatarPreview.value) return pendingAvatarPreview.value
  return currentUser.value?.avatarUrl || ''
})

const effectiveBgUrl = computed(() => {
  if (pendingBgPreview.value) return pendingBgPreview.value
  return currentUser.value?.backgroundUrl || ''
})

const MAX_IMAGE_SIZE = 5 * 1024 * 1024 // 5MB

function validateImageFile(file: File): string | null {
  const validMimes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
  if (!validMimes.includes(file.type)) {
    return 'Vui lòng chọn file hình ảnh hợp lệ (JPEG, PNG, GIF, WebP)'
  }
  if (file.size > MAX_IMAGE_SIZE) {
    return 'Dung lượng ảnh tối đa là 5MB. Vui lòng chọn ảnh nhỏ hơn'
  }
  return null
}

// Xử lý chọn ảnh trực tiếp trên Card (Review xem trước trước khi lưu)
function triggerAvatarFileSelect() {
  avatarFileInputRef.value?.click()
}

function triggerBgFileSelect() {
  bgFileInputRef.value?.click()
}

function handleSelectAvatarFile(e: Event) {
  const input = e.target as HTMLInputElement
  if (!input.files || input.files.length === 0) return
  const file = input.files[0]
  const error = validateImageFile(file)
  if (error) {
    showNotification(error)
    input.value = ''
    return
  }
  if (pendingAvatarPreview.value && pendingAvatarPreview.value.startsWith('blob:')) {
    URL.revokeObjectURL(pendingAvatarPreview.value)
  }
  pendingAvatarFile.value = file
  pendingAvatarPreview.value = URL.createObjectURL(file)
  showNotification('Đã tải ảnh đại diện vào chế độ xem trước. Hãy kiểm tra và bấm "Lưu ảnh ngay"!')
  input.value = ''
}

function handleSelectBgFile(e: Event) {
  const input = e.target as HTMLInputElement
  if (!input.files || input.files.length === 0) return
  const file = input.files[0]
  const error = validateImageFile(file)
  if (error) {
    showNotification(error)
    input.value = ''
    return
  }
  if (pendingBgPreview.value && pendingBgPreview.value.startsWith('blob:')) {
    URL.revokeObjectURL(pendingBgPreview.value)
  }
  pendingBgFile.value = file
  pendingBgPreview.value = URL.createObjectURL(file)
  showNotification('Đã tải ảnh bìa vào chế độ xem trước. Hãy kiểm tra và bấm "Lưu ảnh ngay"!')
  input.value = ''
}

function cancelPendingImages() {
  if (pendingAvatarPreview.value && pendingAvatarPreview.value.startsWith('blob:')) {
    URL.revokeObjectURL(pendingAvatarPreview.value)
  }
  if (pendingBgPreview.value && pendingBgPreview.value.startsWith('blob:')) {
    URL.revokeObjectURL(pendingBgPreview.value)
  }
  pendingAvatarFile.value = null
  pendingAvatarPreview.value = null
  pendingBgFile.value = null
  pendingBgPreview.value = null
  showNotification('Đã hủy chế độ xem trước và khôi phục ảnh ban đầu')
}

async function savePendingImages() {
  if (!pendingAvatarFile.value && !pendingBgFile.value) return
  isUploadingImages.value = true
  try {
    let newAvatarUrl: string | undefined = undefined
    let newBgUrl: string | undefined = undefined

    if (pendingAvatarFile.value) {
      const formData = new FormData()
      formData.append('file', pendingAvatarFile.value)
      const res = await api.upload<{ url: string }>('/upload/image', formData)
      newAvatarUrl = res.url
    }

    if (pendingBgFile.value) {
      const formData = new FormData()
      formData.append('file', pendingBgFile.value)
      const res = await api.upload<{ url: string }>('/upload/image', formData)
      newBgUrl = res.url
    }

    await authStore.updateProfile({
      avatarUrl: newAvatarUrl !== undefined ? newAvatarUrl : undefined,
      backgroundUrl: newBgUrl !== undefined ? newBgUrl : undefined,
    })

    if (pendingAvatarPreview.value && pendingAvatarPreview.value.startsWith('blob:')) {
      URL.revokeObjectURL(pendingAvatarPreview.value)
    }
    if (pendingBgPreview.value && pendingBgPreview.value.startsWith('blob:')) {
      URL.revokeObjectURL(pendingBgPreview.value)
    }
    pendingAvatarFile.value = null
    pendingAvatarPreview.value = null
    pendingBgFile.value = null
    pendingBgPreview.value = null

    showNotification('Lưu ảnh đại diện và ảnh bìa thành công!')
  } catch (err: any) {
    showNotification('Lỗi khi tải ảnh: ' + (err.message || 'Không thể tải lên máy chủ'))
  } finally {
    isUploadingImages.value = false
  }
}

// Xử lý Chỉnh sửa thông tin cá nhân trong Modal
function openEditProfileModal() {
  if (editModalAvatarPreview.value && editModalAvatarPreview.value.startsWith('blob:')) {
    URL.revokeObjectURL(editModalAvatarPreview.value)
  }
  if (editModalBgPreview.value && editModalBgPreview.value.startsWith('blob:')) {
    URL.revokeObjectURL(editModalBgPreview.value)
  }
  editModalAvatarFile.value = null
  editModalAvatarPreview.value = null
  editModalBgFile.value = null
  editModalBgPreview.value = null

  editForm.value = {
    fullName: currentUser.value?.fullName || '',
    phone: currentUser.value?.phone || '',
    avatarUrl: currentUser.value?.avatarUrl || '',
    backgroundUrl: currentUser.value?.backgroundUrl || '',
  }
  isEditProfileOpen.value = true
}

function handleSelectModalAvatar(e: Event) {
  const input = e.target as HTMLInputElement
  if (!input.files || input.files.length === 0) return
  const file = input.files[0]
  const error = validateImageFile(file)
  if (error) {
    showNotification(error)
    input.value = ''
    return
  }
  if (editModalAvatarPreview.value && editModalAvatarPreview.value.startsWith('blob:')) {
    URL.revokeObjectURL(editModalAvatarPreview.value)
  }
  editModalAvatarFile.value = file
  editModalAvatarPreview.value = URL.createObjectURL(file)
  input.value = ''
}

function handleSelectModalBg(e: Event) {
  const input = e.target as HTMLInputElement
  if (!input.files || input.files.length === 0) return
  const file = input.files[0]
  const error = validateImageFile(file)
  if (error) {
    showNotification(error)
    input.value = ''
    return
  }
  if (editModalBgPreview.value && editModalBgPreview.value.startsWith('blob:')) {
    URL.revokeObjectURL(editModalBgPreview.value)
  }
  editModalBgFile.value = file
  editModalBgPreview.value = URL.createObjectURL(file)
  input.value = ''
}

function removeModalAvatar() {
  if (editModalAvatarPreview.value && editModalAvatarPreview.value.startsWith('blob:')) {
    URL.revokeObjectURL(editModalAvatarPreview.value)
  }
  editModalAvatarFile.value = null
  editModalAvatarPreview.value = null
  editForm.value.avatarUrl = ''
}

function removeModalBg() {
  if (editModalBgPreview.value && editModalBgPreview.value.startsWith('blob:')) {
    URL.revokeObjectURL(editModalBgPreview.value)
  }
  editModalBgFile.value = null
  editModalBgPreview.value = null
  editForm.value.backgroundUrl = ''
}

async function handleSaveProfile() {
  const fullName = editForm.value.fullName.trim()
  if (!fullName) {
    showNotification('Vui lòng nhập họ và tên của bạn')
    return
  }
  isSavingProfile.value = true
  try {
    let finalAvatarUrl: string | undefined = editForm.value.avatarUrl.trim() || undefined
    let finalBgUrl: string | undefined = editForm.value.backgroundUrl.trim() || undefined

    if (editModalAvatarFile.value) {
      const formData = new FormData()
      formData.append('file', editModalAvatarFile.value)
      const res = await api.upload<{ url: string }>('/upload/image', formData)
      finalAvatarUrl = res.url
    }

    if (editModalBgFile.value) {
      const formData = new FormData()
      formData.append('file', editModalBgFile.value)
      const res = await api.upload<{ url: string }>('/upload/image', formData)
      finalBgUrl = res.url
    }

    await authStore.updateProfile({
      fullName,
      phone: editForm.value.phone.trim() || undefined,
      avatarUrl: finalAvatarUrl,
      backgroundUrl: finalBgUrl,
    })

    if (editModalAvatarPreview.value && editModalAvatarPreview.value.startsWith('blob:')) {
      URL.revokeObjectURL(editModalAvatarPreview.value)
    }
    if (editModalBgPreview.value && editModalBgPreview.value.startsWith('blob:')) {
      URL.revokeObjectURL(editModalBgPreview.value)
    }
    editModalAvatarFile.value = null
    editModalAvatarPreview.value = null
    editModalBgFile.value = null
    editModalBgPreview.value = null

    isEditProfileOpen.value = false
    showNotification('Cập nhật hồ sơ cá nhân thành công!')
  } catch (err: any) {
    showNotification(err.message || 'Cập nhật hồ sơ thất bại')
  } finally {
    isSavingProfile.value = false
  }
}

// Xử lý Đổi mật khẩu
function openChangePasswordModal() {
  passwordForm.value = {
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  }
  showCurrentPassword.value = false
  showNewPassword.value = false
  showConfirmPassword.value = false
  isChangePasswordOpen.value = true
}

async function handleChangePassword() {
  if (!passwordForm.value.currentPassword) {
    showNotification('Vui lòng nhập mật khẩu hiện tại')
    return
  }
  if (!passwordForm.value.newPassword || passwordForm.value.newPassword.length < 6) {
    showNotification('Mật khẩu mới phải có tối thiểu 6 ký tự')
    return
  }
  if (passwordForm.value.newPassword !== passwordForm.value.confirmPassword) {
    showNotification('Mật khẩu xác nhận không trùng khớp')
    return
  }
  isSavingPassword.value = true
  try {
    await authStore.changePassword({
      currentPassword: passwordForm.value.currentPassword,
      newPassword: passwordForm.value.newPassword,
    })
    isChangePasswordOpen.value = false
    showNotification('Đổi mật khẩu thành công!')
  } catch (err: any) {
    showNotification(err.message || 'Đổi mật khẩu thất bại. Vui lòng kiểm tra lại mật khẩu cũ.')
  } finally {
    isSavingPassword.value = false
  }
}

// Bật / Tắt trạng thái hoạt động kinh doanh của dịch vụ (Mở cửa / Đóng cửa)
async function toggleServiceOperatingStatus(service: any) {
  const isCurrentlyActive = service.isActive !== false && service.status !== 'OFFLINE' && service.status !== 'offline'
  const targetActive = !isCurrentlyActive
  const targetStatus = targetActive ? 'AVAILABLE' : 'OFFLINE'

  try {
    service.isTogglingStatus = true
    await serviceApiService.updateOperatingStatus(service.id, {
      isActive: targetActive,
      status: targetStatus,
    })
    service.isActive = targetActive
    service.status = targetStatus
    showNotification(
      targetActive
        ? `Đã bật hoạt động cho cơ sở "${service.name}". Khách hàng có thể nhìn thấy cơ sở đang mở cửa!`
        : `Đã tắt hoạt động cho cơ sở "${service.name}". Cơ sở hiển thị trạng thái đóng cửa.`
    )
  } catch (err: any) {
    showNotification(`Lỗi cập nhật trạng thái hoạt động: ${err.message}`)
  } finally {
    service.isTogglingStatus = false
  }
}

// Hủy dịch vụ chờ duyệt hoặc hủy bản đề xuất chỉnh sửa
function promptCancelService(service: any) {
  const isPendingRevisionOfApprovedService =
    Boolean(service.hasPendingRevision) &&
    (service.approvalStatus === 'APPROVED' || service.approvalStatus === 'approved')

  modalState.value = {
    isOpen: true,
    type: 'danger',
    title: isPendingRevisionOfApprovedService
      ? 'Hủy đề xuất cập nhật hồ sơ'
      : 'Hủy yêu cầu đăng ký dịch vụ',
    message: isPendingRevisionOfApprovedService
      ? `Bạn có chắc chắn muốn hủy bản đề xuất chỉnh sửa đang chờ duyệt của cơ sở "${service.name}" không? Cơ sở đang hoạt động của bạn vẫn sẽ được giữ nguyên.`
      : `Bạn có chắc chắn muốn hủy yêu cầu đăng ký cho cơ sở "${service.name}" không? Hồ sơ đang chờ xét duyệt sẽ bị xóa khỏi hệ thống.`,
    confirmText: isPendingRevisionOfApprovedService ? 'Hủy bản cập nhật' : 'Xác nhận hủy yêu cầu',
    cancelText: 'Giữ lại',
    isLoading: false,
    targetServiceId: service.id,
    targetServiceName: service.name,
    targetRevisionId: service.pendingProfileId || service.pendingRevision?.id,
    isRevisionOnly: isPendingRevisionOfApprovedService,
  }
}

async function handleModalConfirm() {
  if (!modalState.value.targetServiceId) {
    modalState.value.isOpen = false
    return
  }

  modalState.value.isLoading = true
  try {
    if (modalState.value.isRevisionOnly && modalState.value.targetRevisionId) {
      await serviceApiService.cancelRevision(
        modalState.value.targetServiceId,
        modalState.value.targetRevisionId,
      )
    } else {
      await serviceApiService.deleteService(modalState.value.targetServiceId)
    }
    await authStore.refreshProfile()
    modalState.value = {
      isOpen: true,
      type: 'success',
      title: 'Đã hủy thành công',
      message: modalState.value.isRevisionOnly
        ? `Bản đề xuất cập nhật cho cơ sở "${modalState.value.targetServiceName}" đã được hủy. Cơ sở tiếp tục hoạt động theo thông tin hiện tại.`
        : `Yêu cầu đăng ký cho cơ sở "${modalState.value.targetServiceName}" đã được hủy bỏ thành công.`,
      confirmText: 'Đóng',
      isLoading: false,
      targetServiceId: undefined,
      targetServiceName: undefined,
    }
  } catch (err: any) {
    modalState.value.isLoading = false
    showNotification(`Hủy yêu cầu thất bại: ${err.message}`)
  }
}
</script>

<template>
  <div class="min-h-screen w-full bg-[var(--bg-app)] text-[var(--text-main)] transition-colors duration-150 flex flex-col font-sans">
    <!-- ================= 1. HEADER NAVIGATION ĐỒNG BỘ HỆ THỐNG ================= -->
    <!-- Bỏ vùng đệm, chuyển sang các icon đơn độc theo cụm chức năng -->
    <header class="sticky top-0 z-40 w-full border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 backdrop-blur-md transition-colors">
      <div class="max-w-6xl mx-auto h-14 sm:h-15 px-4 sm:px-6 flex items-center justify-between gap-4">
        <!-- Khu vực bên trái: Logo & Thương hiệu LOCA -->
        <router-link
          to="/"
          class="flex items-center gap-2.5 group transition-transform active:scale-98 select-none"
          title="Trang chủ LOCA Maps"
        >
          <!-- Vector Icon Logo LOCA độc quyền -->
          <div class="relative w-8 h-8 flex items-center justify-center shrink-0">
            <svg
              viewBox="0 0 36 36"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              class="w-full h-full drop-shadow-sm group-hover:scale-105 transition-transform duration-200"
            >
              <defs>
                <linearGradient id="profileBrandGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#189877" />
                  <stop offset="60%" stop-color="#0F6E56" />
                  <stop offset="100%" stop-color="#08503E" />
                </linearGradient>
                <linearGradient id="profileAccentGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#F27A52" />
                  <stop offset="100%" stop-color="#D85A30" />
                </linearGradient>
              </defs>
              <path
                d="M18 2C10.82 2 5 7.82 5 15C5 23.5 16.2 33.2 16.7 33.6C17.1 33.9 17.5 34.1 18 34.1C18.5 34.1 18.9 33.9 19.3 33.6C19.8 33.2 31 23.5 31 15C31 7.82 25.18 2 18 2Z"
                fill="url(#profileBrandGrad)"
              />
              <path
                d="M18 2C10.82 2 5 7.82 5 15C5 23.5 16.2 33.2 16.7 33.6C17.1 33.9 17.5 34.1 18 34.1C18.5 34.1 18.9 33.9 19.3 33.6C19.8 33.2 31 23.5 31 15C31 7.82 25.18 2 18 2Z"
                stroke="#FFFFFF"
                stroke-width="1.8"
                stroke-linejoin="round"
              />
              <circle cx="18" cy="14.5" r="5.5" fill="#FFFFFF" />
              <polygon points="18,10.5 20.8,14.5 18,18.5 15.2,14.5" fill="url(#profileAccentGrad)" />
            </svg>
          </div>

          <!-- Nhãn thương hiệu -->
          <div class="flex items-center tracking-tight">
            <span class="text-base font-bold text-[var(--text-main)]">LOCA</span>
            <span class="text-[#0F6E56] font-extrabold text-base">.</span>
            <span class="text-xs font-semibold text-[var(--text-muted)] ml-2 pl-2 border-l border-[var(--border-subtle)]">
              Hồ sơ cá nhân
            </span>
          </div>
        </router-link>

        <!-- Khu vực bên phải: Các nhóm chức năng với icon đơn độc, bỏ vùng đệm, gom nhóm đúng chức năng -->
        <nav class="flex items-center gap-1 sm:gap-1.5" aria-label="Thao tác nhanh">
          <!-- CỤM 1: ĐIỀU HƯỚNG HỆ THỐNG (Về bản đồ, Đăng ký dịch vụ mới) -->
          <div class="flex items-center gap-1">
            <!-- Icon Về bản đồ -->
            <router-link
              to="/"
              class="relative group w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[#0F6E56] hover:bg-[var(--bg-surface-subtle)] active:scale-95 transition-all cursor-pointer"
              title="Về bản đồ khám phá"
              aria-label="Về bản đồ khám phá"
            >
              <Compass class="w-5 h-5 transition-transform group-hover:scale-105" />
              <span class="pointer-events-none absolute -bottom-8 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-150 px-2 py-0.5 text-[11px] font-medium bg-[var(--bg-surface)] text-[var(--text-main)] border border-[var(--border-subtle)] rounded-md shadow-md whitespace-nowrap z-50">
                Về bản đồ
              </span>
            </router-link>

            <!-- Icon Đăng ký dịch vụ mới -->
            <button
              type="button"
              class="relative group w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[#0F6E56] hover:bg-[var(--bg-surface-subtle)] active:scale-95 transition-all cursor-pointer"
              title="Đăng ký dịch vụ mới"
              aria-label="Đăng ký dịch vụ mới"
              @click="handleRegisterService"
            >
              <Store class="w-5 h-5 transition-transform group-hover:scale-105" />
              <span class="pointer-events-none absolute -bottom-8 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-150 px-2 py-0.5 text-[11px] font-medium bg-[var(--bg-surface)] text-[var(--text-main)] border border-[var(--border-subtle)] rounded-md shadow-md whitespace-nowrap z-50">
                Đăng ký dịch vụ
              </span>
            </button>
          </div>

          <!-- Vạch phân cách mỏng giữa cụm 1 và cụm 2 -->
          <div class="w-px h-5 bg-[var(--border-subtle)] mx-1" />

          <!-- CỤM 2: TIỆN ÍCH HỆ THỐNG (Đổi Theme Sáng/Tối, Làm mới dữ liệu) -->
          <div class="flex items-center gap-1">
            <!-- Nút Theme -->
            <button
              type="button"
              class="relative group w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] active:scale-95 transition-all cursor-pointer"
              :title="themeStore.isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'"
              aria-label="Chuyển đổi giao diện Sáng hoặc Tối"
              @click="themeStore.toggleTheme"
            >
              <Sun v-if="themeStore.isDark" class="w-5 h-5 text-amber-400 transition-transform group-hover:rotate-45" />
              <Moon v-else class="w-5 h-5 text-[var(--text-muted)] group-hover:text-indigo-500 transition-transform group-hover:-rotate-12" />
              <span class="pointer-events-none absolute -bottom-8 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-150 px-2 py-0.5 text-[11px] font-medium bg-[var(--bg-surface)] text-[var(--text-main)] border border-[var(--border-subtle)] rounded-md shadow-md whitespace-nowrap z-50">
                {{ themeStore.isDark ? 'Giao diện Sáng' : 'Giao diện Tối' }}
              </span>
            </button>

            <!-- Nút Tải lại dữ liệu hồ sơ -->
            <button
              type="button"
              class="relative group w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[#0F6E56] hover:bg-[var(--bg-surface-subtle)] active:scale-95 transition-all cursor-pointer"
              :class="{ 'opacity-60': isRefreshing }"
              title="Tải lại dữ liệu hồ sơ"
              aria-label="Tải lại dữ liệu hồ sơ"
              @click="handleRefreshData"
            >
              <RotateCcw class="w-4.5 h-4.5 transition-transform" :class="{ 'animate-spin': isRefreshing, 'group-hover:rotate-180 duration-300': !isRefreshing }" />
              <span class="pointer-events-none absolute -bottom-8 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-150 px-2 py-0.5 text-[11px] font-medium bg-[var(--bg-surface)] text-[var(--text-main)] border border-[var(--border-subtle)] rounded-md shadow-md whitespace-nowrap z-50">
                Làm mới
              </span>
            </button>
          </div>

          <!-- Vạch phân cách mỏng giữa cụm 2 và cụm 3 -->
          <div class="w-px h-5 bg-[var(--border-subtle)] mx-1" />

          <!-- CỤM 3: TÀI KHOẢN & PHIÊN LÀM VIỆC (Đăng xuất) -->
          <div class="flex items-center gap-1">
            <button
              type="button"
              class="relative group w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 active:scale-95 transition-all cursor-pointer"
              title="Đăng xuất khỏi tài khoản"
              aria-label="Đăng xuất tài khoản"
              @click="handleLogout"
            >
              <LogOut class="w-5 h-5 transition-transform group-hover:translate-x-0.5" />
              <span class="pointer-events-none absolute -bottom-8 right-0 opacity-0 group-hover:opacity-100 transition-opacity duration-150 px-2 py-0.5 text-[11px] font-medium bg-[var(--bg-surface)] text-[var(--text-main)] border border-[var(--border-subtle)] rounded-md shadow-md whitespace-nowrap z-50">
                Đăng xuất
              </span>
            </button>
          </div>
        </nav>
      </div>
    </header>

    <!-- ================= 2. BỐ CỤC NỘI DUNG CHÍNH (GỌN GÀNG, TRỰC QUAN, DỄ TIẾP CẬN) ================= -->
    <main class="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <!-- Loading Skeleton nếu đang tải ban đầu -->
      <div v-if="isLoading" class="grid grid-cols-1 lg:grid-cols-12 gap-6 animate-pulse">
        <div class="lg:col-span-4 h-96 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
        <div class="lg:col-span-8 h-96 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
      </div>

      <div v-else class="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        <!-- ================= 2.1. CỘT TRÁI: THẺ HỒ SƠ CÁ NHÂN & THAO TÁC TÀI KHOẢN ================= -->
        <aside class="lg:col-span-4 space-y-6">
          <div class="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl overflow-hidden shadow-xs transition-colors">
            <!-- Input file ẩn để chọn ảnh đại diện & ảnh bìa trực tiếp từ máy -->
            <input
              ref="avatarFileInputRef"
              type="file"
              accept="image/jpeg,image/png,image/gif,image/webp"
              class="hidden"
              @change="handleSelectAvatarFile"
            />
            <input
              ref="bgFileInputRef"
              type="file"
              accept="image/jpeg,image/png,image/gif,image/webp"
              class="hidden"
              @change="handleSelectBgFile"
            />

            <!-- VÙNG ẢNH BÌA / BACKGROUND COVER CỦA THẺ USER (TỶ LỆ NỔI BẬT HÀI HÒA) -->
            <div class="relative h-44 sm:h-52 w-full bg-[var(--bg-surface-subtle)] border-b border-[var(--border-subtle)] overflow-hidden group/bg">
              <!-- Ảnh bìa người dùng (hoặc đang xem trước nếu vừa chọn file) -->
              <img
                v-if="effectiveBgUrl"
                :src="resolveImageUrl(effectiveBgUrl)"
                alt="Ảnh bìa hồ sơ"
                class="w-full h-full object-cover transition-transform duration-700 group-hover/bg:scale-103"
              />
              <!-- Lớp phủ bóng gradient tạo chiều sâu và độ tương phản -->
              <div
                v-if="effectiveBgUrl"
                class="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-black/25 pointer-events-none"
              />
              <!-- Ảnh bìa mặc định khi chưa có ảnh: Gradient thương hiệu LOCA sang trọng & họa tiết tọa độ -->
              <div
                v-else
                class="w-full h-full relative bg-gradient-to-br from-[#063B2F] via-[#0F6E56] to-emerald-700 dark:from-[#031d17] dark:via-[#093d30] dark:to-slate-900"
              >
                <!-- Họa tiết điểm tọa độ & ánh sáng tâm -->
                <div
                  class="absolute inset-0 opacity-20 dark:opacity-25"
                  style="background-image: radial-gradient(rgba(255,255,255,0.7) 1px, transparent 1px); background-size: 20px 20px;"
                />
                <div class="absolute -top-16 -left-16 w-56 h-56 rounded-full bg-emerald-400/25 blur-3xl pointer-events-none" />
                <div class="absolute -bottom-16 -right-16 w-56 h-56 rounded-full bg-teal-300/20 blur-3xl pointer-events-none" />
              </div>

              <!-- Nút đổi ảnh bìa nổi bật góc trên bên phải -->
              <button
                type="button"
                class="absolute top-3.5 right-3.5 flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-black/40 hover:bg-black/60 text-white border border-white/20 backdrop-blur-md shadow-md transition-all cursor-pointer hover:scale-103 active:scale-97 z-10"
                title="Tải ảnh bìa mới từ máy"
                @click="triggerBgFileSelect"
              >
                <Camera class="w-3.5 h-3.5 text-emerald-300" />
                <span>Đổi ảnh bìa</span>
              </button>
            </div>

            <!-- Thân thẻ thông tin cá nhân -->
            <div class="px-5 sm:px-6 pb-6 space-y-5">
              <!-- Phần Avatar gối lên mép dưới của Background Cover -->
              <div class="flex flex-col items-center text-center -mt-13 sm:-mt-15">
                <!-- Avatar hình tròn viền kép tinh xảo gối lên mép dưới Background -->
                <div class="relative w-26 h-26 sm:w-28 sm:h-28 rounded-full p-1 bg-gradient-to-tr from-[#0F6E56] via-emerald-500 to-teal-300 ring-4 ring-[var(--bg-surface)] shrink-0 shadow-xl mb-3 group/avatar">
                  <div class="w-full h-full rounded-full overflow-hidden bg-[var(--bg-surface)] flex items-center justify-center">
                    <img
                      v-if="effectiveAvatarUrl"
                      :src="resolveImageUrl(effectiveAvatarUrl)"
                      :alt="currentUser?.fullName"
                      class="w-full h-full rounded-full object-cover"
                    />
                    <div
                      v-else
                      class="w-full h-full rounded-full bg-gradient-to-br from-[#0F6E56]/20 to-[#0F6E56]/5 text-[#0F6E56] flex items-center justify-center font-bold text-3xl select-none"
                    >
                      {{ userInitial }}
                    </div>
                  </div>

                  <!-- Nút Camera tròn nhỏ ở góc dưới của Avatar -->
                  <button
                    type="button"
                    class="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#0F6E56] hover:bg-[#08503E] text-white ring-2 ring-[var(--bg-surface)] shadow-md flex items-center justify-center cursor-pointer transition-all hover:scale-110 active:scale-95 z-10"
                    title="Tải ảnh đại diện mới từ máy"
                    @click="triggerAvatarFileSelect"
                  >
                    <Camera class="w-4 h-4" />
                  </button>
                </div>

                <!-- Tên người dùng -->
                <h1 class="text-lg sm:text-xl font-bold text-[var(--text-main)] tracking-tight">
                  {{ currentUser?.fullName || 'Người dùng LOCA' }}
                </h1>

                <!-- Badge vai trò -->
                <div class="mt-1.5">
                  <span class="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-semibold border border-[#0F6E56]/20 bg-[#0F6E56]/10 text-[#0F6E56]">
                    <span class="w-1.5 h-1.5 rounded-full bg-[#0F6E56]" />
                    {{ roleText }}
                  </span>
                </div>

                <!-- Thời gian tham gia -->
                <p class="text-xs text-[var(--text-muted)] mt-2 flex items-center gap-1.5">
                  <Calendar class="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  <span>Thành viên từ {{ joinDateFormatted }}</span>
                </p>
              </div>

              <!-- KHỐI REVIEW / XEM TRƯỚC ẢNH TẢI LÊN (BẮT BUỘC REVIEW XONG MỚI LƯU) -->
              <div
                v-if="hasPendingImages"
                class="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 space-y-2.5 animate-in fade-in duration-200"
              >
                <div class="flex items-start gap-2.5">
                  <Eye class="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div class="text-xs flex-1">
                    <p class="font-bold">Đang xem trước ảnh mới</p>
                    <p class="text-[11px] opacity-85 mt-0.5">
                      Ảnh mới chưa được lưu vào hệ thống. Bạn có thể kiểm tra hình ảnh hiển thị trên thẻ hồ sơ, sau đó bấm "Lưu ảnh ngay" để cập nhật.
                    </p>
                  </div>
                </div>
                <div class="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    :disabled="isUploadingImages"
                    class="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer disabled:opacity-50"
                    @click="cancelPendingImages"
                  >
                    Hủy xem trước
                  </button>
                  <button
                    type="button"
                    :disabled="isUploadingImages"
                    class="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#0F6E56] hover:bg-[#08503E] text-white shadow-xs transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                    @click="savePendingImages"
                  >
                    <span v-if="isUploadingImages" class="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>{{ isUploadingImages ? 'Đang tải lên...' : 'Lưu ảnh ngay' }}</span>
                  </button>
                </div>
              </div>

            <!-- Khối chỉ số nhanh (Quick Metrics) -->
            <div class="grid grid-cols-3 gap-2 py-3 px-3 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] text-center">
              <div>
                <p class="text-base sm:text-lg font-bold text-[var(--text-main)]">
                  {{ activeServices.length }}
                </p>
                <p class="text-[11px] font-medium text-[var(--text-muted)]">
                  Đã duyệt
                </p>
              </div>
              <div class="border-x border-[var(--border-subtle)]">
                <p class="text-base sm:text-lg font-bold" :class="hasPending ? 'text-amber-600 dark:text-amber-400' : 'text-[var(--text-main)]'">
                  {{ pendingServices.length }}
                </p>
                <p class="text-[11px] font-medium text-[var(--text-muted)]">
                  Chờ duyệt
                </p>
              </div>
              <div>
                <p class="text-base sm:text-lg font-bold text-emerald-600 dark:text-emerald-400">
                  Chuẩn
                </p>
                <p class="text-[11px] font-medium text-[var(--text-muted)]">
                  Trạng thái
                </p>
              </div>
            </div>

            <!-- Khối chi tiết liên hệ -->
            <div class="space-y-3 pt-1 text-xs sm:text-sm">
              <!-- Email -->
              <div class="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-[var(--bg-surface-subtle)]/50 border border-[var(--border-subtle)]/70">
                <div class="flex items-center gap-2.5 min-w-0 flex-1">
                  <Mail class="w-4 h-4 text-[#0F6E56] shrink-0" />
                  <div class="min-w-0 flex-1">
                    <p class="text-[11px] font-medium text-[var(--text-muted)]">Email đăng nhập</p>
                    <p class="font-medium text-[var(--text-main)] truncate text-xs sm:text-sm">
                      {{ currentUser?.email || 'Chưa cập nhật' }}
                    </p>
                  </div>
                </div>
                <span
                  v-if="currentUser?.emailVerifiedAt"
                  class="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md shrink-0 border border-emerald-200 dark:border-emerald-900/50"
                >
                  <CheckCircle2 class="w-3 h-3" />
                  Đã xác minh
                </span>
              </div>

              <!-- Số điện thoại -->
              <div class="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-[var(--bg-surface-subtle)]/50 border border-[var(--border-subtle)]/70">
                <div class="flex items-center gap-2.5 min-w-0 flex-1">
                  <Phone class="w-4 h-4 text-[#0F6E56] shrink-0" />
                  <div class="min-w-0 flex-1">
                    <p class="text-[11px] font-medium text-[var(--text-muted)]">Số điện thoại</p>
                    <p class="font-medium text-[var(--text-main)] truncate text-xs sm:text-sm">
                      {{ currentUser?.phone || 'Chưa cập nhật' }}
                    </p>
                  </div>
                </div>
                <span
                  v-if="currentUser?.phone"
                  class="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md shrink-0 border border-emerald-200 dark:border-emerald-900/50"
                >
                  <CheckCircle2 class="w-3 h-3" />
                  Đã xác minh
                </span>
                <span
                  v-else
                  class="text-[10px] text-[var(--text-muted)] bg-[var(--bg-surface)] px-2 py-0.5 rounded-md shrink-0 border border-[var(--border-subtle)]"
                >
                  Chưa có
                </span>
              </div>
            </div>

            <!-- Các nút thao tác tài khoản -->
            <div class="pt-2 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                class="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)] text-[var(--text-main)] text-xs font-semibold transition-all cursor-pointer shadow-2xs"
                @click="openEditProfileModal"
              >
                <Pencil class="w-3.5 h-3.5 text-[#0F6E56]" />
                <span>Sửa thông tin</span>
              </button>

              <button
                type="button"
                class="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-subtle)] text-[var(--text-main)] text-xs font-semibold transition-all cursor-pointer shadow-2xs"
                @click="openChangePasswordModal"
              >
                <KeyRound class="w-3.5 h-3.5 text-amber-500" />
                <span>Đổi mật khẩu</span>
              </button>
            </div>
          </div>
        </div>
      </aside>

        <!-- ================= 2.2. CỘT PHẢI: QUẢN LÝ DỊCH VỤ CỦA TÔI ================= -->
        <section class="lg:col-span-8 space-y-4">
          <!-- Header khối dịch vụ -->
          <div class="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 shadow-xs space-y-5 transition-colors">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 class="text-base sm:text-lg font-bold text-[var(--text-main)] flex items-center gap-2">
                  <Store class="w-5 h-5 text-[#0F6E56]" />
                  <span>Dịch vụ của tôi</span>
                  <span
                    v-if="hasServices"
                    class="text-xs font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] text-[var(--text-muted)]"
                  >
                    {{ userServices.length }}
                  </span>
                </h2>
                <p class="text-xs text-[var(--text-muted)] mt-0.5">
                  Quản lý các cơ sở kinh doanh và dịch vụ được định vị trên bản đồ LOCA.
                </p>
              </div>

              <!-- Nút CTA đăng ký dịch vụ mới -->
              <button
                type="button"
                class="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F6E56] hover:bg-[#08503E] active:scale-95 text-white text-xs sm:text-sm font-semibold transition-all cursor-pointer shadow-xs shrink-0"
                @click="handleRegisterService"
              >
                <Plus class="w-4 h-4" />
                <span>Đăng ký dịch vụ mới</span>
              </button>
            </div>

            <!-- Segmented Tabs: Hoạt động / Chờ duyệt (khi đã có dịch vụ) -->
            <div v-if="hasServices" class="flex gap-1 p-1 bg-[var(--bg-surface-subtle)] rounded-xl w-fit border border-[var(--border-subtle)]">
              <button
                type="button"
                @click="serviceTab = 'active'"
                class="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all cursor-pointer"
                :class="serviceTab === 'active'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-2xs font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'"
              >
                <CheckCircle2 class="w-3.5 h-3.5" :class="serviceTab === 'active' ? 'text-[#0F6E56]' : ''" />
                <span>Đang hoạt động</span>
                <span
                  v-if="activeServices.length"
                  class="ml-0.5 px-1.5 py-0.2 rounded-full text-[11px] font-bold"
                  :class="serviceTab === 'active' ? 'bg-[#0F6E56]/15 text-[#0F6E56]' : 'text-[var(--text-muted)]'"
                >
                  {{ activeServices.length }}
                </span>
              </button>

              <button
                type="button"
                @click="serviceTab = 'pending'"
                class="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all cursor-pointer"
                :class="serviceTab === 'pending'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-2xs font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'"
              >
                <Clock class="w-3.5 h-3.5" :class="serviceTab === 'pending' ? 'text-amber-500' : ''" />
                <span>Chờ xét duyệt</span>
                <span
                  v-if="hasPending"
                  class="ml-0.5 px-1.5 py-0.2 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 text-[11px] font-bold border border-amber-200 dark:border-amber-800/60"
                >
                  {{ pendingServices.length }}
                </span>
              </button>
            </div>

            <!-- ================= DANH SÁCH DỊCH VỤ ================= -->
            <!-- 1. TAB HOẠT ĐỘNG -->
            <div v-if="hasServices && serviceTab === 'active'" class="pt-1">
              <div v-if="activeServices.length" class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <article
                  v-for="service in activeServices"
                  :key="service.id"
                  class="group border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#0F6E56]/40 rounded-xl overflow-hidden flex flex-col transition-all shadow-2xs hover:shadow-sm"
                >
                  <!-- Ảnh bìa dịch vụ gọn gàng -->
                  <div class="relative h-36 w-full bg-[var(--bg-surface-subtle)] border-b border-[var(--border-subtle)] overflow-hidden">
                    <img
                      v-if="service.coverImageUrl"
                      :src="service.coverImageUrl"
                      :alt="service.name"
                      class="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
                    />
                    <div v-else class="w-full h-full flex items-center justify-center text-[var(--text-muted)]">
                      <Coffee class="w-8 h-8 stroke-[1.25]" />
                    </div>

                    <!-- Badge danh mục -->
                    <span class="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[var(--bg-surface)]/90 backdrop-blur-xs text-[var(--text-main)] border border-[var(--border-subtle)] shadow-2xs">
                      {{ service.categoryName || 'Dịch vụ' }}
                    </span>

                    <!-- Trạng thái hoạt động -->
                    <span class="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--bg-surface)]/90 backdrop-blur-xs text-[var(--text-main)] border border-[var(--border-subtle)] flex items-center gap-1.5 shadow-2xs">
                      <span
                        class="w-1.5 h-1.5 rounded-full"
                        :class="{
                          'bg-emerald-500': service.status === 'AVAILABLE' || service.status === 'available',
                          'bg-amber-500': service.status === 'BUSY' || service.status === 'busy',
                          'bg-orange-500': service.status === 'PAUSED' || service.status === 'paused',
                          'bg-gray-400': service.status === 'OFFLINE' || service.status === 'offline' || service.status === 'inactive',
                        }"
                      />
                      <span>
                        {{
                          (service.status === 'AVAILABLE' || service.status === 'available')
                            ? 'Mở cửa'
                            : (service.status === 'BUSY' || service.status === 'busy')
                            ? 'Đang bận'
                            : (service.status === 'PAUSED' || service.status === 'paused')
                            ? 'Tạm dừng'
                            : 'Đóng cửa'
                        }}
                      </span>
                    </span>
                  </div>

                  <!-- Thân card thông tin -->
                  <div class="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div class="space-y-1">
                      <h3 class="text-sm font-bold text-[var(--text-main)] group-hover:text-[#0F6E56] transition-colors truncate">
                        {{ service.name }}
                      </h3>
                      <p class="text-xs text-[var(--text-muted)] leading-relaxed line-clamp-2">
                        {{ service.description || 'Chưa có mô tả chi tiết cho cơ sở này.' }}
                      </p>
                    </div>

                    <div class="space-y-1.5 pt-2 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                      <div class="flex items-start gap-1.5">
                        <MapPin class="w-3.5 h-3.5 text-[#0F6E56] shrink-0 mt-0.5" />
                        <span class="text-[var(--text-main)] leading-relaxed truncate">{{ service.address }}</span>
                      </div>
                      <div v-if="service.phone" class="flex items-center gap-1.5">
                        <Phone class="w-3.5 h-3.5 text-[#0F6E56] shrink-0" />
                        <span class="text-[var(--text-main)]">{{ service.phone }}</span>
                      </div>
                    </div>

                    <!-- Dải thông báo bản sửa đổi chờ duyệt nếu có -->
                    <div
                      v-if="service.hasPendingRevision"
                      class="p-2.5 rounded-lg bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div class="flex items-center gap-1.5 text-amber-800 dark:text-amber-300 font-medium truncate">
                        <Clock class="w-3.5 h-3.5 shrink-0 text-amber-600" />
                        <span class="truncate">Đang có bản cập nhật chờ duyệt</span>
                      </div>
                      <button
                        type="button"
                        class="text-rose-600 dark:text-rose-400 font-bold hover:underline shrink-0 cursor-pointer"
                        @click.stop="promptCancelService(service)"
                      >
                        Hủy đề xuất
                      </button>
                    </div>

                    <!-- Thao tác nhanh -->
                    <div class="pt-2 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        :disabled="(service as any).isTogglingStatus"
                        class="py-1.5 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                        :class="[
                          ((service as any).isActive !== false && service.status !== 'OFFLINE' && service.status !== 'offline')
                            ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900/60 hover:bg-rose-100 dark:hover:bg-rose-900/40'
                            : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/40'
                        ]"
                        @click.stop="toggleServiceOperatingStatus(service)"
                        :title="((service as any).isActive !== false && service.status !== 'OFFLINE') ? 'Nhấn để đóng cửa / tắt hoạt động' : 'Nhấn để mở cửa / bật hoạt động'"
                      >
                        <Power class="w-3.5 h-3.5" />
                        <span>{{ ((service as any).isActive !== false && service.status !== 'OFFLINE') ? 'Tắt hoạt động' : 'Bật hoạt động' }}</span>
                      </button>

                      <router-link
                        to="/"
                        class="flex-1 min-w-[100px] py-1.5 px-2.5 rounded-lg bg-[#0F6E56] hover:bg-[#08503E] text-white font-medium text-xs text-center transition-colors flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <ExternalLink class="w-3.5 h-3.5" />
                        <span>Xem bản đồ</span>
                      </router-link>
                      <button
                        type="button"
                        class="py-1.5 px-3 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-subtle)] text-[var(--text-main)] font-medium text-xs transition-colors cursor-pointer"
                        @click="handleEditService(service.id)"
                      >
                        Chỉnh sửa
                      </button>
                    </div>
                  </div>
                </article>
              </div>

              <!-- Chưa có dịch vụ nào đã duyệt -->
              <div v-else class="border border-dashed border-[var(--border-subtle)] rounded-xl p-8 text-center space-y-2">
                <Store class="w-8 h-8 text-[var(--text-muted)] mx-auto opacity-70" />
                <p class="text-sm font-medium text-[var(--text-main)]">Chưa có dịch vụ nào được phê duyệt hoạt động</p>
                <p class="text-xs text-[var(--text-muted)]">Các hồ sơ bạn gửi đang chờ quản trị viên xét duyệt tại tab bên cạnh.</p>
              </div>
            </div>

            <!-- 2. TAB CHỜ DUYỆT / TỪ CHỐI / ĐÌNH CHỈ -->
            <div v-if="hasServices && serviceTab === 'pending'" class="pt-1">
              <div v-if="pendingServices.length" class="space-y-3">
                <div
                  v-for="service in pendingServices"
                  :key="service.id"
                  @click="handleEditService(service.id)"
                  class="group flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#0F6E56]/40 transition-all cursor-pointer shadow-2xs"
                >
                  <div class="flex items-center gap-3.5 min-w-0 flex-1">
                    <div class="w-12 h-12 rounded-lg overflow-hidden bg-[var(--bg-surface-subtle)] shrink-0 border border-[var(--border-subtle)] flex items-center justify-center">
                      <img v-if="service.avatarUrl" :src="service.avatarUrl" :alt="service.name" class="w-full h-full object-cover" />
                      <Store v-else class="w-6 h-6 text-[var(--text-muted)]" />
                    </div>

                    <div class="flex-1 min-w-0">
                      <div class="flex items-center gap-2">
                        <p class="font-bold text-sm text-[var(--text-main)] truncate group-hover:text-[#0F6E56] transition-colors">
                          {{ service.name }}
                        </p>
                        <span class="text-[11px] text-[var(--text-muted)] hidden sm:inline">(Bấm để sửa)</span>
                      </div>
                      <p class="text-xs text-[var(--text-muted)] mt-0.5 truncate">{{ service.address }}</p>

                      <!-- Lý do từ chối nếu có -->
                      <div
                        v-if="(service.approvalStatus === 'REJECTED' || service.approvalStatus === 'rejected') && service.rejectionReason"
                        class="text-xs text-rose-600 dark:text-rose-400 mt-2 bg-rose-50 dark:bg-rose-950/40 p-2.5 rounded-lg border border-rose-200 dark:border-rose-900/60 leading-relaxed"
                      >
                        <span class="font-bold">Lý do từ chối:</span> {{ service.rejectionReason }}
                      </div>

                      <!-- Lý do đình chỉ nếu có -->
                      <div
                        v-if="(service.approvalStatus === 'SUSPENDED' || service.approvalStatus === 'suspended') && service.suspensionReason"
                        class="text-xs text-amber-700 dark:text-amber-300 mt-2 bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-lg border border-amber-200 dark:border-amber-900/60 leading-relaxed"
                      >
                        <span class="font-bold">Lý do đình chỉ:</span> {{ service.suspensionReason }}
                        <span v-if="service.suspendedUntil"> (Hết hạn lúc: {{ new Date(service.suspendedUntil).toLocaleString('vi-VN') }})</span>
                      </div>
                      <!-- Thông báo bản cập nhật chờ duyệt -->
                      <div
                        v-if="service.hasPendingRevision && (service.approvalStatus === 'APPROVED' || service.approvalStatus === 'approved')"
                        class="text-xs text-teal-700 dark:text-teal-300 mt-2 bg-teal-50 dark:bg-teal-950/40 p-2.5 rounded-lg border border-teal-200 dark:border-teal-900/60 leading-relaxed"
                      >
                        <span class="font-bold">Đang chờ duyệt:</span> Cơ sở đang hoạt động công khai. Bản sửa đổi thông tin mới đang được admin xét duyệt.
                      </div>
                    </div>
                  </div>

                  <!-- Badge trạng thái và Nút thao tác trực tiếp -->
                  <div class="flex items-center gap-2 self-end sm:self-center shrink-0">
                    <span
                      class="px-2.5 py-0.5 rounded-full text-xs font-semibold"
                      :class="{
                        'bg-teal-100 dark:bg-teal-900/60 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800/60': service.hasPendingRevision && (service.approvalStatus === 'APPROVED' || service.approvalStatus === 'approved'),
                        'bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60': !service.hasPendingRevision && (service.approvalStatus === 'PENDING' || service.approvalStatus === 'pending'),
                        'bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60': service.approvalStatus === 'REJECTED' || service.approvalStatus === 'rejected',
                        'bg-orange-100 dark:bg-orange-900/60 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-800/60': service.approvalStatus === 'SUSPENDED' || service.approvalStatus === 'suspended',
                      }"
                    >
                      {{
                        (service.hasPendingRevision && (service.approvalStatus === 'APPROVED' || service.approvalStatus === 'approved'))
                          ? 'Cập nhật chờ duyệt'
                          : (service.approvalStatus === 'PENDING' || service.approvalStatus === 'pending')
                          ? 'Đăng ký mới'
                          : (service.approvalStatus === 'SUSPENDED' || service.approvalStatus === 'suspended')
                          ? 'Bị đình chỉ'
                          : 'Bị từ chối'
                      }}
                    </span>

                    <button
                      type="button"
                      @click.stop="handleEditService(service.id)"
                      class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-[#0F6E56] hover:bg-teal-50 dark:hover:bg-teal-950/40 border border-teal-200 dark:border-teal-900/60 transition cursor-pointer"
                      title="Chỉnh sửa hồ sơ"
                    >
                      <Pencil class="w-3.5 h-3.5" />
                      <span>Sửa</span>
                    </button>

                    <button
                      type="button"
                      @click.stop="promptCancelService(service)"
                      class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 transition cursor-pointer"
                      title="Hủy yêu cầu xét duyệt"
                    >
                      <Trash2 class="w-3.5 h-3.5" />
                      <span>Hủy</span>
                    </button>
                  </div>
                </div>
              </div>

              <!-- Chưa có yêu cầu nào chờ duyệt -->
              <div v-else class="border border-dashed border-[var(--border-subtle)] rounded-xl p-8 text-center space-y-2">
                <CheckCircle2 class="w-8 h-8 text-emerald-500 mx-auto opacity-70" />
                <p class="text-sm font-medium text-[var(--text-main)]">Không có yêu cầu nào đang chờ xét duyệt</p>
                <p class="text-xs text-[var(--text-muted)]">Tất cả các dịch vụ của bạn đã được duyệt hoặc chưa gửi yêu cầu mới.</p>
              </div>
            </div>

            <!-- 3. TRƯỜNG HỢP CHƯA CÓ DỊCH VỤ NÀO -->
            <div
              v-else-if="!hasServices"
              class="border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/40 rounded-xl p-6 sm:p-8 text-center space-y-4"
            >
              <div class="w-12 h-12 rounded-2xl bg-[#0F6E56]/10 text-[#0F6E56] flex items-center justify-center mx-auto">
                <Store class="w-6 h-6" />
              </div>

              <div class="max-w-md mx-auto space-y-1.5">
                <h3 class="text-sm sm:text-base font-bold text-[var(--text-main)]">
                  Bạn chưa có dịch vụ nào trên bản đồ LOCA
                </h3>
                <p class="text-xs text-[var(--text-muted)] leading-relaxed">
                  Trở thành đối tác cung cấp dịch vụ địa phương ngay hôm nay. Hồ sơ của bạn sẽ được hiển thị công khai trên bản đồ sau khi được xét duyệt.
                </p>
              </div>

              <div class="pt-1">
                <button
                  type="button"
                  class="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0F6E56] hover:bg-[#08503E] active:scale-95 text-white text-xs sm:text-sm font-semibold transition-all cursor-pointer shadow-xs"
                  @click="handleRegisterService"
                >
                  <Plus class="w-4 h-4" />
                  <span>Bắt đầu đăng ký dịch vụ</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>

    <!-- ================= 3. MODALS TIỆN ÍCH ================= -->
    <!-- 3.1. MODAL CHỈNH SỬA THÔNG TIN CÁ NHÂN -->
    <!-- 3.1. MODAL CHỈNH SỬA THÔNG TIN CÁ NHÂN & TẢI ẢNH LÊN -->
    <div
      v-if="isEditProfileOpen"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150 overflow-y-auto"
      @click.self="isEditProfileOpen = false"
    >
      <div class="w-full max-w-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-6 shadow-xl space-y-5 animate-in zoom-in-95 duration-150 my-6">
        <div class="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
          <div class="flex items-center gap-2">
            <Pencil class="w-4 h-4 text-[#0F6E56]" />
            <h3 class="text-base font-bold text-[var(--text-main)]">Chỉnh sửa hồ sơ cá nhân</h3>
          </div>
          <button
            type="button"
            class="text-[var(--text-muted)] hover:text-[var(--text-main)] p-1 rounded-lg hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
            @click="isEditProfileOpen = false"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <form @submit.prevent="handleSaveProfile" class="space-y-4">
          <!-- Input file ẩn trong modal -->
          <input
            ref="editAvatarFileInputRef"
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            class="hidden"
            @change="handleSelectModalAvatar"
          />
          <input
            ref="editBgFileInputRef"
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            class="hidden"
            @change="handleSelectModalBg"
          />

          <!-- Họ và tên -->
          <div class="space-y-1.5">
            <label class="text-xs font-semibold text-[var(--text-main)] block">
              Họ và tên <span class="text-rose-500">*</span>
            </label>
            <input
              v-model="editForm.fullName"
              type="text"
              required
              placeholder="Nhập họ và tên đầy đủ"
              class="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] text-sm focus:outline-none focus:border-[#0F6E56] focus:ring-1 focus:ring-[#0F6E56] transition-all"
            />
          </div>

          <!-- Số điện thoại -->
          <div class="space-y-1.5">
            <label class="text-xs font-semibold text-[var(--text-main)] block">
              Số điện thoại
            </label>
            <input
              v-model="editForm.phone"
              type="tel"
              placeholder="Ví dụ: 0912345678"
              class="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] text-sm focus:outline-none focus:border-[#0F6E56] focus:ring-1 focus:ring-[#0F6E56] transition-all"
            />
          </div>

          <!-- Ảnh đại diện Avatar -->
          <div class="space-y-2 p-3.5 rounded-xl bg-[var(--bg-surface-subtle)]/60 border border-[var(--border-subtle)]">
            <label class="text-xs font-semibold text-[var(--text-main)] block">
              Ảnh đại diện (Avatar)
            </label>
            <div class="flex items-center gap-4">
              <!-- Khung xem trước Avatar tròn -->
              <div class="w-16 h-16 rounded-full overflow-hidden border-2 border-[#0F6E56]/40 bg-[var(--bg-surface)] shrink-0 shadow-xs flex items-center justify-center">
                <img
                  v-if="editModalAvatarPreview || editForm.avatarUrl"
                  :src="resolveImageUrl(editModalAvatarPreview || editForm.avatarUrl)"
                  alt="Xem trước avatar"
                  class="w-full h-full object-cover"
                />
                <div v-else class="text-base font-bold text-[#0F6E56]">
                  {{ userInitial }}
                </div>
              </div>

              <!-- Nút tải ảnh hoặc xóa -->
              <div class="flex-1 space-y-1.5">
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#0F6E56] hover:bg-[#08503E] text-white flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all"
                    @click="editAvatarFileInputRef?.click()"
                  >
                    <Upload class="w-3.5 h-3.5" />
                    <span>Tải ảnh từ máy</span>
                  </button>
                  <button
                    v-if="editModalAvatarPreview || editForm.avatarUrl"
                    type="button"
                    class="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border-subtle)] hover:bg-[var(--bg-surface)] text-rose-500 hover:text-rose-600 transition-colors cursor-pointer"
                    title="Xóa ảnh đại diện"
                    @click="removeModalAvatar"
                  >
                    Xóa
                  </button>
                </div>
                <p v-if="editModalAvatarFile" class="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                  Đã chọn: {{ editModalAvatarFile.name }} (Chờ lưu)
                </p>
                <p v-else class="text-[11px] text-[var(--text-muted)]">
                  Chấp nhận JPG, PNG, WebP (Tối đa 5MB)
                </p>
              </div>
            </div>
            <!-- Nhập link URL nếu có -->
            <input
              v-model="editForm.avatarUrl"
              type="url"
              placeholder="Hoặc dán URL ảnh đại diện: https://example.com/avatar.jpg"
              class="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#0F6E56]"
            />
          </div>

          <!-- Ảnh bìa Background Cover -->
          <div class="space-y-2 p-3.5 rounded-xl bg-[var(--bg-surface-subtle)]/60 border border-[var(--border-subtle)]">
            <label class="text-xs font-semibold text-[var(--text-main)] block">
              Ảnh bìa trang cá nhân (Background Cover)
            </label>
            <!-- Khung xem trước tỷ lệ ngang -->
            <div class="relative h-24 w-full rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center">
              <img
                v-if="editModalBgPreview || editForm.backgroundUrl"
                :src="resolveImageUrl(editModalBgPreview || editForm.backgroundUrl)"
                alt="Xem trước ảnh bìa"
                class="w-full h-full object-cover"
              />
              <div
                v-else
                class="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#0F6E56]/15 to-emerald-500/10 text-xs text-[var(--text-muted)] font-medium"
              >
                Chưa có ảnh bìa (Đang dùng nền mặc định)
              </div>
            </div>

            <div class="flex items-center justify-between gap-2 pt-1">
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#0F6E56] hover:bg-[#08503E] text-white flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all"
                  @click="editBgFileInputRef?.click()"
                >
                  <Upload class="w-3.5 h-3.5" />
                  <span>Tải ảnh từ máy</span>
                </button>
                <button
                  v-if="editModalBgPreview || editForm.backgroundUrl"
                  type="button"
                  class="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[var(--border-subtle)] hover:bg-[var(--bg-surface)] text-rose-500 hover:text-rose-600 transition-colors cursor-pointer"
                  title="Xóa ảnh bìa"
                  @click="removeModalBg"
                >
                  Xóa
                </button>
              </div>
              <p v-if="editModalBgFile" class="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium truncate max-w-[200px]">
                Đã chọn: {{ editModalBgFile.name }}
              </p>
              <p v-else class="text-[11px] text-[var(--text-muted)]">
                Tối đa 5MB
              </p>
            </div>
            <!-- Nhập link URL nếu có -->
            <input
              v-model="editForm.backgroundUrl"
              type="url"
              placeholder="Hoặc dán URL ảnh bìa: https://example.com/cover.jpg"
              class="w-full px-3 py-2 text-xs rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#0F6E56]"
            />
          </div>

          <div class="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              class="px-4 py-2 rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-subtle)] text-[var(--text-main)] text-xs font-semibold transition-colors cursor-pointer"
              @click="isEditProfileOpen = false"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              :disabled="isSavingProfile"
              class="px-4 py-2 rounded-xl bg-[#0F6E56] hover:bg-[#08503E] text-white text-xs font-semibold transition-all cursor-pointer shadow-xs disabled:opacity-50 flex items-center gap-1.5"
            >
              <span v-if="isSavingProfile" class="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>{{ isSavingProfile ? 'Đang tải lên & lưu...' : 'Lưu thay đổi' }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- 3.2. MODAL ĐỔI MẬT KHẨU -->
    <div
      v-if="isChangePasswordOpen"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150"
      @click.self="isChangePasswordOpen = false"
    >
      <div class="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-6 shadow-xl space-y-5 animate-in zoom-in-95 duration-150">
        <div class="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
          <div class="flex items-center gap-2">
            <KeyRound class="w-4 h-4 text-amber-500" />
            <h3 class="text-base font-bold text-[var(--text-main)]">Đổi mật khẩu tài khoản</h3>
          </div>
          <button
            type="button"
            class="text-[var(--text-muted)] hover:text-[var(--text-main)] p-1 rounded-lg hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
            @click="isChangePasswordOpen = false"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <form @submit.prevent="handleChangePassword" class="space-y-4">
          <!-- Mật khẩu hiện tại -->
          <div class="space-y-1.5">
            <label class="text-xs font-semibold text-[var(--text-main)] block">
              Mật khẩu hiện tại <span class="text-rose-500">*</span>
            </label>
            <div class="relative">
              <input
                v-model="passwordForm.currentPassword"
                :type="showCurrentPassword ? 'text' : 'password'"
                required
                placeholder="Nhập mật khẩu đang dùng"
                class="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] text-sm focus:outline-none focus:border-[#0F6E56] focus:ring-1 focus:ring-[#0F6E56] transition-all pr-10"
              />
              <button
                type="button"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                @click="showCurrentPassword = !showCurrentPassword"
              >
                <EyeOff v-if="showCurrentPassword" class="w-4 h-4" />
                <Eye v-else class="w-4 h-4" />
              </button>
            </div>
          </div>

          <!-- Mật khẩu mới -->
          <div class="space-y-1.5">
            <label class="text-xs font-semibold text-[var(--text-main)] block">
              Mật khẩu mới <span class="text-rose-500">*</span>
            </label>
            <div class="relative">
              <input
                v-model="passwordForm.newPassword"
                :type="showNewPassword ? 'text' : 'password'"
                required
                minlength="6"
                placeholder="Tối thiểu 6 ký tự"
                class="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] text-sm focus:outline-none focus:border-[#0F6E56] focus:ring-1 focus:ring-[#0F6E56] transition-all pr-10"
              />
              <button
                type="button"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                @click="showNewPassword = !showNewPassword"
              >
                <EyeOff v-if="showNewPassword" class="w-4 h-4" />
                <Eye v-else class="w-4 h-4" />
              </button>
            </div>
          </div>

          <!-- Xác nhận mật khẩu mới -->
          <div class="space-y-1.5">
            <label class="text-xs font-semibold text-[var(--text-main)] block">
              Xác nhận mật khẩu mới <span class="text-rose-500">*</span>
            </label>
            <div class="relative">
              <input
                v-model="passwordForm.confirmPassword"
                :type="showConfirmPassword ? 'text' : 'password'"
                required
                minlength="6"
                placeholder="Nhập lại mật khẩu mới"
                class="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] text-sm focus:outline-none focus:border-[#0F6E56] focus:ring-1 focus:ring-[#0F6E56] transition-all pr-10"
              />
              <button
                type="button"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                @click="showConfirmPassword = !showConfirmPassword"
              >
                <EyeOff v-if="showConfirmPassword" class="w-4 h-4" />
                <Eye v-else class="w-4 h-4" />
              </button>
            </div>
          </div>

          <div class="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              class="px-4 py-2 rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-subtle)] text-[var(--text-main)] text-xs font-semibold transition-colors cursor-pointer"
              @click="isChangePasswordOpen = false"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              :disabled="isSavingPassword"
              class="px-4 py-2 rounded-xl bg-[#0F6E56] hover:bg-[#08503E] text-white text-xs font-semibold transition-all cursor-pointer shadow-xs disabled:opacity-50"
            >
              {{ isSavingPassword ? 'Đang cập nhật...' : 'Xác nhận đổi' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- 3.3. TOAST THÔNG BÁO GÓC MÀN HÌNH -->
    <div
      v-if="notificationMessage"
      class="fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-xl bg-[var(--bg-surface)] text-[var(--text-main)] text-xs sm:text-sm border border-[var(--border-subtle)] shadow-xl flex items-center gap-2 animate-in fade-in duration-150"
    >
      <CheckCircle2 class="w-4 h-4 text-[#0F6E56] shrink-0" />
      <span>{{ notificationMessage }}</span>
    </div>

    <!-- 3.4. ACTION MODAL (Xác nhận Hủy / Thông báo thành công) -->
    <ActionModal
      :is-open="modalState.isOpen"
      :type="modalState.type"
      :title="modalState.title"
      :message="modalState.message"
      :confirm-text="modalState.confirmText"
      :cancel-text="modalState.cancelText"
      :is-loading="modalState.isLoading"
      @confirm="handleModalConfirm"
      @cancel="modalState.isOpen = false"
      @close="modalState.isOpen = false"
    />
  </div>
</template>

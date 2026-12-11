<script setup lang="ts">
import '../ui/styles/account-pages.css'
import {
  approvedServiceRejectionNotice,
  serviceStatus as servingStatus,
} from '../utils/service-status'
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  Compass,
  Store,
  Sun,
  Moon,
  RotateCcw,
  LogOut,
  Phone,
  CheckCircle2,
  Clock,
  Pencil,
  Trash2,
  Plus,
  KeyRound,
  MapPin,
  ExternalLink,
  Mail,
  CalendarDays,
  Image,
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
import { CATEGORIES_MAP } from '../constants/categories'
import type { UserServiceInfo } from '../services/auth.service'
import ActionModal from '../ui/components/ActionModal.vue'
import { toastError, toastSuccess } from '../utils/toast.js'

const router = useRouter()
const authStore = useAuthStore()
const themeStore = useThemeStore()


function serviceIcon(service: UserServiceInfo) {
  return CATEGORIES_MAP[service.categorySlug || '']?.iconComponent || Store
}
function serviceEnabled(service: UserServiceInfo) {
  return service.isActive===true && service.online!==false && !['OFFLINE','offline'].includes(service.status || '')
}
function serviceStatus(service: UserServiceInfo) {return servingStatus({...service,operatingStatus:service.status}).label}

const failedImages = ref<Record<string, boolean>>({})
function usableImage(url?: string | null) {
  return url && !failedImages.value[url] ? resolveImageUrl(url) : ''
}
function serviceImage(service: UserServiceInfo, kind: 'cover' | 'avatar') {
  const candidates = kind === 'cover'
    ? [service.backgroundUrl, service.coverImageUrl]
    : [service.avatarUrl]
  return candidates.find((url) => usableImage(url)) || ''
}
function markImageFailed(url?: string | null) { if (url) failedImages.value[url] = true }

// Trạng thái trang
const isLoading = ref(true)
const isRefreshing = ref(false)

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
  action?: 'logout' | 'cancel-service'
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

function showNotification(msg: string, kind?: 'success' | 'error') {
  const inferred =
    kind ??
    (/^(không|lỗi|vui lòng|mật khẩu|dung lượng|hủy yêu cầu thất bại|phiên đăng nhập|chưa|thất bại)/i.test(msg.trim())
      ? 'error'
      : 'success')
  if (inferred === 'error') toastError(msg)
  else toastSuccess(msg)
}

watch(
  () => authStore.isAuthenticated,
  (authed) => {
    if (!authed) {
      toastError('Phiên đăng nhập không còn hiệu lực. Vui lòng đăng nhập lại.')
      router.replace('/login?redirect=/profile')
    }
  },
)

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

function handleLogout() {
  modalState.value = {
    isOpen: true,
    type: 'confirm',
    title: 'Xác nhận đăng xuất',
    message: 'Bạn có chắc chắn muốn đăng xuất khỏi tài khoản hiện tại không?',
    confirmText: 'Đăng xuất',
    cancelText: 'Ở lại',
    isLoading: false,
    action: 'logout',
  }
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
  showNotification('Ảnh đại diện mới chưa được lưu.')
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
  showNotification('Ảnh bìa mới chưa được lưu.')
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
  const targetActive = !serviceEnabled(service)
  try {
    service.isTogglingStatus = true
    await serviceApiService.updateOperatingStatus(service.id, {isActive:targetActive})
    await authStore.refreshProfile()
    showNotification(targetActive?`Đã bật trực tuyến cho "${service.name}".`:`Đã chuyển "${service.name}" về offline. Các yêu cầu đang xử lý vẫn được giữ.`)
  } catch (err: any) {showNotification(`Không cập nhật được trực tuyến: ${err.message}`)}
  finally {service.isTogglingStatus=false}
}
async function updateServiceServingStatus(service:UserServiceInfo,status:string){
  try{service.isTogglingStatus=true;await serviceApiService.updateOperatingStatus(service.id,{status});await authStore.refreshProfile();showNotification(`Đã cập nhật trạng thái phục vụ của "${service.name}".`)}
  catch(err:any){showNotification(`Không cập nhật được trạng thái: ${err.message}`)}
  finally{service.isTogglingStatus=false}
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
  if (modalState.value.action === 'logout') {
    modalState.value.isLoading = true
    try {
      await authStore.logout()
      modalState.value.isOpen = false
      toastSuccess('Đã đăng xuất khỏi tài khoản.')
      router.push('/')
    } finally {
      modalState.value.isLoading = false
    }
    return
  }

  if (!modalState.value.targetServiceId) {
    modalState.value.isOpen = false
    return
  }

  modalState.value.isLoading = true
  try {
    if (modalState.value.isRevisionOnly) {
      let revisionId = modalState.value.targetRevisionId
      if (!revisionId) {
        const latest: any = await serviceApiService.getServiceById(
          modalState.value.targetServiceId,
        )
        revisionId = latest?.pendingProfile?.id || latest?.pendingRevision?.id
      }
      if (!revisionId) {
        throw new Error('Không tìm thấy mã bản đề xuất chỉnh sửa đang chờ duyệt.')
      }
      await serviceApiService.cancelRevision(
        modalState.value.targetServiceId,
        revisionId,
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
  <div class="account-page profile-page min-h-screen bg-[var(--bg-app)] text-[var(--text-main)]">
    <header class="profile-header">
      <div class="profile-header-inner">
        <router-link to="/" class="profile-back"><Compass :size="20" /><span>Về bản đồ</span></router-link>
        <nav aria-label="Tài khoản" class="profile-toolbar">
          <router-link to="/?layers=services&delivery=1" class="profile-back">Giao hàng trên bản đồ</router-link>
          <button type="button" :aria-label="themeStore.isDark ? 'Dùng giao diện sáng' : 'Dùng giao diện tối'" @click="themeStore.toggleTheme"><Sun v-if="themeStore.isDark" :size="18" /><Moon v-else :size="18" /></button>
          <button type="button" aria-label="Làm mới hồ sơ" @click="handleRefreshData"><RotateCcw :size="18" :class="{ 'animate-spin': isRefreshing }" /></button>
          <button type="button" aria-label="Đăng xuất" @click="handleLogout"><LogOut :size="18" /><span>Đăng xuất</span></button>
        </nav>
      </div>
    </header>
    <main class="profile-main">
      <div class="profile-page-heading"><div><h1 class="profile-title">Hồ sơ của tôi</h1><p>Quản lý thông tin cá nhân và dịch vụ của bạn.</p></div></div>
      <div v-if="isLoading" class="profile-loading" role="status">Đang tải hồ sơ…</div>
      <template v-else>
        <section class="profile-overview" aria-label="Thông tin tài khoản">
          <input ref="avatarFileInputRef" type="file" accept="image/jpeg,image/png,image/gif,image/webp" class="hidden" @change="handleSelectAvatarFile" />
          <input ref="bgFileInputRef" type="file" accept="image/jpeg,image/png,image/gif,image/webp" class="hidden" @change="handleSelectBgFile" />
          <div class="profile-cover" :class="{ 'has-image': usableImage(effectiveBgUrl) }">
            <img v-if="usableImage(effectiveBgUrl)" :src="usableImage(effectiveBgUrl)" alt="Ảnh bìa hồ sơ" @error="markImageFailed(effectiveBgUrl)" />
            <div v-else class="profile-cover-empty"><Image :size="24"/><span>Ảnh bìa hồ sơ</span></div>
            <button type="button" class="profile-cover-button" @click="triggerBgFileSelect"><Camera :size="16"/><span>{{ effectiveBgUrl ? 'Đổi ảnh bìa' : 'Thêm ảnh bìa' }}</span></button>
          </div>
          <div class="profile-overview-body">
          <div class="profile-identity-row">
            <button type="button" class="profile-avatar" aria-label="Đổi ảnh đại diện" @click="triggerAvatarFileSelect">
              <img v-if="usableImage(effectiveAvatarUrl)" :src="usableImage(effectiveAvatarUrl)" alt="Ảnh đại diện" @error="markImageFailed(effectiveAvatarUrl)" />
              <span v-else>{{ userInitial }}</span><span class="profile-avatar-camera"><Camera :size="16"/></span>
            </button>
            <div class="profile-identity"><h2>{{ currentUser?.fullName || 'Người dùng LOCA' }}</h2><p>{{ roleText }}</p><p class="profile-joined"><CalendarDays :size="14"/>Tham gia {{ joinDateFormatted }}</p></div>
            <div class="profile-account-actions"><button type="button" class="profile-edit-button" @click="openEditProfileModal"><Pencil :size="16"/>Sửa hồ sơ</button><button type="button" @click="openChangePasswordModal"><KeyRound :size="16"/>Đổi mật khẩu</button></div>
          </div>
          <dl class="profile-contact-row">
            <div class="profile-contact-item"><Mail :size="20"/><div><dt class="profile-label">Email</dt><dd>{{ currentUser?.email || 'Chưa cập nhật' }}</dd><span v-if="currentUser?.emailVerifiedAt" class="profile-verified"><CheckCircle2 :size="14"/>Đã xác minh</span></div></div>
            <div class="profile-contact-item"><Phone :size="20"/><div><dt class="profile-label">Số điện thoại</dt><dd :class="{ 'text-[var(--text-muted)]': !currentUser?.phone }">{{ currentUser?.phone || 'Chưa cập nhật' }}</dd></div></div>
          </dl>
              <div
                v-if="hasPendingImages"
                class="p-3.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 space-y-2.5 animate-in fade-in duration-200"
              >
                <div class="flex items-start gap-2.5">
                  <Eye class="w-4 h-4 text-amber-800 dark:text-[var(--text-muted)] shrink-0 mt-0.5" />
                  <div class="text-xs flex-1">
                    <p class="font-bold">Đang xem trước ảnh mới</p>
                    <p class="text-xs opacity-85 mt-0.5">
                      Kiểm tra ảnh rồi lưu thay đổi.
                    </p>
                  </div>
                </div>
                <div class="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    :disabled="isUploadingImages"
                    class="px-3 py-1.5 rounded-md text-xs font-semibold border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer disabled:opacity-50"
                    @click="cancelPendingImages"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    :disabled="isUploadingImages"
                    class="px-3.5 py-1.5 rounded-md text-xs font-semibold bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white shadow-xs transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                    @click="savePendingImages"
                  >
                    <span v-if="isUploadingImages" class="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>{{ isUploadingImages ? 'Đang tải lên...' : 'Lưu ảnh' }}</span>
                  </button>
                </div>
              </div>


          </div>
        </section>
        <section class="profile-services space-y-4">
          <!-- Header khối dịch vụ -->
          <div class="profile-services-panel space-y-5">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 class="text-base sm:text-lg font-bold text-[var(--text-main)] flex items-center gap-2">
                  <Store class="w-5 h-5 text-[var(--text-main)]" />
                  <span>Dịch vụ của tôi</span>
                  <span
                    v-if="hasServices"
                    class="text-xs font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] text-[var(--text-muted)]"
                  >
                    {{ userServices.length }}
                  </span>
                </h2>
              </div>

              <!-- Nút CTA đăng ký dịch vụ mới -->
              <button
                v-if="hasServices"
                type="button"
                class="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)]  text-white text-sm font-semibold transition-all cursor-pointer shadow-xs shrink-0"
                @click="handleRegisterService"
              >
                <Plus class="w-4 h-4" />
                <span>Đăng ký dịch vụ mới</span>
              </button>
            </div>

            <!-- Segmented Tabs: Hoạt động / Chờ duyệt (khi đã có dịch vụ) -->
            <div v-if="hasServices" class="flex gap-1 p-1 bg-[var(--bg-surface-subtle)] rounded-md w-fit border border-[var(--border-subtle)]">
              <button
                type="button"
                :aria-pressed="serviceTab === 'active'"
                @click="serviceTab = 'active'"
                class="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-sm font-medium transition-all cursor-pointer"
                :class="serviceTab === 'active'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-2xs font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'"
              >
                <CheckCircle2 class="w-3.5 h-3.5" :class="serviceTab === 'active' ? 'text-[var(--text-main)]' : ''" />
                <span>Đã duyệt</span>
                <span
                  v-if="activeServices.length"
                  class="ml-0.5 px-1.5 py-0.2 rounded-full text-xs font-bold"
                  :class="serviceTab === 'active' ? 'bg-[var(--bg-surface-subtle)] text-[var(--text-main)]' : 'text-[var(--text-muted)]'"
                >
                  {{ activeServices.length }}
                </span>
              </button>

              <button
                type="button"
                :aria-pressed="serviceTab === 'pending'"
                @click="serviceTab = 'pending'"
                class="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-sm font-medium transition-all cursor-pointer"
                :class="serviceTab === 'pending'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-2xs font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'"
              >
                <Clock class="w-3.5 h-3.5" :class="serviceTab === 'pending' ? 'text-[var(--text-muted)]' : ''" />
                <span>Cần xử lý</span>
                <span
                  v-if="hasPending"
                  class="ml-0.5 px-1.5 py-0.2 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 text-xs font-bold border border-amber-200 dark:border-amber-800/60"
                >
                  {{ pendingServices.length }}
                </span>
              </button>
            </div>

            <!-- ================= DANH SÁCH DỊCH VỤ ================= -->
            <!-- 1. TAB HOẠT ĐỘNG -->
            <div v-if="hasServices && serviceTab === 'active'" class="pt-1">
              <div v-if="activeServices.length" class="profile-service-list">
                <article v-for="service in activeServices" :key="service.id" class="profile-service-card">
                  <div class="profile-service-media" :class="{ 'has-image': usableImage(serviceImage(service, 'cover')) }">
                    <img v-if="usableImage(serviceImage(service, 'cover'))" :src="usableImage(serviceImage(service, 'cover'))" :alt="'Ảnh bìa ' + service.name" @error="markImageFailed(serviceImage(service, 'cover'))"/>
                    <component v-else :is="serviceIcon(service)" :size="40" :stroke-width="1.5"/>
                    <div v-if="usableImage(serviceImage(service, 'avatar'))" class="profile-service-avatar"><img :src="usableImage(serviceImage(service, 'avatar'))" :alt="'Ảnh đại diện ' + service.name" @error="markImageFailed(serviceImage(service, 'avatar'))"/></div>
                  </div>
                  <div class="profile-service-content">
                    <div class="profile-service-meta"><span class="profile-service-category"><component :is="serviceIcon(service)" :size="14"/>{{ service.categoryName || 'Dịch vụ' }}</span><span class="profile-service-status" :class="{ enabled: serviceEnabled(service) }"><span class="status-dot"/>{{ serviceStatus(service) }}</span></div>
                    <h3>{{ service.name }}</h3>
                    <p v-if="service.description" class="profile-service-description">{{ service.description }}</p>
                    <div class="profile-service-contact"><p v-if="service.address"><MapPin :size="16"/><span>{{ service.address }}</span></p><p v-if="service.phone"><Phone :size="16"/><span>{{ service.phone }}</span></p></div>
                    <div v-if="service.hasPendingRevision" class="profile-revision-note"><span><Clock :size="16"/>Có bản cập nhật chờ duyệt</span><button type="button" @click.stop="promptCancelService(service)">Hủy đề xuất</button></div>
                    <div
                      v-else-if="approvedServiceRejectionNotice(service)"
                      role="alert"
                      class="text-xs text-rose-700 dark:text-rose-400 mt-2 bg-rose-50 dark:bg-rose-950/40 p-2.5 rounded-md border border-rose-200 dark:border-rose-900/60 leading-relaxed"
                    >
                      <span class="font-bold">Lý do từ chối:</span> {{ approvedServiceRejectionNotice(service) }}
                    </div>
                    <label class="profile-serving-control"><span>Trạng thái phục vụ</span><select :aria-label="'Trạng thái phục vụ · '+service.name" :value="(service.status || 'OFFLINE').toUpperCase()" :disabled="service.isTogglingStatus || !serviceEnabled(service)" @change="updateServiceServingStatus(service,($event.target as HTMLSelectElement).value)"><option value="AVAILABLE">{{service.categorySlug==='an-uong'?'Có thể phục vụ ngay':'Có thể tiếp nhận'}}</option><option value="BUSY">{{service.categorySlug==='an-uong'?'Đông đúc · cần chờ':'Đang bận'}}</option><option value="PAUSED">Tạm dừng nhận yêu cầu</option><option value="OFFLINE" disabled>Offline</option></select></label>
                    <div class="profile-service-actions">
                      <button type="button" class="service-edit" @click="handleEditService(service.id)"><Pencil :size="16"/>Chỉnh sửa</button>
                      <router-link to="/"><ExternalLink :size="16"/>Xem bản đồ</router-link>
                      <button type="button" class="service-power" :disabled="service.isTogglingStatus" @click.stop="toggleServiceOperatingStatus(service)"><Power :size="16"/>{{ service.isTogglingStatus ? 'Đang cập nhật…' : serviceEnabled(service) ? 'Chuyển offline' : 'Bật trực tuyến' }}</button>
                    </div>
                  </div>
                </article>
              </div>

              <!-- Chưa có dịch vụ nào đã duyệt -->
              <div v-else class="border border-dashed border-[var(--border-subtle)] rounded-md p-8 text-center space-y-2">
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
                  class="group flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 p-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-hover)] transition-all cursor-pointer shadow-2xs"
                >
                  <div class="flex items-center gap-3.5 min-w-0 flex-1">
                    <div class="w-12 h-12 rounded-md overflow-hidden bg-[var(--bg-surface-subtle)] shrink-0 border border-[var(--border-subtle)] flex items-center justify-center">
                      <img v-if="usableImage(serviceImage(service, 'avatar'))" :src="usableImage(serviceImage(service, 'avatar'))" :alt="service.name" @error="markImageFailed(serviceImage(service, 'avatar'))" class="w-full h-full object-cover" />
                      <component v-else :is="serviceIcon(service)" class="w-6 h-6 text-[var(--text-muted)]" />
                    </div>

                    <div class="flex-1 min-w-0">
                      <div class="flex items-center gap-2">
                        <p class="font-bold text-sm text-[var(--text-main)] truncate group-hover:text-[var(--text-main)] transition-colors">
                          {{ service.name }}
                        </p>

                      </div>
                      <p class="text-xs text-[var(--text-muted)] mt-0.5 truncate">{{ service.address }}</p>

                      <!-- Lý do từ chối nếu có -->
                      <div
                        v-if="(service.approvalStatus === 'REJECTED' || service.approvalStatus === 'rejected') && service.rejectionReason"
                        class="text-xs text-rose-700 dark:text-rose-400 mt-2 bg-rose-50 dark:bg-rose-950/40 p-2.5 rounded-md border border-rose-200 dark:border-rose-900/60 leading-relaxed"
                      >
                        <span class="font-bold">Lý do từ chối:</span> {{ service.rejectionReason }}
                      </div>

                      <!-- Lý do đình chỉ nếu có -->
                      <div
                        v-if="(service.approvalStatus === 'SUSPENDED' || service.approvalStatus === 'suspended') && service.suspensionReason"
                        class="text-xs text-amber-700 dark:text-amber-300 mt-2 bg-amber-50 dark:bg-amber-950/40 p-2.5 rounded-md border border-amber-200 dark:border-amber-900/60 leading-relaxed"
                      >
                        <span class="font-bold">Lý do đình chỉ:</span> {{ service.suspensionReason }}
                        <span v-if="service.suspendedUntil"> (Hết hạn lúc: {{ new Date(service.suspendedUntil).toLocaleString('vi-VN') }})</span>
                      </div>
                      <!-- Thông báo bản cập nhật chờ duyệt -->
                      <div
                        v-if="service.hasPendingRevision && (service.approvalStatus === 'APPROVED' || service.approvalStatus === 'approved')"
                        class="text-xs text-teal-700 dark:text-teal-300 mt-2 bg-teal-50 dark:bg-teal-950/40 p-2.5 rounded-md border border-teal-200 dark:border-teal-900/60 leading-relaxed"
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
                      v-if="service.approvalStatus?.toUpperCase() !== 'SUSPENDED'"
                      type="button"
                      @click.stop="handleEditService(service.id)"
                      class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold text-[var(--text-main)] hover:bg-teal-50 dark:hover:bg-teal-950/40 border border-teal-200 dark:border-teal-900/60 transition cursor-pointer"
                      title="Chỉnh sửa hồ sơ"
                    >
                      <Pencil class="w-3.5 h-3.5" />
                      <span>Sửa</span>
                    </button>

                    <button
                      v-if="service.approvalStatus?.toUpperCase() !== 'SUSPENDED'"
                      type="button"
                      @click.stop="promptCancelService(service)"
                      class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 transition cursor-pointer"
                      title="Hủy yêu cầu xét duyệt"
                    >
                      <Trash2 class="w-3.5 h-3.5" />
                      <span>Hủy</span>
                    </button>
                  </div>
                </div>
              </div>

              <!-- Chưa có yêu cầu nào chờ duyệt -->
              <div v-else class="border border-dashed border-[var(--border-subtle)] rounded-md p-8 text-center space-y-2">
                <CheckCircle2 class="w-8 h-8 text-emerald-500 mx-auto opacity-70" />
                <p class="text-sm font-medium text-[var(--text-main)]">Không có yêu cầu nào đang chờ xét duyệt</p>
                <p class="text-xs text-[var(--text-muted)]">Tất cả các dịch vụ của bạn đã được duyệt hoặc chưa gửi yêu cầu mới.</p>
              </div>
            </div>

            <!-- 3. TRƯỜNG HỢP CHƯA CÓ DỊCH VỤ NÀO -->
            <div
              v-else-if="!hasServices"
              class="border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] rounded-md p-6 sm:p-8 text-center space-y-4"
            >
              <div class="w-12 h-12 rounded-md bg-[var(--bg-surface-subtle)] text-[var(--text-main)] flex items-center justify-center mx-auto">
                <Store class="w-6 h-6" />
              </div>

              <div class="max-w-md mx-auto space-y-1.5">
                <h3 class="text-sm sm:text-base font-bold text-[var(--text-main)]">
                  Chưa có dịch vụ
                </h3>
                <p class="text-xs text-[var(--text-muted)] leading-relaxed">
                  Đăng ký dịch vụ để hiển thị trên bản đồ sau khi được duyệt.
                </p>
              </div>

              <div class="pt-1">
                <button
                  type="button"
                  class="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)]  text-white text-sm font-semibold transition-all cursor-pointer shadow-xs"
                  @click="handleRegisterService"
                >
                  <Plus class="w-4 h-4" />
                  <span>Đăng ký dịch vụ</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </template>
    </main>
    <!-- ================= 3. MODALS TIỆN ÍCH ================= -->
    <!-- 3.1. MODAL CHỈNH SỬA THÔNG TIN CÁ NHÂN -->
    <!-- 3.1. MODAL CHỈNH SỬA THÔNG TIN CÁ NHÂN & TẢI ẢNH LÊN -->
    <div
      v-if="isEditProfileOpen"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50  animate-in fade-in duration-150 overflow-y-auto"
      @click.self="isEditProfileOpen = false"
    >
      <div role="dialog" aria-modal="true" aria-label="Sửa hồ sơ"
      class="account-dialog w-full max-w-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-md p-6 shadow-xl space-y-5 animate-in zoom-in-95 duration-150 my-6">
        <div class="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
          <div class="flex items-center gap-2">
            <Pencil class="w-4 h-4 text-[var(--text-main)]" />
            <h3 class="text-base font-bold text-[var(--text-main)]">Sửa hồ sơ</h3>
          </div>
          <button
            type="button"
            class="text-[var(--text-muted)] hover:text-[var(--text-main)] p-1 rounded-md hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
            aria-label="Đóng"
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
            <label for="field-editForm-fullName" class="text-xs font-semibold text-[var(--text-main)] block">
              Họ và tên <span class="text-[var(--color-danger)]">*</span>
            </label>
            <input
              id="field-editForm-fullName"
              v-model="editForm.fullName"
              type="text"
              required
              placeholder="Nhập họ và tên đầy đủ"
              class="w-full px-3.5 py-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] text-sm focus:outline-none focus:border-[#0F6E56] focus:ring-1 focus:ring-[#0F6E56] transition-all"
            />
          </div>

          <!-- Số điện thoại -->
          <div class="space-y-1.5">
            <label for="field-editForm-phone" class="text-xs font-semibold text-[var(--text-main)] block">
              Số điện thoại
            </label>
            <input
              id="field-editForm-phone"
              v-model="editForm.phone"
              type="tel"
              placeholder="Ví dụ: 0912345678"
              class="w-full px-3.5 py-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] text-sm focus:outline-none focus:border-[#0F6E56] focus:ring-1 focus:ring-[#0F6E56] transition-all"
            />
          </div>

          <!-- Ảnh đại diện Avatar -->
          <div class="space-y-2 p-3.5 rounded-md bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)]">
            <label class="text-xs font-semibold text-[var(--text-main)] block">
              Ảnh đại diện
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
                <div v-else class="text-base font-bold text-[var(--text-main)]">
                  {{ userInitial }}
                </div>
              </div>

              <!-- Nút tải ảnh hoặc xóa -->
              <div class="flex-1 space-y-1.5">
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    class="px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all"
                    @click="editAvatarFileInputRef?.click()"
                  >
                    <Upload class="w-3.5 h-3.5" />
                    <span>Tải ảnh từ máy</span>
                  </button>
                  <button
                    v-if="editModalAvatarPreview || editForm.avatarUrl"
                    type="button"
                    class="px-2.5 py-1.5 rounded-md text-xs font-semibold border border-[var(--border-subtle)] hover:bg-[var(--bg-surface)] text-[var(--color-danger)] transition-colors cursor-pointer"
                    title="Xóa ảnh đại diện"
                    @click="removeModalAvatar"
                  >
                    Xóa
                  </button>
                </div>
                <p v-if="editModalAvatarFile" class="text-xs text-emerald-800 dark:text-emerald-400 font-medium">
                  Đã chọn: {{ editModalAvatarFile.name }} (Chờ lưu)
                </p>
                <p v-else class="text-xs text-[var(--text-muted)]">
                  Chấp nhận JPG, PNG, WebP (Tối đa 5MB)
                </p>
              </div>
            </div>
            <!-- Nhập link URL nếu có -->
            <input
              aria-label="Liên kết ảnh đại diện"
              v-model="editForm.avatarUrl"
              type="url"
              placeholder="Hoặc nhập liên kết ảnh"
              class="w-full px-3 py-2 text-xs rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#0F6E56]"
            />
          </div>

          <!-- Ảnh bìa Background Cover -->
          <div class="space-y-2 p-3.5 rounded-md bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)]">
            <label class="text-xs font-semibold text-[var(--text-main)] block">
              Ảnh bìa
            </label>
            <!-- Khung xem trước tỷ lệ ngang -->
            <div class="relative h-24 w-full rounded-md overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center">
              <img
                v-if="editModalBgPreview || editForm.backgroundUrl"
                :src="resolveImageUrl(editModalBgPreview || editForm.backgroundUrl)"
                alt="Xem trước ảnh bìa"
                class="w-full h-full object-cover"
              />
              <div
                v-else
                class="w-full h-full flex items-center justify-center text-xs text-[var(--text-muted)] font-medium bg-[var(--bg-surface-subtle)]"
              >
                Chưa có ảnh bìa
              </div>
            </div>

            <div class="flex items-center justify-between gap-2 pt-1">
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  class="px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all"
                  @click="editBgFileInputRef?.click()"
                >
                  <Upload class="w-3.5 h-3.5" />
                  <span>Tải ảnh từ máy</span>
                </button>
                <button
                  v-if="editModalBgPreview || editForm.backgroundUrl"
                  type="button"
                  class="px-2.5 py-1.5 rounded-md text-xs font-semibold border border-[var(--border-subtle)] hover:bg-[var(--bg-surface)] text-[var(--color-danger)] transition-colors cursor-pointer"
                  title="Xóa ảnh bìa"
                  @click="removeModalBg"
                >
                  Xóa
                </button>
              </div>
              <p v-if="editModalBgFile" class="text-xs text-emerald-800 dark:text-emerald-400 font-medium truncate max-w-[200px]">
                Đã chọn: {{ editModalBgFile.name }}
              </p>
              <p v-else class="text-xs text-[var(--text-muted)]">
                Tối đa 5MB
              </p>
            </div>
            <!-- Nhập link URL nếu có -->
            <input
              aria-label="Liên kết ảnh bìa"
              v-model="editForm.backgroundUrl"
              type="url"
              placeholder="Hoặc nhập liên kết ảnh"
              class="w-full px-3 py-2 text-xs rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#0F6E56]"
            />
          </div>

          <div class="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              class="px-4 py-2 rounded-md border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-subtle)] text-[var(--text-main)] text-xs font-semibold transition-colors cursor-pointer"
              @click="isEditProfileOpen = false"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              :disabled="isSavingProfile"
              class="px-4 py-2 rounded-md bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold transition-all cursor-pointer shadow-xs disabled:opacity-50 flex items-center gap-1.5"
            >
              <span v-if="isSavingProfile" class="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>{{ isSavingProfile ? 'Đang lưu…' : 'Lưu thay đổi' }}</span>
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- 3.2. MODAL ĐỔI MẬT KHẨU -->
    <div
      v-if="isChangePasswordOpen"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50  animate-in fade-in duration-150"
      @click.self="isChangePasswordOpen = false"
    >
      <div role="dialog" aria-modal="true" aria-label="Đổi mật khẩu"
      class="account-dialog w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-md p-6 shadow-xl space-y-5 animate-in zoom-in-95 duration-150">
        <div class="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
          <div class="flex items-center gap-2">
            <KeyRound class="w-4 h-4 text-[var(--text-muted)]" />
            <h3 class="text-base font-bold text-[var(--text-main)]">Đổi mật khẩu</h3>
          </div>
          <button
            type="button"
            class="text-[var(--text-muted)] hover:text-[var(--text-main)] p-1 rounded-md hover:bg-[var(--bg-surface-subtle)] transition-colors cursor-pointer"
            aria-label="Đóng"
            @click="isChangePasswordOpen = false"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <form @submit.prevent="handleChangePassword" class="space-y-4">
          <!-- Mật khẩu hiện tại -->
          <div class="space-y-1.5">
            <label for="field-passwordForm-currentPassword" class="text-xs font-semibold text-[var(--text-main)] block">
              Mật khẩu hiện tại <span class="text-[var(--color-danger)]">*</span>
            </label>
            <div class="relative">
              <input
                id="field-passwordForm-currentPassword"
              v-model="passwordForm.currentPassword"
                :type="showCurrentPassword ? 'text' : 'password'"
                required
                placeholder="Nhập mật khẩu đang dùng"
                class="w-full px-3.5 py-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] text-sm focus:outline-none focus:border-[#0F6E56] focus:ring-1 focus:ring-[#0F6E56] transition-all pr-10"
              />
              <button
                type="button"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                :aria-label="showCurrentPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'"
                @click="showCurrentPassword = !showCurrentPassword"
              >
                <EyeOff v-if="showCurrentPassword" class="w-4 h-4" />
                <Eye v-else class="w-4 h-4" />
              </button>
            </div>
          </div>

          <!-- Mật khẩu mới -->
          <div class="space-y-1.5">
            <label for="field-passwordForm-newPassword" class="text-xs font-semibold text-[var(--text-main)] block">
              Mật khẩu mới <span class="text-[var(--color-danger)]">*</span>
            </label>
            <div class="relative">
              <input
                id="field-passwordForm-newPassword"
              v-model="passwordForm.newPassword"
                :type="showNewPassword ? 'text' : 'password'"
                required
                minlength="6"
                placeholder="Tối thiểu 6 ký tự"
                class="w-full px-3.5 py-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] text-sm focus:outline-none focus:border-[#0F6E56] focus:ring-1 focus:ring-[#0F6E56] transition-all pr-10"
              />
              <button
                type="button"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                :aria-label="showNewPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'"
                @click="showNewPassword = !showNewPassword"
              >
                <EyeOff v-if="showNewPassword" class="w-4 h-4" />
                <Eye v-else class="w-4 h-4" />
              </button>
            </div>
          </div>

          <!-- Xác nhận mật khẩu mới -->
          <div class="space-y-1.5">
            <label for="field-passwordForm-confirmPassword" class="text-xs font-semibold text-[var(--text-main)] block">
              Xác nhận mật khẩu mới <span class="text-[var(--color-danger)]">*</span>
            </label>
            <div class="relative">
              <input
                id="field-passwordForm-confirmPassword"
              v-model="passwordForm.confirmPassword"
                :type="showConfirmPassword ? 'text' : 'password'"
                required
                minlength="6"
                placeholder="Nhập lại mật khẩu mới"
                class="w-full px-3.5 py-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)] text-sm focus:outline-none focus:border-[#0F6E56] focus:ring-1 focus:ring-[#0F6E56] transition-all pr-10"
              />
              <button
                type="button"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                :aria-label="showConfirmPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'"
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
              class="px-4 py-2 rounded-md border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-subtle)] text-[var(--text-main)] text-xs font-semibold transition-colors cursor-pointer"
              @click="isChangePasswordOpen = false"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              :disabled="isSavingPassword"
              class="px-4 py-2 rounded-md bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold transition-all cursor-pointer shadow-xs disabled:opacity-50"
            >
              {{ isSavingPassword ? 'Đang cập nhật...' : 'Xác nhận đổi' }}
            </button>
          </div>
        </form>
      </div>
    </div>

    <!-- ACTION MODAL (Xác nhận Đăng xuất / Hủy yêu cầu / Thông báo thành công) -->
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

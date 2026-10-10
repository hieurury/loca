<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import {
  ArrowLeft,
  Mail,
  Phone,
  Calendar,
  Store,
  MapPin,
  LogOut,
  Sun,
  Moon,
  CheckCircle2,
  ExternalLink,
  Plus,
  Coffee,
  Clock,
  Pencil,
  Trash2,
} from 'lucide-vue-next'
import { useAuthStore } from '../store/auth.js'
import { useThemeStore } from '../store/theme.js'
import { serviceApiService } from '../services/service.service.js'
import ActionModal from '../ui/components/ActionModal.vue'

const router = useRouter()
const authStore = useAuthStore()
const themeStore = useThemeStore()

const isLoading = ref(true)
const notificationMessage = ref<string | null>(null)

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

function handleEditService(serviceId?: string) {
  if (serviceId) {
    router.push(`/services/register?edit=${serviceId}`)
  } else {
    router.push('/services/register')
  }
}

function promptCancelService(service: any) {
  modalState.value = {
    isOpen: true,
    type: 'danger',
    title: 'Hủy yêu cầu đăng ký dịch vụ',
    message: `Bạn có chắc chắn muốn hủy yêu cầu đăng ký cho cơ sở "${service.name}" không? Hồ sơ đang chờ xét duyệt sẽ bị xóa hoàn toàn khỏi hệ thống.`,
    confirmText: 'Xác nhận hủy yêu cầu',
    cancelText: 'Giữ lại',
    isLoading: false,
    targetServiceId: service.id,
    targetServiceName: service.name,
  }
}

async function handleModalConfirm() {
  if (!modalState.value.targetServiceId) {
    modalState.value.isOpen = false
    return
  }

  modalState.value.isLoading = true
  try {
    await serviceApiService.deleteService(modalState.value.targetServiceId)
    await authStore.refreshProfile()
    modalState.value = {
      isOpen: true,
      type: 'success',
      title: 'Đã hủy yêu cầu thành công',
      message: `Yêu cầu đăng ký cho cơ sở "${modalState.value.targetServiceName}" đã được hủy bỏ thành công.`,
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

function handleRegisterService() {
  router.push('/services/register')
}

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

const currentUser = computed(() => authStore.user)
const userServices = computed(() => authStore.user?.services || [])
const activeServices = computed(() => userServices.value.filter((s: any) => s.approvalStatus === 'APPROVED' || s.approvalStatus === 'approved'))
const pendingServices = computed(() => userServices.value.filter((s: any) =>
  s.approvalStatus === 'PENDING' || s.approvalStatus === 'pending' ||
  s.approvalStatus === 'REJECTED' || s.approvalStatus === 'rejected' ||
  s.approvalStatus === 'SUSPENDED' || s.approvalStatus === 'suspended'
))
const hasServices = computed(() => userServices.value.length > 0)
const hasPending = computed(() => pendingServices.value.length > 0)

// Tab trạng thái
const serviceTab = ref<'active' | 'pending'>('active')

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
    return 'Thành viên (Quản lý dịch vụ)'
  }
  return 'Thành viên tiêu chuẩn'
})

async function handleLogout() {
  await authStore.logout()
  router.push('/')
}
</script>

<template>
  <div class="min-h-screen w-full bg-[var(--bg-app)] text-[var(--text-main)] transition-colors duration-150 flex flex-col font-sans">
    <!-- ================= 1. HEADER ĐỒNG BỘ HỆ THỐNG ================= -->
    <header class="sticky top-0 z-40 w-full border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-md px-4 sm:px-8 transition-colors">
      <div class="max-w-4xl mx-auto h-16 flex items-center justify-between gap-4">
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
            <span class="text-base font-bold text-[var(--text-main)]">
              LOCA
            </span>
            <span class="text-[#0F6E56] font-extrabold text-base">.</span>
            <span class="text-xs font-medium text-[var(--text-muted)] ml-2 pl-2 border-l border-[var(--border-subtle)] hidden sm:inline">
              Hồ sơ cá nhân
            </span>
          </div>
        </router-link>

        <!-- Khu vực bên phải: Nút điều hướng & Thao tác tiện ích -->
        <div class="flex items-center gap-2 sm:gap-3">
          <!-- Nút quay lại bản đồ -->
          <router-link
            to="/"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] transition-all cursor-pointer"
          >
            <ArrowLeft class="w-4 h-4 text-[#0F6E56]" />
            <span>Về bản đồ</span>
          </router-link>

          <!-- Nút chuyển đổi Theme Sáng / Tối -->
          <button
            type="button"
            class="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] transition-colors cursor-pointer"
            :title="themeStore.isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'"
            @click="themeStore.toggleTheme"
          >
            <Sun v-if="themeStore.isDark" class="w-4 h-4 text-amber-400" />
            <Moon v-else class="w-4 h-4 text-[var(--text-muted)]" />
          </button>

          <!-- Nút Đăng xuất -->
          <button
            type="button"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 border border-transparent hover:border-rose-200 dark:hover:border-rose-900 transition-all cursor-pointer"
            @click="handleLogout"
          >
            <LogOut class="w-4 h-4" />
            <span class="hidden sm:inline">Đăng xuất</span>
          </button>
        </div>
      </div>
    </header>

    <!-- ================= 2. NỘI DUNG CHÍNH (THEME ĐỒNG BỘ, AVATAR TRÒN GÓC DƯỚI BANNER) ================= -->
    <main class="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-8">
      <!-- 2.1. THẺ HỒ SƠ CÁ NHÂN (VỚI BANNER VÀ AVATAR HÌNH TRÒN Ở GÓC DƯỚI BANNER) -->
      <section class="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-xl overflow-hidden transition-colors">
        <!-- Vùng Banner / Cover nền nhẹ nhàng tinh tế -->
        <div class="relative h-28 sm:h-36 w-full bg-[var(--bg-surface-subtle)] border-b border-[var(--border-subtle)] overflow-hidden">
          <!-- Họa tiết điểm tọa độ chấm bi nhẹ nhàng -->
          <div
            class="absolute inset-0 opacity-20 dark:opacity-15"
            style="background-image: radial-gradient(var(--text-muted) 1px, transparent 1px); background-size: 16px 16px;"
          />
          <!-- Badge thời gian tham gia ở góc trên phải của banner -->
          <div class="absolute top-3 right-3 sm:top-4 sm:right-4 flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-[var(--bg-surface)]/85 backdrop-blur-sm border border-[var(--border-subtle)] text-[var(--text-muted)] shadow-xs">
            <Calendar class="w-3.5 h-3.5 text-[#0F6E56]" />
            <span>Gia nhập {{ joinDateFormatted }}</span>
          </div>
        </div>

        <!-- Thân thẻ thông tin cá nhân -->
        <div class="px-5 sm:px-8 pb-6 sm:pb-8">
          <!-- Hàng Avatar: Hình tròn đặt ở góc dưới của banner gối lên thân thẻ -->
          <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 sm:-mt-14 mb-4">
            <!-- Vòng tròn Avatar ở 1 góc dưới -->
            <div class="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full border-4 border-[var(--bg-surface)] bg-[var(--bg-surface)] shadow-sm shrink-0 overflow-hidden">
              <img
                v-if="currentUser?.avatarUrl"
                :src="currentUser.avatarUrl"
                :alt="currentUser.fullName"
                class="w-full h-full rounded-full object-cover"
              />
              <div
                v-else
                class="w-full h-full rounded-full bg-[var(--bg-surface-subtle)] text-[var(--text-main)] flex items-center justify-center font-bold text-2xl sm:text-3xl select-none"
              >
                {{ userInitial }}
              </div>
            </div>

            <!-- Huy hiệu vai trò tài khoản -->
            <div class="flex items-center gap-2 self-start sm:self-end">
              <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-main)]">
                <span class="w-2 h-2 rounded-full bg-[#0F6E56]" />
                {{ roleText }}
              </span>
            </div>
          </div>

          <!-- Chi tiết thông tin người dùng -->
          <div class="space-y-3">
            <div>
              <h1 class="text-xl sm:text-2xl font-bold text-[var(--text-main)] tracking-tight">
                {{ currentUser?.fullName || 'Người dùng LOCA' }}
              </h1>
            </div>

            <!-- Danh sách thông tin liên hệ: icon + text màu theme -->
            <div class="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm text-[var(--text-muted)] pt-1">
              <div class="flex items-center gap-2">
                <Mail class="w-4 h-4 text-[#0F6E56] shrink-0" />
                <span class="text-[var(--text-main)]">{{ currentUser?.email || 'Chưa cập nhật email' }}</span>
              </div>

              <div class="flex items-center gap-2">
                <Phone class="w-4 h-4 text-[#0F6E56] shrink-0" />
                <span class="text-[var(--text-main)]">{{ currentUser?.phone || 'Chưa cập nhật số điện thoại' }}</span>
              </div>
            </div>

            <!-- Các trạng thái xác thực phẳng -->
            <div class="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-2 text-xs text-[var(--text-muted)]">
              <div
                v-if="currentUser?.emailVerifiedAt"
                class="inline-flex items-center gap-1.5 text-[var(--text-main)]"
              >
                <CheckCircle2 class="w-3.5 h-3.5 text-[#0F6E56] shrink-0" />
                <span>Email đã xác thực</span>
              </div>

              <div
                v-if="currentUser?.phoneVerifiedAt"
                class="inline-flex items-center gap-1.5 text-[var(--text-main)]"
              >
                <CheckCircle2 class="w-3.5 h-3.5 text-[#0F6E56] shrink-0" />
                <span>SĐT đã xác thực</span>
              </div>

              <div class="inline-flex items-center gap-1.5 text-[var(--text-main)]">
                <span class="w-1.5 h-1.5 rounded-full bg-[#0F6E56] shrink-0" />
                <span>Trạng thái hoạt động</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 2.2. KHỐI DỊCH VỤ CỦA TÔI -->
      <section class="space-y-3">
        <div class="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
          <div class="flex items-center gap-3">
            <h2 class="text-sm font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Dịch vụ của tôi
            </h2>
            <span v-if="hasServices" class="text-xs text-[var(--text-muted)] font-medium">
              {{ userServices.length }} dịch vụ
            </span>
          </div>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] hover:opacity-90 text-white text-xs sm:text-sm font-medium transition-all cursor-pointer shadow-xs"
            @click="handleRegisterService"
          >
            <Plus class="w-4 h-4" />
            <span>Đăng ký dịch vụ mới</span>
          </button>
        </div>

        <!-- Tabs: Hoạt động / Chờ duyệt -->
        <div v-if="hasServices" class="flex gap-1 p-1 bg-[var(--bg-surface-subtle)] rounded-lg w-fit">
          <button
            @click="serviceTab = 'active'"
            class="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-sm font-medium transition-all"
            :class="serviceTab === 'active'
              ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-sm'
              : 'text-[var(--text-muted)]'"
          >
            <CheckCircle2 class="w-3.5 h-3.5" />
            Hoạt động
            <span v-if="activeServices.length" class="ml-0.5 text-xs font-semibold text-[var(--color-primary)]">{{ activeServices.length }}</span>
          </button>
          <button
            @click="serviceTab = 'pending'"
            class="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-sm font-medium transition-all"
            :class="serviceTab === 'pending'
              ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-sm'
              : 'text-[var(--text-muted)]'"
          >
            <Clock class="w-3.5 h-3.5" />
            Chờ duyệt
            <span v-if="hasPending" class="ml-0.5 px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-300 text-xs font-semibold">{{ pendingServices.length }}</span>
          </button>
        </div>
        <!-- Tab Hoạt động -->
        <div v-if="hasServices && serviceTab === 'active'">
          <div v-if="activeServices.length" class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <article
              v-for="service in activeServices"
              :key="service.id"
              class="border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-hover)] rounded-xl overflow-hidden flex flex-col transition-all"
            >
              <!-- Ảnh bìa dịch vụ -->
              <div class="relative h-44 w-full bg-[var(--bg-surface-subtle)] border-b border-[var(--border-subtle)] overflow-hidden">
                <img
                  v-if="service.coverImageUrl"
                  :src="service.coverImageUrl"
                  :alt="service.name"
                  class="w-full h-full object-cover"
                />
                <div v-else class="w-full h-full flex items-center justify-center text-[var(--text-muted)]">
                  <Coffee class="w-10 h-10 stroke-[1.25]" />
                </div>
                <!-- Badge danh mục góc trên trái -->
                <span class="absolute top-3 left-3 px-2.5 py-1 rounded-md text-[11px] font-medium bg-[var(--bg-surface)] text-[var(--text-main)] border border-[var(--border-subtle)] shadow-xs">
                  {{ service.categoryName || 'Dịch vụ' }}
                </span>
                <!-- Trạng thái mở cửa góc trên phải -->
                <span class="absolute top-3 right-3 px-2.5 py-1 rounded-md text-[11px] font-medium bg-[var(--bg-surface)] text-[var(--text-main)] border border-[var(--border-subtle)] flex items-center gap-1.5 shadow-xs">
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
                        ? 'Đang hoạt động'
                        : (service.status === 'BUSY' || service.status === 'busy')
                        ? 'Đang bận'
                        : (service.status === 'PAUSED' || service.status === 'paused')
                        ? 'Tạm dừng'
                        : 'Đang đóng cửa'
                    }}
                  </span>
                </span>
              </div>
              <!-- Chi tiết dịch vụ -->
              <div class="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div class="space-y-1.5">
                  <h3 class="text-base font-bold text-[var(--text-main)]">{{ service.name }}</h3>
                  <p class="text-xs text-[var(--text-muted)] leading-relaxed line-clamp-2">{{ service.description }}</p>
                </div>
                <div class="space-y-1.5 pt-3 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                  <div class="flex items-start gap-2">
                     <MapPin class="w-3.5 h-3.5 text-[#0F6E56] shrink-0 mt-0.5" />
                    <span class="text-[var(--text-main)] leading-relaxed">{{ service.address }}</span>
                  </div>
                  <div v-if="service.phone" class="flex items-center gap-2">
                    <Phone class="w-3.5 h-3.5 text-[#0F6E56] shrink-0" />
                    <span class="text-[var(--text-main)]">{{ service.phone }}</span>
                  </div>
                </div>
                <div class="pt-2 flex items-center gap-2.5">
                  <router-link
                    to="/"
                    class="flex-1 py-2 px-3 rounded-lg bg-[#0F6E56] hover:bg-[#08503E] text-white font-medium text-xs text-center transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink class="w-3.5 h-3.5" />
                    <span>Xem trên bản đồ</span>
                  </router-link>
                  <button
                    type="button"
                    class="py-2 px-3.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-subtle)] text-[var(--text-main)] font-medium text-xs transition-colors cursor-pointer"
                    @click="handleEditService(service.id)"
                  >
                    Chỉnh sửa
                  </button>
                </div>
              </div>
            </article>
          </div>
          <div v-else class="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-xl p-8 text-center">
            <p class="text-sm text-[var(--text-muted)]">Chưa có dịch vụ nào được duyệt.</p>
          </div>
        </div>

        <!-- Tab Chờ duyệt / Từ chối / Đình chỉ -->
        <div v-if="hasServices && serviceTab === 'pending'">
          <div v-if="pendingServices.length" class="space-y-3">
            <div
              v-for="service in pendingServices"
              :key="service.id"
              @click="handleEditService(service.id)"
              class="group flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#0F6E56]/40 hover:shadow-xs transition-all cursor-pointer"
            >
              <div class="flex items-center gap-3.5 min-w-0 flex-1">
                <div class="w-14 h-14 rounded-lg overflow-hidden bg-[var(--bg-surface-subtle)] shrink-0 border border-[var(--border-subtle)]">
                  <img v-if="service.avatarUrl" :src="service.avatarUrl" :alt="service.name" class="w-full h-full object-cover" />
                  <Store v-else class="w-7 h-7 m-auto mt-3.5 text-[var(--text-muted)]" />
                </div>
                <div class="flex-1 min-w-0">
                  <div class="flex items-center gap-2">
                    <p class="font-semibold text-sm truncate group-hover:text-[#0F6E56] transition-colors">{{ service.name }}</p>
                    <span class="text-[11px] text-[var(--text-muted)] hidden sm:inline">(Nhấn để sửa)</span>
                  </div>
                  <p class="text-xs text-[var(--text-muted)] mt-0.5 truncate">{{ service.address }}</p>
                  <p v-if="(service.approvalStatus === 'REJECTED' || service.approvalStatus === 'rejected') && service.rejectionReason" class="text-xs text-red-600 dark:text-red-400 mt-1 bg-red-50 dark:bg-red-950/40 p-2 rounded border border-red-200 dark:border-red-900">
                    <span class="font-medium">Lý do từ chối:</span> {{ service.rejectionReason }}
                  </p>
                  <p v-if="(service.approvalStatus === 'SUSPENDED' || service.approvalStatus === 'suspended') && service.suspensionReason" class="text-xs text-rose-600 dark:text-rose-400 mt-1 bg-rose-50 dark:bg-rose-950/40 p-2 rounded border border-rose-200 dark:border-rose-900">
                    <span class="font-medium">Lý do đình chỉ:</span> {{ service.suspensionReason }}
                    <span v-if="service.suspendedUntil"> (Hết hạn lúc: {{ new Date(service.suspendedUntil).toLocaleString('vi-VN') }})</span>
                  </p>
                </div>
              </div>

              <div class="flex items-center gap-2.5 self-end sm:self-center shrink-0">
                <span
                  class="px-2.5 py-1 rounded-full text-xs font-medium"
                  :class="{
                    'bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60': service.approvalStatus === 'PENDING' || service.approvalStatus === 'pending',
                    'bg-red-100 dark:bg-red-900/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800/60': service.approvalStatus === 'REJECTED' || service.approvalStatus === 'rejected',
                    'bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60': service.approvalStatus === 'SUSPENDED' || service.approvalStatus === 'suspended',
                  }"
                >
                  {{
                    (service.approvalStatus === 'PENDING' || service.approvalStatus === 'pending')
                      ? 'Chờ duyệt'
                      : (service.approvalStatus === 'SUSPENDED' || service.approvalStatus === 'suspended')
                      ? 'Bị đình chỉ'
                      : 'Bị từ chối'
                  }}
                </span>

                <!-- Các nút hành động trực tiếp -->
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
          <div v-else class="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-xl p-8 text-center">
            <p class="text-sm text-[var(--text-muted)]">Không có dịch vụ nào đang chờ duyệt.</p>
          </div>
        </div>

        <!-- TRƯỜNG HỢP 2: CHƯA CÓ DỊCH VỤ -->
        <div
          v-else
          class="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-xl p-8 sm:p-12 text-center space-y-4 transition-colors"
        >
          <!-- Line icon đơn sắc trang nhã -->
          <div class="flex justify-center text-[var(--text-muted)]">
            <Store class="w-10 h-10 stroke-[1.25]" />
          </div>

          <div class="max-w-md mx-auto space-y-1.5">
            <h3 class="text-sm sm:text-base font-semibold text-[var(--text-main)]">
              Bạn chưa có dịch vụ nào trên bản đồ
            </h3>
            <p class="text-xs text-[var(--text-muted)] leading-relaxed">
              Tài khoản LOCA cho phép bạn mở rộng hồ sơ để trở thành nhà cung cấp dịch vụ địa phương bất cứ lúc nào mà không cần tạo tài khoản riêng.
            </p>
          </div>

          <div class="pt-2">
            <button
              type="button"
              class="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F6E56] hover:bg-[#08503E] text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer shadow-xs"
              @click="handleRegisterService"
            >
              <Plus class="w-4 h-4" />
              <span>Đăng ký dịch vụ mới</span>
            </button>
          </div>
        </div>
      </section>
    </main>

    <!-- Toast thông báo góc dưới màn hình -->
    <div
      v-if="notificationMessage"
      class="fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-lg bg-[var(--bg-surface)] text-[var(--text-main)] text-xs sm:text-sm border border-[var(--border-subtle)] shadow-lg flex items-center gap-2 animate-in fade-in duration-150"
    >
      <CheckCircle2 class="w-4 h-4 text-[#0F6E56] shrink-0" />
      <span>{{ notificationMessage }}</span>
    </div>

    <!-- Custom Modal Thông báo và Xác nhận hành động -->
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


<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import {
  ArrowLeft,
  Mail,
  Phone,
  ShieldCheck,
  Calendar,
  Store,
  MapPin,
  LogOut,
  Sun,
  Moon,
  Compass,
  CheckCircle2,
  ExternalLink,
  PlusCircle,
  Coffee,
} from 'lucide-vue-next'
import { useAuthStore } from '../store/auth.js'
import { useThemeStore } from '../store/theme.js'

const router = useRouter()
const authStore = useAuthStore()
const themeStore = useThemeStore()

const isLoading = ref(true)
const notificationMessage = ref<string | null>(null)

function showNotification(msg: string) {
  notificationMessage.value = msg
  setTimeout(() => {
    notificationMessage.value = null
  }, 3500)
}

function handleEditService() {
  showNotification('Chức năng chỉnh sửa thông tin dịch vụ sẽ được cập nhật trong phiên tiếp theo.')
}

function handleRegisterService() {
  showNotification('Hệ thống đang chuẩn bị mở cổng đăng ký dịch vụ trực tuyến. Vui lòng quay lại sau ít phút!')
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
const hasServices = computed(() => userServices.value.length > 0)

const joinDateFormatted = computed(() => {
  if (!currentUser.value?.createdAt) return '2026'
  const date = new Date(currentUser.value.createdAt)
  return `Tháng ${date.getMonth() + 1}, ${date.getFullYear()}`
})

const userInitial = computed(() => {
  if (!currentUser.value?.fullName) return 'U'
  return currentUser.value.fullName.trim().charAt(0).toUpperCase()
})

const roleBadgeLabel = computed(() => {
  if (currentUser.value?.role === 'provider' || hasServices.value) {
    return 'Nhà cung cấp dịch vụ'
  }
  if (currentUser.value?.role === 'admin') {
    return 'Quản trị viên hệ thống'
  }
  return 'Thành viên LOCA'
})

async function handleLogout() {
  await authStore.logout()
  router.push('/')
}
</script>

<template>
  <div class="min-h-screen w-full bg-(--bg-app) text-(--text-main) transition-colors duration-200 flex flex-col">
    <!-- ================= THANH ĐIỀU HƯỚNG ĐẦU TRANG ================= -->
    <header class="sticky top-0 z-40 w-full border-b border-(--border-subtle) bg-(--bg-surface)/80 backdrop-blur-md px-4 sm:px-8 py-3 transition-colors">
      <div class="max-w-5xl mx-auto flex items-center justify-between">
        <!-- Nút quay lại bản đồ -->
        <router-link
          to="/"
          class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-medium text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle) active:scale-95 transition-all"
        >
          <ArrowLeft class="w-4 h-4 text-[#0F6E56]" />
          <span>Về bản đồ LOCA</span>
        </router-link>

        <!-- Brand Center (Desktop/Tablet) -->
        <router-link to="/" class="hidden sm:flex items-center gap-2 select-none group">
          <div class="w-7 h-7 rounded-xl bg-linear-to-tr from-[#0F6E56] to-[#189877] flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
            <Compass class="w-4 h-4 text-white" />
          </div>
          <span class="text-base font-black tracking-wide">LOCA<span class="text-[#0F6E56]">.</span></span>
        </router-link>

        <!-- Công cụ góc phải: Đổi Theme & Đăng xuất -->
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="w-9 h-9 flex items-center justify-center rounded-xl text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle) active:scale-95 transition-all cursor-pointer"
            :title="themeStore.isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'"
            @click="themeStore.toggleTheme"
          >
            <Sun v-if="themeStore.isDark" class="w-4 h-4 text-amber-400" />
            <Moon v-else class="w-4 h-4 text-slate-600" />
          </button>

          <button
            type="button"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-medium text-rose-600 hover:text-rose-700 hover:bg-rose-500/10 active:scale-95 transition-all cursor-pointer"
            @click="handleLogout"
          >
            <LogOut class="w-4 h-4" />
            <span class="hidden sm:inline">Đăng xuất</span>
          </button>
        </div>
      </div>
    </header>

    <!-- ================= NỘI DUNG CHÍNH TRANG PROFILE ================= -->
    <main class="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-10 space-y-6">
      <!-- 1. KHỐI PROFILE HEADER (THÔNG TIN TỔNG QUAN) -->
      <section class="rounded-3xl border border-(--border-subtle) bg-(--bg-surface) p-6 sm:p-8 shadow-sm relative overflow-hidden transition-colors">
        <!-- Dải hoa văn trang trí nhẹ nhàng phía sau -->
        <div class="absolute -top-16 -right-16 w-56 h-56 rounded-full bg-[#0F6E56]/6 blur-2xl pointer-events-none" />

        <div class="flex flex-col sm:flex-row items-center sm:items-start gap-6 relative z-10 text-center sm:text-left">
          <!-- Avatar người dùng -->
          <div class="relative shrink-0">
            <img
              v-if="currentUser?.avatarUrl"
              :src="currentUser.avatarUrl"
              :alt="currentUser.fullName"
              class="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl object-cover ring-4 ring-[#0F6E56]/20 shadow-md"
            />
            <div
              v-else
              class="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-linear-to-tr from-[#0F6E56] to-[#148A6D] flex items-center justify-center text-white font-black text-3xl sm:text-4xl shadow-md"
            >
              {{ userInitial }}
            </div>

            <!-- Chấm trạng thái hoạt động -->
            <span
              class="absolute -bottom-1 -right-1 w-5 h-5 bg-emerald-500 rounded-full border-3 border-(--bg-surface) shadow-xs"
              title="Đang trực tuyến"
            />
          </div>

          <!-- Thông tin tiêu đề & Huy hiệu -->
          <div class="flex-1 min-w-0 space-y-2">
            <div class="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 justify-center sm:justify-start">
              <h1 class="text-2xl sm:text-3xl font-extrabold text-(--text-main) tracking-tight truncate">
                {{ currentUser?.fullName || 'Người dùng LOCA' }}
              </h1>

              <!-- Badge vai trò -->
              <span
                class="self-center sm:self-auto px-2.5 py-0.5 rounded-full text-xs font-semibold"
                :class="[
                  hasServices || currentUser?.role === 'provider'
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                    : 'bg-[#0F6E56]/15 text-[#0F6E56] border border-[#0F6E56]/30',
                ]"
              >
                {{ roleBadgeLabel }}
              </span>
            </div>

            <!-- Thông tin liên hệ nhanh -->
            <div class="flex flex-wrap items-center justify-center sm:justify-start gap-x-5 gap-y-2 text-xs sm:text-sm text-(--text-muted) pt-1">
              <span class="inline-flex items-center gap-1.5">
                <Mail class="w-4 h-4 text-[#0F6E56]" />
                <span>{{ currentUser?.email || 'Chưa có email' }}</span>
              </span>

              <span class="inline-flex items-center gap-1.5">
                <Phone class="w-4 h-4 text-[#0F6E56]" />
                <span>{{ currentUser?.phone || 'Chưa cập nhật SĐT' }}</span>
              </span>

              <span class="inline-flex items-center gap-1.5">
                <Calendar class="w-4 h-4 text-(--text-muted)" />
                <span>Tham gia từ {{ joinDateFormatted }}</span>
              </span>
            </div>

            <!-- Dãy huy hiệu xác thực -->
            <div class="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-2">
              <div
                v-if="currentUser?.emailVerifiedAt"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
              >
                <CheckCircle2 class="w-3.5 h-3.5" />
                <span>Email đã xác thực</span>
              </div>

              <div
                v-if="currentUser?.phoneVerifiedAt"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
              >
                <CheckCircle2 class="w-3.5 h-3.5" />
                <span>SĐT đã xác thực</span>
              </div>

              <div
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20"
              >
                <ShieldCheck class="w-3.5 h-3.5" />
                <span>Tài khoản chính thức</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 2. KHỐI DỊCH VỤ CỦA TÔI (MY SERVICES) -->
      <section class="space-y-4">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <Store class="w-5 h-5 text-[#0F6E56]" />
            <h2 class="text-lg sm:text-xl font-bold text-(--text-main)">
              Dịch vụ của tôi
            </h2>
          </div>
          <span class="text-xs text-(--text-muted)">
            {{ hasServices ? `${userServices.length} dịch vụ đang hoạt động` : 'Chưa có dịch vụ' }}
          </span>
        </div>

        <!-- TRƯỜNG HỢP A: NGƯỜI DÙNG CÓ DỊCH VỤ (NHÀ CUNG CẤP CÀ PHÊ) -->
        <div v-if="hasServices" class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <article
            v-for="service in userServices"
            :key="service.id"
            class="rounded-3xl border border-(--border-subtle) bg-(--bg-surface) overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col"
          >
            <!-- Ảnh bìa dịch vụ -->
            <div class="relative h-44 w-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <img
                v-if="service.coverImageUrl"
                :src="service.coverImageUrl"
                :alt="service.name"
                class="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
              />
              <div v-else class="w-full h-full flex items-center justify-center text-(--text-muted)">
                <Coffee class="w-12 h-12 stroke-[1.5]" />
              </div>

              <!-- Badge danh mục dịch vụ góc trên trái -->
              <span class="absolute top-3 left-3 px-3 py-1 rounded-xl text-xs font-semibold bg-white/90 dark:bg-slate-900/90 text-[#0F6E56] shadow-sm backdrop-blur-md border border-white/20">
                {{ service.categoryName || 'Cà phê & Đồ uống' }}
              </span>

              <!-- Badge trạng thái hoạt động góc trên phải -->
              <span class="absolute top-3 right-3 px-2.5 py-1 rounded-xl text-xs font-semibold bg-emerald-500 text-white shadow-sm flex items-center gap-1.5">
                <span class="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                <span>{{ service.status === 'available' ? 'Đang mở cửa' : 'Tạm nghỉ' }}</span>
              </span>
            </div>

            <!-- Nội dung chi tiết dịch vụ -->
            <div class="p-5 flex-1 flex flex-col justify-between space-y-4">
              <div class="space-y-2">
                <h3 class="text-lg font-bold text-(--text-main) leading-snug">
                  {{ service.name }}
                </h3>
                <p class="text-xs sm:text-sm text-(--text-muted) line-clamp-2 leading-relaxed">
                  {{ service.description }}
                </p>
              </div>

              <!-- Thông tin liên hệ & Địa chỉ -->
              <div class="space-y-2 pt-2 border-t border-(--border-subtle) text-xs text-(--text-muted)">
                <div class="flex items-start gap-2">
                  <MapPin class="w-4 h-4 text-[#0F6E56] shrink-0 mt-0.5" />
                  <span class="leading-relaxed">{{ service.address }}</span>
                </div>
                <div v-if="service.phone" class="flex items-center gap-2">
                  <Phone class="w-4 h-4 text-[#0F6E56] shrink-0" />
                  <span>{{ service.phone }}</span>
                </div>
              </div>

              <!-- Thanh thao tác dịch vụ -->
              <div class="pt-2 flex items-center gap-2">
                <router-link
                  to="/"
                  class="flex-1 py-2 px-3 rounded-xl bg-[#0F6E56] hover:bg-[#08503E] active:scale-98 text-white font-semibold text-xs shadow-xs transition-all text-center flex items-center justify-center gap-1.5"
                >
                  <ExternalLink class="w-3.5 h-3.5" />
                  <span>Xem trên bản đồ</span>
                </router-link>

                <button
                  type="button"
                  class="py-2 px-3 rounded-xl bg-(--bg-surface-subtle) hover:bg-(--bg-app) text-(--text-main) border border-(--border-subtle) font-medium text-xs transition-all cursor-pointer"
                  @click="handleEditService"
                >
                  Chỉnh sửa
                </button>
              </div>
            </div>
          </article>
        </div>

        <!-- TRƯỜNG HỢP B: NGƯỜI DÙNG BÌNH THƯỜNG (CHƯA ĐĂNG KÝ DỊCH VỤ NÀO) -->
        <div
          v-else
          class="rounded-3xl border border-dashed border-(--border-subtle) bg-(--bg-surface-subtle)/50 p-6 sm:p-10 text-center space-y-4"
        >
          <div class="w-14 h-14 mx-auto rounded-2xl bg-[#0F6E56]/10 flex items-center justify-center text-[#0F6E56]">
            <Store class="w-7 h-7" />
          </div>

          <div class="max-w-md mx-auto space-y-1.5">
            <h3 class="text-base sm:text-lg font-bold text-(--text-main)">
              Bạn chưa có dịch vụ nào trên bản đồ
            </h3>
            <p class="text-xs sm:text-sm text-(--text-muted) leading-relaxed">
              Mọi tài khoản LOCA đều có thể kích hoạt hồ sơ nhà cung cấp dịch vụ bất cứ lúc nào mà không cần tạo tài khoản riêng. Bạn có thể mở quán cà phê, tiệm sửa xe, cửa hàng tạp hóa hoặc cung cấp dịch vụ lưu động.
            </p>
          </div>

          <div class="pt-2">
            <button
              type="button"
              class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F6E56] hover:bg-[#08503E] active:scale-98 text-white font-semibold text-xs sm:text-sm shadow-sm transition-all cursor-pointer"
              @click="handleRegisterService"
            >
              <PlusCircle class="w-4 h-4" />
              <span>Kích hoạt hồ sơ nhà cung cấp dịch vụ</span>
            </button>
          </div>
        </div>
      </section>

      <!-- Toast thông báo nhanh -->
      <Transition name="loca-popover-fade">
        <div
          v-if="notificationMessage"
          class="fixed bottom-6 right-6 z-50 p-4 rounded-2xl bg-[#0F6E56] text-white text-xs sm:text-sm shadow-2xl flex items-center gap-2 max-w-sm animate-in fade-in slide-in-from-bottom-2 duration-200"
        >
          <CheckCircle2 class="w-4 h-4 shrink-0" />
          <span>{{ notificationMessage }}</span>
        </div>
      </Transition>

      <!-- 3. KHỐI CÀI ĐẶT & THÔNG TIN HỆ THỐNG -->
      <section class="rounded-3xl border border-(--border-subtle) bg-(--bg-surface) p-6 shadow-sm space-y-4 transition-colors">
        <h2 class="text-base sm:text-lg font-bold text-(--text-main)">
          Cài đặt tài khoản & Bảo mật
        </h2>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
          <div class="p-3.5 rounded-2xl bg-(--bg-surface-subtle) border border-(--border-subtle) flex items-center justify-between">
            <div class="space-y-0.5">
              <span class="font-medium text-(--text-main) block">Trạng thái bảo vệ tài khoản</span>
              <span class="text-xs text-(--text-muted)">Chống Brute Force 5 lần sai mật khẩu</span>
            </div>
            <span class="px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              Đang bảo vệ
            </span>
          </div>

          <div class="p-3.5 rounded-2xl bg-(--bg-surface-subtle) border border-(--border-subtle) flex items-center justify-between">
            <div class="space-y-0.5">
              <span class="font-medium text-(--text-main) block">Mã định danh người dùng (UUID)</span>
              <span class="text-[11px] font-mono text-(--text-muted) truncate max-w-45">
                {{ currentUser?.id }}
              </span>
            </div>
          </div>
        </div>
      </section>
    </main>
  </div>
</template>

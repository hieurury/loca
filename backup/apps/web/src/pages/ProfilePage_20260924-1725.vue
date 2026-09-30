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
  Compass,
  CheckCircle2,
  ExternalLink,
  Plus,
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
  showNotification('Hệ thống đang chuẩn bị mở cổng đăng ký dịch vụ trực tuyến.')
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

const roleText = computed(() => {
  if (currentUser.value?.role === 'provider' || hasServices.value) {
    return 'Nhà cung cấp dịch vụ'
  }
  if (currentUser.value?.role === 'admin') {
    return 'Quản trị viên'
  }
  return 'Thành viên tiêu chuẩn'
})

async function handleLogout() {
  await authStore.logout()
  router.push('/')
}
</script>

<template>
  <div class="min-h-screen w-full bg-[#FAFAFA] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 transition-colors duration-150 flex flex-col font-sans">
    <!-- ================= 1. HEADER TRANG (ĐƠN GIẢN, PHẲNG, VIỀN 1PX) ================= -->
    <header class="w-full border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F17] px-4 sm:px-8 py-3 transition-colors">
      <div class="max-w-4xl mx-auto flex items-center justify-between">
        <!-- Nút quay lại bản đồ -->
        <router-link
          to="/"
          class="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          <ArrowLeft class="w-4 h-4 text-[#0F6E56]" />
          <span>Về bản đồ LOCA</span>
        </router-link>

        <!-- Brand Center -->
        <router-link to="/" class="flex items-center gap-1.5 select-none">
          <div class="w-6 h-6 rounded-md bg-[#0F6E56] flex items-center justify-center text-white">
            <Compass class="w-3.5 h-3.5" />
          </div>
          <span class="text-sm font-bold tracking-tight">LOCA<span class="text-[#0F6E56]">.</span></span>
        </router-link>

        <!-- Công cụ góc phải -->
        <div class="flex items-center gap-3">
          <button
            type="button"
            class="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            :title="themeStore.isDark ? 'Giao diện Sáng' : 'Giao diện Tối'"
            @click="themeStore.toggleTheme"
          >
            <Sun v-if="themeStore.isDark" class="w-4 h-4 text-amber-400" />
            <Moon v-else class="w-4 h-4 text-slate-600" />
          </button>

          <button
            type="button"
            class="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
            @click="handleLogout"
          >
            <LogOut class="w-4 h-4" />
            <span class="hidden sm:inline">Đăng xuất</span>
          </button>
        </div>
      </div>
    </header>

    <!-- ================= NỘI DUNG CHÍNH (FLAT / MINIMALIST) ================= -->
    <main class="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-8 py-8 sm:py-12 space-y-10">
      <!-- 2. KHỐI THÔNG TIN CÁ NHÂN (BORDER 1PX, KHÔNG SHADOW, KHÔNG GRADIENT) -->
      <section class="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] rounded-md p-6 sm:p-8 transition-colors">
        <div class="flex flex-col sm:flex-row items-center sm:items-start gap-6 text-center sm:text-left">
          <!-- Avatar: Vuông hoặc tròn viền mảnh 1px, không viền màu, không dot nổi bật -->
          <div class="relative shrink-0">
            <img
              v-if="currentUser?.avatarUrl"
              :src="currentUser.avatarUrl"
              :alt="currentUser.fullName"
              class="w-20 h-20 rounded-md object-cover border border-slate-200 dark:border-slate-700"
            />
            <div
              v-else
              class="w-20 h-20 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-300 font-bold text-2xl"
            >
              {{ userInitial }}
            </div>
          </div>

          <!-- Thông tin chính -->
          <div class="flex-1 min-w-0 space-y-3">
            <div>
              <h1 class="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                {{ currentUser?.fullName || 'Người dùng LOCA' }}
              </h1>
              <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {{ roleText }}
              </p>
            </div>

            <!-- Nhóm thông tin liên hệ: text + icon đơn sắc -->
            <div class="flex flex-wrap items-center justify-center sm:justify-start gap-x-6 gap-y-2 text-xs text-slate-600 dark:text-slate-300 pt-1">
              <div class="flex items-center gap-1.5">
                <Mail class="w-3.5 h-3.5 text-slate-400" />
                <span>{{ currentUser?.email || 'Chưa cập nhật email' }}</span>
              </div>

              <div class="flex items-center gap-1.5">
                <Phone class="w-3.5 h-3.5 text-slate-400" />
                <span>{{ currentUser?.phone || 'Chưa cập nhật số điện thoại' }}</span>
              </div>

              <div class="flex items-center gap-1.5 text-slate-400">
                <Calendar class="w-3.5 h-3.5" />
                <span>Tham gia {{ joinDateFormatted }}</span>
              </div>
            </div>

            <!-- Nhóm trạng thái xác thực: dùng chấm màu nhỏ + text, bỏ nền pill pastel -->
            <div class="flex flex-wrap items-center justify-center sm:justify-start gap-x-5 gap-y-1.5 pt-2 text-xs">
              <div
                v-if="currentUser?.emailVerifiedAt"
                class="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300"
              >
                <span class="w-1.5 h-1.5 rounded-full bg-[#0F6E56]" />
                <span>Email đã xác thực</span>
              </div>

              <div
                v-if="currentUser?.phoneVerifiedAt"
                class="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300"
              >
                <span class="w-1.5 h-1.5 rounded-full bg-[#0F6E56]" />
                <span>SĐT đã xác thực</span>
              </div>

              <div class="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span class="w-1.5 h-1.5 rounded-full bg-[#0F6E56]" />
                <span>Trạng thái hoạt động</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 3. KHỐI DỊCH VỤ CỦA TÔI -->
      <section class="space-y-3">
        <div class="flex items-center justify-between pb-1 border-b border-slate-200 dark:border-slate-800">
          <h2 class="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Dịch vụ của tôi
          </h2>
          <span class="text-xs text-slate-400">
            {{ hasServices ? `${userServices.length} dịch vụ` : '0 dịch vụ' }}
          </span>
        </div>

        <!-- TH 1: ĐÃ CÓ DỊCH VỤ (NHÀ CUNG CẤP CÀ PHÊ) - THIẾT KẾ PHẲNG, VIỀN MẢNH 1PX -->
        <div v-if="hasServices" class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <article
            v-for="service in userServices"
            :key="service.id"
            class="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] rounded-md overflow-hidden flex flex-col"
          >
            <!-- Ảnh bìa dịch vụ -->
            <div class="relative h-40 w-full bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-800 overflow-hidden">
              <img
                v-if="service.coverImageUrl"
                :src="service.coverImageUrl"
                :alt="service.name"
                class="w-full h-full object-cover"
              />
              <div v-else class="w-full h-full flex items-center justify-center text-slate-400">
                <Coffee class="w-10 h-10 stroke-[1.25]" />
              </div>

              <!-- Badge vuông viền mảnh góc trên trái -->
              <span class="absolute top-2.5 left-2.5 px-2 py-0.5 rounded text-[11px] font-medium bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700">
                {{ service.categoryName || 'Cà phê & Đồ uống' }}
              </span>

              <!-- Trạng thái mở cửa góc trên phải: chấm nhỏ + text -->
              <span class="absolute top-2.5 right-2.5 px-2 py-0.5 rounded text-[11px] font-medium bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 flex items-center gap-1.5">
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span>{{ service.status === 'available' ? 'Đang mở cửa' : 'Tạm nghỉ' }}</span>
              </span>
            </div>

            <!-- Chi tiết dịch vụ -->
            <div class="p-5 flex-1 flex flex-col justify-between space-y-4">
              <div class="space-y-1.5">
                <h3 class="text-base font-bold text-slate-900 dark:text-slate-100">
                  {{ service.name }}
                </h3>
                <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                  {{ service.description }}
                </p>
              </div>

              <!-- Địa chỉ & Điện thoại -->
              <div class="space-y-1.5 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-600 dark:text-slate-400">
                <div class="flex items-start gap-2">
                  <MapPin class="w-3.5 h-3.5 text-[#0F6E56] shrink-0 mt-0.5" />
                  <span class="leading-relaxed">{{ service.address }}</span>
                </div>
                <div v-if="service.phone" class="flex items-center gap-2">
                  <Phone class="w-3.5 h-3.5 text-[#0F6E56] shrink-0" />
                  <span>{{ service.phone }}</span>
                </div>
              </div>

              <!-- Nút hành động: style flat nền đặc / viền phẳng, bo góc 4-6px -->
              <div class="pt-2 flex items-center gap-2">
                <router-link
                  to="/"
                  class="flex-1 py-2 px-3 rounded-md bg-[#0F6E56] hover:bg-[#0c5945] text-white font-medium text-xs text-center transition-colors flex items-center justify-center gap-1.5"
                >
                  <ExternalLink class="w-3.5 h-3.5" />
                  <span>Xem trên bản đồ</span>
                </router-link>

                <button
                  type="button"
                  class="py-2 px-3 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium text-xs transition-colors cursor-pointer"
                  @click="handleEditService"
                >
                  Chỉnh sửa
                </button>
              </div>
            </div>
          </article>
        </div>

        <!-- TH 2: CHƯA CÓ DỊCH VỤ (USER TIÊU CHUẨN) - MINH HỌA LINE ICON ĐƠN SẮC, NÚT NỀN ĐẶC FLAT -->
        <div
          v-else
          class="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] rounded-md p-8 sm:p-12 text-center space-y-4"
        >
          <!-- Line icon đơn sắc, không khung tròn nền xám -->
          <div class="flex justify-center text-slate-400 dark:text-slate-500">
            <Store class="w-10 h-10 stroke-[1.25]" />
          </div>

          <div class="max-w-md mx-auto space-y-1">
            <h3 class="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
              Bạn chưa có dịch vụ nào trên bản đồ
            </h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Tài khoản LOCA cho phép bạn mở rộng hồ sơ để trở thành nhà cung cấp dịch vụ địa phương bất cứ lúc nào mà không cần tạo tài khoản riêng.
            </p>
          </div>

          <div class="pt-2">
            <!-- Nút style flat: nền đặc, không bo tròn lớn (4-6px), không icon nổi, hover đổi độ đậm màu -->
            <button
              type="button"
              class="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#0F6E56] hover:bg-[#0c5945] text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer"
              @click="handleRegisterService"
            >
              <Plus class="w-4 h-4" />
              <span>Kích hoạt hồ sơ nhà cung cấp dịch vụ</span>
            </button>
          </div>
        </div>
      </section>

      <!-- 4. KHỐI CÀI ĐẶT & BẢO MẬT (DẠNG DANH SÁCH CÓ ĐƯỜNG KẺ NGANG DIVIDE-Y) -->
      <section class="space-y-3">
        <h2 class="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 pb-1 border-b border-slate-200 dark:border-slate-800">
          Cài đặt tài khoản & Bảo mật
        </h2>

        <!-- Danh sách có đường kẻ ngang phân cách, không dùng 2 khung nền xám riêng biệt -->
        <div class="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] rounded-md overflow-hidden">
          <!-- Mục 1: Trạng thái bảo vệ -->
          <div class="p-4 sm:p-5 flex items-center justify-between">
            <div class="space-y-0.5">
              <span class="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 block">
                Trạng thái bảo vệ tài khoản
              </span>
              <span class="text-xs text-slate-500 dark:text-slate-400">
                Tự động khóa 15 phút nếu nhập sai mật khẩu 5 lần liên tiếp
              </span>
            </div>

            <!-- Chấm màu nhỏ + text, bỏ nền pill -->
            <div class="flex items-center gap-1.5 text-xs font-medium text-[#0F6E56] shrink-0">
              <span class="w-1.5 h-1.5 rounded-full bg-[#0F6E56]" />
              <span>Đang bảo vệ</span>
            </div>
          </div>

          <!-- Mục 2: Mã định danh UUID -->
          <div class="p-4 sm:p-5 flex items-center justify-between border-t border-slate-200 dark:border-slate-800">
            <div class="space-y-0.5">
              <span class="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 block">
                Mã định danh người dùng (UUID)
              </span>
              <span class="text-xs text-slate-500 dark:text-slate-400">
                Khóa nhận diện duy nhất trên hệ thống cơ sở dữ liệu LOCA
              </span>
            </div>

            <span class="text-xs font-mono text-slate-600 dark:text-slate-400 shrink-0">
              {{ currentUser?.id }}
            </span>
          </div>
        </div>
      </section>
    </main>

    <!-- Toast thông báo phẳng, đơn giản góc dưới màn hình -->
    <div
      v-if="notificationMessage"
      class="fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-md bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs sm:text-sm border border-slate-800 dark:border-slate-200 flex items-center gap-2 animate-in fade-in duration-150"
    >
      <CheckCircle2 class="w-4 h-4 text-[#0F6E56] shrink-0" />
      <span>{{ notificationMessage }}</span>
    </div>
  </div>
</template>

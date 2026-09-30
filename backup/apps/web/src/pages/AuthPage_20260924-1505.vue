<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  Mail,
  Lock,
  User,
  Phone,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Compass,
  Sparkles,
  Sun,
  Moon,
} from 'lucide-vue-next'
import { useAuthStore } from '../store/auth.js'
import { useThemeStore } from '../store/theme.js'
import AuthMapPanel from '../ui/components/AuthMapPanel.vue'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const themeStore = useThemeStore()

// Xác định tab hiện tại dựa trên route hoặc query param
type AuthTab = 'login' | 'register'
const currentTab = ref<AuthTab>('login')

function syncTabFromRoute() {
  if (route.path.includes('register') || route.query.tab === 'register') {
    currentTab.value = 'register'
  } else {
    currentTab.value = 'login'
  }
}

onMounted(() => {
  syncTabFromRoute()
})

watch(
  () => [route.path, route.query.tab],
  () => {
    syncTabFromRoute()
  },
)

function switchTab(tab: AuthTab) {
  currentTab.value = tab
  localError.value = null
  successMessage.value = null
  router.replace({ path: tab === 'login' ? '/login' : '/register' })
}

const showPassword = ref(false)
const localError = ref<string | null>(null)
const successMessage = ref<string | null>(null)

// Form states
const loginForm = reactive({
  identifier: '',
  password: '',
})

const registerForm = reactive({
  fullName: '',
  email: '',
  phone: '',
  password: '',
})

async function handleLogin() {
  if (!loginForm.identifier.trim()) {
    localError.value = 'Vui lòng nhập email hoặc số điện thoại'
    return
  }
  if (!loginForm.password) {
    localError.value = 'Vui lòng nhập mật khẩu'
    return
  }

  localError.value = null
  try {
    await authStore.login({
      identifier: loginForm.identifier.trim(),
      password: loginForm.password,
    })
    successMessage.value = 'Đăng nhập thành công! Đang chuyển hướng...'
    setTimeout(() => {
      const redirect = (route.query.redirect as string) || '/'
      router.push(redirect)
    }, 600)
  } catch (err: any) {
    localError.value = err.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại tài khoản hoặc mật khẩu.'
  }
}

async function handleRegister() {
  if (!registerForm.fullName.trim()) {
    localError.value = 'Vui lòng nhập họ và tên'
    return
  }
  if (!registerForm.email.trim()) {
    localError.value = 'Vui lòng nhập địa chỉ email hợp lệ'
    return
  }
  if (!registerForm.password || registerForm.password.length < 6) {
    localError.value = 'Mật khẩu phải có tối thiểu 6 ký tự'
    return
  }

  localError.value = null
  try {
    await authStore.register({
      fullName: registerForm.fullName.trim(),
      email: registerForm.email.trim(),
      phone: registerForm.phone.trim() || undefined,
      password: registerForm.password,
    })
    successMessage.value = 'Đăng ký tài khoản thành công! Đang khởi tạo phiên làm việc...'
    setTimeout(() => {
      router.push('/')
    }, 800)
  } catch (err: any) {
    localError.value = err.message || 'Đăng ký thất bại. Vui lòng thử lại.'
  }
}

const displayError = computed(() => localError.value || authStore.errorMessage)
</script>

<template>
  <main class="min-h-screen w-full flex flex-col lg:flex-row bg-(--bg-app) text-(--text-main) transition-colors duration-200">
    <!-- ================= CỘT TRÁI: BẢN ĐỒ HOẠT CẢNH (DESKTOP ONLY) ================= -->
    <section class="hidden lg:flex lg:w-1/2 xl:w-5/12 relative overflow-hidden select-none">
      <!-- Goong Map thực - chiếm toàn bộ cột, không overlay -->
      <AuthMapPanel class="absolute inset-0 w-full h-full" />
    </section>


    <!-- ================= CỘT PHẢI: KHUNG ĐĂNG NHẬP / ĐĂNG KÝ (DÀNH CHO MỌI THIẾT BỊ) ================= -->
    <section class="flex-1 flex flex-col justify-between p-4 sm:p-8 lg:p-12 xl:p-16 max-w-2xl mx-auto w-full">
      <!-- Thanh công cụ phía trên: Nút quay lại bản đồ & Đổi Theme -->
      <div class="flex items-center justify-between w-full mb-6 sm:mb-10">
        <router-link
          to="/"
          class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-medium text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle) active:scale-95 transition-all"
        >
          <ArrowLeft class="w-4 h-4 text-[#0F6E56]" />
          <span>Về bản đồ LOCA</span>
        </router-link>

        <button
          type="button"
          class="w-9 h-9 flex items-center justify-center rounded-xl text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle) active:scale-95 transition-all cursor-pointer"
          :title="themeStore.isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'"
          @click="themeStore.toggleTheme"
        >
          <Sun v-if="themeStore.isDark" class="w-4 h-4 text-amber-400" />
          <Moon v-else class="w-4 h-4 text-slate-600" />
        </button>
      </div>

      <!-- Nội dung form xác thực -->
      <div class="w-full max-w-md mx-auto my-auto">
        <!-- Logo hiển thị trên Mobile (Ẩn trên desktop vì cột trái đã có) -->
        <div class="lg:hidden flex items-center justify-center gap-2 mb-6">
          <div class="w-9 h-9 rounded-2xl bg-linear-to-tr from-[#0F6E56] to-[#189877] flex items-center justify-center shadow-md">
            <Compass class="w-5 h-5 text-white" />
          </div>
          <span class="text-xl font-black text-(--text-main) tracking-wide">LOCA<span class="text-[#0F6E56]">.</span></span>
        </div>

        <!-- Tiêu đề trang -->
        <div class="text-center sm:text-left mb-6">
          <h2 class="text-2xl sm:text-3xl font-bold text-(--text-main) tracking-tight">
            {{ currentTab === 'login' ? 'Đăng nhập' : 'Tạo tài khoản mới' }}
          </h2>
          <p class="text-xs sm:text-sm text-(--text-muted) mt-1.5">
            {{
              currentTab === 'login'
                ? 'Nhập thông tin tài khoản để truy cập tiện ích LOCA'
                : 'Trải nghiệm tìm kiếm và định vị dịch vụ địa phương thông minh'
            }}
          </p>
        </div>

        <!-- Bộ chuyển đổi Tab (Đăng nhập / Đăng ký) -->
        <div class="flex p-1 mb-6 rounded-xl bg-(--bg-surface-subtle) border border-(--border-subtle)">
          <button
            type="button"
            class="flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer text-center"
            :class="[
              currentTab === 'login'
                ? 'bg-white dark:bg-slate-800 text-[#0F6E56] shadow-2xs font-bold'
                : 'text-(--text-muted) hover:text-(--text-main)',
            ]"
            @click="switchTab('login')"
          >
            Đăng nhập
          </button>
          <button
            type="button"
            class="flex-1 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer text-center"
            :class="[
              currentTab === 'register'
                ? 'bg-white dark:bg-slate-800 text-[#0F6E56] shadow-2xs font-bold'
                : 'text-(--text-muted) hover:text-(--text-main)',
            ]"
            @click="switchTab('register')"
          >
            Đăng ký
          </button>
        </div>

        <!-- Thông báo lỗi (Alert Banner) -->
        <div
          v-if="displayError"
          class="mb-4 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-3 text-rose-600 dark:text-rose-400 text-xs sm:text-sm animate-in fade-in duration-200"
        >
          <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
          <span class="leading-relaxed">{{ displayError }}</span>
        </div>

        <!-- Thông báo thành công -->
        <div
          v-if="successMessage"
          class="mb-4 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center gap-3 text-emerald-600 dark:text-emerald-400 text-xs sm:text-sm animate-in fade-in duration-200"
        >
          <CheckCircle2 class="w-4 h-4 shrink-0" />
          <span class="font-semibold">{{ successMessage }}</span>
        </div>

        <!-- ================= FORM ĐĂNG NHẬP ================= -->
        <form
          v-if="currentTab === 'login'"
          class="space-y-4"
          @submit.prevent="handleLogin"
        >
          <div>
            <label class="block text-xs font-semibold text-(--text-main) mb-1.5">
              Email hoặc Số điện thoại
            </label>
            <div class="relative">
              <Mail class="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-(--text-muted)" />
              <input
                v-model="loginForm.identifier"
                type="text"
                placeholder="name@example.com hoặc 0912..."
                required
                autocomplete="username"
                class="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm bg-(--bg-surface-subtle) border border-(--border-subtle) rounded-xl text-(--text-main) placeholder:text-(--text-muted) focus:outline-none focus:border-[#0F6E56] focus:ring-2 focus:ring-[#0F6E56]/20 transition-all"
              />
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between mb-1.5">
              <label class="block text-xs font-semibold text-(--text-main)">
                Mật khẩu
              </label>
              <a
                href="#"
                class="text-xs font-medium text-[#0F6E56] hover:underline"
                @click.prevent="localError = 'Tính năng khôi phục mật khẩu sẽ được hỗ trợ qua email trong bản cập nhật tới.'"
              >
                Quên mật khẩu?
              </a>
            </div>
            <div class="relative">
              <Lock class="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-(--text-muted)" />
              <input
                v-model="loginForm.password"
                :type="showPassword ? 'text' : 'password'"
                placeholder="Nhập mật khẩu"
                required
                autocomplete="current-password"
                class="w-full pl-10 pr-11 py-2.5 text-xs sm:text-sm bg-(--bg-surface-subtle) border border-(--border-subtle) rounded-xl text-(--text-main) placeholder:text-(--text-muted) focus:outline-none focus:border-[#0F6E56] focus:ring-2 focus:ring-[#0F6E56]/20 transition-all"
              />
              <button
                type="button"
                class="absolute right-3.5 top-1/2 -translate-y-1/2 text-(--text-muted) hover:text-(--text-main) cursor-pointer"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" class="w-4 h-4" />
                <Eye v-else class="w-4 h-4" />
              </button>
            </div>
          </div>

          <button
            type="submit"
            :disabled="authStore.isLoading"
            class="w-full mt-2 py-3 px-4 rounded-xl bg-[#0F6E56] hover:bg-[#08503E] active:scale-98 text-white font-semibold text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Loader2 v-if="authStore.isLoading" class="w-4 h-4 animate-spin" />
            <span>{{ authStore.isLoading ? 'Đang xác thực...' : 'Đăng nhập' }}</span>
          </button>
        </form>

        <!-- ================= FORM ĐĂNG KÝ (KHÔNG PHÂN CHIA ROLE) ================= -->
        <form
          v-else
          class="space-y-3.5"
          @submit.prevent="handleRegister"
        >
          <div>
            <label class="block text-xs font-semibold text-(--text-main) mb-1.5">
              Họ và tên *
            </label>
            <div class="relative">
              <User class="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-(--text-muted)" />
              <input
                v-model="registerForm.fullName"
                type="text"
                placeholder="Ví dụ: Nguyễn Văn A"
                required
                autocomplete="name"
                class="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm bg-(--bg-surface-subtle) border border-(--border-subtle) rounded-xl text-(--text-main) placeholder:text-(--text-muted) focus:outline-none focus:border-[#0F6E56] focus:ring-2 focus:ring-[#0F6E56]/20 transition-all"
              />
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-(--text-main) mb-1.5">
              Địa chỉ Email *
            </label>
            <div class="relative">
              <Mail class="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-(--text-muted)" />
              <input
                v-model="registerForm.email"
                type="email"
                placeholder="name@example.com"
                required
                autocomplete="email"
                class="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm bg-(--bg-surface-subtle) border border-(--border-subtle) rounded-xl text-(--text-main) placeholder:text-(--text-muted) focus:outline-none focus:border-[#0F6E56] focus:ring-2 focus:ring-[#0F6E56]/20 transition-all"
              />
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-(--text-main) mb-1.5">
              Số điện thoại <span class="text-(--text-muted) font-normal">(tùy chọn)</span>
            </label>
            <div class="relative">
              <Phone class="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-(--text-muted)" />
              <input
                v-model="registerForm.phone"
                type="tel"
                placeholder="0912345678"
                autocomplete="tel"
                class="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm bg-(--bg-surface-subtle) border border-(--border-subtle) rounded-xl text-(--text-main) placeholder:text-(--text-muted) focus:outline-none focus:border-[#0F6E56] focus:ring-2 focus:ring-[#0F6E56]/20 transition-all"
              />
            </div>
          </div>

          <div>
            <label class="block text-xs font-semibold text-(--text-main) mb-1.5">
              Mật khẩu *
            </label>
            <div class="relative">
              <Lock class="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-(--text-muted)" />
              <input
                v-model="registerForm.password"
                :type="showPassword ? 'text' : 'password'"
                placeholder="Tối thiểu 6 ký tự"
                required
                minlength="6"
                autocomplete="new-password"
                class="w-full pl-10 pr-11 py-2.5 text-xs sm:text-sm bg-(--bg-surface-subtle) border border-(--border-subtle) rounded-xl text-(--text-main) placeholder:text-(--text-muted) focus:outline-none focus:border-[#0F6E56] focus:ring-2 focus:ring-[#0F6E56]/20 transition-all"
              />
              <button
                type="button"
                class="absolute right-3.5 top-1/2 -translate-y-1/2 text-(--text-muted) hover:text-(--text-main) cursor-pointer"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" class="w-4 h-4" />
                <Eye v-else class="w-4 h-4" />
              </button>
            </div>
          </div>

          <!-- Hộp thông tin khẳng định kiến trúc: Tài khoản hợp nhất & Dịch vụ là phần mở rộng profile -->
          <div class="p-3 rounded-xl bg-[#0F6E56]/10 border border-[#0F6E56]/20 flex items-start gap-2.5">
            <Sparkles class="w-4 h-4 text-[#0F6E56] shrink-0 mt-0.5" />
            <p class="text-[11px] sm:text-xs text-(--text-muted) leading-relaxed">
              Tài khoản LOCA sử dụng chung cho mọi tiện ích. Bạn có thể kích hoạt hồ sơ nhà cung cấp dịch vụ bất cứ lúc nào trong trang cá nhân mà không cần tạo tài khoản riêng.
            </p>
          </div>

          <button
            type="submit"
            :disabled="authStore.isLoading"
            class="w-full mt-2 py-3 px-4 rounded-xl bg-[#0F6E56] hover:bg-[#08503E] active:scale-98 text-white font-semibold text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Loader2 v-if="authStore.isLoading" class="w-4 h-4 animate-spin" />
            <span>{{ authStore.isLoading ? 'Đang tạo tài khoản...' : 'Hoàn tất đăng ký' }}</span>
          </button>
        </form>

        <!-- Lời nhắc điều khoản dịch vụ -->
        <p class="text-center text-[11px] text-(--text-muted) mt-6 leading-relaxed">
          Bằng việc tiếp tục, bạn đồng ý với
          <a href="#" class="text-[#0F6E56] hover:underline">Điều khoản sử dụng</a>
          và
          <a href="#" class="text-[#0F6E56] hover:underline">Chính sách quyền riêng tư</a>
          của LOCA Maps.
        </p>
      </div>

      <!-- Dưới cùng Mobile: Thông tin bản quyền -->
      <div class="lg:hidden text-center text-xs text-(--text-muted) mt-8">
        © 2026 LOCA Maps.
      </div>
    </section>
  </main>
</template>

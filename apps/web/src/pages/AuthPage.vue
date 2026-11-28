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
  Sun,
  Moon,
} from 'lucide-vue-next'
import { useAuthStore } from '../store/auth.js'
import { useThemeStore } from '../store/theme.js'
import { toastError, toastSuccess } from '../utils/toast.js'
import CredentialRecoveryForm from '../ui/components/CredentialRecoveryForm.vue'
import AuthMapPanel from '../ui/components/AuthMapPanel.vue'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const themeStore = useThemeStore()

// Xác định tab hiện tại dựa trên route hoặc query param
type AuthTab = 'login' | 'register'
const currentTab = ref<AuthTab>('login')
const credentialMode = ref<'verify' | 'recover' | null>(null)
const credentialEmail = ref('')
const credentialNotice = ref('')
const credentialAutoRequested = ref(false)
function openCredential(
  mode: 'verify' | 'recover',
  email: string,
  notice = '',
  autoRequested = false,
) {
  credentialMode.value = mode
  credentialEmail.value = email
  credentialNotice.value = notice
  credentialAutoRequested.value = autoRequested
  localError.value = null
  authStore.errorMessage = null
  successMessage.value = null
}
function credentialDone(email:string){
  const verified=credentialMode.value==='verify'
  switchTab('login');loginForm.email=email;loginForm.password=''
  successMessage.value=verified?'Email đã được xác thực. Vui lòng đăng nhập.':'Đã đặt mật khẩu mới. Vui lòng đăng nhập.'
}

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
  credentialMode.value=null
  authStore.errorMessage=null
  currentTab.value = tab
  localError.value = null
  successMessage.value = null
  loginErrors.email = ''
  loginErrors.password = ''
  registerErrors.fullName = ''
  registerErrors.email = ''
  registerErrors.phone = ''
  registerErrors.password = ''
  router.replace({ path: tab === 'login' ? '/login' : '/register' })
}

const showPassword = ref(false)
const localError = ref<string | null>(null)
const successMessage = ref<string | null>(null)

// Form states
const loginForm = reactive({
  email: '',
  password: '',
})
const loginErrors = reactive({
  email: '',
  password: '',
})

const registerForm = reactive({
  fullName: '',
  email: '',
  phone: '',
  password: '',
})
const registerErrors = reactive({
  fullName: '',
  email: '',
  phone: '',
  password: '',
})

function focusField(id: string) {
  if (typeof document === 'undefined') return
  const el = document.getElementById(id) as HTMLInputElement | null
  el?.focus()
}

async function handleLogin() {
  const emailTrimmed = loginForm.email.trim()
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  loginErrors.email = !emailTrimmed
    ? 'Vui lòng nhập địa chỉ email'
    : !emailRegex.test(emailTrimmed)
      ? 'Email không hợp lệ. Ví dụ: ten@email.com'
      : ''
  loginErrors.password = !loginForm.password ? 'Vui lòng nhập mật khẩu' : ''

  if (loginErrors.email || loginErrors.password) {
    const firstMsg = loginErrors.email || loginErrors.password
    localError.value =
      loginErrors.email && loginErrors.password
        ? 'Vui lòng nhập đầy đủ email và mật khẩu để đăng nhập.'
        : firstMsg
    toastError(localError.value, 'Chưa thể đăng nhập')
    focusField(loginErrors.email ? 'login-email' : 'login-password')
    return
  }

  localError.value = null
  try {
    await authStore.login({
      email: emailTrimmed,
      password: loginForm.password,
    })
    successMessage.value = 'Đã đăng nhập. Đang chuyển trang…'
    toastSuccess('Đăng nhập thành công! Đang mở bản đồ…', 'Chào mừng trở lại')
    setTimeout(() => {
      const redirect = (route.query.redirect as string) || '/'
      router.push(redirect)
    }, 600)
  } catch (err: any) {
    const raw = err?.raw as { code?: string; email?: string; message?: string } | undefined
    if (
      err?.statusCode === 403 &&
      (raw?.code === 'EMAIL_NOT_VERIFIED' || String(err?.message || '').includes('xác thực email'))
    ) {
      const targetEmail = (raw?.email || emailTrimmed).trim()
      loginForm.password = ''
      toastError(
        raw?.message || 'Tài khoản chưa hoàn tất xác thực email.',
        'Cần xác thực email',
      )
      openCredential(
        'verify',
        targetEmail,
        raw?.message ||
          'Tài khoản chưa hoàn tất xác thực email. Hãy bấm Gửi mã xác thực để nhận mã kích hoạt.',
        false,
      )
      return
    }
    const message = err.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại tài khoản hoặc mật khẩu.'
    localError.value = message
    loginErrors.password = 'Kiểm tra lại thông tin đăng nhập'
    toastError(message, 'Đăng nhập không thành công')
  }
}

async function handleRegister() {
  const fullNameTrimmed = registerForm.fullName.trim()
  const emailTrimmed = registerForm.email.trim()
  const phoneTrimmed = registerForm.phone.trim()
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

  registerErrors.fullName = !fullNameTrimmed ? 'Vui lòng nhập họ và tên' : ''
  registerErrors.email = !emailTrimmed
    ? 'Vui lòng nhập địa chỉ email'
    : !emailRegex.test(emailTrimmed)
      ? 'Email không hợp lệ. Ví dụ: ten@email.com'
      : ''
  registerErrors.phone =
    phoneTrimmed && !/^[0-9+\s.-]{8,20}$/.test(phoneTrimmed)
      ? 'Số điện thoại không hợp lệ (8–20 ký tự số)'
      : ''
  registerErrors.password = !registerForm.password
    ? 'Vui lòng nhập mật khẩu'
    : registerForm.password.length < 6
      ? 'Mật khẩu cần ít nhất 6 ký tự'
      : ''

  if (
    registerErrors.fullName ||
    registerErrors.email ||
    registerErrors.phone ||
    registerErrors.password
  ) {
    const firstMsg =
      registerErrors.fullName ||
      registerErrors.email ||
      registerErrors.phone ||
      registerErrors.password
    localError.value = 'Vui lòng kiểm tra lại các trường thông tin được đánh dấu đỏ bên dưới.'
    toastError(firstMsg, 'Chưa thể tạo tài khoản')
    focusField(
      registerErrors.fullName
        ? 'register-name'
        : registerErrors.email
          ? 'register-email'
          : registerErrors.phone
            ? 'register-phone'
            : 'register-password',
    )
    return
  }

  localError.value = null
  try {
    const result = await authStore.register({
      fullName: fullNameTrimmed,
      email: emailTrimmed,
      phone: phoneTrimmed || undefined,
      password: registerForm.password,
    })
    if (result.user.status === 'PENDING_VERIFICATION') {
      const sentAlready = !String(result.message || '').includes('chưa gửi được email')
      registerForm.password = ''
      toastSuccess(result.message || 'Đã tạo tài khoản. Vui lòng xác thực email.', 'Bước tiếp theo')
      openCredential('verify', emailTrimmed, result.message, sentAlready)
      return
    }
    successMessage.value = 'Đã tạo tài khoản. Đang mở bản đồ…'
    toastSuccess('Đã tạo tài khoản thành công!', 'Chào mừng đến với LOCA')
    setTimeout(() => {
      router.push('/')
    }, 800)
  } catch (err: any) {
    const message = err.message || 'Đăng ký thất bại. Vui lòng thử lại.'
    localError.value = message
    toastError(message, 'Đăng ký không thành công')
  }
}

const displayError = computed(() => localError.value || authStore.errorMessage)
</script>

<template>
  <main class="auth-page min-h-screen w-full flex flex-col lg:flex-row bg-(--bg-app) text-(--text-main) transition-colors duration-200">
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
          class="inline-flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle) transition-colors"
        >
          <ArrowLeft class="w-4 h-4 text-(--color-primary)" />
          <span>Về bản đồ</span>
        </router-link>

        <button
          type="button"
          class="w-10 h-10 flex items-center justify-center rounded-md text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle) transition-colors cursor-pointer"
          :aria-label="themeStore.isDark ? 'Dùng giao diện sáng' : 'Dùng giao diện tối'"
          :title="themeStore.isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'"
          @click="themeStore.toggleTheme"
        >
          <Sun v-if="themeStore.isDark" class="w-4 h-4 text-(--text-muted)" />
          <Moon v-else class="w-4 h-4 text-(--text-muted)" />
        </button>
      </div>

      <!-- Nội dung form xác thực -->
      <div class="w-full max-w-md mx-auto my-auto">
        <!-- Logo hiển thị trên Mobile (Ẩn trên desktop vì cột trái đã có) -->
        <div class="lg:hidden flex items-center justify-center gap-2 mb-6">
          <div class="w-10 h-10 rounded-md bg-(--color-primary) flex items-center justify-center shadow-none">
            <Compass class="w-5 h-5 text-white" />
          </div>
          <span class="text-xl font-black text-(--text-main) tracking-wide">LOCA<span class="text-(--color-primary)">.</span></span>
        </div>

        <!-- Tiêu đề trang -->
        <div class="text-center sm:text-left mb-6">
          <h1 class="text-2xl sm:text-3xl font-bold text-(--text-main) tracking-tight">
            {{credentialMode==='verify'?'Xác thực email':credentialMode==='recover'?'Khôi phục mật khẩu':currentTab === 'login' ? 'Đăng nhập' : 'Tạo tài khoản' }}
          </h1>

        </div>

        <!-- Bộ chuyển đổi Tab (Đăng nhập / Đăng ký) -->
        <div v-if="!credentialMode" class="auth-switch flex p-1 mb-6 rounded-md bg-(--bg-surface-subtle)" aria-label="Tài khoản">
          <button
            type="button"
            class="flex-1 py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer text-center"
            :class="[
              currentTab === 'login'
                ? 'bg-(--bg-surface) text-(--text-main) shadow-xs font-bold'
                : 'text-(--text-muted) hover:text-(--text-main)',
            ]"
            :aria-pressed="currentTab === 'login'"
            @click="switchTab('login')"
          >
            Đăng nhập
          </button>
          <button
            type="button"
            class="flex-1 py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer text-center"
            :class="[
              currentTab === 'register'
                ? 'bg-(--bg-surface) text-(--text-main) shadow-xs font-bold'
                : 'text-(--text-muted) hover:text-(--text-main)',
            ]"
            :aria-pressed="currentTab === 'register'"
            @click="switchTab('register')"
          >
            Đăng ký
          </button>
        </div>

        <!-- Thông báo lỗi (Alert Banner) -->
        <div
          v-if="displayError"
          role="alert" class="auth-message auth-error"
        >
          <AlertCircle class="w-4 h-4 shrink-0 mt-0.5" />
          <span class="leading-relaxed">{{ displayError }}</span>
        </div>

        <!-- Thông báo thành công -->
        <div
          v-if="successMessage"
          role="status" class="auth-message auth-success"
        >
          <CheckCircle2 class="w-4 h-4 shrink-0" />
          <span class="font-semibold">{{ successMessage }}</span>
        </div>

        <CredentialRecoveryForm
          v-if="credentialMode"
          :key="credentialMode"
          :mode="credentialMode"
          :initial-email="credentialEmail"
          :initial-notice="credentialNotice"
          :auto-requested="credentialAutoRequested"
          @back="switchTab('login')"
          @done="credentialDone"
        />
        <div v-else class="auth-form-stage">
        <!-- ================= FORM ĐĂNG NHẬP ================= -->
        <form
          novalidate
          class="auth-form"
          :class="{ 'auth-form-inactive': currentTab !== 'login' }"
          :inert="currentTab !== 'login'"
          :aria-hidden="currentTab !== 'login'"
          @submit.prevent="handleLogin"
        >
          <div>
            <label for="login-email" class="block text-sm font-medium text-(--text-main) mb-2">
              Email
            </label>
            <div class="relative">
              <Mail class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-(--text-muted)" />
              <input
                id="login-email"
                v-model="loginForm.email"
                type="email"
                placeholder="ten@email.com"
                autocomplete="username"
                :aria-invalid="!!loginErrors.email"
                class="auth-input"
                :class="{ 'is-invalid': !!loginErrors.email }"
                @input="loginErrors.email = ''; localError = null"
              />
            </div>
            <p v-if="loginErrors.email" class="auth-field-error" role="alert">{{ loginErrors.email }}</p>
          </div>

          <div>
            <div class="flex items-center justify-between mb-2">
              <label for="login-password" class="block text-sm font-medium text-(--text-main)">
                Mật khẩu
              </label>
              <button
                type="button"
                class="auth-forgot-btn"
                @click="openCredential('recover', loginForm.email, '', false)"
              >
                Quên mật khẩu?
              </button>
            </div>
            <div class="relative">
              <Lock class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-(--text-muted)" />
              <input
                id="login-password"
                v-model="loginForm.password"
                :type="showPassword ? 'text' : 'password'"
                placeholder="Nhập mật khẩu"
                autocomplete="current-password"
                :aria-invalid="!!loginErrors.password"
                class="auth-input"
                :class="{ 'is-invalid': !!loginErrors.password }"
                @input="loginErrors.password = ''; localError = null"
              />
              <button
                type="button"
                class="absolute auth-password-toggle right-1 top-1/2 -translate-y-1/2 text-(--text-muted) hover:text-(--text-main) cursor-pointer"
                :aria-label="showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'"
                :aria-pressed="showPassword"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" class="w-4 h-4" />
                <Eye v-else class="w-4 h-4" />
              </button>
            </div>
            <p v-if="loginErrors.password" class="auth-field-error" role="alert">{{ loginErrors.password }}</p>
          </div>

          <button
            type="submit"
            :disabled="authStore.isLoading"
            class="auth-submit w-full mt-2 py-3 px-4 rounded-md bg-(--color-primary) hover:bg-(--color-primary-hover) text-white font-semibold text-sm shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Loader2 v-if="authStore.isLoading" class="w-4 h-4 animate-spin" />
            <span>{{ authStore.isLoading ? 'Đang đăng nhập…' : 'Đăng nhập' }}</span>
          </button>

        </form>
        <!-- ================= FORM ĐĂNG KÝ (TINH GỌN, KHÔNG CHÚ THÍCH DÀI DÒNG) ================= -->
        <form
          novalidate
          class="auth-form"
          :class="{ 'auth-form-inactive': currentTab !== 'register' }"
          :inert="currentTab !== 'register'"
          :aria-hidden="currentTab !== 'register'"
          @submit.prevent="handleRegister"
        >
          <div>
            <label for="register-name" class="block text-sm font-medium text-(--text-main) mb-2">
              Họ và tên
            </label>
            <div class="relative">
              <User class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-(--text-muted)" />
              <input
                id="register-name"
                v-model="registerForm.fullName"
                type="text"
                placeholder="Nguyễn Văn A"
                autocomplete="name"
                :aria-invalid="!!registerErrors.fullName"
                class="auth-input"
                :class="{ 'is-invalid': !!registerErrors.fullName }"
                @input="registerErrors.fullName = ''; localError = null"
              />
            </div>
            <p v-if="registerErrors.fullName" class="auth-field-error" role="alert">{{ registerErrors.fullName }}</p>
          </div>

          <div>
            <label for="register-email" class="block text-sm font-medium text-(--text-main) mb-2">
              Email
            </label>
            <div class="relative">
              <Mail class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-(--text-muted)" />
              <input
                id="register-email"
                v-model="registerForm.email"
                type="email"
                placeholder="ten@email.com"
                autocomplete="email"
                :aria-invalid="!!registerErrors.email"
                class="auth-input"
                :class="{ 'is-invalid': !!registerErrors.email }"
                @input="registerErrors.email = ''; localError = null"
              />
            </div>
            <p v-if="registerErrors.email" class="auth-field-error" role="alert">{{ registerErrors.email }}</p>
          </div>

          <div>
            <label for="register-phone" class="block text-sm font-medium text-(--text-main) mb-2">
              Số điện thoại <span class="text-(--text-muted) font-normal">(không bắt buộc)</span>
            </label>
            <div class="relative">
              <Phone class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-(--text-muted)" />
              <input
                id="register-phone"
                v-model="registerForm.phone"
                type="tel"
                placeholder="Nhập số điện thoại"
                autocomplete="tel"
                :aria-invalid="!!registerErrors.phone"
                class="auth-input"
                :class="{ 'is-invalid': !!registerErrors.phone }"
                @input="registerErrors.phone = ''; localError = null"
              />
            </div>
            <p v-if="registerErrors.phone" class="auth-field-error" role="alert">{{ registerErrors.phone }}</p>
          </div>

          <div>
            <label for="register-password" class="block text-sm font-medium text-(--text-main) mb-2">
              Mật khẩu
            </label>
            <div class="relative">
              <Lock class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-(--text-muted)" />
              <input
                id="register-password"
                v-model="registerForm.password"
                :type="showPassword ? 'text' : 'password'"
                placeholder="Tối thiểu 6 ký tự"
                minlength="6"
                autocomplete="new-password"
                :aria-invalid="!!registerErrors.password"
                class="auth-input"
                :class="{ 'is-invalid': !!registerErrors.password }"
                @input="registerErrors.password = ''; localError = null"
              />
              <button
                type="button"
                class="absolute auth-password-toggle right-1 top-1/2 -translate-y-1/2 text-(--text-muted) hover:text-(--text-main) cursor-pointer"
                :aria-label="showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'"
                :aria-pressed="showPassword"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" class="w-4 h-4" />
                <Eye v-else class="w-4 h-4" />
              </button>
            </div>
            <p v-if="registerErrors.password" class="auth-field-error" role="alert">{{ registerErrors.password }}</p>
          </div>

          <button
            type="submit"
            :disabled="authStore.isLoading"
            class="auth-submit w-full mt-2 py-3 px-4 rounded-md bg-(--color-primary) hover:bg-(--color-primary-hover) text-white font-semibold text-sm shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Loader2 v-if="authStore.isLoading" class="w-4 h-4 animate-spin" />
            <span>{{ authStore.isLoading ? 'Đang tạo tài khoản...' : 'Đăng ký' }}</span>
          </button>

        </form>

        </div>

        <!-- Lời nhắc điều khoản dịch vụ -->
        <p class="text-center text-xs text-(--text-muted) mt-6 leading-relaxed">
          Bằng việc tiếp tục, bạn đồng ý với
          <a href="#" class="text-(--color-primary) hover:underline">Điều khoản</a>
          và
          <a href="#" class="text-(--color-primary) hover:underline">Chính sách bảo mật</a>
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

<style scoped>
.auth-page{background:var(--bg-surface)}
.auth-page > section:last-child{background:var(--bg-surface)}
.auth-page h1{font-weight:600;letter-spacing:-.04em;line-height:1.2}
.auth-page .auth-switch{border:1px solid var(--border-subtle);padding:4px}
.auth-page .auth-input{background:var(--bg-app)}
.auth-page a{color:var(--text-main)}
.auth-page a[href="#"]{text-decoration:underline;text-underline-offset:4px}
.auth-page button,.auth-page a,.auth-page input{transition:background-color .15s,border-color .15s,color .15s}
.auth-page button:focus-visible,.auth-page a:focus-visible{outline:2px solid var(--color-primary);outline-offset:4px}
.auth-input{width:100%;min-height:48px;padding:12px 48px 12px 40px;font-size:16px;line-height:24px;background:var(--bg-surface);border:1px solid var(--border-hover);border-radius:var(--radius-sm);color:var(--text-main)}
.auth-input::placeholder{color:var(--text-muted)}
.auth-input:hover{border-color:var(--text-muted)}
.auth-input:focus{outline:2px solid var(--color-primary);outline-offset:2px;border-color:var(--color-primary)}
.auth-input.is-invalid,.auth-input[aria-invalid="true"]{border-color:#ef4444;background:color-mix(in srgb,#ef4444 4%,var(--bg-app))}
.auth-input.is-invalid:focus,.auth-input[aria-invalid="true"]:focus{outline-color:#ef4444;border-color:#ef4444}
.auth-field-error{margin-top:6px;font-size:12.5px;font-weight:500;line-height:1.4;color:#dc2626}
.dark .auth-field-error{color:#f87171}
/* Inactive form retains its state without reserving an empty registration-sized gap. */
.auth-form-stage{display:block}
.auth-form{grid-area:1 / 1;display:flex;flex-direction:column;gap:16px;min-width:0}
.auth-form-inactive{display:none}
.auth-form .auth-submit{margin-top:8px}
.auth-switch button{min-height:40px;border-radius:var(--radius-sm)}
.auth-password-toggle{display:flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:var(--radius-sm)}
.auth-forgot-btn{display:inline-flex;align-items:center;justify-content:center;padding:4px 8px;margin:-4px -8px;border:0;border-radius:6px;background:transparent;color:var(--color-primary);font-size:13px;font-weight:600;cursor:pointer;transition:background-color .15s,color .15s}
.auth-forgot-btn:hover{background:var(--bg-surface-subtle);text-decoration:underline;text-underline-offset:3px}
.auth-submit{min-height:48px;border-radius:var(--radius-sm);box-shadow:none}
.auth-message{display:flex;align-items:flex-start;gap:12px;margin-bottom:16px;padding:12px;border-radius:var(--radius-sm);font-size:14px;line-height:1.5;background:var(--bg-surface-subtle);color:var(--text-main)}
.auth-error{border-left:4px solid var(--color-accent)}
.auth-success{border-left:4px solid var(--color-primary)}
@media(prefers-reduced-motion:reduce){.auth-page *{transition:none!important;animation:none!important}}
</style>

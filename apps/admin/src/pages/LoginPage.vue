<script setup lang="ts">
/**
 * LoginPage.vue — Trang đăng nhập Quản trị tối giản
 * Màu sắc thương hiệu Teal 600 / Coral 400 chuẩn nền tảng LOCA
 */
import { ref, computed } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  ArrowRight,
} from 'lucide-vue-next'
import { useAdminAuthStore } from '@/store/auth'
import { adminAuthService } from '@/services/auth.service'

const router = useRouter()
const route = useRoute()
const authStore = useAdminAuthStore()

const identifier = ref('')
const password = ref('')
const showPassword = ref(false)
const recovering = ref(false), requested = ref(false), recoveryBusy = ref(false)
const code = ref(''), newPassword = ref(''), confirmPassword = ref('')
const recoveryError = ref(''), notice = ref('')

function changeRecoveryEmail() {
  requested.value = false
  code.value = ''; newPassword.value = ''; confirmPassword.value = ''
  recoveryError.value = ''; notice.value = ''
}
function openRecovery() {
  changeRecoveryEmail(); recovering.value = true; authStore.errorMessage = null
}
function backToLogin() {
  changeRecoveryEmail(); recovering.value = false; password.value = ''
}
async function sendRecovery() {
  if (recoveryBusy.value) return
  recoveryError.value = ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier.value.trim())) {
    recoveryError.value = 'Nhập địa chỉ email hợp lệ.'; return
  }
  recoveryBusy.value = true; notice.value = ''
  try {
    const result = await adminAuthService.forgotPassword(identifier.value.trim())
    requested.value = true; code.value = ''; notice.value = result.message
  } catch (error) {
    recoveryError.value = error instanceof Error ? error.message : 'Chưa gửi được yêu cầu. Vui lòng thử lại.'
  } finally { recoveryBusy.value = false }
}
async function submitRecovery() {
  if (!requested.value) { await sendRecovery(); return }
  if (recoveryBusy.value) return
  recoveryError.value = ''
  if (!/^[0-9]{6}$/.test(code.value.trim())) { recoveryError.value = 'Nhập mã gồm đúng 6 chữ số.'; return }
  if (newPassword.value.length < 6) { recoveryError.value = 'Mật khẩu cần ít nhất 6 ký tự.'; return }
  if (newPassword.value !== confirmPassword.value) { recoveryError.value = 'Mật khẩu xác nhận không trùng khớp.'; return }
  recoveryBusy.value = true
  try {
    await adminAuthService.resetPassword(identifier.value.trim(), code.value.trim(), newPassword.value)
    backToLogin(); notice.value = 'Đã đặt mật khẩu mới. Vui lòng đăng nhập.'
  } catch (error) {
    recoveryError.value = error instanceof Error ? error.message : 'Chưa đặt lại được mật khẩu. Vui lòng thử lại.'
  } finally { recoveryBusy.value = false }
}

const canSubmit = computed(() => identifier.value.trim().length > 0 && password.value.length >= 6)

function fillDemoAdmin() {
  identifier.value = 'admin@loca.vn'
  password.value = 'Loca@2026'
}

async function handleLogin() {
  if (!canSubmit.value || authStore.isLoading) return
  try {
    await authStore.login({ identifier: identifier.value.trim(), password: password.value })
    const redirect = (route.query.redirect as string) || '/dashboard'
    router.push(redirect)
  } catch {
    // errorMessage được set trong authStore
  }
}
</script>

<template>
  <div class="min-h-screen flex items-center justify-center p-4 bg-[#0F172A] text-slate-100 font-sans select-none">
    <!-- KHUNG ĐĂNG NHẬP TRUNG TÂM PHẲNG TỐI GIẢN -->
    <div class="w-full max-w-sm">
      <!-- HEADER THƯƠNG HIỆU TEAL 600 -->
      <div class="text-center mb-6">
        <!-- Logo LOCA Vector SVG chuẩn -->
        <div class="inline-flex items-center justify-center w-12 h-12 mb-3">
          <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" class="w-full h-full">
            <defs>
              <linearGradient id="loginTealGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#189877" />
                <stop offset="60%" stop-color="#11695D" />
                <stop offset="100%" stop-color="#0B5148" />
              </linearGradient>
              <linearGradient id="loginCoralGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#F27A52" />
                <stop offset="100%" stop-color="#B84D43" />
              </linearGradient>
            </defs>
            <path
              d="M18 2C10.82 2 5 7.82 5 15C5 23.5 16.2 33.2 16.7 33.6C17.1 33.9 17.5 34.1 18 34.1C18.5 34.1 18.9 33.9 19.3 33.6C19.8 33.2 31 23.5 31 15C31 7.82 25.18 2 18 2Z"
              fill="url(#loginTealGrad)"
            />
            <path
              d="M18 2C10.82 2 5 7.82 5 15C5 23.5 16.2 33.2 16.7 33.6C17.1 33.9 17.5 34.1 18 34.1C18.5 34.1 18.9 33.9 19.3 33.6C19.8 33.2 31 23.5 31 15C31 7.82 25.18 2 18 2Z"
              stroke="#FFFFFF"
              stroke-width="1.8"
            />
            <circle cx="18" cy="14.5" r="5.5" fill="#FFFFFF" />
            <polygon points="18,10.5 20.8,14.5 18,18.5 15.2,14.5" fill="url(#loginCoralGrad)" />
          </svg>
        </div>

        <div class="flex items-center justify-center gap-1.5">
          <span class="text-xl font-black text-white tracking-wide">LOCA</span>
          <span class="text-teal-300 font-black text-xl">.</span>
          <span class="px-1.5 py-0.2 rounded text-[10px] font-bold bg-teal-900/60 text-teal-300 border border-teal-700/40 uppercase">
            ADMIN
          </span>
        </div>
        <p class="text-xs text-slate-400 mt-1">{{ recovering ? 'Khôi phục mật khẩu quản trị' : 'Đăng nhập bảng điều khiển quản trị' }}</p>
      </div>

      <!-- CARD FORM PHẲNG -->
      <div class="rounded-xl border border-slate-800 bg-slate-900/90 p-6 shadow-sm">
        <div
          v-if="authStore.errorMessage"
          class="flex items-start gap-2.5 p-3 rounded-lg bg-rose-500/10 border border-rose-500/20 mb-4"
        >
          <AlertCircle class="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <p class="text-xs text-rose-300 leading-relaxed">{{ authStore.errorMessage }}</p>
        </div>

        <p v-if="notice" role="status" class="text-sm text-slate-200 mb-4 leading-relaxed">{{ notice }}</p>
        <form v-if="recovering" class="space-y-4" @submit.prevent="submitRecovery">
          <p class="text-sm text-slate-300">Nhận mã qua email để đặt mật khẩu mới.</p>
          <p v-if="recoveryError" role="alert" class="text-sm text-rose-300">{{ recoveryError }}</p>
          <label class="block text-sm text-slate-200">Email
            <input v-model="identifier" type="email" required autocomplete="email" :readonly="requested" :disabled="recoveryBusy" class="mt-2 w-full min-h-11 px-3 rounded-lg bg-slate-800 border border-slate-700 text-base text-white" />
          </label>
          <button v-if="requested" type="button" :disabled="recoveryBusy" class="text-sm text-teal-300 min-h-11 underline" @click="changeRecoveryEmail">Đổi email</button>
          <template v-if="requested">
            <label class="block text-sm text-slate-200">Mã xác thực
              <input v-model="code" required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" :disabled="recoveryBusy" class="mt-2 w-full min-h-11 px-3 rounded-lg bg-slate-800 border border-slate-700 text-base text-white" />
            </label>
            <p class="text-sm text-slate-300">Mã có hiệu lực 15 phút. Gửi lại mã sẽ thay thế mã cũ.</p>
            <label class="block text-sm text-slate-200">Mật khẩu mới
              <input v-model="newPassword" type="password" required minlength="6" autocomplete="new-password" :disabled="recoveryBusy" class="mt-2 w-full min-h-11 px-3 rounded-lg bg-slate-800 border border-slate-700 text-base text-white" />
            </label>
            <label class="block text-sm text-slate-200">Xác nhận mật khẩu mới
              <input v-model="confirmPassword" type="password" required minlength="6" autocomplete="new-password" :disabled="recoveryBusy" class="mt-2 w-full min-h-11 px-3 rounded-lg bg-slate-800 border border-slate-700 text-base text-white" />
            </label>
          </template>
          <button type="submit" :disabled="recoveryBusy" class="w-full min-h-11 rounded-lg bg-[#11695D] text-white text-sm font-semibold disabled:opacity-50">{{ recoveryBusy ? 'Đang xử lý…' : requested ? 'Đặt mật khẩu mới' : 'Gửi mã khôi phục' }}</button>
          <button v-if="requested" type="button" :disabled="recoveryBusy" class="w-full min-h-11 text-sm text-teal-300" @click="sendRecovery">Gửi lại mã</button>
          <button type="button" :disabled="recoveryBusy" class="w-full min-h-11 text-sm text-slate-300" @click="backToLogin">Quay lại đăng nhập</button>
        </form>
        <form v-else @submit.prevent="handleLogin" class="space-y-4">
          <div>
            <label class="block text-xs font-medium text-slate-300 mb-1">
              Email / Tài khoản
            </label>
            <div class="relative">
              <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-300">
                <Mail class="w-4 h-4" />
              </div>
              <input
                id="admin-identifier"
                v-model="identifier"
                type="text"
                autocomplete="username"
                placeholder="admin@loca.vn"
                class="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-800/80 border border-slate-700 text-white placeholder-slate-300 text-xs sm:text-sm focus:outline-none focus:border-[#11695D] transition-colors"
              />
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-slate-300 mb-1">
              Mật khẩu
            </label>
            <div class="relative">
              <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-300">
                <Lock class="w-4 h-4" />
              </div>
              <input
                id="admin-password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                placeholder="••••••••"
                class="w-full pl-9 pr-9 py-2 rounded-lg bg-slate-800/80 border border-slate-700 text-white placeholder-slate-300 text-xs sm:text-sm focus:outline-none focus:border-[#11695D] transition-colors"
              />
              <button
                type="button"
                class="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" class="w-4 h-4" />
                <Eye v-else class="w-4 h-4" />
              </button>
            </div>
          </div>

          <button
            id="admin-login-btn"
            type="submit"
            :disabled="!canSubmit || authStore.isLoading"
            class="w-full mt-2 inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg text-xs sm:text-sm font-semibold text-white bg-[#11695D] hover:bg-[#0B5148] active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Loader2 v-if="authStore.isLoading" class="w-4 h-4 animate-spin shrink-0" />
            <span v-if="authStore.isLoading">Đang đăng nhập...</span>
            <span v-else class="inline-flex items-center gap-1">
              Đăng nhập
              <ArrowRight class="w-4 h-4" />
            </span>
          </button>
          <button type="button" class="w-full min-h-11 text-sm text-teal-300" :disabled="authStore.isLoading" @click="openRecovery">Quên mật khẩu?</button>
        </form>
      </div>
    </div>
  </div>
</template>

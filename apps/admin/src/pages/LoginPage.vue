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

const router = useRouter()
const route = useRoute()
const authStore = useAdminAuthStore()

const identifier = ref('')
const password = ref('')
const showPassword = ref(false)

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
                <stop offset="60%" stop-color="#0F6E56" />
                <stop offset="100%" stop-color="#08503E" />
              </linearGradient>
              <linearGradient id="loginCoralGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#F27A52" />
                <stop offset="100%" stop-color="#D85A30" />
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
          <span class="text-[#0F6E56] font-black text-xl">.</span>
          <span class="px-1.5 py-0.2 rounded text-[10px] font-bold bg-teal-900/60 text-teal-300 border border-teal-700/40 uppercase">
            ADMIN
          </span>
        </div>
        <p class="text-xs text-slate-400 mt-1">Đăng nhập bảng điều khiển quản trị</p>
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

        <form @submit.prevent="handleLogin" class="space-y-4">
          <div>
            <label class="block text-xs font-medium text-slate-300 mb-1">
              Email / Tài khoản
            </label>
            <div class="relative">
              <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                <Mail class="w-4 h-4" />
              </div>
              <input
                id="admin-identifier"
                v-model="identifier"
                type="text"
                autocomplete="username"
                placeholder="admin@loca.vn"
                class="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-800/80 border border-slate-700 text-white placeholder-slate-500 text-xs sm:text-sm focus:outline-none focus:border-[#0F6E56] transition-colors"
              />
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-slate-300 mb-1">
              Mật khẩu
            </label>
            <div class="relative">
              <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                <Lock class="w-4 h-4" />
              </div>
              <input
                id="admin-password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                placeholder="••••••••"
                class="w-full pl-9 pr-9 py-2 rounded-lg bg-slate-800/80 border border-slate-700 text-white placeholder-slate-500 text-xs sm:text-sm focus:outline-none focus:border-[#0F6E56] transition-colors"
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
            class="w-full mt-2 inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg text-xs sm:text-sm font-semibold text-white bg-[#0F6E56] hover:bg-[#08503E] active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Loader2 v-if="authStore.isLoading" class="w-4 h-4 animate-spin shrink-0" />
            <span v-if="authStore.isLoading">Đang đăng nhập...</span>
            <span v-else class="inline-flex items-center gap-1">
              Đăng nhập
              <ArrowRight class="w-4 h-4" />
            </span>
          </button>
        </form>

        <div class="mt-4 pt-4 border-t border-slate-800 flex items-center justify-between text-xs">
          <span class="text-slate-500">Tài khoản thử nghiệm:</span>
          <button
            type="button"
            class="text-[#0F6E56] hover:text-teal-400 font-medium underline cursor-pointer"
            @click="fillDemoAdmin"
          >
            Điền admin@loca.vn
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

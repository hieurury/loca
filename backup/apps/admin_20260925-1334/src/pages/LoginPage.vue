<script setup lang="ts">
/**
 * LoginPage.vue — Trang đăng nhập Admin riêng biệt
 * Không dùng chung với apps/web. Tông màu Indigo.
 */
import { ref, computed } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { Shield, Eye, EyeOff, AlertCircle } from 'lucide-vue-next'
import { useAdminAuthStore } from '@/store/auth'

const router = useRouter()
const route = useRoute()
const authStore = useAdminAuthStore()

const identifier = ref('')
const password = ref('')
const showPassword = ref(false)

const canSubmit = computed(() => identifier.value.trim().length > 0 && password.value.length >= 6)

async function handleLogin() {
  if (!canSubmit.value || authStore.isLoading) return
  try {
    await authStore.login({ identifier: identifier.value.trim(), password: password.value })
    const redirect = (route.query.redirect as string) || '/dashboard'
    router.push(redirect)
  } catch {
    // errorMessage được set trong store
  }
}
</script>

<template>
  <div class="min-h-screen flex items-center justify-center bg-[#0F0E2A] p-4">
    <!-- Background pattern -->
    <div class="absolute inset-0 overflow-hidden pointer-events-none">
      <div class="absolute top-0 left-1/3 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl"></div>
      <div class="absolute bottom-0 right-1/4 w-80 h-80 bg-violet-600/10 rounded-full blur-3xl"></div>
    </div>

    <div class="relative w-full max-w-md">
      <!-- Header -->
      <div class="text-center mb-8">
        <div class="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-indigo-600 shadow-lg shadow-indigo-500/30 mb-4">
          <Shield class="w-8 h-8 text-white" />
        </div>
        <h1 class="text-2xl font-bold text-white mb-1">LOCA Admin</h1>
        <p class="text-indigo-300/70 text-sm">Bảng điều khiển quản trị hệ thống</p>
        <div class="mt-2 inline-flex items-center px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30">
          <span class="text-xs font-semibold text-indigo-300 tracking-wide">ADMIN ONLY</span>
        </div>
      </div>

      <!-- Form card -->
      <div class="bg-white/5 border border-white/10 rounded-2xl p-8 backdrop-blur-sm shadow-2xl">
        <!-- Error -->
        <div
          v-if="authStore.errorMessage"
          class="flex items-start gap-3 p-3 rounded-lg bg-red-500/10 border border-red-500/20 mb-5"
        >
          <AlertCircle class="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <p class="text-sm text-red-300">{{ authStore.errorMessage }}</p>
        </div>

        <form @submit.prevent="handleLogin" class="space-y-5">
          <!-- Identifier -->
          <div>
            <label class="block text-sm font-medium text-indigo-200 mb-1.5">Email / Số điện thoại</label>
            <input
              id="admin-identifier"
              v-model="identifier"
              type="text"
              autocomplete="username"
              placeholder="admin@loca.vn"
              class="w-full px-4 py-3 rounded-lg bg-white/8 border border-white/15 text-white placeholder-white/30 focus:outline-none focus:border-indigo-400 focus:bg-white/10 transition-all text-sm"
            />
          </div>

          <!-- Password -->
          <div>
            <label class="block text-sm font-medium text-indigo-200 mb-1.5">Mật khẩu</label>
            <div class="relative">
              <input
                id="admin-password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                placeholder="••••••••"
                class="w-full px-4 py-3 pr-11 rounded-lg bg-white/8 border border-white/15 text-white placeholder-white/30 focus:outline-none focus:border-indigo-400 focus:bg-white/10 transition-all text-sm"
              />
              <button
                type="button"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/70 transition-colors"
                @click="showPassword = !showPassword"
              >
                <Eye v-if="!showPassword" class="w-4 h-4" />
                <EyeOff v-else class="w-4 h-4" />
              </button>
            </div>
          </div>

          <!-- Submit -->
          <button
            id="admin-login-btn"
            type="submit"
            :disabled="!canSubmit || authStore.isLoading"
            class="w-full py-3 rounded-lg font-semibold text-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            style="background: #4F46E5;"
            :style="canSubmit && !authStore.isLoading ? 'background: #4F46E5;' : ''"
            @mouseover="(e) => { if(canSubmit && !authStore.isLoading) (e.target as HTMLElement).style.background = '#4338CA' }"
            @mouseleave="(e) => (e.target as HTMLElement).style.background = '#4F46E5'"
          >
            <span v-if="authStore.isLoading" class="inline-flex items-center justify-center gap-2 text-white">
              <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
              </svg>
              Đang xác thực...
            </span>
            <span v-else class="text-white">Đăng nhập</span>
          </button>
        </form>
      </div>

      <p class="text-center text-xs text-white/30 mt-6">
        Trang này chỉ dành cho quản trị viên LOCA.<br/>
        Nếu bạn là người dùng thông thường, hãy truy cập
        <a href="http://localhost:5173" class="text-indigo-400 hover:underline">LOCA Web</a>.
      </p>
    </div>
  </div>
</template>

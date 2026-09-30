<script setup lang="ts">
/**
 * AdminLayout.vue — Layout Admin tối giản
 * Đồng bộ màu sắc thương hiệu Teal 600 / Coral 400 với apps/web
 */
import { ref, computed, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import {
  LayoutDashboard,
  Map,
  Layers,
  Users,
  LogOut,
  Sun,
  Moon,
  ChevronRight,
  Menu,
  X,
  ExternalLink,
} from 'lucide-vue-next'
import { useAdminAuthStore } from '@/store/auth'
import ConfirmDialog from '@/ui/components/ConfirmDialog.vue'

const authStore = useAdminAuthStore()
const router = useRouter()
const route = useRoute()

const sidebarOpen = ref(true)
const showLogoutConfirm = ref(false)
const loggingOut = ref(false)
const isDark = ref(false)

onMounted(() => {
  const saved = localStorage.getItem('loca_admin_theme')
  if (saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
    isDark.value = true
    document.documentElement.classList.add('dark')
  } else {
    isDark.value = false
    document.documentElement.classList.remove('dark')
  }
})

function toggleTheme() {
  isDark.value = !isDark.value
  if (isDark.value) {
    document.documentElement.classList.add('dark')
    localStorage.setItem('loca_admin_theme', 'dark')
  } else {
    document.documentElement.classList.remove('dark')
    localStorage.setItem('loca_admin_theme', 'light')
  }
}

const navSections = [
  {
    title: 'Tổng quan',
    items: [
      { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
      { name: 'Bản đồ hệ thống', path: '/map', icon: Map },
    ],
  },
  {
    title: 'Quản trị nghiệp vụ',
    items: [
      { name: 'Quản lý dịch vụ', path: '/services', icon: Layers },
      { name: 'Người dùng', path: '/users', icon: Users },
    ],
  },
]

function isActive(path: string): boolean {
  if (path === '/dashboard') return route.path === '/dashboard'
  return route.path === path || route.path.startsWith(path + '/')
}

function navigate(path: string) {
  router.push(path)
}

async function handleLogout() {
  loggingOut.value = true
  try {
    await authStore.logout()
    router.push('/login')
  } finally {
    loggingOut.value = false
    showLogoutConfirm.value = false
  }
}

const pageTitle = computed(() => (route.meta?.title as string) || 'Bảng điều khiển')
const userDisplayName = computed(() => authStore.user?.fullName || 'Quản trị viên')
const userEmail = computed(() => authStore.user?.email || 'admin@loca.vn')
const userInitial = computed(() => userDisplayName.value.trim().charAt(0).toUpperCase())
</script>

<template>
  <div class="flex h-screen overflow-hidden bg-[var(--bg-app)] text-[var(--text-main)] font-sans antialiased">
    <!-- ============================================================
         1. SIDEBAR ADMIN (SLATE 900 TRUNG TÍNH, ACTIVE TEAL 600)
         ============================================================ -->
    <aside
      :class="[
        'flex flex-col h-full shrink-0 border-r border-slate-800 transition-all duration-150 select-none relative z-30',
        sidebarOpen ? 'w-60' : 'w-16',
      ]"
      style="background: var(--bg-sidebar);"
    >
      <!-- HEADER SIDEBAR: LOGO VECTOR LOCA TEAL 600 CHUẨN CỦA APPS/WEB -->
      <div class="flex items-center justify-between h-14 px-4 border-b border-slate-800 shrink-0">
        <div v-if="sidebarOpen" class="flex items-center gap-2">
          <!-- Vector Icon Logo LOCA độc quyền nền tảng -->
          <div class="relative w-7 h-7 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" class="w-full h-full">
              <defs>
                <linearGradient id="adminBrandGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#189877" />
                  <stop offset="60%" stop-color="#0F6E56" />
                  <stop offset="100%" stop-color="#08503E" />
                </linearGradient>
                <linearGradient id="adminAccentGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#F27A52" />
                  <stop offset="100%" stop-color="#D85A30" />
                </linearGradient>
              </defs>
              <path
                d="M18 2C10.82 2 5 7.82 5 15C5 23.5 16.2 33.2 16.7 33.6C17.1 33.9 17.5 34.1 18 34.1C18.5 34.1 18.9 33.9 19.3 33.6C19.8 33.2 31 23.5 31 15C31 7.82 25.18 2 18 2Z"
                fill="url(#adminBrandGrad)"
              />
              <path
                d="M18 2C10.82 2 5 7.82 5 15C5 23.5 16.2 33.2 16.7 33.6C17.1 33.9 17.5 34.1 18 34.1C18.5 34.1 18.9 33.9 19.3 33.6C19.8 33.2 31 23.5 31 15C31 7.82 25.18 2 18 2Z"
                stroke="#FFFFFF"
                stroke-width="1.8"
                stroke-linejoin="round"
              />
              <circle cx="18" cy="14.5" r="5.5" fill="#FFFFFF" />
              <polygon points="18,10.5 20.8,14.5 18,18.5 15.2,14.5" fill="url(#adminAccentGrad)" />
            </svg>
          </div>

          <!-- Thương hiệu -->
          <div class="flex items-center tracking-tight">
            <span class="text-sm font-black text-white tracking-wide">LOCA</span>
            <span class="text-[#0F6E56] font-extrabold text-sm">.</span>
            <span class="ml-1.5 px-1.5 py-0.2 rounded text-[10px] font-bold tracking-wider text-teal-300 bg-teal-900/50 uppercase">
              ADMIN
            </span>
          </div>
        </div>

        <!-- Nút thu gọn / mở rộng -->
        <button
          type="button"
          class="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          :title="sidebarOpen ? 'Thu gọn' : 'Mở rộng'"
          @click="sidebarOpen = !sidebarOpen"
        >
          <X v-if="sidebarOpen" class="w-4 h-4" />
          <Menu v-else class="w-4 h-4" />
        </button>
      </div>

      <!-- DANH MỤC MENU -->
      <nav class="flex-1 overflow-y-auto px-2 py-3 space-y-4">
        <div v-for="section in navSections" :key="section.title" class="space-y-1">
          <p
            v-if="sidebarOpen"
            class="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1 select-none"
          >
            {{ section.title }}
          </p>

          <button
            v-for="item in section.items"
            :key="item.path"
            type="button"
            :class="[
              'w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer',
              isActive(item.path)
                ? 'bg-[#0F6E56] text-white font-semibold'
                : 'text-slate-400 hover:text-white hover:bg-slate-800',
            ]"
            :title="!sidebarOpen ? item.name : ''"
            @click="navigate(item.path)"
          >
            <component :is="item.icon" class="w-4 h-4 shrink-0" />
            <span v-if="sidebarOpen" class="truncate">{{ item.name }}</span>
            <ChevronRight
              v-if="sidebarOpen && isActive(item.path)"
              class="w-3.5 h-3.5 ml-auto opacity-70"
            />
          </button>
        </div>
      </nav>

      <!-- FOOTER SIDEBAR -->
      <div class="p-2 border-t border-slate-800 shrink-0">
        <div
          v-if="sidebarOpen"
          class="flex items-center gap-2 p-1.5 rounded-lg bg-slate-800/50 mb-1.5"
        >
          <div class="w-7 h-7 rounded-full bg-[#0F6E56] flex items-center justify-center text-white font-bold text-xs shrink-0">
            {{ userInitial }}
          </div>
          <div class="flex-1 min-w-0">
            <p class="text-xs font-medium text-white truncate">{{ userDisplayName }}</p>
            <p class="text-[10px] text-slate-400 truncate">{{ userEmail }}</p>
          </div>
        </div>

        <button
          type="button"
          :class="[
            'w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-rose-400 hover:bg-rose-950/30 transition-colors cursor-pointer',
            !sidebarOpen && 'justify-center',
          ]"
          :title="!sidebarOpen ? 'Đăng xuất' : ''"
          @click="showLogoutConfirm = true"
        >
          <LogOut class="w-4 h-4 shrink-0" />
          <span v-if="sidebarOpen">Đăng xuất</span>
        </button>
      </div>
    </aside>

    <!-- ============================================================
         2. NỘI DUNG CHÍNH (TOPBAR + VIEW)
         ============================================================ -->
    <div class="flex-1 flex flex-col min-w-0 overflow-hidden">
      <!-- TOPBAR TỐI GIẢN PHẲNG -->
      <header
        class="h-14 px-6 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between shrink-0 z-20 transition-colors"
      >
        <!-- Breadcrumb -->
        <div class="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <span class="text-[var(--text-muted)]">Quản trị</span>
          <ChevronRight class="w-3.5 h-3.5" />
          <span class="font-semibold text-[var(--text-main)] truncate">{{ pageTitle }}</span>
        </div>

        <!-- Actions -->
        <div class="flex items-center gap-2">
          <!-- Toggle Theme -->
          <button
            type="button"
            class="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] transition-colors cursor-pointer"
            :title="isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'"
            @click="toggleTheme"
          >
            <Sun v-if="isDark" class="w-4 h-4 text-amber-500" />
            <Moon v-else class="w-4 h-4 text-[var(--text-muted)]" />
          </button>

          <!-- Về web -->
          <a
            href="http://localhost:5173"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text-muted)] hover:text-[#0F6E56] hover:bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] transition-colors cursor-pointer"
            title="Mở Cổng người dùng LOCA Web"
          >
            <ExternalLink class="w-3.5 h-3.5" />
            <span class="hidden sm:inline">Web Khách</span>
          </a>

          <!-- Avatar -->
          <div class="w-7 h-7 rounded-full bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-[#0F6E56] dark:text-teal-400 font-bold text-xs flex items-center justify-center select-none">
            {{ userInitial }}
          </div>
        </div>
      </header>

      <!-- VIEW -->
      <main class="flex-1 overflow-y-auto p-4 sm:p-6 bg-[var(--bg-app)]">
        <router-view />
      </main>
    </div>

    <!-- Confirm Đăng xuất -->
    <ConfirmDialog
      :open="showLogoutConfirm"
      title="Xác nhận đăng xuất"
      message="Bạn có chắc chắn muốn đăng xuất khỏi Bảng điều khiển Quản trị không?"
      confirm-label="Đăng xuất"
      cancel-label="Hủy"
      variant="warning"
      :loading="loggingOut"
      @confirm="handleLogout"
      @cancel="showLogoutConfirm = false"
    />
  </div>
</template>

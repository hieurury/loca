<script setup lang="ts">
/**
 * AdminLayout.vue — Layout chính Admin: Sidebar cố định + Topbar + Content area
 * Tông màu Indigo/Violet (bg-sidebar = #1E1B4B) để phân biệt rõ với apps/web (Teal).
 * Badge "ADMIN" ở header để tránh nhầm lẫn môi trường khi có nhiều tab.
 */
import { ref, computed } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import {
  LayoutDashboard,
  Map,
  Briefcase,
  Users,
  LogOut,
  ChevronRight,
  Menu,
  X,
  Bell,
  Shield,
} from 'lucide-vue-next'
import { useAdminAuthStore } from '@/store/auth'
import ConfirmDialog from '@/ui/components/ConfirmDialog.vue'

const authStore = useAdminAuthStore()
const router = useRouter()
const route = useRoute()

const sidebarOpen = ref(true)
const showLogoutConfirm = ref(false)
const loggingOut = ref(false)

// Navigation items
const navItems = [
  { name: 'Tổng quan', route: 'AdminDashboard', path: '/dashboard', icon: LayoutDashboard },
  { name: 'Bản đồ hệ thống', route: 'AdminMap', path: '/map', icon: Map },
  {
    name: 'Dịch vụ',
    route: 'AdminServices',
    path: '/services',
    icon: Briefcase,
    children: [
      { name: 'Tất cả dịch vụ', route: 'AdminServices', path: '/services' },
      { name: 'Chờ duyệt', route: 'AdminServicesPending', path: '/services/pending' },
    ],
  },
  {
    name: 'Người dùng',
    route: 'AdminUsers',
    path: '/users',
    icon: Users,
  },
]

function isActive(path: string): boolean {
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

const pageTitle = computed(() => (route.meta?.title as string) || 'Admin')
</script>

<template>
  <div class="flex h-screen overflow-hidden bg-[var(--bg-app)]">
    <!-- ============================================================
         SIDEBAR
         ============================================================ -->
    <aside
      :class="[
        'flex flex-col h-full shrink-0 admin-transition',
        sidebarOpen ? 'w-60' : 'w-16',
      ]"
      style="
        background: var(--bg-sidebar);
        box-shadow: var(--shadow-sidebar);
        z-index: 100;
      "
    >
      <!-- Sidebar Header — Logo + Badge ADMIN -->
      <div class="flex items-center justify-between px-4 py-4 border-b border-white/10">
        <div v-if="sidebarOpen" class="flex items-center gap-2">
          <!-- Logo LOCA -->
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
            <circle cx="14" cy="14" r="14" fill="#4F46E5"/>
            <path d="M14 6C10.134 6 7 9.134 7 13C7 17.5 14 23 14 23C14 23 21 17.5 21 13C21 9.134 17.866 6 14 6Z" fill="white"/>
            <circle cx="14" cy="13" r="3" fill="#4F46E5"/>
          </svg>
          <div>
            <span class="text-white font-bold text-sm leading-none">LOCA</span>
            <span class="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#4F46E5] text-white border border-indigo-300/30">
              ADMIN
            </span>
          </div>
        </div>
        <button
          class="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-sidebar)] hover:bg-white/10 admin-transition"
          @click="sidebarOpen = !sidebarOpen"
        >
          <X v-if="sidebarOpen" class="w-4 h-4" />
          <Menu v-else class="w-5 h-5" />
        </button>
      </div>

      <!-- Nav Items -->
      <nav class="flex-1 overflow-y-auto py-4 px-2 space-y-1">
        <template v-for="item in navItems" :key="item.route">
          <!-- Item với children -->
          <div v-if="item.children">
            <button
              :class="[
                'w-full flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-sm)] text-sm font-medium admin-transition',
                isActive(item.path)
                  ? 'bg-[var(--bg-sidebar-active)] text-[var(--text-sidebar-active)]'
                  : 'text-[var(--text-sidebar)] hover:bg-white/10',
              ]"
              @click="navigate(item.path)"
            >
              <component :is="item.icon" class="w-5 h-5 shrink-0" />
              <span v-if="sidebarOpen" class="flex-1 text-left">{{ item.name }}</span>
              <ChevronRight v-if="sidebarOpen" class="w-4 h-4 opacity-60" />
            </button>
            <div v-if="sidebarOpen && isActive(item.path)" class="mt-1 ml-4 space-y-0.5">
              <button
                v-for="child in item.children"
                :key="child.route"
                :class="[
                  'w-full flex items-center px-3 py-2 rounded-[var(--radius-sm)] text-sm admin-transition pl-4',
                  route.path === child.path
                    ? 'bg-white/15 text-white font-medium'
                    : 'text-[var(--text-sidebar)] hover:bg-white/10',
                ]"
                @click="navigate(child.path)"
              >
                {{ child.name }}
              </button>
            </div>
          </div>

          <!-- Item thông thường -->
          <button
            v-else
            :class="[
              'w-full flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-sm)] text-sm font-medium admin-transition',
              isActive(item.path)
                ? 'bg-[var(--bg-sidebar-active)] text-[var(--text-sidebar-active)]'
                : 'text-[var(--text-sidebar)] hover:bg-white/10',
            ]"
            :title="!sidebarOpen ? item.name : ''"
            @click="navigate(item.path)"
          >
            <component :is="item.icon" class="w-5 h-5 shrink-0" />
            <span v-if="sidebarOpen">{{ item.name }}</span>
          </button>
        </template>
      </nav>

      <!-- Sidebar Footer — User info + Logout -->
      <div class="px-2 py-3 border-t border-white/10">
        <div v-if="sidebarOpen" class="flex items-center gap-3 px-3 py-2 rounded-[var(--radius-sm)] bg-white/5 mb-2">
          <div class="w-8 h-8 rounded-full bg-[#4F46E5] flex items-center justify-center shrink-0">
            <Shield class="w-4 h-4 text-white" />
          </div>
          <div class="flex-1 min-w-0">
            <p class="text-xs font-semibold text-white truncate">{{ authStore.user?.fullName || 'Admin' }}</p>
            <p class="text-[10px] text-[var(--text-sidebar)] truncate">{{ authStore.user?.email }}</p>
          </div>
        </div>
        <button
          :class="[
            'w-full flex items-center gap-3 px-3 py-2.5 rounded-[var(--radius-sm)] text-sm admin-transition',
            'text-red-300 hover:bg-red-500/20 hover:text-red-200',
          ]"
          :title="!sidebarOpen ? 'Đăng xuất' : ''"
          @click="showLogoutConfirm = true"
        >
          <LogOut class="w-5 h-5 shrink-0" />
          <span v-if="sidebarOpen">Đăng xuất</span>
        </button>
      </div>
    </aside>

    <!-- ============================================================
         MAIN CONTENT
         ============================================================ -->
    <div class="flex-1 flex flex-col overflow-hidden">
      <!-- Topbar -->
      <header class="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-sm shrink-0">
        <div class="flex items-center gap-3">
          <h1 class="text-lg font-semibold text-[var(--text-main)]">{{ pageTitle }}</h1>
          <!-- Badge ADMIN rõ ràng ở topbar để phân biệt môi trường -->
          <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--color-primary-subtle)] text-[var(--color-primary)] border border-[var(--color-primary)]/20">
            ADMIN DASHBOARD
          </span>
        </div>
        <div class="flex items-center gap-3">
          <!-- Thông báo placeholder -->
          <button class="relative p-2 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] admin-transition">
            <Bell class="w-5 h-5" />
            <span class="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500"></span>
          </button>
          <!-- Avatar admin -->
          <div class="w-8 h-8 rounded-full bg-[#4F46E5] flex items-center justify-center">
            <Shield class="w-4 h-4 text-white" />
          </div>
        </div>
      </header>

      <!-- Page content -->
      <main class="flex-1 overflow-y-auto p-6">
        <router-view />
      </main>
    </div>

    <!-- Confirm Dialog — Đăng xuất -->
    <ConfirmDialog
      :open="showLogoutConfirm"
      title="Xác nhận đăng xuất"
      message="Bạn có chắc muốn đăng xuất khỏi Admin Dashboard không?"
      confirm-label="Đăng xuất"
      cancel-label="Hủy"
      variant="warning"
      :loading="loggingOut"
      @confirm="handleLogout"
      @cancel="showLogoutConfirm = false"
    />
  </div>
</template>

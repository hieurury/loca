<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, nextTick } from 'vue'
import {
  Compass,
  Layers,
  MapPin,
  Route,
  Search,
  User,
  LogOut,
  X,
  Menu,
  LogIn,
} from 'lucide-vue-next'
import { RouterLink } from 'vue-router'
import { useAuthStore } from '../../store/auth.js'
import ActionModal from './ActionModal.vue'
import NotificationBell from './NotificationBell.vue'
import { toastSuccess } from '../../utils/toast.js'

export interface NavItem {
  id: string
  label: string
  icon: any
  route?: string
  badge?: string
}

interface Props {
  discoveryMode?: string
  activeTab?: string
  userLocation?: [number, number] | null
  searchKeyword?: string
}

const props = withDefaults(defineProps<Props>(), {
  activeTab: 'map',
  userLocation: null,
  searchKeyword: '',
})

const emit = defineEmits<{
  (e: 'toggle-combined'): void
  (e: 'navigate', tabId: string): void
  (e: 'search', query: string): void
  (e: 'clear-search'): void
  (e: 'change-language', lang: 'vi' | 'en'): void
  (e: 'user-action', action: 'profile' | 'bookmarks' | 'settings' | 'logout'): void
  (
    e: 'open-feedback',
    scope: { sourceKind?: 'REQUEST' | 'CONNECTION'; sourceId?: string },
  ): void
}>()

// Danh mục các trang điều hướng
const navItems: NavItem[] = [
  { id: 'map', label: 'Bản đồ', icon: Compass },
  { id: 'catalog', label: 'Danh mục', icon: Layers },
  { id: 'tours', label: 'Chuyến tham quan', icon: Route },
]

const currentActiveTab = computed(() => props.activeTab)
const searchLabel=computed(()=>props.discoveryMode==='both'?'Tìm trên bản đồ':props.discoveryMode==='tourism'?'Tìm địa điểm du lịch':'Tìm dịch vụ quanh bạn')

// Quản lý trạng thái tìm kiếm inline trên Navbar
const isSearchExpanded = ref(Boolean(props.searchKeyword))
const searchInputRef = ref<HTMLInputElement | null>(null)
const searchContainerRef = ref<HTMLElement | null>(null)
const internalSearchQuery = ref(props.searchKeyword || '')

// Dropdowns
const isUserMenuOpen = ref(false)
const isMobileNavOpen = ref(false)
const isLogoutConfirmOpen = ref(false)
const isLoggingOut = ref(false)

// Khởi tạo Auth Store
const authStore = useAuthStore()

const userInitial = computed(() => {
  if (!authStore.user?.fullName) return 'U'
  return authStore.user.fullName.trim().charAt(0).toUpperCase()
})

const userDisplayName = computed(() => {
  return authStore.user?.fullName || 'Người dùng LOCA'
})

const userDisplayContact = computed(() => {
  return authStore.user?.email || authStore.user?.phone || ''
})


// Template refs để xử lý click-outside
const userDropdownRef = ref<HTMLElement | null>(null)
const mobileNavRef = ref<HTMLElement | null>(null)
const notificationBellRef = ref<InstanceType<typeof NotificationBell> | null>(null)

// Đồng bộ từ khóa tìm kiếm khi component cha thay đổi
import { watch } from 'vue'
watch(
  () => props.searchKeyword,
  (newVal) => {
    internalSearchQuery.value = newVal || ''
    if (newVal) {
      isSearchExpanded.value = true
    }
  },
)


function handleTabClick(item: NavItem) {
  isMobileNavOpen.value = false
  emit('navigate', item.id)
}

/**
 * Mở ô input tìm kiếm ngay trên Navbar và tự động focus con trỏ
 */
function openSearchInput() {
  isSearchExpanded.value = true
  isUserMenuOpen.value = false
  isMobileNavOpen.value = false
  notificationBellRef.value?.close()

  nextTick(() => {
    searchInputRef.value?.focus()
  })
}

function handleSearchInput(e: Event) {
  const val = (e.target as HTMLInputElement).value
  internalSearchQuery.value = val
  emit('search', val)
}

function handleClearSearch() {
  internalSearchQuery.value = ''
  emit('clear-search')
  nextTick(() => {
    searchInputRef.value?.focus()
  })
}

function closeSearchInput() {
  if (!internalSearchQuery.value.trim()) {
    isSearchExpanded.value = false
  }
}

function toggleUserMenu() {
  isUserMenuOpen.value = !isUserMenuOpen.value
  if (isUserMenuOpen.value) {
    isMobileNavOpen.value = false
    notificationBellRef.value?.close()
  }
}

async function handleUserAction(action: 'profile' | 'bookmarks' | 'settings' | 'logout') {
  isUserMenuOpen.value = false
  if (action === 'logout') {
    isLogoutConfirmOpen.value = true
    return
  }
  emit('user-action', action)
}

async function confirmLogout() {
  if (isLoggingOut.value) return
  isLoggingOut.value = true
  try {
    await authStore.logout()
    isLogoutConfirmOpen.value = false
    toastSuccess('Đã đăng xuất khỏi tài khoản.')
    emit('user-action', 'logout')
  } finally {
    isLoggingOut.value = false
  }
}

function toggleMobileNav() {
  isMobileNavOpen.value = !isMobileNavOpen.value
  if (isMobileNavOpen.value) {
    isUserMenuOpen.value = false
    notificationBellRef.value?.close()
  }
}

// Xử lý đóng dropdown khi click ra ngoài
function handleDocumentClick(e: MouseEvent) {
  const target = e.target as Node

  if (userDropdownRef.value && !userDropdownRef.value.contains(target)) {
    isUserMenuOpen.value = false
  }
  if (mobileNavRef.value && !mobileNavRef.value.contains(target)) {
    isMobileNavOpen.value = false
  }
  if (searchContainerRef.value && !searchContainerRef.value.contains(target)) {
    if (!internalSearchQuery.value.trim()) {
      isSearchExpanded.value = false
    }
  }
}

// Bắt phím tắt ⌘K / Ctrl+K mở tìm kiếm và Escape để đóng
function handleKeyDown(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    if (isSearchExpanded.value) {
      closeSearchInput()
    } else {
      openSearchInput()
    }
  } else if (e.key === 'Escape') {
    closeSearchInput()
    isUserMenuOpen.value = false
    isMobileNavOpen.value = false
    notificationBellRef.value?.close()
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', handleDocumentClick)
  window.addEventListener('keydown', handleKeyDown)
})

onUnmounted(() => {
  document.removeEventListener('pointerdown', handleDocumentClick)
  window.removeEventListener('keydown', handleKeyDown)
})

</script>

<template>
  <header class="map-navbar" :class="{ 'is-searching': isSearchExpanded }" role="banner">
    <div class="map-navigation-island">
      <RouterLink to="/" class="map-brand" title="Trang chủ LOCA Maps"><span class="brand-symbol"><MapPin :size="24" :stroke-width="2.5" /></span><div><h1>LOCA<span class="brand-dot">.</span></h1><span class="map-brand-context">Kết nối quanh bạn</span></div></RouterLink>
      <nav class="map-desktop-nav" aria-label="Điều hướng chính">
        <button v-for="item in navItems" :key="item.id" :aria-label="item.label" :title="item.label" type="button" :class="{ 'is-active': currentActiveTab === item.id }" :aria-current="currentActiveTab === item.id ? 'page' : undefined" @click="handleTabClick(item)"><component :is="item.icon" :size="18" /><span>{{ item.label }}</span></button>
      </nav>
      <div ref="mobileNavRef" class="map-mobile-menu">
        <button type="button" class="map-icon-button" aria-label="Danh mục điều hướng" :aria-expanded="isMobileNavOpen" @click="toggleMobileNav"><Menu :size="20" /></button>
        <div v-if="isMobileNavOpen" class="map-menu map-navigation-menu"><button v-for="item in navItems" :key="item.id" :aria-label="item.label" :title="item.label" type="button" @click="handleTabClick(item)"><component :is="item.icon" :size="18" />{{item.label}}</button></div>
      </div>
    </div>
    <div ref="searchContainerRef" class="map-search-island" :class="{ 'has-focus': isSearchExpanded }">
      <button v-if="!isSearchExpanded" type="button" class="map-search-prompt" aria-label="Mở tìm kiếm" @click="openSearchInput"><Search :size="20" /><span>{{internalSearchQuery || searchLabel}}</span><kbd>⌘K</kbd></button>
      <template v-else><Search :size="20" /><input ref="searchInputRef" :value="internalSearchQuery" type="search" :aria-label="searchLabel" :placeholder="searchLabel" @input="handleSearchInput" @keydown.esc="closeSearchInput" /><button v-if="internalSearchQuery" type="button" class="map-icon-button" aria-label="Xóa từ khóa tìm kiếm" @click="handleClearSearch"><X :size="18" /></button><button v-else type="button" class="map-icon-button" aria-label="Thu nhỏ tìm kiếm" @click="closeSearchInput"><X :size="18" /></button></template>
    </div>
    <div class="map-account-island">
      <NotificationBell
        v-if="authStore.isAuthenticated"
        ref="notificationBellRef"
        @opened="isUserMenuOpen = false; isMobileNavOpen = false"
        @open-feedback="emit('open-feedback', $event)"
        @open-profile="handleUserAction('profile')"
      />
      <div v-if="authStore.isAuthenticated" ref="userDropdownRef" class="map-menu-anchor">
        <button type="button" class="map-account-avatar" aria-label="Tài khoản người dùng" :title="`Tài khoản: ${userDisplayName}`" :aria-expanded="isUserMenuOpen" @click="toggleUserMenu">{{userInitial}}</button>
        <div v-if="isUserMenuOpen" class="map-menu map-user-menu"><div class="map-account-summary"><strong>{{userDisplayName}}</strong><span v-if="userDisplayContact">{{userDisplayContact}}</span></div><button type="button" @click="handleUserAction('profile')"><User :size="18" />Hồ sơ cá nhân</button><button type="button" class="map-logout" @click="handleUserAction('logout')"><LogOut :size="18" />Đăng xuất</button></div>
      </div>
      <RouterLink v-else to="/login" class="map-login"><LogIn :size="18" /><span>Đăng nhập</span></RouterLink>
    </div>
    <Teleport to="body">
      <ActionModal
        :is-open="isLogoutConfirmOpen"
        type="confirm"
        title="Xác nhận đăng xuất"
        message="Bạn có chắc chắn muốn đăng xuất khỏi tài khoản hiện tại không?"
        confirm-text="Đăng xuất"
        cancel-text="Ở lại"
        :is-loading="isLoggingOut"
        @confirm="confirmLogout"
        @cancel="isLogoutConfirmOpen = false"
        @close="isLogoutConfirmOpen = false"
      />
    </Teleport>
  </header>
</template>

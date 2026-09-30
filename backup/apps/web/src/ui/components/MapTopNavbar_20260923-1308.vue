<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, nextTick } from 'vue'
import {
  Compass,
  Layers,
  MapPin,
  Users,
  Search,
  Globe,
  ChevronDown,
  User,
  Bookmark,
  Settings,
  LogOut,
  Check,
  X,
  Menu,
  Sparkles,
  Utensils,
  Coffee,
  Fuel,
  Hotel,
  Hospital,
  CreditCard,
  Zap,
  Landmark,
} from 'lucide-vue-next'

export interface NavItem {
  id: string
  label: string
  icon: any
  route?: string
  badge?: string
}

interface Props {
  activeTab?: string
  userLocation?: [number, number] | null
}

const props = withDefaults(defineProps<Props>(), {
  activeTab: 'explore',
  userLocation: null,
})

const emit = defineEmits<{
  (e: 'navigate', tabId: string): void
  (e: 'search', query: string): void
  (e: 'change-language', lang: 'vi' | 'en'): void
  (e: 'user-action', action: 'profile' | 'bookmarks' | 'settings' | 'logout'): void
}>()

// Danh mục các trang điều hướng
const navItems: NavItem[] = [
  { id: 'explore', label: 'Khám phá', icon: Compass },
  { id: 'services', label: 'Dịch vụ', icon: Layers, badge: 'Mới' },
  { id: 'places', label: 'Địa điểm', icon: MapPin },
  { id: 'community', label: 'Cộng đồng', icon: Users },
]

const currentActiveTab = ref(props.activeTab)

// Quản lý trạng thái đóng/mở các dropdown / modal tìm kiếm trung tâm
const isSearchOpen = ref(false)
const isLangMenuOpen = ref(false)
const isUserMenuOpen = ref(false)
const isMobileNavOpen = ref(false)

// Trạng thái tìm kiếm
const searchQuery = ref('')
const centerSearchInputRef = ref<HTMLInputElement | null>(null)

// Danh mục tiện ích tìm kiếm chi tiết kèm icon
const quickCategoriesDetailed = [
  { label: 'Quán ăn', icon: Utensils },
  { label: 'Cà phê', icon: Coffee },
  { label: 'Trạm xăng', icon: Fuel },
  { label: 'Khách sạn', icon: Hotel },
  { label: 'Bệnh viện', icon: Hospital },
  { label: 'Ngân hàng / ATM', icon: CreditCard },
  { label: 'Điểm sạc EV', icon: Zap },
  { label: 'Danh lam thắng cảnh', icon: Landmark },
]

// Địa điểm tìm kiếm nổi bật mẫu
const suggestedPlaces = [
  { name: 'Hồ Hoàn Kiếm', address: 'Quận Hoàn Kiếm, Hà Nội', category: 'Danh lam' },
  { name: 'Nhà hát Lớn Hà Nội', address: 'Số 1 Tràng Tiền, Hoàn Kiếm', category: 'Văn hóa' },
  { name: 'Trung tâm Hội nghị Quốc gia', address: 'Đại lộ Thăng Long, Nam Từ Liêm', category: 'Sự kiện' },
]

// Ngôn ngữ hiện tại
const currentLanguage = ref<'vi' | 'en'>('vi')

// Template refs để xử lý click-outside
const langDropdownRef = ref<HTMLElement | null>(null)
const userDropdownRef = ref<HTMLElement | null>(null)
const mobileNavRef = ref<HTMLElement | null>(null)

function handleTabClick(item: NavItem) {
  currentActiveTab.value = item.id
  isMobileNavOpen.value = false
  emit('navigate', item.id)
}

/**
 * Mở modal tìm kiếm trung tâm màn hình và tự động target/focus con trỏ chuột vào ô input
 */
function openSearchModal() {
  isSearchOpen.value = true
  isLangMenuOpen.value = false
  isUserMenuOpen.value = false
  isMobileNavOpen.value = false

  nextTick(() => {
    centerSearchInputRef.value?.focus()
  })
}

function closeSearchModal() {
  isSearchOpen.value = false
}

function handleExecuteSearch() {
  if (searchQuery.value.trim()) {
    emit('search', searchQuery.value.trim())
    isSearchOpen.value = false
  }
}

function handleSelectCategory(cat: string) {
  searchQuery.value = cat
  emit('search', cat)
  isSearchOpen.value = false
}

function clearSearch() {
  searchQuery.value = ''
  centerSearchInputRef.value?.focus()
}

function toggleLangMenu() {
  isLangMenuOpen.value = !isLangMenuOpen.value
  if (isLangMenuOpen.value) {
    isUserMenuOpen.value = false
    isMobileNavOpen.value = false
  }
}

function selectLanguage(lang: 'vi' | 'en') {
  currentLanguage.value = lang
  isLangMenuOpen.value = false
  emit('change-language', lang)
}

function toggleUserMenu() {
  isUserMenuOpen.value = !isUserMenuOpen.value
  if (isUserMenuOpen.value) {
    isLangMenuOpen.value = false
    isMobileNavOpen.value = false
  }
}

function handleUserAction(action: 'profile' | 'bookmarks' | 'settings' | 'logout') {
  isUserMenuOpen.value = false
  emit('user-action', action)
}

function toggleMobileNav() {
  isMobileNavOpen.value = !isMobileNavOpen.value
  if (isMobileNavOpen.value) {
    isLangMenuOpen.value = false
    isUserMenuOpen.value = false
  }
}

// Xử lý đóng dropdown khi click ra ngoài
function handleDocumentClick(e: MouseEvent) {
  const target = e.target as Node

  if (langDropdownRef.value && !langDropdownRef.value.contains(target)) {
    isLangMenuOpen.value = false
  }
  if (userDropdownRef.value && !userDropdownRef.value.contains(target)) {
    isUserMenuOpen.value = false
  }
  if (mobileNavRef.value && !mobileNavRef.value.contains(target)) {
    isMobileNavOpen.value = false
  }
}

// Bắt phím tắt ⌘K / Ctrl+K mở tìm kiếm và Escape để đóng
function handleKeyDown(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    if (isSearchOpen.value) {
      closeSearchModal()
    } else {
      openSearchModal()
    }
  } else if (e.key === 'Escape') {
    closeSearchModal()
    isLangMenuOpen.value = false
    isUserMenuOpen.value = false
    isMobileNavOpen.value = false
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

const currentLangLabel = computed(() => {
  return currentLanguage.value === 'vi' ? 'VI' : 'EN'
})
</script>

<template>
  <header
    class="relative z-40 select-none w-full max-w-7xl mx-auto transition-all duration-200"
    role="banner"
  >
    <!-- KHUNG NAVIGATION CHÍNH DẠNG NỔI (FROSTED GLASS PANEL) -->
    <div
      class="glass-panel relative z-40 flex items-center justify-between h-14 sm:h-15 px-3 sm:px-4.5 rounded-2xl shadow-xl transition-all"
    >
      <!-- ================= 1. KHU VỰC BÊN TRÁI: LOGO & CÁC TRANG KHÁC ================= -->
      <div class="flex items-center gap-1 sm:gap-2">
        <!-- Nút Menu trên thiết bị di động (Mobile Hamburger) -->
        <div ref="mobileNavRef" class="relative md:hidden">
          <button
            type="button"
            class="w-9 h-9 flex items-center justify-center rounded-xl text-(--text-main) hover:text-[#0F6E56] hover:bg-(--bg-surface-subtle) active:scale-95 transition-all cursor-pointer"
            aria-label="Danh mục điều hướng"
            @click="toggleMobileNav"
          >
            <Menu class="w-5 h-5" />
          </button>

          <!-- Dropdown Navigation trên Mobile -->
          <Transition name="loca-popover-fade">
            <div
              v-if="isMobileNavOpen"
              class="glass-panel absolute left-0 top-full mt-2 w-52 rounded-2xl p-1.5 shadow-2xl z-50 flex flex-col gap-1 border border-(--border-subtle)"
            >
              <button
                v-for="item in navItems"
                :key="item.id"
                type="button"
                class="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-all text-left cursor-pointer"
                :class="[
                  currentActiveTab === item.id
                    ? 'text-[#0F6E56] bg-[#0F6E56]/12 font-semibold'
                    : 'text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle)',
                ]"
                @click="handleTabClick(item)"
              >
                <component :is="item.icon" class="w-4 h-4 shrink-0" />
                <span>{{ item.label }}</span>
                <span
                  v-if="item.badge"
                  class="ml-auto text-[9px] font-bold text-white bg-[#D85A30] px-1.5 py-0.2 rounded-full uppercase"
                >
                  {{ item.badge }}
                </span>
              </button>
            </div>
          </Transition>
        </div>

        <!-- Logo & Thương hiệu LOCA -->
        <a
          href="/"
          class="flex items-center gap-2 px-1.5 py-1 rounded-xl group transition-transform active:scale-98 cursor-pointer"
          title="Trang chủ LOCA Maps"
        >
          <!-- Vector Icon Logo LOCA độc quyền -->
          <div class="relative w-8 h-8 sm:w-8.5 sm:h-8.5 flex items-center justify-center shrink-0">
            <svg
              viewBox="0 0 36 36"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              class="w-full h-full drop-shadow-sm group-hover:scale-105 transition-transform duration-200"
            >
              <defs>
                <linearGradient id="locaBrandGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#189877" />
                  <stop offset="60%" stop-color="#0F6E56" />
                  <stop offset="100%" stop-color="#08503E" />
                </linearGradient>
                <linearGradient id="locaAccentGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#F27A52" />
                  <stop offset="100%" stop-color="#D85A30" />
                </linearGradient>
              </defs>
              <!-- Thân định vị ngoài -->
              <path
                d="M18 2C10.82 2 5 7.82 5 15C5 23.5 16.2 33.2 16.7 33.6C17.1 33.9 17.5 34.1 18 34.1C18.5 34.1 18.9 33.9 19.3 33.6C19.8 33.2 31 23.5 31 15C31 7.82 25.18 2 18 2Z"
                fill="url(#locaBrandGrad)"
              />
              <!-- Vành phản quang trắng ngọc trai -->
              <path
                d="M18 2C10.82 2 5 7.82 5 15C5 23.5 16.2 33.2 16.7 33.6C17.1 33.9 17.5 34.1 18 34.1C18.5 34.1 18.9 33.9 19.3 33.6C19.8 33.2 31 23.5 31 15C31 7.82 25.18 2 18 2Z"
                stroke="#FFFFFF"
                stroke-width="1.8"
                stroke-linejoin="round"
              />
              <!-- Tâm lõi la bàn đa giác -->
              <circle cx="18" cy="14.5" r="5.5" fill="#FFFFFF" />
              <polygon points="18,10.5 20.8,14.5 18,18.5 15.2,14.5" fill="url(#locaAccentGrad)" />
            </svg>
          </div>

          <!-- Nhãn thương hiệu -->
          <div class="flex items-center tracking-tight">
            <span class="text-base sm:text-lg font-black text-(--text-main) tracking-wide">
              LOCA
            </span>
            <span class="text-[#0F6E56] font-extrabold text-base sm:text-lg">.</span>
            <span
              class="hidden lg:inline-flex items-center text-[10px] font-bold text-[#0F6E56] bg-[#0F6E56]/10 px-1.5 py-0.2 rounded-md ml-1.5 uppercase tracking-wider"
            >
              MAPS
            </span>
          </div>
        </a>

        <!-- Thanh phân cách dọc thanh lịch -->
        <div class="hidden md:block w-px h-5 bg-(--border-subtle) mx-1.5 sm:mx-2" />

        <!-- Danh mục các trang khác (Desktop Navigation Links) -->
        <nav class="hidden md:flex items-center gap-1" aria-label="Điều hướng chính">
          <button
            v-for="item in navItems"
            :key="item.id"
            type="button"
            class="relative flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-medium transition-all active:scale-95 cursor-pointer"
            :class="[
              currentActiveTab === item.id
                ? 'text-[#0F6E56] bg-[#0F6E56]/12 font-semibold shadow-2xs'
                : 'text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle)',
            ]"
            @click="handleTabClick(item)"
          >
            <component :is="item.icon" class="w-4 h-4 shrink-0" />
            <span>{{ item.label }}</span>
            <span
              v-if="item.badge"
              class="text-[9px] font-bold text-white bg-[#D85A30] px-1 py-0.2 rounded-md uppercase leading-none shadow-2xs"
            >
              {{ item.badge }}
            </span>
          </button>
        </nav>
      </div>

      <!-- ================= 2. KHU VỰC BÊN PHẢI: NÚT TÌM KIẾM (ICON), CHỌN NGÔN NGỮ, AVATAR ================= -->
      <div class="flex items-center gap-1 sm:gap-2">
        <!-- 2.1. NÚT TÌM KIẾM THUẦN TÚY (ICON BUTTON VỚI TOOLTIP ⌘K) -->
        <div class="relative group">
          <button
            type="button"
            class="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center rounded-xl text-(--text-main) hover:text-[#0F6E56] hover:bg-(--bg-surface-subtle) active:scale-95 transition-all cursor-pointer"
            title="Tìm kiếm địa điểm, dịch vụ (⌘K)"
            aria-label="Mở tìm kiếm"
            @click="openSearchModal"
          >
            <Search class="w-4.5 h-4.5" />
          </button>

          <!-- Tooltip nổi bật hiển thị phím tắt ⌘K -->
          <span
            class="pointer-events-none absolute top-full left-1/2 -translate-x-1/2 mt-2 hidden group-hover:flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-(--bg-surface) text-(--text-main) border border-(--border-subtle) rounded-lg shadow-lg whitespace-nowrap z-50"
          >
            <span>Tìm kiếm</span>
            <kbd class="px-1 py-0.2 text-[10px] font-mono text-(--text-muted) bg-(--bg-surface-subtle) rounded border border-(--border-subtle)">⌘K</kbd>
          </span>
        </div>

        <!-- 2.2. NÚT CHỌN NGÔN NGỮ (LANGUAGE SELECTOR) -->
        <div ref="langDropdownRef" class="relative">
          <button
            type="button"
            class="flex items-center gap-1.5 h-9 sm:h-10 px-2.5 rounded-xl text-(--text-main) hover:text-[#0F6E56] hover:bg-(--bg-surface-subtle) active:scale-95 transition-all cursor-pointer group"
            :title="`Ngôn ngữ hiện tại: ${currentLanguage === 'vi' ? 'Tiếng Việt' : 'English'}`"
            aria-label="Chọn ngôn ngữ"
            @click="toggleLangMenu"
          >
            <Globe class="w-4 h-4 text-(--text-muted) group-hover:text-[#0F6E56] transition-colors" />
            <span class="text-xs font-bold tracking-wider">
              {{ currentLangLabel }}
            </span>
            <ChevronDown
              class="w-3 h-3 text-(--text-muted) transition-transform duration-200"
              :class="{ 'rotate-180 text-[#0F6E56]': isLangMenuOpen }"
            />
          </button>

          <!-- Dropdown chọn ngôn ngữ -->
          <Transition name="loca-popover-fade">
            <div
              v-if="isLangMenuOpen"
              class="glass-panel absolute right-0 top-full mt-2 w-40 rounded-2xl p-1.5 shadow-2xl z-50 flex flex-col gap-1 border border-(--border-subtle)"
            >
              <button
                type="button"
                class="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer text-left"
                :class="[
                  currentLanguage === 'vi'
                    ? 'text-[#0F6E56] bg-[#0F6E56]/12 font-semibold'
                    : 'text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle)',
                ]"
                @click="selectLanguage('vi')"
              >
                <span>Tiếng Việt</span>
                <Check v-if="currentLanguage === 'vi'" class="w-3.5 h-3.5 text-[#0F6E56]" />
              </button>

              <button
                type="button"
                class="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer text-left"
                :class="[
                  currentLanguage === 'en'
                    ? 'text-[#0F6E56] bg-[#0F6E56]/12 font-semibold'
                    : 'text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle)',
                ]"
                @click="selectLanguage('en')"
              >
                <span>English</span>
                <Check v-if="currentLanguage === 'en'" class="w-3.5 h-3.5 text-[#0F6E56]" />
              </button>
            </div>
          </Transition>
        </div>

        <!-- 2.3. AVATAR USER & MENU TÀI KHOẢN -->
        <div ref="userDropdownRef" class="relative">
          <button
            type="button"
            class="relative w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center p-0.5 ring-2 ring-(--border-subtle) hover:ring-[#0F6E56] active:scale-95 transition-all cursor-pointer select-none group"
            title="Tài khoản người dùng"
            aria-label="Tài khoản người dùng"
            @click="toggleUserMenu"
          >
            <!-- Khối Avatar với Gradient Teal 600 thanh lịch -->
            <div
              class="w-full h-full rounded-full bg-linear-to-tr from-[#0F6E56] to-[#148A6D] flex items-center justify-center text-white font-bold text-xs shadow-xs"
            >
              H
            </div>

            <!-- Chấm báo trạng thái trực tuyến (Online Status Green Dot) -->
            <span
              class="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-(--bg-surface) shadow-2xs"
            />
          </button>

          <!-- Dropdown Menu tài khoản người dùng -->
          <Transition name="loca-popover-fade">
            <div
              v-if="isUserMenuOpen"
              class="glass-panel absolute right-0 top-full mt-2 w-56 rounded-2xl p-1.5 shadow-2xl z-50 border border-(--border-subtle)"
            >
              <!-- Thông tin người dùng tóm tắt -->
              <div class="px-3 py-2.5 border-b border-(--border-subtle) mb-1">
                <div class="flex items-center gap-2.5">
                  <div
                    class="w-8 h-8 rounded-full bg-linear-to-tr from-[#0F6E56] to-[#148A6D] flex items-center justify-center text-white font-bold text-xs"
                  >
                    H
                  </div>
                  <div class="flex flex-col min-w-0">
                    <span class="text-xs font-semibold text-(--text-main) truncate">
                      Người dùng LOCA
                    </span>
                    <span class="text-[11px] text-(--text-muted) truncate">
                      loca.user@gmail.com
                    </span>
                  </div>
                </div>
              </div>

              <!-- Danh sách hành động tài khoản -->
              <div class="flex flex-col gap-0.5">
                <button
                  type="button"
                  class="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle) transition-all text-left cursor-pointer"
                  @click="handleUserAction('profile')"
                >
                  <User class="w-4 h-4 text-[#0F6E56]" />
                  <span>Hồ sơ cá nhân</span>
                </button>

                <button
                  type="button"
                  class="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle) transition-all text-left cursor-pointer"
                  @click="handleUserAction('bookmarks')"
                >
                  <Bookmark class="w-4 h-4 text-amber-500" />
                  <span>Địa điểm đã lưu</span>
                </button>

                <button
                  type="button"
                  class="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-surface-subtle) transition-all text-left cursor-pointer"
                  @click="handleUserAction('settings')"
                >
                  <Settings class="w-4 h-4 text-slate-500" />
                  <span>Cài đặt & Tùy chọn</span>
                </button>

                <!-- Đường kẻ phân cách -->
                <div class="w-full h-px bg-(--border-subtle) my-1" />

                <!-- Đăng xuất -->
                <button
                  type="button"
                  class="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#D85A30] hover:bg-[#D85A30]/10 transition-all text-left cursor-pointer"
                  @click="handleUserAction('logout')"
                >
                  <LogOut class="w-4 h-4 text-[#D85A30]" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            </div>
          </Transition>
        </div>
      </div>
    </div>

    <!-- ================= 3. GIAO DIỆN TÌM KIẾM TRUNG TÂM MÀN HÌNH (SPOTLIGHT SEARCH MODAL) ================= -->
    <Teleport to="body">
      <Transition name="loca-spotlight-fade">
        <div
          v-if="isSearchOpen"
          class="fixed inset-0 z-100 flex items-start justify-center pt-16 sm:pt-24 md:pt-28 px-4 bg-black/45 backdrop-blur-md select-none"
          role="dialog"
          aria-modal="true"
          aria-label="Tìm kiếm không gian LOCA"
          @pointerdown.self="closeSearchModal"
        >
          <div
            class="glass-panel w-full max-w-2xl rounded-2xl shadow-2xl border border-(--border-subtle) overflow-hidden flex flex-col transition-all bg-(--bg-surface-glass)"
          >
            <!-- 3.1. Header: Ô nhập liệu tìm kiếm trung tâm lớn, tự động target con trỏ -->
            <div
              class="flex items-center gap-3 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-(--border-subtle) bg-(--bg-surface)/60"
            >
              <Search class="w-5 h-5 sm:w-6 sm:h-6 text-[#0F6E56] shrink-0" />
              <input
                ref="centerSearchInputRef"
                v-model="searchQuery"
                type="text"
                placeholder="Tìm kiếm địa điểm, quán ăn, dịch vụ, trạm xăng..."
                class="w-full bg-transparent text-base sm:text-lg font-medium text-(--text-main) placeholder:text-(--text-muted) outline-none"
                @keydown.enter="handleExecuteSearch"
              />
              <button
                v-if="searchQuery"
                type="button"
                class="text-(--text-muted) hover:text-(--text-main) p-1.5 rounded-lg hover:bg-(--bg-surface-subtle) transition-colors cursor-pointer"
                title="Xóa từ khóa"
                @click="clearSearch"
              >
                <X class="w-4 h-4" />
              </button>
              <button
                type="button"
                class="flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-mono text-(--text-muted) bg-(--bg-surface-subtle) hover:bg-(--bg-surface) border border-(--border-subtle) transition-colors cursor-pointer"
                title="Đóng tìm kiếm (Esc)"
                @click="closeSearchModal"
              >
                <span>ESC</span>
              </button>
            </div>

            <!-- 3.2. Body: Không gian hiển thị danh mục và gợi ý tìm kiếm rộng rãi -->
            <div class="p-4 sm:p-5 max-h-[60vh] overflow-y-auto flex flex-col gap-4">
              <!-- Danh mục tiện ích phổ biến -->
              <div>
                <div class="flex items-center justify-between text-xs font-semibold text-(--text-muted) mb-2.5 px-0.5">
                  <span class="flex items-center gap-1.5">
                    <Sparkles class="w-3.5 h-3.5 text-[#D85A30]" /> Danh mục tiện ích phổ biến
                  </span>
                  <span class="text-[11px] text-(--text-muted)">Nhấp để lọc nhanh</span>
                </div>
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    v-for="cat in quickCategoriesDetailed"
                    :key="cat.label"
                    type="button"
                    class="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-(--bg-surface-subtle) text-(--text-main) hover:bg-[#0F6E56]/12 hover:text-[#0F6E56] hover:border-[#0F6E56]/30 border border-(--border-subtle) transition-all active:scale-97 cursor-pointer text-left group"
                    @click="handleSelectCategory(cat.label)"
                  >
                    <component
                      :is="cat.icon"
                      class="w-4 h-4 text-(--text-muted) group-hover:text-[#0F6E56] shrink-0 transition-colors"
                    />
                    <span class="text-xs font-medium truncate">{{ cat.label }}</span>
                  </button>
                </div>
              </div>

              <!-- Gợi ý địa điểm nổi bật -->
              <div class="border-t border-(--border-subtle) pt-3.5">
                <div class="text-xs font-semibold text-(--text-muted) mb-2.5 px-0.5 flex items-center gap-1.5">
                  <Compass class="w-3.5 h-3.5 text-[#0F6E56]" /> Địa điểm tìm kiếm nổi bật
                </div>
                <div class="flex flex-col gap-1">
                  <button
                    v-for="place in suggestedPlaces"
                    :key="place.name"
                    type="button"
                    class="flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-(--bg-surface-subtle) text-(--text-main) transition-all text-left cursor-pointer group"
                    @click="handleSelectCategory(place.name)"
                  >
                    <div class="flex items-center gap-3 min-w-0">
                      <div
                        class="w-8 h-8 rounded-lg bg-[#0F6E56]/10 flex items-center justify-center text-[#0F6E56] shrink-0"
                      >
                        <MapPin class="w-4 h-4" />
                      </div>
                      <div class="flex flex-col min-w-0">
                        <span class="text-xs sm:text-sm font-semibold group-hover:text-[#0F6E56] transition-colors truncate">
                          {{ place.name }}
                        </span>
                        <span class="text-[11px] text-(--text-muted) truncate">
                          {{ place.address }}
                        </span>
                      </div>
                    </div>
                    <span
                      class="text-[10px] font-bold text-[#0F6E56] bg-[#0F6E56]/10 px-2 py-0.5 rounded-md shrink-0 ml-2 uppercase"
                    >
                      {{ place.category }}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            <!-- 3.3. Footer: Hướng dẫn phím tắt & Bản quyền -->
            <div
              class="px-4 py-2.5 bg-(--bg-surface-subtle) border-t border-(--border-subtle) flex items-center justify-between text-[11px] text-(--text-muted)"
            >
              <div class="flex items-center gap-3">
                <span class="flex items-center gap-1">
                  <kbd
                    class="px-1.5 py-0.5 font-mono bg-(--bg-surface) border border-(--border-subtle) rounded shadow-2xs leading-none"
                  >Enter</kbd>
                  để tìm kiếm
                </span>
                <span class="hidden sm:flex items-center gap-1">
                  <kbd
                    class="px-1.5 py-0.5 font-mono bg-(--bg-surface) border border-(--border-subtle) rounded shadow-2xs leading-none"
                  >Esc</kbd>
                  để đóng
                </span>
              </div>
              <span class="text-[#0F6E56] font-medium flex items-center gap-1">
                <Sparkles class="w-3 h-3" /> Tìm kiếm không gian LOCA
              </span>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </header>
</template>

<style scoped>
/* Hiệu ứng chuyển cảnh cho dropdown / popover nhỏ */
.loca-popover-fade-enter-active,
.loca-popover-fade-leave-active {
  transition: opacity 0.18s cubic-bezier(0.16, 1, 0.3, 1),
    transform 0.18s cubic-bezier(0.16, 1, 0.3, 1);
}

.loca-popover-fade-enter-from,
.loca-popover-fade-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.97);
}

/* Hiệu ứng chuyển cảnh cho modal tìm kiếm trung tâm màn hình (Spotlight Search) */
.loca-spotlight-fade-enter-active,
.loca-spotlight-fade-leave-active {
  transition: opacity 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}

.loca-spotlight-fade-enter-active .glass-panel,
.loca-spotlight-fade-leave-active .glass-panel {
  transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1),
    opacity 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}

.loca-spotlight-fade-enter-from,
.loca-spotlight-fade-leave-to {
  opacity: 0;
}

.loca-spotlight-fade-enter-from .glass-panel,
.loca-spotlight-fade-leave-to .glass-panel {
  opacity: 0;
  transform: scale(0.96) translateY(-10px);
}
</style>

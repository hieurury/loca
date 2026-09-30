<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from 'vue'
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

// Quản lý trạng thái đóng/mở các dropdown/popover
const isSearchOpen = ref(false)
const isLangMenuOpen = ref(false)
const isUserMenuOpen = ref(false)
const isMobileNavOpen = ref(false)

// Trạng thái tìm kiếm
const searchQuery = ref('')
const searchInputRef = ref<HTMLInputElement | null>(null)

// Gợi ý danh mục nhanh
const quickCategories = [
  'Quán ăn',
  'Cà phê',
  'Trạm xăng',
  'Khách sạn',
  'Bệnh viện',
  'ATM',
  'Điểm sạc EV',
]

// Ngôn ngữ hiện tại
const currentLanguage = ref<'vi' | 'en'>('vi')

// Template refs để xử lý click-outside
const searchContainerRef = ref<HTMLElement | null>(null)
const langDropdownRef = ref<HTMLElement | null>(null)
const userDropdownRef = ref<HTMLElement | null>(null)
const mobileNavRef = ref<HTMLElement | null>(null)

function handleTabClick(item: NavItem) {
  currentActiveTab.value = item.id
  isMobileNavOpen.value = false
  emit('navigate', item.id)
}

function toggleSearch() {
  isSearchOpen.value = !isSearchOpen.value
  if (isSearchOpen.value) {
    isLangMenuOpen.value = false
    isUserMenuOpen.value = false
    isMobileNavOpen.value = false
    setTimeout(() => {
      searchInputRef.value?.focus()
    }, 100)
  }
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
  searchInputRef.value?.focus()
}

function toggleLangMenu() {
  isLangMenuOpen.value = !isLangMenuOpen.value
  if (isLangMenuOpen.value) {
    isSearchOpen.value = false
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
    isSearchOpen.value = false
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
    isSearchOpen.value = false
    isLangMenuOpen.value = false
    isUserMenuOpen.value = false
  }
}

// Xử lý đóng menu khi click ra ngoài
function handleDocumentClick(e: MouseEvent) {
  const target = e.target as Node

  if (searchContainerRef.value && !searchContainerRef.value.contains(target)) {
    isSearchOpen.value = false
  }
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
    toggleSearch()
  } else if (e.key === 'Escape') {
    isSearchOpen.value = false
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

      <!-- ================= 2. KHU VỰC BÊN PHẢI: TÌM KIẾM, NGÔN NGỮ, AVATAR ================= -->
      <div class="flex items-center gap-1 sm:gap-2">
        <!-- 2.1. NÚT VÀ KHUNG TÌM KIẾM (SEARCH BUTTON & MODAL/POPOVER) -->
        <div ref="searchContainerRef" class="relative">
          <!-- Nút kích hoạt tìm kiếm trên Desktop -->
          <button
            type="button"
            class="hidden sm:flex items-center gap-2 h-9 px-3 rounded-xl bg-(--bg-surface-subtle) border border-(--border-subtle) text-(--text-muted) hover:text-(--text-main) hover:border-(--border-hover) hover:bg-(--bg-surface) transition-all active:scale-98 cursor-pointer group"
            title="Tìm kiếm (⌘K)"
            aria-label="Mở tìm kiếm"
            @click="toggleSearch"
          >
            <Search class="w-4 h-4 text-(--text-muted) group-hover:text-[#0F6E56] transition-colors" />
            <span class="text-xs text-(--text-muted) tracking-wide pr-2">
              Tìm kiếm địa điểm, dịch vụ...
            </span>
            <kbd
              class="hidden lg:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono text-(--text-muted) bg-(--bg-surface) border border-(--border-subtle) rounded shadow-2xs leading-none"
            >
              ⌘K
            </kbd>
          </button>

          <!-- Nút tìm kiếm icon trên Mobile -->
          <button
            type="button"
            class="sm:hidden w-9 h-9 flex items-center justify-center rounded-xl text-(--text-main) hover:text-[#0F6E56] hover:bg-(--bg-surface-subtle) active:scale-95 transition-all cursor-pointer"
            title="Tìm kiếm"
            aria-label="Mở tìm kiếm"
            @click="toggleSearch"
          >
            <Search class="w-4.5 h-4.5" />
          </button>

          <!-- Popover / Hộp tìm kiếm nhanh mở rộng -->
          <Transition name="loca-popover-fade">
            <div
              v-if="isSearchOpen"
              class="glass-panel absolute right-0 top-full mt-2 w-[calc(100vw-2rem)] sm:w-96 rounded-2xl p-3 shadow-2xl z-50 border border-(--border-subtle)"
            >
              <!-- Ô nhập từ khóa tìm kiếm -->
              <div
                class="flex items-center gap-2 px-3 py-2 bg-(--bg-surface) rounded-xl border border-(--border-subtle) focus-within:border-[#0F6E56] focus-within:ring-2 focus-within:ring-[#0F6E56]/20 transition-all"
              >
                <Search class="w-4 h-4 text-[#0F6E56] shrink-0" />
                <input
                  ref="searchInputRef"
                  v-model="searchQuery"
                  type="text"
                  placeholder="Nhập tên địa điểm, tiện ích, dịch vụ..."
                  class="w-full bg-transparent text-sm text-(--text-main) placeholder:text-(--text-muted) outline-none"
                  @keydown.enter="handleExecuteSearch"
                />
                <button
                  v-if="searchQuery"
                  type="button"
                  class="text-(--text-muted) hover:text-(--text-main) p-1 rounded-lg hover:bg-(--bg-surface-subtle) cursor-pointer"
                  title="Xóa"
                  @click="clearSearch"
                >
                  <X class="w-3.5 h-3.5" />
                </button>
              </div>

              <!-- Gợi ý danh mục phổ biến -->
              <div class="mt-3">
                <div class="flex items-center justify-between text-[11px] font-semibold text-(--text-muted) mb-1.5 px-0.5">
                  <span class="flex items-center gap-1">
                    <Sparkles class="w-3 h-3 text-[#D85A30]" /> Danh mục phổ biến
                  </span>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  <button
                    v-for="cat in quickCategories"
                    :key="cat"
                    type="button"
                    class="px-2.5 py-1 text-xs rounded-lg bg-(--bg-surface-subtle) text-(--text-main) hover:bg-[#0F6E56]/15 hover:text-[#0F6E56] hover:border-[#0F6E56]/30 border border-(--border-subtle) transition-all active:scale-95 cursor-pointer"
                    @click="handleSelectCategory(cat)"
                  >
                    {{ cat }}
                  </button>
                </div>
              </div>
            </div>
          </Transition>
        </div>

        <!-- 2.2. NÚT CHỌN NGÔN NGỮ (LANGUAGE SELECTOR) -->
        <div ref="langDropdownRef" class="relative">
          <button
            type="button"
            class="flex items-center gap-1.5 h-9 px-2.5 rounded-xl text-(--text-main) hover:text-[#0F6E56] hover:bg-(--bg-surface-subtle) active:scale-95 transition-all cursor-pointer group"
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
            class="relative w-9 h-9 rounded-full flex items-center justify-center p-0.5 ring-2 ring-(--border-subtle) hover:ring-[#0F6E56] active:scale-95 transition-all cursor-pointer select-none group"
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
  </header>
</template>

<style scoped>
/* Hiệu ứng chuyển cảnh mượt mà cho popover / dropdown */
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
</style>

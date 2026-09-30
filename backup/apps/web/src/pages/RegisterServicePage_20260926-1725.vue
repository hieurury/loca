<script setup lang="ts">
/**
 * RegisterServicePage.vue — Trang đăng ký dịch vụ địa phương cho người dùng
 * Tuân thủ nghiêm ngặt Design System: Teal 600 / Coral 400, Clean Flat Borders, Dual Theme
 */
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import {
  ArrowLeft,
  Store,
  MapPin,
  Phone,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Navigation,
  Compass,
  Building2,
  Truck,
  Sun,
  Moon,
  Sparkles,
  ExternalLink,
  Search,
  X,
} from 'lucide-vue-next'
import { useAuthStore } from '@/store/auth'
import {
  serviceApiService,
  type ServiceCategory,
  type CreateServicePayload,
} from '@/services/service.service'

const router = useRouter()
const authStore = useAuthStore()

// State tải trang và danh mục
const isLoadingCategories = ref(true)
const isSubmitting = ref(false)
const errorMessage = ref<string | null>(null)
const successMessage = ref<string | null>(null)
const categories = ref<ServiceCategory[]>([])

// Form state
const name = ref('')
const selectedCategoryId = ref('')
const phone = ref('')
const address = ref('')
const description = ref('')
const locationType = ref<'fixed' | 'mobile'>('fixed')
const avatarUrl = ref('')
const coverImageUrl = ref('')

// Tọa độ vị trí (Mặc định trung tâm Cần Thơ hoặc Hà Nội)
const latitude = ref<number>(10.03212)
const longitude = ref<number>(105.76015)
const isLocating = ref(false)

// Map container & instance
const mapContainer = ref<HTMLElement | null>(null)
let mapInstance: any = null
let markerInstance: any = null
const isMapLoaded = ref(false)
const mapError = ref<string | null>(null)

// Dark mode state
const isDarkMode = ref(false)

// Gợi ý ảnh mẫu chất lượng cao theo chủ đề
const coverPresets = [
  {
    name: 'Cà phê',
    url: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=800&q=80',
    avatar: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=300&q=80',
  },
  {
    name: 'Ẩm thực',
    url: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80',
    avatar: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=300&q=80',
  },
  {
    name: 'Cửa hàng',
    url: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=800&q=80',
    avatar: 'https://images.unsplash.com/photo-1472851294608-062f824d29cc?auto=format&fit=crop&w=300&q=80',
  },
  {
    name: 'Dịch vụ / Sửa chữa',
    url: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
    avatar: 'https://images.unsplash.com/photo-1581092335397-9583fe92d232?auto=format&fit=crop&w=300&q=80',
  },
]

function applyPreset(preset: typeof coverPresets[0]) {
  coverImageUrl.value = preset.url
  if (!avatarUrl.value) {
    avatarUrl.value = preset.avatar
  }
}

// Kiểm tra theme
function syncTheme() {
  isDarkMode.value = document.documentElement.classList.contains('dark')
}

function toggleTheme() {
  if (isDarkMode.value) {
    document.documentElement.classList.remove('dark')
    localStorage.setItem('theme', 'light')
    isDarkMode.value = false
  } else {
    document.documentElement.classList.add('dark')
    localStorage.setItem('theme', 'dark')
    isDarkMode.value = true
  }
  updateMapStyle()
}

function updateMapStyle() {
  if (!mapInstance) return
  const tilesKey = import.meta.env.VITE_GOONG_MAPTILES_KEY || 'K08aFsn1NctLNmRcZQOivVE5rb9LZCwDiji2YG51'
  if (!tilesKey) return
  const style = isDarkMode.value ? 'goong_map_dark' : 'goong_map_web'
  mapInstance.setStyle(`https://tiles.goong.io/assets/${style}.json?api_key=${tilesKey}`)
}

// Danh sách thành phố gợi ý nhanh
const cityPresets = [
  { name: 'Cần Thơ', lat: 10.0371, lng: 105.7882 },
  { name: 'TP. Hồ Chí Minh', lat: 10.7769, lng: 106.7009 },
  { name: 'Đà Nẵng', lat: 16.0544, lng: 108.2022 },
  { name: 'Hà Nội', lat: 21.0285, lng: 105.8542 },
]

// State cho việc tra cứu địa chỉ 2 chiều
const isGeocodingAddress = ref(false)
const addressSuggestions = ref<any[]>([])
const showSuggestions = ref(false)
let searchDebounceTimer: any = null
let forwardDebounceTimer: any = null
let skipNextForward = false

// Tra cứu địa chỉ từ toạ độ (Reverse Geocoding: Map / GPS -> Input Địa chỉ)
async function lookupAddressFromCoordinates(lat: number, lng: number) {
  isGeocodingAddress.value = true
  try {
    const res = await serviceApiService.reverseGeocode(lat, lng)
    if (res && res.address) {
      skipNextForward = true
      address.value = res.address
    }
  } catch (err) {
    console.warn('Lỗi tra cứu địa chỉ từ toạ độ:', err)
  } finally {
    isGeocodingAddress.value = false
  }
}

// Xử lý khi người dùng nhập địa chỉ vào ô input (Forward Geocoding / Autocomplete)
function handleAddressInput() {
  if (skipNextForward) {
    skipNextForward = false
    return
  }

  const query = address.value.trim()
  if (query.length < 2) {
    addressSuggestions.value = []
    showSuggestions.value = false
    return
  }

  // 1. Debounce tìm kiếm gợi ý địa chỉ (300ms)
  clearTimeout(searchDebounceTimer)
  searchDebounceTimer = setTimeout(async () => {
    try {
      const list = await serviceApiService.placeAutocomplete(query, `${latitude.value},${longitude.value}`)
      addressSuggestions.value = list
      showSuggestions.value = list.length > 0
    } catch (err) {
      console.warn('Lỗi gợi ý địa chỉ:', err)
    }
  }, 300)

  // 2. Debounce tự động đồng bộ toạ độ lên bản đồ sau khi dừng gõ (800ms)
  clearTimeout(forwardDebounceTimer)
  forwardDebounceTimer = setTimeout(async () => {
    if (query.length >= 3) {
      await geocodeAddressToMap(query)
    }
  }, 800)
}

function clearAddress() {
  address.value = ''
  addressSuggestions.value = []
  showSuggestions.value = false
  clearTimeout(searchDebounceTimer)
  clearTimeout(forwardDebounceTimer)
}

function handleAddressEnter() {
  showSuggestions.value = false
  clearTimeout(forwardDebounceTimer)
  geocodeAddressToMap(address.value)
}

function handleAddressBlur() {
  setTimeout(() => {
    showSuggestions.value = false
  }, 250)
}

// Định vị địa chỉ lên bản đồ (Forward Geocode: Input -> Map)
async function geocodeAddressToMap(queryAddress: string) {
  if (!queryAddress || queryAddress.trim().length < 3) return
  isGeocodingAddress.value = true
  try {
    const res = await serviceApiService.forwardGeocode(queryAddress)
    if (res && res.latitude && res.longitude) {
      latitude.value = Number(res.latitude.toFixed(6))
      longitude.value = Number(res.longitude.toFixed(6))
      if (mapInstance && markerInstance) {
        markerInstance.setLngLat([longitude.value, latitude.value])
        mapInstance.flyTo({ center: [longitude.value, latitude.value], zoom: 15, duration: 800 })
      }
    }
  } catch (err) {
    console.warn('Không thể định vị địa chỉ:', err)
  } finally {
    isGeocodingAddress.value = false
  }
}

// Khi người dùng click chọn 1 địa chỉ từ danh sách gợi ý
async function selectAddressSuggestion(item: any) {
  skipNextForward = true
  clearTimeout(searchDebounceTimer)
  clearTimeout(forwardDebounceTimer)

  address.value = item.description || item.structured_formatting?.main_text || ''
  showSuggestions.value = false
  isGeocodingAddress.value = true

  try {
    let lat: number | null = null
    let lng: number | null = null

    if (item.place_id) {
      const detail = await serviceApiService.placeDetail(item.place_id)
      if (detail?.geometry?.location) {
        lat = detail.geometry.location.lat
        lng = detail.geometry.location.lng
      }
    }

    if (lat === null || lng === null) {
      const fwd = await serviceApiService.forwardGeocode(item.description)
      if (fwd) {
        lat = fwd.latitude
        lng = fwd.longitude
      }
    }

    if (lat !== null && lng !== null) {
      latitude.value = Number(lat.toFixed(6))
      longitude.value = Number(lng.toFixed(6))
      if (mapInstance && markerInstance) {
        markerInstance.setLngLat([longitude.value, latitude.value])
        mapInstance.flyTo({ center: [longitude.value, latitude.value], zoom: 16, duration: 900 })
      }
    }
  } catch (err) {
    console.warn('Lỗi lấy toạ độ chi tiết địa điểm:', err)
  } finally {
    isGeocodingAddress.value = false
  }
}

function selectCity(city: { name: string; lat: number; lng: number }) {
  latitude.value = city.lat
  longitude.value = city.lng
  if (mapInstance && markerInstance) {
    markerInstance.setLngLat([city.lng, city.lat])
    mapInstance.flyTo({ center: [city.lng, city.lat], zoom: 14, duration: 800 })
  }
  lookupAddressFromCoordinates(city.lat, city.lng)
}

function handleCoordinateInput() {
  if (mapInstance && markerInstance && !isNaN(latitude.value) && !isNaN(longitude.value)) {
    markerInstance.setLngLat([longitude.value, latitude.value])
    mapInstance.flyTo({ center: [longitude.value, latitude.value], zoom: 14, duration: 600 })
    lookupAddressFromCoordinates(latitude.value, longitude.value)
  }
}

// Khởi tạo bản đồ Goong mini
async function initMiniMap() {
  if (!mapContainer.value) return
  mapError.value = null
  isMapLoaded.value = false

  try {
    const tilesKey = import.meta.env.VITE_GOONG_MAPTILES_KEY || 'K08aFsn1NctLNmRcZQOivVE5rb9LZCwDiji2YG51'
    if (!tilesKey) {
      mapError.value = 'Chưa cấu hình VITE_GOONG_MAPTILES_KEY'
      return
    }

    // @ts-ignore
    const goong = (await import('@goongmaps/goong-js')).default
    goong.accessToken = tilesKey

    const style = isDarkMode.value ? 'goong_map_dark' : 'goong_map_web'
    mapInstance = new goong.Map({
      container: mapContainer.value,
      style: `https://tiles.goong.io/assets/${style}.json?api_key=${tilesKey}`,
      center: [longitude.value, latitude.value],
      zoom: 14,
    })

    mapInstance.addControl(new goong.NavigationControl(), 'top-right')

    mapInstance.on('load', () => {
      isMapLoaded.value = true

      // Tạo marker có thể kéo thả hoặc click
      markerInstance = new goong.Marker({
        color: '#0F6E56',
        draggable: true,
      })
        .setLngLat([longitude.value, latitude.value])
        .addTo(mapInstance)

      markerInstance.on('dragend', () => {
        const lngLat = markerInstance.getLngLat()
        longitude.value = Number(lngLat.lng.toFixed(6))
        latitude.value = Number(lngLat.lat.toFixed(6))
        lookupAddressFromCoordinates(latitude.value, longitude.value)
      })

      // Click trên bản đồ để di chuyển vị trí marker
      mapInstance.on('click', (e: any) => {
        const lng = Number(e.lngLat.lng.toFixed(6))
        const lat = Number(e.lngLat.lat.toFixed(6))
        longitude.value = lng
        latitude.value = lat
        markerInstance.setLngLat([lng, lat])
        lookupAddressFromCoordinates(lat, lng)
      })

      // Tra cứu địa chỉ ban đầu nếu ô địa chỉ đang trống
      if (!address.value.trim()) {
        lookupAddressFromCoordinates(latitude.value, longitude.value)
      }
    })

    mapInstance.on('error', (e: any) => {
      console.warn('Lỗi Goong Map mini:', e)
    })
  } catch (err: any) {
    mapError.value = `Không thể tải bản đồ: ${err.message}`
  }
}

// Lấy vị trí hiện tại của thiết bị
function getCurrentLocation() {
  if (!navigator.geolocation) {
    alert('Trình duyệt của bạn không hỗ trợ định vị GPS')
    return
  }
  isLocating.value = true
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      isLocating.value = false
      const lat = Number(pos.coords.latitude.toFixed(6))
      const lng = Number(pos.coords.longitude.toFixed(6))
      latitude.value = lat
      longitude.value = lng

      if (mapInstance && markerInstance) {
        markerInstance.setLngLat([lng, lat])
        mapInstance.flyTo({ center: [lng, lat], zoom: 15, duration: 1000 })
      }
      lookupAddressFromCoordinates(lat, lng)
    },
    (err) => {
      isLocating.value = false
      alert(`Không thể lấy vị trí hiện tại: ${err.message}`)
    },
    { enableHighAccuracy: true, timeout: 10000 },
  )
}

onMounted(async () => {
  syncTheme()

  if (!authStore.isAuthenticated) {
    router.replace('/login?redirect=/services/register')
    return
  }

  // Tự động điền số điện thoại từ hồ sơ
  if (authStore.user?.phone) {
    phone.value = authStore.user.phone
  }

  // Tải danh mục dịch vụ từ Backend
  try {
    const list = await serviceApiService.getCategories(authStore.accessToken || '')
    categories.value = list
    if (list.length > 0) {
      selectedCategoryId.value = list[0].id
    }
  } catch (err: any) {
    errorMessage.value = err.message || 'Lỗi khi tải danh mục dịch vụ'
  } finally {
    isLoadingCategories.value = false
  }

  // Khởi tạo bản đồ mini
  await initMiniMap()
})

onBeforeUnmount(() => {
  if (mapInstance) {
    mapInstance.remove()
    mapInstance = null
  }
})

// Danh mục đã chọn
const currentCategory = computed(() => {
  return categories.value.find((c) => c.id === selectedCategoryId.value)
})

// Kiểm tra form hợp lệ
const isFormValid = computed(() => {
  return (
    name.value.trim().length >= 3 &&
    selectedCategoryId.value.length > 0 &&
    address.value.trim().length >= 5 &&
    !isNaN(latitude.value) &&
    !isNaN(longitude.value)
  )
})

// Xử lý gửi hồ sơ đăng ký
async function handleSubmit() {
  if (!isFormValid.value || isSubmitting.value) return
  isSubmitting.value = true
  errorMessage.value = null

  try {
    const payload: CreateServicePayload = {
      name: name.value.trim(),
      categoryId: selectedCategoryId.value,
      address: address.value.trim(),
      latitude: latitude.value,
      longitude: longitude.value,
      phone: phone.value.trim() || undefined,
      description: description.value.trim() || undefined,
      avatarUrl: avatarUrl.value.trim() || undefined,
      coverImageUrl: coverImageUrl.value.trim() || undefined,
      locationType: locationType.value,
    }

    const res = await serviceApiService.registerService(payload, authStore.accessToken || '')
    successMessage.value = res.message || 'Đăng ký dịch vụ thành công! Hồ sơ đang chờ Ban Quản trị phê duyệt.'

    // Cập nhật lại thông tin hồ sơ người dùng trong store
    await authStore.refreshProfile().catch(() => {})

    // Điều hướng về trang Profile sau 1.5s
    setTimeout(() => {
      router.push('/profile')
    }, 1500)
  } catch (err: any) {
    errorMessage.value = err.message || 'Gửi hồ sơ đăng ký thất bại. Vui lòng thử lại.'
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <div class="min-h-screen bg-[var(--bg-app)] text-[var(--text-main)] font-sans antialiased transition-colors duration-200">
    <!-- HEADER ĐỒNG BỘ DESIGN SYSTEM -->
    <header class="sticky top-0 z-40 bg-[var(--bg-surface)]/90 backdrop-blur-md border-b border-[var(--border-subtle)] transition-colors">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <router-link
            to="/profile"
            class="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] transition-colors cursor-pointer"
            title="Quay lại Hồ sơ cá nhân"
          >
            <ArrowLeft class="w-4 h-4" />
          </router-link>

          <div class="flex items-center gap-2">
            <!-- Logo LOCA vector chính hãng -->
            <div class="relative w-7 h-7 flex items-center justify-center shrink-0">
              <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" class="w-full h-full">
                <defs>
                  <linearGradient id="regTealGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#189877" />
                    <stop offset="60%" stop-color="#0F6E56" />
                    <stop offset="100%" stop-color="#08503E" />
                  </linearGradient>
                  <linearGradient id="regCoralGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#F27A52" />
                    <stop offset="100%" stop-color="#D85A30" />
                  </linearGradient>
                </defs>
                <path
                  d="M18 2C10.82 2 5 7.82 5 15C5 23.5 16.2 33.2 16.7 33.6C17.1 33.9 17.5 34.1 18 34.1C18.5 34.1 18.9 33.9 19.3 33.6C19.8 33.2 31 23.5 31 15C31 7.82 25.18 2 18 2Z"
                  fill="url(#regTealGrad)"
                  stroke="#FFFFFF"
                  stroke-width="1.8"
                  stroke-linejoin="round"
                />
                <circle cx="18" cy="14.5" r="5.5" fill="#FFFFFF" />
                <polygon points="18,10.5 20.8,14.5 18,18.5 15.2,14.5" fill="url(#regCoralGrad)" />
              </svg>
            </div>
            <div>
              <span class="text-sm font-bold tracking-tight text-[var(--text-main)]">LOCA</span>
              <span class="text-xs text-[var(--text-muted)] ml-2 pl-2 border-l border-[var(--border-subtle)] hidden sm:inline">
                Đăng ký dịch vụ mới
              </span>
            </div>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <!-- Nút chuyển đổi Theme -->
          <button
            type="button"
            class="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] transition-colors cursor-pointer"
            :title="isDarkMode ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối'"
            @click="toggleTheme"
          >
            <Sun v-if="isDarkMode" class="w-4 h-4 text-amber-500" />
            <Moon v-else class="w-4 h-4 text-[var(--text-muted)]" />
          </button>
        </div>
      </div>
    </header>

    <!-- NỘI DUNG CHÍNH (2 CỘT: FORM & LIVE PREVIEW) -->
    <main class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div class="mb-6">
        <h1 class="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-main)]">
          Đăng ký dịch vụ địa phương
        </h1>
        <p class="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
          Đưa cơ sở, quán ăn hoặc dịch vụ của bạn lên bản đồ LOCA để tiếp cận hàng nghìn khách hàng xung quanh.
        </p>
      </div>

      <!-- Thông báo lỗi hoặc thành công -->
      <div
        v-if="errorMessage"
        class="mb-6 p-4 rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs sm:text-sm flex items-start gap-3"
      >
        <AlertCircle class="w-5 h-5 shrink-0 mt-0.5" />
        <div class="leading-relaxed">{{ errorMessage }}</div>
      </div>

      <div
        v-if="successMessage"
        class="mb-6 p-4 rounded-xl border border-teal-500/30 bg-teal-500/10 text-[#0F6E56] dark:text-teal-400 text-xs sm:text-sm flex items-start gap-3"
      >
        <CheckCircle2 class="w-5 h-5 shrink-0 mt-0.5" />
        <div class="leading-relaxed font-medium">{{ successMessage }}</div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <!-- CỘT TRÁI: FORM ĐIỀN THÔNG TIN (7 CỘT) -->
        <div class="lg:col-span-7 space-y-6">
          <!-- PHẦN 1: THÔNG TIN CƠ SỞ -->
          <section class="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-xl p-5 sm:p-6 space-y-4 shadow-2xs transition-colors">
            <div class="flex items-center gap-2 pb-3 border-b border-[var(--border-subtle)]">
              <Store class="w-4 h-4 text-[#0F6E56]" />
              <h2 class="text-sm font-semibold text-[var(--text-main)] uppercase tracking-wide">
                1. Thông tin cơ sở dịch vụ
              </h2>
            </div>

            <!-- Tên dịch vụ -->
            <div>
              <label class="block text-xs font-medium text-[var(--text-main)] mb-1.5">
                Tên cơ sở dịch vụ <span class="text-rose-500">*</span>
              </label>
              <input
                v-model="name"
                type="text"
                placeholder="Ví dụ: Cà Phê Muối Chú Long, Tiệm Bánh Mì Sài Gòn..."
                class="w-full px-3.5 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-main)] placeholder-[var(--text-muted)] text-xs sm:text-sm focus:outline-none focus:border-[#0F6E56] transition-colors"
                required
              />
            </div>

            <!-- Danh mục -->
            <div>
              <label class="block text-xs font-medium text-[var(--text-main)] mb-1.5">
                Danh mục dịch vụ <span class="text-rose-500">*</span>
              </label>
              <div v-if="isLoadingCategories" class="flex items-center gap-2 text-xs text-[var(--text-muted)] py-2">
                <Loader2 class="w-4 h-4 animate-spin text-[#0F6E56]" />
                <span>Đang tải danh mục...</span>
              </div>
              <div v-else class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  v-for="cat in categories"
                  :key="cat.id"
                  type="button"
                  :class="[
                    'p-2.5 rounded-lg border text-xs font-medium flex flex-col items-center justify-center gap-1.5 text-center transition-all cursor-pointer select-none',
                    selectedCategoryId === cat.id
                      ? 'border-[#0F6E56] bg-teal-50 dark:bg-teal-950/40 text-[#0F6E56] dark:text-teal-300 font-semibold ring-1 ring-[#0F6E56]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:border-slate-400',
                  ]"
                  @click="selectedCategoryId = cat.id"
                >
                  <Compass class="w-4 h-4 opacity-80" />
                  <span class="truncate max-w-full text-[11px]">{{ cat.name }}</span>
                </button>
              </div>
            </div>

            <!-- Số điện thoại & Loại hình -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-medium text-[var(--text-main)] mb-1.5">
                  Số điện thoại Hotline / Đặt bàn
                </label>
                <div class="relative">
                  <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--text-muted)]">
                    <Phone class="w-3.5 h-3.5" />
                  </div>
                  <input
                    v-model="phone"
                    type="tel"
                    placeholder="0918888777"
                    class="w-full pl-9 pr-3.5 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-main)] placeholder-[var(--text-muted)] text-xs sm:text-sm focus:outline-none focus:border-[#0F6E56] transition-colors"
                  />
                </div>
              </div>

              <div>
                <label class="block text-xs font-medium text-[var(--text-main)] mb-1.5">
                  Loại hình cơ sở
                </label>
                <div class="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    :class="[
                      'py-2 px-2.5 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                      locationType === 'fixed'
                        ? 'border-[#0F6E56] bg-teal-50 dark:bg-teal-950/40 text-[#0F6E56] dark:text-teal-300 font-semibold'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-muted)] hover:text-[var(--text-main)]',
                    ]"
                    @click="locationType = 'fixed'"
                  >
                    <Building2 class="w-3.5 h-3.5" />
                    <span>Cố định</span>
                  </button>
                  <button
                    type="button"
                    :class="[
                      'py-2 px-2.5 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                      locationType === 'mobile'
                        ? 'border-[#0F6E56] bg-teal-50 dark:bg-teal-950/40 text-[#0F6E56] dark:text-teal-300 font-semibold'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-muted)] hover:text-[var(--text-main)]',
                    ]"
                    @click="locationType = 'mobile'"
                  >
                    <Truck class="w-3.5 h-3.5" />
                    <span>Lưu động</span>
                  </button>
                </div>
              </div>
            </div>

            <!-- Mô tả dịch vụ -->
            <div>
              <label class="block text-xs font-medium text-[var(--text-main)] mb-1.5">
                Mô tả giới thiệu dịch vụ
              </label>
              <textarea
                v-model="description"
                rows="3"
                placeholder="Giới thiệu không gian, đặc sản nổi bật, dịch vụ giao hàng, giờ mở cửa..."
                class="w-full px-3.5 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-main)] placeholder-[var(--text-muted)] text-xs sm:text-sm focus:outline-none focus:border-[#0F6E56] transition-colors resize-none"
              />
            </div>
          </section>

          <!-- PHẦN 2: ĐỊA CHỈ & ĐỊNH VỊ BẢN ĐỒ -->
          <section class="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-xl p-5 sm:p-6 space-y-4 shadow-2xs transition-colors">
            <div class="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
              <div class="flex items-center gap-2">
                <MapPin class="w-4 h-4 text-[#0F6E56]" />
                <h2 class="text-sm font-semibold text-[var(--text-main)] uppercase tracking-wide">
                  2. Địa chỉ & Ghim vị trí bản đồ
                </h2>
              </div>

              <button
                type="button"
                :disabled="isLocating"
                class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium text-[#0F6E56] hover:bg-teal-50 dark:hover:bg-teal-950/40 border border-teal-600/30 transition-colors cursor-pointer disabled:opacity-50"
                @click="getCurrentLocation"
              >
                <Loader2 v-if="isLocating" class="w-3.5 h-3.5 animate-spin" />
                <Navigation v-else class="w-3.5 h-3.5" />
                <span>Vị trí hiện tại</span>
              </button>
            </div>

            <!-- Địa chỉ cụ thể & Tra cứu tự động 2 chiều -->
            <div class="relative">
              <div class="flex items-center justify-between mb-1.5">
                <label class="block text-xs font-medium text-[var(--text-main)]">
                  Địa chỉ cơ sở <span class="text-rose-500">*</span>
                </label>
                <span v-if="isGeocodingAddress" class="flex items-center gap-1 text-[11px] text-[#0F6E56] font-medium animate-pulse">
                  <Loader2 class="w-3 h-3 animate-spin" />
                  Đang đồng bộ với bản đồ...
                </span>
                <span v-else class="text-[11px] text-[var(--text-muted)]">
                  Tự động đồng bộ 2 chiều với bản đồ
                </span>
              </div>

              <div class="relative">
                <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[var(--text-muted)]">
                  <Search v-if="!isGeocodingAddress" class="w-4 h-4" />
                  <Loader2 v-else class="w-4 h-4 animate-spin text-[#0F6E56]" />
                </div>

                <input
                  v-model="address"
                  type="text"
                  placeholder="Nhập số nhà, tên đường, phường/xã, quận/huyện..."
                  class="w-full pl-9 pr-9 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-main)] placeholder-[var(--text-muted)] text-xs sm:text-sm focus:outline-none focus:border-[#0F6E56] transition-colors"
                  required
                  @input="handleAddressInput"
                  @focus="handleAddressInput"
                  @keydown.enter.prevent="handleAddressEnter"
                  @blur="handleAddressBlur"
                />

                <button
                  v-if="address && address.trim().length > 0"
                  type="button"
                  class="absolute inset-y-0 right-0 pr-3 flex items-center text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                  title="Xoá địa chỉ"
                  @click="clearAddress"
                >
                  <X class="w-4 h-4" />
                </button>

                <!-- Dropdown gợi ý địa chỉ Goong Autocomplete -->
                <div
                  v-if="showSuggestions && addressSuggestions.length > 0"
                  class="absolute z-50 left-0 right-0 mt-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-lg overflow-hidden max-h-60 overflow-y-auto divide-y divide-[var(--border-subtle)]"
                >
                  <div
                    v-for="(item, idx) in addressSuggestions"
                    :key="idx"
                    class="px-3.5 py-2.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer flex items-start gap-2.5 transition-colors text-left"
                    @mousedown.prevent="selectAddressSuggestion(item)"
                  >
                    <MapPin class="w-4 h-4 text-[#0F6E56] shrink-0 mt-0.5" />
                    <div class="flex-1 min-w-0">
                      <p class="text-xs sm:text-sm font-medium text-[var(--text-main)] truncate">
                        {{ item.structured_formatting?.main_text || item.description }}
                      </p>
                      <p
                        v-if="item.structured_formatting?.secondary_text"
                        class="text-[11px] text-[var(--text-muted)] truncate"
                      >
                        {{ item.structured_formatting.secondary_text }}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <p class="mt-1 text-[11px] text-[var(--text-muted)]">
                💡 Khi bạn nhấp hoặc kéo ghim trên bản đồ, địa chỉ sẽ tự động điền. Ngược lại, khi bạn gõ hoặc chọn gợi ý địa chỉ, ghim bản đồ sẽ tự động trỏ đến vị trí tương ứng.
              </p>
            </div>

            <!-- Chọn nhanh thành phố -->
            <div class="flex flex-wrap items-center gap-2 pt-1">
              <span class="text-xs text-[var(--text-muted)]">Chuyển nhanh đến:</span>
              <button
                v-for="c in cityPresets"
                :key="c.name"
                type="button"
                class="px-2 py-1 rounded text-xs font-medium bg-[var(--bg-surface-subtle)] hover:bg-[#0F6E56] hover:text-white border border-[var(--border-subtle)] transition-colors cursor-pointer"
                @click="selectCity(c)"
              >
                {{ c.name }}
              </button>
            </div>

            <!-- Bản đồ mini Goong chọn tọa độ -->
            <div>
              <div class="flex items-center justify-between text-xs text-[var(--text-muted)] mb-1.5">
                <span>Nhấp trên bản đồ hoặc kéo ghim để định vị chính xác:</span>
                <span class="font-mono text-[11px] text-[var(--text-main)]">
                  {{ latitude.toFixed(5) }}, {{ longitude.toFixed(5) }}
                </span>
              </div>

              <div class="relative w-full h-64 rounded-lg overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-app)]">
                <div ref="mapContainer" class="w-full h-full" />

                <div
                  v-if="!isMapLoaded && !mapError"
                  class="absolute inset-0 flex items-center justify-center bg-[var(--bg-surface)]/80 backdrop-blur-xs gap-2 text-xs text-[var(--text-muted)]"
                >
                  <Loader2 class="w-4 h-4 animate-spin text-[#0F6E56]" />
                  <span>Đang tải bản đồ Goong...</span>
                </div>

                <div
                  v-if="mapError"
                  class="absolute inset-0 flex flex-col items-center justify-center bg-[var(--bg-surface)] p-4 text-center text-xs text-amber-600 dark:text-amber-400 gap-2"
                >
                  <p>{{ mapError }}</p>
                  <button
                    type="button"
                    class="px-3 py-1 rounded bg-[#0F6E56] text-white text-xs font-medium hover:bg-[#0D5C48] cursor-pointer"
                    @click="initMiniMap"
                  >
                    Thử tải lại bản đồ
                  </button>
                </div>
              </div>

              <!-- Nhập toạ độ thủ công -->
              <div class="grid grid-cols-2 gap-3 pt-3">
                <div>
                  <label class="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                    Vĩ độ (Latitude)
                  </label>
                  <input
                    v-model.number="latitude"
                    type="number"
                    step="0.000001"
                    @input="handleCoordinateInput"
                    class="w-full px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-main)] font-mono text-xs focus:outline-none focus:border-[#0F6E56]"
                  />
                </div>
                <div>
                  <label class="block text-[11px] font-medium text-[var(--text-muted)] mb-1">
                    Kinh độ (Longitude)
                  </label>
                  <input
                    v-model.number="longitude"
                    type="number"
                    step="0.000001"
                    @input="handleCoordinateInput"
                    class="w-full px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-main)] font-mono text-xs focus:outline-none focus:border-[#0F6E56]"
                  />
                </div>
              </div>
              <p class="text-[11px] text-[var(--text-muted)] mt-1">
                Toạ độ GPS tự động cập nhật khi bạn ghim trên bản đồ, chọn nhanh thành phố hoặc nhập số trực tiếp.
              </p>
            </div>
          </section>

          <!-- PHẦN 3: HÌNH ẢNH & GỢI Ý MẪU -->
          <section class="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-xl p-5 sm:p-6 space-y-4 shadow-2xs transition-colors">
            <div class="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
              <div class="flex items-center gap-2">
                <ImageIcon class="w-4 h-4 text-[#0F6E56]" />
                <h2 class="text-sm font-semibold text-[var(--text-main)] uppercase tracking-wide">
                  3. Hình ảnh cơ sở
                </h2>
              </div>

              <!-- Gợi ý mẫu nhanh -->
              <div class="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                <Sparkles class="w-3.5 h-3.5 text-amber-500" />
                <span class="hidden sm:inline">Gợi ý mẫu:</span>
                <button
                  v-for="p in coverPresets"
                  :key="p.name"
                  type="button"
                  class="px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--bg-surface-subtle)] hover:bg-[#0F6E56] hover:text-white border border-[var(--border-subtle)] transition-colors cursor-pointer"
                  @click="applyPreset(p)"
                >
                  {{ p.name }}
                </button>
              </div>
            </div>

            <!-- URL Ảnh bìa -->
            <div>
              <label class="block text-xs font-medium text-[var(--text-main)] mb-1.5">
                Link ảnh bìa cơ sở (Cover Banner URL)
              </label>
              <input
                v-model="coverImageUrl"
                type="url"
                placeholder="https://images.unsplash.com/..."
                class="w-full px-3.5 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-main)] placeholder-[var(--text-muted)] text-xs focus:outline-none focus:border-[#0F6E56] transition-colors"
              />
            </div>

            <!-- URL Ảnh đại diện / Logo -->
            <div>
              <label class="block text-xs font-medium text-[var(--text-main)] mb-1.5">
                Link ảnh đại diện / Logo (Avatar URL)
              </label>
              <input
                v-model="avatarUrl"
                type="url"
                placeholder="https://images.unsplash.com/..."
                class="w-full px-3.5 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-main)] placeholder-[var(--text-muted)] text-xs focus:outline-none focus:border-[#0F6E56] transition-colors"
              />
            </div>
          </section>

          <!-- NÚT GỬI HỒ SƠ ĐĂNG KÝ -->
          <div class="pt-2">
            <button
              type="button"
              :disabled="!isFormValid || isSubmitting"
              class="w-full py-3 px-6 rounded-xl bg-[#0F6E56] hover:bg-[#08503E] active:scale-98 text-white font-semibold text-sm transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              @click="handleSubmit"
            >
              <Loader2 v-if="isSubmitting" class="w-4 h-4 animate-spin shrink-0" />
              <CheckCircle2 v-else class="w-4 h-4 shrink-0" />
              <span>{{ isSubmitting ? 'Đang gửi hồ sơ...' : 'Gửi hồ sơ đăng ký dịch vụ' }}</span>
            </button>
            <p class="text-[11px] text-[var(--text-muted)] text-center mt-2">
              Hồ sơ sau khi gửi sẽ được Ban Quản trị LOCA kiểm duyệt trong vòng 24 giờ.
            </p>
          </div>
        </div>

        <!-- CỘT PHẢI: LIVE PREVIEW THỜI GIAN THỰC (5 CỘT STICKY) -->
        <div class="lg:col-span-5 sticky top-24 space-y-4">
          <div class="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-xl p-4 sm:p-5 shadow-sm transition-colors">
            <div class="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)] mb-4">
              <div class="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                <Sparkles class="w-3.5 h-3.5 text-amber-500" />
                <span>Xem trước giao diện dịch vụ</span>
              </div>
              <span class="text-[10px] px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-[#0F6E56] dark:text-teal-300 font-bold border border-teal-200 dark:border-teal-800">
                LIVE PREVIEW
              </span>
            </div>

            <!-- THẺ DỊCH VỤ MÔ PHỎNG -->
            <article class="border border-[var(--border-subtle)] bg-[var(--bg-app)] rounded-xl overflow-hidden shadow-2xs">
              <!-- Ảnh bìa -->
              <div class="relative h-36 bg-gradient-to-r from-teal-900 to-slate-900 overflow-hidden">
                <img
                  v-if="coverImageUrl"
                  :src="coverImageUrl"
                  alt="Ảnh bìa xem trước"
                  class="w-full h-full object-cover transition-opacity duration-300"
                  @error="coverImageUrl = ''"
                />
                <div v-else class="w-full h-full flex items-center justify-center text-slate-500 text-xs">
                  Chưa có ảnh bìa
                </div>

                <!-- Badge trạng thái duyệt -->
                <div class="absolute top-2.5 right-2.5">
                  <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/90 text-white shadow-xs">
                    Chờ phê duyệt
                  </span>
                </div>

                <!-- Badge Danh mục -->
                <div class="absolute top-2.5 left-2.5">
                  <span class="px-2 py-0.5 rounded text-[10px] font-medium bg-black/60 backdrop-blur-xs text-white">
                    {{ currentCategory?.name || 'Danh mục dịch vụ' }}
                  </span>
                </div>
              </div>

              <!-- Thân thẻ -->
              <div class="p-4 space-y-3 relative">
                <!-- Avatar tròn gối góc -->
                <div class="flex items-end justify-between -mt-10 mb-2">
                  <div class="w-14 h-14 rounded-full border-2 border-[var(--bg-surface)] overflow-hidden bg-slate-800 shadow-sm shrink-0">
                    <img
                      v-if="avatarUrl"
                      :src="avatarUrl"
                      alt="Avatar xem trước"
                      class="w-full h-full object-cover"
                      @error="avatarUrl = ''"
                    />
                    <div v-else class="w-full h-full flex items-center justify-center text-white font-bold text-xs bg-[#0F6E56]">
                      {{ name ? name.trim().charAt(0).toUpperCase() : 'L' }}
                    </div>
                  </div>

                  <span class="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Đang hoạt động</span>
                  </span>
                </div>

                <!-- Tên & Mô tả -->
                <div>
                  <h3 class="text-sm font-bold text-[var(--text-main)] truncate">
                    {{ name || 'Tên cơ sở dịch vụ của bạn' }}
                  </h3>
                  <p class="text-xs text-[var(--text-muted)] line-clamp-2 mt-1">
                    {{ description || 'Mô tả ngắn gọn về đặc sản, tiện ích, dịch vụ của bạn sẽ xuất hiện tại đây khi khách hàng tìm kiếm.' }}
                  </p>
                </div>

                <!-- Địa chỉ & SĐT -->
                <div class="pt-2 border-t border-[var(--border-subtle)] space-y-1.5 text-xs text-[var(--text-muted)]">
                  <div class="flex items-start gap-2">
                    <MapPin class="w-3.5 h-3.5 text-[#0F6E56] shrink-0 mt-0.5" />
                    <span class="line-clamp-1">{{ address || 'Địa chỉ cơ sở hiển thị tại đây' }}</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <Phone class="w-3.5 h-3.5 text-[#0F6E56] shrink-0" />
                    <span>{{ phone || 'Hotline liên hệ' }}</span>
                  </div>
                </div>

                <!-- Nút xem trên bản đồ mô phỏng -->
                <div class="pt-2">
                  <div class="w-full py-1.5 px-3 rounded-lg bg-[#0F6E56]/10 text-[#0F6E56] dark:text-teal-300 font-semibold text-xs text-center flex items-center justify-center gap-1.5 border border-[#0F6E56]/20">
                    <ExternalLink class="w-3.5 h-3.5" />
                    <span>Hiển thị trên bản đồ LOCA</span>
                  </div>
                </div>
              </div>
            </article>

            <!-- Hướng dẫn xét duyệt -->
            <div class="p-3.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] space-y-1.5 text-xs text-[var(--text-muted)]">
              <div class="font-semibold text-[var(--text-main)]">Quy trình xét duyệt:</div>
              <ul class="list-disc pl-4 space-y-1 text-[11px] leading-relaxed">
                <li>Hồ sơ của bạn được lưu ngay lập tức vào cơ sở dữ liệu LOCA.</li>
                <li>Admin kiểm tra địa chỉ và tính hợp lệ của cơ sở.</li>
                <li>Sau khi Admin duyệt, dịch vụ sẽ xuất hiện trực tiếp cho tất cả người dùng trên bản đồ!</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>

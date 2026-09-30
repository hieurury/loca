<script setup lang="ts">
/**
 * RegisterServicePage.vue — Trang đăng ký dịch vụ chuẩn Design System
 * Bố cục 2 cột:
 * - Bên trái: Wizard 4 bước (Thông tin -> Danh mục -> Địa chỉ & Bản đồ -> Thương hiệu & Hoàn tất)
 *   * Bước 2: Mỗi danh mục 1 hàng (Trái: Avatar & Background, Phải: Tên + Mô tả + Hashtags)
 * - Bên phải: Bảng Live Preview cập nhật theo thời gian thực (Realtime Mockup Card)
 */
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Store,
  MapPin,
  Phone,
  FileText,
  Image as ImageIcon,
  Navigation,
  Loader2,
  X,
  Search,
  AlertCircle,
  CheckCircle2,
  Eye,
  Clock,
  Sparkles,
  RotateCcw,
  UploadCloud,
} from 'lucide-vue-next'
import { useAuthStore } from '@/store/auth'
import { serviceApiService, type ServiceCategory } from '@/services/service.service'

const router = useRouter()
const authStore = useAuthStore()
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'

// ─── State chung ────────────────────────────────────────────────────────────
const currentStep = ref(1)
const TOTAL_STEPS = 4
const isSubmitting = ref(false)
const errorMessage = ref<string | null>(null)
const successMessage = ref<string | null>(null)

// ─── Bước 1: Thông tin cơ bản ────────────────────────────────────────────────
const name = ref('')
const description = ref('')
const phone = ref('')

// ─── Bước 2: Danh mục & Metadata chuẩn hóa ──────────────────────────────────
export interface CategoryMeta {
  description: string
  hashtags: string[]
  avatar: string
  cover: string
}

const CATEGORY_META: Record<string, CategoryMeta> = {
  'di-chuyen': {
    description:
      'Danh mục phương tiện di chuyển đi lại. Dành cho các dịch vụ chuyên chở khách hoặc hàng hóa như shipper, xe ôm, xe tải, xích lô,....',
    hashtags: ['#shipper', '#xeom', '#giaohang', '#chohang', '#xetai', '#xichlo'],
    avatar: 'https://images.unsplash.com/photo-1558981403-c5f9899a28bc?w=300&q=80',
    cover: 'https://images.unsplash.com/photo-1519003722824-194d4455a60c?w=800&q=80',
  },
  'an-uong': {
    description:
      'Danh mục dành cho các dịch vụ về ẩm thực và ăn uống. Dịch vụ bao gồm buôn bán đồ ăn, thức uống, đặc sản, đồ ăn vặt,...',
    hashtags: ['#caphe', '#quanan', '#trasua', '#dacsan', '#anvat', '#monngon'],
    avatar: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=300&q=80',
    cover: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800&q=80',
  },
  'thuc-pham': {
    description:
      'Danh mục dành cho các dịch vụ về buôn bán các sản phẩm chưa qua chế biến như các món đồ tươi sống hoặc đóng hộp. Dịch vụ bao gồm bán hải sản, bán nông sản, bán gia cầm, tạp hóa,...',
    hashtags: ['#haisan', '#nongsan', '#tuoisong', '#taphoa', '#thitca', '#donghop'],
    avatar: 'https://images.unsplash.com/photo-1610832958506-aa56368176cf?w=300&q=80',
    cover: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=800&q=80',
  },
  'sua-chua': {
    description:
      'Danh mục dành cho các dịch vụ sửa chữa và bảo dưỡng thiết bị gia dụng, điện thoại, máy tính, điện nước, xe cộ và kỹ thuật tận nơi.',
    hashtags: ['#suaxe', '#dienlanh', '#suadienthoai', '#diennuoc', '#khoacua', '#baotri'],
    avatar: 'https://images.unsplash.com/photo-1581244277943-fe4a9c777189?w=300&q=80',
    cover: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?w=800&q=80',
  },
  'luu-tru': {
    description:
      'Danh mục phòng nghỉ, khách sạn, homestay, nhà nghỉ và căn hộ lưu trú ngắn hoặc dài ngày cho du khách và người công tác.',
    hashtags: ['#homestay', '#khachsan', '#nhanghi', '#canhodulich', '#nghiduong'],
    avatar: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=300&q=80',
    cover: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800&q=80',
  },
  'lam-dep-suc-khoe': {
    description:
      'Danh mục chăm sóc ngoại hình và rèn luyện thể chất như tiệm cắt tóc, làm móng nail, spa trị liệu, chăm sóc da và gym yoga.',
    hashtags: ['#cattoc', '#tiemnail', '#spatrilieu', '#chamsocda', '#gymyoga'],
    avatar: 'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=300&q=80',
    cover: 'https://images.unsplash.com/photo-1560066984-138daaa4e33c?w=800&q=80',
  },
  'dich-vu-khac': {
    description:
      'Danh mục các tiện ích đời sống cộng đồng như giặt ủi, dọn dẹp vệ sinh nhà cửa, in ấn photocopy, gia sư dạy kèm và sự kiện.',
    hashtags: ['#giatui', '#donvesinh', '#inan', '#giasu', '#tienich'],
    avatar: 'https://images.unsplash.com/photo-1507537297725-24a1c029d3ca?w=300&q=80',
    cover: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=800&q=80',
  },
}

function getCategoryMeta(slug?: string): CategoryMeta {
  if (!slug) return CATEGORY_META['dich-vu-khac']
  return CATEGORY_META[slug] || CATEGORY_META['dich-vu-khac']
}

const categories = ref<ServiceCategory[]>([])
const isLoadingCategories = ref(false)
const selectedCategoryId = ref('')

const selectedCategory = computed(() =>
  categories.value.find((c) => c.id === selectedCategoryId.value),
)

function selectCategory(catId: string) {
  selectedCategoryId.value = catId
  const cat = categories.value.find((c) => c.id === catId)
  const meta = getCategoryMeta(cat?.slug)

  // Nếu người dùng chưa tải ảnh riêng lên, áp dụng preset làm ảnh mặc định
  if (!coverFile.value) {
    coverImageUrl.value = meta.cover
  }
  if (!avatarFile.value) {
    avatarUrl.value = meta.avatar
  }
}

// ─── Bước 3: Địa chỉ & Bản đồ ──────────────────────────────────────────────
const addressTab = ref<'fixed' | 'mobile'>('fixed')
const address = ref('')
const latitude = ref<number>(10.03212)
const longitude = ref<number>(105.76015)
const isLocating = ref(false)

// Map
const mapContainer = ref<HTMLElement | null>(null)
let mapInstance: any = null
let markerInstance: any = null
const isMapLoaded = ref(false)
const mapError = ref<string | null>(null)

// Autocomplete
const addressSuggestions = ref<any[]>([])
const isSearching = ref(false)
const showDropdown = ref(false)
const isSyncingMap = ref(false)
let debounceTimer: ReturnType<typeof setTimeout> | null = null
let skipNextForward = false

// ─── Bước 4: Thương hiệu (Upload file) ───────────────────────────────────────
const avatarFile = ref<File | null>(null)
const coverFile = ref<File | null>(null)
const avatarPreview = ref<string>('')
const coverPreview = ref<string>('')
const isUploadingAvatar = ref(false)
const isUploadingCover = ref(false)
const avatarUrl = ref('')
const coverImageUrl = ref('')

// Ảnh hiển thị cho Preview theo thời gian thực (ưu tiên upload > preset danh mục)
const effectiveCoverImage = computed(() => {
  if (coverPreview.value) return coverPreview.value
  if (coverImageUrl.value) return coverImageUrl.value
  const slug = selectedCategory.value?.slug || ''
  return getCategoryMeta(slug).cover
})

const effectiveAvatar = computed(() => {
  if (avatarPreview.value) return avatarPreview.value
  if (avatarUrl.value) return avatarUrl.value
  const slug = selectedCategory.value?.slug || ''
  return getCategoryMeta(slug).avatar
})

// ─── Computed validation ──────────────────────────────────────────────────────
const step1Valid = computed(() => name.value.trim().length >= 2)
const step2Valid = computed(() => !!selectedCategoryId.value)
const step3Valid = computed(
  () => address.value.trim().length >= 5 && latitude.value !== 0 && longitude.value !== 0,
)

const canGoNext = computed(() => {
  if (currentStep.value === 1) return step1Valid.value
  if (currentStep.value === 2) return step2Valid.value
  if (currentStep.value === 3) return step3Valid.value
  return true
})

// ─── Wizard navigation ───────────────────────────────────────────────────────
function goNext() {
  if (currentStep.value < TOTAL_STEPS && canGoNext.value) {
    currentStep.value++
    if (currentStep.value === 3) {
      setTimeout(() => {
        if (!mapInstance) {
          initMapWhenReady()
        } else {
          mapInstance.resize()
        }
      }, 150)
    }
  }
}

function goBack() {
  if (currentStep.value > 1) {
    currentStep.value--
    if (currentStep.value === 3 && mapInstance) {
      setTimeout(() => mapInstance?.resize(), 150)
    }
  }
}

function goToStep(step: number) {
  if (step < currentStep.value) {
    currentStep.value = step
    if (step === 3 && mapInstance) {
      setTimeout(() => mapInstance?.resize(), 150)
    }
  } else if (step === currentStep.value + 1 && canGoNext.value) {
    goNext()
  }
}

// ─── Map & Geocoding ─────────────────────────────────────────────────────────
async function initMapWhenReady() {
  await new Promise((resolve) => setTimeout(resolve, 100))
  if (!mapContainer.value) return
  try {
    const goong = (await import('@goongmaps/goong-js')).default
    const tilesKey =
      import.meta.env.VITE_GOONG_MAPTILES_KEY || 'K08aFsn1NctLNmRcZQOivVE5rb9LZCwDiji2YG51'
    goong.accessToken = tilesKey

    const isDark = document.documentElement.classList.contains('dark')
    mapInstance = new goong.Map({
      container: mapContainer.value,
      style: isDark
        ? 'https://tiles.goong.io/assets/goong_map_dark.json'
        : 'https://tiles.goong.io/assets/goong_map_web.json',
      center: [longitude.value, latitude.value],
      zoom: 14,
    })

    mapInstance.addControl(new goong.NavigationControl(), 'bottom-right')

    mapInstance.on('load', () => {
      isMapLoaded.value = true
      markerInstance = new goong.Marker({ color: '#0F6E56', draggable: true })
        .setLngLat([longitude.value, latitude.value])
        .addTo(mapInstance)

      // Kéo ghim trên bản đồ -> Reverse Geocode cập nhật địa chỉ tự động
      markerInstance.on('dragend', () => {
        const lngLat = markerInstance.getLngLat()
        latitude.value = parseFloat(lngLat.lat.toFixed(6))
        longitude.value = parseFloat(lngLat.lng.toFixed(6))
        reverseGeocode(latitude.value, longitude.value)
      })

      // Click vào bất kỳ điểm nào trên bản đồ -> Di chuyển ghim & cập nhật địa chỉ tự động
      mapInstance.on('click', (e: any) => {
        const { lat, lng } = e.lngLat
        latitude.value = parseFloat(lat.toFixed(6))
        longitude.value = parseFloat(lng.toFixed(6))
        markerInstance.setLngLat([longitude.value, latitude.value])
        reverseGeocode(latitude.value, longitude.value)
      })

      // Nếu đã có toạ độ ban đầu nhưng chưa có địa chỉ, tự động reverse geocode
      if (!address.value.trim()) {
        reverseGeocode(latitude.value, longitude.value)
      }
    })

    mapInstance.on('error', () => {
      mapError.value = 'Không thể tải bản đồ. Bạn có thể nhập địa chỉ thủ công.'
    })
  } catch {
    mapError.value = 'Không thể khởi tạo bản đồ.'
  }
}

/**
 * Reverse Geocode: Toạ độ -> Địa chỉ văn bản (Tự động cập nhật input địa chỉ)
 */
async function reverseGeocode(lat: number, lng: number) {
  isSyncingMap.value = true
  try {
    const res = await fetch(
      `${API_BASE_URL}/geocode/reverse?lat=${lat}&lng=${lng}`,
      { headers: { Authorization: `Bearer ${authStore.accessToken}` } },
    )
    if (res.ok) {
      const data = await res.json()
      const formatted = data?.address || data?.results?.[0]?.formatted_address || data?.name
      if (formatted) {
        skipNextForward = true
        address.value = formatted
      }
    }
  } catch (err) {
    console.warn('Reverse geocode warning:', err)
  } finally {
    isSyncingMap.value = false
  }
}

/**
 * Định vị GPS vị trí hiện tại của thiết bị
 */
async function locateMe() {
  if (!navigator.geolocation) return
  isLocating.value = true
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      latitude.value = parseFloat(pos.coords.latitude.toFixed(6))
      longitude.value = parseFloat(pos.coords.longitude.toFixed(6))
      if (mapInstance && markerInstance) {
        mapInstance.flyTo({ center: [longitude.value, latitude.value], zoom: 15 })
        markerInstance.setLngLat([longitude.value, latitude.value])
      }
      reverseGeocode(latitude.value, longitude.value)
      isLocating.value = false
    },
    () => {
      isLocating.value = false
    },
    { timeout: 8000 },
  )
}

function hideDropdown() {
  setTimeout(() => {
    showDropdown.value = false
  }, 200)
}

function onAddressInput() {
  if (skipNextForward) {
    skipNextForward = false
    return
  }
  showDropdown.value = false
  if (debounceTimer) clearTimeout(debounceTimer)
  if (address.value.trim().length < 3) {
    addressSuggestions.value = []
    return
  }
  debounceTimer = setTimeout(() => autocompleteAddress(), 300)
}

async function autocompleteAddress() {
  isSearching.value = true
  try {
    const res = await fetch(
      `${API_BASE_URL}/places/autocomplete?input=${encodeURIComponent(address.value)}`,
      { headers: { Authorization: `Bearer ${authStore.accessToken}` } },
    )
    if (res.ok) {
      const data = await res.json()
      const list = Array.isArray(data) ? data : data?.predictions || []
      addressSuggestions.value = list
      showDropdown.value = list.length > 0
    }
  } catch (err) {
    console.warn('Autocomplete warning:', err)
  } finally {
    isSearching.value = false
  }
}

async function selectSuggestion(place: any) {
  showDropdown.value = false
  skipNextForward = true
  address.value = place.description
  try {
    const res = await fetch(
      `${API_BASE_URL}/places/detail?place_id=${place.place_id}`,
      { headers: { Authorization: `Bearer ${authStore.accessToken}` } },
    )
    if (res.ok) {
      const data = await res.json()
      const loc = data?.geometry?.location || data?.result?.geometry?.location
      if (loc) {
        latitude.value = parseFloat(Number(loc.lat).toFixed(6))
        longitude.value = parseFloat(Number(loc.lng).toFixed(6))
        if (mapInstance && markerInstance) {
          mapInstance.flyTo({ center: [longitude.value, latitude.value], zoom: 15 })
          markerInstance.setLngLat([longitude.value, latitude.value])
        }
      }
      if (data?.formatted_address) {
        address.value = data.formatted_address
      }
    }
  } catch (err) {
    console.warn('Select suggestion warning:', err)
  }
}

// ─── Upload file ─────────────────────────────────────────────────────────────
function onAvatarFileChange(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  avatarFile.value = file
  avatarPreview.value = URL.createObjectURL(file)
  uploadFile(file, 'avatar')
}

function onCoverFileChange(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  coverFile.value = file
  coverPreview.value = URL.createObjectURL(file)
  uploadFile(file, 'cover')
}

async function uploadFile(file: File, type: 'avatar' | 'cover') {
  if (type === 'avatar') isUploadingAvatar.value = true
  else isUploadingCover.value = true

  try {
    const formData = new FormData()
    formData.append('file', file)
    const res = await fetch(`${API_BASE_URL}/upload/image`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${authStore.accessToken}` },
      body: formData,
    })
    if (!res.ok) throw new Error('Upload thất bại')
    const data = await res.json()
    if (type === 'avatar') avatarUrl.value = data.url
    else coverImageUrl.value = data.url
  } catch {
    errorMessage.value = `Không thể tải lên ảnh ${type === 'avatar' ? 'đại diện' : 'bìa'}. Vui lòng thử lại.`
  } finally {
    if (type === 'avatar') isUploadingAvatar.value = false
    else isUploadingCover.value = false
  }
}

function resetToCategoryPreset() {
  const slug = selectedCategory.value?.slug || 'dich-vu-khac'
  const meta = getCategoryMeta(slug)
  avatarFile.value = null
  avatarPreview.value = ''
  avatarUrl.value = meta.avatar
  coverFile.value = null
  coverPreview.value = ''
  coverImageUrl.value = meta.cover
}

function clearAvatar() {
  avatarFile.value = null
  avatarPreview.value = ''
  avatarUrl.value = ''
}

function clearCover() {
  coverFile.value = null
  coverPreview.value = ''
  coverImageUrl.value = ''
}

// ─── Submit ───────────────────────────────────────────────────────────────────
async function handleSubmit() {
  if (!authStore.isAuthenticated) {
    router.replace('/login?redirect=/services/register')
    return
  }
  errorMessage.value = null
  isSubmitting.value = true
  try {
    const payload = {
      name: name.value.trim(),
      description: description.value.trim() || undefined,
      phone: phone.value.trim() || undefined,
      categoryId: selectedCategoryId.value,
      address: address.value.trim(),
      latitude: latitude.value,
      longitude: longitude.value,
      locationType: 'fixed' as const,
      avatarUrl: avatarUrl.value || effectiveAvatar.value || undefined,
      coverImageUrl: coverImageUrl.value || effectiveCoverImage.value || undefined,
    }
    await serviceApiService.registerService(payload, authStore.accessToken!)
    await authStore.refreshProfile()
    successMessage.value = 'Đăng ký thành công! Dịch vụ đang chờ Ban Quản trị xét duyệt.'
    setTimeout(() => router.push('/profile'), 2000)
  } catch (err: any) {
    errorMessage.value = err.message || 'Đăng ký thất bại. Vui lòng thử lại.'
  } finally {
    isSubmitting.value = false
  }
}

// ─── Lifecycle ────────────────────────────────────────────────────────────────
onMounted(async () => {
  if (!authStore.isAuthenticated) {
    router.replace('/login?redirect=/services/register')
    return
  }
  isLoadingCategories.value = true
  try {
    categories.value = await serviceApiService.getCategories(authStore.accessToken!)
  } catch {
    /* ignore */
  } finally {
    isLoadingCategories.value = false
  }
})

onBeforeUnmount(() => {
  if (mapInstance) {
    mapInstance.remove()
    mapInstance = null
  }
  if (debounceTimer) clearTimeout(debounceTimer)
})

const steps = [
  { step: 1, title: 'Thông tin cơ bản', desc: 'Tên, mô tả, hotline' },
  { step: 2, title: 'Chọn danh mục', desc: 'Lĩnh vực hoạt động' },
  { step: 3, title: 'Vị trí & Bản đồ', desc: 'Định vị địa chỉ cơ sở' },
  { step: 4, title: 'Hình ảnh & Hoàn tất', desc: 'Ảnh đại diện, ảnh bìa' },
]
</script>

<template>
  <div class="min-h-screen bg-[var(--bg-app)] text-[var(--text-main)] font-sans flex flex-col">
    <!-- Top Header -->
    <header class="sticky top-0 z-30 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
      <div class="max-w-7xl mx-auto h-16 flex items-center justify-between px-4 sm:px-6">
        <div class="flex items-center gap-3">
          <button
            @click="currentStep > 1 ? goBack() : router.push('/profile')"
            class="p-2 rounded-lg hover:bg-[var(--bg-surface-subtle)] transition-colors text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
            title="Quay lại"
          >
            <ArrowLeft class="w-5 h-5" />
          </button>
          <div>
            <h1 class="text-base font-bold leading-tight flex items-center gap-2">
              <span>Đăng ký cơ sở dịch vụ</span>
              <span class="text-xs px-2 py-0.5 rounded-full font-medium bg-[var(--color-primary-subtle)] text-[var(--color-primary)]">
                LOCA Provider
              </span>
            </h1>
            <p class="text-xs text-[var(--text-muted)]">
              Bước {{ currentStep }}/{{ TOTAL_STEPS }}: {{ steps[currentStep - 1].title }}
            </p>
          </div>
        </div>

        <!-- Stepper Dots (Mobile) / Progress (Desktop) -->
        <div class="flex items-center gap-2">
          <div
            v-for="s in steps"
            :key="s.step"
            class="h-1.5 rounded-full transition-all duration-300"
            :class="s.step <= currentStep ? 'bg-[var(--color-primary)] w-7' : 'bg-[var(--border-subtle)] w-2'"
          />
        </div>
      </div>
    </header>

    <!-- Main Container: 2 Cột chuẩn (Left: Steps & Form | Right: Sticky Realtime Preview) -->
    <main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
      <!-- Thông báo lỗi / thành công -->
      <div
        v-if="errorMessage"
        class="mb-6 flex items-start gap-2.5 p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-sm shadow-sm"
      >
        <AlertCircle class="w-5 h-5 mt-0.5 shrink-0" />
        <span class="flex-1">{{ errorMessage }}</span>
        <button @click="errorMessage = null" class="p-1 hover:bg-red-100 dark:hover:bg-red-900 rounded cursor-pointer">
          <X class="w-4 h-4" />
        </button>
      </div>

      <div
        v-if="successMessage"
        class="mb-6 flex items-start gap-2.5 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-sm shadow-sm"
      >
        <CheckCircle2 class="w-5 h-5 mt-0.5 shrink-0" />
        <span>{{ successMessage }}</span>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <!-- ════════════════════════════════════════════════════════════════ -->
        <!-- CỘT TRÁI (7 CỘT): FORM & WIZARD STEPS -->
        <!-- ════════════════════════════════════════════════════════════════ -->
        <div class="lg:col-span-7 space-y-6">
          <!-- Wizard Navigation Step Bar -->
          <div class="grid grid-cols-4 gap-2 p-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
            <button
              v-for="s in steps"
              :key="s.step"
              @click="goToStep(s.step)"
              :disabled="s.step > currentStep + 1"
              type="button"
              class="flex flex-col items-center py-2 px-1 rounded-lg text-center transition-all"
              :class="[
                currentStep === s.step
                  ? 'bg-[var(--color-primary-subtle)] text-[var(--color-primary)] font-semibold shadow-xs ring-1 ring-[var(--color-primary)]'
                  : s.step < currentStep
                  ? 'text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer'
                  : 'text-[var(--text-disabled)] cursor-not-allowed opacity-60',
              ]"
            >
              <span class="text-xs font-mono font-bold">0{{ s.step }}</span>
              <span class="text-[11px] truncate max-w-full mt-0.5 leading-tight">{{ s.title }}</span>
            </button>
          </div>

          <!-- Form Card Container -->
          <div class="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-6 sm:p-7 shadow-xs">
            <!-- ────────────────────────────────────────────────────────── -->
            <!-- BƯỚC 1: THÔNG TIN CƠ BẢN -->
            <!-- ────────────────────────────────────────────────────────── -->
            <div v-if="currentStep === 1" class="space-y-6">
              <div>
                <h2 class="text-lg font-bold text-[var(--text-main)] mb-1">Thông tin cơ bản</h2>
                <p class="text-sm text-[var(--text-muted)]">
                  Cung cấp các thông tin nhận diện cơ bản để khách hàng dễ dàng tìm kiếm cơ sở của bạn.
                </p>
              </div>

              <div class="space-y-4">
                <!-- Tên cơ sở -->
                <div>
                  <label class="block text-sm font-semibold mb-1.5 text-[var(--text-main)]">
                    Tên cơ sở kinh doanh <span class="text-red-500">*</span>
                  </label>
                  <div class="relative">
                    <Store class="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)] pointer-events-none" />
                    <input
                      v-model="name"
                      type="text"
                      placeholder="VD: Cà Phê Muối Chú Long, Tiệm Trà Sữa..."
                      maxlength="120"
                      class="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-sm placeholder:text-[var(--text-disabled)] focus:outline-none focus:border-[var(--color-primary)] focus:bg-[var(--bg-surface)] focus:ring-1 focus:ring-[var(--color-primary)] transition"
                    />
                  </div>
                  <div class="flex justify-between items-center mt-1">
                    <p class="text-xs text-[var(--text-muted)]">Tên sẽ hiển thị nổi bật trên thẻ dịch vụ và bản đồ.</p>
                    <span class="text-xs text-[var(--text-muted)] font-mono">{{ name.length }}/120</span>
                  </div>
                </div>

                <!-- Số điện thoại -->
                <div>
                  <label class="block text-sm font-semibold mb-1.5 text-[var(--text-main)]">
                    Số điện thoại liên hệ
                  </label>
                  <div class="relative">
                    <Phone class="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)] pointer-events-none" />
                    <input
                      v-model="phone"
                      type="tel"
                      placeholder="VD: 0901 234 567"
                      maxlength="15"
                      class="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-sm placeholder:text-[var(--text-disabled)] focus:outline-none focus:border-[var(--color-primary)] focus:bg-[var(--bg-surface)] focus:ring-1 focus:ring-[var(--color-primary)] transition"
                    />
                  </div>
                  <p class="mt-1 text-xs text-[var(--text-muted)]">Số điện thoại để khách hàng gọi điện đặt chỗ hoặc hỗ trợ.</p>
                </div>

                <!-- Mô tả -->
                <div>
                  <label class="block text-sm font-semibold mb-1.5 text-[var(--text-main)]">
                    Mô tả hoạt động
                  </label>
                  <div class="relative">
                    <FileText class="absolute left-3.5 top-3 w-4 h-4 text-[var(--text-muted)] pointer-events-none" />
                    <textarea
                      v-model="description"
                      rows="4"
                      placeholder="Mô tả món ăn, dịch vụ cung cấp, tiện ích (wifi, chỗ đỗ xe, không gian làm việc)..."
                      maxlength="500"
                      class="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-sm placeholder:text-[var(--text-disabled)] focus:outline-none focus:border-[var(--color-primary)] focus:bg-[var(--bg-surface)] focus:ring-1 focus:ring-[var(--color-primary)] transition resize-none"
                    />
                  </div>
                  <div class="flex justify-between items-center mt-1">
                    <p class="text-xs text-[var(--text-muted)]">Giúp khách hàng hiểu rõ các dịch vụ bạn cung cấp.</p>
                    <span class="text-xs text-[var(--text-muted)] font-mono">{{ description.length }}/500</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- ────────────────────────────────────────────────────────── -->
            <!-- BƯỚC 2: CHỌN DANH MỤC (1 HÀNG/DANH MỤC) -->
            <!-- ────────────────────────────────────────────────────────── -->
            <div v-else-if="currentStep === 2" class="space-y-6">
              <div>
                <h2 class="text-lg font-bold text-[var(--text-main)] mb-1">Chọn danh mục dịch vụ</h2>
                <p class="text-sm text-[var(--text-muted)]">
                  Mỗi danh mục đã có sẵn hình ảnh biểu trưng và ảnh bìa chất lượng cao. Nhấp chọn 1 danh mục phù hợp nhất với mô hình của bạn.
                </p>
              </div>

              <div v-if="isLoadingCategories" class="flex flex-col items-center justify-center py-12 gap-3">
                <Loader2 class="w-7 h-7 animate-spin text-[var(--color-primary)]" />
                <span class="text-sm text-[var(--text-muted)]">Đang tải danh mục dịch vụ...</span>
              </div>

              <!-- Danh sách danh mục: Mỗi danh mục 1 hàng (Row Card) -->
              <div v-else class="space-y-3.5">
                <button
                  v-for="cat in categories"
                  :key="cat.id"
                  @click="selectCategory(cat.id)"
                  type="button"
                  class="w-full flex flex-col sm:flex-row items-stretch rounded-2xl border transition-all duration-200 overflow-hidden text-left cursor-pointer group"
                  :class="[
                    selectedCategoryId === cat.id
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary-subtle)]/30 ring-2 ring-[var(--color-primary)] shadow-sm'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--color-primary)]/50 hover:bg-[var(--bg-surface-subtle)]',
                  ]"
                >
                  <!-- Khối BÊN TRÁI: Background + Avatar nổi bật -->
                  <div class="sm:w-56 shrink-0 relative aspect-video sm:aspect-auto overflow-hidden bg-[var(--bg-surface-subtle)]">
                    <img
                      :src="getCategoryMeta(cat.slug).cover"
                      :alt="cat.name"
                      class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                    <!-- Gradient phủ nhẹ chân ảnh -->
                    <div class="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent pointer-events-none" />

                    <!-- Avatar nổi ở góc dưới bên trái của ảnh background -->
                    <div class="absolute bottom-2.5 left-2.5 w-11 h-11 rounded-xl overflow-hidden border-2 border-white dark:border-gray-800 shadow-md bg-[var(--bg-surface)] z-10">
                      <img
                        :src="getCategoryMeta(cat.slug).avatar"
                        :alt="cat.name"
                        class="w-full h-full object-cover"
                        loading="lazy"
                      />
                    </div>

                    <!-- Checkmark nếu được chọn (góc trên bên trái) -->
                    <div
                      v-if="selectedCategoryId === cat.id"
                      class="absolute top-2.5 left-2.5 w-6 h-6 rounded-full bg-[var(--color-primary)] text-white flex items-center justify-center shadow-md z-10"
                    >
                      <Check class="w-3.5 h-3.5" />
                    </div>
                  </div>

                  <!-- Khối BÊN PHẢI: Tên, Mô tả & Badge các hashtag -->
                  <div class="flex-1 p-4 sm:p-5 flex flex-col justify-between gap-3">
                    <div>
                      <div class="flex items-center justify-between gap-2">
                        <h3
                          class="text-base font-bold text-[var(--text-main)] group-hover:text-[var(--color-primary)] transition-colors"
                        >
                          {{ cat.name }}
                        </h3>

                        <!-- Selection indicator (Radio style) -->
                        <div
                          class="w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors"
                          :class="[
                            selectedCategoryId === cat.id
                              ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]',
                          ]"
                        >
                          <div
                            v-if="selectedCategoryId === cat.id"
                            class="w-2 h-2 rounded-full bg-white"
                          />
                        </div>
                      </div>

                      <!-- Đoạn mô tả chi tiết của danh mục -->
                      <p class="text-xs text-[var(--text-muted)] mt-1.5 leading-relaxed">
                        {{ getCategoryMeta(cat.slug).description }}
                      </p>
                    </div>

                    <!-- Dãy badge hashtag của danh mục -->
                    <div class="flex flex-wrap items-center gap-1.5 pt-1">
                      <span
                        v-for="tag in getCategoryMeta(cat.slug).hashtags"
                        :key="tag"
                        class="text-[11px] font-medium px-2.5 py-0.5 rounded-md border transition-colors"
                        :class="[
                          selectedCategoryId === cat.id
                            ? 'bg-[var(--bg-surface)] text-[var(--color-primary)] border-[var(--color-primary)]/30 font-semibold'
                            : 'bg-[var(--bg-surface-subtle)] text-[var(--text-muted)] border-[var(--border-subtle)] group-hover:border-[var(--color-primary)]/20',
                        ]"
                      >
                        {{ tag }}
                      </span>
                    </div>
                  </div>
                </button>
              </div>
            </div>

            <!-- ────────────────────────────────────────────────────────── -->
            <!-- BƯỚC 3: ĐỊA CHỈ & BẢN ĐỒ -->
            <!-- ────────────────────────────────────────────────────────── -->
            <div v-else-if="currentStep === 3" class="space-y-5">
              <div>
                <h2 class="text-lg font-bold text-[var(--text-main)] mb-1">Xác định địa chỉ & Toạ độ cơ sở</h2>
                <p class="text-sm text-[var(--text-muted)]">
                  Bạn có thể tìm kiếm theo tên đường/địa điểm hoặc nhấp trực tiếp vào bản đồ. Địa chỉ sẽ được cập nhật tự động.
                </p>
              </div>

              <!-- Tabs: Cố định / Di động -->
              <div class="flex gap-1 p-1 bg-[var(--bg-surface-subtle)] rounded-xl border border-[var(--border-subtle)]">
                <button
                  type="button"
                  @click="addressTab = 'fixed'"
                  class="flex-1 py-2 px-3 rounded-lg text-sm font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer"
                  :class="addressTab === 'fixed'
                    ? 'bg-[var(--bg-surface)] text-[var(--color-primary)] shadow-xs'
                    : 'text-[var(--text-muted)]'"
                >
                  <MapPin class="w-4 h-4" />
                  <span>Địa điểm cố định</span>
                </button>
                <button
                  type="button"
                  disabled
                  class="flex-1 py-2 px-3 rounded-lg text-sm font-medium text-[var(--text-disabled)] cursor-not-allowed flex items-center justify-center gap-1.5 opacity-60"
                  title="Tính năng xe lưu động sắp ra mắt"
                >
                  <span>Lưu động (Sắp ra mắt)</span>
                </button>
              </div>

              <!-- Input địa chỉ kèm Autocomplete và nút Định vị GPS -->
              <div class="space-y-1.5">
                <label class="block text-sm font-semibold text-[var(--text-main)]">
                  Địa chỉ chi tiết <span class="text-red-500">*</span>
                </label>
                <div class="relative flex items-center">
                  <Search class="absolute left-3.5 w-4 h-4 text-[var(--text-muted)] pointer-events-none z-10" />
                  <input
                    v-model="address"
                    @input="onAddressInput"
                    @focus="showDropdown = addressSuggestions.length > 0"
                    @blur="hideDropdown"
                    type="text"
                    placeholder="Nhập số nhà, tên đường, phường xã hoặc chọn trên bản đồ..."
                    class="w-full pl-10 pr-24 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-sm placeholder:text-[var(--text-disabled)] focus:outline-none focus:border-[var(--color-primary)] focus:bg-[var(--bg-surface)] focus:ring-1 focus:ring-[var(--color-primary)] transition"
                  />
                  <!-- Status Loading / Syncing -->
                  <div class="absolute right-12 flex items-center pointer-events-none">
                    <Loader2 v-if="isSearching || isSyncingMap" class="w-4 h-4 animate-spin text-[var(--color-primary)]" />
                  </div>
                  <!-- Nút GPS hiện tại -->
                  <button
                    type="button"
                    @click="locateMe"
                    :disabled="isLocating"
                    class="absolute right-2 p-1.5 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--color-primary-subtle)] text-[var(--color-primary)] transition-colors border border-[var(--border-subtle)] cursor-pointer"
                    title="Lấy vị trí GPS hiện tại"
                  >
                    <Navigation v-if="!isLocating" class="w-4 h-4" />
                    <Loader2 v-else class="w-4 h-4 animate-spin" />
                  </button>
                </div>

                <!-- Dropdown danh sách gợi ý địa điểm -->
                <div
                  v-if="showDropdown && addressSuggestions.length"
                  class="relative z-30"
                >
                  <div class="absolute top-1 left-0 right-0 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl shadow-xl overflow-hidden max-h-60 overflow-y-auto">
                    <button
                      v-for="place in addressSuggestions.slice(0, 6)"
                      :key="place.place_id"
                      type="button"
                      @mousedown.prevent="selectSuggestion(place)"
                      class="w-full flex items-start gap-2.5 px-3.5 py-2.5 text-sm hover:bg-[var(--color-primary-subtle)] text-[var(--text-main)] transition-colors text-left border-b border-[var(--border-subtle)] last:border-0 cursor-pointer"
                    >
                      <MapPin class="w-4 h-4 mt-0.5 shrink-0 text-[var(--color-primary)]" />
                      <span class="truncate">{{ place.description }}</span>
                    </button>
                  </div>
                </div>

                <div class="flex items-center justify-between text-xs text-[var(--text-muted)] pt-0.5">
                  <span v-if="isSyncingMap" class="text-[var(--color-primary)] font-medium flex items-center gap-1">
                    <Loader2 class="w-3 h-3 animate-spin" />
                    Đang tự động cập nhật địa chỉ từ toạ độ...
                  </span>
                  <span v-else>Nhấp vào bản đồ hoặc kéo ghim để tự động điền địa chỉ.</span>
                  <span class="font-mono text-[11px]">
                    Toạ độ: {{ latitude.toFixed(5) }}, {{ longitude.toFixed(5) }}
                  </span>
                </div>
              </div>

              <!-- Khung Bản đồ tương tác -->
              <div class="relative rounded-2xl overflow-hidden border border-[var(--border-subtle)] shadow-xs" style="height: 340px;">
                <div ref="mapContainer" class="w-full h-full" />

                <!-- Map Loading State -->
                <div
                  v-if="!isMapLoaded && !mapError"
                  class="absolute inset-0 flex flex-col items-center justify-center bg-[var(--bg-surface-subtle)] gap-2"
                >
                  <Loader2 class="w-8 h-8 animate-spin text-[var(--color-primary)]" />
                  <p class="text-sm font-medium text-[var(--text-muted)]">Đang tải bản đồ tương tác Goong...</p>
                </div>

                <!-- Map Error State -->
                <div
                  v-if="mapError"
                  class="absolute inset-0 flex flex-col items-center justify-center bg-[var(--bg-surface-subtle)] p-6 text-center gap-2"
                >
                  <AlertCircle class="w-8 h-8 text-amber-500" />
                  <p class="text-sm text-[var(--text-muted)]">{{ mapError }}</p>
                  <button
                    type="button"
                    @click="mapError = null; initMapWhenReady()"
                    class="text-xs px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] font-medium cursor-pointer"
                  >
                    Thử tải lại bản đồ
                  </button>
                </div>
              </div>
            </div>

            <!-- ────────────────────────────────────────────────────────── -->
            <!-- BƯỚC 4: THƯƠNG HIỆU & HOÀN TẤT -->
            <!-- ────────────────────────────────────────────────────────── -->
            <div v-else-if="currentStep === 4" class="space-y-6">
              <div class="flex items-start justify-between gap-3">
                <div>
                  <h2 class="text-lg font-bold text-[var(--text-main)] mb-1">Hình ảnh thương hiệu & Xác nhận</h2>
                  <p class="text-sm text-[var(--text-muted)]">
                    Bạn có thể tải lên ảnh thực tế của cơ sở hoặc giữ ảnh mẫu chất lượng cao đã chọn theo danh mục.
                  </p>
                </div>
                <button
                  type="button"
                  @click="resetToCategoryPreset"
                  class="shrink-0 flex items-center gap-1.5 text-xs font-semibold text-[var(--color-primary)] hover:underline py-1 px-2.5 rounded-lg hover:bg-[var(--color-primary-subtle)] transition cursor-pointer border border-[var(--border-subtle)]"
                  title="Dùng lại ảnh mẫu theo danh mục"
                >
                  <RotateCcw class="w-3.5 h-3.5" />
                  <span>Dùng ảnh mẫu</span>
                </button>
              </div>

              <!-- Upload Ảnh bìa (Cover Image) -->
              <div class="space-y-2">
                <label class="block text-sm font-semibold text-[var(--text-main)]">
                  Ảnh bìa cơ sở (Cover Banner)
                </label>
                <div
                  class="relative w-full aspect-video rounded-2xl border-2 border-dashed overflow-hidden transition-all duration-200 group"
                  :class="[
                    effectiveCoverImage
                      ? 'border-[var(--border-subtle)] hover:border-[var(--color-primary)]'
                      : 'border-[var(--border-subtle)] hover:border-[var(--color-primary)] bg-[var(--bg-surface-subtle)]',
                  ]"
                >
                  <img
                    v-if="effectiveCoverImage"
                    :src="effectiveCoverImage"
                    alt="Ảnh bìa"
                    class="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
                  />
                  <!-- Upload trigger overlay -->
                  <div
                    class="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white gap-2 cursor-pointer backdrop-blur-xs"
                  >
                    <UploadCloud class="w-8 h-8" />
                    <span class="text-xs font-medium">Nhấn để thay đổi ảnh bìa từ máy tính</span>
                  </div>

                  <!-- Fallback placeholder nếu chưa có ảnh -->
                  <div
                    v-if="!effectiveCoverImage"
                    class="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[var(--text-muted)]"
                  >
                    <ImageIcon class="w-8 h-8 opacity-50" />
                    <span class="text-xs">Tải ảnh bìa (Tỷ lệ 16:9, tối đa 5MB)</span>
                  </div>

                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    @change="onCoverFileChange"
                    class="absolute inset-0 opacity-0 cursor-pointer"
                  />

                  <!-- Loading spinner khi đang upload -->
                  <div v-if="isUploadingCover" class="absolute inset-0 flex items-center justify-center bg-black/50">
                    <Loader2 class="w-8 h-8 animate-spin text-white" />
                  </div>

                  <!-- Nút gỡ ảnh upload -->
                  <button
                    v-if="coverFile"
                    type="button"
                    @click.stop="clearCover"
                    class="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80 transition shadow-md z-10 cursor-pointer"
                    title="Gỡ ảnh đã tải lên"
                  >
                    <X class="w-4 h-4" />
                  </button>
                </div>
                <p class="text-xs text-[var(--text-muted)]">
                  {{ coverFile ? 'Đã tải lên tệp: ' + coverFile.name : 'Đang sử dụng ảnh bìa mẫu đại diện.' }}
                </p>
              </div>

              <!-- Upload Ảnh đại diện (Avatar / Logo) -->
              <div class="space-y-2">
                <label class="block text-sm font-semibold text-[var(--text-main)]">
                  Ảnh đại diện (Logo hoặc ảnh đại diện cơ sở)
                </label>
                <div class="flex items-center gap-4">
                  <div
                    class="relative w-20 h-20 rounded-2xl border-2 border-dashed overflow-hidden shrink-0 group transition-all"
                    :class="[
                      effectiveAvatar
                        ? 'border-[var(--border-subtle)] hover:border-[var(--color-primary)]'
                        : 'border-[var(--border-subtle)] hover:border-[var(--color-primary)] bg-[var(--bg-surface-subtle)]',
                    ]"
                  >
                    <img
                      v-if="effectiveAvatar"
                      :src="effectiveAvatar"
                      alt="Avatar"
                      class="w-full h-full object-cover"
                    />
                    <div v-else class="w-full h-full flex items-center justify-center">
                      <Store class="w-7 h-7 text-[var(--text-muted)]" />
                    </div>

                    <div
                      class="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white cursor-pointer"
                    >
                      <UploadCloud class="w-5 h-5" />
                    </div>

                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      @change="onAvatarFileChange"
                      class="absolute inset-0 opacity-0 cursor-pointer"
                    />

                    <div v-if="isUploadingAvatar" class="absolute inset-0 flex items-center justify-center bg-black/50">
                      <Loader2 class="w-5 h-5 animate-spin text-white" />
                    </div>

                    <button
                      v-if="avatarFile"
                      type="button"
                      @click.stop="clearAvatar"
                      class="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80 transition cursor-pointer"
                      title="Gỡ logo"
                    >
                      <X class="w-3 h-3" />
                    </button>
                  </div>

                  <div class="flex-1 text-xs text-[var(--text-muted)] space-y-1">
                    <p class="font-semibold text-sm text-[var(--text-main)]">Logo hoặc ảnh nhận diện</p>
                    <p>Khuyến nghị kích thước vuông: 300 × 300px (JPEG, PNG, WebP).</p>
                    <p>{{ avatarFile ? 'Đã nạp file từ máy tính.' : 'Đang sử dụng logo mẫu theo danh mục.' }}</p>
                  </div>
                </div>
              </div>

              <!-- Tóm tắt thông tin đã điền -->
              <div class="p-4 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] space-y-2">
                <div class="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                  Xác nhận thông tin cơ sở
                </div>
                <div class="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span class="text-[var(--text-muted)]">Tên: </span>
                    <strong class="text-[var(--text-main)]">{{ name }}</strong>
                  </div>
                  <div>
                    <span class="text-[var(--text-muted)]">Danh mục: </span>
                    <strong class="text-[var(--text-main)]">{{ selectedCategory?.name }}</strong>
                  </div>
                  <div class="col-span-2">
                    <span class="text-[var(--text-muted)]">Địa chỉ: </span>
                    <span class="text-[var(--text-main)]">{{ address }}</span>
                  </div>
                  <div v-if="phone">
                    <span class="text-[var(--text-muted)]">Hotline: </span>
                    <span class="text-[var(--text-main)]">{{ phone }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Bottom Action Buttons (Quay lại / Tiếp theo / Hoàn tất) -->
          <div class="flex items-center justify-between gap-3 pt-1">
            <button
              v-if="currentStep > 1"
              type="button"
              @click="goBack"
              class="flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[var(--border-subtle)] text-sm font-semibold hover:bg-[var(--bg-surface-subtle)] text-[var(--text-main)] transition cursor-pointer"
            >
              <ArrowLeft class="w-4 h-4" />
              <span>Quay lại</span>
            </button>
            <div v-else />

            <button
              v-if="currentStep < TOTAL_STEPS"
              type="button"
              @click="goNext"
              :disabled="!canGoNext"
              class="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[var(--color-primary)] text-white text-sm font-semibold hover:bg-[var(--color-primary-hover)] transition shadow-sm disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <span>Tiếp theo</span>
              <ArrowRight class="w-4 h-4" />
            </button>

            <button
              v-else
              type="button"
              @click="handleSubmit"
              :disabled="isSubmitting || isUploadingAvatar || isUploadingCover"
              class="flex items-center gap-2 px-7 py-2.5 rounded-xl bg-[var(--color-primary)] text-white text-sm font-semibold hover:bg-[var(--color-primary-hover)] transition shadow-md disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              <Loader2 v-if="isSubmitting" class="w-4 h-4 animate-spin" />
              <CheckCircle2 v-else class="w-4 h-4" />
              <span>{{ isSubmitting ? 'Đang gửi đăng ký...' : 'Xác nhận đăng ký dịch vụ' }}</span>
            </button>
          </div>
        </div>

        <!-- ════════════════════════════════════════════════════════════════ -->
        <!-- CỘT PHẢI (5 CỘT): STICKY REALTIME PREVIEW CARD -->
        <!-- ════════════════════════════════════════════════════════════════ -->
        <div class="lg:col-span-5 sticky top-22 space-y-4">
          <!-- Preview Header -->
          <div class="flex items-center justify-between px-1">
            <div class="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <Eye class="w-4 h-4 text-[var(--color-primary)]" />
              <span>Xem trước giao diện thẻ</span>
            </div>
            <div class="flex items-center gap-1.5 text-xs text-[var(--color-primary)] bg-[var(--color-primary-subtle)] px-2.5 py-0.5 rounded-full font-semibold border border-[var(--color-primary)]/20">
              <span class="w-1.5 h-1.5 rounded-full bg-[var(--color-primary)] animate-pulse" />
              <span>Thời gian thực</span>
            </div>
          </div>

          <!-- The Realtime Mockup Card -->
          <div class="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl overflow-hidden shadow-sm transition-all duration-300 hover:shadow-md">
            <!-- Cover image mockup -->
            <div class="relative w-full aspect-video bg-[var(--bg-surface-subtle)] overflow-hidden">
              <img
                v-if="effectiveCoverImage"
                :src="effectiveCoverImage"
                alt="Cover Preview"
                class="w-full h-full object-cover transition-all duration-300"
              />
              <div v-else class="w-full h-full flex flex-col items-center justify-center text-[var(--text-muted)] gap-1">
                <ImageIcon class="w-8 h-8 opacity-40" />
                <span class="text-xs">Chưa có ảnh bìa</span>
              </div>

              <!-- Status Badge: Chờ xét duyệt -->
              <div class="absolute top-3 left-3 flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/90 text-white backdrop-blur-md shadow-sm">
                <Clock class="w-3.5 h-3.5" />
                <span>Chờ xét duyệt</span>
              </div>

              <!-- Category Badge góc phải -->
              <div
                v-if="selectedCategory"
                class="absolute top-3 right-3 px-3 py-1 rounded-full text-xs font-medium bg-black/60 text-white backdrop-blur-md shadow-sm"
              >
                {{ selectedCategory.name }}
              </div>
            </div>

            <!-- Content Body with Floating Logo -->
            <div class="p-5 pt-0 relative">
              <!-- Floating Logo -->
              <div class="-mt-9 mb-3 flex items-end justify-between">
                <div class="w-18 h-18 rounded-2xl overflow-hidden bg-[var(--bg-surface)] p-1 border-2 border-[var(--bg-surface)] shadow-md">
                  <div class="w-full h-full rounded-xl overflow-hidden bg-[var(--bg-surface-subtle)] flex items-center justify-center">
                    <img
                      v-if="effectiveAvatar"
                      :src="effectiveAvatar"
                      alt="Avatar Preview"
                      class="w-full h-full object-cover"
                    />
                    <Store v-else class="w-7 h-7 text-[var(--text-muted)]" />
                  </div>
                </div>

                <!-- Type badge -->
                <span class="text-xs px-2.5 py-1 rounded-lg bg-[var(--color-primary-subtle)] text-[var(--color-primary)] font-semibold border border-[var(--color-primary)]/20">
                  Địa điểm cố định
                </span>
              </div>

              <!-- Service Name -->
              <h3 class="text-lg font-bold text-[var(--text-main)] leading-snug line-clamp-1">
                {{ name.trim() || 'Tên cơ sở của bạn' }}
              </h3>

              <!-- Category Subtitle -->
              <p class="text-xs font-semibold text-[var(--color-primary)] mt-0.5">
                {{ selectedCategory?.name || 'Chưa chọn danh mục' }}
              </p>

              <!-- Description -->
              <p class="text-xs text-[var(--text-muted)] mt-2.5 line-clamp-2 leading-relaxed">
                {{ description.trim() || 'Mô tả ngắn gọn về dịch vụ, điểm nổi bật và thời gian hoạt động sẽ xuất hiện tại đây khi người dùng tìm kiếm...' }}
              </p>

              <!-- Separator -->
              <div class="my-4 border-t border-[var(--border-subtle)]" />

              <!-- Detailed items: Address, Phone, GPS -->
              <div class="space-y-2.5 text-xs">
                <div class="flex items-start gap-2.5">
                  <MapPin class="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-0.5" />
                  <span class="line-clamp-2 font-medium text-[var(--text-main)]">
                    {{ address.trim() || 'Chưa xác định địa chỉ trên bản đồ' }}
                  </span>
                </div>

                <div v-if="phone.trim()" class="flex items-center gap-2.5">
                  <Phone class="w-4 h-4 text-[var(--color-primary)] shrink-0" />
                  <span class="font-medium text-[var(--text-main)]">{{ phone }}</span>
                </div>

                <div v-if="latitude && longitude" class="flex items-center gap-2 text-[11px] text-[var(--text-muted)] font-mono">
                  <Navigation class="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  <span>GPS: {{ latitude.toFixed(5) }}, {{ longitude.toFixed(5) }}</span>
                </div>
              </div>
            </div>

            <!-- Card Footer Note -->
            <div class="px-5 py-3 bg-[var(--bg-surface-subtle)] border-t border-[var(--border-subtle)] flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <Sparkles class="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>Mô phỏng hiển thị trên bản đồ khám phá LOCA</span>
            </div>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>

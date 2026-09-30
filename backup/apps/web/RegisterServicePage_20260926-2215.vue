<script setup lang="ts">
/**
 * RegisterServicePage.vue — Trang đăng ký dịch vụ (Wizard 4 bước)
 * Bước 1: Thông tin cơ bản | Bước 2: Danh mục | Bước 3: Địa chỉ | Bước 4: Thương hiệu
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
  Users,
  AlertCircle,
  CheckCircle2,
} from 'lucide-vue-next'
import { useAuthStore } from '@/store/auth'
import { serviceApiService, type ServiceCategory } from '@/services/service.service'

const router = useRouter()
const authStore = useAuthStore()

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

// ─── Bước 2: Danh mục ────────────────────────────────────────────────────────
const categories = ref<ServiceCategory[]>([])
const isLoadingCategories = ref(false)
const selectedCategoryId = ref('')

// Danh sách ảnh demo mẫu cho từng danh mục (slug -> {avatar, cover})
const CATEGORY_PRESETS: Record<string, { avatar: string; cover: string }> = {
  'quan-an': {
    avatar: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=300&q=80',
    cover: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=800&q=80',
  },
  'ca-phe': {
    avatar: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=300&q=80',
    cover: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?w=800&q=80',
  },
  'khach-san': {
    avatar: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=300&q=80',
    cover: 'https://images.unsplash.com/photo-1445019980597-93fa8acb246c?w=800&q=80',
  },
  'lam-dep': {
    avatar: 'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=300&q=80',
    cover: 'https://images.unsplash.com/photo-1560066984-138daaa4e33c?w=800&q=80',
  },
  'sua-chua': {
    avatar: 'https://images.unsplash.com/photo-1581244277943-fe4a9c777189?w=300&q=80',
    cover: 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=800&q=80',
  },
  'giao-duc': {
    avatar: 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=300&q=80',
    cover: 'https://images.unsplash.com/photo-1481627834876-b7833e8f5570?w=800&q=80',
  },
  'y-te': {
    avatar: 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?w=300&q=80',
    cover: 'https://images.unsplash.com/photo-1586773860418-d37222d8fce3?w=800&q=80',
  },
  'dich-vu-khac': {
    avatar: 'https://images.unsplash.com/photo-1507537297725-24a1c029d3ca?w=300&q=80',
    cover: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=800&q=80',
  },
}

const selectedCategory = computed(() =>
  categories.value.find((c) => c.id === selectedCategoryId.value),
)

// ─── Bước 3: Địa chỉ ─────────────────────────────────────────────────────────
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

// ─── Computed validation ──────────────────────────────────────────────────────
const step1Valid = computed(() => name.value.trim().length >= 2)
const step2Valid = computed(() => !!selectedCategoryId.value)
const step3Valid = computed(() => address.value.trim().length >= 5 && latitude.value !== 0 && longitude.value !== 0)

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
      initMapWhenReady()
    }
    // Khi chọn danh mục, áp dụng ảnh mẫu mặc định nếu chưa có
    if (currentStep.value === 4 && selectedCategory.value) {
      applyPresetImages()
    }
  }
}

function goBack() {
  if (currentStep.value > 1) {
    currentStep.value--
  }
}

function applyPresetImages() {
  if (avatarUrl.value && coverImageUrl.value) return
  const slug = selectedCategory.value?.slug || ''
  const preset = CATEGORY_PRESETS[slug] || CATEGORY_PRESETS['dich-vu-khac']
  if (!avatarPreview.value) avatarPreview.value = preset.avatar
  if (!coverPreview.value) coverPreview.value = preset.cover
  if (!avatarUrl.value) avatarUrl.value = preset.avatar
  if (!coverImageUrl.value) coverImageUrl.value = preset.cover
}

// ─── Map ─────────────────────────────────────────────────────────────────────
async function initMapWhenReady() {
  await new Promise((resolve) => setTimeout(resolve, 100))
  if (!mapContainer.value) return
  try {
    const goong = (await import('@goongmaps/goong-js')).default
    const tilesKey = import.meta.env.VITE_GOONG_MAPTILES_KEY || 'K08aFsn1NctLNmRcZQOivVE5rb9LZCwDiji2YG51'
    goong.accessToken = tilesKey

    const isDark = document.documentElement.classList.contains('dark')
    mapInstance = new goong.Map({
      container: mapContainer.value,
      style: isDark
        ? 'https://tiles.goong.io/assets/goong_map_dark.json'
        : 'https://tiles.goong.io/assets/goong_map_web.json',
      center: [longitude.value, latitude.value],
      zoom: 13,
    })

    mapInstance.addControl(new goong.NavigationControl(), 'bottom-right')

    mapInstance.on('load', () => {
      isMapLoaded.value = true
      markerInstance = new goong.Marker({ color: '#0F6E56', draggable: true })
        .setLngLat([longitude.value, latitude.value])
        .addTo(mapInstance)

      markerInstance.on('dragend', () => {
        const lngLat = markerInstance.getLngLat()
        latitude.value = parseFloat(lngLat.lat.toFixed(6))
        longitude.value = parseFloat(lngLat.lng.toFixed(6))
        reverseGeocode(latitude.value, longitude.value)
      })

      mapInstance.on('click', (e: any) => {
        const { lat, lng } = e.lngLat
        latitude.value = parseFloat(lat.toFixed(6))
        longitude.value = parseFloat(lng.toFixed(6))
        markerInstance.setLngLat([longitude.value, latitude.value])
        reverseGeocode(latitude.value, longitude.value)
      })
    })

    mapInstance.on('error', () => {
      mapError.value = 'Không thể tải bản đồ. Bạn có thể nhập địa chỉ thủ công.'
    })
  } catch {
    mapError.value = 'Không thể khởi tạo bản đồ.'
  }
}

async function reverseGeocode(lat: number, lng: number) {
  isSyncingMap.value = true
  try {
    const res = await fetch(
      `/api/v1/map/geocode/reverse?lat=${lat}&lng=${lng}`,
      { headers: { Authorization: `Bearer ${authStore.accessToken}` } },
    )
    if (res.ok) {
      const data = await res.json()
      const formatted = data?.results?.[0]?.formatted_address
      if (formatted) {
        skipNextForward = true
        address.value = formatted
      }
    }
  } catch { /* ignore */ } finally {
    isSyncingMap.value = false
  }
}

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
    () => { isLocating.value = false },
    { timeout: 8000 },
  )
}

function hideDropdown() {
  setTimeout(() => {
    showDropdown.value = false
  }, 150)
}

function onAddressInput() {
  if (skipNextForward) { skipNextForward = false; return }
  showDropdown.value = false
  if (debounceTimer) clearTimeout(debounceTimer)
  if (address.value.trim().length < 3) { addressSuggestions.value = []; return }
  debounceTimer = setTimeout(() => autocompleteAddress(), 300)
}

async function autocompleteAddress() {
  isSearching.value = true
  try {
    const res = await fetch(
      `/api/v1/map/places/autocomplete?input=${encodeURIComponent(address.value)}`,
      { headers: { Authorization: `Bearer ${authStore.accessToken}` } },
    )
    if (res.ok) {
      const data = await res.json()
      addressSuggestions.value = data?.predictions || []
      showDropdown.value = addressSuggestions.value.length > 0
    }
  } catch { /* ignore */ } finally {
    isSearching.value = false
  }
}

async function selectSuggestion(place: any) {
  showDropdown.value = false
  skipNextForward = true
  address.value = place.description
  try {
    const res = await fetch(
      `/api/v1/map/places/detail?place_id=${place.place_id}`,
      { headers: { Authorization: `Bearer ${authStore.accessToken}` } },
    )
    if (res.ok) {
      const data = await res.json()
      const loc = data?.result?.geometry?.location
      if (loc) {
        latitude.value = parseFloat(loc.lat.toFixed(6))
        longitude.value = parseFloat(loc.lng.toFixed(6))
        if (mapInstance && markerInstance) {
          mapInstance.flyTo({ center: [longitude.value, latitude.value], zoom: 15 })
          markerInstance.setLngLat([longitude.value, latitude.value])
        }
      }
    }
  } catch { /* ignore */ }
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
    const res = await fetch('/api/v1/upload/image', {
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
      avatarUrl: avatarUrl.value || undefined,
      coverImageUrl: coverImageUrl.value || undefined,
    }
    await serviceApiService.registerService(payload, authStore.accessToken!)
    await authStore.refreshProfile()
    successMessage.value = 'Đăng ký thành công! Dịch vụ đang chờ Ban Quản trị xét duyệt.'
    setTimeout(() => router.push('/profile'), 2200)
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
  } catch { /* ignore */ } finally {
    isLoadingCategories.value = false
  }
})

onBeforeUnmount(() => {
  if (mapInstance) { mapInstance.remove(); mapInstance = null }
  if (debounceTimer) clearTimeout(debounceTimer)
})

// Bước labels
const stepLabels = ['Thông tin', 'Danh mục', 'Địa chỉ', 'Thương hiệu']
</script>

<template>
  <div class="min-h-screen bg-[var(--bg-app)] text-[var(--text-main)] font-sans">
    <!-- Header -->
    <header class="sticky top-0 z-30 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
      <div class="max-w-2xl mx-auto h-14 flex items-center gap-3 px-4">
        <button
          @click="currentStep > 1 ? goBack() : router.push('/profile')"
          class="p-2 rounded-lg hover:bg-[var(--bg-surface-subtle)] transition-colors"
        >
          <ArrowLeft class="w-5 h-5" />
        </button>
        <div class="flex-1">
          <h1 class="text-base font-semibold leading-tight">Đăng ký dịch vụ</h1>
          <p class="text-xs text-[var(--text-muted)]">Bước {{ currentStep }}/{{ TOTAL_STEPS }}: {{ stepLabels[currentStep - 1] }}</p>
        </div>
        <!-- Progress dots -->
        <div class="flex items-center gap-1.5">
          <div
            v-for="i in TOTAL_STEPS"
            :key="i"
            class="h-1.5 rounded-full transition-all duration-300"
            :class="i <= currentStep ? 'bg-[var(--color-primary)] w-6' : 'bg-[var(--border-subtle)] w-1.5'"
          />
        </div>
      </div>
    </header>

    <!-- Main content -->
    <main class="max-w-2xl mx-auto px-4 py-6">
      <!-- Thông báo lỗi / thành công -->
      <div v-if="errorMessage" class="mb-4 flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-sm">
        <AlertCircle class="w-4 h-4 mt-0.5 shrink-0" />
        <span>{{ errorMessage }}</span>
        <button @click="errorMessage = null" class="ml-auto">
          <X class="w-4 h-4" />
        </button>
      </div>

      <div v-if="successMessage" class="mb-4 flex items-start gap-2.5 p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-sm">
        <CheckCircle2 class="w-4 h-4 mt-0.5 shrink-0" />
        <span>{{ successMessage }}</span>
      </div>

      <!-- ══════════════════════════════════════════════════════════ -->
      <!-- BƯỚC 1: THÔNG TIN CƠ BẢN -->
      <!-- ══════════════════════════════════════════════════════════ -->
      <div v-if="currentStep === 1" class="space-y-5">
        <div>
          <h2 class="text-lg font-semibold mb-1">Thông tin cơ bản</h2>
          <p class="text-sm text-[var(--text-muted)]">Nhập tên và mô tả ngắn về cơ sở dịch vụ của bạn.</p>
        </div>

        <div class="space-y-4">
          <!-- Tên cơ sở -->
          <div>
            <label class="block text-sm font-medium mb-1.5">
              Tên cơ sở <span class="text-red-500">*</span>
            </label>
            <div class="relative">
              <Store class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
              <input
                v-model="name"
                type="text"
                placeholder="VD: Cà Phê Sáng Tạo, Tiệm Bánh Ngọt..."
                maxlength="120"
                class="w-full pl-9 pr-4 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm placeholder:text-[var(--text-disabled)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)] transition"
              />
            </div>
            <p class="mt-1 text-xs text-[var(--text-muted)]">{{ name.length }}/120 ký tự</p>
          </div>

          <!-- Mô tả -->
          <div>
            <label class="block text-sm font-medium mb-1.5">Mô tả hoạt động</label>
            <div class="relative">
              <FileText class="absolute left-3 top-3 w-4 h-4 text-[var(--text-muted)]" />
              <textarea
                v-model="description"
                rows="3"
                placeholder="Mô tả ngắn về dịch vụ, đặc điểm nổi bật..."
                maxlength="500"
                class="w-full pl-9 pr-4 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm placeholder:text-[var(--text-disabled)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)] transition resize-none"
              />
            </div>
          </div>

          <!-- Số điện thoại -->
          <div>
            <label class="block text-sm font-medium mb-1.5">Số điện thoại liên hệ</label>
            <div class="relative">
              <Phone class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
              <input
                v-model="phone"
                type="tel"
                placeholder="VD: 0901 234 567"
                maxlength="15"
                class="w-full pl-9 pr-4 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm placeholder:text-[var(--text-disabled)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)] transition"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- ══════════════════════════════════════════════════════════ -->
      <!-- BƯỚC 2: CHỌN DANH MỤC -->
      <!-- ══════════════════════════════════════════════════════════ -->
      <div v-else-if="currentStep === 2" class="space-y-5">
        <div>
          <h2 class="text-lg font-semibold mb-1">Chọn danh mục</h2>
          <p class="text-sm text-[var(--text-muted)]">Chọn danh mục phù hợp nhất với dịch vụ của bạn.</p>
        </div>

        <div v-if="isLoadingCategories" class="flex items-center justify-center py-10">
          <Loader2 class="w-6 h-6 animate-spin text-[var(--color-primary)]" />
        </div>

        <div v-else class="grid grid-cols-2 gap-3">
          <button
            v-for="cat in categories"
            :key="cat.id"
            @click="selectedCategoryId = cat.id"
            class="relative p-4 rounded-xl border text-left transition-all duration-150"
            :class="selectedCategoryId === cat.id
              ? 'border-[var(--color-primary)] bg-[var(--color-primary-subtle)] ring-1 ring-[var(--color-primary)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-hover)]'"
          >
            <!-- Ảnh demo mẫu của danh mục -->
            <div class="w-full aspect-video rounded-lg mb-3 overflow-hidden bg-[var(--bg-surface-subtle)]">
              <img
                :src="CATEGORY_PRESETS[cat.slug || 'dich-vu-khac']?.cover || CATEGORY_PRESETS['dich-vu-khac'].cover"
                :alt="cat.name"
                class="w-full h-full object-cover"
                loading="lazy"
              />
            </div>
            <!-- Avatar mẫu nhỏ góc dưới ảnh bìa -->
            <div class="flex items-start gap-2.5">
              <div class="w-9 h-9 rounded-lg overflow-hidden shrink-0 border-2 border-[var(--bg-surface)]">
                <img
                  :src="CATEGORY_PRESETS[cat.slug || 'dich-vu-khac']?.avatar || CATEGORY_PRESETS['dich-vu-khac'].avatar"
                  :alt="cat.name"
                  class="w-full h-full object-cover"
                  loading="lazy"
                />
              </div>
              <div class="flex-1 min-w-0">
                <div class="font-medium text-sm leading-tight truncate">{{ cat.name }}</div>
                <div class="flex items-center gap-1 mt-0.5 text-xs text-[var(--text-muted)]">
                  <Users class="w-3 h-3" />
                  <span>{{ Math.floor(Math.random() * 200 + 50) }} cơ sở</span>
                </div>
              </div>
            </div>
            <!-- Checkmark nếu được chọn -->
            <div
              v-if="selectedCategoryId === cat.id"
              class="absolute top-2.5 right-2.5 w-5 h-5 rounded-full bg-[var(--color-primary)] flex items-center justify-center"
            >
              <Check class="w-3 h-3 text-white" />
            </div>
          </button>
        </div>
      </div>

      <!-- ══════════════════════════════════════════════════════════ -->
      <!-- BƯỚC 3: ĐỊA CHỈ -->
      <!-- ══════════════════════════════════════════════════════════ -->
      <div v-else-if="currentStep === 3" class="space-y-4">
        <div>
          <h2 class="text-lg font-semibold mb-1">Địa chỉ cơ sở</h2>
          <p class="text-sm text-[var(--text-muted)]">Xác định vị trí cơ sở trên bản đồ.</p>
        </div>

        <!-- Tabs: Cố định / Di động -->
        <div class="flex gap-1 p-1 bg-[var(--bg-surface-subtle)] rounded-lg">
          <button
            @click="addressTab = 'fixed'"
            class="flex-1 py-2 px-3 rounded-md text-sm font-medium transition-all"
            :class="addressTab === 'fixed'
              ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-sm'
              : 'text-[var(--text-muted)]'"
          >
            Địa điểm cố định
          </button>
          <button
            disabled
            class="flex-1 py-2 px-3 rounded-md text-sm font-medium text-[var(--text-disabled)] cursor-not-allowed"
            title="Sắp ra mắt"
          >
            Di động (sắp ra mắt)
          </button>
        </div>

        <!-- Tab cố định -->
        <div v-if="addressTab === 'fixed'" class="space-y-3">
          <!-- Input địa chỉ với autocomplete -->
          <div class="relative">
            <label class="block text-sm font-medium mb-1.5">
              Địa chỉ <span class="text-red-500">*</span>
            </label>
            <div class="relative flex items-center">
              <Search class="absolute left-3 w-4 h-4 text-[var(--text-muted)] pointer-events-none z-10" />
              <input
                v-model="address"
                @input="onAddressInput"
                @focus="showDropdown = addressSuggestions.length > 0"
                @blur="hideDropdown"
                type="text"
                placeholder="Nhập địa chỉ hoặc tìm kiếm..."
                class="w-full pl-9 pr-20 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm placeholder:text-[var(--text-disabled)] focus:outline-none focus:border-[var(--color-primary)] focus:ring-1 focus:ring-[var(--color-primary)] transition"
              />
              <!-- Loading / Sync indicator -->
              <div class="absolute right-10 flex items-center">
                <Loader2 v-if="isSearching || isSyncingMap" class="w-4 h-4 animate-spin text-[var(--text-muted)]" />
              </div>
              <!-- Nút xác định vị trí hiện tại -->
              <button
                @click="locateMe"
                :disabled="isLocating"
                class="absolute right-2 p-1.5 rounded-md hover:bg-[var(--bg-surface-subtle)] transition-colors"
                title="Dùng vị trí hiện tại"
              >
                <Navigation v-if="!isLocating" class="w-4 h-4 text-[var(--color-primary)]" />
                <Loader2 v-else class="w-4 h-4 animate-spin text-[var(--color-primary)]" />
              </button>
            </div>

            <!-- Dropdown gợi ý -->
            <div
              v-if="showDropdown && addressSuggestions.length"
              class="absolute top-full left-0 right-0 mt-1 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg shadow-lg z-20 overflow-hidden"
            >
              <button
                v-for="place in addressSuggestions.slice(0, 5)"
                :key="place.place_id"
                @mousedown.prevent="selectSuggestion(place)"
                class="w-full flex items-start gap-2.5 px-3.5 py-2.5 text-sm hover:bg-[var(--bg-surface-subtle)] transition-colors text-left"
              >
                <MapPin class="w-3.5 h-3.5 mt-0.5 shrink-0 text-[var(--color-primary)]" />
                <span class="truncate">{{ place.description }}</span>
              </button>
            </div>
          </div>

          <!-- Bản đồ -->
          <div class="relative rounded-xl overflow-hidden border border-[var(--border-subtle)]" style="height: 320px;">
            <div ref="mapContainer" class="w-full h-full" />
            <!-- Map loading overlay -->
            <div v-if="!isMapLoaded && !mapError" class="absolute inset-0 flex items-center justify-center bg-[var(--bg-surface-subtle)]">
              <div class="text-center">
                <Loader2 class="w-8 h-8 animate-spin text-[var(--color-primary)] mx-auto mb-2" />
                <p class="text-sm text-[var(--text-muted)]">Đang tải bản đồ...</p>
              </div>
            </div>
            <!-- Map error -->
            <div v-if="mapError" class="absolute inset-0 flex items-center justify-center bg-[var(--bg-surface-subtle)]">
              <div class="text-center p-4">
                <AlertCircle class="w-8 h-8 text-[var(--text-muted)] mx-auto mb-2" />
                <p class="text-sm text-[var(--text-muted)] mb-3">{{ mapError }}</p>
                <button
                  @click="mapError = null; initMapWhenReady()"
                  class="text-sm text-[var(--color-primary)] hover:underline"
                >
                  Thử tải lại
                </button>
              </div>
            </div>
          </div>

          <!-- Hint -->
          <p class="text-xs text-[var(--text-muted)]">
            Nhấp vào bản đồ hoặc kéo ghim để điều chỉnh vị trí chính xác.
            Toạ độ: {{ latitude.toFixed(5) }}, {{ longitude.toFixed(5) }}
          </p>
        </div>
      </div>

      <!-- ══════════════════════════════════════════════════════════ -->
      <!-- BƯỚC 4: THƯƠNG HIỆU -->
      <!-- ══════════════════════════════════════════════════════════ -->
      <div v-else-if="currentStep === 4" class="space-y-5">
        <div>
          <h2 class="text-lg font-semibold mb-1">Hình ảnh thương hiệu</h2>
          <p class="text-sm text-[var(--text-muted)]">Tải lên ảnh đại diện và ảnh bìa cho cơ sở. Tối đa 5MB mỗi ảnh.</p>
        </div>

        <div class="space-y-5">
          <!-- Ảnh bìa (cover) -->
          <div>
            <label class="block text-sm font-medium mb-2">Ảnh bìa</label>
            <div
              class="relative w-full aspect-video rounded-xl border-2 border-dashed overflow-hidden transition-colors"
              :class="coverPreview ? 'border-[var(--border-subtle)]' : 'border-[var(--border-subtle)] hover:border-[var(--color-primary)]'"
            >
              <img v-if="coverPreview" :src="coverPreview" alt="Ảnh bìa" class="w-full h-full object-cover" />
              <div v-else class="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[var(--text-muted)]">
                <ImageIcon class="w-8 h-8" />
                <p class="text-sm">Nhấn để chọn ảnh bìa</p>
                <p class="text-xs text-[var(--text-disabled)]">JPEG, PNG, WebP · Tối đa 5MB</p>
              </div>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                @change="onCoverFileChange"
                class="absolute inset-0 opacity-0 cursor-pointer"
              />
              <!-- Loader -->
              <div v-if="isUploadingCover" class="absolute inset-0 flex items-center justify-center bg-black/40">
                <Loader2 class="w-8 h-8 animate-spin text-white" />
              </div>
              <!-- Remove button -->
              <button
                v-if="coverPreview"
                @click.stop="clearCover"
                class="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/50 flex items-center justify-center hover:bg-black/70 transition-colors"
              >
                <X class="w-4 h-4 text-white" />
              </button>
            </div>
            <p v-if="coverImageUrl && !coverFile" class="mt-1 text-xs text-[var(--text-muted)]">Đang dùng ảnh mẫu của danh mục đã chọn.</p>
          </div>

          <!-- Ảnh đại diện (avatar) -->
          <div>
            <label class="block text-sm font-medium mb-2">Ảnh đại diện (logo)</label>
            <div class="flex items-center gap-4">
              <div
                class="relative w-20 h-20 rounded-xl border-2 border-dashed overflow-hidden shrink-0 transition-colors"
                :class="avatarPreview ? 'border-[var(--border-subtle)]' : 'border-[var(--border-subtle)] hover:border-[var(--color-primary)]'"
              >
                <img v-if="avatarPreview" :src="avatarPreview" alt="Avatar" class="w-full h-full object-cover" />
                <div v-else class="absolute inset-0 flex items-center justify-center">
                  <ImageIcon class="w-6 h-6 text-[var(--text-muted)]" />
                </div>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  @change="onAvatarFileChange"
                  class="absolute inset-0 opacity-0 cursor-pointer"
                />
                <div v-if="isUploadingAvatar" class="absolute inset-0 flex items-center justify-center bg-black/40">
                  <Loader2 class="w-5 h-5 animate-spin text-white" />
                </div>
                <button
                  v-if="avatarPreview"
                  @click.stop="clearAvatar"
                  class="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/50 flex items-center justify-center"
                >
                  <X class="w-3 h-3 text-white" />
                </button>
              </div>
              <div class="text-sm text-[var(--text-muted)]">
                <p class="font-medium text-[var(--text-main)]">Logo hoặc ảnh đại diện</p>
                <p>Kích thước khuyến nghị: 300×300px</p>
                <p>Định dạng: JPEG, PNG, WebP</p>
              </div>
            </div>
          </div>

          <!-- Preview thẻ dịch vụ -->
          <div class="border border-[var(--border-subtle)] rounded-xl overflow-hidden">
            <div class="px-3.5 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]">
              <p class="text-xs font-medium text-[var(--text-muted)] uppercase tracking-wide">Xem trước thẻ dịch vụ</p>
            </div>
            <div class="bg-[var(--bg-surface)] p-4">
              <div class="relative rounded-lg overflow-hidden h-28 bg-[var(--bg-surface-subtle)] mb-3">
                <img v-if="coverPreview" :src="coverPreview" alt="" class="w-full h-full object-cover" />
              </div>
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-lg overflow-hidden bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] shrink-0">
                  <img v-if="avatarPreview" :src="avatarPreview" alt="" class="w-full h-full object-cover" />
                  <Store v-else class="w-5 h-5 m-auto mt-2.5 text-[var(--text-muted)]" />
                </div>
                <div>
                  <p class="font-semibold text-sm">{{ name || 'Tên cơ sở...' }}</p>
                  <p class="text-xs text-[var(--text-muted)]">{{ selectedCategory?.name || 'Chưa chọn danh mục' }}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>

    <!-- Footer actions -->
    <div class="sticky bottom-0 bg-[var(--bg-surface)] border-t border-[var(--border-subtle)]">
      <div class="max-w-2xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
        <!-- Back -->
        <button
          v-if="currentStep > 1"
          @click="goBack"
          class="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[var(--border-subtle)] text-sm font-medium hover:bg-[var(--bg-surface-subtle)] transition-colors"
        >
          <ArrowLeft class="w-4 h-4" />
          Quay lại
        </button>
        <div v-else />

        <!-- Next / Submit -->
        <button
          v-if="currentStep < TOTAL_STEPS"
          @click="goNext"
          :disabled="!canGoNext"
          class="flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[var(--color-primary)] text-white text-sm font-medium hover:bg-[var(--color-primary-hover)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Tiếp theo
          <ArrowRight class="w-4 h-4" />
        </button>

        <button
          v-else
          @click="handleSubmit"
          :disabled="isSubmitting || isUploadingAvatar || isUploadingCover"
          class="flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[var(--color-primary)] text-white text-sm font-medium hover:bg-[var(--color-primary-hover)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Loader2 v-if="isSubmitting" class="w-4 h-4 animate-spin" />
          <CheckCircle2 v-else class="w-4 h-4" />
          {{ isSubmitting ? 'Đang gửi...' : 'Đăng ký dịch vụ' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import {
  MapPin,
  ArrowUpRight,
  RefreshCw,
  Search,
  ChevronRight,
  ChevronDown,
  ChevronLeft,
  Compass,
  Store,
  Navigation,
  Clock3,
  Ticket,
  Phone,
  Globe,
  X,
  LocateFixed,
  FolderOpen,
  SlidersHorizontal,
} from 'lucide-vue-next'
import { api, API_BASE_URL } from '../services/api'
import {
  serviceApiService,
  type NearbyServiceItem,
  type ServiceCategory,
} from '../services/service.service'
import { accountLocation } from '../services/account-location.service'
import { getActivePinia } from 'pinia'
import { useAuthStore } from '../store/auth'
import { useLiveAddress } from '../utils/live-address'
import { resolveDevelopmentLocation } from '../utils/development-location'
import { distanceM, type MarkerPoint } from '../utils/map-markers'
import { serviceStatus } from '../utils/service-status'
import { getCategoryConfig } from '../constants/categories'
import type { TourismPlaceFeature } from '../ui/components/TourismPlaceDetail.vue'

type CatalogScope = 'tourism' | 'services'

interface TourismCategoryItem {
  id: string
  code: string
  name: string
  is_active: boolean
}

type CatalogEntry =
  | {
      kind: 'tourism'
      id: string
      name: string
      distanceMeters: number | null
      place: TourismPlaceFeature
    }
  | {
      kind: 'service'
      id: string
      name: string
      distanceMeters: number | null
      service: NearbyServiceItem
    }

const DEFAULT_FALLBACK_COORDS: MarkerPoint = [105.7706, 10.0299]
const DISTANCE_OPTIONS = [
  { value: '', label: 'Tất cả khoảng cách' },
  { value: '2', label: 'Trong 2 km' },
  { value: '5', label: 'Trong 5 km' },
  { value: '10', label: 'Trong 10 km' },
  { value: '25', label: 'Trong 25 km' },
  { value: '50', label: 'Trong 50 km' },
  { value: '100', label: 'Trong 100 km' },
]

const auth = getActivePinia() ? useAuthStore() : null

// Vị trí người dùng & dòng địa chỉ hiện tại
const userPoint = ref<MarkerPoint | null>(null)
const locationSourceNote = ref('')
const isLocating = ref(false)

const liveAddress = useLiveAddress(() => ({
  id: auth?.user?.id || 'guest-catalog',
  point: userPoint.value,
  enabled: Boolean(userPoint.value),
}))

const currentAddressLine = computed(() => {
  if (liveAddress.address.value) return liveAddress.address.value
  if (liveAddress.loading.value || isLocating.value) return 'Đang xác định vị trí hiện tại…'
  if (liveAddress.message.value) return liveAddress.message.value
  if (userPoint.value) {
    return `${userPoint.value[1].toFixed(5)}, ${userPoint.value[0].toFixed(5)}`
  }
  return 'Chưa xác định vị trí hiện tại'
})

// Cây danh mục bên trái (dừng ở danh mục, không đi vào loại hình; mặc định là Du lịch)
const scope = ref<CatalogScope>('tourism')
const selectedTourismCategoryId = ref('')
const selectedServiceCategorySlug = ref('')
const tourismTreeOpen = ref(true)
const servicesTreeOpen = ref(true)
const mobileTreeOpen = ref(false)

const tourismCategories = ref<TourismCategoryItem[]>([])
const serviceCategories = ref<ServiceCategory[]>([])
const categoryError = ref(false)

// Bộ lọc & phân trang
const keyword = ref('')
const maxDistanceKm = ref('')
const page = ref(1)
const pageSize = 12

// Dữ liệu
const tourismPlaces = ref<TourismPlaceFeature[]>([])
const services = ref<NearbyServiceItem[]>([])
const loading = ref(false)
const error = ref('')
const failedImages = ref(new Set<string>())
let loadGeneration = 0

// Modal chi tiết
const activeDetail = ref<CatalogEntry | null>(null)
const modalPhotoIndex = ref(0)

function safeUrl(value?: string | null): string | null {
  if (!value) return null
  try {
    const parsed = new URL(value, API_BASE_URL)
    return ['http:', 'https:'].includes(parsed.protocol) &&
      !parsed.username &&
      !parsed.password
      ? parsed.href
      : null
  } catch {
    return null
  }
}

function primaryTourismMedia(place: TourismPlaceFeature) {
  const media = place.properties.media ?? []
  return media.find((item) => item.is_cover) ?? media[0]
}

function sortedTourismPhotos(place: TourismPlaceFeature) {
  return (place.properties.media ?? [])
    .filter((m) => Boolean(safeUrl(m.url)))
    .sort(
      (a, b) =>
        Number(Boolean(b.is_cover)) - Number(Boolean(a.is_cover)) ||
        (a.sort_order ?? 0) - (b.sort_order ?? 0),
    )
}

function tourismImageUrl(place: TourismPlaceFeature): string | null {
  const key = `tourism:${place.id}`
  if (failedImages.value.has(key)) return null
  return safeUrl(primaryTourismMedia(place)?.url)
}

function serviceCoverUrl(service: NearbyServiceItem): string | null {
  const key = `service-cover:${service.id}`
  if (failedImages.value.has(key)) return null
  return safeUrl(service.coverImageUrl || (service as any).backgroundUrl)
}

function serviceAvatarUrl(service: NearbyServiceItem): string | null {
  const key = `service-avatar:${service.id}`
  if (failedImages.value.has(key)) return null
  return safeUrl(service.avatarUrl)
}

function markImageFailed(key: string) {
  const next = new Set(failedImages.value)
  next.add(key)
  failedImages.value = next
}

function computeDistanceMeters(
  apiMeters: number | null | undefined,
  lng?: number | null,
  lat?: number | null,
): number | null {
  if (typeof apiMeters === 'number' && Number.isFinite(apiMeters)) {
    return apiMeters
  }
  if (
    userPoint.value &&
    typeof lng === 'number' &&
    typeof lat === 'number' &&
    Number.isFinite(lng) &&
    Number.isFinite(lat)
  ) {
    return distanceM(userPoint.value, [lng, lat])
  }
  return null
}

function formatDistance(meters: number | null): string {
  if (meters === null || !Number.isFinite(meters)) return ''
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${(meters / 1000).toFixed(1)} km`
}

function formatAdmission(admission: TourismPlaceFeature['properties']['admission']): string {
  if (!admission || admission.kind === 'UNKNOWN') return 'Chưa có thông tin vé'
  if (admission.kind === 'FREE') return 'Miễn phí'
  const fmt = (n: number) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(n)
  const currency = admission.currency || 'VNĐ'
  if (
    typeof admission.minimum_amount === 'number' &&
    typeof admission.maximum_amount === 'number' &&
    admission.minimum_amount !== admission.maximum_amount
  ) {
    return `${fmt(admission.minimum_amount)}–${fmt(admission.maximum_amount)} ${currency}`
  }
  if (typeof admission.minimum_amount === 'number') {
    return `${fmt(admission.minimum_amount)} ${currency}`
  }
  if (typeof admission.maximum_amount === 'number') {
    return `${fmt(admission.maximum_amount)} ${currency}`
  }
  return 'Có thu phí'
}

function formatOpeningSummary(hours: TourismPlaceFeature['properties']['opening_hours']): string {
  if (!hours || !hours.length) return ''
  const first = hours[0]
  if (!first) return ''
  if (first.is_closed) return 'Đang đóng cửa'
  if (first.opens_at && first.closes_at) {
    return `${first.opens_at} – ${first.closes_at}`
  }
  return first.note || ''
}

function tourismStatusLabel(status?: string): { label: string; isOpen: boolean } {
  if (status === 'OPEN') return { label: 'Đang mở cửa', isOpen: true }
  if (status === 'TEMPORARILY_CLOSED') return { label: 'Tạm đóng cửa', isOpen: false }
  if (status === 'CLOSED') return { label: 'Đã đóng cửa', isOpen: false }
  return { label: 'Chưa rõ giờ mở', isOpen: false }
}

function serviceAvailabilityBadge(svc: NearbyServiceItem): { label: string; isOpen: boolean } {
  if (svc.online === false) {
    return { label: 'Ngoại tuyến', isOpen: false }
  }
  const st = serviceStatus(svc)
  return { label: st.label, isOpen: st.accepting }
}

function serviceFeatureTags(svc: NearbyServiceItem): string[] {
  const tags: string[] = []
  if (svc.locationType === 'mobile' || svc.isLiveLocation) {
    tags.push('Phục vụ di động')
  } else {
    tags.push('Địa điểm cố định')
  }
  const details = svc.connectionDetails || {}
  if (details.booking || details.ride_booking) tags.push('Đặt dịch vụ')
  if (details.order_food || details.preorder) tags.push('Đặt trước')
  if (details.delivery || details.shipping) tags.push('Giao / lấy hộ')
  return tags.slice(0, 3)
}

async function resolveUserPosition(forceGps = false) {
  isLocating.value = true
  try {
    if (!forceGps && auth?.isAuthenticated) {
      try {
        const saved = await accountLocation.read()
        if (saved && Number.isFinite(saved.lng) && Number.isFinite(saved.lat)) {
          userPoint.value = [saved.lng, saved.lat]
          locationSourceNote.value = saved.source === 'simulation' ? 'Vị trí mô phỏng' : 'Vị trí tài khoản'
          return
        }
      } catch {
        // Fallback xuống GPS / mặc định
      }
    }

    if (!forceGps) {
      try {
        const dev = await resolveDevelopmentLocation(auth?.user ?? null, (id) =>
          serviceApiService.getServiceById(id),
        )
        if (dev && Number.isFinite(dev.lng) && Number.isFinite(dev.lat)) {
          userPoint.value = [dev.lng, dev.lat]
          locationSourceNote.value = dev.label
          return
        }
      } catch {
        // Fallback xuống GPS / mặc định
      }
    }

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      const geoPoint = await new Promise<MarkerPoint | null>((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => resolve([pos.coords.longitude, pos.coords.latitude]),
          () => resolve(null),
          { enableHighAccuracy: true, timeout: 6000, maximumAge: 60000 },
        )
      })
      if (geoPoint) {
        userPoint.value = geoPoint
        locationSourceNote.value = 'Định vị GPS'
        return
      }
    }

    if (!userPoint.value) {
      userPoint.value = [...DEFAULT_FALLBACK_COORDS]
      locationSourceNote.value = 'Vị trí mặc định'
    }
  } finally {
    isLocating.value = false
  }
}

async function loadCategories() {
  try {
    const [tCats, sCats] = await Promise.all([
      api.get<TourismCategoryItem[]>('/tourism/categories'),
      serviceApiService.getCategories(),
    ])
    tourismCategories.value = (tCats || []).filter((c) => c.is_active)
    serviceCategories.value = (sCats || []).filter((c: any) => c.isActive !== false)
    categoryError.value = false
  } catch {
    categoryError.value = true
  }
}

async function loadCatalog() {
  const gen = ++loadGeneration
  loading.value = true
  error.value = ''
  const trimmedQ = keyword.value.trim() || undefined
  const radiusNum = maxDistanceKm.value ? Number(maxDistanceKm.value) : undefined
  const coords = userPoint.value

  try {
    const shouldLoadTourism = scope.value === 'tourism'
    const shouldLoadServices = scope.value === 'services'

    const [tourismRes, serviceRes] = await Promise.all([
      shouldLoadTourism
        ? api.get<{ features: TourismPlaceFeature[]; total: number }>('/tourism/places', {
            params: {
              q: trimmedQ,
              category_id: selectedTourismCategoryId.value || undefined,
              lat: coords ? coords[1] : undefined,
              lng: coords ? coords[0] : undefined,
              radius_km: coords && radiusNum ? radiusNum : undefined,
              limit: 100,
              page: 1,
            },
          })
        : Promise.resolve({ features: [], total: 0 }),
      shouldLoadServices
        ? serviceApiService.searchServices({
            q: trimmedQ,
            category: selectedServiceCategorySlug.value || undefined,
            lat: coords ? coords[1] : undefined,
            lng: coords ? coords[0] : undefined,
            radius: coords && radiusNum ? radiusNum : undefined,
            includeOffline: true,
            limit: 50,
            page: 1,
            sortBy: coords ? 'distance' : 'name',
          })
        : Promise.resolve({ items: [], total: 0, page: 1, limit: 50, totalPages: 1 }),
    ])

    if (gen !== loadGeneration) return
    tourismPlaces.value = tourismRes.features || []
    services.value = (serviceRes.items || []).filter((s) => s.isActive !== false)
  } catch {
    if (gen === loadGeneration) {
      error.value = 'Chưa tải được dữ liệu danh mục. Vui lòng thử lại.'
      tourismPlaces.value = []
      services.value = []
    }
  } finally {
    if (gen === loadGeneration) loading.value = false
  }
}

const combinedEntries = computed<CatalogEntry[]>(() => {
  const list: CatalogEntry[] = []
  const maxMeters = maxDistanceKm.value ? Number(maxDistanceKm.value) * 1000 : null

  for (const place of tourismPlaces.value) {
    const apiDist = (place.properties as any).distance_meters
    const dist = computeDistanceMeters(
      apiDist,
      place.geometry?.coordinates?.[0],
      place.geometry?.coordinates?.[1],
    )
    if (maxMeters !== null && dist !== null && dist > maxMeters) continue
    list.push({
      kind: 'tourism',
      id: `tourism:${place.id}`,
      name: place.properties.name,
      distanceMeters: dist,
      place,
    })
  }

  for (const svc of services.value) {
    const dist = computeDistanceMeters(svc.distanceMeters, svc.longitude, svc.latitude)
    if (maxMeters !== null && dist !== null && dist > maxMeters) continue
    list.push({
      kind: 'service',
      id: `service:${svc.id}`,
      name: svc.name,
      distanceMeters: dist,
      service: svc,
    })
  }

  list.sort((a, b) => {
    if (a.distanceMeters !== null && b.distanceMeters !== null) {
      return a.distanceMeters - b.distanceMeters
    }
    if (a.distanceMeters !== null) return -1
    if (b.distanceMeters !== null) return 1
    return a.name.localeCompare(b.name, 'vi')
  })

  return list
})

const totalCount = computed(() => combinedEntries.value.length)
const pagedEntries = computed(() => {
  const start = (page.value - 1) * pageSize
  return combinedEntries.value.slice(start, start + pageSize)
})

const activeHeadingTitle = computed(() => {
  if (scope.value === 'tourism') {
    const cat = tourismCategories.value.find((c) => c.id === selectedTourismCategoryId.value)
    return cat ? `Du lịch · ${cat.name}` : 'Địa điểm du lịch'
  }
  const cat = serviceCategories.value.find((c) => c.slug === selectedServiceCategorySlug.value)
  return cat ? `Dịch vụ · ${cat.name}` : 'Dịch vụ địa phương'
})

function selectTourismScope(categoryId = '') {
  scope.value = 'tourism'
  selectedTourismCategoryId.value = categoryId
  selectedServiceCategorySlug.value = ''
  page.value = 1
  mobileTreeOpen.value = false
  void loadCatalog()
}

function selectServiceScope(categorySlug = '') {
  scope.value = 'services'
  selectedServiceCategorySlug.value = categorySlug
  selectedTourismCategoryId.value = ''
  page.value = 1
  mobileTreeOpen.value = false
  void loadCatalog()
}

function handleSearchSubmit() {
  page.value = 1
  void loadCatalog()
}

function changePage(delta: number) {
  page.value += delta
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function openDetail(entry: CatalogEntry) {
  activeDetail.value = entry
  modalPhotoIndex.value = 0
}

function closeDetail() {
  activeDetail.value = null
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && activeDetail.value) {
    closeDetail()
  }
}

watch(
  () => [userPoint.value?.[0], userPoint.value?.[1]],
  ([lng, lat], [prevLng, prevLat]) => {
    if (lng !== prevLng || lat !== prevLat) {
      void loadCatalog()
    }
  },
)

onMounted(async () => {
  window.addEventListener?.('keydown', handleKeydown)
  void loadCategories()
  await resolveUserPosition(false)
  await loadCatalog()
})

onUnmounted(() => {
  loadGeneration++
  window.removeEventListener?.('keydown', handleKeydown)
})
</script>

<template>
  <div class="catalog-page">
    <!-- TOP BAR -->
    <header class="catalog-nav">
      <RouterLink class="catalog-brand" to="/" aria-label="LOCA — về bản đồ">
        <MapPin :size="22" />
        <span>LOCA.</span>
      </RouterLink>

      <!-- 1 dòng địa chỉ vị trí hiện tại của người dùng -->
      <div class="catalog-location-bar" title="Vị trí hiện tại của bạn">
        <LocateFixed :size="15" class="location-icon" aria-hidden="true" />
        <span class="location-label">Vị trí của bạn:</span>
        <span class="location-address">{{ currentAddressLine }}</span>
        <button
          type="button"
          class="location-refresh"
          :disabled="isLocating"
          title="Cập nhật vị trí hiện tại"
          aria-label="Cập nhật vị trí hiện tại"
          @click="resolveUserPosition(true)"
        >
          <RefreshCw :size="13" :class="{ spin: isLocating }" />
        </button>
      </div>

      <nav class="catalog-nav-links" aria-label="Điều hướng chính">
        <RouterLink to="/">Bản đồ</RouterLink>
        <RouterLink to="/catalog" aria-current="page">Danh mục</RouterLink>
      </nav>
    </header>

    <!-- MAIN SHELL: CÂY DANH MỤC TRÁI + DANH SÁCH PHẢI -->
    <div class="catalog-shell">
      <!-- SIDEBAR CÂY THƯ MỤC DANH MỤC -->
      <aside class="catalog-sidebar" :class="{ 'is-open': mobileTreeOpen }" aria-label="Cây danh mục">
        <div class="sidebar-header">
          <div class="sidebar-title">
            <FolderOpen :size="16" aria-hidden="true" />
            <span>Danh mục</span>
          </div>
          <button
            type="button"
            class="sidebar-close-mobile"
            aria-label="Đóng menu danh mục"
            @click="mobileTreeOpen = false"
          >
            <X :size="18" />
          </button>
        </div>

        <nav class="tree-nav" role="tree" aria-label="Cây danh mục Du lịch và Dịch vụ">
          <!-- Nhánh 1: Du lịch (mặc định) -->
          <div class="tree-group" role="treeitem" :aria-expanded="tourismTreeOpen">
            <div class="tree-branch-row">
              <button
                type="button"
                class="tree-toggle"
                :aria-label="tourismTreeOpen ? 'Thu gọn Du lịch' : 'Mở rộng Du lịch'"
                @click="tourismTreeOpen = !tourismTreeOpen"
              >
                <ChevronDown v-if="tourismTreeOpen" :size="15" />
                <ChevronRight v-else :size="15" />
              </button>
              <button
                type="button"
                class="tree-node tree-parent"
                :class="{ active: scope === 'tourism' && !selectedTourismCategoryId }"
                @click="selectTourismScope('')"
              >
                <Compass :size="16" aria-hidden="true" />
                <span class="tree-label">Du lịch</span>
              </button>
            </div>
            <ul v-show="tourismTreeOpen" class="tree-children" role="group">
              <li v-for="cat in tourismCategories" :key="cat.id" role="none">
                <button
                  type="button"
                  role="treeitem"
                  class="tree-node tree-leaf"
                  :class="{
                    active: scope === 'tourism' && selectedTourismCategoryId === cat.id,
                  }"
                  @click="selectTourismScope(cat.id)"
                >
                  <span class="tree-bullet" aria-hidden="true" />
                  <span class="tree-label">{{ cat.name }}</span>
                </button>
              </li>
            </ul>
          </div>

          <!-- Nhánh 2: Dịch vụ (chỉ dừng ở danh mục, không đi vào loại hình) -->
          <div class="tree-group" role="treeitem" :aria-expanded="servicesTreeOpen">
            <div class="tree-branch-row">
              <button
                type="button"
                class="tree-toggle"
                :aria-label="servicesTreeOpen ? 'Thu gọn Dịch vụ' : 'Mở rộng Dịch vụ'"
                @click="servicesTreeOpen = !servicesTreeOpen"
              >
                <ChevronDown v-if="servicesTreeOpen" :size="15" />
                <ChevronRight v-else :size="15" />
              </button>
              <button
                type="button"
                class="tree-node tree-parent"
                :class="{ active: scope === 'services' && !selectedServiceCategorySlug }"
                @click="selectServiceScope('')"
              >
                <Store :size="16" aria-hidden="true" />
                <span class="tree-label">Dịch vụ</span>
              </button>
            </div>
            <ul v-show="servicesTreeOpen" class="tree-children" role="group">
              <li v-for="cat in serviceCategories" :key="cat.id" role="none">
                <button
                  type="button"
                  role="treeitem"
                  class="tree-node tree-leaf"
                  :class="{
                    active: scope === 'services' && selectedServiceCategorySlug === cat.slug,
                  }"
                  @click="selectServiceScope(cat.slug)"
                >
                  <span class="tree-bullet" aria-hidden="true" />
                  <span class="tree-label">{{ cat.name }}</span>
                </button>
              </li>
            </ul>
          </div>
        </nav>

        <p v-if="categoryError" class="sidebar-error" role="status">
          Chưa tải được danh mục.
          <button type="button" @click="loadCategories">Thử lại</button>
        </p>
      </aside>

      <!-- NỘI DUNG CHÍNH -->
      <main class="catalog-main">
        <header class="catalog-heading">
          <div>
            <h1>{{ activeHeadingTitle }}</h1>
            <p>
              Khám phá địa điểm du lịch và dịch vụ địa phương, xem thông tin chi tiết trước khi mở trên bản đồ.
            </p>
          </div>
          <div class="heading-right">
            <button
              type="button"
              class="mobile-tree-trigger"
              @click="mobileTreeOpen = !mobileTreeOpen"
            >
              <SlidersHorizontal :size="15" />
              <span>Danh mục</span>
            </button>
            <span v-if="!loading && !error" class="result-count">
              {{ totalCount }} kết quả
            </span>
          </div>
        </header>

        <!-- BỘ LỌC TÌM KIẾM + KHOẢNG CÁCH -->
        <form class="catalog-filters" @submit.prevent="handleSearchSubmit">
          <div class="filter-search">
            <label for="catalog-search">Tìm kiếm</label>
            <div class="search-input-wrap">
              <Search :size="16" class="search-icon" aria-hidden="true" />
              <input
                id="catalog-search"
                v-model="keyword"
                maxlength="200"
                type="search"
                placeholder="Tìm tên địa điểm, dịch vụ, khu vực..."
              />
            </div>
          </div>

          <div class="filter-distance">
            <label for="catalog-distance">Khoảng cách so với bạn</label>
            <select
              id="catalog-distance"
              v-model="maxDistanceKm"
              @change="handleSearchSubmit"
            >
              <option
                v-for="opt in DISTANCE_OPTIONS"
                :key="opt.value"
                :value="opt.value"
              >
                {{ opt.label }}
              </option>
            </select>
          </div>

          <button class="catalog-primary" type="submit">Lọc kết quả</button>
        </form>

        <!-- TRẠNG THÁI LOADING / LỖI / RỖNG -->
        <div v-if="loading" class="catalog-state" role="status">
          Đang tải danh mục…
        </div>
        <div v-else-if="error" class="catalog-state" role="alert">
          <p>{{ error }}</p>
          <button type="button" @click="loadCatalog">
            <RefreshCw :size="16" />
            Thử lại
          </button>
        </div>
        <div v-else-if="!pagedEntries.length" class="catalog-state">
          <h2>Chưa có đối tượng phù hợp</h2>
          <p>Thử từ khóa khác, mở rộng khoảng cách hoặc chọn tất cả danh mục.</p>
        </div>

        <!-- LƯỚI CARD: PHÂN BIỆT CARD DU LỊCH VÀ CARD DỊCH VỤ -->
        <ul v-else class="catalog-grid">
          <li v-for="entry in pagedEntries" :key="entry.id">
            <!-- CARD DU LỊCH -->
            <article
              v-if="entry.kind === 'tourism'"
              class="catalog-card card-tourism"
              role="button"
              tabindex="0"
              @click="openDetail(entry)"
              @keydown.enter.prevent="openDetail(entry)"
              @keydown.space.prevent="openDetail(entry)"
            >
              <div class="card-media">
                <img
                  v-if="tourismImageUrl(entry.place)"
                  :src="tourismImageUrl(entry.place)!"
                  :alt="entry.place.properties.name"
                  loading="lazy"
                  @error="markImageFailed(`tourism:${entry.place.id}`)"
                />
                <div v-else class="card-media-empty">
                  <Compass :size="30" aria-hidden="true" />
                </div>
                <span class="card-type-pill pill-tourism">Du lịch</span>
                <span v-if="entry.distanceMeters !== null" class="card-distance-pill">
                  <Navigation :size="11" aria-hidden="true" />
                  {{ formatDistance(entry.distanceMeters) }}
                </span>
              </div>

              <div class="card-body">
                <p v-if="tourismImageUrl(entry.place) && primaryTourismMedia(entry.place)?.credit" class="card-credit">
                  Ảnh: {{ primaryTourismMedia(entry.place)?.credit }}
                </p>
                <p class="card-categories">
                  {{
                    entry.place.properties.categories?.map((c) => c.name).join(' · ') ||
                    'Địa điểm du lịch'
                  }}
                </p>
                <h2>{{ entry.place.properties.name }}</h2>
                <p v-if="entry.place.properties.address" class="card-address">
                  <MapPin :size="13" aria-hidden="true" />
                  <span>{{ entry.place.properties.address }}</span>
                </p>
                <p v-if="entry.place.properties.summary" class="card-summary">
                  {{ entry.place.properties.summary }}
                </p>

                <div class="card-tourism-facts">
                  <span v-if="formatOpeningSummary(entry.place.properties.opening_hours)" class="fact-chip">
                    <Clock3 :size="12" aria-hidden="true" />
                    {{ formatOpeningSummary(entry.place.properties.opening_hours) }}
                  </span>
                  <span class="fact-chip">
                    <Ticket :size="12" aria-hidden="true" />
                    {{ formatAdmission(entry.place.properties.admission) }}
                  </span>
                </div>

                <div class="card-footer">
                  <span class="card-action-link">Xem chi tiết</span>
                  <ArrowUpRight :size="15" aria-hidden="true" />
                </div>
              </div>
            </article>

            <!-- CARD DỊCH VỤ -->
            <article
              v-else
              class="catalog-card card-service"
              role="button"
              tabindex="0"
              @click="openDetail(entry)"
              @keydown.enter.prevent="openDetail(entry)"
              @keydown.space.prevent="openDetail(entry)"
            >
              <div class="service-banner">
                <img
                  v-if="serviceCoverUrl(entry.service)"
                  :src="serviceCoverUrl(entry.service)!"
                  :alt="entry.service.name"
                  loading="lazy"
                  @error="markImageFailed(`service-cover:${entry.service.id}`)"
                />
                <div v-else class="service-banner-fallback" />
                <span class="card-type-pill pill-service">Dịch vụ</span>
                <span v-if="entry.distanceMeters !== null" class="card-distance-pill">
                  <Navigation :size="11" aria-hidden="true" />
                  {{ formatDistance(entry.distanceMeters) }}
                </span>
              </div>

              <div class="card-body service-body">
                <div class="service-identity-row">
                  <div class="service-avatar-wrap">
                    <img
                      v-if="serviceAvatarUrl(entry.service)"
                      :src="serviceAvatarUrl(entry.service)!"
                      :alt="entry.service.name"
                      loading="lazy"
                      @error="markImageFailed(`service-avatar:${entry.service.id}`)"
                    />
                    <Store v-else :size="22" aria-hidden="true" />
                  </div>
                  <div class="service-identity-meta">
                    <span class="service-category-line">
                      <component
                        :is="getCategoryConfig(entry.service.categorySlug).iconComponent"
                        :size="13"
                        aria-hidden="true"
                      />
                      {{ entry.service.categoryName || getCategoryConfig(entry.service.categorySlug).shortName }}
                    </span>
                    <span
                      class="service-status-badge"
                      :class="{ 'is-open': serviceAvailabilityBadge(entry.service).isOpen }"
                    >
                      <i aria-hidden="true" />
                      {{ serviceAvailabilityBadge(entry.service).label }}
                    </span>
                  </div>
                </div>

                <h2>{{ entry.service.name }}</h2>

                <p class="card-address">
                  <MapPin :size="13" aria-hidden="true" />
                  <span>
                    {{
                      entry.service.locationType === 'mobile' || entry.service.isLiveLocation
                        ? 'Hoạt động di động theo vị trí thực'
                        : entry.service.address
                    }}
                  </span>
                </p>

                <p v-if="entry.service.description" class="card-summary">
                  {{ entry.service.description }}
                </p>

                <div class="service-tags">
                  <span v-for="tag in serviceFeatureTags(entry.service)" :key="tag" class="fact-chip">
                    {{ tag }}
                  </span>
                  <span v-if="entry.service.phone" class="fact-chip">
                    <Phone :size="11" aria-hidden="true" />
                    {{ entry.service.phone }}
                  </span>
                </div>

                <div class="card-footer">
                  <span class="card-action-link">Xem chi tiết dịch vụ</span>
                  <ArrowUpRight :size="15" aria-hidden="true" />
                </div>
              </div>
            </article>
          </li>
        </ul>

        <!-- PHÂN TRANG -->
        <nav
          v-if="totalCount > pageSize && !loading && !error"
          class="catalog-pagination"
          aria-label="Phân trang danh mục"
        >
          <button type="button" :disabled="page === 1" @click="changePage(-1)">
            Trang trước
          </button>
          <span>
            {{ (page - 1) * pageSize + 1 }}–{{ Math.min(page * pageSize, totalCount) }} / {{ totalCount }}
          </span>
          <button
            type="button"
            :disabled="page * pageSize >= totalCount"
            @click="changePage(1)"
          >
            Trang sau
          </button>
        </nav>
      </main>
    </div>

    <!-- MODAL CHI TIẾT ĐỐI TƯỢNG -->
    <div
      v-if="activeDetail"
      class="detail-backdrop"
      role="dialog"
      aria-modal="true"
      :aria-label="activeDetail.name"
      @click.self="closeDetail"
    >
      <!-- MODAL DU LỊCH -->
      <article v-if="activeDetail.kind === 'tourism'" class="detail-modal">
        <header class="detail-modal-header">
          <div>
            <div class="detail-badges">
              <span class="card-type-pill pill-tourism static-pill">Du lịch</span>
              <span
                class="service-status-badge"
                :class="{ 'is-open': tourismStatusLabel(activeDetail.place.properties.operation_status).isOpen }"
              >
                <i aria-hidden="true" />
                {{ tourismStatusLabel(activeDetail.place.properties.operation_status).label }}
              </span>
              <span v-if="activeDetail.distanceMeters !== null" class="detail-distance">
                <Navigation :size="12" aria-hidden="true" />
                Cách bạn {{ formatDistance(activeDetail.distanceMeters) }}
              </span>
            </div>
            <h2>{{ activeDetail.place.properties.name }}</h2>
            <p class="detail-subtitle">
              {{ activeDetail.place.properties.categories?.map((c) => c.name).join(' · ') }}
            </p>
          </div>
          <button type="button" class="modal-close" aria-label="Đóng" @click="closeDetail">
            <X :size="20" />
          </button>
        </header>

        <div class="detail-modal-body">
          <div
            v-if="sortedTourismPhotos(activeDetail.place).length"
            class="modal-gallery"
          >
            <img
              :src="sortedTourismPhotos(activeDetail.place)[modalPhotoIndex]?.url"
              :alt="
                sortedTourismPhotos(activeDetail.place)[modalPhotoIndex]?.caption ||
                activeDetail.place.properties.name
              "
            />
            <div
              v-if="sortedTourismPhotos(activeDetail.place).length > 1"
              class="gallery-controls"
            >
              <button
                type="button"
                aria-label="Ảnh trước"
                @click="
                  modalPhotoIndex =
                    (modalPhotoIndex - 1 + sortedTourismPhotos(activeDetail.place).length) %
                    sortedTourismPhotos(activeDetail.place).length
                "
              >
                <ChevronLeft :size="18" />
              </button>
              <span>
                {{ modalPhotoIndex + 1 }} / {{ sortedTourismPhotos(activeDetail.place).length }}
              </span>
              <button
                type="button"
                aria-label="Ảnh tiếp theo"
                @click="
                  modalPhotoIndex =
                    (modalPhotoIndex + 1) % sortedTourismPhotos(activeDetail.place).length
                "
              >
                <ChevronRight :size="18" />
              </button>
            </div>
            <p
              v-if="sortedTourismPhotos(activeDetail.place)[modalPhotoIndex]?.credit"
              class="gallery-caption"
            >
              {{ sortedTourismPhotos(activeDetail.place)[modalPhotoIndex]?.caption }}
              <span>
                (Ảnh: {{ sortedTourismPhotos(activeDetail.place)[modalPhotoIndex]?.credit }})
              </span>
            </p>
          </div>

          <p v-if="activeDetail.place.properties.summary" class="detail-lead">
            {{ activeDetail.place.properties.summary }}
          </p>

          <dl class="detail-facts">
            <div v-if="activeDetail.place.properties.address">
              <dt><MapPin :size="14" /> Địa chỉ</dt>
              <dd>{{ activeDetail.place.properties.address }}</dd>
            </div>
            <div v-if="formatOpeningSummary(activeDetail.place.properties.opening_hours)">
              <dt><Clock3 :size="14" /> Giờ mở cửa</dt>
              <dd>
                {{ formatOpeningSummary(activeDetail.place.properties.opening_hours) }}
                <span
                  v-if="activeDetail.place.properties.opening_hours?.[0]?.note"
                  class="detail-note"
                >
                  — {{ activeDetail.place.properties.opening_hours[0].note }}
                </span>
              </dd>
            </div>
            <div>
              <dt><Ticket :size="14" /> Giá vé</dt>
              <dd>
                {{ formatAdmission(activeDetail.place.properties.admission) }}
                <span
                  v-if="activeDetail.place.properties.admission?.note"
                  class="detail-note"
                >
                  — {{ activeDetail.place.properties.admission.note }}
                </span>
              </dd>
            </div>
            <div v-if="activeDetail.place.properties.phone">
              <dt><Phone :size="14" /> Điện thoại</dt>
              <dd>{{ activeDetail.place.properties.phone }}</dd>
            </div>
            <div v-if="safeUrl(activeDetail.place.properties.website)">
              <dt><Globe :size="14" /> Website</dt>
              <dd>
                <a
                  :href="safeUrl(activeDetail.place.properties.website)!"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {{ activeDetail.place.properties.website }}
                </a>
              </dd>
            </div>
          </dl>

          <div v-if="activeDetail.place.properties.description" class="detail-section">
            <h3>Giới thiệu</h3>
            <p class="detail-prose">{{ activeDetail.place.properties.description }}</p>
          </div>

          <div v-if="activeDetail.place.properties.visit_notes" class="detail-section">
            <h3>Lưu ý tham quan</h3>
            <p class="detail-prose">{{ activeDetail.place.properties.visit_notes }}</p>
          </div>
        </div>

        <footer class="detail-modal-footer">
          <button type="button" class="btn-secondary" @click="closeDetail">Đóng</button>
          <RouterLink
            class="btn-primary"
            :to="{ path: '/', query: { layers: 'tourism', place: activeDetail.place.id } }"
          >
            Xem trên bản đồ
            <ArrowUpRight :size="16" />
          </RouterLink>
        </footer>
      </article>

      <!-- MODAL DỊCH VỤ -->
      <article v-else class="detail-modal">
        <header class="detail-modal-header">
          <div>
            <div class="detail-badges">
              <span class="card-type-pill pill-service static-pill">Dịch vụ</span>
              <span
                class="service-status-badge"
                :class="{ 'is-open': serviceAvailabilityBadge(activeDetail.service).isOpen }"
              >
                <i aria-hidden="true" />
                {{ serviceAvailabilityBadge(activeDetail.service).label }}
              </span>
              <span v-if="activeDetail.distanceMeters !== null" class="detail-distance">
                <Navigation :size="12" aria-hidden="true" />
                Cách bạn {{ formatDistance(activeDetail.distanceMeters) }}
              </span>
            </div>
            <h2>{{ activeDetail.service.name }}</h2>
            <p class="detail-subtitle">
              {{
                activeDetail.service.categoryName ||
                getCategoryConfig(activeDetail.service.categorySlug).shortName
              }}
            </p>
          </div>
          <button type="button" class="modal-close" aria-label="Đóng" @click="closeDetail">
            <X :size="20" />
          </button>
        </header>

        <div class="detail-modal-body">
          <div class="modal-service-hero">
            <img
              v-if="serviceCoverUrl(activeDetail.service)"
              :src="serviceCoverUrl(activeDetail.service)!"
              :alt="activeDetail.service.name"
              class="modal-service-cover"
            />
            <div v-else class="modal-service-cover-fallback" />
            <div class="modal-service-avatar">
              <img
                v-if="serviceAvatarUrl(activeDetail.service)"
                :src="serviceAvatarUrl(activeDetail.service)!"
                :alt="activeDetail.service.name"
              />
              <Store v-else :size="28" aria-hidden="true" />
            </div>
          </div>

          <dl class="detail-facts">
            <div>
              <dt><MapPin :size="14" /> Địa chỉ / Khu vực</dt>
              <dd>
                {{
                  activeDetail.service.locationType === 'mobile' || activeDetail.service.isLiveLocation
                    ? 'Dịch vụ di động (cập nhật theo vị trí hoạt động thực tế)'
                    : activeDetail.service.address
                }}
              </dd>
            </div>
            <div v-if="activeDetail.service.phone">
              <dt><Phone :size="14" /> Liên hệ</dt>
              <dd>{{ activeDetail.service.phone }}</dd>
            </div>
            <div v-if="safeUrl(activeDetail.service.website)">
              <dt><Globe :size="14" /> Website</dt>
              <dd>
                <a
                  :href="safeUrl(activeDetail.service.website)!"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {{ activeDetail.service.website }}
                </a>
              </dd>
            </div>
            <div>
              <dt><Store :size="14" /> Hình thức phục vụ</dt>
              <dd>
                <div class="service-tags">
                  <span
                    v-for="tag in serviceFeatureTags(activeDetail.service)"
                    :key="tag"
                    class="fact-chip"
                  >
                    {{ tag }}
                  </span>
                </div>
              </dd>
            </div>
          </dl>

          <div v-if="activeDetail.service.description" class="detail-section">
            <h3>Mô tả dịch vụ</h3>
            <p class="detail-prose">{{ activeDetail.service.description }}</p>
          </div>
        </div>

        <footer class="detail-modal-footer">
          <button type="button" class="btn-secondary" @click="closeDetail">Đóng</button>
          <RouterLink
            class="btn-primary"
            :to="{ path: '/', query: { layers: 'services', service: activeDetail.service.id } }"
          >
            Xem trên bản đồ
            <ArrowUpRight :size="16" />
          </RouterLink>
        </footer>
      </article>
    </div>
  </div>
</template>

<style scoped>
.catalog-page {
  min-height: 100vh;
  color: var(--text-main);
  background: var(--bg-app);
}

.catalog-nav {
  position: sticky;
  top: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 14px max(24px, calc((100vw - 1340px) / 2));
  border-bottom: 1px solid var(--border-subtle);
  background: var(--bg-surface);
}

.catalog-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 22px;
  font-weight: 700;
  text-decoration: none;
  color: inherit;
  flex: none;
}

.catalog-location-bar {
  flex: 1;
  min-width: 0;
  max-width: 620px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  border-radius: 999px;
  background: var(--bg-app);
  border: 1px solid var(--border-subtle);
  font-size: 13px;
}

.location-icon {
  color: var(--color-primary, #0f6e56);
  flex: none;
}

.location-label {
  color: var(--text-muted);
  font-weight: 600;
  white-space: nowrap;
  flex: none;
}

.location-address {
  color: var(--text-main);
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.location-refresh {
  margin-left: auto;
  flex: none;
  width: 26px;
  height: 26px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: var(--text-muted);
  display: grid;
  place-items: center;
  cursor: pointer;
}

.location-refresh:hover {
  background: var(--bg-surface);
  color: var(--text-main);
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.catalog-nav-links {
  display: flex;
  gap: 22px;
  flex: none;
}

.catalog-nav-links a {
  color: var(--text-muted);
  text-decoration: none;
  padding: 6px 0;
  font-weight: 500;
}

.catalog-nav-links a[aria-current] {
  color: var(--text-main);
  border-bottom: 2px solid currentColor;
  font-weight: 650;
}

.catalog-shell {
  max-width: 1340px;
  margin: 0 auto;
  padding: 28px 24px 48px;
  display: grid;
  grid-template-columns: 264px minmax(0, 1fr);
  gap: 28px;
  align-items: start;
}

/* SIDEBAR CÂY THƯ MỤC */
.catalog-sidebar {
  position: sticky;
  top: 84px;
  border: 1px solid var(--border-subtle);
  border-radius: 14px;
  background: var(--bg-surface);
  padding: 16px 12px;
}

.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 8px 12px;
  margin-bottom: 8px;
  border-bottom: 1px solid var(--border-subtle);
}

.sidebar-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-muted);
}

.sidebar-close-mobile {
  display: none;
  border: 0;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  padding: 4px;
}

.tree-nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tree-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-top: 4px;
}

.tree-branch-row {
  display: flex;
  align-items: center;
  gap: 2px;
}

.tree-toggle {
  width: 26px;
  height: 32px;
  flex: none;
  display: grid;
  place-items: center;
  border: 0;
  background: transparent;
  color: var(--text-muted);
  border-radius: 6px;
  cursor: pointer;
}

.tree-toggle:hover {
  background: var(--bg-surface-subtle);
  color: var(--text-main);
}

.tree-node {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--text-main);
  font: inherit;
  font-size: 14px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.tree-node:hover {
  background: var(--bg-surface-subtle);
}

.tree-node.active {
  background: rgba(15, 110, 86, 0.11);
  color: var(--color-primary, #0f6e56);
  font-weight: 650;
}

.tree-parent {
  font-weight: 600;
}

.tree-children {
  list-style: none;
  margin: 0 0 4px 13px;
  padding: 2px 0 2px 12px;
  border-left: 1px dashed var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tree-leaf {
  font-size: 13.5px;
  padding: 7px 10px;
  color: var(--text-muted);
}

.tree-leaf:hover,
.tree-leaf.active {
  color: var(--color-primary, #0f6e56);
}

.tree-bullet {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.55;
  flex: none;
}

.tree-leaf.active .tree-bullet {
  opacity: 1;
}

.tree-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sidebar-error {
  margin: 12px 8px 0;
  font-size: 12.5px;
  color: var(--text-muted);
}

.sidebar-error button {
  border: 0;
  background: transparent;
  color: var(--color-primary, #0f6e56);
  font-weight: 600;
  cursor: pointer;
  text-decoration: underline;
}

/* NỘI DUNG CHÍNH */
.catalog-main {
  min-width: 0;
}

.catalog-heading {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 22px;
}

.catalog-heading h1 {
  font-size: 26px;
  line-height: 1.25;
  font-weight: 700;
  margin: 0 0 6px;
}

.catalog-heading p {
  margin: 0;
  color: var(--text-muted);
  font-size: 14px;
  line-height: 1.5;
}

.heading-right {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: none;
}

.result-count {
  white-space: nowrap;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.mobile-tree-trigger {
  display: none;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-main);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.catalog-filters {
  display: flex;
  align-items: flex-end;
  gap: 14px;
  margin-bottom: 24px;
  padding: 16px;
  border-radius: 12px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
}

.filter-search {
  flex: 1;
  min-width: 0;
}

.filter-distance {
  width: 210px;
  flex: none;
}

.catalog-filters label {
  display: block;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-muted);
  margin-bottom: 6px;
}

.search-input-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.search-icon {
  position: absolute;
  left: 12px;
  color: var(--text-muted);
  pointer-events: none;
}

.catalog-filters input,
.catalog-filters select {
  width: 100%;
  height: 42px;
  border: 1px solid var(--border-subtle);
  border-radius: 8px;
  background: var(--bg-app);
  color: inherit;
  font: inherit;
  font-size: 14px;
}

.catalog-filters input {
  padding: 0 12px 0 36px;
}

.catalog-filters select {
  padding: 0 12px;
}

.catalog-primary {
  height: 42px;
  padding: 0 18px;
  border-radius: 8px;
  border: 0;
  background: var(--color-primary, #0f6e56);
  color: #fff;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

/* LƯỚI CARD */
.catalog-grid {
  list-style: none;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
  padding: 0;
  margin: 0;
}

.catalog-grid > li {
  min-width: 0;
}

.catalog-card {
  display: flex;
  flex-direction: column;
  height: 100%;
  border: 1px solid var(--border-subtle);
  border-radius: 14px;
  overflow: hidden;
  background: var(--bg-surface);
  cursor: pointer;
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}

.catalog-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgba(15, 23, 42, 0.08);
  border-color: rgba(15, 110, 86, 0.35);
}

.catalog-card:focus-visible {
  outline: 2px solid var(--color-primary, #0f6e56);
  outline-offset: 3px;
}

/* MEDIA DU LỊCH */
.card-media {
  position: relative;
  aspect-ratio: 16 / 10;
  background: var(--bg-surface-subtle);
  overflow: hidden;
}

.card-media img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.card-media-empty {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  color: var(--text-muted);
}

.card-type-pill {
  position: absolute;
  top: 10px;
  left: 10px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.static-pill {
  position: static;
}

.pill-tourism {
  background: rgba(15, 110, 86, 0.92);
  color: #fff;
}

.pill-service {
  background: rgba(30, 64, 175, 0.92);
  color: #fff;
}

.card-distance-pill {
  position: absolute;
  bottom: 10px;
  right: 10px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 9px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.78);
  color: #fff;
  font-size: 11.5px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

/* BANNER + AVATAR DỊCH VỤ (KHÁC VỚI DU LỊCH) */
.service-banner {
  position: relative;
  height: 116px;
  background: linear-gradient(135deg, #1e3a5f 0%, #0f6e56 100%);
  overflow: hidden;
}

.service-banner img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.service-banner-fallback {
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, rgba(15, 110, 86, 0.2), rgba(30, 64, 175, 0.24));
}

.service-body {
  padding-top: 0 !important;
}

.service-identity-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin-top: -24px;
  margin-bottom: 12px;
  position: relative;
  z-index: 2;
}

.service-avatar-wrap {
  width: 54px;
  height: 54px;
  border-radius: 12px;
  border: 3px solid var(--bg-surface);
  background: var(--bg-surface-subtle);
  overflow: hidden;
  display: grid;
  place-items: center;
  color: var(--text-muted);
  flex: none;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
}

.service-avatar-wrap img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.service-identity-meta {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  padding-top: 28px;
}

.service-category-line {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
}

.service-status-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-muted);
}

.service-status-badge i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #94a3b8;
}

.service-status-badge.is-open {
  color: #0f6e56;
}

.service-status-badge.is-open i {
  background: #10b981;
}

/* NỘI DUNG CHUNG CỦA CARD */
.card-body {
  padding: 16px 18px 18px;
  display: flex;
  flex: 1;
  flex-direction: column;
}

.card-credit {
  font-size: 11px;
  color: var(--text-muted);
  margin: 0 0 4px;
}

.card-categories {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-primary, #0f6e56);
  margin: 0 0 6px;
}

.catalog-card h2 {
  font-size: 17px;
  line-height: 1.35;
  font-weight: 650;
  margin: 0 0 8px;
}

.card-address {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 13px;
  line-height: 1.45;
  color: var(--text-muted);
  margin: 0 0 10px;
}

.card-address svg {
  flex: none;
  margin-top: 2px;
}

.card-summary {
  font-size: 13.5px;
  line-height: 1.55;
  color: var(--text-muted);
  margin: 0 0 12px;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.card-tourism-facts,
.service-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}

.fact-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 6px;
  font-size: 11.5px;
  background: var(--bg-app);
  border: 1px solid var(--border-subtle);
  color: var(--text-muted);
}

.card-footer {
  margin-top: auto;
  padding-top: 10px;
  border-top: 1px solid var(--border-subtle);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  font-weight: 650;
  color: var(--color-primary, #0f6e56);
}

.catalog-state {
  padding: 40px 24px;
  border: 1px solid var(--border-subtle);
  border-radius: 14px;
  background: var(--bg-surface);
  text-align: center;
}

.catalog-state h2 {
  font-size: 19px;
  margin: 0 0 8px;
}

.catalog-state p {
  margin: 0;
  color: var(--text-muted);
}

.catalog-state button {
  margin-top: 14px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 16px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-app);
  color: inherit;
  cursor: pointer;
}

.catalog-pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
  margin-top: 28px;
  font-size: 14px;
}

.catalog-pagination button {
  padding: 8px 14px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.catalog-pagination button:disabled {
  opacity: 0.5;
  cursor: default;
}

/* MODAL CHI TIẾT */
.detail-backdrop {
  position: fixed;
  inset: 0;
  z-index: 120;
  background: rgba(15, 23, 42, 0.52);
  display: grid;
  place-items: center;
  padding: 20px;
}

.detail-modal {
  width: min(680px, 100%);
  max-height: calc(100dvh - 40px);
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  overflow: hidden;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.22);
}

.detail-modal-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 20px 22px 16px;
  border-bottom: 1px solid var(--border-subtle);
}

.detail-badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}

.detail-distance {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 650;
  color: var(--text-main);
}

.detail-modal-header h2 {
  font-size: 22px;
  line-height: 1.3;
  font-weight: 700;
  margin: 0;
}

.detail-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--text-muted);
}

.modal-close {
  border: 0;
  background: transparent;
  color: var(--text-muted);
  padding: 6px;
  border-radius: 8px;
  cursor: pointer;
}

.modal-close:hover {
  background: var(--bg-surface-subtle);
  color: var(--text-main);
}

.detail-modal-body {
  padding: 18px 22px 22px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.modal-gallery {
  position: relative;
}

.modal-gallery img {
  width: 100%;
  aspect-ratio: 16 / 9;
  object-fit: cover;
  border-radius: 12px;
  display: block;
}

.gallery-controls {
  position: absolute;
  bottom: 12px;
  right: 12px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.75);
  color: #fff;
  font-size: 12px;
}

.gallery-controls button {
  border: 0;
  background: transparent;
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
  padding: 2px;
}

.gallery-caption {
  margin: 8px 0 0;
  font-size: 12.5px;
  color: var(--text-muted);
}

.modal-service-hero {
  position: relative;
  margin-bottom: 18px;
}

.modal-service-cover,
.modal-service-cover-fallback {
  width: 100%;
  height: 170px;
  border-radius: 12px;
  object-fit: cover;
  display: block;
}

.modal-service-cover-fallback {
  background: linear-gradient(135deg, rgba(15, 110, 86, 0.2), rgba(30, 64, 175, 0.24));
}

.modal-service-avatar {
  position: absolute;
  left: 16px;
  bottom: -20px;
  width: 68px;
  height: 68px;
  border-radius: 14px;
  border: 3px solid var(--bg-surface);
  background: var(--bg-surface-subtle);
  overflow: hidden;
  display: grid;
  place-items: center;
  color: var(--text-muted);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.14);
}

.modal-service-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.detail-lead {
  margin: 0;
  font-size: 15px;
  font-weight: 550;
  line-height: 1.55;
}

.detail-facts {
  margin: 0;
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--bg-app);
  border: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.detail-facts > div {
  display: grid;
  grid-template-columns: 145px minmax(0, 1fr);
  gap: 10px;
  font-size: 13.5px;
}

.detail-facts dt {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
  color: var(--text-muted);
}

.detail-facts dd {
  margin: 0;
  color: var(--text-main);
  line-height: 1.5;
  word-break: break-word;
}

.detail-facts a {
  color: var(--color-primary, #0f6e56);
}

.detail-note {
  color: var(--text-muted);
}

.detail-section h3 {
  font-size: 14.5px;
  font-weight: 700;
  margin: 0 0 6px;
}

.detail-prose {
  margin: 0;
  font-size: 14px;
  line-height: 1.65;
  white-space: pre-line;
  color: var(--text-main);
}

.detail-modal-footer {
  padding: 14px 22px;
  border-top: 1px solid var(--border-subtle);
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  background: var(--bg-surface);
}

.btn-secondary,
.btn-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 40px;
  padding: 0 16px;
  border-radius: 10px;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}

.btn-secondary {
  border: 1px solid var(--border-subtle);
  background: var(--bg-app);
  color: var(--text-main);
}

.btn-primary {
  border: 0;
  background: var(--color-primary, #0f6e56);
  color: #fff;
}

@media (max-width: 1120px) {
  .catalog-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 860px) {
  .catalog-nav {
    flex-wrap: wrap;
    padding: 12px 16px;
  }

  .catalog-location-bar {
    order: 3;
    flex-basis: 100%;
    max-width: none;
  }

  .catalog-shell {
    grid-template-columns: 1fr;
    padding: 20px 16px 40px;
  }

  .mobile-tree-trigger {
    display: inline-flex;
  }

  .catalog-sidebar {
    display: none;
    position: fixed;
    inset: 0 auto 0 0;
    width: min(300px, 85vw);
    z-index: 90;
    border-radius: 0;
    overflow-y: auto;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.25);
  }

  .catalog-sidebar.is-open {
    display: block;
  }

  .sidebar-close-mobile {
    display: grid;
    place-items: center;
  }

  .catalog-filters {
    flex-direction: column;
    align-items: stretch;
  }

  .filter-distance {
    width: 100%;
  }
}

@media (max-width: 600px) {
  .catalog-grid {
    grid-template-columns: 1fr;
  }

  .detail-facts > div {
    grid-template-columns: 1fr;
    gap: 2px;
  }
}
</style>

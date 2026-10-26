<script setup lang="ts">
import '../ui/styles/account-pages.css'
import ConnectionProfileForm from '../ui/components/ConnectionProfileForm.vue'
import ConnectionFacts from '../ui/components/ConnectionFacts.vue'
/**
 * RegisterServicePage.vue — Trang đăng ký dịch vụ chuẩn hóa LOCA
 * Wizard 4 bước:
 *   1. Thông tin cơ bản (Tên, mô tả, SĐT, website)
 *   2. Danh mục → Loại hình → Cấu hình 4 tính năng độc lập (order_food, booking_service, ride_hailing, delivery)
 *   3. Vị trí (Cố định có bản đồ GoongJS + Pin Marker chuẩn xác / Di động)
 *   4. Hình ảnh thương hiệu → Hoàn tất
 */
import { ref, computed, onMounted, onBeforeUnmount, markRaw, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  MapPin,
  Phone,
  Globe,
  FileText,
  Navigation,
  Loader2,
  Search,
  CheckCircle2,
  UploadCloud,
  Store,
  ChevronRight,
  Utensils,
  Calendar,
  Car,
  Truck,
  Apple,
  ShoppingBag,
  Wrench,
  Sparkles,
  Hotel,
  HeartPulse,
  Gamepad2,
  LayoutGrid,
  Layers,
  Camera,
  Trash2,
} from 'lucide-vue-next'
import { useAuthStore } from '@/store/auth'
import { api } from '@/services/api'
import ActionModal from '@/ui/components/ActionModal.vue'
import { serviceApiService, type ServiceCategory as ApiCategory } from '@/services/service.service'
import {
  SERVICE_CATALOG,
  getModulesForType,
  type ServiceCategory,
  type ServiceType,
  type ConfigModule,
} from '@/constants/service-catalog'

const router = useRouter()
const route = useRoute()
const authStore = useAuthStore()

const editServiceId = computed(() => (route.params.id as string) || (route.query.edit as string) || null)
const isEditMode = computed(() => !!editServiceId.value)

const modalState = ref<{
  isOpen: boolean
  type: 'success' | 'confirm' | 'danger' | 'info'
  title: string
  message: string
  confirmText: string
  cancelText?: string
  isLoading?: boolean
  action?: 'submit-success' | 'delete-confirm' | 'delete-success'
}>({
  isOpen: false,
  type: 'success',
  title: '',
  message: '',
  confirmText: 'Đồng ý',
  cancelText: 'Hủy bỏ',
  isLoading: false,
})

// Map tên icon sang Lucide component
const iconMap: Record<string, any> = {
  Utensils: markRaw(Utensils),
  Calendar: markRaw(Calendar),
  Car: markRaw(Car),
  Truck: markRaw(Truck),
  Apple: markRaw(Apple),
  ShoppingBag: markRaw(ShoppingBag),
  Wrench: markRaw(Wrench),
  Sparkles: markRaw(Sparkles),
  Hotel: markRaw(Hotel),
  HeartPulse: markRaw(HeartPulse),
  Gamepad2: markRaw(Gamepad2),
}

// ─── Wizard state ────────────────────────────────────────────────────────────

const currentStep = ref(1)
const TOTAL_STEPS = 4
const isSubmitting = ref(false)
const errorMsg = ref<string | null>(null)
const successMsg = ref<string | null>(null)

const STEPS = [
  { step: 1, title: 'Chọn loại dịch vụ', desc: 'Danh mục & loại hình' },
  { step: 2, title: 'Thông tin phục vụ', desc: 'Thông tin chung & riêng' },
  { step: 3, title: 'Vị trí dịch vụ', desc: 'Ghim bản đồ & địa chỉ' },
  { step: 4, title: 'Kiểm tra thông tin', desc: 'Ảnh bìa & thương hiệu' },
]

// ─── Bước 1: Thông tin cơ bản ────────────────────────────────────────────────

const name = ref('')
const description = ref('')
const phone = ref('')
const website = ref('')

// ─── Bước 2: Danh mục → Loại hình → Cấu hình ────────────────────────────────

/** Danh sách danh mục từ backend (để lấy UUID cho API) */
const apiCategories = ref<ApiCategory[]>([])
const isLoadingCategories = ref(false)
const registrationCatalog = computed(() => SERVICE_CATALOG
  .filter(cat => isEditMode.value || ['an-uong','di-chuyen-van-tai'].includes(cat.slug))
  .filter(cat => apiCategories.value.some(c => c.slug === cat.slug))
  .map(cat => {
    const actual = apiCategories.value.find(c => c.slug === cat.slug) as any
    return {...cat, types: Array.isArray(actual?.types)
      ? actual.types.map((t:any) => ({slug:t.slug,label:t.name,description:t.description || '',configModuleIds:[]}))
      : cat.types}
  }))

/** Danh mục đang chọn (từ catalog frontend) */
const selectedCategory = ref<ServiceCategory | null>(null)
/** Loại hình dịch vụ con đang chọn */
const selectedType = ref<ServiceType | null>(null)
/** Cấu hình tính năng độc lập: { [moduleId]: boolean } */
const serviceConfig = ref<Record<string, boolean>>({})
const connectionDetails = ref<Record<string, any>>({})
const connectionUploadBusy = ref(false)
const connectionGroup = computed(() => selectedCategory.value?.slug === 'an-uong' ? 'food' : selectedCategory.value?.slug === 'di-chuyen-van-tai' ? 'transport' : null)

/** UUID danh mục từ backend (để gửi lên API) */
const selectedCategoryApiId = computed(() => {
  if (!selectedCategory.value) return ''
  const found = apiCategories.value.find((c) => c.slug === selectedCategory.value!.slug)
  return found?.id ?? ''
})

/** Các module áp dụng cho loại hình đang chọn */
const activeModules = computed<ConfigModule[]>(() => {
  if (!selectedCategory.value || !selectedType.value) return []
  return connectionGroup.value ? [] : getModulesForType(selectedCategory.value.slug, selectedType.value.slug)
})

/** Khi chọn loại hình: khởi tạo giá trị mặc định cho từng module */
function selectType(type: ServiceType) {
  if (selectedType.value?.slug !== type.slug) connectionDetails.value = {}
  selectedType.value = type
  if (connectionGroup.value) {
    connectionDetails.value = {schemaVersion:1,group:connectionGroup.value,...connectionDetails.value}
    locationTab.value = connectionGroup.value === 'transport' && !type.slug.includes('thue') ? 'mobile' : 'fixed'
  }
  serviceConfig.value = {}
  const modules = connectionGroup.value ? [] : getModulesForType(selectedCategory.value!.slug, type.slug)
  for (const mod of modules) {
    serviceConfig.value[mod.id] = mod.defaultEnabled
  }
}

/** Quay lại danh sách danh mục */
function clearCategory() {
  selectedCategory.value = null
  selectedType.value = null
  serviceConfig.value = {}
}

/** Quay lại chọn loại hình con */
function clearType() {
  selectedType.value = null
  serviceConfig.value = {}
}

/** Bật/tắt một cấu hình tính năng */
function toggleConfig(modId: string) {
  serviceConfig.value[modId] = !serviceConfig.value[modId]
}

// ─── Bước 3: Vị trí & Bản đồ ────────────────────────────────────────────────

const locationTab = ref<'fixed' | 'mobile'>('fixed')
const mobileLocationConfirmed = ref(false)
const address = ref('')
const latitude = ref(10.03212)
const longitude = ref(105.76015)
const isLocating = ref(false)

// Bản đồ & Marker instance
const mapContainer = ref<HTMLElement | null>(null)
let goongModule: any = null
let mapInstance: any = null
let markerInstance: any = null
const isMapLoaded = ref(false)
const mapError = ref<string | null>(null)

// Autocomplete địa chỉ
const addressSuggestions = ref<any[]>([])
const isSearching = ref(false)
const showDropdown = ref(false)
const isSyncingMap = ref(false)
let debounceTimer: ReturnType<typeof setTimeout> | null = null

// ─── Bước 4: Hình ảnh thương hiệu ────────────────────────────────────────────

const avatarFile = ref<File | null>(null)
const coverFile = ref<File | null>(null)
const avatarPreview = ref('')
const coverPreview = ref('')
const avatarUrl = ref('')
const coverImageUrl = ref('')
const isUploadingAvatar = ref(false)
const isUploadingCover = ref(false)
const avatarInputRef = ref<HTMLInputElement | null>(null)
const coverInputRef = ref<HTMLInputElement | null>(null)

const effectiveCover = computed(() =>
  coverPreview.value || coverImageUrl.value || selectedCategory.value?.coverDefault || '',
)
const effectiveAvatar = computed(() =>
  avatarPreview.value || avatarUrl.value || selectedCategory.value?.avatarDefault || '',
)

// ─── Validation từng bước ────────────────────────────────────────────────────

const step1Valid = computed(() => name.value.trim().length >= 2 && (!connectionGroup.value || !!(phone.value.trim() || website.value.trim())))
const step2Valid = computed(() => !!selectedCategory.value && !!selectedType.value)
const step3Valid = computed(() => {
  if (locationTab.value === 'fixed') {
    return address.value.trim().length >= 3 && latitude.value !== 0 && longitude.value !== 0
  }
  // Mô hình lưu động: Bắt buộc dùng tọa độ vị trí hiện tại làm điểm khởi tạo (không được để trống / bằng 0)
  return mobileLocationConfirmed.value && latitude.value !== 0 && longitude.value !== 0
})
const canGoNext = computed(() => {
  if (currentStep.value === 1) return step2Valid.value
  if (currentStep.value === 2) return step1Valid.value && !connectionUploadBusy.value
  if (currentStep.value === 3) return step3Valid.value
  return true
})

// ─── Điều hướng Wizard ───────────────────────────────────────────────────────

function goNext() {
  const d = connectionDetails.value
  if (currentStep.value === 2 && connectionGroup.value) {
    if ((d.notes||'').length>1000) { errorMsg.value = 'Lưu ý tối đa 1.000 ký tự. Vui lòng rà lại nội dung cũ được chuyển sang.'; return }
    if (d.schedule && (!d.schedule.days?.length || !d.schedule.opensAt || !d.schedule.closesAt || d.schedule.opensAt===d.schedule.closesAt)) { errorMsg.value = 'Chọn ngày và một khung giờ phục vụ hợp lệ, hoặc xóa lịch nếu chưa cố định.'; return }
    if (d.group==='food' && (d.menu||[]).some((m:any)=>!m.name?.trim() || (m.price!=null && (!Number.isFinite(m.price)||m.price<0||m.price>1000000000)))) { errorMsg.value = 'Mỗi món cần tên và giá hợp lệ nếu có. Giá có thể để trống.'; return }

    if ((d.priceFrom != null || d.priceTo != null) && !d.priceUnit?.trim()) { errorMsg.value = 'Nhập đơn vị cho giá tham khảo.'; return }
    if (d.priceFrom != null && d.priceTo != null && d.priceTo < d.priceFrom) { errorMsg.value = 'Giá tối đa phải lớn hơn hoặc bằng giá tối thiểu.'; return }
    if (d.seats != null && (!Number.isInteger(d.seats) || d.seats < 1 || d.seats > 60)) { errorMsg.value = 'Số khách phục vụ từ 1 đến 60.'; return }
  }
  errorMsg.value = null
  if (currentStep.value < TOTAL_STEPS && canGoNext.value) {
    currentStep.value++
    if (currentStep.value === 3) {
      setTimeout(() => {
        initMap()
        if (locationTab.value === 'mobile' && (!latitude.value || !longitude.value)) {
          locateMe()
        }
      }, 120)
    }
  }
}

/**
 * Xử lý nút "Trước":
 * Nếu ở Bước 2:
 *   - Nếu đang ở Bước 2c (đã chọn loại hình): quay lại danh sách loại hình con.
 *   - Nếu đang ở Bước 2b (đã chọn danh mục): quay lại danh sách danh mục.
 *   - Nếu đang ở Bước 2a: quay lại Bước 1.
 */
function goPrev() {
  if (connectionUploadBusy.value) return
  if (currentStep.value === 1 && !isEditMode.value) {
    if (selectedType.value) {
      selectedType.value = null
      return
    }
    if (selectedCategory.value) {
      selectedCategory.value = null
      return
    }
  }
  if (currentStep.value > 1) {
    currentStep.value--
    if (currentStep.value === 3) {
      nextTick(() => {
        if (!mapInstance) initMap()
        else mapInstance.resize()
      })
    }
  }
}

function goToStep(step: number) {
  if (connectionUploadBusy.value) return
  if (step < currentStep.value) {
    currentStep.value = step
    if (step === 3) {
      nextTick(() => {
        if (!mapInstance) initMap()
        else mapInstance.resize()
      })
    }
  } else if (step === currentStep.value + 1 && canGoNext.value) {
    goNext()
  }
}

function switchLocationTab(tab: 'fixed' | 'mobile') {
  locationTab.value = tab
  if (tab === 'fixed') {
    nextTick(() => {
      if (!mapInstance) {
        initMap()
      } else {
        mapInstance.resize()
      }
    })
  } else {
    // Khi chọn Lưu động: Tự động kích hoạt lấy tọa độ GPS vị trí hiện tại
    locateMe()
  }
}

// ─── Khởi tạo Bản đồ & Marker (GoongJS) ───────────────────────────────────────

let isAddressUpdatingFromMap = false
let geocodeDebounceTimer: ReturnType<typeof setTimeout> | null = null

function createPinElement(): HTMLElement {
  const el = document.createElement('div')
  el.className = 'loca-map-pin-fixed'
  el.style.width = '32px'
  el.style.height = '44px'
  el.style.pointerEvents = 'none' // Click xuyên qua bản đồ, không bị vướng kéo rê
  el.style.userSelect = 'none'

  el.innerHTML = `
    <div style="position: relative; width: 32px; height: 44px; display: flex; justify-content: center;">
      <!-- Chân bóng tiếp đất cố định -->
      <div style="position: absolute; bottom: 0; width: 12px; height: 4px; background: rgba(0, 0, 0, 0.4); border-radius: 50%; filter: blur(1px);"></div>
      <!-- Ghim pin SVG đứng vững chãi, cắm thẳng vào đất -->
      <svg width="32" height="44" viewBox="0 0 32 44" fill="none" xmlns="http://www.w3.org/2000/svg" style="display: block; filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.35));">
        <path d="M 16,42.5 C 16,42.5 2,26 2,15 A 14,14 0 1,1 30,15 C 30,26 16,42.5 16,42.5 Z"
          fill="#0F6E56" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="16" cy="15" r="5" fill="#FFFFFF"/>
        <circle cx="16" cy="15" r="2.5" fill="#0F6E56"/>
      </svg>
    </div>
  `
  return el
}

async function initMap() {
  if (!mapContainer.value) return
  if (mapInstance) {
    nextTick(() => mapInstance.resize())
    return
  }
  try {
    const goongImport = await import('@goongmaps/goong-js')
    goongModule = goongImport.default || goongImport
    goongModule.accessToken = import.meta.env.VITE_GOONG_MAPTILES_KEY || ''

    mapInstance = new goongModule.Map({
      container: mapContainer.value,
      style: 'https://tiles.goong.io/assets/goong_map_web.json',
      center: [longitude.value, latitude.value],
      zoom: 15,
    })

    mapInstance.on('load', () => {
      isMapLoaded.value = true
      addOrMoveMarker(latitude.value, longitude.value)
      // Tự động điền địa chỉ ban đầu nếu còn trống
      if (!address.value.trim()) {
        reverseGeocodeLatLng(latitude.value, longitude.value)
      }
    })

    // Click bản đồ để ghim vị trí & đổi marker dứt khoát
    mapInstance.on('click', async (e: any) => {
      const { lat, lng } = e.lngLat
      latitude.value = lat
      longitude.value = lng
      addOrMoveMarker(lat, lng)
      await reverseGeocodeLatLng(lat, lng)
    })

    mapInstance.on('error', () => {
      mapError.value = 'Không tải được bản đồ Goong. Vui lòng kiểm tra kết nối mạng.'
    })
  } catch (err: any) {
    mapError.value = 'Không thể nạp thư viện bản đồ. Vui lòng thử lại sau.'
  }
}

function addOrMoveMarker(lat: number, lng: number) {
  if (!mapInstance || !goongModule) return

  if (markerInstance) {
    markerInstance.setLngLat([lng, lat])
  } else {
    const el = createPinElement()

    // Ghim cố định vững chãi, anchor bottom cắm dính chặt vào toạ độ mặt đất
    markerInstance = new goongModule.Marker({
      element: el,
      anchor: 'bottom',
      draggable: false,
    })
      .setLngLat([lng, lat])
      .addTo(mapInstance)
  }
}

async function reverseGeocodeLatLng(lat: number, lng: number) {
  try {
    isSyncingMap.value = true
    const res = await serviceApiService.reverseGeocode(lat, lng)
    const targetAddr = res?.address || res?.name || ''
    if (targetAddr) {
      isAddressUpdatingFromMap = true
      address.value = targetAddr
      setTimeout(() => {
        isAddressUpdatingFromMap = false
      }, 500)
    }
  } catch (err) {
    console.warn('Reverse geocode error:', err)
  } finally {
    isSyncingMap.value = false
  }
}

async function locateMe() {
  if (!navigator.geolocation) return
  isLocating.value = true
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const { latitude: lat, longitude: lng } = pos.coords
      mobileLocationConfirmed.value = true
        latitude.value = lat
      longitude.value = lng
      if (mapInstance) {
        mapInstance.flyTo({ center: [lng, lat], zoom: 16 })
        addOrMoveMarker(lat, lng)
      }
      await reverseGeocodeLatLng(lat, lng)
      isLocating.value = false
    },
    (err) => {
      console.warn('Geolocation error:', err)
      isLocating.value = false
    },
    { enableHighAccuracy: true, timeout: 10000 },
  )
}

// Khi người dùng nhập địa chỉ vào input: gợi ý dropdown + tự động gán marker lên map
function onAddressInput() {
  if (isAddressUpdatingFromMap) return

  if (debounceTimer) clearTimeout(debounceTimer)
  if (geocodeDebounceTimer) clearTimeout(geocodeDebounceTimer)

  const query = address.value.trim()
  if (query.length < 3) {
    addressSuggestions.value = []
    showDropdown.value = false
    return
  }

  // 1. Gợi ý autocomplete địa chỉ sau 300ms
  debounceTimer = setTimeout(fetchSuggestions, 300)

  // 2. Tự động forward geocode gán marker lên map sau 600ms
  geocodeDebounceTimer = setTimeout(async () => {
    if (isAddressUpdatingFromMap) return
    try {
      isSyncingMap.value = true
      const result = await serviceApiService.forwardGeocode(query)
      if (result && result.latitude && result.longitude) {
        latitude.value = result.latitude
        longitude.value = result.longitude
        if (mapInstance) {
          mapInstance.flyTo({ center: [result.longitude, result.latitude], zoom: 15 })
          addOrMoveMarker(result.latitude, result.longitude)
        }
      }
    } catch (err) {
      console.warn('Forward geocode error:', err)
    } finally {
      isSyncingMap.value = false
    }
  }, 600)
}

async function fetchSuggestions() {
  if (isAddressUpdatingFromMap) return
  try {
    isSearching.value = true
    const loc = latitude.value && longitude.value ? `${latitude.value},${longitude.value}` : undefined
    const list = await serviceApiService.placeAutocomplete(address.value, loc)
    addressSuggestions.value = list || []
    showDropdown.value = addressSuggestions.value.length > 0
  } catch {
    addressSuggestions.value = []
  } finally {
    isSearching.value = false
  }
}

async function pickSuggestion(p: any) {
  isAddressUpdatingFromMap = true
  address.value = p.description || p.name
  showDropdown.value = false
  if (geocodeDebounceTimer) clearTimeout(geocodeDebounceTimer)

  try {
    isSyncingMap.value = true
    const detail = await serviceApiService.placeDetail(p.place_id)
    const loc = detail?.result?.geometry?.location
    if (loc) {
      latitude.value = loc.lat
      longitude.value = loc.lng
      if (mapInstance) {
        mapInstance.flyTo({ center: [loc.lng, loc.lat], zoom: 16 })
        addOrMoveMarker(loc.lat, loc.lng)
      }
    } else {
      // Fallback forward geocode nếu không lấy được location từ place detail
      const fwd = await serviceApiService.forwardGeocode(address.value)
      if (fwd && fwd.latitude && fwd.longitude) {
        latitude.value = fwd.latitude
        longitude.value = fwd.longitude
        if (mapInstance) {
          mapInstance.flyTo({ center: [fwd.longitude, fwd.latitude], zoom: 16 })
          addOrMoveMarker(fwd.latitude, fwd.longitude)
        }
      }
    }
  } catch (err) {
    console.warn('Pick suggestion error:', err)
  } finally {
    isSyncingMap.value = false
    setTimeout(() => {
      isAddressUpdatingFromMap = false
    }, 500)
  }
}

function hideDropdown() {
  setTimeout(() => {
    showDropdown.value = false
  }, 250)
}

// ─── Upload hình ảnh ─────────────────────────────────────────────────────────

async function uploadFile(file: File, type: 'avatar' | 'cover'): Promise<string | null> {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('type', type)
  try {
    const res = await api.upload<{ url?: string; path?: string }>('/upload/image', formData)
    return res.url || res.path || null
  } catch (err: any) {
    errorMsg.value = `Lỗi tải ảnh ${type}: ${err.message}`
    return null
  }
}

async function handleAvatarChange(e: Event) {
  const input = e.target as HTMLInputElement
  if (!input.files?.[0]) return
  avatarFile.value = input.files[0]
  avatarPreview.value = URL.createObjectURL(avatarFile.value)
  isUploadingAvatar.value = true
  const uploadedUrl = await uploadFile(avatarFile.value, 'avatar')
  if (uploadedUrl) avatarUrl.value = uploadedUrl
  isUploadingAvatar.value = false
}

async function handleCoverChange(e: Event) {
  const input = e.target as HTMLInputElement
  if (!input.files?.[0]) return
  coverFile.value = input.files[0]
  coverPreview.value = URL.createObjectURL(coverFile.value)
  isUploadingCover.value = true
  const uploadedUrl = await uploadFile(coverFile.value, 'cover')
  if (uploadedUrl) coverImageUrl.value = uploadedUrl
  isUploadingCover.value = false
}

// ─── Tải dữ liệu hồ sơ cũ khi chỉnh sửa ────────────────────────────────────

async function loadExistingService(id: string) {
  try {
    isLoadingCategories.value = true
    const s: any = await serviceApiService.getServiceById(id)
    if (!s) return

    const draft = s.pendingProfile || s
    connectionDetails.value = {...(draft.connectionDetails || s.connectionDetails || {})}
    name.value = draft.name || ''
    phone.value = draft.phone || ''
    website.value = draft.website || ''
    description.value = draft.description || ''

    // Đồng bộ danh mục & loại hình
    if (s.categoryId || s.categorySlug) {
      const cat = SERVICE_CATALOG.find(
        (c) => c.slug === s.categorySlug || (c as any).id === s.categoryId,
      )
      if (cat) {
        selectedCategory.value = registrationCatalog.value.find(c=>c.slug===cat.slug) || cat
        if (s.serviceTypeSlug) {
          const t = selectedCategory.value.types.find((tp) => tp.slug === s.serviceTypeSlug)
          if (t) selectedType.value = t
        }
      }
    }

    if (s.serviceConfig && typeof s.serviceConfig === 'object') {
      serviceConfig.value = { ...s.serviceConfig }
    }

    locationTab.value =
      (s.locationType as 'fixed' | 'mobile') ||
      (s.address === 'Dịch vụ di động' ? 'mobile' : 'fixed')
    address.value = draft.address || ''

    if (s.latitude && s.longitude) {
      latitude.value = Number(s.latitude)
      longitude.value = Number(s.longitude)
      if (mapInstance) {
        mapInstance.flyTo({ center: [longitude.value, latitude.value], zoom: 16 })
        addOrMoveMarker(latitude.value, longitude.value)
      }
    }

    avatarUrl.value = draft.avatarUrl || ''
    coverImageUrl.value = draft.backgroundUrl || s.coverImageUrl || ''
  } catch (err: any) {
    errorMsg.value = `Không thể tải thông tin dịch vụ: ${err.message}`
  } finally {
    isLoadingCategories.value = false
  }
}

// ─── Modal Actions ──────────────────────────────────────────────────────────

function promptCancelService() {
  modalState.value = {
    isOpen: true,
    type: 'danger',
    title: 'Hủy yêu cầu đăng ký dịch vụ',
    message: `Bạn có chắc chắn muốn hủy yêu cầu đăng ký cho cơ sở "${name.value || 'này'}" không? Hồ sơ đang chờ duyệt sẽ bị xóa hoàn toàn khỏi hệ thống.`,
    confirmText: 'Xác nhận hủy yêu cầu',
    cancelText: 'Giữ lại hồ sơ',
    action: 'delete-confirm',
  }
}

async function handleModalConfirm() {
  if (modalState.value.action === 'submit-success' || modalState.value.action === 'delete-success') {
    modalState.value.isOpen = false
    router.push('/profile')
    return
  }

  if (modalState.value.action === 'delete-confirm' && editServiceId.value) {
    modalState.value.isLoading = true
    try {
      await serviceApiService.deleteService(editServiceId.value)
      modalState.value = {
        isOpen: true,
        type: 'success',
        title: 'Đã hủy yêu cầu thành công',
        message: 'Hồ sơ yêu cầu đăng ký dịch vụ đã được hủy bỏ và gỡ bỏ khỏi hệ thống.',
        confirmText: 'Về trang cá nhân',
        action: 'delete-success',
        isLoading: false,
      }
    } catch (err: any) {
      modalState.value.isLoading = false
      errorMsg.value = `Hủy yêu cầu thất bại: ${err.message}`
    }
  }
}

// ─── Submit Đăng ký hoặc Cập nhật Dịch vụ ────────────────────────────────────

async function handleSubmit() {
  if (!canGoNext.value) return
  isSubmitting.value = true
  errorMsg.value = null
  successMsg.value = null

  try {
    // Đảm bảo phiên đăng nhập còn hiệu lực
    if (!authStore.isAuthenticated) {
      if (localStorage.getItem('loca_access_token')) {
        await authStore.initAuth()
      }
      if (!authStore.isAuthenticated) {
        errorMsg.value = 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.'
        router.push('/auth?redirect=/services/register')
        return
      }
    }

    const payload = {
      name: name.value.trim(),
      description: description.value.trim() || undefined,
      phone: phone.value.trim() || undefined,
      website: website.value.trim() || undefined,
      categoryId: selectedCategoryApiId.value || undefined,
      serviceTypeSlug: selectedType.value?.slug || undefined,
      serviceConfig: connectionGroup.value ? undefined : (Object.keys(serviceConfig.value).length ? serviceConfig.value : undefined),
      connectionDetails: connectionGroup.value ? { ...connectionDetails.value, schemaVersion: connectionDetails.value.schemaVersion || 2, group: connectionGroup.value } : undefined,
      locationType: locationTab.value,
      address: locationTab.value === 'fixed'
        ? address.value.trim()
        : (address.value.trim() || 'Dịch vụ lưu động'),
      latitude: latitude.value,
      longitude: longitude.value,
      avatarUrl: avatarUrl.value || selectedCategory.value?.avatarDefault || undefined,
      coverImageUrl: coverImageUrl.value || selectedCategory.value?.coverDefault || undefined,
    }

    if (isEditMode.value && editServiceId.value) {
      await serviceApiService.updateService(editServiceId.value, payload)
      modalState.value = {
        isOpen: true,
        type: 'success',
        title: 'Cập nhật thành công',
        message: 'Hồ sơ dịch vụ đã được cập nhật thành công và đang được chuyển đến Ban Quản trị xét duyệt.',
        confirmText: 'Về trang cá nhân',
        action: 'submit-success',
      }
    } else {
      await serviceApiService.registerService(payload)
      modalState.value = {
        isOpen: true,
        type: 'success',
        title: 'Đăng ký thành công',
        message: 'Hồ sơ đăng ký dịch vụ đã được gửi thành công. Vui lòng chờ Ban Quản trị xét duyệt.',
        confirmText: 'Về trang cá nhân',
        action: 'submit-success',
      }
    }
  } catch (err: any) {
    errorMsg.value = err.message || 'Thao tác thất bại. Vui lòng kiểm tra lại thông tin.'
  } finally {
    isSubmitting.value = false
  }
}

// ─── Lifecycle ───────────────────────────────────────────────────────────────

onMounted(async () => {
  if (!authStore.isAuthenticated) {
    if (localStorage.getItem('loca_access_token')) {
      await authStore.initAuth()
    }
    if (!authStore.isAuthenticated) {
      router.replace('/auth?redirect=/services/register')
      return
    }
  }
  try {
    isLoadingCategories.value = true
    apiCategories.value = await serviceApiService.getCategories()
    if (editServiceId.value) {
      await loadExistingService(editServiceId.value)
    }
  } catch {
    errorMsg.value = 'Không tải được danh mục hiện hành. Vui lòng tải lại trang trước khi đăng ký.'
  } finally {
    isLoadingCategories.value = false
  }
})

onBeforeUnmount(() => {
  if (markerInstance) {
    markerInstance.remove()
    markerInstance = null
  }
  if (mapInstance) {
    mapInstance.remove()
    mapInstance = null
  }
})
</script>

<template>
  <div class="account-page register-service-page min-h-screen bg-[var(--bg-app)] text-[var(--text-main)] pb-20">
    <!-- Header -->
    <header class="sticky top-0 z-30 bg-[var(--bg-surface)]  border-b border-[var(--border-subtle)]">
      <div class="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
        <button
          type="button"
          @click="router.push('/profile')"
          class="flex items-center gap-1.5 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-main)] transition-colors cursor-pointer"
        >
          <ArrowLeft class="w-4 h-4" />
          <span>Về hồ sơ</span>
        </button>

        <h1 class="text-sm sm:text-base font-bold text-[var(--text-main)]">
          {{ isEditMode ? 'Sửa dịch vụ' : 'Đăng ký dịch vụ' }}
        </h1>

        <div class="flex items-center gap-2">
          <button
            v-if="isEditMode"
            type="button"
            @click="promptCancelService"
            class="flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 transition cursor-pointer"
            title="Hủy hồ sơ đang chờ xét duyệt"
          >
            <Trash2 class="w-3.5 h-3.5" />
            <span class="hidden sm:inline">Hủy yêu cầu</span>
          </button>

          <div class="text-xs font-semibold text-[var(--text-main)] font-mono px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900/50">
            Bước {{ currentStep }}/{{ TOTAL_STEPS }}
          </div>
        </div>
      </div>
    </header>

    <main class="max-w-2xl mx-auto px-4 pt-6 pb-12 space-y-6">
      <!-- Progress Stepper -->
      <nav aria-label="Các bước đăng ký" class="py-2">
        <ol class="flex items-center justify-between w-full">
          <li
            v-for="s in STEPS"
            :key="s.step"
            class="flex-1 relative flex flex-col items-center"
            :class="{ 'cursor-pointer': s.step < currentStep }"
            role="button" tabindex="0"
            :aria-label="s.title"
            :aria-current="s.step === currentStep ? 'step' : undefined"
            @keydown.enter.prevent="goToStep(s.step)"
            @keydown.space.prevent="goToStep(s.step)"
            @click="goToStep(s.step)"
          >
            <div
              v-if="s.step > 1"
              class="absolute top-3.5 right-1/2 w-full h-0.5 -translate-y-1/2 -z-0"
              :class="s.step <= currentStep ? 'bg-[var(--color-primary)]' : 'bg-[var(--border-subtle)]'"
            />

            <div
              class="relative z-10 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all shadow-xs"
              :class="[
                s.step < currentStep
                  ? 'bg-[var(--color-primary)] text-white'
                  : s.step === currentStep
                    ? 'bg-[var(--color-primary)] text-white ring-4 ring-teal-100 dark:ring-teal-950/50'
                    : 'bg-[var(--bg-surface-subtle)] text-[var(--text-muted)] border border-[var(--border-subtle)]'
              ]"
            >
              <Check v-if="s.step < currentStep" class="w-3.5 h-3.5 stroke-[3]" />
              <span v-else>{{ s.step }}</span>
            </div>

            <span
              class="mt-1.5 text-xs font-medium hidden sm:block text-center whitespace-nowrap"
              :class="s.step === currentStep ? 'text-[var(--text-main)] font-bold' : 'text-[var(--text-muted)]'"
            >
              {{ s.title }}
            </span>
          </li>
        </ol>
      </nav>

      <!-- ══════════════════════════════════════════════════════════════ -->
      <!-- BƯỚC 1: Thông tin cơ bản -->
      <!-- ══════════════════════════════════════════════════════════════ -->
      <div v-show="currentStep === 2" class="space-y-4 rounded-md p-5 sm:p-6 border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xs">
        <div class="border-b border-[var(--border-subtle)] pb-3">
          <h2 class="text-base sm:text-lg font-bold text-[var(--text-main)]">Thông tin cơ bản</h2>
          <p class="text-xs text-[var(--text-muted)] mt-0.5">Thông tin có dấu * là bắt buộc. Với Di chuyển/Ăn uống, cần số liên lạc hoặc website để khách liên hệ.</p>
        </div>

        <!-- Tên dịch vụ -->
        <div class="space-y-1.5">
          <label for="field-name" class="block text-xs font-semibold text-[var(--text-main)]">
            Tên dịch vụ <span class="text-rose-500">*</span>
          </label>
          <input
            id="field-name"
              v-model="name"
            type="text"
            placeholder="Ví dụ: Tiệm sửa xe Bác Ba"
            class="w-full px-3.5 py-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#0F6E56] focus:ring-1 focus:ring-[#0F6E56] transition"
          />
          <p class="text-xs text-[var(--text-muted)]">Ít nhất 2 ký tự. Tên này sẽ hiển thị trên bản đồ.</p>
        </div>

        <!-- Số liên lạc -->
        <div class="space-y-1.5">
          <label for="field-phone" class="block text-xs font-semibold text-[var(--text-main)] flex items-center gap-1.5">
            <Phone class="w-3.5 h-3.5 text-[var(--text-main)]" />
            <span>Số liên lạc</span>
          </label>
          <input
            id="field-phone"
              v-model="phone"
            type="tel"
            placeholder="0901 234 567"
            class="w-full px-3.5 py-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-sm font-mono text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#0F6E56] focus:ring-1 focus:ring-[#0F6E56] transition"
          />
        </div>

        <!-- Website hoặc trang cá nhân -->
        <div class="space-y-1.5">
          <label for="field-website" class="block text-xs font-semibold text-[var(--text-main)] flex items-center gap-1.5">
            <Globe class="w-3.5 h-3.5 text-[var(--text-main)]" />
            <span>Website hoặc trang cá nhân</span>
          </label>
          <input
            id="field-website"
              v-model="website"
            type="url"
            placeholder="https://example.com"
            class="w-full px-3.5 py-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#0F6E56] focus:ring-1 focus:ring-[#0F6E56] transition"
          />
        </div>

        <!-- Mô tả -->
        <div class="space-y-1.5">
          <label for="field-description" class="block text-xs font-semibold text-[var(--text-main)] flex items-center gap-1.5">
            <FileText class="w-3.5 h-3.5 text-[var(--text-main)]" />
            <span>Mô tả</span>
          </label>
          <textarea
            id="field-description"
              v-model="description"
            rows="3"
            placeholder="Giới thiệu dịch vụ, thế mạnh nổi bật, khung giờ mở cửa..."
            class="w-full px-3.5 py-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#0F6E56] focus:ring-1 focus:ring-[#0F6E56] transition resize-none leading-relaxed"
          />
        </div>
      </div>

      <!-- ══════════════════════════════════════════════════════════════ -->
      <!-- BƯỚC 2: Loại hình dịch vụ & Cấu hình 4 tính năng -->
      <!-- ══════════════════════════════════════════════════════════════ -->
      <div v-if="currentStep === 2 && connectionGroup" class="rounded-md p-5 sm:p-6 border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <ConnectionProfileForm v-model="connectionDetails" :group="connectionGroup" @busy="connectionUploadBusy = $event" />
      </div>
      <div v-show="currentStep === 1" class="space-y-5 rounded-md p-5 sm:p-6 border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xs">
        <!-- SUB-BƯỚC 2a: Chọn Danh mục chính (Grid 2 cột cân đối) -->
        <template v-if="!selectedCategory">
          <div class="border-b border-[var(--border-subtle)] pb-3">
            <h2 class="text-base sm:text-lg font-bold text-[var(--text-main)]">Loại dịch vụ</h2>
            <p class="text-xs text-[var(--text-muted)] mt-0.5">Chọn Di chuyển hoặc Ăn uống để trải nghiệm mẫu hồ sơ kết nối địa phương.</p>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              v-for="cat in registrationCatalog"
              :key="cat.slug"
              type="button"
              @click="selectedCategory = cat; selectedType = null; serviceConfig = {}; connectionDetails = {}" :disabled="isEditMode"
              class="flex items-start gap-3.5 p-3.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] hover:border-[#0F6E56] hover:bg-teal-50/20 dark:hover:bg-teal-950/20 transition-all text-left cursor-pointer group shadow-2xs"
            >
              <!-- Icon danh mục chuyên nghiệp -->
              <div
                class="w-10 h-10 rounded-md flex items-center justify-center shrink-0 shadow-xs"
                style="background:var(--bg-surface);color:var(--text-muted)"
              >
                <component :is="iconMap[cat.iconName] || Store" class="w-5 h-5" />
              </div>

              <div class="flex-1 min-w-0">
                <div class="flex items-center justify-between">
                  <span class="font-bold text-sm text-[var(--text-main)] group-hover:text-[var(--text-main)] transition-colors truncate">
                    {{ cat.name }}
                  </span>
                  <span class="text-xs text-[var(--text-muted)] font-mono shrink-0">
                    {{ cat.types.length }} loại
                  </span>
                </div>

                <p class="text-xs text-[var(--text-muted)] mt-0.5 line-clamp-2 leading-relaxed">
                  {{ cat.description }}
                </p>
              </div>
            </button>
          </div>
        </template>

        <!-- SUB-BƯỚC 2b: Chọn Loại hình dịch vụ con -->
        <template v-else-if="!selectedType">
          <!-- NÚT TRỞ LẠI DANH SÁCH DANH MỤC TO RÕ RÀNG -->
          <div class="flex items-center justify-between pb-2 border-b border-[var(--border-subtle)]">
            <button
              type="button"
              @click="clearCategory" :disabled="isEditMode"
              class="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-xs font-semibold text-[var(--text-main)] hover:bg-teal-50 dark:hover:bg-teal-950/40 transition cursor-pointer"
            >
              <ArrowLeft class="w-3.5 h-3.5" />
              <span>Danh sách danh mục</span>
            </button>

            <div class="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
              <span>Danh mục:</span>
              <strong style="color:var(--text-main)">{{ selectedCategory.name }}</strong>
            </div>
          </div>

          <div>
            <h2 class="text-base sm:text-lg font-bold text-[var(--text-main)]">Chọn loại dịch vụ</h2>
            <p class="text-xs text-[var(--text-muted)] mt-0.5">Chọn loại dịch vụ bạn cung cấp.</p>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              v-for="type in selectedCategory.types"
              :key="type.slug"
              type="button"
              @click="selectType(type)"
              class="p-3.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] hover:border-[#0F6E56] hover:bg-teal-50/20 dark:hover:bg-teal-950/20 transition-all text-left cursor-pointer group"
            >
              <div class="flex items-center justify-between">
                <span class="font-bold text-sm text-[var(--text-main)] group-hover:text-[var(--text-main)] transition-colors">
                  {{ type.label }}
                </span>
                <ChevronRight class="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--text-main)] group-hover:translate-x-0.5 transition" />
              </div>

              <p class="text-xs text-[var(--text-muted)] mt-1 line-clamp-2 leading-relaxed">
                {{ type.description }}
              </p>

              <!-- Badge các tính năng hỗ trợ -->
              <div class="flex flex-wrap gap-1 mt-2.5">
                <span
                  v-for="mid in (connectionGroup ? [] : type.configModuleIds)"
                  :key="mid"
                  class="text-[9px] px-2 py-0.5 rounded-md font-medium bg-[var(--bg-surface)] text-[var(--text-muted)] border border-[var(--border-subtle)]"
                >
                  {{ mid === 'order_food' ? 'Đặt món' : mid === 'booking_service' ? 'Đặt dịch vụ' : mid === 'ride_hailing' ? 'Gọi xe' : 'Giao tận nơi' }}
                </span>
              </div>
            </button>
          </div>
        </template>

        <!-- SUB-BƯỚC 2c: Cấu hình 4 Tính năng độc lập (order_food, booking_service, ride_hailing, delivery) -->
        <template v-else>
          <!-- NÚT ĐIỀU HƯỚNG QUAY LẠI RÕ RÀNG -->
          <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
            <div class="flex items-center gap-2">
              <button
                type="button"
                @click="clearType" :disabled="isEditMode"
                class="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-xs font-semibold text-[var(--text-main)] hover:text-[var(--text-main)] hover:bg-teal-50 dark:hover:bg-teal-950/40 transition cursor-pointer"
              >
                <ArrowLeft class="w-3.5 h-3.5" />
                <span>Đổi loại hình</span>
              </button>

              <button
                type="button"
                @click="clearCategory" :disabled="isEditMode"
                class="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-xs font-semibold text-[var(--text-main)] hover:bg-teal-50 dark:hover:bg-teal-950/40 transition cursor-pointer"
              >
                <LayoutGrid class="w-3.5 h-3.5" />
                <span>Chọn lại danh mục</span>
              </button>
            </div>

            <div class="text-xs text-[var(--text-muted)]">
              <span>{{ selectedCategory.name }} / </span>
              <strong class="text-[var(--text-main)]">{{ selectedType.label }}</strong>
            </div>
          </div>

          <!-- Card xác nhận loại hình đã chọn -->
          <div
            class="p-3.5 rounded-md border flex items-center gap-3"
            style="border-color:var(--border-subtle);background:var(--bg-surface-subtle)"
          >
            <div
              class="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
              style="background:var(--bg-surface);color:var(--text-main)"
            >
              <component :is="iconMap[selectedCategory.iconName] || Store" class="w-4 h-4" />
            </div>
            <div class="min-w-0 flex-1">
              <div class="font-bold text-sm" style="color:var(--text-main)">
                {{ selectedType.label }}
              </div>
              <div class="text-xs text-[var(--text-muted)] line-clamp-1">
                {{ selectedType.description }}
              </div>
            </div>
          </div>

          <!-- DANH SÁCH 4 CẤU HÌNH TÍNH NĂNG ĐỘC LẬP -->
          <div v-if="!connectionGroup" class="space-y-3 pt-1">
            <div>
              <h3 class="text-sm font-bold flex items-center gap-1.5">
                <Layers class="w-4 h-4 text-[var(--text-main)]" />
                <span>Tính năng cung cấp</span>
              </h3>
              <p class="text-xs text-[var(--text-muted)] mt-0.5">
                Chọn tính năng bạn muốn cung cấp. Có thể thay đổi sau.
              </p>
            </div>

            <div class="space-y-2.5">
              <div
                v-for="mod in activeModules"
                :key="mod.id"
                class="p-3.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] flex items-center justify-between gap-4 transition hover:border-[var(--border-strong)]"
              >
                <div class="flex items-start gap-3 min-w-0">
                  <div class="w-8 h-8 rounded-md bg-teal-50 dark:bg-teal-950/40 text-[var(--text-main)] dark:text-teal-400 flex items-center justify-center shrink-0 mt-0.5">
                    <component :is="iconMap[mod.iconName] || Layers" class="w-4 h-4" />
                  </div>

                  <div class="min-w-0">
                    <div class="text-sm font-semibold text-[var(--text-main)]">
                      {{ mod.label }}
                    </div>
                    <div class="text-xs text-[var(--text-muted)] leading-relaxed mt-0.5">
                      {{ mod.description }}
                    </div>
                  </div>
                </div>

                <!-- Toggle switch chuẩn Tailwind không lệch vỡ -->
                <button
                  type="button"
                  role="switch"
                  :aria-checked="!!serviceConfig[mod.id]"
                  :aria-label="mod.label"
                  @click="toggleConfig(mod.id)"
                  class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none"
                  :class="serviceConfig[mod.id] ? 'bg-[var(--color-primary)]' : 'bg-gray-300 dark:bg-gray-700'"
                >
                  <span
                    class="pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out"
                    :class="serviceConfig[mod.id] ? 'translate-x-5' : 'translate-x-0'"
                  />
                </button>
              </div>
            </div>
          </div>
        </template>
      </div>

      <!-- ══════════════════════════════════════════════════════════════ -->
      <!-- BƯỚC 3: Vị trí & Bản đồ Ghim Marker chuẩn xác -->
      <!-- ══════════════════════════════════════════════════════════════ -->
      <div v-show="currentStep === 3" class="space-y-4 rounded-md p-5 sm:p-6 border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xs">
        <div class="border-b border-[var(--border-subtle)] pb-3">
          <h2 class="text-base sm:text-lg font-bold text-[var(--text-main)]">Vị trí dịch vụ</h2>
          <p class="text-xs text-[var(--text-muted)] mt-0.5">Tìm địa chỉ hoặc kéo ghim trên bản đồ.</p>
        </div>

        <!-- Lựa chọn hình thức: Cố định / Di động -->
        <div class="grid grid-cols-2 gap-2 p-1 bg-[var(--bg-surface-subtle)] rounded-md border border-[var(--border-subtle)]">
          <button
            type="button"
            :aria-pressed="locationTab === 'fixed'"
            @click="switchLocationTab('fixed')"
            class="py-2 px-3 rounded-md text-sm font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer"
            :class="locationTab === 'fixed'
              ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-xs border border-[var(--border-subtle)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'"
          >
            <MapPin class="w-4 h-4" />
            <span>Địa điểm cố định</span>
          </button>

          <button
            type="button"
            :aria-pressed="locationTab === 'mobile'"
            @click="switchLocationTab('mobile')"
            class="py-2 px-3 rounded-md text-sm font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer"
            :class="locationTab === 'mobile'
              ? 'bg-[var(--bg-surface)] text-[var(--text-main)] shadow-xs border border-[var(--border-subtle)]'
              : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'"
          >
            <Navigation class="w-4 h-4" />
            <span>Lưu động</span>
          </button>
        </div>

        <!-- Trạng thái Cố định: Bản đồ + Autocomplete (v-show giữ nguyên DOM không unmount) -->
        <div v-show="locationTab === 'fixed'" class="space-y-4">
          <!-- Input địa chỉ kèm nút GPS -->
          <div class="space-y-1">
            <label for="field-address" class="block text-xs font-semibold text-[var(--text-main)]">
              Địa chỉ cơ sở <span class="text-rose-500">*</span>
            </label>

            <div class="relative">
              <Search class="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)] pointer-events-none" />
              <input
                id="field-address"
              v-model="address"
                @input="onAddressInput"
                @focus="showDropdown = addressSuggestions.length > 0"
                @blur="hideDropdown"
                type="text"
                placeholder="Tìm địa chỉ"
                class="w-full pl-10 pr-24 py-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#0F6E56] focus:ring-1 focus:ring-[#0F6E56] transition"
              />

              <div class="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                <Loader2 v-if="isSearching || isSyncingMap" class="w-4 h-4 animate-spin text-[var(--text-main)]" />
                <button
                  type="button"
                  @click="locateMe"
                  :disabled="isLocating"
                  class="flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold text-[var(--text-main)] bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100 dark:hover:bg-teal-900/60 transition cursor-pointer disabled:opacity-50"
                  title="Lấy vị trí GPS hiện tại của thiết bị"
                >
                  <Loader2 v-if="isLocating" class="w-3 h-3 animate-spin" />
                  <Navigation v-else class="w-3 h-3" />
                  <span>GPS</span>
                </button>
              </div>

              <!-- Dropdown danh sách gợi ý địa chỉ -->
              <div
                v-if="showDropdown && addressSuggestions.length"
                class="absolute top-full left-0 right-0 mt-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl z-20 overflow-hidden divide-y divide-[var(--border-subtle)]"
              >
                <button
                  v-for="p in addressSuggestions"
                  :key="p.place_id"
                  type="button"
                  @mousedown.prevent="pickSuggestion(p)"
                  class="w-full px-3.5 py-2.5 text-left text-xs hover:bg-[var(--bg-surface-subtle)] transition flex items-center gap-2 cursor-pointer"
                >
                  <MapPin class="w-3.5 h-3.5 text-[var(--text-main)] shrink-0" />
                  <span class="truncate">{{ p.description }}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- BẢN ĐỒ GOONGJS MINI CÓ MARKER GHIM VỊ TRÍ CHUẨN XÁC -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span class="flex items-center gap-1">
                <MapPin class="w-3 h-3 text-[var(--text-main)]" />
                Chọn vị trí trên bản đồ
              </span>
              <span v-if="latitude && longitude" class="font-mono text-xs">
                {{ latitude.toFixed(5) }}, {{ longitude.toFixed(5) }}
              </span>
            </div>

            <div class="relative rounded-md overflow-hidden border border-[var(--border-subtle)] shadow-inner h-64 sm:h-72 bg-gray-100 dark:bg-gray-900">
              <div ref="mapContainer" class="w-full h-full" />

              <!-- Thông báo lỗi bản đồ nếu có -->
              <div
                v-if="mapError"
                class="absolute inset-0 bg-[var(--bg-surface)] flex flex-col items-center justify-center p-4 text-center z-10"
              >
                <p class="text-xs text-rose-600 mb-2">{{ mapError }}</p>
                <button
                  type="button"
                  @click="mapError = null; initMap()"
                  class="px-3 py-1.5 rounded-md text-xs font-semibold bg-[var(--color-primary)] text-white cursor-pointer"
                >
                  Thử lại
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Trạng thái Di động: Thiết lập tọa độ khởi tạo / cuối cùng -->
        <div v-show="locationTab === 'mobile'" class="p-5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs space-y-4 shadow-xs">
          <div class="flex items-start justify-between gap-3">
            <div class="space-y-1">
              <div class="flex items-center gap-2 font-bold text-sm text-[var(--text-main)]">
                <Navigation class="w-4 h-4 text-[var(--text-main)]" />
                <span>Dịch vụ lưu động</span>
              </div>
              <p class="text-[var(--text-muted)] text-xs leading-relaxed">
                Lấy vị trí hiện tại để đặt điểm bắt đầu cho dịch vụ.
              </p>
            </div>

            <button
              type="button"
              @click="locateMe"
              :disabled="isLocating"
              class="shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold text-[var(--text-main)] bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800 transition cursor-pointer disabled:opacity-50"
            >
              <Loader2 v-if="isLocating" class="w-3.5 h-3.5 animate-spin" />
              <Navigation v-else class="w-3.5 h-3.5" />
              <span>{{ isLocating ? 'Đang định vị...' : 'Lấy vị trí GPS' }}</span>
            </button>
          </div>

          <!-- Thông tin tọa độ khởi tạo -->
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-md bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)]">
            <div class="space-y-1">
              <span class="text-xs font-medium text-[var(--text-muted)]">Vị trí hiện tại</span>
              <div class="flex items-center gap-2 font-mono text-xs font-bold text-[var(--text-main)]">
                <span v-if="latitude && longitude" class="px-2 py-1 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-teal-700 dark:text-teal-300">
                  {{ latitude.toFixed(6) }}, {{ longitude.toFixed(6) }}
                </span>
                <span v-else class="text-rose-500 font-normal text-xs">
                  Chưa xác định tọa độ. Vui lòng bấm "Lấy vị trí GPS".
                </span>
              </div>
            </div>

            <div class="space-y-1">
              <span class="text-xs font-medium text-[var(--text-muted)]">Khu vực hoạt động</span>
              <input
                v-model="address"
                aria-label="Khu vực hoạt động"
                type="text"
                placeholder="VD: Dịch vụ lưu động - Khu vực Ninh Kiều, Cần Thơ..."
                class="w-full px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[#0F6E56]"
              />
            </div>
          </div>

          <div class="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <span class="w-1.5 h-1.5 rounded-full bg-teal-500 shrink-0"></span>
            <span>Sau khi được duyệt, bạn có thể chia sẻ vị trí dịch vụ trên bản đồ.</span>
          </div>
        </div>
      </div>

      <!-- ══════════════════════════════════════════════════════════════ -->
      <!-- BƯỚC 4: Thẻ dịch vụ thực tế & Hoàn tất -->
      <!-- ══════════════════════════════════════════════════════════════ -->
      <div v-show="currentStep === 4" class="space-y-4">
        <div class="p-5 rounded-md bg-[var(--bg-surface)]"><ConnectionFacts :details="connectionDetails" /></div>
        <!-- Tiêu đề bước -->
        <div class="rounded-md p-5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xs flex items-center justify-between">
          <div>
            <h2 class="text-base sm:text-lg font-bold text-[var(--text-main)]">Kiểm tra thông tin</h2>
            <p class="text-xs text-[var(--text-muted)] mt-0.5">
              Chọn ảnh bìa và ảnh đại diện cho dịch vụ.
            </p>
          </div>
        </div>

        <!-- Hidden file inputs -->
        <input
          ref="avatarInputRef"
          type="file"
          accept="image/*"
          class="hidden"
          @change="handleAvatarChange"
        />
        <input
          ref="coverInputRef"
          type="file"
          accept="image/*"
          class="hidden"
          @change="handleCoverChange"
        />

        <!-- ── THẺ DỊCH VỤ THỰC TẾ (REAL SERVICE CARD) ── -->
        <div class="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden shadow-sm transition">
          <!-- 1. ẢNH BÌA COVER (Clickable to upload) -->
          <div
            role="button" tabindex="0" aria-label="Đổi ảnh bìa"
            @keydown.enter.prevent="coverInputRef?.click()"
            @keydown.space.prevent="coverInputRef?.click()"
            @click="coverInputRef?.click()"
            class="relative w-full h-44 sm:h-52 bg-slate-900 overflow-hidden cursor-pointer group select-none"
            title="Bấm để thay đổi ảnh bìa"
          >
            <!-- Hình ảnh bìa -->
            <img
              v-if="effectiveCover"
              :src="effectiveCover"
              alt="Ảnh bìa cơ sở"
              class="w-full h-full object-cover object-center  transition duration-300 filter brightness-90 group-hover:brightness-80"
            />
            <div
              v-else
              class="w-full h-full flex flex-col items-center justify-center text-slate-400 bg-slate-800/80"
            >
              <UploadCloud class="w-8 h-8 mb-1" />
              <span class="text-xs font-medium">Bấm để tải ảnh bìa lên</span>
            </div>



            <!-- Badges góc trên bên trái -->
            <div class="absolute top-3 left-3 flex flex-wrap items-center gap-1.5 z-10 pointer-events-none">
              <!-- Danh mục -->
              <span
                v-if="selectedCategory"
                class="preview-tag"
              >
                <component :is="iconMap[selectedCategory.iconName] || Store" class="w-3.5 h-3.5" />
                <span>{{ selectedCategory.name }}</span>
              </span>

              <!-- Trạng thái chờ kiểm duyệt -->
              <span class="preview-tag">

                <span>Cần xét duyệt sau khi gửi</span>
              </span>
            </div>

            <!-- Gợi ý ở tâm khi hover vào cover -->
            <div class="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition duration-200 pointer-events-none">
              <div class="px-3 py-1.5 rounded-md bg-black/75  text-white text-xs font-medium flex items-center gap-1.5 border border-white/15 shadow-xl">
                <Loader2 v-if="isUploadingCover" class="w-3.5 h-3.5 animate-spin text-teal-400" />
                <Camera v-else class="w-3.5 h-3.5 text-teal-400" />
                <span>{{ isUploadingCover ? 'Đang tải lên...' : 'Bấm để đổi ảnh bìa' }}</span>
              </div>
            </div>
          </div>

          <!-- 2. PHẦN NỘI DUNG THẺ THỰC TẾ -->
          <div class="p-4 sm:p-5 pt-0">
            <!-- Hàng Avatar nổi (Avatar tròn, bấm để đổi) -->
            <div class="flex items-end justify-between -mt-10 sm:-mt-12 mb-3 relative z-10">
              <div
                role="button" tabindex="0" aria-label="Đổi ảnh đại diện"
            @keydown.enter.prevent="avatarInputRef?.click()"
            @keydown.space.prevent="avatarInputRef?.click()"
            @click="avatarInputRef?.click()"
                class="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden border-3 border-[var(--bg-surface)] shadow-md bg-[var(--bg-surface-subtle)] cursor-pointer group shrink-0 select-none"
                title="Bấm để thay đổi ảnh đại diện"
              >
                <img
                  v-if="effectiveAvatar"
                  :src="effectiveAvatar"
                  alt="Ảnh đại diện"
                  class="w-full h-full object-cover object-center  transition rounded-full"
                />
                <div v-else class="w-full h-full flex items-center justify-center text-[var(--text-muted)]">
                  <Store class="w-7 h-7" />
                </div>

                <!-- Overlay camera khi hover -->
                <div class="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition rounded-full flex flex-col items-center justify-center text-white text-xs font-bold gap-0.5">
                  <Loader2 v-if="isUploadingAvatar" class="w-4 h-4 animate-spin text-teal-400" />
                  <template v-else>
                    <Camera class="w-4 h-4" />
                    <span>Đổi ảnh</span>
                  </template>
                </div>

                <!-- Badge camera góc dưới avatar khi chưa hover -->
                <div class="absolute bottom-0 right-0 w-5 h-5 rounded-full bg-black/70 group-hover:hidden text-white flex items-center justify-center shadow-xs border border-white/20">
                  <Camera class="w-2.5 h-2.5" />
                </div>
              </div>
            </div>

            <!-- Header thông tin: Bên trái là Tên & Danh mục, Bên phải là Đánh giá 5.0 sao -->
            <div class="flex items-start justify-between gap-3 pt-1">
              <div class="min-w-0 flex-1">
                <h3 class="text-base sm:text-lg font-bold text-[var(--text-main)] truncate">
                  {{ name || 'Tên dịch vụ chưa đặt' }}
                </h3>
                <p class="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                  <span v-if="selectedType" class="text-[var(--text-main)] font-medium">{{ selectedType.label }}</span>
                  <span v-if="selectedType && selectedCategory" class="mx-1.5 opacity-40">•</span>
                  <span v-if="selectedCategory">{{ selectedCategory.name }}</span>
                </p>
              </div>
            </div>

            <!-- Thông tin rút gọn tinh tế (Địa chỉ, Số điện thoại) -->
            <div class="mt-3 pt-2.5 border-t border-[var(--border-subtle)] space-y-1.5 text-xs text-[var(--text-muted)]">
              <!-- Địa chỉ -->
              <div class="flex items-center gap-2 truncate text-[var(--text-main)]">
                <MapPin class="w-3.5 h-3.5 text-[var(--text-main)] shrink-0" />
                <span class="truncate">
                  {{ locationTab === 'mobile' ? 'Dịch vụ lưu động / Di chuyển linh hoạt' : (address || 'Chưa thiết lập địa chỉ') }}
                </span>
              </div>

              <!-- Hotline liên hệ (nếu có) -->
              <div v-if="phone" class="flex items-center gap-2 font-mono text-[var(--text-main)]">
                <Phone class="w-3.5 h-3.5 text-[var(--text-main)] shrink-0" />
                <span>{{ phone }}</span>
              </div>
            </div>

            <!-- Các tính năng dịch vụ đã bật (Chips) nếu có -->
            <div
              v-if="Object.keys(serviceConfig).some(k => serviceConfig[k])"
              class="flex flex-wrap gap-1.5 mt-3 pt-2.5 border-t border-[var(--border-subtle)]"
            >
              <template v-for="(enabled, key) in serviceConfig" :key="key">
                <span
                  v-if="enabled"
                  class="text-xs px-2 py-0.5 rounded-md font-medium bg-teal-50 dark:bg-teal-950/40 text-[var(--text-main)] dark:text-teal-300 border border-teal-200 dark:border-teal-900/50 flex items-center gap-1"
                >
                  <Check class="w-2.5 h-2.5 stroke-[2.5]" />
                  <span>{{ key === 'order_food' ? 'Đặt món trực tuyến' : key === 'booking_service' ? 'Đặt hẹn dịch vụ' : key === 'ride_hailing' ? 'Gọi xe đưa đón' : 'Giao hàng tận nơi' }}</span>
                </span>
              </template>
            </div>
          </div>
        </div>

        <!-- Thông báo lỗi / thành công -->
        <div v-if="errorMsg" role="alert" class="p-3 rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-xs text-rose-700 dark:text-rose-300">
          {{ errorMsg }}
        </div>
        <div v-if="successMsg" role="status" class="p-3 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 class="w-4 h-4 shrink-0" />
          <span>{{ successMsg }}</span>
        </div>
      </div>

      <!-- ══════════════════════════════════════════════════════════════ -->
      <!-- THANH ĐIỀU HƯỚNG TRƯỚC / TIẾP THEO -->
      <!-- ══════════════════════════════════════════════════════════════ -->
      <div class="flex items-center justify-between pt-2">
        <!-- Nút "Trước" (thông minh theo sub-step) -->
        <button
          v-if="currentStep > 1 || (currentStep === 2 && (selectedCategory || selectedType))"
          type="button"
          @click="goPrev"
          class="flex items-center gap-1.5 px-4 py-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm font-semibold text-[var(--text-main)] hover:bg-[var(--bg-surface-subtle)] transition cursor-pointer"
        >
          <ArrowLeft class="w-4 h-4" />
          <span>Trước</span>
        </button>
        <div v-else />

        <!-- Nút "Tiếp theo" / "Gửi đăng ký" -->
        <button
          v-if="currentStep < TOTAL_STEPS"
          type="button"
          @click="goNext"
          :disabled="!canGoNext"
          class="flex items-center gap-1.5 px-6 py-2.5 rounded-md text-sm font-bold text-white bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)]  transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-xs"
        >
          <span>Tiếp theo</span>
          <ArrowRight class="w-4 h-4" />
        </button>

        <button
          v-else
          type="button"
          @click="handleSubmit"
          :disabled="isSubmitting"
          class="flex items-center gap-1.5 px-6 py-2.5 rounded-md text-sm font-bold text-white bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)]  transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-xs"
        >
          <Loader2 v-if="isSubmitting" class="w-4 h-4 animate-spin" />
          <Check v-else class="w-4 h-4" />
          <span>{{ isSubmitting ? 'Đang lưu...' : (isEditMode ? 'Lưu thay đổi' : 'Gửi đăng ký') }}</span>
        </button>
      </div>
    </main>

    <!-- Custom Modal Thông báo / Xác nhận hành động -->
    <ActionModal
      :is-open="modalState.isOpen"
      :type="modalState.type"
      :title="modalState.title"
      :message="modalState.message"
      :confirm-text="modalState.confirmText"
      :cancel-text="modalState.cancelText"
      :is-loading="modalState.isLoading"
      @confirm="handleModalConfirm"
      @cancel="modalState.isOpen = false"
      @close="modalState.isOpen = false"
    />
  </div>
</template>

<style scoped>
/* Ghim vị trí cắm cố định vững chãi trên bản đồ GoongJS */
:deep(.loca-map-pin-fixed) {
  pointer-events: none;
  user-select: none;
}
</style>

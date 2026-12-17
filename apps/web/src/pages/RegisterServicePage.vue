<script setup lang="ts">
import { hideBasemapPois } from '../utils/basemap'
import '../ui/styles/account-pages.css'
import '../ui/components/connection/config.css'
import ScheduleLanguages from '../ui/components/connection/ScheduleLanguages.vue'
import ConnectionProfileForm from '../ui/components/ConnectionProfileForm.vue'
import ConnectionFacts from '../ui/components/ConnectionFacts.vue'
import FieldHelp from '../ui/components/FieldHelp.vue'
import { buildRegistrationCatalog, profileKindFor } from '../utils/registration-catalog'
import { validateGeneralInfo } from '../utils/service-registration-validation'
import { toastError } from '../utils/toast'
import { upgradeDetails } from '../ui/components/connection/options'
/**
 * RegisterServicePage.vue — Trang đăng ký dịch vụ chuẩn hóa LOCA
 * Wizard 5 bước:
 *   1. Chọn danh mục và loại dịch vụ
 *   2. Thông tin chung
 *   3. Cấu hình riêng theo danh mục
 *   4. Vị trí dịch vụ
 *   5. Hình ảnh và kiểm tra thông tin
 */
import { ref, computed, watch, onMounted, onBeforeUnmount, markRaw, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  X,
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
  Camera,
  Trash2,
} from 'lucide-vue-next'
import { useAuthStore } from '@/store/auth'
import { api } from '@/services/api'
import ActionModal from '@/ui/components/ActionModal.vue'
import { serviceApiService, type ServiceCategory as ApiCategory } from '@/services/service.service'
import {
  type ServiceCategory,
  type ServiceType,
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
  action?: 'submit-success' | 'delete-confirm' | 'cancel-revision-confirm' | 'delete-success'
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
const TOTAL_STEPS = 5
const isSubmitting = ref(false)
const errorMsg = ref<string | null>(null)
const successMsg = ref<string | null>(null)

const STEPS = [
  { step: 1, title: 'Chọn loại dịch vụ', desc: 'Danh mục & loại hình' },
  { step: 2, title: 'Thông tin chung', desc: 'Tên, liên hệ & giới thiệu' },
  { step: 3, title: 'Vị trí dịch vụ', desc: 'Cố định hoặc Di động' },
  { step: 4, title: 'Cấu hình dịch vụ', desc: 'Cách vận hành & thông tin phục vụ' },
  { step: 5, title: 'Kiểm tra thông tin', desc: 'Ảnh bìa & thương hiệu' },
]

// ─── Bước 1: Thông tin cơ bản ────────────────────────────────────────────────

const name = ref('')
const description = ref('')
const phone = ref('')
const website = ref('')

// ─── Bước 2: Danh mục → Loại hình → Cấu hình ────────────────────────────────

/** Active taxonomy and profile metadata are supplied by the API. */
const apiCategories = ref<ApiCategory[]>([])
const isLoadingCategories = ref(false)
const registrationCatalog = computed(() => buildRegistrationCatalog(apiCategories.value, isEditMode.value))

/** Selected API category, enriched only with display presets. */
const selectedCategory = ref<ServiceCategory | null>(null)
/** Loại hình dịch vụ con đang chọn */
const selectedType = ref<ServiceType | null>(null)
/** Profile information is separate from operational capability opt-in. */
const connectionDetails = ref<Record<string, any>>({})
const connectionUploadBusy = ref(false)
const connectionGroup = computed(() => {
  if (!selectedCategory.value) return null
  const kind = profileKindFor(selectedCategory.value, selectedType.value ?? undefined)
  return kind === 'generic' ? null : kind
})

const isAssistance = computed(() => selectedCategory.value?.slug === 'sua-chua-cuu-ho')
const hasRideModule = computed(() => selectedType.value?.configModuleIds?.some(code => ['ride_hailing','technical_assistance'].includes(code)) === true)
const isTwoWayConnection = computed(() => hasRideModule.value || selectedCategory.value?.slug === 'van-tai')
const capacitySummary = computed(() => {
  if (hasRideModule.value) {
    return {
      title: isAssistance.value
        ? 'Tiếp nhận đồng thời: 1 yêu cầu hỗ trợ mỗi lần (tự động)'
        : 'Tiếp nhận đồng thời: 1 chuyến kết nối mỗi lần (tự động)',
      desc: 'Loại hình kết nối 2 phía chỉ ghép 1 khách với 1 kênh xử lý trực tiếp tại một thời điểm để tránh trùng lịch và kẹt trạng thái.',
    }
  }
  if (selectedCategory.value?.slug === 'van-tai') {
    return {
      title: 'Tiếp nhận đồng thời: 1 đơn giao nhận trực tiếp mỗi lần (tự động)',
      desc: 'Dịch vụ vận chuyển kết nối 2 phía được khóa tự động 1 phiên xử lý đồng thời trong suốt quá trình nhận và giao.',
    }
  }
  return {
    title: 'Tiếp nhận đồng thời: Không giới hạn lượt đặt trước',
    desc: 'Khách hàng có thể gửi nhiều đơn đặt trước cùng lúc cho đến khi bạn tạm dừng hoặc tắt trực tuyến dịch vụ.',
  }
})

function syncAutoCapacity() {
  if (hasRideModule.value) {
    connectionDetails.value = { ...connectionDetails.value, rideCapacity: 1 }
  } else if (connectionDetails.value.rideCapacity !== undefined) {
    const next = { ...connectionDetails.value }
    delete next.rideCapacity
    connectionDetails.value = next
  }
}

/** UUID danh mục từ backend (để gửi lên API) */
const selectedCategoryApiId = computed(() => {
  if (!selectedCategory.value) return ''
  const found = apiCategories.value.find((c) => c.slug === selectedCategory.value!.slug)
  return found?.id ?? ''
})

/** Select a type and prepare only its compatible profile renderer. */
function selectType(type: ServiceType) {
  showTypeErrors.value = false
  if (selectedType.value?.slug !== type.slug) connectionDetails.value = {}
  selectedType.value = type
  if (connectionGroup.value) {
    connectionDetails.value = upgradeDetails(connectionDetails.value,connectionGroup.value)
    const defaultVehicle:Record<string,string>={'di-chuyen-xe-om':'motorbike','di-chuyen-taxi':'taxi','di-chuyen-xe-buyt':'bus','di-chuyen-tau-thuyen':'boat'}
    if(!connectionDetails.value.vehicleType && defaultVehicle[type.slug]) connectionDetails.value.vehicleType=defaultVehicle[type.slug]
    locationTab.value = type.allowedLocationTypes?.length===1 ? type.allowedLocationTypes[0]! : connectionGroup.value === 'transport' ? 'mobile' : 'fixed'
  } else if (selectedCategory.value?.slug === 'sua-chua-cuu-ho') {
    const allowed = type.allowedLocationTypes ?? selectedCategory.value.allowedLocationTypes
    if (allowed?.length === 1) locationTab.value = allowed[0]!
  }
  syncAutoCapacity()
  errorMsg.value = null
}

function setBusinessType(value:string){if(connectionGroup.value)connectionDetails.value={...upgradeDetails(connectionDetails.value,connectionGroup.value),businessType:value}}

/** Quay lại danh sách danh mục */
function clearCategory() {
  showTypeErrors.value = false
  errorMsg.value = null
  selectedCategory.value = null
  selectedType.value = null
}

/** Quay lại chọn loại hình con */
function clearType() {
  showTypeErrors.value = false
  errorMsg.value = null
  selectedType.value = null
}

// ─── Bước 3: Vị trí & Bản đồ ────────────────────────────────────────────────

const locationTab = ref<'fixed' | 'mobile'>('fixed')
const allowedLocations=computed<('fixed'|'mobile')[]>(()=>selectedType.value?.allowedLocationTypes ?? selectedCategory.value?.allowedLocationTypes ?? ['fixed','mobile'])
const mobileLocationConfirmed = ref(false)
const gpsFailed = ref(false)
const showConfigErrors = ref(false)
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
  coverPreview.value || coverImageUrl.value || '',
)
const effectiveAvatar = computed(() =>
  avatarPreview.value || avatarUrl.value || '',
)

// ─── Validation từng bước ────────────────────────────────────────────────────

const showTypeErrors = ref(false)
const showGeneralErrors = ref(false)
const showLocationErrors = ref(false)
const generalErrors = computed(() =>
  validateGeneralInfo({
    name: name.value,
    phone: phone.value,
    website: website.value,
    requireContact: Boolean(
      connectionGroup.value || hasRideModule.value || isAssistance.value,
    ),
  }),
)
const step2Valid = computed(() => !!selectedCategory.value && !!selectedType.value)
const step3Valid = computed(() => {
  if (locationTab.value === 'fixed') {
    return address.value.trim().length >= 3 && latitude.value !== 0 && longitude.value !== 0
  }
  if (isEditMode.value) {
    return true
  }
  // Mô hình lưu động: Bắt buộc dùng tọa độ vị trí hiện tại làm điểm khởi tạo (không được để trống / bằng 0)
  return mobileLocationConfirmed.value && latitude.value !== 0 && longitude.value !== 0
})
const canGoNext = computed(() => !connectionUploadBusy.value && !isSubmitting.value)

function validateScheduleError(schedule: any): string | null {
  if (!schedule) return null
  const opens = String(schedule.opensAt || '').trim()
  const closes = String(schedule.closesAt || '').trim()
  const hasDays = Array.isArray(schedule.days) && schedule.days.length > 0
  if (!hasDays && !opens && !closes) return null
  if (!hasDays) return 'Chọn ít nhất một ngày hoạt động cho lịch phục vụ.'
  if ((opens && !closes) || (!opens && closes)) {
    return 'Chọn đủ giờ bắt đầu và kết thúc, hoặc để trống cả hai để phục vụ cả ngày (24h).'
  }
  if (opens && closes && opens === closes) {
    return 'Giờ bắt đầu và giờ kết thúc cần khác nhau, hoặc dùng Cả ngày (24h).'
  }
  return null
}

function validateConfigStep(): string | null {
  const d = connectionDetails.value
  if ((d.businessType || '').length > 200) return 'Chuyên môn / loại hình cụ thể tối đa 200 ký tự.'
  if ((d.notes || '').length > 1000) return 'Lưu ý tối đa 1.000 ký tự. Vui lòng rút gọn nội dung.'
  const schedErr = validateScheduleError(d.schedule)
  if (schedErr) return schedErr

  if (!connectionGroup.value) return null
  if (connectionGroup.value === 'transport' && locationTab.value === 'mobile' && !d.movementPattern) {
    return 'Chọn cách vận hành: Di động, Lộ trình hoặc Tuyến.'
  }
  if (d.movementPattern === 'line' && (!d.serviceRoute?.stops?.length || d.serviceRoute.stops.some((s: any) => !s.label?.trim()))) {
    return 'Đánh dấu ít nhất một điểm dừng và nhập tên điểm dừng.'
  }
  if (d.serviceAreaMode === 'route' && (!d.serviceRoute?.geometry || (d.serviceRoute?.waypoints?.length ?? 0) < 2)) {
    return 'Chọn ít nhất 2 điểm và chờ tính tuyến thành công trước khi tiếp tục, hoặc chuyển sang nhập thủ công.'
  }
  if (d.group === 'food' && (d.menu || []).some((m: any) => !m.name?.trim() || (m.price != null && (!Number.isFinite(m.price) || m.price < 0 || m.price > 1000000000)))) {
    return 'Mỗi món cần tên và giá hợp lệ nếu có. Giá có thể để trống.'
  }
  const tariff = ['deliveryBasePrice', 'deliveryBaseDistanceKm', 'deliveryExtraPricePerKm']
  if (tariff.some(k => d[k] != null) && (!tariff.every(k => typeof d[k] === 'number' && Number.isFinite(d[k]) && d[k] >= 0) || d.deliveryBaseDistanceKm <= 0)) {
    return 'Nhập đủ ba trường giá giao hàng; số km phải lớn hơn 0, giá không âm.'
  }
  if ((d.priceFrom != null || d.priceTo != null) && !d.priceUnit?.trim()) {
    return 'Nhập đơn vị cho giá tham khảo.'
  }
  if (d.priceFrom != null && d.priceTo != null && d.priceTo < d.priceFrom) {
    return 'Giá tối đa phải lớn hơn hoặc bằng giá tối thiểu.'
  }
  if (d.seats != null && (!Number.isInteger(d.seats) || d.seats < 1 || d.seats > 60)) {
    return 'Số khách phục vụ từ 1 đến 60.'
  }
  return null
}

watch(generalErrors, (next) => {
  if (currentStep.value === 2 && next.valid) {
    errorMsg.value = null
  }
})
watch(step3Valid, (valid) => {
  if (currentStep.value === 3 && valid) {
    showLocationErrors.value = false
    errorMsg.value = null
  }
})

// ─── Điều hướng Wizard ───────────────────────────────────────────────────────

function reportStepError(message: string, title = 'Vui lòng kiểm tra lại') {
  errorMsg.value = message
  toastError(message, title)
}

function validateStep(stepNum: number): boolean {
  if (stepNum === 1) {
    showTypeErrors.value = true
    if (!step2Valid.value) {
      reportStepError(
        !selectedCategory.value ? 'Vui lòng chọn danh mục dịch vụ trước khi tiếp tục.' : 'Vui lòng chọn loại dịch vụ cụ thể trước khi tiếp tục.',
        'Bước 1 · Chọn loại dịch vụ',
      )
      return false
    }
  }
  if (stepNum === 2) {
    showGeneralErrors.value = true
    if (!generalErrors.value.valid) {
      reportStepError(
        generalErrors.value.summary || 'Vui lòng điền đầy đủ thông tin bắt buộc.',
        'Bước 2 · Thông tin chung',
      )
      return false
    }
  }
  if (stepNum === 3) {
    showLocationErrors.value = true
    if (!step3Valid.value) {
      reportStepError(
        locationTab.value === 'fixed'
          ? 'Vui lòng nhập hoặc chọn địa chỉ cơ sở hợp lệ trên bản đồ (ít nhất 3 ký tự).'
          : 'Vui lòng bấm Lấy vị trí GPS để xác minh tọa độ cho dịch vụ lưu động.',
        'Bước 3 · Vị trí dịch vụ',
      )
      return false
    }
  }
  if (stepNum === 4) {
    showConfigErrors.value = true
    const configErr = validateConfigStep()
    if (configErr) {
      reportStepError(configErr, 'Bước 4 · Cấu hình dịch vụ')
      return false
    }
  }
  return true
}

function goNext() {
  if (!canGoNext.value) return
  if (!validateStep(currentStep.value)) return
  errorMsg.value = null
  if (currentStep.value < TOTAL_STEPS) {
    currentStep.value++
    if (currentStep.value === 3) {
      setTimeout(() => {
        if (locationTab.value === 'fixed') initMap()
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
    if (currentStep.value === 3 && locationTab.value === 'fixed') {
      nextTick(() => {
        if (!mapInstance) initMap()
        else mapInstance.resize()
      })
    }
  }
}

function goToStep(step: number) {
  if (connectionUploadBusy.value || isSubmitting.value) return
  if (step < currentStep.value) {
    errorMsg.value = null
    currentStep.value = step
    if (step === 3 && locationTab.value === 'fixed') {
      nextTick(() => {
        if (!mapInstance) initMap()
        else mapInstance.resize()
      })
    }
  } else if (step === currentStep.value + 1) {
    goNext()
  }
}

function switchLocationTab(tab: 'fixed' | 'mobile') {
  if (!allowedLocations.value.includes(tab)) {
    errorMsg.value = 'Loại dịch vụ này chỉ đăng ký Di động.'
    toastError(errorMsg.value)
    return
  }
  if (tab === 'fixed' && (connectionDetails.value.serviceRoute || connectionDetails.value.movementPattern)) {
    errorMsg.value = 'Bỏ cấu hình di chuyển ở bước Cấu hình dịch vụ trước khi chuyển sang Cố định.'
    toastError(errorMsg.value)
    return
  }
  showLocationErrors.value = false
  errorMsg.value = null
  locationTab.value = tab
  if (tab === 'fixed') {
    nextTick(() => {
      if (!mapInstance) {
        initMap()
      } else {
        mapInstance.resize()
      }
    })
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
      hideBasemapPois(mapInstance)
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
  if (isLocating.value) return
  const forMobile = locationTab.value === 'mobile'
  gpsFailed.value = false
  if (forMobile) mobileLocationConfirmed.value = false
  if (!navigator.geolocation) {
    gpsFailed.value = true
    toastError('Trình duyệt không hỗ trợ định vị GPS.')
    return
  }
  isLocating.value = true
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const { latitude: lat, longitude: lng } = pos.coords
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        gpsFailed.value = true
        isLocating.value = false
        toastError('Tọa độ GPS nhận được không hợp lệ.')
        return
      }
      latitude.value = lat
      longitude.value = lng
      if (forMobile) {
        mobileLocationConfirmed.value = true
        showLocationErrors.value = false
        errorMsg.value = null
        isLocating.value = false
        return
      }
      try {
        if (mapInstance) {
          mapInstance.flyTo({ center: [lng, lat], zoom: 16 })
          addOrMoveMarker(lat, lng)
        }
        await reverseGeocodeLatLng(lat, lng)
      } finally {
        isLocating.value = false
      }
    },
    () => {
      gpsFailed.value = true
      if (forMobile) mobileLocationConfirmed.value = false
      isLocating.value = false
      toastError('Chưa xác minh được GPS. Hãy bật định vị, cho phép truy cập vị trí và thử lại.')
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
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
    toastError(errorMsg.value)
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

const existingApprovalStatus = ref<string | null>(null)
const existingPendingProfileId = ref<string | null>(null)

function parseWktPoint(value: unknown): { lat: number; lng: number } | null {
  if (typeof value !== 'string') return null
  const match = value.match(/POINT\s*\(\s*([-+]?\d+(?:\.\d+)?)\s+([-+]?\d+(?:\.\d+)?)\s*\)/i)
  if (!match) return null
  const lng = Number(match[1])
  const lat = Number(match[2])
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null
}

async function loadExistingService(id: string) {
  try {
    isLoadingCategories.value = true
    const s: any = await serviceApiService.getServiceById(id)
    if (!s) return

    existingApprovalStatus.value = s.approvalStatus ? String(s.approvalStatus).toUpperCase() : null
    existingPendingProfileId.value = s.pendingProfile?.id || s.pendingRevision?.id || null

    const draft = s.pendingProfile || s
    connectionDetails.value = {...(draft.connectionDetails || s.connectionDetails || {})}
    name.value = draft.name || ''
    phone.value = draft.phone || ''
    website.value = draft.website || ''
    description.value = draft.description || ''

    // Đồng bộ danh mục & loại hình
    if (s.categoryId || s.categorySlug) {
      const cat = registrationCatalog.value.find(
        c => c.slug === s.categorySlug || c.id === s.categoryId,
      )
      if (cat) {
        selectedCategory.value = cat
        if (s.serviceTypeSlug) {
          const t = selectedCategory.value.types.find((tp) => tp.slug === s.serviceTypeSlug)
          if (t) selectedType.value = t
        }
      }
    }

    locationTab.value = Object.prototype.hasOwnProperty.call(draft,'baseLocation')
      ? draft.baseLocation===null?'mobile':'fixed'
      : (s.locationType as 'fixed' | 'mobile') || (s.address === 'Dịch vụ di động' ? 'mobile' : 'fixed')
    address.value = draft.address || ''
    if (locationTab.value === 'mobile') {
      mobileLocationConfirmed.value = true
    }

    const draftCoords = parseWktPoint(draft.baseLocation)
    const nextLat = draftCoords?.lat ?? (s.latitude != null ? Number(s.latitude) : 0)
    const nextLng = draftCoords?.lng ?? (s.longitude != null ? Number(s.longitude) : 0)
    if (nextLat && nextLng) {
      latitude.value = nextLat
      longitude.value = nextLng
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
  const isRevisionOnly =
    existingApprovalStatus.value === 'APPROVED' && Boolean(existingPendingProfileId.value)
  const isDeleteApproved =
    existingApprovalStatus.value === 'APPROVED' && !existingPendingProfileId.value
  modalState.value = {
    isOpen: true,
    type: 'danger',
    title: isRevisionOnly
      ? 'Hủy đề xuất cập nhật hồ sơ'
      : isDeleteApproved
        ? 'Xóa dịch vụ'
        : 'Hủy yêu cầu đăng ký dịch vụ',
    message: isRevisionOnly
      ? `Bạn có chắc chắn muốn hủy bản đề xuất chỉnh sửa đang chờ duyệt của cơ sở "${name.value || 'này'}" không? Cơ sở đang hoạt động của bạn vẫn sẽ được giữ nguyên.`
      : isDeleteApproved
        ? `Bạn có chắc chắn muốn xóa dịch vụ "${name.value || 'này'}" không? Dịch vụ sẽ ngừng hoạt động và bị gỡ khỏi bản đồ.`
        : `Bạn có chắc chắn muốn hủy yêu cầu đăng ký cho cơ sở "${name.value || 'này'}" không? Hồ sơ đang chờ duyệt sẽ bị xóa hoàn toàn khỏi hệ thống.`,
    confirmText: isRevisionOnly
      ? 'Hủy bản cập nhật'
      : isDeleteApproved
        ? 'Xác nhận xóa dịch vụ'
        : 'Xác nhận hủy yêu cầu',
    cancelText: 'Giữ lại hồ sơ',
    action: isRevisionOnly ? 'cancel-revision-confirm' : 'delete-confirm',
  }
}

async function handleModalConfirm() {
  if (modalState.value.action === 'submit-success' || modalState.value.action === 'delete-success') {
    modalState.value.isOpen = false
    router.push('/profile')
    return
  }

  if (modalState.value.action === 'cancel-revision-confirm' && editServiceId.value) {
    modalState.value.isLoading = true
    try {
      if (!existingPendingProfileId.value) {
        throw new Error('Không tìm thấy mã bản đề xuất chỉnh sửa đang chờ duyệt.')
      }
      await serviceApiService.cancelRevision(
        editServiceId.value,
        existingPendingProfileId.value,
      )
      modalState.value = {
        isOpen: true,
        type: 'success',
        title: 'Đã hủy đề xuất thành công',
        message: 'Bản đề xuất cập nhật đã được hủy. Cơ sở tiếp tục hoạt động theo thông tin hiện tại.',
        confirmText: 'Về trang cá nhân',
        action: 'delete-success',
        isLoading: false,
      }
    } catch (err: any) {
      modalState.value.isLoading = false
      errorMsg.value = `Hủy đề xuất thất bại: ${err.message}`
    }
    return
  }

  if (modalState.value.action === 'delete-confirm' && editServiceId.value) {
    if (existingApprovalStatus.value === 'APPROVED' && existingPendingProfileId.value) {
      modalState.value.isOpen = false
      errorMsg.value = 'Dịch vụ đang có bản đề xuất chỉnh sửa chờ duyệt; hãy hủy bản đề xuất trước khi xóa dịch vụ.'
      return
    }
    const isDeleteApproved = existingApprovalStatus.value === 'APPROVED'
    modalState.value.isLoading = true
    try {
      await serviceApiService.deleteService(editServiceId.value)
      modalState.value = {
        isOpen: true,
        type: 'success',
        title: isDeleteApproved ? 'Đã xóa dịch vụ thành công' : 'Đã hủy yêu cầu thành công',
        message: isDeleteApproved
          ? 'Dịch vụ đã ngừng hoạt động và được gỡ khỏi bản đồ.'
          : 'Hồ sơ yêu cầu đăng ký dịch vụ đã được hủy bỏ và gỡ bỏ khỏi hệ thống.',
        confirmText: 'Về trang cá nhân',
        action: 'delete-success',
        isLoading: false,
      }
    } catch (err: any) {
      modalState.value.isLoading = false
      errorMsg.value = `${isDeleteApproved ? 'Xóa dịch vụ' : 'Hủy yêu cầu'} thất bại: ${err.message}`
    }
  }
}

// ─── Submit Đăng ký hoặc Cập nhật Dịch vụ ────────────────────────────────────

async function handleSubmit() {
  for (const stepNum of [1, 2, 3, 4]) {
    if (!validateStep(stepNum)) {
      currentStep.value = stepNum
      if (stepNum === 3 && locationTab.value === 'fixed') {
        setTimeout(() => initMap(), 120)
      }
      return
    }
  }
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
        toastError(errorMsg.value)
        router.push('/auth?redirect=/services/register')
        return
      }
    }

    const details: Record<string, any> = { ...connectionDetails.value }
    if (hasRideModule.value) {
      details.rideCapacity = 1
    } else {
      delete details.rideCapacity
    }
    if (details.schedule) {
      const opensAt = String(details.schedule.opensAt || '').trim()
      const closesAt = String(details.schedule.closesAt || '').trim()
      const daysList = Array.isArray(details.schedule.days) ? details.schedule.days : []
      if (!daysList.length && !opensAt && !closesAt) {
        delete details.schedule
      } else if (!opensAt && !closesAt) {
        details.schedule = { days: [...daysList], opensAt: '00:00', closesAt: '23:59' }
      }
    }
    const group = connectionGroup.value ?? 'generic'
    const payload = {
      name: name.value.trim(),
      description: isEditMode.value
        ? description.value.trim()
        : (description.value.trim() || undefined),
      phone: isEditMode.value
        ? phone.value.trim()
        : (phone.value.trim() || undefined),
      website: isEditMode.value
        ? website.value.trim()
        : (website.value.trim() || undefined),
      categoryId: selectedCategoryApiId.value || undefined,
      serviceTypeSlug: selectedType.value?.slug || undefined,
      connectionDetails:
        connectionGroup.value || hasRideModule.value || isAssistance.value
          ? { ...details, schemaVersion: 2, group, profileKind: group }
          : undefined,
      locationType: locationTab.value,
      address: locationTab.value === 'fixed'
        ? address.value.trim()
        : (address.value.trim() || 'Dịch vụ lưu động'),
      latitude: latitude.value,
      longitude: longitude.value,
      avatarUrl: isEditMode.value ? avatarUrl.value : (avatarUrl.value || undefined),
      coverImageUrl: isEditMode.value ? coverImageUrl.value : (coverImageUrl.value || undefined),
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
    const message = err.message || 'Thao tác thất bại. Vui lòng kiểm tra lại thông tin.'
    errorMsg.value = message
    toastError(message)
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
            class="flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 transition cursor-pointer"
            :title="
              existingApprovalStatus === 'APPROVED' && existingPendingProfileId
                ? 'Hủy bản đề xuất chỉnh sửa đang chờ duyệt'
                : existingApprovalStatus === 'APPROVED'
                  ? 'Xóa dịch vụ này khỏi hệ thống'
                  : 'Hủy hồ sơ đang chờ xét duyệt'
            "
          >
            <Trash2 class="w-3.5 h-3.5" />
            <span class="hidden sm:inline">{{
              existingApprovalStatus === 'APPROVED' && existingPendingProfileId
                ? 'Hủy đề xuất'
                : existingApprovalStatus === 'APPROVED'
                  ? 'Xóa dịch vụ'
                  : 'Hủy yêu cầu'
            }}</span>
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
          <p class="text-xs text-[var(--text-muted)] mt-0.5">* Thông tin bắt buộc</p>
        </div>

        <!-- Tên dịch vụ -->
        <div class="space-y-1.5">
          <label for="field-name" class="block text-xs font-semibold text-[var(--text-main)]">
            Tên dịch vụ <span class="text-[var(--color-danger)]">*</span><FieldHelp label="Tên dịch vụ" text="Ít nhất 2 ký tự. Tên này sẽ hiển thị trên bản đồ."/>
          </label>
          <input
            id="field-name" aria-label="Tên dịch vụ *"
              v-model="name"
            type="text"
            placeholder="Ví dụ: Tiệm sửa xe Bác Ba"
            :aria-invalid="showGeneralErrors && !!generalErrors.nameError"
            class="w-full px-3.5 py-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#0F6E56] focus:ring-1 focus:ring-[#0F6E56] transition"
          />
          <p v-if="showGeneralErrors && generalErrors.nameError" role="alert" class="text-xs text-[var(--color-danger)]">{{ generalErrors.nameError }}</p>

        </div>

        <!-- Số liên lạc -->
        <div class="space-y-1.5">
          <label for="field-phone" class="block text-xs font-semibold text-[var(--text-main)] flex items-center gap-1.5">
            <Phone class="w-3.5 h-3.5 text-[var(--text-main)]" />
            <span>Số liên lạc</span><FieldHelp label="Số liên lạc" text="Cần số điện thoại hoặc website để khách liên hệ. Số này hiển thị trong hồ sơ công khai."/>
          </label>
          <input
            id="field-phone" aria-label="Số liên lạc"
              v-model="phone"
            type="tel"
            placeholder="0901 234 567"
            :aria-invalid="showGeneralErrors && !!(generalErrors.phoneError || generalErrors.contactError)"
            class="w-full px-3.5 py-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-sm font-mono text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#0F6E56] focus:ring-1 focus:ring-[#0F6E56] transition"
          />
          <p v-if="showGeneralErrors && generalErrors.phoneError" role="alert" class="text-xs text-[var(--color-danger)]">{{ generalErrors.phoneError }}</p>
          <p v-else-if="showGeneralErrors && generalErrors.contactError" role="alert" class="text-xs text-[var(--color-danger)]">{{ generalErrors.contactError }}</p>
        </div>

        <!-- Website hoặc trang cá nhân -->
        <div class="space-y-1.5">
          <label for="field-website" class="block text-xs font-semibold text-[var(--text-main)] flex items-center gap-1.5">
            <Globe class="w-3.5 h-3.5 text-[var(--text-main)]" />
            <span>Website hoặc trang cá nhân</span><FieldHelp label="Website" text="Đường dẫn website hoặc trang cá nhân dùng để liên hệ. Có thể để trống nếu đã có số điện thoại."/>
          </label>
          <input
            id="field-website" aria-label="Website hoặc trang cá nhân"
              v-model="website"
            type="url"
            placeholder="https://example.com"
            :aria-invalid="showGeneralErrors && !!(generalErrors.websiteError || generalErrors.contactError)"
            class="w-full px-3.5 py-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#0F6E56] focus:ring-1 focus:ring-[#0F6E56] transition"
          />
          <p v-if="showGeneralErrors && generalErrors.websiteError" role="alert" class="text-xs text-[var(--color-danger)]">{{ generalErrors.websiteError }}</p>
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
            maxlength="1000"
            placeholder="Giới thiệu dịch vụ, thế mạnh nổi bật, khung giờ mở cửa..."
            class="w-full px-3.5 py-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-sm text-[var(--text-main)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#0F6E56] focus:ring-1 focus:ring-[#0F6E56] transition resize-none leading-relaxed"
          />
        </div>
      </div>

      <!-- ══════════════════════════════════════════════════════════════ -->
      <!-- BƯỚC 2: Loại hình dịch vụ & Cấu hình 4 tính năng -->
      <!-- ══════════════════════════════════════════════════════════════ -->
      <div v-if="currentStep === 4 && connectionGroup" class="rounded-md p-5 sm:p-6 border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <ConnectionProfileForm v-model="connectionDetails" :group="connectionGroup" :location-type="locationTab" :freight="selectedCategory?.slug==='van-tai'" :show-errors="showConfigErrors" @busy="connectionUploadBusy = $event" />
      </div>
      <section v-if="currentStep === 4 && isAssistance" class="category-config rounded-md p-5 border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <h3>Thông tin hỗ trợ</h3>
        <label>Chuyên môn / Loại hình cụ thể
          <input
            v-model="connectionDetails.businessType"
            maxlength="200"
            :aria-invalid="showConfigErrors && (connectionDetails.businessType || '').length > 200"
            placeholder="Ví dụ: sửa máy lạnh dân dụng, nhận hỗ trợ tận nhà"
          />
        </label>
        <p v-if="showConfigErrors && (connectionDetails.businessType || '').length > 200" role="alert" class="field-error">Chuyên môn / loại hình cụ thể tối đa 200 ký tự.</p>
        <ScheduleLanguages v-model="connectionDetails" :show-errors="showConfigErrors" />
      </section>
      <div v-if="currentStep === 4 && (connectionGroup || isAssistance || isTwoWayConnection)" class="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-1.5">
        <p class="text-sm font-semibold text-[var(--text-main)]">{{ capacitySummary.title }}</p>
        <p class="text-xs text-[var(--text-muted)] leading-relaxed">{{ capacitySummary.desc }}</p>
      </div>
      <div
        v-show="currentStep === 1"
        class="space-y-5 rounded-md p-5 sm:p-6 border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xs"
        :class="{ 'step-panel-invalid': showTypeErrors && !step2Valid }"
      >
        <!-- SUB-BƯỚC 2a: Chọn Danh mục chính (Grid 2 cột cân đối) -->
        <template v-if="!selectedCategory">
          <div class="border-b border-[var(--border-subtle)] pb-3">
            <h2 class="text-base sm:text-lg font-bold text-[var(--text-main)]">Loại dịch vụ</h2>
            <p class="text-xs text-[var(--text-muted)] mt-0.5">Chọn danh mục và loại hình phù hợp với dịch vụ của bạn.</p>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <button
              v-for="cat in registrationCatalog"
              :key="cat.slug"
              type="button"
              @click="selectedCategory = cat; selectedType = null; connectionDetails = {}; showTypeErrors = false; errorMsg = null" :disabled="isEditMode"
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


            </button>
          </div>
        </template>

        <!-- Thông tin loại hình đã chọn -->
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


          <div v-if="connectionGroup" class="space-y-2 pt-4 border-t border-[var(--border-subtle)]">
            <div class="flex items-center gap-1"><label for="service-business-type" class="text-sm font-semibold">Loại hình cụ thể của bạn</label><FieldHelp label="Loại hình cụ thể" text="Mô tả loại hình dịch vụ theo cách của bạn. Không bắt buộc, tối đa 200 ký tự. Thông tin được kiểm duyệt cùng hồ sơ."/></div>
            <input id="service-business-type" :value="connectionDetails.businessType||''" maxlength="200" type="text" :placeholder="connectionGroup==='food' ? 'Ví dụ: hủ tiếu Nam Vang, quán chay, trà trái cây…' : selectedCategory?.slug==='van-tai' ? 'Ví dụ: giao hàng nội thành, chở hàng liên tỉnh…' : 'Ví dụ: xe điện tham quan, xích lô, đò ngang…'" @input="setBusinessType(($event.target as HTMLInputElement).value)" class="w-full px-3.5 py-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-sm text-[var(--text-main)]"/>
          </div>

        </template>
        <p v-if="showTypeErrors && !step2Valid" class="field-error" role="alert">
          {{ !selectedCategory ? 'Vui lòng chọn danh mục dịch vụ trước khi tiếp tục.' : 'Vui lòng chọn loại dịch vụ cụ thể trước khi tiếp tục.' }}
        </p>
      </div>

      <!-- ══════════════════════════════════════════════════════════════ -->
      <!-- BƯỚC 3: Vị trí & Bản đồ Ghim Marker chuẩn xác -->
      <!-- ══════════════════════════════════════════════════════════════ -->
      <div v-if="currentStep === 4 && !connectionGroup && !isAssistance" class="space-y-4 rounded-md p-5 sm:p-6 border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <p class="text-sm text-[var(--text-muted)]">Loại dịch vụ này dùng thông tin chung đã nhập. Bấm Tiếp theo để xem lại và gửi đăng ký.</p>
      </div>
      <div v-show="currentStep === 3" class="space-y-4 rounded-md p-5 sm:p-6 border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xs">
        <div class="border-b border-[var(--border-subtle)] pb-3">
          <h2 class="text-base sm:text-lg font-bold text-[var(--text-main)]">Vị trí dịch vụ</h2>
          <p class="text-xs text-[var(--text-muted)] mt-0.5">{{ locationTab === 'mobile' ? 'Xác minh GPS để tiếp tục.' : 'Tìm địa chỉ hoặc kéo ghim trên bản đồ.' }}</p>
        </div>

        <!-- Lựa chọn hình thức: Cố định / Di động -->
        <div class="grid grid-cols-2 gap-2 p-1 bg-[var(--bg-surface-subtle)] rounded-md border border-[var(--border-subtle)]">
          <button
            type="button"
            :aria-pressed="locationTab === 'fixed'" :disabled="!allowedLocations.includes('fixed')"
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
              Địa chỉ cơ sở <span class="text-[var(--color-danger)]">*</span>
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
                :aria-invalid="showLocationErrors && locationTab === 'fixed' && address.trim().length < 3"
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
            <p v-if="showLocationErrors && locationTab === 'fixed' && address.trim().length < 3" role="alert" class="field-error">
              Vui lòng nhập hoặc chọn địa chỉ cơ sở trên bản đồ (ít nhất 3 ký tự).
            </p>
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
                <p class="text-xs text-[var(--color-danger)] mb-2">{{ mapError }}</p>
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

        <div
          v-show="locationTab === 'mobile'"
          class="p-5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4"
          :class="{ 'step-panel-invalid': showLocationErrors && !mobileLocationConfirmed }"
        >
          <h3 class="font-semibold">Xác minh GPS lần đầu</h3>
          <p class="text-sm text-[var(--text-muted)]">Bạn cần xác minh GPS để kiểm tra khả năng nhận tín hiệu và khởi tạo vị trí cho dịch vụ lưu động.</p>
          <button type="button" @click="locateMe" :disabled="isLocating" class="flex items-center gap-2 px-4 py-3 rounded-md bg-[var(--bg-surface-subtle)] text-sm font-semibold disabled:opacity-50">
            <Loader2 v-if="isLocating" class="w-4 h-4 animate-spin"/><Navigation v-else class="w-4 h-4"/>
            {{isLocating?'Đang xác minh GPS…':gpsFailed?'Thử lại GPS':'Lấy vị trí GPS'}}
          </button>
          <p v-if="mobileLocationConfirmed && !isLocating" role="status" class="flex items-center gap-2 text-sm text-[var(--color-primary)]"><Check class="w-5 h-5"/>Đã xác minh GPS và khởi tạo vị trí.</p>
          <p v-else-if="gpsFailed" role="alert" class="flex items-center gap-2 text-sm text-[var(--color-danger)]"><X class="w-5 h-5"/>Chưa xác minh được GPS. Hãy bật định vị, cho phép truy cập vị trí và thử lại.</p>
          <p v-else-if="showLocationErrors && !mobileLocationConfirmed" role="alert" class="field-error">Vui lòng bấm Lấy vị trí GPS để xác minh tọa độ trước khi tiếp tục.</p>
        </div>
      </div>

      <!-- ══════════════════════════════════════════════════════════════ -->
      <!-- BƯỚC 4: Thẻ dịch vụ thực tế & Hoàn tất -->
      <!-- ══════════════════════════════════════════════════════════════ -->
      <div v-show="currentStep === 5" class="space-y-4">
        <div class="p-5 rounded-md bg-[var(--bg-surface)]"><ConnectionFacts :details="connectionDetails" /><p class="mt-2 text-xs text-[var(--text-muted)]">{{ capacitySummary.title }}</p></div>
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


          </div>
        </div>

        <!-- Thông báo lỗi / thành công -->

        <div v-if="successMsg" role="status" class="p-3 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 class="w-4 h-4 shrink-0" />
          <span>{{ successMsg }}</span>
        </div>
      </div>

      <!-- ══════════════════════════════════════════════════════════════ -->
        <div v-if="errorMsg" role="alert" class="p-3 rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-xs text-rose-700 dark:text-rose-300">
          {{ errorMsg }}
        </div>
      <!-- THANH ĐIỀU HƯỚNG TRƯỚC / TIẾP THEO -->
      <!-- ══════════════════════════════════════════════════════════════ -->
      <div class="flex items-center justify-between pt-2">
        <!-- Nút "Trước" (thông minh theo sub-step) -->
        <button
          v-if="currentStep > 1 || (currentStep === 1 && !isEditMode && (selectedCategory || selectedType))"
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
.register-service-page :is(input, select, textarea)[aria-invalid="true"] {
  border-color: var(--color-danger, #ef4444) !important;
  box-shadow: 0 0 0 1px rgba(239, 68, 68, 0.25);
}
.register-service-page :is(input, select, textarea)[aria-invalid="true"]:focus {
  border-color: var(--color-danger, #ef4444) !important;
  box-shadow: 0 0 0 2px rgba(239, 68, 68, 0.28);
}
.step-panel-invalid {
  border-color: var(--color-danger, #ef4444) !important;
  box-shadow: 0 0 0 1px rgba(239, 68, 68, 0.2);
}
.field-error {
  color: var(--color-danger, #dc2626);
  font-size: 0.75rem;
  font-weight: 500;
  margin: 0.25rem 0 0;
}
</style>

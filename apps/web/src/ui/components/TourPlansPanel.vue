<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Compass,
  Loader2,
  MapPin,
  MessageSquare,
  Pencil,
  Plus,
  Route,
  Search,
  Store,
  Tag,
  Trash2,
  X,
} from 'lucide-vue-next'
import { API_BASE_URL } from '../../services/api.js'
import type { AiTourDraft } from '../../services/ai.service.js'
import {
  type TourCatalogItem,
  type TourDayItem,
  type TourPlanDetail,
  type TourPlanSource,
  type TourPlanSummary,
  tourService,
  type TourStopItem,
  type TourStopPeriod,
} from '../../services/tour.service.js'
import { useAuthStore } from '../../store/auth.js'
import { toastError, toastSuccess } from '../../utils/toast.js'
import {
  type ActiveTourOverlay,
  aiDraftToOverlayDays,
} from '../../utils/tour-map.js'
import TourItineraryTimeline, {
  type PeriodFilterValue,
  type TimelineDayItem,
  type TimelineStopItem,
} from './TourItineraryTimeline.vue'

interface Props {
  isOpen: boolean
  userLocation?: [number, number] | null
  activeStopKey?: string | null
}

const props = withDefaults(defineProps<Props>(), {
  userLocation: null,
  activeStopKey: null,
})

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'open-ai'): void
  (e: 'open-login'): void
  (e: 'require-login-save', draft: AiTourDraft): void
  (e: 'sync-overlay', overlay: ActiveTourOverlay | null): void
  (e: 'focus-stop', stop: TourStopItem & { order: number; day: number }): void
  (e: 'preview-catalog-item', item: TourCatalogItem): void
  (e: 'detail-stop', stop: TourStopItem): void
  (e: 'navigate-stop', stop: TourStopItem): void
  (e: 'tour-saved', payload: { tour: TourPlanDetail; sourceMsgId?: string | null }): void
}>()

const authStore = useAuthStore()

type ViewMode = 'list' | 'detail' | 'edit'
const viewMode = ref<ViewMode>('list')
const tours = ref<TourPlanSummary[]>([])
const loadingList = ref(false)
const listError = ref('')
const sourceFilter = ref<'ALL' | TourPlanSource>('ALL')

const selectedDetail = ref<TourPlanDetail | null>(null)
const detailLoading = ref(false)
const detailError = ref('')
const detailDayFilter = ref<number | 'all'>('all')
const detailPeriodFilter = ref<PeriodFilterValue>('all')
const confirmDeleteId = ref<string | null>(null)
const deletingId = ref<string | null>(null)

// Editor state
const editingTourId = ref<string | null>(null)
const editingSource = ref<TourPlanSource>('MANUAL')
const editingSourceMsgId = ref<string | null>(null)
const editTitle = ref('')
const editAreaName = ref('')
const editDescription = ref('')
const editDays = ref<TourDayItem[]>([])
const activeEditDayNum = ref<number>(1)
const editStep = ref<1 | 2>(1)
const savingEdit = ref(false)
const editError = ref('')

// Catalog search inside editor
type CatalogFilterPreset = 'recommended' | 'tourism' | 'dining' | 'utility'
const catalogQuery = ref('')
const catalogPreset = ref<CatalogFilterPreset>('recommended')
const catalogResults = ref<TourCatalogItem[]>([])
const previewedCatalogId = ref<string | null>(null)
const catalogLoading = ref(false)
const brokenThumbs = ref<Record<string, boolean>>({})
let catalogTimer: ReturnType<typeof setTimeout> | null = null

const PERIOD_OPTIONS: Array<{ value: TourStopPeriod; label: string }> = [
  { value: 'morning', label: 'Sáng' },
  { value: 'noon', label: 'Trưa' },
  { value: 'afternoon', label: 'Chiều' },
  { value: 'evening', label: 'Tối' },
  { value: 'any', label: 'Linh hoạt' },
]

function resolveSafeThumbnail(url?: string | null): string | null {
  if (typeof url !== 'string') return null
  const trimmed = url.trim()
  if (!trimmed) return null
  if (!(/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/uploads/'))) {
    return null
  }
  try {
    const base = /^https?:\/\//i.test(API_BASE_URL)
      ? API_BASE_URL
      : 'http://localhost'
    return new URL(trimmed, base).href
  } catch {
    return trimmed.startsWith('/uploads/') ? trimmed : null
  }
}

function activeThumb(key: string, url?: string | null): string | null {
  if (brokenThumbs.value[key]) return null
  return resolveSafeThumbnail(url)
}

function markThumbBroken(key: string): void {
  brokenThumbs.value[key] = true
}

const filteredTours = computed(() => {
  if (sourceFilter.value === 'ALL') return tours.value
  return tours.value.filter((t) => t.source === sourceFilter.value)
})

const currentEditDay = computed(
  () => editDays.value.find((d) => d.day === activeEditDayNum.value) ?? editDays.value[0] ?? null,
)

const totalEditStops = computed(() =>
  editDays.value.reduce((sum, d) => sum + d.stops.length, 0),
)

const detailTimelineDays = computed<TimelineDayItem[]>(() => {
  if (!selectedDetail.value) return []
  return selectedDetail.value.days.map((d) => ({
    day: d.day,
    title: d.title,
    stops: d.stops.map((s) => ({
      entityType: s.entityType,
      entityId: s.entityId,
      name: s.name,
      period: s.period ?? 'any',
      note: s.note,
      address: s.address ?? null,
      thumbnailUrl: s.thumbnailUrl ?? null,
      ...(s.entityType === 'service' && s.currentlyOnline !== undefined
        ? { currentlyOnline: s.currentlyOnline }
        : {}),
      ...(s.available !== undefined ? { available: s.available } : {}),
    })),
  }))
})

function findDetailStop(dayNum: number, stopIndex: number): TourStopItem | null {
  const day = selectedDetail.value?.days.find((d) => d.day === dayNum)
  return day?.stops?.[stopIndex] ?? null
}

function handleDetailSelectDay(dayNum: number): void {
  detailDayFilter.value = dayNum
  detailPeriodFilter.value = 'all'
}

function handleDetailSelectAllDays(): void {
  detailDayFilter.value = 'all'
  detailPeriodFilter.value = 'all'
}

function handleDetailSelectPeriod(payload: { day: number; period: PeriodFilterValue }): void {
  detailDayFilter.value = payload.day
  detailPeriodFilter.value = payload.period
}

function handleDetailTimelineFocus(payload: {
  day: number
  stop: TimelineStopItem
  stopIndex: number
  globalOrder: number
}): void {
  const orig = findDetailStop(payload.day, payload.stopIndex)
  if (!orig) return
  emit('focus-stop', { ...orig, day: payload.day, order: payload.globalOrder })
}

function handleDetailTimelineNavigate(payload: {
  day: number
  stop: TimelineStopItem
  stopIndex: number
}): void {
  const orig = findDetailStop(payload.day, payload.stopIndex)
  if (!orig) return
  emit('navigate-stop', orig)
}

function handleDetailTimelineDetail(payload: {
  day: number
  stop: TimelineStopItem
  stopIndex: number
}): void {
  const orig = findDetailStop(payload.day, payload.stopIndex)
  if (!orig) return
  emit('detail-stop', orig)
}

function stopStatusTone(stop: TourStopItem): 'tourism' | 'online' | 'offline' {
  if (stop.available === false) return 'offline'
  if (stop.entityType === 'tourism') return 'tourism'
  return stop.currentlyOnline ? 'online' : 'offline'
}

function syncOverlayFromDetail(): void {
  if (!selectedDetail.value) {
    emit('sync-overlay', null)
    return
  }
  emit('sync-overlay', {
    mode: 'saved',
    tourId: selectedDetail.value.id,
    title: selectedDetail.value.title,
    areaName: selectedDetail.value.areaName,
    selectedDay: detailDayFilter.value,
    selectedPeriod: detailPeriodFilter.value,
    days: selectedDetail.value.days,
  })
}

function syncOverlayFromEditor(): void {
  const hasAnyCoords = editDays.value.some((d) =>
    d.stops.some((s) => Array.isArray(s.coordinates) && s.coordinates.length >= 2),
  )
  if (!hasAnyCoords) {
    emit('sync-overlay', null)
    return
  }
  emit('sync-overlay', {
    mode: 'editing',
    tourId: editingTourId.value,
    sourceMsgId: editingSourceMsgId.value,
    title: editTitle.value.trim() || 'Chuyến tham quan đang chỉnh sửa',
    areaName: editAreaName.value.trim() || null,
    selectedDay: 'all',
    days: editDays.value,
  })
}

async function loadTours(): Promise<void> {
  if (!authStore.isAuthenticated) {
    tours.value = []
    listError.value = ''
    return
  }
  loadingList.value = true
  listError.value = ''
  try {
    const res = await tourService.list({ limit: 50 })
    tours.value = res.items || []
  } catch (err: any) {
    listError.value = err?.message || 'Chưa tải được danh sách chuyến tham quan.'
  } finally {
    loadingList.value = false
  }
}

async function openTourById(id: string): Promise<void> {
  viewMode.value = 'detail'
  detailLoading.value = true
  detailError.value = ''
  detailDayFilter.value = 'all'
  detailPeriodFilter.value = 'all'
  confirmDeleteId.value = null
  try {
    const detail = await tourService.getById(id)
    selectedDetail.value = detail
    syncOverlayFromDetail()
  } catch (err: any) {
    selectedDetail.value = null
    detailError.value = err?.message || 'Không tải được chi tiết chuyến tham quan.'
  } finally {
    detailLoading.value = false
  }
}

function backToList(): void {
  viewMode.value = 'list'
  confirmDeleteId.value = null
  editError.value = ''
  if (selectedDetail.value) {
    syncOverlayFromDetail()
  }
  void loadTours()
}

async function runCatalogSearch(): Promise<void> {
  catalogLoading.value = true
  try {
    const preset = catalogPreset.value
    const queryParams: Parameters<typeof tourService.searchCatalog>[0] = {
      q: catalogQuery.value.trim() || undefined,
      ...(props.userLocation
        ? { lat: props.userLocation[1], lng: props.userLocation[0], radiusKm: 35 }
        : {}),
      limit: 14,
    }
    if (preset === 'recommended') {
      queryParams.kind = 'all'
      queryParams.includeUtility = false
    } else if (preset === 'tourism') {
      queryParams.kind = 'tourism'
    } else if (preset === 'dining') {
      queryParams.kind = 'service'
      queryParams.categorySlug = 'an-uong'
    } else {
      queryParams.kind = 'service'
      queryParams.includeUtility = true
    }
    const res = await tourService.searchCatalog(queryParams)
    catalogResults.value = res.items || []
  } catch {
    catalogResults.value = []
  } finally {
    catalogLoading.value = false
  }
}

function previewCatalogItem(item: TourCatalogItem): void {
  previewedCatalogId.value = item.id
  emit('preview-catalog-item', item)
}

function setPlannedDaysCount(count: number): void {
  const target = Math.max(1, Math.min(14, count))
  if (target > editDays.value.length) {
    for (let d = editDays.value.length + 1; d <= target; d += 1) {
      editDays.value.push({ day: d, title: `Ngày ${d}`, stops: [] })
    }
  } else if (target < editDays.value.length) {
    while (
      editDays.value.length > target &&
      editDays.value[editDays.value.length - 1]!.stops.length === 0
    ) {
      editDays.value.pop()
    }
    if (activeEditDayNum.value > editDays.value.length) {
      activeEditDayNum.value = editDays.value[editDays.value.length - 1]!.day
    }
  }
  syncOverlayFromEditor()
}

function goToEditStep2(): void {
  if (!editTitle.value.trim()) {
    editError.value = 'Vui lòng nhập tên chuyến tham quan trước khi chọn điểm dừng.'
    return
  }
  editError.value = ''
  editStep.value = 2
  if (authStore.isAuthenticated && catalogResults.value.length === 0) {
    void runCatalogSearch()
  }
}

function scheduleCatalogSearch(): void {
  if (catalogTimer) clearTimeout(catalogTimer)
  catalogTimer = setTimeout(() => {
    catalogTimer = null
    void runCatalogSearch()
  }, 260)
}

function enterEditMode(options: {
  tour?: TourPlanDetail
  draft?: AiTourDraft
  sourceMsgId?: string | null
  initialStop?: TourStopItem
}): void {
  editError.value = ''
  confirmDeleteId.value = null

  if (options.tour) {
    editingTourId.value = options.tour.id
    editingSource.value = options.tour.source
    editingSourceMsgId.value = null
    editTitle.value = options.tour.title
    editAreaName.value = options.tour.areaName ?? ''
    editDescription.value = options.tour.description ?? ''
    editDays.value = options.tour.days.map((d) => ({
      day: d.day,
      title: d.title,
      stops: d.stops.map((s) => ({ ...s })),
    }))
  } else if (options.draft) {
    editingTourId.value = null
    editingSource.value = 'AI'
    editingSourceMsgId.value = options.sourceMsgId ?? null
    editTitle.value = options.draft.title
    editAreaName.value = options.draft.areaName ?? ''
    editDescription.value = options.draft.description ?? ''
    editDays.value = aiDraftToOverlayDays(options.draft)
  } else {
    editingTourId.value = null
    editingSource.value = 'MANUAL'
    editingSourceMsgId.value = null
    editTitle.value = options.initialStop
      ? `Chuyến tham quan ${options.initialStop.name}`
      : 'Chuyến tham quan mới'
    editAreaName.value = ''
    editDescription.value = ''
    editDays.value = [
      {
        day: 1,
        title: 'Ngày 1',
        stops: options.initialStop ? [{ ...options.initialStop, order: 1 }] : [],
      },
    ]
  }

  if (editDays.value.length === 0) {
    editDays.value = [{ day: 1, title: 'Ngày 1', stops: [] }]
  }
  activeEditDayNum.value = editDays.value[0]!.day
  editStep.value =
    options.tour || options.draft || options.initialStop ? 2 : 1
  previewedCatalogId.value = null
  viewMode.value = 'edit'
  syncOverlayFromEditor()
  if (authStore.isAuthenticated) {
    void runCatalogSearch()
  }
}

function openCreateNew(): void {
  enterEditMode({})
}

function openEditDraft(draft: AiTourDraft, sourceMsgId?: string | null): void {
  enterEditMode({ draft, sourceMsgId: sourceMsgId ?? null })
}

function openCreateWithStop(input: {
  entityType: 'tourism' | 'service'
  entityId: string
  name: string
  address?: string | null
  categoryName?: string | null
  coordinates: [number, number] | null
  thumbnailUrl?: string | null
  currentlyOnline?: boolean
}): void {
  const newStop: TourStopItem = {
    order: 1,
    period: 'any',
    entityType: input.entityType,
    entityId: input.entityId,
    name: input.name,
    address: input.address ?? null,
    categoryName: input.categoryName ?? null,
    coordinates: input.coordinates,
    thumbnailUrl: input.thumbnailUrl ?? null,
    ...(input.entityType === 'service'
      ? { currentlyOnline: input.currentlyOnline }
      : {}),
    available: true,
    note: '',
  }

  if (viewMode.value === 'edit' && currentEditDay.value) {
    appendStopToDay(currentEditDay.value, newStop)
    toastSuccess(`Đã thêm "${input.name}" vào Ngày ${currentEditDay.value.day}`)
    return
  }

  if (viewMode.value === 'detail' && selectedDetail.value) {
    enterEditMode({ tour: selectedDetail.value })
    const targetDay = editDays.value[0]
    if (targetDay) {
      appendStopToDay(targetDay, newStop)
      toastSuccess(`Đã thêm "${input.name}" vào ${selectedDetail.value.title}`)
    }
    return
  }

  enterEditMode({ initialStop: newStop })
}

function appendStopToDay(day: TourDayItem, stop: TourStopItem): void {
  if (day.stops.length >= 12) {
    editError.value = 'Mỗi ngày tối đa 12 điểm dừng.'
    return
  }
  day.stops.push({
    ...stop,
    order: day.stops.length + 1,
  })
  editError.value = ''
  syncOverlayFromEditor()
}

function addCatalogItemToActiveDay(item: TourCatalogItem): void {
  const day = currentEditDay.value
  if (!day) return
  appendStopToDay(day, {
    order: day.stops.length + 1,
    period: 'any',
    entityType: item.entityType,
    entityId: item.id,
    name: item.name,
    address: item.address,
    categoryName: item.categoryName,
    coordinates: item.coordinates,
    thumbnailUrl: item.thumbnailUrl,
    ...(item.entityType === 'service'
      ? { currentlyOnline: item.currentlyOnline }
      : {}),
    available: true,
    note: '',
  })
}

function moveStop(day: TourDayItem, idx: number, delta: -1 | 1): void {
  const target = idx + delta
  if (target < 0 || target >= day.stops.length) return
  const list = [...day.stops]
  const [moved] = list.splice(idx, 1)
  list.splice(target, 0, moved!)
  day.stops = list.map((s, i) => ({ ...s, order: i + 1 }))
  syncOverlayFromEditor()
}

function removeStop(day: TourDayItem, idx: number): void {
  day.stops.splice(idx, 1)
  day.stops = day.stops.map((s, i) => ({ ...s, order: i + 1 }))
  syncOverlayFromEditor()
}

function addDay(): void {
  if (editDays.value.length >= 14) return
  const nextNum = editDays.value.length + 1
  editDays.value.push({
    day: nextNum,
    title: `Ngày ${nextNum}`,
    stops: [],
  })
  activeEditDayNum.value = nextNum
}

function removeDay(dayNum: number): void {
  if (editDays.value.length <= 1) return
  editDays.value = editDays.value
    .filter((d) => d.day !== dayNum)
    .map((d, idx) => ({
      ...d,
      day: idx + 1,
      title: d.title || `Ngày ${idx + 1}`,
    }))
  activeEditDayNum.value = editDays.value[0]!.day
  syncOverlayFromEditor()
}

async function saveEdit(): Promise<void> {
  const title = editTitle.value.trim()
  if (!title) {
    editError.value = 'Vui lòng nhập tên chuyến tham quan.'
    return
  }
  const nonEmptyDays = editDays.value.filter((d) => d.stops.length > 0)
  if (nonEmptyDays.length === 0) {
    editError.value = 'Chuyến tham quan cần có ít nhất 1 điểm dừng.'
    return
  }

  if (!authStore.isAuthenticated) {
    emit('require-login-save', {
      title,
      description: editDescription.value.trim() || null,
      areaName: editAreaName.value.trim() || null,
      days: nonEmptyDays.map((d, idx) => ({
        day: idx + 1,
        title: d.title.trim() || `Ngày ${idx + 1}`,
        stops: d.stops.map((s) => ({
          period: s.period,
          entityType: s.entityType,
          entityId: s.entityId,
          name: s.name,
          address: s.address,
          categoryName: s.categoryName,
          coordinates: s.coordinates,
          thumbnailUrl: s.thumbnailUrl,
          currentlyOnline: s.currentlyOnline,
          note: s.note,
        })),
      })),
      requiresConfirmation: true,
    })
    return
  }

  savingEdit.value = true
  editError.value = ''
  try {
    const normalizedDays = nonEmptyDays.map((d, idx) => ({
      day: idx + 1,
      title: d.title.trim() || `Ngày ${idx + 1}`,
      stops: d.stops.map((s, sIdx) => ({
        order: sIdx + 1,
        period: s.period,
        entityType: s.entityType,
        entityId: s.entityId,
        note: s.note.trim(),
      })),
    }))

    let saved: TourPlanDetail
    if (editingTourId.value) {
      saved = await tourService.update(editingTourId.value, {
        title,
        description: editDescription.value.trim(),
        areaName: editAreaName.value.trim(),
        days: normalizedDays,
      })
      toastSuccess('Đã cập nhật chuyến tham quan.')
    } else {
      saved = await tourService.create({
        title,
        description: editDescription.value.trim() || undefined,
        areaName: editAreaName.value.trim() || undefined,
        source: editingSource.value,
        days: normalizedDays,
      })
      toastSuccess('Đã lưu chuyến tham quan mới.')
    }

    selectedDetail.value = saved
    detailDayFilter.value = 'all'
    viewMode.value = 'detail'
    syncOverlayFromDetail()
    emit('tour-saved', { tour: saved, sourceMsgId: editingSourceMsgId.value })
    void loadTours()
  } catch (err: any) {
    editError.value = err?.message || 'Chưa thể lưu chuyến tham quan lúc này.'
  } finally {
    savingEdit.value = false
  }
}

async function confirmRemoveTour(id: string): Promise<void> {
  deletingId.value = id
  try {
    await tourService.remove(id)
    tours.value = tours.value.filter((t) => t.id !== id)
    if (selectedDetail.value?.id === id) {
      selectedDetail.value = null
      emit('sync-overlay', null)
      viewMode.value = 'list'
    }
    confirmDeleteId.value = null
    toastSuccess('Đã xóa chuyến tham quan.')
  } catch (err: any) {
    toastError(err?.message || 'Không thể xóa chuyến tham quan.')
  } finally {
    deletingId.value = null
  }
}

watch(
  () => [props.isOpen, authStore.isAuthenticated] as const,
  ([open, authed]) => {
    if (open && authed && viewMode.value === 'list') {
      void loadTours()
    } else if (!authed) {
      tours.value = []
    }
  },
  { immediate: true },
)

watch([detailDayFilter, detailPeriodFilter], () => {
  if (viewMode.value === 'detail' && selectedDetail.value) {
    syncOverlayFromDetail()
  }
})

watch([catalogQuery, catalogPreset], () => {
  if (viewMode.value === 'edit' && authStore.isAuthenticated) {
    scheduleCatalogSearch()
  }
})

onUnmounted(() => {
  if (catalogTimer) clearTimeout(catalogTimer)
})

defineExpose({
  openList: () => {
    viewMode.value = 'list'
    void loadTours()
  },
  reloadList: () => void loadTours(),
  openTourById,
  openEditDraft,
  openCreateNew,
  openCreateWithStop,
})
</script>

<template>
  <aside
    v-show="isOpen"
    class="tour-sidebar"
    aria-label="Chuyến tham quan"
  >
    <header class="tour-header">
      <div class="tour-header-left">
        <button
          v-if="viewMode !== 'list'"
          type="button"
          class="tour-icon-btn"
          aria-label="Quay lại danh sách"
          @click="backToList"
        >
          <ArrowLeft :size="18" />
        </button>
        <span v-else class="tour-brand-icon" aria-hidden="true">
          <Route :size="18" />
        </span>
        <h2>
          {{
            viewMode === 'list'
              ? 'Chuyến tham quan'
              : viewMode === 'detail'
                ? selectedDetail?.title || 'Chi tiết chuyến tham quan'
                : editingTourId
                  ? 'Chỉnh sửa chuyến tham quan'
                  : 'Tạo chuyến tham quan'
          }}
        </h2>
      </div>
      <div class="tour-header-actions">
        <button
          v-if="viewMode === 'list' && authStore.isAuthenticated"
          type="button"
          class="tour-create-pill"
          @click="openCreateNew"
        >
          <Plus :size="15" />
          <span>Tạo mới</span>
        </button>
        <button
          type="button"
          class="tour-icon-btn"
          title="Đóng Chuyến tham quan"
          aria-label="Đóng Chuyến tham quan"
          @click="emit('close')"
        >
          <X :size="18" />
        </button>
      </div>
    </header>

    <div class="tour-body">
      <!-- VIEW 1: LIST -->
      <template v-if="viewMode === 'list'">
        <div v-if="!authStore.isAuthenticated" class="tour-auth-empty">
          <Route :size="28" aria-hidden="true" />
          <h3>Lưu lộ trình của riêng bạn</h3>
          <p>
            Đăng nhập để lưu các chuyến tham quan do Trợ lý LOCA gợi ý hoặc tự tạo và chỉnh sửa lộ trình theo ý muốn.
          </p>
          <div class="tour-auth-actions">
            <button type="button" class="tour-btn is-primary" @click="emit('open-login')">
              Đăng nhập ngay
            </button>
            <button type="button" class="tour-btn" @click="emit('open-ai')">
              <MessageSquare :size="15" />
              <span>Hỏi Trợ lý LOCA</span>
            </button>
          </div>
        </div>

        <template v-else>
          <div class="tour-filter-row" role="group" aria-label="Lọc theo nguồn">
            <button
              v-for="opt in ([
                { id: 'ALL', label: 'Tất cả' },
                { id: 'AI', label: 'Từ Trợ lý AI' },
                { id: 'MANUAL', label: 'Tự tạo' },
              ] as const)"
              :key="opt.id"
              type="button"
              class="tour-filter-chip"
              :aria-pressed="sourceFilter === opt.id"
              @click="sourceFilter = opt.id"
            >
              {{ opt.label }}
            </button>
          </div>

          <div v-if="loadingList" class="tour-state-box" role="status">
            <Loader2 :size="18" class="tour-spin" />
            <span>Đang tải danh sách chuyến tham quan...</span>
          </div>

          <div v-else-if="listError" class="tour-error-box" role="alert">
            <p>{{ listError }}</p>
            <button type="button" class="tour-btn" @click="loadTours">Thử lại</button>
          </div>

          <div v-else-if="filteredTours.length === 0" class="tour-empty-box">
            <Route :size="28" aria-hidden="true" />
            <h3>Chưa có chuyến tham quan nào</h3>
            <p>Bạn có thể nhờ Trợ lý LOCA gợi ý tour theo khu vực rồi xác nhận lưu, hoặc tự tạo thủ công.</p>
            <div class="tour-auth-actions">
              <button type="button" class="tour-btn is-primary" @click="openCreateNew">
                <Plus :size="15" />
                <span>Tạo chuyến đi</span>
              </button>
              <button type="button" class="tour-btn" @click="emit('open-ai')">
                <MessageSquare :size="15" />
                <span>Hỏi Trợ lý LOCA</span>
              </button>
            </div>
          </div>

          <div v-else class="tour-list">
            <article
              v-for="tour in filteredTours"
              :key="tour.id"
              class="tour-card"
              :class="{ 'is-selected': selectedDetail?.id === tour.id }"
            >
              <button
                type="button"
                class="tour-card-main"
                @click="openTourById(tour.id)"
              >
                <div class="tour-card-thumb">
                  <img
                    v-if="activeThumb(`list:${tour.id}`, tour.previewThumbnailUrl)"
                    :src="activeThumb(`list:${tour.id}`, tour.previewThumbnailUrl)!"
                    :alt="tour.title"
                    loading="lazy"
                    @error="markThumbBroken(`list:${tour.id}`)"
                  />
                  <Route v-else :size="20" aria-hidden="true" />
                </div>
                <div class="tour-card-info">
                  <div class="tour-card-badges">
                    <span class="tour-source-badge" :data-source="tour.source">
                      {{ tour.source === 'AI' ? 'Từ Trợ lý AI' : 'Tự tạo' }}
                    </span>
                    <span class="tour-meta-text">
                      {{ tour.daysCount }} ngày · {{ tour.stopsCount }} điểm
                    </span>
                  </div>
                  <strong class="tour-card-title">{{ tour.title }}</strong>
                  <span v-if="tour.areaName" class="tour-card-area">
                    <MapPin :size="12" aria-hidden="true" />
                    {{ tour.areaName }}
                  </span>
                  <span v-if="tour.previewStopNames.length" class="tour-card-stops">
                    {{ tour.previewStopNames.join(' -> ') }}
                  </span>
                </div>
              </button>

              <div v-if="confirmDeleteId === tour.id" class="tour-confirm-delete">
                <span>Xóa chuyến tham quan này?</span>
                <div class="tour-confirm-delete-btns">
                  <button
                    type="button"
                    class="tour-btn is-danger"
                    :disabled="deletingId === tour.id"
                    @click="confirmRemoveTour(tour.id)"
                  >
                    {{ deletingId === tour.id ? 'Đang xóa...' : 'Xóa' }}
                  </button>
                  <button
                    type="button"
                    class="tour-btn"
                    @click="confirmDeleteId = null"
                  >
                    Hủy
                  </button>
                </div>
              </div>
              <div v-else class="tour-card-footer">
                <button type="button" class="tour-link-btn" @click="openTourById(tour.id)">
                  Xem trên bản đồ
                </button>
                <button
                  type="button"
                  class="tour-icon-mini"
                  title="Chỉnh sửa"
                  aria-label="Chỉnh sửa chuyến tham quan"
                  @click="async () => { await openTourById(tour.id); if (selectedDetail) enterEditMode({ tour: selectedDetail }) }"
                >
                  <Pencil :size="14" />
                </button>
                <button
                  type="button"
                  class="tour-icon-mini is-danger"
                  title="Xóa"
                  aria-label="Xóa chuyến tham quan"
                  @click="confirmDeleteId = tour.id"
                >
                  <Trash2 :size="14" />
                </button>
              </div>
            </article>
          </div>
        </template>
      </template>

      <!-- VIEW 2: DETAIL -->
      <template v-else-if="viewMode === 'detail'">
        <div v-if="detailLoading" class="tour-state-box" role="status">
          <Loader2 :size="18" class="tour-spin" />
          <span>Đang nạp chi tiết chuyến tham quan...</span>
        </div>
        <div v-else-if="detailError" class="tour-error-box" role="alert">
          <p>{{ detailError }}</p>
          <button type="button" class="tour-btn" @click="backToList">Quay lại</button>
        </div>
        <template v-else-if="selectedDetail">
          <div class="tour-detail-summary">
            <div class="tour-detail-badges">
              <span class="tour-source-badge" :data-source="selectedDetail.source">
                {{ selectedDetail.source === 'AI' ? 'Từ Trợ lý AI' : 'Tự tạo' }}
              </span>
              <span v-if="selectedDetail.areaName" class="tour-meta-text">
                {{ selectedDetail.areaName }}
              </span>
            </div>
            <p v-if="selectedDetail.description" class="tour-detail-desc">
              {{ selectedDetail.description }}
            </p>
            <div class="tour-detail-toolbar">
              <button
                type="button"
                class="tour-btn"
                @click="enterEditMode({ tour: selectedDetail })"
              >
                <Pencil :size="14" />
                <span>Chỉnh sửa</span>
              </button>
              <button
                type="button"
                class="tour-btn is-danger"
                @click="confirmDeleteId = confirmDeleteId === selectedDetail.id ? null : selectedDetail.id"
              >
                <Trash2 :size="14" />
                <span>Xóa</span>
              </button>
            </div>
            <div v-if="confirmDeleteId === selectedDetail.id" class="tour-confirm-delete">
              <span>Xác nhận xóa chuyến tham quan này?</span>
              <div class="tour-confirm-delete-btns">
                <button
                  type="button"
                  class="tour-btn is-danger"
                  :disabled="deletingId === selectedDetail.id"
                  @click="confirmRemoveTour(selectedDetail.id)"
                >
                  {{ deletingId === selectedDetail.id ? 'Đang xóa...' : 'Xác nhận xóa' }}
                </button>
                <button type="button" class="tour-btn" @click="confirmDeleteId = null">
                  Hủy
                </button>
              </div>
            </div>
          </div>

          <TourItineraryTimeline
            :days="detailTimelineDays"
            :selected-day="detailDayFilter"
            :selected-period="detailPeriodFilter"
            :active-stop-key="activeStopKey"
            :resolve-thumbnail="(stop) => resolveSafeThumbnail(stop.thumbnailUrl)"
            @select-day="handleDetailSelectDay"
            @select-all-days="handleDetailSelectAllDays"
            @select-period="handleDetailSelectPeriod"
            @focus-stop="handleDetailTimelineFocus"
            @navigate-stop="handleDetailTimelineNavigate"
            @detail-stop="handleDetailTimelineDetail"
          />
        </template>
      </template>

      <!-- VIEW 3: CREATE / EDIT -->
      <template v-else>
        <div class="tour-editor">
          <div v-if="editError" class="tour-error-box" role="alert">
            <p>{{ editError }}</p>
          </div>

          <div class="tour-stepper" role="tablist" aria-label="Các bước tạo chuyến tham quan">
            <button
              type="button"
              role="tab"
              class="tour-step-pill"
              :class="{ active: editStep === 1 }"
              :aria-selected="editStep === 1"
              @click="editStep = 1"
            >
              <span class="tour-step-num">1</span>
              <span>Thông tin chung</span>
            </button>
            <button
              type="button"
              role="tab"
              class="tour-step-pill"
              :class="{ active: editStep === 2 }"
              :aria-selected="editStep === 2"
              @click="goToEditStep2"
            >
              <span class="tour-step-num">2</span>
              <span>Chọn điểm dừng ({{ totalEditStops }})</span>
            </button>
          </div>

          <!-- STEP 1: GENERAL INFO -->
          <template v-if="editStep === 1">
            <div class="tour-field">
              <label for="tour-edit-title">Tên chuyến tham quan</label>
              <input
                id="tour-edit-title"
                v-model="editTitle"
                type="text"
                maxlength="160"
                placeholder="Ví dụ: Khám phá ẩm thực & văn hóa Cần Thơ"
                @input="syncOverlayFromEditor"
              />
            </div>

            <div class="tour-field-grid">
              <div class="tour-field">
                <label for="tour-edit-area">Khu vực</label>
                <input
                  id="tour-edit-area"
                  v-model="editAreaName"
                  type="text"
                  maxlength="120"
                  placeholder="Ví dụ: Ninh Kiều, Cần Thơ"
                />
              </div>
            </div>

            <div class="tour-field">
              <label>Số ngày dự kiến</label>
              <div class="tour-day-count-row" role="group" aria-label="Chọn số ngày dự kiến">
                <button
                  v-for="n in [1, 2, 3, 4]"
                  :key="n"
                  type="button"
                  class="tour-filter-chip"
                  :aria-pressed="editDays.length === n"
                  @click="setPlannedDaysCount(n)"
                >
                  {{ n }} ngày
                </button>
                <span v-if="editDays.length > 4" class="tour-meta-text">
                  ({{ editDays.length }} ngày)
                </span>
              </div>
            </div>

            <div class="tour-field">
              <label for="tour-edit-desc">Ghi chú tổng quan</label>
              <textarea
                id="tour-edit-desc"
                v-model="editDescription"
                rows="3"
                maxlength="1000"
                placeholder="Mô tả ngắn mục đích, phương tiện hoặc lưu ý của chuyến đi..."
              />
            </div>
          </template>

          <!-- STEP 2: DAYS & STOPS PICKER -->
          <template v-else>
            <div class="tour-days-editor-bar">
              <div class="tour-day-pills">
                <button
                  v-for="d in editDays"
                  :key="d.day"
                  type="button"
                  class="tour-filter-chip"
                  :aria-pressed="activeEditDayNum === d.day"
                  @click="activeEditDayNum = d.day"
                >
                  Ngày {{ d.day }} ({{ d.stops.length }})
                </button>
              </div>
              <button
                type="button"
                class="tour-link-btn"
                :disabled="editDays.length >= 14"
                @click="addDay"
              >
                + Thêm ngày
              </button>
            </div>

            <section v-if="currentEditDay" class="tour-day-edit-box">
              <div class="tour-day-edit-head">
                <input
                  v-model="currentEditDay.title"
                  type="text"
                  maxlength="160"
                  aria-label="Tiêu đề ngày"
                  placeholder="Tiêu đề ngày"
                />
                <button
                  v-if="editDays.length > 1"
                  type="button"
                  class="tour-icon-mini is-danger"
                  title="Xóa ngày này"
                  aria-label="Xóa ngày này"
                  @click="removeDay(currentEditDay.day)"
                >
                  <Trash2 :size="14" />
                </button>
              </div>

              <p v-if="currentEditDay.stops.length === 0" class="tour-day-empty-hint">
                Chưa có điểm dừng trong ngày này. Chọn điểm tham quan hoặc quán ăn bên dưới để thêm.
              </p>

              <div v-else class="tour-edit-stops">
                <div
                  v-for="(stop, idx) in currentEditDay.stops"
                  :key="`${currentEditDay.day}-${idx}-${stop.entityId}`"
                  class="tour-edit-stop-row"
                >
                  <div class="tour-edit-stop-top">
                    <span class="tour-stop-order" :data-tone="stopStatusTone(stop)">
                      {{ idx + 1 }}
                    </span>
                    <button
                      type="button"
                      class="tour-edit-stop-preview"
                      title="Xem vị trí trên bản đồ"
                      @click="emit('focus-stop', { ...stop, order: idx + 1, day: currentEditDay.day })"
                    >
                      <div class="tour-mini-thumb" :data-kind="stop.entityType">
                        <img
                          v-if="activeThumb(`edit:${stop.entityId}`, stop.thumbnailUrl)"
                          :src="activeThumb(`edit:${stop.entityId}`, stop.thumbnailUrl)!"
                          :alt="stop.name"
                          loading="lazy"
                          @error="markThumbBroken(`edit:${stop.entityId}`)"
                        />
                        <Compass v-else-if="stop.entityType === 'tourism'" :size="16" aria-hidden="true" />
                        <Store v-else :size="16" aria-hidden="true" />
                      </div>
                      <div class="tour-edit-stop-title">
                        <strong>{{ stop.name }}</strong>
                        <small>{{ stop.categoryName || (stop.entityType === 'tourism' ? 'Điểm du lịch' : 'Dịch vụ') }}</small>
                      </div>
                    </button>
                    <div class="tour-edit-stop-controls">
                      <button
                        type="button"
                        class="tour-icon-mini"
                        aria-label="Đưa lên"
                        :disabled="idx === 0"
                        @click="moveStop(currentEditDay, idx, -1)"
                      >
                        <ArrowUp :size="13" />
                      </button>
                      <button
                        type="button"
                        class="tour-icon-mini"
                        aria-label="Đưa xuống"
                        :disabled="idx === currentEditDay.stops.length - 1"
                        @click="moveStop(currentEditDay, idx, 1)"
                      >
                        <ArrowDown :size="13" />
                      </button>
                      <button
                        type="button"
                        class="tour-icon-mini is-danger"
                        aria-label="Xóa điểm dừng"
                        @click="removeStop(currentEditDay, idx)"
                      >
                        <Trash2 :size="13" />
                      </button>
                    </div>
                  </div>
                  <div class="tour-edit-stop-fields">
                    <select v-model="stop.period" aria-label="Buổi tham quan">
                      <option v-for="p in PERIOD_OPTIONS" :key="p.value" :value="p.value">
                        {{ p.label }}
                      </option>
                    </select>
                    <input
                      v-model="stop.note"
                      type="text"
                      maxlength="260"
                      placeholder="Ghi chú điểm dừng..."
                      aria-label="Ghi chú điểm dừng"
                    />
                  </div>
                </div>
              </div>
            </section>

            <section v-if="authStore.isAuthenticated" class="tour-catalog-picker">
              <div class="tour-catalog-head">
                <div class="tour-catalog-title-row">
                  <strong>Chọn điểm cho Ngày {{ currentEditDay?.day ?? 1 }}</strong>
                  <small class="tour-catalog-hint">Bấm vào điểm để xem vị trí trên bản đồ</small>
                </div>
                <div class="tour-filter-row" role="group" aria-label="Lọc loại điểm dừng">
                  <button
                    v-for="preset in ([
                      { id: 'recommended', label: 'Phù hợp tham quan' },
                      { id: 'tourism', label: 'Điểm du lịch' },
                      { id: 'dining', label: 'Ăn uống' },
                      { id: 'utility', label: 'Hỗ trợ di chuyển' },
                    ] as const)"
                    :key="preset.id"
                    type="button"
                    class="tour-filter-chip"
                    :aria-pressed="catalogPreset === preset.id"
                    @click="catalogPreset = preset.id"
                  >
                    {{ preset.label }}
                  </button>
                </div>
              </div>

              <div class="tour-catalog-search">
                <Search :size="14" aria-hidden="true" />
                <input
                  v-model="catalogQuery"
                  type="search"
                  maxlength="120"
                  placeholder="Tìm điểm du lịch, quán ăn theo tên hoặc khu vực..."
                  aria-label="Tìm điểm du lịch hoặc dịch vụ"
                />
              </div>

              <div v-if="catalogLoading" class="tour-state-box">
                <Loader2 :size="15" class="tour-spin" />
                <span>Đang tìm kiếm...</span>
              </div>
              <p v-else-if="catalogResults.length === 0" class="tour-day-empty-hint">
                Không tìm thấy địa điểm hoặc dịch vụ phù hợp với bộ lọc này.
              </p>
              <div v-else class="tour-catalog-results">
                <div
                  v-for="item in catalogResults"
                  :key="`${item.entityType}:${item.id}`"
                  class="tour-catalog-item"
                  :class="{ 'is-previewing': previewedCatalogId === item.id }"
                >
                  <button
                    type="button"
                    class="tour-catalog-item-main"
                    title="Nhấn để di chuyển bản đồ đến vị trí này"
                    @click="previewCatalogItem(item)"
                  >
                    <div class="tour-catalog-thumb" :data-kind="item.entityType">
                      <img
                        v-if="activeThumb(`cat:${item.entityType}:${item.id}`, item.thumbnailUrl)"
                        :src="activeThumb(`cat:${item.entityType}:${item.id}`, item.thumbnailUrl)!"
                        :alt="item.name"
                        loading="lazy"
                        @error="markThumbBroken(`cat:${item.entityType}:${item.id}`)"
                      />
                      <Compass v-else-if="item.entityType === 'tourism'" :size="18" aria-hidden="true" />
                      <Store v-else :size="18" aria-hidden="true" />
                    </div>
                    <div class="tour-catalog-item-info">
                      <strong>{{ item.name }}</strong>
                      <div class="tour-catalog-badges">
                        <span class="tour-cat-chip" :data-kind="item.entityType">
                          <Compass v-if="item.entityType === 'tourism'" :size="10" aria-hidden="true" />
                          <Tag v-else :size="10" aria-hidden="true" />
                          {{ item.categoryName || (item.entityType === 'tourism' ? 'Điểm du lịch' : 'Dịch vụ') }}
                        </span>
                        <span
                          v-if="item.entityType === 'service'"
                          class="tour-live-chip"
                          :data-online="item.currentlyOnline ? 'true' : 'false'"
                        >
                          <span class="tour-live-dot" aria-hidden="true" />
                          {{ item.currentlyOnline ? 'Đang mở' : 'Chưa trực tuyến' }}
                        </span>
                      </div>
                      <small v-if="item.address" class="tour-catalog-addr">
                        {{ item.address }}
                      </small>
                    </div>
                  </button>
                  <button
                    type="button"
                    class="tour-btn-add-stop"
                    @click.stop="addCatalogItemToActiveDay(item)"
                  >
                    <Plus :size="13" />
                    <span>Thêm</span>
                  </button>
                </div>
              </div>
            </section>
          </template>
        </div>
      </template>
    </div>

    <footer v-if="viewMode === 'edit'" class="tour-footer">
      <template v-if="editStep === 1">
        <button type="button" class="tour-btn" @click="backToList">Hủy</button>
        <button
          type="button"
          class="tour-btn is-primary"
          @click="goToEditStep2"
        >
          <span>Tiếp theo: Chọn điểm</span>
          <ArrowRight :size="15" />
        </button>
      </template>
      <template v-else>
        <button type="button" class="tour-btn" @click="editStep = 1">
          <ArrowLeft :size="15" />
          <span>Thông tin</span>
        </button>
        <button
          type="button"
          class="tour-btn is-primary"
          :disabled="savingEdit || totalEditStops === 0"
          @click="saveEdit"
        >
          <Loader2 v-if="savingEdit" :size="15" class="tour-spin" />
          <Check v-else :size="15" />
          <span>
            {{
              savingEdit
                ? 'Đang lưu...'
                : editingTourId
                  ? 'Cập nhật chuyến đi'
                  : 'Lưu chuyến tham quan'
            }}
          </span>
        </button>
      </template>
    </footer>
  </aside>
</template>

<style scoped>
.tour-sidebar {
  position: absolute;
  top: var(--map-panel-top, 136px);
  left: 16px;
  right: auto;
  bottom: 16px;
  width: var(--tour-sidebar-width, min(400px, calc(100vw - 120px)));
  z-index: 44;
  display: flex;
  flex-direction: column;
  border-radius: var(--map-panel-radius, 16px);
  background: var(--bg-surface);
  color: var(--text-main);
  border: 1px solid var(--border-subtle);
  box-shadow: var(--map-elevation);
  overflow: hidden;
  pointer-events: auto;
  transition: opacity 0.16s ease, visibility 0.16s ease;
}

.tour-sidebar.is-yielding {
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
}

.tour-stepper {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  padding: 4px;
  border-radius: 10px;
  background: var(--bg-surface-subtle);
  border: 1px solid var(--border-subtle);
}

.tour-step-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 7px 8px;
  border-radius: 7px;
  border: 0;
  background: transparent;
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.tour-step-pill.active {
  background: var(--bg-surface);
  color: var(--text-main);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
}

.tour-step-num {
  width: 18px;
  height: 18px;
  border-radius: 999px;
  display: grid;
  place-items: center;
  font-size: 11px;
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
}

.tour-step-pill.active .tour-step-num {
  background: var(--color-primary);
  color: #ffffff;
}

.tour-day-count-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.tour-edit-stop-preview {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  border: 0;
  background: transparent;
  padding: 0;
  text-align: left;
  cursor: pointer;
}

.tour-mini-thumb,
.tour-catalog-thumb {
  width: 40px;
  height: 40px;
  border-radius: 8px;
  overflow: hidden;
  flex: none;
  display: grid;
  place-items: center;
  background: var(--bg-surface-subtle);
  border: 1px solid var(--border-subtle);
  color: var(--map-primary-text);
}

.tour-catalog-thumb {
  width: 44px;
  height: 44px;
}

.tour-mini-thumb[data-kind='tourism'],
.tour-catalog-thumb[data-kind='tourism'] {
  background: #f0f9ff;
  color: #0369a1;
}

.tour-mini-thumb img,
.tour-catalog-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.tour-catalog-title-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tour-catalog-hint {
  font-size: 11.5px;
  color: var(--text-muted);
}

.tour-catalog-item.is-previewing {
  border-color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 7%, var(--bg-surface));
}

.tour-catalog-item-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  border: 0;
  background: transparent;
  padding: 0;
  text-align: left;
  cursor: pointer;
}

.tour-catalog-badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 3px;
}

.tour-cat-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 10.5px;
  font-weight: 600;
  background: rgba(15, 118, 110, 0.08);
  border: 1px solid rgba(15, 118, 110, 0.2);
  color: #0f766e;
}

.tour-cat-chip[data-kind='tourism'] {
  background: #f0f9ff;
  border-color: #bae6fd;
  color: #0369a1;
}

.tour-live-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 500;
  background: var(--bg-surface-subtle);
  border: 1px solid var(--border-subtle);
  color: var(--text-muted);
}

.tour-live-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #94a3b8;
}

.tour-live-chip[data-online='true'] {
  background: #ecfdf5;
  border-color: rgba(16, 185, 129, 0.35);
  color: #065f46;
}

.tour-live-chip[data-online='true'] .tour-live-dot {
  background: #10b981;
}

.tour-catalog-addr {
  display: block;
  margin-top: 3px;
  font-size: 11px;
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tour-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 56px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border-subtle);
  flex: none;
}

.tour-header-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.tour-header-left h2 {
  margin: 0;
  font-size: 15.5px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tour-brand-icon {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: var(--map-control-radius, 8px);
  background: var(--bg-surface-subtle);
  color: var(--map-primary-text);
  flex: none;
}

.tour-header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
}

.tour-icon-btn {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  color: var(--text-muted);
  cursor: pointer;
}

.tour-icon-btn:hover {
  background: var(--bg-surface-subtle);
  color: var(--text-main);
}

.tour-create-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 32px;
  padding: 0 10px;
  border-radius: 8px;
  background: var(--color-primary);
  color: #ffffff;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
}

.tour-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.tour-auth-empty,
.tour-empty-box {
  display: grid;
  justify-items: center;
  text-align: center;
  gap: 8px;
  padding: 28px 14px;
  color: var(--text-muted);
}

.tour-auth-empty h3,
.tour-empty-box h3 {
  margin: 4px 0 0;
  font-size: 15px;
  color: var(--text-main);
}

.tour-auth-empty p,
.tour-empty-box p {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
}

.tour-auth-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin-top: 8px;
}

.tour-filter-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tour-filter-chip {
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.tour-filter-chip[aria-pressed='true'],
.tour-filter-chip[aria-selected='true'] {
  background: var(--color-primary-subtle);
  border-color: color-mix(in srgb, var(--color-primary) 45%, transparent);
  color: var(--map-primary-text);
  font-weight: 700;
}

.tour-state-box {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--text-muted);
  padding: 10px 2px;
}

.tour-error-box {
  display: grid;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid #fecaca;
  background: #ffedea;
  color: #831c1e;
  font-size: 12.5px;
}

.tour-error-box p {
  margin: 0;
}

.tour-list,
.tour-days-stack,
.tour-stops-list {
  display: grid;
  gap: 10px;
}

.tour-card,
.tour-stop-card {
  border-radius: 12px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle);
  overflow: hidden;
}

.tour-card.is-selected,
.tour-stop-card.is-active {
  border-color: var(--map-primary-text);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--color-primary) 30%, transparent);
}

.tour-stop-card.is-unavailable {
  opacity: 0.72;
}

.tour-card-main,
.tour-stop-main {
  width: 100%;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px;
  text-align: left;
  cursor: pointer;
}

.tour-card-thumb,
.tour-stop-thumb {
  flex: none;
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 10px;
  background: var(--bg-surface);
  color: var(--map-primary-text);
  overflow: hidden;
  border: 1px solid var(--border-subtle);
}

.tour-card-thumb img,
.tour-stop-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.tour-card-info,
.tour-stop-info {
  min-width: 0;
  flex: 1;
  display: grid;
  gap: 3px;
}

.tour-card-badges,
.tour-detail-badges,
.tour-stop-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.tour-source-badge,
.tour-period-badge,
.tour-status-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 650;
}

.tour-source-badge[data-source='AI'] {
  background: var(--color-primary-subtle);
  color: var(--map-primary-text);
}

.tour-source-badge[data-source='MANUAL'] {
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  color: var(--text-secondary);
}

.tour-period-badge {
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  color: var(--text-main);
}

.tour-status-badge[data-tone='tourism'] {
  background: #e6f4f0;
  color: #0f6e56;
}

.tour-status-badge[data-tone='online'] {
  background: #fef3c7;
  color: #b45309;
}

.tour-status-badge[data-tone='offline'] {
  background: #e2e8f0;
  color: #475569;
}

.tour-meta-text,
.tour-card-area,
.tour-card-stops,
.tour-stop-addr {
  font-size: 12px;
  color: var(--text-muted);
}

.tour-card-area {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.tour-card-title,
.tour-stop-name {
  font-size: 13.5px;
  font-weight: 700;
  line-height: 1.35;
  color: var(--text-main);
}

.tour-stop-note {
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.4;
}

.tour-card-footer,
.tour-stop-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px 10px;
  border-top: 1px solid color-mix(in srgb, var(--border-subtle) 65%, transparent);
}

.tour-card-footer {
  justify-content: flex-end;
}

.tour-link-btn {
  margin-right: auto;
  font-size: 12px;
  font-weight: 650;
  color: var(--map-primary-text);
  cursor: pointer;
}

.tour-icon-mini {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-secondary);
  cursor: pointer;
}

.tour-icon-mini.is-danger {
  color: #b91c1c;
}

.tour-icon-mini:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.tour-confirm-delete {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  background: #fff1f2;
  color: #9f1239;
  font-size: 12px;
  font-weight: 600;
}

.tour-confirm-delete-btns {
  display: flex;
  gap: 6px;
}

.tour-detail-summary {
  display: grid;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle);
}

.tour-detail-desc {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--text-secondary);
}

.tour-detail-toolbar {
  display: flex;
  gap: 8px;
}

.tour-day-heading {
  margin: 4px 0 6px;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-main);
}

.tour-stop-order {
  flex: none;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  color: #ffffff;
  font-size: 12px;
  font-weight: 800;
  background: #0f6e56;
}

.tour-stop-order[data-tone='online'] {
  background: #d97706;
}

.tour-stop-order[data-tone='offline'] {
  background: #6b7280;
}

.tour-card-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  flex: 1;
  min-height: 30px;
  border-radius: 7px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.tour-card-action:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.tour-editor {
  display: grid;
  gap: 12px;
}

.tour-field {
  display: grid;
  gap: 5px;
}

.tour-field label {
  font-size: 12px;
  font-weight: 650;
  color: var(--text-secondary);
}

.tour-field input,
.tour-field textarea,
.tour-day-edit-head input,
.tour-edit-stop-fields select,
.tour-edit-stop-fields input,
.tour-catalog-search input {
  width: 100%;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle);
  color: var(--text-main);
  font-size: 13px;
}

.tour-days-editor-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.tour-day-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.tour-day-edit-box {
  display: grid;
  gap: 10px;
  padding: 10px;
  border-radius: 12px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle);
}

.tour-day-edit-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.tour-day-empty-hint {
  margin: 0;
  font-size: 12px;
  color: var(--text-muted);
}

.tour-edit-stops {
  display: grid;
  gap: 8px;
}

.tour-edit-stop-row {
  display: grid;
  gap: 7px;
  padding: 8px;
  border-radius: 9px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
}

.tour-edit-stop-top {
  display: flex;
  align-items: center;
  gap: 8px;
}

.tour-edit-stop-title {
  flex: 1;
  min-width: 0;
  display: grid;
}

.tour-edit-stop-title strong {
  font-size: 13px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tour-edit-stop-title small {
  font-size: 11px;
  color: var(--text-muted);
}

.tour-edit-stop-controls {
  display: flex;
  gap: 4px;
  flex: none;
}

.tour-edit-stop-fields {
  display: grid;
  grid-template-columns: 104px 1fr;
  gap: 6px;
}

.tour-catalog-picker {
  display: grid;
  gap: 8px;
  padding: 10px;
  border-radius: 12px;
  border: 1px solid var(--border-subtle);
}

.tour-catalog-head {
  display: grid;
  gap: 6px;
  font-size: 12.5px;
}

.tour-catalog-search {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle);
}

.tour-catalog-search input {
  border: 0;
  padding: 8px 0;
  background: transparent;
  outline: none;
}

.tour-catalog-results {
  display: grid;
  gap: 6px;
  max-height: 220px;
  overflow-y: auto;
}

.tour-catalog-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px;
  border-radius: 8px;
  background: var(--bg-surface-subtle);
}

.tour-catalog-item-info {
  min-width: 0;
  display: grid;
  gap: 2px;
}

.tour-catalog-item-info strong {
  font-size: 12.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tour-catalog-item-info small {
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tour-btn-add-stop {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 9px;
  border-radius: 7px;
  background: var(--color-primary-subtle);
  color: var(--map-primary-text);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.tour-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding: 10px 14px;
  border-top: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  flex: none;
}

.tour-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 36px;
  padding: 7px 12px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-main);
  font-size: 12.5px;
  font-weight: 650;
  cursor: pointer;
}

.tour-btn.is-primary {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: #ffffff;
}

.tour-btn.is-danger {
  border-color: #fecaca;
  color: #b91c1c;
}

.tour-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.tour-spin {
  animation: tourSpin 0.9s linear infinite;
}

@keyframes tourSpin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 767px) {
  .tour-sidebar {
    top: auto;
    left: 12px;
    right: 12px;
    bottom: 12px;
    width: auto;
    height: min(60dvh, calc(100dvh - 164px));
  }
}
</style>

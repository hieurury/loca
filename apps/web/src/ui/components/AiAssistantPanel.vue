<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import {
  AlertCircle,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Compass,
  Info,
  Loader2,
  Map as MapIcon,
  MessageSquare,
  Navigation,
  Pencil,
  RotateCcw,
  Route,
  Search,
  Square,
  Store,
  Tag,
  X,
} from 'lucide-vue-next'
import { API_BASE_URL } from '../../services/api.js'
import {
  type AiChatHistoryItem,
  type AiItineraryDay,
  type AiItineraryStop,
  type AiMissingDataItem,
  type AiReferenceItem,
  type AiResponseMeta,
  type AiStreamErrorPayload,
  type AiStructuredPayload,
  type AiTourDraft,
  streamAiChat,
} from '../../services/ai.service.js'
import {
  interleaveMarkdownWithEntities,
  parseAiMarkdown,
  type AiRenderedFlowItem,
} from '../../utils/ai-markdown.js'
import { buildTourDraftFromAi } from '../../utils/tour-map.js'
import { distanceM } from '../../utils/map-markers.js'
import AiFocusedEntityCard from './AiFocusedEntityCard.vue'
import AiPublicRequestDraftCard from './AiPublicRequestDraftCard.vue'
import TourItineraryTimeline, {
  type PeriodFilterValue,
  type TimelineDayItem,
  type TimelineStopItem,
} from './TourItineraryTimeline.vue'

export interface AiPanelMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  structured?: AiStructuredPayload
  meta?: AiResponseMeta
  error?: AiStreamErrorPayload
  failedPrompt?: string
  isStreaming?: boolean
}

interface AiConversationTurn {
  id: string
  userMsg?: AiPanelMessage
  assistantMsg?: AiPanelMessage
}

type RefFilterKind = 'all' | 'tourism' | 'service' | 'online'
type PeriodFilterKind = 'all' | AiItineraryStop['period']

interface MessageUiState {
  day: number
  periodFilter: PeriodFilterKind
  selectedStopIdx: number | null
  filter: RefFilterKind
  search: string
  page: number
  refsExpanded?: boolean
}

const PAGE_SIZE = 4

const QUICK_PROMPTS = [
  'Tạo chuyến tham quan và ăn uống Cần Thơ 1 ngày',
  'Lên lịch trình ăn uống và tham quan Tri Tôn 2 ngày',
  'Gợi ý quán ăn đặc sản quanh khu vực này',
  'Quán ăn hoặc dịch vụ nào đang mở quanh đây?',
] as const

interface Props {
  isOpen: boolean
  userLocation?: [number, number] | null
  radarRadiusKm?: number | null
  discoveryMode?: 'tourism' | 'services' | 'both'
  activeEntityId?: string | null
  activeTourStopKey?: string | null
  initialMessages?: AiPanelMessage[]
  isAuthenticated?: boolean
  activeTourMsgId?: string | null
  savedTourByMsgId?: Record<string, string>
  savingTourMsgId?: string | null
  ownServiceIds?: string[]
}

const props = withDefaults(defineProps<Props>(), {
  userLocation: null,
  discoveryMode: 'both',
  activeEntityId: null,
  activeTourStopKey: null,
  initialMessages: () => [],
  isAuthenticated: false,
  activeTourMsgId: null,
  savedTourByMsgId: () => ({}),
  savingTourMsgId: null,
  ownServiceIds: () => [],
})

const ownServiceIdSet = computed(() => new Set(props.ownServiceIds))

function isOwnServiceRef(refItem: AiReferenceItem): boolean {
  return (
    refItem.entityType === 'service' &&
    (refItem.isOwnedByCurrentUser === true || ownServiceIdSet.value.has(refItem.id))
  )
}

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'focus-entity', refItem: AiReferenceItem): void
  (e: 'auto-target-entity', refItem: AiReferenceItem): void
  (e: 'focus-all-entities', refs: AiReferenceItem[]): void
  (
    e: 'coordinate-map',
    payload: {
      msgId: string
      structured: AiStructuredPayload
      tourDraft: AiTourDraft | null
    },
  ): void
  (e: 'detail-entity', refItem: AiReferenceItem): void
  (e: 'navigate-entity', refItem: AiReferenceItem): void
  (e: 'reset'): void
  (e: 'preview-tour', payload: { msgId: string; draft: AiTourDraft; autoFit?: boolean }): void
  (e: 'select-tour-day', payload: { msgId: string; draft: AiTourDraft; day: number | 'all' }): void
  (
    e: 'select-tour-period',
    payload: {
      msgId: string
      draft: AiTourDraft
      day: number
      period: PeriodFilterKind
    },
  ): void
  (
    e: 'focus-tour-stop',
    payload: {
      msgId: string
      draft: AiTourDraft
      day: number
      stop: AiItineraryStop
      stopIndex: number
    },
  ): void
  (e: 'confirm-save-tour', payload: { msgId: string; draft: AiTourDraft }): void
  (e: 'edit-tour-draft', payload: { msgId: string; draft: AiTourDraft }): void
  (e: 'clear-tour-preview'): void
  (e: 'open-saved-tour', tourId: string): void
  (e: 'open-tours-list'): void
  (e: 'open-login'): void
  (e: 'open-requests-hub'): void
  (e: 'preview-request-location', point: { lat: number; lng: number }): void
  (
    e: 'pick-request-location',
    onPicked: (point: { lat: number; lng: number }, label?: string | null) => void,
  ): void
}>()

const messages = ref<AiPanelMessage[]>([...props.initialMessages])
const draft = ref('')
const isStreaming = ref(false)
const statusLabel = ref('')
const scrollContainerRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLTextAreaElement | null>(null)
const brokenThumbs = ref<Record<string, boolean>>({})
const msgUiState = ref<Record<string, MessageUiState>>({})
const latestTurnMinHeight = ref<number>(0)
const turnRefs = new Map<string, HTMLElement>()

let activeAbortController: AbortController | null = null
let bodyResizeObserver: ResizeObserver | null = null
let messageSeq = 0

function nextMsgId(prefix: string): string {
  messageSeq += 1
  return `${prefix}-${Date.now()}-${messageSeq}`
}

const hasMessages = computed(() => messages.value.length > 0)

const turns = computed<AiConversationTurn[]>(() => {
  const grouped: AiConversationTurn[] = []
  for (let i = 0; i < messages.value.length; i += 1) {
    const current = messages.value[i]!
    if (current.role === 'user') {
      const next = messages.value[i + 1]
      if (next && next.role === 'assistant') {
        grouped.push({ id: current.id, userMsg: current, assistantMsg: next })
        i += 1
      } else {
        grouped.push({ id: current.id, userMsg: current })
      }
    } else {
      grouped.push({ id: current.id, assistantMsg: current })
    }
  }
  return grouped
})

function setTurnRef(turnId: string, el: unknown): void {
  if (el && typeof (el as HTMLElement).offsetTop === 'number') {
    turnRefs.set(turnId, el as HTMLElement)
  } else {
    turnRefs.delete(turnId)
  }
}

function getMsgUi(msgId: string, defaultDay = 1): MessageUiState {
  const existing = msgUiState.value[msgId]
  if (existing) return existing
  return {
    day: defaultDay,
    periodFilter: 'all',
    selectedStopIdx: null,
    filter: 'all',
    search: '',
    page: 1,
    refsExpanded: undefined,
  }
}

function updateMsgUi(msgId: string, patch: Partial<MessageUiState>): void {
  const prev = getMsgUi(msgId)
  msgUiState.value[msgId] = { ...prev, ...patch }
}

function cleanDisplayMarkdown(text: string): string {
  return text
    .replace(/\(\s*OFFLINE\s*\)/gi, '(chưa mở trực tuyến)')
    .replace(/\(\s*ONLINE\s*\)/gi, '(đang mở trực tuyến)')
    .replace(/\(\s*(?:APPROVED|PUBLISHED)\s*\)/gi, '')
    .replace(/(?<![/\w-])OFFLINE(?![/\w-])/g, 'chưa mở trực tuyến')
}

function isValidCoordinates(
  coords: [number, number] | null | undefined,
): coords is [number, number] {
  return (
    Array.isArray(coords) &&
    coords.length >= 2 &&
    typeof coords[0] === 'number' &&
    typeof coords[1] === 'number' &&
    Number.isFinite(coords[0]) &&
    Number.isFinite(coords[1])
  )
}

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

function activeThumbnailSrc(
  key: string,
  url?: string | null,
): string | null {
  if (brokenThumbs.value[key]) return null
  return resolveSafeThumbnail(url)
}

function markThumbBroken(key: string): void {
  brokenThumbs.value[key] = true
}

function getMapVisibleRefsWithCoords(
  structured?: AiStructuredPayload,
): AiReferenceItem[] {
  if (!structured?.references?.length) return []
  return structured.references.filter((r) => isValidCoordinates(r.coordinates))
}

function isRefOutOfRadar(refItem: AiReferenceItem): boolean {
  const origin = props.userLocation
  if (!origin || !isValidCoordinates(refItem.coordinates)) return false
  const radiusKm = props.radarRadiusKm ?? 3
  if (!Number.isFinite(radiusKm) || radiusKm <= 0) return false
  return distanceM(origin, [refItem.coordinates[0], refItem.coordinates[1]]) > radiusKm * 1000
}

function stopToReferenceItem(
  stop: AiItineraryStop,
  structured?: AiStructuredPayload,
): AiReferenceItem {
  const matched = structured?.references?.find(
    (r) => r.id === stop.entityId && r.entityType === stop.entityType,
  )
  if (matched) {
    return {
      ...matched,
      address: matched.address ?? stop.address ?? null,
      categoryName: matched.categoryName ?? stop.categoryName ?? null,
      thumbnailUrl: matched.thumbnailUrl ?? stop.thumbnailUrl ?? null,
      ...(stop.entityType === 'service'
        ? { currentlyOnline: matched.currentlyOnline ?? stop.currentlyOnline }
        : {}),
    }
  }
  return {
    entityType: stop.entityType,
    id: stop.entityId,
    name: stop.name,
    address: stop.address ?? null,
    categoryName: stop.categoryName ?? null,
    coordinates: stop.coordinates,
    thumbnailUrl: stop.thumbnailUrl ?? null,
    ...(stop.entityType === 'service'
      ? { currentlyOnline: stop.currentlyOnline }
      : {}),
    sourceLabel:
      stop.entityType === 'tourism' ? 'Địa điểm du lịch LOCA' : 'Dịch vụ LOCA',
  }
}

function entityBadgeLabel(refItem: AiReferenceItem): string {
  if (refItem.entityType === 'tourism') {
    return refItem.categoryName || 'Điểm du lịch'
  }
  if (refItem.currentlyOnline === true) return 'Đang mở trực tuyến'
  if (refItem.currentlyOnline === false) return 'Chưa trực tuyến'
  return refItem.categoryName || 'Dịch vụ'
}

function entityBadgeTone(refItem: AiReferenceItem): 'online' | 'offline' | 'tourism' {
  if (refItem.entityType === 'tourism') return 'tourism'
  return refItem.currentlyOnline === true ? 'online' : 'offline'
}

function formatDistanceLabel(km?: number | null): string | null {
  if (typeof km !== 'number' || !Number.isFinite(km) || km < 0) return null
  if (km < 1) {
    return `${Math.max(10, Math.round(km * 1000))} m`
  }
  return `${km.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km`
}

function filterOptionsForRefs(refs: AiReferenceItem[]): Array<{
  id: RefFilterKind
  label: string
  count: number
}> {
  const tourismCount = refs.filter((r) => r.entityType === 'tourism').length
  const serviceCount = refs.filter((r) => r.entityType === 'service').length
  const onlineCount = refs.filter(
    (r) => r.entityType === 'service' && r.currentlyOnline === true,
  ).length

  const opts: Array<{ id: RefFilterKind; label: string; count: number }> = [
    { id: 'all', label: 'Tất cả', count: refs.length },
  ]
  if (tourismCount > 0) {
    opts.push({ id: 'tourism', label: 'Du lịch', count: tourismCount })
  }
  if (serviceCount > 0) {
    opts.push({ id: 'service', label: 'Dịch vụ', count: serviceCount })
  }
  if (onlineCount > 0 && onlineCount < serviceCount) {
    opts.push({ id: 'online', label: 'Đang mở', count: onlineCount })
  }
  return opts
}

function renderedMarkdownFlow(msg: AiPanelMessage): {
  items: AiRenderedFlowItem<AiReferenceItem>[]
  embeddedIds: Set<string>
  suppressedIds: Set<string>
} {
  const blocks = parseAiMarkdown(cleanDisplayMarkdown(msg.content))
  const refs = msg.structured?.references ?? []
  const shouldInterleave =
    refs.length > 0 &&
    refs.length <= 3 &&
    !msg.structured?.itinerary?.length &&
    !msg.structured?.focusedEntity
  if (!shouldInterleave) {
    return {
      items: blocks.map((block) => ({ kind: 'block', block })),
      embeddedIds: new Set<string>(),
      suppressedIds: new Set<string>(),
    }
  }
  return interleaveMarkdownWithEntities(blocks, refs)
}

function remainingRefsForMsg(msg: AiPanelMessage): AiReferenceItem[] {
  const refs = msg.structured?.references ?? []
  if (refs.length === 0) return []
  if (msg.structured?.itinerary?.length || msg.structured?.focusedEntity) {
    return refs
  }
  const { suppressedIds } = renderedMarkdownFlow(msg)
  if (suppressedIds.size === 0) return refs
  return refs.filter((item) => !suppressedIds.has(item.id))
}

function filteredRefsForMsg(msg: AiPanelMessage): AiReferenceItem[] {
  const refs = remainingRefsForMsg(msg)
  if (refs.length === 0) return []
  const ui = getMsgUi(msg.id)
  const keyword = ui.search.trim().toLowerCase()
  return refs.filter((item) => {
    if (ui.filter === 'tourism' && item.entityType !== 'tourism') return false
    if (ui.filter === 'service' && item.entityType !== 'service') return false
    if (
      ui.filter === 'online' &&
      !(item.entityType === 'service' && item.currentlyOnline === true)
    ) {
      return false
    }
    if (keyword) {
      const hay = `${item.name} ${item.address ?? ''} ${item.categoryName ?? ''} ${item.serviceTypeName ?? ''}`.toLowerCase()
      if (!hay.includes(keyword)) return false
    }
    return true
  })
}

function paginatedRefsForMsg(msg: AiPanelMessage): {
  items: AiReferenceItem[]
  totalFiltered: number
  page: number
  totalPages: number
  startNum: number
  endNum: number
} {
  const filtered = filteredRefsForMsg(msg)
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const ui = getMsgUi(msg.id)
  const page = Math.max(1, Math.min(totalPages, ui.page))
  const startIdx = (page - 1) * PAGE_SIZE
  const slice = filtered.slice(startIdx, startIdx + PAGE_SIZE)
  return {
    items: slice,
    totalFiltered: filtered.length,
    page,
    totalPages,
    startNum: filtered.length === 0 ? 0 : startIdx + 1,
    endNum: startIdx + slice.length,
  }
}

function activeItineraryDay(msg: AiPanelMessage): AiItineraryDay | null {
  const days = msg.structured?.itinerary ?? []
  if (days.length === 0) return null
  const ui = getMsgUi(msg.id, days[0]!.day)
  return days.find((d) => d.day === ui.day) ?? days[0]!
}

function isRefsExpanded(msg: AiPanelMessage): boolean {
  const ui = getMsgUi(msg.id)
  if (ui.refsExpanded !== undefined) return ui.refsExpanded
  return !(msg.structured?.itinerary?.length || msg.structured?.focusedEntity)
}

function tourDraftForMsg(msg: AiPanelMessage): AiTourDraft | null {
  return buildTourDraftFromAi(msg.structured)
}

function effectiveSavedTourId(
  msg: AiPanelMessage,
  draft?: AiTourDraft | null,
): string | null {
  return props.savedTourByMsgId?.[msg.id] || draft?.savedTourId || null
}

function tourTotalStopsCount(days: AiItineraryDay[] | undefined): number {
  if (!days?.length) return 0
  return days.reduce((sum, d) => sum + (d.stops?.length ?? 0), 0)
}

function timelineDaysForMsg(msg: AiPanelMessage): TimelineDayItem[] {
  const days = msg.structured?.itinerary ?? []
  return days.map((d) => ({
    day: d.day,
    title: d.title,
    stops: (d.stops ?? []).map((stop) => {
      const refItem = stopToReferenceItem(stop, msg.structured)
      return {
        entityType: stop.entityType,
        entityId: stop.entityId,
        name: stop.name,
        period: stop.period,
        note: stop.note,
        address: refItem.address ?? null,
        thumbnailUrl: refItem.thumbnailUrl ?? null,
        ...(stop.entityType === 'service' && refItem.currentlyOnline !== undefined
          ? { currentlyOnline: refItem.currentlyOnline }
          : {}),
      }
    }),
  }))
}

function handleTimelineSelectPeriod(
  msg: AiPanelMessage,
  payload: { day: number; period: PeriodFilterValue },
): void {
  updateMsgUi(msg.id, { day: payload.day, periodFilter: payload.period, selectedStopIdx: null })
  const tourDraft = tourDraftForMsg(msg)
  if (tourDraft) {
    emit('select-tour-period', {
      msgId: msg.id,
      draft: tourDraft,
      day: payload.day,
      period: payload.period,
    })
  }
}

function findOriginalStop(
  msg: AiPanelMessage,
  dayNum: number,
  stopIndex: number,
): AiItineraryStop | null {
  const day = msg.structured?.itinerary?.find((d) => d.day === dayNum)
  return day?.stops?.[stopIndex] ?? null
}

function handleTimelineFocusStop(
  msg: AiPanelMessage,
  payload: { day: number; stop: TimelineStopItem; stopIndex: number },
): void {
  const original = findOriginalStop(msg, payload.day, payload.stopIndex)
  if (!original) return
  updateMsgUi(msg.id, { day: payload.day, selectedStopIdx: payload.stopIndex })
  handleClickItineraryStop(msg, payload.day, original, payload.stopIndex)
}

function handleTimelineNavigateStop(
  msg: AiPanelMessage,
  payload: { day: number; stop: TimelineStopItem; stopIndex: number },
): void {
  const original = findOriginalStop(msg, payload.day, payload.stopIndex)
  if (!original) return
  emit('navigate-entity', stopToReferenceItem(original, msg.structured))
}

function handleTimelineDetailStop(
  msg: AiPanelMessage,
  payload: { day: number; stop: TimelineStopItem; stopIndex: number },
): void {
  const original = findOriginalStop(msg, payload.day, payload.stopIndex)
  if (!original) return
  emit('detail-entity', stopToReferenceItem(original, msg.structured))
}

function selectItineraryDay(msg: AiPanelMessage, day: number): void {
  updateMsgUi(msg.id, { day, periodFilter: 'all', selectedStopIdx: null })
  const tourDraft = tourDraftForMsg(msg)
  if (tourDraft) {
    emit('select-tour-day', { msgId: msg.id, draft: tourDraft, day })
  }
}

function showAllDaysOnMap(msg: AiPanelMessage): void {
  const tourDraft = tourDraftForMsg(msg)
  if (tourDraft) {
    emit('select-tour-day', { msgId: msg.id, draft: tourDraft, day: 'all' })
  }
}

function handleClickItineraryStop(
  msg: AiPanelMessage,
  day: number,
  stop: AiItineraryStop,
  stopIndex: number,
): void {
  const tourDraft = tourDraftForMsg(msg)
  if (tourDraft) {
    emit('focus-tour-stop', {
      msgId: msg.id,
      draft: tourDraft,
      day,
      stop,
      stopIndex,
    })
    return
  }
  emit('focus-entity', stopToReferenceItem(stop, msg.structured))
}

function errorTone(error?: AiStreamErrorPayload): 'cooldown' | 'danger' {
  if (!error) return 'danger'
  if (
    error.code === 'RATE_LIMITED' ||
    error.code === 'AI_UNAVAILABLE' ||
    error.code === 'STREAM_INTERRUPTED'
  ) {
    return 'cooldown'
  }
  return 'danger'
}

function missingReasonText(item: AiMissingDataItem): string {
  return item.reason
}

function syncLatestTurnMinHeight(): void {
  const container = scrollContainerRef.value
  if (!container) return
  const available = Math.floor(container.clientHeight - 28)
  if (available > 0) {
    latestTurnMinHeight.value = available
  }
}

function scrollTurnToTop(turnId: string, smooth = true): void {
  const container = scrollContainerRef.value
  const turnEl = turnRefs.get(turnId)
  if (!container || !turnEl) return
  let targetTop = Math.max(0, turnEl.offsetTop - 14)
  if (
    typeof container.getBoundingClientRect === 'function' &&
    typeof turnEl.getBoundingClientRect === 'function'
  ) {
    const bodyRect = container.getBoundingClientRect()
    const turnRect = turnEl.getBoundingClientRect()
    targetTop = Math.max(
      0,
      Math.round(container.scrollTop + (turnRect.top - bodyRect.top) - 14),
    )
  }
  if (smooth && typeof container.scrollTo === 'function') {
    container.scrollTo({ top: targetTop, behavior: 'smooth' })
  } else {
    container.scrollTop = targetTop
  }
}

watch(
  scrollContainerRef,
  (el) => {
    bodyResizeObserver?.disconnect()
    bodyResizeObserver = null
    if (!el) return
    syncLatestTurnMinHeight()
    if (typeof ResizeObserver !== 'undefined') {
      bodyResizeObserver = new ResizeObserver(() => {
        syncLatestTurnMinHeight()
      })
      bodyResizeObserver.observe(el)
    }
  },
  { flush: 'post' },
)

watch(
  () => props.isOpen,
  async (open) => {
    if (!open) return
    await nextTick()
    syncLatestTurnMinHeight()
    await nextTick()
    inputRef.value?.focus()
    const latestTurn = turns.value[turns.value.length - 1]
    if (latestTurn) {
      scrollTurnToTop(latestTurn.id, false)
    }
  },
)

function buildRequestHistory(excludeId?: string): AiChatHistoryItem[] {
  const items: AiChatHistoryItem[] = []
  for (const m of messages.value) {
    if (m.id === excludeId || m.isStreaming || m.error) continue
    const text = m.content.trim()
    if (!text) continue
    items.push({ role: m.role, content: text.slice(0, 1500) })
  }
  return items.slice(-10)
}

function stopStreaming(): void {
  if (activeAbortController) {
    activeAbortController.abort()
    activeAbortController = null
  }
  isStreaming.value = false
  statusLabel.value = ''
  const last = messages.value[messages.value.length - 1]
  if (last && last.role === 'assistant') {
    last.isStreaming = false
  }
}

function handleReset(): void {
  stopStreaming()
  messages.value = []
  msgUiState.value = {}
  brokenThumbs.value = {}
  draft.value = ''
  emit('reset')
}

async function submitPrompt(rawText: string): Promise<void> {
  const promptText = rawText.trim()
  if (!promptText || isStreaming.value) return

  const history = buildRequestHistory()
  const userMessage: AiPanelMessage = {
    id: nextMsgId('user'),
    role: 'user',
    content: promptText,
  }
  const assistantMessage: AiPanelMessage = {
    id: nextMsgId('assistant'),
    role: 'assistant',
    content: '',
    isStreaming: true,
    failedPrompt: promptText,
  }

  syncLatestTurnMinHeight()
  messages.value.push(userMessage, assistantMessage)
  draft.value = ''
  isStreaming.value = true
  statusLabel.value = 'Đang kết nối Trợ lý LOCA...'
  await nextTick()
  syncLatestTurnMinHeight()
  await nextTick()
  scrollTurnToTop(userMessage.id, true)
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(() => scrollTurnToTop(userMessage.id, true))
  }

  const controller = new AbortController()
  activeAbortController = controller

  const context = {
    ...(props.userLocation
      ? {
          userLocation: {
            lat: props.userLocation[1],
            lng: props.userLocation[0],
          },
        }
      : {}),
    ...(typeof props.radarRadiusKm === 'number' &&
    Number.isFinite(props.radarRadiusKm) &&
    props.radarRadiusKm > 0
      ? { radarRadiusKm: props.radarRadiusKm }
      : {}),
    discoveryMode: props.discoveryMode ?? 'both',
    modeHint: 'planning' as const,
  }

  try {
    await streamAiChat(
      {
        message: promptText,
        history,
        context,
      },
      {
        onStatus: (status) => {
          statusLabel.value = status.label
        },
        onDelta: ({ text }) => {
          if (!text) return
          const target = messages.value.find((m) => m.id === assistantMessage.id)
          if (!target) return
          target.content += text
        },
        onStructured: (structured) => {
          const target = messages.value.find((m) => m.id === assistantMessage.id)
          if (target) {
            target.structured = structured
            if (
              typeof structured.verifiedAnswer === 'string' &&
              structured.verifiedAnswer.trim()
            ) {
              target.content = structured.verifiedAnswer
            }
            if (structured.itinerary?.length) {
              updateMsgUi(target.id, { day: structured.itinerary[0]!.day })
            }
          }
          const tourDraft = buildTourDraftFromAi(structured)
          if (
            tourDraft ||
            structured.references.length > 0 ||
            structured.actions?.some((a) => a.type === 'show_service_route')
          ) {
            emit('coordinate-map', {
              msgId: assistantMessage.id,
              structured,
              tourDraft,
            })
          }
        },
        onDone: ({ meta }) => {
          const target = messages.value.find((m) => m.id === assistantMessage.id)
          if (target) {
            target.meta = meta
            target.isStreaming = false
          }
          statusLabel.value = ''
        },
        onError: (errorPayload) => {
          const target = messages.value.find((m) => m.id === assistantMessage.id)
          if (target) {
            target.error = errorPayload
            target.isStreaming = false
          }
          statusLabel.value = ''
        },
      },
      controller.signal,
    )
  } finally {
    if (activeAbortController === controller) {
      activeAbortController = null
    }
    isStreaming.value = false
    statusLabel.value = ''
    const target = messages.value.find((m) => m.id === assistantMessage.id)
    if (target) {
      target.isStreaming = false
    }
  }
}

function retryMessage(msg: AiPanelMessage): void {
  const prompt = msg.failedPrompt?.trim()
  if (!prompt || isStreaming.value) return
  const idx = messages.value.findIndex((m) => m.id === msg.id)
  if (idx !== -1) {
    messages.value.splice(idx, 1)
    const prev = messages.value[idx - 1]
    if (prev && prev.role === 'user' && prev.content === prompt) {
      messages.value.splice(idx - 1, 1)
    }
  }
  void submitPrompt(prompt)
}

function handleKeyDown(e: KeyboardEvent): void {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    void submitPrompt(draft.value)
  }
}

const SIDEBAR_WIDTH_STORAGE_KEY = 'loca_ai_sidebar_width'
const DEFAULT_SIDEBAR_WIDTH = 384
const MIN_SIDEBAR_WIDTH = 360
const MAX_SIDEBAR_WIDTH = 680

function clampSidebarWidth(raw: number): number {
  const viewportCap =
    typeof window !== 'undefined' && Number.isFinite(window.innerWidth)
      ? Math.max(MIN_SIDEBAR_WIDTH, window.innerWidth - 160)
      : MAX_SIDEBAR_WIDTH
  const maxW = Math.min(MAX_SIDEBAR_WIDTH, viewportCap)
  return Math.round(Math.max(MIN_SIDEBAR_WIDTH, Math.min(maxW, raw)))
}

function readStoredSidebarWidth(): number | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    const raw = window.localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY)
    if (!raw) return null
    const parsed = Number(raw)
    return Number.isFinite(parsed) ? clampSidebarWidth(parsed) : null
  } catch {
    return null
  }
}

const sidebarWidth = ref<number | null>(readStoredSidebarWidth())
const isResizingSidebar = ref(false)
let resizeStartX = 0
let resizeStartWidth = DEFAULT_SIDEBAR_WIDTH

const sidebarInlineStyle = computed(() =>
  sidebarWidth.value !== null
    ? { '--ai-sidebar-width': `${sidebarWidth.value}px` }
    : undefined,
)

function syncWorkspaceSidebarWidth() {
  if (typeof document === 'undefined') return
  const workspace = document.querySelector<HTMLElement>('[data-map-workspace]')
  if (!workspace) return
  if (props.isOpen && sidebarWidth.value !== null) {
    workspace.style.setProperty('--ai-sidebar-width', `${sidebarWidth.value}px`)
  } else {
    workspace.style.removeProperty('--ai-sidebar-width')
  }
}

watch(
  [sidebarWidth, () => props.isOpen],
  () => {
    syncWorkspaceSidebarWidth()
  },
  { immediate: true },
)

function onResizePointerMove(ev: PointerEvent) {
  if (!isResizingSidebar.value) return
  const deltaX = resizeStartX - ev.clientX
  sidebarWidth.value = clampSidebarWidth(resizeStartWidth + deltaX)
}

function stopSidebarResize() {
  if (!isResizingSidebar.value) return
  isResizingSidebar.value = false
  if (typeof window !== 'undefined') {
    window.removeEventListener('pointermove', onResizePointerMove)
    window.removeEventListener('pointerup', stopSidebarResize)
    window.removeEventListener('pointercancel', stopSidebarResize)
    document.body.style.userSelect = ''
    document.body.style.cursor = ''
    if (sidebarWidth.value !== null) {
      try {
        window.localStorage.setItem(
          SIDEBAR_WIDTH_STORAGE_KEY,
          String(sidebarWidth.value),
        )
      } catch {
        // Ignore storage quota errors
      }
    }
  }
}

function startSidebarResize(ev: PointerEvent) {
  if (ev.button !== 0 && ev.pointerType === 'mouse') return
  ev.preventDefault()
  const aside = (ev.currentTarget as HTMLElement | null)?.closest(
    '.ai-sidebar',
  ) as HTMLElement | null
  resizeStartX = ev.clientX
  resizeStartWidth = aside
    ? aside.getBoundingClientRect().width
    : (sidebarWidth.value ?? DEFAULT_SIDEBAR_WIDTH)
  isResizingSidebar.value = true
  if (typeof window !== 'undefined') {
    document.body.style.userSelect = 'none'
    document.body.style.cursor = 'col-resize'
    window.addEventListener('pointermove', onResizePointerMove)
    window.addEventListener('pointerup', stopSidebarResize)
    window.addEventListener('pointercancel', stopSidebarResize)
  }
}

function resetSidebarWidth() {
  sidebarWidth.value = null
  try {
    window.localStorage.removeItem(SIDEBAR_WIDTH_STORAGE_KEY)
  } catch {
    // Ignore
  }
}

onUnmounted(() => {
  stopSidebarResize()
  if (typeof document !== 'undefined') {
    document
      .querySelector<HTMLElement>('[data-map-workspace]')
      ?.style.removeProperty('--ai-sidebar-width')
  }
  stopStreaming()
  bodyResizeObserver?.disconnect()
  bodyResizeObserver = null
  turnRefs.clear()
})
</script>

<template>
  <aside
    v-show="isOpen"
    class="ai-sidebar"
    :class="{ 'is-resizing': isResizingSidebar }"
    :style="sidebarInlineStyle"
    aria-label="Trợ lý LOCA"
  >
    <div
      class="ai-resize-handle"
      role="separator"
      aria-orientation="vertical"
      aria-label="Kéo để thay đổi chiều rộng Trợ lý LOCA (nhấn đúp để đặt lại)"
      title="Kéo để mở rộng / thu gọn (nhấn đúp để đặt lại)"
      @pointerdown="startSidebarResize"
      @dblclick="resetSidebarWidth"
    >
      <span class="ai-resize-grip" aria-hidden="true" />
    </div>
    <header class="ai-sidebar-header">
      <div class="ai-sidebar-brand">
        <span class="ai-sidebar-icon" aria-hidden="true">
          <MessageSquare :size="18" />
        </span>
        <h2>Trợ lý LOCA</h2>
      </div>
      <div class="ai-sidebar-actions">
        <button
          type="button"
          class="ai-header-btn"
          title="Chuyến tham quan của tôi"
          aria-label="Mở Chuyến tham quan của tôi"
          @click="emit('open-tours-list')"
        >
          <Route :size="16" />
        </button>
        <button
          v-if="hasMessages"
          type="button"
          class="ai-header-btn"
          title="Cuộc trò chuyện mới"
          aria-label="Cuộc trò chuyện mới"
          @click="handleReset"
        >
          <RotateCcw :size="16" />
        </button>
        <button
          type="button"
          class="ai-header-btn"
          title="Đóng Trợ lý LOCA"
          aria-label="Đóng Trợ lý LOCA"
          @click="emit('close')"
        >
          <X :size="18" />
        </button>
      </div>
    </header>

    <div ref="scrollContainerRef" class="ai-sidebar-body">
      <div v-if="!hasMessages" class="ai-empty-prompts">
        <p class="ai-empty-label">Gợi ý nhanh</p>
        <div class="ai-prompt-list">
          <button
            v-for="sample in QUICK_PROMPTS"
            :key="sample"
            type="button"
            class="ai-prompt-btn"
            @click="submitPrompt(sample)"
          >
            {{ sample }}
          </button>
        </div>
      </div>

      <div v-else class="ai-thread">
        <section
          v-for="(turn, tIdx) in turns"
          :key="turn.id"
          :ref="(el) => setTurnRef(turn.id, el)"
          class="ai-turn"
          :class="{ 'is-latest': tIdx === turns.length - 1 }"
          :style="
            tIdx === turns.length - 1 &&
            turns.length > 1 &&
            latestTurnMinHeight > 0
              ? { minHeight: `${latestTurnMinHeight}px` }
              : undefined
          "
        >
          <article
            v-if="turn.userMsg"
            class="ai-message is-user"
          >
            <div class="ai-user-bubble">
              {{ turn.userMsg.content }}
            </div>
          </article>

          <article
            v-if="turn.assistantMsg"
            class="ai-message is-assistant"
          >
            <div class="ai-assistant-turn">
              <div
                v-if="turn.assistantMsg.isStreaming && statusLabel && !turn.assistantMsg.content"
                class="ai-status-line"
                role="status"
              >
                <Loader2 :size="15" class="ai-spin" aria-hidden="true" />
                <span>{{ statusLabel }}</span>
              </div>

              <div
                v-if="turn.assistantMsg.structured?.appliedConstraints?.length"
                class="ai-applied-constraints"
                aria-label="Phạm vi đang áp dụng"
              >
                <span
                  v-for="(item, cIdx) in turn.assistantMsg.structured.appliedConstraints"
                  :key="`${turn.assistantMsg.id}-constraint-${cIdx}`"
                  class="ai-applied-chip"
                >
                  {{ item }}
                </span>
              </div>

              <div v-if="turn.assistantMsg.content" class="ai-markdown-body">
                <template
                  v-for="(flowItem, bIdx) in renderedMarkdownFlow(turn.assistantMsg).items"
                  :key="flowItem.kind === 'entity' ? `inline-${flowItem.ref.entityType}-${flowItem.ref.id}` : `blk-${bIdx}`"
                >
                  <template v-if="flowItem.kind === 'block'">
                    <h3 v-if="flowItem.block.type === 'heading'" class="ai-md-heading">
                      <template v-for="(span, sIdx) in flowItem.block.spans" :key="sIdx">
                        <strong v-if="span.kind === 'bold'">{{ span.text }}</strong>
                        <em v-else-if="span.kind === 'italic'">{{ span.text }}</em>
                        <code v-else-if="span.kind === 'code'">{{ span.text }}</code>
                        <template v-else>{{ span.text }}</template>
                      </template>
                    </h3>
                    <p v-else-if="flowItem.block.type === 'paragraph'" class="ai-md-para">
                      <template v-for="(span, sIdx) in flowItem.block.spans" :key="sIdx">
                        <strong v-if="span.kind === 'bold'">{{ span.text }}</strong>
                        <em v-else-if="span.kind === 'italic'">{{ span.text }}</em>
                        <code v-else-if="span.kind === 'code'">{{ span.text }}</code>
                        <template v-else>{{ span.text }}</template>
                      </template>
                    </p>
                    <component
                      :is="flowItem.block.ordered ? 'ol' : 'ul'"
                      v-else
                      class="ai-md-list"
                      :class="flowItem.block.ordered ? 'is-ordered' : 'is-unordered'"
                      :start="flowItem.block.ordered && flowItem.block.start && flowItem.block.start > 1 ? flowItem.block.start : undefined"
                    >
                      <li v-for="(itemSpans, iIdx) in flowItem.block.items" :key="iIdx">
                        <template v-for="(span, sIdx) in itemSpans" :key="sIdx">
                          <strong v-if="span.kind === 'bold'">{{ span.text }}</strong>
                          <em v-else-if="span.kind === 'italic'">{{ span.text }}</em>
                          <code v-else-if="span.kind === 'code'">{{ span.text }}</code>
                          <template v-else>{{ span.text }}</template>
                        </template>
                      </li>
                    </component>
                  </template>

                  <div
                    v-else
                    class="ai-entity-card is-inline"
                    :class="{ 'is-active': activeEntityId === flowItem.ref.id }"
                  >
                    <button
                      type="button"
                      class="ai-entity-main"
                      @click="emit('focus-entity', flowItem.ref)"
                    >
                      <div class="ai-card-row">
                        <div class="ai-card-thumb" :data-kind="flowItem.ref.entityType">
                          <img
                            v-if="activeThumbnailSrc(`inline:${turn.assistantMsg.id}:${flowItem.ref.id}`, flowItem.ref.thumbnailUrl)"
                            :src="activeThumbnailSrc(`inline:${turn.assistantMsg.id}:${flowItem.ref.id}`, flowItem.ref.thumbnailUrl)!"
                            :alt="flowItem.ref.name"
                            loading="lazy"
                            @error="markThumbBroken(`inline:${turn.assistantMsg.id}:${flowItem.ref.id}`)"
                          />
                          <Compass v-else-if="flowItem.ref.entityType === 'tourism'" :size="20" aria-hidden="true" />
                          <Store v-else :size="20" aria-hidden="true" />
                        </div>
                        <div class="ai-card-info">
                          <span class="ai-stop-meta">
                            <span
                              v-if="isOwnServiceRef(flowItem.ref)"
                              class="ai-own-service-tag"
                            >
                              Dịch vụ của bạn
                            </span>
                            <span
                              class="ai-status-pill"
                              :data-tone="entityBadgeTone(flowItem.ref)"
                            >
                              <Compass
                                v-if="flowItem.ref.entityType === 'tourism'"
                                :size="10"
                                aria-hidden="true"
                              />
                              <span
                                v-else
                                class="ai-pill-dot"
                                aria-hidden="true"
                              />
                              {{ entityBadgeLabel(flowItem.ref) }}
                            </span>
                            <span
                              v-if="isRefOutOfRadar(flowItem.ref)"
                              class="ai-out-of-radar-tag"
                            >
                              Ngoài phạm vi của bạn
                            </span>
                            <span
                              v-if="flowItem.ref.entityType === 'service' && flowItem.ref.categoryName"
                              class="ai-type-tag"
                            >
                              <Tag :size="10" aria-hidden="true" />
                              {{ flowItem.ref.categoryName }}
                            </span>
                            <span
                              v-if="!isOwnServiceRef(flowItem.ref) && formatDistanceLabel(flowItem.ref.distanceKm)"
                              class="ai-distance-tag"
                            >
                              {{ formatDistanceLabel(flowItem.ref.distanceKm) }}
                            </span>
                            <span
                              v-if="typeof flowItem.ref.ratingAverage === 'number' && flowItem.ref.ratingAverage > 0 && (flowItem.ref.reviewCount ?? 0) > 0"
                              class="ai-rating-tag"
                            >
                              ★ {{ flowItem.ref.ratingAverage.toFixed(1) }} ({{ flowItem.ref.reviewCount }})
                            </span>
                          </span>
                          <strong class="ai-entity-name">{{ flowItem.ref.name }}</strong>
                          <span v-if="flowItem.ref.address" class="ai-entity-address">
                            {{ flowItem.ref.address }}
                          </span>
                        </div>
                      </div>
                    </button>
                    <div class="ai-entity-actions">
                      <button
                        v-if="!isOwnServiceRef(flowItem.ref)"
                        type="button"
                        class="ai-card-action"
                        title="Chỉ đường tới điểm này"
                        @click="emit('navigate-entity', flowItem.ref)"
                      >
                        <Navigation :size="13" />
                        <span>Chỉ đường</span>
                      </button>
                      <button
                        type="button"
                        class="ai-card-action"
                        title="Xem chi tiết"
                        @click="emit('detail-entity', flowItem.ref)"
                      >
                        <Info :size="13" />
                        <span>Chi tiết</span>
                      </button>
                    </div>
                  </div>
                </template>
              </div>

              <div
                v-if="turn.assistantMsg.structured?.missingData?.length"
                class="ai-missing-box"
                role="note"
              >
                <p
                  v-for="(gap, gIdx) in turn.assistantMsg.structured.missingData"
                  :key="gIdx"
                  class="ai-missing-line"
                >
                  {{ missingReasonText(gap) }}
                </p>
              </div>

              <div
                v-if="turn.assistantMsg.structured?.followUpSuggestions?.length"
                class="ai-followup-chips"
                role="group"
                aria-label="Gợi ý bước tiếp theo"
              >
                <button
                  v-for="(chip, cIdx) in turn.assistantMsg.structured.followUpSuggestions"
                  :key="cIdx"
                  type="button"
                  class="ai-followup-btn"
                  :disabled="isStreaming"
                  @click="submitPrompt(chip)"
                >
                  {{ chip }}
                </button>
              </div>

              <AiPublicRequestDraftCard
                v-if="turn.assistantMsg.structured?.publicRequestDraft"
                :draft="turn.assistantMsg.structured.publicRequestDraft"
                :user-location="userLocation"
                @open-login="emit('open-login')"
                @open-requests-hub="emit('open-requests-hub')"
                @preview-location="emit('preview-request-location', $event)"
                @pick-location="emit('pick-request-location', $event)"
              />

              <AiFocusedEntityCard
                v-if="turn.assistantMsg.structured?.focusedEntity"
                :entity="turn.assistantMsg.structured.focusedEntity"
                @focus-entity="emit('focus-entity', $event)"
                @navigate-entity="emit('navigate-entity', $event)"
                @detail-entity="emit('detail-entity', $event)"
              />

              <section
                v-if="turn.assistantMsg.structured?.itinerary?.length"
                class="ai-itinerary-section"
                aria-label="Lịch trình gợi ý"
              >
                <TourItineraryTimeline
                  :days="timelineDaysForMsg(turn.assistantMsg)"
                  :selected-day="activeItineraryDay(turn.assistantMsg)?.day ?? 1"
                  :selected-period="getMsgUi(turn.assistantMsg.id, activeItineraryDay(turn.assistantMsg)?.day ?? 1).periodFilter"
                  :active-stop-key="activeTourStopKey"
                  :active-entity-id="activeEntityId"
                  :resolve-thumbnail="(stop) => resolveSafeThumbnail(stop.thumbnailUrl)"
                  @select-day="selectItineraryDay(turn.assistantMsg, $event)"
                  @select-all-days="showAllDaysOnMap(turn.assistantMsg)"
                  @select-period="handleTimelineSelectPeriod(turn.assistantMsg, $event)"
                  @focus-stop="handleTimelineFocusStop(turn.assistantMsg, $event)"
                  @navigate-stop="handleTimelineNavigateStop(turn.assistantMsg, $event)"
                  @detail-stop="handleTimelineDetailStop(turn.assistantMsg, $event)"
                />

                <div
                  v-if="tourDraftForMsg(turn.assistantMsg)"
                  class="ai-tour-confirm-card"
                >
                  <div class="ai-tour-confirm-info">
                    <strong>
                      {{ tourDraftForMsg(turn.assistantMsg)!.title }}
                      ({{ tourDraftForMsg(turn.assistantMsg)!.days.length }} ngày · {{ tourTotalStopsCount(tourDraftForMsg(turn.assistantMsg)!.days) }} điểm)
                    </strong>
                    <small v-if="effectiveSavedTourId(turn.assistantMsg, tourDraftForMsg(turn.assistantMsg))" class="is-saved">
                      <Check :size="13" aria-hidden="true" />
                      Đã lưu trong Chuyến tham quan của tôi
                    </small>
                    <small v-else>
                      Các điểm đã được đánh số thứ tự trên bản đồ để bạn xem trước.
                    </small>
                  </div>
                  <div class="ai-tour-confirm-actions">
                    <button
                      v-if="effectiveSavedTourId(turn.assistantMsg, tourDraftForMsg(turn.assistantMsg))"
                      type="button"
                      class="ai-tour-btn is-primary"
                      @click="emit('open-saved-tour', effectiveSavedTourId(turn.assistantMsg, tourDraftForMsg(turn.assistantMsg))!)"
                    >
                      <Route :size="14" />
                      <span>Xem chuyến tham quan</span>
                    </button>
                    <template v-else>
                      <button
                        type="button"
                        class="ai-tour-btn is-primary"
                        :disabled="savingTourMsgId === turn.assistantMsg.id"
                        @click="emit('confirm-save-tour', { msgId: turn.assistantMsg.id, draft: tourDraftForMsg(turn.assistantMsg)! })"
                      >
                        <Loader2 v-if="savingTourMsgId === turn.assistantMsg.id" :size="14" class="ai-spin" />
                        <Check v-else :size="14" />
                        <span>{{ savingTourMsgId === turn.assistantMsg.id ? 'Đang lưu...' : 'Lưu chuyến tham quan' }}</span>
                      </button>
                      <button
                        type="button"
                        class="ai-tour-btn"
                        @click="emit('edit-tour-draft', { msgId: turn.assistantMsg.id, draft: tourDraftForMsg(turn.assistantMsg)! })"
                      >
                        <Pencil :size="13" />
                        <span>Chỉnh sửa trước khi lưu</span>
                      </button>
                    </template>
                    <button
                      type="button"
                      class="ai-tour-btn"
                      @click="activeTourMsgId === turn.assistantMsg.id ? emit('clear-tour-preview') : emit('preview-tour', { msgId: turn.assistantMsg.id, draft: tourDraftForMsg(turn.assistantMsg)!, autoFit: true })"
                    >
                      <MapIcon :size="13" />
                      <span>{{ activeTourMsgId === turn.assistantMsg.id ? 'Ẩn tuyến' : 'Xem tuyến trên bản đồ' }}</span>
                    </button>
                  </div>
                </div>
              </section>

              <div
                v-if="
                  remainingRefsForMsg(turn.assistantMsg).length === 0 &&
                  renderedMarkdownFlow(turn.assistantMsg).embeddedIds.size > 1 &&
                  getMapVisibleRefsWithCoords(turn.assistantMsg.structured).length > 1
                "
                class="ai-inline-map-bar"
              >
                <button
                  type="button"
                  class="ai-focus-all-btn"
                  @click="emit('focus-all-entities', getMapVisibleRefsWithCoords(turn.assistantMsg.structured))"
                >
                  <MapIcon :size="13" />
                  <span>Xem trên bản đồ ({{ getMapVisibleRefsWithCoords(turn.assistantMsg.structured).length }})</span>
                </button>
              </div>

              <section
                v-if="remainingRefsForMsg(turn.assistantMsg).length"
                class="ai-references-section"
                aria-label="Địa điểm và dịch vụ được gợi ý"
              >
                <button
                  v-if="turn.assistantMsg.structured?.itinerary?.length"
                  type="button"
                  class="ai-refs-collapse-btn"
                  :aria-expanded="isRefsExpanded(turn.assistantMsg)"
                  @click="updateMsgUi(turn.assistantMsg.id, { refsExpanded: !isRefsExpanded(turn.assistantMsg) })"
                >
                  <span>
                    {{ isRefsExpanded(turn.assistantMsg) ? 'Thu gọn danh sách điểm gợi ý' : `Xem toàn bộ điểm gợi ý (${remainingRefsForMsg(turn.assistantMsg).length})` }}
                  </span>
                  <ChevronUp v-if="isRefsExpanded(turn.assistantMsg)" :size="15" aria-hidden="true" />
                  <ChevronDown v-else :size="15" aria-hidden="true" />
                </button>

                <template v-if="isRefsExpanded(turn.assistantMsg)">
                  <div class="ai-ref-toolbar">
                    <span class="ai-ref-heading">
                      {{ remainingRefsForMsg(turn.assistantMsg).length }} kết quả trên LOCA
                    </span>
                    <button
                      v-if="getMapVisibleRefsWithCoords(turn.assistantMsg.structured).length > 1"
                      type="button"
                      class="ai-focus-all-btn"
                      @click="emit('focus-all-entities', getMapVisibleRefsWithCoords(turn.assistantMsg.structured))"
                    >
                      <MapIcon :size="13" />
                      <span>Xem trên bản đồ</span>
                    </button>
                  </div>

                  <div
                    v-if="remainingRefsForMsg(turn.assistantMsg).length > 4 && filterOptionsForRefs(remainingRefsForMsg(turn.assistantMsg)).length > 2"
                    class="ai-ref-filters"
                    role="group"
                    aria-label="Lọc nhanh kết quả"
                  >
                    <button
                      v-for="opt in filterOptionsForRefs(remainingRefsForMsg(turn.assistantMsg))"
                      :key="opt.id"
                      type="button"
                      class="ai-filter-chip"
                      :aria-pressed="getMsgUi(turn.assistantMsg.id).filter === opt.id"
                      @click="updateMsgUi(turn.assistantMsg.id, { filter: opt.id, page: 1 })"
                    >
                      {{ opt.label }} ({{ opt.count }})
                    </button>
                  </div>

                  <div
                    v-if="remainingRefsForMsg(turn.assistantMsg).length > 6"
                    class="ai-ref-search"
                  >
                    <Search :size="14" aria-hidden="true" />
                    <input
                      type="search"
                      :value="getMsgUi(turn.assistantMsg.id).search"
                      placeholder="Lọc nhanh theo tên, địa chỉ..."
                      aria-label="Lọc nhanh danh sách kết quả"
                      @input="updateMsgUi(turn.assistantMsg.id, { search: ($event.target as HTMLInputElement).value, page: 1 })"
                    />
                  </div>

                  <p
                    v-if="paginatedRefsForMsg(turn.assistantMsg).totalFiltered === 0"
                    class="ai-ref-empty"
                  >
                    Không có mục nào khớp bộ lọc hiện tại.
                  </p>

                  <div v-else class="ai-ref-list">
                    <div
                      v-for="refItem in paginatedRefsForMsg(turn.assistantMsg).items"
                      :key="`${refItem.entityType}:${refItem.id}`"
                      class="ai-entity-card"
                      :class="{ 'is-active': activeEntityId === refItem.id }"
                    >
                      <button
                        type="button"
                        class="ai-entity-main"
                        @click="emit('focus-entity', refItem)"
                      >
                        <div class="ai-card-row">
                          <div class="ai-card-thumb" :data-kind="refItem.entityType">
                            <img
                              v-if="activeThumbnailSrc(`ref:${turn.assistantMsg.id}:${refItem.id}`, refItem.thumbnailUrl)"
                              :src="activeThumbnailSrc(`ref:${turn.assistantMsg.id}:${refItem.id}`, refItem.thumbnailUrl)!"
                              :alt="refItem.name"
                              loading="lazy"
                              @error="markThumbBroken(`ref:${turn.assistantMsg.id}:${refItem.id}`)"
                            />
                            <Compass v-else-if="refItem.entityType === 'tourism'" :size="20" aria-hidden="true" />
                            <Store v-else :size="20" aria-hidden="true" />
                          </div>
                          <div class="ai-card-info">
                            <span class="ai-stop-meta">
                              <span
                                v-if="isOwnServiceRef(refItem)"
                                class="ai-own-service-tag"
                              >
                                Dịch vụ của bạn
                              </span>
                              <span
                                class="ai-status-pill"
                                :data-tone="entityBadgeTone(refItem)"
                              >
                                <Compass
                                  v-if="refItem.entityType === 'tourism'"
                                  :size="10"
                                  aria-hidden="true"
                                />
                                <span
                                  v-else
                                  class="ai-pill-dot"
                                  aria-hidden="true"
                                />
                                {{ entityBadgeLabel(refItem) }}
                              </span>
                              <span
                                v-if="isRefOutOfRadar(refItem)"
                                class="ai-out-of-radar-tag"
                              >
                                Ngoài phạm vi của bạn
                              </span>
                              <span
                                v-if="refItem.entityType === 'service' && refItem.categoryName"
                                class="ai-type-tag"
                              >
                                <Tag :size="10" aria-hidden="true" />
                                {{ refItem.categoryName }}
                              </span>
                              <span
                                v-if="!isOwnServiceRef(refItem) && formatDistanceLabel(refItem.distanceKm)"
                                class="ai-distance-tag"
                              >
                                {{ formatDistanceLabel(refItem.distanceKm) }}
                              </span>
                              <span
                                v-if="refItem.reviewCount && refItem.reviewCount > 0 && refItem.ratingAverage"
                                class="ai-rating-tag"
                              >
                                ★ {{ refItem.ratingAverage.toFixed(1) }} ({{ refItem.reviewCount }})
                              </span>
                            </span>
                            <strong class="ai-entity-name">{{ refItem.name }}</strong>
                            <span v-if="refItem.address" class="ai-entity-address">
                              {{ refItem.address }}
                            </span>
                          </div>
                        </div>
                      </button>
                      <div class="ai-entity-actions">
                        <button
                          v-if="!isOwnServiceRef(refItem)"
                          type="button"
                          class="ai-card-action"
                          @click="emit('navigate-entity', refItem)"
                        >
                          <Navigation :size="13" />
                          <span>Chỉ đường</span>
                        </button>
                        <button
                          type="button"
                          class="ai-card-action"
                          @click="emit('detail-entity', refItem)"
                        >
                          <Info :size="13" />
                          <span>Chi tiết</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <div
                    v-if="paginatedRefsForMsg(turn.assistantMsg).totalPages > 1"
                    class="ai-ref-pagination"
                  >
                    <span class="ai-page-summary">
                      {{ paginatedRefsForMsg(turn.assistantMsg).startNum }}–{{ paginatedRefsForMsg(turn.assistantMsg).endNum }} / {{ paginatedRefsForMsg(turn.assistantMsg).totalFiltered }}
                    </span>
                    <div class="ai-page-controls">
                      <button
                        type="button"
                        class="ai-page-btn"
                        aria-label="Trang trước"
                        :disabled="paginatedRefsForMsg(turn.assistantMsg).page <= 1"
                        @click="updateMsgUi(turn.assistantMsg.id, { page: paginatedRefsForMsg(turn.assistantMsg).page - 1 })"
                      >
                        <ChevronLeft :size="14" />
                      </button>
                      <span class="ai-page-label">
                        Trang {{ paginatedRefsForMsg(turn.assistantMsg).page }}/{{ paginatedRefsForMsg(turn.assistantMsg).totalPages }}
                      </span>
                      <button
                        type="button"
                        class="ai-page-btn"
                        aria-label="Trang sau"
                        :disabled="paginatedRefsForMsg(turn.assistantMsg).page >= paginatedRefsForMsg(turn.assistantMsg).totalPages"
                        @click="updateMsgUi(turn.assistantMsg.id, { page: paginatedRefsForMsg(turn.assistantMsg).page + 1 })"
                      >
                        <ChevronRight :size="14" />
                      </button>
                    </div>
                  </div>
                </template>
              </section>

              <div
                v-if="turn.assistantMsg.error"
                class="ai-error-box"
                :data-tone="errorTone(turn.assistantMsg.error)"
                role="alert"
              >
                <div class="ai-error-copy">
                  <Clock v-if="errorTone(turn.assistantMsg.error) === 'cooldown'" :size="16" aria-hidden="true" />
                  <AlertCircle v-else :size="16" aria-hidden="true" />
                  <div class="ai-error-text">
                    <span>{{ turn.assistantMsg.error.message }}</span>
                    <small v-if="turn.assistantMsg.error.code === 'RATE_LIMITED' && turn.assistantMsg.error.retryAfterSeconds">
                      Hệ thống đang tự hồi hạn mức (khoảng {{ Math.max(1, Math.ceil(turn.assistantMsg.error.retryAfterSeconds / 60)) }} phút).
                    </small>
                  </div>
                </div>
                <button
                  v-if="turn.assistantMsg.error.retryable"
                  type="button"
                  class="ai-retry-btn"
                  @click="retryMessage(turn.assistantMsg)"
                >
                  <RotateCcw :size="13" />
                  <span>Thử lại</span>
                </button>
              </div>
            </div>
          </article>
        </section>
      </div>
    </div>

    <footer class="ai-sidebar-footer">
      <div class="ai-composer">
        <textarea
          ref="inputRef"
          v-model="draft"
          rows="1"
          maxlength="2000"
          aria-label="Hỏi Trợ lý LOCA"
          placeholder="Hỏi địa điểm, món ngon, lịch trình..."
          :disabled="isStreaming"
          @keydown="handleKeyDown"
        />
        <button
          v-if="isStreaming"
          type="button"
          class="ai-send-btn is-stop"
          title="Dừng trả lời"
          aria-label="Dừng trả lời"
          @click="stopStreaming"
        >
          <Square :size="15" />
        </button>
        <button
          v-else
          type="button"
          class="ai-send-btn"
          title="Gửi câu hỏi"
          aria-label="Gửi câu hỏi"
          :disabled="!draft.trim()"
          @click="submitPrompt(draft)"
        >
          <ArrowUp :size="18" />
        </button>
      </div>
    </footer>
  </aside>
</template>

<style scoped>
.ai-sidebar {
  position: absolute;
  top: var(--map-panel-top, 136px);
  right: 16px;
  bottom: 16px;
  width: var(--ai-sidebar-width, min(384px, calc(100vw - 120px)));
  max-width: calc(100vw - 32px);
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
}

.ai-resize-handle {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 10px;
  z-index: 5;
  cursor: col-resize;
  display: flex;
  align-items: center;
  justify-content: center;
  touch-action: none;
}

.ai-resize-grip {
  width: 3px;
  height: 36px;
  border-radius: 99px;
  background: transparent;
  transition: background-color 140ms ease, height 140ms ease;
}

.ai-resize-handle:hover .ai-resize-grip,
.ai-sidebar.is-resizing .ai-resize-grip {
  background: color-mix(in srgb, var(--color-primary) 55%, var(--border-hover));
  height: 48px;
}

@media (max-width: 768px) {
  .ai-resize-handle {
    display: none;
  }
}

.ai-sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 56px;
  padding: 10px 14px 10px 16px;
  border-bottom: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  flex: none;
}

.ai-sidebar-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.ai-sidebar-icon {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: var(--map-control-radius, 8px);
  background: var(--bg-surface-subtle);
  color: var(--map-primary-text);
  flex: none;
}

.ai-sidebar-brand h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 650;
  line-height: 1.3;
  letter-spacing: -0.02em;
}

.ai-sidebar-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.ai-header-btn {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: var(--map-control-radius, 8px);
  color: var(--text-muted);
  cursor: pointer;
}

.ai-header-btn:hover {
  background: var(--bg-surface-subtle);
  color: var(--text-main);
}

.ai-sidebar-body {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 14px 16px;
  scrollbar-width: thin;
  scrollbar-color: var(--border-hover) transparent;
}

.ai-empty-prompts {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 4px;
}

.ai-empty-label {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
}

.ai-prompt-list {
  display: grid;
  gap: 8px;
}

.ai-prompt-btn {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 44px;
  padding: 10px 12px;
  border-radius: var(--map-card-radius, 10px);
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle);
  color: var(--text-main);
  font-size: 13px;
  line-height: 1.45;
  text-align: left;
  cursor: pointer;
}

.ai-prompt-btn:hover {
  border-color: var(--map-primary-text);
}

.ai-thread {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.ai-turn {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ai-message.is-user {
  display: flex;
  justify-content: flex-end;
}

.ai-user-bubble {
  max-width: 86%;
  padding: 10px 14px;
  border-radius: 12px 12px 4px 12px;
  background: var(--color-primary);
  color: #ffffff;
  font-size: 13.5px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.ai-assistant-turn {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.ai-status-line {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--text-muted);
}

.ai-spin {
  color: var(--map-primary-text);
  animation: ai-spin-turn 1s linear infinite;
}

@keyframes ai-spin-turn {
  to {
    transform: rotate(360deg);
  }
}

.ai-markdown-body {
  font-size: 13.5px;
  line-height: 1.55;
  color: var(--text-main);
  overflow-wrap: anywhere;
}

.ai-md-heading {
  margin: 12px 0 6px;
  padding-bottom: 4px;
  border-bottom: 1px solid var(--border-subtle);
  font-size: 14px;
  font-weight: 700;
  color: var(--text-main);
}

.ai-md-para {
  margin: 0 0 8px;
}

.ai-md-para:last-child {
  margin-bottom: 0;
}

.ai-md-list {
  margin: 4px 0 8px;
  padding-left: 20px;
}

.ai-md-list.is-unordered {
  list-style-type: disc;
}

.ai-md-list.is-ordered {
  list-style-type: decimal;
}

.ai-md-list.is-ordered > li::marker {
  font-weight: 700;
  color: var(--map-primary-text);
}

.ai-md-list li + li {
  margin-top: 6px;
}

.ai-markdown-body strong {
  font-weight: 700;
  color: var(--text-main);
}

.ai-markdown-body code {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--bg-surface-subtle);
  font-size: 12px;
}

.ai-missing-box {
  padding: 10px 12px;
  border-radius: var(--map-control-radius, 8px);
  border: 1px solid #fde68a;
  background: #fffbeb;
  color: #92400e;
  font-size: 12.5px;
  line-height: 1.45;
}

:global(.dark) .ai-missing-box {
  border-color: #6b4e16;
  background: #2b2110;
  color: #fcd34d;
}

.ai-missing-line {
  margin: 0;
}

.ai-missing-line + .ai-missing-line {
  margin-top: 4px;
}

.ai-itinerary-section,
.ai-references-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ai-day-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 2px;
  scrollbar-width: none;
}

.ai-day-tab {
  flex: none;
  min-height: 30px;
  padding: 4px 12px;
  border-radius: 999px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.ai-day-tab[aria-selected='true'] {
  border-color: var(--color-primary);
  background: var(--color-primary);
  color: #ffffff;
}

.ai-day-tab.is-all-link {
  color: var(--map-primary-text);
  border-style: dashed;
}

.ai-day-tab.is-all-link:hover {
  border-color: var(--map-primary-text);
  background: color-mix(in srgb, var(--color-primary-subtle) 55%, var(--bg-surface));
}

.ai-day-title {
  margin: 2px 0 6px;
  font-size: 13px;
  font-weight: 700;
  color: var(--map-primary-text);
}

.ai-day-stops,
.ai-ref-list {
  display: grid;
  gap: 8px;
}

.ai-refs-collapse-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 36px;
  padding: 6px 12px;
  border-radius: var(--map-control-radius, 8px);
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle);
  color: var(--text-main);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.ai-refs-collapse-btn:hover {
  border-color: var(--map-primary-text);
}

.ai-ref-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ai-ref-heading {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
}

.ai-ref-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.ai-filter-chip {
  min-height: 28px;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}

.ai-filter-chip[aria-pressed='true'] {
  border-color: var(--map-primary-text);
  background: var(--bg-surface-subtle);
  color: var(--map-primary-text);
}

.ai-ref-search {
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 34px;
  padding: 0 10px;
  border-radius: var(--map-control-radius, 8px);
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
}

.ai-ref-search input {
  flex: 1;
  min-width: 0;
  border: 0;
  background: transparent;
  color: var(--text-main);
  font-size: 12.5px;
  outline: none;
}

.ai-ref-empty {
  margin: 4px 0;
  font-size: 12.5px;
  color: var(--text-muted);
}

.ai-focus-all-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: var(--map-control-radius, 8px);
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle);
  color: var(--map-primary-text);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.ai-focus-all-btn:hover {
  border-color: var(--map-primary-text);
}

.ai-entity-card {
  border: 1px solid var(--border-subtle);
  border-radius: var(--map-card-radius, 10px);
  background: var(--bg-surface);
  overflow: hidden;
  transition: border-color 0.16s, background-color 0.16s;
}

.ai-entity-card.is-active {
  border-color: var(--map-primary-text);
  background: var(--bg-surface-subtle);
}

.ai-entity-main {
  display: block;
  width: 100%;
  padding: 10px 12px 8px;
  text-align: left;
  cursor: pointer;
}

.ai-entity-main:hover {
  background: var(--bg-surface-subtle);
}

.ai-card-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
}

.ai-card-thumb {
  width: 56px;
  height: 56px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle);
  color: var(--map-primary-text);
  display: grid;
  place-items: center;
  overflow: hidden;
  flex: none;
}

.ai-card-thumb[data-kind='service'] {
  color: var(--text-muted);
}

.ai-card-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.ai-card-info {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-width: 0;
  flex: 1;
}

.ai-stop-meta {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

.ai-period-tag,
.ai-type-tag,
.ai-out-of-radar-tag,
.ai-status-pill,
.ai-distance-tag,
.ai-rating-tag {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 7px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 600;
}

.ai-period-tag {
  background: var(--bg-surface-subtle);
  color: var(--map-primary-text);
}

.ai-type-tag,
.ai-status-pill[data-tone='offline'] {
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
}

.ai-out-of-radar-tag {
  background: #fffbeb;
  color: #b45309;
  border: 1px solid #fcd34d;
}

.dark .ai-out-of-radar-tag {
  background: #451a03;
  color: #fde68a;
  border-color: #92400e;
}

.ai-distance-tag {
  background: var(--bg-surface-subtle);
  color: var(--text-main);
  font-variant-numeric: tabular-nums;
}

.ai-rating-tag {
  background: rgba(245, 158, 11, 0.14);
  color: #b45309;
  font-variant-numeric: tabular-nums;
}

.ai-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 20px;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
}

.ai-pill-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #94a3b8;
  flex: none;
}

.ai-status-pill[data-tone='online'] {
  background: #ecfdf5;
  border: 1px solid rgba(16, 185, 129, 0.35);
  color: #065f46;
}

.ai-status-pill[data-tone='online'] .ai-pill-dot {
  background: #10b981;
  box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.22);
}

.ai-status-pill[data-tone='offline'] {
  background: var(--bg-surface-subtle);
  border: 1px solid var(--border-subtle);
  color: var(--text-muted);
}

.ai-status-pill[data-tone='tourism'] {
  background: #f0f9ff;
  border: 1px solid #bae6fd;
  color: #0369a1;
}

.ai-type-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: rgba(15, 118, 110, 0.08);
  border: 1px solid rgba(15, 118, 110, 0.2);
  color: #0f766e;
}

:global(.dark) .ai-status-pill[data-tone='online'] {
  background: #172a1d;
  color: #3fc07a;
}

.ai-status-pill[data-tone='tourism'] {
  background: var(--bg-surface-subtle);
  color: var(--map-primary-text);
}

.ai-entity-name {
  font-size: 13.5px;
  font-weight: 650;
  color: var(--text-main);
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.ai-entity-address,
.ai-entity-note {
  font-size: 12px;
  line-height: 1.4;
  color: var(--text-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.ai-entity-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 12px 10px;
}

.ai-card-action {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 30px;
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-main);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.ai-card-action:hover {
  border-color: var(--map-primary-text);
  color: var(--map-primary-text);
}

.ai-ref-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 4px;
}

.ai-page-summary,
.ai-page-label {
  font-size: 12px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.ai-page-controls {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ai-page-btn {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-main);
  cursor: pointer;
}

.ai-page-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.ai-error-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--map-control-radius, 8px);
  border: 1px solid #fecaca;
  background: #ffedea;
  color: #831c1e;
  font-size: 12.5px;
}

.ai-error-box[data-tone='cooldown'] {
  border-color: #fde68a;
  background: #fffbeb;
  color: #92400e;
}

:global(.dark) .ai-error-box {
  border-color: #6b242c;
  background: #2c1a20;
  color: #fda4af;
}

:global(.dark) .ai-error-box[data-tone='cooldown'] {
  border-color: #6b4e16;
  background: #2b2110;
  color: #fcd34d;
}

.ai-error-copy {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
}

.ai-error-text {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.ai-error-text small {
  font-size: 11.5px;
  opacity: 0.88;
}

.ai-error-copy svg {
  flex: none;
  margin-top: 2px;
}

.ai-retry-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex: none;
  padding: 6px 10px;
  border-radius: 6px;
  border: 1px solid currentColor;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
}

.ai-sidebar-footer {
  padding: 10px 12px 12px;
  border-top: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  flex: none;
}

.ai-composer {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  padding: 6px 6px 6px 12px;
  border-radius: var(--map-card-radius, 10px);
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle);
}

.ai-composer:focus-within {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 16%, transparent);
}

.ai-composer textarea {
  flex: 1;
  min-width: 0;
  min-height: 24px;
  max-height: 112px;
  padding: 6px 0;
  border: 0;
  background: transparent;
  color: var(--text-main);
  font-size: 13.5px;
  line-height: 1.4;
  resize: none;
  outline: none;
  box-shadow: none;
}

.ai-composer textarea:focus,
.ai-composer textarea:focus-visible {
  outline: none !important;
  box-shadow: none !important;
}

.ai-composer textarea::placeholder {
  color: var(--text-muted);
}

.ai-send-btn {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: var(--map-control-radius, 8px);
  background: var(--color-primary);
  color: #ffffff;
  flex: none;
  cursor: pointer;
}

.ai-send-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.ai-send-btn.is-stop {
  background: #c4242a;
}

@media (max-width: 767px) {
  .ai-sidebar {
    top: auto;
    left: 12px;
    right: 12px;
    bottom: 12px;
    width: auto;
    height: min(58dvh, calc(100dvh - 164px));
  }
}

@media (prefers-reduced-motion: reduce) {
  .ai-spin {
    animation: none;
  }
}

.ai-stop-order-badge {
  display: inline-grid;
  place-items: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--color-primary);
  color: #ffffff;
  font-size: 11px;
  font-weight: 800;
}

.ai-tour-confirm-card {
  margin-top: 10px;
  padding: 12px;
  border-radius: var(--map-card-radius, 12px);
  border: 1px solid color-mix(in srgb, var(--color-primary) 30%, var(--border-subtle));
  background: color-mix(in srgb, var(--color-primary-subtle) 65%, var(--bg-surface));
  display: grid;
  gap: 10px;
}

.ai-tour-confirm-info {
  display: grid;
  gap: 3px;
}

.ai-tour-confirm-info strong {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-main);
}

.ai-tour-confirm-info small {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  color: var(--text-muted);
}

.ai-tour-confirm-info small.is-saved {
  color: var(--map-primary-text);
  font-weight: 650;
}

.ai-tour-confirm-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.ai-tour-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 32px;
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-main);
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
}

.ai-tour-btn:hover:not(:disabled) {
  border-color: var(--map-primary-text);
}

.ai-tour-btn.is-primary {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: #ffffff;
}

.ai-tour-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.ai-applied-constraints {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-bottom: 8px;
}

.ai-applied-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--color-primary) 26%, var(--border-subtle));
  background: color-mix(in srgb, var(--color-primary-subtle) 55%, var(--bg-surface-subtle));
  color: var(--map-primary-text);
  font-size: 11px;
  font-weight: 600;
  line-height: 1.4;
}

.ai-followup-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.ai-followup-btn {
  display: inline-flex;
  align-items: center;
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--color-primary) 32%, var(--border-subtle));
  background: color-mix(in srgb, var(--color-primary) 7%, var(--bg-surface));
  color: var(--map-primary-text);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
  transition: background-color 140ms ease, border-color 140ms ease;
}

.ai-followup-btn:hover:not(:disabled) {
  background: color-mix(in srgb, var(--color-primary) 14%, var(--bg-surface));
  border-color: var(--color-primary);
}

.ai-followup-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.ai-day-header-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.ai-day-stop-count {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
  white-space: nowrap;
}

.ai-period-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 2px;
}

.ai-period-tab {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 999px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-secondary);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;
}

.ai-period-tab small {
  font-size: 10.5px;
  font-weight: 700;
  opacity: 0.78;
}

.ai-period-tab[aria-selected='true'] {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: #ffffff;
}

.ai-period-tab[aria-selected='true'] small {
  opacity: 0.92;
}

.ai-progress-timeline {
  overflow-x: auto;
  padding: 10px 6px 8px;
  margin: 2px 0;
  border-radius: 12px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle);
  scrollbar-width: thin;
}

.ai-timeline-track {
  display: flex;
  align-items: flex-start;
  min-width: max-content;
  padding: 0 4px;
}

.ai-timeline-connector {
  width: 24px;
  height: 2.5px;
  margin-top: 13px;
  flex: none;
  border-radius: 999px;
  background: color-mix(in srgb, var(--border-subtle) 85%, var(--text-muted));
  transition: background-color 160ms ease;
}

.ai-timeline-connector.is-passed {
  background: var(--color-primary);
}

.ai-timeline-node {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  width: 78px;
  flex: none;
  padding: 0 2px;
  border: 0;
  background: transparent;
  color: var(--text-main);
  cursor: pointer;
  text-align: center;
}

.ai-timeline-dot {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 999px;
  background: var(--bg-surface);
  border: 2px solid var(--border-subtle);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  transition: transform 150ms ease, background-color 150ms ease, border-color 150ms ease, box-shadow 150ms ease;
}

.ai-timeline-node[data-period='morning'] .ai-timeline-dot {
  border-color: rgba(217, 119, 6, 0.55);
  color: #b45309;
}

.ai-timeline-node[data-period='noon'] .ai-timeline-dot {
  border-color: rgba(234, 88, 12, 0.55);
  color: #c2410c;
}

.ai-timeline-node[data-period='afternoon'] .ai-timeline-dot {
  border-color: rgba(15, 110, 86, 0.55);
  color: #0f6e56;
}

.ai-timeline-node[data-period='evening'] .ai-timeline-dot {
  border-color: rgba(79, 70, 229, 0.55);
  color: #4338ca;
}

.ai-timeline-node.is-offline .ai-timeline-dot {
  border-style: dashed;
}

.ai-timeline-node:hover .ai-timeline-dot {
  transform: scale(1.08);
}

.ai-timeline-node.is-selected .ai-timeline-dot {
  background: var(--color-primary);
  border-color: var(--color-primary);
  border-style: solid;
  color: #ffffff;
  transform: scale(1.1);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 24%, transparent);
}

.ai-timeline-period {
  font-size: 10px;
  font-weight: 700;
  color: var(--text-muted);
  line-height: 1.1;
}

.ai-timeline-node.is-selected .ai-timeline-period {
  color: var(--map-primary-text);
}

.ai-timeline-name {
  font-size: 11px;
  font-weight: 600;
  line-height: 1.25;
  color: var(--text-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  max-width: 74px;
}

.ai-timeline-node.is-selected .ai-timeline-name {
  color: var(--text-main);
  font-weight: 700;
}

.ai-timeline-focus-wrap {
  display: grid;
  gap: 6px;
}

.ai-timeline-focus-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11.5px;
  font-weight: 650;
  color: var(--text-muted);
  padding: 0 2px;
}

.ai-timeline-steppers {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.ai-stepper-btn {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 7px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-main);
  cursor: pointer;
}

.ai-stepper-btn:hover:not(:disabled) {
  border-color: var(--color-primary);
  color: var(--map-primary-text);
}

.ai-stepper-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.ai-entity-card.is-inline {
  margin: 6px 0 12px;
}

.ai-inline-map-bar {
  display: flex;
  justify-content: flex-end;
  margin-top: 6px;
}

.ai-own-service-tag {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--color-primary) 14%, transparent);
  color: var(--map-primary-text);
  border: 1px solid color-mix(in srgb, var(--color-primary) 32%, transparent);
  font-size: 10.5px;
  font-weight: 700;
}
</style>

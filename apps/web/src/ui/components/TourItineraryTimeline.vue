<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Info,
  Navigation,
  Store,
} from 'lucide-vue-next'
import type { TourStopPeriod } from '../../services/tour.service'
import { TOUR_PERIOD_LABELS, tourDayColor } from '../../utils/tour-map'

export type PeriodFilterValue = 'all' | TourStopPeriod

export interface TimelineStopItem {
  entityType: 'tourism' | 'service'
  entityId: string
  name: string
  period: TourStopPeriod
  note?: string | null
  address?: string | null
  thumbnailUrl?: string | null
  currentlyOnline?: boolean
  available?: boolean
}

export interface TimelineDayItem {
  day: number
  title: string
  stops: TimelineStopItem[]
}

const PERIOD_ORDER: TourStopPeriod[] = [
  'morning',
  'noon',
  'afternoon',
  'evening',
  'any',
]

interface Props {
  days: TimelineDayItem[]
  selectedDay: number | 'all'
  selectedPeriod?: PeriodFilterValue
  activeStopKey?: string | null
  activeEntityId?: string | null
  showAllDaysButton?: boolean
  resolveThumbnail?: (stop: TimelineStopItem, day: number, stIdx: number) => string | null
}

const props = withDefaults(defineProps<Props>(), {
  selectedPeriod: 'all',
  activeStopKey: null,
  activeEntityId: null,
  showAllDaysButton: true,
  resolveThumbnail: undefined,
})

const emit = defineEmits<{
  (e: 'select-day', day: number): void
  (e: 'select-all-days'): void
  (e: 'select-period', payload: { day: number; period: PeriodFilterValue }): void
  (
    e: 'focus-stop',
    payload: { day: number; stop: TimelineStopItem; stopIndex: number; globalOrder: number },
  ): void
  (e: 'navigate-stop', payload: { day: number; stop: TimelineStopItem; stopIndex: number }): void
  (e: 'detail-stop', payload: { day: number; stop: TimelineStopItem; stopIndex: number }): void
}>()

const openDropdownDay = ref<number | null>(null)
const selectedStopIdx = ref<number | null>(null)
const brokenThumbs = ref<Record<string, boolean>>({})
const rootEl = ref<HTMLElement | null>(null)

function handleDocClick(ev: MouseEvent) {
  if (openDropdownDay.value === null) return
  const target = ev.target as Node | null
  if (rootEl.value && target && rootEl.value.contains(target)) return
  openDropdownDay.value = null
}

function handleDocKeydown(ev: KeyboardEvent) {
  if (ev.key === 'Escape' && openDropdownDay.value !== null) {
    openDropdownDay.value = null
  }
}

onMounted(() => {
  if (typeof document !== 'undefined') {
    document.addEventListener('click', handleDocClick)
    document.addEventListener('keydown', handleDocKeydown)
  }
})

onUnmounted(() => {
  if (typeof document !== 'undefined') {
    document.removeEventListener('click', handleDocClick)
    document.removeEventListener('keydown', handleDocKeydown)
  }
})

function cleanNoteText(raw?: string | null): string {
  if (!raw) return ''
  return raw.replace(/\*\*/g, '').trim()
}

function dayPeriodOptions(
  day: TimelineDayItem,
): Array<{ id: PeriodFilterValue; label: string; count: number }> {
  const counts = new Map<TourStopPeriod, number>()
  for (const s of day.stops) {
    const p = s.period ?? 'any'
    counts.set(p, (counts.get(p) ?? 0) + 1)
  }
  const present = PERIOD_ORDER.filter((p) => (counts.get(p) ?? 0) > 0)
  if (present.length < 2) return []
  return [
    { id: 'all', label: 'Cả ngày', count: day.stops.length },
    ...present.map((p) => ({
      id: p as PeriodFilterValue,
      label: TOUR_PERIOD_LABELS[p] || p,
      count: counts.get(p) ?? 0,
    })),
  ]
}

const activeDay = computed<TimelineDayItem | null>(() => {
  if (!props.days.length) return null
  if (props.selectedDay === 'all') return props.days[0] ?? null
  return props.days.find((d) => d.day === props.selectedDay) ?? props.days[0] ?? null
})

const showFilterBar = computed(() => {
  if (props.days.length > 1) return true
  const d = props.days[0]
  return Boolean(d && dayPeriodOptions(d).length > 1)
})

function stopGlobalNumber(dayNum: number, stopIndex: number): number {
  let offset = 0
  for (const d of props.days) {
    if (d.day === dayNum) return offset + stopIndex + 1
    offset += d.stops.length
  }
  return stopIndex + 1
}

const filteredEntries = computed(() => {
  const day = activeDay.value
  if (!day) return []
  const period = props.selectedPeriod ?? 'all'
  return day.stops
    .map((stop, stIdx) => ({
      stop,
      stIdx,
      globalNum: stopGlobalNumber(day.day, stIdx),
    }))
    .filter((entry) => period === 'all' || (entry.stop.period ?? 'any') === period)
})

const focusedEntry = computed(() => {
  const entries = filteredEntries.value
  const day = activeDay.value
  if (!entries.length || !day) return null
  if (props.activeStopKey) {
    const matched = entries.find(
      (e) =>
        props.activeStopKey ===
        `${day.day}:${e.stIdx}:${e.stop.entityType}:${e.stop.entityId}`,
    )
    if (matched) return matched
  }
  if (selectedStopIdx.value !== null) {
    const matched = entries.find((e) => e.stIdx === selectedStopIdx.value)
    if (matched) return matched
  }
  return entries[0]!
})

const focusedPosition = computed(() => {
  const current = focusedEntry.value
  if (!current) return -1
  return filteredEntries.value.findIndex((e) => e.stIdx === current.stIdx)
})

function isStopActive(dayNum: number, stIdx: number, stop: TimelineStopItem): boolean {
  if (props.activeStopKey) {
    return props.activeStopKey === `${dayNum}:${stIdx}:${stop.entityType}:${stop.entityId}`
  }
  if (props.activeEntityId) {
    return props.activeEntityId === stop.entityId
  }
  return false
}

function getThumbSrc(stop: TimelineStopItem, dayNum: number, stIdx: number): string | null {
  const key = `${dayNum}:${stIdx}:${stop.entityId}`
  if (brokenThumbs.value[key]) return null
  if (props.resolveThumbnail) return props.resolveThumbnail(stop, dayNum, stIdx)
  return stop.thumbnailUrl ?? null
}

function markThumbBroken(dayNum: number, stIdx: number, entityId: string): void {
  brokenThumbs.value[`${dayNum}:${stIdx}:${entityId}`] = true
}

function handleDayMainClick(dayNum: number): void {
  openDropdownDay.value = null
  selectedStopIdx.value = null
  emit('select-day', dayNum)
}

function toggleDayDropdown(dayNum: number): void {
  openDropdownDay.value = openDropdownDay.value === dayNum ? null : dayNum
}

function handlePickPeriod(dayNum: number, period: PeriodFilterValue): void {
  openDropdownDay.value = null
  selectedStopIdx.value = null
  emit('select-period', { day: dayNum, period })
}

function handleSelectStop(dayNum: number, stop: TimelineStopItem, stIdx: number, globalNum: number): void {
  selectedStopIdx.value = stIdx
  emit('focus-stop', { day: dayNum, stop, stopIndex: stIdx, globalOrder: globalNum })
}

function stepStop(delta: -1 | 1): void {
  const day = activeDay.value
  const entries = filteredEntries.value
  if (!day || entries.length < 2) return
  const pos = Math.max(0, focusedPosition.value)
  const next = entries[Math.max(0, Math.min(entries.length - 1, pos + delta))]
  if (next) {
    handleSelectStop(day.day, next.stop, next.stIdx, next.globalNum)
  }
}

function activePeriodShortLabel(dayNum: number): string | null {
  if (activeDay.value?.day !== dayNum) return null
  if (!props.selectedPeriod || props.selectedPeriod === 'all') return null
  return TOUR_PERIOD_LABELS[props.selectedPeriod] || props.selectedPeriod
}
</script>

<template>
  <div ref="rootEl" class="tit-root">
    <!-- Day tabs with inline Period dropdown -->
    <div
      v-if="showFilterBar"
      class="tit-filter-bar ai-day-tabs"
      role="tablist"
      aria-label="Chọn ngày và buổi trong lịch trình"
    >
      <div
        v-for="d in days"
        :key="d.day"
        class="tit-day-split"
        :class="{
          'is-selected': selectedDay !== 'all' ? activeDay?.day === d.day : days.length === 1,
          'is-open': openDropdownDay === d.day,
        }"
      >
        <button
          type="button"
          role="tab"
          class="tit-day-main ai-day-tab"
          :aria-selected="selectedDay !== 'all' ? activeDay?.day === d.day : days.length === 1"
          @click="handleDayMainClick(d.day)"
        >
          <span
            class="tit-day-color-dot"
            :style="{ backgroundColor: tourDayColor(d.day) }"
            aria-hidden="true"
          />
          {{
            activePeriodShortLabel(d.day)
              ? `Ngày ${d.day} · ${activePeriodShortLabel(d.day)}`
              : `Ngày ${d.day} (${d.stops.length})`
          }}
        </button>

        <button
          v-if="dayPeriodOptions(d).length > 1"
          type="button"
          class="tit-day-caret"
          :aria-expanded="openDropdownDay === d.day"
          :aria-label="`Chọn buổi cho Ngày ${d.day}`"
          title="Lọc theo buổi"
          @click.stop="toggleDayDropdown(d.day)"
        >
          <ChevronDown :size="13" aria-hidden="true" />
        </button>

        <div
          v-if="openDropdownDay === d.day && dayPeriodOptions(d).length > 1"
          class="tit-period-menu"
          role="menu"
          :aria-label="`Buổi trong Ngày ${d.day}`"
        >
          <button
            v-for="opt in dayPeriodOptions(d)"
            :key="opt.id"
            type="button"
            role="menuitemradio"
            class="tit-period-option"
            :data-period="opt.id"
            :aria-checked="activeDay?.day === d.day && selectedPeriod === opt.id"
            @click.stop="handlePickPeriod(d.day, opt.id)"
          >
            <span class="tit-period-dot" :data-period="opt.id" aria-hidden="true" />
            <span class="tit-period-option-label">{{ opt.label }}</span>
            <small class="tit-period-option-count">{{ opt.count }}</small>
          </button>
        </div>
      </div>

      <button
        v-if="days.length > 1 && showAllDaysButton"
        type="button"
        class="tit-all-days-btn ai-day-tab is-all-link"
        :aria-selected="selectedDay === 'all'"
        title="Hiển thị toàn bộ các ngày trên bản đồ"
        @click="openDropdownDay = null; emit('select-all-days')"
      >
        Cả tuyến
      </button>
    </div>

    <div v-if="activeDay" class="tit-day-body ai-itinerary-day">
      <div class="tit-day-header-row">
        <h4 class="tit-day-title ai-day-title">{{ activeDay.title }}</h4>
        <span class="tit-day-stop-count">
          {{ filteredEntries.length }} điểm
        </span>
      </div>

      <!-- Compact horizontal progress timeline when day has 3+ stops -->
      <template v-if="activeDay.stops.length >= 3">
        <div
          class="tit-progress-timeline ai-progress-timeline"
          role="list"
          aria-label="Tiến trình các điểm trong ngày"
        >
          <div class="tit-timeline-track">
            <template
              v-for="(entry, posIdx) in filteredEntries"
              :key="`${activeDay.day}-${entry.stop.entityId}-${entry.stIdx}`"
            >
              <div
                v-if="posIdx > 0"
                class="tit-timeline-connector"
                :class="{ 'is-passed': focusedPosition >= posIdx }"
                aria-hidden="true"
              />
              <button
                type="button"
                role="listitem"
                class="tit-timeline-node"
                :data-period="entry.stop.period"
                :class="{
                  'is-selected': focusedEntry?.stIdx === entry.stIdx,
                  'is-offline':
                    entry.stop.entityType === 'service' &&
                    entry.stop.currentlyOnline === false,
                }"
                :aria-current="focusedEntry?.stIdx === entry.stIdx ? 'step' : undefined"
                :title="`${entry.globalNum}. ${entry.stop.name} (${TOUR_PERIOD_LABELS[entry.stop.period] || entry.stop.period})`"
                @click="handleSelectStop(activeDay.day, entry.stop, entry.stIdx, entry.globalNum)"
              >
                <span class="tit-timeline-dot">{{ entry.globalNum }}</span>
                <span class="tit-timeline-period">
                  {{ TOUR_PERIOD_LABELS[entry.stop.period] || entry.stop.period }}
                </span>
                <span class="tit-timeline-name">{{ entry.stop.name }}</span>
              </button>
            </template>
          </div>
        </div>

        <div v-if="focusedEntry" class="tit-focus-wrap">
          <div class="tit-focus-bar">
            <span>
              Điểm {{ focusedEntry.globalNum }} ·
              {{ TOUR_PERIOD_LABELS[focusedEntry.stop.period] || focusedEntry.stop.period }}
            </span>
            <div class="tit-steppers">
              <button
                type="button"
                class="tit-stepper-btn"
                title="Điểm trước"
                aria-label="Điểm trước"
                :disabled="focusedPosition <= 0"
                @click="stepStop(-1)"
              >
                <ChevronLeft :size="14" />
              </button>
              <button
                type="button"
                class="tit-stepper-btn"
                title="Điểm tiếp theo"
                aria-label="Điểm tiếp theo"
                :disabled="focusedPosition >= filteredEntries.length - 1"
                @click="stepStop(1)"
              >
                <ChevronRight :size="14" />
              </button>
            </div>
          </div>

          <div
            class="tit-card is-active ai-entity-card"
            :class="{ 'is-unavailable': focusedEntry.stop.available === false }"
          >
            <button
              type="button"
              class="tit-card-main ai-entity-main"
              @click="
                handleSelectStop(
                  activeDay.day,
                  focusedEntry.stop,
                  focusedEntry.stIdx,
                  focusedEntry.globalNum,
                )
              "
            >
              <div class="tit-card-row">
                <div class="tit-card-thumb" :data-kind="focusedEntry.stop.entityType">
                  <img
                    v-if="getThumbSrc(focusedEntry.stop, activeDay.day, focusedEntry.stIdx)"
                    :src="getThumbSrc(focusedEntry.stop, activeDay.day, focusedEntry.stIdx)!"
                    :alt="focusedEntry.stop.name"
                    loading="lazy"
                    @error="markThumbBroken(activeDay.day, focusedEntry.stIdx, focusedEntry.stop.entityId)"
                  />
                  <Compass
                    v-else-if="focusedEntry.stop.entityType === 'tourism'"
                    :size="20"
                    aria-hidden="true"
                  />
                  <Store v-else :size="20" aria-hidden="true" />
                </div>
                <div class="tit-card-info">
                  <span class="tit-stop-meta">
                    <span class="tit-stop-order-badge">{{ focusedEntry.globalNum }}</span>
                    <span class="tit-period-tag">
                      {{ TOUR_PERIOD_LABELS[focusedEntry.stop.period] || focusedEntry.stop.period }}
                    </span>
                    <span class="tit-type-tag">
                      {{ focusedEntry.stop.entityType === 'tourism' ? 'Điểm du lịch' : 'Dịch vụ' }}
                    </span>
                    <span
                      v-if="
                        focusedEntry.stop.entityType === 'service' &&
                        focusedEntry.stop.currentlyOnline !== undefined
                      "
                      class="tit-status-pill"
                      :data-tone="focusedEntry.stop.currentlyOnline ? 'online' : 'offline'"
                    >
                      {{ focusedEntry.stop.currentlyOnline ? 'Đang mở' : 'Chưa trực tuyến' }}
                    </span>
                  </span>
                  <strong class="tit-entity-name">{{ focusedEntry.stop.name }}</strong>
                  <span v-if="focusedEntry.stop.address" class="tit-entity-address">
                    {{ focusedEntry.stop.address }}
                  </span>
                  <span v-if="cleanNoteText(focusedEntry.stop.note)" class="tit-entity-note">
                    {{ cleanNoteText(focusedEntry.stop.note) }}
                  </span>
                </div>
              </div>
            </button>
            <div class="tit-card-actions">
              <button
                type="button"
                class="tit-action-btn"
                title="Chỉ đường tới điểm này"
                :disabled="focusedEntry.stop.available === false"
                @click="
                  emit('navigate-stop', {
                    day: activeDay.day,
                    stop: focusedEntry.stop,
                    stopIndex: focusedEntry.stIdx,
                  })
                "
              >
                <Navigation :size="13" />
                <span>Chỉ đường</span>
              </button>
              <button
                type="button"
                class="tit-action-btn"
                title="Xem chi tiết"
                :disabled="focusedEntry.stop.available === false"
                @click="
                  emit('detail-stop', {
                    day: activeDay.day,
                    stop: focusedEntry.stop,
                    stopIndex: focusedEntry.stIdx,
                  })
                "
              >
                <Info :size="13" />
                <span>Chi tiết</span>
              </button>
            </div>
          </div>
        </div>
      </template>

      <!-- Short 1-2 stop day: compact list -->
      <div v-else class="tit-short-list ai-day-stops">
        <div
          v-for="entry in filteredEntries"
          :key="`${activeDay.day}-${entry.stop.entityId}-${entry.stIdx}`"
          class="tit-card"
          :class="[
            isStopActive(activeDay.day, entry.stIdx, entry.stop)
              ? 'is-active ai-entity-card'
              : 'ai-entity-card',
            { 'is-unavailable': entry.stop.available === false },
          ]"
        >
          <button
            type="button"
            class="tit-card-main ai-entity-main"
            @click="handleSelectStop(activeDay.day, entry.stop, entry.stIdx, entry.globalNum)"
          >
            <div class="tit-card-row">
              <div class="tit-card-thumb" :data-kind="entry.stop.entityType">
                <img
                  v-if="getThumbSrc(entry.stop, activeDay.day, entry.stIdx)"
                  :src="getThumbSrc(entry.stop, activeDay.day, entry.stIdx)!"
                  :alt="entry.stop.name"
                  loading="lazy"
                  @error="markThumbBroken(activeDay.day, entry.stIdx, entry.stop.entityId)"
                />
                <Compass
                  v-else-if="entry.stop.entityType === 'tourism'"
                  :size="20"
                  aria-hidden="true"
                />
                <Store v-else :size="20" aria-hidden="true" />
              </div>
              <div class="tit-card-info">
                <span class="tit-stop-meta">
                  <span class="tit-stop-order-badge">{{ entry.globalNum }}</span>
                  <span class="tit-period-tag">
                    {{ TOUR_PERIOD_LABELS[entry.stop.period] || entry.stop.period }}
                  </span>
                  <span class="tit-type-tag">
                    {{ entry.stop.entityType === 'tourism' ? 'Điểm du lịch' : 'Dịch vụ' }}
                  </span>
                  <span
                    v-if="
                      entry.stop.entityType === 'service' &&
                      entry.stop.currentlyOnline !== undefined
                    "
                    class="tit-status-pill"
                    :data-tone="entry.stop.currentlyOnline ? 'online' : 'offline'"
                  >
                    {{ entry.stop.currentlyOnline ? 'Đang mở' : 'Chưa trực tuyến' }}
                  </span>
                </span>
                <strong class="tit-entity-name">{{ entry.stop.name }}</strong>
                <span v-if="entry.stop.address" class="tit-entity-address">
                  {{ entry.stop.address }}
                </span>
                <span v-if="cleanNoteText(entry.stop.note)" class="tit-entity-note">
                  {{ cleanNoteText(entry.stop.note) }}
                </span>
              </div>
            </div>
          </button>
          <div class="tit-card-actions">
            <button
              type="button"
              class="tit-action-btn"
              title="Chỉ đường tới điểm này"
              :disabled="entry.stop.available === false"
              @click="
                emit('navigate-stop', {
                  day: activeDay.day,
                  stop: entry.stop,
                  stopIndex: entry.stIdx,
                })
              "
            >
              <Navigation :size="13" />
              <span>Chỉ đường</span>
            </button>
            <button
              type="button"
              class="tit-action-btn"
              title="Xem chi tiết"
              :disabled="entry.stop.available === false"
              @click="
                emit('detail-stop', {
                  day: activeDay.day,
                  stop: entry.stop,
                  stopIndex: entry.stIdx,
                })
              "
            >
              <Info :size="13" />
              <span>Chi tiết</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tit-root {
  display: grid;
  gap: 8px;
}

.tit-filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.tit-day-split {
  position: relative;
  display: inline-flex;
  align-items: stretch;
  border-radius: 999px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  transition: border-color 140ms ease, background-color 140ms ease;
}

.tit-day-split.is-selected {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: #ffffff;
}

.tit-day-main {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
  border-radius: 999px 0 0 999px;
}

.tit-day-split:not(:has(.tit-day-caret)) .tit-day-main {
  border-radius: 999px;
}

.tit-day-count,
.tit-day-period-badge {
  font-size: 11px;
  font-weight: 650;
  opacity: 0.9;
}

.tit-day-caret {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 8px 0 5px;
  border: 0;
  border-left: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  background: transparent;
  color: inherit;
  cursor: pointer;
  border-radius: 0 999px 999px 0;
  transition: background-color 140ms ease;
}

.tit-day-caret:hover {
  background: color-mix(in srgb, currentColor 12%, transparent);
}

.tit-day-split.is-open .tit-day-caret svg {
  transform: rotate(180deg);
}

.tit-day-caret svg {
  transition: transform 140ms ease;
}

.tit-period-menu {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  z-index: 30;
  min-width: 148px;
  padding: 5px;
  border-radius: 11px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-main);
  box-shadow: 0 10px 26px rgba(15, 23, 42, 0.16);
  display: grid;
  gap: 2px;
}

.tit-period-option {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 6px 9px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--text-main);
  font-size: 12px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease;
}

.tit-period-option:hover {
  background: var(--bg-surface-subtle);
}

.tit-period-option[aria-checked='true'] {
  background: color-mix(in srgb, var(--color-primary) 12%, transparent);
  color: var(--map-primary-text);
  font-weight: 700;
}

.tit-period-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex: none;
  background: var(--color-primary);
}

.tit-period-dot[data-period='morning'] {
  background: #d97706;
}
.tit-period-dot[data-period='noon'] {
  background: #ea580c;
}
.tit-period-dot[data-period='afternoon'] {
  background: #0f6e56;
}
.tit-period-dot[data-period='evening'] {
  background: #4f46e5;
}
.tit-period-dot[data-period='all'] {
  background: var(--text-muted);
}

.tit-period-option-label {
  flex: 1;
}

.tit-period-option-count {
  font-size: 11px;
  font-weight: 700;
  color: var(--text-muted);
}

.tit-all-days-btn {
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.tit-all-days-btn[aria-selected='true'] {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: #ffffff;
}

.tit-day-body {
  display: grid;
  gap: 8px;
}

.tit-day-header-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.tit-day-title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: var(--map-primary-text);
}

.tit-day-stop-count {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
  white-space: nowrap;
}

.tit-progress-timeline {
  overflow-x: auto;
  padding: 10px 6px 8px;
  border-radius: 12px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface-subtle);
  scrollbar-width: thin;
}

.tit-timeline-track {
  display: flex;
  align-items: flex-start;
  min-width: max-content;
  padding: 0 4px;
}

.tit-timeline-connector {
  width: 22px;
  height: 2.5px;
  margin-top: 13px;
  flex: none;
  border-radius: 999px;
  background: color-mix(in srgb, var(--border-subtle) 85%, var(--text-muted));
  transition: background-color 160ms ease;
}

.tit-timeline-connector.is-passed {
  background: var(--color-primary);
}

.tit-timeline-node {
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

.tit-timeline-dot {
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

.tit-timeline-node[data-period='morning'] .tit-timeline-dot {
  border-color: rgba(217, 119, 6, 0.55);
  color: #b45309;
}
.tit-timeline-node[data-period='noon'] .tit-timeline-dot {
  border-color: rgba(234, 88, 12, 0.55);
  color: #c2410c;
}
.tit-timeline-node[data-period='afternoon'] .tit-timeline-dot {
  border-color: rgba(15, 110, 86, 0.55);
  color: #0f6e56;
}
.tit-timeline-node[data-period='evening'] .tit-timeline-dot {
  border-color: rgba(79, 70, 229, 0.55);
  color: #4338ca;
}

.tit-timeline-node.is-offline .tit-timeline-dot {
  border-style: dashed;
}

.tit-timeline-node:hover .tit-timeline-dot {
  transform: scale(1.08);
}

.tit-timeline-node.is-selected .tit-timeline-dot {
  background: var(--color-primary);
  border-color: var(--color-primary);
  border-style: solid;
  color: #ffffff;
  transform: scale(1.1);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 24%, transparent);
}

.tit-timeline-period {
  font-size: 10px;
  font-weight: 700;
  color: var(--text-muted);
  line-height: 1.1;
}

.tit-timeline-node.is-selected .tit-timeline-period {
  color: var(--map-primary-text);
}

.tit-timeline-name {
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

.tit-timeline-node.is-selected .tit-timeline-name {
  color: var(--text-main);
  font-weight: 700;
}

.tit-focus-wrap {
  display: grid;
  gap: 6px;
}

.tit-focus-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11.5px;
  font-weight: 650;
  color: var(--text-muted);
  padding: 0 2px;
}

.tit-steppers {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.tit-stepper-btn {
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

.tit-stepper-btn:hover:not(:disabled) {
  border-color: var(--color-primary);
  color: var(--map-primary-text);
}

.tit-stepper-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.tit-short-list {
  display: grid;
  gap: 8px;
}

.tit-card {
  display: grid;
  gap: 8px;
  padding: 10px;
  border-radius: 12px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  transition: border-color 140ms ease, background-color 140ms ease;
}

.tit-card.is-active {
  border-color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 5%, var(--bg-surface));
}

.tit-card.is-unavailable {
  opacity: 0.65;
}

.tit-card-main {
  border: 0;
  padding: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
  color: inherit;
  width: 100%;
}

.tit-card-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.tit-card-thumb {
  width: 44px;
  height: 44px;
  border-radius: 10px;
  overflow: hidden;
  flex: none;
  display: grid;
  place-items: center;
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
  border: 1px solid var(--border-subtle);
}

.tit-card-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.tit-card-info {
  min-width: 0;
  flex: 1;
  display: grid;
  gap: 3px;
}

.tit-stop-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}

.tit-stop-order-badge {
  display: inline-grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border-radius: 999px;
  background: var(--color-primary);
  color: #ffffff;
  font-size: 11px;
  font-weight: 800;
}

.tit-period-tag,
.tit-type-tag,
.tit-status-pill {
  font-size: 10.5px;
  font-weight: 650;
  padding: 1.5px 6px;
  border-radius: 6px;
}

.tit-period-tag {
  background: color-mix(in srgb, var(--color-primary) 10%, transparent);
  color: var(--map-primary-text);
}

.tit-type-tag {
  background: var(--bg-surface-subtle);
  color: var(--text-secondary);
}

.tit-status-pill[data-tone='online'] {
  background: rgba(16, 185, 129, 0.12);
  color: #047857;
}

.tit-status-pill[data-tone='offline'] {
  background: var(--bg-surface-subtle);
  color: var(--text-muted);
}

.tit-entity-name {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-main);
  line-height: 1.3;
}

.tit-entity-address {
  font-size: 11.5px;
  color: var(--text-muted);
  line-height: 1.35;
}

.tit-entity-note {
  font-size: 11.5px;
  color: var(--text-secondary);
  line-height: 1.4;
}

.tit-card-actions {
  display: flex;
  gap: 8px;
  padding-top: 6px;
  border-top: 1px solid var(--border-subtle);
}

.tit-action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 8px;
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-main);
  font-size: 11.5px;
  font-weight: 650;
  cursor: pointer;
}

.tit-action-btn:hover:not(:disabled) {
  border-color: var(--color-primary);
  color: var(--map-primary-text);
}

.tit-action-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.tit-day-main {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.tit-day-color-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex: none;
  box-shadow: 0 0 0 1.5px rgba(255, 255, 255, 0.85);
}
</style>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  Bell,
  Check,
  CheckCircle2,
  Info,
  RefreshCw,
  ShieldAlert,
} from 'lucide-vue-next'
import { api } from '../../services/api'
import { subscribeConnectionUpdates } from '../../services/connection-updates'
import { useAuthStore } from '../../store/auth'
import {
  countUnreadNotifications,
  formatNotificationTime,
  loadSeenNotificationIds,
  markNotificationsSeen,
  saveSeenNotificationIds,
  type UserNotificationItem,
} from '../../utils/user-notifications'

const emit = defineEmits<{
  (
    e: 'open-feedback',
    scope: { sourceKind?: 'REQUEST' | 'CONNECTION'; sourceId?: string },
  ): void
  (e: 'open-profile'): void
  (e: 'opened'): void
}>()

const authStore = useAuthStore()
const anchorRef = ref<HTMLElement | null>(null)
const isOpen = ref(false)
const loading = ref(false)
const error = ref('')
const items = ref<UserNotificationItem[]>([])
const seenIds = ref<Set<string>>(new Set())

let identityEpoch = 0
let inFlight = false
let pollTimer: ReturnType<typeof setInterval> | undefined
let stopSocket: (() => void) | undefined

const currentUserId = computed(() => authStore.user?.id || '')
const unreadCount = computed(() =>
  countUnreadNotifications(items.value, seenIds.value),
)

async function refresh(force = false) {
  const userId = currentUserId.value
  if (!authStore.isAuthenticated || !userId) return
  if (
    !force &&
    ((typeof document !== 'undefined' &&
      document.visibilityState === 'hidden') ||
      (typeof navigator !== 'undefined' && navigator.onLine === false))
  ) {
    return
  }
  if (inFlight) return
  inFlight = true
  const epoch = identityEpoch
  loading.value = items.value.length === 0
  error.value = ''
  try {
    const res = await api.get<{ items: UserNotificationItem[] }>(
      '/feedback/notifications',
    )
    if (epoch !== identityEpoch || currentUserId.value !== userId) return
    items.value = Array.isArray(res?.items) ? res.items : []
  } catch (e) {
    if (epoch === identityEpoch && currentUserId.value === userId) {
      error.value =
        e instanceof Error ? e.message : 'Không tải được thông báo lúc này.'
    }
  } finally {
    inFlight = false
    if (epoch === identityEpoch) loading.value = false
  }
}

function toggle() {
  isOpen.value = !isOpen.value
  if (isOpen.value) {
    emit('opened')
    void refresh(true)
  }
}

function close() {
  isOpen.value = false
}

function markAllSeen() {
  const userId = currentUserId.value
  if (!userId || !items.value.length) return
  const ids = items.value.map((item) => item.id)
  seenIds.value = markNotificationsSeen(seenIds.value, ids)
  saveSeenNotificationIds(userId, seenIds.value)
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent('loca-notifications-seen', { detail: { ids } }))
  }
}

function selectItem(item: UserNotificationItem) {
  const userId = currentUserId.value
  if (userId && item.id) {
    seenIds.value = markNotificationsSeen(seenIds.value, [item.id])
    saveSeenNotificationIds(userId, seenIds.value)
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('loca-notifications-seen', { detail: { ids: [item.id] } }))
    }
  }
  isOpen.value = false
  if (item.sourceKind && item.sourceId) {
    emit('open-feedback', {
      sourceKind: item.sourceKind,
      sourceId: item.sourceId,
    })
    return
  }
  if (item.serviceId) {
    emit('open-profile')
    return
  }
  emit('open-feedback', {})
}

function openHistory() {
  isOpen.value = false
  emit('open-feedback', {})
}

function handleDocumentPointerDown(e: MouseEvent) {
  const target = e.target as Node
  if (anchorRef.value && !anchorRef.value.contains?.(target)) {
    isOpen.value = false
  }
}

function handleKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape' && isOpen.value) {
    isOpen.value = false
  }
}

function handleVisibilityChange() {
  if (
    typeof document !== 'undefined' &&
    document.visibilityState === 'visible'
  ) {
    void refresh(true)
  }
}

function handleFocusRefresh() {
  void refresh(true)
}

function handleExternalRefresh() {
  if (currentUserId.value) {
    seenIds.value = loadSeenNotificationIds(currentUserId.value)
  }
  void refresh(true)
}

watch(
  [() => authStore.isAuthenticated, currentUserId],
  ([authed, userId]) => {
    identityEpoch++
    inFlight = false
    isOpen.value = false
    error.value = ''
    items.value = []
    seenIds.value =
      authed && userId ? loadSeenNotificationIds(userId) : new Set()
    if (authed && userId) {
      void refresh(true)
    }
  },
  { immediate: true },
)

watch(
  () => authStore.accessToken,
  (token) => {
    stopSocket?.()
    stopSocket = undefined
    if (token) {
      stopSocket = subscribeConnectionUpdates(token, () => void refresh(true))
    }
  },
  { immediate: true },
)

onMounted(() => {
  if (typeof document !== 'undefined') {
    document.addEventListener?.('pointerdown', handleDocumentPointerDown)
    document.addEventListener?.('visibilitychange', handleVisibilityChange)
  }
  if (typeof window !== 'undefined') {
    window.addEventListener?.('keydown', handleKeyDown)
    window.addEventListener?.('focus', handleFocusRefresh)
    window.addEventListener?.('loca-notifications-refresh', handleExternalRefresh)
  }
  pollTimer = setInterval(() => void refresh(false), 15_000)
})

onUnmounted(() => {
  identityEpoch++
  stopSocket?.()
  if (pollTimer) clearInterval(pollTimer)
  if (typeof document !== 'undefined') {
    document.removeEventListener?.('pointerdown', handleDocumentPointerDown)
    document.removeEventListener?.('visibilitychange', handleVisibilityChange)
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener?.('keydown', handleKeyDown)
    window.removeEventListener?.('focus', handleFocusRefresh)
    window.removeEventListener?.('loca-notifications-refresh', handleExternalRefresh)
  }
})

defineExpose({ close, refresh })
</script>

<template>
  <div ref="anchorRef" class="map-menu-anchor">
    <button
      type="button"
      class="map-icon-button map-notif-button"
      aria-label="Thông báo"
      :title="unreadCount ? `Thông báo (${unreadCount} chưa đọc)` : 'Thông báo'"
      :aria-expanded="isOpen"
      @click="toggle"
    >
      <Bell :size="20" aria-hidden="true" />
      <span v-if="unreadCount > 0" class="map-notif-badge" aria-hidden="true">
        {{ unreadCount > 99 ? '99+' : unreadCount }}
      </span>
    </button>

    <div
      v-if="isOpen"
      class="map-menu map-notif-menu"
      role="region"
      aria-label="Danh sách thông báo"
    >
      <div class="map-notif-head">
        <div class="map-notif-head-title">
          <strong>Thông báo</strong>
          <span v-if="unreadCount > 0" class="map-notif-unread-pill">
            {{ unreadCount }} mới
          </span>
        </div>
        <div class="map-notif-head-actions">
          <button
            v-if="unreadCount > 0"
            type="button"
            class="map-notif-action-btn"
            @click="markAllSeen"
          >
            <Check :size="14" aria-hidden="true" />
            <span>Đánh dấu đã đọc</span>
          </button>
          <button
            type="button"
            class="map-notif-refresh-btn"
            aria-label="Tải lại thông báo"
            title="Tải lại thông báo"
            :disabled="loading"
            @click="refresh(true)"
          >
            <RefreshCw :size="14" aria-hidden="true" />
          </button>
        </div>
      </div>

      <p v-if="loading && !items.length" class="map-notif-state" role="status">
        Đang tải thông báo…
      </p>
      <div v-else-if="error && !items.length" class="map-notif-state is-error" role="alert">
        <p>{{ error }}</p>
        <button type="button" class="map-notif-retry-btn" @click="refresh(true)">
          Thử lại
        </button>
      </div>
      <p v-else-if="!items.length" class="map-notif-state">
        Chưa có thông báo nào.
      </p>
      <div v-else class="map-notif-list">
        <button
          v-for="item in items"
          :key="item.id"
          type="button"
          class="map-notif-item"
          :class="{ 'is-unread': !seenIds.has(item.id) }"
          :data-tone="item.tone"
          @click="selectItem(item)"
        >
          <span class="map-notif-icon" :data-tone="item.tone" aria-hidden="true">
            <ShieldAlert
              v-if="item.tone === 'warning' || item.tone === 'danger'"
              :size="16"
            />
            <CheckCircle2 v-else-if="item.tone === 'success'" :size="16" />
            <Info v-else :size="16" />
          </span>
          <span class="map-notif-body">
            <strong class="map-notif-item-title">{{ item.title }}</strong>
            <span class="map-notif-item-msg">{{ item.message }}</span>
            <time class="map-notif-item-time">{{ formatNotificationTime(item.at) }}</time>
          </span>
          <span
            v-if="!seenIds.has(item.id)"
            class="map-notif-dot"
            aria-label="Chưa đọc"
          />
        </button>
      </div>

      <div class="map-notif-footer">
        <button type="button" @click="openHistory">Xem lịch sử báo cáo</button>
      </div>
    </div>
  </div>
</template>

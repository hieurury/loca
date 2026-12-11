export interface UserNotificationItem {
  id: string
  kind:
    | 'REPORT_FILED'
    | 'REPORT_DECIDED'
    | 'REPORT_APPEAL_DECIDED'
    | 'SERVICE_SUSPENDED'
    | 'SERVICE_UNSUSPENDED'
  tone: 'warning' | 'danger' | 'info' | 'success'
  title: string
  message: string
  at: string
  sourceKind?: 'REQUEST' | 'CONNECTION'
  sourceId?: string
  reportId?: string
  serviceId?: string
  serviceName?: string
  target?: 'SERVICE' | 'ACCOUNT'
  outcome?: string
  sanction?: string
}

const STORAGE_PREFIX = 'loca_notifications_seen:'
const TOASTED_STORAGE_PREFIX = 'loca_notifications_toasted:'
const MAX_STORED_SEEN_IDS = 200

export function decisionNotificationId(decision: {
  id: string
  type: string
  at?: string | null
}): string {
  if (decision.type === 'filed') {
    return `report-filed:${decision.id}`
  }
  return `report-decision:${decision.id}:${decision.type}:${decision.at ?? ''}`
}

function storageAvailable(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    return window.localStorage
  } catch {
    return null
  }
}

export function loadSeenNotificationIds(userId: string): Set<string> {
  return loadStoredNotificationIds(STORAGE_PREFIX, userId)
}

export function saveSeenNotificationIds(
  userId: string,
  ids: Iterable<string>,
): void {
  saveStoredNotificationIds(STORAGE_PREFIX, userId, ids)
}

export function loadToastedNotificationIds(userId: string): Set<string> {
  return loadStoredNotificationIds(TOASTED_STORAGE_PREFIX, userId)
}

export function saveToastedNotificationIds(
  userId: string,
  ids: Iterable<string>,
): void {
  saveStoredNotificationIds(TOASTED_STORAGE_PREFIX, userId, ids)
}

function loadStoredNotificationIds(prefix: string, userId: string): Set<string> {
  const id = userId.trim()
  if (!id) return new Set()
  const storage = storageAvailable()
  if (!storage) return new Set()
  try {
    const raw = storage.getItem(`${prefix}${id}`)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return new Set()
    return new Set(
      parsed.filter((item): item is string => typeof item === 'string' && item.length > 0),
    )
  } catch {
    return new Set()
  }
}

function saveStoredNotificationIds(
  prefix: string,
  userId: string,
  ids: Iterable<string>,
): void {
  const id = userId.trim()
  if (!id) return
  const storage = storageAvailable()
  if (!storage) return
  try {
    const unique: string[] = []
    const seen = new Set<string>()
    for (const item of ids) {
      if (typeof item === 'string' && item && !seen.has(item)) {
        seen.add(item)
        unique.push(item)
      }
    }
    const capped =
      unique.length > MAX_STORED_SEEN_IDS
        ? unique.slice(unique.length - MAX_STORED_SEEN_IDS)
        : unique
    storage.setItem(`${prefix}${id}`, JSON.stringify(capped))
  } catch {
    // Ignore storage quota / restricted storage environments
  }
}

export function countUnreadNotifications(
  items: UserNotificationItem[],
  seenIds: ReadonlySet<string>,
): number {
  let count = 0
  for (const item of items) {
    if (item?.id && !seenIds.has(item.id)) count++
  }
  return count
}

export function markNotificationsSeen(
  seenIds: ReadonlySet<string>,
  ids: Iterable<string>,
): Set<string> {
  const next = new Set(seenIds)
  for (const id of ids) {
    if (typeof id === 'string' && id) {
      next.add(id)
    }
  }
  if (next.size <= MAX_STORED_SEEN_IDS) return next
  const trimmed = Array.from(next).slice(next.size - MAX_STORED_SEEN_IDS)
  return new Set(trimmed)
}

export function formatNotificationTime(
  iso?: string,
  nowMs = Date.now(),
): string {
  if (!iso) return ''
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return ''
  const diffMs = Math.max(0, nowMs - ts)
  const diffMin = Math.floor(diffMs / 60_000)
  if (diffMin < 1) return 'Vừa xong'
  if (diffMin < 60) return `${diffMin} phút trước`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour} giờ trước`
  const diffDay = Math.floor(diffHour / 24)
  if (diffDay < 7) return `${diffDay} ngày trước`
  return new Date(ts).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

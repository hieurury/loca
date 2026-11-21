import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import { adminService, type ServiceItem, type UserItem } from '../services/admin.service'
import { adminApi, authenticatedFetch, ADMIN_ACCESS_TOKEN_KEY, API_BASE_URL } from '../services/api'

export type MapPoint = [number, number]
export interface MapPlace {
  id: string
  publication_status: string
  profile: {
    name: string
    location?: { coordinates: MapPoint }
    address?: string
    summary?: string
    description?: string
    operation_status?: string
    opening_hours?: {
      weekdays?: number[]
      opens_at?: string
      closes_at?: string
      is_closed?: boolean
      valid_from?: string
      valid_to?: string
      note?: string
    }[]
  }
  categories: { id: string; name: string; code: string }[]
}

interface Page<T> { rows: T[]; total: number }
async function allPages<T extends { id: string }>(read: (page: number) => Promise<Page<T>>) {
  const first = await read(1)
  const rows = new Map(first.rows.map(row => [row.id, row]))
  for (let page = 2; (page - 1) * 100 < first.total; page++) {
    const next = await read(page)
    for (const row of next.rows) rows.set(row.id, row)
  }
  return [...rows.values()]
}

interface LiveUpdate {
  point?: MapPoint
  at?: number
  status?: string
}

export function validPoint(lng: unknown, lat: unknown): MapPoint | null {
  return typeof lng === 'number' && typeof lat === 'number' &&
    Number.isFinite(lng) && Number.isFinite(lat) && Math.abs(lng) <= 180 && Math.abs(lat) <= 90
    ? [lng, lat] : null
}

export const useSystemMapStore = defineStore('admin-system-map', () => {
  const services = shallowRef<ServiceItem[]>([])
  const users = shallowRef<UserItem[]>([])
  const places = shallowRef<MapPlace[]>([])
  const live = shallowRef<Record<string, LiveUpdate>>({})
  const loading = ref(false)
  const errors = ref<string[]>([])
  const updatedAt = ref(0)
  const connected = ref(false)
  let owner = ''
  let epoch = 0
  let stream: AbortController | undefined

  function useAccount(id: string) {
    if (id === owner) return
    disconnect()
    owner = id
    epoch++
    services.value = []
    users.value = []
    places.value = []
    live.value = {}
    errors.value = []
    updatedAt.value = 0
    loading.value = false
  }

  async function refresh(force = false) {
    if (!owner || loading.value || (!force && Date.now() - updatedAt.value < (connected.value ? 60_000 : 20_000))) return
    const revision = epoch
    loading.value = true
    const [s, u, p] = await Promise.allSettled([
      allPages(async page => {
        const result = await adminService.getServices({ page, limit: 100 })
        return { rows: result.data, total: result.total }
      }),
      allPages(async page => {
        const result = await adminService.getUsers({ page, limit: 100 })
        return { rows: result.data, total: result.total }
      }),
      allPages(async page => {
        const result = await adminApi.get<{ items: MapPlace[]; total: number }>(`/tourism/places?page=${page}&limit=100`)
        return { rows: result.items, total: result.total }
      }),
    ])
    if (revision !== epoch) return
    const failed = []
    if (s.status === 'fulfilled') {
      services.value = s.value
      const ids = new Set(s.value.map(row => row.id))
      live.value = Object.fromEntries(Object.entries(live.value).filter(([id]) => ids.has(id)))
    } else failed.push('dịch vụ')
    if (u.status === 'fulfilled') users.value = u.value
    else failed.push('người dùng')
    if (p.status === 'fulfilled') places.value = p.value
    else failed.push('du lịch')
    errors.value = failed
    updatedAt.value = Date.now()
    loading.value = false
  }

  function applyEvent(block: string) {
    const lines = block.split('\n')
    const type = lines.find(line => line.startsWith('event:'))?.slice(6).trim()
    if (type === 'heartbeat') return
    const data = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5)).join('\n')
    if (!data) return
    const item = JSON.parse(data)
    if (typeof item.serviceId !== 'string' || !/^[0-9a-f-]{36}$/i.test(item.serviceId)) return
    const previous = live.value[item.serviceId] ?? {}
    if (type === 'position') {
      const point = validPoint(item.lng, item.lat)
      if (!point || !Number.isFinite(item.updatedAt) || item.updatedAt <= (previous.at ?? 0)) return
      live.value = { ...live.value, [item.serviceId]: { ...previous, point, at: item.updatedAt } }
    }
    if (type === 'status' && typeof item.status === 'string') {
      live.value = { ...live.value, [item.serviceId]: { ...previous, status: item.isActive ? item.status : 'OFFLINE' } }
    }
  }

  async function connect() {
    if (stream || !owner) return
    const request = new AbortController()
    stream = request
    try {
      const token = localStorage.getItem(ADMIN_ACCESS_TOKEN_KEY)
      if (!token) return
      const response = await authenticatedFetch(`${API_BASE_URL}/admin/map/events`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
        signal: request.signal,
      })
      if (!response.ok || !response.body || !response.headers.get('content-type')?.includes('text/event-stream')) return
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let buffer = ''
      try {
        while (!request.signal.aborted) {
          const { done, value } = await reader.read()
          if (done || request.signal.aborted) break
          connected.value = true
          buffer += value
          const events = buffer.split(/\r?\n\r?\n/)
          buffer = events.pop() ?? ''
          for (const event of events) {
            try { applyEvent(event) } catch { /* Skip malformed event frames. */ }
          }
        }
      } finally {
        await reader.cancel().catch(() => undefined)
        reader.releaseLock()
      }
    } catch {
      // The map continues to display the latest successful snapshot.
    } finally {
      if (stream === request) {
        stream = undefined
        connected.value = false
      }
    }
  }

  function disconnect() {
    stream?.abort()
    stream = undefined
    connected.value = false
  }

  return { services, users, places, live, errors, loading, updatedAt, connected, useAccount, refresh, connect, disconnect }
})

import { api, API_BASE_URL, refreshAccessToken } from './api.js'

export interface AiChatHistoryItem {
  role: 'user' | 'assistant'
  content: string
}

export interface AiUserLocation {
  lat: number
  lng: number
}

export interface AiChatContext {
  userLocation?: AiUserLocation
  radarRadiusKm?: number
  discoveryMode?: 'tourism' | 'services' | 'both'
  modeHint?: 'planning' | 'realtime'
}

export interface AiChatRequest {
  message: string
  history?: AiChatHistoryItem[]
  context?: AiChatContext
}

export interface AiReferenceItem {
  entityType: 'tourism' | 'service'
  id: string
  name: string
  categorySlug?: string | null
  categoryCode?: string | null
  categoryName?: string | null
  serviceTypeName?: string | null
  address?: string | null
  coordinates: [number, number] | null
  thumbnailUrl?: string | null
  distanceKm?: number | null
  currentlyOnline?: boolean
  isOwnedByCurrentUser?: boolean
  hasRoute?: boolean
  ratingAverage?: number | null
  reviewCount?: number | null
  sourceLabel: string
}

export interface AiFocusedMenuItem {
  name: string
  price: number | null
  unit?: string | null
  description?: string | null
}

export interface AiFocusedReviewSample {
  id: string
  rating: number
  comment: string | null
  verified: boolean
  reviewerName?: string | null
  sentiment: 'positive' | 'neutral' | 'critical'
  createdAt: string
}

export interface AiFocusedReviewsSummary {
  count: number
  average: number
  verifiedCount: number
  verifiedAverage: number
  unverifiedCount: number
  unverifiedAverage: number
  distribution: {
    5: number
    4: number
    3: number
    2: number
    1: number
  }
  discrepancyWarning: string | null
  samples: AiFocusedReviewSample[]
}

export interface AiFocusedEntityDetail {
  entityType: 'service' | 'tourism'
  id: string
  name: string
  categoryName?: string | null
  serviceTypeName?: string | null
  address?: string | null
  coordinates: [number, number] | null
  thumbnailUrl?: string | null
  currentlyOnline?: boolean
  hours?: string | null
  priceRange?: {
    from: number | null
    to: number | null
    unit: string
  } | null
  highlights?: string | null
  notes?: string | null
  menu?: AiFocusedMenuItem[]
  totalMenuCount?: number
  reviews?: AiFocusedReviewsSummary
}

export type AiMissingDataReasonCode =
  | 'NO_MATCHING_CATEGORY'
  | 'NO_DATA_IN_AREA'
  | 'NO_ONLINE_SERVICE_NOW'

export interface AiMissingDataItem {
  category?: string
  area?: string
  reasonCode: AiMissingDataReasonCode
  reason: string
}

export interface AiItineraryStop {
  period: 'morning' | 'noon' | 'afternoon' | 'evening' | 'any'
  entityType: 'tourism' | 'service'
  entityId: string
  name: string
  address?: string | null
  categoryName?: string | null
  coordinates: [number, number] | null
  thumbnailUrl?: string | null
  currentlyOnline?: boolean
  note: string
}

export interface AiItineraryDay {
  day: number
  title: string
  stops: AiItineraryStop[]
}

export interface AiTourDraft {
  title: string
  description: string | null
  areaName: string | null
  days: AiItineraryDay[]
  requiresConfirmation: boolean
  savedTourId?: string | null
}

export type AiMapAction =
  | {
      type: 'focus_map'
      label: string
      entityIds: string[]
    }
  | {
      type: 'navigate'
      label: string
      entityType: 'tourism' | 'service'
      entityId: string
      coordinates: [number, number] | null
    }
  | {
      type: 'open_detail'
      label: string
      entityType: 'tourism' | 'service'
      entityId: string
    }
  | {
      type: 'show_service_route'
      label: string
      serviceId: string
    }

export interface AiPublicRequestDraft {
  categoryId: string
  categorySlug: string
  categoryName: string
  requirement: string
  pickup: { lat: number; lng: number }
  pickupLabel: string | null
  durationSeconds: number
  urgencyNote?: string | null
  requiresConfirmation: true
}

export interface AiStructuredPayload {
  itinerary: AiItineraryDay[]
  references: AiReferenceItem[]
  missingData: AiMissingDataItem[]
  actions: AiMapAction[]
  appliedConstraints?: string[]
  followUpSuggestions?: string[]
  tourDraft?: AiTourDraft
  publicRequestDraft?: AiPublicRequestDraft
  focusedEntity?: AiFocusedEntityDetail
  verifiedAnswer?: string
}

export interface AiResponseMeta {
  providerUsed: 'gemini' | 'fallback' | null
  failoverOccurred: boolean
  retrievalMode: 'hybrid_vector' | 'postgis_lexical' | 'postgis_lexical_fallback'
  stepsUsed: number
  durationMs: number
}

export interface AiChatResponse extends AiStructuredPayload {
  answer: string
  meta: AiResponseMeta
}

export interface AiStreamStatusPayload {
  stage: 'planning' | 'tool_start' | 'tool_end' | 'verifying'
  tool: string
  label: string
}

export interface AiStreamDeltaPayload {
  text: string
}

export interface AiStreamDonePayload {
  meta: AiResponseMeta
}

export interface AiStreamErrorPayload {
  code:
    | 'STREAM_INTERRUPTED'
    | 'AI_UNAVAILABLE'
    | 'RATE_LIMITED'
    | 'AI_DISABLED'
    | 'BAD_REQUEST'
    | 'INTERNAL_ERROR'
  message: string
  retryable: boolean
  retryAfterSeconds?: number
}

export type AiStreamEvent =
  | { event: 'status'; data: AiStreamStatusPayload }
  | { event: 'delta'; data: AiStreamDeltaPayload }
  | { event: 'structured'; data: AiStructuredPayload }
  | { event: 'done'; data: AiStreamDonePayload }
  | { event: 'error'; data: AiStreamErrorPayload }

export interface AiStreamCallbacks {
  onStatus?: (payload: AiStreamStatusPayload) => void
  onDelta?: (payload: AiStreamDeltaPayload) => void
  onStructured?: (payload: AiStructuredPayload) => void
  onDone?: (payload: AiStreamDonePayload) => void
  onError?: (payload: AiStreamErrorPayload) => void
}

const VALID_SSE_EVENTS = new Set([
  'status',
  'delta',
  'structured',
  'done',
  'error',
])

export function parseSseChunkBuffer(buffer: string): {
  events: AiStreamEvent[]
  remainder: string
} {
  const normalized = buffer.replace(/\r\n/g, '\n')
  const parts = normalized.split('\n\n')
  const remainder = parts.pop() ?? ''
  const events: AiStreamEvent[] = []

  for (const frame of parts) {
    const trimmedFrame = frame.trim()
    if (!trimmedFrame) continue

    let eventName = 'message'
    const dataLines: string[] = []

    for (const line of trimmedFrame.split('\n')) {
      if (!line || line.startsWith(':')) continue
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim()
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trimStart())
      }
    }

    if (!VALID_SSE_EVENTS.has(eventName) || dataLines.length === 0) {
      continue
    }

    const rawData = dataLines.join('\n')
    if (!rawData || rawData === '[DONE]') continue

    try {
      const parsed = JSON.parse(rawData)
      events.push({ event: eventName, data: parsed } as AiStreamEvent)
    } catch {
      // Ignore malformed SSE JSON payload rather than crashing stream reader.
    }
  }

  return { events, remainder }
}

function mapHttpError(status: number, body: any): AiStreamErrorPayload {
  const rawMessage = Array.isArray(body?.message)
    ? body.message.join(', ')
    : typeof body?.message === 'string' && body.message.trim()
      ? body.message.trim()
      : ''
  const retryAfterSeconds =
    typeof body?.retryAfterSeconds === 'number' &&
    Number.isFinite(body.retryAfterSeconds)
      ? body.retryAfterSeconds
      : undefined

  if (status === 429) {
    return {
      code: 'RATE_LIMITED',
      message:
        rawMessage ||
        'Trợ lý LOCA đang tạm đạt giới hạn lượt xử lý. Vui lòng thử lại sau ít phút.',
      retryable: true,
      ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
    }
  }

  if (status === 503) {
    if (body?.code === 'AI_DISABLED') {
      return {
        code: 'AI_DISABLED',
        message: rawMessage || 'Tính năng Trợ lý LOCA hiện đang tạm tắt.',
        retryable: false,
      }
    }
    return {
      code: 'AI_UNAVAILABLE',
      message:
        rawMessage ||
        'Trợ lý LOCA hiện tạm thời bận và chưa thể phản hồi ngay. Vui lòng thử lại sau ít phút.',
      retryable: true,
      ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
    }
  }

  if (status === 400) {
    return {
      code: 'BAD_REQUEST',
      message: rawMessage || 'Nội dung yêu cầu chưa hợp lệ.',
      retryable: false,
    }
  }

  return {
    code: 'INTERNAL_ERROR',
    message: rawMessage || `Không thể kết nối Trợ lý LOCA (${status}).`,
    retryable: status >= 500,
  }
}

function isAbortError(err: unknown): boolean {
  return Boolean(
    err &&
      typeof err === 'object' &&
      (err as { name?: unknown }).name === 'AbortError',
  )
}

export async function sendAiChat(
  request: AiChatRequest,
  signal?: AbortSignal,
): Promise<AiChatResponse> {
  return api.post<AiChatResponse>('/ai/chat', request, { signal })
}

export async function streamAiChat(
  request: AiChatRequest,
  callbacks: AiStreamCallbacks,
  signal?: AbortSignal,
): Promise<void> {
  const executeFetch = async (tokenOverride?: string | null, retried = false): Promise<Response> => {
    const token = tokenOverride !== undefined ? tokenOverride : api.getAccessToken()
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`
    }

    const res = await fetch(`${API_BASE_URL}/ai/chat/stream`, {
      method: 'POST',
      headers,
      body: JSON.stringify(request),
      signal,
    })

    if (res.status === 401 && !retried && api.getRefreshToken()) {
      const nextToken = await refreshAccessToken()
      if (nextToken) {
        return executeFetch(nextToken, true)
      }
    }

    return res
  }

  let finishedWithTerminalEvent = false

  const dispatchEvent = (ev: AiStreamEvent) => {
    if (ev.event === 'status') {
      callbacks.onStatus?.(ev.data)
    } else if (ev.event === 'delta') {
      callbacks.onDelta?.(ev.data)
    } else if (ev.event === 'structured') {
      callbacks.onStructured?.(ev.data)
    } else if (ev.event === 'done') {
      finishedWithTerminalEvent = true
      callbacks.onDone?.(ev.data)
    } else if (ev.event === 'error') {
      finishedWithTerminalEvent = true
      callbacks.onError?.(ev.data)
    }
  }

  try {
    const res = await executeFetch()

    if (!res.ok) {
      let body: any = {}
      try {
        body = await res.json()
      } catch {
        body = {}
      }
      callbacks.onError?.(mapHttpError(res.status, body))
      return
    }

    if (!res.body) {
      const rawText = await res.text()
      const { events } = parseSseChunkBuffer(`${rawText}\n\n`)
      for (const ev of events) {
        dispatchEvent(ev)
      }
      if (!finishedWithTerminalEvent && !signal?.aborted) {
        callbacks.onError?.({
          code: 'STREAM_INTERRUPTED',
          message: 'Luồng phản hồi bị gián đoạn trước khi hoàn tất. Vui lòng thử lại.',
          retryable: true,
        })
      }
      return
    }

    const reader = res.body.getReader()
    const decoder = new TextDecoder('utf-8')
    let buffer = ''

    while (true) {
      if (signal?.aborted) {
        try {
          await reader.cancel()
        } catch {
          // Ignore stream cancel error on user abort.
        }
        return
      }

      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const parsed = parseSseChunkBuffer(buffer)
      buffer = parsed.remainder
      for (const ev of parsed.events) {
        dispatchEvent(ev)
      }
    }

    buffer += decoder.decode()
    if (buffer.trim()) {
      const trailing = parseSseChunkBuffer(`${buffer}\n\n`)
      for (const ev of trailing.events) {
        dispatchEvent(ev)
      }
    }

    if (!finishedWithTerminalEvent && !signal?.aborted) {
      callbacks.onError?.({
        code: 'STREAM_INTERRUPTED',
        message:
          'Phản hồi của Trợ lý LOCA bị ngắt giữa chừng. Vui lòng thử lại sau ít phút.',
        retryable: true,
      })
    }
  } catch (err) {
    if (signal?.aborted || isAbortError(err)) {
      return
    }
    callbacks.onError?.({
      code: 'STREAM_INTERRUPTED',
      message:
        'Không thể kết nối tới Trợ lý LOCA lúc này. Vui lòng kiểm tra mạng hoặc thử lại sau ít phút.',
      retryable: true,
    })
  }
}

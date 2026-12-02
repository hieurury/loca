import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ACCESS_TOKEN_KEY } from './api.js'
import {
  type AiStreamErrorPayload,
  type AiStreamEvent,
  parseSseChunkBuffer,
  streamAiChat,
} from './ai.service.js'

function streamFromChunks(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const c of chunks) {
        controller.enqueue(encoder.encode(c))
      }
      controller.close()
    },
  })
}

describe('ai.service — SSE streaming & parser', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    const memStore = new Map<string, string>()
    const fakeStorage = {
      getItem: (k: string) => memStore.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memStore.set(k, v)
      },
      removeItem: (k: string) => {
        memStore.delete(k)
      },
      clear: () => memStore.clear(),
    }
    vi.stubGlobal('localStorage', fakeStorage)
    vi.stubGlobal('window', { localStorage: fakeStorage })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('parses fragmented SSE buffers, CRLF framing, comments, and preserves remainders', () => {
    const chunk1 =
      ': keepalive\r\n\r\nevent: status\r\ndata: {"stage":"planning","tool":"planner","label":"Đang phân tích"}\r\n\r\nevent: del'
    const first = parseSseChunkBuffer(chunk1)
    expect(first.events).toHaveLength(1)
    expect(first.events[0]).toEqual({
      event: 'status',
      data: { stage: 'planning', tool: 'planner', label: 'Đang phân tích' },
    })
    expect(first.remainder).toBe('event: del')

    const chunk2 = `${first.remainder}ta\ndata: {"text":"Hồ Tà Pạ Tri Tôn"}\n\nevent: bad\ndata: {broken}\n\n`
    const second = parseSseChunkBuffer(chunk2)
    expect(second.events).toHaveLength(1)
    expect(second.events[0]).toEqual({
      event: 'delta',
      data: { text: 'Hồ Tà Pạ Tri Tôn' },
    })
    expect(second.remainder).toBe('')
  })

  it('streams status -> delta -> structured -> done with Bearer token when authenticated', async () => {
    localStorage.setItem(ACCESS_TOKEN_KEY, 'jwt-test-token')

    const seenHeaders: Record<string, string>[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        seenHeaders.push((init?.headers as Record<string, string>) || {})
        return new Response(
          streamFromChunks([
            'event: status\ndata: {"stage":"tool_start","tool":"geocode_area","label":"Đang định vị Tri Tôn..."}\n\n',
            'event: delta\ndata: {"text":"Gợi ý "}\n\n',
            'event: delta\ndata: {"text":"Hồ Tà Pạ."}\n\n',
            'event: structured\ndata: {"itinerary":[],"references":[{"entityType":"tourism","id":"22222222-2222-4222-8222-222222222222","name":"Hồ Tà Pạ","coordinates":[104.9964,10.4095],"thumbnailUrl":"/uploads/ta-pa.jpg","distanceKm":1.2,"sourceLabel":"Địa điểm du lịch LOCA"}],"missingData":[],"actions":[]}\n\n',
            'event: done\ndata: {"meta":{"providerUsed":"gemini","failoverOccurred":false,"retrievalMode":"hybrid_vector","stepsUsed":1,"durationMs":420}}\n\n',
          ]),
          {
            status: 200,
            headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
          },
        )
      }),
    )

    const recorded: AiStreamEvent[] = []
    await streamAiChat(
      { message: 'Tìm Hồ Tà Pạ', context: { discoveryMode: 'both', modeHint: 'planning' } },
      {
        onStatus: (data) => recorded.push({ event: 'status', data }),
        onDelta: (data) => recorded.push({ event: 'delta', data }),
        onStructured: (data) => recorded.push({ event: 'structured', data }),
        onDone: (data) => recorded.push({ event: 'done', data }),
        onError: (data) => recorded.push({ event: 'error', data }),
      },
    )

    expect(seenHeaders[0]?.Authorization).toBe('Bearer jwt-test-token')
    expect(recorded.map((e) => e.event)).toEqual([
      'status',
      'delta',
      'delta',
      'structured',
      'done',
    ])
  })

  it('maps HTTP 503 AI_DISABLED and premature EOF truncation into clear AiStreamErrorPayload objects', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({ code: 'AI_DISABLED', message: 'AI đang tạm tắt.' }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )

    const disabledErrors: AiStreamErrorPayload[] = []
    await streamAiChat(
      { message: 'Xin chào' },
      { onError: (e) => disabledErrors.push(e) },
    )
    expect(disabledErrors[0]).toEqual({
      code: 'AI_DISABLED',
      message: 'AI đang tạm tắt.',
      retryable: false,
    })

    // Premature stream close before done/error -> STREAM_INTERRUPTED retryable
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(
          streamFromChunks(['event: delta\ndata: {"text":"Đang trả lời dở..."}\n\n']),
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
        ),
      ),
    )
    const eofErrors: AiStreamErrorPayload[] = []
    await streamAiChat(
      { message: 'Thử lại' },
      { onError: (e) => eofErrors.push(e) },
    )
    expect(eofErrors[0]).toMatchObject({
      code: 'STREAM_INTERRUPTED',
      retryable: true,
    })

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            code: 'RATE_LIMITED',
            message: 'Trợ lý LOCA đang tạm đạt giới hạn lượt xử lý.',
            retryAfterSeconds: 120,
          }),
          { status: 429, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )
    const rateErrors: AiStreamErrorPayload[] = []
    await streamAiChat(
      { message: 'Hỏi khi chạm limit' },
      { onError: (e) => rateErrors.push(e) },
    )
    expect(rateErrors[0]).toEqual({
      code: 'RATE_LIMITED',
      message: 'Trợ lý LOCA đang tạm đạt giới hạn lượt xử lý.',
      retryable: true,
      retryAfterSeconds: 120,
    })
  })
})

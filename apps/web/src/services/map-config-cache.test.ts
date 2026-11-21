import { afterEach, describe, expect, it, vi } from 'vitest'

const config = () => ({
  mapTilesKey: 'test-public-map-key',
  defaultCenter: [105.78, 10.03],
  defaultZoom: 12,
  styleUrl: 'https://example.org/map-style.json',
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('Shared map configuration', () => {
  it('shares an in-flight request and reuses it after completion', async () => {
    let resolve!: (value: unknown) => void
    const fetcher = vi.fn(() => new Promise(r => { resolve = r }))
    vi.stubGlobal('fetch', fetcher)
    const { mapService } = await import('./map.service')
    const first = mapService.getMap()
    const second = mapService.getMap()
    expect(fetcher).toHaveBeenCalledOnce()
    resolve({ ok: true, json: async () => config() })
    const values = await Promise.all([first, second])
    expect(values[0]).toEqual(values[1])
    await mapService.getMap()
    expect(fetcher).toHaveBeenCalledOnce()
  })

  it('allows a fresh request after an HTTP failure', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({ ok: true, json: async () => config() })
    vi.stubGlobal('fetch', fetcher)
    const { mapService } = await import('./map.service')
    await expect(mapService.getMap()).rejects.toThrow('503')
    await expect(mapService.getMap()).resolves.toMatchObject({ defaultZoom: 12 })
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('allows a fresh request after a network or JSON failure', async () => {
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new Error('network unavailable'))
      .mockResolvedValueOnce({ ok: true, json: async () => { throw new Error('invalid JSON') } })
      .mockResolvedValueOnce({ ok: true, json: async () => config() })
    vi.stubGlobal('fetch', fetcher)
    const { mapService } = await import('./map.service')
    await expect(mapService.getMap()).rejects.toThrow('network unavailable')
    await expect(mapService.getMap()).rejects.toThrow('invalid JSON')
    await expect(mapService.getMap()).resolves.toMatchObject({ defaultZoom: 12 })
    expect(fetcher).toHaveBeenCalledTimes(3)
  })

  it('keeps consumer center/style changes out of the cached configuration', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => config() })
    vi.stubGlobal('fetch', fetcher)
    const { mapService } = await import('./map.service')
    const first = await mapService.getMap()
    first.defaultCenter[0] = 0
    first.styleUrl = 'https://example.org/custom-style.json'
    const second = await mapService.getMap()
    expect(second.defaultCenter).toEqual([105.78, 10.03])
    expect(second.styleUrl).toBe(config().styleUrl)
    expect(fetcher).toHaveBeenCalledOnce()
  })
})

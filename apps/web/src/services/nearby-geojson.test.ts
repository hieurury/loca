import { afterEach, describe, expect, it, vi } from 'vitest'
import { decodeNearbyGeoJSON } from './nearby-geojson'
const payload = { type: 'FeatureCollection', metadata: { center: { type: 'Point', coordinates: [105, 10] }, radiusMeters: 1000 }, features: [{ type: 'Feature', id: 'service-1', geometry: { type: 'Point', coordinates: [105.1, 10.1] }, properties: { name: 'Taxi', operatingStatus: 'AVAILABLE', distanceMeters: 250 } }] }
describe('Nearby GeoJSON client', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('maps geometry and properties into the existing map/detail model', () => {
    expect(decodeNearbyGeoJSON(payload)).toMatchObject({ count: 1, center: { lat: 10, lng: 105 }, radiusKm: 1, items: [{ id: 'service-1', latitude: 10.1, longitude: 105.1, distanceMeters: 250, distanceKm: 0.25, name: 'Taxi' }] })
    expect(decodeNearbyGeoJSON({ ...payload, features: [] }).items).toEqual([])
  })
  it('rejects invalid/missing geometry instead of inventing a location', () => {
    expect(() => decodeNearbyGeoJSON({ ...payload, features: [{ ...payload.features[0], geometry: null }] })).toThrow()
    expect(() => decodeNearbyGeoJSON({ ...payload, features: [{ ...payload.features[0], geometry: { type: 'Point', coordinates: [10, 105] } }] })).toThrow()
  })
  it('requests GeoJSON and returns a usable map model', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify(payload), { headers: { 'Content-Type': 'application/geo+json' } }))
    vi.stubGlobal('fetch', fetcher)
    const { serviceApiService } = await import('./service.service')
    const result = await serviceApiService.getNearbyServices({ lat: 10, lng: 105, radius: 1, category: 'transport' })
    expect(fetcher.mock.calls[0]?.[1]).toEqual({ headers: { Accept: 'application/geo+json' } })
    expect(fetcher.mock.calls[0]?.[0]).toContain('category=transport')
    expect(result.items[0]?.longitude).toBe(105.1)
  })
  it('rejects a legacy or failed response rather than showing an empty map as success', async () => {
    const { serviceApiService } = await import('./service.service')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"items":[]}', { headers: { 'Content-Type': 'application/json' } })))
    await expect(serviceApiService.getNearbyServices({ lat: 10, lng: 105 })).rejects.toThrow('GeoJSON')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Unavailable', { status: 503 })))
    await expect(serviceApiService.getNearbyServices({ lat: 10, lng: 105 })).rejects.toThrow('Không thể')
  })
})

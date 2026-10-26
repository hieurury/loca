import type { NearbyServiceItem, NearbyServicesResponse } from './service.service'

/** Keep the UI model stable while the wire representation becomes GeoJSON. */
export function decodeNearbyGeoJSON(value: unknown): NearbyServicesResponse {
  const data = value as any
  const position = (p: any): p is [number, number] => Array.isArray(p) && p.length === 2 &&
    typeof p[0] === 'number' && Number.isFinite(p[0]) && Math.abs(p[0]) <= 180 &&
    typeof p[1] === 'number' && Number.isFinite(p[1]) && Math.abs(p[1]) <= 90
  if (data?.type !== 'FeatureCollection' || !Array.isArray(data.features) ||
      data.metadata?.center?.type !== 'Point' || !position(data.metadata.center.coordinates) ||
      typeof data.metadata.radiusMeters !== 'number' || !Number.isFinite(data.metadata.radiusMeters) || data.metadata.radiusMeters < 0) {
    throw new Error('Dữ liệu bản đồ không hợp lệ')
  }
  const items = data.features.map((f: any): NearbyServiceItem => {
    if (f?.type !== 'Feature' || typeof f.id !== 'string' || !f.id.trim() || f.geometry?.type !== 'Point' ||
        !position(f.geometry.coordinates) || !f.properties || typeof f.properties !== 'object' || Array.isArray(f.properties)) {
      throw new Error('Vị trí dịch vụ không hợp lệ')
    }
    const [longitude, latitude] = f.geometry.coordinates
    return { ...f.properties, id: f.id, longitude, latitude,
      ...(typeof f.properties.distanceMeters === 'number' ? { distanceKm: f.properties.distanceMeters / 1000 } : {}) }
  })
  return { items, count: items.length, center: { lng: data.metadata.center.coordinates[0], lat: data.metadata.center.coordinates[1] }, radiusKm: data.metadata.radiusMeters / 1000 }
}

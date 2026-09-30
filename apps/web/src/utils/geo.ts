/**
 * Tiện ích tính toán hình học không gian (GIS) cho bản đồ
 */

export interface GeoJSONPolygonFeature {
  type: 'Feature'
  geometry: {
    type: 'Polygon'
    coordinates: [number, number][][]
  }
  properties: Record<string, any>
}

/**
 * Tạo một GeoJSON Polygon hình tròn với bán kính tính bằng kilomet
 * @param center Tọa độ tâm [kinh độ, vĩ độ] ([lng, lat])
 * @param radiusInKm Bán kính (km), ví dụ: 0.5 (500m), 1 (1km), 3 (3km), 10 (10km)
 * @param points Số đỉnh để tạo đường tròn mượt (mặc định 64)
 */
export function createGeoJSONCircle(
  center: [number, number],
  radiusInKm: number,
  points = 64,
): GeoJSONPolygonFeature {
  const lng = center[0]
  const lat = center[1]

  const coords: [number, number][] = []
  const latRad = (lat * Math.PI) / 180

  // 1 độ vĩ tuyến xấp xỉ 111.32 km
  const distanceY = radiusInKm / 110.574
  // 1 độ kinh tuyến phụ thuộc vào vĩ độ
  const distanceX = radiusInKm / (111.32 * Math.cos(latRad))

  for (let i = 0; i < points; i++) {
    const angle = (i / points) * (2 * Math.PI)
    const dx = distanceX * Math.cos(angle)
    const dy = distanceY * Math.sin(angle)
    coords.push([lng + dx, lat + dy])
  }

  // Khép kín vòng tròn
  coords.push(coords[0])

  return {
    type: 'Feature',
    geometry: {
      type: 'Polygon',
      coordinates: [coords],
    },
    properties: {
      radiusKm: radiusInKm,
    },
  }
}

/**
 * Format bán kính hiển thị thân thiện (500m, 1km, 3km, 10km)
 */
export function formatRadius(radiusKm: number): string {
  if (radiusKm < 1) {
    return `${Math.round(radiusKm * 1000)}m`
  }
  return `${radiusKm}km`
}

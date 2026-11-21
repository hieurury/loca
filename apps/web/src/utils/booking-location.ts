// This fallback exists only in development. Production always relies on device GPS.
export function createDevelopmentTestLocation(isDev: boolean, lat?: unknown, lng?: unknown) {
  if (!isDev) return null
  if (lat === undefined && lng === undefined) {
    return { lat: 10.030595, lng: 105.768795, label: 'ĐH Cần Thơ · GPS mô phỏng' }
  }
  const coordinate = (value: unknown) => {
    if (typeof value === 'number') return value
    if (typeof value === 'string' && value.trim() !== '') return Number(value)
    return NaN
  }
  const latitude = coordinate(lat), longitude = coordinate(lng)
  // A partial or malformed explicit configuration must not silently use another place.
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null
  return { lat: latitude, lng: longitude, label: 'Điểm thử nghiệm · GPS mô phỏng' }
}

export const simulatedBookingLocation = createDevelopmentTestLocation(
  import.meta.env.DEV,
  import.meta.env.VITE_DEV_CUSTOMER_LAT,
  import.meta.env.VITE_DEV_CUSTOMER_LNG,
)

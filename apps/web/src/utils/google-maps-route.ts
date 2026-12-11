export type LngLat = [number, number]

function haversineMeters(a: LngLat, b: LngLat): number {
  const rad = Math.PI / 180
  const h =
    Math.sin(((b[1] - a[1]) * rad) / 2) ** 2 +
    Math.cos(a[1] * rad) *
      Math.cos(b[1] * rad) *
      Math.sin(((b[0] - a[0]) * rad) / 2) ** 2
  return 12_742_000 * Math.asin(Math.sqrt(Math.min(1, h)))
}

function isValidLngLat(p: unknown): p is LngLat {
  return (
    Array.isArray(p) &&
    p.length >= 2 &&
    Number.isFinite(p[0]) &&
    Number.isFinite(p[1]) &&
    Math.abs(p[1]) <= 90 &&
    Math.abs(p[0]) <= 180
  )
}

/**
 * Builds a Google Maps directions URL starting from the user's current location
 * (when available) and ending at the opposite endpoint of the selected route.
 */
export function buildGoogleMapsDirectionsUrl(
  coords: LngLat[] | null | undefined,
  userLocation?: LngLat | null,
): string | null {
  if (!Array.isArray(coords) || coords.length < 2) return null
  const start = coords[0]
  const end = coords[coords.length - 1]
  if (!isValidLngLat(start) || !isValidLngLat(end)) return null

  let origin: LngLat = start
  let destination: LngLat = end

  if (isValidLngLat(userLocation)) {
    const distToStart = haversineMeters(userLocation, start)
    const distToEnd = haversineMeters(userLocation, end)
    origin = userLocation
    destination = distToStart <= distToEnd ? end : start
  }

  return `https://www.google.com/maps/dir/?api=1&origin=${origin[1]},${origin[0]}&destination=${destination[1]},${destination[0]}`
}

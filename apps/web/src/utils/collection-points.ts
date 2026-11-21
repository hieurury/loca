export interface CollectionPoint { lat: number; lng: number }

/** Validate external map/place payloads without coercing empty or malformed values. */
export function collectionPoint(value: unknown): CollectionPoint | null {
  if (!value || typeof value !== 'object') return null
  const { lat, lng } = value as Record<string, unknown>
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) }
}

export function placeCollectionPoint(value: unknown): CollectionPoint | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, any>
  return collectionPoint((raw.result ?? raw)?.geometry?.location)
}

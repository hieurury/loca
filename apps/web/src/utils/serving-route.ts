export type ServingRouteStop = {
  waypointIndex: number
  id?: string
  waypointId?: string
  label?: string
  description?: string
  imageUrls?: string[]
  activities?: string[]
  dwellSeconds?: number | null
}
export type ServingRoute = {
  movementPattern?: string
  vehicle?: string
  pathSource?: string
  geometry: { type: 'LineString'; coordinates: [number, number][] }
  waypoints?: [number, number][]
  stops?: ServingRouteStop[]
}
const point = (p: unknown): p is [number, number] => Array.isArray(p) && p.length === 2 && p.every(v => typeof v === 'number' && Number.isFinite(v)) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90

/** Display only published road geometry. Never infer a line from shaping points. */
export function servingRoute(details: unknown): ServingRoute | null {
  if (!details || typeof details !== 'object') return null
  const d = details as Record<string, any>
  if (d.group !== 'transport' || d.serviceAreaMode !== 'route') return null
  const r = d.serviceRoute
  const coordinates = r?.geometry?.coordinates
  if (r?.geometry?.type !== 'LineString' || !Array.isArray(coordinates) || coordinates.length < 2 || coordinates.length > 30000 || !coordinates.every(point)) return null
  const waypoints = Array.isArray(r.waypoints) && r.waypoints.every(point) ? r.waypoints.map((p: [number, number]) => [...p] as [number, number]) : undefined
  const stops = waypoints && Array.isArray(r.stops)
    ? r.stops
        .filter(
          (s: any) =>
            s &&
            Number.isInteger(s.waypointIndex) &&
            s.waypointIndex >= 0 &&
            s.waypointIndex < waypoints.length &&
            (s.id == null || typeof s.id === 'string') &&
            (s.waypointId == null || typeof s.waypointId === 'string') &&
            (s.label == null || typeof s.label === 'string') &&
            (s.description == null || typeof s.description === 'string') &&
            (s.imageUrls == null || (Array.isArray(s.imageUrls) && s.imageUrls.every((u: unknown) => typeof u === 'string'))) &&
            (s.activities == null || (Array.isArray(s.activities) && s.activities.every((a: unknown) => typeof a === 'string'))) &&
            (s.dwellSeconds == null || (typeof s.dwellSeconds === 'number' && Number.isFinite(s.dwellSeconds)))
        )
        .map((s: any) => ({
          waypointIndex: s.waypointIndex,
          ...(typeof s.id === 'string' ? { id: s.id } : {}),
          ...(typeof s.waypointId === 'string' ? { waypointId: s.waypointId } : {}),
          ...(typeof s.label === 'string' ? { label: s.label } : {}),
          ...(typeof s.description === 'string' ? { description: s.description } : {}),
          ...(Array.isArray(s.imageUrls) ? { imageUrls: [...s.imageUrls] } : {}),
          ...(Array.isArray(s.activities) ? { activities: [...s.activities] } : {}),
          ...(s.dwellSeconds === undefined ? {} : { dwellSeconds: s.dwellSeconds }),
        }))
    : undefined
  const vehicle = typeof r.vehicle === 'string' ? r.vehicle : d.vehicleType === 'boat' ? 'boat' : undefined
  const pathSource = typeof r.pathSource === 'string' ? r.pathSource : undefined
  return {
    movementPattern: d.movementPattern,
    ...(vehicle ? { vehicle } : {}),
    ...(pathSource ? { pathSource } : {}),
    geometry: { type: 'LineString', coordinates: coordinates.map((p: [number, number]) => [...p] as [number, number]) },
    ...(waypoints ? { waypoints } : {}),
    ...(stops ? { stops } : {}),
  }
}

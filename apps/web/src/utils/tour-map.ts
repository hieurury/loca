import type { MultiStopDirectionsResult } from '../services/map.service.js'
import type {
  AiItineraryDay,
  AiReferenceItem,
  AiStructuredPayload,
  AiTourDraft,
} from '../services/ai.service.js'
import type { TourDayItem, TourStopPeriod } from '../services/tour.service.js'

export const TOUR_LEG_BADGE_MIN_ZOOM = 13.5
export const TOUR_LEG_MIN_PIXEL_SPAN = 78
export const TOUR_STOP_LABEL_MIN_ZOOM = 13.8

export interface TourRenderedLeg {
  id: string
  kind: 'approach' | 'tour'
  fromOrder: number | null
  toOrder: number
  fromLabel: string
  toLabel: string
  toStop: TourMapStop
  coordinates: [number, number][]
  midpoint: [number, number]
  distanceMeters: number
  durationSeconds: number
  distanceText: string
  durationText: string
  isFallback: boolean
}

export interface TourRouteSummaryPayload {
  loading: boolean
  degraded: boolean
  tourDistanceText: string
  tourDurationText: string
  approachDistanceText: string | null
  approachDurationText: string | null
  legCount: number
}

export interface TourMapStop {
  key: string
  order: number
  day: number
  dayTitle: string
  period: TourStopPeriod
  entityType: 'tourism' | 'service'
  entityId: string
  name: string
  address: string | null
  categoryName: string | null
  coordinates: [number, number]
  thumbnailUrl: string | null
  currentlyOnline?: boolean
  available?: boolean
  note: string
}

export interface ActiveTourOverlay {
  mode: 'preview' | 'saved' | 'editing'
  tourId?: string | null
  sourceMsgId?: string | null
  title: string
  areaName: string | null
  selectedDay: number | 'all'
  selectedPeriod?: 'all' | TourStopPeriod
  days: TourDayItem[]
}

export const TOUR_PERIOD_LABELS: Record<TourStopPeriod, string> = {
  morning: 'Sáng',
  noon: 'Trưa',
  afternoon: 'Chiều',
  evening: 'Tối',
  any: 'Linh hoạt',
}

export function isValidTourCoords(
  coords: [number, number] | null | undefined,
): coords is [number, number] {
  return (
    Array.isArray(coords) &&
    coords.length >= 2 &&
    typeof coords[0] === 'number' &&
    typeof coords[1] === 'number' &&
    Number.isFinite(coords[0]) &&
    Number.isFinite(coords[1]) &&
    Math.abs(coords[0]) <= 180 &&
    Math.abs(coords[1]) <= 90
  )
}

export function flattenTourStopsForMap(
  overlay: ActiveTourOverlay | null | undefined,
): TourMapStop[] {
  if (!overlay?.days?.length) return []

  const filteredDays =
    overlay.selectedDay === 'all'
      ? overlay.days
      : overlay.days.filter((d) => d.day === overlay.selectedDay)

  const selectedPeriod = overlay.selectedPeriod ?? 'all'
  const stops: TourMapStop[] = []
  let seq = 0

  for (const day of filteredDays) {
    for (let idx = 0; idx < (day.stops?.length ?? 0); idx += 1) {
      const s = day.stops[idx]!
      if (!isValidTourCoords(s.coordinates)) continue
      seq += 1
      const stopPeriod = s.period ?? 'any'
      if (selectedPeriod !== 'all' && stopPeriod !== selectedPeriod) continue
      stops.push({
        key: `${day.day}:${idx}:${s.entityType}:${s.entityId}`,
        order: seq,
        day: day.day,
        dayTitle: day.title,
        period: stopPeriod,
        entityType: s.entityType,
        entityId: s.entityId,
        name: s.name,
        address: s.address ?? null,
        categoryName: s.categoryName ?? null,
        coordinates: [s.coordinates[0], s.coordinates[1]],
        thumbnailUrl: s.thumbnailUrl ?? null,
        ...(s.entityType === 'service'
          ? { currentlyOnline: s.currentlyOnline }
          : {}),
        ...(s.available !== undefined ? { available: s.available } : {}),
        note: s.note ?? '',
      })
    }
  }

  return stops
}

export function buildTourPolylineCoordinates(
  stops: TourMapStop[],
): [number, number][] {
  return stops
    .filter((s) => isValidTourCoords(s.coordinates))
    .map((s) => [s.coordinates[0], s.coordinates[1]])
}

// Bảng màu theo đề mục (Ngày) — tách biệt hoàn toàn với màu xanh lục (#0F6E56) của marker người dùng ("Bạn")
export const TOUR_DAY_COLORS = [
  '#2563EB', // Ngày 1: Xanh dương Cobalt
  '#7C3AED', // Ngày 2: Tím Violet
  '#EA580C', // Ngày 3: Cam đất
  '#DB2777', // Ngày 4: Hồng Rose
  '#0284C7', // Ngày 5: Xanh lam đậm
  '#B45309', // Ngày 6: Hổ phách đậm
] as const

export function tourDayColor(day?: number | null): string {
  const index = Math.max(0, Math.floor((day ?? 1) - 1)) % TOUR_DAY_COLORS.length
  return TOUR_DAY_COLORS[index]!
}

export function tourStopColor(
  stop: Pick<TourMapStop, 'entityType' | 'currentlyOnline' | 'available'> & { day?: number | null },
): string {
  if (stop.available === false) return '#6B7280'
  if (stop.entityType === 'service' && stop.currentlyOnline === false) return '#6B7280'
  return tourDayColor(stop.day)
}

function enrichAiDayWithRefs(
  days: AiItineraryDay[],
  refs: AiReferenceItem[],
): AiItineraryDay[] {
  return days.map((day) => ({
    day: day.day,
    title: day.title,
    stops: day.stops.map((stop) => {
      const matched = refs.find(
        (r) => r.id === stop.entityId && r.entityType === stop.entityType,
      )
      return {
        ...stop,
        address: stop.address ?? matched?.address ?? null,
        categoryName:
          stop.categoryName ??
          matched?.serviceTypeName ??
          matched?.categoryName ??
          null,
        coordinates: stop.coordinates ?? matched?.coordinates ?? null,
        thumbnailUrl: stop.thumbnailUrl ?? matched?.thumbnailUrl ?? null,
        ...(stop.entityType === 'service'
          ? {
              currentlyOnline:
                stop.currentlyOnline ?? matched?.currentlyOnline ?? false,
            }
          : {}),
      }
    }),
  }))
}

export function buildTourDraftFromAi(
  structured?: AiStructuredPayload | null,
): AiTourDraft | null {
  if (!structured) return null
  const rawDays = structured.tourDraft?.days?.length
    ? structured.tourDraft.days
    : structured.itinerary
  if (!rawDays || rawDays.length === 0) return null

  const enrichedDays = enrichAiDayWithRefs(
    rawDays,
    structured.references ?? [],
  )
  const stopTotal = enrichedDays.reduce(
    (sum, d) => sum + (d.stops?.length ?? 0),
    0,
  )
  if (stopTotal === 0) return null

  const defaultTitle =
    enrichedDays[0]?.title ||
    (enrichedDays.length > 1
      ? `Chuyến tham quan ${enrichedDays.length} ngày`
      : 'Chuyến tham quan gợi ý')

  const savedTourId = structured.tourDraft?.savedTourId ?? null

  return {
    title: structured.tourDraft?.title?.trim() || defaultTitle,
    description: structured.tourDraft?.description ?? null,
    areaName: structured.tourDraft?.areaName ?? null,
    days: enrichedDays,
    requiresConfirmation:
      structured.tourDraft?.requiresConfirmation ?? !savedTourId,
    ...(savedTourId ? { savedTourId } : {}),
  }
}

export function aiDraftToOverlayDays(draft: AiTourDraft): TourDayItem[] {
  return draft.days.map((day, dIdx) => ({
    day: day.day || dIdx + 1,
    title: day.title,
    stops: day.stops.map((stop, sIdx) => ({
      order: sIdx + 1,
      period: stop.period,
      entityType: stop.entityType,
      entityId: stop.entityId,
      name: stop.name,
      address: stop.address ?? null,
      categoryName: stop.categoryName ?? null,
      coordinates: stop.coordinates,
      thumbnailUrl: stop.thumbnailUrl ?? null,
      ...(stop.entityType === 'service'
        ? { currentlyOnline: stop.currentlyOnline }
        : {}),
      available: true,
      note: stop.note,
    })),
  }))
}

export function haversineTourMeters(
  a: [number, number],
  b: [number, number],
): number {
  const R = 6371e3
  const dLat = ((b[1] - a[1]) * Math.PI) / 180
  const dLng = ((b[0] - a[0]) * Math.PI) / 180
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((a[1] * Math.PI) / 180) *
      Math.cos((b[1] * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2)
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

export function formatTourDistanceVi(meters: number): string {
  const safe = Math.max(0, Math.round(meters))
  if (safe < 1000) return `${safe} m`
  const km = safe / 1000
  return `${km.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km`
}

export function formatTourDurationVi(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds))
  if (safe === 0) return '0 phút'
  const totalMinutes = Math.max(1, Math.round(safe / 60))
  if (totalMinutes < 60) return `${totalMinutes} phút`
  const hours = Math.floor(totalMinutes / 60)
  const mins = totalMinutes % 60
  return mins > 0 ? `${hours} giờ ${mins} phút` : `${hours} giờ`
}

export function computePolylineMidpoint(
  coords: [number, number][],
): [number, number] {
  if (!coords.length) return [0, 0]
  if (coords.length === 1) return [coords[0]![0], coords[0]![1]]

  const segLengths: number[] = []
  let totalLength = 0
  for (let i = 0; i < coords.length - 1; i += 1) {
    const segLen = haversineTourMeters(coords[i]!, coords[i + 1]!)
    segLengths.push(segLen)
    totalLength += segLen
  }

  if (totalLength <= 0) {
    const first = coords[0]!
    const last = coords[coords.length - 1]!
    return [(first[0] + last[0]) / 2, (first[1] + last[1]) / 2]
  }

  const target = totalLength / 2
  let walked = 0
  for (let i = 0; i < segLengths.length; i += 1) {
    const segLen = segLengths[i]!
    if (walked + segLen >= target) {
      const ratio = segLen > 0 ? (target - walked) / segLen : 0
      const a = coords[i]!
      const b = coords[i + 1]!
      return [
        Number((a[0] + (b[0] - a[0]) * ratio).toFixed(6)),
        Number((a[1] + (b[1] - a[1]) * ratio).toFixed(6)),
      ]
    }
    walked += segLen
  }

  const mid = coords[Math.floor(coords.length / 2)]!
  return [mid[0], mid[1]]
}

export function buildTourRouteRequestPoints(
  stops: TourMapStop[],
  origin?: [number, number] | null,
): { points: [number, number][]; includesApproach: boolean } {
  const validStops = stops.filter((s) => isValidTourCoords(s.coordinates))
  if (validStops.length === 0) {
    return { points: [], includesApproach: false }
  }
  const firstCoords = validStops[0]!.coordinates
  const includesApproach = Boolean(
    isValidTourCoords(origin) &&
      haversineTourMeters(origin, firstCoords) > 25,
  )
  const points = includesApproach
    ? [
        [origin![0], origin![1]] as [number, number],
        ...validStops.map((s) => [s.coordinates[0], s.coordinates[1]] as [number, number]),
      ]
    : validStops.map((s) => [s.coordinates[0], s.coordinates[1]] as [number, number])
  return { points, includesApproach }
}

function makeFallbackLegEntry(params: {
  id: string
  kind: 'approach' | 'tour'
  fromOrder: number | null
  toOrder: number
  fromLabel: string
  toLabel: string
  toStop: TourMapStop
  fromCoords: [number, number]
  toCoords: [number, number]
  vehicle: 'bike' | 'car'
}): TourRenderedLeg {
  const straightMeters = haversineTourMeters(params.fromCoords, params.toCoords)
  const roadMeters = straightMeters < 15 ? 0 : Math.round(straightMeters * 1.25)
  const speedKmH = params.vehicle === 'bike' ? 28 : 35
  const durationSeconds =
    roadMeters === 0
      ? 0
      : Math.max(60, Math.round((roadMeters / 1000 / speedKmH) * 3600))
  const coordinates: [number, number][] = [
    [params.fromCoords[0], params.fromCoords[1]],
    [params.toCoords[0], params.toCoords[1]],
  ]
  return {
    id: params.id,
    kind: params.kind,
    fromOrder: params.fromOrder,
    toOrder: params.toOrder,
    fromLabel: params.fromLabel,
    toLabel: params.toLabel,
    toStop: params.toStop,
    coordinates,
    midpoint: computePolylineMidpoint(coordinates),
    distanceMeters: roadMeters,
    durationSeconds,
    distanceText: formatTourDistanceVi(roadMeters),
    durationText: formatTourDurationVi(durationSeconds),
    isFallback: true,
  }
}

export function buildFallbackTourLegs(
  stops: TourMapStop[],
  origin?: [number, number] | null,
  vehicle: 'bike' | 'car' = 'bike',
): TourRenderedLeg[] {
  const validStops = stops.filter((s) => isValidTourCoords(s.coordinates))
  if (validStops.length === 0) return []

  const legs: TourRenderedLeg[] = []
  const { includesApproach } = buildTourRouteRequestPoints(validStops, origin)

  if (includesApproach && origin) {
    const first = validStops[0]!
    legs.push(
      makeFallbackLegEntry({
        id: `approach-0-${first.order}`,
        kind: 'approach',
        fromOrder: null,
        toOrder: first.order,
        fromLabel: 'Vị trí của bạn',
        toLabel: `${first.order}. ${first.name}`,
        toStop: first,
        fromCoords: origin,
        toCoords: first.coordinates,
        vehicle,
      }),
    )
  }

  for (let i = 0; i < validStops.length - 1; i += 1) {
    const fromStop = validStops[i]!
    const toStop = validStops[i + 1]!
    legs.push(
      makeFallbackLegEntry({
        id: `tour-${fromStop.order}-${toStop.order}`,
        kind: 'tour',
        fromOrder: fromStop.order,
        toOrder: toStop.order,
        fromLabel: `${fromStop.order}. ${fromStop.name}`,
        toLabel: `${toStop.order}. ${toStop.name}`,
        toStop,
        fromCoords: fromStop.coordinates,
        toCoords: toStop.coordinates,
        vehicle,
      }),
    )
  }

  return legs
}

export function buildTourLegsFromDirections(
  stops: TourMapStop[],
  origin: [number, number] | null | undefined,
  result: MultiStopDirectionsResult,
): TourRenderedLeg[] {
  const validStops = stops.filter((s) => isValidTourCoords(s.coordinates))
  if (validStops.length === 0) return []

  const { includesApproach } = buildTourRouteRequestPoints(validStops, origin)
  const rawLegs = Array.isArray(result?.legs) ? result.legs : []
  const legs: TourRenderedLeg[] = []
  let rawIdx = 0

  const mapLeg = (
    rawLeg: MultiStopDirectionsResult['legs'][number] | undefined,
    params: {
      id: string
      kind: 'approach' | 'tour'
      fromOrder: number | null
      toOrder: number
      fromLabel: string
      toLabel: string
      toStop: TourMapStop
      fromCoords: [number, number]
      toCoords: [number, number]
    },
  ): TourRenderedLeg => {
    const vehicle = result.vehicle === 'car' ? 'car' : 'bike'
    if (!rawLeg || !Array.isArray(rawLeg.coordinates) || rawLeg.coordinates.length < 2) {
      return makeFallbackLegEntry({ ...params, vehicle })
    }
    return {
      ...params,
      coordinates: rawLeg.coordinates,
      midpoint: computePolylineMidpoint(rawLeg.coordinates),
      distanceMeters: rawLeg.distanceMeters,
      durationSeconds: rawLeg.durationSeconds,
      distanceText: rawLeg.distanceText || formatTourDistanceVi(rawLeg.distanceMeters),
      durationText: rawLeg.durationText || formatTourDurationVi(rawLeg.durationSeconds),
      isFallback: Boolean(rawLeg.isFallback),
    }
  }

  if (includesApproach && origin) {
    const first = validStops[0]!
    legs.push(
      mapLeg(rawLegs[rawIdx++], {
        id: `approach-0-${first.order}`,
        kind: 'approach',
        fromOrder: null,
        toOrder: first.order,
        fromLabel: 'Vị trí của bạn',
        toLabel: `${first.order}. ${first.name}`,
        toStop: first,
        fromCoords: origin,
        toCoords: first.coordinates,
      }),
    )
  }

  for (let i = 0; i < validStops.length - 1; i += 1) {
    const fromStop = validStops[i]!
    const toStop = validStops[i + 1]!
    legs.push(
      mapLeg(rawLegs[rawIdx++], {
        id: `tour-${fromStop.order}-${toStop.order}`,
        kind: 'tour',
        fromOrder: fromStop.order,
        toOrder: toStop.order,
        fromLabel: `${fromStop.order}. ${fromStop.name}`,
        toLabel: `${toStop.order}. ${toStop.name}`,
        toStop,
        fromCoords: fromStop.coordinates,
        toCoords: toStop.coordinates,
      }),
    )
  }

  return legs
}

export function computeVisibleTourLegBadgeIds(params: {
  zoom: number
  legs: Array<{
    id: string
    kind?: 'approach' | 'tour'
    startPx: { x: number; y: number }
    endPx: { x: number; y: number }
    midPx: { x: number; y: number }
    widthPx?: number
    heightPx?: number
  }>
  obstaclesPx: Array<{ x: number; y: number; radiusX: number; radiusY: number }>
}): Set<string> {
  const visible = new Set<string>()
  if (!Number.isFinite(params.zoom) || params.zoom < TOUR_LEG_BADGE_MIN_ZOOM) {
    return visible
  }

  const placedBoxes: Array<{
    x: number
    y: number
    radiusX: number
    radiusY: number
  }> = [...params.obstaclesPx]

  // Prioritize approach leg first so the user always sees travel time to Stop 1 when zoomed in,
  // then process subsequent tour legs in sequence order.
  const orderedLegs = [...params.legs].sort((a, b) => {
    const aApp = a.kind === 'approach' ? 0 : 1
    const bApp = b.kind === 'approach' ? 0 : 1
    return aApp - bApp
  })

  for (const leg of orderedLegs) {
    const pixelSpan = Math.hypot(
      leg.endPx.x - leg.startPx.x,
      leg.endPx.y - leg.startPx.y,
    )
    if (pixelSpan < TOUR_LEG_MIN_PIXEL_SPAN) {
      continue
    }

    const radiusX = (leg.widthPx ?? 128) / 2 + 6
    const radiusY = (leg.heightPx ?? 28) / 2 + 4

    const collides = placedBoxes.some(
      (box) =>
        Math.abs(leg.midPx.x - box.x) < radiusX + box.radiusX &&
        Math.abs(leg.midPx.y - box.y) < radiusY + box.radiusY,
    )
    if (collides) continue

    visible.add(leg.id)
    placedBoxes.push({
      x: leg.midPx.x,
      y: leg.midPx.y,
      radiusX,
      radiusY,
    })
  }

  return visible
}

export function computeMarkerNudgeOffsets(
  pointsPx: Array<{ key: string; x: number; y: number; fixed?: boolean }>,
  minGapPx = 30,
  nudgePx = 18,
): Record<string, { dx: number; dy: number }> {
  const result: Record<string, { dx: number; dy: number }> = {}
  for (const pt of pointsPx) {
    result[pt.key] = { dx: 0, dy: 0 }
  }

  // Group nearby points into small connected clusters and fan out movable pins gently
  const n = pointsPx.length
  const visited = new Set<number>()
  for (let i = 0; i < n; i += 1) {
    if (visited.has(i)) continue
    const clusterIndices: number[] = [i]
    visited.add(i)
    for (let cursor = 0; cursor < clusterIndices.length; cursor += 1) {
      const idx = clusterIndices[cursor]!
      const a = pointsPx[idx]!
      for (let j = 0; j < n; j += 1) {
        if (visited.has(j)) continue
        const b = pointsPx[j]!
        if (Math.hypot(a.x - b.x, a.y - b.y) < minGapPx) {
          visited.add(j)
          clusterIndices.push(j)
        }
      }
    }

    if (clusterIndices.length <= 1) continue

    const movable = clusterIndices.filter((idx) => !pointsPx[idx]!.fixed)
    const hasFixed = clusterIndices.length > movable.length
    if (movable.length === 0) continue

    const step = (2 * Math.PI) / movable.length
    const baseAngle = hasFixed ? -Math.PI / 4 : -Math.PI / 2
    const radius = hasFixed || movable.length > 2 ? nudgePx : nudgePx * 0.85

    for (let mIdx = 0; mIdx < movable.length; mIdx += 1) {
      const point = pointsPx[movable[mIdx]!]!
      const angle = baseAngle + step * mIdx
      result[point.key] = {
        dx: Math.round(Math.cos(angle) * radius),
        dy: Math.round(Math.sin(angle) * radius),
      }
    }
  }

  return result
}

export function formatTourTotalSummary(
  legs: TourRenderedLeg[],
  options: { loading?: boolean } = {},
): TourRouteSummaryPayload | null {
  if (!legs.length) return null
  const approachLeg = legs.find((l) => l.kind === 'approach') ?? null
  const tourLegs = legs.filter((l) => l.kind === 'tour')
  const tourDist = tourLegs.reduce((s, l) => s + l.distanceMeters, 0)
  const tourDur = tourLegs.reduce((s, l) => s + l.durationSeconds, 0)
  const degraded = legs.some((l) => l.isFallback)

  return {
    loading: Boolean(options.loading),
    degraded,
    tourDistanceText: tourLegs.length ? formatTourDistanceVi(tourDist) : '',
    tourDurationText: tourLegs.length
      ? `${degraded ? '~' : ''}${formatTourDurationVi(tourDur)}`
      : '',
    approachDistanceText: approachLeg ? approachLeg.distanceText : null,
    approachDurationText: approachLeg
      ? `${approachLeg.isFallback ? '~' : ''}${approachLeg.durationText}`
      : null,
    legCount: legs.length,
  }
}

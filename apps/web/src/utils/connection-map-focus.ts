import type { NearbyServiceItem } from '../services/service.service'

export interface ConnectionMapFocus {
  active: boolean
  serviceIds: string[]
  fallbackServices?: NearbyServiceItem[]
}

export interface FallbackMapServiceInput {
  id?: string | null
  name?: string | null
  latitude?: number | null
  longitude?: number | null
  address?: string | null
  categoryId?: string | null
  categorySlug?: string | null
  serviceTypeSlug?: string | null
  operatingStatus?: NearbyServiceItem['operatingStatus'] | null
  locationType?: 'fixed' | 'mobile'
  isLiveLocation?: boolean
}

function hasValidCoords<
  T extends { latitude?: number | null; longitude?: number | null },
>(service?: T | null): service is T & { latitude: number; longitude: number } {
  return (
    typeof service?.latitude === 'number' &&
    typeof service?.longitude === 'number' &&
    Number.isFinite(service.latitude) &&
    Number.isFinite(service.longitude)
  )
}

export function toFallbackMapService(
  input: FallbackMapServiceInput | null | undefined,
): NearbyServiceItem | null {
  const id = typeof input?.id === 'string' ? input.id.trim() : ''
  if (!id || !hasValidCoords(input)) {
    return null
  }
  const categorySlug = input.categorySlug?.trim() || undefined
  return {
    id,
    name: input.name?.trim() || 'Dịch vụ',
    address: input.address || '',
    latitude: input.latitude,
    longitude: input.longitude,
    locationType: input.locationType,
    isLiveLocation: input.isLiveLocation,
    serviceTypeSlug: input.serviceTypeSlug ?? undefined,
    operatingStatus: input.operatingStatus || 'AVAILABLE',
    approvalStatus: 'APPROVED',
    isActive: true,
    online: true,
    categoryId: input.categoryId?.trim() || categorySlug || '',
    categorySlug,
  }
}

export function resolveConnectionMapFocus(
  sources: Array<ConnectionMapFocus | null | undefined>,
): ConnectionMapFocus {
  const activeSources = sources.filter(
    (source): source is ConnectionMapFocus => source?.active === true,
  )
  if (!activeSources.length) {
    return { active: false, serviceIds: [], fallbackServices: [] }
  }

  const seenIds = new Set<string>()
  const serviceIds: string[] = []
  const fallbackById = new Map<string, NearbyServiceItem>()

  for (const source of activeSources) {
    for (const rawId of source.serviceIds) {
      const id = typeof rawId === 'string' ? rawId.trim() : ''
      if (id && !seenIds.has(id)) {
        seenIds.add(id)
        serviceIds.push(id)
      }
    }
    for (const candidate of source.fallbackServices ?? []) {
      if (
        candidate?.id &&
        hasValidCoords(candidate) &&
        !fallbackById.has(candidate.id)
      ) {
        fallbackById.set(candidate.id, candidate)
      }
    }
  }

  return {
    active: true,
    serviceIds,
    fallbackServices: Array.from(fallbackById.values()),
  }
}

export function selectDisplayedMapServices(input: {
  nearbyServices: NearbyServiceItem[]
  aiStagedServices?: NearbyServiceItem[]
  aiTargetedService?: NearbyServiceItem | null
  isActivelyTargeted?: boolean
  waitingService?: NearbyServiceItem | null
  connectionFocus?: ConnectionMapFocus | null
}): NearbyServiceItem[] {
  if (input.connectionFocus?.active) {
    const allowedIds = Array.from(
      new Set(input.connectionFocus.serviceIds.filter(Boolean)),
    )
    if (!allowedIds.length) {
      return []
    }

    const candidates: Array<NearbyServiceItem | null | undefined> = [
      ...input.nearbyServices,
      input.waitingService,
      ...(input.connectionFocus.fallbackServices ?? []),
      input.aiTargetedService,
      ...(input.aiStagedServices ?? []),
    ]

    const result: NearbyServiceItem[] = []
    for (const id of allowedIds) {
      const match = candidates.find(
        (candidate): candidate is NearbyServiceItem =>
          candidate?.id === id && hasValidCoords(candidate),
      )
      if (match) {
        result.push(match)
      }
    }
    return result
  }

  const list = [...input.nearbyServices]
  for (const staged of input.aiStagedServices ?? []) {
    if (
      staged?.id &&
      hasValidCoords(staged) &&
      !list.some((s) => s.id === staged.id)
    ) {
      list.push(staged)
    }
  }
  const targeted = input.aiTargetedService
  if (
    targeted?.id &&
    input.isActivelyTargeted &&
    hasValidCoords(targeted) &&
    !list.some((s) => s.id === targeted.id)
  ) {
    list.push(targeted)
  }
  const extra = input.waitingService
  if (
    extra?.id &&
    hasValidCoords(extra) &&
    !list.some((s) => s.id === extra.id)
  ) {
    list.push(extra)
  }
  return list
}

export function selectPrivateConnectionMarkers<T extends { id: string }>(input: {
  waitingMap: unknown
  waitingMarkers: T[]
  deliveryOpen: boolean
  deliveryMarkers: T[]
  privateSession: unknown
  draftConnectionMarkers: T[]
  privateSessionFallbackMarkers: T[]
  publicRequestMarkers: T[]
  publicFreightMarkers: T[]
  aiDraftMarkers: T[]
  connectionFocusActive: boolean
  duplicateServiceIds: ReadonlySet<string>
}): T[] {
  const withoutDuplicates = (items: T[]) =>
    items.filter((marker) => !input.duplicateServiceIds.has(marker.id))

  if (input.waitingMap) {
    return input.waitingMarkers
  }
  if (input.deliveryOpen) {
    return withoutDuplicates(input.deliveryMarkers)
  }
  if (input.privateSession) {
    if (input.draftConnectionMarkers.length) {
      return withoutDuplicates(input.draftConnectionMarkers)
    }
    return input.privateSessionFallbackMarkers
  }
  if (input.connectionFocusActive) {
    return withoutDuplicates(input.draftConnectionMarkers)
  }
  return withoutDuplicates([
    ...input.aiDraftMarkers,
    ...input.draftConnectionMarkers,
    ...input.publicRequestMarkers,
    ...input.publicFreightMarkers,
  ])
}

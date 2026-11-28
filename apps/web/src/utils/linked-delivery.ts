export interface LinkedDeliveryItem {
  name?: string
  quantity?: number
}

export interface LinkedDeliveryPrefillInput {
  preorderId: string
  serviceName?: string | null
  serviceAddress?: string | null
  latitude?: number | null
  longitude?: number | null
  items?: LinkedDeliveryItem[] | null
}

export interface LinkedDeliveryPrefill {
  linkedPreorderId: string
  linkedLabel: string
  pickup: { lat: number; lng: number } | null
  pickupAddress: string
  summary: string
}

/** Build delivery request prefill data from a ready food preorder without altering customer pickup confirmation. */
export function buildLinkedDeliveryPrefill(input: LinkedDeliveryPrefillInput): LinkedDeliveryPrefill {
  const shortId = `#${input.preorderId.slice(0, 8)}`
  const cleanName = input.serviceName?.trim() || ''
  const cleanAddress = input.serviceAddress?.trim() || ''

  const hasValidCoords =
    typeof input.latitude === 'number' &&
    typeof input.longitude === 'number' &&
    Number.isFinite(input.latitude) &&
    Number.isFinite(input.longitude) &&
    Math.abs(input.latitude) <= 90 &&
    Math.abs(input.longitude) <= 180 &&
    (input.latitude !== 0 || input.longitude !== 0)

  const pickup = hasValidCoords
    ? { lat: Number(input.latitude), lng: Number(input.longitude) }
    : null

  const pickupAddress = [cleanName, cleanAddress].filter(Boolean).join(' · ')

  const itemSummary = (input.items ?? [])
    .filter((item) => item?.name?.trim())
    .map((item) => `${item.quantity && item.quantity > 0 ? item.quantity : 1} × ${item.name!.trim()}`)
    .join(', ')

  const rawSummary = itemSummary
    ? `Lấy món đơn ${shortId}: ${itemSummary}`
    : `Lấy món đơn ${shortId}${cleanName ? ` tại ${cleanName}` : ''}`
  const summary = rawSummary.length > 200 ? `${rawSummary.slice(0, 199).trimEnd()}…` : rawSummary

  return {
    linkedPreorderId: input.preorderId,
    linkedLabel: cleanName ? `${shortId} · ${cleanName}` : shortId,
    pickup,
    pickupAddress,
    summary,
  }
}

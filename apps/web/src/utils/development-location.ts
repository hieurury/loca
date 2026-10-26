import { simulatedBookingLocation } from './booking-location'

type OwnedService = { id: string; approvalStatus?: string; isActive?: boolean }
type Actor = { id: string; services?: OwnedService[] } | null
export type DevelopmentLocation = { lat: number; lng: number; label: string }

// A service position represents the provider only in the explicitly simulated DEV environment.
export async function resolveDevelopmentLocation(
  actor: Actor,
  loadService: (id: string) => Promise<{ ownerId?: string; latitude?: number; longitude?: number }>,
): Promise<DevelopmentLocation | null> {
  if (!simulatedBookingLocation) return null
  if (actor && !Array.isArray(actor.services)) return null
  const owned = (actor?.services || []).filter(s => s.approvalStatus?.toUpperCase() === 'APPROVED')
  if (!owned.length) return { ...simulatedBookingLocation }
  const enabled = owned.filter(s => s.isActive !== false)
  const selected = owned.length === 1 ? owned[0] : enabled.length === 1 ? enabled[0] : null
  // Multiple possible provider positions must not silently fall back to the customer.
  if (!selected) return null
  const service = await loadService(selected.id)
  if (service.ownerId !== actor?.id || !Number.isFinite(service.latitude) || !Number.isFinite(service.longitude)) return null
  return { lat: service.latitude!, lng: service.longitude!, label: 'Vị trí dịch vụ của bạn · GPS mô phỏng' }
}

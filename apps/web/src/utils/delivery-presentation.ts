export const deliveryColors = { approach: '#B44D40', cargo: '#087D78', destination: '#326DB1' } as const
export function deliveryLegColor(role?: string) {
  return role === 'approach' || role === 'customer' ? deliveryColors.approach : deliveryColors.cargo
}
export function deliveryMarkerColor(kind?: string) {
  return kind === 'provider' ? deliveryColors.approach : kind === 'destination' ? deliveryColors.destination : deliveryColors.cargo
}
export function responseDuration(createdAt: string, expiresAt?: string) {
  const duration = (Date.parse(expiresAt ?? '') - Date.parse(createdAt)) / 1000
  return Number.isFinite(duration) && duration > 0 ? Math.ceil(duration) : 60
}
export function responseSeconds(createdAt: string, expiresAt: string | undefined, now: number) {
  const duration = responseDuration(createdAt, expiresAt)
  const expiry = Date.parse(expiresAt ?? '')
  const end = Number.isFinite(expiry) ? expiry : Date.parse(createdAt) + duration * 1000
  return Number.isFinite(end) ? Math.min(duration, Math.max(0, Math.ceil((end - now) / 1000))) : 0
}
export function countdownClock(seconds: number) {
  return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`
}

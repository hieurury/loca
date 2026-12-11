import { describe, it, expect } from 'vitest'
import { buildGoogleMapsDirectionsUrl } from './google-maps-route'

describe('buildGoogleMapsDirectionsUrl', () => {
  const provider: [number, number] = [105.785, 10.035]
  const customer: [number, number] = [105.77, 10.03]

  it('starts from user location and ends at the farther endpoint when user is near route start', () => {
    const url = buildGoogleMapsDirectionsUrl([provider, customer], [105.7851, 10.0351])
    expect(url).toBe('https://www.google.com/maps/dir/?api=1&origin=10.0351,105.7851&destination=10.03,105.77')
  })

  it('reverses destination when user is near route end (customer clicking provider-to-customer route)', () => {
    const url = buildGoogleMapsDirectionsUrl([provider, customer], [105.7701, 10.0301])
    expect(url).toBe('https://www.google.com/maps/dir/?api=1&origin=10.0301,105.7701&destination=10.035,105.785')
  })

  it('falls back to route endpoints when user location is unavailable', () => {
    const url = buildGoogleMapsDirectionsUrl([provider, customer], null)
    expect(url).toBe('https://www.google.com/maps/dir/?api=1&origin=10.035,105.785&destination=10.03,105.77')
  })

  it('returns null for invalid or single-point routes', () => {
    expect(buildGoogleMapsDirectionsUrl([], provider)).toBeNull()
    expect(buildGoogleMapsDirectionsUrl([provider], provider)).toBeNull()
  })
})

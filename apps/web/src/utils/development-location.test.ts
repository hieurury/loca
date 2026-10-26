import { describe, expect, it, vi } from 'vitest'
import { resolveDevelopmentLocation } from './development-location'

describe('development location belongs to the current actor', () => {
  const actor = { id: 'provider', services: [{ id: 'taxi', approvalStatus: 'APPROVED', isActive: true }] }
  it('keeps the Can Tho customer point separate from the provider service', async () => {
    const load = vi.fn().mockResolvedValue({ ownerId: 'provider', latitude: 10.04, longitude: 105.78 })
    const customer = await resolveDevelopmentLocation({ id: 'customer', services: [] }, load)
    const provider = await resolveDevelopmentLocation(actor, load)
    expect(customer).toMatchObject({ lat: 10.030595, lng: 105.768795 })
    expect(provider).toMatchObject({ lat: 10.04, lng: 105.78 })
    expect(load).toHaveBeenCalledOnce()
    expect(load).toHaveBeenCalledWith('taxi')
  })
  it('does not substitute the customer point for an ambiguous provider', async () => {
    const load = vi.fn()
    expect(await resolveDevelopmentLocation({ ...actor, services: [...actor.services, { id: 'other', approvalStatus: 'APPROVED', isActive: true }] }, load)).toBeNull()
    expect(load).not.toHaveBeenCalled()
  })
  it('rejects another owner or missing position', async () => {
    expect(await resolveDevelopmentLocation(actor, async () => ({ ownerId: 'other', latitude: 10, longitude: 105 }))).toBeNull()
    expect(await resolveDevelopmentLocation(actor, async () => ({ ownerId: 'provider' }))).toBeNull()
  })
  it('retains the provider position when its service is switched off', async () => {
    expect(await resolveDevelopmentLocation({ ...actor, services: [{ ...actor.services[0]!, isActive: false }] }, async () => ({ ownerId: 'provider', latitude: 10.04, longitude: 105.78 }))).toMatchObject({ lat: 10.04, lng: 105.78 })
  })
})

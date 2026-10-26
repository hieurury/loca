import { describe, expect, it } from 'vitest'
import { mergeAuthProfile } from './auth-profile'
import { resolveDevelopmentLocation } from './development-location'

describe('token refresh preserves expanded actor identity', () => {
  it('keeps provider location through repeated thin refresh responses', async () => {
    let profile: { id: string; services?: {id:string; approvalStatus:string}[] } = { id: 'provider', services: [{id:'taxi',approvalStatus:'APPROVED'}] }
    for (let i=0;i<5;i++) {
      profile = mergeAuthProfile(profile, { id:'provider' })
      expect(await resolveDevelopmentLocation(profile, async () => ({ ownerId:'provider', latitude:10.035, longitude:105.775 }))).toMatchObject({lat:10.035,lng:105.775})
    }
  })
  it('accepts an explicit empty list and never transfers services to another actor', () => {
    const previous = {id:'provider',services:[{id:'taxi'}]}
    expect(mergeAuthProfile(previous,{id:'provider',services:[]} as typeof previous).services).toEqual([])
    expect(mergeAuthProfile(previous,{id:'customer'} as typeof previous).services).toBeUndefined()
  })
  it('does not treat an incomplete provider profile as a known customer', async () => {
    expect(await resolveDevelopmentLocation({id:'provider'}, async () => ({}))).toBeNull()
  })
})

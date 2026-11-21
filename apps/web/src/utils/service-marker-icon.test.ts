import { describe, expect, it } from 'vitest'
import { serviceMarkerIconKey, serviceMarkerIconPath } from './service-marker-icon'

describe('service marker identity', () => {
  it('distinguishes all vehicle subtypes while leaving category color outside the glyph', () => {
    const types = ['motorbike','car','taxi','van','cyclo','bicycle','bus','electric','boat','truck']
    const paths = types.map(vehicleType => serviceMarkerIconPath({connectionDetails:{vehicleType}}))
    expect(new Set(paths).size).toBe(types.length)
    for (const path of paths) {
      expect(path).toBeTruthy()
      expect(path).not.toMatch(/fill=|stroke=|style=|<script|<svg/)
    }
  })
  it('uses approved profile subtype ahead of a broad or legacy taxonomy icon', () => {
    expect(serviceMarkerIconKey({serviceTypeSlug:'di-chuyen-xe-dich-vu',connectionDetails:{vehicleType:'cyclo'}})).toBe('cyclo')
    expect(serviceMarkerIconKey({serviceTypeSlug:'xe-om',connectionDetails:{vehicleType:'car'}})).toBe('car')
    expect(serviceMarkerIconKey({serviceTypeSlug:'di-chuyen-xe-buyt',connectionDetails:{vehicleType:'unknown'}})).toBe('bus')
  })
  it('supports current and legacy type slugs and the prepared test catalog', () => {
    for (const slug of ['xe-om','di-chuyen-xe-om']) expect(serviceMarkerIconKey({serviceTypeSlug:slug})).toBe('motorbike')
    expect(serviceMarkerIconKey({serviceTypeSlug:'qa159-cyclo'})).toBe('cyclo')
    expect(serviceMarkerIconKey({serviceTypeSlug:'qa159-bus'})).toBe('bus')
    expect(serviceMarkerIconKey({serviceTypeSlug:'taxi-xe-hop'})).toBe('taxi')
  })
  it('gives food subtypes their own silhouettes rather than changing their category color', () => {
    const keys = ['qa159-banh-mi','qa159-ca-phe','qa159-trai-cay','quan-com','tiem-banh-an-vat'].map(serviceTypeSlug=>serviceMarkerIconKey({serviceTypeSlug}))
    expect(keys).toEqual(['sandwich','coffee','fruit','bowl','cake'])
    expect(new Set(keys.map(key=>serviceMarkerIconPath({serviceTypeSlug:key})))).toHaveLength(5)
  })
  it('falls back for unknown and hostile metadata without echoing server-provided SVG', () => {
    for (const value of ['other','__proto__','constructor','<svg onload="alert(1)">',{},null]) {
      expect(serviceMarkerIconPath({serviceTypeSlug:value as string,connectionDetails:{vehicleType:value}})).toBeNull()
    }
    expect(serviceMarkerIconPath({})).toBeNull()
  })
})

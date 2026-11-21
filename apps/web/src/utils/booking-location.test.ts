import { describe, expect, it } from 'vitest'
import { createDevelopmentTestLocation } from './booking-location'

describe('development-only configurable customer location', () => {
  it('preserves the previous development default when no coordinates are configured', () => {
    expect(createDevelopmentTestLocation(true)).toEqual({ lat: 10.030595, lng: 105.768795, label: 'ĐH Cần Thơ · GPS mô phỏng' })
  })
  it('uses the supplied pair without changing coordinate order and labels it simulated', () => {
    expect(createDevelopmentTestLocation(true, '10.030927', '105.771390')).toEqual({ lat: 10.030927, lng: 105.77139, label: 'Điểm thử nghiệm · GPS mô phỏng' })
    expect(createDevelopmentTestLocation(true, 0, 0)).toMatchObject({ lat: 0, lng: 0 })
  })
  it('fails closed for incomplete, blank, malformed or out-of-range configuration', () => {
    for (const [lat, lng] of [[10, undefined], [undefined, 105], ['', '105'], [' ', '105'], ['invalid', '105'], [true, 105], [null, 105], [NaN, 105], [10, Infinity], [91, 105], [10, -181]]) {
      expect(createDevelopmentTestLocation(true, lat, lng)).toBeNull()
    }
  })
  it('ignores even valid configured coordinates in production', () => {
    expect(createDevelopmentTestLocation(false)).toBeNull()
    expect(createDevelopmentTestLocation(false, 10.030927, 105.77139)).toBeNull()
    expect(createDevelopmentTestLocation(false, 'invalid', 0)).toBeNull()
  })
})

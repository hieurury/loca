import { expect, it } from 'vitest'
import { collectionPoint, placeCollectionPoint } from './collection-points'

it('preserves zero coordinates and consistently rounds geographic points', () => {
  expect(collectionPoint({ lat: 0, lng: 0 })).toEqual({ lat: 0, lng: 0 })
  expect(collectionPoint({ lat: 10.123456789, lng: 105.987654321 })).toEqual({ lat: 10.123457, lng: 105.987654 })
})
it('rejects incomplete, coerced, nonfinite or out-of-range points', () => {
  for (const value of [null, {}, { lat: '10', lng: 105 }, { lat: 10, lng: NaN }, { lat: Infinity, lng: 105 }, { lat: 91, lng: 105 }, { lat: 10, lng: 181 }]) expect(collectionPoint(value)).toBeNull()
})
it('accepts both supported place detail shapes while preserving lat/lng order', () => {
  const geometry = { location: { lat: 10.03, lng: 105.76 } }
  expect(placeCollectionPoint({ result: { geometry } })).toEqual({ lat: 10.03, lng: 105.76 })
  expect(placeCollectionPoint({ geometry })).toEqual({ lat: 10.03, lng: 105.76 })
  expect(placeCollectionPoint({ result: { geometry: { location: { lat: null, lng: null } } } })).toBeNull()
})

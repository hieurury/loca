import {describe,it,expect} from 'vitest'
import {countdownClock,responseSeconds,deliveryLegColor,deliveryMarkerColor,deliveryColors} from './delivery-presentation'
describe('delivery presentation',()=>{
 it('counts from the server deadline, clamps expiry and formats the last minute',()=>{
  const start=Date.parse('2026-11-10T08:00:00Z'),created=new Date(start).toISOString()
  expect(responseSeconds(created,undefined,start)).toBe(60)
  expect(countdownClock(responseSeconds(created,undefined,start+45001))).toBe('00:15')
  expect(responseSeconds(created,undefined,start+61000)).toBe(0)
  expect(countdownClock(0)).toBe('00:00')
  expect(responseSeconds(created,new Date(start+30000).toISOString(),start+10000)).toBe(20)
  expect(responseSeconds(created,new Date(start+600000).toISOString(),start)).toBe(600)
 })
 it('pairs the courier approach and collection leg with their marker identity',()=>{
  expect(deliveryLegColor('approach')).toBe(deliveryMarkerColor('provider'))
  expect(deliveryLegColor('cargo')).toBe(deliveryMarkerColor('pickup'))
  expect(deliveryLegColor('approach')).not.toBe(deliveryLegColor('cargo'))
  expect(deliveryMarkerColor('destination')).toBe(deliveryColors.destination)
  expect(deliveryLegColor('customer')).toBe(deliveryLegColor('approach'))
 })
})

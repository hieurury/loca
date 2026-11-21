import {describe,it,expect} from 'vitest'
import {deliveryEstimate,deliveryPrice} from './delivery-estimate'
describe('delivery reference price',()=>{
 it('includes base distance and charges only excess fractional kilometres',()=>{const p={deliveryBasePrice:10000,deliveryBaseDistanceKm:3,deliveryExtraPricePerKm:5000};for(const [m,c] of [[0,10000],[2999,10000],[3000,10000],[3500,12500],[4000,15000]])expect(deliveryEstimate(m!,300,p).priceFrom).toBe(c)})
 it('uses the approved rate and actual routed distance, rounding to 1000 VND',()=>{const e=deliveryEstimate(2450,480,{priceFrom:5000,priceTo:6000,priceUnit:'km'});expect(e.priceFrom).toBe(13000);expect(e.priceTo).toBe(15000);expect(deliveryPrice(e)).toContain('13.000')})
 it('does not invent a quote when a rate/unit is missing or unsupported',()=>{expect(deliveryEstimate(2000,500,{}).priceFrom).toBeUndefined();expect(deliveryEstimate(2000,500,{priceFrom:5000,priceUnit:'kg'}).priceFrom).toBeUndefined()})
})

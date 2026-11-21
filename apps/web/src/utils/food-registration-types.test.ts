import { describe,it,expect } from 'vitest'
import { foodRegistrationTypes } from './food-registration-types'
describe('Food registration groups',()=>{
 it('offers four broad choices using actual active type slugs',()=>{
  const types=['quan-com','tiem-bun-pho','quan-nhau-bbq','quan-cafe-tra-sua','tiem-banh-an-vat'].map(slug=>({slug}))
  const result=foodRegistrationTypes(types)
  expect(result.map(t=>t.label)).toEqual(['Quán ăn','Quán nhậu','Quán nước','Tiệm bánh & đồ ăn vặt']);expect(result[0]?.slug).toBe('quan-com');expect(types).toHaveLength(5)
 })
 it('does not invent unavailable types',()=>expect(foodRegistrationTypes([{slug:'quan-com'}])).toHaveLength(1))
})

import {it,expect} from 'vitest'
import {SERVICE_CATALOG} from '../constants/service-catalog'
it('separates passenger mobility and shipping and removes retired taxonomy presets',()=>{
 const mobility=SERVICE_CATALOG.find(c=>c.slug==='di-chuyen')!
 const freight=SERVICE_CATALOG.find(c=>c.slug==='van-tai')!
 expect(mobility.types.map(t=>t.label)).toEqual(['Xe ôm','Taxi','Xe buýt','Xe dịch vụ','Tàu thuyền'])
 expect(freight.types).toHaveLength(3)
 expect(freight.types.every(t=>t.slug.startsWith('van-tai-'))).toBe(true)
 expect(SERVICE_CATALOG.map(c=>c.slug)).toEqual(['an-uong','di-chuyen','van-tai','sua-chua-cuu-ho'])
 expect(SERVICE_CATALOG.find(c=>c.slug==='sua-chua-cuu-ho')?.types).toHaveLength(6)
 expect([...mobility.types,...freight.types].every(t=>t.configModuleIds.length===0)).toBe(true)
})

import {afterEach, describe, expect, it, vi} from 'vitest';
describe('Directions failures',()=>{
 afterEach(()=>{vi.unstubAllGlobals();vi.resetModules();});
 it('reports quota and avoids requests on repeated retry during cooldown',async()=>{
  const fetcher=vi.fn().mockResolvedValue({ok:false,status:429});vi.stubGlobal('fetch',fetcher);
  const {mapService}=await import('./map.service');
  await expect(mapService.getDirections([105,10],[105.01,10.01])).rejects.toThrow('giới hạn');
  await expect(mapService.getDirections([105,10],[105.02,10.02])).rejects.toThrow('giới hạn');
  expect(fetcher).toHaveBeenCalledOnce();
 });
 it('keeps actual geometry and distance/duration provided by Directions',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({routes:[{overview_polyline:{points:'_p~iF~ps|U_ulLnnqC_mqNvxq`@'},legs:[{distance:{value:1234,text:'1.2 km'},duration:{value:240,text:'4 phút'}}]}]})}));
  const {mapService}=await import('./map.service');const route=await mapService.getDirections([105,10],[105.01,10.01],'bike');
  expect(route?.coordinates).toHaveLength(3);expect(route?.distanceMeters).toBe(1234);expect(route?.durationSeconds).toBe(240);expect(route?.vehicle).toBe('bike');
 });
});

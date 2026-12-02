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
 it('caches multi-stop directions and handles 429 cooldown without re-fetching', async () => {
  const fetcher = vi
   .fn()
   .mockResolvedValueOnce({
    ok: true,
    json: async () => ({
     vehicle: 'bike',
     legs: [
      {
       index: 0,
       fromIndex: 0,
       toIndex: 1,
       coordinates: [
        [105.77, 10.03],
        [105.78, 10.04],
       ],
       distanceMeters: 1500,
       durationSeconds: 240,
       distanceText: '1,5 km',
       durationText: '4 phút',
       isFallback: false,
      },
     ],
     totalDistanceMeters: 1500,
     totalDurationSeconds: 240,
     totalDistanceText: '1,5 km',
     totalDurationText: '4 phút',
     degraded: false,
    }),
   })
   .mockResolvedValueOnce({ ok: false, status: 429 });
  vi.stubGlobal('fetch', fetcher);
  const { mapService } = await import('./map.service');

  const first = await mapService.getMultiStopDirections(
   [
    [105.77, 10.03],
    [105.78, 10.04],
   ],
   'bike',
  );
  expect(first?.legs).toHaveLength(1);
  expect(first?.totalDistanceText).toBe('1,5 km');

  const cached = await mapService.getMultiStopDirections(
   [
    [105.770001, 10.030001],
    [105.780001, 10.040001],
   ],
   'bike',
  );
  expect(cached).toEqual(first);
  expect(fetcher).toHaveBeenCalledTimes(1);

  await expect(
   mapService.getMultiStopDirections(
    [
     [105.77, 10.03],
     [105.79, 10.05],
    ],
    'car',
   ),
  ).rejects.toThrow('giới hạn');
  await expect(
   mapService.getMultiStopDirections(
    [
     [105.77, 10.03],
     [105.8, 10.06],
    ],
    'car',
   ),
  ).rejects.toThrow('giới hạn');
  expect(fetcher).toHaveBeenCalledTimes(2);
 });
});

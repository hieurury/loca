import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {MapService} from './map.service.js';
describe('Directions quota and caching',()=>{
 beforeEach(()=>{vi.stubEnv('GOONG_API_KEY','unit-test-only');});
 afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();vi.useRealTimers();});
 it('shares concurrent identical requests and caches successful routes per vehicle',async()=>{
  const fetcher=vi.fn().mockResolvedValue({ok:true,status:200,json:async()=>({routes:[{legs:[]}]})});
  vi.stubGlobal('fetch',fetcher);const service=new MapService();
  await Promise.all([service.getDirections('10,105','11,106','car'),service.getDirections('10,105','11,106','car')]);
  await service.getDirections('10,105','11,106','car');expect(fetcher).toHaveBeenCalledTimes(1);
  await service.getDirections('10,105','11,106','bike');expect(fetcher).toHaveBeenCalledTimes(2);
 });
 it('preserves upstream 429 and stops additional quota calls during cooldown',async()=>{
  const fetcher=vi.fn().mockResolvedValue({ok:false,status:429,headers:new Headers()});
  vi.stubGlobal('fetch',fetcher);const service=new MapService();
  await expect(service.getDirections('10,105','11,106')).rejects.toMatchObject({status:429});
  await expect(service.getDirections('10,105','12,107')).rejects.toMatchObject({status:429});
  expect(fetcher).toHaveBeenCalledTimes(1);
 });
 it('does not cache failures as routes',async()=>{
  const fetcher=vi.fn().mockResolvedValueOnce({ok:false,status:503}).mockResolvedValueOnce({ok:true,json:async()=>({routes:[{}]})});
  vi.stubGlobal('fetch',fetcher);const service=new MapService();
  await expect(service.getDirections('10,105','11,106')).rejects.toThrow();
  expect((await service.getDirections('10,105','11,106')).routes).toHaveLength(1);
 });
 it('deduplicates reverse address lookups from multiple tabs in the same map cell',async()=>{
  const fetcher=vi.fn().mockResolvedValue({ok:true,json:async()=>({results:[{formatted_address:'Địa chỉ từ API'}]})});
  vi.stubGlobal('fetch',fetcher);const service=new MapService();
  const results=await Promise.all([service.reverseGeocode(10.03,105.77),service.reverseGeocode(10.030001,105.770001)]);
  expect(results[0]).toEqual(results[1]);await service.reverseGeocode(10.03,105.77);
  expect(fetcher).toHaveBeenCalledTimes(1);
 });
 it('shares cooldown across directions, reverse geocode and place search',async()=>{
  const fetcher=vi.fn().mockResolvedValue({ok:false,status:429,headers:new Headers()});
  vi.stubGlobal('fetch',fetcher);const service=new MapService();
  await expect(service.reverseGeocode(10,105)).rejects.toMatchObject({status:429});
  await expect(service.getDirections('10,105','11,106')).rejects.toMatchObject({status:429});
  await expect(service.placeAutocomplete('Can Tho')).rejects.toMatchObject({status:429});
  expect(fetcher).toHaveBeenCalledTimes(1);
 });
 it('backs off progressively rather than retrying a depleted quota every minute',async()=>{
  vi.useFakeTimers();const fetcher=vi.fn().mockResolvedValue({ok:false,status:429,headers:new Headers()});
  vi.stubGlobal('fetch',fetcher);const service=new MapService();
  await expect(service.getDirections('10,105','11,106')).rejects.toMatchObject({status:429});
  vi.advanceTimersByTime(60001);
  await expect(service.getDirections('10,105','11,106')).rejects.toMatchObject({status:429});
  vi.advanceTimersByTime(60001);
  await expect(service.reverseGeocode(10,105)).rejects.toMatchObject({status:429});
  expect(fetcher).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(60000);
  await expect(service.reverseGeocode(10,105)).rejects.toMatchObject({status:429});
  expect(fetcher).toHaveBeenCalledTimes(3);
 });
 it('honors Retry-After even when longer than the default backoff',async()=>{
  vi.useFakeTimers();const fetcher=vi.fn().mockResolvedValue({ok:false,status:429,headers:new Headers({'Retry-After':'600'})});
  vi.stubGlobal('fetch',fetcher);const service=new MapService();
  await expect(service.getDirections('10,105','11,106')).rejects.toMatchObject({status:429});
  vi.advanceTimersByTime(300000);
  await expect(service.getDirections('10,105','11,106')).rejects.toMatchObject({status:429});
  expect(fetcher).toHaveBeenCalledTimes(1);
 });

 it('uses a single multi-destination Goong call when legs match and caches the result', async () => {
  const fetcher = vi.fn().mockResolvedValue({
   ok: true,
   status: 200,
   json: async () => ({
    routes: [
     {
      legs: [
       {
        distance: { value: 1200, text: '1.2 km' },
        duration: { value: 180, text: '3 phút' },
        steps: [{ polyline: { points: '_p~iF~ps|U_ulLnnqC' } }],
       },
       {
        distance: { value: 2400, text: '2.4 km' },
        duration: { value: 360, text: '6 phút' },
        steps: [{ polyline: { points: '_mqNvxq`@_seK_seK' } }],
       },
      ],
     },
    ],
   }),
  });
  vi.stubGlobal('fetch', fetcher);
  const service = new MapService();
  const pts = [
   { lat: 10.03, lng: 105.77 },
   { lat: 10.04, lng: 105.78 },
   { lat: 10.05, lng: 105.79 },
  ];

  const first = await service.getMultiStopDirections(pts, 'bike');
  expect(first.degraded).toBe(false);
  expect(first.legs).toHaveLength(2);
  expect(first.legs[0]?.distanceMeters).toBe(1200);
  expect(first.legs[0]?.coordinates.length).toBeGreaterThanOrEqual(2);
  expect(first.legs[1]?.durationSeconds).toBe(360);
  expect(first.totalDistanceMeters).toBe(3600);
  expect(first.totalDurationSeconds).toBe(540);
  expect(fetcher).toHaveBeenCalledTimes(1);

  const calledUrl = new URL(String(fetcher.mock.calls[0]?.[0]));
  expect(calledUrl.searchParams.get('destination')).toContain(';');

  const cached = await service.getMultiStopDirections(pts, 'bike');
  expect(cached).toEqual(first);
  expect(fetcher).toHaveBeenCalledTimes(1);
 });

 it('falls back to pairwise directions when Goong multi-destination returns fewer legs', async () => {
  const fetcher = vi
   .fn()
   .mockResolvedValueOnce({
    ok: true,
    status: 200,
    json: async () => ({
     routes: [
      {
       legs: [{ distance: { value: 3000, text: '3 km' }, duration: { value: 500, text: '8 phút' } }],
      },
     ],
    }),
   })
   .mockResolvedValueOnce({
    ok: true,
    status: 200,
    json: async () => ({
     routes: [
      {
       overview_polyline: { points: '_p~iF~ps|U_ulLnnqC' },
       legs: [{ distance: { value: 1100, text: '1.1 km' }, duration: { value: 150, text: '3 phút' } }],
      },
     ],
    }),
   })
   .mockResolvedValueOnce({
    ok: true,
    status: 200,
    json: async () => ({
     routes: [
      {
       overview_polyline: { points: '_mqNvxq`@_seK_seK' },
       legs: [{ distance: { value: 2100, text: '2.1 km' }, duration: { value: 300, text: '5 phút' } }],
      },
     ],
    }),
   });
  vi.stubGlobal('fetch', fetcher);
  const service = new MapService();
  const result = await service.getMultiStopDirections(
   [
    { lat: 10.03, lng: 105.77 },
    { lat: 10.04, lng: 105.78 },
    { lat: 10.05, lng: 105.79 },
   ],
   'car',
  );

  expect(fetcher).toHaveBeenCalledTimes(3);
  expect(result.degraded).toBe(false);
  expect(result.legs).toHaveLength(2);
  expect(result.totalDistanceMeters).toBe(3200);
  expect(result.totalDurationSeconds).toBe(450);
 });

 it('skips Goong API call for adjacent duplicate stops under 15m', async () => {
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  const service = new MapService();
  const res = await service.getMultiStopDirections(
   [
    { lat: 10.03, lng: 105.77 },
    { lat: 10.03001, lng: 105.77001 },
   ],
   'bike',
  );
  expect(fetcher).not.toHaveBeenCalled();
  expect(res.legs).toHaveLength(1);
  expect(res.legs[0]?.distanceMeters).toBe(0);
  expect(res.legs[0]?.durationSeconds).toBe(0);
 });

});

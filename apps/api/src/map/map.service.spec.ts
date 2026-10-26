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

});

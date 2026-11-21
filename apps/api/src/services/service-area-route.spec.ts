import { describe,it,expect,vi } from 'vitest';
import { validateConnectionDetails } from './connection-details.js';
import { resolveServiceAreaRoute,decodeRoute } from './service-area-route.js';
const input={schemaVersion:2,group:'transport',serviceAreaMode:'route',serviceRoute:{vehicle:'car',waypoints:[[105.77,10.03],[105.78,10.04],[105.79,10.05]],geometry:{type:'LineString',coordinates:[[0,0],[1,1]]},distanceMeters:1}};
describe('Reviewed route configuration',()=>{
 it('discards submitted geometry and measures before resolving from Directions',()=>{const d:any=validateConnectionDetails(input,'di-chuyen');expect(d.serviceRoute).not.toHaveProperty('geometry');expect(d.serviceRoute).not.toHaveProperty('distanceMeters')});
 for(const route of [undefined,{vehicle:'car',waypoints:[[1,2]]},{vehicle:'car',waypoints:[[1,91],[2,2]]},{vehicle:'car',waypoints:[[1,2],[1,2]]},{vehicle:'plane',waypoints:[[1,2],[3,4]]},{vehicle:'car',waypoints:Array.from({length:65},(_,i)=>[i,2])}])it('rejects invalid waypoint input '+JSON.stringify(route),()=>expect(()=>validateConnectionDetails({...input,serviceRoute:route},'di-chuyen')).toThrow());
 it('preserves all 22 ordered bus points without marking them as stops',()=>{
 const waypoints=Array.from({length:22},(_,i)=>[105.75+i/10000,10.01+i/10000]);
 const d:any=validateConnectionDetails({...input,vehicleType:'bus',serviceRoute:{vehicle:'car',waypoints}},'di-chuyen');
 expect(d.serviceRoute.waypoints).toEqual(waypoints);expect(d.serviceRoute.stops).toEqual([]);
 });
 it('normalizes optional self-declared stops independently of shaping points',()=>{
 const d:any=validateConnectionDetails({...input,serviceRoute:{...input.serviceRoute,stops:[{waypointIndex:2,label:' Bến thử nghiệm ',dwellSeconds:30},{waypointIndex:0}]}},'di-chuyen');
 expect(d.serviceRoute.stops).toEqual([{waypointIndex:0},{waypointIndex:2,label:'Bến thử nghiệm',dwellSeconds:30}]);
 });
 for(const stops of [[{waypointIndex:-1}],[{waypointIndex:3}],[{waypointIndex:0.5}],[{waypointIndex:1},{waypointIndex:1}],[{waypointIndex:0,label:'x'.repeat(121)}],[{waypointIndex:0,dwellSeconds:601}],[{waypointIndex:0,dwellSeconds:-1}],[{waypointIndex:0,dwellSeconds:1.5}],[{waypointIndex:0,verified:true}]])it('rejects invalid stop metadata '+JSON.stringify(stops),()=>expect(()=>validateConnectionDetails({...input,serviceRoute:{...input.serviceRoute,stops}},'di-chuyen')).toThrow());
 it('preserves declared stops when replacing untrusted geometry',async()=>{
 const maps={getDirections:vi.fn().mockResolvedValue({routes:[{overview_polyline:{points:'_p~iF~ps|U_ulLnnqC_mqNvxq`@'},legs:[{distance:{value:1000},duration:{value:100}}]}]})};
 const d=await resolveServiceAreaRoute(validateConnectionDetails({...input,serviceRoute:{...input.serviceRoute,stops:[{waypointIndex:1,label:'Điểm dừng tự khai báo',dwellSeconds:0}]}},'di-chuyen'),maps);
 expect(d.serviceRoute.stops).toEqual([{waypointIndex:1,label:'Điểm dừng tự khai báo',dwellSeconds:0}]);
 });
 it('rejects a transport route submitted as food',()=>expect(()=>validateConnectionDetails({...input,group:'food'},'an-uong')).toThrow());
 it('builds each leg in order and never uses the client line',async()=>{
 const maps={getDirections:vi.fn().mockResolvedValue({routes:[{overview_polyline:{points:'_p~iF~ps|U_ulLnnqC_mqNvxq`@'},legs:[{distance:{value:1000},duration:{value:100}}]}]})};
 const d=await resolveServiceAreaRoute(validateConnectionDetails(input,'di-chuyen'),maps);
 expect(maps.getDirections).toHaveBeenNthCalledWith(1,'10.03,105.77','10.04,105.78','car');expect(maps.getDirections).toHaveBeenCalledTimes(2);expect(d.serviceRoute.distanceMeters).toBe(2000);expect(d.serviceRoute.geometry.coordinates).toHaveLength(6);expect(d.serviceRoute.geometry.coordinates[0]).toEqual([-120.2,38.5]);
 });
 it('fails closed for missing routes instead of connecting straight points',async()=>{await expect(resolveServiceAreaRoute(validateConnectionDetails(input,'di-chuyen'),{getDirections:vi.fn().mockResolvedValue({routes:[]})})).rejects.toThrow('Không tìm được đường')});
 it('propagates quota failure without fabricating geometry',async()=>{await expect(resolveServiceAreaRoute(validateConnectionDetails(input,'di-chuyen'),{getDirections:vi.fn().mockRejectedValue(new Error('quota'))})).rejects.toThrow('quota')});
 it('rejects malformed encoded polylines safely',()=>{expect(decodeRoute('_')).toEqual([]);expect(decodeRoute(null)).toEqual([])});
});

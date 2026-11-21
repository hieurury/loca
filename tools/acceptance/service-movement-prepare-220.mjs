// Preparation only: read DB and approved routes; no authentication or database writes.
import {writeFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=p=>import(pathToFileURL(resolve(p)).href);
const {readMain}=await load('tools/simulator/report/snapshot.mjs');
const {loadControlledSimulationRoutes}=await load('apps/api/dist/admin/controlled-simulation-routes.js');
const {validateConnectionDetails}=await load('apps/api/dist/services/connection-details.js');
const {resolveServiceAreaRoute}=await load('apps/api/dist/services/service-area-route.js');
const configs=loadControlledSimulationRoutes();
const rows=JSON.parse(readMain(`SELECT coalesce(json_agg(json_build_object('id',s.id,'name',p.name,'sourceProfile',p.id,'category',c.slug,'ownerKey',lower(u.email),'details',p.connection_details)),'[]') FROM services s JOIN service_profiles p ON p.id=s.published_profile_id JOIN users u ON u.id=s.owner_id JOIN service_types t ON t.id=s.service_type_id JOIN service_categories c ON c.id=t.category_id WHERE s.deleted_at IS NULL AND p.base_location IS NULL AND s.base_location IS NULL AND p.status='APPROVED';`));
const prepared=[],deferred=[];
let stage='read';
try{
 for(const row of rows){
  const config=configs.get(row.ownerKey);if(!config)throw Error('Missing controlled configuration');
  const water=row.details.vehicleType==='boat';
  if(row.name==='Du thuyền Ninh Kiều'&&!water)throw Error('Boat classification mismatch');
  const pattern=water||/^Xe du lịch thành phố [13]$/.test(row.name)?'itinerary':row.name==='Xe buýt 14'?'line':'free';
  if(row.details.movementPattern===pattern&&row.details.movementSchemaVersion===1)continue;
  if(!water&&pattern==='itinerary'&&!process.argv.includes('--allow-road-directions')){deferred.push(row.name);continue;}
  stage=row.name;
  let next={...row.details,movementPattern:pattern,movementSchemaVersion:1,serviceAreaMode:pattern==='free'?'manual':'route'};
  if(pattern==='free')delete next.serviceRoute;
  else{
   const waypoints=config.waypoints.map(p=>[p.lng,p.lat]),waypointIds=waypoints.map(()=>randomUUID());
   if(waypoints.length<2)throw Error('Insufficient supplied points');
   next.serviceRoute={waypoints,waypointIds,vehicle:water?'boat':'car',stops:pattern==='line'?(row.details.serviceRoute?.stops??[]).map(s=>({...s,id:randomUUID(),waypointId:waypointIds[s.waypointIndex],dwellSeconds:s.dwellSeconds===0?null:s.dwellSeconds??null,imageUrls:s.imageUrls??[],activities:s.activities??['pickup','dropoff']})):[]};
  }
  next=validateConnectionDetails(next,row.category);
  if(water){
   if(next.serviceRoute.vehicle!=='boat')throw Error('Waterway must use boat');
   // Passing an adapter that always throws proves this branch cannot call road Directions.
   next=await resolveServiceAreaRoute(next,{getDirections:async()=>{throw Error('Road routing forbidden for waterways');}});
   if(next.serviceRoute.pathSource!=='provider_waterway')throw Error('Invalid waterway source');
  }else if(pattern==='itinerary'){
   if(config.vehicle==='boat'||next.serviceRoute.vehicle==='boat')throw Error('Road route classification mismatch');
   next=await resolveServiceAreaRoute(next,{getDirections:async(origin,destination,vehicle)=>{
    if(water||config.vehicle==='boat'||vehicle==='boat'||!['car','bike'].includes(vehicle))throw Error('Waterway blocked at road adapter');
    const response=await fetch('http://127.0.0.1:3000/directions?'+new URLSearchParams({origin,destination,vehicle}),{signal:AbortSignal.timeout(90000)});
    if(!response.ok)throw Error('Road Directions HTTP '+response.status);
    return response.json();
   }});
  }else if(pattern==='line'){
   const approved=row.details.serviceRoute;
   if(JSON.stringify(approved.waypoints)!==JSON.stringify(next.serviceRoute.waypoints))throw Error('Existing bus points differ');
   next.serviceRoute={...next.serviceRoute,geometry:approved.geometry,distanceMeters:approved.distanceMeters,durationSeconds:approved.durationSeconds,pathSource:'road_directions'};
  }
  prepared.push({id:row.id,name:row.name,sourceProfile:row.sourceProfile,newProfile:randomUUID(),pattern,details:next});
 }
 writeFileSync('/tmp/loca220-prepared-services.json',JSON.stringify(prepared),{mode:0o600});
 console.log(JSON.stringify({prepared:prepared.map(p=>({name:p.name,pattern:p.pattern,pointCount:p.details.serviceRoute?.waypoints?.length??0,stopCount:p.details.serviceRoute?.stops?.length??0})),deferred,waterwayRoadCalls:0,databaseWrites:0}));
}catch{console.error(JSON.stringify({stage,error:'Preparation failed; no database changes'}));process.exitCode=1;}

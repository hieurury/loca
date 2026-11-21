// ADMIN-only live waterway check. No owner login, new accounts, bookings or Directions.
import {readFileSync,writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
if(!process.argv.includes('--run')){console.log('Use --run for the bounded ADMIN waterway check; no changes made.');process.exit(0);}
let token,refreshToken,started=false;
async function api(path,method='GET',body){
 const r=await fetch('http://127.0.0.1:3000'+path,{method,headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('Local API HTTP '+r.status);return r.json();
}
try{
 const line=readFileSync(join(homedir(),'.local/share/loca-controlled-accounts/user-table-2026-11-19.txt'),'utf8').split(/\r?\n/).find(l=>l.split('|')[1]?.trim()==='Admin');
 if(!line)throw Error('Missing controlled Admin');const cells=line.split('|').map(v=>v.trim());
 const auth=await api('/auth/login','POST',{email:cells[2],password:cells[3]});token=auth.accessToken;refreshToken=auth.refreshToken;
 const before=await api('/admin/simulation');if(before.active)throw Error('Another simulation is active; check stopped');
 const boat=before.services.find(s=>s.name==='Du thuyền Ninh Kiều');
 if(!boat?.isMobile||boat.status!=='AVAILABLE'||!boat.isActive||boat.online)throw Error('Waterway state is not idle/available; check stopped without changing it');
 const published=await api('/services/'+boat.id);
 if(published.connectionDetails?.serviceRoute?.vehicle!=='boat')throw Error('Waterway configuration missing');
 await api('/admin/simulation/start','POST');started=true;
 await api(`/admin/simulation/services/${boat.id}/status`,'POST',{status:'AVAILABLE'});
 const motion=await api(`/admin/simulation/services/${boat.id}/motion`,'POST',{mode:'published',vehicle:'car',speedKmh:12});
 const first=motion.services.find(s=>s.id===boat.id);
 const expected=published.connectionDetails.serviceRoute.geometry.coordinates.map(([lng,lat])=>({lat,lng}));
 if(JSON.stringify(first.motion.route)!==JSON.stringify(expected))throw Error('Simulation path differs from supplied waterway');
 await new Promise(r=>setTimeout(r,2200));
 const paused=await api(`/admin/simulation/services/${boat.id}/motion/action`,'POST',{action:'pause'});
 const point=paused.services.find(s=>s.id===boat.id);
 if(point.motion.status!=='paused'||(point.lat===first.lat&&point.lng===first.lng))throw Error('Movement not observed');
 await new Promise(r=>setTimeout(r,1100));
 const still=(await api('/admin/simulation')).services.find(s=>s.id===boat.id);
 if(still.lat!==point.lat||still.lng!==point.lng)throw Error('Paused marker moved');
 await api('/admin/simulation/stop','POST');started=false;
 const after=await api('/admin/simulation'),restored=after.services.find(s=>s.id===boat.id);
 if(after.active||Object.keys(after.servicePoints).length||Object.keys(after.accountPoints).length||restored.online||restored.status!==boat.status||restored.isActive!==boat.isActive)throw Error('Cleanup verification failed');
 const result={task:220,passed:true,publishedWaterwayPoints:expected.length,pathMatched:true,movementObserved:true,pauseHeld:true,overridesAfterStop:0,serviceStateRestored:true,ownerLogins:0,accountsCreated:0,bookingsCreated:0};
 writeFileSync('/tmp/loca220-waterway-live-check.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}catch(e){console.error(JSON.stringify({passed:false,error:e.message}));process.exitCode=1;}
finally{
 if(started){try{await api('/admin/simulation/stop','POST');}catch{console.error('Simulation cleanup needs attention');process.exitCode=1;}}
 if(token&&refreshToken){try{await api('/auth/logout','POST',{refreshToken});}catch{console.error('Task Admin logout needs attention');process.exitCode=1;}}
}

#!/usr/bin/env node
// Explicit real control/API/PostgreSQL acceptance against isolated Task159 only.
import{readFileSync,writeFileSync}from'node:fs';import{resolve}from'node:path';import{homedir}from'node:os';import{createRequire}from'node:module';import{execFileSync}from'node:child_process';
if(!process.argv.includes('--run-isolated'))throw Error('Explicit isolated execution required');
const actorId=process.argv.find(a=>a.startsWith('--actor='))?.slice(8)||'actor-10';if(!/^actor-\d{2}$/.test(actorId))throw Error('Invalid actor');
const dir=resolve(homedir(),'.local/share/loca-test-workspaces/task159'),c=JSON.parse(readFileSync(resolve(dir,'runtime.json'))),seed=JSON.parse(readFileSync(resolve(dir,'accounts.json')));
if(c.scope!=='loca-task159-isolated'||c.container!=='loca-task159-postgres'||c.database!=='loca_task159'||seed.scope!==c.scope)throw Error('scope');
if(execFileSync('docker',['inspect','--format','{{index .Config.Labels "loca.acceptance"}}',c.container],{encoding:'utf8'}).trim()!=='task159')throw Error('label');
const require=createRequire(resolve('apps/api/package.json')),{Client}=require('pg');const db=new Client({host:'127.0.0.1',port:55459,user:c.user,password:c.password,database:c.database});const checks=[];let token,own=false;
function check(name,v){if(!v)throw Error('Failed: '+name);checks.push(name);}
async function state(){const r=await fetch('http://127.0.0.1:5190/api/state');if(!r.ok)throw Error('Control unavailable');const s=await r.json();token=s.csrfToken;return s;}
async function action(type,value){const r=await fetch('http://127.0.0.1:5190/api/actors/'+actorId+'/'+type,{method:'POST',headers:{'content-type':'application/json','origin':'http://127.0.0.1:5190','x-control-token':token},body:JSON.stringify(value),signal:AbortSignal.timeout(120000)});if(!r.ok)throw Error('Control rejected test request');return r.json();}
const actor=s=>s.actors.find(a=>a.id===actorId);
async function waitWrites(minimum){const end=Date.now()+30000;while(Date.now()<end){const a=actor(await state());if(a.status==='error')throw Error('Actor real control reported: '+a.error);if(a.updates>=minimum)return a;await new Promise(r=>setTimeout(r,500));}throw Error('Actor did not publish two positions');}
try{
 await db.connect();const first=await state(),bus=actor(first),record=seed.actors.find(a=>a.id===actorId);check('nine configured simulation actors',first.actors.length===9);check('bus retains all22 ordered waypoints',first.actors.find(a=>a.id==='actor-10').waypoints.length===22);check('no invented stops',bus.stops.length===0);check('actor not already controlled by another test',['idle','stopped','completed'].includes(bus.status));
 const before=(await db.query('SELECT status FROM service_presence WHERE service_id=$1',[record.serviceId])).rows[0].status;
 const bookingBefore=(await db.query("SELECT coalesce(md5(string_agg(data::text,',' ORDER BY id)),'empty') hash FROM booking.requests WHERE data->>'serviceId'=$1",[record.serviceId])).rows[0].hash;
 const initialUpdates=bus.updates;own=true;await action('action',{action:'start'});
 let a=await waitWrites(initialUpdates+2);check('real Directions produced route geometry',a.routeCoordinates.length>=a.waypoints.length);check('real position writes succeeded',a.updates>=initialUpdates+2);
 await action('speed',{speedKmh:40});check('speed changed to40',actor(await state()).speedKmh===40);
 await action('action',{action:'pause'});const paused=actor(await state());check('pause acknowledged',paused.status==='paused');
 await new Promise(r=>setTimeout(r,5200));const still=actor(await state());check('pause stops further position writes',still.updates===paused.updates);check('pause keeps last sent position',JSON.stringify(still.position)===JSON.stringify(paused.position));
 await action('action',{action:'resume'});await new Promise(r=>setTimeout(r,3200));a=actor(await state());check('resume publishes again',a.updates>paused.updates);
 await action('action',{action:'stop'});const stopped=actor(await state());check('stop acknowledged',stopped.status==='stopped');
 await new Promise(r=>setTimeout(r,3200));const final=actor(await state());check('stop prevents later writes',final.updates===stopped.updates);check('stop keeps last sent position',JSON.stringify(final.position)===JSON.stringify(stopped.position));
 const p=(await db.query('SELECT status,ST_Y(live_location::geometry) lat,ST_X(live_location::geometry) lng FROM service_presence WHERE service_id=$1',[record.serviceId])).rows[0];
 check('PostgreSQL holds actual last published point',Math.abs(p.lat-final.position.lat)<1e-9&&Math.abs(p.lng-final.position.lng)<1e-9);check('control did not change availability',p.status===before);
 const bookingAfter=(await db.query("SELECT coalesce(md5(string_agg(data::text,',' ORDER BY id)),'empty') hash FROM booking.requests WHERE data->>'serviceId'=$1",[record.serviceId])).rows[0].hash;check('control did not create or alter ride booking',bookingAfter===bookingBefore);
 await action('speed',{speedKmh:25});check('test speed restored while stopped',actor(await state()).speedKmh===25);
 writeFileSync('docs/reviews/test-workspace-159/live-control.json',JSON.stringify({at:new Date().toISOString(),scope:c.scope,actorId,checks,passed:checks.length,finalStatus:'stopped',otherActors:'not stopped or reset; may be controlled independently',limitations:['Software-generated positions on real Goong geometry, not physical GPS','No changes to current loca_db or module grants']},null,2)+'\n');console.log(JSON.stringify({passed:checks.length,finalStatus:'stopped'}));
}catch(e){console.error(e.message);process.exitCode=1;}finally{if(own){await state().then(()=>action('action',{action:'stop'})).catch(()=>{});}await db.end();}

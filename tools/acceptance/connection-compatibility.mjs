#!/usr/bin/env node
/** Explicit isolated compatibility acceptance. No .env, current DB, or secret output. */
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
const root=resolve(import.meta.dirname,'../..');
if(!process.argv.includes('--run-isolated')) throw Error('Explicit --run-isolated required');
const c=JSON.parse(readFileSync('/tmp/loca-task157-isolated.json','utf8'));
if(c.scope!=='loca-task157-isolated'||c.database!=='loca_task157'||c.container!=='loca-task157-postgres') throw Error('Unexpected isolation scope');
const label=execFileSync('docker',['inspect','--format','{{index .Config.Labels "loca.acceptance"}}',c.container],{encoding:'utf8'}).trim();
if(label!=='task157') throw Error('Unexpected container label');
const require=createRequire(resolve(root,'apps/api/package.json'));
const {Client}=require('pg');
const db=new Client({host:'127.0.0.1',port:55457,user:c.user,password:c.password,database:c.database});
const checks=[];const run=randomUUID(); const tokens={};
function check(name,value){if(!value)throw Error('Failed: '+name);checks.push(name);}
async function req(actor,path,method='GET',body){const r=await fetch('http://127.0.0.1:3157'+path,{method,headers:{'content-type':'application/json',...(actor?{authorization:'Bearer '+tokens[actor]}:{}),'idempotency-key':'qa158_'+randomUUID()},...(body===undefined?{}:{body:JSON.stringify(body)})});let data;try{data=await r.json()}catch{};return {status:r.status,data};}
async function ok(actor,path,method='GET',body){const r=await req(actor,path,method,body);if(r.status<200||r.status>=300)throw Error(`${method} ${path} failed HTTP ${r.status}`);return r.data;}
try{
 await db.connect();
 for(const actor of ['customer','merchant','courier','admin']){const a=c.accounts[actor]; const data=await ok(null,'/auth/login','POST',{email:a.email,password:a.password});tokens[actor]=data.accessToken;}
 check('normal authenticated logins',Object.values(tokens).every(Boolean));
 const fixtures={};
 for(const [slug,kind] of [['an-uong','food'],['di-chuyen','transport']]){
  let row=(await db.query('SELECT id FROM service_categories WHERE slug=$1',[slug])).rows[0];
  if(!row)row=(await db.query('INSERT INTO service_categories(slug,name,is_active) VALUES($1,$2,true) RETURNING id',[slug,'[QA158] '+slug])).rows[0];
  const type=(await db.query('INSERT INTO service_types(category_id,slug,name,is_active) VALUES($1,$2,$3,true) RETURNING id',[row.id,'qa158-'+kind+'-'+run,'[QA158] '+kind])).rows[0];fixtures[kind]=type.id;
 }
 const categories=await ok(null,'/services/categories');
 const list=Array.isArray(categories)?categories:categories.categories;
 check('catalog exposes food schema metadata',list.some(x=>x.slug==='an-uong'&&x.profileKind==='food'&&x.profileSchemaVersion===2));
 check('catalog exposes transport schema metadata',list.some(x=>x.slug==='di-chuyen'&&x.profileKind==='transport'&&x.profileSchemaVersion===2));
 const base={name:'[QA158] Compatibility '+run,address:'Địa điểm QA tổng hợp',latitude:10.03,longitude:105.77,phone:'0900000158'};
 const v1={schemaVersion:1,group:'food',highlights:'Bánh đặt qua liên hệ',priceFrom:15000,priceUnit:'cái'};
 const s=(await ok('merchant','/services','POST',{...base,serviceTypeId:fixtures.food,connectionDetails:v1})).service.id;
 const pending=await ok('merchant','/services/'+s);
 check('registration stores pending v1',pending.pendingProfile?.connectionDetails?.schemaVersion===1||pending.connectionDetails?.schemaVersion===1);
 check('pending registration not publicly disclosed',(await req('customer','/services/'+s)).status===404);
 await ok('admin','/services/'+s+'/approve','POST',{});
 const initial=await ok('customer','/services/'+s);
 check('approved v1 publicly readable',initial.connectionDetails.schemaVersion===1&&initial.connectionDetails.highlights===v1.highlights);
 check('new profile does not auto-enable preorder',!(await ok('merchant','/service-connections/services')).services.find(x=>x.id===s)?.enabledModules.includes('order_food'));
 const v2={schemaVersion:2,group:'food',menu:[{name:'Bánh Flan',price:15000}],notes:'Giá tham khảo; không tồn kho'};
 await ok('merchant','/services/'+s,'PATCH',{connectionDetails:v2});
 const owner=await ok('merchant','/services/'+s);
 check('owner sees pending v2',owner.pendingProfile?.connectionDetails?.schemaVersion===2);
 const before=await ok('customer','/services/'+s);
 check('public keeps approved v1 during review',before.connectionDetails.schemaVersion===1&&!before.pendingProfile);
 await ok('admin',`/services/${s}/profiles/${owner.pendingProfile.id}/approve`,'POST',{});
 const published=await ok('customer','/services/'+s);
 check('review publishes v2 menu',published.connectionDetails.schemaVersion===2&&published.connectionDetails.menu[0].price===15000);
 await ok('merchant','/services/'+s,'PATCH',{name:'[QA158] ordinary edit '+run});
 const ordinary=await ok('merchant','/services/'+s);
 check('ordinary edit inherits approved v2',ordinary.pendingProfile.connectionDetails.menu[0].name==='Bánh Flan');
 await ok('admin',`/services/${s}/profiles/${ordinary.pendingProfile.id}/reject`,'POST',{rejectionReason:'QA: preserve published snapshot'});
 check('rejection preserves approved v2',(await ok('customer','/services/'+s)).connectionDetails.menu[0].name==='Bánh Flan');
 check('other actor cannot edit service',(await req('customer','/services/'+s,'PATCH',{name:'forbidden'})).status===403);
 const empty=(await ok('merchant','/services','POST',{...base,name:'[QA158] Legacy empty '+run,serviceTypeId:fixtures.food})).service.id;
 await ok('admin','/services/'+empty+'/approve','POST',{});
 check('legacy empty profile stays empty',Object.keys((await ok('customer','/services/'+empty)).connectionDetails).length===0);
 const ride=(await ok('courier','/services','POST',{...base,name:'[QA158] Ride '+run,serviceTypeId:fixtures.transport,connectionDetails:{schemaVersion:2,group:'transport',vehicleType:'motorbike',seats:1}})).service.id;
 await ok('admin','/services/'+ride+'/approve','POST',{});
 let module=(await db.query("SELECT id FROM config_modules WHERE code='ride_hailing'")).rows[0];
 if(!module)module=(await db.query("INSERT INTO config_modules(code,name,is_active) VALUES('ride_hailing','[QA158] Di chuyển',true) RETURNING id")).rows[0];
 await db.query('INSERT INTO service_type_modules(service_type_id,config_module_id,is_enabled) VALUES($1,$2,true)',[fixtures.transport,module.id]);
 check('owner cannot self-grant ride capacity',(await req('courier',`/connections/services/${ride}/configuration`,'POST',{enabled:true,capacity:1})).status===403);
 await ok('admin',`/connections/services/${ride}/configuration`,'POST',{enabled:true,capacity:1,capacityCeiling:1});
 await ok('courier','/connections/commands','POST',{command:{type:'ready',serviceId:ride}});
 const request=await ok('customer','/connections/commands','POST',{command:{type:'create',serviceId:ride,serviceTypeId:fixtures.transport,pickup:{lat:10.03,lng:105.77},destination:{lat:10.04,lng:105.78}}});
 check('legacy direct ride creates pending request',request.status==='PENDING_ACCEPTANCE');
 await ok('courier','/connections/commands','POST',{command:{type:'accept',requestId:request.id}});
 const accepted=await ok('customer','/connections');
 check('legacy ride acceptance preserved',accepted.requests.some(x=>x.id===request.id&&x.status==='ACCEPTED'));
 check('capacity occupied independently',accepted.services.find(x=>x.id===ride).remaining===0);
 check('new workflow namespace excludes ride',(await req('customer','/service-connections/'+request.id)).status===404);
 await ok('courier','/connections/commands','POST',{command:{type:'confirm',requestId:request.id}});
 check('single confirmation does not complete ride',(await ok('customer','/connections')).requests.find(x=>x.id===request.id).status==='ACCEPTED');
 await ok('customer','/connections/commands','POST',{command:{type:'confirm',requestId:request.id}});
 const complete=await ok('customer','/connections');
 check('legacy ride completes after both confirm',complete.requests.find(x=>x.id===request.id).status==='COMPLETED');
 check('ride capacity retained until provider release',complete.services.find(x=>x.id===ride).remaining===0);
 await ok('courier','/connections/commands','POST',{command:{type:'ready',serviceId:ride}});
 check('ride capacity released explicitly',(await ok('customer','/connections')).services.find(x=>x.id===ride).remaining===1);
 check('new collection schema remains available',(await ok('customer','/service-connections/capabilities')).schemaReady===true);
 const receipt={scope:c.scope,run,at:new Date().toISOString(),checks,passed:checks.length,fixtures:{foodService:s,emptyService:empty,rideService:ride,rideRequest:request.id},limitations:['HTTP acceptance only; browser form/approval flow not exercised by this script','Synthetic fixtures and coordinates, no physical movement or real transaction','No mutations to existing development database']};
 writeFileSync(resolve(root,'docs/reviews/connection-followup-158/compatibility.json'),JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify({passed:checks.length,receipt:'docs/reviews/connection-followup-158/compatibility.json'}));
}catch(e){console.error(e.message);process.exitCode=1}finally{await db.end()}

#!/usr/bin/env node
/** Independent Task157 API/transaction checks. Only the named isolated fixture environment. */
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
if(!process.argv.includes('--run-isolated'))throw Error('Explicit --run-isolated required');
const config=JSON.parse(readFileSync('/tmp/loca-task157-isolated.json','utf8'));
if(config.container!=='loca-task157-postgres'||config.database!=='loca_task157'||config.user!=='loca_task157')throw Error('Unexpected isolated target');
const {accounts,ids}=config;
const safeId=id=>{if(!/^[0-9a-f-]{36}$/i.test(id))throw Error('Invalid fixture identifier');return id;};
const sql=query=>execFileSync('docker',['exec','-i',config.container,'psql','-X','-v','ON_ERROR_STOP=1','-At','-U',config.user,'-d',config.database],{input:query,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
const checks=[];
const check=(label,value)=>{assert.ok(value,label);checks.push(label);console.log('PASS '+label);};
async function api(who,path,body,key=randomUUID()){
 const res=await fetch('http://127.0.0.1:3157/service-connections'+path,{method:body===undefined?'GET':'POST',headers:{authorization:'Bearer '+accounts[who].token,'content-type':'application/json','idempotency-key':key},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(10000)});
 return {status:res.status,data:await res.json()};
}
const command=(who,body,key)=>api(who,'/commands',body,key);
const action=(s,type,fields={})=>({type,sessionId:s.id,expectedVersion:s.version,...fields});
const ok=(r,label)=>{assert.ok([200,201].includes(r.status),label+' status');return r.data;};
let priorEnabled;
try{
 let s=ok(await command('customer',{type:'createCollection',summary:'[QA157 independent] Rollback and grant checks',pickup:{lat:10.031,lng:105.771},dropoff:{lat:10.05,lng:105.79},terms:'Synthetic task; no actual goods or payment'}),'create');
 ok(await command('secondCourier',action(s,'offer',{serviceId:ids.secondCourierService,terms:'[QA157 independent] Agreed synthetic terms'})),'offer');
 s=ok(await api('customer','/'+s.id),'load').session;
 const eventBefore=Number(sql(`SELECT count(*) FROM connection_workflows.events WHERE session_id='${safeId(s.id)}';`));
 priorEnabled=sql(`SELECT is_enabled FROM public.service_module_configs WHERE service_id='${safeId(ids.secondCourierService)}' AND module_code='delivery';`);
 assert.ok(['t','f'].includes(priorEnabled),'Expected explicit opt-in fixture');
 sql(`UPDATE public.service_module_configs SET is_enabled=false WHERE service_id='${safeId(ids.secondCourierService)}' AND module_code='delivery';`);
 const select=action(s,'selectOffer',{offerId:s.offers.find(o=>o.status==='PENDING').id}),failedKey=randomUUID();
 const denied=await command('customer',select,failedKey);
 check('revoked service opt-in prevents offer selection',denied.status===403);
 const unchanged=ok(await api('customer','/'+s.id),'load after denied').session;
 check('failed selection preserves status/version/assignment',unchanged.status==='PENDING'&&unchanged.version===s.version&&unchanged.providerId===null);
 check('failed selection adds no event',Number(sql(`SELECT count(*) FROM connection_workflows.events WHERE session_id='${safeId(s.id)}';`))===eventBefore);
 check('failed selection adds no idempotency receipt',Number(sql(`SELECT count(*) FROM connection_workflows.commands WHERE actor_id='${safeId(accounts.customer.id)}' AND command_key='${failedKey}';`))===0);
 sql(`UPDATE public.service_module_configs SET is_enabled=${priorEnabled==='t'?'true':'false'} WHERE service_id='${safeId(ids.secondCourierService)}' AND module_code='delivery';`);
 priorEnabled=undefined;
 s=ok(await command('customer',select,failedKey),'retry after restore');
 check('failed command key can retry after eligibility is restored',s.status==='ACCEPTED'&&s.providerId===accounts.secondCourier.id);
 check('customer cannot publish provider location',(await api('customer','/'+s.id+'/position',{lat:10.04,lng:105.78})).status===403);
 ok(await api('secondCourier','/'+s.id+'/position',{lat:10.04,lng:105.78}),'publish');
 check('outsider cannot read private positions',(await api('merchant','/'+s.id+'/positions')).status===403);
 s=ok(await command('secondCourier',action(s,'pickedUp')),'picked up');
 s=ok(await command('customer',action(s,'cancel',{reason:'[QA157 independent] Cancel after collection needs discussion'})),'cancel');
 check('cancel after pickup does not erase outstanding issue',s.status==='NEEDS_RESOLUTION');
 check('needs-resolution revokes location',ok(await api('customer','/'+s.id+'/positions'),'positions after cancel').positions.length===0);
 const reportsBefore=Number(sql('SELECT count(*) FROM connection_workflows.reports;'));
 check('report cannot target a nonparticipant',(await api('customer','/reports',{sessionId:s.id,subjectId:accounts.merchant.id,statement:'[QA157 independent] Invalid unrelated subject'})).status===403);
 check('rejected report is rolled back',Number(sql('SELECT count(*) FROM connection_workflows.reports;'))===reportsBefore);
 const report=ok(await api('customer','/reports',{sessionId:s.id,subjectId:accounts.secondCourier.id,statement:'[QA157 independent] Valid synthetic report'}),'valid report');
 check('outsider cannot submit report explanation',(await api('merchant','/reports/'+report.id+'/actions',{type:'respond',expectedVersion:report.version,statement:'[QA157 independent] Unrelated actor'})).status===403);
 check('prototype command rejected as input error',(await command('customer',{type:'toString'})).status===400);
 check('actor spoofing field rejected',(await command('customer',{type:'createCollection',actorId:accounts.secondCourier.id,summary:'spoof',pickup:{lat:10,lng:105},dropoff:{lat:10.1,lng:105.1},terms:'No side effects'})).status===400);
 const receipt={scope:'Task157 independent isolated API invariants',passed:checks.length,checks,at:new Date().toISOString(),sessionId:s.id,currentDatabaseTouched:false};
 writeFileSync('/tmp/loca-task157-api-invariant-receipt.json',JSON.stringify(receipt,null,2));
 console.log(`PASS ${checks.length} independent real API/rollback checks. Receipt /tmp/loca-task157-api-invariant-receipt.json`);
}catch(e){console.error('FAIL '+(e instanceof assert.AssertionError?e.message:'Independent isolated API check failed; details withheld'));process.exitCode=1;}
finally{if(priorEnabled!==undefined)sql(`UPDATE public.service_module_configs SET is_enabled=${priorEnabled==='t'?'true':'false'} WHERE service_id='${safeId(ids.secondCourierService)}' AND module_code='delivery';`);}

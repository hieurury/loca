#!/usr/bin/env node
// Real HTTP + independently held PostgreSQL locks, isolated Task157 only.
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
if(!process.argv.includes('--run-isolated'))throw Error('Explicit isolated execution required');
const root=resolve(import.meta.dirname,'../..'),c=JSON.parse(readFileSync('/tmp/loca-task157-isolated.json','utf8'));
if(c.scope!=='loca-task157-isolated'||c.database!=='loca_task157'||c.container!=='loca-task157-postgres')throw Error('scope');
if(execFileSync('docker',['inspect','--format','{{index .Config.Labels "loca.acceptance"}}',c.container],{encoding:'utf8'}).trim()!=='task157')throw Error('label');
const require=createRequire(resolve(root,'apps/api/package.json')),{Client}=require('pg');
const config={host:'127.0.0.1',port:55457,user:c.user,password:c.password,database:c.database};
const db=new Client(config),lock=new Client(config);const checks=[],tokens={};const run=randomUUID();
function check(name,condition){if(!condition)throw Error('Failed: '+name);checks.push(name);}
async function request(actor,path,method='GET',body){const r=await fetch('http://127.0.0.1:3157'+path,{method,headers:{'content-type':'application/json',...(tokens[actor]?{authorization:'Bearer '+tokens[actor]}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});return{status:r.status,data:await r.json()};}
async function waitBlocked(fragment){console.log('Awaiting lock: '+fragment);const end=Date.now()+7000;while(Date.now()<end){const r=await db.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid() AND wait_event_type='Lock' AND query ILIKE $1",['%'+fragment+'%']);if(r.rows[0].n>0)return;await new Promise(r=>setTimeout(r,30));}throw Error('Expected database lock wait was not observed');}
async function fixture(){const cat=(await db.query("INSERT INTO service_categories(slug,name,is_active) VALUES($1,'[QA158] concurrency',true) RETURNING id",['qa158-race-'+randomUUID()])).rows[0].id;const type=(await db.query("INSERT INTO service_types(category_id,slug,name,is_active) VALUES($1,$2,'[QA158] race',true) RETURNING id",[cat,'qa158-race-'+randomUUID()])).rows[0].id;return{cat,type};}
const registration=type=>request('merchant','/services','POST',{name:'[QA158] race '+run,serviceTypeId:type,phone:'0900000158',address:'QA synthetic',latitude:10.03,longitude:105.77});
try{
 await db.connect();await lock.connect();
 for(const actor of ['merchant','admin']){const a=c.accounts[actor],r=await request(null,'/auth/login','POST',{email:a.email,password:a.password});check(actor+' login',r.status===200||r.status===201);tokens[actor]=r.data.accessToken;}
 // Registration queues first, so reclassification must see its committed reference.
 const a=await fixture();await lock.query('BEGIN');await lock.query('SELECT id FROM service_types WHERE id=$1 FOR UPDATE',[a.type]);
 const register=registration(a.type);await waitBlocked('FOR SHARE');
 const rename=request('admin','/admin/service-types/'+a.type,'PATCH',{slug:'qa158-new-'+randomUUID()});await waitBlocked('FOR UPDATE');
 await lock.query('COMMIT');const [rr,ar]=await Promise.all([register,rename]);check('registration-first succeeds',rr.status===201);check('queued reclassification rejects newly referenced type',ar.status===400);
 check('classification preserved',(await db.query('SELECT slug FROM service_types WHERE id=$1',[a.type])).rows[0].slug.startsWith('qa158-race-'));
 // Admin wins first; registration must re-read the new active category inside its transaction.
 const b=await fixture();await lock.query('BEGIN');await lock.query('SELECT id FROM service_types WHERE id=$1 FOR UPDATE',[b.type]);
 const deactivate=request('admin','/admin/service-types/'+b.type,'PATCH',{isActive:false});await waitBlocked('FOR UPDATE');
 const staleRegister=registration(b.type);await waitBlocked('FOR SHARE');await lock.query('COMMIT');
 const [dr,sr]=await Promise.all([deactivate,staleRegister]);check('admin-first deactivates type',dr.status===200);check('queued registration rejects inactive type',sr.status===400);
 check('no orphan service on rejected registration',(await db.query('SELECT count(*)::int n FROM services WHERE service_type_id=$1',[b.type])).rows[0].n===0);
 // Creating a type must keep the parent code stable until insert commits.
 const parent=(await db.query("INSERT INTO service_categories(slug,name,is_active) VALUES($1,'[QA158] parent',true) RETURNING id",['qa158-parent-'+randomUUID()])).rows[0].id;
 await lock.query('BEGIN');await lock.query('SELECT id FROM service_categories WHERE id=$1 FOR UPDATE',[parent]);
 const createType=request('admin','/admin/service-types','POST',{categoryId:parent,slug:'qa158-child-'+randomUUID(),name:'[QA158] child'});await waitBlocked('FOR SHARE');
 const changeParent=request('admin','/admin/categories/'+parent,'PATCH',{slug:'qa158-parent-new-'+randomUUID()});await waitBlocked('FOR UPDATE');await lock.query('COMMIT');
 const [ct,cp]=await Promise.all([createType,changeParent]);check('type creation succeeds first',ct.status===201);check('parent code change rejects concurrent child',cp.status===400);
 const receipt={scope:c.scope,run,at:new Date().toISOString(),checks,passed:checks.length,method:'HTTP requests with observed PostgreSQL lock waits; independent blocker transaction; no artificial API mocks'};
 writeFileSync(resolve(root,'docs/reviews/connection-followup-158/taxonomy-concurrency.json'),JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify({passed:checks.length}));
}catch(e){console.error(e.message);process.exitCode=1;}finally{await lock.query('ROLLBACK').catch(()=>{});await Promise.all([db.end(),lock.end()]);}

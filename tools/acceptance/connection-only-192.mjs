/** Narrow isolated PostgreSQL acceptance; no .env, main DB or migrations. */
import {createRequire} from 'node:module';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'../..'),require=createRequire(resolve(root,'apps/api/package.json'));
if(!process.argv.includes('--run-isolated'))throw new Error('Requires --run-isolated and the disposable Task192 database on port55492');
require('reflect-metadata');
const {Client}=require('pg'),{DataSource}=require('typeorm');
const base={host:'127.0.0.1',port:55492,user:'postgres'};
const database='loca192_'+randomUUID().replaceAll('-','');
const admin=new Client({...base,database:'loca192'});await admin.connect();assert.equal((await admin.query('SELECT current_database() AS name')).rows[0].name,'loca192');
let ds,passed=0;const check=(v)=>{assert(v);passed++};
try{
 await admin.query(`CREATE DATABASE "${database}"`);
 writeFileSync('/tmp/loca192-acceptance-receipt.json',JSON.stringify({scope:'task192-isolated-service-test',database,cleanup:false}));
 ds=new DataSource({type:'postgres',...base,username:base.user,database,entities:[],synchronize:false});await ds.initialize();
 await ds.query(`CREATE TABLE users(id uuid PRIMARY KEY,role text DEFAULT 'USER',status text DEFAULT 'ACTIVE',deleted_at timestamptz);
 CREATE TABLE service_categories(id uuid PRIMARY KEY,is_active boolean DEFAULT true);
 CREATE TABLE service_types(id uuid PRIMARY KEY,category_id uuid,is_active boolean DEFAULT true);
 CREATE TABLE service_profiles(id uuid PRIMARY KEY,service_id uuid,status text DEFAULT 'APPROVED');
 CREATE TABLE services(id uuid PRIMARY KEY,owner_id uuid,service_type_id uuid,published_profile_id uuid,is_active boolean DEFAULT true,deleted_at timestamptz,suspended_at timestamptz,suspended_until timestamptz);
 CREATE TABLE config_modules(id uuid PRIMARY KEY,code text,is_active boolean DEFAULT true);
 CREATE TABLE service_type_modules(service_type_id uuid,config_module_id uuid,is_enabled boolean DEFAULT true);
 CREATE TABLE service_module_configs(service_id uuid,module_code text,is_enabled boolean DEFAULT true);
 CREATE SCHEMA connection_workflows;
 CREATE TABLE connection_workflows.sessions(id uuid PRIMARY KEY,kind text,customer_id uuid,service_id uuid,provider_id uuid,status text,version int,data jsonb,created_at timestamptz,updated_at timestamptz);
 CREATE TABLE connection_workflows.events(session_id uuid,version int,actor_id uuid,type text,data jsonb,created_at timestamptz);
 CREATE TABLE connection_workflows.commands(actor_id uuid,command_key text,payload jsonb,result jsonb,PRIMARY KEY(actor_id,command_key));
 CREATE TABLE connection_workflows.positions(session_id uuid,actor_id uuid,latitude float,longitude float,updated_at timestamptz);
 CREATE TABLE connection_workflows.reports(id uuid,data jsonb);`);
 const ids=Array.from({length:10},()=>randomUUID());const [customer,customer2,owner,outsider,category,type,module,service,profile,service2]=ids;
 for(const id of [customer,customer2,owner,outsider])await ds.query('INSERT INTO users(id) VALUES($1)',[id]);
 await ds.query('INSERT INTO service_categories(id) VALUES($1)',[category]);await ds.query('INSERT INTO service_types(id,category_id) VALUES($1,$2)',[type,category]);
 await ds.query("INSERT INTO config_modules(id,code) VALUES($1,'delivery')",[module]);await ds.query('INSERT INTO service_type_modules(service_type_id,config_module_id) VALUES($1,$2)',[type,module]);
 for(const [sid,pid] of [[service,profile],[service2,randomUUID()]]){
  await ds.query('INSERT INTO services(id,owner_id,service_type_id,published_profile_id) VALUES($1,$2,$3,$4)',[sid,owner,type,pid]);await ds.query('INSERT INTO service_profiles(id,service_id) VALUES($1,$2)',[pid,sid]);await ds.query("INSERT INTO service_module_configs(service_id,module_code) VALUES($1,'delivery')",[sid]);
 }
 const {ConnectionsService}=await import(resolve(root,'apps/api/dist/connections/connections.service.js'));
 const svc=new ConnectionsService(ds,{acceptingIds:async()=>[service,service2]});
 const call=(actor,body,key=randomUUID())=>svc.command(actor,key,body);
 const create=(actor,sid)=>call(actor,{type:'createCollection',...(sid?{serviceId:sid}:{}),summary:'Trái cây kiểm thử',pickup:{lat:10,lng:105},dropoff:{lat:10.01,lng:105.01},pickupAddress:'Tiệm thử',dropoffAddress:'Khách thử',terms:'20.000đ, thời gian hai bên thỏa thuận'});
 const cmd=(s,type,extra={})=>({type,sessionId:s.id,expectedVersion:s.version,...extra});
 let direct=await create(customer,service),pub=await create(customer2);
 pub=await call(owner,cmd(pub,'offer',{serviceId:service2,terms:'25.000đ, khoảng 5 phút'}));
 const results=await Promise.allSettled([call(owner,cmd(direct,'accept')),call(customer2,cmd(pub,'selectOffer',{offerId:pub.offers[0].id}))]);
 check(results.filter(r=>r.status==='fulfilled').length===1);check(results.filter(r=>r.status==='rejected').length===1);
 let accepted=results.find(r=>r.status==='fulfilled').value;
 check(accepted.details.providerBusy===true);
 const attempt=await Promise.allSettled([create(customer,service2)]);check(attempt[0].status==='rejected');
 const version=accepted.version,key=randomUUID();
 const message=cmd(accepted,'message',{text:'Trao đổi riêng về địa chỉ'});
 accepted=await call(accepted.customerId,message,key);const replay=await call(accepted.customerId,message,key);check(replay.version===accepted.version);
 check((await ds.query("SELECT count(*)::int n FROM connection_workflows.events WHERE type='message'"))[0].n===1);
 check((await Promise.allSettled([call(outsider,cmd(accepted,'endConnection',{reason:'Không có quyền'}))]))[0].status==='rejected');
 check((await Promise.allSettled([call(owner,cmd(accepted,'cancel',{reason:'Không được hủy thỏa thuận'}))]))[0].status==='rejected');
 check((await Promise.allSettled([call(owner,cmd(accepted,'pickedUp'))]))[0].status==='rejected');
 accepted=await call(accepted.customerId,cmd(accepted,'endConnection',{reason:'Đã trao đổi trực tiếp'}));check(accepted.status==='COMPLETED');
 check(await svc.collectionBusy(ds.manager,owner));
 check(!(await svc.detail(accepted.customerId,accepted.id)).events.some(e=>e.type==='message'));
 await ds.query("UPDATE users SET role='ADMIN' WHERE id=$1",[outsider]);
 check((await svc.detail(outsider,accepted.id)).events.some(e=>e.type==='message'));
 check((await Promise.allSettled([call(owner,cmd(accepted,'message',{text:'After closure'}))]))[0].status==='rejected');

 check((await svc.positions(accepted.customerId,accepted.id)).positions.length===0);
 check((await Promise.allSettled([call(accepted.customerId,cmd(accepted,'setAvailable'))]))[0].status==='rejected');
 accepted=await call(owner,cmd(accepted,'setAvailable'));check(!await svc.collectionBusy(ds.manager,owner));
 const next=await create(customer,service);check(next.status==='PENDING');
 const receipt={scope:'task192-isolated-service-test',database,checks:passed,realPostgres:true,concurrency:'direct acceptance vs public selection across two profiles of same owner',cleanup:false};
 await ds.destroy();ds=null;await admin.query(`DROP DATABASE "${database}"`);receipt.cleanup=true;writeFileSync('/tmp/loca192-acceptance-receipt.json',JSON.stringify(receipt,null,2));console.log(`PASS ${passed} isolated PostgreSQL checks; temporary database removed`);
}catch(e){console.error('FAIL isolated connection test:',e.constructor.name,e.code||'',String(e.message).replace(/password[^ ]*/gi,'[redacted]').slice(0,180));process.exitCode=1;}
finally{if(ds?.isInitialized)await ds.destroy();await admin.query(`DROP DATABASE IF EXISTS "${database}"`).catch(()=>{});await admin.end();}

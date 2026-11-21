/** Integration with PostgreSQL through the container's existing identity.
 * One enclosing ROLLBACK; no account creation or durable test data.
 * Run from repo root after API build: node tools/acceptance/technical-assistance-215.mjs
 */
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {BookingStore} from '../../apps/api/dist/service-requests/persistence/booking-store.js';
import {BookingService} from '../../apps/api/dist/service-requests/booking.service.js';
const processSql=spawn('docker',['exec','-i','loca-postgres','sh','-c','exec psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -X -Atq -v ON_ERROR_STOP=1 -P pager=off'],{stdio:['pipe','pipe','pipe']});
const lines=createInterface({input:processSql.stdout});
let pending,closed=false,errorOutput='';
processSql.stderr.on('data',chunk=>{errorOutput+=chunk.toString();});
processSql.on('exit',code=>{closed=true;pending?.reject(Error(`SQL process exited (${code}); sensitive SQL details withheld`));pending=null;});
lines.on('line',line=>{
 if(!pending)return;
 if(line===pending.end){const current=pending;pending=null;current.resolve(current.lines.join('\n'));}
 else pending.lines.push(line);
});
async function raw(sql){
 if(closed)throw Error('SQL process is closed');
 assert.ok(!pending);
 const end='DONE_'+randomUUID().replaceAll('-','');
 return new Promise((resolve,reject)=>{pending={end,resolve,reject,lines:[]};processSql.stdin.write(sql+';\n\\echo '+end+'\n');});
}
function literal(v){
 if(v===null||v===undefined)return 'NULL';
 if(typeof v==='number'){assert.ok(Number.isFinite(v));return String(v);}
 if(typeof v==='boolean')return v?'true':'false';
 if(Array.isArray(v))v='{'+v.map(x=>'"'+String(x).replaceAll('\\','\\\\').replaceAll('"','\\"')+'"').join(',')+'}';
 return "'"+String(v).replaceAll("'","''")+"'";
}
const manager={query:async(sql,args=[])=>{
 const bound=sql.replace(/\$(\d+)\b/g,(_,i)=>literal(args[Number(i)-1]));
 const statement=bound.replace(/;\s*$/,'');
 if(/^\s*(SELECT|WITH)\b/i.test(statement)||/\bRETURNING\b/i.test(statement))
   return JSON.parse(await raw(`WITH result_rows AS (${statement}) SELECT COALESCE(json_agg(result_rows),'[]'::json) FROM result_rows`));
 await raw(statement);return [];
}};
let checks=0;
try{
 await raw('BEGIN');await raw("SET LOCAL lock_timeout='5s'");
 const counts=async()=>manager.query("SELECT (SELECT count(*) FROM users) AS users,(SELECT count(*) FROM services) AS services,(SELECT count(*) FROM booking.requests) AS requests,(SELECT count(*) FROM booking.commands) AS commands");
 const before=await counts();
 const [service]=await manager.query(`SELECT s.id,s.owner_id,s.published_profile_id FROM services s JOIN users u ON u.id=s.owner_id AND u.status='ACTIVE' AND u.deleted_at IS NULL WHERE s.deleted_at IS NULL AND s.published_profile_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM booking.requests r WHERE r.data->>'serviceId'=s.id::text AND r.data->>'status' IN ('PENDING_ACCEPTANCE','ACCEPTED')) ORDER BY s.id LIMIT 1 FOR UPDATE OF s`);
 assert.ok(service,'Need an existing reviewed service without an active connection');
 const [customer]=await manager.query("SELECT id FROM users WHERE role='USER' AND status='ACTIVE' AND deleted_at IS NULL AND id<>$1 ORDER BY id LIMIT 1",[service.owner_id]);assert.ok(customer);
 const [type]=await manager.query("SELECT t.id,t.category_id FROM service_types t JOIN service_categories c ON c.id=t.category_id WHERE c.slug='sua-chua-cuu-ho' AND t.slug='va-lop-luu-dong'");assert.ok(type);
 await manager.query("UPDATE services SET base_location=ST_SetSRID(ST_MakePoint(105.77,10.03),4326)::geography,service_type_id=$2,is_active=true,approval_status='APPROVED',suspended_at=NULL,suspended_until=NULL WHERE id=$1",[service.id,type.id]);
 await manager.query("UPDATE service_profiles SET connection_details=jsonb_set(COALESCE(connection_details,'{}'),'{rideCapacity}','1'),status='APPROVED' WHERE id=$1",[service.published_profile_id]);
 await manager.query("UPDATE service_presence SET status='AVAILABLE',location_sharing_enabled=false WHERE service_id=$1",[service.id]);
 await manager.query("INSERT INTO service_module_configs(service_id,module_code,is_enabled,config_data) VALUES($1,'technical_assistance',false,'{\"occupied\":[]}') ON CONFLICT(service_id,module_code) DO UPDATE SET is_enabled=false,config_data='{\"occupied\":[]}'",[service.id]);
 const factory=()=>new BookingService(new BookingStore({transaction:fn=>fn(manager)}, {visibleIds:async()=>[service.id]}));
 await factory().configure(service.owner_id,service.id,{capacity:1,enabled:true});checks++;
 const location=await manager.query('SELECT ST_Y(base_location::geometry) AS lat,ST_X(base_location::geometry) AS lng FROM services WHERE id=$1',[service.id]);
 const pickup=location[0];assert.ok(pickup.lat!=null);
 const command=(actor,cmd,key='task215_'+randomUUID())=>factory().command(actor,key,cmd);
 const r=await command(customer.id,{type:'create',serviceId:service.id,serviceTypeId:type.id,pickup,requirement:'Kiểm thử rollback: vá lốp tại chỗ'});assert.equal(r.requestKind,'ASSISTANCE');checks++;
 await command(service.owner_id,{type:'accept',requestId:r.id});
 await command(customer.id,{type:'confirm',requestId:r.id});await command(service.owner_id,{type:'confirm',requestId:r.id});
 const [held]=await manager.query("SELECT config_data FROM service_module_configs WHERE service_id=$1 AND module_code='technical_assistance'",[service.id]);assert.deepEqual(held.config_data.occupied,[r.id]);checks++;
 const customerView=await factory().snapshot(customer.id);const projection=customerView.services.find(s=>s.id===service.id);assert.equal(projection.remaining,0);assert.equal(projection.available,false);checks++;
 await command(service.owner_id,{type:'ready',serviceId:service.id});
 const afterReady=await factory().snapshot(customer.id);assert.equal(afterReady.services.find(s=>s.id===service.id).remaining,1);checks++;
 const publicRequest=await command(customer.id,{type:'create',categoryId:type.category_id,pickup,requirement:'Kiểm thử rollback: hỗ trợ phương tiện',durationSeconds:300});
 const offer=await command(service.owner_id,{type:'offer',requestId:publicRequest.id,serviceId:service.id,radarKm:50});
 await command(customer.id,{type:'select',offerId:offer.id});checks++;
 await command(service.owner_id,{type:'progress',requestId:publicRequest.id,progress:'ARRIVED',expectedStatus:'ACCEPTED'});
 await command(customer.id,{type:'confirm',requestId:publicRequest.id});await command(service.owner_id,{type:'confirm',requestId:publicRequest.id});
 const final=await factory().snapshot(customer.id);assert.equal(final.requests.find(r=>r.id===publicRequest.id).status,'COMPLETED');assert.equal(final.services.find(s=>s.id===service.id).remaining,1);checks++;
 await raw('ROLLBACK');assert.deepEqual(await counts(),before);checks++;
 console.log(JSON.stringify({checks,rollback:true,createdAccounts:0,durableTestRecords:0,users:before[0].users,services:before[0].services}));
}catch(error){
 try{if(!closed)await raw('ROLLBACK');}catch{}
 console.error(error.message); const message=errorOutput.match(/ERROR:[^\n]*/)?.[0]; if(message)console.error(message.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi,'[id]').replace(/[^\s]+@[^\s]+/g,'[redacted]'));process.exitCode=1;
}finally{processSql.stdin.end();lines.close();}

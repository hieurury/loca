import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
const config=JSON.parse(readFileSync('/tmp/loca-task121-acceptance.json','utf8'));
const base='http://127.0.0.1:3100';
async function call(path,method='GET',body,token,key){
 const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`} : {}),...(key?{'Idempotency-Key':key}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const data=await r.json();return {status:r.status,data};
}
const sql=q=>execFileSync('docker',['exec','-i','loca-e2e-postgres-task121','psql','-v','ON_ERROR_STOP=1','-U','loca_e2e','-d','loca_e2e_test','-At'],{input:q,stdio:['pipe','pipe','pipe']}).toString();
const users={};
for(const name of ['customer','provider','other','admin']){
 const email=`e2e121-${name}@example.test`;
 await call('/auth/register','POST',{email,password:config.accountPassword,fullName:`LOCA E2E ${name}`});
 const login=await call('/auth/login','POST',{email,password:config.accountPassword});
 if(login.status!==200){console.error('Login failed',name,login.status);process.exit(1)}
 users[name]={id:login.data.user.id,token:login.data.accessToken};
}
const ids={category:'12100000-0000-4000-8000-000000000001',type:'12100000-0000-4000-8000-000000000002',module:'12100000-0000-4000-8000-000000000003',service:'12100000-0000-4000-8000-000000000004'};
sql(`INSERT INTO service_categories(id,slug,name) VALUES('${ids.category}','e2e121-transport','E2E Transport') ON CONFLICT DO NOTHING;
INSERT INTO service_types(id,category_id,slug,name) VALUES('${ids.type}','${ids.category}','e2e121-ride','E2E Ride') ON CONFLICT DO NOTHING;
INSERT INTO config_modules(id,code,name) VALUES('${ids.module}','ride_hailing','Ride Hailing') ON CONFLICT DO NOTHING;
INSERT INTO service_type_modules(service_type_id,config_module_id,is_enabled) VALUES('${ids.type}','${ids.module}',true) ON CONFLICT DO NOTHING;
INSERT INTO services(id,owner_id,service_type_id,name,approval_status,is_active) VALUES('${ids.service}','${users.provider.id}','${ids.type}','LOCA E2E Car','APPROVED',true) ON CONFLICT DO NOTHING;
INSERT INTO service_presence(service_id,status,location_sharing_enabled) VALUES('${ids.service}','AVAILABLE',true) ON CONFLICT DO NOTHING;
INSERT INTO service_module_configs(service_id,module_code,is_enabled) VALUES('${ids.service}','ride_hailing',true) ON CONFLICT DO NOTHING;
INSERT INTO booking.capacity(service_id,module_code,capacity_limit) VALUES('${ids.service}','ride_hailing',1) ON CONFLICT DO NOTHING;
UPDATE users SET role='ADMIN' WHERE id='${users.admin.id}';`);
let checks=0;function expect(ok,label){if(!ok)throw new Error(label);checks++;console.log('PASS',label)}
const command=(who,c,key=randomUUID())=>call('/connections/commands','POST',{command:c},users[who].token,key);
const snap=who=>call('/connections','GET',null,users[who].token);
expect((await call('/connections')).status===401,'Guest cannot access booking');
await command('provider',{type:'ready',serviceId:ids.service});
const create={type:'create',serviceTypeId:ids.type,serviceId:ids.service,pickup:{lat:10.03,lng:105.77}};
let r=await command('customer',create);expect(r.status===201,'Direct request created');let id=r.data.id;
expect((await command('other',{type:'accept',requestId:id})).status===403,'Third account cannot accept');
const responses=await Promise.all([command('provider',{type:'accept',requestId:id}),command('provider',{type:'accept',requestId:id})]);
expect(responses.filter(x=>x.status===201).length===1,'Concurrent direct accept has one winner');
expect((await command('provider',{type:'position',requestId:id,point:{lat:10.031,lng:105.771}})).status===201,'Provider simulation authenticated');
expect((await call(`/connections/${id}/positions`,'GET',null,users.other.token)).status===403,'Third account cannot read private GPS');
expect((await command('customer',{type:'confirm',requestId:id})).status===201,'Customer meeting confirmation');
expect((await snap('customer')).data.requests.find(x=>x.id===id).status==='ACCEPTED','Single confirmation does not complete');
await command('provider',{type:'confirm',requestId:id});
expect((await snap('customer')).data.requests.find(x=>x.id===id).status==='COMPLETED','Two confirmations complete connection');
expect((await call(`/connections/${id}/positions`,'GET',null,users.customer.token)).status===403,'GPS read revoked after completion');
expect((await command('provider',{type:'position',requestId:id,point:{lat:10,lng:105}})).status===409,'GPS write revoked after completion');
expect((await command('customer',create)).status===409,'Completed meeting retains occupied capacity');
await command('provider',{type:'ready',serviceId:ids.service});
const pub=await command('customer',{type:'create',serviceTypeId:ids.type,pickup:{lat:10.03,lng:105.77}});expect(pub.status===201,'Public request uses same request model');
const off=await command('provider',{type:'offer',requestId:pub.data.id,serviceId:ids.service});expect(off.status===201,'Provider offers without matching');
expect(!(await snap('customer')).data.bookings.some(x=>x.requestId===pub.data.id),'Offer alone never creates booking');
const key=randomUUID();const select=await command('customer',{type:'select',offerId:off.data.id},key);expect(select.status===201,'Explicit customer selection creates booking');
expect((await command('customer',{type:'select',offerId:off.data.id},key)).data.requestId===pub.data.id,'Reconnect retry returns same booking');
expect((await command('customer',{type:'select',offerId:off.data.id})).status===409,'Second selection cannot create duplicate');
await command('customer',{type:'cancel',requestId:pub.data.id,reason:'E2E network incident',expectedStatus:'ACCEPTED'});
expect((await call(`/connections/${pub.data.id}/positions`,'GET',null,users.provider.token)).status===403,'GPS revoked after cancellation');
await command('provider',{type:'ready',serviceId:ids.service});
writeFileSync('/tmp/loca-task121-test-users.json',JSON.stringify({users,ids}),{mode:0o600});
console.log(`Acceptance API checks passed: ${checks}. Credentials/tokens withheld.`);

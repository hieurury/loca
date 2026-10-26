import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const {users,ids}=JSON.parse(readFileSync('/tmp/loca-task121-test-users.json','utf8'));
const base='http://127.0.0.1:3100';
async function call(who,path,command){const r=await fetch(base+path,{method:command?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:`Bearer ${users[who].token}`,'Idempotency-Key':randomUUID()},...(command?{body:JSON.stringify(command)}:{})});return {status:r.status,data:await r.json()};}
const cmd=(who,command)=>call(who,'/connections/commands',{command});
const sql=q=>execFileSync('docker',['exec','-i','loca-e2e-postgres-task121','psql','-v','ON_ERROR_STOP=1','-U','loca_e2e','-d','loca_e2e_test','-At'],{input:q,stdio:['pipe','pipe','pipe']}).toString().trim();
let count=0;function check(ok,label){if(!ok)throw new Error(label);count++;console.log('PASS',label)}
const create={type:'create',serviceId:ids.service,serviceTypeId:ids.type,pickup:{lat:10.03,lng:105.77}};
let last;
for(let i=0;i<3;i++){
 await cmd('provider',{type:'ready',serviceId:ids.service});
 const r=await cmd('customer',create);check(r.status===201,'Fixture request created');
 await cmd('provider',{type:'accept',requestId:r.data.id});
 await cmd('customer',{type:'cancel',requestId:r.data.id,reason:'E2E reviewed cancellation',expectedStatus:'ACCEPTED'});
 const input={requestId:r.data.id,responsibleId:users.customer.id,qualified:true,applyRestriction:i===2,reason:'E2E admin verified evidence'};
 if(i===0)check((await call('other','/connections/admin/assess',input)).status===403,'Non-admin cannot qualify violation');
 last=await call('admin','/connections/admin/assess',input);check(last.status===201,'Admin assessment recorded');
}
check(!!last.data.restrictionId,'Third confirmed violation requires explicit admin action');
check((await cmd('customer',create)).status===403,'Restriction scoped to new booking actions');
check((await call('customer','/connections')).status===200,'Restricted user can still read own requests');
check(sql(`SELECT status FROM users WHERE id='${users.customer.id}'`)==='ACTIVE','Restriction does not globally lock USER');
check(sql(`SELECT extract(epoch FROM expires_at-starts_at)::int FROM booking.restrictions WHERE id='${last.data.restrictionId}'`)==='900','Restriction exactly 15 minutes');
await call('admin',`/connections/admin/restrictions/${last.data.restrictionId}/revoke`,{reason:'E2E manual review release'});
await cmd('provider',{type:'ready',serviceId:ids.service});
const after=await cmd('customer',create);check(after.status===201,'Admin early revocation restores booking action');
await cmd('customer',{type:'cancel',requestId:after.data.id,reason:'E2E no match',expectedStatus:'PENDING_ACCEPTANCE'});
console.log('Penalty API checks passed:',count);

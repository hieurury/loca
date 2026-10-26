import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const {users,ids}=JSON.parse(readFileSync('/tmp/loca-task121-test-users.json','utf8'));
let checks=0;
function expect(v,label){if(!v)throw new Error(label);checks++;console.log('PASS',label)}
async function call(who,path,body){const response=await fetch('http://127.0.0.1:3100/connections'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+users[who].token,'Content-Type':'application/json','Idempotency-Key':randomUUID()},...(body?{body:JSON.stringify(body)}:{})});return {status:response.status,data:await response.json()}}
const command=(who,command)=>call(who,'/commands',{command});
expect((await call('customer',`/services/${ids.service}/configuration`,{capacity:2,enabled:true,capacityCeiling:3})).status===403,'Customer cannot configure another service');
expect((await call('admin',`/services/${ids.service}/configuration`,{capacity:2,enabled:true,capacityCeiling:3})).status===201,'Admin can configure module capacity');
expect((await call('provider',`/services/${ids.service}/configuration`,{capacity:3,enabled:true})).status===201,'Owner may set capacity within ADMIN grant');
expect((await call('provider',`/services/${ids.service}/configuration`,{capacity:4,enabled:true})).status===403,'Owner cannot exceed ADMIN grant');
expect((await call('provider',`/services/${ids.service}/configuration`,{capacity:3,enabled:true,capacityCeiling:4})).status===403,'Owner cannot raise own grant');
await call('provider',`/services/${ids.service}/configuration`,{capacity:2,enabled:true});
expect((await call('provider','/configuration')).data.services.some(s=>s.id===ids.service&&s.capacity===2),'Owner configuration reflects durable capacity');
expect((await call('customer','/configuration')).data.cancellations.length===0,'Non-admin cannot read cancellation review queue');
await command('provider',{type:'ready',serviceId:ids.service});
const c=await command('customer',{type:'create',serviceId:ids.service,serviceTypeId:ids.type,pickup:{lat:10,lng:105}});
expect(c.status===201,'Configured service accepts real workflow');
const id=c.data.id;await command('provider',{type:'accept',requestId:id});
const second=await command('other',{type:'create',serviceId:ids.service,serviceTypeId:ids.type,pickup:{lat:10,lng:105}});
expect(second.status===201&&(await command('provider',{type:'accept',requestId:second.data.id})).status===201,'Capacity two supports two active bookings');
expect((await call('provider',`/services/${ids.service}/configuration`,{capacity:1,enabled:true})).status===400,'Owner cannot reduce capacity below occupied bookings');
expect((await call('admin',`/services/${ids.service}/configuration`,{capacity:1,enabled:true,capacityCeiling:1})).status===400,'Admin cannot reduce ceiling below occupied bookings');
expect((await call('provider','/configuration')).data.services.find(s=>s.id===ids.service).capacityCeiling===3,'Rejected configuration rolls back ADMIN grant');
expect((await command('customer',{type:'position',requestId:id,source:'gps',point:{lat:10.01,lng:105.01}})).status===201,'Authenticated participant can submit GPS source');
expect((await command('other',{type:'position',requestId:id,source:'gps',point:{lat:10,lng:105}})).status===403,'GPS source does not bypass membership');
expect((await command('customer',{type:'position',requestId:id,source:'invalid',point:{lat:10,lng:105}})).status===400,'Unknown position source rejected');
expect((await command('customer',{type:'stopPosition',requestId:id})).status===201,'Participant can revoke own location sharing before session ends');
expect(!((await call('customer',`/${id}/positions`)).data[users.customer.id]),'Stopped location removed from authorized projection');
await command('customer',{type:'cancel',requestId:id,expectedStatus:'ACCEPTED',reason:'Acceptance configuration test'});
expect((await command('customer',{type:'position',requestId:id,source:'gps',point:{lat:10,lng:105}})).status===409,'GPS source revoked when cancelled');
await command('other',{type:'cancel',requestId:second.data.id,expectedStatus:'ACCEPTED',reason:'Acceptance capacity cleanup'});
expect((await call('admin','/configuration')).data.cancellations.some(c=>c.requestId===id),'Admin sees cancellation queue');
expect((await call('admin',`/services/${ids.service}/configuration`,{capacity:1,enabled:true,capacityCeiling:1})).status===201,'Admin restores test capacity');

const policy=(await call('admin','/configuration')).data.policy;
expect((await call('customer','/admin/policy',{policy})).status===403,'Customer cannot change booking policy');
expect((await call('admin','/admin/policy',{policy:{...policy,directSeconds:0}})).status===400,'Invalid timeout policy rejected');
expect((await call('admin','/admin/policy',{policy})).status===201,'Admin can save validated policy without changing approved values');
expect((await call('provider','/services/not-a-uuid/configuration',{capacity:1,enabled:true,capacityCeiling:1})).status===400,'Invalid service identifier rejected before persistence');

console.log(`Configuration/GPS checks passed: ${checks}. Tokens withheld.`);

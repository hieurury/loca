// Development smoke for explicitly created Task121 accounts/service, without privilege bypass.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {randomUUID} from 'node:crypto';
const folder=join(homedir(),'.local/share/loca-acceptance-accounts/20261020T150044301Z');
const accounts=JSON.parse(readFileSync(join(folder,'accounts.json'),'utf8')).accounts;
const receipt=JSON.parse(readFileSync(join(folder,'service-task121.json'),'utf8'));
const service=receipt.response,base='http://127.0.0.1:3000',sessions={};
let count=0,createdRequest;
function check(value,label){if(!value)throw new Error(label);count++;console.log('PASS '+label)}
async function call(path,body,token){const r=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),'Idempotency-Key':randomUUID()},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});return{status:r.status,data:await r.json()}}
const cmd=(who,command)=>call('/connections/commands',{command},sessions[who].accessToken);
try{
 for(const a of accounts){const r=await call('/auth/login',{email:a.email,password:a.password});check(r.status===200&&r.data.user.role==='USER',a.kind+' login uses normal USER authentication');sessions[a.kind]=r.data}
 const own=await call('/services/my?limit=100',undefined,sessions.provider.accessToken);const entries=own.data.items??own.data.data??own.data;
 check(own.status===200&&Array.isArray(entries)&&entries.some(s=>s.id===service.id&&s.approvalStatus==='PENDING'),'New service/profile registration is durable and pending');
 const config=await call('/connections/configuration',undefined,sessions.provider.accessToken);
 check(config.status===200&&!config.data.admin&&config.data.services.some(s=>s.id===service.id&&s.approvalStatus==='PENDING'&&!s.capacityCeiling),'Owner sees pending service and has no capacity grant');
 check((await call(`/api/v1/admin/services/${service.id}/approve`,{},sessions.provider.accessToken)).status===403,'Provider cannot approve own service');
 check((await call(`/connections/services/${service.id}/configuration`,{capacity:1,enabled:true},sessions.provider.accessToken)).status===403,'Provider cannot self-grant capacity');
 const created=await cmd('customer',{type:'create',serviceTypeId:receipt.request.serviceTypeId,pickup:{lat:10.0305,lng:105.77}});
 check(created.status===201&&created.data.status==='PENDING_OFFERS','Customer creates Public Request using real development DB');createdRequest=created.data.id;
 const offer=await cmd('provider',{type:'offer',requestId:createdRequest,serviceId:service.id});
 check([403,404,409].includes(offer.status),'Service without approval/capacity cannot offer');
 check((await cmd('customer',{type:'cancel',requestId:createdRequest,expectedStatus:'PENDING_OFFERS',reason:'Task121 development smoke before matching'})).status===201,'Customer cancels own unmatched request');createdRequest=null;
 console.log('Development account smoke checks passed: '+count+'. No ADMIN elevation or approval bypass.');
}catch{console.error('Development smoke failed; details withheld. Inspect Task121-owned records before retry.');process.exitCode=1}
finally{
 if(createdRequest&&sessions.customer)await cmd('customer',{type:'cancel',requestId:createdRequest,expectedStatus:'PENDING_OFFERS',reason:'Task121 interrupted smoke before matching'}).catch(()=>{});
 for(const s of Object.values(sessions))await call('/auth/logout',{refreshToken:s.refreshToken}).catch(()=>{});
}

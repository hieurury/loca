import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const base='http://localhost:3000';
const root=JSON.parse(await fs.readFile('/home/hieurury/.local/share/loca-acceptance-accounts/task165/accounts.json','utf8'));
const expiryMode=process.argv.includes('--expiry');
const account=root.accounts.find(a=>a.label===(expiryMode?'Xích lô anh Tài':'Tiệm trái cây tươi 68'));
if(!account)throw Error('Missing approved acceptance account');
async function api(path,method='GET',body,token){const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json','Accept':'application/geo+json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});if(!r.ok)throw Error(`${method} ${path.split('?')[0]} returned ${r.status}`);return r.json()}
async function mapIds(){const body=await api('/services/nearby?lat=10.030595&lng=105.768795&radius=50&limit=100');assert.equal(body.type,'FeatureCollection');return body.features.map(f=>String(f.id));}
const unauth=await fetch(base+'/services/presence/heartbeat',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});assert.equal(unauth.status,401);
const before=await mapIds();
let auth=await api('/auth/login','POST',{email:account.email,password:account.password});
const initial=await api('/auth/me','GET',undefined,auth.accessToken);
assert(initial.services.some(s=>s.id===account.serviceId&&s.approvalStatus==='APPROVED'));
await api('/services/'+account.serviceId+'/operating-status','PATCH',{isActive:true},auth.accessToken);
const heartbeat=await api('/services/presence/heartbeat','POST',{},auth.accessToken);
assert(heartbeat.serviceIds.includes(account.serviceId));
const online=await mapIds();assert(online.includes(account.serviceId));
const discovery=await api('/connections','GET',undefined,auth.accessToken);
assert(discovery.services.find(s=>s.id===account.serviceId).publicRequestAvailable);
console.log(JSON.stringify({phase:'online',visible:online.length,ids:online}));
await fs.writeFile('/tmp/loca178-online-ready.json',JSON.stringify({serviceId:account.serviceId,onlineCount:online.length}));
if(expiryMode){
 await new Promise(r=>setTimeout(r,95_000));
 const expired=await mapIds();assert(!expired.includes(account.serviceId));
 const profile=await api('/auth/me','GET',undefined,auth.accessToken);const service=profile.services.find(s=>s.id===account.serviceId);
 assert.equal(service.approvalStatus,'APPROVED');assert.equal(service.isActive,true);assert.equal(service.online,false);
 await api('/auth/logout','POST',{refreshToken:auth.refreshToken});
 const receipt={serviceId:account.serviceId,expiredAfterSeconds:95,hiddenWithoutHeartbeat:true,permissionUnchanged:true,intentPreservedUntilLogout:true,checkedAt:new Date().toISOString()};
 await fs.writeFile('docs/reviews/online-presence-178/expiry-receipt.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));process.exit(0);
}
// Leave enough time to inspect the customer map; no browser or credentials are controlled here.
await new Promise(r=>setTimeout(r,25_000));
await api('/auth/logout','POST',{refreshToken:auth.refreshToken});
const afterLogout=await mapIds();assert(!afterLogout.includes(account.serviceId));
const stale=await api('/services/presence/heartbeat','POST',{},auth.accessToken);assert(!stale.serviceIds.includes(account.serviceId));
const finalProfile=await api('/auth/me','GET',undefined,auth.accessToken);
assert.equal(finalProfile.services.find(s=>s.id===account.serviceId).approvalStatus,'APPROVED');
auth=await api('/auth/login','POST',{email:account.email,password:account.password});
const relog=await api('/services/presence/heartbeat','POST',{},auth.accessToken);assert(!relog.serviceIds.includes(account.serviceId));
await api('/auth/logout','POST',{refreshToken:auth.refreshToken});
const receipt={serviceId:account.serviceId,beforeCount:before.length,onlineCount:online.length,afterLogoutCount:afterLogout.length,unauthenticatedHeartbeatRejected:true,logoutImmediate:true,oldHeartbeatCannotReactivate:true,loginDoesNotEnableIntent:true,approvalUnchanged:true,checkedAt:new Date().toISOString()};
await fs.writeFile('docs/reviews/online-presence-178/receipt.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));

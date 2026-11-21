// Requires the explicitly provisioned local accounts and a running simulator.
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
console.error('Live-check độc lập đã ngừng. Dùng Admin /simulation và tài khoản hiện có.');process.exit(1);
const base='http://localhost:3000';
const file=process.env.LOCA_SIMULATOR_ACCOUNT_FILE;
if(!file)throw Error('Cần LOCA_SIMULATOR_ACCOUNT_FILE ngoài repository');
const accounts=JSON.parse(readFileSync(file));const sessions={};let request,service;
async function call(who,path,body,method=body?'POST':'GET'){
 const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json','Idempotency-Key':randomUUID(),...(sessions[who]?{Authorization:'Bearer '+sessions[who].accessToken}:{})},...(body?{body:JSON.stringify(body)}:{})});
 assert.ok(r.ok,path+' HTTP '+r.status);return r.json();
}
const cmd=(who,command)=>call(who,'/connections/commands',{command});
try{
 for(const a of accounts)sessions[a.id]=await call('', '/auth/login',{email:a.email,password:a.password});
 const nearby=()=>call('customer','/services/nearby?lat=10.03&lng=105.77&radius=3&limit=100');
 const before=(await nearby()).items;assert.deepEqual(before.map(s=>s.name).sort(),['GrabBike','Xanh SM']);
 await new Promise(r=>setTimeout(r,5500));const after=(await nearby()).items;
 for(const a of before){const b=after.find(b=>b.id===a.id);assert.ok(a.latitude!==b.latitude||a.longitude!==b.longitude,a.name+' moves');}
 console.log('PASS hai xe di chuyển; public chỉ còn hai dịch vụ được cấu hình');
 const snap=await call('xanh-sm','/connections');assert.equal(snap.simulationEnabled,true);service=snap.services.find(s=>s.mine);assert.equal(service.bookingEnabled,true);assert.equal(service.available,true);
 const detail=await call('customer','/services/'+service.id);
 request=await cmd('customer',{type:'create',serviceId:service.id,serviceTypeId:service.serviceTypeId,pickup:{lat:10.030595,lng:105.768795}});
 await cmd('xanh-sm',{type:'accept',requestId:request.id});
 await new Promise(r=>setTimeout(r,5500));const positions=await call('customer','/connections/'+request.id+'/positions');
 assert.ok(JSON.stringify(positions).includes('point'),'private vehicle position available');
 console.log('PASS đặt trực tiếp, tài xế chấp nhận, khách nhận vị trí riêng từ mô phỏng');
 const outsider=await fetch(base+'/connections/'+request.id+'/positions',{headers:{Authorization:'Bearer '+sessions['grab-bike'].accessToken}});assert.equal(outsider.status,403);
 console.log('PASS tài xế khác không đọc được vị trí riêng');
 assert.ok(detail.address&&!/nghiệm thu|mô phỏng/i.test(detail.address));
}finally{
 if(request){await cmd('customer',{type:'cancel',requestId:request.id,expectedStatus:'ACCEPTED',reason:'Kết thúc kiểm tra tự động tuyến xe'});await cmd('xanh-sm',{type:'ready',serviceId:service.id});console.log('Đã đóng chuyến kiểm tra, Xanh SM sẵn sàng cho kiểm tra thủ công.');}
 for(const s of Object.values(sessions))await call('', '/auth/logout',{refreshToken:s.refreshToken}).catch(()=>{});
}

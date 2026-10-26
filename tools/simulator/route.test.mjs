import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ServiceSimulator, interpolateUniformArcLength, haversineDistanceMeters } from './simulate.js';
import { readFileSync } from 'node:fs';
const routes = JSON.parse(readFileSync(new URL('./routes.json', import.meta.url)));
test('hai tuyến giữ nguyên tọa độ người dùng và đúng loại xe', () => {
 assert.deepEqual(routes.map(r=>[r.origin.lat,r.origin.lng,r.destination.lat,r.destination.lng]),[[10.029052,105.772427,10.035861,105.765978],[10.033931,105.775214,10.022108,105.765530]]);
 assert.deepEqual(routes.map(r=>r.vehicle),['car','bike']);
 assert.equal(routes[0].bookingEnabled,true);
});
test('nội suy bám góc cua, giữ điểm cuối và tốc độ giữa các nhịp', () => {
 const points=[{lat:10.03,lng:105.77},{lat:10.031,lng:105.77},{lat:10.031,lng:105.771}];
 const steps=interpolateUniformArcLength(points,10);
 assert.deepEqual({lat:steps.at(-1).lat,lng:steps.at(-1).lng},points.at(-1));
 for(let i=1;i<steps.length;i++){
  assert.ok(steps[i].lat===10.031||steps[i].lng===105.77);
  assert.ok(haversineDistanceMeters(steps[i-1].lat,steps[i-1].lng,steps[i].lat,steps[i].lng)<=10.2);
 }
});
test('lấy riêng tuyến đi/về qua proxy, dùng đúng phương tiện',async()=>{
 const original=global.fetch;const calls=[];
 global.fetch=async url=>{calls.push(new URL(url));return {ok:true,json:async()=>({routes:[{overview_polyline:{points:'_p~iF~ps|U_ulLnnqC_mqNvxq`@'},legs:[{start_address:'A',end_address:'B'}]}]})}};
 try{
  const sim=new ServiceSimulator({...routes[0],origin:{lat:10.011119,lng:105.711119},destination:{lat:10.022229,lng:105.722229}},0);
  await sim.initRoute();assert.equal(sim.legs.length,2);
  assert.equal(calls.length,2);assert.ok(calls.every(u=>u.pathname==='/directions'&&u.searchParams.get('vehicle')==='car'&&!u.searchParams.has('api_key')));
  assert.equal(calls[0].searchParams.get('origin'),calls[1].searchParams.get('destination'));
 }finally{global.fetch=original;}
});
test('Goong lỗi thì dừng, không dựng tuyến thẳng',async()=>{
 const original=global.fetch;global.fetch=async()=>({ok:false});
 try{const sim=new ServiceSimulator({...routes[1],origin:{lat:10.019991,lng:105.719991}},1);await assert.rejects(sim.initRoute(),/Goong/);assert.equal(sim.legs.length,0)}finally{global.fetch=original;}
});
test('HTTP lỗi không tiến vị trí và không ép trạng thái xe đang bận',async()=>{
 const sim=new ServiceSimulator(routes[0],0);sim.status='RUNNING';sim.legs=[[{lat:10.03,lng:105.77},{lat:10.031,lng:105.77}]];
 sim.sendPresence=async()=>false;await sim.tick();assert.equal(sim.currentStepIndex,0);
 const original=global.fetch;let body;sim.ensureValidToken=async()=>true;sim.currentBearing=135;
 global.fetch=async(_,options)=>{body=JSON.parse(options.body);return {ok:true,status:200}};
 try{await ServiceSimulator.prototype.sendPresence.call(sim,{lat:10.03,lng:105.77});assert.equal(body.status,undefined);assert.equal(body.bearing,135);assert.equal(body.speedKmH,25)}finally{global.fetch=original;}
});
test('vị trí kết nối chỉ gửi cho chuyến ACCEPTED đúng xe và ghi rõ nguồn mô phỏng',async()=>{
 const sim=new ServiceSimulator({...routes[0],serviceId:'xanh'},0);const original=global.fetch;const sent=[];
 global.fetch=async(url,options)=>url.endsWith('/connections')?{ok:true,json:async()=>({simulationEnabled:true,requests:[{id:'matched',serviceId:'xanh',status:'ACCEPTED'},{id:'other',serviceId:'grab',status:'ACCEPTED'},{id:'ended',serviceId:'xanh',status:'COMPLETED'}]})}:{ok:true,...(sent.push(JSON.parse(options.body)),{})};
 try{await sim.syncPrivatePosition({lat:10.03,lng:105.77});assert.equal(sent.length,1);assert.deepEqual(sent[0].command,{type:'position',requestId:'matched',point:{lat:10.03,lng:105.77},source:'simulation'})}finally{global.fetch=original;}
});
test('không giả nguồn GPS khi server cấm simulation',async()=>{
 const sim=new ServiceSimulator({...routes[0],serviceId:'xanh'},0);const original=global.fetch;
 global.fetch=async()=>({ok:true,json:async()=>({simulationEnabled:false,requests:[{id:'matched',serviceId:'xanh',status:'ACCEPTED'}]})});
 try{await assert.rejects(sim.syncPrivatePosition({lat:10.03,lng:105.77}),/chưa cho phép/)}finally{global.fetch=original;}
});

test('script cập nhật vị trí không phụ thuộc hoặc ghi trạng thái hoạt động',async()=>{
 const sim=new ServiceSimulator({...routes[0],serviceId:'xanh'},0);
 sim.ensureValidToken=async()=>true;
 const original=global.fetch;const calls=[];
 global.fetch=async(url,options)=>{calls.push({url,body:JSON.parse(options.body)});return {ok:true,status:200}};
 try{await sim.sendPresence({lat:10.03,lng:105.77});assert.equal(calls.length,1);assert.ok(calls[0].url.endsWith('/presence'));assert.equal(calls[0].body.locationSharingEnabled,true);assert.equal(calls[0].body.isActive,undefined);assert.equal(calls[0].body.status,undefined);assert.equal(sim.toggleOperating,undefined)}finally{global.fetch=original;}
});
test('script người dùng chỉ phát vị trí cho phiên đã ghép, không tạo hoặc nhận chuyến',async()=>{
 const {publishUserPosition}=await import('./simulate-user.mjs');const original=global.fetch;const sent=[];
 global.fetch=async(url,options)=>url.endsWith('/connections')?{ok:true,json:async()=>({simulationEnabled:true,requests:[{id:'active',status:'ACCEPTED'},{id:'waiting',status:'PENDING_ACCEPTANCE'}]})}:{ok:true,...(sent.push({url,body:JSON.parse(options.body)}),{})};
 try{await publishUserPosition('http://test','test-token',{lat:10.03,lng:105.77});assert.equal(sent.length,1);assert.equal(sent[0].body.command.type,'position');assert.equal(sent[0].body.command.source,'simulation');assert.equal(sent[0].body.command.requestId,'active')}finally{global.fetch=original;}
});

test('dừng script giữ vị trí cuối, không gửi reset hoặc đổi activity',()=>{
 const sim=new ServiceSimulator(routes[0],0);sim.currentStepIndex=5;sim.coords={lat:10.03,lng:105.77};let writes=0;sim.sendPresence=()=>{writes++};sim.stop();assert.equal(writes,0);assert.equal(sim.currentStepIndex,5);assert.deepEqual(sim.coords,{lat:10.03,lng:105.77});assert.equal(sim.status,'STOPPED');
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateConfig,SimulatorEngine,decodePolyline} from './engine.mjs';
const A={lat:10,lng:105},B={lat:10.001,lng:105},C={lat:10.001,lng:105.001};
function polyline(points){let lat=0,lng=0,result='';function part(n){n=n<0?~(n<<1):n<<1;let s='';while(n>=32){s+=String.fromCharCode((32|(n&31))+63);n>>=5;}return s+String.fromCharCode(n+63);}for(const p of points){const x=Math.round(p.lat*1e5),y=Math.round(p.lng*1e5);result+=part(x-lat)+part(y-lng);lat=x;lng=y;}return result;}
const config=(extra={})=>({apiBaseUrl:'http://127.0.0.1:3157',actors:[{id:'bus',label:'Xe buýt thử',kind:'provider',email:'synthetic@example.test',password:'private-fixture-password',serviceId:'10000000-0000-4000-8000-000000000001',vehicle:'car',waypoints:[A,B],...extra}]});
function harness(extra={},fetchOverride,actors){let now=0;const calls=[];const fetcher=async(url,options)=>{calls.push({url,options});if(fetchOverride){const result=await fetchOverride(url,options);if(result)return result;}if(url.endsWith('/auth/login'))return{ok:true,json:async()=>({accessToken:'private-test-token'})};if(url.includes('/directions?')){const q=new URL(url).searchParams,from=q.get('origin').split(',').map(Number),to=q.get('destination').split(',').map(Number);return{ok:true,json:async()=>({routes:[{overview_polyline:{points:polyline([{lat:from[0],lng:from[1]},{lat:to[0],lng:to[1]}])}}]})};}if(/\/services\/[0-9a-f-]+$/.test(url))return{ok:true,json:async()=>({isActive:true,online:true,operatingStatus:'AVAILABLE',categorySlug:'di-chuyen'})};if(url.endsWith('/connections'))return{ok:true,json:async()=>({simulationEnabled:true,requests:[]})};return{ok:true,json:async()=>({})};};const engine=new SimulatorEngine(actors ? {...config(),actors} : config(extra),{fetcher,clock:()=>now});return{engine,calls,setNow:value=>{now=value;}};}
test('config rejects external origins, malformed points, duplicate identities and invalid stops',()=>{for(const value of ['https://127.0.0.1','http://external.test','http://u:p@localhost:3000','http://localhost/path'])assert.throws(()=>validateConfig({...config(),apiBaseUrl:value}));assert.throws(()=>validateConfig(config({waypoints:[{lat:91,lng:105}]})));assert.throws(()=>validateConfig({...config(),actors:[...config().actors,...config().actors]}));assert.throws(()=>validateConfig(config({stops:[{waypointIndex:7,label:'Trạm',dwellSeconds:5}]})));});
test('no writes or credentials in state before explicit start',()=>{const{engine,calls}=harness();const state=JSON.stringify(engine.state());assert.equal(calls.length,0);assert.ok(!state.includes('password'));assert.ok(!state.includes('synthetic@'));assert.ok(!state.includes('private-fixture'));assert.equal(engine.state().actors[0].status,'idle');});
test('ordered waypoints each use independent real directions; no extra reverse leg',async()=>{const{engine,calls}=harness({waypoints:[A,B,C]});await engine.action('bus','start');const paths=calls.filter(c=>c.url.includes('/directions?')).map(c=>new URL(c.url));assert.equal(paths.length,2);assert.equal(paths[0].searchParams.get('origin'),'10,105');assert.equal(paths[0].searchParams.get('destination'),'10.001,105');assert.equal(paths[1].searchParams.get('origin'),'10.001,105');assert.equal(paths[1].searchParams.get('destination'),'10.001,105.001');assert.ok(paths.every(p=>p.searchParams.get('vehicle')==='car'&&!p.searchParams.has('api_key')));assert.deepEqual(engine.state().actors[0].routeCoordinates,[[105,10],[105,10.001],[105.001,10.001]]);});
test('Goong failure does not fabricate a line or publish position',async()=>{const{engine,calls}=harness({},async url=>url.includes('/directions?')?{ok:false,status:429}:null);await engine.action('bus','start');await engine.tick();assert.equal(engine.state().actors[0].status,'error');assert.deepEqual(engine.state().actors[0].routeCoordinates,[]);assert.equal(calls.filter(x=>x.url.endsWith('/presence')).length,0);});
test('boat follows supplied waypoints once and finishes at the exact endpoint without road directions', async () => {
  const {engine, calls, setNow} = harness({vehicle:'boat', mode:'motion', speedKmh:40});
  await engine.action('bus', 'start');
  assert.deepEqual(engine.state().actors[0].routeCoordinates, [[A.lng,A.lat],[B.lng,B.lat]]);
  setNow(5000);
  await engine.tick();
  setNow(11000);
  await engine.tick();
  const actor = engine.state().actors[0];
  assert.equal(actor.status, 'completed');
  assert.deepEqual(actor.position, B);
  assert.equal(actor.updates, 2);
  setNow(20000);
  await engine.tick();
  assert.equal(engine.state().actors[0].updates, 2);
  assert.equal(calls.some(call => call.url.includes('/directions?')), false);
});
test('presence failure does not advance path; retry can explicitly resume',async()=>{let fail=true;const{engine,setNow}=harness({},async url=>url.endsWith('/presence')&&fail?{ok:false,status:503}:null);await engine.action('bus','start');setNow(10000);await engine.tick();assert.deepEqual(engine.state().actors[0].position,A);assert.equal(engine.state().actors[0].progress,0);assert.equal(engine.state().actors[0].status,'error');fail=false;await engine.action('bus','resume');setNow(20000);await engine.tick();assert.ok(engine.state().actors[0].progress>0);});
test('pause/stop retain last position and do not change activity or booking state',async()=>{const{engine,calls,setNow}=harness();await engine.action('bus','start');setNow(2500);await engine.tick();const current=engine.state().actors[0].position;await engine.action('bus','pause');setNow(5000);await engine.tick();await engine.action('bus','stop');assert.deepEqual(engine.state().actors[0].position,current);const sent=calls.filter(c=>c.url.endsWith('/presence')).map(c=>JSON.parse(c.options.body));assert.equal(sent.length,1);for(const body of sent){assert.equal(body.isActive,undefined);assert.equal(body.status,undefined);assert.equal(body.locationSharingEnabled,true);}assert.ok(!calls.some(c=>/configuration|\/approve|\/ready/.test(c.url)));});
test('marked stop dwells, unmarked route vertex does not become a station',async()=>{const{engine,setNow}=harness({waypoints:[A,B,C],speedKmh:100,stops:[{waypointIndex:1,label:'Điểm dừng QA',dwellSeconds:10}]});await engine.action('bus','start');setNow(10000);await engine.tick();assert.deepEqual(engine.state().actors[0].position,B);assert.equal(engine.state().actors[0].dwellRemainingSeconds,10);setNow(15000);await engine.tick();assert.deepEqual(engine.state().actors[0].position,B);setNow(25000);await engine.tick();assert.deepEqual(engine.state().actors[0].position,C);assert.equal(engine.state().actors[0].status,'completed');});
test('only accepted own-service booking positions are sent and simulation gate is respected',async()=>{const{engine,calls,setNow}=harness({},async url=>url.endsWith('/connections')?{ok:true,json:async()=>({simulationEnabled:true,requests:[{id:'own',serviceId:config().actors[0].serviceId,status:'ACCEPTED'},{id:'other',serviceId:'other',status:'ACCEPTED'},{id:'done',serviceId:config().actors[0].serviceId,status:'COMPLETED'}]})}:null);await engine.action('bus','start');setNow(2500);await engine.tick();const sent=calls.filter(c=>c.url.endsWith('/connections/commands'));assert.equal(sent.length,1);const command=JSON.parse(sent[0].options.body).command;assert.equal(command.requestId,'own');assert.equal(command.type,'position');assert.equal(command.source,'simulation');const denied=harness({},async url=>url.endsWith('/connections')?{ok:true,json:async()=>({simulationEnabled:false,requests:[{id:'own',serviceId:config().actors[0].serviceId,status:'ACCEPTED'}]})}:null);await denied.engine.action('bus','start');denied.setNow(2500);await denied.engine.tick();assert.equal(denied.engine.state().actors[0].status,'error');assert.equal(denied.calls.filter(c=>c.url.endsWith('/connections/commands')).length,0);});
test('simultaneous ticks never overlap position writes; stop waits for the outstanding request',async()=>{let release;let inFlight=0,max=0;const{engine,calls,setNow}=harness({},async url=>{if(url.endsWith('/presence')){inFlight++;max=Math.max(max,inFlight);await new Promise(r=>{release=r;});inFlight--;return{ok:true,json:async()=>({})};}});await engine.action('bus','start');setNow(2500);const first=engine.tick(),second=engine.tick();while(!release)await new Promise(r=>setTimeout(r,0));let stopped=false;const stop=engine.action('bus','stop').then(()=>{stopped=true;});await Promise.resolve();assert.equal(stopped,false);release();await Promise.all([first,second,stop]);assert.equal(max,1);assert.equal(engine.state().actors[0].status,'stopped');assert.ok(engine.state().actors[0].position.lat>A.lat);assert.equal(calls.filter(c=>c.url.endsWith('/connections/commands')).length,0);});
test('malformed polyline is rejected instead of looping or returning arbitrary geometry',()=>{for(const value of ['','~','!!!!','_'.repeat(100)])assert.throws(()=>decodePolyline(value));});


test('customer without an accepted recipient reports no write instead of completing a fake broadcast',async()=>{
 const {engine,calls,setNow}=harness({kind:'customer',waypoints:[A]});await engine.action('bus','start');setNow(2500);await engine.tick();
 const actor=engine.state().actors[0];assert.equal(actor.status,'error');assert.match(actor.error,/chưa gửi vị trí nào/);assert.equal(actor.updates,0);assert.equal(actor.lastUpdated,null);assert.deepEqual(actor.position,A);assert.equal(calls.filter(c=>c.options?.method==='PATCH'||c.url.endsWith('/connections/commands')).length,0);
});
test('successful public presence stays visible and counted if the private position write fails',async()=>{
 const {engine,calls,setNow}=harness({},async url=>url.endsWith('/connections')?{ok:true,json:async()=>({simulationEnabled:true,requests:[{id:'own',serviceId:config().actors[0].serviceId,status:'ACCEPTED'}]})}:url.endsWith('/connections/commands')?{ok:false,status:503}:null);
 await engine.action('bus','start');setNow(2500);await engine.tick();const actor=engine.state().actors[0];assert.equal(actor.status,'error');assert.equal(actor.updates,1);assert.match(actor.error,/Đã phát vị trí dịch vụ/);assert.ok(actor.position.lat>A.lat);assert.ok(actor.lastUpdated);assert.equal(calls.filter(c=>c.url.endsWith('/presence')).length,1);assert.equal(calls.filter(c=>c.url.endsWith('/connections/commands')).length,1);
});


test('retry after a later leg failure reuses successful exact legs instead of spending map quota again',async()=>{
 let fail=true;const {engine,calls}=harness({waypoints:[A,B,C]},async url=>url.includes('/directions?')&&new URL(url).searchParams.get('origin')==='10.001,105'&&fail?{ok:false,status:429}:null);
 await engine.action('bus','start');assert.equal(engine.state().actors[0].status,'error');fail=false;await engine.action('bus','resume');assert.equal(engine.state().actors[0].status,'running');const directions=calls.filter(c=>c.url.includes('/directions?'));assert.equal(directions.filter(c=>new URL(c.url).searchParams.get('origin')==='10,105').length,1);assert.equal(directions.filter(c=>new URL(c.url).searchParams.get('origin')==='10.001,105').length,2);
});


test('restarting a completed actor resets route progress but preserves last sent point until publication',async()=>{
 const {engine,setNow}=harness({speedKmh:100,stops:[{waypointIndex:0,label:'Điểm đầu QA',dwellSeconds:2}]});
 await engine.action('bus','start');setNow(3000);await engine.tick();setNow(13000);await engine.tick();const completed=engine.state().actors[0];assert.equal(completed.status,'completed');assert.deepEqual(completed.position,B);assert.equal(completed.progress,100);
 await engine.action('bus','start');const restarted=engine.state().actors[0];assert.equal(restarted.status,'running');assert.equal(restarted.progress,0);assert.equal(restarted.dwellRemainingSeconds,2);assert.deepEqual(restarted.position,B);assert.equal(restarted.lastUpdated,completed.lastUpdated);assert.equal(restarted.updates,completed.updates);
 setNow(14000);await engine.tick();const sent=engine.state().actors[0];assert.deepEqual(sent.position,A);assert.equal(sent.updates,completed.updates+1);
});
test('restarting a completed stationary actor reinstates its initial dwell',async()=>{
 const {engine,setNow}=harness({waypoints:[A],stops:[{waypointIndex:0,label:'Đứng tại điểm QA',dwellSeconds:2}]});
 await engine.action('bus','start');setNow(3000);await engine.tick();assert.equal(engine.state().actors[0].status,'completed');
 await engine.action('bus','start');assert.equal(engine.state().actors[0].dwellRemainingSeconds,2);assert.equal(engine.state().actors[0].progress,0);
});

function servingHarness(extra={},hook){
 let now=0,status='OFFLINE',online=false;const calls=[];
 const engine=new SimulatorEngine(config({...extra}),{clock:()=>now,fetcher:async(url,options={})=>{
  calls.push({url,options});if(hook){const r=await hook(url,options);if(r)return r;}
  if(url.endsWith('/auth/login'))return{ok:true,json:async()=>({accessToken:'private-state-token'})};
  if(url.endsWith('/operating-status')){const dto=JSON.parse(options.body);status=dto.status || (dto.isActive?'AVAILABLE':'OFFLINE');online=status!=='OFFLINE';return{ok:true,json:async()=>({status})};}
  if(url.endsWith('/heartbeat'))return{ok:true,json:async()=>({serviceIds:online?[config().actors[0].serviceId]:[]})};
  if(/\/services\/[0-9a-f-]+$/.test(url))return{ok:true,json:async()=>({isActive:status!=='OFFLINE',online,operatingStatus:status,categorySlug:extra.categorySlug||'di-chuyen'})};
  if(url.includes('/directions?'))return{ok:true,json:async()=>({routes:[{overview_polyline:{points:polyline([A,B])}}]})};
  if(url.endsWith('/connections'))return{ok:true,json:async()=>({simulationEnabled:true,requests:[]})};
  return{ok:true,json:async()=>({})};
 }});return{engine,calls,setNow:v=>{now=v},externalOff:()=>{status='OFFLINE';online=false}};
}
test('manual mode pauses route and sends only the latest drop after three seconds',async()=>{
 const h=servingHarness();
 const presence=()=>h.calls.filter(call=>call.url.endsWith('/presence'));
 await h.engine.serving('bus','ONLINE');
 await h.engine.action('bus','start');
 await h.engine.positionMode('bus','manual');
 await assert.rejects(h.engine.action('bus','resume'),/Tự động/);
 assert.throws(()=>h.engine.queuePosition('bus',{lat:91,lng:105}),/Tọa độ/);
 h.engine.queuePosition('bus',B);
 h.setNow(1000);
 h.engine.queuePosition('bus',C);
 h.setNow(3999);
 await h.engine.tick();
 assert.equal(presence().length,0);
 h.setNow(4000);
 await h.engine.tick();
 assert.deepEqual(h.engine.state().actors[0].position,C);
 assert.equal(h.engine.state().actors[0].progress,0);
 assert.equal(h.engine.state().actors[0].manualPosition,undefined);
 assert.equal(presence().length,1);
 const {latitude,longitude,speedKmH}=JSON.parse(presence()[0].options.body);
 assert.deepEqual({latitude,longitude,speedKmH},{latitude:C.lat,longitude:C.lng,speedKmH:0});
 h.engine.queuePosition('bus',A);
 await h.engine.positionMode('bus','automatic');
 h.setNow(8000);
 await h.engine.tick();
 assert.equal(presence().length,1);
 assert.equal(h.engine.state().actors[0].status,'paused');
 await h.engine.action('bus','resume');
 h.setNow(9000);
 await h.engine.tick();
 assert.equal(presence().length,2);
 await h.engine.close();
});
test('going offline cancels a queued manual drop',async()=>{
 const h=servingHarness({waypoints:[A]});
 await h.engine.positionMode('bus','manual');
 assert.throws(()=>h.engine.queuePosition('bus',B),/trực tuyến/);
 await h.engine.serving('bus','ONLINE');
 h.engine.queuePosition('bus',B);
 await h.engine.serving('bus','OFFLINE');
 await h.engine.serving('bus','ONLINE');
 h.setNow(5000);
 await h.engine.tick();
 assert.equal(h.engine.state().actors[0].manualPosition,undefined);
 assert.equal(h.engine.state().actors[0].updates,0);
 await h.engine.close();
});
test('stationary online is independent from movement and opening the page does not turn on a service',async()=>{
 const h=servingHarness({waypoints:[A],categorySlug:'an-uong'});assert.equal(h.calls.length,0);assert.equal(h.engine.state().actors[0].online,false);
 await h.engine.serving('bus','BUSY');assert.equal(h.engine.state().actors[0].operatingStatus,'BUSY');assert.equal(h.engine.state().actors[0].online,true);assert.equal(h.engine.state().actors[0].status,'idle');
 h.setNow(21000);await h.engine.tick();assert.equal(h.calls.filter(c=>c.url.endsWith('/heartbeat')).length,2);assert.equal(h.calls.filter(c=>c.url.endsWith('/presence')).length,0);
 await h.engine.action('bus','start');await h.engine.tick();assert.equal(h.engine.state().actors[0].status,'completed');h.setNow(42000);await h.engine.tick();assert.equal(h.engine.state().actors[0].online,true);
 await h.engine.close();assert.equal(h.engine.state().actors[0].online,false);
});
test('explicit offline waits for an outstanding position write and blocks racing start',async()=>{
 let release;const h=servingHarness({},async url=>{if(url.endsWith('/presence')){await new Promise(r=>{release=r});return{ok:true,json:async()=>({})}}});
 await h.engine.serving('bus','AVAILABLE');await h.engine.action('bus','start');h.setNow(2500);const tick=h.engine.tick();while(!release)await new Promise(r=>setTimeout(r,0));
 const off=h.engine.serving('bus','OFFLINE');await assert.rejects(h.engine.action('bus','start'),/cập nhật/);release();await tick;await off;
 assert.equal(h.engine.state().actors[0].online,false);assert.equal(h.engine.state().actors[0].status,'stopped');
 const writes=h.calls.filter(c=>c.options.method==='PATCH');assert.ok(writes.at(-1).url.endsWith('/operating-status'));assert.equal(JSON.parse(writes.at(-1).options.body).status,'OFFLINE');await h.engine.close();
});
test('external off is not undone by heartbeat and status changes serialize',async()=>{
 const h=servingHarness();await h.engine.serving('bus','AVAILABLE');h.externalOff();h.setNow(21000);await h.engine.tick();assert.equal(h.engine.state().actors[0].managed,false);assert.equal(h.engine.state().actors[0].online,false);
 await Promise.all([h.engine.serving('bus','BUSY'),h.engine.serving('bus','OFFLINE')]);assert.equal(h.engine.state().actors[0].operatingStatus,'OFFLINE');
 await assert.rejects(h.engine.serving('bus','BAD'),/không hợp lệ/);await h.engine.close();
});

test('generic public service sessions keep public movement without attempting private ride GPS',async()=>{
 const {engine,calls,setNow}=harness({},async url=>url.endsWith('/connections')?{ok:true,json:async()=>({simulationEnabled:false,requests:[{id:'public',categoryId:'travel',serviceId:config().actors[0].serviceId,status:'ACCEPTED'}]})}:null);
 await engine.action('bus','start');setNow(2500);await engine.tick();assert.equal(engine.state().actors[0].status,'running');assert.equal(calls.filter(c=>c.url.endsWith('/presence')).length,1);assert.equal(calls.filter(c=>c.url.endsWith('/connections/commands')).length,0);await engine.close();
});

test('online toggle changes intent without forcing the immediate-serving status',async()=>{
 const h=servingHarness();await h.engine.serving('bus','ONLINE');const write=h.calls.find(c=>c.url.endsWith('/operating-status'));assert.deepEqual(JSON.parse(write.options.body),{isActive:true});assert.equal(h.engine.state().actors[0].online,true);await h.engine.close();
});

test('moving actors publish on separate 3- and 10-second schedules', async () => {
  const [bus] = config({publishIntervalMs:3000}).actors;
  const slow = {...bus,id:'slow',serviceId:'10000000-0000-4000-8000-000000000002',publishIntervalMs:10000};
  const {engine,setNow} = harness({},undefined,[bus,slow]);
  await Promise.all([engine.action('bus','start'),engine.action('slow','start')]);
  const counts = () => engine.state().actors.map(actor => actor.updates);
  setNow(2999); await engine.tick(); assert.deepEqual(counts(),[0,0]);
  setNow(3000); await engine.tick(); assert.deepEqual(counts(),[1,0]);
  setNow(6000); await engine.tick(); assert.deepEqual(counts(),[2,0]);
  setNow(9000); await engine.tick(); assert.deepEqual(counts(),[3,0]);
  setNow(10000); await engine.tick(); assert.deepEqual(counts(),[3,1]);
  await engine.close();
});

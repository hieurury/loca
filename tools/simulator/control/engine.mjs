import { randomUUID } from 'node:crypto';

const manualDelayMs = 3000;

export function loopbackOrigin(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('API phải là địa chỉ HTTP loopback hợp lệ'); }
  if (url.protocol !== 'http:' || !['127.0.0.1','localhost','[::1]'].includes(url.hostname) || url.username || url.password || url.pathname !== '/' || url.search || url.hash)
    throw new Error('API phải là địa chỉ HTTP loopback, không kèm đường dẫn hoặc thông tin đăng nhập');
  return url.origin;
}
export function validPoint(p) {
  return !!p && typeof p.lat === 'number' && typeof p.lng === 'number' && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat)<=90 && Math.abs(p.lng)<=180;
}
export function validateConfig(input) {
  const apiBaseUrl=loopbackOrigin(input?.apiBaseUrl);
  if (!Array.isArray(input.actors) || !input.actors.length || input.actors.length>30) throw Error('Cần từ 1 đến 30 tài khoản mô phỏng');
  const ids=new Set();
  const actors=input.actors.map(a=>{
    if (!a || !/^[a-zA-Z0-9_-]{1,60}$/.test(a.id) || ids.has(a.id)) throw Error('Mã tài khoản không hợp lệ hoặc trùng');
    ids.add(a.id);
    if (!['provider','customer'].includes(a.kind) || typeof a.label!=='string' || !a.label.trim() || a.label.length>160 || typeof a.email!=='string' || !a.email || typeof a.password!=='string' || !a.password) throw Error('Thiếu thông tin tài khoản mô phỏng');
    if (a.kind==='provider' && (typeof a.serviceId!=='string' || !/^[0-9a-f-]{36}$/i.test(a.serviceId))) throw Error('Dịch vụ mô phỏng cần serviceId hợp lệ');
    const waypoints=a.waypoints ?? (validPoint(a.position)?[a.position]:[]);
    if (!Array.isArray(waypoints) || !waypoints.length || waypoints.length>100 || !waypoints.every(validPoint)) throw Error('Điểm mô phỏng không hợp lệ');
    const stops=a.stops??[];
    if (!Array.isArray(stops) || stops.some(s=>!Number.isInteger(s.waypointIndex)||s.waypointIndex<0||s.waypointIndex>=waypoints.length||typeof s.label!=='string'||!s.label.trim()||s.label.length>120||!Number.isFinite(s.dwellSeconds)||s.dwellSeconds<0||s.dwellSeconds>600) || new Set(stops.map(s=>s.waypointIndex)).size!==stops.length) throw Error('Cấu hình điểm dừng không hợp lệ');
    const speedKmh=a.speedKmh??(a.vehicle==='boat'?12:25);
    const publishIntervalMs = a.publishIntervalMs;
    if (publishIntervalMs !== undefined && (!Number.isInteger(publishIntervalMs) || publishIntervalMs < 3000 || publishIntervalMs > 10000)) {
      throw Error('Nhịp phát vị trí phải từ 3 đến 10 giây');
    }
    if (!Number.isFinite(speedKmh)||speedKmh<1||speedKmh>100) throw Error('Tốc độ phải từ 1 đến 100 km/h');
    if(a.vehicle!==undefined&&!['car','bike','boat'].includes(a.vehicle)) throw Error('Phương tiện không được hỗ trợ');
    return {id:a.id,label:a.label.trim(),email:a.email,password:a.password,kind:a.kind,serviceId:a.serviceId,vehicle:a.vehicle??'car',categorySlug:typeof a.categorySlug==='string'?a.categorySlug:'',mode:['route','motion','stationary'].includes(a.mode)?a.mode:(waypoints.length>1?'motion':'stationary'),waypoints:waypoints.map(p=>({lat:p.lat,lng:p.lng})),stops:stops.map(s=>({...s})),speedKmh,publishIntervalMs};
  });
  return {apiBaseUrl,actors};
}
export function distance(a,b) {
  const r=Math.PI/180,dl=(b.lat-a.lat)*r,dg=(b.lng-a.lng)*r;
  const h=Math.sin(dl/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dg/2)**2;
  return 6371000*2*Math.atan2(Math.sqrt(h),Math.sqrt(Math.max(0,1-h)));
}
export function decodePolyline(encoded) {
  if(typeof encoded!=='string'||!encoded.length||encoded.length>1000000)throw Error('Tuyến Goong không hợp lệ');
  const points=[];let i=0,lat=0,lng=0;
  function part(){let result=0,shift=0,b;do{if(i>=encoded.length||shift>30)throw Error('Tuyến Goong không hợp lệ');b=encoded.charCodeAt(i++)-63;if(b<0||b>63)throw Error('Tuyến Goong không hợp lệ');result|=(b&31)<<shift;shift+=5;}while(b>=32);return result&1?~(result>>1):result>>1;}
  while(i<encoded.length){lat+=part();lng+=part();const p={lat:lat/1e5,lng:lng/1e5};if(!validPoint(p))throw Error('Tuyến Goong không hợp lệ');points.push(p);}
  if(points.length<2)throw Error('Tuyến Goong không có đường đi');return points;
}
export function metrics(points){const cumulative=[0];for(let i=1;i<points.length;i++)cumulative.push(cumulative.at(-1)+distance(points[i-1],points[i]));return {points,cumulative,total:cumulative.at(-1)};}
export function pointAt(path,meters){if(meters<=0)return {...path.points[0]};if(meters>=path.total)return {...path.points.at(-1)};let i=1;while(path.cumulative[i]<meters)i++;const span=path.cumulative[i]-path.cumulative[i-1],t=span?(meters-path.cumulative[i-1])/span:0;const a=path.points[i-1],b=path.points[i];return {lat:a.lat+(b.lat-a.lat)*t,lng:a.lng+(b.lng-a.lng)*t};}
function bearing(a,b){const r=Math.PI/180,y=Math.sin((b.lng-a.lng)*r)*Math.cos(b.lat*r),x=Math.cos(a.lat*r)*Math.sin(b.lat*r)-Math.sin(a.lat*r)*Math.cos(b.lat*r)*Math.cos((b.lng-a.lng)*r);return(Math.atan2(y,x)/r+360)%360;}

export class SimulatorEngine {
  #config; #actors=new Map(); #fetch; #clock; #timer; #routeQueue=Promise.resolve(); #routeCache=new Map(); #closing=false;
  constructor(config,{fetcher=fetch,clock=()=>Date.now(),intervalMs=2500}={}) {
    this.#config=validateConfig(config);this.#fetch=fetcher;this.#clock=clock;this.intervalMs=intervalMs;
    for(const a of this.#config.actors){
      const route=a.vehicle==='boat'&&a.waypoints.length>1?a.waypoints:[];
      this.#actors.set(a.id,{config:a,status:'idle',speedKmh:a.speedKmh,position:{...a.waypoints[0]},route,path:null,distance:0,segment:0,segmentDistance:0,generation:0,inFlight:null,token:null,updates:0,error:'',lastUpdated:null,dwellUntil:0,visitedStops:new Set(),lastTick:null,operatingStatus:'OFFLINE',online:false,managed:false,observed:false,controlQueue:Promise.resolve(),controlBusy:false,lastHeartbeat:0});
    }
  }
  get apiBaseUrl(){return this.#config.apiBaseUrl;}
  state(){return{apiBaseUrl:this.apiBaseUrl,actors:[...this.#actors.values()].map(a=>({id:a.config.id,label:a.config.label,kind:a.config.kind,mode:a.config.mode,positionMode:a.positionMode??'automatic',manualPosition:a.manualPosition?.point,serviceId:a.config.serviceId,vehicle:a.config.vehicle,categorySlug:a.config.categorySlug,operatingStatus:a.operatingStatus,online:a.online,managed:a.managed,observed:a.observed,controlBusy:a.controlBusy,status:a.status,speedKmh:a.speedKmh,publishIntervalMs:a.config.publishIntervalMs??this.intervalMs,position:{...a.position},progress:a.path?.total?Math.round(a.distance/a.path.total*100):a.status==='completed'?100:0,waypoints:a.config.waypoints,stops:a.config.stops,routeCoordinates:a.route.map(p=>[p.lng,p.lat]),updates:a.updates,lastUpdated:a.lastUpdated,error:a.error,dwellRemainingSeconds:Math.max(0,Math.ceil((a.dwellUntil-this.#clock())/1000))}))};}
  #actor(id){const a=this.#actors.get(id);if(!a)throw Error('Không tìm thấy tài khoản');return a;}
  async #call(path,options={}) {
    let response;
    try{response=await this.#fetch(this.apiBaseUrl+path,{...options,redirect:'error',signal:AbortSignal.timeout(15000)});}catch{throw Error('Không kết nối được API');}
    if(!response.ok){const e=Error(response.status===429?'Goong/API đang giới hạn lượt gọi; hãy đợi rồi thử lại':`API từ chối yêu cầu (${response.status})`);e.status=response.status;throw e;}
    try{return await response.json();}catch{throw Error('API trả dữ liệu không hợp lệ');}
  }
  async #auth(a){
    if(a.sessionLost)throw Error('Phiên mô phỏng đã hết hiệu lực. Khởi động lại công cụ khi muốn dùng tài khoản này.');
    if(a.token)return;
    const result=await this.#call('/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:a.config.email,password:a.config.password})});
    a.token=result.accessToken??result.token;
    a.refreshToken=result.refreshToken;
    if(typeof a.token!=='string'||!a.token)throw Error('API chưa cấp phiên đăng nhập');
  }
  async #authorized(a,path,options={}) {
    await this.#auth(a);
    const send=()=>this.#call(path,{...options,headers:{...options.headers,Authorization:'Bearer '+a.token}});
    const used=a.token;
    try{return await send();}catch(error){
      if(error.status!==401)throw error;
      if(a.token===used){
        await (a.refreshing??=this.#renew(a).finally(()=>{a.refreshing=null;}));
      }
      return send();
    }
  }
  async #renew(a){
    try{
      if(!a.refreshToken)throw Error('no session');
      const result=await this.#call('/auth/refresh',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({refreshToken:a.refreshToken})});
      a.token=result.accessToken;
      a.refreshToken=result.refreshToken;
    }catch(error){
      if(a.refreshToken&&error.status!==401)throw error;
      a.sessionLost=true;
      throw Error('Phiên mô phỏng đã hết hiệu lực. Tọa độ mô phỏng sẽ dừng.');
    }
  }
  async #syncService(a){
    const service=await this.#authorized(a,`/services/${a.config.serviceId}`);
    a.operatingStatus=service.operatingStatus || 'OFFLINE';a.online=service.online===true;a.observed=true;
    if(service.categorySlug)a.config.categorySlug=service.categorySlug;
    if(a.positionMode==='manual'&&!a.manualPosition&&!a.inFlight&&validPoint({lat:service.latitude,lng:service.longitude})){
      a.position={lat:service.latitude,lng:service.longitude};
    }
    if(!service.isActive){a.managed=false;a.online=false;a.operatingStatus='OFFLINE';}
    return service;
  }
  async serving(id,status){
    const a=this.#actor(id);
    if(this.#closing && status!=='OFFLINE')throw Error('Bộ điều khiển đang đóng');
    if(a.config.kind!=='provider')throw Error('Chỉ dịch vụ có trạng thái phục vụ');
    if(!['ONLINE','AVAILABLE','BUSY','PAUSED','OFFLINE','SYNC'].includes(status))throw Error('Trạng thái phục vụ không hợp lệ');
    a.controlBusy=true;
    const task=a.controlQueue.then(async()=>{
      a.controlBusy=true;
      try{
        if(status==='SYNC'){await this.#syncService(a);a.controlBusy=false;return this.state();}
        if(status==='OFFLINE'){
          a.managed=false;a.generation++;a.status='stopped';a.lastTick=null;
          a.manualPosition=null;
        }
        if(a.inFlight)await a.inFlight.catch(()=>{});
        await this.#authorized(a,`/services/${a.config.serviceId}/operating-status`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(status==='ONLINE'?{isActive:true}:{status})});
        a.managed=status!=='OFFLINE';
        if(a.managed){await this.#authorized(a,'/services/presence/heartbeat',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});a.lastHeartbeat=this.#clock();}
        await this.#syncService(a);a.error='';
      }catch(e){a.error=e.message;throw e;}
      finally{a.controlBusy=false;}
      return this.state();
    });
    a.controlQueue=task.catch(()=>{});return task;
  }
  async #heartbeat(a){
    if(!a.managed||a.controlBusy||this.#clock()-a.lastHeartbeat<20000)return;
    a.lastHeartbeat=this.#clock();
    try{
      await this.#authorized(a,'/services/presence/heartbeat',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
      await this.#syncService(a);
      if(!a.online){a.managed=false;a.generation++;a.status='stopped';a.manualPosition=null;a.error='Dịch vụ đã tắt online hoặc không còn đủ điều kiện. Bật lại rõ ràng nếu cần.';}
    }catch(e){a.error=e.message;}
  }
  async #directions(path){
    const cached=this.#routeCache.get(path);if(cached&&this.#clock()-cached.at<300000)return structuredClone(cached.data);
    const work=this.#routeQueue.then(async()=>{
      const again=this.#routeCache.get(path);if(again&&this.#clock()-again.at<300000)return structuredClone(again.data);
      const data=await this.#call(path);decodePolyline(data.routes?.[0]?.overview_polyline?.points);
      if(this.#routeCache.size>=512)this.#routeCache.delete(this.#routeCache.keys().next().value);
      this.#routeCache.set(path,{at:this.#clock(),data:structuredClone(data)});return data;
    });
    this.#routeQueue=work.catch(()=>{}).then(()=>new Promise(resolve=>setTimeout(resolve,220)));
    return work;
  }
  async #loadRoute(a,generation) {
    if(a.path)return;
    if(a.config.waypoints.length===1){a.path=metrics(a.config.waypoints);return;}
    if(a.config.vehicle==='boat'){
      a.route=a.config.waypoints;
      a.path=metrics(a.route);
      a.stopDistances=a.path.cumulative.slice(1).map((distance,index)=>({waypointIndex:index+1,distance}));
      return;
    }
    const route=[],stops=[];
    let total=0;
    for(let i=1;i<a.config.waypoints.length;i++){
      if(a.generation!==generation)return;
      const from=a.config.waypoints[i-1],to=a.config.waypoints[i];
      const query=new URLSearchParams({origin:`${from.lat},${from.lng}`,destination:`${to.lat},${to.lng}`,vehicle:a.config.vehicle});
      const result=await this.#directions('/directions?'+query);
      const points=decodePolyline(result.routes?.[0]?.overview_polyline?.points);
      // Never connect disconnected road segments with an invented straight segment.
      if(distance(points[0],from)>250||distance(points.at(-1),to)>250)throw Error('Goong trả tuyến quá xa điểm đã chọn; cần kiểm tra điểm');
      if(route.length&&distance(route.at(-1),points[0])>25)throw Error('Hai chặng Goong chưa nối nhau; cần kiểm tra điểm trung gian');
      if(route.length)points[0]={...route.at(-1)};
      const leg=metrics(points);total+=leg.total;route.push(...(route.length?points.slice(1):points));stops.push({waypointIndex:i,distance:total});
      // A shared queue caps route requests even when several actors start together.
    }
    if(a.generation!==generation)return;
    a.route=route;a.path=metrics(route);a.stopDistances=stops;
  }
  async action(id,action){
    const a=this.#actor(id);
    if(this.#closing && ['start','resume'].includes(action))throw Error('Bộ điều khiển đang đóng');
    if(a.controlBusy && ['start','resume'].includes(action))throw Error('Đang cập nhật trạng thái dịch vụ; đợi hoàn tất rồi chạy');
    if(!['start','resume','pause','stop'].includes(action))throw Error('Thao tác không hợp lệ');
    if(a.positionMode==='manual')throw Error('Chuyển sang Tự động để điều khiển tuyến');
    if(action==='pause'||action==='stop'){
      a.generation++;a.pausedDwellRemaining=Math.max(0,a.dwellUntil-this.#clock());a.status=action==='pause'?'paused':'stopped';a.lastTick=null;
      // A request already sent cannot be recalled. Await it before acknowledging pause/stop.
      if(a.inFlight)await a.inFlight.catch(()=>{});
      return this.state();
    }
    if(a.status==='running'||a.status==='loading')return this.state();
    const wasCompleted=a.status==='completed';
    const generation=++a.generation;a.status='loading';a.error='';
    try{
      await this.#auth(a);
      if(a.config.kind==='provider'){await this.#syncService(a);if(!a.online)throw Error('Bật trực tuyến trước khi chạy di chuyển');a.managed=true;}
      await this.#loadRoute(a,generation);
      if(a.generation!==generation)return this.state();
      if(wasCompleted||a.distance>=a.path.total&&a.path.total>0){a.distance=0;a.visitedStops.clear();a.dwellUntil=0;}
      if(a.pausedDwellRemaining){a.dwellUntil=this.#clock()+a.pausedDwellRemaining;a.pausedDwellRemaining=0;}
      const initialStop=a.config.stops.find(s=>s.waypointIndex===0);
      if(a.distance===0&&initialStop&&!a.visitedStops.has(0)){a.visitedStops.add(0);a.dwellUntil=this.#clock()+initialStop.dwellSeconds*1000;}
      a.lastTick=this.#clock();a.status='running';
    }catch(e){if(a.generation===generation){a.status='error';a.error=e.message;}}
    return this.state();
  }
  speed(id,value){const a=this.#actor(id);if(!Number.isFinite(value)||value<1||value>100)throw Error('Tốc độ phải từ 1 đến 100 km/h');a.speedKmh=value;return this.state();}

  async positionMode(id,mode){
    const a=this.#actor(id);
    if(this.#closing||a.controlBusy)throw Error('Chưa thể chuyển chế độ phát vị trí');
    if(a.config.kind!=='provider'||!['automatic','manual'].includes(mode))throw Error('Chế độ phát vị trí không hợp lệ');
    if((a.positionMode??'automatic')===mode)return this.state();
    if(mode==='manual'&&['running','loading'].includes(a.status)){
      const now=this.#clock();
      a.pausedDwellRemaining=Math.max(0,a.dwellUntil-now);
      a.status='paused';
      a.lastTick=null;
    }
    a.positionMode=mode;
    a.generation++;
    a.manualPosition=null;
    a.error='';
    if(a.inFlight)await a.inFlight.catch(()=>{});
    return this.state();
  }

  queuePosition(id,point){
    const a=this.#actor(id);
    if(this.#closing||a.positionMode!=='manual'||!a.online||a.controlBusy)throw Error('Chọn Thủ công và bật trực tuyến để cập nhật vị trí');
    if(!validPoint(point))throw Error('Tọa độ không hợp lệ');
    a.manualPosition={point:{lat:point.lat,lng:point.lng},readyAt:this.#clock()+manualDelayMs};
    a.error='';
    return this.state();
  }
  async #publish(a,point,speed,generation){
    if(a.generation!==generation)return;
    if(a.config.kind==='provider'){await this.#authorized(a,`/services/${a.config.serviceId}/presence`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({locationSharingEnabled:true,latitude:point.lat,longitude:point.lng,accuracyM:3.5,bearing:bearing(a.position,point),speedKmH:speed})});a.presenceSent=true;a.sentCount++;}
    if(a.generation!==generation)return;
    const snapshot=await this.#authorized(a,'/connections');
    const active=(snapshot.requests??[]).filter(r=>r.status==='ACCEPTED'&&!r.categoryId&&(a.config.kind==='customer'||r.serviceId===a.config.serviceId));
    if(a.config.kind==='customer'&&!active.length)throw Error('Chưa có phiên đã ghép để phát vị trí riêng; chưa gửi vị trí nào');
    if(active.length&&!snapshot.simulationEnabled)throw Error('API chưa cho phép vị trí mô phỏng trong kết nối');
    for(const r of active){if(a.generation!==generation)return;await this.#authorized(a,'/connections/commands',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':randomUUID()},body:JSON.stringify({command:{type:'position',requestId:r.id,point,source:'simulation'}})});a.privateSent=true;a.sentCount++;}
  }
  async #tickActor(a){
    if(a.positionMode==='manual'){
      await this.#tickManual(a);
      return;
    }
    if(a.status!=='running'||a.inFlight||a.controlBusy||!a.path||(a.config.kind==='provider'&&!a.online))return;
    const now = this.#clock();
    const sinceLastTick = Math.max(0, now - (a.lastTick ?? now));
    if (a.path.total > 0 && a.config.publishIntervalMs && sinceLastTick < a.config.publishIntervalMs) return;
    const generation = a.generation;
    const elapsed = Math.min(10000, sinceLastTick) / 1000;
    a.lastTick=now;
    let next=a.distance;let pendingStop=null;
    if(now>=a.dwellUntil){
      next=Math.min(a.path.total,a.distance+a.speedKmh/3.6*elapsed);
      const stop=(a.stopDistances??[]).find(s=>!a.visitedStops.has(s.waypointIndex)&&s.distance>=a.distance&&s.distance<=next&&a.config.stops.some(x=>x.waypointIndex===s.waypointIndex));
      if(stop){next=stop.distance;const config=a.config.stops.find(x=>x.waypointIndex===stop.waypointIndex);pendingStop={waypointIndex:stop.waypointIndex,until:now+config.dwellSeconds*1000};}
    }
    const point=pointAt(a.path,next),speed=pendingStop||now<a.dwellUntil?0:a.speedKmh;
    a.presenceSent=false;a.privateSent=false;a.sentCount=0;
    a.inFlight=this.#publish(a,point,speed,generation);
    try{await a.inFlight;if(a.generation===generation){a.position=point;a.distance=next;if(pendingStop){a.visitedStops.add(pendingStop.waypointIndex);a.dwellUntil=pendingStop.until;}a.lastUpdated=new Date(now).toISOString();a.error='';if((a.path.total===0||next>=a.path.total)&&now>=a.dwellUntil)a.status='completed';}}
    catch(e){if(a.generation===generation){a.status='error';a.error=a.presenceSent?'Đã phát vị trí dịch vụ; chưa cập nhật được vị trí riêng. '+e.message:e.message;}}
    finally{if(a.sentCount>0){a.position=point;a.distance=next;a.lastUpdated=new Date(now).toISOString();a.updates+=a.sentCount;}a.inFlight=null;}
  }
  async #tickManual(a){
    const queued=a.manualPosition;
    const now=this.#clock();
    if(!queued||now<queued.readyAt||a.inFlight||a.controlBusy||!a.online)return;
    const generation=a.generation;
    a.presenceSent=false;
    a.privateSent=false;
    a.sentCount=0;
    a.inFlight=this.#publish(a,queued.point,0,generation);
    try{await a.inFlight;}
    catch(error){
      if(a.generation===generation)a.error=a.presenceSent?'Đã phát vị trí dịch vụ; chưa cập nhật được vị trí riêng. '+error.message:error.message;
    }finally{
      if(a.sentCount>0){
        a.position=queued.point;
        a.lastUpdated=new Date(now).toISOString();
        a.updates+=a.sentCount;
      }
      if(a.manualPosition===queued)a.manualPosition=null;
      a.inFlight=null;
    }
  }
  async tick(){
    if (this.#closing) return;
    await Promise.all([...this.#actors.values()].map(actor => {
      actor.tickPromise ??= (async () => {
        await this.#heartbeat(actor);
        await this.#tickActor(actor);
      })().finally(() => { actor.tickPromise = null; });
      return actor.tickPromise;
    }));
  }
  startTimer(){
    const hasIndividualIntervals = this.#config.actors.some(actor => actor.publishIntervalMs != null);
    if (!this.#timer) this.#timer = setInterval(() => void this.tick(), hasIndividualIntervals ? 500 : this.intervalMs);
  }
  async close(){this.#closing=true;clearInterval(this.#timer);this.#timer=null;for(const a of this.#actors.values()){a.generation++;a.status='stopped';}await Promise.all([...this.#actors.values()].map(a=>a.tickPromise));await Promise.all([...this.#actors.values()].map(a=>a.controlQueue));for(const a of this.#actors.values())if(a.managed)try{await this.serving(a.config.id,'OFFLINE')}catch{};}
  async mapConfig(){return this.#call('/map');}
}

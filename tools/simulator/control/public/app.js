'use strict';
const $=id=>document.getElementById(id);
const labels={idle:'Chưa chạy',loading:'Đang tải đường',running:'Đang phát vị trí',paused:'Đã tạm dừng',stopped:'Đã dừng',completed:'Đã đến điểm cuối',error:'Cần kiểm tra'};
const stateLabels={AVAILABLE:'Có thể tiếp nhận',BUSY:'Đang bận',PAUSED:'Tạm dừng nhận yêu cầu',OFFLINE:'Offline'};
const modes={route:'Tuyến phục vụ',motion:'Đường đi mô phỏng',stationary:'Vị trí cố định'};
let state,selectedId,map,mapReady=false,mapFailed=false,currentMarker,routeMarkers=[],lastRouteKey='',lastSelected='',polling=false;
const rows=new Map(),pending=new Set();
let manualMarker,manualActorId,dragging=false,connected=false,positionRevision=0;
const compact=matchMedia('(max-width: 680px)');
function selected(){return state?.actors.find(a=>a.id===selectedId);}
function message(id,text){const element=$(id);const value=text||'';if(element.textContent!==value)element.textContent=value;element.hidden=!value;}
function prettyPoint(p){return p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)?`${p.lat.toFixed(6)}, ${p.lng.toFixed(6)}`:'—';}
function searchable(text) {
 return text.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu,'').replaceAll('đ','d');
}
function updateList(){
 const query=compact.matches?'':searchable($('actor-search').value.trim());
 const ids=new Set(state.actors.map(actor=>actor.id));
 for(const [id,row] of rows)if(!ids.has(id)){row.remove();rows.delete(id);}
 const options=$('actor-select');
 if(JSON.stringify([...options.options].map(option=>option.value))!==JSON.stringify([...ids])) {
  options.replaceChildren(...state.actors.map(actor=>new Option(actor.label,actor.id)));
 }
 let visible=0;
 for(const actor of state.actors){
  let row=rows.get(actor.id);
  if(!row){
   row=document.createElement('button');
   row.type='button';
   row.className='actor-row';
   const identity=document.createElement('span');
   identity.className='identity';
   identity.append(document.createElement('strong'),document.createElement('small'));
   const dot=document.createElement('span');
   dot.setAttribute('aria-hidden','true');
   row.append(dot,identity);
   row.addEventListener('click',()=>{selectedId=actor.id;render();});
   rows.set(actor.id,row);
   $('actor-list').append(row);
  }
  row.hidden=!searchable(actor.label).includes(query);
  if(!row.hidden)visible++;
  row.querySelector('strong').textContent=actor.label;
  const presence=actor.observed?(actor.online?(stateLabels[actor.operatingStatus]||'Trực tuyến'):'Ngoại tuyến'):'Chưa đồng bộ';
  row.querySelector('small').textContent=actor.status==='idle'?presence:`${presence} · ${labels[actor.status]}`;
  row.querySelector('span').className='dot '+(actor.status==='error'?'error':actor.online?'online':'offline');
  row.setAttribute('aria-pressed',String(actor.id===selectedId));
 }
 const noun=state.actors.every(actor=>actor.kind==='provider')?'dịch vụ':'mục';
 $('fleet-count').textContent=`${query?`${visible}/`:''}${state.actors.length} ${noun}`;
 options.value=selectedId;
 options.disabled=!state.actors.length;
 message('fleet-empty',visible?'':query?'Không tìm thấy dịch vụ theo tên này.':'Chưa có dịch vụ trong cấu hình mô phỏng.');
 const unavailable=state.unavailable||[];
 $('unavailable').hidden=!unavailable.length;
 if($('unavailable-count').textContent!==`${unavailable.length} mục chưa thể mô phỏng`){
  $('unavailable-count').textContent=`${unavailable.length} mục chưa thể mô phỏng`;
  $('unavailable-list').replaceChildren(...unavailable.map(name=>{
   const item=document.createElement('li');
   item.textContent=name;
   return item;
  }));
 }
 if(state.scenarioUrl) $('delivery-demo').href=state.scenarioUrl;
}
function render(){
 if(!state)return;
 if(!state.actors.some(a=>a.id===selectedId))selectedId=(state.actors.find(a=>a.mode!=='stationary')||state.actors[0])?.id;
 updateList();if(state.readonly&&mapFailed)message('map-error','Bản xem trước chưa nạp bản đồ; các nút phát vị trí đang khóa.');const a=selected();$('api-target').textContent='API: '+state.apiBaseUrl;message('preview-note',state.readonly?'Xem trước cấu hình · Các nút phát vị trí đang khóa. Chưa nối dịch vụ và chưa tải đường Goong.':'');document.querySelector('.workspace').hidden=!a;if(!a)return;
 $('actor-name').textContent=a.label;$('actor-kind').textContent=modes[a.mode]||'Mô phỏng';$('actor-status').textContent=labels[a.status]||a.status;$('actor-status').className='status '+a.status;
 $('actor-description').textContent=a.kind==='customer'?'Chỉ gửi vị trí riêng khi có phiên đặt xe được chấp nhận; không công khai vị trí khách.':a.mode==='route'?`${a.waypoints.length} điểm theo tuyến đã cung cấp. Chỉ điểm được đánh dấu mới có thời gian dừng.`:a.mode==='motion'?'Di chuyển theo các điểm mô phỏng đã cấu hình.':'Phát một lần tại vị trí cố định.';
 const food=a.categorySlug==='an-uong';
 $('serving-controls').hidden=a.kind!=='provider';
 $('serving-state').options[0].textContent=food?'Có thể phục vụ ngay':'Có thể tiếp nhận';
 $('serving-state').options[1].textContent=food?'Đông đúc · khách cần chờ':'Đang bận · ngừng nhận mới';
 const stateLabel=a.operatingStatus==='AVAILABLE'?(food?'Có thể phục vụ ngay':'Có thể tiếp nhận'):a.operatingStatus==='BUSY'?(food?'Đông đúc · khách cần chờ':'Đang bận'):stateLabels[a.operatingStatus]||'Offline';
 message('serving-summary',a.observed?(a.online?`Trực tuyến · ${stateLabel}`:'Ngoại tuyến · Ẩn khỏi bản đồ'):'Chưa đồng bộ với LOCA');
 $('online-toggle').textContent=a.online?'Chuyển ngoại tuyến':'Bật trực tuyến';
 const servingBusy=a.controlBusy||[...pending].some(key=>key.startsWith(a.id+':serving'));
 $('online-toggle').disabled=!!state.readonly||servingBusy;$('sync-serving').disabled=!!state.readonly||servingBusy;
 $('serving-state').disabled=!!state.readonly||!a.online||servingBusy;
 if(document.activeElement!==$('serving-state'))$('serving-state').value=a.operatingStatus||'OFFLINE';
 $('serving-hint').textContent=a.operatingStatus==='PAUSED'?'Vẫn hiện trên bản đồ, không nhận yêu cầu mới. Yêu cầu đang xử lý được giữ.':food&&a.operatingStatus==='BUSY'?'Vẫn nhận trong khả năng còn lại; khách được báo quán đông và cần chờ.':a.operatingStatus==='BUSY'?'Hiện trạng thái đang bận trên bản đồ; không nhận yêu cầu mới.':a.online?'Dừng phát vị trí vẫn giữ dịch vụ trực tuyến.':'Bật trực tuyến để hiển thị dịch vụ và phát vị trí.';
 const busy=pending.has(a.id+':start')||pending.has(a.id+':resume');
 $('start').textContent=a.status==='paused'?'Tiếp tục':a.status==='completed'?(a.mode==='stationary'?'Phát lại vị trí':'Chạy lại từ đầu'):a.status==='error'?'Thử lại':a.status==='stopped'?'Chạy tiếp':a.kind==='customer'?'Phát trong phiên':a.mode==='stationary'?'Phát vị trí':'Chạy mô phỏng';
 $('start').disabled=busy||a.controlBusy||(a.kind==='provider'&&!a.online)||['loading','running'].includes(a.status);$('pause').disabled=a.status!=='running'||pending.has(a.id+':pause');$('stop').disabled=!['loading','running','paused'].includes(a.status)||pending.has(a.id+':stop');$('publish-cadence').textContent=a.mode==='stationary'?'':`Phát mỗi ${a.publishIntervalMs / 1000} giây`;
 $('publish-cadence').hidden=a.mode==='stationary'||!a.publishIntervalMs;
 $('speed').disabled=state.readonly||a.mode==='stationary';$('speed').closest('label').hidden=a.mode==='stationary';$('pause').hidden=a.mode==='stationary';$('stop').hidden=a.mode==='stationary';$('fit').disabled=!mapReady;if(state.readonly)for(const id of ['start','pause','stop'])$(id).disabled=true;
 if(![...$('speed').options].some(o=>Number(o.value)===a.speedKmh)){const option=new Option(a.speedKmh+' km/h',String(a.speedKmh));$('speed').add(option);}$('speed').value=String(a.speedKmh);
 const progress=Math.max(0,Math.min(100,Number(a.progress)||0));$('progress').value=progress;$('progress-text').textContent=a.mode==='stationary'?(a.updates?'Đã phát vị trí':'Chưa phát'):Math.round(progress)+'%';
 $('updates').textContent=String(a.updates||0);$('position-text').textContent=a.updates?prettyPoint(a.position):'Chưa phát';$('last-update').textContent=a.lastUpdated?new Date(a.lastUpdated).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit',second:'2-digit'}):'Chưa phát';
 const dwell=a.dwellRemainingSeconds>0?`Đang dừng tại điểm đã đánh dấu · còn ${a.dwellRemainingSeconds} giây.`:'';message('actor-error',a.error||'');
 $('points-heading').textContent=`${a.waypoints.length} điểm theo thứ tự`;
 $('points-note').textContent=a.vehicle==='boat'?'Tàu đi qua các điểm theo thứ tự đã vẽ.':a.mode==='motion'?'Các điểm xác định hướng mô phỏng chuyển động.':'Điểm định hướng không tự động là trạm dừng.';
 $('stop-note').textContent=dwell||(a.stops?.length?`${a.stops.length} điểm dừng tự khai báo; chưa phải dữ liệu trạm được xác minh.`:'Chưa đánh dấu trạm dừng. Không có trạm nào được hệ thống tự xác nhận.');
 if(lastSelected!==a.id){$('points').replaceChildren();a.waypoints.forEach((point,index)=>{const li=document.createElement('li'),number=document.createElement('span'),text=document.createElement('span');number.className='point-index';number.textContent=String(index+1);text.textContent=prettyPoint(point);const stop=a.stops?.find(s=>s.waypointIndex===index);if(stop){const detail=document.createElement('span');detail.className='stop-label';detail.textContent=`${stop.label||'Điểm dừng tự khai báo'} · ${stop.dwellSeconds??0} giây`;text.append(detail);}li.append(number,text);$('points').append(li);});lastSelected=a.id;lastRouteKey='';}
 const hasRoute=Boolean(a.routeCoordinates?.length);
 $('route-caption').textContent=hasRoute?'Tuyến mô phỏng':a.mode==='stationary'?'Điểm cố định':'Điểm định hướng';
 document.querySelector('.line-mark').classList.toggle('waypoint-mark',!hasRoute);
 renderPositionTabs(a);
 safeDrawMap(a);
}
function renderPositionTabs(a){
 const manual=a.positionMode==='manual';
 const switching=pending.has(a.id+':position-mode');
 $('position-tabs').hidden=a.kind!=='provider';
 for(const tab of [$('automatic-tab'),$('manual-tab')]){
  const active=manual===(tab.id==='manual-tab');
  tab.setAttribute('aria-selected',String(active));
  tab.tabIndex=active?0:-1;
  tab.disabled=!connected||!!state.readonly||switching||a.controlBusy;
  $(tab.getAttribute('aria-controls')).hidden=!active;
 }
 const frame=$('position-map');
 const panel=$(manual?'manual-panel':'automatic-panel');
 if(frame.parentElement!==panel){
  if(manual)panel.append(frame);
  else panel.insertBefore(frame,$('automatic-readings'));
  if(mapReady)map.resize();
 }
 $('fit').hidden=manual;
 document.querySelector('.map-caption').hidden=manual;
 const queued=a.manualPosition||pending.has(a.id+':position');
 message('manual-feedback',manual?(a.error||(queued?'Đang chờ cập nhật vị trí…':!a.online?'Bật trực tuyến để kéo marker.':'')):'');
}
function safeDrawMap(a){try{drawMap(a);}catch{mapFailed=true;message('map-error','Chưa cập nhật được lớp bản đồ. Trạng thái và điều khiển vẫn hoạt động.');}}
function drawMap(a){
 if(!mapReady)return;
 if(a.positionMode==='manual'){
  if(manualActorId!==a.id){
   manualMarker?.remove();
   currentMarker?.remove();currentMarker=undefined;
   routeMarkers.forEach(marker=>marker.remove());routeMarkers=[];
   map.getSource('simulation-route').setData({type:'FeatureCollection',features:[]});
   lastRouteKey='';
   manualActorId=a.id;
   dragging=false;
   const point=a.manualPosition??a.position;
   manualMarker=new goongjs.Marker({color:'#142d23'}).setLngLat([point.lng,point.lat]).addTo(map);
   const element=manualMarker.getElement();
   element.setAttribute('aria-label',a.label);
   element.title='Kéo để cập nhật vị trí';
   manualMarker.on('dragstart',()=>{dragging=true;});
   manualMarker.on('dragend',()=>{
    if(manualActorId!==a.id)return;
    dragging=false;
    const {lat,lng}=manualMarker.getLngLat().wrap();
    void positionCommand(a.id,'position',{lat,lng});
   });
   map.jumpTo({center:[point.lng,point.lat],zoom:Math.max(map.getZoom(),15)});
  }
  const updating=pending.has(a.id+':position');
  const draggable=connected&&!state.readonly&&a.online&&!a.controlBusy&&!pending.has(a.id+':position-mode');
  if(manualMarker.isDraggable()!==draggable)manualMarker.setDraggable(draggable);
  manualMarker.getElement().classList.toggle('manual-marker',draggable);
  if(!dragging&&!updating){
   const point=a.manualPosition??a.position;
   manualMarker.setLngLat([point.lng,point.lat]);
  }
  return;
 }
 if(manualMarker){manualMarker.remove();manualMarker=undefined;manualActorId=undefined;dragging=false;}
 const key=JSON.stringify([a.id,a.routeCoordinates]);if(key!==lastRouteKey){const coordinates=a.routeCoordinates||[],data={type:'Feature',properties:{},geometry:{type:'LineString',coordinates:coordinates.length>1?coordinates:[]}};map.getSource('simulation-route').setData(data);routeMarkers.forEach(m=>m.remove());routeMarkers=[];
 const indexes=new Set([0,a.waypoints.length-1,...(a.stops||[]).map(s=>s.waypointIndex)]);for(const index of indexes){const p=a.waypoints[index];if(!p)continue;const el=document.createElement('div');el.className='map-marker';const stop=a.stops?.find(s=>s.waypointIndex===index);el.textContent=stop?.label||'Điểm '+(index+1);routeMarkers.push(new goongjs.Marker({element:el}).setLngLat([p.lng,p.lat]).addTo(map));}
 fitMap(a);lastRouteKey=key;}
 if(a.updates&&a.position){if(!currentMarker)currentMarker=new goongjs.Marker({color:'#142d23'});currentMarker.setLngLat([a.position.lng,a.position.lat]).addTo(map);}else{currentMarker?.remove();currentMarker=undefined;}
}
function fitMap(a=selected()){if(!mapReady||!a?.waypoints.length)return;const bounds=new goongjs.LngLatBounds();a.waypoints.forEach(p=>bounds.extend([p.lng,p.lat]));map.fitBounds(bounds,{padding:55,maxZoom:16,duration:0});}
async function initMap(){
 try{const response=await fetch('/api/map',{cache:'no-store'});if(!response.ok)throw Error();const config=await response.json();if(!window.goongjs||!config.mapTilesKey)throw Error();goongjs.accessToken=config.mapTilesKey;map=new goongjs.Map({container:'map',style:config.styleUrl,center:config.defaultCenter,zoom:config.defaultZoom||13});map.addControl(new goongjs.NavigationControl(),'top-right');map.on('load',()=>{map.addSource('simulation-route',{type:'geojson',data:{type:'FeatureCollection',features:[]}});map.addLayer({id:'simulation-route-line',type:'line',source:'simulation-route',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#117b63','line-width':4}});mapReady=true;mapFailed=false;message('map-error','');if(selected())render();});map.on('error',()=>{mapFailed=true;message('map-error','Bản đồ chưa tải đầy đủ. Có thể điều khiển xe và xem tọa độ; không có đường giả thay thế.');});new ResizeObserver(()=>map.resize()).observe($('map'));}
 catch{mapFailed=true;message('map-error',state?.readonly?'Bản xem trước chưa nạp bản đồ; các nút phát vị trí đang khóa.':'Chưa mở được bản đồ từ API. Danh sách và điều khiển vẫn hoạt động; đường đi chỉ có khi Goong trả kết quả hợp lệ.');}
}
async function load(){if(polling)return;polling=true;const revision=positionRevision;try{const r=await fetch('/api/state',{cache:'no-store'});if(!r.ok)throw Error();const next=await r.json();if(!Array.isArray(next.actors))throw Error();if(revision!==positionRevision)return;state=next;connected=true;message('connection-label','Đã kết nối');message('global-error','');render();}catch{connected=false;render();message('connection-label','Mất kết nối');message('global-error','Chưa tải được trạng thái mới. Kiểm tra tiến trình điều khiển, rồi bấm Làm mới.');for(const id of ['start','pause','stop','speed','online-toggle','serving-state','sync-serving'])$(id).disabled=true;}finally{polling=false;}}
async function positionCommand(id,operation,body){
 if(!state?.csrfToken||!connected)return;
 const key=id+':'+operation;
 if(pending.has(key))return;
 pending.add(key);
 positionRevision++;
 render();
 let failure;
 try{
  const response=await fetch(`/api/actors/${encodeURIComponent(id)}/${operation}`,{
   method:'POST',headers:{'Content-Type':'application/json','X-Control-Token':state.csrfToken},
   body:JSON.stringify(body),signal:AbortSignal.timeout(60000),
  });
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'Chưa cập nhật được chế độ hoặc vị trí');
  state={...state,...result};
 }catch(error){failure=error.message;}
 finally{
  positionRevision++;
  pending.delete(key);
  render();
  if(failure)message(selectedId===id&&selected()?.positionMode==='manual'?'manual-feedback':'global-error',failure);
 }
}
async function command(action,speed){const a=selected();if(!a||!state?.csrfToken)return;const id=a.id,key=id+':'+action;pending.add(key);render();try{const r=await fetch(`/api/actors/${encodeURIComponent(id)}/${speed===undefined?'action':'speed'}`,{method:'POST',headers:{'Content-Type':'application/json','X-Control-Token':state.csrfToken},body:JSON.stringify(speed===undefined?{action}:{speedKmh:speed}),signal:AbortSignal.timeout(180000)});const result=await r.json();if(!r.ok)throw Error(result.error||'Không thực hiện được thao tác');state={...state,...result};render();}catch(error){message('global-error',error.name==='TimeoutError'?'Thao tác chưa có phản hồi. Bấm Làm mới để kiểm tra trạng thái trước khi thử lại.':error.message);}finally{pending.delete(key);render();}}
async function servingCommand(status){
 const a=selected();if(!a||!state?.csrfToken)return;const key=a.id+':serving:'+status;pending.add(key);render();
 try{const r=await fetch(`/api/actors/${encodeURIComponent(a.id)}/serving`,{method:'POST',headers:{'Content-Type':'application/json','X-Control-Token':state.csrfToken},body:JSON.stringify({status}),signal:AbortSignal.timeout(60000)});const result=await r.json();if(!r.ok)throw Error(result.error||'Không cập nhật được trạng thái');state={...state,...result};message('global-error','');}
 catch(error){message('global-error',error.message)}finally{pending.delete(key);render()}
}
$('online-toggle').addEventListener('click',()=>servingCommand(selected()?.online?'OFFLINE':'ONLINE'));
$('serving-state').addEventListener('change',event=>servingCommand(event.target.value));
$('sync-serving').addEventListener('click',()=>servingCommand('SYNC'));
const positionTabs=[$('automatic-tab'),$('manual-tab')];
positionTabs.forEach((tab,index)=>{
 const activate=()=>{
  const a=selected();
  if(a&&!tab.disabled&&tab.getAttribute('aria-selected')!=='true'){
   void positionCommand(a.id,'position-mode',{mode:index===0?'automatic':'manual'}).then(()=>{
    if(selectedId===a.id&&tab.getAttribute('aria-selected')==='true')tab.focus();
   });
  }
 };
 tab.addEventListener('click',activate);
 tab.addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  event.preventDefault();
  positionTabs[event.key==='Home'?0:event.key==='End'?1:1-index].click();
 });
});
$('actor-select').addEventListener('change',event=>{selectedId=event.target.value;render();});
$('start').addEventListener('click',()=>command(selected()?.status==='paused'?'resume':'start'));$('pause').addEventListener('click',()=>command('pause'));$('stop').addEventListener('click',()=>command('stop'));$('speed').addEventListener('change',event=>command('speed',Number(event.target.value)));$('refresh').addEventListener('click',async()=>{await load();if(mapFailed&&!map){await initMap();}else if(map)map.resize();});$('fit').addEventListener('click',()=>fitMap());const tabs=[$('services-tab'),$('requests-tab')];
function selectTab(active, updateUrl=true) {
 for(const tab of tabs) {
  const selected=tab===active;
  tab.setAttribute('aria-selected',String(selected));
  tab.tabIndex=selected?0:-1;
  $(tab.getAttribute('aria-controls')).hidden=!selected;
 }
 if(updateUrl)history.replaceState(null,'',active===tabs[1]?'#yeu-cau':location.pathname+location.search);
 if(active===tabs[0]&&mapReady)requestAnimationFrame(()=>map.resize());
}
tabs.forEach((tab,index)=>{
 tab.addEventListener('click',()=>selectTab(tab));
 tab.addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  event.preventDefault();
  const next=tabs[event.key==='Home'?0:event.key==='End'?1:1-index];
  selectTab(next);
  next.focus();
 });
});
$('actor-search').addEventListener('input',()=>{if(state)updateList();});
compact.addEventListener('change',()=>{if(state)updateList();});
selectTab(location.hash==='#yeu-cau'?tabs[1]:tabs[0],false);
load();
initMap();
setInterval(load,1500);

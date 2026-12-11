<script setup lang="ts">
import { computed, onUnmounted, ref, watch, nextTick } from 'vue';
import { ArrowUp, ArrowLeft, ArrowRight, CornerUpLeft, CornerUpRight, LocateFixed, Route, Check, X, LoaderCircle, MapPin, BellRing, AlertCircle } from 'lucide-vue-next';
import { mapService, type DirectionsResult } from '@/services/map.service';
import { distanceBetween, bearingBetween, routeLength, formatTravelDistance, type Coordinate } from '@/utils/connection-navigation';
const props=defineProps<{session:any}>();
const emit=defineEmits<{(e:'scene',value:any):void;(e:'confirm'):void;(e:'progress',progress:string):void;(e:'cancel',reason:string):void;(e:'share-location'):void;(e:'stop-sharing'):void}>();
const route=ref<DirectionsResult|null>(null), loading=ref(false), routeError=ref(''), following=ref(true), cancelOpen=ref(false), reason=ref('');
const reasonInput=ref<HTMLTextAreaElement|null>(null);
watch(cancelOpen,async open=>{if(open){await nextTick();reasonInput.value?.focus();}});
const now=ref(Date.now()), offset=ref(0);
let generation=0, closed=false, lastFetch=0, fetching=false;
let lastEndpoints:{from:Coordinate;to:Coordinate}|null=null;
const assistance=computed(()=>props.session.request.requestKind==='ASSISTANCE');
const categorySlug=computed(()=>props.session.category?.slug ?? props.session.service?.categorySlug ?? null);
const stage=computed(()=>categorySlug.value==='an-uong'?'READY':(assistance.value || ['di-chuyen','van-tai','di-chuyen-van-tai','sua-chua-cuu-ho'].includes(categorySlug.value))?'ARRIVED':null);
const readyForConfirm=computed(()=>!stage.value || props.session.request?.progress===stage.value);
const isCustomer=computed(()=>props.session.request.customerId===props.session.actorId);
const ownConfirmed=computed(()=>!!(isCustomer.value?props.session.booking?.customerConfirmedAt:props.session.booking?.providerConfirmedAt));
const otherConfirmed=computed(()=>!!(isCustomer.value?props.session.booking?.providerConfirmedAt:props.session.booking?.customerConfirmedAt));
const progressText=computed(()=>props.session.request?.progress==='READY'?'Quán đã xác nhận chuẩn bị xong món.':props.session.request?.progress==='ARRIVED'?(assistance.value?'Người hỗ trợ đã xác nhận đến chỗ khách.':'Tài xế đã xác nhận đến điểm đón.'):'');
const privatePoints=computed(()=>{
  const positions=props.session.positions || {};
  const fresh=(value:any)=>value && Number.isFinite(value.at) && now.value+offset.value-value.at<=30000 ? value.point : null;
  const customer=fresh(positions[props.session.request.customerId]);
  const provider=fresh(Object.entries(positions).find(([id])=>id!==props.session.request.customerId)?.[1]);
  return {customer: customer ? [customer.lng,customer.lat] as Coordinate : null,provider: provider ? [provider.lng,provider.lat] as Coordinate : null};
});
watch(()=>props.session.serverTime,time=>{ if(Number.isFinite(time))offset.value=time-Date.now(); },{immediate:true});
function clearRoute(){route.value=null;}
async function fetchRoute(force=false){
  if(fetching || (!force && Date.now()-lastFetch<10000))return;
  const from=privatePoints.value.provider;
  const to=props.session.request.pickup ? [props.session.request.pickup.lng,props.session.request.pickup.lat] as Coordinate : privatePoints.value.customer;
  if(!from || !to){clearRoute();return;}
  if(!force && route.value && lastEndpoints && distanceBetween(from,lastEndpoints.from)<15 && distanceBetween(to,lastEndpoints.to)<15)return;
  const id=props.session.request.id, g=generation;
  fetching=true;loading.value=true;routeError.value='';lastFetch=Date.now();
  try{
    const result=await mapService.getDirections(from,to,/bike|xe-om|xe ôm/i.test(props.session.service?.name || '')?'bike':'car');
    if(closed || generation!==g || props.session.request.id!==id || !privatePoints.value.provider || distanceBetween(from,privatePoints.value.provider)>60)return;
    if(result && result.coordinates.length>1){route.value=result;lastEndpoints={from:[...from],to:[...to]};}
    else {route.value=null;routeError.value='Chưa tìm được đường đi giữa hai bên.';}
  }catch(e:any){
    if(!closed && generation===g){ routeError.value=e.message || 'Chưa tải được tuyến đường. Kết nối vẫn được giữ.'; }
  }finally{if(generation===g){fetching=false;loading.value=false;}}
}
async function retryRoute(){await fetchRoute(true);}
watch(()=>props.session.request.id,()=>{
  ++generation;fetching=false;lastFetch=0;lastEndpoints=null;clearRoute();following.value=true;cancelOpen.value=false;reason.value='';routeError.value='';
  fetchRoute(true);
},{immediate:true});
watch(()=>JSON.stringify(privatePoints.value),()=>{
  if(!privatePoints.value.provider){generation++;fetching=false;loading.value=false;clearRoute();}
  else fetchRoute();
});
const journey=computed(()=>{
  const r=route.value;if(!r)return null;
  const point=privatePoints.value.provider;if(!point)return null;
  // Keep real GPS as the arrow position; the route is only a visual/navigation estimate.
  let nearest=0,best=Infinity;
  r.coordinates.forEach((p,i)=>{const d=distanceBetween(p,point);if(d<best){nearest=i;best=d;}});
  const remaining=[point,...r.coordinates.slice(Math.min(nearest+1,r.coordinates.length-1))];
  return {point,bearing:bearingBetween(point,remaining[1] || point),remaining,arrived:!!privatePoints.value.customer && distanceBetween(point,privatePoints.value.customer)<20};
});
const remainingMeters=computed(()=>journey.value?routeLength(journey.value.remaining):null);
const remainingSeconds=computed(()=>route.value && remainingMeters.value!==null?Math.ceil(route.value.durationSeconds*remainingMeters.value/Math.max(1,routeLength(route.value.coordinates))):null);
const durationText=computed(()=>remainingSeconds.value===null?'—':remainingSeconds.value<60?'Dưới 1 phút':`${Math.ceil(remainingSeconds.value/60)} phút`);
const nextStep=computed(()=>{
  if(!route.value?.steps?.length || !journey.value)return null;
  const total=routeLength(route.value.coordinates), left=remainingMeters.value ?? total, traveled=total-left;
  let distance=0;
  for(let i=0;i<route.value.steps.length;i++){
    distance+=route.value.steps[i]!.distanceMeters;
    if(distance>traveled+5){
      const next=route.value.steps[i+1];
      return {instruction:next?.instruction || (assistance.value?'Tiếp tục đến chỗ khách':'Tiếp tục đến điểm đón'),maneuver:next?.maneuver || '',ahead:Math.max(0,distance-traveled)};
    }
  }
  return null;
});
const turnIcon=computed(()=>{
  const maneuver=nextStep.value?.maneuver || '';
  return maneuver.includes('sharp-left')?CornerUpLeft:maneuver.includes('sharp-right')?CornerUpRight:maneuver.includes('left')?ArrowLeft:maneuver.includes('right')?ArrowRight:ArrowUp;
});
const nearArrival=computed(()=>remainingMeters.value!==null && remainingMeters.value<25);
const instruction=computed(()=>{
  if(loading.value && !route.value)return 'Đang tìm đường đến điểm gặp';
  if(routeError.value)return 'Chưa có chỉ dẫn đường đi';
  if(!route.value)return privatePoints.value.provider ? 'Đang cập nhật tuyến đường' : 'Đang chờ vị trí của hai bên';
  if(nearArrival.value)return isCustomer.value?(assistance.value?'Người hỗ trợ đã đến gần chỗ khách':'Tài xế đã đến gần điểm đón'):'Bạn đã đến gần khách';
  if(isCustomer.value)return assistance.value?'Chờ tại chỗ cần hỗ trợ':'Chờ tại điểm đón';
  return nextStep.value?.instruction || 'Di chuyển theo tuyến đến khách';
});
const scene=computed(()=>{
  const customer=privatePoints.value.customer;
  const provider=privatePoints.value.provider;
  const own=isCustomer.value?customer:provider, peer=isCustomer.value?provider:customer;
  return {id:props.session.request.id,requestKind:props.session.request.requestKind,own:own || null,peer:peer || null,peerLabel:isCustomer.value?(assistance.value?'Người hỗ trợ':'Tài xế'):'Khách hàng',
    bearing:own && peer ? (isCustomer.value?bearingBetween(own,peer):(journey.value?.bearing ?? bearingBetween(own,peer))):0,
    coordinates:journey.value?.remaining || [],following:following.value};
});
watch(scene,value=>emit('scene',value),{immediate:true});
const clock=setInterval(()=>{now.value=Date.now();if(!fetching && props.session.request.id)fetchRoute();},500);
onUnmounted(()=>{closed=true;generation++;clearInterval(clock);emit('scene',null);});
</script>
<template>
  <section class="connection-navigation" aria-label="Điều hướng ghép nối">
    <header class="guidance-card" :inert="cancelOpen">
      <div class="guidance-icon"><LoaderCircle v-if="loading" :size="32" class="loading-icon"/><MapPin v-else-if="isCustomer || nearArrival" :size="32"/><component v-else :is="turnIcon" :size="32"/></div>
      <div class="guidance-copy"><p class="role-label">{{ isCustomer ? (assistance?'Người hỗ trợ đang đến':'Tài xế đang đến') : (assistance?'Đến chỗ khách':'Đến đón khách') }}</p><h1>{{ instruction }}</h1>
        <p v-if="!isCustomer && nextStep && !nearArrival">{{ formatTravelDistance(nextStep.ahead) }} đến hướng tiếp theo</p>
      </div>
    </header>
    <div class="navigation-view-controls" :inert="cancelOpen">
      <button type="button" @click="following=!following" :aria-pressed="following"><LocateFixed v-if="!following" :size="20"/><Route v-else :size="20"/>{{ following?'Xem toàn tuyến':'Bám vị trí của tôi' }}</button>
    </div>
    <footer class="navigation-dock" :inert="cancelOpen">
      <p v-if="!session.online" class="sync-message" role="status">Mất kết nối cập nhật. Phiên ghép nối vẫn được giữ.</p>
      <p v-if="routeError" class="sync-message" role="status">{{ routeError }} <button class="text-action" @click="retryRoute">Thử lại tuyến</button></p>
      <p v-if="!route && !loading" class="sync-message">Bật chia sẻ vị trí để hai bên tìm đến nhau. <button class="text-action" @click="emit('share-location')">Chia sẻ vị trí</button></p>
      <button v-if="session.gpsSharing" class="text-action" @click="emit('stop-sharing')">Dừng chia sẻ vị trí</button>
      <div class="trip-overview"><div><strong>{{ durationText }}</strong><span>{{ remainingMeters===null?'Chưa có khoảng cách':formatTravelDistance(remainingMeters) }} · {{ isCustomer?(assistance?'Người hỗ trợ đến bạn':'Tài xế đến bạn'):'Đến khách hàng' }}</span></div><span class="connection-state"><Check :size="14" />{{assistance?'Đã nhận yêu cầu hỗ trợ':'Đã nhận chuyến'}}</span></div>
      <div v-if="progressText" class="confirmation-highlight" role="status"><BellRing :size="16" class="highlight-icon"/><span>{{ progressText }}</span></div>
      <div v-if="otherConfirmed && !ownConfirmed" class="confirmation-highlight" role="status"><Check :size="16" class="highlight-icon"/><span>Bên còn lại đã xác nhận gặp bạn.</span></div>
      <div v-if="session.error" class="error-banner" role="alert"><AlertCircle :size="16" class="error-icon"/><span>{{ session.error }}</span></div>
      <p v-if="!readyForConfirm && isCustomer" class="confirmation-copy" role="status">{{ stage === 'READY' ? 'Đang chờ quán xác nhận chuẩn bị xong món.' : assistance ? 'Đang chờ người hỗ trợ xác nhận đã đến chỗ khách.' : 'Đang chờ tài xế xác nhận đã đến điểm đón.' }}</p>
      <p v-else-if="ownConfirmed" class="confirmation-copy" role="status">Bạn đã xác nhận. Đang chờ bên còn lại xác nhận đã gặp.</p>
      <p v-else-if="readyForConfirm" class="confirmation-copy">Chỉ xác nhận khi hai bên đã gặp nhau.</p>
      <div class="navigation-actions">
        <button v-if="!readyForConfirm && !isCustomer && stage" class="confirm-button" :disabled="session.busy" @click="emit('progress', stage)">{{ stage === 'READY' ? 'Đã chuẩn bị xong món' : (assistance ? 'Đã đến chỗ khách' : 'Đã đến điểm đón') }}</button>
        <button v-if="readyForConfirm" class="confirm-button" :disabled="session.busy || ownConfirmed" @click="emit('confirm')"><Check :size="20"/>{{ ownConfirmed?'Đã xác nhận gặp':'Xác nhận đã gặp nhau' }}</button>
        <button class="cancel-button" :disabled="session.busy" @click="cancelOpen=true"><X :size="18"/>Hủy kết nối</button>
      </div>
    </footer>
    <div v-if="cancelOpen" class="cancel-backdrop"><form class="cancel-dialog" @keydown.esc="cancelOpen=false" role="dialog" aria-modal="true" aria-label="Hủy kết nối" @submit.prevent="reason.trim() && emit('cancel',reason.trim())"><h2>Hủy kết nối?</h2><p v-if="session.error" role="alert">{{ session.error }}</p><label>Lý do hủy<textarea ref="reasonInput" v-model="reason" required maxlength="1000" placeholder="Cho bên còn lại biết lý do"/></label><p>Hủy sẽ kết thúc kết nối và chia sẻ vị trí của phiên.</p><div class="navigation-actions"><button type="button" @click="cancelOpen=false">Tiếp tục kết nối</button><button class="confirm-button" :disabled="session.busy || !reason.trim()">Xác nhận hủy</button></div></form></div>
  </section>
</template>
<style scoped>
.connection-navigation { position:absolute; inset:0; z-index:60; pointer-events:none; color:var(--text-main); }
.guidance-card { position:absolute; top:24px; left:50%; transform:translateX(-50%); display:flex; align-items:center; gap:16px; width:min(520px,calc(100% - 32px)); padding:16px; background:var(--bg-surface); border-radius:var(--radius-md); box-shadow:var(--shadow-dropdown); pointer-events:auto; }
.guidance-icon { display:grid; place-items:center; flex-shrink:0; width:64px; height:64px; border-radius:var(--radius-md); background:var(--color-primary-subtle); color:var(--text-main); }
.guidance-copy { min-width:0; }.role-label { color:var(--text-muted); font-size:12px; margin-bottom:4px; }h1 { font-size:20px; line-height:1.4; font-weight:700; overflow-wrap:anywhere; }.guidance-copy p:not(.role-label) { font-size:12px; margin-top:8px; }.simulation-label { color:var(--text-muted); }
.navigation-view-controls { position:absolute; top:45%; right:16px; pointer-events:auto; }button { display:inline-flex; align-items:center; justify-content:center; gap:8px; min-height:48px; padding:12px 16px; background:var(--bg-surface-subtle); border-radius:var(--radius-sm); font-size:14px; font-weight:600; cursor:pointer; }.navigation-view-controls button { background:var(--bg-surface); box-shadow:var(--shadow-card); }button:disabled { opacity:.5; cursor:not-allowed; }button:focus-visible,textarea:focus-visible { outline:2px solid var(--color-primary-hover); outline-offset:2px; }
.navigation-dock { position:absolute; bottom:24px; left:50%; transform:translateX(-50%); width:min(520px,calc(100% - 32px)); padding:16px; border-radius:var(--radius-md); background:var(--bg-surface); box-shadow:var(--shadow-dropdown); pointer-events:auto; max-height:45dvh; overflow-y:auto; }.trip-overview { display:flex; justify-content:space-between; align-items:center; gap:16px; }.trip-overview strong { display:block; font-size:24px; font-weight:700; }.trip-overview span,.connection-state { font-size:12px; color:var(--text-muted); }.trip-overview div>span { display:block; margin-top:4px; }.confirmation-copy { font-size:12px; color:var(--text-muted); margin:12px 0; }.confirmation-highlight { display:flex; align-items:flex-start; gap:8px; margin:12px 0; padding:11px 12px; border-radius:var(--radius-sm); background:#e6f7f2; background:color-mix(in srgb,var(--color-primary) 14%,var(--bg-surface)); border:1.5px solid color-mix(in srgb,var(--color-primary) 42%,transparent); border-left:5px solid var(--color-primary); color:var(--text-main); font-size:13.5px; font-weight:700; }.highlight-icon { flex:none; margin-top:1px; color:var(--color-primary); }.error-banner { display:flex; align-items:flex-start; gap:8px; margin:12px 0; padding:10px 12px; border-radius:var(--radius-sm); background:color-mix(in srgb,#dc2626 10%,var(--bg-surface)); border:1.5px solid color-mix(in srgb,#dc2626 40%,transparent); border-left:4px solid #dc2626; color:#991b1b; font-size:13px; font-weight:600; }.error-icon { flex:none; margin-top:2px; color:#dc2626; }.navigation-actions { display:flex; gap:8px; flex-wrap:wrap; }.confirm-button { background:var(--color-primary); color:white; flex:1; }.cancel-button { color:var(--text-main); }.sync-message { font-size:14px; line-height:1.5; margin-bottom:12px; }.text-action { min-height:44px; padding:4px 8px; background:transparent; text-decoration:underline; }.loading-icon { animation:connection-spin 1.5s linear infinite; }@keyframes connection-spin { to { transform:rotate(360deg); } }
.cancel-backdrop { position:absolute; inset:0; background:var(--bg-app); display:grid; place-items:center; padding:16px; pointer-events:auto; }.cancel-dialog { width:min(440px,100%); padding:24px; background:var(--bg-surface); border-radius:var(--radius-md); box-shadow:var(--shadow-dropdown); }.cancel-dialog h2 { font-size:20px; font-weight:600; }.cancel-dialog label { display:block; font-size:14px; margin:16px 0; }.cancel-dialog textarea { width:100%; min-height:96px; margin-top:8px; padding:12px; background:var(--bg-app); color:var(--text-main); border-radius:var(--radius-sm); }.cancel-dialog p { font-size:14px; margin-bottom:16px; }
@media(max-width:640px) { .guidance-card { top:16px; padding:12px; gap:12px; }.guidance-icon { width:48px; height:48px; }h1 { font-size:18px; }.navigation-dock { bottom:16px; }.navigation-view-controls { right:16px; top:40%; }.navigation-view-controls button { font-size:12px; padding:8px 12px; }.navigation-actions .confirm-button { flex-basis:100%; }.cancel-button { width:100%; } }
@media(prefers-reduced-motion:reduce) { .loading-icon { animation:none; } }
</style>

<script setup lang="ts">
import ConnectionFeedback from "./ConnectionFeedback.vue";
import { computed, ref, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { Truck, X, ArrowLeft, PackageCheck, Flag, RefreshCw, MessageCircle } from 'lucide-vue-next'
import { useAuthStore } from '../../store/auth'
import { ApiError } from '../../services/api'
import { accountLocation } from '../../services/account-location.service'
import { serviceApiService } from '../../services/service.service'
import { trackingSocketService } from '../../services/tracking.socket'
import { localConnections as client } from '../../services/local-connections'
import { connectionLabel, type ConnectionEvent, type LocalConnection, type AvailableConnectionService } from '../../../../../packages/connections/src/model'
import ConnectionChatRoom from './ConnectionChatRoom.vue'
import OfferReviewDialog from './OfferReviewDialog.vue'
import DeliveryReasonDialog from './DeliveryReasonDialog.vue'
import {responseDuration,responseSeconds} from '../../utils/delivery-presentation'
import RequestCountdown from './RequestCountdown.vue'
import DeliveryAddressField from './DeliveryAddressField.vue'
import {mapService,type DirectionsResult} from '../../services/map.service'
import {deliveryEstimate,deliveryPrice,deliveryTariff,type DeliveryEstimate} from '../../utils/delivery-estimate'
import '../styles/request-status.css'
import {localRequestStatus,requestStatusTone} from '../../utils/request-hub'
import {canUseDeliveryChat,unreadChat,markChatRead} from '../../utils/connection-chat'
import {subscribeConnectionUpdates} from '../../services/connection-updates'
import type { HubRequest } from '../../utils/request-hub'
import {publicDeliveryMarkers} from '../../utils/public-delivery-markers'
import type {LinkedDeliveryPrefill} from '../../utils/linked-delivery'
import {toastError} from '../../utils/toast'
import { toFallbackMapService, type ConnectionMapFocus } from '../../utils/connection-map-focus'
type Point = {lat:number;lng:number}
type GpsFix = Point & {accuracy:number;capturedAt:number}
const props=defineProps<{embedded?:boolean;showClose?:boolean;currentLocation?:Point|null;directService?:string;serviceLocations?:Array<{id:string;latitude:number;longitude:number}>}>()
const emit=defineEmits<{(e:'public-requests',markers:any[]):void;(e:'draft-unavailable',service:{id:string;name:string}):void;(e:'chat-state',open:boolean):void;(e:'chat-close'):void;(e:'close'):void;(e:'ended',id:string):void;(e:'panel-state',v:boolean):void;(e:'pick-point',v:'pickup'|'dropoff'|null):void;(e:'points',v:any[]):void;(e:'hub-requests',v:HubRequest[]):void;(e:'hub-focus',v:string):void;(e:'focus',v:Point):void;(e:'session-id',v:string):void;(e:'routes',v:any[]):void;(e:'route-summary',v:{point:[number,number];text:string}|null):void;(e:'courier-gps',v:{fix:GpsFix|null;status:'live'|'approximate'|'last-known'}|null):void;(e:'map-focus',v:ConnectionMapFocus|null):void}>()
const auth=useAuthStore(),opened=ref(false),creating=ref(false),busy=ref(false),error=ref(''),loadError=ref(''),showStepErrors=ref(false)
const step=ref(1),pickupAddress=ref(''),dropoffAddress=ref(''),approachData=ref<DirectionsResult|null>(null),routeData=ref<DirectionsResult|null>(null),routeLoading=ref(false),routeError=ref(''),reference=ref<DeliveryEstimate|null>(null),now=ref(Date.now())
watch([error, routeError, loadError], ([e, re, le]) => {
  const m = e || re || le
  if (m) toastError(m)
})
const deliveryPolicy = ref({ directSeconds: 60, publicShortMinutes: 5, publicMediumMinutes: 10, publicLongMinutes: 15 })
const publicDurations = computed(() => [
  deliveryPolicy.value.publicShortMinutes, deliveryPolicy.value.publicMediumMinutes, deliveryPolicy.value.publicLongMinutes,
].map(minutes => minutes * 60))
const publicDuration = ref(publicDurations.value[0]!)
const secondsTotal=computed(()=>selected.value?responseDuration(selected.value.createdAt,selected.value.expiresAt):60)
const secondsLeft=computed(()=>selected.value?.status==='PENDING'?responseSeconds(selected.value.createdAt,selected.value.expiresAt,now.value):null)

const pickup=ref<Point|null>(null),dropoff=ref<Point|null>(null),picking=ref<'pickup'|'dropoff'|null>(null)
const summary=ref(''),terms=ref(''),serviceId=ref(''),linkedPreorderId=ref(''),linkedPreorderLabel=ref(''),offerService=ref(''),offerTerms=ref(''),reason=ref(''),confirmAction=ref('')
const sessions=ref<LocalConnection[]>([]),available=ref<AvailableConnectionService[]>([]),discoveries=ref<LocalConnection[]>([]),selected=ref<LocalConnection|null>(null)
const listActor=ref<string>()
const editDraft=ref<{id:string;version:number}|null>(null)
watch([sessions,discoveries,listActor,selected,now,()=>auth.user?.id,()=>auth.isAuthenticated],()=>{
 emit('public-requests',publicDeliveryMarkers([...(listActor.value===auth.user?.id?[...sessions.value,...discoveries.value]:[]),...(selected.value&&selected.value.customerId===auth.user?.id?[selected.value]:[])],auth.isAuthenticated?auth.user?.id:undefined,now.value))
},{deep:true,immediate:true})
const previewServiceId=ref('')
const previewService=computed(()=>selected.value?.status==='PENDING'&&selected.value.offers.some(offer=>offer.serviceId===previewServiceId.value&&offer.status==='PENDING')?available.value.find(service=>service.id===previewServiceId.value):undefined)
function hasSharedLocation(service?:{latitude?:number|null;longitude?:number|null}){
 return Number.isFinite(service?.latitude)&&Number.isFinite(service?.longitude)
}
function serviceLocation(service?:AvailableConnectionService){
 // Unselected public offers use only the location explicitly shared with that offer.
 if(customer.value&&previewServiceId.value&&!selected.value?.serviceId)return service
 const nearby=props.serviceLocations?.find(point=>point.id===service?.id)
 return hasSharedLocation(nearby)?nearby:service
}
function previewOfferLocation(id:string){
 previewServiceId.value=id
 const service=previewService.value
 if(hasSharedLocation(service))emit('focus',{lat:service!.latitude!,lng:service!.longitude!})
}
const couriers=computed(()=>available.value.filter(s=>s.enabledModules.includes('delivery')))
const selectedTariff=computed(()=>deliveryTariff(available.value.find(s=>s.id===(creating.value?serviceId.value:selected.value?.serviceId))?.connectionDetails))
function offerEstimate(id:string){return routeData.value?deliveryEstimate(routeData.value.distanceMeters,routeData.value.durationSeconds,available.value.find(s=>s.id===id)?.connectionDetails):null}
const myBusy=computed(()=>couriers.value.some(s=>s.ownerId===auth.user?.id&&s.busy))
const customer=computed(()=>selected.value?.customerId===auth.user?.id)
const canEditPublic=computed(()=>auth.isAuthenticated&&customer.value&&selected.value?.status==='PENDING'&&!selected.value.serviceId&&!selected.value.providerId&&!selected.value.offers.some(offer=>offer.status==='SELECTED')&&Date.parse(selected.value.expiresAt||'')>now.value)
const editConflict=computed(()=>!!editDraft.value&&(!canEditPublic.value||selected.value?.id!==editDraft.value.id||selected.value?.version!==editDraft.value.version))
const ownCouriers=computed(()=>couriers.value.filter(s=>s.ownerId===auth.user?.id))
const canComposeOffer=computed(()=>!!selected.value&&selected.value.status==='PENDING'&&!selected.value.serviceId&&!customer.value&&ownCouriers.value.length>0&&!selected.value.offers.some(offer=>offer.providerId===auth.user?.id&&offer.status==='PENDING'))
watch(canComposeOffer,show=>{if(show&&ownCouriers.value.length===1)offerService.value=ownCouriers.value[0]!.id})
let pendingCommand:{signature:string;key:string;body:Record<string,unknown>}|null=null
let handoffLocationRequest: AbortController | undefined
const checkingHandoff = ref(false)
const connectionOnly=computed(()=>selected.value?.details.workflow==='CONNECTION_ONLY')
const detailTab=ref('agreement'),chatVerified=ref(false),refreshing=ref(false),lastRefreshed=ref(''),readTick=ref(0)
const canChat=computed(()=>auth.isAuthenticated&&canUseDeliveryChat(selected.value,auth.user?.id))
const chatMode=computed(()=>opened.value&&canChat.value&&detailTab.value==='chat')
const chatEntry=ref<HTMLButtonElement|null>(null)
const chatPeer=computed(()=>provider.value?'Khách hàng':available.value.find(s=>s.id===selected.value?.serviceId)?.name||'Dịch vụ nhận yêu cầu')
watch(chatMode,value=>emit('chat-state',value),{flush:'sync',immediate:true})
function setChatOpen(open:boolean){detailTab.value=open?'chat':'agreement';if(!open){events.value=[];chatVerified.value=false}}
function backToConnection(){setChatOpen(false);emit('chat-close');void nextTick(()=>chatEntry.value?.focus?.())}

let loadSerial=0,detailSerial=0,channelEpoch=0
const selectedUnread=computed(()=>{void readTick.value;return selected.value?unreadChat(selected.value,auth.user?.id||''):0})
const privatePositions=ref<{actorId:string;lat:number;lng:number;updatedAt:string}[]>([])
const events=ref<ConnectionEvent[]>([]),messageText=ref(''),reportSent=ref(false),reviewOffer=ref('')
const confirmDeadline=computed(()=>{
 const deadline=selected.value?.details.confirmBy
 const date=typeof deadline==='string'?Date.parse(deadline):NaN
 return Number.isFinite(date)?new Date(date).toLocaleString('vi-VN'):''
})
const serviceContact=computed(()=>selected.value?.details.serviceContact as {name?:string;phone?:string}|undefined)
const reviewedOffer=computed(()=>selected.value?.status==='PENDING'&&(secondsLeft.value??0)>0
 ?selected.value.offers.find(offer=>offer.id===reviewOffer.value&&offer.status==='PENDING'):undefined)
const messages=computed(()=>events.value.filter(e=>e.type==='message'))
const provider=computed(()=>selected.value?.providerId===auth.user?.id)
const terminationBanner = computed(() => {
  const s = selected.value
  if (!s) return null
  const storeName = available.value.find(v => v.id === s.serviceId)?.name || 'Dịch vụ vận chuyển'
  const endedByEndReason = s.status === 'COMPLETED' && (s.details.endedBy || s.details.endReason)
  if (!['CANCELLED', 'REJECTED', 'NEEDS_RESOLUTION'].includes(s.status) && !endedByEndReason) return null
  const expired = Boolean(s.expiredAt || (s.cancellationReason && ['Dịch vụ không phản hồi', 'Hết thời hạn công khai'].includes(s.cancellationReason)))
  if (expired) {
    return {
      tone: 'is-expired',
      title: 'Yêu cầu đã hết hạn',
      stage: 'Hết thời gian phản hồi',
      actorLabel: 'Hệ thống (Hết thời hạn)',
      reason: s.cancellationReason || 'Chưa nhận được phản hồi trong thời hạn quy định.',
    }
  }
  if (s.status === 'REJECTED') {
    const actorId = (s.details.rejectedBy as string | undefined) || s.providerId
    const actorLabel = actorId === auth.user?.id ? `Bạn (${storeName})` : storeName
    return {
      tone: 'is-rejected',
      title: 'Dịch vụ đã từ chối yêu cầu',
      stage: 'Từ chối trước khi kết nối',
      actorLabel,
      reason: (s.details.rejectionReason as string | undefined) || s.cancellationReason || 'Nhà cung cấp chưa thể nhận yêu cầu này.',
    }
  }
  if (endedByEndReason) {
    const actorId = s.details.endedBy as string | undefined
    const actorLabel = actorId === s.customerId
      ? (customer.value ? 'Bạn (Khách hàng)' : 'Khách hàng')
      : actorId ? (provider.value ? `Bạn (${storeName})` : storeName) : 'Bên tham gia kết nối'
    return {
      tone: 'is-cancelled',
      title: 'Kết nối đã kết thúc sớm',
      stage: 'Kết thúc sau khi đã kết nối',
      actorLabel,
      reason: String(s.details.endReason || 'Đã kết thúc kết nối'),
    }
  }
  const actorId = (s.details.cancelledBy as string | undefined) || events.value.slice().reverse().find(e => e.type === 'cancel')?.actorId
  const afterConnection = Boolean(s.details.cancelledAfterConnection ?? (s.status === 'NEEDS_RESOLUTION' || !!s.providerId && actorId && actorId !== s.customerId))
  const actorLabel = actorId === s.customerId || (!actorId && !afterConnection)
    ? (customer.value ? 'Bạn (Khách hàng)' : 'Khách hàng')
    : actorId ? (provider.value ? `Bạn (${storeName})` : storeName) : storeName
  const reasonText =
    s.cancellationReason?.trim() ||
    (s.details.cancellationReason as string | undefined)?.trim() ||
    String((events.value.slice().reverse().find(e => e.type === 'cancel')?.data as any)?.reason || '').trim() ||
    (afterConnection ? 'Đã hủy sau khi kết nối được thiết lập.' : 'Khách hàng chủ động hủy yêu cầu (không còn nhu cầu).')
  return {
    tone: 'is-cancelled',
    title: s.status === 'NEEDS_RESOLUTION' ? 'Yêu cầu hủy sau khi đã lấy hàng' : 'Thông tin hủy yêu cầu',
    stage: afterConnection ? 'Hủy sau khi đã kết nối' : 'Hủy trước khi kết nối',
    actorLabel,
    reason: reasonText,
  }
})
const activeDeliveryStatuses=['ACCEPTED','PICKED_UP']
const handoffClock = new Intl.DateTimeFormat('vi-VN', {timeZone:'Asia/Ho_Chi_Minh', hour:'2-digit', minute:'2-digit'})
const handoffDate = new Intl.DateTimeFormat('vi-VN', {timeZone:'Asia/Ho_Chi_Minh', day:'2-digit', month:'2-digit', year:'numeric'})
function handoffTime(...values: unknown[]) {
  const timestamp = values.find((value): value is string =>
    typeof value === 'string' && Number.isFinite(Date.parse(value)))
  if (!timestamp) return null
  const date = new Date(timestamp)
  return {timestamp, label: `${handoffClock.format(date)} · ${handoffDate.format(date)}`}
}
const handoffTimes = computed(() => {
  const details = selected.value?.details
  return {
    pickup: handoffTime(details?.pickedUpAt, (details?.pickupCheck as {checkedAt?: string}|undefined)?.checkedAt,
      events.value.find(event => event.type === 'pickedUp')?.createdAt),
    dropoff: handoffTime(details?.deliveredAt, (details?.deliveryCheck as {checkedAt?: string}|undefined)?.checkedAt,
      events.value.find(event => event.type === 'delivered')?.createdAt),
  }
})
const pickupComplete = computed(() => {
  const session = creating.value ? null : selected.value
  return !!session && (session.status === 'PICKED_UP' || session.status === 'DELIVERED' ||
    !!handoffTimes.value.pickup || !!handoffTimes.value.dropoff)
})
const delivering = computed(() => opened.value && !creating.value && selected.value?.status === 'PICKED_UP')
const ownDeliveryId = computed(() => auth.isAuthenticated && delivering.value && provider.value ? selected.value?.id : undefined)
const courierGpsEnabled = ref(false)
const courierGpsError = ref('')
const courierGpsFix = ref<GpsFix|null>(null)
const courierGpsMaxAge = 30_000
const recentCourierGps = computed(() => {
  const fix = courierGpsFix.value
  return courierGpsEnabled.value && fix && now.value - fix.capturedAt < courierGpsMaxAge ? fix : null
})
const freshCourierGps = computed(() => {
  const fix = recentCourierGps.value
  return fix && fix.accuracy <= 100 ? fix : null
})

function enableCourierGps() {
  if (!ownDeliveryId.value) return
  courierGpsError.value = ''
  courierGpsEnabled.value = true
}

watch(ownDeliveryId, (id, _, onCleanup) => {
  courierGpsEnabled.value = false
  courierGpsFix.value = null
  courierGpsError.value = ''
  if (!id) return
  let active = true
  onCleanup(() => { active = false })
  // Resume a previously granted permission. First-time access starts from the GPS button.
  void globalThis.navigator?.permissions?.query({name:'geolocation'}).then(permission => {
    if (active && permission.state === 'granted') enableCourierGps()
  }).catch(() => {})
})
watch([ownDeliveryId, courierGpsEnabled], ([id, enabled], _, onCleanup) => {
  if (!id || !enabled) return
  const gps = globalThis.navigator?.geolocation
  if (!gps) {
    courierGpsError.value = 'Thiết bị không hỗ trợ định vị.'
    courierGpsEnabled.value = false
    return
  }

  let active = true
  let watchId: number | undefined
  let latest: GpsFix | null = null
  let submittedAt = 0
  let saving = false
  async function publishFix() {
    if (!latest || latest.accuracy > 100 || latest.capturedAt <= submittedAt || saving) return
    const sample = latest
    saving = true
    submittedAt = sample.capturedAt
    try {
      const resolved = await accountLocation.save(sample)
      if (active && resolved?.source === 'gps') {
        courierGpsFix.value = resolved
        courierGpsError.value = ''
        if (ownDeliveryId.value && typeof client.position === 'function') {
          await Promise.resolve(client.position(ownDeliveryId.value, { lat: resolved.lat, lng: resolved.lng })).catch(() => {})
        }
      }
    } catch {
      if (active) courierGpsError.value = 'Chưa đồng bộ được GPS. Đang thử lại.'
      submittedAt = 0
    } finally {
      saving = false
    }
  }
  const timer = setInterval(() => void publishFix(), 4000)
  onCleanup(() => {
    active = false
    clearInterval(timer)
    if (watchId !== undefined) gps.clearWatch(watchId)
    if (id && typeof client.stopPosition === 'function') void Promise.resolve(client.stopPosition(id)).catch(() => {})
  })
  watchId = gps.watchPosition(({coords, timestamp}) => {
    const {latitude:lat, longitude:lng, accuracy} = coords
    if (!active || ![lat,lng,accuracy,timestamp].every(Number.isFinite) ||
      Math.abs(lat) > 90 || Math.abs(lng) > 180 || accuracy < 0 ||
      Math.abs(Date.now() - timestamp) >= courierGpsMaxAge || (latest && timestamp < latest.capturedAt)) return
    latest = {lat,lng,accuracy,capturedAt:timestamp}
    if (accuracy > 100 && !recentCourierGps.value) courierGpsError.value = 'GPS chưa đủ chính xác để cập nhật vị trí.'
    if (!recentCourierGps.value) void publishFix()
  }, error => {
    if (!active) return
    if (error.code === 1) {
      courierGpsError.value = 'Hãy cho phép trình duyệt truy cập vị trí rồi thử lại.'
      courierGpsEnabled.value = false
    } else {
      courierGpsError.value = 'Chưa lấy được GPS. Hãy kiểm tra định vị của thiết bị.'
    }
  }, {enableHighAccuracy:true, maximumAge:0, timeout:15_000})
})
watch([ownDeliveryId, recentCourierGps], ([id, recent]) => {
  emit('courier-gps', id ? {fix: recent, status:recent ? 'live' : 'last-known'} : null)
})

const courier = computed(() => {
  if (!delivering.value) return null
  if (provider.value) return freshCourierGps.value ?? props.currentLocation ?? null
  return canChat.value ? privatePositions.value[0] ?? null : null
})
const terminal=new Set(['COMPLETED','CANCELLED','REJECTED','RESOLVED'])
function adoptDetail(detail:{session:LocalConnection;events?:ConnectionEvent[]},id:string){
 if(!opened.value||detail.session.id!==id||selected.value?.id!==id||detail.session.version<selected.value.version)return;
 const active=canUseDeliveryChat(detail.session,auth.user?.id);
 if(!active){detailTab.value="agreement";messageText.value=""}
 const nextEvents=(detail.events||[]).filter(e=>active||e.type!=='message');
 selected.value={...detail.session,...(active?{chat:{incomingCount:nextEvents.filter(e=>e.type==='message'&&e.actorId!==auth.user?.id).length}}:{})};
 events.value=nextEvents;chatVerified.value=active;
 if(active&&opened.value&&detailTab.value==='chat'&&!document.hidden){markChatRead(selected.value,auth.user?.id||'');readTick.value++}
}
watch(()=>[selected.value?.id,selected.value?.status],(value,old)=>{
 if(value[0]!==old?.[0]||value[1]!==old?.[1])confirmAction.value=''
 if(value[0]===old?.[0]&&activeDeliveryStatuses.includes(old?.[1]||'')&&['DELIVERED','COMPLETED'].includes(value[1]||'')){
  privatePositions.value=[];events.value=[];messageText.value='';pendingCommand=null;chatVerified.value=false;detailTab.value='agreement';confirmAction.value='';reviewOffer.value='';if(value[1]==='COMPLETED')emit('ended',selected.value!.id)
 }
},{flush:'sync'})
watch(detailTab,tab=>{if(tab==='chat'){chatVerified.value=false;void load()}})
function invalidateChat(){channelEpoch++;privatePositions.value=[];chatVerified.value=false;events.value=[];void load()}
function visibilityRefresh(){if(document.hidden){privatePositions.value=[];chatVerified.value=false;events.value=[]}else invalidateChat()}
let stopUpdates:(()=>void)|undefined
watch(()=>auth.accessToken,token=>{stopUpdates?.();if(token)stopUpdates=subscribeConnectionUpdates(token,invalidateChat,()=>{privatePositions.value=[];chatVerified.value=false;events.value=[]})},{immediate:true})

function movePoint(event:{field:'pickup'|'dropoff';point:Point}){if(!creating.value)return;if(event.field==='pickup')pickup.value={lat:event.point.lat,lng:event.point.lng};else dropoff.value={lat:event.point.lat,lng:event.point.lng}}
function nextStep(){
 showStepErrors.value = true
 error.value = ''
 if(step.value===1&&(!pickup.value||!dropoff.value)){error.value='Chọn đủ điểm lấy và điểm giao.';return}
 if(step.value===1&&pickup.value!.lat===dropoff.value!.lat&&pickup.value!.lng===dropoff.value!.lng){error.value='Hai điểm cần khác nhau.';return}
 if(step.value===2&&(!summary.value.trim()||!terms.value.trim())){error.value='Nhập hàng cần giao và ghi chú.';return}
 showStepErrors.value = false
 step.value=Math.min(3,step.value+1)
}
let routeGeneration=0,routeTimer:ReturnType<typeof setTimeout>|undefined
const routeCache=new Map<string,DirectionsResult>()
const approachCache=new Map<string,DirectionsResult>()
let lastRoutePairKey=''
function activeRouteService(){
  return available.value.find(s=>s.id===(creating.value?serviceId.value:selected.value?.serviceId))
    ||(!creating.value&&!selected.value?.serviceId?(customer.value?previewService.value:ownCouriers.value.find(s=>s.id===offerService.value)||ownCouriers.value[0]):undefined)
}
watch(()=>{
  const d=creating.value?{pickup:pickup.value,dropoff:dropoff.value}:selected.value?.details
  const service=activeRouteService()
  const origin=pickupComplete.value?null:serviceLocation(service)
  const originCoords=origin&&typeof origin.latitude==='number'&&typeof origin.longitude==='number'&&Number.isFinite(origin.latitude)&&Number.isFinite(origin.longitude)
    ?[Number(origin.latitude.toFixed(5)),Number(origin.longitude.toFixed(5))]
    :null
  return JSON.stringify([
    opened.value,
    d?.pickup?[d.pickup.lat,d.pickup.lng]:null,
    d?.dropoff?[d.dropoff.lat,d.dropoff.lng]:null,
    pickupComplete.value,
    service?.id??null,
    service?.connectionDetails??null,
    originCoords,
    selected.value?.acceptedTerms??null,
  ])
},()=>{
 const g=++routeGeneration;clearTimeout(routeTimer);routeError.value='';routeLoading.value=false
 const d=creating.value?{pickup:pickup.value,dropoff:dropoff.value}:selected.value?.details
 const a=d?.pickup,b=d?.dropoff
 if (!opened.value || !a || !b) {
   lastRoutePairKey=''
   routeData.value=null;approachData.value=null;reference.value=null
   emit('routes', [])
   emit('route-summary', null)
   return
 }
 const key=JSON.stringify([a.lat,a.lng,b.lat,b.lng])
 const pairChanged=key!==lastRoutePairKey
 const includeApproach = !pickupComplete.value
 const updateRoute = async () => {try{let r=routeCache.get(key);if(!r){r=await mapService.getDirections([a.lng,a.lat],[b.lng,b.lat],'bike')||undefined;if(!r||r.coordinates.length<2)throw Error('Không tìm được tuyến phù hợp');routeCache.set(key,r)}if(g!==routeGeneration)return;routeData.value=r;lastRoutePairKey=key
 const service=activeRouteService();const snapshot=selected.value?.details.estimate as DeliveryEstimate|undefined
 reference.value=service?.connectionDetails?deliveryEstimate(r.distanceMeters,r.durationSeconds,service.connectionDetails):(snapshot||deliveryEstimate(r.distanceMeters,r.durationSeconds,undefined))
 const origin=serviceLocation(service);let approach:DirectionsResult|null=null;if(includeApproach&&origin&&typeof origin.latitude==='number'&&typeof origin.longitude==='number'&&Number.isFinite(origin.latitude)&&Number.isFinite(origin.longitude)){const aKey=JSON.stringify([Number(origin.latitude.toFixed(5)),Number(origin.longitude.toFixed(5)),a.lat,a.lng]);const cachedApproach=approachCache.get(aKey);if(cachedApproach){approach=cachedApproach}else{try{approach=await mapService.getDirections([origin.longitude,origin.latitude],[a.lng,a.lat],'bike');if(approach)approachCache.set(aKey,approach)}catch{approach=null}}}if(g!==routeGeneration)return;approachData.value=approach;
 if (includeApproach) {
   emit('routes',[...(approach?[{coordinates:approach.coordinates,role:'approach'}]:[]),{coordinates:r.coordinates,role:'cargo'}])
   emit('route-summary',{point:r.coordinates[Math.floor(r.coordinates.length/2)]!,text:`${(r.distanceMeters/1000).toFixed(1)} km · ${Math.ceil(r.durationSeconds/60)} phút · ${deliveryPrice(reference.value)}`})
 }
 }catch(e){if(g===routeGeneration){routeData.value=null;approachData.value=null;reference.value=null;routeError.value=(e as Error).message}}finally{if(g===routeGeneration)routeLoading.value=false}}
 if (!includeApproach && routeCache.has(key)) {
   void updateRoute()
 } else if (includeApproach && routeCache.has(key) && !pairChanged) {
   void updateRoute()
 } else {
   if (includeApproach && pairChanged) {
     routeData.value=null;approachData.value=null;reference.value=null
     emit('routes', [])
     emit('route-summary', null)
   }
   routeLoading.value = true
   routeTimer = setTimeout(updateRoute, pairChanged ? 650 : 250)
 }
})
const remainingRouteError = ref('')
const remainingRouteInput = computed(() => {
  if (!delivering.value || !selected.value) return ''
  const {dropoff} = selected.value.details
  const from = courier.value
  return JSON.stringify({id:selected.value.id,
    origin:from ? [from.lng, from.lat] : null,
    destination:dropoff ? [dropoff.lng, dropoff.lat] : null})
})
watch(remainingRouteInput, (input, previous, onCleanup) => {
  remainingRouteError.value = ''
  if (!input) {
    if (previous) {
      emit('routes', [])
      emit('route-summary', null)
    }
    return
  }
  const {origin, destination} = JSON.parse(input) as {
    origin:[number, number]|null; destination:[number, number]|null
  }
  if (!origin || !destination) {
    emit('routes', [])
    emit('route-summary', null)
    return
  }
  if (origin[0] === destination[0] && origin[1] === destination[1]) return

  let stale = false
  const timer = setTimeout(async () => {
    try {
      const route = await mapService.getDirections(origin, destination, 'bike')
      if (stale) return
      if (!route || route.coordinates.length < 2) throw Error()
      const coordinates = [...route.coordinates]
      const first = coordinates[0]!, last = coordinates.at(-1)!
      if (first[0] !== origin[0] || first[1] !== origin[1]) coordinates.unshift(origin)
      if (last[0] !== destination[0] || last[1] !== destination[1]) coordinates.push(destination)
      emit('routes', [{coordinates, role:'remaining'}])
      emit('route-summary', {
        point:route.coordinates[Math.floor(route.coordinates.length / 2)]!,
        text:`Còn ${(route.distanceMeters / 1000).toFixed(1)} km · ${Math.ceil(route.durationSeconds / 60)} phút`,
      })
    } catch {
      if (stale) return
      emit('routes', [])
      emit('route-summary', null)
      remainingRouteError.value = 'Chưa tải được tuyến từ người giao đến điểm giao.'
    }
  }, 650)
  onCleanup(() => { stale = true; clearTimeout(timer) })
})
function choosePoint(which:'pickup'|'dropoff'){error.value='';picking.value=which;emit('pick-point',which);const p=which==='pickup'?pickup.value:dropoff.value;if(p)emit('focus',p)}
function cancelPointPick(){picking.value=null;emit('pick-point',null)}
function pickPoint(p:Point){if(!picking.value)return;error.value='';const point={lat:p.lat,lng:p.lng};if(picking.value==='pickup')pickup.value=point;else dropoff.value=point;picking.value=null;emit('pick-point',null)}
async function useLocation(which:'pickup'|'dropoff'){
 const generation=detailSerial
 error.value='';try {const p=props.currentLocation || await new Promise<Point>((resolve,reject)=>navigator.geolocation.getCurrentPosition(v=>resolve({lat:v.coords.latitude,lng:v.coords.longitude}),()=>reject(Error('Không lấy được vị trí. Hãy chọn điểm trên bản đồ.')),{timeout:10000,maximumAge:30000}));if(generation!==detailSerial||!opened.value||!creating.value)return;if(which==='pickup')pickup.value=p;else dropoff.value=p;emit('focus',p)}catch(e){if(generation===detailSerial&&opened.value&&creating.value)error.value=(e as Error).message}
}
watch([pickup,dropoff,selected,creating,opened,available,serviceId,privatePositions,previewServiceId,courier,handoffTimes,()=>props.serviceLocations],()=>{
 const detail=creating.value?{pickup:pickup.value,dropoff:dropoff.value}:selected.value?.details
 const target=available.value.find(s=>s.id===(creating.value?serviceId.value:selected.value?.serviceId))||(customer.value&&selected.value?.status==='PENDING'?previewService.value:undefined);
 const points = [['pickup',detail?.pickup],['dropoff',detail?.dropoff]].filter(([,p])=>!!p).map(([kind,point]) => {
   const isPickup = kind === 'pickup'
   const name = isPickup ? 'Lấy hàng' : handoffTimes.value.dropoff ? 'Đã giao hàng' : 'Giao hàng'
   return {id:'delivery-'+kind, name,
     activityLabel:isPickup ? (pickupComplete.value ? 'Đã lấy hàng' : '1 · Lấy hàng') : name,
     ...(isPickup && pickupComplete.value ? {completedPickup:true} : {}),
     latitude:(point as Point).lat, longitude:(point as Point).lng,
     role:isPickup ? 'customer' : 'provider', markerKind:isPickup ? 'pickup' : 'destination', draggable:creating.value}
 })
 const origin = courier.value
 if (delivering.value) {
   if (origin && !provider.value) points.push({
     id:'delivery-courier', name:'Người giao', activityLabel:'Chỉ trong kết nối',
     latitude:origin.lat, longitude:origin.lng, role:'provider', markerKind:'provider', draggable:false,
   })
 } else if (!pickupComplete.value) {
   if (!creating.value && canChat.value) {
     for (const point of privatePositions.value) points.push({
       id:'delivery-live-'+point.actorId, name:'Shipper · vị trí riêng', activityLabel:'Chỉ trong kết nối',
       latitude:point.lat, longitude:point.lng, role:'provider', markerKind:'provider', draggable:false,
     })
   }
   const location=serviceLocation(target)
   if (target && hasSharedLocation(location)) points.push({
     id:'delivery-service', name:target!.name, activityLabel:'Dịch vụ',
     latitude:location!.latitude!, longitude:location!.longitude!, role:'provider', markerKind:'provider', draggable:false,
   })
 }
 emit('points', opened.value ? points : [])
},{deep:true})
const deliveryMapFocus = computed<ConnectionMapFocus | null>(() => {
 if (!opened.value) return null
 if (creating.value) {
  if (!serviceId.value) return { active: true, serviceIds: [], fallbackServices: [] }
  const target = available.value.find(s => s.id === serviceId.value)
  const location = serviceLocation(target)
  const fallback = target
   ? toFallbackMapService({
     id: target.id,
     name: target.name,
     latitude: location?.latitude,
     longitude: location?.longitude,
     categorySlug: 'van-tai',
     operatingStatus: target.busy ? 'BUSY' : 'AVAILABLE',
    })
   : null
  return {
   active: true,
   serviceIds: [serviceId.value],
   fallbackServices: fallback ? [fallback] : [],
  }
 }
 if (delivering.value && !provider.value && courier.value) {
  return { active: true, serviceIds: [], fallbackServices: [] }
 }
 const targetId =
  selected.value?.serviceId ||
  (customer.value && selected.value?.status === 'PENDING' ? previewServiceId.value : '')
 if (!targetId) {
  return { active: true, serviceIds: [], fallbackServices: [] }
 }
 const target =
  available.value.find(s => s.id === targetId) ||
  (previewService.value?.id === targetId ? previewService.value : undefined)
 const location = serviceLocation(target)
 const fallback = target
  ? toFallbackMapService({
    id: target.id,
    name: target.name,
    latitude: location?.latitude,
    longitude: location?.longitude,
    categorySlug: 'van-tai',
    operatingStatus: target.busy ? 'BUSY' : 'AVAILABLE',
   })
  : null
 return {
  active: true,
  serviceIds: [targetId],
  fallbackServices: fallback ? [fallback] : [],
 }
})
let lastDeliveryMapFocusKey = ''
watch(
 deliveryMapFocus,
 focus => {
  const key = focus
   ? JSON.stringify([
     focus.active,
     focus.serviceIds,
     (focus.fallbackServices ?? []).map(s => [s.id, s.latitude, s.longitude]),
    ])
   : 'null'
  if (key === lastDeliveryMapFocusKey) return
  lastDeliveryMapFocusKey = key
  emit('map-focus', focus)
 },
 { immediate: true },
)
function close(){linkedPreorderId.value='';linkedPreorderLabel.value='';editDraft.value=null;handoffLocationRequest?.abort();previewServiceId.value='';privatePositions.value=[];detailSerial++;loadSerial++;events.value=[];messageText.value='';chatVerified.value=false;confirmAction.value='';opened.value=false;routeGeneration++;clearTimeout(routeTimer);emit('routes',[]);emit('route-summary',null);picking.value=null;emit('pick-point',null);emit('panel-state',false)}
function requestClose(){close();emit('close')}
function cancelUnavailableDraft(id:string){
 // Preserve an ambiguous create attempt until it is reconciled with the server.
 if(!opened.value||!creating.value||busy.value||pendingCommand?.body.type==='createCollection'||!id||serviceId.value!==id)return
 const name=available.value.find(service=>service.id===id)?.name||'Dịch vụ đã chọn'
 close()
 creating.value=false;serviceId.value='';linkedPreorderId.value='';linkedPreorderLabel.value='';pickup.value=null;dropoff.value=null
 pickupAddress.value='';dropoffAddress.value='';summary.value='';terms.value='';pendingCommand=null
 emit('points',[])
 emit('draft-unavailable',{id,name})
}
function offlineService(event:{serviceId:string;isActive?:boolean;online?:boolean;status?:string}){
 if(event.isActive===false||event.online===false||event.status?.toUpperCase()==='OFFLINE')cancelUnavailableDraft(event.serviceId)
}
watch(()=>opened.value&&creating.value?{id:serviceId.value,generation:detailSerial}:null,(draft,_,onCleanup)=>{
 if(!draft?.id)return
 const {id,generation}=draft
 let active=true,checking=false
 const current=()=>active&&generation===detailSerial&&opened.value&&creating.value&&serviceId.value===id
 const check=async()=>{
  if(!current()||checking||busy.value||document.hidden)return
  checking=true
  try{
   const service=await serviceApiService.getServiceById(id)
   if(current())offlineService({serviceId:id,isActive:service.isActive,online:service.online,status:service.operatingStatus})
  }catch(e){
   if(current()&&e instanceof ApiError&&e.statusCode===404)cancelUnavailableDraft(id)
   // A failed connection does not prove that the service went offline.
  }finally{checking=false}
 }
 const timer=setInterval(check,5000)
 onCleanup(()=>{active=false;clearInterval(timer)})
 void check()
})
function editPublicRequest(){
 if(!canEditPublic.value||busy.value||!selected.value)return
 const session=selected.value
 editDraft.value={id:session.id,version:session.version};step.value=1;creating.value=true;serviceId.value='';pendingCommand=null;error.value='';showStepErrors.value=false
 pickup.value=session.details.pickup?{...session.details.pickup}:null;dropoff.value=session.details.dropoff?{...session.details.dropoff}:null
 pickupAddress.value=String(session.details.pickupAddress||'');dropoffAddress.value=String(session.details.dropoffAddress||'')
 summary.value=String(session.details.summary||'');terms.value=String(session.details.terms||'');picking.value=null;emit('pick-point',null)
}
function cancelEditing(){
 if(busy.value)return
 editDraft.value=null;creating.value=false;pendingCommand=null;error.value='';showStepErrors.value=false;picking.value=null;emit('pick-point',null)
}
function startFromRoute(a:Point,b:Point){start();pickup.value={...b};dropoff.value={...(props.currentLocation||a)}}
function start(id=''){close();step.value=1;publicDuration.value=publicDurations.value[0]!;pickupAddress.value='';dropoffAddress.value='';creating.value=true;selected.value=null;serviceId.value=id;linkedPreorderId.value='';linkedPreorderLabel.value='';pickup.value=null;dropoff.value=null;summary.value='';terms.value='';error.value='';showStepErrors.value=false;opened.value=true;emit('panel-state',true);void load()}
function startFromPreorder(prefill:LinkedDeliveryPrefill){
 start('')
 linkedPreorderId.value=prefill.linkedPreorderId
 linkedPreorderLabel.value=prefill.linkedLabel
 pickup.value=prefill.pickup?{...prefill.pickup}:null
 pickupAddress.value=prefill.pickupAddress
 summary.value=prefill.summary
 if(prefill.pickup)emit('focus',prefill.pickup)
}
async function openHubRequest(id:string,tab='agreement'){editDraft.value=null;handoffLocationRequest?.abort();previewServiceId.value='';offerService.value='';offerTerms.value='';privatePositions.value=[];const identity=auth.user?.id,serial=++detailSerial,epoch=channelEpoch;creating.value=false;selected.value=null;error.value='';opened.value=true;emit('panel-state',true);try{detailTab.value=tab;chatVerified.value=false;events.value=[];const detail=await client.detail(id);if(serial!==detailSerial||identity!==auth.user?.id||!auth.isAuthenticated)return;if(epoch!==channelEpoch){selected.value=sessions.value.find(s=>s.id===id)||detail.session;events.value=[];chatVerified.value=false;emit('hub-focus',selected.value.status==='PENDING'&&!selected.value.serviceId&&selected.value.customerId===auth.user?.id?'PENDING_OFFERS':localRequestStatus(selected.value));void load();return}selected.value=detail.session;adoptDetail(detail,id);messageText.value='';reportSent.value=false;reviewOffer.value='';void load();emit('hub-focus',selected.value.status==='PENDING'&&!selected.value.serviceId&&selected.value.customerId===auth.user?.id?'PENDING_OFFERS':localRequestStatus(selected.value))}catch(e){if(serial===detailSerial&&identity===auth.user?.id)error.value=(e as Error).message}}
async function load(){if(!auth.isAuthenticated)return;const serial=++loadSerial;refreshing.value=true;const actorId=auth.user?.id;try{
 const [mine,services,discovery]=await Promise.all([client.mine(),client.services(),client.discovery()]);if(serial!==loadSerial||auth.user?.id!==actorId||!auth.isAuthenticated)return;listActor.value=actorId;sessions.value=mine.sessions.filter(s=>s.kind==='COLLECTION');available.value=services.services;if(services.policies?.delivery){
   deliveryPolicy.value=services.policies.delivery;
   if(!publicDurations.value.includes(publicDuration.value))publicDuration.value=publicDurations.value[0]!;
 }loadError.value='';if(customer.value&&selected.value?.status==='DELIVERED'&&mine.reports?.some(report=>report.sessionId===selected.value?.id&&report.reporterId===actorId))reportSent.value=true;discoveries.value=discovery.sessions.filter(s=>s.kind==='COLLECTION');
 const visibleSessions=[...sessions.value,...(ownCouriers.value.length?discoveries.value.filter(s=>!sessions.value.some(m=>m.id===s.id)):[])]
 const latest=sessions.value.find(s=>s.id===selected.value?.id);if(latest&&selected.value&&latest.version>=selected.value.version&&latest.status!==selected.value.status)selected.value=latest;
 if(opened.value&&selected.value&&!busy.value){const id=selected.value.id;const d=await client.detail(id);if(opened.value&&serial===loadSerial&&selected.value?.id===id&&!busy.value)adoptDetail(d,id);if(canChat.value&&!document.hidden){const epoch=channelEpoch;try{const positions=await client.positions(id);if(opened.value&&serial===loadSerial&&epoch===channelEpoch&&auth.user?.id===actorId&&selected.value?.id===id&&canChat.value)privatePositions.value=positions.positions.filter(p=>p.actorId===selected.value?.providerId&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Date.now()-Date.parse(p.updatedAt)<30000)}catch{privatePositions.value=[]}}else privatePositions.value=[]}
 emit('hub-requests',visibleSessions.map(s=>({id:s.id,kind:'delivery',customerId:s.customerId,status:s.status==='PENDING'&&!s.serviceId&&s.customerId===auth.user?.id?'PENDING_OFFERS':localRequestStatus(s),autoCompleted:s.details.completionMethod==='AUTO',title:String(s.details.summary||'Giao hàng'),summary:connectionLabel(s),unreadChat:unreadChat(s,auth.user?.id||''),connectionOnly:s.details.workflow==='CONNECTION_ONLY',createdAt:Date.parse(s.createdAt),publicRequest:!s.serviceId,providerOwned:s.providerId===auth.user?.id||s.offers.some(o=>o.providerId===auth.user?.id)||(!s.serviceId&&s.customerId!==auth.user?.id&&ownCouriers.value.length>0)})))
 lastRefreshed.value=new Date().toLocaleTimeString('vi-VN');
 }catch(e){chatVerified.value=false;events.value=[];if(opened.value)loadError.value='Không tải được cập nhật. Đang thử kết nối lại…'}finally{if(serial===loadSerial)refreshing.value=false}}
function postCommand(body: Record<string, unknown>) {
  const signature = JSON.stringify(body)
  if (pendingCommand?.signature !== signature) pendingCommand = { signature, key: crypto.randomUUID(), body }
  return client.command(body, pendingCommand.key) as Promise<{ session?: LocalConnection } & LocalConnection>
}

function handoffPositionError(value: unknown): value is ApiError {
  return value instanceof ApiError && (value.raw as { reason?: string } | undefined)?.reason === 'HANDOFF_POSITION'
}

function requestHandoffLocation(signal: AbortSignal) {
  const geolocation = navigator.geolocation
  if (!geolocation) return Promise.reject(Error('Thiết bị không hỗ trợ định vị.'))
  return new Promise<{ lat: number; lng: number; accuracy: number; capturedAt: number }>((resolve, reject) => {
    let watchId: number | undefined
    let settled = false
    let bestAccuracy = Infinity
    const finish = () => {
      if (settled) return false
      settled = true
      clearTimeout(timeout)
      signal.removeEventListener('abort', cancel)
      if (watchId !== undefined) geolocation.clearWatch(watchId)
      return true
    }
    const cancel = () => { if (finish()) reject(Error('Đã dừng lấy vị trí.')) }
    const fail = () => {
      if (!finish()) return
      reject(Error(Number.isFinite(bestAccuracy)
        ? `Sai số GPS tốt nhất là ${Math.ceil(bestAccuracy)} m. Cần sai số không quá 100 m. Hãy bật định vị chính xác rồi thử lại.`
        : 'Chưa lấy được vị trí GPS mới. Hãy bật định vị và thử lại.'))
    }
    const timeout = setTimeout(fail, 15_000)
    signal.addEventListener('abort', cancel, { once: true })
    if (signal.aborted) { cancel(); return }
    try {
      watchId = geolocation.watchPosition(({ coords, timestamp }) => {
        const { latitude: lat, longitude: lng, accuracy } = coords
        if (![lat, lng, accuracy, timestamp].every(Number.isFinite) || accuracy < 0 || Math.abs(Date.now() - timestamp) > 60_000) return
        bestAccuracy = Math.min(bestAccuracy, accuracy)
        if (accuracy <= 100 && finish()) resolve({ lat, lng, accuracy, capturedAt: timestamp })
      }, positionError => {
        if (positionError.code === 1) {
          if (finish()) reject(Error('Hãy cho phép trình duyệt truy cập vị trí rồi thử lại.'))
        } else if (positionError.code === 3) {
          fail()
        }
      }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 })
      if (settled) geolocation.clearWatch(watchId)
    } catch {
      fail()
    }
  })
}

async function command(type:string,extra:Record<string,unknown>={}){
 if(busy.value||(type==='editCollection'&&!editDraft.value))return;const editing=type==='editCollection'?{...editDraft.value!}:null;const commandActor=auth.user?.id;error.value='';busy.value=true;try{
 if(type==='report'){await client.report({sessionId:selected.value?.id,subjectId:customer.value?selected.value?.providerId:selected.value?.customerId,statement:extra.reason},crypto.randomUUID());if(commandActor!==auth.user?.id)return;reportSent.value=true;confirmAction.value='';return}
 const session = selected.value
 const handoff = session?.details.workflow === 'CONNECTION_ONLY' && (type === 'pickedUp' || type === 'delivered')
 checkingHandoff.value = handoff
 const body = type === 'createCollection' ? { type, ...extra } : { type, sessionId: editing?.id||session?.id, expectedVersion: editing?.version??session?.version, ...extra }
 const retry = pendingCommand?.body
 const firstBody: Record<string, unknown> = handoff && retry?.type === type && retry.sessionId === session?.id && retry.expectedVersion === session?.version && retry.location ? retry : body
 let r
 try {
   r = await postCommand(firstBody)
 } catch (e) {
   if (!handoff || !handoffPositionError(e)) throw e
   pendingCommand = null
   if (!opened.value || selected.value?.id !== session?.id || auth.user?.id !== commandActor) return
   if (ownDeliveryId.value && !courierGpsEnabled.value) enableCourierGps()
   const request = new AbortController()
   handoffLocationRequest = request
   const location = await requestHandoffLocation(request.signal).catch((locationError: Error) => {
     throw e.statusCode === 409 ? Error(`${e.message} ${locationError.message}`) : locationError
   })
   if (!opened.value || selected.value?.id !== session?.id || auth.user?.id !== commandActor) return
   if (selected.value?.version !== session?.version) throw Error('Yêu cầu vừa thay đổi. Hãy tải lại và thử lại.')
   const resolved = await accountLocation.save(location)
   if (!opened.value || selected.value?.id !== session?.id || auth.user?.id !== commandActor) return
   if (resolved?.source !== 'gps') throw Error('Chưa đồng bộ được GPS để xác nhận bàn giao.')
   courierGpsFix.value = resolved
   r = await postCommand({ ...body, location: { lat: resolved.lat, lng: resolved.lng, accuracy: resolved.accuracy, capturedAt: resolved.capturedAt } })
 }
 if(commandActor!==auth.user?.id||!auth.isAuthenticated)return;
 if(editing&&(!opened.value||editDraft.value?.id!==editing.id)){pendingCommand=null;return}
 if (handoff && (!opened.value || selected.value?.id !== session?.id)) return;
 const next=r.session||r;if(!selected.value||selected.value.id!==next.id||next.version>=selected.value.version)selected.value=next;pendingCommand=null;messageText.value='';reviewOffer.value='';creating.value=false;editDraft.value=null;if(type==='createCollection'){linkedPreorderId.value='';linkedPreorderLabel.value='';emit('session-id',selected.value.id)}confirmAction.value='';reason.value='';emit('hub-focus',selected.value.status==='PENDING'&&!selected.value.serviceId&&selected.value.customerId===auth.user?.id?'PENDING_OFFERS':localRequestStatus(selected.value));await load();if(type==='message'&&opened.value&&selected.value){const id=selected.value.id,epoch=channelEpoch,d=await client.detail(id);if(opened.value&&epoch===channelEpoch&&commandActor===auth.user?.id)adoptDetail(d,id)}
 }catch(e){
   if (handoffPositionError(e)) pendingCommand = null
   if (!handoffLocationRequest?.signal.aborted) error.value=(e as Error).message
 }finally{handoffLocationRequest=undefined;checkingHandoff.value=false;busy.value=false;void load()}}
function submit(){
 if(!opened.value||!creating.value)return
 showStepErrors.value = true
 if(editConflict.value){error.value='Yêu cầu đã thay đổi. Quay lại yêu cầu và mở chỉnh sửa lại.';return}
 if(!pickup.value||!dropoff.value||!summary.value.trim()||!terms.value.trim()){error.value='Chọn đủ hai điểm, mô tả hàng và ghi chú giao hàng.';return}
 if(pickup.value.lat===dropoff.value.lat&&pickup.value.lng===dropoff.value.lng){error.value='Điểm lấy và điểm giao cần khác nhau.';return}
 void command(editDraft.value?'editCollection':'createCollection',{
  pickup:{lat:pickup.value.lat,lng:pickup.value.lng},dropoff:{lat:dropoff.value.lat,lng:dropoff.value.lng},
  ...(pickupAddress.value?{pickupAddress:pickupAddress.value}:{}),...(dropoffAddress.value?{dropoffAddress:dropoffAddress.value}:{}),
  ...(reference.value?{estimate:reference.value}:{}),summary:summary.value.trim(),terms:terms.value.trim(),
  ...(linkedPreorderId.value&&!editDraft.value?{linkedPreorderId:linkedPreorderId.value}:{}),
  ...(!editDraft.value?(serviceId.value?{serviceId:serviceId.value}:{durationSeconds:publicDuration.value}):{durationSeconds:publicDuration.value})
 })
}
let timer:ReturnType<typeof setInterval>|undefined
let stopServiceStatus:(()=>void)|undefined,stopServiceMoved:(()=>void)|undefined
onMounted(()=>{
 stopServiceStatus=trackingSocketService.onStatusChanged(offlineService)
 stopServiceMoved=trackingSocketService.onServiceMoved(offlineService)
})
onUnmounted(()=>{stopServiceStatus?.();stopServiceMoved?.()})
onMounted(()=>{document.addEventListener?.('visibilitychange',visibilityRefresh);void load();let polls=0;timer=setInterval(()=>{now.value=Date.now();if(privatePositions.value.some(p=>now.value-Date.parse(p.updatedAt)>=30000))privatePositions.value=privatePositions.value.filter(p=>now.value-Date.parse(p.updatedAt)<30000);if(++polls%5===0&&!document.hidden&&!busy.value)void load()},1000)})
onUnmounted(()=>{lastDeliveryMapFocusKey='';emit('map-focus',null);emit('public-requests',[]);handoffLocationRequest?.abort();emit('chat-state',false);stopUpdates?.();document.removeEventListener?.('visibilitychange',visibilityRefresh);clearInterval(timer);routeGeneration++;clearTimeout(routeTimer);emit('routes',[]);emit('route-summary',null);emit('pick-point',null)})
watch(()=>auth.user?.id,(actor,old)=>{if(actor!==old){pendingCommand=null;loadSerial++;close();selected.value=null;sessions.value=[];if(actor)void load()}})
watch(()=>auth.user?.id,(id,previous)=>{if(id===previous)return;listActor.value=undefined;sessions.value=[];discoveries.value=[];selected.value=null;close();if(auth.isAuthenticated)void load()})
watch(()=>auth.isAuthenticated,v=>{if(v)void load();else{events.value=[];messageText.value='';chatVerified.value=false;sessions.value=[];discoveries.value=[];selected.value=null;close();emit('hub-requests',[])}})
defineExpose({setChatOpen,startFromRoute,startFromPreorder,start,close,cancelPointPick,pickPoint,openHubRequest,movePoint,enableCourierGps})
</script>
<template>
 <section v-if="opened" class="delivery-panel" :class="{'chat-mode':chatMode}" :aria-label="chatMode?'Kênh chat kết nối':'Đặt giao hàng'">
 <ConnectionChatRoom v-if="chatMode&&selected" :peer="chatPeer" :title="String(selected.details.summary||'Kết nối vận chuyển')" :actor-id="auth.user?.id||''" :messages="chatVerified?messages:[]" :draft="messageText" :verified="chatVerified" :busy="busy" :refreshing="refreshing" :error="error||loadError" @update:draft="messageText=$event" @back="backToConnection" @refresh="invalidateChat" @send="command('message',{text:$event})"/>
 <template v-else>
  <div class="delivery-scroll">
  <header><div><h3><Truck :size="19"/>{{editDraft?'Sửa yêu cầu vận chuyển':creating&&!directService?'Yêu cầu vận chuyển':creating?'Đặt giao hàng':'Yêu cầu giao hàng'}}</h3></div><button type="button" aria-label="Làm mới phiên" :disabled="refreshing||busy" @click="invalidateChat"><RefreshCw :size="17"/></button><button v-if="!embedded||showClose" type="button" aria-label="Đóng giao hàng" @click="requestClose"><X :size="18"/></button></header>
  <p v-if="lastRefreshed&&!creating" class="sync-time">Cập nhật {{lastRefreshed}}</p>
  <p v-if="error" role="alert" class="delivery-error">{{error}}</p><p v-if="loadError" role="status">{{loadError}}</p>
  <p v-if="!auth.isAuthenticated">Đăng nhập để đặt giao hàng.</p>
  <form v-else-if="creating" id="delivery-request-form" novalidate @submit.prevent="step<3?nextStep():submit()">
   <button v-if="editDraft" type="button" :disabled="busy" @click="cancelEditing">Quay lại yêu cầu</button><p v-if="editConflict" class="delivery-error" role="alert">Yêu cầu đã thay đổi hoặc hết thời hạn. Quay lại yêu cầu trước khi chỉnh sửa tiếp.</p>
   <div v-if="directService" class="target-summary"><strong>{{available.find(s=>s.id===serviceId)?.name||'Dịch vụ đã chọn'}}</strong><small>{{available.find(s=>s.id===serviceId)?.busy?'Dịch vụ đang bận, chưa nhận yêu cầu mới':'Yêu cầu gửi trực tiếp cho dịch vụ này'}}</small></div>
   <nav class="delivery-steps" aria-label="Các bước đặt giao hàng"><span v-for="(label,i) in ['Địa điểm','Hàng hóa','Xác nhận']" :key="label" :aria-current="step===i+1?'step':undefined"><b>{{i+1}}</b>{{label}}</span></nav>
   <div v-if="linkedPreorderId" class="linked-preorder-banner" role="status"><strong>Liên kết phiếu đặt món {{linkedPreorderLabel||('#'+linkedPreorderId.slice(0,8))}}</strong><small>Tạo yêu cầu giao hộ từ phiếu món sẵn sàng; chưa ghi nhận bạn đã tự lấy món.</small></div>
   <template v-if="step===1">
    <p>Chọn đủ điểm lấy và điểm giao hàng. Cả hai vị trí đều bắt buộc.</p>
    <DeliveryAddressField label="Điểm lấy hàng" :point="pickup" :address="pickupAddress" @point="pickup=$event" @address="pickupAddress=$event" @pick="choosePoint('pickup')" @locate="useLocation('pickup')"/>
    <DeliveryAddressField label="Điểm giao hàng" :point="dropoff" :address="dropoffAddress" @point="dropoff=$event" @address="dropoffAddress=$event" @pick="choosePoint('dropoff')" @locate="useLocation('dropoff')"/>
    <label v-if="linkedPreorderId&&!directService">Đơn vị giao hộ (tùy chọn)<select v-model="serviceId" aria-label="Đơn vị giao hộ"><option value="">Đăng yêu cầu công khai cho shipper</option><option v-for="s in couriers.filter(c=>c.ownerId!==auth.user?.id&&!c.busy)" :key="s.id" :value="s.id">{{s.name}}</option></select></label>
   </template>
   <template v-if="step===2"><label>Hàng cần giao<input v-model="summary" required maxlength="200" :aria-invalid="showStepErrors && !summary.trim()" placeholder="Ví dụ: Một túi tài liệu đã đóng gói"/></label><label>Ghi chú giao hàng<textarea v-model="terms" required maxlength="2000" :aria-invalid="showStepErrors && !terms.trim()" placeholder="Ví dụ: Có phí gửi xe, xíu anh tip thêm"/></label><small>Không ghi số điện thoại hoặc địa chỉ riêng vào mô tả công khai.</small></template>
   <template v-if="step===3"><h4>Kiểm tra yêu cầu giao hàng</h4><div class="review-address"><span>1 · Lấy hàng</span><strong>{{pickupAddress||'Điểm đã chọn trên bản đồ'}}</strong><small>{{pickup?.lat.toFixed(6)}}, {{pickup?.lng.toFixed(6)}}</small></div><div class="review-address"><span>2 · Giao hàng</span><strong>{{dropoffAddress||'Điểm đã chọn trên bản đồ'}}</strong><small>{{dropoff?.lat.toFixed(6)}}, {{dropoff?.lng.toFixed(6)}}</small></div><p><strong>{{summary}}</strong></p><p>{{terms}}</p><p v-if="serviceId">Dịch vụ có <strong>{{deliveryPolicy.directSeconds}} giây</strong> để phản hồi.</p><fieldset v-else class="public-duration"><legend>Thời hạn công khai</legend><div class="public-duration-options"><button v-for="seconds in publicDurations" :key="seconds" type="button" :aria-pressed="publicDuration===seconds" @click="publicDuration=seconds">{{seconds/60}} phút</button></div><small>{{editDraft?'Chỉ vô hiệu đề nghị cũ nếu bạn thay đổi nội dung hoặc thời hạn.':'Tính từ lúc đăng. Hết hạn, dịch vụ không thể gửi đề nghị và bạn không thể chọn đề nghị.'}}</small></fieldset></template>
   <div class="delivery-estimate" v-if="routeData"><span>{{(routeData.distanceMeters/1000).toFixed(1)}}<small> km</small></span><span>{{Math.ceil(routeData.durationSeconds/60)}}<small> phút</small></span><strong>{{deliveryPrice(reference)}}</strong><small>Phí tham khảo</small></div>
   <p v-if="approachData" class="approach-summary">Dịch vụ → điểm lấy: {{(approachData.distanceMeters/1000).toFixed(1)}} km · {{Math.ceil(approachData.durationSeconds/60)}} phút. Tổng hành trình: {{((approachData.distanceMeters+(routeData?.distanceMeters||0))/1000).toFixed(1)}} km · {{Math.ceil((approachData.durationSeconds+(routeData?.durationSeconds||0))/60)}} phút.</p><p v-if="routeLoading" role="status">Đang tính tuyến đường…</p><p v-if="routeError" role="alert">{{routeError}}</p>
   <p v-if="directService&&available.find(s=>s.id===serviceId)?.busy" class="delivery-error" role="status">Shipper đang phục vụ một kết nối khác. Bạn có thể hoàn thiện yêu cầu, nhưng cần chờ kết nối đó kết thúc để gửi.</p>

  </form>
  <template v-else-if="selected">
   <RequestCountdown v-if="secondsLeft!==null" class="delivery-deadline"
     :seconds="secondsLeft" :duration="secondsTotal"
     :label="selected.serviceId?'Thời gian phản hồi':'Thời gian công khai'"/>
   <div class="delivery-state-line"><span class="delivery-status" :data-status="selected.status" :data-request-tone="requestStatusTone(selected.status)" role="status">{{connectionLabel(selected)}}</span></div>
   <template v-if="ownDeliveryId && !courier">
    <p class="private-location-status" role="status">{{courierGpsError || (recentCourierGps ? 'Đã có vị trí gần đúng. Đang chờ GPS chính xác hơn để vẽ tuyến.' : courierGpsEnabled ? 'Đang chờ thiết bị cập nhật vị trí.' : 'Bật GPS để cập nhật vị trí của bạn và vẽ tuyến đến điểm giao.')}}</p>
    <button v-if="!courierGpsEnabled" type="button" class="point-choice" @click="enableCourierGps">Bật GPS</button>
   </template>
   <p v-if="privatePositions.length && !ownDeliveryId" class="private-location-status" role="status">Vị trí shipper đang cập nhật · Chỉ trong kết nối</p>
   <section v-if="terminationBanner" class="termination-callout" :class="terminationBanner.tone" role="status" aria-label="Thông tin hủy hoặc từ chối">
    <div class="termination-head">
     <strong>{{ terminationBanner.title }}</strong>
     <span class="termination-stage">{{ terminationBanner.stage }}</span>
    </div>
    <p><b>{{ selected?.status === 'REJECTED' ? 'Đơn vị từ chối' : selected?.status === 'COMPLETED' ? 'Người kết thúc' : 'Người hủy' }}:</b> {{ terminationBanner.actorLabel }}</p>
    <p><b>Lý do:</b> {{ terminationBanner.reason }}</p>
   </section>
   <template v-if="selected">
   <div v-if="selected.details.linkedPreorderId" class="linked-preorder-banner" role="status"><strong>Phiếu đặt món nguồn: #{{String(selected.details.linkedPreorderId).slice(0,8)}}</strong></div>
   <section class="goods-summary"><span>Hàng cần giao</span><h4>{{selected.details.summary||'Yêu cầu giao hàng'}}</h4></section>
   <div class="delivery-addresses">
    <div v-for="field in (['pickup','dropoff'] as const)" :key="field" class="point-summary" :class="field">
     <component :is="field==='pickup'?PackageCheck:Flag" :size="19"/>
     <div>
      <span>{{field==='pickup'?'Lấy hàng':'Giao hàng'}}</span>
      <strong>{{selected.details[field+'Address']|| (selected.details[field]?'Điểm đã chọn trên bản đồ':'Địa điểm chưa được chia sẻ')}}</strong>
      <small v-if="handoffTimes[field]"><time :datetime="handoffTimes[field]!.timestamp">{{field==='pickup'?'Đã lấy lúc':'Đã giao lúc'}} {{handoffTimes[field]!.label}}</time></small>
      <small v-if="!selected.details[field+'Address']&&selected.details[field]">{{selected.details[field]!.lat.toFixed(6)}}, {{selected.details[field]!.lng.toFixed(6)}}</small>
     </div>
    </div>
   </div>
   <dl class="delivery-facts" v-if="routeData"><div><dt>Quãng đường giao</dt><dd>{{(routeData.distanceMeters/1000).toLocaleString('vi-VN',{maximumFractionDigits:1})}} <small>km</small></dd></div><div><dt>Thời gian di chuyển dự kiến</dt><dd>{{Math.ceil(routeData.durationSeconds/60)}} <small>phút</small></dd></div><div><dt>Giá tham khảo</dt><dd>{{deliveryPrice(reference)}}</dd></div></dl>
   <p v-if="selectedTariff" class="tariff-note">Biểu phí của shipper: {{selectedTariff}}</p>
   <div v-if="approachData" class="delivery-legs"><div><i class="approach-key"/><span>Shipper → lấy hàng</span><strong>{{(approachData.distanceMeters/1000).toLocaleString('vi-VN',{maximumFractionDigits:1})}} km · {{Math.ceil(approachData.durationSeconds/60)}} phút</strong></div><div><i class="cargo-key"/><span>Lấy → giao hàng</span><strong>{{((routeData?.distanceMeters||0)/1000).toLocaleString('vi-VN',{maximumFractionDigits:1})}} km · {{Math.ceil((routeData?.durationSeconds||0)/60)}} phút</strong></div></div>
   <p v-if="delivering && !provider && !courier" class="private-location-status" role="status">Đang chờ vị trí của người giao để vẽ tuyến đến điểm giao.</p>
   <p v-if="remainingRouteError" class="delivery-error" role="status">{{remainingRouteError}}</p>
   <p v-if="routeLoading" role="status">Đang tính tuyến đường…</p><p v-if="routeError" role="alert">{{routeError}}</p>
   <section v-if="selected.details.terms||selected.acceptedTerms" class="delivery-terms"><h4>Ghi chú</h4><p>{{selected.details.terms||selected.acceptedTerms}}</p><template v-if="selected.acceptedTerms&&selected.details.terms&&selected.acceptedTerms!==selected.details.terms"><h4 class="provider-note">Ghi chú của dịch vụ</h4><p>{{selected.acceptedTerms}}</p></template></section>
   </template>
   <p v-if="selected.status==='PENDING'&&myBusy&&!customer" role="status">Bạn đang bận. Kết thúc kết nối hiện tại trước khi nhận yêu cầu mới.</p>
   <template v-if="selected.status==='PENDING' && (secondsLeft===null||secondsLeft>0)">
    <template v-if="provider"><button class="primary" :disabled="busy||myBusy" @click="command('accept')">{{connectionOnly?'Nhận kết nối':'Nhận giao hàng'}}</button><button class="danger-action" @click="confirmAction='reject'">Từ chối</button></template>
    <section v-if="canComposeOffer" class="delivery-terms"><h4>Gửi đề nghị</h4><label>Dịch vụ nhận việc<select v-model="offerService"><option value="">Chọn dịch vụ</option><option v-for="s in ownCouriers" :value="s.id" :key="s.id">{{s.name}}</option></select></label><label>Ghi chú của bạn<textarea v-model="offerTerms" maxlength="2000" placeholder="Ví dụ: Có thể tới lấy sau 5 phút"/></label><p v-if="offerService">Giá tham khảo · <strong>{{deliveryPrice(offerEstimate(offerService))}}</strong></p></section>
    <section v-if="customer&&!selected.serviceId" class="offer-heading">
    <h4>Đề nghị vận chuyển</h4>
    <p v-if="!selected.offers.length" role="status">Đang chờ dịch vụ gửi đề nghị.</p>
   </section>
   <div v-for="o in selected.offers.filter(item=>['PENDING','SELECTED','ACCEPTED'].includes(item.status))" :key="o.id" class="delivery-offer"><h4>{{available.find(service=>service.id===o.serviceId)?.name||'Dịch vụ vận chuyển'}}</h4>
    <p><strong>Giá tham khảo · {{deliveryPrice(offerEstimate(o.serviceId))}}</strong></p>
    <p>{{o.terms}}</p>
    <template v-if="customer&&o.status==='PENDING'">
     <button v-if="hasSharedLocation(available.find(service=>service.id===o.serviceId))" class="offer-location" type="button" :aria-pressed="previewServiceId===o.serviceId" @click="previewOfferLocation(o.serviceId)">Xem vị trí trên bản đồ</button>
     <small v-else class="offer-location">Chưa có vị trí đang chia sẻ</small>
     <p v-if="previewServiceId===o.serviceId&&approachData"><strong>{{Math.ceil(approachData.durationSeconds/60)}} phút</strong> dự kiến tới điểm lấy</p>
    </template><small>{{o.status==='PENDING'?'Đề nghị đang chờ':o.status}}</small><button v-if="customer&&o.status==='PENDING'" :disabled="busy" @click="reviewOffer=o.id">Xem và chấp nhận đề nghị</button><button v-if="o.providerId===auth.user?.id&&o.status==='PENDING'" class="danger-action" :disabled="busy" @click="command('withdrawOffer',{offerId:o.id})">Rút đề nghị</button></div>
   </template>
   <section v-if="connectionOnly&&(customer||provider)&&(canChat||['DELIVERED','COMPLETED'].includes(selected.status))" class="connection-workspace">
    <p v-if="['DELIVERED','COMPLETED'].includes(selected.status)" class="channel-closed" role="status">Kênh chat đã đóng. Chỉ Admin được xem lại lịch sử.</p>
    <p v-if="selected.details.endReason">Lý do kết thúc: {{selected.details.endReason}}</p>
    <button v-if="canChat" class="danger-action" :disabled="busy" @click="confirmAction='endConnection'">Kết thúc kết nối</button>
   </section>
   <button v-if="canEditPublic" type="button" :disabled="busy" @click="editPublicRequest">Sửa yêu cầu</button>
   <button v-if="(!connectionOnly||selected.status==='PENDING')&&(customer||(provider&&selected.status!=='PENDING'))&&!terminal.has(selected.status)&&!['NEEDS_RESOLUTION','DELIVERED'].includes(selected.status)" class="danger-action" @click="confirmAction='cancel'">Hủy yêu cầu</button>
   <p v-if="selected.status==='DELIVERED'" role="status">Đã giao hàng · Chờ khách xác nhận. <template v-if="customer&&reportSent">Đã gửi phản ánh. Đơn sẽ chờ xử lý.</template><template v-else-if="confirmDeadline">Đơn tự hoàn tất lúc {{confirmDeadline}} nếu khách chưa gửi phản ánh.</template><template v-else>Đơn sẽ tự hoàn tất khi hết hạn xác nhận nếu khách chưa gửi phản ánh.</template></p>
   <p v-if="serviceContact&&['DELIVERED','COMPLETED'].includes(selected.status)"><strong>{{serviceContact.name||'Liên hệ dịch vụ'}}</strong><template v-if="serviceContact.phone"> · <a :href="'tel:'+serviceContact.phone">{{serviceContact.phone}}</a></template></p>
   <ConnectionFeedback v-if="(selected.status==='COMPLETED' || (selected.status==='DELIVERED' && customer))&&(customer||provider)" :key="selected.id+':'+selected.status"
    :source-id="selected.id" source-kind="CONNECTION" :customer="customer" />
   <p v-if="selected.details.completionMethod==='AUTO'" role="status">Đơn tự hoàn tất sau thời hạn xác nhận.</p>
   <p v-if="selected.status==='NEEDS_RESOLUTION'">Hàng đã được nhận: hai bên cần trao đổi xử lý, yêu cầu không bị xóa.</p>

  </template>
  </div>
  <footer v-if="creating&&auth.isAuthenticated" class="delivery-action-bar" aria-label="Thao tác tạo yêu cầu">
   <div class="step-actions"><button v-if="step>1" type="button" @click="step--"><ArrowLeft :size="15"/>Quay lại</button><button class="primary" :disabled="busy||editConflict||!!(step===3&&(directService||serviceId)&&available.find(s=>s.id===serviceId)?.busy)" type="submit" form="delivery-request-form">{{busy?'Đang gửi…':step<3?'Tiếp tục':editDraft?'Lưu thay đổi':(directService||serviceId)?'Gửi yêu cầu giao hàng':'Đăng yêu cầu vận chuyển'}}</button></div>
  </footer>
  <footer v-if="canComposeOffer&&(secondsLeft===null||secondsLeft>0)" class="delivery-action-bar" aria-label="Thao tác đề nghị">
   <button class="primary offer-submit" type="button" :disabled="busy||myBusy||!offerService||!offerTerms.trim()" @click="command('offer',{serviceId:offerService,terms:offerTerms.trim()})">Gửi đề nghị</button>
  </footer>
  <footer v-if="customer&&selected?.status==='DELIVERED'" class="delivery-action-bar" aria-label="Xác nhận giao hàng">
   <button type="button" class="primary offer-submit" :disabled="busy" @click="command('confirmReceived')">Xác nhận đã nhận hàng</button>
  </footer>
  <footer v-if="canChat&&selected" class="delivery-action-bar" aria-label="Thao tác giao hàng">
   <p v-if="customer&&selected.status!=='DELIVERED'" class="delivery-action-status" role="status">{{selected.status==='ACCEPTED'?'Chờ shipper lấy hàng':'Shipper đang giao hàng'}}</p>
   <div class="delivery-action-buttons">
    <button ref="chatEntry" type="button" class="delivery-chat-action" @click="setChatOpen(true)"><MessageCircle :size="18"/>Mở kênh chat<span v-if="selectedUnread" class="chat-unread">{{selectedUnread}} mới</span></button>
    <button v-if="provider&&selected.status==='ACCEPTED'" type="button" class="primary" :disabled="busy" @click="command('pickedUp')">{{ checkingHandoff ? 'Đang kiểm tra vị trí…' : 'Đã lấy hàng' }}</button>
    <button v-if="provider&&selected.status==='PICKED_UP'" type="button" class="primary" :disabled="busy" @click="command('delivered')">{{ checkingHandoff ? 'Đang kiểm tra vị trí…' : 'Đã giao hàng' }}</button>
   </div>
  </footer>
 </template>
 </section>
 <OfferReviewDialog v-if="reviewedOffer&&selected" :session="selected" :offer="reviewedOffer" :estimate="offerEstimate(reviewedOffer.serviceId)" :service-name="available.find(service=>service.id===reviewedOffer?.serviceId)?.name" :busy="busy" :error="error" @close="reviewOffer=''" @confirm="command('selectOffer',{offerId:reviewedOffer.id})"/>
 <DeliveryReasonDialog v-if="confirmAction" :action="confirmAction" :require-reason="confirmAction!=='cancel'||!customer||selected?.status!=='PENDING'" :busy="busy" :received="['PICKED_UP','DELIVERED'].includes(selected?.status||'')" :error="error" @close="confirmAction=''" @confirm="command(confirmAction,$event?{reason:$event}:{})"/>
 <div v-if="!embedded&&ownCouriers.length&&!opened&&discoveries.length" class="delivery-discovery"><h3>Đang tìm shipper</h3><button v-for="s in discoveries" :key="s.id" @click="openHubRequest(s.id)"><Truck :size="16"/>{{s.details.summary||'Yêu cầu giao hàng'}}</button></div>
</template>
<style scoped>
.delivery-panel{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column;color:var(--text-main);font-size:13px}.delivery-panel header{display:flex;align-items:center;justify-content:space-between;gap:4px;margin-bottom:18px}.delivery-panel h3{display:flex;gap:8px;align-items:center;font-size:18px;margin:4px 0}.delivery-panel small{color:var(--text-muted);line-height:1.6}.delivery-panel p{line-height:1.65;margin:12px 0}.delivery-panel label{display:grid;gap:7px;margin:17px 0;font-weight:600}.delivery-panel input,.delivery-panel select,.delivery-panel textarea{width:100%;padding:11px;border:1px solid var(--border-subtle);border-radius:8px;background:var(--bg-surface);color:var(--text-main);font:inherit}.delivery-panel textarea{min-height:78px;resize:vertical}.delivery-panel button{cursor:pointer;padding:10px;border-radius:8px;min-height:40px}.delivery-panel button:focus-visible{outline:2px solid var(--color-primary);outline-offset:2px}.delivery-panel button:disabled{opacity:.5;cursor:wait}.delivery-panel .primary{display:block;background:var(--color-primary);color:white;width:100%;margin-top:18px;font-weight:650}.delivery-stop{position:relative;padding:16px 0 24px;border-bottom:1px solid var(--border-subtle)}.stop-heading{display:flex;align-items:center;gap:10px}.stop-heading>span{display:grid;place-items:center;width:23px;height:23px;border-radius:50%;background:var(--bg-surface-subtle);font-weight:700}.point-choice{display:flex;text-align:left;align-items:center;gap:8px;width:100%;margin-top:10px;border:1px solid var(--border-subtle)}.location-choice{display:flex;align-items:center;gap:7px;color:var(--color-primary);font-size:12px}.stop-arrow{position:absolute;bottom:-8px;left:3px;background:var(--bg-surface)}.delivery-error{color:var(--color-danger,#b42318)}.point-summary{display:flex;gap:8px}.point-summary strong{display:block;font-size:12px}.delivery-status{color:var(--color-primary);font-weight:650}.delivery-offer{padding:12px 0;border-bottom:1px solid var(--border-subtle)}.delivery-discovery{padding:16px}.delivery-discovery button{display:flex;gap:9px;padding:12px 0;text-align:left;width:100%}
.delivery-deadline{position:sticky;top:-18px;z-index:2;margin-bottom:16px}
.delivery-panel :is(input,select,textarea)[aria-invalid="true"]{border-color:var(--color-danger,#dc2626)!important;box-shadow:0 0 0 2px rgba(220,38,38,.2)}
</style>

<style scoped>
.target-summary{display:grid;gap:5px;padding:13px;background:var(--bg-surface-subtle);border-radius:9px}.linked-preorder-banner{display:grid;gap:4px;padding:12px 13px;margin:0 0 12px;border-radius:9px;border:1px solid color-mix(in srgb,var(--color-primary) 28%,transparent);background:color-mix(in srgb,var(--color-primary) 8%,transparent);font-size:13px}.linked-preorder-banner small{color:var(--text-muted);font-weight:400}.delivery-steps{display:flex;justify-content:space-between;gap:8px;padding:18px 0;border-bottom:1px solid var(--border-subtle)}.delivery-steps span{display:flex;align-items:center;gap:5px;font-size:11px;color:var(--text-muted)}.delivery-steps b{display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:var(--bg-surface-subtle)}.delivery-steps [aria-current]{color:var(--color-primary);font-weight:700}.delivery-steps [aria-current] b{background:var(--color-primary);color:white}.delivery-estimate{display:flex;flex-wrap:wrap;gap:15px;padding:15px 0;border-top:1px solid var(--border-subtle);border-bottom:1px solid var(--border-subtle);margin:17px 0}.delivery-estimate>span{font-size:19px;font-weight:650}.delivery-estimate>strong{margin-left:auto;align-self:center}.delivery-estimate>small{width:100%;font-weight:400;line-height:1.6}.review-address{display:grid;gap:7px;padding:15px 0;border-bottom:1px solid var(--border-subtle)}.review-address>span{color:var(--text-muted);font-size:11px}.step-actions{display:flex;gap:10px;align-items:center;margin-top:16px}.step-actions .primary{margin:0;flex:1}
</style>

<style scoped>
.private-location-status{font-size:12px;color:var(--map-primary-text,var(--color-primary))}.delivery-panel{font-size:14px}.delivery-panel header{margin-bottom:16px}.delivery-panel h3{font-size:18px;font-weight:650}.delivery-state-line{margin:16px 0}.delivery-status{display:inline-flex;padding:6px 10px;border-radius:6px;background:var(--color-primary-subtle);color:var(--map-primary-text,var(--color-primary));font-size:12px;font-weight:650}.goods-summary{margin-bottom:16px}.goods-summary>span{font-size:12px;color:var(--text-muted)}.goods-summary h4{font-weight:650;line-height:1.6;margin-top:5px}.delivery-addresses{display:grid;gap:10px}.delivery-panel .point-summary{margin:0;display:flex;gap:10px;padding:14px;border:1px solid var(--border-subtle);border-radius:12px;background:var(--bg-surface-subtle)}.point-summary>svg{flex:none;margin-top:2px;color:#087d78}.point-summary.dropoff>svg{color:#326db1}.point-summary>div{display:grid;gap:5px;min-width:0}.point-summary span{font-size:12px;color:var(--text-muted)}.point-summary strong{font-size:13px;line-height:1.6;overflow-wrap:anywhere}.point-summary small{font-size:11px}.delivery-facts{display:grid;grid-template-columns:1fr 1fr;gap:16px 12px;margin:20px 0;padding:16px 0;border-block:1px solid var(--border-subtle)}.delivery-facts>div:last-child{grid-column:1/-1}.tariff-note{font-size:12px;line-height:1.6;color:var(--text-muted)}.delivery-terms .provider-note{margin-top:14px}.delivery-facts dt{font-size:12px;color:var(--text-muted);margin-bottom:5px}.delivery-facts dd{font-size:22px;font-weight:700;font-variant-numeric:tabular-nums}.delivery-facts small{font-size:13px;font-weight:500}.delivery-legs{display:grid;gap:10px;margin:16px 0}.delivery-legs>div{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:12px}.delivery-legs i{width:9px;height:9px;border-radius:50%;flex:none}.approach-key{background:#b44d40}.cargo-key{background:#087d78}.delivery-legs strong{margin-left:auto;font-variant-numeric:tabular-nums;font-weight:600}.delivery-terms{padding:14px;background:var(--bg-surface-subtle);border-radius:10px;margin:16px 0}.delivery-terms h4{font-size:12px;font-weight:650}.delivery-panel .delivery-terms p{margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}.delivery-panel .danger-action{color:#a9251b;background:#fce8e6;border:1px solid #efbbb5;font-weight:600;margin-top:14px;min-height:44px;padding:10px 16px}.delivery-panel .danger-action:hover{background:#f9d5d1}.delivery-offer{padding:14px;background:var(--bg-surface-subtle);border:1px solid var(--border-subtle);border-radius:12px;margin-top:12px}.delivery-panel button{min-height:44px}
</style>
<style>
.dark .delivery-panel .danger-action{background:#4b2426;color:#ffb4ab;border-color:#91514a}.dark .delivery-panel .danger-action:hover{background:#603032}
</style>
<style>
.dark .point-summary.pickup>svg{color:#8eddd2}.dark .point-summary.dropoff>svg{color:#b2ccff}
</style>

<style scoped>
.connection-workspace{margin-top:18px;border-top:1px solid var(--border-subtle);padding-top:14px}.connection-scope{font-size:13px;color:var(--text-muted)}.connection-messages ol{list-style:none;display:grid;gap:10px;padding:0;max-height:240px;overflow:auto}.connection-messages li{padding:12px;background:var(--bg-surface-subtle);border-radius:8px;overflow-wrap:anywhere}.connection-messages li strong{font-size:12px}.connection-messages li p{margin:4px 0;white-space:pre-wrap}.connection-workspace>button{display:block;margin-top:12px}.connection-messages form>button{border:1px solid var(--border-subtle)}
</style>

<style scoped>
.connected-title{font-size:15px;line-height:1.6;margin:12px 0}.connection-tabs{display:flex;gap:8px;margin:16px 0}.connection-tabs button{flex:1;font-weight:600;border:1px solid var(--border-subtle);background:var(--bg-surface-subtle)}.connection-tabs button[aria-pressed=true]{border-color:var(--color-primary);color:var(--map-primary-text,var(--color-primary))}.connection-tabs span{font-size:12px;margin-left:6px}.connection-workspace{margin-top:10px}
</style>

<style scoped>
.connection-messages form{display:flex;gap:8px;align-items:flex-end}.connection-messages form label{flex:1;margin:10px 0;min-width:0}.connection-messages textarea{min-height:54px;height:54px}.connection-messages form>button{margin-bottom:10px;flex:none}.connection-messages ol{margin:8px 0;max-height:150px}.delivery-panel .connection-scope{font-size:12px;line-height:1.5;margin:12px 0}.connection-messages li{padding:10px}
</style>

<style scoped>
.connection-tabs button{display:flex;align-items:center;justify-content:center;gap:6px}.chat-unread{background:#2563a4;color:white;padding:2px 6px;border-radius:5px}.sync-time{font-size:11px;color:var(--text-muted)}.channel-policy,.channel-closed{padding:10px 12px;background:var(--bg-surface-subtle);border:1px solid var(--border-subtle);border-radius:8px;font-size:12px;line-height:1.6}.delivery-panel header>div{flex:1}
</style>

<style scoped>.channel-policy summary{cursor:pointer;font-weight:600}.delivery-panel .channel-policy p{font-size:12px;margin:8px 0 0}</style>

<style scoped>
.delivery-panel.chat-mode{padding:0;overflow:hidden;display:flex;flex-direction:column}.chat-mode :deep(.connection-chat-room){flex:1;min-height:0}
.delivery-scroll{flex:1;min-height:0;overflow-y:auto;padding:18px;overscroll-behavior:contain}
.delivery-action-bar{flex:none;padding:10px 14px max(12px,env(safe-area-inset-bottom));border-top:1px solid var(--border-subtle);background:var(--bg-surface)}
.delivery-action-buttons{display:flex;flex-wrap:wrap;gap:8px}
.delivery-action-buttons>button{flex:1 1 auto;min-height:44px}
.delivery-action-bar .primary{width:auto;margin:0;padding-inline:12px}
.delivery-action-bar .offer-submit{width:100%}
.delivery-action-bar .step-actions{margin:0}
.delivery-chat-action{display:flex;justify-content:center;align-items:center;gap:7px;border:1px solid var(--border-subtle);background:var(--bg-surface-subtle);color:var(--map-primary-text,var(--color-primary));font-weight:650}
.delivery-action-bar .delivery-action-status{margin:0 0 8px;color:var(--text-muted);font-size:12px}
</style>

<style scoped>
.offer-heading{margin-top:20px}
.offer-heading h4,.delivery-offer h4{font-weight:650}
.delivery-offer p{margin:6px 0}
.offer-location{display:block}
button.offer-location{padding-inline:0;color:var(--map-primary-text,var(--color-primary));text-decoration:underline;text-underline-offset:3px}
button.offer-location[aria-pressed="true"]{font-weight:700}
</style>

<style scoped>
.public-duration{margin:16px 0}
.public-duration legend{font-weight:650;margin-bottom:8px}
.public-duration-options{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:8px}
.public-duration-options button{border:1px solid var(--border-subtle);background:var(--bg-surface-subtle);font-weight:600}
.public-duration-options button[aria-pressed="true"]{background:var(--color-primary);border-color:var(--color-primary);color:white}
.termination-callout{margin:14px 0 18px;padding:14px 16px;border-radius:12px;border:1px solid #f5c2bf;border-left:4px solid #c62828;background:#fdf2f2;display:grid;gap:6px}
.termination-callout.is-expired{border-color:#f6d49c;border-left-color:#b45309;background:#fff8eb}
.termination-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}
.termination-head strong{font-size:14px;color:#8e1b1b}
.termination-callout.is-expired .termination-head strong{color:#854d0e}
.termination-stage{font-size:11px;font-weight:650;padding:3px 8px;border-radius:6px;background:rgba(198,40,40,.1);color:#8e1b1b}
.termination-callout.is-expired .termination-stage{background:rgba(180,83,9,.12);color:#854d0e}
.termination-callout p{margin:0;font-size:13px;line-height:1.55;color:var(--text-main);white-space:pre-wrap;overflow-wrap:anywhere}
</style>
<style>
.dark .termination-callout{background:#3c1f21;border-color:#7c3a3e;border-left-color:#f87171}
.dark .termination-callout.is-expired{background:#3a2d17;border-color:#7b5c25;border-left-color:#fbbf24}
.dark .termination-callout .termination-head strong,.dark .termination-callout .termination-stage{color:#fecaca}
.dark .termination-callout.is-expired .termination-head strong,.dark .termination-callout.is-expired .termination-stage{color:#fde68a}
</style>

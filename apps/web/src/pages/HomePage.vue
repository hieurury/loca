<script setup lang="ts">
import '../ui/styles/map-workspace.css'
import '../ui/styles/request-status.css'
import {ownHubRequests,hubStatus,requestStatusTone,type HubRequest} from '../utils/request-hub'
import { computed, ref, onMounted, onUnmounted, onActivated, onDeactivated, watch, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import FeedbackHistory from '../ui/components/FeedbackHistory.vue'
import ActionModal from '../ui/components/ActionModal.vue'
import PublicRequestSession from '../ui/components/PublicRequestSession.vue'
import ConnectionNavigation from '../ui/components/ConnectionNavigation.vue'
import ServiceConnectionPanel from '../ui/components/ServiceConnectionPanel.vue'
import MapPreorderPanel from '../ui/components/MapPreorderPanel.vue'
import RequestCountdown from '../ui/components/RequestCountdown.vue'
import {responseDuration,responseSeconds} from '../utils/delivery-presentation'
import MapDeliveryPanel from '../ui/components/MapDeliveryPanel.vue'
import GoongMap from '../ui/components/GoongMap.vue'
import TourismExplorer from '../ui/components/TourismExplorer.vue'
import {workspaceMap,discoveryMode,validDiscoveryMode} from '../services/map-workspace'
import MapRightControls, { type MapTypeMode } from '../ui/components/MapRightControls.vue'
import MapTopNavbar from '../ui/components/MapTopNavbar.vue'
import CategoryFilterBar from '../ui/components/CategoryFilterBar.vue'
import ServicesResultsDrawer from '../ui/components/ServicesResultsDrawer.vue'
import ServiceDetailBottomPanel from '../ui/components/ServiceDetailBottomPanel.vue'
import NavigationHudBar from '../ui/components/NavigationHudBar.vue'
import ExternalNavWarningModal from '../ui/components/ExternalNavWarningModal.vue'
import { mapService, type MapConfigResponse } from '../services/map.service'
import { serviceApiService, type NearbyServiceItem } from '../services/service.service'
import { trackingSocketService } from '../services/tracking.socket'
import { navigationService, type VehicleType } from '../services/navigation.service'
import { useAuthStore } from '../store/auth'
import { resolveDevelopmentLocation } from '../utils/development-location'
import { accountLocation, type AccountLocation, type GpsSample } from '../services/account-location.service'
import { activeOwnedMapServices, approvedOwnedMapServices } from '../utils/map-markers'
import { servingRoute } from '../utils/serving-route'
import { useThemeStore } from '../store/theme'
import { defaultGpsStabilizer } from '../utils/gps-filter'
import { simulatedBookingLocation } from '../utils/booking-location'
import { Store, Bell, X, ArrowLeft, Car, UtensilsCrossed, Plus, Clock, ClipboardList } from 'lucide-vue-next'

defineOptions({name:'MapWorkspace'})
const router = useRouter()
const workspaceActive=ref(true)
const tourismExplorer=ref<InstanceType<typeof TourismExplorer>|null>(null)
const tourismFilterHost=ref<HTMLElement|null>(null)
const themeStore = useThemeStore()
const authStore = useAuthStore()
const activeOwnServices = computed(() => activeOwnedMapServices(authStore.user?.services || []).map(s => ({id:s.id,name:s.name})))
const approvedOwnServices = computed(() => approvedOwnedMapServices(authStore.user?.services || []).map(s => ({id:s.id,name:s.name})))
const route=useRoute()
const feedbackHistory = ref<InstanceType<typeof FeedbackHistory>>()
watch(() => [route.query.feedback, authStore.isAuthenticated, feedbackHistory.value], async ([open, authenticated]) => {
  if (open !== '1' || !authenticated || !feedbackHistory.value) return
  const { feedback, sourceKind, sourceId, ...query } = route.query
  feedbackHistory.value.open(
    (sourceKind === 'REQUEST' || sourceKind === 'CONNECTION') && typeof sourceId === 'string'
      ? { sourceKind, sourceId }
      : {},
  )
  await router.replace({ query })
}, { flush: 'post' })
const connectionPanel=ref<InstanceType<typeof ServiceConnectionPanel>|null>(null)
const pickingConnectionPoint=ref<'pickup'|'destination'|null>(null)
const privateSession=ref<any>(null)
const connectionScene=ref<any>(null)
const rideSessionFocused=computed(()=>!!privateSession.value && !privateSession.value.request.categoryId)
const requestHubOpen=ref(false)
type HubSection = 'current'|'processing'|'new'|'history'
const requestHubSection=ref<HubSection>('current')
let requestListOrigin: Exclude<HubSection, 'new'> | null = null
const requestHubContent=ref(false)
const preorderPanelOpen=ref(false)
const routeRequestKind=ref<'ride'|'delivery'|null>(null)
const directTarget=ref<{id:string;name:string}|null>(null)
const deliveryUnavailable=ref('')
function handleDeliveryUnavailable(service:{id:string;name:string}){
 const name=directTarget.value?.name||service.name
 closeRequestHub()
 handleUnselectServiceFromMap()
 nearbyServices.value=nearbyServices.value.filter(item=>item.id!==service.id)
 deliveryUnavailable.value=`${name} không còn trực tuyến. Phần đặt giao hàng đang thiết lập đã đóng. Vui lòng chọn dịch vụ khác.`
 void fetchNearbyServices(true)
}
const deliveryPanel=ref<InstanceType<typeof MapDeliveryPanel>|null>(null)
const deliveryRouteSummary=ref<{point:[number,number];text:string}|null>(null)
const deliveryChatOpen=ref(false),deliveryOpen=ref(false),deliveryPicking=ref<'pickup'|'dropoff'|null>(null),deliveryMarkers=ref<any[]>([]),hubDeliveryRequests=ref<HubRequest[]>([])
const isPickingPoint=computed(()=>!!deliveryPicking.value||!!pickingConnectionPoint.value)
const pointPickBack=ref<HTMLButtonElement|null>(null)
let pointPickOrigin:HTMLElement|null=null
watch(isPickingPoint,async active=>{
 if(active)pointPickOrigin=document.activeElement instanceof HTMLElement?document.activeElement:null
 await nextTick()
 if(active)pointPickBack.value?.focus()
 else if(pointPickOrigin?.isConnected)pointPickOrigin.focus()
})
function cancelPointPicking(){
 if(deliveryPicking.value)deliveryPanel.value?.cancelPointPick()
 if(pickingConnectionPoint.value)connectionPanel.value?.cancelPointPick()
 deliveryPicking.value=null;pickingConnectionPoint.value=null
}
function focusPointPickBack(event:KeyboardEvent){if(isPickingPoint.value){event.preventDefault();pointPickBack.value?.focus()}}

function requestFromRoute(value:{kind:'ride'|'delivery';start:[number,number];end:[number,number]}){
 const target=navigationSession.value.isActive?navigationSession.value.service:null
 const a={lng:value.start[0],lat:value.start[1]}
 const b=target&&Number.isFinite(target.latitude)&&Number.isFinite(target.longitude)?{lng:target.longitude,lat:target.latitude}:{lng:value.end[0],lat:value.end[1]}
 handleStopNavigation()
 mapRef.value?.clearRouteSelection()
 routeRequestKind.value=value.kind;directTarget.value=null;clearRequestLink();handleCloseDetailBottomPanel();preorderPanel.value?.close();isDrawerOpen.value=false;requestHubOpen.value=false;requestHubContent.value=true;requestHubSection.value='processing';
 if(value.kind==='delivery'){connectionPanel.value?.closePanel();deliveryPanel.value?.startFromRoute(a,b)}else{deliveryPanel.value?.close();void connectionPanel.value?.startFromRoute(a,b)}
}
function startDelivery(service?:{id:string;name?:string}){routeRequestKind.value=null;directTarget.value=service?{id:service.id,name:service.name||'Giao hàng'}:null;connectionPanel.value?.closePanel();preorderPanel.value?.close();handleCloseDetailBottomPanel();isDrawerOpen.value=false;requestHubOpen.value=!directTarget.value&&!routeRequestKind.value;requestHubContent.value=true;requestHubSection.value='processing';deliveryPanel.value?.start(service?.id||'')}
function startPublicFreight(){startDelivery();requestHubSection.value='new'}
function deliveryState(open:boolean){deliveryOpen.value=open;if(open){requestHubOpen.value=!directTarget.value&&!routeRequestKind.value;requestHubContent.value=true;connectionPanel.value?.closePanel();preorderPanel.value?.close()}else requestHubContent.value=false}
watch(()=>[route.query.delivery,route.query.channel],async ([value],previous)=>{if(value&&value===previous?.[0]){deliveryPanel.value?.setChatOpen(route.query.channel==='chat');return}if(!value)return;if(route.query.direct==='1')directTarget.value={id:String(route.query.serviceId||''),name:String(route.query.serviceName||'Giao hàng')};else directTarget.value=null;await nextTick();if(typeof value==='string'&&value!=='1'){requestHubOpen.value=!directTarget.value&&!routeRequestKind.value;requestHubContent.value=true;void deliveryPanel.value?.openHubRequest(value,route.query.channel==='chat'?'chat':'agreement')}else startDelivery(typeof route.query.serviceId==='string'?{id:route.query.serviceId,name:String(route.query.serviceName||'Giao hàng')}:undefined)},{immediate:true})

const hubConnectionRequests=ref<HubRequest[]>([]),hubFoodRequests=ref<HubRequest[]>([])
const allHubRequests=computed(()=>[...hubConnectionRequests.value,...hubFoodRequests.value,...hubDeliveryRequests.value])
const hubCounts=computed(()=>Object.fromEntries((['current','processing','history'] as const).map(tab=>[tab,ownHubRequests(allHubRequests.value,authStore.user?.id,tab).length])))
const activeHubCount=computed(()=>(hubCounts.value.current||0)+(hubCounts.value.processing||0))
const hubRequests=computed(()=>ownHubRequests(allHubRequests.value,authStore.user?.id,requestHubSection.value==='new'?'current':requestHubSection.value))
const historyKind = ref<HubRequest['kind'] | ''>('')
const historyStatus = ref('')
const historyDays = ref(0)
const historyFiltered = computed(() => !!(historyKind.value || historyStatus.value || historyDays.value))
const visibleHubRequests = computed(() => {
  if (requestHubSection.value !== 'history' || !historyFiltered.value) return hubRequests.value
  const since = Date.now() - historyDays.value * 86_400_000
  return hubRequests.value.filter(request =>
    (!historyKind.value || request.kind === historyKind.value) &&
    (!historyStatus.value || request.status === historyStatus.value) &&
    (!historyDays.value || request.createdAt >= since),
  )
})
function resetHistoryFilters() {
  historyKind.value = ''
  historyStatus.value = ''
  historyDays.value = 0
}
watch(() => authStore.user?.id, resetHistoryFilters)
const requestHubTabs = ref<HTMLElement|null>(null)
const requestClock = ref(Date.now())
const showsRequestList = computed(() => !requestHubContent.value && requestHubSection.value !== 'new')
const needsRequestClock = computed(() => preorderPanelOpen.value || (
  requestHubOpen.value && showsRequestList.value &&
  hubRequests.value.some(request => request.kind === 'food' && request.status === 'PENDING' && request.expiresAt)
))
watch(needsRequestClock, (active, _, cleanup) => {
  if (!active) return
  requestClock.value = Date.now()
  const timer = setInterval(() => { requestClock.value = Date.now() }, 1000)
  cleanup(() => clearInterval(timer))
})
async function backToHubList() {
  mapRef.value?.clearRouteSelection()
  hubSection(requestListOrigin ?? (requestHubSection.value === 'new' ? 'current' : requestHubSection.value))
  await nextTick()
  requestHubTabs.value?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus()
}
function openHubRequest(request:HubRequest){if(requestHubSection.value!=='new')requestListOrigin=requestHubSection.value;directTarget.value=null;requestHubContent.value=true;if(request.kind==='connection')connectionPanel.value?.openHubRequest(request.id);else if(request.kind==='delivery')deliveryPanel.value?.openHubRequest(request.id);else preorderPanel.value?.openHubRequest(request.id)}
function clearRequestLink(){if(!route.query.request&&!route.query.delivery)return;const query={...route.query};delete query.request;delete query.delivery;delete query.channel;delete query.serviceId;delete query.direct;delete query.serviceName;void router.replace({path:'/',query})}
const newRequestWarning=ref(false)
function hubSection(section:HubSection,confirmed=false){
 if(section==='new' && !confirmed && hubConnectionRequests.value.some(r=>r.customerId===authStore.user?.id && r.status==='ACCEPTED')){newRequestWarning.value=true;return}
 newRequestWarning.value=false
 requestListOrigin=null
 routeRequestKind.value=null
 directTarget.value=null
 clearRequestLink()
 deliveryPanel.value?.close();connectionPanel.value?.closePanel();preorderPanel.value?.close();requestHubOpen.value=true;requestHubSection.value=section;requestHubContent.value=false;handleCloseDetailBottomPanel();isDrawerOpen.value=false;tourismExplorer.value?.clearSelection()
 if(section==='new'){requestHubContent.value=true;connectionPanel.value?.openHub('new')}
}
function closeRequestHub(){requestListOrigin=null;mapRef.value?.clearRouteSelection();routeRequestKind.value=null;directTarget.value=null;clearRequestLink();deliveryPanel.value?.close();connectionPanel.value?.closePanel();preorderPanel.value?.close();requestHubOpen.value=false;requestHubContent.value=false;}
const showTourism=computed(()=>workspaceActive.value&&!requestHubOpen.value&&discoveryMode.value!=='services'&&!connectionPanelOpen.value&&!preorderPanelOpen.value&&!deliveryOpen.value&&!selectedServiceId.value&&!isDetailBottomPanelOpen.value&&!navigationSession.value.isActive&&!privateSession.value&&!waitingMap.value&&!isPickingPoint.value)
const showServices=computed(()=>discoveryMode.value!=='tourism')
const tourismSearch=ref('')
const workspaceSearch=computed(()=>discoveryMode.value==='services'?searchKeyword.value:tourismSearch.value)
function searchWorkspace(value:string){if(discoveryMode.value==='services'){if(value)handleSearch(value);else handleClearSearch()}else{tourismSearch.value=value;if(discoveryMode.value==='both')handleSearch(value)}}
function selectTourism(){handleCloseDetailBottomPanel();isDrawerOpen.value=false;mapRef.value?.clearSelectedService(false)}
function changeDiscoveryMode(mode:'tourism'|'services'|'both'){closeRequestHub();discoveryMode.value=mode;router.replace({path:'/',query:{...route.query,layers:mode}});connectionPanel.value?.closePanel();preorderPanel.value?.close();preorderPanelOpen.value=false;handleCloseDetailBottomPanel();handleStopNavigation();isDrawerOpen.value=false;tourismExplorer.value?.clearSelection();mapRef.value?.clearSelectedService(false);if(mode==='tourism')mapRef.value?.hideCoverageCircle();else fetchNearbyServices(true)}
watch(()=>route.query.layers,mode=>{if(mode!==undefined)discoveryMode.value=validDiscoveryMode(mode)},{immediate:true})
onActivated(()=>{workspaceActive.value=true;nextTick(()=>workspaceMap.value?.resize())})
onDeactivated(()=>{workspaceActive.value=false})
const waitingMap=ref<any>(null)
let focusedWaitingKey=""
const connectionPanelOpen=ref(false)
const preorderPanel=ref<InstanceType<typeof MapPreorderPanel>|null>(null)
watch([connectionPanelOpen,preorderPanelOpen],([connection,preorder])=>{if(connection||preorder){requestHubOpen.value=!directTarget.value&&!routeRequestKind.value;requestHubContent.value=true;}else if(!deliveryOpen.value)requestHubContent.value=false})
function startPreorder(service:NearbyServiceItem){routeRequestKind.value=null;deliveryPanel.value?.close();clearRequestLink();directTarget.value={id:service.id,name:service.name};requestHubSection.value='processing';connectionPanel.value?.closePanel();handleCloseDetailBottomPanel();handleStopNavigation();preorderPanel.value?.start(service)}
watch(preorderPanelOpen,open=>{if(open){connectionPanel.value?.closePanel();isDetailBottomPanelOpen.value=false;isDrawerOpen.value=false;mapRef.value?.clearSelectedService(false)}})
watch(connectionPanelOpen,open=>{if(open)preorderPanel.value?.close()})
const bookingServices=ref<any[]>([])
const detailBooking=computed(()=>bookingServices.value.find(s=>s.id===selectedServiceForDetail.value?.id))
const connectionMapReady=ref(false)
const draftConnectionMarkers=ref<any[]>([])
let focusedDraftKey='',draftFocusGeneration=0
async function handleDraftPoints(points:any[]){
 draftConnectionMarkers.value=points
 const pickup=points.length===1 && points[0]?.markerKind==='pickup' ? points[0] : null
 if(!pickup){focusedDraftKey='';draftFocusGeneration++;return}
 const key=`${pickup.longitude},${pickup.latitude}`
 if(key===focusedDraftKey)return
 focusedDraftKey=key;const generation=++draftFocusGeneration
 await nextTick()
 if(generation===draftFocusGeneration && connectionPanelOpen.value && !waitingMap.value && !bookingPreviewRoutes.value.length)mapRef.value?.focusDetailLocation([pickup.longitude,pickup.latitude],false)
}
const publicRequestMarkers=ref<any[]>([])
const publicFreightMarkers=ref<any[]>([])
function selectMapRequest(user:{id:string}){
 if(user.id.startsWith('public-request-'))connectionPanel.value?.focusRequest(user.id.slice(15))
 else if(user.id.startsWith('public-delivery-')){
  routeRequestKind.value=null;directTarget.value=null;clearRequestLink();connectionPanel.value?.closePanel();preorderPanel.value?.close()
  requestHubOpen.value=true;requestHubContent.value=true;requestHubSection.value='current'
  void deliveryPanel.value?.openHubRequest(user.id.slice(16))
 }
}
const waitingMarkers=computed(()=>{
 const session=waitingMap.value
 if(!session)return []
 const point = session.customer || session.request.pickup
 const markers = [{
   id: 'waiting-customer',
   name: session.customer ? 'Bạn' : session.requestKind==='ASSISTANCE'?'Điểm đến hỗ trợ':'Điểm đón',
   activityLabel: session.customer ? 'Vị trí của bạn' : session.requestKind==='ASSISTANCE'?'Chỗ khách yêu cầu hỗ trợ':'Điểm đón đã chọn',
   latitude: point.lat,
   longitude: point.lng,
   role: 'customer',
 }]
 const service=session.service
 if(Number.isFinite(service?.latitude)&&Number.isFinite(service?.longitude))markers.push({id:'waiting-service',name:'Phương tiện',activityLabel:service.name,latitude:service.latitude,longitude:service.longitude,role:'provider'})
 return markers
})
function refitWaitingMap(){
 focusedWaitingKey="";
 if(waitingMap.value)focusWaitingMap();
 else if(navigationSession.value.isActive && navigationSession.value.routeCoordinates.length)mapRef.value?.drawRoute(navigationSession.value.routeCoordinates,true);
 else if(bookingPreviewRoutes.value.length)mapRef.value?.drawBookingRoutes(bookingPreviewRoutes.value,true);
 else if(isDetailBottomPanelOpen.value && selectedServiceForDetail.value)mapRef.value?.focusDetailLocation([selectedServiceForDetail.value.longitude,selectedServiceForDetail.value.latitude]);
 else if(connectionPanelOpen.value && draftConnectionMarkers.value.length===1){const pickup=draftConnectionMarkers.value[0];mapRef.value?.focusDetailLocation([pickup.longitude,pickup.latitude],false);}
}
function focusWaitingMap(){
 if(!connectionMapReady.value||!waitingMap.value)return
 const key=JSON.stringify([waitingMap.value.request.id,waitingMarkers.value.map(m=>[m.latitude,m.longitude])])
 if(key===focusedWaitingKey)return
 focusedWaitingKey=key
 mapRef.value?.hideCoverageCircle()
 mapRef.value?.fitBookingPoints(waitingMarkers.value.map(m=>[m.longitude,m.latitude] as [number,number]))
 if(bookingPreviewRoutes.value.length)mapRef.value?.drawBookingRoutes(bookingPreviewRoutes.value,false)
}
watch(waitingMarkers,()=>{if(!waitingMap.value){focusedWaitingKey="";return} focusWaitingMap()})
const privateMarkers=computed(()=>{
 if(waitingMap.value)return waitingMarkers.value

 if(deliveryOpen.value)return [...deliveryMarkers.value,...publicFreightMarkers.value]
 if(!privateSession.value)return [...draftConnectionMarkers.value,...publicRequestMarkers.value,...publicFreightMarkers.value]
 const {request,positions,actorId}=privateSession.value
 return [{id:'pickup-'+request.id,name:request.categoryId?'Vị trí yêu cầu':'Điểm hẹn',activityLabel:request.categoryId?'Vị trí đã công khai':'Điểm đón đã chọn',latitude:request.pickup.lat,longitude:request.pickup.lng,role:'customer'},...Object.entries(positions).map(([id,p]:any)=>({id,name:id===actorId?'Bạn trong phiên':'Bên đã kết nối',activityLabel:'Vị trí riêng trong kết nối',latitude:p.point.lat,longitude:p.point.lng,role:'provider'}))]
})
const bookingPreviewRoutes=ref<any[]>([])
let previewViewportKey = ''
watch(connectionPanelOpen, open => { if (!open) {previewViewportKey = '';if(!preorderPanelOpen.value&&!deliveryOpen.value)requestHubContent.value=false;}else {isDetailBottomPanelOpen.value=false;isDrawerOpen.value=false;mapRef.value?.clearSelectedService(false);} })
function previewConnectionRoutes(routes:any[]) {
 bookingPreviewRoutes.value=routes
 if(routes.length && connectionMapReady.value){
   const key=JSON.stringify(routes.map(r=>[r.role,r.coordinates?.[0],r.coordinates?.at(-1)]))
   mapRef.value?.drawBookingRoutes(routes,key!==previewViewportKey)
   previewViewportKey=key
 }
 else if(!routes.length && (!privateSession.value || privateSession.value.request.categoryId) && !navigationSession.value.isActive)mapRef.value?.clearRoute()
}
function connectionRoute(coordinates:any){if(privateSession.value)return;if(coordinates)mapRef.value?.drawRoute(coordinates,true);else if(!navigationSession.value.isActive)mapRef.value?.clearRoute()}
function startBooking(service: NearbyServiceItem) {
 routeRequestKind.value = null
 deliveryPanel.value?.close()
 clearRequestLink()
 requestHubSection.value = 'processing'
 handleCloseDetailBottomPanel()
 handleStopNavigation()
 const started = connectionPanel.value?.start(service)
 directTarget.value = started ? {id: service.id, name: service.name} : null
}
function focusPrivateConnection(){ /* The navigation scene controls camera after ACCEPTED. */ }
watch(()=>privateSession.value?.request.id,id=>{
 if(!id){connectionScene.value=null;if(!navigationSession.value.isActive)mapRef.value?.clearRoute();return}
 requestHubSection.value='processing'
 handleStopNavigation()
 isExternalModalOpen.value=false
 isDrawerOpen.value=false
 isDetailBottomPanelOpen.value=false
 pickingConnectionPoint.value=null
 focusPrivateConnection()
})
function pickConnectionPoint(point:{lat:number;lng:number}){if(pickingConnectionPoint.value)connectionPanel.value?.pickPoint({lat:point.lat,lng:point.lng})}
watch(()=>route.query.request,async id=>{if(typeof id!=='string')return;await nextTick();requestHubSection.value='processing';requestHubOpen.value=true;requestHubContent.value=false;connectionPanel.value?.openHubRequest(id)},{immediate:true})
watch(()=>route.query.connections,()=>{if(route.query.connections)connectionPanel.value?.openActivity()})

const mapConfig = ref<MapConfigResponse | null>(null)
const mapRef = ref<InstanceType<typeof GoongMap> | null>(null)
const currentZoom = ref<number>(12)
const isLocating = ref<boolean>(false)
const isAtUserLocation = ref<boolean>(false)
const currentRadius = ref<number | null>(3.0)
const currentMapType = ref<MapTypeMode>('street')

// Khu vực khám phá mặc định; không phải vị trí GPS của người dùng.
const FIXED_USER_COORDS: [number, number] = [105.768795, 10.030595]
const userCoords = ref<[number, number] | null>(null)
const currentUserPoint = computed(() => userCoords.value ? { lng: userCoords.value[0], lat: userCoords.value[1] } : null)
const userAccuracy = ref<number | null>(null)
const gpsQualityLabel = ref<string>(simulatedBookingLocation?.label || 'Chưa bật định vị')
let watchPositionId: number | null = null
const deliveryGps = ref<{fix:GpsSample|null;status:'live'|'approximate'|'last-known'}|null>(null)
const displayedUserCoords = computed<[number, number]|null>(() => {
  const fix = deliveryGps.value?.fix
  return fix ? [fix.lng, fix.lat] : userCoords.value
})
const displayedUserAccuracy = computed(() => deliveryGps.value?.fix?.accuracy ?? userAccuracy.value ?? undefined)
const deliveryPositionNote = computed(() => {
  const gps = deliveryGps.value
  if (!gps || gps.status === 'live') return ''
  if (gps.status === 'approximate') return 'Vị trí gần đúng'
  return !gps.fix && userAccuracy.value === null ? 'Vị trí mô phỏng' : 'Vị trí gần nhất'
})

// Dịch vụ, Tìm kiếm và Bộ lọc
let liveServicesTimer: ReturnType<typeof setInterval> | null = null
const activeCategory = ref<string>('all')
const nearbyServices = ref<NearbyServiceItem[]>([])
const isLoadingServices = ref<boolean>(false)
const selectedServiceId = ref<string | null>(null)
const selectedServiceForDetail = ref<NearbyServiceItem | null>(null)
const isDetailBottomPanelOpen = ref<boolean>(false)
const showSelectedServiceRoute = ref(false)
const selectedServiceDetailVisible = computed(() => !connectionPanelOpen.value && !preorderPanelOpen.value && !privateSession.value && isDetailBottomPanelOpen.value)
const selectedServingRoute = computed(() => selectedServiceDetailVisible.value && showSelectedServiceRoute.value ? servingRoute(selectedServiceForDetail.value?.connectionDetails) : null)
watch(() => [selectedServiceId.value, selectedServiceDetailVisible.value], () => { showSelectedServiceRoute.value = false })
const isDrawerOpen = ref<boolean>(false)
const searchKeyword = ref<string>('')

// Trạng thái Điều hướng Navigation
const navigationSession = navigationService.session
const isExternalModalOpen = ref<boolean>(false)
const pendingExternalService = ref<NearbyServiceItem | null>(null)


/**
 * Tính khoảng cách (km) giữa 2 tọa độ địa lý (Haversine Formula)
 */
function calculateDistanceKm(c1: [number, number], c2: [number, number]): number {
  const R = 6371
  const dLat = ((c2[1] - c1[1]) * Math.PI) / 180
  const dLng = ((c2[0] - c1[0]) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((c1[1] * Math.PI) / 180) *
      Math.cos((c2[1] * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}

/**
 * Tính toán URL style bản đồ Goong theo loại và theme hiện tại
 */
function computeStyleUrl(key: string, type: MapTypeMode, isDark: boolean): string {
  if (type === 'satellite') {
    return `https://tiles.goong.io/assets/goong_satellite.json?api_key=${key}`
  }
  const assetName = isDark ? 'goong_map_dark' : 'goong_map_web'
  return `https://tiles.goong.io/assets/${assetName}.json?api_key=${key}`
}

function syncMapUserPosition(fly = false, animate = false) {
  const coords = displayedUserCoords.value
  if (!coords) {
    mapRef.value?.clearUserLocation()
    return
  }
  const accuracy = displayedUserAccuracy.value
  mapRef.value?.setUserLocation(coords, fly, accuracy, animate, deliveryGps.value?.fix ? 'GPS của bạn' : gpsQualityLabel.value)
}

watch(deliveryGps, (gps, previous) => {
  if (gps && !previous) mapRef.value?.hideCoverageCircle()
  if (gps?.fix && gps.status === 'live') applyAccountLocation({ ...gps.fix, source: 'gps' })
  syncMapUserPosition()
})

/** GPS chỉ được yêu cầu sau hành động định vị rõ ràng của người dùng. */
function startGeolocationTracking(flyOnFirstFix = true, onLocated?: () => void) {
  if (!navigator.geolocation) return
  const generation = ++developmentLocationGeneration
  const actor = authStore.user?.id
  isLocating.value = true
  navigator.geolocation.getCurrentPosition(async position => {
    if (generation !== developmentLocationGeneration || actor !== authStore.user?.id) return
    const sample = { lat: position.coords.latitude, lng: position.coords.longitude, accuracy: position.coords.accuracy, capturedAt: position.timestamp }
    try {
      const point = actor ? await accountLocation.save(sample) : { ...sample, source: 'gps' as const }
      if (generation !== developmentLocationGeneration || actor !== authStore.user?.id) return
      if (point) {
        applyAccountLocation(point, flyOnFirstFix && !privateSession.value)
        isAtUserLocation.value = true
        onLocated?.()
      }
    } catch {
      if (generation === developmentLocationGeneration && !userCoords.value) gpsQualityLabel.value = 'Chưa đồng bộ được GPS. Hãy thử lại.'
    } finally {
      if (generation === developmentLocationGeneration) isLocating.value = false
    }
  }, () => {
    if (generation !== developmentLocationGeneration) return
    isLocating.value = false
    isAtUserLocation.value = false
    if (!userCoords.value) gpsQualityLabel.value = 'Chưa lấy được GPS; bạn vẫn có thể chọn điểm trên bản đồ'
  }, {enableHighAccuracy:true,timeout:15000,maximumAge:5000})
}

let developmentLocationGeneration = 0
let accountGpsExpiresAt = 0
function applyAccountLocation(point: AccountLocation, fly = false) {
  userCoords.value = [point.lng, point.lat]
  userAccuracy.value = point.source === 'gps' ? point.accuracy : null
  accountGpsExpiresAt = point.source === 'gps' && authStore.user?.id ? point.capturedAt + 60_000 : 0
  gpsQualityLabel.value = point.source === 'gps' ? 'GPS của bạn' : 'Vị trí dịch vụ của bạn · mô phỏng'
  if (!deliveryGps.value?.fix) syncMapUserPosition(fly && !deliveryGps.value, fly)
  if (fly && currentRadius.value !== null) mapRef.value?.showCoverageCircle(userCoords.value, currentRadius.value)
  fetchNearbyServices(true)
}

watch(() => JSON.stringify([authStore.user?.id, authStore.user?.services?.map(s => [s.id, s.approvalStatus, s.isActive])]), async () => {
  const generation = ++developmentLocationGeneration
  isLocating.value = false
  userCoords.value = null
  userAccuracy.value = null
  accountGpsExpiresAt = 0
  if (!deliveryGps.value?.fix) mapRef.value?.clearUserLocation()
  try {
    const resolved = authStore.user?.id ? await accountLocation.read() : null
    if (generation !== developmentLocationGeneration) return
    if (resolved) { applyAccountLocation(resolved, showServices.value); return }
    const point = await resolveDevelopmentLocation(authStore.user, serviceApiService.getServiceById)
    if (generation !== developmentLocationGeneration) return
    if (!point) { gpsQualityLabel.value = 'Chưa bật định vị'; return }
    userCoords.value = [point.lng, point.lat]
    gpsQualityLabel.value = point.label
    userAccuracy.value = null
    if (!deliveryGps.value?.fix) syncMapUserPosition(showServices.value && !deliveryGps.value)
    fetchNearbyServices(true)
  } catch {
    if (generation === developmentLocationGeneration) gpsQualityLabel.value = 'Chưa tải được vị trí'
  }
}, { immediate: true })

let unbindMove: (() => void) | null = null
let unbindStatus: (() => void) | null = null
let stopWatchSocket: (() => void) | null = null
let accountPositionTimer: ReturnType<typeof setInterval> | undefined

async function refreshAccountPosition() {
  if (!authStore.user?.id || !workspaceActive.value || isLocating.value || deliveryGps.value?.fix) return
  if (accountGpsExpiresAt > Date.now()) return
  const generation = developmentLocationGeneration
  try {
    const point = await accountLocation.read()
    if (generation !== developmentLocationGeneration || isLocating.value || deliveryGps.value?.fix) return
    if (point && (point.lat !== userCoords.value?.[1] || point.lng !== userCoords.value?.[0] || accountGpsExpiresAt)) {
      applyAccountLocation(point)
    } else if (!point && accountGpsExpiresAt) {
      accountGpsExpiresAt = 0
      userCoords.value = null
      userAccuracy.value = null
      gpsQualityLabel.value = 'Chưa có vị trí GPS mới'
      syncMapUserPosition()
    }
  } catch { /* Preserve the most recent known position on connection failure. */ }
}

onMounted(async () => {
  accountPositionTimer = setInterval(() => void refreshAccountPosition(), 5000)
  window.addEventListener("resize", refitWaitingMap)
  if(route.query.connections)connectionPanel.value?.openActivity()
  try {
    const rawConfig = await mapService.getMap()
    const initialStyleUrl = computeStyleUrl(
      rawConfig.mapTilesKey,
      currentMapType.value,
      themeStore.isDark,
    )
    mapConfig.value = {
      ...rawConfig,
      defaultCenter: FIXED_USER_COORDS,
      defaultZoom: discoveryMode.value==='services'?rawConfig.defaultZoom:12,
      styleUrl: initialStyleUrl,
    }
  } catch (err) {
    console.error('Failed to load map config in HomePage:', err)
  }

  // Tự động hỏi quyền vị trí GPS từ người dùng khi vừa vào ứng dụng
  // Không tự xin GPS khi tải bản đồ.

  // Tải danh sách dịch vụ mặc định quanh khu vực
  fetchNearbyServices()

  // Kết nối Socket.io Real-time Tracking (Redis Geo backend)
  trackingSocketService.connect()

  // Lắng nghe sự kiện di chuyển thời gian thực từ WebSocket
  unbindMove = trackingSocketService.onServiceMoved(async (evt) => {
    if (evt.isActive === false) {
      nearbyServices.value = nearbyServices.value.filter((s) => s.id !== evt.serviceId)
      if (selectedServiceId.value === evt.serviceId) handleUnselectServiceFromMap()
      return
    }
    // 1. Cập nhật chuyển động trượt êm mượt (lerp 60fps) trên GoongMap
    // Coordinate/heading updates below are reconciled once by GoongMap.

    // 2. Đồng bộ tọa độ trong mảng nearbyServices
    const existingIndex = nearbyServices.value.findIndex((s) => s.id === evt.serviceId)
    if (existingIndex !== -1) {
      const svc = nearbyServices.value[existingIndex]
      svc.latitude = evt.lat
      svc.longitude = evt.lng
      svc.isLiveLocation = true
      svc.locationSampleAt = evt.updatedAt || Date.now()
      if (evt.bearing !== undefined) svc.bearing = evt.bearing
      if (evt.speedKmH !== undefined) svc.speedKmH = evt.speedKmH
    } else {
      // Xe mới vào vùng quan sát -> nạp bổ sung ngầm không giật màn hình
      fetchNearbyServices(true)
    }

    if (selectedServiceForDetail.value?.id === evt.serviceId) {
      Object.assign(selectedServiceForDetail.value,{latitude:evt.lat,longitude:evt.lng,isLiveLocation:true,locationSampleAt:evt.updatedAt||Date.now()})
    }
    // 3. Nếu người dùng đang trong phiên điều hướng trực tiếp đến xe này
    if (
      navigationSession.value.isActive &&
      navigationSession.value.service?.id === evt.serviceId
    ) {
      const rerouted = await navigationService.handleServiceMoved(evt.serviceId, [evt.lng, evt.lat])
      if (rerouted && navigationSession.value.routeCoordinates.length > 0) {
        mapRef.value?.drawRoute(navigationSession.value.routeCoordinates, false)
      } else {
        // Cập nhật điểm chốt cuối bám sát xe đang lăn bánh (Elastic Tail)
        mapRef.value?.updateRouteTail([evt.lng, evt.lat])
      }
    }
  })

  // Lắng nghe thay đổi trạng thái hoạt động (mở/đóng cửa)
  unbindStatus = trackingSocketService.onStatusChanged((evt) => {
    const owned = authStore.user?.services?.find(s => s.id === evt.serviceId)
    if (owned) { owned.online=evt.isActive===true; if (!evt.presenceOnly && evt.isActive !== undefined) owned.isActive = evt.isActive; if (!evt.presenceOnly && evt.status) owned.status = evt.status }
    const existing = nearbyServices.value.find((s) => s.id === evt.serviceId)
    const detail=selectedServiceForDetail.value
    if(detail && detail.id===evt.serviceId)Object.assign(detail,{online:evt.isActive!==false,operatingStatus:evt.status,...(!evt.presenceOnly && evt.isActive!==undefined?{isActive:evt.isActive}:{})})
    if (evt.isActive === false) {
      nearbyServices.value = nearbyServices.value.filter((s) => s.id !== evt.serviceId)
      if (selectedServiceId.value === evt.serviceId && !owned) handleUnselectServiceFromMap()
      return
    }
    if (existing) {
      existing.operatingStatus = evt.status
      if (evt.isActive !== undefined) existing.isActive = evt.isActive
    } else if (evt.isActive === true) {
      fetchNearbyServices(true)
    }
  })

  // Thiết lập cơ chế Polling thông minh (Adaptive Polling):
  // Khi WebSocket online: Polling mỗi 20s để đồng bộ dữ liệu tĩnh (reviews, giá, sao)
  // Khi WebSocket offline/mất mạng: Tự động fallback polling 3s để không mất dấu xe
  function setupAdaptivePolling() {
    if (liveServicesTimer) {
      clearInterval(liveServicesTimer)
    }
    const interval = trackingSocketService.isConnected.value ? 20000 : 3000
    liveServicesTimer = setInterval(() => {
      fetchNearbyServices(true)
    }, interval)
  }

  setupAdaptivePolling()
  stopWatchSocket = watch(
    () => trackingSocketService.isConnected.value,
    (connected) => {
      console.log(`[LOCA Real-Time] Chế độ kết nối: ${connected ? 'WebSocket (Redis Real-time)' : 'HTTP Polling Fallback'}`)
      setupAdaptivePolling()
      if (connected && userCoords.value) {
        trackingSocketService.subscribeArea(userCoords.value[1], userCoords.value[0], currentRadius.value || 5.0)
      }
    },
  )
})

onUnmounted(() => {
  clearInterval(accountPositionTimer)
  workspaceMap.value=null
  developmentLocationGeneration++
  window.removeEventListener("resize", refitWaitingMap)
  if (liveServicesTimer) {
    clearInterval(liveServicesTimer)
    liveServicesTimer = null
  }
  if (unbindMove) unbindMove()
  if (unbindStatus) unbindStatus()
  if (stopWatchSocket) stopWatchSocket()
  trackingSocketService.disconnect()
  if (watchPositionId !== null && navigator.geolocation) {
    navigator.geolocation.clearWatch(watchPositionId)
    watchPositionId = null
  }
  defaultGpsStabilizer.reset()
})

// Tự động đồng bộ giao diện bản đồ đường phố khi theme hệ thống thay đổi
watch(
  () => themeStore.isDark,
  (isDark) => {
    if (currentMapType.value === 'street' && mapConfig.value?.mapTilesKey) {
      const targetStyleUrl = computeStyleUrl(mapConfig.value.mapTilesKey, 'street', isDark)
      mapRef.value?.setMapStyle(targetStyleUrl)
    }
  },
)

function handleZoomIn() {
  mapRef.value?.zoomIn()
}

function handleZoomOut() {
  mapRef.value?.zoomOut()
}

function handleResetNorth() {
  mapRef.value?.resetNorth()
}

function handleChangeStyle(styleUrl: string) {
  mapRef.value?.setMapStyle(styleUrl)
}

function handleChangeMapType(type: MapTypeMode) {
  currentMapType.value = type
}

function handleMoveEnd(evt: { center: [number, number]; zoom: number }) {
  currentZoom.value = evt.zoom
  // Kiểm tra xem góc nhìn hiện tại của bản đồ có đang ở gần vị trí GPS người dùng không
  if (userCoords.value) {
    const dist = calculateDistanceKm(evt.center, userCoords.value)
    isAtUserLocation.value = dist < 0.3 // Trong bán kính 300m coi như đang ở vị trí người dùng
  } else {
    isAtUserLocation.value = false
  }
}

function handleMapLoad(map: any) {
  if (map) {
    workspaceMap.value=map
    connectionMapReady.value=true
    currentZoom.value = map.getZoom()
    // Nếu đã nhận được tọa độ GPS trước khi map hoàn tất tải, cắm marker ngay
    syncMapUserPosition(showServices.value && !deliveryGps.value, !deliveryGps.value)
    if (!deliveryGps.value && showServices.value && userCoords.value && currentRadius.value !== null) {
      mapRef.value?.showCoverageCircle(userCoords.value, currentRadius.value)
    }
    focusPrivateConnection()
    focusWaitingMap()
    if(bookingPreviewRoutes.value.length)mapRef.value?.drawBookingRoutes(bookingPreviewRoutes.value)
    // Tự động tải danh sách dịch vụ lân cận ngay khi map sẵn sàng
    fetchNearbyServices()
  }
}

/**
 * Xử lý khi người dùng nhấn nút "Vị trí của tôi" trên thanh điều khiển:
 * Nếu đã có tọa độ GPS: Bay ngay về vị trí đó tức thì và kích hoạt animation nảy marker
 * Nếu chưa có: Khởi động luồng định vị GPS từ đầu
 */
function handleLocateMe() {
  const coords = displayedUserCoords.value
  if (deliveryGps.value && !deliveryGps.value.fix) deliveryPanel.value?.enableCourierGps()
  if (coords && mapRef.value) {
    mapRef.value.flyTo(coords, 16)
    isAtUserLocation.value = true
    mapRef.value.playUserMarkerAnimation()
    if (currentRadius.value !== null) {
      mapRef.value.showCoverageCircle(coords, currentRadius.value)
    }
    // Không gọi lại startGeolocationTracking để tránh tạo watcher mới gây giật marker
  }
  if (!deliveryGps.value) {
    startGeolocationTracking(true)
  }
}

function handleChangeRadius(radiusKm: number | null) {
  currentRadius.value = radiusKm
  if (!mapRef.value) return

  if (radiusKm === null) {
    mapRef.value.hideCoverageCircle()
  } else if (displayedUserCoords.value) {
    mapRef.value.showCoverageCircle(displayedUserCoords.value, radiusKm)
  }
  fetchNearbyServices()
}

/**
 * Tải danh sách dịch vụ trong phạm vi bán kính và theo danh mục đang chọn
 * silent: true = cập nhật ngầm không bật cờ loading toàn màn hình (dùng cho realtime polling)
 */
async function fetchNearbyServices(silent = false) {
  if(!workspaceActive.value || (!showServices.value && !connectionPanelOpen.value))return
  // Mặc định tọa độ người dùng LOCA: 10.030595, 105.768795
  const coords = userCoords.value || [105.768795, 10.030595]
  if (!silent) {
    isLoadingServices.value = true
  }
  try {
    const res = await serviceApiService.getNearbyServices({
      lat: coords[1],
      lng: coords[0],
      radius: currentRadius.value !== null ? currentRadius.value : 5.0,
      category: activeCategory.value === 'all' ? undefined : activeCategory.value,
      keyword: searchKeyword.value.trim() || undefined,
      limit: 60,
    })
    nearbyServices.value = (res.items || []).filter((service) => service.isActive !== false)
    if (!silent) {
      console.log(`[LOCA Map] Đã nạp thành công ${nearbyServices.value.length} dịch vụ lân cận quanh tọa độ [${coords[1]}, ${coords[0]}]:`, nearbyServices.value.map(s => `${s.name} (${s.latitude}, ${s.longitude})`))
    }
  } catch (err) {
    console.error('[LOCA Map] Lỗi kết nối khi tải danh sách dịch vụ lân cận:', err)
  } finally {
    if (!silent) {
      isLoadingServices.value = false
    }
  }
}

function handleSelectCategory(catSlug: string) {
  activeCategory.value = catSlug
  // Sidebar bên trái chỉ tự động hiện khi dùng bộ lọc (khác 'all')
  if (catSlug !== 'all') {
    isDrawerOpen.value = true
  } else if (!searchKeyword.value.trim()) {
    isDrawerOpen.value = false
  }
  fetchNearbyServices()
}

function handleSearch(query: string) {
  searchKeyword.value = query
  // Sidebar bên trái chỉ tự động hiện khi đang tìm kiếm
  if (query.trim()) {
    isDrawerOpen.value = true
  } else if (activeCategory.value === 'all') {
    isDrawerOpen.value = false
  }
  fetchNearbyServices()
}

function handleClearSearch() {
  searchKeyword.value = ''
  if (activeCategory.value === 'all') {
    isDrawerOpen.value = false
  }
  fetchNearbyServices()
}

function handleSelectServiceFromDrawer(svc: NearbyServiceItem) {
  tourismExplorer.value?.clearSelection()
   connectionPanel.value?.closePanel()
  preorderPanel.value?.close()
  selectedServiceId.value = svc.id
  selectedServiceForDetail.value = svc
  mapRef.value?.flyToService(svc.id, 16.5)
}

function handleSelectServiceFromMap(svc: NearbyServiceItem) {
  tourismExplorer.value?.clearSelection()
   selectedServiceId.value = svc.id
  selectedServiceForDetail.value = svc
}

function handleOwnerServiceUpdated(service:NearbyServiceItem) {
  if(selectedServiceForDetail.value?.id===service.id)Object.assign(selectedServiceForDetail.value,service)
  const owned=authStore.user?.services?.find(s=>s.id===service.id)
  if(owned){owned.isActive=service.isActive;if(service.operatingStatus)owned.status=service.operatingStatus}
  fetchNearbyServices(true)
}
function handleUnselectServiceFromMap() {
  showSelectedServiceRoute.value=false
  if(!navigationSession.value.isActive)mapRef.value?.clearRoute()
  selectedServiceId.value = null
  selectedServiceForDetail.value = null
  isDetailBottomPanelOpen.value = false
}

async function handleDetailServiceFromMap(svc: NearbyServiceItem) {
  closeRequestHub()
  tourismExplorer.value?.clearSelection()
   connectionPanel.value?.closePanel()
  preorderPanel.value?.close()
  selectedServiceId.value = svc.id
  selectedServiceForDetail.value = svc
  isDetailBottomPanelOpen.value = true
  await nextTick()
  mapRef.value?.focusDetailLocation([svc.longitude,svc.latitude])
}

function handleCloseDetailBottomPanel() {
  showSelectedServiceRoute.value=false
  isDetailBottomPanelOpen.value = false
  // Khi đóng Bottom Panel chi tiết, tự động untarget marker và zoom out lại như cũ
  mapRef.value?.clearSelectedService(true)
  selectedServiceId.value = null
  selectedServiceForDetail.value = null
}

watch([()=>route.query.place,()=>route.path,workspaceMap,tourismExplorer],([id,path,map,explorer])=>{
  if(path==='/' && typeof id==='string' && map && explorer) void explorer.openPlace(id)
},{flush:'post'})

function handleTabNavigate(tabId: string) {
   connectionPanel.value?.closePanel()
  isDetailBottomPanelOpen.value=false
  if(tabId==='catalog'){void router.push('/catalog');return}
  if(tabId==='map')return
}

function handleLanguageChange(lang: 'vi' | 'en') {
  console.log('Đổi ngôn ngữ giao diện:', lang)
}

function handleUserAction(action: 'profile' | 'bookmarks' | 'settings' | 'logout') {
  if (action === 'profile') {
    router.push('/profile')
  }
}

/**
 * Bắt đầu điều hướng In-App LOCA
 */
async function handleStartNavigateLoca(service: NearbyServiceItem) {
  const origin = displayedUserCoords.value
  if (!origin) {
    startGeolocationTracking(false, () => void handleStartNavigateLoca(service))
    return
  }
   // Đóng Bottom Sheet chi tiết để giải phóng không gian quan sát
  isDetailBottomPanelOpen.value = false
  // Đóng Drawer danh sách dịch vụ nếu đang mở
  isDrawerOpen.value = false

  try {
    const success = await navigationService.startNavigation(service, origin, 'bike')
    if (success && navigationSession.value.routeCoordinates.length > 0) {
      await nextTick()
      mapRef.value?.drawRoute(navigationSession.value.routeCoordinates, true)
    }
  } catch (err) {
    console.error('[LOCA Navigation] Lỗi khởi tạo tuyến đường:', err)
  }
}

/**
 * Hủy bỏ phiên điều hướng
 */
function handleStopNavigation() {
  navigationService.stopNavigation()
  mapRef.value?.clearRoute()
}

/**
 * Đổi phương tiện di chuyển (xe máy / ô tô)
 */
async function handleSwitchVehicle(vehicle: VehicleType) {
  const success = await navigationService.switchVehicle(vehicle)
  if (success && navigationSession.value.routeCoordinates.length > 0) {
    mapRef.value?.drawRoute(navigationSession.value.routeCoordinates, false)
  }
}

/**
 * Xử lý yêu cầu điều hướng bằng bản đồ ngoài (Google Maps)
 */
function handleRequestExternalNav(service: NearbyServiceItem) {
  if (service.locationType === 'mobile') {
    // Dịch vụ lưu động: Hiển thị cảnh báo rủi ro mất dấu do xe di chuyển
    pendingExternalService.value = service
    isExternalModalOpen.value = true
  } else {
    // Dịch vụ cố định: Mở trực tiếp
    openExternalGoogleMaps(service)
  }
}

/**
 * Mở Google Maps điều hướng tọa độ
 */
function openExternalGoogleMaps(service: NearbyServiceItem) {
  const url = `https://www.google.com/maps/dir/?api=1&destination=${service.latitude},${service.longitude}`
  window.open(url, '_blank')
  isExternalModalOpen.value = false
  pendingExternalService.value = null
}
</script>

<template>
  <div data-map-workspace @keydown.esc="isPickingPoint && cancelPointPicking()" @keydown.tab="focusPointPickBack" class="map-page relative w-screen h-screen overflow-hidden bg-(--bg-app) text-(--text-main)" :class="{ 'is-picking-point': isPickingPoint, 'service-detail-open': isDetailBottomPanelOpen, 'map-panel-open': connectionPanelOpen || preorderPanelOpen || deliveryOpen || isDetailBottomPanelOpen || isDrawerOpen }">
    <FeedbackHistory ref="feedbackHistory" />
    <!-- Bản đồ Goong Map toàn màn hình -->
    <GoongMap
      ref="mapRef"
      :config="mapConfig"
      :center="FIXED_USER_COORDS"
      :zoom="12"
      :map-type="currentMapType"
      :show-services="showServices"
      :active-own-services="activeOwnServices"
      :approved-own-services="approvedOwnServices"
      :service-reveal-key="`${activeCategory}:${searchKeyword}`"
      :services="waitingMap || deliveryGps || bookingPreviewRoutes.length ? [] : nearbyServices"
      :hide-user-marker="!!waitingMap || rideSessionFocused"
      :user-position-note="deliveryPositionNote"
      :connection-navigation="connectionScene"
      :connection-exclusive="rideSessionFocused"
      :connection-markers="privateMarkers" :delivery-route-summary="deliveryRouteSummary" @delivery-point-drag="deliveryPanel?.movePoint($event)"
      @select-user="selectMapRequest"
      :selected-service-id="selectedServiceId"
      :service-route="selectedServingRoute"
      :point-picking="isPickingPoint"
      :route-actions-enabled="!deliveryPicking&&!pickingConnectionPoint" @route-request="requestFromRoute" :navigating-service-id="navigationSession.isActive ? (navigationSession.service?.id || null) : null"
      @load="handleMapLoad"
      @click="event=>{if(deliveryPicking){deliveryPanel?.pickPoint(event)}else{pickConnectionPoint(event);tourismExplorer?.pick(event)}}"
      @moveend="handleMoveEnd"
      @select-service="handleSelectServiceFromMap"
      @unselect-service="handleUnselectServiceFromMap"
      @detail-service="handleDetailServiceFromMap"
      @navigate-loca="handleStartNavigateLoca"
      @navigate-external="handleRequestExternalNav"
    >
      <!-- THANH NAVIGATION NỔI & BỘ LỌC DANH MỤC TRÊN ĐỈNH -->
      <template #top>
        <div class="map-top-stack flex flex-col items-center gap-2.5" :inert="isPickingPoint" :aria-hidden="isPickingPoint || undefined" :class="{'point-pick-muted':isPickingPoint}">
          <MapTopNavbar
            :active-tab="'map'"
            :discovery-mode="discoveryMode"
            :user-location="displayedUserCoords"
            :search-keyword="workspaceSearch"
            @navigate="handleTabNavigate"
            @search="searchWorkspace"
            @clear-search="searchWorkspace('')"
            @change-language="handleLanguageChange"
            @user-action="handleUserAction"
          />

          <div class="workspace-filter-row">
            <div class="workspace-layer-filters" role="group" aria-label="Nội dung bản đồ">
              <button v-for="layer in ([{id:'tourism',label:'Du lịch'},{id:'services',label:'Dịch vụ'},{id:'both',label:'Cả hai'}] as const)" :key="layer.id" type="button" :aria-pressed="discoveryMode===layer.id" @click="changeDiscoveryMode(layer.id)">{{layer.label}}</button>
            </div>
            <div class="workspace-specific-filters">
              <div v-show="showTourism" ref="tourismFilterHost" class="workspace-tourism-filter-host" />
              <CategoryFilterBar
                v-if="showServices && !privateSession && !waitingMap && !bookingPreviewRoutes.length"
                :compact="discoveryMode==='both'"
                :active-category="activeCategory"
                :total-count="nearbyServices.length"
                @select-category="handleSelectCategory"
              />
            </div>
          </div>
        </div>
      </template>

      <!-- NÚT MỞ DRAWER DANH SÁCH CƠ SỞ (Chỉ hiện khi đang tìm kiếm hoặc dùng bộ lọc và không mở Bottom Panel) -->
      <template #bottom-left>
        <button
          v-if="!isPickingPoint && showServices && !showTourism && !privateSession && !connectionPanelOpen && !preorderPanelOpen && (Boolean(searchKeyword.trim()) || activeCategory !== 'all') && !isDetailBottomPanelOpen"
          type="button"
          class="flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-(--bg-surface) border border-(--border-subtle) text-xs font-bold text-(--text-main) shadow-sm hover:bg-(--bg-surface) transition-all cursor-pointer pointer-events-auto group"
          title="Mở danh sách các cơ sở dịch vụ trong khu vực"
          @click="isDrawerOpen = !isDrawerOpen"
        >
          <Store class="w-4 h-4 text-[#0F6E56] group-hover:scale-110 transition-transform" />
          <span>Danh sách</span>
          <span
            v-if="nearbyServices.length > 0"
            class="px-1.5 py-0.2 rounded-full text-[10.5px] bg-[#0F6E56] text-white font-black"
          >
            {{ nearbyServices.length }}
          </span>
        </button>
      </template>

      <!-- BỘ ĐIỀU KHIỂN BÊN PHẢI MÀN HÌNH (Zoom, Định vị, Toggle Độ bao phủ, Toggle Loại bản đồ, Theme) -->
      <template #right>
        <div :inert="isPickingPoint" :aria-hidden="isPickingPoint || undefined" :class="{'point-pick-muted':isPickingPoint}">
        <MapRightControls
          :map-tiles-key="mapConfig?.mapTilesKey || ''"
          :current-zoom="currentZoom"
          :is-locating="isLocating"
          :is-at-user-location="isAtUserLocation"
          :selected-radius="showServices?currentRadius:null"
          :show-radius="showServices"
          :map-type="currentMapType"
      :show-services="showServices"
          @zoom-in="handleZoomIn"
          @zoom-out="handleZoomOut"
          @reset-north="handleResetNorth"
          @locate-me="handleLocateMe"
          @change-radius="handleChangeRadius"
          @change-map-type="handleChangeMapType"
          @change-style="handleChangeStyle"
        />
        </div>
      </template>
    </GoongMap>

    <div class="map-secondary-ui" :class="{'point-pick-hidden':isPickingPoint}" :inert="isPickingPoint" :aria-hidden="isPickingPoint || undefined">
    <TourismExplorer ref="tourismExplorer" :map="workspaceMap" :map-api="mapRef" :active="showTourism" :show-filters="showTourism" :compact-filters="discoveryMode==='both'" :filter-host="tourismFilterHost" :search-keyword="tourismSearch" @select="selectTourism"/>
    <button v-show="!navigationSession.isActive" class="request-hub-launch" type="button" :aria-expanded="requestHubOpen" :aria-label="activeHubCount?`Yêu cầu dịch vụ · ${activeHubCount} yêu cầu đang hoạt động`:'Yêu cầu dịch vụ'" @click="requestHubOpen?closeRequestHub():hubSection('current')"><Bell :size="18"/>Yêu cầu dịch vụ<span v-if="activeHubCount" :key="activeHubCount" class="request-hub-count" aria-hidden="true">{{activeHubCount}}</span></button>
    <aside v-show="requestHubOpen && !deliveryPicking" class="request-hub" aria-label="Yêu cầu dịch vụ">
      <header v-if="!deliveryChatOpen && !preorderPanelOpen && (!connectionPanelOpen || showsRequestList || privateSession?.request?.categoryId)" class="request-hub-header">
        <div v-if="!showsRequestList" class="request-hub-screen-heading">
          <button type="button" aria-label="Quay lại danh sách yêu cầu" @click="backToHubList">
            <ArrowLeft :size="20" aria-hidden="true"/>
          </button>
          <h2>{{privateSession?.category?.name || (requestHubSection==='new'?'Tạo yêu cầu dịch vụ':'Chi tiết yêu cầu')}}</h2>
        </div>
        <template v-else>
          <h2>Yêu cầu dịch vụ</h2>
          <button type="button" aria-label="Đóng yêu cầu dịch vụ" @click="closeRequestHub"><X :size="20"/></button>
        </template>
      </header>
      <nav v-if="showsRequestList" ref="requestHubTabs" class="request-hub-tabs" aria-label="Quản lý yêu cầu"><button type="button"  :aria-pressed="requestHubSection==='current'" @click="hubSection('current')"><ClipboardList :size="15"/>Của tôi <b class="hub-count">{{hubCounts.current}}</b></button><button type="button"  :aria-pressed="requestHubSection==='processing'" @click="hubSection('processing')"><Car :size="15"/>Đang xử lý <b class="hub-count">{{hubCounts.processing}}</b></button><button type="button"  :aria-pressed="requestHubSection==='history'" @click="hubSection('history')"><Clock :size="15"/>Lịch sử <b class="hub-count">{{hubCounts.history}}</b></button></nav>
      <div v-if="showsRequestList" class="request-hub-choices">
        <template v-if="requestHubSection!=='new'">

          <fieldset v-if="requestHubSection==='history' && authStore.isAuthenticated" class="hub-history-filters">
            <legend>Lọc lịch sử</legend>
            <div class="hub-history-fields">
              <label>Loại yêu cầu
                <select v-model="historyKind">
                  <option value="">Tất cả loại</option>
                  <option value="food">Đặt món</option>
                  <option value="connection">Đặt xe và yêu cầu dịch vụ</option>
                  <option value="delivery">Giao hàng</option>
                </select>
              </label>
              <label>Trạng thái
                <select v-model="historyStatus">
                  <option value="">Tất cả trạng thái</option>
                  <option value="COMPLETED">Hoàn tất</option>
                  <option value="REJECTED">Đã từ chối</option>
                  <option value="CANCELLED">Đã hủy</option>
                  <option value="EXPIRED">Đã hết hạn</option>
                </select>
              </label>
              <label>Ngày tạo
                <select v-model.number="historyDays">
                  <option :value="0">Mọi thời điểm</option>
                  <option :value="7">7 ngày qua</option>
                  <option :value="30">30 ngày qua</option>
                  <option :value="90">90 ngày qua</option>
                </select>
              </label>
              <button v-if="historyFiltered" type="button" @click="resetHistoryFilters">Xóa bộ lọc</button>
            </div>
            <p v-if="historyFiltered" role="status">{{visibleHubRequests.length}} / {{hubRequests.length}} yêu cầu</p>
          </fieldset>
          <p v-if="!authStore.isAuthenticated">Đăng nhập để xem yêu cầu của bạn.</p>
          <div v-else-if="!hubRequests.length" class="hub-empty"><ClipboardList :size="28"/><h3>{{requestHubSection==='current'?'Bạn chưa có yêu cầu công khai':requestHubSection==='processing'?'Chưa có yêu cầu đang xử lý':'Chưa có lịch sử yêu cầu'}}</h3><p>{{requestHubSection==='current'?'Tạo yêu cầu mới để cho dịch vụ quanh bạn biết bạn đang cần gì.':'Các yêu cầu phù hợp sẽ xuất hiện tại đây.'}}</p></div>
          <p v-else-if="!visibleHubRequests.length">Không có yêu cầu phù hợp với bộ lọc.</p>
          <button v-for="request in visibleHubRequests" :key="request.kind+request.id" type="button" class="hub-request-item" @click="openHubRequest(request)"><div class="hub-item-top"><span class="hub-request-status" :data-request-tone="requestStatusTone(request.status)">{{hubStatus(request)}}</span><span v-if="request.unreadChat" class="hub-request-status" data-request-tone="active">{{request.unreadChat}} tin mới</span><span class="hub-item-detail">Chi tiết <ArrowLeft :size="14" style="transform:rotate(180deg)"/></span></div><strong><component :is="request.kind==='food'?UtensilsCrossed:Car" :size="17"/>{{request.title}}</strong><p v-if="request.kind!=='delivery'&&request.summary!==request.title">{{request.summary}}</p><small>{{new Date(request.createdAt).toLocaleString('vi-VN')}}</small><RequestCountdown v-if="request.kind==='food' && request.status==='PENDING' && request.expiresAt"
            class="hub-request-countdown" compact label="Chờ quán xác nhận"
            :seconds="responseSeconds(new Date(request.createdAt).toISOString(), request.expiresAt, requestClock)"
            :duration="responseDuration(new Date(request.createdAt).toISOString(), request.expiresAt)" /></button>
          <button v-if="requestHubSection==='processing' && preorderPanel?.own.length"
            type="button" class="request-hub-choice" @click="preorderPanel?.openSettings()">
            <UtensilsCrossed :size="16"/>Tiếp nhận đặt món
          </button>
        </template>
      </div>
      <footer v-if="showsRequestList && requestHubSection==='history' && authStore.isAuthenticated" class="request-hub-create">
        <button type="button" @click="feedbackHistory?.open()">Theo dõi báo cáo</button>
      </footer>
      <div id="request-hub-body" class="request-hub-body" v-show="requestHubContent"></div>
      <footer v-if="showsRequestList && requestHubSection==='current'" class="request-hub-create"><button type="button" @click="hubSection('new')"><Plus :size="18"/>Tạo yêu cầu mới</button></footer>
    </aside>
    <aside v-show="(directTarget || routeRequestKind) && (deliveryOpen || connectionPanelOpen || preorderPanelOpen) && !deliveryPicking && !pickingConnectionPoint" class="request-hub direct-service-sidebar" aria-label="Đặt trực tiếp với dịch vụ">
      <header v-if="!deliveryChatOpen && !preorderPanelOpen && !connectionPanelOpen" class="request-hub-header">
        <div class="request-hub-screen-heading">
          <button type="button" aria-label="Quay lại danh sách yêu cầu" @click="backToHubList">
            <ArrowLeft :size="20" aria-hidden="true"/>
          </button>
          <div><small>{{directTarget?'Yêu cầu trực tiếp':'Từ tuyến đường đã chọn'}}</small><h2>{{directTarget?.name||(routeRequestKind==='ride'?'Yêu cầu di chuyển':'Yêu cầu vận chuyển')}}</h2></div>
        </div>
      </header>
      <div id="direct-service-body" class="request-hub-body"></div>
    </aside>
    <Teleport defer :to="(directTarget||routeRequestKind)?'#direct-service-body':'#request-hub-body'"><div v-show="!deliveryOpen && connectionPanelOpen" class="request-hub-panel-slot"><ServiceConnectionPanel embedded @back="backToHubList" @ended="hubSection('history')" @freight-request="startPublicFreight" @hub-focus="requestHubSection=$event==='PENDING_OFFERS'?'current':['ACCEPTED','PENDING_ACCEPTANCE'].includes($event)?'processing':'history'" @hub-requests="hubConnectionRequests=$event" ref="connectionPanel" :radar-km="currentRadius" @public-requests="publicRequestMarkers=$event" @booking-services="bookingServices=$event" @waiting-map="waitingMap=$event" :current-location="currentUserPoint" :service-locations="nearbyServices" @preview-routes="previewConnectionRoutes" @panel-state="connectionPanelOpen=$event" @pick-point="pickingConnectionPoint=$event" @focus-meeting="mapRef?.focusDetailLocation([$event.lng,$event.lat],false)" @draft-points="handleDraftPoints" @map-session="privateSession=$event" @route="connectionRoute" /></div>
    <div v-show="!deliveryOpen && preorderPanelOpen" class="request-hub-panel-slot"><MapPreorderPanel :now="requestClock" @back="backToHubList" @hub-list="hubSection('processing')" @hub-focus="requestHubSection=['PENDING','ACCEPTED','READY'].includes($event)?'processing':'history'" @hub-requests="hubFoodRequests=$event" ref="preorderPanel" @panel-state="preorderPanelOpen=$event" /></div><MapDeliveryPanel embedded @public-requests="publicFreightMarkers=$event" @draft-unavailable="handleDeliveryUnavailable" @courier-gps="deliveryGps=$event" @chat-state="deliveryChatOpen=$event" @chat-close="router.replace({path:'/',query:{...route.query,channel:undefined}})" @ended="hubSection('history')" :service-locations="nearbyServices" ref="deliveryPanel" :direct-service="directTarget?.id" :current-location="currentUserPoint" @panel-state="deliveryState" @pick-point="deliveryPicking=$event" @points="deliveryMarkers=$event" @routes="previewConnectionRoutes" @route-summary="deliveryRouteSummary=$event" @hub-requests="hubDeliveryRequests=$event" @session-id="router.replace({path:'/',query:{...route.query,delivery:$event,...(directTarget?{direct:'1',serviceId:directTarget.id,serviceName:directTarget.name}:{serviceId:undefined})}})" @hub-focus="requestHubSection=$event==='PENDING_OFFERS'?'current':['COMPLETED','CANCELLED','REJECTED','EXPIRED','RESOLVED'].includes($event)?'history':'processing'" @focus="mapRef?.flyTo([$event.lng,$event.lat],16)" /><PublicRequestSession v-if="privateSession?.request?.categoryId" :session="privateSession" @confirm="connectionPanel?.confirmActive()" @cancel="connectionPanel?.cancelActive($event)" @progress="connectionPanel?.progressActive($event)" /></Teleport>
    <ActionModal :is-open="!!deliveryUnavailable" type="info" title="Dịch vụ đã ngoại tuyến" :message="deliveryUnavailable" confirm-text="Đã hiểu" @confirm="deliveryUnavailable=''" @close="deliveryUnavailable=''"/>
    <ActionModal :is-open="newRequestWarning" type="confirm" title="Tạo thêm yêu cầu?" message="Bạn còn yêu cầu đang xử lý. Tạo yêu cầu mới sẽ không hủy hoặc thay thế kết nối hiện tại; hãy kiểm tra để tránh yêu cầu trùng." confirm-text="Tiếp tục tạo" cancel-text="Quay lại" @confirm="hubSection('new',true)" @cancel="newRequestWarning=false" @close="newRequestWarning=false"/>
    <ConnectionNavigation v-if="privateSession && !privateSession.request.categoryId" :session="privateSession" @scene="connectionScene=$event" @confirm="connectionPanel?.confirmActive()" @cancel="connectionPanel?.cancelActive($event)" @share-location="connectionPanel?.shareActive()" @stop-sharing="connectionPanel?.stopSharingActive()" />

    <!-- DRAWER KẾT QUẢ TÌM KIẾM & DANH SÁCH DỊCH VỤ (Chỉ hiện khi tìm kiếm hoặc dùng bộ lọc; không đè Bottom Panel) -->
    <ServicesResultsDrawer
      :is-open="showServices && !requestHubOpen && !connectionPanelOpen && !preorderPanelOpen && !privateSession && !isDetailBottomPanelOpen && isDrawerOpen"
      :services="nearbyServices"
      :is-loading="isLoadingServices"
      :selected-service-id="selectedServiceId"
      :active-category="activeCategory"
      :current-radius="currentRadius"
      :search-keyword="searchKeyword"
      :is-bottom-panel-open="isDetailBottomPanelOpen"
      @close="isDrawerOpen = false"
      @select-service="handleSelectServiceFromDrawer"
      @clear-search="searchWorkspace('')"
      @change-radius="handleChangeRadius"
    />

    <!-- KHUNG CHỨA BOTTOM SHEET HIỂN THỊ CHI TIẾT DỊCH VỤ ĐANG TARGET -->
    <ServiceDetailBottomPanel
      :is-open="showServices && selectedServiceDetailVisible"
      :service="selectedServiceForDetail"
      v-model:show-service-route="showSelectedServiceRoute"
      :booking-enabled="detailBooking?.bookingEnabled === true"
      :booking-available="detailBooking?.available === true"
      :is-sidebar-open="isDrawerOpen && (Boolean(searchKeyword.trim()) || activeCategory !== 'all')"
      @close="handleCloseDetailBottomPanel"
      @updated="handleOwnerServiceUpdated"
      @request-service="startBooking"
      @request-preorder="startPreorder"
      @request-delivery="startDelivery"
      @navigate-loca="handleStartNavigateLoca"
      @navigate-external="handleRequestExternalNav"
    />

    <!-- THANH HUD ĐIỀU HƯỚNG NỔI PHÍA DƯỚI BẢN ĐỒ (THAY THẾ BOTTOM DETAIL PANEL) -->
    <NavigationHudBar v-if="showServices"
      :session="navigationSession"
      @stop="handleStopNavigation"
      @switch-vehicle="handleSwitchVehicle"
      @navigate-external="handleRequestExternalNav"
    />

    <!-- MODAL CẢNH BÁO KHI ĐIỀU HƯỚNG BẢN ĐỒ NGOÀI CHO DỊCH VỤ LƯU ĐỘNG -->
    <ExternalNavWarningModal
      :is-open="isExternalModalOpen"
      :service="pendingExternalService"
      @close="isExternalModalOpen = false"
      @use-loca="service => { isExternalModalOpen = false; handleStartNavigateLoca(service) }"
      @proceed-external="openExternalGoogleMaps"
    />
    </div>
    <div v-if="isPickingPoint" class="point-pick-toolbar" aria-label="Chọn vị trí trên bản đồ">
      <p role="status">Chạm bản đồ để chọn {{deliveryPicking?(deliveryPicking==='pickup'?'điểm lấy hàng':'điểm giao hàng'):(connectionPanel?.pointPickLabel?.toLowerCase() || (pickingConnectionPoint==='pickup'?'điểm đón':'điểm đến'))}}</p>
      <button ref="pointPickBack" type="button" @click="cancelPointPicking"><ArrowLeft :size="18"/>Quay lại</button>
    </div>

  </div>
</template>
<style scoped>
.hub-request-item>p{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.request-hub-count{display:inline-grid;place-items:center;min-width:24px;height:24px;padding:0 6px;border-radius:999px;background:var(--bg-surface);color:var(--text-main);font-size:12px;font-weight:600;font-variant-numeric:tabular-nums;animation:request-count-arrived .55s ease-out}
@keyframes request-count-arrived{0%{transform:scale(.7)}55%{transform:scale(1.18)}100%{transform:scale(1)}}
@media(prefers-reduced-motion:reduce){.request-hub-count{animation:none}}

/* Details replace the preview so two cards never overlap on narrow maps. */
.service-detail-open :deep(.loca-service-popup),.service-detail-open :deep(.loca-user-popup){display:none}
.connection-restoring { position:absolute; bottom:24px; left:16px; right:16px; padding:16px; border-radius:var(--radius-md); background:var(--bg-surface); z-index:60; color:var(--text-main); }
</style>

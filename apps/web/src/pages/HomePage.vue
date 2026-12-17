<script setup lang="ts">
import '../ui/styles/map-workspace.css'
import '../ui/styles/request-status.css'
import {ownHubRequests,hubStatus,requestStatusTone,type HubRequest} from '../utils/request-hub'
import { computed, ref, onMounted, onUnmounted, onActivated, onDeactivated, watch, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import FeedbackHistory from '../ui/components/FeedbackHistory.vue'
import ActionModal from '../ui/components/ActionModal.vue'
import PublicRequestSession from '../ui/components/PublicRequestSession.vue'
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
import AiAssistantPanel from '../ui/components/AiAssistantPanel.vue'
import TourPlansPanel from '../ui/components/TourPlansPanel.vue'
import type {
  AiItineraryStop,
  AiReferenceItem,
  AiStructuredPayload,
  AiTourDraft,
} from '../services/ai.service'
import { tourService, type TourPlanDetail, type TourStopItem } from '../services/tour.service'
import {
  aiDraftToOverlayDays,
  flattenTourStopsForMap,
  type ActiveTourOverlay,
  type TourMapStop,
  type TourRouteSummaryPayload,
  tourDayColor,
} from '../utils/tour-map'
import { api } from '../services/api'
import { mapService, type MapConfigResponse } from '../services/map.service'
import { serviceApiService, type NearbyServiceItem } from '../services/service.service'
import { trackingSocketService } from '../services/tracking.socket'
import { navigationService, type VehicleType } from '../services/navigation.service'
import { useAuthStore } from '../store/auth'
import { toastSuccess, toastError, toastInfo } from '../utils/toast'
import { resolveDevelopmentLocation } from '../utils/development-location'
import { accountLocation, type AccountLocation, type GpsSample } from '../services/account-location.service'
import { activeOwnedMapServices, approvedOwnedMapServices, distanceM } from '../utils/map-markers'
import { servingRoute } from '../utils/serving-route'
import { useThemeStore } from '../store/theme'
import { defaultGpsStabilizer } from '../utils/gps-filter'
import { simulatedBookingLocation } from '../utils/booking-location'
import {
  createLatestRequestGuard,
  geolocationErrorFeedback,
  resolveServiceSearchCenter,
} from '../utils/map-discovery'
import {
  resolveConnectionMapFocus,
  selectDisplayedMapServices,
  selectPrivateConnectionMarkers,
  toFallbackMapService,
  type ConnectionMapFocus,
} from '../utils/connection-map-focus'
import { Store, Bell, X, ArrowLeft, Car, Package, Wrench, UtensilsCrossed, Plus, Clock, ClipboardList, MessageSquare, Route } from 'lucide-vue-next'

defineOptions({name:'MapWorkspace'})
const router = useRouter()
const workspaceActive=ref(true)
const tourismExplorer=ref<InstanceType<typeof TourismExplorer>|null>(null)
const tourismFilterHost=ref<HTMLElement|null>(null)
const themeStore = useThemeStore()
const authStore = useAuthStore()
const activeOwnServices = computed(() => activeOwnedMapServices(authStore.user?.services || []).map(s => ({id:s.id,name:s.name})))
const approvedOwnServices = computed(() => approvedOwnedMapServices(authStore.user?.services || []).map(s => ({id:s.id,name:s.name,isActive:s.isActive!==false,status:s.status})))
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
const rideSessionFocused=computed(()=>false)
const serviceConnectionFocus = ref<ConnectionMapFocus | null>(null)
const deliveryConnectionFocus = ref<ConnectionMapFocus | null>(null)
const preorderConnectionFocus = ref<ConnectionMapFocus | null>(null)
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
const aiDraftPickCallback = ref<
  ((point: { lat: number; lng: number }, label?: string | null) => void) | null
>(null)
const aiDraftLocationMarker = ref<{
  id: string
  name: string
  longitude: number
  latitude: number
  role: 'customer'
  markerKind: 'pickup'
  activityLabel: string
} | null>(null)

function setAiDraftPreviewMarker(point: { lat: number; lng: number }, label?: string | null) {
  aiDraftLocationMarker.value = {
    id: 'ai-draft-pickup',
    name: label?.trim() || 'Vị trí yêu cầu',
    longitude: point.lng,
    latitude: point.lat,
    role: 'customer',
    markerKind: 'pickup',
    activityLabel: 'Vị trí yêu cầu công khai',
  }
  mapRef.value?.focusDetailLocation([point.lng, point.lat], false)
}
const isPickingPoint=computed(()=>!!deliveryPicking.value||!!pickingConnectionPoint.value||!!aiDraftPickCallback.value)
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
 deliveryPicking.value=null;pickingConnectionPoint.value=null;aiDraftPickCallback.value=null
}
async function handleAiDraftMapPointPicked(point: { lat: number; lng: number }) {
  const cb = aiDraftPickCallback.value
  aiDraftPickCallback.value = null
  if (!cb) return
  let label: string | null = null
  try {
    const rev = await api.get<{ address?: string }>('/geocode/reverse', {
      params: { lat: point.lat, lng: point.lng },
    })
    label = rev?.address || null
  } catch {
    label = null
  }
  cb(point, label)
  setAiDraftPreviewMarker(point, label)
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
function startDeliveryFromPreorder(prefill: Parameters<NonNullable<typeof deliveryPanel.value>['startFromPreorder']>[0]){routeRequestKind.value=null;directTarget.value=null;connectionPanel.value?.closePanel();preorderPanel.value?.close();handleCloseDetailBottomPanel();isDrawerOpen.value=false;requestHubOpen.value=true;requestHubContent.value=true;requestHubSection.value='processing';deliveryPanel.value?.startFromPreorder(prefill)}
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
const tourismUiState=ref({count:0,hasSelection:false,listOpen:false})
const workspaceSearch=computed(()=>discoveryMode.value==='services'?searchKeyword.value:tourismSearch.value)
function searchWorkspace(value:string){tourismSearch.value=value;if(value)handleSearch(value);else handleClearSearch()}
function resetStaleEntityContext(
  options: {
    keepService?: boolean
    keepTourism?: boolean
    keepTourPopup?: boolean
    keepAiDraftPin?: boolean
    keepDrawer?: boolean
  } = {},
): void {
  if (!options.keepService) {
    showSelectedServiceRoute.value = false
    isDetailBottomPanelOpen.value = false
    selectedServiceId.value = null
    selectedServiceForDetail.value = null
    aiTargetedService.value = null
    mapRef.value?.clearSelectedService(false)
  }
  if (!options.keepTourism) {
    tourismExplorer.value?.clearSelection()
    tourismExplorer.value?.closeList()
  }
  if (!options.keepTourPopup) {
    mapRef.value?.clearTourPopup()
  }
  if (!options.keepAiDraftPin) {
    aiDraftLocationMarker.value = null
  }
  if (!options.keepDrawer) {
    isDrawerOpen.value = false
  }
}

function selectTourism(){resetStaleEntityContext({keepTourism:true});aiActiveEntityId.value=null}
function clearDeepLinkQuery() {
  if (route.query.place === undefined && route.query.service === undefined) return
  const nextQuery = { ...route.query }
  delete nextQuery.place
  delete nextQuery.service
  void router.replace({ path: route.path, query: nextQuery })
}

function changeDiscoveryMode(mode:'tourism'|'services'|'both'){clearSearchDebounce();closeRequestHub();discoveryMode.value=mode;const {place:_p,service:_s,...restQuery}=route.query;router.replace({path:'/',query:{...restQuery,layers:mode}});connectionPanel.value?.closePanel();preorderPanel.value?.close();preorderPanelOpen.value=false;handleCloseDetailBottomPanel();handleStopNavigation();isDrawerOpen.value=false;tourismExplorer.value?.clearSelection();mapRef.value?.clearSelectedService(false);aiTargetedService.value=null;aiActiveEntityId.value=null;if(!deliveryGps.value&&displayedUserCoords.value&&currentRadius.value!==null){mapRef.value?.showCoverageCircle(displayedUserCoords.value,currentRadius.value)}if(mode==='tourism'){tourismSearch.value=searchKeyword.value;if(tourismSearch.value.trim())nextTick(()=>tourismExplorer.value?.openList())}else{searchKeyword.value=tourismSearch.value;if(searchKeyword.value.trim())isDrawerOpen.value=true;fetchNearbyServices(true)}}
watch(()=>route.query.layers,mode=>{if(mode!==undefined)discoveryMode.value=validDiscoveryMode(mode)},{immediate:true})
onActivated(()=>{workspaceActive.value=true;nextTick(()=>{workspaceMap.value?.resize();tourismExplorer.value?.syncMap?.()})})
onDeactivated(()=>{workspaceActive.value=false})
const waitingMap=ref<any>(null)
let focusedWaitingKey=""
const connectionMapFocus = computed(() => {
  const privateSessionFallback = (() => {
    const session = privateSession.value
    if (!session) return null
    const targetId = session.request?.serviceId || session.service?.id || ''
    const fallback = toFallbackMapService(
      session.service && targetId
        ? {
            id: targetId,
            name: session.service.name,
            latitude: session.service.point?.lat,
            longitude: session.service.point?.lng,
            categoryId: session.service.categoryId,
            categorySlug: session.service.categorySlug,
            operatingStatus: session.service.operatingStatus,
          }
        : null,
    )
    return {
      active: true,
      serviceIds: targetId ? [targetId] : [],
      fallbackServices: fallback ? [fallback] : [],
    }
  })()
  const waitingMapFallback = (() => {
    const waiting = waitingMap.value
    if (!waiting) return null
    const targetId = waiting.request?.serviceId || waiting.service?.id || ''
    const fallback = toFallbackMapService(waiting.service)
    return {
      active: true,
      serviceIds: targetId ? [targetId] : [],
      fallbackServices: fallback ? [fallback] : [],
    }
  })()
  return resolveConnectionMapFocus([
    serviceConnectionFocus.value,
    deliveryConnectionFocus.value,
    preorderConnectionFocus.value,
    privateSessionFallback,
    waitingMapFallback,
  ])
})
const connectionPanelOpen=ref(false)
const preorderPanel=ref<InstanceType<typeof MapPreorderPanel>|null>(null)
watch([connectionPanelOpen,preorderPanelOpen],([connection,preorder])=>{if(connection||preorder){requestHubOpen.value=!directTarget.value&&!routeRequestKind.value;requestHubContent.value=true;}else if(!deliveryOpen.value)requestHubContent.value=false})
function startPreorder(service:NearbyServiceItem){if(!authStore.isAuthenticated){void router.push({path:'/login',query:{redirect:route.fullPath}});return}routeRequestKind.value=null;deliveryPanel.value?.close();clearRequestLink();directTarget.value={id:service.id,name:service.name};requestHubSection.value='processing';connectionPanel.value?.closePanel();handleCloseDetailBottomPanel();handleStopNavigation();preorderPanel.value?.start(service)}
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
const DUPLICATE_CONNECTION_SERVICE_IDS = new Set([
 'preview-driver',
 'request-detail-origin',
 'delivery-service',
 'waiting-service',
 'waiting-customer',
])
const waitingMarkers=computed(()=>{
 const session=waitingMap.value
 if(!session?.request?.pickup)return []
 const isAssistance=session.requestKind==='ASSISTANCE'
 const markers:any[]=[{
   id: 'waiting-pickup',
   name: isAssistance ? 'Điểm đến hỗ trợ' : 'Điểm đón',
   activityLabel: isAssistance ? 'Chỗ khách yêu cầu hỗ trợ' : 'Điểm đón đã chọn',
   latitude: session.request.pickup.lat,
   longitude: session.request.pickup.lng,
   role: 'customer',
   markerKind: isAssistance ? 'destination' : 'pickup',
 }]
 const dest=session.request.destination
 if(Number.isFinite(dest?.lat)&&Number.isFinite(dest?.lng)){
   markers.push({
     id: 'waiting-destination',
     name: 'Điểm đến',
     activityLabel: 'Điểm đến đã chọn',
     latitude: dest.lat,
     longitude: dest.lng,
     role: 'customer',
     markerKind: 'destination',
   })
 }
 return markers
})
function refitWaitingMap(){
 focusedWaitingKey="";
 if(waitingMap.value)focusWaitingMap();
 else if(navigationSession.value.isActive && navigationSession.value.routeCoordinates.length)renderActiveNavigationRoutes(true);
 else if(bookingPreviewRoutes.value.length)mapRef.value?.drawBookingRoutes(bookingPreviewRoutes.value,true);
 else if(isDetailBottomPanelOpen.value && selectedServiceForDetail.value)mapRef.value?.focusDetailLocation([selectedServiceForDetail.value.longitude,selectedServiceForDetail.value.latitude]);
 else if(connectionPanelOpen.value && draftConnectionMarkers.value.length===1){const pickup=draftConnectionMarkers.value[0];mapRef.value?.focusDetailLocation([pickup.longitude,pickup.latitude],false);}
}
function focusWaitingMap(){
 if(!connectionMapReady.value||!waitingMap.value)return
 const session=waitingMap.value
 const pts:[number,number][]=[]
 if(Number.isFinite(session.request?.pickup?.lng)&&Number.isFinite(session.request?.pickup?.lat)){
   pts.push([session.request.pickup.lng,session.request.pickup.lat])
 }
 if(Number.isFinite(session.request?.destination?.lng)&&Number.isFinite(session.request?.destination?.lat)){
   pts.push([session.request.destination.lng,session.request.destination.lat])
 }
 if(Number.isFinite(session.customer?.lng)&&Number.isFinite(session.customer?.lat)){
   pts.push([session.customer.lng,session.customer.lat])
 }
 if(Number.isFinite(session.service?.longitude)&&Number.isFinite(session.service?.latitude)){
   pts.push([session.service.longitude,session.service.latitude])
 }
 const key=JSON.stringify([session.request?.id,pts])
 if(key===focusedWaitingKey)return
 focusedWaitingKey=key
 mapRef.value?.hideCoverageCircle()
 if(pts.length)mapRef.value?.fitBookingPoints(pts)
 if(bookingPreviewRoutes.value.length)mapRef.value?.drawBookingRoutes(bookingPreviewRoutes.value,false)
}
watch(waitingMarkers,()=>{if(!waitingMap.value){focusedWaitingKey="";return} focusWaitingMap()})
const privateMarkers=computed(()=>{
 const aiDraft = aiDraftLocationMarker.value && isAiPanelOpen.value ? [aiDraftLocationMarker.value] : []
 const {request}=privateSession.value ?? {}
 const privateSessionFallbackMarkers:any[]=request?[{
   id:'pickup-'+request.id,
   name:request.requestKind==='ASSISTANCE'?'Điểm đến hỗ trợ':request.categoryId?'Vị trí yêu cầu':'Điểm hẹn',
   activityLabel:request.categoryId?'Vị trí đã công khai':'Điểm đón đã chọn',
   latitude:request.pickup.lat,
   longitude:request.pickup.lng,
   role:'customer',
   markerKind:request.requestKind==='ASSISTANCE'?'destination':'pickup',
 }, ...(Number.isFinite(request.destination?.lat)&&Number.isFinite(request.destination?.lng)?[{
   id:'destination-'+request.id,
   name:'Điểm đến',
   activityLabel:'Điểm đến đã chọn',
   latitude:request.destination.lat,
   longitude:request.destination.lng,
   role:'customer',
   markerKind:'destination',
 }]:[])]:[]
 return selectPrivateConnectionMarkers({
   waitingMap: waitingMap.value,
   waitingMarkers: waitingMarkers.value,
   deliveryOpen: deliveryOpen.value,
   deliveryMarkers: deliveryMarkers.value,
   privateSession: privateSession.value,
   draftConnectionMarkers: draftConnectionMarkers.value,
   privateSessionFallbackMarkers,
   publicRequestMarkers: publicRequestMarkers.value,
   publicFreightMarkers: publicFreightMarkers.value,
   aiDraftMarkers: aiDraft,
   connectionFocusActive: connectionMapFocus.value.active,
   duplicateServiceIds: DUPLICATE_CONNECTION_SERVICE_IDS,
 })
})
const bookingPreviewRoutes=ref<any[]>([])
let previewViewportKey = ''
watch(connectionPanelOpen, open => { if (!open) {previewViewportKey = '';if(!preorderPanelOpen.value&&!deliveryOpen.value)requestHubContent.value=false;}else {isDetailBottomPanelOpen.value=false;isDrawerOpen.value=false;mapRef.value?.clearSelectedService(false);} })
function previewConnectionRoutes(routes:any[]) {
 bookingPreviewRoutes.value=routes
 if(routes.length && connectionMapReady.value){
   const key=JSON.stringify(routes.map(r=>[r.role,r.coordinates?.at(-1)]))
   mapRef.value?.drawBookingRoutes(routes,key!==previewViewportKey)
   previewViewportKey=key
 }
 else if(!routes.length && !navigationSession.value.isActive)mapRef.value?.clearRoute()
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
 directTarget.value=null
 routeRequestKind.value=null
 requestHubOpen.value=true
 requestHubContent.value=true
 requestHubSection.value='processing'
 if(navigationSession.value.isActive) handleStopNavigation()
 isExternalModalOpen.value=false
 isDrawerOpen.value=false
 isDetailBottomPanelOpen.value=false
 pickingConnectionPoint.value=null
 focusPrivateConnection()
})
function pickConnectionPoint(point:{lat:number;lng:number}){if(pickingConnectionPoint.value)connectionPanel.value?.pickPoint({lat:point.lat,lng:point.lng})}
watch(()=>route.query.request,async id=>{if(typeof id!=='string')return;await nextTick();deliveryPanel.value?.close();preorderPanel.value?.close();directTarget.value=null;routeRequestKind.value=null;requestHubSection.value='processing';requestHubOpen.value=true;requestHubContent.value=true;connectionPanel.value?.openHubRequest(id)},{immediate:true})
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
const locationNotice = ref<string>('')
const currentUserPoint = computed(() => userCoords.value ? { lng: userCoords.value[0], lat: userCoords.value[1] } : null)
const activeSearchOrigin = computed<[number, number]>(() =>
  resolveServiceSearchCenter({
    userCoords: userCoords.value,
    defaultCenter: FIXED_USER_COORDS,
  }),
)
const nearbyFetchGuard = createLatestRequestGuard()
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
const isAiPanelOpen = ref<boolean>(false)
const isTourPanelOpen = ref<boolean>(false)
const tourPanelRef = ref<InstanceType<typeof TourPlansPanel> | null>(null)
const aiTargetedService = ref<NearbyServiceItem | null>(null)
const aiActiveEntityId = ref<string | null>(null)
const aiMapStage = ref<{
  active: boolean
  label: string
  services: NearbyServiceItem[]
  tourismPlaces: AiReferenceItem[]
  routeService: NearbyServiceItem | null
  revealTick: number
}>({
  active: false,
  label: '',
  services: [],
  tourismPlaces: [],
  routeService: null,
  revealTick: 0,
})
const activeTourOverlay = ref<ActiveTourOverlay | null>(null)
const activeTourStopKey = ref<string | null>(null)
const tourRouteVehicle = ref<'bike' | 'car'>('bike')
const tourRouteSummary = ref<TourRouteSummaryPayload | null>(null)
const savedTourByMsgId = ref<Record<string, string>>({})
const savingTourMsgId = ref<string | null>(null)
const activeTourMapStops = computed<TourMapStop[]>(() =>
  flattenTourStopsForMap(activeTourOverlay.value),
)
const activeTourMsgId = computed<string | null>(
  () => activeTourOverlay.value?.sourceMsgId ?? null,
)
const PENDING_TOUR_DRAFT_KEY = 'loca_pending_tour_draft'
function isPointOutOfRadar(lng: number, lat: number): boolean {
  const origin = activeSearchOrigin.value
  const radiusKm = currentRadius.value ?? 3
  if (!origin || !Number.isFinite(lng) || !Number.isFinite(lat) || !Number.isFinite(radiusKm) || radiusKm <= 0) {
    return false
  }
  return distanceM(origin, [lng, lat]) > radiusKm * 1000
}
const displayedMapServices = computed(() => {
  const targeted = aiTargetedService.value
    ? {
        ...aiTargetedService.value,
        outOfRadar: isPointOutOfRadar(
          aiTargetedService.value.longitude,
          aiTargetedService.value.latitude,
        ),
      }
    : null
  const isActivelyTargeted = Boolean(
    targeted?.id &&
      (selectedServiceId.value === targeted.id ||
        (navigationSession.value.isActive &&
          navigationSession.value.service?.id === targeted.id)),
  )
  const stagedServices = aiMapStage.value.active
    ? aiMapStage.value.services.map((svc) => ({
        ...svc,
        outOfRadar: isPointOutOfRadar(svc.longitude, svc.latitude),
      }))
    : []
  return selectDisplayedMapServices({
    nearbyServices: nearbyServices.value,
    aiStagedServices: stagedServices,
    aiTargetedService: targeted,
    isActivelyTargeted,
    waitingService: waitingMap.value?.service ?? null,
    connectionFocus: connectionMapFocus.value,
  })
})
const isLoadingServices = ref<boolean>(false)
const nearbyError = ref<string | null>(null)
let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null
function clearSearchDebounce() {
  if (searchDebounceTimer) {
    clearTimeout(searchDebounceTimer)
    searchDebounceTimer = null
  }
}
const selectedServiceId = ref<string | null>(null)
const selectedServiceForDetail = ref<NearbyServiceItem | null>(null)
const isDetailBottomPanelOpen = ref<boolean>(false)
const showSelectedServiceRoute = ref(false)
const selectedServiceDetailVisible = computed(() => !connectionPanelOpen.value && !preorderPanelOpen.value && !privateSession.value && isDetailBottomPanelOpen.value)
const selectedServingRoute = computed(() => {
  if (aiMapStage.value.active && aiMapStage.value.routeService) {
    const aiRoute = servingRoute(aiMapStage.value.routeService.connectionDetails)
    if (aiRoute) return aiRoute
  }
  return selectedServiceDetailVisible.value && showSelectedServiceRoute.value
    ? servingRoute(selectedServiceForDetail.value?.connectionDetails)
    : null
})
watch(() => [selectedServiceId.value, selectedServiceDetailVisible.value], () => {
  showSelectedServiceRoute.value = Boolean(
    aiMapStage.value.active &&
      aiMapStage.value.routeService?.id &&
      aiMapStage.value.routeService.id === selectedServiceId.value,
  )
})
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
function startGeolocationTracking(
  flyOnFirstFix = true,
  onLocated?: () => void,
  reason: 'locate' | 'navigate' = 'locate',
) {
  if (!navigator.geolocation) {
    const hasFallback = Boolean(displayedUserCoords.value)
    const feedback = geolocationErrorFeedback(undefined, reason, hasFallback)
    if (!hasFallback) gpsQualityLabel.value = feedback.qualityLabel
    locationNotice.value = feedback.notice
    return
  }
  const generation = ++developmentLocationGeneration
  const actor = authStore.user?.id
  isLocating.value = true
  let lastWatchSentAt = 0
  const handlePositionFix = async (position: GeolocationPosition, isInitial: boolean) => {
    if (generation !== developmentLocationGeneration || actor !== authStore.user?.id) return
    const nowMs = Date.now()
    if (!isInitial && nowMs - lastWatchSentAt < 10_000) return
    lastWatchSentAt = nowMs
    const sample = { lat: position.coords.latitude, lng: position.coords.longitude, accuracy: position.coords.accuracy, capturedAt: position.timestamp }
    try {
      const point = actor ? await accountLocation.save(sample) : { ...sample, source: 'gps' as const }
      if (generation !== developmentLocationGeneration || actor !== authStore.user?.id) return
      if (point) {
        locationNotice.value = ''
        applyAccountLocation(point, isInitial && flyOnFirstFix && !privateSession.value)
        if (isInitial) {
          isAtUserLocation.value = true
          onLocated?.()
        }
      }
    } catch {
      if (isInitial && generation === developmentLocationGeneration && !userCoords.value) gpsQualityLabel.value = 'Chưa đồng bộ được GPS. Hãy thử lại.'
    } finally {
      if (isInitial && generation === developmentLocationGeneration) isLocating.value = false
    }
  }
  navigator.geolocation.getCurrentPosition(async position => {
    await handlePositionFix(position, true)
    if (generation === developmentLocationGeneration && actor === authStore.user?.id && typeof navigator.geolocation.watchPosition === 'function') {
      if (watchPositionId !== null) navigator.geolocation.clearWatch(watchPositionId)
      watchPositionId = navigator.geolocation.watchPosition(
        pos => { void handlePositionFix(pos, false) },
        () => {},
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 },
      )
    }
  }, err => {
    if (generation !== developmentLocationGeneration) return
    isLocating.value = false
    const current = displayedUserCoords.value
    if (current) {
      // Bảo toàn marker và vị trí hiện đang dùng (mô phỏng hoặc GPS trước đó), không xóa marker!
      if (flyOnFirstFix && !privateSession.value && mapRef.value) {
        mapRef.value.flyTo(current, 16)
        isAtUserLocation.value = true
        mapRef.value.playUserMarkerAnimation()
        if (currentRadius.value !== null && !deliveryGps.value) {
          mapRef.value.showCoverageCircle(current, currentRadius.value)
        }
      }
      const feedback = geolocationErrorFeedback(err?.code, reason, true)
      locationNotice.value = feedback.notice
      return
    }
    if (reason === 'locate' && !userCoords.value) {
      // Không gán tọa độ mặc định vào userCoords thật khi bị chặn GPS (KT63); chỉ bay khung nhìn bản đồ về trung tâm mặc định.
      if (flyOnFirstFix && !privateSession.value) {
        mapRef.value?.flyTo(FIXED_USER_COORDS, 14)
      }
      gpsQualityLabel.value = 'Chưa cấp quyền GPS'
      isAtUserLocation.value = false
      const feedback = geolocationErrorFeedback(err?.code, reason, false)
      locationNotice.value = feedback.notice
      return
    }
    isAtUserLocation.value = false
    const feedback = geolocationErrorFeedback(err?.code, reason, false)
    if (!userCoords.value) gpsQualityLabel.value = feedback.qualityLabel
    locationNotice.value = feedback.notice
  }, {enableHighAccuracy:true,timeout:15000,maximumAge:5000})
}

let developmentLocationGeneration = 0
let accountGpsExpiresAt = 0
let accountGpsCapturedAt = 0
function applyAccountLocation(point: AccountLocation, fly = false) {
  userCoords.value = [point.lng, point.lat]
  userAccuracy.value = point.source === 'gps' ? point.accuracy : null
  accountGpsExpiresAt = point.source === 'gps' && authStore.user?.id ? point.capturedAt + 60_000 : 0
  accountGpsCapturedAt = point.source === 'gps' ? point.capturedAt : 0
  const hasOwnService = (authStore.user?.services || []).some((s: any) => String(s.approvalStatus || '').toUpperCase() === 'APPROVED')
  gpsQualityLabel.value = point.source === 'gps'
    ? 'GPS của bạn'
    : hasOwnService
      ? 'Vị trí dịch vụ của bạn · mô phỏng'
      : 'Vị trí của bạn · mô phỏng'
  if (point.source === 'gps') locationNotice.value = ''
  if (!deliveryGps.value?.fix) syncMapUserPosition(fly && !deliveryGps.value, fly)
  if (fly && currentRadius.value !== null) mapRef.value?.showCoverageCircle(userCoords.value, currentRadius.value)
  fetchNearbyServices(true)
}

let lastLocationUserId: string | null | undefined = undefined
watch(() => JSON.stringify([authStore.user?.id, authStore.user?.services?.map(s => [s.id, s.approvalStatus, s.isActive])]), async () => {
  const currentUserId = authStore.user?.id ?? null
  const actorChanged = lastLocationUserId !== currentUserId
  lastLocationUserId = currentUserId
  const generation = ++developmentLocationGeneration
  isLocating.value = false
  if (actorChanged) {
    userCoords.value = null
    locationNotice.value = ''
    userAccuracy.value = null
    accountGpsExpiresAt = 0
    if (!deliveryGps.value?.fix) mapRef.value?.clearUserLocation()
  }
  try {
    const resolved = authStore.user?.id ? await accountLocation.read() : null
    if (generation !== developmentLocationGeneration) return
    if (resolved) { applyAccountLocation(resolved, actorChanged && showServices.value); return }
    const point = await resolveDevelopmentLocation(authStore.user, serviceApiService.getServiceById)
    if (generation !== developmentLocationGeneration) return
    if (!point) { if (actorChanged) gpsQualityLabel.value = 'Chưa bật định vị'; return }
    userCoords.value = [point.lng, point.lat]
    gpsQualityLabel.value = point.label
    userAccuracy.value = null
    if (!deliveryGps.value?.fix) syncMapUserPosition(actorChanged && showServices.value && !deliveryGps.value)
    fetchNearbyServices(true)
  } catch {
    if (actorChanged && generation === developmentLocationGeneration) gpsQualityLabel.value = 'Chưa tải được vị trí'
  }
}, { immediate: true })

let unbindMove: (() => void) | null = null
let unbindStatus: (() => void) | null = null
let stopWatchSocket: (() => void) | null = null
let accountPositionTimer: ReturnType<typeof setInterval> | undefined

async function refreshAccountPosition() {
  if (!authStore.user?.id || !workspaceActive.value || isLocating.value || deliveryGps.value?.fix) return
  const generation = developmentLocationGeneration
  try {
    const point = await accountLocation.read()
    if (generation !== developmentLocationGeneration || isLocating.value || deliveryGps.value?.fix) return
    if (point) {
      if (point.source === 'gps' && accountGpsExpiresAt > Date.now() && point.capturedAt <= accountGpsCapturedAt) {
        return
      }
      if (point.lat !== userCoords.value?.[1] || point.lng !== userCoords.value?.[0] || point.source !== 'gps' || accountGpsExpiresAt) {
        applyAccountLocation(point)
      }
    } else if (accountGpsExpiresAt && accountGpsExpiresAt <= Date.now()) {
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
    // 2b. Đồng bộ marker 'Bạn' của chính chủ dịch vụ khi vị trí dịch vụ được cập nhật từ giả lập / live tracking
    if (
      approvedOwnServices.value.some((s) => s.id === evt.serviceId) &&
      accountGpsExpiresAt <= Date.now() &&
      !deliveryGps.value?.fix
    ) {
      userCoords.value = [evt.lng, evt.lat]
      userAccuracy.value = null
      gpsQualityLabel.value = 'Vị trí dịch vụ của bạn · mô phỏng'
      syncMapUserPosition(false, false)
    }
    // 3. Nếu người dùng đang trong phiên điều hướng trực tiếp đến xe này
    if (
      navigationSession.value.isActive &&
      navigationSession.value.service?.id === evt.serviceId
    ) {
      const rerouted = await navigationService.handleServiceMoved(evt.serviceId, [evt.lng, evt.lat])
      if (navigationSession.value.service?.navigationStop || rerouted) {
        renderActiveNavigationRoutes(false)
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
  clearSearchDebounce()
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
  // Kiểm tra xem góc nhìn hiện tại của bản đồ có đang ở gần vị trí người dùng không
  if (displayedUserCoords.value) {
    const dist = calculateDistanceKm(evt.center, displayedUserCoords.value)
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
    if (!deliveryGps.value && displayedUserCoords.value && currentRadius.value !== null) {
      mapRef.value?.showCoverageCircle(displayedUserCoords.value, currentRadius.value)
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
 * Nếu đã có tọa độ người dùng (GPS thực hoặc vị trí mô phỏng/tài khoản đang dùng): Bay ngay về vị trí đó tức thì, giữ nguyên marker và vòng radar theo marker người dùng.
 * Đồng thời gọi định vị GPS ngầm để cập nhật vị trí thực tế nếu trình duyệt được cấp quyền.
 */
function handleLocateMe() {
  const coords = displayedUserCoords.value
  if (deliveryGps.value && !deliveryGps.value.fix) deliveryPanel.value?.enableCourierGps()
  if (coords && mapRef.value) {
    locationNotice.value = ''
    mapRef.value.flyTo(coords, 16)
    isAtUserLocation.value = true
    mapRef.value.playUserMarkerAnimation()
    if (currentRadius.value !== null && !deliveryGps.value) {
      mapRef.value.showCoverageCircle(coords, currentRadius.value)
    }
  }
  if (!deliveryGps.value) {
    startGeolocationTracking(!coords, undefined, 'locate')
  }
}

function handleChangeRadius(radiusKm: number | null) {
  currentRadius.value = radiusKm
  if (!mapRef.value) return

  const circleCenter = displayedUserCoords.value
  if (radiusKm === null) {
    mapRef.value.hideCoverageCircle()
  } else if (circleCenter) {
    mapRef.value.showCoverageCircle(circleCenter, radiusKm)
  }
  fetchNearbyServices()
}

/**
 * Tải danh sách dịch vụ trong phạm vi bán kính và theo danh mục đang chọn
 * silent: true = cập nhật ngầm không bật cờ loading toàn màn hình (dùng cho realtime polling)
 */
async function fetchNearbyServices(silent = false) {
  if(!workspaceActive.value || (!showServices.value && !connectionPanelOpen.value))return
  const coords = activeSearchOrigin.value
  const requestToken = nearbyFetchGuard.next()
  const effectiveRadius = currentRadius.value !== null ? currentRadius.value : 3.0
  const trimmedKeyword = searchKeyword.value.trim()
  if (!silent) {
    isLoadingServices.value = true
    nearbyError.value = null
  }
  try {
    let items: NearbyServiceItem[] = []
    if (trimmedKeyword) {
      const res = await serviceApiService.searchServices({
        q: trimmedKeyword,
        category: activeCategory.value === 'all' ? undefined : activeCategory.value,
        lat: coords[1],
        lng: coords[0],
        limit: 60,
        sortBy: 'distance',
      })
      items = (res.items || [])
        .filter((service) => service.isActive !== false)
        .map((service) => ({
          ...service,
          outOfRadar:
            typeof service.distanceMeters === 'number' &&
            service.distanceMeters > effectiveRadius * 1000,
        }))
    } else {
      const res = await serviceApiService.getNearbyServices({
        lat: coords[1],
        lng: coords[0],
        radius: effectiveRadius,
        category: activeCategory.value === 'all' ? undefined : activeCategory.value,
        limit: 60,
      })
      items = (res.items || [])
        .filter((service) => service.isActive !== false)
        .map((service) => ({ ...service, outOfRadar: false }))
    }
    if (!nearbyFetchGuard.isLatest(requestToken)) return
    nearbyError.value = null
    nearbyServices.value = items
    if (!silent) {
      console.log(`[LOCA Map] Đã nạp thành công ${nearbyServices.value.length} dịch vụ lân cận quanh tọa độ [${coords[1]}, ${coords[0]}]:`, nearbyServices.value.map(s => `${s.name} (${s.latitude}, ${s.longitude})`))
    }
  } catch (err) {
    if (nearbyFetchGuard.isLatest(requestToken)) {
      console.error('[LOCA Map] Lỗi kết nối khi tải danh sách dịch vụ lân cận:', err)
      if (!silent) {
        nearbyServices.value = []
        nearbyError.value = err instanceof Error ? err.message : 'Chưa kết nối được tới máy chủ. Vui lòng thử lại.'
      }
    }
  } finally {
    if (!silent && nearbyFetchGuard.isLatest(requestToken)) {
      isLoadingServices.value = false
    }
  }
}

function handleSelectCategory(catSlug: string) {
  clearSearchDebounce()
  activeCategory.value = catSlug
  // Sidebar bên trái chỉ tự động hiện khi dùng bộ lọc (khác 'all')
  if (catSlug !== 'all') {
    tourismExplorer.value?.closeList()
    isDrawerOpen.value = true
  } else if (!searchKeyword.value.trim()) {
    isDrawerOpen.value = false
  }
  fetchNearbyServices()
}

function handleSearch(query: string) {
  searchKeyword.value = query
  clearSearchDebounce()
  // Sidebar bên trái chỉ tự động hiện khi đang tìm kiếm ở lớp Dịch vụ/Cả hai
  if (showServices.value && query.trim()) {
    tourismExplorer.value?.closeList()
    isDrawerOpen.value = true
  } else if (activeCategory.value === 'all') {
    isDrawerOpen.value = false
  }
  if (!showServices.value) return
  searchDebounceTimer = setTimeout(() => {
    searchDebounceTimer = null
    void fetchNearbyServices()
  }, 300)
}

function handleClearSearch() {
  clearSearchDebounce()
  searchKeyword.value = ''
  tourismSearch.value = ''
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
  if (aiTargetedService.value && aiTargetedService.value.id !== svc.id) {
    aiTargetedService.value = null
  }
  resetStaleEntityContext({ keepService: true, keepDrawer: true })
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
  if(!navigationSession.value.isActive && !bookingPreviewRoutes.value.length && !privateSession.value)mapRef.value?.clearRoute()
  selectedServiceId.value = null
  selectedServiceForDetail.value = null
  isDetailBottomPanelOpen.value = false
  aiTargetedService.value = null
  aiActiveEntityId.value = null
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

async function handleSelectServiceRouteStop(waypointIndex: number) {
  if (!showSelectedServiceRoute.value) {
    showSelectedServiceRoute.value = true
    await nextTick()
  }
  await nextTick()
  mapRef.value?.focusServingStop(waypointIndex)
}

function handleCloseDetailBottomPanel() {
  showSelectedServiceRoute.value=false
  isDetailBottomPanelOpen.value = false
  // Khi đóng Bottom Panel chi tiết, tự động untarget marker và zoom out lại như cũ
  mapRef.value?.clearSelectedService(true)
  selectedServiceId.value = null
  selectedServiceForDetail.value = null
  aiTargetedService.value = null
  aiActiveEntityId.value = null
  clearDeepLinkQuery()
}

watch([()=>route.query.place,()=>route.path,workspaceMap,tourismExplorer],([id,path,map,explorer])=>{
  if(path==='/' && typeof id==='string' && id.trim() && map && explorer) {
    clearDeepLinkQuery()
    void explorer.openPlace(id.trim())
  }
},{flush:'post',immediate:true})

watch([()=>route.query.service,()=>route.path,workspaceMap],async ([id,path,map])=>{
  if(path!=='/' || typeof id!=='string' || !id.trim() || !map) return
  const serviceId = id.trim()
  clearDeepLinkQuery()
  try {
    const svc = await serviceApiService.getServiceById(serviceId)
    if (!svc) return
    aiTargetedService.value = svc
    await handleDetailServiceFromMap(svc)
  } catch {
    // Bỏ qua nếu dịch vụ không còn khả dụng
  }
},{flush:'post',immediate:true})

function handleTabNavigate(tabId: string) {
   connectionPanel.value?.closePanel()
  isDetailBottomPanelOpen.value=false
  if(tabId==='catalog'){
    isTourPanelOpen.value = false
    void router.push('/catalog')
    return
  }
  if(tabId==='tours'){
    if (isTourPanelOpen.value) {
      isTourPanelOpen.value = false
    } else {
      openTourPanel()
    }
    return
  }
  if(tabId==='map'){
    isTourPanelOpen.value = false
    return
  }
}

function handleLanguageChange(lang: 'vi' | 'en') {
  console.log('Đổi ngôn ngữ giao diện:', lang)
}

function handleUserAction(action: 'profile' | 'bookmarks' | 'settings' | 'logout') {
  if (action === 'profile') {
    router.push('/profile')
  }
}

function renderActiveNavigationRoutes(fit = true) {
  if (!navigationSession.value.isActive) return
  const stop = navigationSession.value.service?.navigationStop
  if (stop) {
    mapRef.value?.setNavigationDestinationMarker({
      point: [stop.longitude, stop.latitude],
      label: stop.label,
      number: stop.number,
      color: stop.color,
      forceMarker: true,
    })
  } else if (navigationSession.value.destinationCoords) {
    mapRef.value?.setNavigationDestinationMarker({
      point: navigationSession.value.destinationCoords,
      label: navigationSession.value.service?.name || 'Điểm đến',
    })
  }
  const legs = navigationSession.value.legs || []
  if (legs.length > 1) {
    mapRef.value?.drawBookingRoutes(legs, fit)
  } else if (navigationSession.value.routeCoordinates.length > 0) {
    mapRef.value?.drawRoute(navigationSession.value.routeCoordinates, fit)
  }
}

/**
 * Bắt đầu điều hướng In-App LOCA
 */
async function handleStartNavigateLoca(service: NearbyServiceItem, customOrigin?: [number, number]) {
  const origin = customOrigin ?? displayedUserCoords.value
  if (!origin) {
    startGeolocationTracking(false, () => void handleStartNavigateLoca(service), 'navigate')
    return
  }
  const isOwnSvc = approvedOwnServices.value.some((s) => s.id === service.id)
  if (isOwnSvc && Number.isFinite(service.latitude) && Number.isFinite(service.longitude)) {
    const dLat = (service.latitude - origin[1]) * 111_320
    const dLng =
      (service.longitude - origin[0]) * 111_320 * Math.cos((origin[1] * Math.PI) / 180)
    if (Math.hypot(dLat, dLng) < 30) {
      toastInfo('Bạn đang ở ngay vị trí dịch vụ của chính mình.')
      return
    }
  }
  locationNotice.value = ''
  // Đóng Bottom Sheet chi tiết & xóa tuyến cũ để tránh giữ lại lộ trình cũ nếu lần tải mới lỗi
  isDetailBottomPanelOpen.value = false
  isDrawerOpen.value = false
  tourismExplorer.value?.clearSelection()
  mapRef.value?.clearRoute()

  try {
    const success = await navigationService.startNavigation(service, origin, 'bike')
    if (success && navigationSession.value.routeCoordinates.length > 0) {
      await nextTick()
      renderActiveNavigationRoutes(true)
    }
  } catch (err) {
    console.error('[LOCA Navigation] Lỗi khởi tạo tuyến đường:', err)
  }
}

function handleStartNavigateTourism(payload: { feature: any; origin?: [number, number] }) {
  const f = payload?.feature
  if (!f) return
  const dest: [number, number] = f.properties?.entrance_location?.coordinates ?? f.geometry?.coordinates
  if (!Array.isArray(dest) || dest.length < 2) return
  const cats = (f.properties?.categories || []).map((c: any) => c.name).filter(Boolean).join(' · ')
  const target: NearbyServiceItem = {
    id: `tourism:${f.id}`,
    name: f.properties?.name || 'Địa điểm du lịch',
    address: f.properties?.address || '',
    latitude: dest[1],
    longitude: dest[0],
    locationType: 'fixed',
    isLiveLocation: false,
    categoryId: 'tourism',
    categorySlug: 'tourism',
    categoryName: cats || 'Địa điểm du lịch',
    operatingStatus: 'available',
    approvalStatus: 'approved',
    isActive: true,
  }
  void handleStartNavigateLoca(target, payload.origin)
}

async function handleRetryNavigation() {
  const success = await navigationService.retryNavigation()
  if (success && navigationSession.value.routeCoordinates.length > 0) {
    await nextTick()
    renderActiveNavigationRoutes(true)
  }
}

/**
 * Hủy bỏ phiên điều hướng
 */
function handleStopNavigation() {
  const wasNavigatingTargeted =
    Boolean(aiTargetedService.value?.id) &&
    navigationSession.value.service?.id === aiTargetedService.value?.id
  navigationService.stopNavigation()
  mapRef.value?.clearRoute()
  if (wasNavigatingTargeted && !isDetailBottomPanelOpen.value) {
    aiTargetedService.value = null
    selectedServiceId.value = null
    selectedServiceForDetail.value = null
    mapRef.value?.clearSelectedService(false)
  }
}

/**
 * Đổi phương tiện di chuyển (xe máy / ô tô)
 */
async function handleSwitchVehicle(vehicle: VehicleType) {
  const success = await navigationService.switchVehicle(vehicle)
  if (success && navigationSession.value.routeCoordinates.length > 0) {
    renderActiveNavigationRoutes(false)
  } else if (!success && navigationSession.value.errorMessage) {
    toastError(navigationSession.value.errorMessage, 'Chưa đổi được phương tiện')
  }
}

async function handleQuickToggleOwnService(serviceId: string) {
  const owned = authStore.user?.services?.find(s => s.id === serviceId)
  if (!owned) return
  const currentlyActive = owned.isActive !== false
  const nextActive = !currentlyActive
  const nextStatus = nextActive ? 'AVAILABLE' : 'OFFLINE'
  try {
    await serviceApiService.updateOperatingStatus(serviceId, { isActive: nextActive })
    owned.isActive = nextActive
    owned.status = nextStatus
    owned.online = nextActive
    if (selectedServiceForDetail.value?.id === serviceId) {
      Object.assign(selectedServiceForDetail.value, { isActive: nextActive, operatingStatus: nextStatus, online: nextActive })
    }
    toastSuccess(nextActive ? `Đã bật nhận khách cho ${owned.name}` : `Đã tạm tắt ${owned.name}`)
    void fetchNearbyServices(true)
  } catch (err: any) {
    toastError(err?.message || 'Chưa cập nhật được trạng thái dịch vụ lúc này.', 'Không thể đổi trạng thái')
  }
}

/**
 * Xử lý yêu cầu điều hướng bằng bản đồ ngoài (Google Maps)
 */
function handleRequestExternalNav(service: NearbyServiceItem) {
  if (service.locationType === 'mobile' && !service.navigationStop) {
    // Dịch vụ lưu động: Hiển thị cảnh báo rủi ro mất dấu do xe di chuyển
    pendingExternalService.value = service
    isExternalModalOpen.value = true
  } else {
    // Dịch vụ cố định hoặc trạm dừng cố định: Mở trực tiếp
    openExternalGoogleMaps(service)
  }
}

/**
 * Mở Google Maps điều hướng tọa độ
 */
function openExternalGoogleMaps(service: NearbyServiceItem) {
  const destLat = service.navigationStop?.latitude ?? service.latitude
  const destLng = service.navigationStop?.longitude ?? service.longitude
  const url = `https://www.google.com/maps/dir/?api=1&destination=${destLat},${destLng}`
  window.open(url, '_blank')
  isExternalModalOpen.value = false
  pendingExternalService.value = null
}

function buildPinnedServiceFromAiRef(refItem: AiReferenceItem): NearbyServiceItem | null {
  const coords = refItem.coordinates
  if (
    !Array.isArray(coords) ||
    coords.length < 2 ||
    !Number.isFinite(coords[0]) ||
    !Number.isFinite(coords[1])
  ) {
    return null
  }
  const isOnline = refItem.currentlyOnline === true
  return {
    id: refItem.id,
    name: refItem.name,
    address: refItem.address || '',
    avatarUrl: refItem.thumbnailUrl || undefined,
    latitude: coords[1],
    longitude: coords[0],
    locationType: 'fixed',
    isLiveLocation: false,
    categoryId: refItem.categorySlug || 'ai-service',
    categorySlug: refItem.categorySlug || undefined,
    categoryName: refItem.categoryName || 'Dịch vụ LOCA',
    operatingStatus: isOnline ? 'AVAILABLE' : 'OFFLINE',
    approvalStatus: 'APPROVED',
    isActive: isOnline,
    online: isOnline,
  }
}

async function resolveAiServiceItem(refItem: AiReferenceItem): Promise<NearbyServiceItem | null> {
  const inNearby = nearbyServices.value.find((s) => s.id === refItem.id)
  if (inNearby) return inNearby

  if (aiTargetedService.value?.id === refItem.id) {
    return aiTargetedService.value
  }

  try {
    const fetched = await serviceApiService.getServiceById(refItem.id)
    if (
      fetched &&
      Number.isFinite(fetched.latitude) &&
      Number.isFinite(fetched.longitude)
    ) {
      if (refItem.currentlyOnline === false && fetched.online !== true) {
        return {
          ...fetched,
          online: false,
          isActive: false,
          operatingStatus: 'OFFLINE',
        }
      }
      return fetched
    }
  } catch {
    // Fallback to grounded metadata from AI reference when service is outside active nearby cache.
  }

  return buildPinnedServiceFromAiRef(refItem)
}

function setEphemeralTargetedService(svc: NearbyServiceItem): void {
  if (!Number.isFinite(svc.latitude) || !Number.isFinite(svc.longitude)) return
  const alreadyVisibleOnMap = nearbyServices.value.some((s) => s.id === svc.id)
  aiTargetedService.value = alreadyVisibleOnMap ? null : svc
}

async function handleFocusAiEntity(
  refItem: AiReferenceItem,
  options: { openDetail?: boolean; isAutoTarget?: boolean } = {},
): Promise<void> {
  aiActiveEntityId.value = refItem.id
  if (typeof window !== 'undefined' && window.innerWidth < 768 && !options.isAutoTarget) {
    isAiPanelOpen.value = false
  }

  if (refItem.entityType === 'tourism') {
    if (discoveryMode.value === 'services') {
      discoveryMode.value = 'both'
    }
    closeRequestHub()
    connectionPanel.value?.closePanel()
    preorderPanel.value?.close()
    resetStaleEntityContext({ keepTourism: true })
    await nextTick()
    await tourismExplorer.value?.openPlace(refItem.id)
    return
  }

  if (discoveryMode.value === 'tourism') {
    discoveryMode.value = 'both'
  }
  const resolved = await resolveAiServiceItem(refItem)
  if (!resolved) {
    toastError('Không đủ tọa độ để hiển thị điểm này trên bản đồ.')
    return
  }

  setEphemeralTargetedService(resolved)
  closeRequestHub()
  connectionPanel.value?.closePanel()
  preorderPanel.value?.close()
  resetStaleEntityContext({ keepService: true })
  await nextTick()

  selectedServiceId.value = resolved.id
  selectedServiceForDetail.value = resolved
  if (options.openDetail) {
    await handleDetailServiceFromMap(resolved)
  } else {
    isDetailBottomPanelOpen.value = false
    await nextTick()
    mapRef.value?.flyToService(resolved.id, 16)
  }
}

async function handleFocusAllAiEntities(refs: AiReferenceItem[]): Promise<void> {
  // Never keep offline services passively visible on map; focus only public tourism / live services.
  const mapVisibleRefs = refs.filter(
    (r) =>
      Array.isArray(r.coordinates) &&
      r.coordinates.length >= 2 &&
      Number.isFinite(r.coordinates[0]) &&
      Number.isFinite(r.coordinates[1]),
  )

  const points: [number, number][] = mapVisibleRefs.map((r) => [
    r.coordinates![0],
    r.coordinates![1],
  ])
  const hasTourism = mapVisibleRefs.some((r) => r.entityType === 'tourism')
  const hasService = mapVisibleRefs.some((r) => r.entityType === 'service')

  if (hasTourism && discoveryMode.value === 'services') {
    discoveryMode.value = 'both'
  }
  if (hasService && discoveryMode.value === 'tourism') {
    discoveryMode.value = 'both'
  }

  const stagedServices: NearbyServiceItem[] = []
  const stagedTourism: AiReferenceItem[] = []
  for (const r of mapVisibleRefs) {
    if (r.entityType === 'tourism') {
      stagedTourism.push(r)
      continue
    }
    const resolved = await resolveAiServiceItem(r)
    if (resolved) stagedServices.push(resolved)
  }

  resetStaleEntityContext()
  aiActiveEntityId.value = null
  aiMapStage.value = {
    active: mapVisibleRefs.length > 0,
    label:
      mapVisibleRefs.length === 1
        ? mapVisibleRefs[0]!.name
        : `${mapVisibleRefs.length} điểm gợi ý`,
    services: stagedServices,
    tourismPlaces: stagedTourism,
    routeService: null,
    revealTick: aiMapStage.value.revealTick + 1,
  }

  if (typeof window !== 'undefined' && window.innerWidth < 768) {
    isAiPanelOpen.value = false
  }
  await nextTick()

  if (points.length === 1 && mapVisibleRefs[0]) {
    await handleFocusAiEntity(mapVisibleRefs[0], {
      openDetail: false,
      isAutoTarget: false,
    })
  } else if (points.length > 1) {
    mapRef.value?.fitBookingPoints(points)
  }
}

async function handleNavigateAiEntity(refItem: AiReferenceItem): Promise<void> {
  resetStaleEntityContext()
  aiActiveEntityId.value = refItem.id
  if (typeof window !== 'undefined' && window.innerWidth < 768) {
    isAiPanelOpen.value = false
  }

  if (refItem.entityType === 'tourism') {
    aiTargetedService.value = null
    const coords = refItem.coordinates
    if (
      Array.isArray(coords) &&
      coords.length >= 2 &&
      Number.isFinite(coords[0]) &&
      Number.isFinite(coords[1])
    ) {
      handleStartNavigateTourism({
        feature: {
          id: refItem.id,
          geometry: { type: 'Point', coordinates: coords },
          properties: {
            name: refItem.name,
            address: refItem.address || '',
            categories: refItem.categoryName
              ? [{ name: refItem.categoryName }]
              : [],
          },
        },
      })
    } else {
      await handleFocusAiEntity(refItem, { openDetail: true, isAutoTarget: false })
    }
    return
  }

  const resolved = await resolveAiServiceItem(refItem)
  if (!resolved) {
    toastError('Điểm này chưa có tọa độ hợp lệ để chỉ đường.')
    return
  }
  setEphemeralTargetedService(resolved)
  selectedServiceId.value = resolved.id
  await nextTick()
  await handleStartNavigateLoca(resolved)
}

function exitAiMapStage(): void {
  const wasTourPreview = Boolean(activeTourOverlay.value?.sourceMsgId)
  aiMapStage.value = {
    active: false,
    label: '',
    services: [],
    tourismPlaces: [],
    routeService: null,
    revealTick: aiMapStage.value.revealTick,
  }
  aiActiveEntityId.value = null
  aiTargetedService.value = null
  aiDraftLocationMarker.value = null
  showSelectedServiceRoute.value = false
  if (wasTourPreview) {
    activeTourOverlay.value = null
    activeTourStopKey.value = null
  }
  if (!isDetailBottomPanelOpen.value) {
    selectedServiceId.value = null
    selectedServiceForDetail.value = null
    mapRef.value?.clearSelectedService(false)
  }
  mapRef.value?.clearTourPopup()
}

async function handleAiCoordinateMap(payload: {
  msgId: string
  structured: AiStructuredPayload
  tourDraft: AiTourDraft | null
}): Promise<void> {
  // 1. Tour itinerary draft -> preview tour overlay & show AI director banner
  if (payload.tourDraft) {
    aiMapStage.value = {
      active: true,
      label: `${payload.tourDraft.days.length} ngày`,
      services: [],
      tourismPlaces: [],
      routeService: null,
      revealTick: aiMapStage.value.revealTick + 1,
    }
    handlePreviewAiTour({
      msgId: payload.msgId,
      draft: payload.tourDraft,
      autoFit: true,
    })
    return
  }

  // 2. Service with route / bus stops -> fetch full detail and render its route on map
  const routeAction = payload.structured.actions?.find(
    (a): a is { type: 'show_service_route'; label: string; serviceId: string } =>
      a.type === 'show_service_route',
  )
  if (routeAction) {
    const matchedRef = payload.structured.references.find(
      (r) => r.entityType === 'service' && r.id === routeAction.serviceId,
    )
    if (matchedRef) {
      try {
        const detail = await api.get<NearbyServiceItem>(`/services/${matchedRef.id}`)
        const stagedSvc = (detail || (await resolveAiServiceItem(matchedRef))) as NearbyServiceItem | null
        if (stagedSvc) {
          if (discoveryMode.value === 'tourism') discoveryMode.value = 'both'
          resetStaleEntityContext({ keepService: true })
          aiActiveEntityId.value = stagedSvc.id
          selectedServiceId.value = stagedSvc.id
          selectedServiceForDetail.value = stagedSvc
          showSelectedServiceRoute.value = true
          aiMapStage.value = {
            active: true,
            label: `Tuyến ${stagedSvc.name}`,
            services: [stagedSvc],
            tourismPlaces: [],
            routeService: stagedSvc,
            revealTick: aiMapStage.value.revealTick + 1,
          }
          await nextTick()
          const route = servingRoute(stagedSvc.connectionDetails)
          if (route?.geometry?.coordinates?.length) {
            mapRef.value?.fitBookingPoints(route.geometry.coordinates)
          } else if (
            Number.isFinite(stagedSvc.longitude) &&
            Number.isFinite(stagedSvc.latitude)
          ) {
            mapRef.value?.flyToService(stagedSvc.id, 15)
          }
          return
        }
      } catch {
        // Fall through to standard entity pinning below
      }
    }
  }

  // 3. Standard list of 1+ grounded places/services -> pin & smoothly fit bounds on map
  const refsWithCoords = payload.structured.references.filter(
    (r) =>
      Array.isArray(r.coordinates) &&
      r.coordinates.length >= 2 &&
      Number.isFinite(r.coordinates[0]) &&
      Number.isFinite(r.coordinates[1]),
  )
  if (refsWithCoords.length === 0) return

  const hasTourism = refsWithCoords.some((r) => r.entityType === 'tourism')
  const hasService = refsWithCoords.some((r) => r.entityType === 'service')
  if (hasTourism && discoveryMode.value === 'services') discoveryMode.value = 'both'
  if (hasService && discoveryMode.value === 'tourism') discoveryMode.value = 'both'

  const stagedServices: NearbyServiceItem[] = []
  const stagedTourism: AiReferenceItem[] = []
  for (const r of refsWithCoords) {
    if (r.entityType === 'tourism') {
      stagedTourism.push(r)
      continue
    }
    if (r.entityType !== 'service') continue
    const resolved = await resolveAiServiceItem(r)
    if (resolved) stagedServices.push(resolved)
  }

  resetStaleEntityContext()
  aiMapStage.value = {
    active: true,
    label:
      refsWithCoords.length === 1
        ? refsWithCoords[0]!.name
        : `${refsWithCoords.length} điểm gợi ý`,
    services: stagedServices,
    tourismPlaces: stagedTourism,
    routeService: null,
    revealTick: aiMapStage.value.revealTick + 1,
  }
  await nextTick()

  if (refsWithCoords.length === 1 && refsWithCoords[0]) {
    const only = refsWithCoords[0]
    aiActiveEntityId.value = only.id
    if (only.entityType === 'service' && stagedServices[0]) {
      selectedServiceId.value = stagedServices[0].id
      selectedServiceForDetail.value = stagedServices[0]
      await nextTick()
      mapRef.value?.flyToService(stagedServices[0].id, 16)
    } else if (only.coordinates) {
      mapRef.value?.flyTo(only.coordinates, 16)
    }
    return
  }

  const pts: [number, number][] = refsWithCoords.map((r) => [
    r.coordinates![0],
    r.coordinates![1],
  ])
  if (pts.length > 1) {
    mapRef.value?.fitBookingPoints(pts)
  }
}

function handleCloseAiPanel(): void {
  isAiPanelOpen.value = false
  const keepingFocusedTarget = Boolean(
    aiTargetedService.value &&
      (isDetailBottomPanelOpen.value ||
        (navigationSession.value.isActive &&
          navigationSession.value.service?.id === aiTargetedService.value.id)),
  )
  if (keepingFocusedTarget) {
    aiMapStage.value = {
      active: false,
      label: '',
      services: [],
      tourismPlaces: [],
      routeService: null,
      revealTick: aiMapStage.value.revealTick,
    }
    aiDraftLocationMarker.value = null
    return
  }
  exitAiMapStage()
}

function handleResetAiPins(): void {
  aiTargetedService.value = null
  aiActiveEntityId.value = null
  aiDraftLocationMarker.value = null
  if (activeTourOverlay.value?.mode === 'preview') {
    activeTourOverlay.value = null
    activeTourStopKey.value = null
  }
}

function openAiPanel(): void {
  if (typeof window !== 'undefined' && window.innerWidth < 1024) {
    isTourPanelOpen.value = false
  }
  isAiPanelOpen.value = true
}

const hasHigherPriorityLeftPanel = computed(
  () =>
    requestHubOpen.value ||
    connectionPanelOpen.value ||
    preorderPanelOpen.value ||
    deliveryOpen.value ||
    isDetailBottomPanelOpen.value ||
    isDrawerOpen.value ||
    tourismUiState.value.hasSelection ||
    tourismUiState.value.listOpen,
)

function openTourPanel(): void {
  if (typeof window !== 'undefined' && window.innerWidth < 1024) {
    isAiPanelOpen.value = false
  }
  handleCloseDetailBottomPanel()
  tourismExplorer.value?.clearSelection()
  tourismExplorer.value?.closeList()
  isDrawerOpen.value = false
  if (requestHubOpen.value || connectionPanelOpen.value || preorderPanelOpen.value || deliveryOpen.value) {
    closeRequestHub()
  }
  isTourPanelOpen.value = true
}

function handlePreviewTourCatalogItem(item: {
  entityType: 'tourism' | 'service'
  id: string
  name: string
  address: string | null
  categoryName: string | null
  coordinates: [number, number] | null
  thumbnailUrl: string | null
  currentlyOnline?: boolean
}): void {
  void handleFocusAiEntity(
    {
      entityType: item.entityType,
      id: item.id,
      name: item.name,
      address: item.address,
      categoryName: item.categoryName,
      coordinates: item.coordinates,
      thumbnailUrl: item.thumbnailUrl,
      currentlyOnline: item.currentlyOnline,
      sourceLabel:
        item.entityType === 'tourism' ? 'Địa điểm du lịch LOCA' : 'Dịch vụ LOCA',
    },
    { openDetail: false, isAutoTarget: false },
  )
}

function handleClearTourOverlay(): void {
  activeTourOverlay.value = null
  activeTourStopKey.value = null
  if (
    aiTargetedService.value &&
    !isDetailBottomPanelOpen.value &&
    !(
      navigationSession.value.isActive &&
      navigationSession.value.service?.id === aiTargetedService.value.id
    )
  ) {
    aiTargetedService.value = null
    aiActiveEntityId.value = null
    selectedServiceId.value = null
    selectedServiceForDetail.value = null
    mapRef.value?.clearSelectedService(false)
  }
}

function selectOverlayDay(day: number | 'all'): void {
  if (!activeTourOverlay.value) return
  activeTourStopKey.value = null
  activeTourOverlay.value = {
    ...activeTourOverlay.value,
    selectedDay: day,
  }
}

function tourStopToAiRef(
  stop: Pick<
    TourStopItem,
    | 'entityType'
    | 'entityId'
    | 'name'
    | 'address'
    | 'categoryName'
    | 'coordinates'
    | 'thumbnailUrl'
    | 'currentlyOnline'
  >,
): AiReferenceItem {
  return {
    entityType: stop.entityType,
    id: stop.entityId,
    name: stop.name,
    address: stop.address ?? null,
    categoryName: stop.categoryName ?? null,
    coordinates: stop.coordinates,
    thumbnailUrl: stop.thumbnailUrl ?? null,
    ...(stop.entityType === 'service'
      ? { currentlyOnline: stop.currentlyOnline }
      : {}),
    sourceLabel:
      stop.entityType === 'tourism'
        ? 'Địa điểm du lịch LOCA'
        : 'Dịch vụ LOCA',
  }
}

function buildOverlayFromAiDraft(
  msgId: string,
  draft: AiTourDraft,
  selectedDay: number | 'all' = 'all',
): ActiveTourOverlay {
  const savedTourId = savedTourByMsgId.value[msgId] || draft.savedTourId || null
  return {
    mode: savedTourId ? 'saved' : 'preview',
    ...(savedTourId ? { tourId: savedTourId } : {}),
    sourceMsgId: msgId,
    title: draft.title,
    areaName: draft.areaName,
    selectedDay,
    days: aiDraftToOverlayDays(draft),
  }
}

function handlePreviewAiTour(payload: {
  msgId: string
  draft: AiTourDraft
  autoFit?: boolean
}): void {
  resetStaleEntityContext()
  activeTourStopKey.value = null
  activeTourOverlay.value = buildOverlayFromAiDraft(
    payload.msgId,
    payload.draft,
    'all',
  )
  if (payload.autoFit) {
    void nextTick(() => mapRef.value?.fitTourStops())
  }
}

async function handleSelectAiTourDay(payload: {
  msgId: string
  draft: AiTourDraft
  day: number | 'all'
}): Promise<void> {
  resetStaleEntityContext()
  activeTourStopKey.value = null
  if (activeTourOverlay.value?.sourceMsgId === payload.msgId) {
    activeTourOverlay.value = {
      ...activeTourOverlay.value,
      selectedDay: payload.day,
      selectedPeriod: 'all',
    }
  } else {
    activeTourOverlay.value = {
      ...buildOverlayFromAiDraft(payload.msgId, payload.draft, payload.day),
      selectedPeriod: 'all',
    }
  }
  await nextTick()
  mapRef.value?.fitTourStops()
}

async function handleSelectAiTourPeriod(payload: {
  msgId: string
  draft: AiTourDraft
  day: number
  period: 'all' | 'morning' | 'noon' | 'afternoon' | 'evening' | 'any'
}): Promise<void> {
  resetStaleEntityContext()
  activeTourStopKey.value = null
  if (activeTourOverlay.value?.sourceMsgId === payload.msgId) {
    activeTourOverlay.value = {
      ...activeTourOverlay.value,
      selectedDay: payload.day,
      selectedPeriod: payload.period,
    }
  } else {
    activeTourOverlay.value = {
      ...buildOverlayFromAiDraft(payload.msgId, payload.draft, payload.day),
      selectedPeriod: payload.period,
    }
  }
  await nextTick()
  mapRef.value?.fitTourStops()
}

async function handleFocusAiTourStop(payload: {
  msgId: string
  draft: AiTourDraft
  day: number
  stop: AiItineraryStop
  stopIndex: number
}): Promise<void> {
  resetStaleEntityContext({ keepTourPopup: true })
  const sameTour = activeTourOverlay.value?.sourceMsgId === payload.msgId
  if (!sameTour) {
    activeTourOverlay.value = buildOverlayFromAiDraft(
      payload.msgId,
      payload.draft,
      'all',
    )
  } else if (
    activeTourOverlay.value &&
    activeTourOverlay.value.selectedDay !== 'all' &&
    activeTourOverlay.value.selectedDay !== payload.day
  ) {
    activeTourOverlay.value = {
      ...activeTourOverlay.value,
      selectedDay: payload.day,
    }
  }

  await nextTick()

  const exactKey = `${payload.day}:${payload.stopIndex}:${payload.stop.entityType}:${payload.stop.entityId}`
  const matched =
    activeTourMapStops.value.find((s) => s.key === exactKey) ??
    activeTourMapStops.value.find(
      (s) => s.day === payload.day && s.entityId === payload.stop.entityId,
    )

  if (matched) {
    activeTourStopKey.value = matched.key
    aiActiveEntityId.value = matched.entityId
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      isAiPanelOpen.value = false
    }
    await nextTick()
    mapRef.value?.focusTourStop(matched.entityId, matched.order)
    return
  }

  await handleFocusAiEntity(
    tourStopToAiRef({
      entityType: payload.stop.entityType,
      entityId: payload.stop.entityId,
      name: payload.stop.name,
      address: payload.stop.address ?? null,
      categoryName: payload.stop.categoryName ?? null,
      coordinates: payload.stop.coordinates,
      thumbnailUrl: payload.stop.thumbnailUrl ?? null,
      ...(payload.stop.entityType === 'service'
        ? { currentlyOnline: payload.stop.currentlyOnline }
        : {}),
    }),
    { openDetail: false, isAutoTarget: false },
  )
}

function savePendingTourDraftToSession(
  draft: AiTourDraft,
  sourceMsgId?: string | null,
): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return
  try {
    window.sessionStorage.setItem(
      PENDING_TOUR_DRAFT_KEY,
      JSON.stringify({
        draft,
        sourceMsgId: sourceMsgId ?? null,
        savedAt: Date.now(),
      }),
    )
  } catch {
    // Ignore storage quota errors
  }
}

function handleRequireLoginForTour(
  draft: AiTourDraft,
  sourceMsgId?: string | null,
): void {
  savePendingTourDraftToSession(draft, sourceMsgId)
  toastSuccess('Vui lòng đăng nhập để lưu chuyến tham quan này.')
  void router.push('/login')
}

async function handleConfirmSaveAiTour(payload: {
  msgId: string
  draft: AiTourDraft
}): Promise<void> {
  if (!authStore.isAuthenticated) {
    handleRequireLoginForTour(payload.draft, payload.msgId)
    return
  }
  if (savingTourMsgId.value) return
  savingTourMsgId.value = payload.msgId
  try {
    const created = await tourService.create({
      title: payload.draft.title,
      description: payload.draft.description ?? undefined,
      areaName: payload.draft.areaName ?? undefined,
      source: 'AI',
      days: payload.draft.days.map((d, idx) => ({
        day: idx + 1,
        title: d.title,
        stops: d.stops.map((s, sIdx) => ({
          order: sIdx + 1,
          period: s.period,
          entityType: s.entityType,
          entityId: s.entityId,
          note: s.note,
        })),
      })),
    })
    savedTourByMsgId.value = {
      ...savedTourByMsgId.value,
      [payload.msgId]: created.id,
    }
    activeTourOverlay.value = {
      mode: 'saved',
      tourId: created.id,
      sourceMsgId: payload.msgId,
      title: created.title,
      areaName: created.areaName,
      selectedDay: 'all',
      days: created.days,
    }
    toastSuccess('Đã lưu vào Chuyến tham quan của tôi.')
    tourPanelRef.value?.reloadList()
  } catch (err: any) {
    toastError(err?.message || 'Chưa thể lưu chuyến tham quan lúc này.')
  } finally {
    if (savingTourMsgId.value === payload.msgId) {
      savingTourMsgId.value = null
    }
  }
}

async function handleEditAiTourDraft(payload: {
  msgId: string
  draft: AiTourDraft
}): Promise<void> {
  openTourPanel()
  await nextTick()
  tourPanelRef.value?.openEditDraft(payload.draft, payload.msgId)
}

async function handleOpenSavedTour(tourId: string): Promise<void> {
  openTourPanel()
  await nextTick()
  await tourPanelRef.value?.openTourById(tourId)
}

function handleTourSavedFromPanel(payload: {
  tour: TourPlanDetail
  sourceMsgId?: string | null
}): void {
  if (payload.sourceMsgId) {
    savedTourByMsgId.value = {
      ...savedTourByMsgId.value,
      [payload.sourceMsgId]: payload.tour.id,
    }
  }
}

function handleSyncTourOverlay(overlay: ActiveTourOverlay | null): void {
  const prev = activeTourOverlay.value
  const switchedTour =
    overlay &&
    (prev?.tourId !== overlay.tourId ||
      prev?.sourceMsgId !== overlay.sourceMsgId ||
      prev?.selectedDay !== overlay.selectedDay)
  if (switchedTour) {
    resetStaleEntityContext()
  }
  activeTourOverlay.value = overlay
  if (!overlay) {
    activeTourStopKey.value = null
  }
}

function handleSelectTourStop(stop: TourMapStop): void {
  resetStaleEntityContext({ keepTourPopup: true })
  activeTourStopKey.value = stop.key
  aiActiveEntityId.value = stop.entityId
}

function handleSelectTourLeg(): void {
  resetStaleEntityContext({ keepTourPopup: true })
}

function handleFocusTourStopFromPanel(
  stop: TourStopItem & { order: number; day: number },
): void {
  resetStaleEntityContext({ keepTourPopup: true })
  const matched = activeTourMapStops.value.find(
    (s) => s.entityId === stop.entityId && s.day === stop.day,
  )
  if (matched) {
    activeTourStopKey.value = matched.key
  }
  aiActiveEntityId.value = stop.entityId
  mapRef.value?.focusTourStop(stop.entityId, matched?.order ?? stop.order)
}

function handleDetailTourStop(stop: TourStopItem | TourMapStop): void {
  void handleFocusAiEntity(tourStopToAiRef(stop), {
    openDetail: true,
    isAutoTarget: false,
  })
}

function handleNavigateTourStop(stop: TourStopItem | TourMapStop): void {
  void handleNavigateAiEntity(tourStopToAiRef(stop))
}

async function handleAddServiceToTour(service: NearbyServiceItem): Promise<void> {
  if (!authStore.isAuthenticated) {
    void router.push('/login')
    return
  }
  openTourPanel()
  await nextTick()
  tourPanelRef.value?.openCreateWithStop({
    entityType: 'service',
    entityId: service.id,
    name: service.name,
    address: service.address ?? null,
    categoryName: service.categoryName || 'Dịch vụ LOCA',
    coordinates:
      Number.isFinite(service.longitude) && Number.isFinite(service.latitude)
        ? [service.longitude, service.latitude]
        : null,
    thumbnailUrl: service.avatarUrl || service.coverImageUrl || null,
    currentlyOnline: service.online !== false && service.isActive !== false,
  })
}

async function handleAddTourismToTour(feature: any): Promise<void> {
  if (!authStore.isAuthenticated) {
    void router.push('/login')
    return
  }
  const props = feature?.properties ?? {}
  const coords = feature?.geometry?.coordinates
  const cats = Array.isArray(props.categories)
    ? props.categories.map((c: any) => c?.name).filter(Boolean).join(' · ')
    : null
  const coverMedia = Array.isArray(props.media)
    ? props.media.find((m: any) => m?.is_cover)?.url ?? props.media[0]?.url ?? null
    : null
  openTourPanel()
  await nextTick()
  tourPanelRef.value?.openCreateWithStop({
    entityType: 'tourism',
    entityId: feature.id,
    name: props.name || 'Địa điểm du lịch',
    address: props.address ?? null,
    categoryName: cats || 'Điểm du lịch',
    coordinates:
      Array.isArray(coords) &&
      coords.length >= 2 &&
      Number.isFinite(coords[0]) &&
      Number.isFinite(coords[1])
        ? [coords[0], coords[1]]
        : null,
    thumbnailUrl: coverMedia,
  })
}

watch(
  () => authStore.isAuthenticated,
  async (authed) => {
    if (!authed || typeof window === 'undefined' || !window.sessionStorage) return
    const raw = window.sessionStorage.getItem(PENDING_TOUR_DRAFT_KEY)
    if (!raw) return
    window.sessionStorage.removeItem(PENDING_TOUR_DRAFT_KEY)
    try {
      const parsed = JSON.parse(raw) as {
        draft?: AiTourDraft
        sourceMsgId?: string | null
        savedAt?: number
      }
      if (
        !parsed?.draft?.days?.length ||
        (typeof parsed.savedAt === 'number' &&
          Date.now() - parsed.savedAt > 30 * 60_000)
      ) {
        return
      }
      openTourPanel()
      await nextTick()
      tourPanelRef.value?.openEditDraft(parsed.draft, parsed.sourceMsgId ?? null)
    } catch {
      // Ignore malformed stored draft
    }
  },
  { immediate: true },
)
</script>

<template>
  <div data-map-workspace @keydown.esc="isPickingPoint && cancelPointPicking()" @keydown.tab="focusPointPickBack" class="map-page relative w-screen h-screen overflow-hidden bg-(--bg-app) text-(--text-main)" :class="{ 'is-picking-point': isPickingPoint, 'service-detail-open': isDetailBottomPanelOpen, 'map-panel-open': connectionPanelOpen || preorderPanelOpen || deliveryOpen || isDetailBottomPanelOpen || isDrawerOpen || tourismUiState.hasSelection, 'ai-sidebar-open': isAiPanelOpen, 'tour-sidebar-open': isTourPanelOpen && !hasHigherPriorityLeftPanel }">
    <FeedbackHistory ref="feedbackHistory" />
    <!-- Bản đồ Goong Map toàn màn hình -->
    <GoongMap
      ref="mapRef"
      :config="mapConfig"
      :center="FIXED_USER_COORDS"
      :zoom="12"
      :map-type="currentMapType"
      :show-services="showServices || connectionMapFocus.active"
      :active-own-services="activeOwnServices"
      :approved-own-services="approvedOwnServices"
      :is-authenticated="authStore.isAuthenticated"
      :service-reveal-key="`${activeCategory}:${searchKeyword}:${aiMapStage.revealTick}`"
      :services="displayedMapServices"
      :hide-user-marker="rideSessionFocused"
      :user-position-note="deliveryPositionNote"
      :connection-navigation="connectionScene"
      :connection-exclusive="rideSessionFocused"
      :connection-markers="privateMarkers" :delivery-route-summary="deliveryRouteSummary" @delivery-point-drag="deliveryPanel?.movePoint($event)"
      @select-user="selectMapRequest"
      @toggle-own-service="handleQuickToggleOwnService"
      @open-profile="router.push('/profile')"
      :selected-service-id="selectedServiceId"
      :service-route="selectedServingRoute"
      :point-picking="isPickingPoint"
      :route-actions-enabled="!deliveryPicking&&!pickingConnectionPoint" @route-request="requestFromRoute" :navigating-service-id="navigationSession.isActive ? (navigationSession.service?.id || null) : null"
      :tour-stops="activeTourMapStops"
      :active-tour-stop-key="activeTourStopKey"
      :tour-origin="displayedUserCoords"
      :tour-vehicle="tourRouteVehicle"
      :hide-tour-overlay="navigationSession.isActive || connectionMapFocus.active"
      @select-tour-stop="handleSelectTourStop"
      @select-tour-leg="handleSelectTourLeg"
      @detail-tour-stop="handleDetailTourStop"
      @navigate-tour-stop="handleNavigateTourStop"
      @tour-route-summary="tourRouteSummary = $event"
      @load="handleMapLoad"
      @click="event=>{if(aiDraftPickCallback){void handleAiDraftMapPointPicked(event)}else if(deliveryPicking){deliveryPanel?.pickPoint(event)}else{pickConnectionPoint(event);tourismExplorer?.pick(event)}}"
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
            :active-tab="isTourPanelOpen ? 'tours' : 'map'"
            :discovery-mode="discoveryMode"
            :user-location="displayedUserCoords"
            :search-keyword="workspaceSearch"
            @navigate="handleTabNavigate"
            @search="searchWorkspace"
            @clear-search="searchWorkspace('')"
            @change-language="handleLanguageChange"
            @user-action="handleUserAction"
            @open-feedback="feedbackHistory?.open($event)"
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
        <Transition name="ai-director-bar">
          <div
            v-if="aiMapStage.active && !isPickingPoint"
            class="ai-director-banner-wrap"
            :class="{ 'with-ai-panel': isAiPanelOpen }"
          >
            <div class="ai-director-banner" role="status" aria-live="polite">
              <span class="ai-director-pulse" aria-hidden="true" />
              <span class="ai-director-text">Bản đồ được điều phối bởi Trợ lý LOCA</span>
              <span v-if="aiMapStage.label" class="ai-director-meta">{{ aiMapStage.label }}</span>
              <button
                type="button"
                class="ai-director-close"
                aria-label="Tắt chế độ xem do Trợ lý LOCA điều phối"
                title="Tắt chế độ điều phối bản đồ"
                @click="exitAiMapStage"
              >
                <X :size="14" aria-hidden="true" />
              </button>
            </div>
          </div>
        </Transition>
        <div
          v-if="!isPickingPoint && locationNotice"
          class="map-top-feedback"
        >
          <div
            role="alert"
            class="map-location-notice"
          >
            <span>{{ locationNotice }}</span>
            <button
              type="button"
              aria-label="Đóng thông báo vị trí"
              @click="locationNotice = ''"
            >
              <X :size="15" aria-hidden="true" />
            </button>
          </div>
        </div>
      </template>

      <!-- NÚT MỞ DRAWER DANH SÁCH CƠ SỞ & ĐỊA ĐIỂM -->
      <template #bottom-left>
        <div
          v-if="!isPickingPoint && !privateSession && !connectionPanelOpen && !preorderPanelOpen && !deliveryOpen && !isDetailBottomPanelOpen && !navigationSession.isActive && !tourismUiState.hasSelection && !isTourPanelOpen"
          class="flex items-center gap-2 pointer-events-none"
        >
          <button
            v-if="showServices && !tourismUiState.listOpen && (nearbyServices.length > 0 || Boolean(searchKeyword.trim()) || activeCategory !== 'all' || Boolean(nearbyError) || discoveryMode === 'both')"
            type="button"
            class="flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-(--bg-surface) border border-(--border-subtle) text-xs font-bold text-(--text-main) shadow-sm hover:bg-(--bg-surface) transition-all cursor-pointer pointer-events-auto group"
            title="Mở danh sách các cơ sở dịch vụ trong khu vực"
            @click="tourismExplorer?.closeList(); isDrawerOpen = !isDrawerOpen"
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
          <button
            v-if="discoveryMode !== 'services' && showTourism && !tourismUiState.listOpen && (discoveryMode === 'tourism' || !isDrawerOpen)"
            type="button"
            class="flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-(--bg-surface) border border-(--border-subtle) text-xs font-bold text-(--text-main) shadow-sm hover:bg-(--bg-surface) transition-all cursor-pointer pointer-events-auto group"
            title="Mở danh sách địa điểm du lịch"
            @click="isDrawerOpen = false; tourismExplorer?.openList()"
          >
            <span>{{ discoveryMode === 'tourism' ? 'Danh sách' : 'Địa điểm' }}</span>
            <span
              v-if="tourismUiState.count > 0"
              class="px-1.5 py-0.2 rounded-full text-[10.5px] bg-[#0F6E56] text-white font-black"
            >
              {{ tourismUiState.count }}
            </span>
          </button>
        </div>
      </template>

      <!-- BỘ ĐIỀU KHIỂN BÊN PHẢI MÀN HÌNH (Zoom, Định vị, Toggle Độ bao phủ, Toggle Loại bản đồ, Theme) -->
      <template #right>
        <div :inert="isPickingPoint" :aria-hidden="isPickingPoint || undefined" :class="{'point-pick-muted':isPickingPoint}">
        <MapRightControls
          :map-tiles-key="mapConfig?.mapTilesKey || ''"
          :current-zoom="currentZoom"
          :is-locating="isLocating"
          :is-at-user-location="isAtUserLocation"
          :selected-radius="currentRadius"
          :show-radius="true"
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
    <TourismExplorer ref="tourismExplorer" :map="workspaceMap" :map-api="mapRef" :active="showTourism" :suppress-markers="Boolean(activeTourOverlay) && !navigationSession.isActive" :show-filters="showTourism" :compact-filters="discoveryMode==='both'" :filter-host="tourismFilterHost" :search-keyword="tourismSearch" :user-location="activeSearchOrigin" :radar-radius-km="currentRadius" :staged-places="aiMapStage.active ? aiMapStage.tourismPlaces : []" @update:search-keyword="searchWorkspace" @change-radius="handleChangeRadius" @select="selectTourism" @close="clearDeepLinkQuery" @navigate-place="handleStartNavigateTourism" @add-to-tour="handleAddTourismToTour" @state-change="tourismUiState = $event; if ($event.listOpen) isDrawerOpen = false"/>
    <div
      v-if="activeTourOverlay && !isPickingPoint && !navigationSession.isActive"
      class="tour-map-banner"
      role="region"
      aria-label="Tuyến chuyến tham quan đang hiển thị"
    >
      <div class="tour-map-banner-main">
        <Route :size="15" aria-hidden="true" />
        <div class="tour-map-banner-text">
          <span class="tour-map-banner-kicker">
            {{
              activeTourOverlay.mode === 'saved'
                ? 'Chuyến tham quan'
                : activeTourOverlay.mode === 'editing'
                  ? 'Đang chỉnh sửa'
                  : 'Xem trước lộ trình'
            }}
          </span>
          <strong>{{ activeTourOverlay.title }}</strong>
          <span v-if="tourRouteSummary" class="tour-map-banner-metrics">
            <template v-if="tourRouteSummary.loading">
              Đang tính đường đi Goong...
            </template>
            <template v-else>
              <span v-if="tourRouteSummary.approachDistanceText" class="is-approach">
                Từ bạn: {{ tourRouteSummary.approachDistanceText }} · {{ tourRouteSummary.approachDurationText }}
              </span>
              <span v-if="tourRouteSummary.approachDistanceText && tourRouteSummary.tourDistanceText" aria-hidden="true"> · </span>
              <span v-if="tourRouteSummary.tourDistanceText">
                Tuyến: {{ tourRouteSummary.tourDistanceText }} · {{ tourRouteSummary.tourDurationText }}
              </span>
            </template>
          </span>
        </div>
      </div>
      <div class="tour-map-banner-vehicles" role="group" aria-label="Phương tiện di chuyển">
        <button
          type="button"
          :aria-pressed="tourRouteVehicle === 'bike'"
          @click="tourRouteVehicle = 'bike'"
        >
          Xe máy
        </button>
        <button
          type="button"
          :aria-pressed="tourRouteVehicle === 'car'"
          @click="tourRouteVehicle = 'car'"
        >
          Ô tô
        </button>
      </div>
      <div v-if="activeTourOverlay.days.length > 1" class="tour-map-banner-days">
        <button
          type="button"
          :aria-pressed="activeTourOverlay.selectedDay === 'all'"
          @click="selectOverlayDay('all')"
        >
          Tất cả
        </button>
        <button
          v-for="d in activeTourOverlay.days"
          :key="d.day"
          type="button"
          :aria-pressed="activeTourOverlay.selectedDay === d.day"
          @click="selectOverlayDay(d.day)"
        >
          <span
            class="inline-block w-2 h-2 rounded-full mr-1 align-middle"
            :style="{ backgroundColor: tourDayColor(d.day) }"
            aria-hidden="true"
          />N{{ d.day }}
        </button>
      </div>
      <div class="tour-map-banner-actions">
        <button
          v-if="activeTourOverlay.tourId"
          type="button"
          class="tour-banner-btn"
          @click="handleOpenSavedTour(activeTourOverlay.tourId)"
        >
          Chi tiết
        </button>
        <button
          type="button"
          class="tour-banner-close"
          aria-label="Đóng tuyến chuyến tham quan"
          title="Đóng tuyến trên bản đồ"
          @click="handleClearTourOverlay"
        >
          <X :size="15" />
        </button>
      </div>
    </div>
    <AiAssistantPanel
      :is-open="isAiPanelOpen && !isPickingPoint"
      :user-location="displayedUserCoords"
      :radar-radius-km="currentRadius"
      :discovery-mode="discoveryMode"
      :active-entity-id="aiActiveEntityId"
      :active-tour-stop-key="activeTourStopKey"
      :is-authenticated="authStore.isAuthenticated"
      :active-tour-msg-id="activeTourMsgId"
      :saved-tour-by-msg-id="savedTourByMsgId"
      :saving-tour-msg-id="savingTourMsgId"
      :own-service-ids="approvedOwnServices.map((s) => s.id)"
      @close="handleCloseAiPanel"
      @focus-entity="(r) => void handleFocusAiEntity(r, { openDetail: false, isAutoTarget: false })"
      @auto-target-entity="(r) => void handleFocusAiEntity(r, { openDetail: false, isAutoTarget: true })"
      @focus-all-entities="(refs) => void handleFocusAllAiEntities(refs)"
      @coordinate-map="(payload) => void handleAiCoordinateMap(payload)"
      @detail-entity="(r) => void handleFocusAiEntity(r, { openDetail: true, isAutoTarget: false })"
      @navigate-entity="(r) => void handleNavigateAiEntity(r)"
      @reset="handleResetAiPins"
      @preview-tour="handlePreviewAiTour"
      @select-tour-day="handleSelectAiTourDay"
      @select-tour-period="handleSelectAiTourPeriod"
      @focus-tour-stop="handleFocusAiTourStop"
      @confirm-save-tour="handleConfirmSaveAiTour"
      @edit-tour-draft="handleEditAiTourDraft"
      @clear-tour-preview="() => { handleClearTourOverlay(); exitAiMapStage() }"
      @open-saved-tour="handleOpenSavedTour"
      @open-tours-list="openTourPanel"
      @open-login="router.push('/login')"
      @open-requests-hub="() => { aiDraftLocationMarker = null; hubSection('current') }"
      @preview-request-location="(pt) => setAiDraftPreviewMarker(pt)"
      @pick-request-location="(cb) => { aiDraftPickCallback = cb }"
    />
    <TourPlansPanel
      ref="tourPanelRef"
      :class="{ 'is-yielding': hasHigherPriorityLeftPanel }"
      :is-open="isTourPanelOpen && !isPickingPoint"
      :user-location="displayedUserCoords"
      :active-stop-key="activeTourStopKey"
      @close="isTourPanelOpen = false"
      @open-ai="openAiPanel"
      @open-login="router.push('/login')"
      @require-login-save="(draft) => handleRequireLoginForTour(draft)"
      @sync-overlay="handleSyncTourOverlay"
      @focus-stop="handleFocusTourStopFromPanel"
      @preview-catalog-item="handlePreviewTourCatalogItem"
      @detail-stop="handleDetailTourStop"
      @navigate-stop="handleNavigateTourStop"
      @tour-saved="handleTourSavedFromPanel"
    />
    <div class="map-bottom-right-actions">
      <button
        v-if="!isAiPanelOpen && !isPickingPoint"
        type="button"
        class="ai-sidebar-toggle"
        title="Mở Trợ lý LOCA"
        aria-label="Mở Trợ lý LOCA"
        :aria-expanded="isAiPanelOpen"
        @click="openAiPanel"
      >
        <MessageSquare :size="18" aria-hidden="true" />
        <span>Trợ lý LOCA</span>
      </button>
      <button v-show="!navigationSession.isActive" class="request-hub-launch" type="button" :aria-expanded="requestHubOpen || connectionPanelOpen || preorderPanelOpen || deliveryOpen" :aria-label="activeHubCount?`Yêu cầu dịch vụ · ${activeHubCount} yêu cầu đang hoạt động`:'Yêu cầu dịch vụ'" @click="(requestHubOpen || connectionPanelOpen || preorderPanelOpen || deliveryOpen)?closeRequestHub():hubSection(activeHubCount && !hubCounts.current?'processing':'current')"><Bell :size="18"/>Yêu cầu dịch vụ<span v-if="activeHubCount" :key="activeHubCount" class="request-hub-count" aria-hidden="true">{{activeHubCount}}</span></button>
    </div>
    <aside v-show="requestHubOpen && !deliveryPicking" class="request-hub" aria-label="Yêu cầu dịch vụ">
      <header v-if="!deliveryChatOpen && !preorderPanelOpen && (!connectionPanelOpen || showsRequestList || privateSession)" class="request-hub-header">
        <div v-if="!showsRequestList" class="request-hub-screen-heading">
          <button type="button" aria-label="Quay lại danh sách yêu cầu" @click="backToHubList">
            <ArrowLeft :size="20" aria-hidden="true"/>
          </button>
          <h2>{{privateSession?.category?.name || privateSession?.service?.name || (requestHubSection==='new'?'Tạo yêu cầu dịch vụ':'Chi tiết yêu cầu')}}</h2>
        </div>
        <h2 v-else>Yêu cầu dịch vụ</h2>
        <button type="button" aria-label="Đóng yêu cầu dịch vụ" @click="closeRequestHub"><X :size="20"/></button>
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
          <button v-for="request in visibleHubRequests" :key="request.kind+request.id" type="button" class="hub-request-item" @click="openHubRequest(request)"><div class="hub-item-top"><span class="hub-request-status" :data-request-tone="requestStatusTone(request.status)">{{hubStatus(request)}}</span><span v-if="request.unreadChat" class="hub-request-status" data-request-tone="active">{{request.unreadChat}} tin mới</span><span class="hub-item-detail">Chi tiết <ArrowLeft :size="14" style="transform:rotate(180deg)"/></span></div><strong><component :is="request.kind==='food'?UtensilsCrossed:request.kind==='delivery'?Package:(/cứu hộ|sửa chữa/i.test(request.title||'')?Wrench:Car)" :size="17"/>{{request.title}}</strong><p v-if="request.kind!=='delivery'&&request.summary!==request.title">{{request.summary}}</p><small>{{new Date(request.createdAt).toLocaleString('vi-VN')}}</small><RequestCountdown v-if="request.kind==='food' && request.status==='PENDING' && request.expiresAt"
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
      <header v-if="!deliveryOpen && !deliveryChatOpen && !preorderPanelOpen && !connectionPanelOpen" class="request-hub-header">
        <div class="request-hub-screen-heading">
          <button type="button" aria-label="Quay lại danh sách yêu cầu" @click="backToHubList">
            <ArrowLeft :size="20" aria-hidden="true"/>
          </button>
          <div><small>{{directTarget?'Yêu cầu trực tiếp':'Từ tuyến đường đã chọn'}}</small><h2>{{directTarget?.name||(routeRequestKind==='ride'?'Yêu cầu di chuyển':'Yêu cầu vận chuyển')}}</h2></div>
        </div>
      </header>
      <div id="direct-service-body" class="request-hub-body"></div>
    </aside>
    <Teleport defer :to="(directTarget||routeRequestKind)?'#direct-service-body':'#request-hub-body'"><div v-show="!deliveryOpen && connectionPanelOpen && !privateSession" class="request-hub-panel-slot"><ServiceConnectionPanel embedded @back="backToHubList" @ended="hubSection('history')" @freight-request="startPublicFreight" @hub-focus="requestHubSection=$event==='PENDING_OFFERS'?'current':['ACCEPTED','PENDING_ACCEPTANCE'].includes($event)?'processing':'history'" @hub-requests="hubConnectionRequests=$event" ref="connectionPanel" :radar-km="currentRadius" @public-requests="publicRequestMarkers=$event" @booking-services="bookingServices=$event" @waiting-map="waitingMap=$event" :current-location="currentUserPoint" :service-locations="nearbyServices" @preview-routes="previewConnectionRoutes" @panel-state="connectionPanelOpen=$event" @pick-point="pickingConnectionPoint=$event" @focus-meeting="mapRef?.focusDetailLocation([$event.lng,$event.lat],false)" @draft-points="handleDraftPoints" @map-session="privateSession=$event" @map-focus="serviceConnectionFocus=$event" @route="connectionRoute" /></div>
    <div v-show="!deliveryOpen && preorderPanelOpen" class="request-hub-panel-slot"><MapPreorderPanel :now="requestClock" @back="backToHubList" @hub-list="hubSection('processing')" @hub-focus="requestHubSection=['PENDING','ACCEPTED','READY'].includes($event)?'processing':'history'" @hub-requests="hubFoodRequests=$event" ref="preorderPanel" @panel-state="preorderPanelOpen=$event" @map-focus="preorderConnectionFocus=$event" @request-delivery="startDeliveryFromPreorder" /></div><MapDeliveryPanel embedded :show-close="Boolean(directTarget || routeRequestKind)" @close="closeRequestHub" @public-requests="publicFreightMarkers=$event" @draft-unavailable="handleDeliveryUnavailable" @courier-gps="deliveryGps=$event" @chat-state="deliveryChatOpen=$event" @chat-close="router.replace({path:'/',query:{...route.query,channel:undefined}})" @ended="hubSection('history')" :service-locations="nearbyServices" ref="deliveryPanel" :direct-service="directTarget?.id" :current-location="currentUserPoint" @panel-state="deliveryState" @pick-point="deliveryPicking=$event" @points="deliveryMarkers=$event" @routes="previewConnectionRoutes" @route-summary="deliveryRouteSummary=$event" @hub-requests="hubDeliveryRequests=$event" @session-id="router.replace({path:'/',query:{...route.query,delivery:$event,...(directTarget?{direct:'1',serviceId:directTarget.id,serviceName:directTarget.name}:{serviceId:undefined})}})" @hub-focus="requestHubSection=$event==='PENDING_OFFERS'?'current':['COMPLETED','CANCELLED','REJECTED','EXPIRED','RESOLVED'].includes($event)?'history':'processing'" @map-focus="deliveryConnectionFocus=$event" @focus="mapRef?.flyTo([$event.lng,$event.lat],16)" /><PublicRequestSession v-if="privateSession" :session="privateSession" @focus="mapRef?.focusDetailLocation([$event.lng,$event.lat],false)" @confirm="connectionPanel?.confirmActive()" @cancel="connectionPanel?.cancelActive($event)" @progress="connectionPanel?.progressActive($event)" @send-message="connectionPanel?.sendMessageActive($event)" @refresh="connectionPanel?.refreshActive()" @share-location="connectionPanel?.shareActive()" @stop-sharing="connectionPanel?.stopSharingActive()" /></Teleport>
    <ActionModal :is-open="!!deliveryUnavailable" type="info" title="Dịch vụ đã tạm ngừng trực tuyến" :message="deliveryUnavailable" confirm-text="Đã hiểu" @confirm="deliveryUnavailable=''" @close="deliveryUnavailable=''"/>
    <ActionModal :is-open="newRequestWarning" type="confirm" title="Tạo thêm yêu cầu?" message="Bạn còn yêu cầu đang xử lý. Tạo yêu cầu mới sẽ không hủy hoặc thay thế kết nối hiện tại; hãy kiểm tra để tránh yêu cầu trùng." confirm-text="Tiếp tục tạo" cancel-text="Quay lại" @confirm="hubSection('new',true)" @cancel="newRequestWarning=false" @close="newRequestWarning=false"/>

    <!-- DRAWER KẾT QUẢ TÌM KIẾM & DANH SÁCH DỊCH VỤ (Chỉ hiện khi tìm kiếm hoặc dùng bộ lọc; không đè Bottom Panel) -->
    <ServicesResultsDrawer
      :is-open="showServices && !requestHubOpen && !connectionPanelOpen && !preorderPanelOpen && !privateSession && !isDetailBottomPanelOpen && !isTourPanelOpen && isDrawerOpen"
      :services="nearbyServices"
      :is-loading="isLoadingServices"
      :error-message="nearbyError"
      :selected-service-id="selectedServiceId"
      :active-category="activeCategory"
      :current-radius="currentRadius"
      :search-keyword="searchKeyword"
      :is-bottom-panel-open="isDetailBottomPanelOpen"
      @close="isDrawerOpen = false"
      @retry="fetchNearbyServices(false)"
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
      @select-route-stop="handleSelectServiceRouteStop"
      @add-to-tour="handleAddServiceToTour"
    />

    <!-- THANH HUD ĐIỀU HƯỚNG NỔI PHÍA DƯỚI BẢN ĐỒ (THAY THẾ BOTTOM DETAIL PANEL) -->
    <NavigationHudBar
      :session="navigationSession"
      @stop="handleStopNavigation"
      @retry="handleRetryNavigation"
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
      <p role="status">Chạm bản đồ để chọn {{aiDraftPickCallback?'vị trí yêu cầu':deliveryPicking?(deliveryPicking==='pickup'?'điểm lấy hàng':'điểm giao hàng'):(connectionPanel?.pointPickLabel?.toLowerCase() || (pickingConnectionPoint==='pickup'?'điểm đón':'điểm đến'))}}</p>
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

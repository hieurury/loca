<script setup lang="ts">
import ConnectionRequestActions from "./ConnectionRequestActions.vue";
import ConnectionFeedback from "./ConnectionFeedback.vue";
import DeliveryAddressField from './DeliveryAddressField.vue';
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { io, type Socket } from "socket.io-client";
import {
  Car, Motorbike, Wrench,
  MapPin,
  Navigation,
  Bell,
  X, ArrowLeft,
  Clock,
  UserRound, RotateCcw, ArrowRight, ChevronRight, Pencil, CheckCircle2,
} from "lucide-vue-next";
import { getCategoryConfig } from '../../constants/categories';
import { useAuthStore } from "@/store/auth";
import { api, API_BASE_URL } from "@/services/api";
import { mapService, type DirectionsResult } from "@/services/map.service";
import { serviceApiService, type NearbyServiceItem } from "@/services/service.service";
import { reverseMapAddress } from '../../utils/live-address';
import { distanceM } from "@/utils/map-markers";
import { simulatedBookingLocation } from "@/utils/booking-location";
import { toastError } from "@/utils/toast";
import { toFallbackMapService, type ConnectionMapFocus } from "../../utils/connection-map-focus";
const props = defineProps<{ embedded?: boolean; currentLocation?: {lat: number; lng: number} | null; radarKm?: number | null; serviceLocations?: NearbyServiceItem[] }>();
const details = ref<NearbyServiceItem | null>(null);
const driverRoute = ref<DirectionsResult | null>(null);
const customerRoute = ref<DirectionsResult | null>(null);
const origin = ref<any>(null);
const pickupLabel = ref("");
const pickupAddress=ref(''),destinationAddress=ref('');
const previewRoutes = ref<any[]>([]);
let detailGeneration = 0;
let locationGeneration = 0;
const emit = defineEmits<{
  (e: "pick-point", value: "pickup" | "destination" | null): void;
  (e: "map-session", value: any): void;
  (e: "hub-focus",status:string): void;
  (e: "ended"): void;
  (e: "back"): void;
  (e: "route", value: any): void;
  (e: "preview-routes", value: any[]): void;
  (e: "draft-points", value: any[]): void;
  (e: "focus-meeting", value: any): void;
  (e: "panel-state", value: boolean): void;
  (e: "waiting-map", value: any): void;
  (e: "booking-services", value: any[]): void;
  (e: "public-requests", value: any[]): void;
  (e: "freight-request"): void;
  (e: "hub-requests", value: any[]): void;
  (e: "map-focus", value: ConnectionMapFocus | null): void;
}>();
const auth = useAuthStore(),
  opened = ref(false),
  view = ref<"activity" | "booking" | "catalog" | "request">("activity");
const snapshot = ref<any>(null),
  busy = ref(false),
  error = ref(""),
  notice = ref(""),
  online = ref(false);
const mode = ref("direct"),
  serviceId = ref(""),
  serviceTypeId = ref(""),
  duration = ref(300);
const editingRequestId=ref(''),showRequestDetails=ref(false);
function editPublicRequest(r:any){
 editingRequestId.value=r.id;publicCategoryId.value=r.categoryId || '';serviceTypeId.value=r.serviceTypeId || '';mode.value='public';requirement.value=r.requirement || '';duration.value=Math.round((r.expiresAt-r.createdAt)/1000);pickup.value={...r.pickup};destination.value=r.destination?{...r.destination}:null;pickupAddress.value='';destinationAddress.value='';pickupLabel.value='Vị trí yêu cầu';view.value='request';error.value='';notice.value='';
}
function cancelPending(r:any){return act({type:'cancel',requestId:r.id,expectedStatus:r.status});}
const requestCategoryId=ref(''),publicCategoryId=ref(''),requirement=ref('');
const requestTypes=computed(()=>snapshot.value?.serviceTypes || []);
const legacyRequestCategories=computed(()=>Array.from(new Map(requestTypes.value.filter((t:any)=>t.categoryId).map((t:any)=>[t.categoryId,{id:t.categoryId,name:t.categoryName,slug:t.categorySlug}])).values()) as {id:string;name:string;slug:string}[]);
const requestCategories=computed(()=>props.embedded?(snapshot.value?.requestCategories || []):legacyRequestCategories.value);
async function choosePublicCategory(category:any){if(category.slug==='van-tai'){emit('freight-request');return}publicCategoryId.value=category.id;serviceTypeId.value='';mode.value='public';view.value='request';requirement.value='';duration.value=allowedDurations.value[0] || 300;pickup.value=null;destination.value=null;pickupAddress.value='';destinationAddress.value='';await locate();}
const categoryTypes=computed(()=>requestTypes.value.filter((t:any)=>t.categoryId===requestCategoryId.value));
const selectedRequestType=computed(()=>publicCategoryId.value ? (snapshot.value?.requestCategories || []).find((c:any)=>c.id===publicCategoryId.value) : requestTypes.value.find((t:any)=>t.id===serviceTypeId.value));
const isAssistanceRequest=computed(()=>mode.value==='direct' ? (requestedService.value?.categorySlug ?? selectedService.value?.categorySlug ?? details.value?.categorySlug)==='sua-chua-cuu-ho' : (selectedRequestType.value?.categorySlug ?? selectedRequestType.value?.slug)==='sua-chua-cuu-ho');
const meetingLabel=computed(()=>isAssistanceRequest.value?'Điểm đến hỗ trợ':mode.value==='public'&&!isRideRequest.value?'Vị trí yêu cầu':'Điểm đón');
const providerLabel=computed(()=>isAssistanceRequest.value?'Người hỗ trợ':isRideRequest.value?'Tài xế':'Nhà cung cấp');
const isRideRequest=computed(()=>['di-chuyen','di-chuyen-van-tai'].includes(selectedRequestType.value?.categorySlug||selectedRequestType.value?.slug));
const allowedDurations=computed(()=>[300,600,900].filter(n=>n>=(snapshot.value?.policy?.publicMinSeconds || 60)&&n<=(snapshot.value?.policy?.publicMaxSeconds || 900)));
async function chooseRequestType(type:any){
 serviceTypeId.value=type.id;mode.value='public';view.value='request';requirement.value='';duration.value=allowedDurations.value[0] || 300;pickup.value=null;destination.value=null;pickupAddress.value='';destinationAddress.value='';await locate();
}
async function startFromRoute(a:{lat:number;lng:number},b:{lat:number;lng:number}){
 const generation=++locationGeneration
 pickupAddress.value='';destinationAddress.value='';picking.value=null;emit('pick-point',null)
 opened.value=true;editingRequestId.value='';requestedService.value=null;serviceId.value='';error.value='';notice.value='';mode.value='public';view.value='request';requirement.value='';duration.value=allowedDurations.value[0]||300;pickup.value=null;destination.value=null;
 if(!snapshot.value)await refresh();if(!opened.value||generation!==locationGeneration)return;const category=requestCategories.value.find((c:any)=>c.slug==='di-chuyen'||c.slug==='di-chuyen-van-tai');
 if(!category){view.value='catalog';error.value='Chưa có danh mục di chuyển nhận yêu cầu.';return}
 publicCategoryId.value=category.id;serviceTypeId.value='';pickup.value={...(props.currentLocation||a)};pickupLabel.value=props.currentLocation?'Vị trí hiện tại của bạn':'Điểm đầu tuyến đã chọn';destination.value={...b};
}
function openRequests(){
 if(active.value || ownPending.value){opened.value=!opened.value;view.value='activity';return;}
 opened.value=!opened.value;view.value='catalog';requestCategoryId.value='';notice.value='';error.value='';refresh();
}
function focusRequest(id:string){void openHubRequest(id);}
const pickup = ref<any>(null),
  destination = ref<any>(null),
  picking = ref<"pickup" | "destination" | null>(null),
  reviewRoute = ref<DirectionsResult | null>(null),
  estimating = ref(false),
  routeError = ref("");
const showHistory = ref(false),
  lastOperated = ref(""),
  requestedService = ref<Partial<NearbyServiceItem> | null>(null);
const now = ref(Date.now()),
  gpsId = ref(""),
  selectedId = ref("");
let socket: Socket | undefined,
  poll: ReturnType<typeof setInterval> | undefined,
  tick: ReturnType<typeof setInterval> | undefined,
  gpsWatch: number | undefined,
  generation = 0,
  sendingGps = false;
let closed = false;
let refreshSequence=0;
let appliedRefreshSequence=0;
let mutationEpoch=0;
let inFlightRefresh:{generation:number;radarKm:number;epoch:number;sequence:number;promise:Promise<void>}|null=null;
const uncertainKeys = new Map<string, string>();
let estimateGeneration = 0;
let previewTargetKey = '';
let lastPreviewAt = 0;
let lastPreviewOrigin: any = null, lastPreviewDriver: any = null;
let liveEstimateTimer: ReturnType<typeof setTimeout> | undefined;
const mine = computed(
    () => snapshot.value?.services.filter((s: any) => s.mine) ?? [],
  ),
  choices = computed(
    () => snapshot.value?.services.filter((s: any) => !s.mine) ?? [],
  );
const selectedService = computed(() =>
    choices.value.find((s: any) => s.id === serviceId.value),
  ),
  me = computed(() => auth.user?.id);
const requests = computed(() =>
  [...(snapshot.value?.requests ?? [])].reverse(),
);
const activeRequests = computed(() =>
  requests.value.filter((r: any) =>
    ["PENDING_ACCEPTANCE", "PENDING_OFFERS", "ACCEPTED"].includes(r.status),
  ),
);
const active = computed(
  () =>
    requests.value.find(
      (r: any) => r.id === selectedId.value && r.status === "ACCEPTED",
    ),
);
const ownPending = computed(() =>
  requests.value.find(
    (r: any) =>
      r.customerId === me.value &&
      ["PENDING_ACCEPTANCE", "PENDING_OFFERS"].includes(r.status),
  ),
);
const locked = computed(() => !!active.value || !!ownPending.value);
const focusedRequest = computed(
  () =>
    selectedId.value ? requests.value.find((r: any) => r.id === selectedId.value) : ownPending.value,
);
const ownPublicRequest = computed(() => {
  const request = focusedRequest.value;
  return !showHistory.value && request?.customerId === me.value && request.status === 'PENDING_OFFERS' ? request : null;
});
// Compact customer state only; provider actions and public offers retain their own flow.
const waitingCard = computed(() => {
  const r = focusedRequest.value;
  return view.value === "activity" && !showHistory.value && r?.customerId === me.value &&
    r.serviceId && ["PENDING_ACCEPTANCE", "EXPIRED", "REJECTED"].includes(r.status) ? r : null;
});
const waitingService = ref<NearbyServiceItem | null>(null);
const retrying = ref(false);
const waitingRequest = computed(() => opened.value && waitingCard.value?.status === 'PENDING_ACCEPTANCE' ? waitingCard.value : null);
watch(() => waitingRequest.value?.id, async (id, previousId) => {
  const r = waitingRequest.value;
  waitingService.value = null;
  if (previousId) {
    previewRoutes.value = [];
    emit("preview-routes", []);
  }
  if (!id || !r?.serviceId) return;
  const live = props.serviceLocations?.find((s) => s.id === r.serviceId);
  if (live) waitingService.value = live;
  else if (details.value?.id === r.serviceId) waitingService.value = details.value;
  try {
    const service = await serviceApiService.getServiceById(r.serviceId);
    if (!closed && waitingRequest.value?.id === id && service.id === r.serviceId) {
      const currentLive = props.serviceLocations?.find((s) => s.id === r.serviceId);
      waitingService.value =
        currentLive && Number.isFinite(currentLive.latitude) && Number.isFinite(currentLive.longitude)
          ? { ...service, latitude: currentLive.latitude, longitude: currentLive.longitude }
          : service;
    }
  } catch { /* Missing public coordinates must not be replaced by an invented driver position. */ }
});
watch(() => [waitingRequest.value?.id, waitingService.value, props.currentLocation], () => {
  const r = waitingRequest.value;
  emit("waiting-map", r ? {
    request: r, requestKind:r.requestKind, service: waitingService.value,
    customer: props.currentLocation || origin.value,
  } : null);
});
watch(
  () => [
    waitingRequest.value?.id,
    waitingRequest.value?.pickup?.lat,
    waitingRequest.value?.pickup?.lng,
    waitingRequest.value?.destination?.lat,
    waitingRequest.value?.destination?.lng,
    waitingService.value,
    props.currentLocation,
    origin.value,
  ],
  async () => {
    const r = waitingRequest.value;
    if (!r) return;
    const service = waitingService.value;
    const g = generation;
    const vehicle =
      service && /bike|xe-om|ôm/i.test((service.serviceTypeSlug || "") + " " + service.name)
        ? "bike"
        : "car";
    const needDriver =
      Boolean(r.serviceId) &&
      Boolean(service) &&
      Number.isFinite(service!.latitude) &&
      Number.isFinite(service!.longitude) &&
      !previewRoutes.value.some((route) => route.role === "driver" && route.coordinates?.length > 1);
    const cust = props.currentLocation || origin.value;
    const needCustomer =
      r.requestKind !== "ASSISTANCE" &&
      Boolean(cust) &&
      Number.isFinite(cust!.lat) &&
      Number.isFinite(cust!.lng) &&
      Math.abs(cust!.lat - r.pickup.lat) + Math.abs(cust!.lng - r.pickup.lng) >= 0.0001 &&
      !previewRoutes.value.some((route) => route.role === "customer" && route.coordinates?.length > 1);
    const dest = r.destination;
    const needTrip =
      Boolean(dest) &&
      Number.isFinite(dest!.lat) &&
      Number.isFinite(dest!.lng) &&
      Math.abs(dest!.lat - r.pickup.lat) + Math.abs(dest!.lng - r.pickup.lng) >= 0.0001 &&
      !previewRoutes.value.some((route) => route.role === "trip" && route.coordinates?.length > 1);

    if (!needDriver && !needCustomer && !needTrip) return;

    const tasks: Array<Promise<any>> = [];
    if (needDriver) {
      tasks.push((async () => {
        try {
          const route = await mapService.getDirections([service!.longitude, service!.latitude], [r.pickup.lng, r.pickup.lat], vehicle);
          return route && route.coordinates?.length > 1
            ? {
                ...route,
                role: "driver",
                label: r.requestKind === "ASSISTANCE" ? "Người hỗ trợ đến chỗ khách" : "Tài xế đến điểm đón",
              }
            : null;
        } catch {
          return null;
        }
      })());
    }
    if (needCustomer) {
      tasks.push((async () => {
        try {
          const route = await mapService.getDirections([cust!.lng, cust!.lat], [r.pickup.lng, r.pickup.lat], "bike");
          return route && route.coordinates?.length > 1
            ? { ...route, role: "customer", label: "Bạn đến điểm đón" }
            : null;
        } catch {
          return null;
        }
      })());
    }
    if (needTrip) {
      tasks.push((async () => {
        try {
          const route = await mapService.getDirections([r.pickup.lng, r.pickup.lat], [dest!.lng, dest!.lat], vehicle);
          return route && route.coordinates?.length > 1
            ? { ...route, role: "trip", label: "Chuyến đi dự kiến" }
            : null;
        } catch {
          return null;
        }
      })());
    }

    const added = (await Promise.all(tasks)).filter(Boolean);
    if (closed || g !== generation || waitingRequest.value?.id !== r.id || !added.length) return;
    const next = [...previewRoutes.value];
    for (const leg of added) {
      const idx = next.findIndex((item) => item.role === leg.role);
      if (idx >= 0) next[idx] = leg;
      else next.push(leg);
    }
    previewRoutes.value = next;
    emit("preview-routes", previewRoutes.value);
  },
);
async function retryRequest(r: any) {
  if (busy.value || retrying.value) return;
  retrying.value = true;
  try {
  await refresh();
  if (!snapshot.value?.services.some((s: any) => s.id === r.serviceId && s.available)) {
    error.value = "Dịch vụ hiện chưa nhận yêu cầu mới. Hãy thử lại sau hoặc chọn phương tiện khác.";
    return;
  }
  const created = await act({type: "create", serviceId: r.serviceId, serviceTypeId: r.serviceTypeId,
    pickup: r.pickup, ...(r.destination ? {destination: r.destination} : {}),
    ...(r.requirement ? {requirement: r.requirement} : {})});
  if (created) { selectedId.value = created.id; hubFocusedId.value = created.id; lastOperated.value = created.id; showHistory.value = false; notice.value = ""; }
  } finally { retrying.value = false; }
}
const incoming = computed(() =>
  requests.value.filter(
    (r: any) =>
      r.customerId !== me.value &&
      r.status === "PENDING_ACCEPTANCE" &&
      snapshot.value?.services.some((s:any)=>s.mine && s.id===r.serviceId) &&
      seconds(r.expiresAt) > 0,
  ),
);
const hubFocusedId=ref('');
const pendingHubRequest=ref('');
watch(snapshot,()=>{if(pendingHubRequest.value && requests.value.some((r:any)=>r.id===pendingHubRequest.value))void openHubRequest(pendingHubRequest.value)});
const visibleRequests = computed(() => requests.value.filter((r:any) =>
 (props.embedded && hubFocusedId.value ? r.id===hubFocusedId.value : showHistory.value ? !["PENDING_ACCEPTANCE", "PENDING_OFFERS", "ACCEPTED"].includes(r.status) : ["PENDING_ACCEPTANCE", "PENDING_OFFERS", "ACCEPTED"].includes(r.status))));
watch([requests,requestTypes,()=>snapshot.value?.offers],()=>{
  const ownServiceIds = new Set((snapshot.value?.services || []).filter((s:any)=>s.mine).map((s:any)=>s.id));
  const allOffers = snapshot.value?.offers || [];
  emit('hub-requests',requests.value.map((r:any)=>{
    const hasOwnOffer = !r.serviceId && allOffers.some((o:any)=>o.requestId===r.id && ownServiceIds.has(o.serviceId));
    return {
      id:r.id,kind:'connection',customerId:r.customerId,
      providerOwned:Boolean((r.serviceId && ownServiceIds.has(r.serviceId)) || hasOwnOffer),
      status:r.status,publicRequest:!r.serviceId,
      title:(snapshot.value?.requestCategories || []).find((c:any)=>c.id===r.categoryId)?.name || requestTypes.value.find((t:any)=>t.id===r.serviceTypeId)?.name || 'Yêu cầu dịch vụ',
      summary:r.requirement || (r.destination?'Có điểm đón và điểm đến':'Yêu cầu tại điểm đón'),
      createdAt:r.createdAt,
    };
  }));
},{immediate:true});
async function openHubRequest(id:string){pendingHubRequest.value=id;if(!snapshot.value){await refresh();return;}const r=requests.value.find((r:any)=>r.id===id);if(!r)return;pendingHubRequest.value='';hubFocusedId.value=id;selectedId.value=id;showHistory.value=!["PENDING_ACCEPTANCE","PENDING_OFFERS","ACCEPTED"].includes(r.status);view.value='activity';opened.value=true}

const detailRequest=computed(()=>view.value==='activity' && hubFocusedId.value ? requests.value.find((r:any)=>r.id===hubFocusedId.value) : null);
const panelTitle=computed(()=>view.value==='booking' ? (details.value?.name || requestedService.value?.name || selectedService.value?.name || 'Đặt phương tiện') : view.value==='request' ? (selectedRequestType.value?.name || 'Tạo yêu cầu dịch vụ') : detailRequest.value ? requestTypeName(detailRequest.value) : 'Yêu cầu dịch vụ');
const panelContext=computed(()=>view.value==='booking' ? (isAssistanceRequest.value?'Yêu cầu hỗ trợ trực tiếp':'Đặt xe trực tiếp') : view.value==='request' ? (editingRequestId.value?'Chỉnh sửa yêu cầu':'Tạo yêu cầu công khai') : detailRequest.value ? (detailRequest.value.serviceId ? `Yêu cầu trực tiếp · ${serviceName(detailRequest.value.serviceId)}` : 'Yêu cầu công khai') : 'Chọn danh mục hoặc xem yêu cầu');

const unavailableReason = computed(() => {
  if (!snapshot.value) return "Đang kiểm tra khả năng nhận yêu cầu…";
  if(mode.value==='public')return !selectedRequestType.value?'Chọn loại dịch vụ.':!pickup.value?'Chọn vị trí yêu cầu trên bản đồ.':!requirement.value.trim()?'Nhập nội dung yêu cầu.':!allowedDurations.value.includes(Number(duration.value))?'Chọn thời hạn hợp lệ.':'';
  const service = snapshot.value.services.find((s:any) => s.id === serviceId.value);
  if (service?.mine) return "Bạn không thể đặt dịch vụ của chính mình.";
  if (!service) return isAssistanceRequest.value?"Dịch vụ chưa bật tiếp nhận yêu cầu nên hiện chưa thể gửi yêu cầu.":"Dịch vụ chưa được bật tính năng đặt phương tiện nên hiện chưa thể gửi yêu cầu.";
  if (!service.available) return "Dịch vụ hiện chưa sẵn sàng nhận khách hoặc đã hết chỗ. Vui lòng thử lại sau.";
  if (!pickup.value) return `Chọn ${meetingLabel.value.toLowerCase()} trên bản đồ.`;
  if(isAssistanceRequest.value&&!requirement.value.trim())return 'Nhập sự cố hoặc nội dung cần hỗ trợ.';
  return "";
});
const positions = computed(() =>
  active.value ? (snapshot.value?.positions?.[active.value.id] ?? {}) : {},
);
const pending = (r: any) =>
  ["PENDING_ACCEPTANCE", "PENDING_OFFERS"].includes(r.status);
const provider = (r: any) => mine.value.some((s: any) => s.id === r.serviceId);
const offers = (r: any) =>
  (snapshot.value?.offers.filter((o: any) => o.requestId === r.id) ?? []).filter(
    (o: any) => ['PENDING', 'SELECTED', 'ACCEPTED'].includes(o.status),
  );
const booking = (r: any) =>
  snapshot.value?.bookings.find((b: any) => b.requestId === r.id);
const cancellationOf = (r: any) =>
  snapshot.value?.cancellations?.find((c: any) => c.requestId === r.id);
function cancellationStageLabel(r: any) {
  const c = cancellationOf(r);
  const after = c?.afterMatching ?? r?.cancelledAfterMatching ?? !!booking(r);
  return after ? 'Hủy sau khi đã kết nối' : 'Hủy trước khi kết nối';
}
function cancellationActorLabel(r: any) {
  const c = cancellationOf(r);
  const actorId = c?.actorId ?? r?.cancelledBy;
  const after = c?.afterMatching ?? r?.cancelledAfterMatching ?? !!booking(r);
  if (!actorId && !after) return r?.customerId === me.value ? 'Bạn (Khách hàng)' : 'Khách hàng';
  if (actorId === r?.customerId) return r?.customerId === me.value ? 'Bạn (Khách hàng)' : 'Khách hàng';
  if (actorId) {
    const label = r?.serviceId ? serviceName(r.serviceId) : 'Nhà cung cấp dịch vụ';
    return actorId === me.value ? `Bạn (${label})` : label;
  }
  return 'Hệ thống / Bên tham gia';
}
function cancellationReasonLabel(r: any) {
  const c = cancellationOf(r);
  const after = c?.afterMatching ?? r?.cancelledAfterMatching ?? !!booking(r);
  return (
    r?.cancellationReason?.trim() ||
    c?.reason?.trim() ||
    (after ? 'Đã hủy sau khi kết nối được thiết lập.' : 'Khách hàng chủ động hủy yêu cầu (không còn nhu cầu).')
  );
}
function terminationTimeLabel(at?: number | null) {
  return at ? new Date(at).toLocaleString('vi-VN') : '';
}
function serviceNotice(id:string){const s=snapshot.value?.services.find((s:any)=>s.id===id);return s?.categorySlug==='an-uong' && s.operatingStatus==='BUSY'?'Quán đông đúc, bạn có thể phải chờ.':''}
const serviceName = (id: string) =>
  snapshot.value?.services.find((s: any) => s.id === id)?.name ??
  "Dịch vụ";
const labels: Record<string, string> = {
  PENDING_ACCEPTANCE: "Đang chờ dịch vụ phản hồi",
  PENDING_OFFERS: "Đang tìm dịch vụ",
  ACCEPTED: "Đã kết nối",
  COMPLETED: "Đã hoàn tất",
  REJECTED: "Dịch vụ đã từ chối",
  CANCELLED: "Đã hủy",
  EXPIRED: "Đã hết thời gian tìm kiếm",
  PENDING: "Đang chờ bạn chọn",
  WITHDRAWN: "Đã rút đề nghị",
  INVALIDATED: "Đề nghị không còn hiệu lực",
};
const seconds = (at: number) => Math.max(0, Math.ceil((at - now.value) / 1000));
const timeLeft = (at: number) => {
  const remaining = seconds(at);
  return remaining > 60 ? `Còn ${Math.ceil(remaining / 60)} phút` : `Còn ${remaining} giây`;
};
const eligibleServices = (r: any) => mine.value.filter((s: any) => r.eligibleServiceIds?.includes(s.id));
const canOfferServices = (r: any) => eligibleServices(r).filter((s: any) => !offers(r).some((o: any) => o.serviceId === s.id && o.status === 'PENDING'));
const requestTypeName = (r: any) => (snapshot.value?.requestCategories || []).find((c:any)=>c.id===r.categoryId)?.name || requestTypes.value.find((t: any) => t.id === r.serviceTypeId)?.name || (r.requestKind==='ASSISTANCE'?'Yêu cầu hỗ trợ':'Đặt phương tiện');
const serviceIcon = (id:string) => {
 const service=snapshot.value?.services.find((s:any)=>s.id===id);
 if (service?.categorySlug==='an-uong') return getCategoryConfig('an-uong').iconComponent;
 const name=requestTypes.value.find((t:any)=>t.id===service?.serviceTypeId)?.name || service?.name || '';
 return service?.categorySlug==='sua-chua-cuu-ho' ? Wrench : /bike|xe ôm/i.test(name) ? Motorbike : Car;
};
const readyToReview = computed(
  () =>
    !!pickup.value &&
    (mode.value === "public"
      ? !!selectedRequestType.value && !!requirement.value.trim() && allowedDurations.value.includes(Number(duration.value))
      : !!selectedService.value?.available && (!isAssistanceRequest.value || !!requirement.value.trim())),
);
const requirementError = computed(() =>
  (mode.value === "public" || isAssistanceRequest.value) && !requirement.value.trim()
    ? "Vui lòng nhập nội dung yêu cầu."
    : "",
);
watch(error, (msg) => {
  if (msg) toastError(msg);
});
function stopGps() {
  if (gpsWatch !== undefined) navigator.geolocation.clearWatch(gpsWatch);
  gpsWatch = undefined;
  gpsId.value = "";
}
async function refresh(force = false) {
  if (!auth.isAuthenticated) return;
  const radarKm = props.radarKm ?? 5;
  if (
    !force &&
    inFlightRefresh &&
    inFlightRefresh.generation === generation &&
    inFlightRefresh.radarKm === radarKm &&
    inFlightRefresh.epoch === mutationEpoch
  ) {
    return inFlightRefresh.promise;
  }
  const g = generation,
    epoch = mutationEpoch,
    sequence = ++refreshSequence;
  const requestPromise = (async () => {
    try {
      const next = await api.get<any>("/connections", {params:{radarKm}});
      if (
        closed ||
        g !== generation ||
        !auth.isAuthenticated ||
        (props.radarKm ?? 5) !== radarKm ||
        sequence < appliedRefreshSequence ||
        epoch < mutationEpoch ||
        next.serverTime < (snapshot.value?.serverTime ?? 0)
      )
        return;
      appliedRefreshSequence = sequence;
      const previousFocus = opened.value && view.value==='activity' ? selectedId.value : undefined;
      const previousStatus=requests.value.find((r:any)=>r.id===previousFocus)?.status;
      snapshot.value = next;
      if(error.value==='Không đồng bộ được yêu cầu. Kiểm tra kết nối và thử làm mới.' || error.value==='Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để tiếp tục.')error.value='';
      emit("booking-services", next.services);
      now.value = next.serverTime;
      if (!serviceTypeId.value)
        serviceTypeId.value = next.serviceTypes[0]?.id ?? "";
      if (
        gpsId.value &&
        !next.requests.some(
          (r: any) => r.id === gpsId.value && r.status === "ACCEPTED",
        )
      )
        stopGps();
      // Refresh data without reopening a dismissed session or stealing the selected tab.
      if (opened.value && view.value === 'activity' && previousFocus) {
        const current = next.requests.find((r:any) => r.id === previousFocus);
        if (!current || (current.status!==previousStatus && ['CANCELLED','COMPLETED'].includes(current.status))) {
          selectedId.value = '';
          hubFocusedId.value = '';
          opened.value = false;
          if (current?.serviceId && !current.categoryId) emit("ended");
        }
      }
    } catch (e: any) {
      if (closed || g !== generation || sequence < appliedRefreshSequence || sequence !== refreshSequence) return;
      error.value =
        e.statusCode === 401
          ? "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để tiếp tục."
          : "Không đồng bộ được yêu cầu. Kiểm tra kết nối và thử làm mới.";
    } finally {
      if (inFlightRefresh?.sequence === sequence) {
        inFlightRefresh = null;
      }
    }
  })();
  inFlightRefresh = { generation: g, radarKm, epoch, sequence, promise: requestPromise };
  return requestPromise;
}
async function act(command: any) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) { error.value="Bạn đang ngoại tuyến. Kết nối lại trước khi thay đổi yêu cầu."; return null; }
  if (busy.value) return null;
  busy.value = true;
  error.value = "";
  notice.value = "";
  const payload = JSON.stringify(command),
    key = uncertainKeys.get(payload) ?? crypto.randomUUID();
  try {
    const result = await api.post<any>(
      "/connections/commands",
      { command },
      { headers: { "Idempotency-Key": key } },
    );
    uncertainKeys.delete(payload);
    if (command.requestId) lastOperated.value = command.requestId;
    if (command.type === 'accept' && command.requestId) { selectedId.value = command.requestId; hubFocusedId.value = command.requestId; }
    mutationEpoch++;
    await refresh(true);
    notice.value = "";
    return result;
  } catch (e: any) {
    if (!e.statusCode || e.statusCode >= 500) uncertainKeys.set(payload, key);
    else uncertainKeys.delete(payload);
    error.value = e.message ?? "Không thể xử lý. Hãy thử lại.";
    mutationEpoch++;
    await refresh(true);
    return null;
  } finally {
    busy.value = false;
  }
}
function choosePoint(which: "pickup" | "destination") {
  locationGeneration++;
  picking.value = which;
  emit("pick-point", which);
  if(view.value!=="request")view.value = "booking";
}
function cancelPointPick() { picking.value = null; emit("pick-point", null); }
function pickPoint(p: { lat: number; lng: number }) {
  if (!picking.value) return;
  locationGeneration++;
  if(picking.value==='pickup')pickupAddress.value='';else destinationAddress.value='';
  if (picking.value === "pickup") { pickup.value = p; pickupLabel.value = mode.value==='public'?"Vị trí yêu cầu bạn chọn":`Điểm ${isAssistanceRequest.value?"đến hỗ trợ":"đón"} bạn chọn`; }
  else destination.value = p;
  picking.value = null;
  emit("pick-point", null);
  reviewRoute.value = null;
  emit("route", null);
}
function setRequestPoint(field:'pickup'|'destination',point:{lat:number;lng:number}|null){
 locationGeneration++
 const value=point?{lat:point.lat,lng:point.lng}:null
 if(field==='pickup'){pickup.value=value;pickupAddress.value='';pickupLabel.value=''}else{destination.value=value;destinationAddress.value=''}
 reviewRoute.value=null;emit('route',null)
}
async function useRequestLocation(field:'pickup'|'destination'){
 if(field==='pickup'){pickupAddress.value='';await locate(true);return}
 error.value='';const generation=++locationGeneration,previous=destination.value
 try{
  const fallback=simulatedBookingLocation&&auth.user?.services?.length===0?simulatedBookingLocation:null
  const point=props.currentLocation||fallback||await new Promise<{lat:number;lng:number}>((resolve,reject)=>{
   if(!navigator.geolocation){reject(Error('Không lấy được vị trí. Hãy chọn trên bản đồ.'));return}
   navigator.geolocation.getCurrentPosition(position=>resolve({lat:position.coords.latitude,lng:position.coords.longitude}),()=>reject(Error('Không lấy được vị trí. Hãy chọn trên bản đồ.')),{timeout:15000,maximumAge:5000,enableHighAccuracy:true})
  })
  if(!closed&&opened.value&&view.value==='request'&&generation===locationGeneration&&destination.value===previous)setRequestPoint(field,point)
 }catch(e){if(generation===locationGeneration&&opened.value)error.value=(e as Error).message}
}
async function locate(restorePickup = false) {
  error.value = "";
  if (props.currentLocation) {
    origin.value = { ...props.currentLocation };
    pickup.value = { ...props.currentLocation };
    pickupLabel.value = "Vị trí hiện tại của bạn";
    return;
  }
  if (simulatedBookingLocation && auth.user?.services?.length === 0) {
    origin.value = { ...simulatedBookingLocation };
    pickup.value = { ...simulatedBookingLocation };
    pickupLabel.value = simulatedBookingLocation.label;
    return;
  }
  if (simulatedBookingLocation) { error.value = "Chưa xác định được vị trí của bạn. Bạn có thể chọn vị trí yêu cầu trên bản đồ."; return; }
  if (!navigator.geolocation) { error.value = "Không lấy được GPS. Chọn vị trí yêu cầu trên bản đồ."; return; }
  const g = ++locationGeneration;
  const previousPickup = pickup.value;
  navigator.geolocation.getCurrentPosition(p => {
    if (closed || g !== locationGeneration || !["booking","request"].includes(view.value)) return;
    origin.value = { lat: p.coords.latitude, lng: p.coords.longitude };
    // Do not overwrite a point manually chosen while GPS was loading.
    if (!pickup.value || (restorePickup && pickup.value === previousPickup)) {
      pickup.value = { ...origin.value };
      pickupLabel.value = "Vị trí hiện tại của bạn";
    }
  }, () => {
    if (!closed && g === locationGeneration && opened.value && (!pickup.value || restorePickup))
      error.value = "Chưa lấy được GPS. Chọn vị trí yêu cầu trên bản đồ.";
  },
  { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 });
}
async function loadDetails() {
  const g = ++detailGeneration;
  details.value = requestedService.value?.id === serviceId.value ? requestedService.value as NearbyServiceItem : null;
  if (mode.value !== "direct" || !serviceId.value) return;
  try {
    const data = await serviceApiService.getServiceById(serviceId.value);
    if (!closed && g === detailGeneration && data.id === serviceId.value) details.value = { ...data, coverImageUrl: data.coverImageUrl || (data as any).backgroundUrl || details.value?.coverImageUrl };
  } catch { /* Keep the public map card if the detail request is unavailable. */ }
}
async function estimatePreview() {
  // Transition to waiting preserves the exact preview geometry for this service.
  if(waitingRequest.value){
    estimating.value=false;return;
  }
  const g = ++estimateGeneration;
  const targetKey = JSON.stringify([opened.value,view.value,mode.value,serviceId.value,pickup.value,destination.value]);
  if (targetKey !== previewTargetKey) {
    previewTargetKey = targetKey;
    driverRoute.value = customerRoute.value = reviewRoute.value = null;
    previewRoutes.value = [];
    if (!detailPreviewOwned) emit("preview-routes", []);
  }
  routeError.value = "";
  estimating.value = false;
  const requestRoute=view.value==='request'&&isRideRequest.value
  if (!opened.value || (view.value !== "booking"&&!requestRoute) || !pickup.value) return;
  if(requestRoute&&!destination.value)return;
  const target = { ...pickup.value };
  const driver = props.serviceLocations?.find(s=>s.id===serviceId.value) || details.value;
  lastPreviewAt = Date.now();
  lastPreviewOrigin = origin.value ? { ...origin.value } : null;
  lastPreviewDriver = driver ? { lat:driver.latitude,lng:driver.longitude } : null;
  const vehicle = details.value?.serviceTypeSlug === "xe-om" || details.value?.serviceTypeSlug?.includes("motorbike") || /bike|ôm/i.test(details.value?.name || "") ? "bike" : "car";
  const plans = [
    ...(!requestRoute && mode.value === "direct" && Number.isFinite(driver?.latitude) && Number.isFinite(driver?.longitude)
      ? [{ role: "driver", label: isAssistanceRequest.value ? "Người hỗ trợ đến chỗ khách" : "Tài xế đến điểm đón", from: {lat: driver!.latitude, lng: driver!.longitude}, to: target, vehicle }] : []),
    ...(!requestRoute && !isAssistanceRequest.value && origin.value ? [{ role: "customer", label: "Bạn đến điểm đón", from: { ...origin.value }, to: target, vehicle: "bike" }] : []),
    ...(destination.value ? [{ role: "trip", label: "Chuyến đi dự kiến", from: target, to: { ...destination.value }, vehicle }] : []),
  ];
  estimating.value = true;
  const results = await Promise.all(plans.map(async plan => {
    if (Math.abs(plan.from.lat-plan.to.lat) + Math.abs(plan.from.lng-plan.to.lng) < 0.00001)
      return { ...plan, result: { coordinates: [], distanceMeters: 0, durationSeconds: 0, distanceText: "0 m", durationText: "0 phút", vehicle: plan.vehicle } };
    try { return { ...plan, result: await mapService.getDirections([plan.from.lng, plan.from.lat], [plan.to.lng, plan.to.lat], plan.vehicle as "bike" | "car") }; }
    catch (e:any) { return { ...plan, result: null, error: e.message }; }
  }));
  if (closed || g !== estimateGeneration || view.value !== (requestRoute?'request':'booking') || !opened.value) return;
  estimating.value = false;
  for (const item of results) {
    if (item.role === "driver") driverRoute.value = item.result as DirectionsResult;
    if (item.role === "customer") customerRoute.value = item.result as DirectionsResult;
    if (item.role === "trip") reviewRoute.value = item.result as DirectionsResult;
  }
  if (results.some(r => !r.result) || (mode.value === "direct" && !details.value?.latitude))
    routeError.value = (results.find(r => (r as any).error) as any)?.error || "Chưa tính được một số tuyến. Bạn vẫn có thể gửi vị trí yêu cầu.";
  previewRoutes.value = results.filter(r => r.result).map(r => ({ ...r.result, role: r.role, label: r.label, point: r.from }));
  emit("preview-routes", previewRoutes.value);
}
watch(() => [mode.value, serviceId.value], loadDetails);
watch(() => [opened.value, view.value, pickup.value, destination.value, details.value, mode.value, origin.value], estimatePreview);
// Detail routes have a separate generation: a late response cannot redraw a closed/changed request.
const detailRoute=ref<DirectionsResult|null>(null),detailRouting=ref(false),detailRouteError=ref(''),detailAddress=ref(''),detailRouteOrigin=ref('');
const detailMapPoints=ref<any[]>([]),detailRouteServiceId=ref('');
const detailRouteServices=computed(()=>{const r=detailRequest.value || active.value;return r?.serviceId ? mine.value.filter((s:any)=>s.id===r.serviceId) : r ? eligibleServices(r) : [];});
const detailProviderPosition=computed(()=>{const r=detailRequest.value || active.value;return r?.status==='ACCEPTED'?(Object.entries(positions.value).find(([id])=>id!==r.customerId)?.[1] as any)?.point:null;});
let detailRouteGeneration=0,detailPreviewOwned=false,lastDetailRouteRequestId='';
let detailRouteDebounceTimer: ReturnType<typeof setTimeout> | undefined;
async function loadDetailRoute(immediate = false){
 const currentReq=detailRequest.value || active.value;
 if(!immediate && currentReq && currentReq.id===lastDetailRouteRequestId && detailRoute.value){
  clearTimeout(detailRouteDebounceTimer);
  detailRouteDebounceTimer=setTimeout(()=>void loadDetailRoute(true), 350);
  return;
 }
 clearTimeout(detailRouteDebounceTimer);
 const g=++detailRouteGeneration,r=detailRequest.value || active.value;
 const isSameRequest=Boolean(r && r.id===lastDetailRouteRequestId && opened.value);
 if(!isSameRequest){
  if(detailPreviewOwned){emit('preview-routes',[]);detailPreviewOwned=false;}
  detailRoute.value=null;detailRouteError.value='';detailAddress.value='';detailRouteOrigin.value='';detailMapPoints.value=[];
 }
 detailRouting.value=false;
 if(!opened.value || !r || (!props.embedded && active.value && !r.categoryId)){
  lastDetailRouteRequestId='';
  if(detailPreviewOwned){emit('preview-routes',[]);detailPreviewOwned=false;}
  detailMapPoints.value=[];
  return;
 }
 const target={...r.pickup};
 detailMapPoints.value=[
  {id:'request-detail-'+r.id,name:r.requestKind==='ASSISTANCE'?'Điểm đến hỗ trợ':'Vị trí yêu cầu',latitude:target.lat,longitude:target.lng,role:'customer',markerKind:r.requestKind==='ASSISTANCE'?'destination':'pickup'},
  ...(Number.isFinite(r.destination?.lat)&&Number.isFinite(r.destination?.lng)?[{id:'request-detail-dest-'+r.id,name:'Điểm đến',latitude:r.destination.lat,longitude:r.destination.lng,role:'customer',markerKind:'destination'}]:[]),
 ];
 if(!isSameRequest){
  emit('focus-meeting',target);
  void reverseMapAddress([target.lng,target.lat]).then(address=>{if(g===detailRouteGeneration&&!closed)detailAddress.value=address}).catch(()=>{});
 }
 if(waitingCard.value)return;
 if(r.status!=='ACCEPTED' && (!pending(r) || !seconds(r.expiresAt) || r.customerId===me.value)){lastDetailRouteRequestId='';emit('preview-routes',[]);detailPreviewOwned=false;return;}
 if(!isSameRequest) emit('preview-routes',[]);
 lastDetailRouteRequestId=r.id;
 detailPreviewOwned=true;
 if(!detailRoute.value) detailRouting.value=true;
 const service=detailRouteServices.value.find((s:any)=>s.id===detailRouteServiceId.value) || detailRouteServices.value[0] || (r.status==='ACCEPTED'?snapshot.value?.services.find((s:any)=>s.id===r.serviceId):null);
 let source:any=service && (props.serviceLocations?.find(s=>s.id===service.id) || auth.user?.services?.find((s:any)=>s.id===service.id));
 try{
  if(service && !detailProviderPosition.value && (!Number.isFinite(source?.latitude)||!Number.isFinite(source?.longitude))){try{source=await serviceApiService.getServiceById(service.id)}catch{source=null}}
  if(g!==detailRouteGeneration || closed)return;
  const providerPosition=detailProviderPosition.value;
  const from=providerPosition || (Number.isFinite(source?.latitude)&&Number.isFinite(source?.longitude)?{lat:source.latitude,lng:source.longitude}:r.customerId!==me.value?props.currentLocation:null);
  const vehicle=/bike|xe-om|ôm/i.test(source?.serviceTypeSlug || '')?'bike':'car';
  const dest=r.destination;
  const hasTrip=Boolean(dest)&&Number.isFinite(dest!.lat)&&Number.isFinite(dest!.lng)&&Math.abs(dest!.lat-target.lat)+Math.abs(dest!.lng-target.lng)>=0.0001;
  const custPoint=r.customerId===me.value&&r.requestKind!=='ASSISTANCE'?((positions.value?.[r.customerId] as any)?.point || props.currentLocation || origin.value):null;
  const hasCustomer=Boolean(custPoint)&&Number.isFinite(custPoint!.lat)&&Number.isFinite(custPoint!.lng)&&Math.abs(custPoint!.lat-target.lat)+Math.abs(custPoint!.lng-target.lng)>=0.0001;
  if(!hasTrip && !hasCustomer){
   if(!from){detailRouteError.value='Chưa có vị trí xuất phát. Bật vị trí hoặc cập nhật vị trí dịch vụ để xem đường đi.';return;}
   detailRouteOrigin.value=source?.name || 'Vị trí của bạn';
   const route=await mapService.getDirections([from.lng,from.lat],[target.lng,target.lat],vehicle);
   if(g!==detailRouteGeneration || closed)return;
   if(!route)throw Error();
   detailRoute.value=route;
   detailMapPoints.value=[...detailMapPoints.value,{id:'request-detail-origin',name:detailRouteOrigin.value,latitude:from.lat,longitude:from.lng,role:'provider',markerKind:r.requestKind==='ASSISTANCE'?'provider':'vehicle',categorySlug:source?.categorySlug,serviceTypeSlug:source?.serviceTypeSlug}];
   emit('preview-routes',[{...route,role:'driver',label:r.requestKind==='ASSISTANCE'?'Người hỗ trợ đến chỗ khách':'Tài xế đến điểm đón',point:from}]);
   return;
  }
  const legs:any[]=[];
  const legTasks:Array<Promise<void>>=[];
  let driverRouteFailed=false;
  if(from){
   detailRouteOrigin.value=source?.name || 'Vị trí của bạn';
   legTasks.push((async()=>{
    try{
     const route=await mapService.getDirections([from.lng,from.lat],[target.lng,target.lat],vehicle);
     if(!route || !route.coordinates?.length)throw Error();
     detailRoute.value=route;
     detailMapPoints.value=[...detailMapPoints.value,{id:'request-detail-origin',name:detailRouteOrigin.value,latitude:from.lat,longitude:from.lng,role:'provider',markerKind:r.requestKind==='ASSISTANCE'?'provider':'vehicle',categorySlug:source?.categorySlug,serviceTypeSlug:source?.serviceTypeSlug}];
     legs.push({...route,role:'driver',label:r.requestKind==='ASSISTANCE'?'Người hỗ trợ đến chỗ khách':'Tài xế đến điểm đón',point:from});
    }catch{driverRouteFailed=true;}
   })());
  }
  if(hasTrip){
   legTasks.push((async()=>{
    try{
     const route=await mapService.getDirections([target.lng,target.lat],[dest!.lng,dest!.lat],vehicle);
     if(route && route.coordinates?.length>1)legs.push({...route,role:'trip',label:'Chuyến đi dự kiến',point:target});
    }catch{}
   })());
  }
  if(hasCustomer){
   legTasks.push((async()=>{
    try{
     const route=await mapService.getDirections([custPoint!.lng,custPoint!.lat],[target.lng,target.lat],'bike');
     if(route && route.coordinates?.length>1)legs.push({...route,role:'customer',label:'Bạn đến điểm đón',point:custPoint});
    }catch{}
   })());
  }
  if(!legTasks.length){detailRouteError.value='Chưa có vị trí xuất phát. Bật vị trí hoặc cập nhật vị trí dịch vụ để xem đường đi.';return;}
  await Promise.all(legTasks);
  if(g!==detailRouteGeneration || closed)return;
  if(!legs.length && (driverRouteFailed || !from)){throw Error();}
  if(!detailRoute.value && legs.length)detailRoute.value=legs[0];
  emit('preview-routes',legs);
 }catch{if(g===detailRouteGeneration)detailRouteError.value='Chưa tính được đường đi. Bạn vẫn có thể xem vị trí trên bản đồ và thử lại.';}
 finally{if(g===detailRouteGeneration)detailRouting.value=false;}
}
watch(()=>detailRouteServices.value.map((s:any)=>s.id).join('|'),()=>{if(!detailRouteServices.value.some((s:any)=>s.id===detailRouteServiceId.value))detailRouteServiceId.value=detailRouteServices.value[0]?.id || '';},{flush:'sync'});
watch(()=>{const r=detailRequest.value || active.value;const acceptedSvc=r?.serviceId?props.serviceLocations?.find(s=>s.id===r.serviceId):null;return JSON.stringify([opened.value,view.value,r?.id,r?.status,r?.pickup?.lat,r?.pickup?.lng,r?.destination?.lat,r?.destination?.lng,r ? seconds(r.expiresAt)>0 : false,detailRouteServiceId.value,detailProviderPosition.value?.lat.toFixed(4),detailProviderPosition.value?.lng.toFixed(4),acceptedSvc?`${acceptedSvc.latitude.toFixed(4)}:${acceptedSvc.longitude.toFixed(4)}`:'',props.currentLocation?.lat.toFixed(4),props.currentLocation?.lng.toFixed(4),props.serviceLocations?.filter(s=>detailRouteServices.value.some((own:any)=>own.id===s.id)).map(s=>`${s.id}:${s.latitude.toFixed(4)}:${s.longitude.toFixed(4)}`).join('|')]);},()=>void loadDetailRoute());
function scheduleLiveEstimate() {
  if (!opened.value || view.value !== 'booking' || liveEstimateTimer) return;
  liveEstimateTimer = setTimeout(() => {
    liveEstimateTimer = undefined;
    if (!opened.value || view.value !== 'booking') return;
    const driver=props.serviceLocations?.find(s=>s.id===serviceId.value) || details.value;
    const moved=(a:any,b:any,meters:number)=>a&&b&&distanceM([a.lng,a.lat],[b.lng,b.lat])>=meters;
    if (moved(lastPreviewOrigin,origin.value,5) || moved(lastPreviewDriver,driver?{lat:driver.latitude,lng:driver.longitude}:null,60)) void estimatePreview();
  }, Math.max(0,6000-(Date.now()-lastPreviewAt)));
}
watch(()=>[origin.value,props.serviceLocations?.map(s=>[s.id,s.latitude,s.longitude])],scheduleLiveEstimate);
watch(() => props.currentLocation, value => {
  if (!value) return;
  origin.value = { ...value };
  if (pickup.value && pickupLabel.value === "Vị trí hiện tại của bạn" && distanceM([value.lng,value.lat],[pickup.value.lng,pickup.value.lat])>=5) pickupLabel.value=isAssistanceRequest.value?'Vị trí khi bạn chọn điểm hỗ trợ':'Vị trí khi bạn chọn điểm đón';
  // Fill a missing initial point, but never drag a chosen rendezvous with the account.
  if (opened.value && view.value === 'booking' && !pickup.value) { pickup.value={...value};pickupLabel.value="Vị trí hiện tại của bạn"; }
}, { immediate: true });
async function create() {
  if (!readyToReview.value) return;
  if(editingRequestId.value){
    const result=await act({type:'edit',requestId:editingRequestId.value,requirement:requirement.value.trim(),pickup:{lat:pickup.value.lat,lng:pickup.value.lng},destination:destination.value?{lat:destination.value.lat,lng:destination.value.lng}:null,durationSeconds:Number(duration.value)});
    if(result){editingRequestId.value='';view.value='activity';notice.value='';}
    return;
  }
  const r = await act({
    type: "create",
    ...(mode.value === "direct" ? { serviceId: serviceId.value } : {}),
    ...(mode.value==='public' && publicCategoryId.value ? {categoryId:publicCategoryId.value} : {serviceTypeId:mode.value==='direct'?selectedService.value.serviceTypeId:serviceTypeId.value}),
    pickup: { lat: pickup.value.lat, lng: pickup.value.lng },
    ...(destination.value ? { destination: { lat: destination.value.lat, lng: destination.value.lng } } : {}),
    ...(mode.value === "public"
      ? { durationSeconds: Number(duration.value), requirement:requirement.value.trim() }
      : isAssistanceRequest.value ? {requirement:requirement.value.trim()} : {}),
  });
  if (r) {
    view.value = "activity";
    showHistory.value = false;
    selectedId.value = r.id;
    lastOperated.value = r.id;
    notice.value = "";
  }
}
function start(service?: Partial<NearbyServiceItem> & {id:string}) {
  if (!service) { openActivity(); return; }
  opened.value = true;
  error.value = "";
  notice.value = "";
  showHistory.value = false;
  if (locked.value) {
    void openHubRequest((active.value ?? ownPending.value).id);
    return false;
  }
  details.value = null;
  selectedId.value = '';
  hubFocusedId.value = '';
  origin.value = null;
  pickupLabel.value = '';
  requirement.value = '';
  view.value = "booking";
  mode.value = service ? "direct" : "public";
  requestedService.value = service ?? null;
  if (service) serviceId.value = service.id;
  locationGeneration++;
  destination.value = null;
  pickup.value = null;
  picking.value = null;
  emit("pick-point", null);
  loadDetails();
  locate();
  refresh();
  return true;
}
function showIncoming() {
  const r = incoming.value[0];
  if (!r) return;
  selectedId.value = r.id;
  showHistory.value = !!active.value;
  opened.value = true;
  view.value = "activity";
  error.value = "";
  notice.value = "";
}
function closePanel() {
  opened.value = false;
  pendingHubRequest.value='';
  selectedId.value='';
  hubFocusedId.value='';
  picking.value = null;
  emit("pick-point", null);
  detailGeneration++;
  detailRouteGeneration++;
  locationGeneration++;
  clearTimeout(liveEstimateTimer);
  clearTimeout(detailRouteDebounceTimer);liveEstimateTimer=undefined;
}
function openActivity() {
  opened.value = locked.value ? true : !opened.value;
  view.value = "activity";
  refresh();
}
function shareGps(r: any) {
  if (!navigator.geolocation) {
    error.value = "GPS không khả dụng; phiên kết nối vẫn được giữ.";
    return;
  }
  stopGps();
  gpsId.value = r.id;
  gpsWatch = navigator.geolocation.watchPosition(
    async (p) => {
      if (sendingGps || gpsId.value !== r.id) return;
      sendingGps = true;
      try {
        await api.post(
          "/connections/commands",
          {
            command: {
              type: "position",
              requestId: r.id,
              source: "gps",
              point: { lat: p.coords.latitude, lng: p.coords.longitude },
            },
          },
          { headers: { "Idempotency-Key": crypto.randomUUID() } },
        );
        await refresh();
      } catch (e: any) {
        error.value = e.message;
        stopGps();
      } finally {
        sendingGps = false;
      }
    },
    () => {
      error.value = "Mất GPS. Hãy thử chia sẻ lại; không cần tạo booking mới.";
      stopGps();
    },
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 3000 },
  );
}
async function endGps() {
  const id = gpsId.value;
  stopGps();
  if (id) await act({ type: "stopPosition", requestId: id });
}
watch(
  () =>
    JSON.stringify([
      opened.value, view.value, active.value?.id, snapshot.value?.serverTime, booking(active.value || {}), detailRoute.value, detailRouting.value, detailRouteError.value, detailAddress.value, busy.value, error.value, online.value, gpsId.value,
      Object.entries(positions.value).map(([id, p]: any) => [id, p.point]),
    ]),
  () => {
    const current = active.value;
    const matchedService = current ? snapshot.value?.services.find((s:any)=>s.id===current.serviceId) : undefined;
    const matchedType = current && !current.categoryId
      ? snapshot.value?.serviceTypes?.find((t:any)=>t.id===(current.serviceTypeId || matchedService?.serviceTypeId))
      : undefined;
    const matchedCategory = current
      ? (snapshot.value?.requestCategories?.find((c:any)=>c.id===current.categoryId) ||
         snapshot.value?.requestCategories?.find((c:any)=>c.id===(matchedService?.categoryId || matchedType?.categoryId) || c.slug===(matchedService?.categorySlug || matchedType?.categorySlug)) ||
         (matchedType ? { id: matchedType.categoryId, name: matchedType.categoryName || matchedType.name, slug: matchedType.categorySlug } : undefined))
      : undefined;
    emit(
      "map-session",
      opened.value && view.value === "activity" && current
        ? {
            request: current,
            positions: positions.value,
            actorId: me.value,
            service: matchedService,
            category: matchedCategory,
            address: detailAddress.value,
            booking: booking(current),
            routePreview:detailRoute.value,routeLoading:detailRouting.value,routeError:detailRouteError.value,
            serverTime: snapshot.value?.serverTime,
            busy: busy.value, error: error.value, online: typeof navigator === 'undefined' || navigator.onLine !== false, gpsSharing: !!gpsId.value,
          }
        : null,
    );
  },
);
watch(() => active.value?.id, () => emit("route", null));
watch(
  () => [pickup.value, destination.value, view.value, opened.value, previewRoutes.value, detailMapPoints.value, detailRequest.value?.id, active.value?.id, props.serviceLocations?.map(s=>[s.id,s.latitude,s.longitude]), origin.value],
  () => {
    emit(
      "draft-points",
      opened.value && view.value==='activity' && (detailRequest.value || active.value) ? detailMapPoints.value : opened.value && ["booking","request"].includes(view.value)
        ? [
            ...previewRoutes.value.filter(r => r.role === "driver").map(r => {
              const driver = props.serviceLocations?.find(s=>s.id===serviceId.value) || details.value;
              return {id: "preview-driver", name: `${driver?.name || providerLabel.value} · ${r.durationText}`, activityLabel: `${r.label} · ${r.distanceText}`, latitude: driver?.latitude ?? r.point.lat, longitude: driver?.longitude ?? r.point.lng, role: "provider", markerKind: isAssistanceRequest.value?'provider':'vehicle', categorySlug:driver?.categorySlug, serviceTypeSlug: driver?.serviceTypeSlug};
            }),
            ...(pickup.value
              ? [
                  {
                    id: "draft-pickup",
                    name: meetingLabel.value,
                    markerKind: isAssistanceRequest.value?"destination":"pickup",
                    activityLabel: "Điểm hẹn",
                    latitude: pickup.value.lat,
                    longitude: pickup.value.lng,
                    role: "customer",
                  },
                ]
              : []),
            ...(destination.value
              ? [
                  {
                    id: "draft-destination",
                    name: "Điểm đến đã chọn",
                    markerKind: "destination",
                    activityLabel: "Điểm hẹn",
                    latitude: destination.value.lat,
                    longitude: destination.value.lng,
                    role: "provider",
                  },
                ]
              : []),
          ]
        : [],
    );
  },
);
watch(
  () => [auth.accessToken, auth.user?.id] as const,
  ([token, actorId], previous) => {
    generation++;
    const sameActor = !!token && !!actorId && previous?.[1] === actorId;
    if (!sameActor) {
      appliedRefreshSequence = 0;
      mutationEpoch++;
      inFlightRefresh = null;
      snapshot.value = null;
      emit("booking-services", []);
      selectedId.value = "";
      hubFocusedId.value = "";
      requestedService.value = null;
      origin.value = null;
      pickupLabel.value = "";
      pickup.value = null;
      destination.value = null;
      picking.value = null;
      reviewRoute.value = null;
      notice.value = "";
      error.value = "";
      opened.value = false;
      uncertainKeys.clear();
      stopGps();
      emit("pick-point", null);
      emit("map-session", null);
      emit("route", null);
      emit("map-focus", null);
    }
    socket?.disconnect();
    online.value = false;
    if (!token) return;
    socket = io(`${API_BASE_URL}/connections`, { auth: { token } });
    socket.on("connect", () => {
      online.value = true;
      refresh();
    });
    socket.on("disconnect", () => {
      online.value = false;
    });
    socket.on("connections:changed", () => {
      mutationEpoch++;
      return refresh(true);
    });
    refresh();
  },
  { immediate: true },
);
watch(() => [opened.value, view.value], () => {
  if (!opened.value || view.value !== "booking") {
    picking.value = null;
    emit("pick-point", null);
  }
});
watch(()=>[snapshot.value,now.value],()=>{
 emit('public-requests',requests.value.filter((r:any)=>r.status==='PENDING_OFFERS'&&r.expiresAt>now.value).map((r:any)=>({id:'public-request-'+r.id,name:r.customerId===me.value?'Yêu cầu của bạn':((snapshot.value?.requestCategories || []).find((c:any)=>c.id===r.categoryId)?.name || requestTypes.value.find((t:any)=>t.id===r.serviceTypeId)?.name || 'Yêu cầu dịch vụ'),requestType:(snapshot.value?.requestCategories || []).find((c:any)=>c.id===r.categoryId)?.name || requestTypes.value.find((t:any)=>t.id===r.serviceTypeId)?.name || 'Yêu cầu dịch vụ',activityLabel:r.requirement || 'Đang tìm dịch vụ',latitude:r.pickup.lat,longitude:r.pickup.lng,markerKind:'request',requestOwner:r.customerId===me.value,role:'customer'})));
});
watch(()=>props.radarKm,()=>void refresh());
watch(opened, (value) => emit("panel-state", value), { immediate: true });
function buildConnectionFallbackService(id?: string | null): NearbyServiceItem | null {
  if (!id) return null;
  const fromLocations = toFallbackMapService(props.serviceLocations?.find((s) => s.id === id));
  if (fromLocations) return fromLocations;
  const fromWaiting = waitingService.value?.id === id ? toFallbackMapService(waitingService.value) : null;
  if (fromWaiting) return fromWaiting;
  const fromDetails = details.value?.id === id ? toFallbackMapService(details.value) : null;
  if (fromDetails) return fromDetails;
  const fromRequested =
    requestedService.value?.id === id
      ? toFallbackMapService(requestedService.value)
      : null;
  if (fromRequested) return fromRequested;
  const snap = snapshot.value?.services?.find((s: any) => s.id === id);
  if (!snap) return null;
  const snapPoint =
    (active.value?.serviceId === id ? detailProviderPosition.value : null) ||
    snap.point;
  return toFallbackMapService({
    id: snap.id,
    name: snap.name,
    latitude: snapPoint?.lat,
    longitude: snapPoint?.lng,
    categoryId: snap.categoryId,
    categorySlug: snap.categorySlug,
    operatingStatus: snap.operatingStatus,
    locationType: ["sua-chua-cuu-ho", "di-chuyen", "di-chuyen-van-tai"].includes(
      snap.categorySlug,
    )
      ? "mobile"
      : "fixed",
    isLiveLocation: Boolean(
      active.value?.serviceId === id && detailProviderPosition.value,
    ),
  });
}
const connectionMapFocus = computed<ConnectionMapFocus | null>(() => {
  if (!opened.value) return null;
  if (view.value === "activity") {
    const req =
      active.value ||
      waitingRequest.value ||
      detailRequest.value ||
      waitingCard.value ||
      ownPublicRequest.value;
    if (!req) return null;
    const serviceIds = req.serviceId
      ? [req.serviceId]
      : detailRouteServiceId.value && req.customerId !== me.value
        ? [detailRouteServiceId.value]
        : [];
    const fallbackServices = serviceIds
      .map((id) => buildConnectionFallbackService(id))
      .filter((item): item is NearbyServiceItem => item !== null);
    return { active: true, serviceIds, fallbackServices };
  }
  if (view.value === "booking") {
    const ids = serviceId.value ? [serviceId.value] : [];
    const fallback = buildConnectionFallbackService(serviceId.value);
    return {
      active: true,
      serviceIds: ids,
      fallbackServices: fallback ? [fallback] : [],
    };
  }
  if (view.value === "request") {
    return { active: true, serviceIds: [], fallbackServices: [] };
  }
  return null;
});
let lastConnectionMapFocusKey = "";
watch(
  connectionMapFocus,
  (focus) => {
    const key = focus
      ? JSON.stringify([
          focus.active,
          focus.serviceIds,
          (focus.fallbackServices ?? []).map((s) => [s.id, s.latitude, s.longitude]),
        ])
      : "null";
    if (key === lastConnectionMapFocusKey) return;
    lastConnectionMapFocusKey = key;
    emit("map-focus", focus);
  },
  { immediate: true },
);
watch(()=>[opened.value,view.value,selectedId.value,requests.value.find((r:any)=>r.id===selectedId.value)?.status],()=>{const r=requests.value.find((r:any)=>r.id===selectedId.value);if(opened.value && view.value==='activity' && r)emit('hub-focus',r.status)});
onMounted(() => {
  poll = setInterval(refresh, 3000);
  tick = setInterval(() => (now.value += 1000), 1000);
});
onUnmounted(() => {
  lastConnectionMapFocusKey = "";
  emit("map-focus", null);
  emit("panel-state", false);
  emit("draft-points", []);
  emit("preview-routes", []);
  emit("waiting-map", null);
  emit("booking-services", []);
  emit("public-requests", []);
  detailGeneration++;
  closed = true;
  inFlightRefresh = null;
  clearTimeout(liveEstimateTimer);
  clearTimeout(detailRouteDebounceTimer);
  generation++;
  estimateGeneration++;
  socket?.disconnect();
  if (poll) clearInterval(poll);
  if (tick) clearInterval(tick);
  stopGps();
  emit("map-session", null);
  emit("route", null);
});
function openHub(section:'current'|'new'|'history') {
 selectedId.value='';hubFocusedId.value='';publicCategoryId.value='';opened.value=true;view.value=section==='new'?'catalog':'activity';showHistory.value=section==='history';requestCategoryId.value='';error.value='';notice.value='';refresh();
}
defineExpose({ pointPickLabel:computed(()=>picking.value==='destination'?'Điểm đến':meetingLabel.value), startFromRoute, start, cancelPointPick, pickPoint, openActivity, openHub, openHubRequest, closePanel, focusRequest,
  progressActive: (progress:string) => active.value ? act({type:"progress",requestId:active.value.id,progress,expectedStatus:"ACCEPTED",...(props.currentLocation?{point:{lat:props.currentLocation.lat,lng:props.currentLocation.lng}}:{})}) : null,
  confirmActive: () => active.value ? act({type: "confirm",requestId:active.value.id,...(props.currentLocation?{point:{lat:props.currentLocation.lat,lng:props.currentLocation.lng}}:{})}) : null,
  cancelActive: (reason:string) => active.value ? act({type:"cancel",requestId:active.value.id,expectedStatus:"ACCEPTED",reason}) : null,
  sendMessageActive: (text:string) => active.value ? act({type:"message",requestId:active.value.id,text}) : null,
  refreshActive: () => refresh(),
  shareActive: () => active.value && shareGps(active.value),
  stopSharingActive: endGps,
});
</script>
<template>
  <button
    v-if="!embedded && !active"
    class="connection-launch"
    :aria-expanded="opened"
    @click="openRequests"
  >
    <Bell :size="18" /><span>Yêu cầu dịch vụ</span
    ><b v-if="activeRequests.length">{{ activeRequests.length }}</b>
  </button>
  <button
    v-if="
      !embedded && !active && incoming.length &&
      !(
        opened &&
        view === 'activity' &&
        (showHistory ||
          (focusedRequest &&
            incoming.some((r: any) => r.id === focusedRequest.id)))
      )
    "
    class="incoming-notification"
    @click="showIncoming"
    aria-label="Xem yêu cầu dịch vụ mới"
  >
    <Bell :size="20" /><span
      ><strong>Yêu cầu dịch vụ mới</strong
      ><small
        >{{ incoming.length }} yêu cầu · Còn
        {{ seconds(incoming[0].expiresAt) }} giây để phản hồi</small
      ></span
    >
  </button>
  <aside
    v-if="opened && !active"
    class="connection-panel"
    aria-label="Đặt phương tiện và yêu cầu dịch vụ"
  >
    <header class="panel-header">
      <button v-if="embedded" type="button" class="icon" aria-label="Quay lại danh sách yêu cầu" @click="emit('back')"><ArrowLeft :size="20"/></button>
      <div class="panel-heading-copy">
        <h2>{{ panelTitle }}</h2>
        <p class="panel-context">{{ panelContext }}</p>
      </div>
      <button v-if="!embedded" type="button" class="icon" :aria-label="isAssistanceRequest?'Đóng bảng yêu cầu hỗ trợ':'Đóng bảng đặt xe'" @click="closePanel"><X :size="20"/></button>
    </header>
    <div class="panel-body">
      <p v-if="error" role="alert" class="error">{{ error }}</p>
      <p v-if="notice" role="status" class="notice">{{ notice }}</p>
      <template v-if="!auth.isAuthenticated"
        ><h3>Đăng nhập để đặt phương tiện</h3>
        <p>Bạn vẫn có thể khám phá dịch vụ và bản đồ.</p>
        <RouterLink to="/login" class="button primary"
          >Đăng nhập</RouterLink
        ></template
      >
      <template v-else-if="view === 'catalog'">
        <template v-if="!requestCategoryId">
          <h3>Chọn danh mục dịch vụ</h3>

          <div class="request-options"><button v-for="category in requestCategories" :key="category.id" @click="embedded?choosePublicCategory(category):requestCategoryId=category.id"><component :is="getCategoryConfig(category.slug).iconComponent" :size="22" />{{ category.name }}<ChevronRight :size="18" /></button></div>
          <p v-if="snapshot && !requestCategories.length" class="empty">Chưa có danh mục dịch vụ đang hoạt động.</p>
        </template>
        <template v-else>
          <button class="text-button" @click="requestCategoryId=''">Quay lại danh mục</button>
          <h3>{{ requestCategories.find((c:any)=>c.id===requestCategoryId)?.name }}</h3>
          <div class="request-options"><button v-for="type in categoryTypes" :key="type.id" @click="chooseRequestType(type)"><component :is="getCategoryConfig(type.categorySlug).iconComponent" :size="24" />{{ type.name }}<ChevronRight :size="18" /></button></div>
        </template>
        <button v-if="incoming.length" class="text-button" @click="showIncoming">Xem {{ incoming.length }} yêu cầu mới</button>
      </template>
      <template v-else-if="view === 'request'">
        <button v-if="!editingRequestId" class="text-button" @click="view='catalog'">Đổi danh mục</button>
        <button v-else class="text-button" @click="editingRequestId='';view='activity'">Quay lại yêu cầu</button>

        <DeliveryAddressField :label="meetingLabel" :point="pickup" :address="pickupAddress" :draggable="false" @point="setRequestPoint('pickup',$event)" @address="pickupAddress=$event" @pick="choosePoint('pickup')" @locate="useRequestLocation('pickup')"/>
        <DeliveryAddressField v-if="isRideRequest || destination" label="Điểm đến (không bắt buộc)" :point="destination" :address="destinationAddress" :draggable="false" @point="setRequestPoint('destination',$event)" @address="destinationAddress=$event" @pick="choosePoint('destination')" @locate="useRequestLocation('destination')"/>
        <button v-if="isRideRequest && destination" type="button" class="text-button" @click="setRequestPoint('destination',null)">Bỏ điểm đến</button>
        <label>Nội dung yêu cầu<textarea v-model="requirement" maxlength="1000" required :aria-invalid="!!(opened && ['booking','request'].includes(view) && requirementError)" placeholder="Bạn cần dịch vụ hỗ trợ điều gì?" /></label>
        <fieldset class="request-duration"><legend>Hiển thị trong</legend><div class="duration-options" role="group" aria-label="Thời gian tồn tại"><button v-for="seconds in allowedDurations" :key="seconds" type="button" :aria-pressed="Number(duration)===seconds" @click="duration=seconds"><Clock :size="16" />{{seconds/60}} phút</button></div></fieldset>
        <p v-if="editingRequestId" class="muted">Thời hạn tính từ lúc gửi yêu cầu ban đầu. Lưu thay đổi sẽ yêu cầu nhà cung cấp gửi lại đề nghị.</p>
        <p v-if="picking" role="status">Chạm bản đồ để đặt vị trí yêu cầu.</p>
        <p class="muted">Nhà cung cấp phù hợp gần bạn có thể xem vị trí và nội dung này đến khi yêu cầu kết thúc.</p>
      </template>
      <template v-else-if="view === 'booking'">
        <section v-if="mode==='direct'" class="provider-facts" aria-label="Thông tin dịch vụ">
          <span v-if="selectedService?.available" class="availability"><CheckCircle2 :size="16"/>Sẵn sàng nhận yêu cầu</span>
          <a v-if="details?.phone" :href="'tel:'+details.phone">Liên hệ · {{details.phone}}</a>
          <span v-else class="muted">Chưa có số liên hệ công khai</span>
        </section>
        <label v-if="isAssistanceRequest" class="requirement-field">Sự cố / Nội dung cần hỗ trợ<textarea v-model="requirement" rows="3" maxlength="1000" :aria-invalid="!!(opened && ['booking','request'].includes(view) && requirementError)" placeholder="Ví dụ: xe thủng lốp, cần vá tại chỗ" /></label>
        <DeliveryAddressField :label="meetingLabel" :point="pickup" :address="pickupAddress" :draggable="false" @point="setRequestPoint('pickup',$event)" @address="pickupAddress=$event" @pick="choosePoint('pickup')" @locate="useRequestLocation('pickup')"/>
        <small v-if="pickupLabel" class="location-source">{{pickupLabel}}</small>
        <p v-if="picking" role="status">Chạm vào bản đồ để chọn {{meetingLabel.toLowerCase()}}.</p>
        <div v-if="routeError" class="route-failure" role="status"><p>{{ routeError }}</p><button type="button" :disabled="estimating" @click="estimatePreview">Thử lại tuyến</button></div>
        <section class="route-preview" aria-label="Thời gian di chuyển dự kiến" aria-live="polite">
          <h3>{{isAssistanceRequest?"Đường đến chỗ khách":"Đường đến điểm đón"}}</h3>
          <p v-if="estimating" role="status">Đang tính đường đi…</p>
          <p v-if="mode === 'direct'"><component :is="isAssistanceRequest ? Wrench : details?.serviceTypeSlug === 'xe-om' ? Motorbike : Car" :size="16" /><span>{{ isAssistanceRequest ? "Người hỗ trợ đến chỗ khách" : "Tài xế đến đón" }}</span><strong>{{ driverRoute ? `${driverRoute.durationText} · ${driverRoute.distanceText}` : 'Chưa có ước tính' }}</strong></p>
          <p v-if="!isAssistanceRequest"><UserRound :size="16" /><span>{{ isAssistanceRequest ? "Bạn đến chỗ yêu cầu hỗ trợ" : "Bạn đến điểm đón" }}</span><strong>{{ customerRoute ? (customerRoute.distanceMeters === 0 && origin && pickup && Math.abs(origin.lat-pickup.lat)+Math.abs(origin.lng-pickup.lng)<0.00001 ? (isAssistanceRequest ? 'Bạn đang ở chỗ cần hỗ trợ' : 'Bạn đang ở điểm đón') : customerRoute.distanceMeters === 0 ? 'Đang cập nhật ước tính…' : `${customerRoute.durationText} · ${customerRoute.distanceText}`) : 'Chưa có ước tính' }}</strong></p>
          <p v-if="reviewRoute"><Navigation :size="16" /><span>Chuyến đi</span><strong>{{ reviewRoute.durationText }} · {{ reviewRoute.distanceText }}</strong></p>
          <small>Ước tính theo đường xe, có thể thay đổi theo giao thông. Chưa xác lập giá cước.</small>
        </section>
      </template>
      <template v-else-if="ownPublicRequest">
        <section class="public-request-summary" aria-label="Yêu cầu dịch vụ đang chờ">
          <div class="request-meta"><span class="status">{{labels[ownPublicRequest.status]}}</span><span class="deadline"><Clock :size="14"/>{{timeLeft(ownPublicRequest.expiresAt)}}</span></div>
          <h3 class="detail-label">Nội dung yêu cầu</h3>
          <p class="public-request-content" tabindex="0" aria-label="Nội dung yêu cầu, cuộn để xem khi dài">{{ ownPublicRequest.requirement }}</p>
          <section class="request-map-details" aria-label="Vị trí yêu cầu đã chọn"><h3>{{ownPublicRequest.requestKind==='ASSISTANCE'?'Điểm đến hỗ trợ':'Vị trí yêu cầu'}}</h3><p>{{detailAddress || 'Vị trí bạn đã chọn trên bản đồ'}}</p><button type="button" class="text-button" @click="emit('focus-meeting',ownPublicRequest.pickup)"><MapPin :size="18"/>Xem trên bản đồ</button></section>
          <button class="request-detail-button full" :aria-expanded="showRequestDetails" @click="showRequestDetails=!showRequestDetails">Chi tiết danh sách yêu cầu<span class="offer-total">{{ offers(ownPublicRequest).filter((o:any)=>o.status==='PENDING'&&seconds(o.expiresAt)>0).length }} đề nghị<ChevronRight :size="18" /></span></button>

          <section v-if="showRequestDetails" class="request-offer-list" aria-label="Danh sách phản hồi">
            <h4>Danh sách phản hồi</h4>
            <p v-if="!offers(ownPublicRequest).length" class="muted">Chưa có nhà cung cấp gửi đề nghị.</p>
            <article v-for="offer in offers(ownPublicRequest)" :key="offer.id" class="offer"><div class="offer-identity"><span class="offer-avatar" aria-hidden="true"><component :is="serviceIcon(offer.serviceId)" :size="24" /></span><div><strong>{{ serviceName(offer.serviceId) }}</strong><p v-if="serviceNotice(offer.serviceId)">{{serviceNotice(offer.serviceId)}}</p><p>{{ labels[offer.status] || offer.status }}<span v-if="offer.status==='PENDING' && seconds(Math.min(offer.expiresAt,ownPublicRequest.expiresAt))>0"> · {{ timeLeft(Math.min(offer.expiresAt,ownPublicRequest.expiresAt)) }}</span></p></div></div>
              <div v-if="offer.status==='PENDING'&&seconds(Math.min(offer.expiresAt,ownPublicRequest.expiresAt))>0" class="actions"><button class="primary" :disabled="busy" @click="act({type:'select',offerId:offer.id})">Chọn dịch vụ<ArrowRight :size="16" /></button><button :disabled="busy" @click="act({type:'rejectOffer',offerId:offer.id})">Bỏ qua</button></div>
            </article>
          </section>
        </section>
      </template>
      <template v-else-if="waitingCard">
        <section class="waiting-state" :aria-label="waitingCard.status === 'REJECTED' ? 'Dịch vụ từ chối yêu cầu' : waitingCard.status === 'EXPIRED' ? 'Dịch vụ chưa phản hồi' : 'Đang kết nối với phương tiện'">
          <div v-if="waitingCard.requirement" class="waiting-intent"><h3 class="detail-label">Nội dung yêu cầu</h3><p class="request-content" tabindex="0" aria-label="Nội dung yêu cầu, cuộn để xem khi dài">{{waitingCard.requirement}}</p></div>
          <section class="request-map-details"><h3>{{waitingCard.requestKind==='ASSISTANCE'?'Điểm đến hỗ trợ':'Điểm đón'}}</h3><p>{{detailAddress || 'Vị trí bạn đã chọn trên bản đồ'}}</p><button type="button" class="text-button" @click="emit('focus-meeting',waitingCard.pickup)"><MapPin :size="18"/>Xem trên bản đồ</button></section>
          <div class="connection-signal" :class="{'is-expired': waitingCard.status !== 'PENDING_ACCEPTANCE'}" aria-hidden="true">
            <span class="signal-end"><UserRound :size="28" /></span>
            <span class="signal-line"><i></i><i></i><i></i></span>
            <span class="signal-end"><component :is="waitingCard.requestKind==='ASSISTANCE'?Wrench:Car" :size="28" /></span>
          </div>
          <template v-if="waitingCard.status === 'REJECTED'">
            <h3>{{ serviceName(waitingCard.serviceId) }} đã từ chối yêu cầu</h3>
            <div class="rejection-copy" role="status"><h4>Lý do từ chối</h4><p>{{ waitingCard.rejectionReason || 'Yêu cầu cũ chưa có lý do từ chối được lưu.' }}</p></div>
          </template>
          <template v-else-if="waitingCard.status === 'EXPIRED'">
            <h3 role="status">Không nhận được phản hồi</h3>
            <p class="muted">{{ serviceName(waitingCard.serviceId) }} chưa phản hồi trong thời gian chờ.</p>
          </template>
          <template v-else>
            <h3>{{ waitingCard.requestKind==='ASSISTANCE' ? "Đang chờ người hỗ trợ phản hồi" : "Đang chờ tài xế phản hồi" }}</h3>
            <p class="muted">{{ serviceName(waitingCard.serviceId) }}</p>
            <div class="waiting-clock" role="timer" aria-label="Thời gian chờ phản hồi"><Clock :size="16" /><span>{{ timeLeft(waitingCard.expiresAt) }}</span></div>
            <p v-if="!seconds(waitingCard.expiresAt)" class="muted" role="status">Đang kiểm tra phản hồi…</p>
          </template>
        </section>
      </template>
      <template v-else>
        <div v-if="!visibleRequests.length" class="empty">
          <Bell :size="28" aria-hidden="true" />
          <h3>{{ mine.length ? 'Chưa có yêu cầu gần bạn' : 'Chưa có yêu cầu đang chờ' }}</h3>
          <p>{{ mine.length ? 'Yêu cầu phù hợp trong radar sẽ xuất hiện tại đây.' : 'Chọn dịch vụ trên bản đồ hoặc tạo yêu cầu mới.' }}</p>
        </div>
        <article
          v-for="r in visibleRequests"
          :key="r.id"
          class="request-card"
          :data-request-id="r.id"
        >
          <div class="request-meta">
            <span class="request-kind"><component :is="r.serviceId ? serviceIcon(r.serviceId) : Bell" :size="16" />{{ r.serviceId ? 'Yêu cầu trực tiếp' : 'Khách đang cần' }}</span>
            <span v-if="pending(r)" class="deadline" :class="{ urgent: seconds(r.expiresAt) <= 30 }" role="timer" aria-label="Thời gian chờ phản hồi"><Clock :size="14" />{{ timeLeft(r.expiresAt) }}</span>
            <span v-else class="status">{{ labels[r.status] }}</span>
          </div>
          <h3 v-if="!detailRequest" class="request-title">{{ requestTypeName(r) }}</h3>
          <h3 v-else class="detail-label">{{r.requestKind==='ASSISTANCE'?'Sự cố cần hỗ trợ':'Nội dung yêu cầu'}}</h3>
          <p v-if="r.requirement" class="request-content" tabindex="0" aria-label="Nội dung yêu cầu, cuộn để xem khi dài">{{ r.requirement }}</p>
          <section v-if="detailRequest" class="request-map-details" aria-label="Vị trí và đường đi">
            <h3>{{r.requestKind==='ASSISTANCE'?'Điểm đến hỗ trợ':'Vị trí yêu cầu'}}</h3>
            <label v-if="detailRouteServices.length>1">Xuất phát từ<select v-model="detailRouteServiceId"><option v-for="service in detailRouteServices" :key="service.id" :value="service.id">{{service.name}}</option></select></label>
            <p v-if="detailRouting" role="status">Đang tính đường đến yêu cầu…</p>
            <div v-else-if="detailRoute" class="detail-route-facts"><strong>{{detailRoute.durationText}}</strong><span>{{detailRoute.distanceText}} · {{detailRouteOrigin}}</span></div>
            <p>{{detailAddress || 'Vị trí khách đã chọn trên bản đồ'}}</p>
            <p v-if="detailRouteError" role="status" class="muted">{{detailRouteError}}</p>
            <button v-if="pending(r) && r.customerId!==me" type="button" class="text-button" :disabled="detailRouting" @click="() => void loadDetailRoute(true)">Tính lại đường đi</button>
          </section>
          <button class="request-location text-button" @click="emit('focus-meeting', r.pickup)"><MapPin :size="18" />{{ r.requestKind==='ASSISTANCE' ? 'Xem điểm đến hỗ trợ' : r.serviceId ? 'Xem điểm đón' : 'Xem vị trí yêu cầu' }}</button>
          <p v-if="pending(r) && !seconds(r.expiresAt)" class="muted" role="status">Đang kiểm tra kết quả yêu cầu…</p>
          <ConnectionRequestActions v-if="!detailRequest" :request="r" :actor-id="me || ''" :busy="busy" :provider="provider(r)" :services="canOfferServices(r)" :offers="offers(r)" :seconds="seconds" :action="act" :radar-km="props.radarKm ?? 5"/>
          <div v-for="o in offers(r)" :key="o.id" class="offer" :class="{'is-own-offer':r.customerId!==me}">
            <strong v-if="r.customerId === me || eligibleServices(r).length > 1">{{ serviceName(o.serviceId) }}</strong>
            <p v-if="['PENDING_OFFERS','ACCEPTED'].includes(r.status) && serviceNotice(o.serviceId)">{{serviceNotice(o.serviceId)}}</p><p><CheckCircle2 v-if="o.status==='PENDING' && r.customerId!==me" :size="20" class="offer-sent-icon" aria-hidden="true" />
              {{
                o.status === "ACCEPTED"
                  ? "Đề nghị đã được chọn"
                  : o.status === "REJECTED"
                    ? "Khách đã bỏ qua"
                    : o.status === "EXPIRED"
                      ? "Đề nghị đã hết hạn"
                      : o.status === "PENDING" && r.customerId !== me ? "Đã gửi đề nghị" : (labels[o.status] ?? o.status)
              }}<span v-if="o.status === 'PENDING' && (r.customerId === me || o.expiresAt < r.expiresAt)">
                · {{ timeLeft(Math.min(o.expiresAt, r.expiresAt)) }}</span
              >
            </p>
            <div
              v-if="o.status === 'PENDING' && r.status === 'PENDING_OFFERS' && r.customerId===me"
              class="actions"
            >
              <template v-if="r.customerId === me"
                ><button
                  class="primary"
                  :disabled="
                    busy || !seconds(Math.min(o.expiresAt, r.expiresAt))
                  "
                  @click="act({ type: 'select', offerId: o.id })"
                >
                  Chọn phương tiện</button
                ><button
                  :disabled="busy"
                  @click="act({ type: 'rejectOffer', offerId: o.id })"
                >
                  Bỏ qua
                </button></template
              ><button
                v-else
                :disabled="busy"
                @click="act({ type: 'withdrawOffer', offerId: o.id })"
              >
                Rút đề nghị
              </button>
            </div>
          </div>
          <ConnectionFeedback v-if="r.status==='COMPLETED' && (r.customerId===auth.user?.id || provider(r))"
            :key="r.id" :source-id="r.id" source-kind="REQUEST" :customer="r.customerId===auth.user?.id" />
          <p v-if="r.status === 'COMPLETED'" class="notice">
            Hai bên đã xác nhận gặp nhau. Chia sẻ vị trí riêng đã kết thúc.
          </p>
          <section v-if="r.status === 'CANCELLED'" class="termination-banner is-cancelled" role="status" aria-label="Thông tin hủy yêu cầu">
            <div class="termination-head">
              <strong>Thông tin hủy yêu cầu</strong>
              <span class="termination-stage">{{ cancellationStageLabel(r) }}</span>
            </div>
            <p><b>Người hủy:</b> {{ cancellationActorLabel(r) }}</p>
            <p><b>Lý do hủy:</b> {{ cancellationReasonLabel(r) }}</p>
            <p v-if="cancellationOf(r)?.at || r.cancelledAt" class="termination-time"><b>Thời điểm:</b> {{ terminationTimeLabel(cancellationOf(r)?.at || r.cancelledAt) }}</p>
          </section>
          <section v-else-if="r.status === 'REJECTED'" class="termination-banner is-rejected" role="status" aria-label="Thông tin từ chối yêu cầu">
            <div class="termination-head">
              <strong>Dịch vụ đã từ chối yêu cầu</strong>
              <span class="termination-stage">Từ chối trước khi kết nối</span>
            </div>
            <p><b>Đơn vị từ chối:</b> {{ r.serviceId ? serviceName(r.serviceId) : 'Nhà cung cấp dịch vụ' }}</p>
            <p><b>Lý do từ chối:</b> {{ r.rejectionReason || 'Nhà cung cấp chưa thể nhận yêu cầu này.' }}</p>
            <p v-if="r.rejectedAt" class="termination-time"><b>Thời điểm:</b> {{ terminationTimeLabel(r.rejectedAt) }}</p>
          </section>
          <section v-else-if="r.status === 'EXPIRED'" class="termination-banner is-expired" role="status" aria-label="Thông tin hết hạn yêu cầu">
            <div class="termination-head">
              <strong>Yêu cầu đã hết hạn</strong>
              <span class="termination-stage">Hết thời gian chờ phản hồi</span>
            </div>
            <p><b>Nguyên nhân:</b> {{ r.serviceId ? `${serviceName(r.serviceId)} chưa phản hồi trong thời hạn cho phép.` : 'Chưa có nhà cung cấp nào được chọn trước khi hết thời gian công khai.' }}</p>
          </section>
          <p v-if="['EXPIRED', 'REJECTED'].includes(r.status)">
            {{r.requestKind==='ASSISTANCE'?'Chưa kết nối thành công. Bạn có thể chọn dịch vụ hỗ trợ khác.':'Chưa ghép nối thành công. Bạn có thể chọn dịch vụ khác hoặc tìm phương tiện mới.'}}
          </p>
        </article>
      </template>
    </div>
    <footer v-if="auth.isAuthenticated" class="booking-footer">
      <template v-if="['booking','request'].includes(view)">
        <p v-if="unavailableReason" id="booking-unavailable" role="status" class="booking-unavailable">{{ unavailableReason }}</p>
        <button
          class="primary full"
          :disabled="busy || !readyToReview"
          :aria-describedby="unavailableReason ? 'booking-unavailable' : undefined"
          @click="create"
        >
          {{ busy ? "Đang gửi yêu cầu…" : view === "request" ? (editingRequestId ? "Lưu thay đổi" : "Công khai yêu cầu") : (isAssistanceRequest ? "Gửi yêu cầu hỗ trợ" : "Đặt phương tiện") }}
        </button>
      </template>
      <div v-else-if="ownPublicRequest" class="footer-actions"><button :disabled="busy" @click="cancelPending(ownPublicRequest)">Hủy yêu cầu</button><button class="primary" :disabled="busy" @click="editPublicRequest(ownPublicRequest)"><Pencil :size="16"/>Chỉnh sửa</button></div>
      <template v-else-if="waitingCard"><button v-if="waitingCard.status==='PENDING_ACCEPTANCE'" class="full" :disabled="busy" @click="cancelPending(waitingCard)">Hủy yêu cầu</button><button v-else class="primary full" :disabled="busy || retrying" @click="retryRequest(waitingCard)"><RotateCcw :size="18"/>{{busy || retrying?'Đang gửi…':'Đặt lại'}}</button></template>
      <ConnectionRequestActions v-else-if="detailRequest && pending(detailRequest)" :request="detailRequest" :actor-id="me || ''" :busy="busy" :provider="provider(detailRequest)" :services="canOfferServices(detailRequest)" :offers="offers(detailRequest)" :seconds="seconds" :action="act" :radar-km="props.radarKm ?? 5"/>
      <p v-else class="footer-note">{{view==='catalog'?'Chọn dịch vụ để tiếp tục.':'Thông tin được cập nhật theo trạng thái yêu cầu.'}}</p>
    </footer>
  </aside>
</template>
<style scoped>
.feedback-link{display:inline-block;padding:12px 0;font-size:13px;color:var(--color-primary-ink);font-weight:600}
.route-failure { padding:16px; margin-bottom:16px; background:var(--bg-surface-subtle); border-radius:var(--radius-md); font-size:14px; line-height:1.5; }
.route-failure button { margin-top:8px; min-height:44px; padding:8px 16px; background:var(--bg-surface); border-radius:var(--radius-sm); }
.connection-launch {
  position: absolute;
  right: 24px;
  bottom: 32px;
  z-index: 40;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border-radius: var(--radius-md);
  background: var(--bg-surface);
  color: var(--text-main);
  box-shadow: var(--shadow-dropdown);
  cursor: pointer;
}
.connection-launch b {
  background: var(--color-primary);
  color: white;
  border-radius: var(--radius-sm);
  padding: 4px 8px;
}
.connection-panel {
  position: absolute;
  z-index: 45;
  left: 16px;
  top: 144px;
  bottom: 24px;
  width: min(384px, calc(100vw - 32px));
  display: flex;
  flex-direction: column;
  background: var(--bg-surface);
  color: var(--text-main);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-dropdown);
  overflow: hidden;
}
header {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 16px;
  border-bottom: 1px solid var(--border-subtle);
}
h2 {
  font-size: 18px;
  font-weight: 600;
}
h3 {
  font-size: 15px;
  font-weight: 600;
}
.eyebrow {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--color-primary);
  font-weight: 600;
}
.panel-body {
  padding: 16px;
  overflow-y: auto;
  flex: 1;
}
p {
  font-size: 14px;
  margin: 8px 0;
}
p svg {
  display: inline-block;
  vertical-align: middle;
}
.muted,
small {
  color: var(--text-muted);
  font-size: 12px;
}
.error,
.danger {
  color: var(--color-danger, #ef4444);
}
.notice {
  color: var(--color-primary);
}
button,
.button {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  background: var(--bg-surface-subtle);
  font-size: 14px;
  cursor: pointer;
}
button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.primary {
  background: var(--color-primary);
  color: white;
}
.full {
  width: 100%;
  margin-top: 16px;
}
.icon {
  padding: 8px;
  background: transparent;
}
.actions,
.mode {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 12px 0;
}
.mode button {
  flex: 1;
}
.mode button[aria-pressed="true"] {
  background: var(--color-primary);
  color: white;
}
label {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 14px;
  margin: 12px 0;
}
input,
select,
textarea {
  background: var(--bg-app);
  border: 1px solid var(--border-subtle);
  color: var(--text-main);
  padding: 12px;
  border-radius: var(--radius-sm);
  width: 100%;
}
.check {
  flex-direction: row;
  align-items: center;
}
.check input {
  width: auto;
}
.journey,
.summary {
  padding: 16px;
  background: var(--bg-surface-subtle);
  border-radius: var(--radius-md);
  margin: 16px 0;
}
.journey button {
  display: flex;
  width: 100%;
  justify-content: start;
  text-align: left;
  background: var(--bg-surface);
  margin: 8px 0;
}
.journey small {
  display: block;
}
.section-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.status {
  font-size: 12px;
  color: var(--color-primary);
}
.request-card {
  padding: 16px 0;
  border-top: 1px solid var(--border-subtle);
}
.offer {
  padding: 12px;
  background: var(--bg-surface-subtle);
  border-radius: var(--radius-sm);
  margin: 12px 0;
}
.text-button {
  background: transparent;
  padding: 8px 0;
}
.empty {
  padding: 24px 0;
  color: var(--text-muted);
}
@media (max-width: 640px) {
  .connection-panel {
    right: 12px;
    left: 12px;
    top: auto;
    bottom: 16px;
    width: auto;
    max-height: 55dvh;
  }
  .connection-launch {
    right: 16px;
    bottom: 24px;
  }
}

.incoming-notification {
  position: absolute;
  right: 24px;
  top: 144px;
  z-index: 50;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  text-align: left;
  max-width: calc(100vw - 32px);
  background: var(--bg-surface);
  color: var(--text-main);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-card);
}
.incoming-notification strong,
.incoming-notification small {
  display: block;
}
.incoming-notification strong {
  font-size: 14px;
}
.incoming-notification small {
  margin-top: 4px;
}


button:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
@media (max-width: 640px) {
  .incoming-notification {
    top: 144px;
    left: 16px;
    right: 16px;
  }
}
</style>

<style scoped>
.rejection-copy { padding:16px; margin:16px 0; background:var(--bg-surface-subtle); border-radius:var(--radius-md); text-align:left; overflow-wrap:anywhere; white-space:pre-wrap; }.rejection-copy h4 { font-size:14px; margin-bottom:8px; }
.public-request-summary h3 { font-size:24px; line-height:1.4; margin:0 0 16px; }.public-request-content { font-size:18px; line-height:1.6; white-space:pre-wrap; overflow-wrap:anywhere; margin-bottom:24px; }.request-detail-button { display:flex; flex-direction:column; align-items:flex-start; gap:8px; padding:16px; text-align:left; background:var(--bg-surface-subtle); }.request-detail-button span { font-size:14px; color:var(--text-muted); }.public-request-actions { display:flex; gap:12px; margin-top:16px; }.request-offer-list { margin-top:24px; }
.request-options { display:grid; gap:8px; margin:16px 0; }.request-options button { display:flex; align-items:center; justify-content:space-between; width:100%; min-height:48px; padding:12px 16px; background:var(--bg-surface-subtle); border-radius:var(--radius-sm); text-align:left; }
.route-failure { padding:16px; margin-bottom:16px; background:var(--bg-surface-subtle); border-radius:var(--radius-md); font-size:14px; line-height:1.5; }
.route-failure button { margin-top:8px; min-height:44px; padding:8px 16px; background:var(--bg-surface); border-radius:var(--radius-sm); }
.booking-service { margin-bottom: 16px; }
.booking-cover { width: 100%; height: 128px; object-fit: cover; border-radius: var(--radius-md); margin-bottom: 12px; }
.booking-identity { display: flex; gap: 12px; align-items: center; }
.booking-identity h3 { font-size: 18px; line-height: 1.4; }
.booking-avatar { width: 56px; height: 56px; flex-shrink: 0; object-fit: cover; border-radius: var(--radius-md); }
.avatar-empty { display: grid; place-items: center; background: var(--bg-surface-subtle); color: var(--color-primary); }
.service-phone { display: inline-flex; align-items: center; }
.service-phone { color: var(--text-main); font-size: 14px; min-height: 44px; }
.availability { color: var(--color-primary); }
.route-preview { padding: 16px 0; border-top: 1px solid var(--border-subtle); }
.route-preview p { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.route-preview strong { margin-left: auto; font-size: 12px; }
.journey { margin: 16px 0; padding: 8px; }
.journey button { min-height: 56px; }
.booking-footer { padding: 12px 16px; background: var(--bg-surface); border-top: 1px solid var(--border-subtle); }
.booking-footer .full { margin-top: 0; min-height: 48px; }
</style>

<style scoped>
.request-options { display:grid; gap:8px; margin:16px 0; }.request-options button { display:flex; align-items:center; justify-content:space-between; width:100%; min-height:48px; padding:12px 16px; background:var(--bg-surface-subtle); border-radius:var(--radius-sm); text-align:left; }
.route-failure { padding:16px; margin-bottom:16px; background:var(--bg-surface-subtle); border-radius:var(--radius-md); font-size:14px; line-height:1.5; }
.route-failure button { margin-top:8px; min-height:44px; padding:8px 16px; background:var(--bg-surface); border-radius:var(--radius-sm); }
.waiting-state { padding: 24px 0; text-align: center; }
.connection-signal { display: flex; align-items: center; gap: 16px; margin: 16px 0 32px; color: var(--color-primary); }
.signal-end { color: var(--text-main); display: grid; place-items: center; width: 64px; height: 64px; flex-shrink: 0; border-radius: var(--radius-md); background: var(--bg-surface-subtle); }
.signal-line { position: relative; flex: 1; height: 2px; background: var(--border-subtle); overflow: hidden; }
.signal-line i { position: absolute; top: 0; left: 0; width: 24px; height: 2px; background: var(--color-primary); animation: connection-pulse 1.8s linear infinite; }
.signal-line i:nth-child(2) { animation-delay: -.6s; }
.signal-line i:nth-child(3) { animation-delay: -1.2s; }
@keyframes connection-pulse { from { left: -24px; } to { left: 100%; } }
.is-expired, .is-expired .signal-end { color: var(--text-muted); }
.is-expired .signal-line i { display: none; }
.waiting-state h3 { font-size: 18px; }
.waiting-state .muted { font-size: 14px; line-height: 1.6; }
.waiting-clock { display: flex; justify-content: center; align-items: center; gap: 8px; margin: 32px 0; }
.waiting-clock strong { font-size: 40px; line-height: 1; font-variant-numeric: tabular-nums; }
.waiting-clock span { font-size: 14px; color: var(--text-muted); }
.waiting-state button { min-height: 48px; }
@media (prefers-reduced-motion: reduce) { .signal-line i { animation: none; left: 40%; } }
</style>

<style scoped>
.request-options { display:grid; gap:8px; margin:16px 0; }.request-options button { display:flex; align-items:center; justify-content:space-between; width:100%; min-height:48px; padding:12px 16px; background:var(--bg-surface-subtle); border-radius:var(--radius-sm); text-align:left; }
.route-failure { padding:16px; margin-bottom:16px; background:var(--bg-surface-subtle); border-radius:var(--radius-md); font-size:14px; line-height:1.5; }
.route-failure button { margin-top:8px; min-height:44px; padding:8px 16px; background:var(--bg-surface); border-radius:var(--radius-sm); }
.booking-service { margin: -16px -16px 12px; }
.booking-cover { width: 100%; height: 112px; margin: 0; border-radius: 0; overflow: hidden; background: var(--bg-surface-subtle); display: grid; place-items: center; color: var(--text-muted); }
.booking-cover img { width: 100%; height: 112px; min-height: 0; object-fit: cover; display: block; }
.booking-identity { position: relative; align-items: flex-start; gap: 12px; padding: 16px 16px 0; }
.booking-identity.with-cover { margin-top: -24px; }
.booking-identity.with-cover .booking-provider { padding-top: 16px; }
.booking-provider { min-width: 0; overflow-wrap: anywhere; }
.booking-avatar { width: 80px; height: 80px; border-radius: var(--radius-full); border: 4px solid var(--bg-surface); box-shadow: var(--shadow-card); }
.booking-identity h3 { font-size: 18px; }
.booking-provider .availability { margin: 4px 0 0; }
.pickup-row { display: flex; gap: 12px; align-items: center; margin: 16px 0; }
.pickup-select { flex-direction: column; width: 96px; min-height: 72px; flex-shrink: 0; color: var(--text-main); }
.pickup-select span { font-size: 12px; }
.pickup-value { min-width: 0; }
.pickup-value small { font-size: 14px; }
.pickup-value p { margin: 4px 0; font-weight: 600; overflow-wrap: anywhere; }
.route-preview { background: var(--bg-surface-subtle); border: 0; border-radius: var(--radius-md); padding: 16px; margin: 16px 0; }
.route-preview h3 { font-size: 18px; margin-bottom: 16px; }
.route-preview p { align-items: flex-start; margin: 16px 0; }
.route-preview strong { display: block; margin: 0; width: 100%; font-size: 22px; font-weight: 700; color: var(--text-main); }
.route-preview small { display: block; line-height: 1.6; }
.booking-unavailable { color: var(--text-main); font-size: 14px; line-height: 1.5; margin: 0 0 12px; }
</style>

<style scoped>
.request-card { padding:24px 0; }
.request-card:first-child { border-top:0; padding-top:0; }
.request-meta { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:16px; }
.request-kind, .deadline { display:inline-flex; align-items:center; gap:8px; font-size:12px; color:var(--text-muted); }
.deadline { padding:4px 8px; background:var(--bg-surface-subtle); border-radius:var(--radius-sm); font-variant-numeric:tabular-nums; }
.deadline.urgent { color:var(--color-accent); }
.request-title { font-size:24px; line-height:1.3; margin:0 0 12px; }
.request-content { font-size:18px; line-height:1.5; margin:0 0 16px; white-space:pre-wrap; overflow-wrap:anywhere; }
.request-location { display:flex; align-items:center; gap:8px; color:var(--text-muted); margin-bottom:16px; }
.request-card > .actions > .primary { flex:1; min-height:48px; }
.empty { display:grid; gap:12px; text-align:center; justify-items:center; padding:32px 0; }
.empty h3 { color:var(--text-main); font-size:18px; }
.empty p { line-height:1.5; margin:0; }
.waiting-clock { margin:24px 0; }
</style>

<style scoped>
.panel-header{align-items:center;flex:none;gap:12px;min-height:88px}.panel-header>.icon{min-width:44px;min-height:44px}
.panel-heading-copy{flex:1;min-width:0}.panel-heading-copy h2{font-size:20px;line-height:1.35;font-weight:700;overflow-wrap:anywhere;margin:0}.panel-context{font-size:13px;line-height:1.5;color:var(--text-muted);margin:5px 0 0}
.panel-body{min-height:0;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--border-subtle) transparent;padding:20px}
.booking-footer{flex:none;padding:16px 20px;max-height:45%;overflow-y:auto}.footer-actions{display:flex;gap:10px}.footer-actions>button{flex:1;min-height:48px}.footer-note{font-size:12px;line-height:1.5;margin:0;color:var(--text-muted)}
.provider-facts{display:grid;gap:8px;padding-bottom:18px;margin-bottom:20px;border-bottom:1px solid var(--border-subtle);font-size:14px}.provider-facts .availability{display:flex;align-items:center;gap:7px}.provider-facts a{color:var(--text-main);text-decoration:underline;text-underline-offset:4px;min-height:32px;display:flex;align-items:center}
.detail-label{font-size:13px;font-weight:650;color:var(--text-muted);margin:24px 0 10px}.request-card{border:0;padding:0}.request-content,.public-request-content{padding:12px 14px;background:var(--bg-surface-subtle);border-radius:12px;font-size:14px;font-weight:400;line-height:1.6;overflow-wrap:anywhere;white-space:pre-wrap;margin:0 0 24px;max-height:168px;overflow-y:auto;overscroll-behavior:contain}
.request-map-details{margin-top:24px;padding-top:20px;border-top:1px solid var(--border-subtle)}.request-map-details h3{font-size:14px;line-height:1.5}.request-map-details>p{line-height:1.6;overflow-wrap:anywhere}.detail-route-facts{display:flex;align-items:baseline;flex-wrap:wrap;gap:8px;margin:16px 0;padding:16px;background:var(--color-primary-subtle,var(--bg-surface-subtle));border-radius:12px}.detail-route-facts strong{font-size:24px;line-height:1.3}.detail-route-facts span{font-size:13px}.request-location{min-height:44px}
.requirement-field textarea{resize:vertical;min-height:110px;line-height:1.6}.booking-footer .full{min-height:48px;margin-top:0}
.termination-banner{margin:16px 0;padding:14px 16px;border-radius:12px;border:1px solid #f5c2bf;border-left:4px solid #c62828;background:#fdf2f2;display:grid;gap:6px}
.termination-banner.is-expired{border-color:#f6d49c;border-left-color:#b45309;background:#fff8eb}
.termination-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:2px}
.termination-head strong{font-size:14px;color:#8e1b1b}
.termination-banner.is-expired .termination-head strong{color:#854d0e}
.termination-stage{font-size:11px;font-weight:650;padding:3px 8px;border-radius:6px;background:rgba(198,40,40,.1);color:#8e1b1b}
.termination-banner.is-expired .termination-stage{background:rgba(180,83,9,.12);color:#854d0e}
.termination-banner p{margin:0;font-size:13px;line-height:1.55;color:var(--text-main);white-space:pre-wrap;overflow-wrap:anywhere}
.termination-time{font-size:12px;color:var(--text-muted)!important}
:global(.dark) .termination-banner{background:#3c1f21;border-color:#7c3a3e;border-left-color:#f87171}
:global(.dark) .termination-banner.is-expired{background:#3a2d17;border-color:#7b5c25;border-left-color:#fbbf24}
:global(.dark) .termination-head strong,:global(.dark) .termination-stage{color:#fecaca}
:global(.dark) .termination-banner.is-expired .termination-head strong,:global(.dark) .termination-banner.is-expired .termination-stage{color:#fde68a}
.panel-body :is(input,select,textarea)[aria-invalid="true"]{border-color:var(--color-danger,#ef4444)!important;box-shadow:0 0 0 2px rgba(239,68,68,.2)}
</style>

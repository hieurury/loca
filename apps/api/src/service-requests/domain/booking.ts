import { randomUUID, createHash } from 'node:crypto';

export type RequestStatus = 'PENDING_ACCEPTANCE' | 'PENDING_OFFERS' | 'ACCEPTED' | 'COMPLETED' | 'REJECTED' | 'CANCELLED' | 'EXPIRED';
export type OfferStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN' | 'EXPIRED' | 'INVALIDATED';
export interface Point { lat: number; lng: number }
export interface BookingRequest {
  id: string; customerId: string; serviceTypeId?: string; categoryId?: string; serviceId: string | null;
  status: RequestStatus; pickup: Point; destination: Point | null;
  requestKind?: 'ASSISTANCE';
  rejectionReason?: string; rejectedAt?: number;
  cancelledBy?: string; cancelledAfterMatching?: boolean; cancellationReason?: string;
  progress?: 'ARRIVED' | 'READY'; progressAt?: number;
  requirement?: string;
  createdAt: number; expiresAt: number; cancelledAt: number | null;
}
export interface Offer { id: string; requestId: string; serviceId: string; status: OfferStatus; createdAt: number; expiresAt: number }
export interface BookingMessage { id: string; actorId: string; text: string; at: number }
export interface Booking { requestId: string; offerId: string | null; acceptedAt: number; customerConfirmedAt: number | null; providerConfirmedAt: number | null; completedAt: number | null; messages?: BookingMessage[] }
export interface ServiceCapacity { operatingStatus?:string;categorySlug?:string; publicEnabled?:boolean; enabledModules?:string[]; name?: string; id: string; ownerId: string; serviceTypeId: string; categoryId?: string; eligible: boolean; enabled: boolean; available: boolean; point?: Point | null; limit: number; occupied: string[] }
export interface Cancellation { requestId: string; actorId: string; at: number; reason: string; afterMatching: boolean }
export interface BookingState {
  requests: Record<string, BookingRequest>; offers: Record<string, Offer>; bookings: Record<string, Booking>;
  services: Record<string, ServiceCapacity>; cancellations: Record<string, Cancellation>;
  commands: Record<string, { payload: string; result: unknown }>;
  positions: Record<string, Record<string, { point: Point; at: number }>>;
}
export interface BookingPolicy { directSeconds: number; publicDefaultSeconds: number; publicMinSeconds: number; publicMaxSeconds: number; offerSeconds: number; violationThreshold: number; violationWindowDays: number; restrictionMinutes: number }
export const DEFAULT_POLICY: BookingPolicy = { directSeconds: 30, publicDefaultSeconds: 300, publicMinSeconds: 60, publicMaxSeconds: 900, offerSeconds: 60, violationThreshold: 3, violationWindowDays: 7, restrictionMinutes: 15 };
export function validBookingPolicy(p: BookingPolicy): boolean {
 const bounds: Record<keyof BookingPolicy,[number,number]> = {directSeconds:[1,3600],publicDefaultSeconds:[1,86400],publicMinSeconds:[1,86400],publicMaxSeconds:[1,86400],offerSeconds:[1,3600],violationThreshold:[1,100],violationWindowDays:[1,365],restrictionMinutes:[1,10080]};
 return Object.entries(bounds).every(([key,[min,max]])=>Number.isInteger(p[key as keyof BookingPolicy])&&p[key as keyof BookingPolicy]>=min&&p[key as keyof BookingPolicy]<=max)&&p.publicMinSeconds<=p.publicDefaultSeconds&&p.publicDefaultSeconds<=p.publicMaxSeconds;
}
export const emptyBookingState = (): BookingState => ({ requests: {}, offers: {}, bookings: {}, services: {}, cancellations: {}, commands: {}, positions: {} });
export class BookingError extends Error {
  constructor(readonly code: 'FORBIDDEN' | 'NOT_FOUND' | 'INVALID' | 'CONFLICT' | 'EXPIRED', message: string) { super(message); }
}
export const MEETING_PROXIMITY_METERS = 100;
const INVALID_PROXIMITY_MESSAGE =
  'Hệ thống xác nhận vị trí hiện tại của bạn không hợp lệ để hoàn thành thao tác này.';
export function requiredProgressForRequest(
  r: Pick<BookingRequest, 'requestKind'>,
  s: Pick<ServiceCapacity, 'categorySlug'> | null | undefined,
): 'READY' | 'ARRIVED' | null {
  if (s?.categorySlug === 'an-uong') return 'READY';
  if (
    r.requestKind === 'ASSISTANCE' ||
    (s?.categorySlug !== undefined &&
      ['di-chuyen', 'van-tai', 'di-chuyen-van-tai', 'sua-chua-cuu-ho'].includes(s.categorySlug))
  ) {
    return 'ARRIVED';
  }
  return null;
}
export function haversineMeters(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(Math.min(1, h)));
}
function fail(code: BookingError['code'], message: string): never { throw new BookingError(code, message); }
function point(p: Point) {
  if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lng) || p.lat < -90 || p.lat > 90 || p.lng < -180 || p.lng > 180) fail('INVALID', 'Tọa độ không hợp lệ');
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => JSON.stringify(k) + ':' + canonical(v)).join(',') + '}';
  return JSON.stringify(value) ?? 'null';
}
export type BookingCommand =
  | { type: 'create'; requestKind?: 'ASSISTANCE'; serviceId?: string; serviceTypeId?: string; categoryId?: string; pickup: Point; destination?: Point; durationSeconds?: number; requirement?: string }
  | { type: 'edit'; requestId:string; requirement:string; pickup:Point; destination?:Point|null; durationSeconds:number }
  | { type: 'offer'; requestId: string; serviceId: string; radarKm?: number }
  | { type: 'accept'; requestId: string }
  | { type: 'select'; offerId: string }
  | { type: 'reject'; requestId: string; reason: string }
  | { type: 'rejectOffer' | 'withdrawOffer'; offerId: string }
  | { type: 'cancel'; requestId: string; reason?: string; expectedStatus: RequestStatus }
  | { type: 'progress'; requestId: string; progress: 'ARRIVED' | 'READY'; expectedStatus: 'ACCEPTED'; point?: Point }
  | { type: 'confirm'; requestId: string; point?: Point }
  | { type: 'position'; requestId: string; point: Point; source?: 'gps' | 'simulation' }
  | { type: 'stopPosition'; requestId: string }
  | { type: 'message'; requestId: string; text: string }
  | { type: 'ready'; serviceId: string };

/** Execute inside a durable serializable transaction. The caller must discard the draft on failure. */
export function executeBooking(state: BookingState, actorId: string, key: string, cmd: BookingCommand, now: number, policy: BookingPolicy = DEFAULT_POLICY): unknown {
  if (!actorId) fail('FORBIDDEN', 'Cần đăng nhập');
  if (!/^[a-zA-Z0-9_-]{8,100}$/.test(key)) fail('INVALID', 'Mã thao tác không hợp lệ');
  if (!Number.isFinite(now)) fail('INVALID', 'Thời gian không hợp lệ');
  const identity = actorId + ':' + key, payload = createHash('sha256').update(canonical(cmd)).digest('hex'), previous = state.commands[identity];
  if (previous) {
    if (previous.payload !== payload) fail('CONFLICT', 'Mã thao tác đã dùng cho nội dung khác');
    return structuredClone(previous.result);
  }
  const request = (id: string) => state.requests[id] ?? fail('NOT_FOUND', 'Không có yêu cầu');
  const offer = (id: string) => state.offers[id] ?? fail('NOT_FOUND', 'Không có đề nghị');
  const service = (id: string) => state.services[id] ?? fail('NOT_FOUND', 'Không có dịch vụ');
  const pending = (r: BookingRequest) => ['PENDING_ACCEPTANCE', 'PENDING_OFFERS'].includes(r.status);
  const live = (r: BookingRequest) => {
    if (!pending(r)) fail('CONFLICT', 'Yêu cầu đã được xử lý');
    if (now >= r.expiresAt) fail('EXPIRED', 'Yêu cầu đã hết hạn');
  };
  const owner = (s: ServiceCapacity) => { if (s.ownerId !== actorId) fail('FORBIDDEN', 'Không có quyền với dịch vụ'); };
  const customer = (r: BookingRequest) => { if (r.customerId !== actorId) fail('FORBIDDEN', 'Không có quyền với yêu cầu'); };
  const participant = (r: BookingRequest) => {
    if (r.customerId !== actorId && (!r.serviceId || service(r.serviceId).ownerId !== actorId)) fail('FORBIDDEN', 'Không thuộc phiên kết nối');
  };
  const eligible = (s: ServiceCapacity, categoryRequest=false) => {
    if (!s.eligible || !(categoryRequest ? s.publicEnabled : s.enabled && s.operatingStatus !== 'BUSY') || !s.available) fail('CONFLICT', 'Dịch vụ không nhận yêu cầu');
    if (s.categorySlug !== 'an-uong' && (!Number.isInteger(s.limit) || s.limit < 1 || s.occupied.length >= s.limit)) fail('CONFLICT', 'Dịch vụ đã hết khả năng tiếp nhận');
  };
  const invalidate = (r: BookingRequest, winner?: string) => {
    for (const o of Object.values(state.offers)) if (o.requestId === r.id && o.id !== winner && o.status === 'PENDING') o.status = now >= Math.min(o.expiresAt, r.expiresAt) ? 'EXPIRED' : 'INVALIDATED';
  };
  const match = (r: BookingRequest, s: ServiceCapacity, o: Offer | null) => {
    live(r); eligible(s,!!r.categoryId);
    if (r.customerId === s.ownerId) fail('FORBIDDEN', 'Không tự ghép nối với dịch vụ của mình');
    if (r.categoryId ? r.categoryId!==s.categoryId : r.serviceTypeId !== s.serviceTypeId) fail('CONFLICT', 'Dịch vụ không đúng loại yêu cầu');
    if (state.bookings[r.id]) fail('CONFLICT', 'Yêu cầu đã có kết quả ghép nối');
    r.serviceId = s.id; r.status = 'ACCEPTED'; s.occupied.push(r.id);
    if (s.categorySlug !== 'an-uong' && s.occupied.length >= s.limit && s.operatingStatus === 'AVAILABLE') s.operatingStatus = 'BUSY';
    if (o) o.status = 'ACCEPTED';
    invalidate(r, o?.id);
    const b: Booking = { requestId: r.id, offerId: o?.id ?? null, acceptedAt: now, customerConfirmedAt: null, providerConfirmedAt: null, completedAt: null };
    state.bookings[r.id] = b;
    return b;
  };
  const releaseSlot = (s: ServiceCapacity, requestId: string, restoreAvailable = true) => {
    s.occupied = s.occupied.filter(id => id !== requestId);
    if (restoreAvailable && s.categorySlug !== 'an-uong' && s.occupied.length < s.limit && (!s.operatingStatus || ['AVAILABLE', 'BUSY'].includes(s.operatingStatus))) {
      s.available = true;
      if (s.operatingStatus === 'BUSY') s.operatingStatus = 'AVAILABLE';
    }
  };
  const verifyProximity = (r: BookingRequest, actorPoint: Point | undefined, kind: 'ARRIVED' | 'CONFIRM') => {
    if (actorPoint !== undefined) point(actorPoint);
    const s = r.serviceId ? service(r.serviceId) : null;
    const isCustomer = r.customerId === actorId;
    const freshPos = (id: string): Point | null => {
      const p = state.positions[r.id]?.[id];
      return p && now - p.at <= 60_000 ? p.point : null;
    };
    let providerPoint: Point | null = s ? freshPos(s.ownerId) : null;
    if (!providerPoint && !isCustomer && actorPoint) providerPoint = actorPoint;
    if (!providerPoint && s?.point) providerPoint = s.point;
    let customerLivePoint: Point | null = freshPos(r.customerId);
    if (!customerLivePoint && isCustomer && actorPoint) customerLivePoint = actorPoint;
    if (!providerPoint) {
      fail('CONFLICT', INVALID_PROXIMITY_MESSAGE);
    }
    const minDist =
      kind === 'CONFIRM' && s?.categorySlug === 'an-uong' && customerLivePoint
        ? haversineMeters(providerPoint, customerLivePoint)
        : Math.min(
            haversineMeters(providerPoint, r.pickup),
            ...(customerLivePoint ? [haversineMeters(providerPoint, customerLivePoint)] : []),
          );
    if (minDist > MEETING_PROXIMITY_METERS) {
      fail('CONFLICT', INVALID_PROXIMITY_MESSAGE);
    }
  };
  let result: unknown;
  switch (cmd.type) {
    case 'create': {
      if(cmd.requirement!==undefined && (typeof cmd.requirement!=='string'||!cmd.requirement.trim()||cmd.requirement.length>1000))fail('INVALID','Nội dung yêu cầu phải từ 1 đến 1000 ký tự');
      point(cmd.pickup); if (cmd.destination) point(cmd.destination);
      if (cmd.requestKind === 'ASSISTANCE' && cmd.destination != null) fail('INVALID', 'Hỗ trợ kỹ thuật chỉ cần một điểm đến hỗ trợ');
      if (cmd.requestKind === 'ASSISTANCE' && !cmd.requirement?.trim()) fail('INVALID', 'Cần mô tả sự cố hoặc nội dung hỗ trợ');
      if (!cmd.serviceTypeId && !cmd.categoryId) fail('INVALID', 'Cần chọn danh mục dịch vụ');
      if(cmd.categoryId && (cmd.serviceTypeId || cmd.serviceId))fail('INVALID','Yêu cầu danh mục phải công khai, không gắn dịch vụ hoặc loại con');
      const s = cmd.serviceId ? service(cmd.serviceId) : null;
      if (s) { eligible(s); if (s.ownerId === actorId) fail('FORBIDDEN', 'Không gửi tới dịch vụ của mình'); if (s.serviceTypeId !== cmd.serviceTypeId) fail('INVALID', 'Sai loại dịch vụ'); }
      const duration = s ? policy.directSeconds : (cmd.durationSeconds ?? policy.publicDefaultSeconds);
      if (!Number.isInteger(duration) || duration <= 0 || (!s && (duration < policy.publicMinSeconds || duration > policy.publicMaxSeconds))) fail('INVALID', 'Thời hạn không hợp lệ');
      const r: BookingRequest = { id: randomUUID(), customerId: actorId, ...(cmd.requestKind ? {requestKind:cmd.requestKind}:{}), ...(cmd.categoryId?{categoryId:cmd.categoryId}:{serviceTypeId:cmd.serviceTypeId!}), serviceId: s?.id ?? null, status: s ? 'PENDING_ACCEPTANCE' : 'PENDING_OFFERS', ...(cmd.requirement?{requirement:cmd.requirement.trim()}:{}), pickup: structuredClone(cmd.pickup), destination: cmd.destination ? structuredClone(cmd.destination) : null, createdAt: now, expiresAt: now + duration * 1000, cancelledAt: null };
      state.requests[r.id] = r; result = r; break;
    }
    case 'edit': {
      const r=request(cmd.requestId);customer(r);live(r);
      if(r.status!=='PENDING_OFFERS'||r.serviceId)fail('CONFLICT','Chỉ sửa yêu cầu công khai đang chờ');
      if(typeof cmd.requirement!=='string'||!cmd.requirement.trim()||cmd.requirement.length>1000)fail('INVALID','Cần nội dung yêu cầu tối đa 1000 ký tự');
      point(cmd.pickup);
      if(![300,600,900].includes(cmd.durationSeconds)||cmd.durationSeconds<policy.publicMinSeconds||cmd.durationSeconds>policy.publicMaxSeconds||r.createdAt+cmd.durationSeconds*1000<=now)fail('INVALID','Thời hạn tính từ lúc gửi ban đầu và phải còn hiệu lực');
      if(cmd.destination!==undefined&&cmd.destination!==null)point(cmd.destination);
      const destination=cmd.destination===undefined?r.destination:cmd.destination;
      if(r.requestKind==='ASSISTANCE' && destination != null)fail('INVALID','Hỗ trợ kỹ thuật chỉ cần một điểm đến hỗ trợ');
      const destinationChanged=JSON.stringify(r.destination)!==JSON.stringify(destination);
      const changed=destinationChanged||r.requirement!==cmd.requirement.trim()||r.pickup.lat!==cmd.pickup.lat||r.pickup.lng!==cmd.pickup.lng||r.expiresAt!==r.createdAt+cmd.durationSeconds*1000;
      r.requirement=cmd.requirement.trim();r.pickup=structuredClone(cmd.pickup);r.destination=structuredClone(destination);r.expiresAt=r.createdAt+cmd.durationSeconds*1000;
      if(changed)invalidate(r);result=r;break;
    }
    case 'offer': {
      const r = request(cmd.requestId), s = service(cmd.serviceId); live(r); owner(s); eligible(s,!!r.categoryId);
      if (r.status !== 'PENDING_OFFERS' || r.customerId === actorId || (r.categoryId ? r.categoryId!==s.categoryId : r.serviceTypeId !== s.serviceTypeId)) fail('CONFLICT', 'Không thể đề nghị cho yêu cầu này');
      if (Object.values(state.offers).some(o => o.requestId === r.id && o.serviceId === s.id && o.status === 'PENDING' && now < o.expiresAt)) fail('CONFLICT', 'Đã có đề nghị còn hiệu lực');
      const o: Offer = { id: randomUUID(), requestId: r.id, serviceId: s.id, status: 'PENDING', createdAt: now, expiresAt: Math.min(now + policy.offerSeconds * 1000, r.expiresAt) };
      state.offers[o.id] = o; result = o; break;
    }
    case 'accept': {
      const r = request(cmd.requestId); if (!r.serviceId) fail('CONFLICT', 'Yêu cầu không phải trực tiếp'); const s = service(r.serviceId); owner(s);
      if (r.status !== 'PENDING_ACCEPTANCE') fail('CONFLICT', 'Yêu cầu không còn chờ tiếp nhận');
      result = match(r, s, null); break;
    }
    case 'select': {
      const o = offer(cmd.offerId), r = request(o.requestId); customer(r); live(r);
      if (r.status !== 'PENDING_OFFERS' || o.status !== 'PENDING') fail('CONFLICT', 'Đề nghị không thể chọn');
      if (now >= Math.min(o.expiresAt, r.expiresAt)) fail('EXPIRED', 'Đề nghị đã hết hạn');
      result = match(r, service(o.serviceId), o); break;
    }
    case 'reject': {
      const r = request(cmd.requestId); if (!r.serviceId) fail('CONFLICT', 'Không phải yêu cầu trực tiếp'); owner(service(r.serviceId)); live(r);
      if (r.status !== 'PENDING_ACCEPTANCE') fail('CONFLICT', 'Không còn chờ phản hồi');
      if(typeof cmd.reason!=='string'||!cmd.reason.trim()||cmd.reason.trim().length>1000)fail('INVALID','Cần lý do từ chối từ 1 đến 1000 ký tự');
      r.rejectionReason=cmd.reason.trim();r.rejectedAt=now;
      r.status = 'REJECTED'; result = r; break;
    }
    case 'rejectOffer': case 'withdrawOffer': {
      const o = offer(cmd.offerId), r = request(o.requestId); if (cmd.type === 'rejectOffer') customer(r); else owner(service(o.serviceId)); live(r);
      if (o.status !== 'PENDING' || now >= o.expiresAt) fail('CONFLICT', 'Đề nghị không còn hiệu lực');
      o.status = cmd.type === 'rejectOffer' ? 'REJECTED' : 'WITHDRAWN'; result = o; break;
    }
    case 'cancel': {
      const r = request(cmd.requestId); participant(r);
      if (cmd.expectedStatus !== r.status) fail('CONFLICT', 'Trạng thái đã thay đổi; cần kiểm tra lại trước khi hủy');
      if (r.status==='ACCEPTED' && (typeof cmd.reason!=='string'||!cmd.reason.trim()||cmd.reason.length>1000)) fail('INVALID', 'Cần lý do hủy tối đa 1000 ký tự');
      if(cmd.reason!==undefined && (typeof cmd.reason!=='string'||cmd.reason.length>1000))fail('INVALID','Lý do hủy không hợp lệ');
      if (pending(r)) { customer(r); live(r); } else if (r.status !== 'ACCEPTED') fail('CONFLICT', 'Phiên đã kết thúc');
      const afterMatching = r.status === 'ACCEPTED';
      const defaultPreMatchReason = 'Khách hàng chủ động hủy yêu cầu (không còn nhu cầu)';
      r.status = 'CANCELLED'; r.cancelledAt = now; r.cancelledBy = actorId; r.cancelledAfterMatching = afterMatching; r.cancellationReason = cmd.reason?.trim() || (afterMatching ? '' : defaultPreMatchReason);
      invalidate(r); delete state.positions[r.id];
      if (r.serviceId) releaseSlot(service(r.serviceId), r.id, afterMatching);
      const c: Cancellation = { requestId: r.id, actorId, at: now, reason: cmd.reason?.trim() || '', afterMatching };
      state.cancellations[r.id] = c; result = c; break;
    }
    case 'progress': {
      const r = request(cmd.requestId);
      if (!r.serviceId) fail('CONFLICT', 'Yêu cầu chưa có dịch vụ');
      owner(service(r.serviceId));
      if (cmd.expectedStatus !== 'ACCEPTED' || r.status !== 'ACCEPTED') fail('CONFLICT', 'Phiên đã thay đổi; cần đồng bộ lại');
      if (!['ARRIVED','READY'].includes(cmd.progress)) fail('INVALID', 'Tiến độ không hợp lệ');
      if (r.progress && r.progress !== cmd.progress) fail('CONFLICT', 'Tiến độ đã được xác nhận');
      if (cmd.progress === 'ARRIVED' && !r.progress) verifyProximity(r, cmd.point, 'ARRIVED');
      r.progress ??= cmd.progress; r.progressAt ??= now;
      result = r; break;
    }
    case 'confirm': {
      const r = request(cmd.requestId); participant(r); const b = state.bookings[r.id];
      if (!b || (r.status !== 'ACCEPTED' && r.status !== 'COMPLETED')) fail('CONFLICT', 'Không có phiên để xác nhận');
      const alreadyConfirmed = r.customerId === actorId ? b.customerConfirmedAt !== null : b.providerConfirmedAt !== null;
      if (r.status === 'ACCEPTED' && !alreadyConfirmed) {
        const requiredStage = requiredProgressForRequest(r, r.serviceId ? service(r.serviceId) : null);
        if (requiredStage && r.progress !== requiredStage) {
          fail(
            'CONFLICT',
            requiredStage === 'READY'
              ? 'Cần xác nhận đã chuẩn bị xong món trước khi xác nhận hoàn tất.'
              : r.requestKind === 'ASSISTANCE'
                ? 'Cần xác nhận đã đến chỗ khách trước khi xác nhận đã gặp nhau.'
                : 'Cần xác nhận đã đến điểm đón trước khi xác nhận đã gặp nhau.',
          );
        }
        verifyProximity(r, cmd.point, 'CONFIRM');
      }
      if (r.customerId === actorId) b.customerConfirmedAt ??= now; else b.providerConfirmedAt ??= now;
      if (r.status === 'ACCEPTED' && b.customerConfirmedAt !== null && b.providerConfirmedAt !== null) {
        b.completedAt ??= now;
        r.status = 'COMPLETED';
        delete state.positions[r.id];
        if (r.serviceId) releaseSlot(service(r.serviceId), r.id, true);
      }
      result = b; break;
    }
    case 'stopPosition': {
      const r=request(cmd.requestId);participant(r);
      if(r.status!=='ACCEPTED')fail('CONFLICT','Phiên kết nối đã đóng');
      if(state.positions[r.id])delete state.positions[r.id][actorId];
      result={stopped:true};break;
    }
    case 'position': {
      const r = request(cmd.requestId); participant(r); point(cmd.point);
      if (r.status !== 'ACCEPTED') fail('CONFLICT', 'Chia sẻ vị trí đã kết thúc');
      (state.positions[r.id] ??= {})[actorId] = { point: structuredClone(cmd.point), at: now }; result = { at: now }; break;
    }
    case 'message': {
      const r = request(cmd.requestId); participant(r);
      const b = state.bookings[r.id];
      if (!b || r.status !== 'ACCEPTED') fail('CONFLICT', 'Chỉ trao đổi trong kết nối đang mở');
      if (typeof cmd.text !== 'string') fail('INVALID', 'Tin nhắn không hợp lệ');
      const text = cmd.text.trim();
      if (!text || text.length > 2000) fail('INVALID', 'Tin nhắn cần từ 1 đến 2000 ký tự');
      const msg: BookingMessage = { id: randomUUID(), actorId, text, at: now };
      b.messages = [...(b.messages ?? []), msg];
      result = msg; break;
    }
    case 'ready': {
      const s = service(cmd.serviceId); owner(s);
      if (!s.eligible || !s.enabled) fail('CONFLICT', 'Dịch vụ chưa đủ điều kiện tiếp nhận');
      const active = s.occupied.filter(id => state.requests[id]?.status === 'ACCEPTED');
      if (active.length >= s.limit) fail('CONFLICT', 'Vẫn còn phiên chưa xác nhận gặp nhau');
      s.occupied = active; s.available = true; if (s.categorySlug !== 'an-uong' && s.operatingStatus === 'BUSY') s.operatingStatus = 'AVAILABLE'; result = { ready: true }; break;
    }
  }
  state.commands[identity] = { payload, result: structuredClone(result) };
  return structuredClone(result);
}
/** Expire only discovery; an established booking is independent of that deadline. */
export function expireBookingSearch(state: BookingState, now: number): void {
  for (const r of Object.values(state.requests)) if (['PENDING_ACCEPTANCE', 'PENDING_OFFERS'].includes(r.status) && now >= r.expiresAt) r.status = 'EXPIRED';
  for (const o of Object.values(state.offers)) if (o.status === 'PENDING') {
    const r = state.requests[o.requestId];
    if (now >= Math.min(o.expiresAt, r.expiresAt)) o.status = 'EXPIRED';
    else if (r.status !== 'PENDING_OFFERS') o.status = 'INVALIDATED';
  }
}

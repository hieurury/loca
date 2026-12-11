import {chatOpen} from './connection-chat.js';
import { randomUUID } from 'node:crypto';

import {DEFAULT_CONNECTION_POLICIES, type ConnectionPolicies} from './connection-policy.js';

export const PREORDER_RESPONSE_SECONDS = DEFAULT_CONNECTION_POLICIES.order_food.responseSeconds;

export type Kind = 'PREORDER' | 'COLLECTION';
export type Status =
  | 'PENDING'
  | 'ACCEPTED'
  | 'READY'
  | 'REJECTED'
  | 'CANCELLED'
  | 'PICKED_UP'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'NEEDS_RESOLUTION';
export interface Point {
  lat: number;
  lng: number;
}
export interface Offer {
  id: string;
  serviceId: string;
  providerId: string;
  terms: string;
  status: 'PENDING' | 'SELECTED' | 'INVALIDATED' | 'WITHDRAWN';
}
export interface Session {
  id: string;
  kind: Kind;
  customerId: string;
  serviceId: string | null;
  providerId: string | null;
  status: Status;
  version: number;
  createdAt: string;
  updatedAt: string;
  details: Record<string, unknown>;
  offers: Offer[];
  acceptedTerms?: string;
  expiresAt?: string;
  expiredAt?: string;
  cancellationReason?: string;
}
export interface Actor {
  id: string;
  admin: boolean;
}
export interface Service {
  id: string;
  ownerId: string;
  eligible: boolean;
  accepting?: boolean;
  contact?: {name?:string;phone?:string};
}
export interface Context {
  actor: Actor;
  now: string;
  service?: Service;
  policies?: ConnectionPolicies;
  sharedHandoffLocation?: Point & { accuracy: number; reportedAt: number };
}
export class ConnectionError extends Error {
  constructor(
    public code: 'INVALID' | 'FORBIDDEN' | 'CONFLICT' | 'NOT_FOUND',
    message: string,
    public reason?: 'HANDOFF_POSITION',
  ) {
    super(message);
  }
}
export const fail = (code: ConnectionError['code'], message: string): never => {
  throw new ConnectionError(code, message);
};
export function text(value: unknown, label: string, max = 2000): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max)
    return fail('INVALID', `${label} không hợp lệ`);
  return value.trim();
}
export function uuid(value: unknown, label: string): string {
  const id = text(value, label, 36);
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      id,
    )
  )
    return fail('INVALID', `${label} không hợp lệ`);
  return id;
}
function point(value: unknown): Point {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return fail('INVALID', 'Điểm lấy/giao không hợp lệ');
  const p = value as Point;
  if (
    Object.keys(p).some((k) => !['lat', 'lng'].includes(k)) ||
    !Number.isFinite(p.lat) ||
    !Number.isFinite(p.lng) ||
    Math.abs(p.lat) > 90 ||
    Math.abs(p.lng) > 180
  )
    return fail('INVALID', 'Tọa độ không hợp lệ');
  return { lat: p.lat, lng: p.lng };
}
function checkHandoffLocation(value: unknown, target: unknown, ctx: Context) {
  const { now, sharedHandoffLocation } = ctx;
  const shared = value === undefined ? sharedHandoffLocation : undefined;
  const sample = value as {lat?:number;lng?:number;accuracy?:number;capturedAt?:number}|undefined;
  const location = shared ?? sample;
  const accuracy = location?.accuracy;
  const time = shared?.reportedAt ?? sample?.capturedAt;
  if (!location || typeof time !== 'number' || !Number.isFinite(time) || Math.abs(Date.parse(now) - time) > 60_000) {
    throw new ConnectionError('INVALID', 'Cần vị trí GPS mới. Hãy lấy lại vị trí rồi thử bàn giao.', 'HANDOFF_POSITION');
  }
  if (typeof accuracy !== 'number' || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 100) {
    throw new ConnectionError('INVALID', 'Sai số GPS cần không quá 100 m. Hãy bật định vị chính xác và thử lại.', 'HANDOFF_POSITION');
  }
  const current = point({lat:location.lat,lng:location.lng}), destination = point(target);
  const radians = Math.PI / 180;
  const h = Math.sin((destination.lat-current.lat)*radians/2)**2 +
    Math.cos(current.lat*radians)*Math.cos(destination.lat*radians)*Math.sin((destination.lng-current.lng)*radians/2)**2;
  const distance = 12_742_000 * Math.asin(Math.sqrt(Math.min(1,h)));
  if (distance > 150) {
    throw new ConnectionError('CONFLICT', `Vị trí kiểm tra cách điểm bàn giao khoảng ${Math.ceil(distance)} m. Hãy đến trong phạm vi 150 m.`, 'HANDOFF_POSITION');
  }
  return {checkedAt:now,distanceMeters:Math.round(distance),accuracyMeters:Math.round(accuracy), ...(shared ? {source: 'SHARED_SERVICE'} : {})};
}
function provider(ctx: Context, s: Session) {
  if (s.providerId !== ctx.actor.id)
    fail('FORBIDDEN', 'Chỉ bên nhận yêu cầu được thực hiện');
}
function customer(ctx: Context, s: Session) {
  if (s.customerId !== ctx.actor.id)
    fail('FORBIDDEN', 'Chỉ khách tạo yêu cầu được thực hiện');
}
export function participant(s: Session, actorId: string) {
  return s.customerId === actorId || s.providerId === actorId;
}
function eligibleService(ctx: Context): Service {
  if (!ctx.service?.eligible || ctx.service.ownerId !== ctx.actor.id)
    return fail(
      'FORBIDDEN',
      'Dịch vụ không thuộc bạn hoặc chưa được phép nhận yêu cầu',
    );
  return ctx.service;
}
const commandFields: Record<string, string[]> = {
  createPreorder: ['serviceId', 'items', 'readyAt', 'note'],
  createCollection: [
    'serviceId',
    'pickup',
    'dropoff',
    'terms',
    'summary',
    'linkedPreorderId', 'durationSeconds',
    'pickupAddress', 'dropoffAddress', 'estimate',
  ],
  endConnection: ['reason'],
  editCollection: ['pickup','dropoff','terms','summary','pickupAddress','dropoffAddress','estimate','durationSeconds'],
  setAvailable: [],
  accept: [],
  reject: ['reason'],
  ready: [],
  cancel: ['reason'],
  offer: ['serviceId', 'terms'],
  selectOffer: ['offerId'],
  withdrawOffer: ['offerId'],
  pickedUp: ['location'],
  delivered: ['location'],
  confirmReceived: [],
  resolve: ['reason'],
  message: ['text'],
};
export function validateCommand(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    return fail('INVALID', 'Lệnh không hợp lệ');
  const c = input as Record<string, unknown>;
  if (typeof c.type !== 'string' || !Object.hasOwn(commandFields, c.type))
    return fail('INVALID', 'Lệnh không được hỗ trợ');
  const create = c.type.startsWith('create');
  const allowed = [
    'type',
    ...commandFields[c.type]!,
    ...(create ? [] : ['sessionId', 'expectedVersion']),
  ];
  if (Object.keys(c).some((k) => !allowed.includes(k)))
    return fail('INVALID', 'Lệnh chứa trường không được hỗ trợ');
  if (!create) {
    uuid(c.sessionId, 'Phiên');
    if (!Number.isInteger(c.expectedVersion) || Number(c.expectedVersion) < 1)
      return fail('INVALID', 'Thiếu phiên bản hiện hành');
  }
  return c;
}
export function createSession(
  c: Record<string, unknown>,
  ctx: Context,
): Session {
  const kind = c.type === 'createPreorder' ? 'PREORDER' : 'COLLECTION';
  if (ctx.service?.ownerId === ctx.actor.id)
    return fail('INVALID', 'Không tạo yêu cầu cho dịch vụ của chính mình');
  if (c.serviceId && !ctx.service?.eligible)
    return fail('FORBIDDEN', 'Dịch vụ chưa được phép nhận loại yêu cầu này');
  if (c.serviceId && ctx.service?.accepting === false)
    return fail('CONFLICT', 'Dịch vụ hiện đang tạm nghỉ hoặc không sẵn sàng nhận đơn');
  const policies = ctx.policies ?? DEFAULT_CONNECTION_POLICIES;
  let durationSeconds = kind === 'PREORDER' ? policies.order_food.responseSeconds : policies.delivery.directSeconds;
  if (kind === 'COLLECTION' && !ctx.service) {
    const { publicShortMinutes, publicMediumMinutes, publicLongMinutes } = policies.delivery;
    const durations = [publicShortMinutes, publicMediumMinutes, publicLongMinutes].map(minutes => minutes * 60);
    const duration = c.durationSeconds ?? durations[0];
    if (typeof duration !== 'number' || !durations.includes(duration))
      return fail('INVALID', 'Thời hạn công khai đã thay đổi. Hãy chọn lại thời hạn.');
    durationSeconds = duration;
  } else if (c.durationSeconds !== undefined) {
    return fail('INVALID', 'Thời hạn tùy chọn chỉ áp dụng cho yêu cầu vận chuyển công khai');
  }
  let details: Record<string, unknown>;
  if (kind === 'PREORDER') {
    if (!c.serviceId || !ctx.service)
      return fail('INVALID', 'Cần chọn cửa hàng');
    if (!Array.isArray(c.items) || c.items.length < 1 || c.items.length > 50)
      return fail('INVALID', 'Chọn từ 1 đến 50 nội dung mong muốn');
    const items = c.items.map((v: unknown) => {
      if (!v || typeof v !== 'object' || Array.isArray(v))
        return fail('INVALID', 'Nội dung mong muốn không hợp lệ');
      const item = v as Record<string, unknown>;
      if (
        Object.keys(item).some((k) => !['name', 'quantity'].includes(k)) ||
        !Number.isInteger(item.quantity) ||
        Number(item.quantity) < 1 ||
        Number(item.quantity) > 100000
      )
        return fail('INVALID', 'Số lượng mong muốn không hợp lệ');
      return { name: text(item.name, 'Tên món', 200), quantity: item.quantity };
    });
    const time = Date.parse(text(c.readyAt, 'Thời gian nhận', 40));
    if (!Number.isFinite(time) || time <= Date.parse(ctx.now))
      return fail('INVALID', 'Thời gian mong muốn phải ở tương lai');
    details = {
      items,
      readyAt: new Date(time).toISOString(),
      ...(c.note === undefined ? {} : { note: text(c.note, 'Ghi chú') }),
    };
  } else {
    details = {
      workflow: 'CONNECTION_ONLY',
      summary: text(c.summary, 'Mô tả công khai', 200),
      pickup: point(c.pickup),
      dropoff: point(c.dropoff),
      terms: text(c.terms, 'Nội dung thỏa thuận'),
    };
    for(const key of ['pickupAddress','dropoffAddress']) if(c[key]!==undefined) details[key]=text(c[key], 'Địa chỉ',500);
    if(c.estimate!==undefined){
      const e=c.estimate as Record<string,unknown>;
      if(!e||typeof e!=='object'||Array.isArray(e)||Object.keys(e).some(k=>!['distanceMeters','durationSeconds','priceFrom','priceTo','currency','priceUnit','rateFrom','rateTo'].includes(k))) fail('INVALID','Ước tính không hợp lệ');
      for(const key of ['distanceMeters','durationSeconds','priceFrom','priceTo','rateFrom','rateTo']) if(e[key]!==undefined&&(!Number.isFinite(e[key])||Number(e[key])<0))fail('INVALID','Ước tính không hợp lệ');
      if(e.currency!==undefined&&e.currency!=='VND')fail('INVALID','Tiền tệ không hợp lệ');
      if(e.priceUnit!==undefined&&(typeof e.priceUnit!=='string'||e.priceUnit.length>50))fail('INVALID','Đơn vị giá không hợp lệ');
      if(e.priceFrom!==undefined&&e.priceTo!==undefined&&Number(e.priceTo)<Number(e.priceFrom))fail('INVALID','Khoảng giá không hợp lệ');
      details.estimate={...e,source:'customer_reference',binding:false};
    }
    if (c.linkedPreorderId !== undefined)
      details.linkedPreorderId = uuid(c.linkedPreorderId, 'Phiếu đặt trước');
  }
  return {
    id: randomUUID(),
    kind,
    customerId: ctx.actor.id,
    serviceId: ctx.service?.id ?? null,
    providerId: ctx.service?.ownerId ?? null,
    status: 'PENDING',
    version: 1,
    createdAt: ctx.now,
    updatedAt: ctx.now,
    details,
    offers: [],
    expiresAt: new Date(Date.parse(ctx.now) + durationSeconds * 1000).toISOString(),
  };
}
export function transition(
  current: Session,
  c: Record<string, unknown>,
  ctx: Context,
): Session {
  if (current.status === 'PENDING') {
    const defaultSeconds = current.kind === 'PREORDER' ? PREORDER_RESPONSE_SECONDS : 60;
    const deadline = current.expiresAt
      ? Date.parse(current.expiresAt)
      : Date.parse(current.createdAt) + defaultSeconds * 1000;
    if (Date.parse(ctx.now) >= deadline)
      fail('CONFLICT', current.serviceId ? 'Yêu cầu đã hết hạn phản hồi' : 'Yêu cầu đã hết thời hạn công khai');
  }
  if (current.version !== c.expectedVersion)
    return fail('CONFLICT', 'Phiên đã thay đổi; tải lại trước khi thao tác');
  const s = structuredClone(current);
  const pending = () => {
    if (s.status !== 'PENDING')
      fail('CONFLICT', 'Yêu cầu không còn chờ phản hồi');
  };
  const collection = () => {
    if (s.kind !== 'COLLECTION')
      fail('INVALID', 'Lệnh chỉ dành cho lấy–giao hộ');
  };
  switch (c.type) {
    case 'editCollection': {
      collection();
      pending();
      customer(ctx,s);
      if(s.serviceId||s.providerId||s.offers.some(offer=>offer.status==='SELECTED'))
        fail('CONFLICT','Chỉ sửa yêu cầu công khai chưa kết nối');
      const prevExpiresAt = s.expiresAt;
      let nextExpiresAt = s.expiresAt;
      if (c.durationSeconds !== undefined) {
        const policies = ctx.policies ?? DEFAULT_CONNECTION_POLICIES;
        const { publicShortMinutes, publicMediumMinutes, publicLongMinutes } = policies.delivery;
        const durations = [publicShortMinutes, publicMediumMinutes, publicLongMinutes].map((m) => m * 60);
        if (typeof c.durationSeconds !== 'number' || !durations.includes(c.durationSeconds))
          fail('INVALID', 'Thời hạn công khai đã thay đổi. Hãy chọn lại thời hạn.');
        const durationSec = Number(c.durationSeconds);
        const candidateMs = Date.parse(s.createdAt) + durationSec * 1000;
        if (!Number.isFinite(candidateMs) || candidateMs <= Date.parse(ctx.now))
          fail('INVALID', 'Thời hạn mới đã trôi qua, vui lòng chọn thời hạn dài hơn.');
        nextExpiresAt = new Date(candidateMs).toISOString();
      }
      const { durationSeconds: _dur, ...draftCommand } = c;
      const draft=createSession({...draftCommand,type:'createCollection'},{...ctx,service:undefined});
      const {workflow,...details}=draft.details;
      const beforeSnapshot = JSON.stringify({
        pickup: s.details.pickup,
        dropoff: s.details.dropoff,
        terms: s.details.terms,
        summary: s.details.summary,
        pickupAddress: s.details.pickupAddress ?? null,
        dropoffAddress: s.details.dropoffAddress ?? null,
        estimate: s.details.estimate ?? null,
        expiresAt: prevExpiresAt ?? null,
      });
      for(const key of ['pickupAddress','dropoffAddress','estimate'])delete s.details[key];
      s.details={...s.details,...details};
      s.expiresAt = nextExpiresAt;
      const afterSnapshot = JSON.stringify({
        pickup: s.details.pickup,
        dropoff: s.details.dropoff,
        terms: s.details.terms,
        summary: s.details.summary,
        pickupAddress: s.details.pickupAddress ?? null,
        dropoffAddress: s.details.dropoffAddress ?? null,
        estimate: s.details.estimate ?? null,
        expiresAt: s.expiresAt ?? null,
      });
      if (beforeSnapshot !== afterSnapshot) {
        s.offers.forEach(offer=>{if(offer.status==='PENDING')offer.status='INVALIDATED'});
      }
      break;
    }
    case 'accept':
      pending();
      provider(ctx, s);
      eligibleService(ctx);
      s.status = 'ACCEPTED';
      if (s.kind === 'COLLECTION') { if(ctx.service?.contact)s.details.serviceContact=ctx.service.contact; s.acceptedTerms = String(s.details.terms); if(s.details.workflow==='CONNECTION_ONLY')s.details.providerBusy=true; }
      break;
    case 'reject':
      pending();
      provider(ctx, s);
      {
        const reason = text(c.reason, 'Lý do');
        s.cancellationReason = reason;
        s.details.rejectedBy = ctx.actor.id;
        s.details.rejectionReason = reason;
      }
      s.status = 'REJECTED';
      break;
    case 'ready':
      if (s.kind !== 'PREORDER' || s.status !== 'ACCEPTED')
        return fail('CONFLICT', 'Chỉ phiếu đặt trước đã nhận mới báo sẵn sàng');
      provider(ctx, s);
      s.details.readyMarkedAt = ctx.now;
      s.details.confirmBy = new Date(
        Date.parse(ctx.now) +
          (ctx.policies ?? DEFAULT_CONNECTION_POLICIES).order_food.confirmHours * 3_600_000,
      ).toISOString();
      s.status = 'READY';
      break;
    case 'endConnection':
      collection();
      if(s.details.workflow!=='CONNECTION_ONLY'||!chatOpen(s))fail('CONFLICT','Không có kết nối đang mở');
      if(!participant(s,ctx.actor.id))fail('FORBIDDEN','Bạn không tham gia kết nối');
      s.details.endReason=text(c.reason,'Lý do kết thúc');
      s.details.endedBy=ctx.actor.id;
      s.details.providerBusy=false;
      s.status='COMPLETED';
      break;
    case 'setAvailable':
      collection();
      provider(ctx,s);
      if(s.details.workflow!=='CONNECTION_ONLY'||s.status!=='COMPLETED'||s.details.providerBusy!==true)fail('CONFLICT','Kết thúc kết nối trước khi nhận yêu cầu mới');
      s.details.providerBusy=false;
      break;
    case 'cancel':
      if(s.status==='DELIVERED')fail('CONFLICT','Đơn đã giao; hãy gửi phản ánh nếu có vấn đề');
      if(s.details.workflow==='CONNECTION_ONLY'&&s.status!=='PENDING')fail('CONFLICT','Dùng kết thúc kết nối; thao tác này không hủy thỏa thuận dịch vụ');
      if (!participant(s, ctx.actor.id))
        return fail('FORBIDDEN', 'Bạn không tham gia phiên');
      if (
        [
          'READY',
          'REJECTED',
          'CANCELLED',
          'COMPLETED',
          'NEEDS_RESOLUTION',
        ].includes(s.status)
      )
        return fail('CONFLICT', 'Phiên không thể hủy ở trạng thái này');
      const afterConnection = s.status !== 'PENDING';
      const cancelReason = afterConnection
        ? text(c.reason, 'Lý do')
        : typeof c.reason === 'string' && c.reason.trim()
          ? text(c.reason, 'Lý do')
          : 'Khách hàng chủ động hủy yêu cầu (không còn nhu cầu)';
      s.cancellationReason = cancelReason;
      s.details.cancelledBy = ctx.actor.id;
      s.details.cancelledAfterConnection = afterConnection;
      s.details.cancellationReason = cancelReason;
      s.status = ['PICKED_UP', 'DELIVERED'].includes(s.status)
        ? 'NEEDS_RESOLUTION'
        : 'CANCELLED';
      s.offers.forEach((o) => {
        if (o.status === 'PENDING') o.status = 'INVALIDATED';
      });
      break;
    case 'offer': {
      collection();
      pending();
      if (s.serviceId)
        return fail('CONFLICT', 'Yêu cầu trực tiếp không nhận đề nghị khác');
      const service = eligibleService(ctx);
      if (ctx.actor.id === s.customerId)
        return fail('FORBIDDEN', 'Không đề nghị với yêu cầu của chính mình');
      if (
        s.offers.some(
          (o) => o.providerId === ctx.actor.id && o.status === 'PENDING',
        )
      )
        return fail('CONFLICT', 'Bạn đã có đề nghị đang chờ');
      s.offers.push({
        id: randomUUID(),
        serviceId: service.id,
        providerId: ctx.actor.id,
        terms: text(c.terms, 'Điều kiện lấy–giao'),
        status: 'PENDING',
      });
      break;
    }
    case 'withdrawOffer': {
      collection();
      pending();
      if (s.serviceId) return fail('CONFLICT', 'Yêu cầu đã gắn dịch vụ');
      const offer = s.offers.find((o) => o.id === c.offerId);
      if (!offer || offer.providerId !== ctx.actor.id)
        return fail('FORBIDDEN', 'Chỉ người gửi được rút đề nghị của mình');
      if (offer.status !== 'PENDING')
        return fail('CONFLICT', 'Đề nghị không còn chờ');
      offer.status = 'WITHDRAWN';
      break;
    }
    case 'selectOffer': {
      collection();
      pending();
      customer(ctx, s);
      const offer = s.offers.find(
        (o) => o.id === c.offerId && o.status === 'PENDING',
      );
      if (!offer) return fail('CONFLICT', 'Đề nghị không còn hợp lệ');
      if (
        !ctx.service?.eligible ||
        ctx.service.id !== offer.serviceId ||
        ctx.service.ownerId !== offer.providerId
      )
        return fail('FORBIDDEN', 'Dịch vụ đề nghị không còn đủ điều kiện');
      offer.status = 'SELECTED';
      if(ctx.service.contact)s.details.serviceContact=ctx.service.contact;
      s.offers.forEach((o) => {
        if (o.id !== offer.id) o.status = 'INVALIDATED';
      });
      s.serviceId = offer.serviceId;
      s.providerId = offer.providerId;
      s.acceptedTerms = offer.terms;
      if(s.details.workflow==='CONNECTION_ONLY')s.details.providerBusy=true;
      s.status = 'ACCEPTED';
      break;
    }
    case 'pickedUp':
      collection();
      provider(ctx, s);
      if (s.status !== 'ACCEPTED')
        return fail('CONFLICT', 'Phiên chưa sẵn sàng lấy hàng');
      if(s.details.workflow==='CONNECTION_ONLY')s.details.pickupCheck=checkHandoffLocation(c.location,s.details.pickup,ctx);
      s.details.pickedUpAt = ctx.now;
      s.status = 'PICKED_UP';
      break;
    case 'delivered':
      collection();
      provider(ctx, s);
      if (s.status !== 'PICKED_UP')
        return fail('CONFLICT', 'Chưa ghi nhận lấy hàng');
      if(s.details.workflow==='CONNECTION_ONLY')s.details.deliveryCheck=checkHandoffLocation(c.location,s.details.dropoff,ctx);
      s.details.deliveredAt=ctx.now;
      s.details.confirmBy=new Date(Date.parse(ctx.now)+(ctx.policies ?? DEFAULT_CONNECTION_POLICIES).delivery.confirmHours*3_600_000).toISOString();
      s.details.providerBusy=false;
      s.status = 'DELIVERED';
      break;
    case 'confirmReceived':
      customer(ctx, s);
      if (s.kind === 'PREORDER') {
        if (s.status !== 'READY' || s.details.receivedAt)
          return fail('CONFLICT', 'Yêu cầu chưa sẵn sàng hoặc đã xác nhận lấy món');
        s.details.receivedAt = ctx.now;
        s.details.completionMethod = 'CUSTOMER';
        break;
      }
      collection();
      if (s.status !== 'DELIVERED')
        return fail('CONFLICT', 'Chưa có xác nhận giao từ người nhận việc');
      s.status = 'COMPLETED';
      s.details.providerBusy=false;
      s.details.completionMethod='CUSTOMER';
      break;
    case 'message':
      if (!participant(s, ctx.actor.id))
        return fail('FORBIDDEN', 'Chỉ thành viên phiên được trao đổi');
      if(!chatOpen(s))fail('CONFLICT','Chỉ trao đổi trong kết nối đang mở');
      text(c.text, 'Nội dung trao đổi', 2000);
      break;
    case 'resolve':
      if(s.details.workflow==='CONNECTION_ONLY')fail('CONFLICT','Dùng chức năng phản ánh kết nối');
      collection();
      if (
        !participant(s, ctx.actor.id) ||
        !['PICKED_UP', 'DELIVERED'].includes(s.status)
      )
        return fail('CONFLICT', 'Không có bàn giao cần xử lý');
      text(c.reason, 'Nội dung cần xử lý');
      s.status = 'NEEDS_RESOLUTION';
      break;
    default:
      return fail('INVALID', 'Lệnh không được hỗ trợ');
  }
  s.version++;
  s.updatedAt = ctx.now;
  return s;
}

export type Outcome =
  'SUBSTANTIATED' | 'UNSUBSTANTIATED' | 'INSUFFICIENT_EVIDENCE';
export interface Report {
  id: string;
  sessionId: string;
  reporterId: string;
  subjectId: string;
  status: 'OPEN' | 'DECIDED' | 'APPEALED' | 'CLOSED';
  version: number;
  statement: string;
  evidence: string[];
  target?: string;
  reason?: string;
  reasonLabel?: string;
  createdAt: string;
  history: {
    actorId: string;
    type: string;
    statement: string;
    at: string;
    outcome?: Outcome;
    sanction?: string;
  }[];
}
export function participantReport(report: Report, actorId: string) {
  const ownReport = report.reporterId === actorId;
  const history = report.history?.filter(entry =>
    entry.type === 'decide' || entry.type === 'reviewAppeal' || entry.actorId === actorId,
  ) ?? [];
  return {
    ...report,
    ...(!ownReport && { statement: '', evidence: [], reason: undefined, reasonLabel: undefined, reporterName: undefined }),
    ...(ownReport && { version: undefined, status: report.status === 'APPEALED' ? 'DECIDED' : report.status }),
    history,
  };
}

export function reportAction(
  current: Report,
  c: Record<string, unknown>,
  ctx: Context,
): Report {
  if (
    Object.keys(c).some(
      (k) => !['type', 'expectedVersion', 'statement', 'outcome', 'sanction'].includes(k),
    )
  )
    return fail('INVALID', 'Phản ánh chứa trường không được hỗ trợ');
  if (current.version !== c.expectedVersion)
    return fail('CONFLICT', 'Phản ánh đã thay đổi; tải lại');
  const report = structuredClone(current),
    statement = text(c.statement, 'Nội dung', 5000);
  const party = [report.reporterId, report.subjectId].includes(ctx.actor.id);
  let outcome: Outcome | undefined;
  const sanction = c.sanction === undefined ? undefined : text(c.sanction, 'Biện pháp xử lý', 2000);
  switch (c.type) {
    case 'respond':
      if (report.subjectId !== ctx.actor.id) return fail('FORBIDDEN', 'Chỉ bên bị báo cáo được giải trình');
      if (report.status !== 'DECIDED')
        return fail('CONFLICT', 'Chỉ gửi giải trình sau khi quản trị đã ra quyết định');
      if (report.history.some(entry => entry.type === 'respond' && entry.actorId === ctx.actor.id && entry.at >= (report.history.find(entry => entry.type === 'decide')?.at ?? '')))
        return fail('CONFLICT', 'Bạn đã gửi giải trình');
      report.status = 'APPEALED';
      break;
    case 'decide':
    case 'reviewAppeal':
      if (!ctx.actor.admin || party)
        return fail('FORBIDDEN', 'Cần quản trị không có xung đột lợi ích');
      if (
        (c.type === 'decide' && report.status !== 'OPEN') ||
        (c.type === 'reviewAppeal' && report.status !== 'APPEALED')
      )
        return fail('CONFLICT', 'Trạng thái phản ánh không phù hợp');
      if (
        !['SUBSTANTIATED', 'UNSUBSTANTIATED', 'INSUFFICIENT_EVIDENCE'].includes(
          String(c.outcome),
        )
      )
        return fail('INVALID', 'Cần kết quả xem xét');
      outcome = c.outcome as Outcome;
      report.status = c.type === 'decide' ? 'DECIDED' : 'CLOSED';
      break;
    case 'appeal':
      if (report.subjectId !== ctx.actor.id) return fail('FORBIDDEN', 'Chỉ bên bị báo cáo được kháng cáo');
      if (
        report.status !== 'DECIDED' &&
        !(
          report.status === 'APPEALED' &&
          !report.history.some((entry) => entry.type === 'appeal' && entry.actorId === ctx.actor.id)
        )
      )
        return fail('CONFLICT', 'Chỉ kháng cáo quyết định đã ban hành');
      report.status = 'APPEALED';
      break;
    default:
      return fail('INVALID', 'Thao tác phản ánh không được hỗ trợ');
  }
  if (report.target && report.reasonLabel && outcome === 'SUBSTANTIATED' && !sanction)
    return fail('INVALID', 'Cần ghi biện pháp xử lý');
  if (sanction && outcome !== 'SUBSTANTIATED' && c.type !== 'reviewAppeal')
    return fail('INVALID', 'Chỉ ghi biện pháp khi báo cáo có căn cứ');
  if (outcome === undefined && c.outcome !== undefined)
    return fail('INVALID', 'Chỉ quản trị được ghi kết quả quyết định');
  report.history.push({
    actorId: ctx.actor.id,
    type: String(c.type),
    statement,
    at: ctx.now,
    ...(outcome ? { outcome } : {}),
    ...(sanction ? { sanction } : {}),
  });
  report.version++;
  return report;
}

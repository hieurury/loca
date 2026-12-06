export interface ServiceConnectionPolicies {
  order_food: { responseSeconds: number; confirmHours: number };
  delivery: {
    directSeconds: number;
    publicShortMinutes: number;
    publicMediumMinutes: number;
    publicLongMinutes: number;
    confirmHours: number;
  };
}

/** Shared display contract. Server remains authoritative for permissions and transitions. */
export interface ConnectionPoint {
  lat: number;
  lng: number;
}
export interface ConnectionOffer {
  id: string;
  serviceId: string;
  providerId: string;
  terms: string;
  status: string;
}
export interface LocalConnection {
  id: string;
  kind: "PREORDER" | "COLLECTION";
  customerId?: string;
  serviceId?: string | null;
  providerId?: string | null;
  status: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  details: {
    items?: { name: string; quantity: number }[];
    readyAt?: string;
    receivedAt?: string;
    note?: string;
    pickup?: ConnectionPoint;
    dropoff?: ConnectionPoint;
    terms?: string;
    linkedPreorderId?: string;
    [key: string]: unknown;
  };
  offers: ConnectionOffer[];
  chat?: {incomingCount:number};
  acceptedTerms?: string;
  expiresAt?: string;
  expiredAt?: string;
  cancellationReason?: string;
}
export interface ConnectionEvent {
  id?: string;
  type: string;
  actorId: string;
  at?: string;
  createdAt?: string;
  [key: string]: unknown;
}
export interface ConnectionReport {
  id: string;
  sessionId: string;
  reporterId: string;
  subjectId: string;
  status: string;
  version: number;
  statement: string;
  evidence: string[];
  target?: string;
  reasonLabel?: string;
  serviceName?: string;
  history: {
    actorId: string;
    type: string;
    statement: string;
    outcome?: string;
    sanction?: string;
    at: string;
  }[];
}
export interface AvailableConnectionService {
  id: string;
  name: string;
  ownerId: string;
  busy?: boolean;
  modules: string[];
  enabledModules: string[];
  connectionDetails?: Record<string,unknown>;
  latitude?:number|null;longitude?:number|null;
}
export const connectionStatus: Record<string, string> = {
  PENDING: "Chờ phản hồi",
  PENDING_ACCEPTANCE: "Chờ phản hồi",
  SEARCHING: "Đang tìm người nhận",
  PENDING_OFFERS: "Đang tìm người nhận",
  ACCEPTED: "Đã đồng ý",
  PREPARING: "Đang chuẩn bị",
  READY: "Đã chuẩn bị xong",
  REJECTED: "Đã từ chối",
  CANCELLED: "Đã hủy",
  PICKED_UP: "Người giao báo đã lấy hàng",
  DELIVERED: "Người giao báo đã giao",
  COMPLETED: "Đã xác nhận nhận hàng",
  NEEDS_RESOLUTION: "Cần trao đổi xử lý",
  RESOLVED: "Đã ghi nhận kết quả",
  OPEN: "Chờ xem xét",
  RESPONDED: "Đã giải trình",
  DECIDED: "Đã có quyết định",
  APPEALED: "Đang kháng cáo",
  CLOSED: "Đã kết thúc",
};
export const outcomeLabels: Record<string, string> = {
  SUBSTANTIATED: "Có căn cứ",
  UNSUBSTANTIATED: "Không có căn cứ",
  INSUFFICIENT_EVIDENCE: "Chưa đủ căn cứ",
};
export function localDate(value: unknown): string {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value)))
    return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}
export function connectionTitle(session: LocalConnection): string {
  if (session.kind === "COLLECTION")
    return typeof session.details.summary === "string"
      ? session.details.summary
      : "Lấy và giao hộ";
  return (
    session.details.items?.map((i) => `${i.quantity} × ${i.name}`).join(", ") ||
    "Yêu cầu đặt trước"
  );
}
export function parsePoint(lat: unknown, lng: unknown): ConnectionPoint {
  const a = typeof lat === "string" && !lat.trim() ? NaN : Number(lat);
  const b = typeof lng === "string" && !lng.trim() ? NaN : Number(lng);
  if (
    !Number.isFinite(a) ||
    !Number.isFinite(b) ||
    Math.abs(a) > 90 ||
    Math.abs(b) > 180
  )
    throw new Error("Chọn tọa độ hợp lệ cho điểm lấy và điểm giao.");
  return { lat: a, lng: b };
}

/** Legacy delivery milestones retain their historical meaning. */
export function connectionLabel(session:LocalConnection):string {
  if(session.kind==='COLLECTION'&&session.details.workflow==='CONNECTION_ONLY') {
    if(session.status==='ACCEPTED')return 'Đã kết nối';
    if(session.status==='COMPLETED')return 'Kết nối đã kết thúc';
  }
  return connectionStatus[session.status]||session.status;
}

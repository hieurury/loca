import type { LocalConnection } from "../../../../packages/connections/src/model";

export interface ConnectionNoticeState {
  version: number;
  status: string;
  receivedAt?: string | null;
  pendingOffers: string[];
}
export function connectionNoticeState(
  session: LocalConnection,
): ConnectionNoticeState {
  return {
    version: session.version,
    status: session.status,
    receivedAt:
      typeof session.details?.receivedAt === "string"
        ? session.details.receivedAt
        : null,
    pendingOffers: session.offers
      .filter((offer) => offer.status === "PENDING")
      .map((offer) => offer.id),
  };
}
/** Notify workflow changes, not merely a new version from a private message. */
export function connectionNotice(
  session: LocalConnection,
  actor: string,
  previous?: ConnectionNoticeState,
): string {
  const changedStatus = !previous || previous.status !== session.status;
  const expired = Boolean(session.expiredAt) || session.status === "EXPIRED";
  const receivedAt =
    typeof session.details?.receivedAt === "string"
      ? session.details.receivedAt
      : null;
  const newlyReceived =
    session.kind === "PREORDER" && Boolean(receivedAt) && !previous?.receivedAt;
  const autoCompleted = session.details?.completionMethod === "AUTO";
  if(changedStatus&&session.details.workflow==='CONNECTION_ONLY'&&session.status==='COMPLETED')return 'Kết nối đã kết thúc. Kênh chat đã đóng.';
  if (session.customerId === actor) {
    if (changedStatus) {
      if (session.status === "CANCELLED" && expired) {
        return session.kind === "PREORDER"
          ? "Đơn đặt món đã hết hạn chờ quán xác nhận."
          : "Yêu cầu đã hết hạn chờ phản hồi.";
      }
      if (session.status === "COMPLETED" && session.kind === "PREORDER" && autoCompleted) {
        return "Đơn đặt món đã tự động hoàn tất.";
      }
      const messages: Record<string, string> = {
        READY: "Cửa hàng báo đã chuẩn bị xong.",
        ACCEPTED: "Yêu cầu của bạn đã được chấp nhận.",
        REJECTED: "Dịch vụ đã phản hồi từ chối yêu cầu.",
        PICKED_UP: "Shipper đã lấy hàng.",
        DELIVERED: "Người lấy hộ báo đã giao hàng.",
        CANCELLED: "Phiên kết nối đã được hủy.",
      };
      if (messages[session.status]) return messages[session.status]!;
    }
    const known = new Set(previous?.pendingOffers ?? []);
    return session.offers.some(
      (offer) => offer.status === "PENDING" && !known.has(offer.id),
    )
      ? "Có đề nghị nhận lấy hộ cho bạn."
      : "";
  }
  if (session.providerId !== actor) return "";
  if (newlyReceived || (changedStatus && session.status === "COMPLETED" && session.kind === "PREORDER" && !previous?.receivedAt)) {
    return autoCompleted
      ? "Đơn đặt món đã tự động hoàn tất do quá hạn xác nhận."
      : "Khách đã xác nhận nhận món.";
  }
  if (!changedStatus) return "";
  if (session.status === "PENDING")
    return "Có yêu cầu mới cho dịch vụ của bạn.";
  if (session.status === "CANCELLED") {
    if (expired) {
      return session.kind === "PREORDER"
        ? "Đơn đặt món đã hết hạn do chưa phản hồi."
        : "Yêu cầu đã hết hạn do chưa phản hồi.";
    }
    return "Khách đã hủy phiên kết nối.";
  }
  return session.status === "ACCEPTED" && session.kind === "COLLECTION"
    ? "Bạn đã được chọn nhận lấy hộ."
    : "";
}

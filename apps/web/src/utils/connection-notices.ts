import type { LocalConnection } from "../../../../packages/connections/src/model";

export interface ConnectionNoticeState {
  version: number;
  status: string;
  pendingOffers: string[];
}
export function connectionNoticeState(
  session: LocalConnection,
): ConnectionNoticeState {
  return {
    version: session.version,
    status: session.status,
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
  if(changedStatus&&session.details.workflow==='CONNECTION_ONLY'&&session.status==='COMPLETED')return 'Kết nối đã kết thúc. Kênh chat đã đóng.';
  if (session.customerId === actor) {
    if (changedStatus) {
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
  if (session.providerId !== actor || !changedStatus) return "";
  if (session.status === "PENDING")
    return "Có yêu cầu mới cho dịch vụ của bạn.";
  if (session.status === "CANCELLED") return "Khách đã hủy phiên kết nối.";
  return session.status === "ACCEPTED" && session.kind === "COLLECTION"
    ? "Bạn đã được chọn nhận lấy hộ."
    : "";
}

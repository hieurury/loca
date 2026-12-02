export interface ServiceState {
  isActive?: boolean;
  online?: boolean;
  operatingStatus?: string;
  categorySlug?: string;
}
export function serviceStatus(service: ServiceState | null | undefined) {
  const state = service?.operatingStatus?.toUpperCase() || "OFFLINE",
    food = service?.categorySlug === "an-uong";
  if (
    !service ||
    service.isActive === false ||
    service.online === false ||
    state === "OFFLINE"
  )
    return {
      label: "Chưa mở trực tuyến",
      hint: "Hiện chưa bật hoạt động trực tuyến",
      accepting: false,
      waiting: false,
      badge: "",
    };
  if (state === "PAUSED")
    return {
      label: "Tạm dừng nhận yêu cầu",
      hint: "Vẫn trực tuyến, chưa nhận yêu cầu mới",
      accepting: false,
      waiting: false,
      badge: "pause",
    };
  if (state === "BUSY")
    return food
      ? {
          label: "Đông đúc · cần chờ",
          hint: "Quán vẫn nhận yêu cầu trong khả năng còn lại; bạn có thể phải chờ.",
          accepting: true,
          waiting: true,
          badge: "clock",
        }
      : {
          label: "Đang bận",
          hint: "Chưa tiếp nhận yêu cầu mới",
          accepting: false,
          waiting: false,
          badge: "clock",
        };
  return {
    label: food ? "Có thể phục vụ ngay" : "Có thể tiếp nhận",
    hint: "Đang nhận yêu cầu mới",
    accepting: state === "AVAILABLE",
    waiting: false,
    badge: "",
  };
}

/** Surface rejection feedback on an approved service card once any newer pending revision is resolved. */
export function approvedServiceRejectionNotice(
  service: { hasPendingRevision?: boolean; rejectionReason?: string | null } | null | undefined,
): string | null {
  if (!service || service.hasPendingRevision) return null;
  const reason = service.rejectionReason?.trim();
  return reason ? reason : null;
}

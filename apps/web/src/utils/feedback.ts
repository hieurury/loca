export const feedbackReasons: Record<string, string> = {
  SERVICE_QUALITY: "Chất lượng dịch vụ",
  NO_SHOW: "Không có mặt / không thực hiện",
  MISLEADING_INFORMATION: "Thông tin không đúng",
  INAPPROPRIATE_BEHAVIOR: "Ứng xử không phù hợp",
  SAFETY: "An toàn",
  OTHER: "Vấn đề khác",
};
export const feedbackStatus: Record<string, string> = {
  OPEN: "Chờ xem xét",
  RESPONDED: "Đã giải trình",
  DECIDED: "Đã có quyết định",
  APPEALED: "Chờ xét kháng cáo",
  CLOSED: "Đã kết thúc",
  COMPLETED: "Đã hoàn tất",
  READY: "Đã chuẩn bị xong",
  ACCEPTED: "Đang thực hiện",
  PENDING: "Chờ phản hồi",
  PREPARING: "Đang chuẩn bị",
  CANCELLED: "Đã hủy",
  REJECTED: "Đã từ chối",
  EXPIRED: "Đã hết hạn",
  PENDING_ACCEPTANCE: "Chờ tiếp nhận",
  PENDING_OFFERS: "Chờ đề nghị",
  PICKED_UP: "Đã lấy hàng",
  DELIVERED: "Đã giao",
};
export const feedbackOutcomes: Record<string, string> = {
  SUBSTANTIATED: "Có căn cứ",
  UNSUBSTANTIATED: "Không có căn cứ",
  INSUFFICIENT_EVIDENCE: "Chưa đủ căn cứ",
};
export function feedbackDate(value: unknown) {
  const d = new Date(value as string | number);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString("vi-VN");
}

export const feedbackEvents: Record<string, string> = {
  respond: "Giải trình",
  appeal: "Kháng cáo",
  decide: "Quyết định",
  reviewAppeal: "Kết quả kháng cáo",
};

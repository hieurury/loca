import { mobileNotice, type BookingAlert } from '../service-requests/booking-alerts.js';
import { PREORDER_RESPONSE_SECONDS, type Session, type Report } from './connection.domain.js';

export function pendingConnectionNotices(session: Session | undefined): BookingAlert[] {
  if (!session || session.status !== 'PENDING') return [];
  const destination = session.kind === 'PREORDER' ? 'preorder' : 'delivery';
  const expiresAt = session.expiresAt ? Date.parse(session.expiresAt) : Date.parse(session.createdAt) +
    (session.kind === 'PREORDER' ? PREORDER_RESPONSE_SECONDS : 60) * 1000;
  if (!Number.isFinite(expiresAt)) return [];
  const {id: requestId, providerId} = session;
  if (providerId) {
    return [{
      id: requestId, kind: 'request', requestId, recipient: providerId, destination, expiresAt,
      notice: destination === 'preorder' ? 'Có yêu cầu đặt món mới' : 'Có yêu cầu giao hàng mới',
    }];
  }
  return session.offers.filter(offer => offer.status === 'PENDING').map(offer => ({
    id: offer.id, kind: 'offer', requestId, recipient: session.customerId, destination, expiresAt,
    notice: 'Có đề nghị nhận giao hàng',
  }));
}

export function connectionUpdate(
  before: Session | undefined, after: Session, action: string, actor: string, now: string,
): BookingAlert[] {
  if (!before) return [];
  const recipient = actor === after.customerId ? after.providerId : after.customerId;
  if (!recipient || recipient === actor) return [];
  const destination = after.kind === 'PREORDER' ? 'preorder' : 'delivery';
  if (action === 'message') {
    return [mobileNotice(recipient, after.id, 'delivery_chat', 'Có tin nhắn mới trong kết nối', Date.parse(now))];
  }
  const texts: Partial<Record<Session['status'], string>> = {
    ACCEPTED: action === 'selectOffer' ? 'Đề nghị giao hàng của bạn đã được chọn' : 'Yêu cầu của bạn đã được chấp nhận',
    READY: 'Cửa hàng đã chuẩn bị xong món',
    REJECTED: 'Dịch vụ đã từ chối yêu cầu',
    CANCELLED: 'Yêu cầu đã bị hủy',
    PICKED_UP: 'Người giao đã lấy hàng',
    DELIVERED: 'Người giao đã báo giao hàng',
    COMPLETED: action === 'endConnection' ? 'Kết nối đã kết thúc' : 'Đơn giao hàng đã hoàn tất',
    NEEDS_RESOLUTION: 'Yêu cầu giao hàng cần xử lý',
  };
  const received = action === 'confirmReceived' && after.kind === 'PREORDER';
  const notice = received ? 'Khách đã xác nhận nhận món'
    : before.status !== after.status ? texts[after.status] : undefined;
  return notice ? [mobileNotice(recipient, after.id, destination, notice, Date.parse(now))] : [];
}

export function reportFiledNotices(
  report: Pick<Report, 'reporterId' | 'subjectId' | 'target'>,
  sourceId: string,
  source: 'feedback_request' | 'feedback_connection',
  now: string,
): BookingAlert[] {
  if (!report.subjectId || report.subjectId === report.reporterId) return [];
  const text =
    report.target === 'SERVICE'
      ? 'Dịch vụ của bạn có báo cáo mới đang chờ xem xét'
      : 'Tài khoản của bạn có báo cáo mới đang chờ xem xét';
  return [
    mobileNotice(report.subjectId, sourceId, source, text, Date.parse(now)),
  ];
}

export function reportDecisionNotices(
  report: Pick<Report, 'reporterId' | 'subjectId'>, sourceId: string, source: 'feedback_request' | 'feedback_connection',
  action: string, actor: string, now: string,
): BookingAlert[] {
  if (action !== 'decide' && action !== 'reviewAppeal') return [];
  const text = action === 'reviewAppeal' ? 'Có kết quả kháng cáo' : 'Có kết quả xử lý báo cáo';
  return [...new Set([report.reporterId, report.subjectId])]
    .filter(recipient => recipient !== actor)
    .map(recipient => mobileNotice(recipient, sourceId, source, text, Date.parse(now)));
}

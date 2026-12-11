import { randomUUID } from 'node:crypto';
import type { Booking, BookingRequest, BookingState } from './domain/booking.js';

export type NoticeDestination = 'booking' | 'preorder' | 'delivery' | 'delivery_chat' |
  'feedback_request' | 'feedback_connection';

export interface BookingAlert {
  id: string;
  requestId: string;
  recipient: string;
  kind: 'request' | 'offer';
  expiresAt: number;
  destination?: NoticeDestination;
  notice?: string;
  ring?: boolean;
}

export function mobileNotice(recipient: string, requestId: string, destination: NoticeDestination, notice: string, now: number): BookingAlert {
  return {id: randomUUID(), recipient, requestId, destination, notice, kind: 'request', expiresAt: now + 86_400_000, ring: false};
}

export function bookingUpdate(
  before: BookingRequest | undefined, bookingBefore: Booking | undefined,
  state: BookingState, requestId: string, actor: string, now: number,
): BookingAlert[] {
  const request = state.requests[requestId];
  if (!request || !before) return [];
  const provider = request.serviceId ? state.services[request.serviceId]?.ownerId : undefined;
  const recipient = actor === request.customerId ? provider : request.customerId;
  if (!recipient || recipient === actor) return [];
  const statusMessages: Partial<Record<BookingRequest['status'], string>> = {
    ACCEPTED: 'Yêu cầu đã được kết nối',
    REJECTED: 'Dịch vụ đã từ chối yêu cầu',
    CANCELLED: 'Yêu cầu đã bị hủy',
    COMPLETED: 'Yêu cầu đã hoàn tất',
    EXPIRED: 'Yêu cầu đã hết hạn',
  };
  let notice = before.status !== request.status ? statusMessages[request.status] : undefined;
  if (!notice && before.progress !== request.progress) {
    if (request.progress === 'ARRIVED') notice = request.requestKind==='ASSISTANCE'?'Người hỗ trợ đã đến chỗ khách':'Tài xế đã đến điểm đón';
    if (request.progress === 'READY') notice = 'Quán đã chuẩn bị xong món';
  }
  const booking = state.bookings[requestId];
  if (!notice && booking && bookingBefore &&
      (booking.customerConfirmedAt !== bookingBefore.customerConfirmedAt ||
       booking.providerConfirmedAt !== bookingBefore.providerConfirmedAt)) {
    notice = 'Bên kia đã xác nhận hoàn tất yêu cầu';
  }
  return notice ? [mobileNotice(recipient, requestId, 'booking', notice, now)] : [];
}

export function pendingBookingAlerts(state: BookingState, requestId: string, now: number): BookingAlert[] {
  const request = state.requests[requestId];
  if (!request || request.expiresAt <= now) return [];
  if (request.status === 'PENDING_ACCEPTANCE' && request.serviceId) {
    const recipient = state.services[request.serviceId]?.ownerId;
    return recipient ? [{ id: requestId, requestId, recipient, kind: 'request', expiresAt: request.expiresAt }] : [];
  }
  if (request.status !== 'PENDING_OFFERS') return [];
  return Object.values(state.offers)
    .filter(offer => offer.requestId === requestId && offer.status === 'PENDING' && offer.expiresAt > now)
    .map(offer => ({
      id: offer.id,
      requestId,
      recipient: request.customerId,
      kind: 'offer',
      expiresAt: Math.min(offer.expiresAt, request.expiresAt),
    }));
}

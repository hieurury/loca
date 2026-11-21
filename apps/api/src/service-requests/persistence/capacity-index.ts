import type { BookingRequest } from '../domain/booking.js';

/** One pass over requests instead of rescanning the full history for each service. */
export function acceptedRequestsByService(requests: Record<string, BookingRequest>): Map<string, string[]> {
  const result = new Map<string, string[]>();
  for (const request of Object.values(requests)) {
    if (request.status !== 'ACCEPTED' || !request.serviceId) continue;
    const ids = result.get(request.serviceId) ?? [];
    ids.push(request.id);
    result.set(request.serviceId, ids);
  }
  return result;
}

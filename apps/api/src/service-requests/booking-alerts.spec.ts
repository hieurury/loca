import { describe, expect, it, vi } from 'vitest';
import type { EntityManager } from 'typeorm';
import { BookingService } from './booking.service.js';
import type { BookingPushService } from './booking-push.service.js';
import type { BookingStore } from './persistence/booking-store.js';
import { DEFAULT_POLICY, emptyBookingState } from './domain/booking.js';

const serviceId = 'd7b80729-695f-4742-8bd4-160099137c86';
const serviceTypeId = 'a39f1cb9-32ef-4fdd-902f-48d806f7ac7f';
const now = 1000;
const pickup = { lat: 10.03, lng: 105.77 };

function setup() {
  const state = emptyBookingState();
  state.services[serviceId] = {
    id: serviceId, serviceTypeId, ownerId: 'provider', point: pickup,
    eligible: true, enabled: true, available: true, limit: 1, occupied: [],
  };
  const operations: string[] = [];
  const enqueue = vi.fn(async () => {
    operations.push('enqueue');
    return true;
  });
  const flush = vi.fn(async () => { operations.push('flush'); });
  const store = {
    async transaction<T>(action: Parameters<BookingStore['transaction']>[0]): Promise<T> {
      const query = vi.fn(async (sql: string) => {
        if (sql.includes('booking.restrictions')) return [];
        if (sql.includes('SELECT DISTINCT st.id')) return [{ id: serviceTypeId }];
        return [{ id: 'active' }];
      });
      const result = await action(state, now, DEFAULT_POLICY, {query} as unknown as EntityManager);
      operations.push('commit');
      return result as T;
    },
  } as unknown as BookingStore;
  const booking = new BookingService(store, { enqueue, flush } as unknown as BookingPushService);
  return { booking, state, enqueue, flush, operations };
}

describe('booking response notifications', () => {
  it('alerts the service after commit once and stops after accepting on another client', async () => {
    const { booking, enqueue, flush, operations } = setup();
    const command = { type: 'create', serviceId, serviceTypeId, pickup };
    const request = await booking.command('customer', 'create-test', command) as { id: string };
    expect(enqueue).toHaveBeenLastCalledWith(expect.anything(), [], [
      { id: request.id, requestId: request.id, recipient: 'provider', kind: 'request', expiresAt: 31000 },
    ]);
    expect(operations).toEqual(['enqueue', 'commit', 'flush']);
    expect(await booking.command('customer', 'create-test', command)).toEqual(request);
    expect(flush).toHaveBeenCalledTimes(1);
    await booking.command('provider', 'accept-test', { type: 'accept', requestId: request.id });
    expect(enqueue).toHaveBeenLastCalledWith(expect.anything(), [
      expect.objectContaining({ id: request.id, recipient: 'provider' }),
    ], [expect.objectContaining({ requestId: request.id, recipient: 'customer',
      destination: 'booking', notice: 'Yêu cầu đã được kết nối', ring: false })]);
  });

  it('alerts the customer with the offer deadline and closes the same alert on rejection', async () => {
    const { booking, enqueue } = setup();
    const request = await booking.command('customer', 'create-test', {
      type: 'create', serviceTypeId, pickup, durationSeconds: 300, requirement: 'Cần xe',
    }) as { id: string };
    const offer = await booking.command('provider', 'offer-test', {
      type: 'offer', requestId: request.id, serviceId,
    }) as { id: string };
    expect(enqueue).toHaveBeenLastCalledWith(expect.anything(), [], [
      { id: offer.id, requestId: request.id, recipient: 'customer', kind: 'offer', expiresAt: 61000 },
    ]);
    await booking.command('customer', 'reject-test', { type: 'rejectOffer', offerId: offer.id });
    expect(enqueue).toHaveBeenLastCalledWith(expect.anything(), [
      expect.objectContaining({ id: offer.id, recipient: 'customer' }),
    ], []);
  });
});

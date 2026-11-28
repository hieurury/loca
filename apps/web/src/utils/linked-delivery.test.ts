import { describe, it, expect } from 'vitest'
import { buildLinkedDeliveryPrefill } from './linked-delivery'

describe('buildLinkedDeliveryPrefill', () => {
  it('prefills pickup coordinates, address, linked label, and item summary from ready preorder', () => {
    const result = buildLinkedDeliveryPrefill({
      preorderId: '12345678-aaaa-bbbb-cccc-1234567890ab',
      serviceName: 'Quán Cơm Thử NCC01',
      serviceAddress: '120 Đường 3/2, Cần Thơ',
      latitude: 10.032,
      longitude: 105.772,
      items: [
        { name: 'Cơm sườn', quantity: 2 },
        { name: 'Trà đá', quantity: 1 },
      ],
    })

    expect(result.linkedPreorderId).toBe('12345678-aaaa-bbbb-cccc-1234567890ab')
    expect(result.linkedLabel).toBe('#12345678 · Quán Cơm Thử NCC01')
    expect(result.pickup).toEqual({ lat: 10.032, lng: 105.772 })
    expect(result.pickupAddress).toBe('Quán Cơm Thử NCC01 · 120 Đường 3/2, Cần Thơ')
    expect(result.summary).toBe('Lấy món đơn #12345678: 2 × Cơm sườn, 1 × Trà đá')
  })

  it('handles missing coordinates gracefully and caps summary at 200 characters', () => {
    const longItems = Array.from({ length: 12 }, (_, idx) => ({
      name: `Món ăn đặc sản Cần Thơ số ${idx + 1}`,
      quantity: 1,
    }))
    const result = buildLinkedDeliveryPrefill({
      preorderId: 'abcdef12-0000-0000-0000-000000000000',
      serviceName: '',
      serviceAddress: '',
      latitude: null,
      longitude: undefined,
      items: longItems,
    })

    expect(result.pickup).toBeNull()
    expect(result.pickupAddress).toBe('')
    expect(result.linkedLabel).toBe('#abcdef12')
    expect(result.summary.length).toBeLessThanOrEqual(200)
    expect(result.summary.endsWith('…')).toBe(true)
  })
})

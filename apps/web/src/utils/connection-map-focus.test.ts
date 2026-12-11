import { describe, it, expect } from 'vitest'
import type { NearbyServiceItem } from '../services/service.service'
import {
  resolveConnectionMapFocus,
  selectDisplayedMapServices,
  selectPrivateConnectionMarkers,
  toFallbackMapService,
} from './connection-map-focus'

const makeService = (
  id: string,
  name: string,
  latitude = 10.03,
  longitude = 105.77,
): NearbyServiceItem => ({
  id,
  name,
  address: `${name} address`,
  latitude,
  longitude,
  categoryId: 'cat-1',
  categorySlug: 'sua-chua-cuu-ho',
  operatingStatus: 'AVAILABLE',
  approvalStatus: 'APPROVED',
  isActive: true,
  online: true,
})

describe('connection-map-focus', () => {
  const connected = makeService('svc-chu-ba', 'Sửa chữa chú Ba', 10.036, 105.786)
  const xichLo = makeService('svc-xich-lo', 'Xích lô anh Tài', 10.033, 105.784)
  const duThuyen = makeService('svc-du-thuyen', 'Du thuyền Ninh Kiều', 10.029, 105.785)
  const aiStaged = makeService('svc-ai', 'Dịch vụ AI', 10.031, 105.775)
  const nearbyServices = [connected, xichLo, duThuyen]

  it('keeps all nearby and staged services during normal map discovery', () => {
    const focus = resolveConnectionMapFocus([null, undefined])
    expect(focus).toEqual({ active: false, serviceIds: [], fallbackServices: [] })

    const displayed = selectDisplayedMapServices({
      nearbyServices,
      aiStagedServices: [aiStaged],
      aiTargetedService: aiStaged,
      isActivelyTargeted: true,
      connectionFocus: focus,
    })

    expect(displayed.map((s) => s.id)).toEqual([
      'svc-chu-ba',
      'svc-xich-lo',
      'svc-du-thuyen',
      'svc-ai',
    ])
  })

  it('keeps only the connected service (preferring live nearbyServices item) when viewing connection details', () => {
    const staleFallback = { ...connected, name: 'Stale fallback', latitude: 10.01 }
    const focus = resolveConnectionMapFocus([
      {
        active: true,
        serviceIds: ['svc-chu-ba'],
        fallbackServices: [staleFallback],
      },
    ])

    const displayed = selectDisplayedMapServices({
      nearbyServices,
      aiStagedServices: [aiStaged],
      aiTargetedService: aiStaged,
      isActivelyTargeted: true,
      connectionFocus: focus,
    })

    expect(displayed).toHaveLength(1)
    expect(displayed[0]).toBe(connected)
  })

  it('uses fallbackServices when the connected service is outside nearbyServices', () => {
    const outsideConnected = toFallbackMapService({
      id: 'svc-outside',
      name: 'Cứu hộ 24h',
      latitude: 10.045,
      longitude: 105.79,
      categorySlug: 'sua-chua-cuu-ho',
    })
    expect(outsideConnected).not.toBeNull()

    const focus = resolveConnectionMapFocus([
      {
        active: true,
        serviceIds: ['svc-outside'],
        fallbackServices: outsideConnected ? [outsideConnected] : [],
      },
    ])

    const displayed = selectDisplayedMapServices({
      nearbyServices: [xichLo, duThuyen],
      connectionFocus: focus,
    })

    expect(displayed).toHaveLength(1)
    expect(displayed[0]?.id).toBe('svc-outside')
    expect(displayed[0]?.name).toBe('Cứu hộ 24h')
  })

  it('returns an empty list for public requests without a bound serviceId', () => {
    const focus = resolveConnectionMapFocus([
      { active: true, serviceIds: [], fallbackServices: [] },
    ])

    const displayed = selectDisplayedMapServices({
      nearbyServices,
      aiStagedServices: [aiStaged],
      connectionFocus: focus,
    })

    expect(displayed).toEqual([])
  })

  it('restores all nearby services cleanly once connection detail closes', () => {
    const closedFocus = resolveConnectionMapFocus([null])
    const restored = selectDisplayedMapServices({
      nearbyServices,
      connectionFocus: closedFocus,
    })

    expect(restored.map((s) => s.id)).toEqual([
      'svc-chu-ba',
      'svc-xich-lo',
      'svc-du-thuyen',
    ])
  })

  it('strips unrelated public, freight, and AI draft markers during active connection views while preserving connection markers and deduping service synthetic IDs', () => {
    const duplicateIds = new Set([
      'preview-driver',
      'request-detail-origin',
      'delivery-service',
      'waiting-service',
      'waiting-customer',
    ])
    const draftPickup = { id: 'request-detail-1' }
    const duplicateOrigin = { id: 'request-detail-origin' }
    const deliveryPickup = { id: 'delivery-pickup' }
    const duplicateDeliverySvc = { id: 'delivery-service' }
    const publicReq = { id: 'public-request-abc' }
    const publicFreight = { id: 'public-delivery-xyz' }
    const aiDraft = { id: 'ai-draft-pickup' }
    const sessionFallback = [{ id: 'pickup-req-1' }]

    expect(
      selectPrivateConnectionMarkers({
        waitingMap: null,
        waitingMarkers: [],
        deliveryOpen: false,
        deliveryMarkers: [],
        privateSession: { request: { id: 'req-1' } },
        draftConnectionMarkers: [draftPickup, duplicateOrigin],
        privateSessionFallbackMarkers: sessionFallback,
        publicRequestMarkers: [publicReq],
        publicFreightMarkers: [publicFreight],
        aiDraftMarkers: [aiDraft],
        connectionFocusActive: true,
        duplicateServiceIds: duplicateIds,
      }),
    ).toEqual([draftPickup])

    expect(
      selectPrivateConnectionMarkers({
        waitingMap: null,
        waitingMarkers: [],
        deliveryOpen: true,
        deliveryMarkers: [deliveryPickup, duplicateDeliverySvc],
        privateSession: null,
        draftConnectionMarkers: [],
        privateSessionFallbackMarkers: [],
        publicRequestMarkers: [publicReq],
        publicFreightMarkers: [publicFreight],
        aiDraftMarkers: [aiDraft],
        connectionFocusActive: true,
        duplicateServiceIds: duplicateIds,
      }),
    ).toEqual([deliveryPickup])

    expect(
      selectPrivateConnectionMarkers({
        waitingMap: null,
        waitingMarkers: [],
        deliveryOpen: false,
        deliveryMarkers: [],
        privateSession: null,
        draftConnectionMarkers: [{ id: 'draft-pickup' }, { id: 'preview-driver' }],
        privateSessionFallbackMarkers: [],
        publicRequestMarkers: [publicReq],
        publicFreightMarkers: [publicFreight],
        aiDraftMarkers: [aiDraft],
        connectionFocusActive: true,
        duplicateServiceIds: duplicateIds,
      }),
    ).toEqual([{ id: 'draft-pickup' }])

    expect(
      selectPrivateConnectionMarkers({
        waitingMap: null,
        waitingMarkers: [],
        deliveryOpen: false,
        deliveryMarkers: [],
        privateSession: null,
        draftConnectionMarkers: [],
        privateSessionFallbackMarkers: [],
        publicRequestMarkers: [publicReq],
        publicFreightMarkers: [publicFreight],
        aiDraftMarkers: [aiDraft],
        connectionFocusActive: false,
        duplicateServiceIds: duplicateIds,
      }),
    ).toEqual([aiDraft, publicReq, publicFreight])
  })
})

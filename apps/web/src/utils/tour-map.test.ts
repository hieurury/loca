import { describe, expect, it } from 'vitest'
import {
  aiDraftToOverlayDays,
  buildFallbackTourLegs,
  buildTourDraftFromAi,
  buildTourLegsFromDirections,
  buildTourPolylineCoordinates,
  computeMarkerNudgeOffsets,
  computePolylineMidpoint,
  computeVisibleTourLegBadgeIds,
  flattenTourStopsForMap,
  formatTourTotalSummary,
  TOUR_LEG_BADGE_MIN_ZOOM,
  tourStopColor,
  type ActiveTourOverlay,
} from './tour-map.js'

describe('tour-map utilities', () => {
  const sampleOverlay: ActiveTourOverlay = {
    mode: 'saved',
    tourId: 'tour-1',
    title: 'Tour Cần Thơ 2 ngày',
    areaName: 'Ninh Kiều, Cần Thơ',
    selectedDay: 'all',
    days: [
      {
        day: 1,
        title: 'Ngày 1: Ninh Kiều',
        stops: [
          {
            order: 1,
            period: 'morning',
            entityType: 'service',
            entityId: 'svc-1',
            name: 'Bánh mì Ngọc Ngân',
            address: 'Hưng Lợi',
            categoryName: 'Ăn sáng',
            coordinates: [105.77, 10.03],
            thumbnailUrl: '/uploads/bm.jpg',
            currentlyOnline: false,
            available: true,
            note: 'Ăn sáng',
          },
          {
            order: 2,
            period: 'afternoon',
            entityType: 'tourism',
            entityId: 'tour-place-1',
            name: 'Bến Ninh Kiều',
            address: 'Hai Bà Trưng',
            categoryName: 'Khu vực văn hóa',
            coordinates: [105.787, 10.033],
            thumbnailUrl: null,
            available: true,
            note: 'Tham quan',
          },
        ],
      },
      {
        day: 2,
        title: 'Ngày 2: Bình Thủy',
        stops: [
          {
            order: 1,
            period: 'morning',
            entityType: 'tourism',
            entityId: 'tour-place-2',
            name: 'Đình Bình Thủy',
            address: 'Lê Hồng Phong',
            categoryName: 'Di tích lịch sử',
            coordinates: [105.741, 10.072],
            thumbnailUrl: null,
            available: true,
            note: 'Khám phá di tích',
          },
        ],
      },
    ],
  }

  it('flattens all stops sequentially across days and filters accurately by day', () => {
    const allStops = flattenTourStopsForMap(sampleOverlay)
    expect(allStops.map((s) => [s.order, s.name])).toEqual([
      [1, 'Bánh mì Ngọc Ngân'],
      [2, 'Bến Ninh Kiều'],
      [3, 'Đình Bình Thủy'],
    ])
    expect(buildTourPolylineCoordinates(allStops)).toEqual([
      [105.77, 10.03],
      [105.787, 10.033],
      [105.741, 10.072],
    ])

    const day2Only = flattenTourStopsForMap({ ...sampleOverlay, selectedDay: 2 })
    expect(day2Only).toHaveLength(1)
    expect(day2Only[0]).toMatchObject({ order: 1, name: 'Đình Bình Thủy', day: 2 })
  })

  it('colors tour stops distinctly by day (never matching user teal) and keeps offline or unavailable grey', () => {
    const day1 = tourStopColor({ entityType: 'tourism', available: true, day: 1 })
    const day2 = tourStopColor({ entityType: 'tourism', available: true, day: 2 })
    const day3 = tourStopColor({ entityType: 'service', currentlyOnline: true, available: true, day: 3 })
    expect(day1).toBe('#2563EB')
    expect(day2).toBe('#7C3AED')
    expect(day3).toBe('#EA580C')
    expect([day1, day2, day3]).not.toContain('#0F6E56')
    expect(
      tourStopColor({ entityType: 'service', currentlyOnline: false, available: true, day: 1 }),
    ).toBe('#6B7280')
    expect(
      tourStopColor({ entityType: 'tourism', available: false, day: 2 }),
    ).toBe('#6B7280')
  })

  it('builds enriched tour draft from AI structured payload & references', () => {
    const draft = buildTourDraftFromAi({
      itinerary: [
        {
          day: 1,
          title: 'Ngày 1 Cần Thơ',
          stops: [
            {
              period: 'morning',
              entityType: 'tourism',
              entityId: 't-1',
              name: 'Bến Ninh Kiều',
              coordinates: null,
              note: 'Dạo bờ sông',
            },
          ],
        },
      ],
      references: [
        {
          entityType: 'tourism',
          id: 't-1',
          name: 'Bến Ninh Kiều',
          address: 'Hai Bà Trưng',
          categoryName: 'Khu vực văn hóa',
          coordinates: [105.787, 10.033],
          thumbnailUrl: '/uploads/nk.webp',
          sourceLabel: 'Địa điểm du lịch LOCA',
        },
      ],
      missingData: [],
      actions: [],
    })

    expect(draft).not.toBeNull()
    expect(draft?.requiresConfirmation).toBe(true)
    const overlayDays = aiDraftToOverlayDays(draft!)
    expect(overlayDays[0]?.stops[0]).toMatchObject({
      order: 1,
      coordinates: [105.787, 10.033],
      thumbnailUrl: '/uploads/nk.webp',
      address: 'Hai Bà Trưng',
    })
  })

  it('computes polyline midpoint by path length and maps approach + tour legs', () => {
    const mid = computePolylineMidpoint([
      [105.77, 10.03],
      [105.78, 10.03],
      [105.78, 10.04],
    ])
    expect(mid[0]).toBeGreaterThan(105.775)
    expect(mid[1]).toBeGreaterThanOrEqual(10.03)

    const stops = flattenTourStopsForMap(sampleOverlay)
    const origin: [number, number] = [105.765, 10.025]
    const fallback = buildFallbackTourLegs(stops, origin, 'bike')
    expect(fallback.map((l) => [l.kind, l.fromOrder, l.toOrder])).toEqual([
      ['approach', null, 1],
      ['tour', 1, 2],
      ['tour', 2, 3],
    ])
    expect(fallback.every((l) => l.isFallback)).toBe(true)

    const real = buildTourLegsFromDirections(stops, origin, {
      vehicle: 'bike',
      totalDistanceMeters: 5000,
      totalDurationSeconds: 600,
      totalDistanceText: '5 km',
      totalDurationText: '10 phút',
      degraded: false,
      legs: [
        {
          index: 0,
          fromIndex: 0,
          toIndex: 1,
          coordinates: [origin, [105.768, 10.028], [105.77, 10.03]],
          distanceMeters: 900,
          durationSeconds: 120,
          distanceText: '900 m',
          durationText: '2 phút',
          isFallback: false,
        },
        {
          index: 1,
          fromIndex: 1,
          toIndex: 2,
          coordinates: [
            [105.77, 10.03],
            [105.787, 10.033],
          ],
          distanceMeters: 2000,
          durationSeconds: 240,
          distanceText: '2 km',
          durationText: '4 phút',
          isFallback: false,
        },
        {
          index: 2,
          fromIndex: 2,
          toIndex: 3,
          coordinates: [
            [105.787, 10.033],
            [105.741, 10.072],
          ],
          distanceMeters: 2100,
          durationSeconds: 240,
          distanceText: '2,1 km',
          durationText: '4 phút',
          isFallback: false,
        },
      ],
    })

    const summary = formatTourTotalSummary(real)
    expect(summary).toMatchObject({
      loading: false,
      degraded: false,
      approachDistanceText: '900 m',
      approachDurationText: '2 phút',
      tourDistanceText: '4,1 km',
      tourDurationText: '8 phút',
      legCount: 3,
    })
  })

  it('hides leg badges when zoom is low, pixel span is short, or labels collide; nudges crowded pins cleanly', () => {
    expect(
      computeVisibleTourLegBadgeIds({
        zoom: TOUR_LEG_BADGE_MIN_ZOOM - 0.5,
        legs: [
          {
            id: 'leg-1',
            kind: 'tour',
            startPx: { x: 0, y: 0 },
            endPx: { x: 240, y: 0 },
            midPx: { x: 120, y: 0 },
          },
        ],
        obstaclesPx: [],
      }).size,
    ).toBe(0)

    const visibleAtDetailZoom = computeVisibleTourLegBadgeIds({
      zoom: TOUR_LEG_BADGE_MIN_ZOOM + 0.5,
      legs: [
        {
          id: 'approach',
          kind: 'approach',
          startPx: { x: 0, y: 100 },
          endPx: { x: 220, y: 100 },
          midPx: { x: 110, y: 100 },
        },
        {
          id: 'too-short',
          kind: 'tour',
          startPx: { x: 300, y: 100 },
          endPx: { x: 340, y: 100 },
          midPx: { x: 320, y: 100 },
        },
        {
          id: 'colliding-obstacle',
          kind: 'tour',
          startPx: { x: 400, y: 200 },
          endPx: { x: 640, y: 200 },
          midPx: { x: 520, y: 200 },
        },
      ],
      obstaclesPx: [{ x: 520, y: 200, radiusX: 20, radiusY: 20 }],
    })
    expect([...visibleAtDetailZoom]).toEqual(['approach'])

    const crowded = computeMarkerNudgeOffsets([
      { key: 'self', x: 100, y: 100, fixed: true },
      { key: 'stop-1', x: 104, y: 103 },
      { key: 'stop-2', x: 300, y: 300 },
    ])
    expect(crowded['self']).toEqual({ dx: 0, dy: 0 })
    expect(Math.hypot(crowded['stop-1']!.dx, crowded['stop-1']!.dy)).toBeGreaterThan(0)
    expect(crowded['stop-2']).toEqual({ dx: 0, dy: 0 })
  })
})

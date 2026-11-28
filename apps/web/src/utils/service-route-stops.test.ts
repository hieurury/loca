import { expect, it } from 'vitest'
import { changeRouteStop, rightSideStop, stopsForPoints } from './service-route-stops'

it('places flags on the travel-side shoulder in either direction, including the last stop', () => {
  const northbound = [[105, 10], [105, 10.01]]
  for (const index of [0, 1]) {
    expect(rightSideStop(northbound, index)[0]).toBeGreaterThan(105)
    expect(rightSideStop([...northbound].reverse(), index)[0]).toBeLessThan(105)
  }
  expect(northbound).toEqual([[105, 10], [105, 10.01]])
})
it('drops only removed terminal waypoint stops while retaining metadata and indices', () => {
  const stops = [{ waypointIndex: 0, label: 'A' }, { waypointIndex: 2, dwellSeconds: 30 }]
  expect(stopsForPoints(stops, 2)).toEqual([{ waypointIndex: 0, label: 'A' }])
  expect(stops).toHaveLength(2)
  expect(stopsForPoints(undefined, 22)).toEqual([])
})
it('edits stop metadata without altering ordered route points or road geometry', () => {
  const route = { waypoints: [[105, 10], [106, 11]], geometry: { type: 'LineString', coordinates: [[105, 10], [106, 11]] }, stops: [{ waypointIndex: 0 }] }
  const changed = changeRouteStop(route, 1, { label: 'B', dwellSeconds: 0 })
  expect(changed.waypoints).toBe(route.waypoints)
  expect(changed.geometry).toBe(route.geometry)
  expect(changed.stops).toEqual([{ waypointIndex: 0 }, { waypointIndex: 1, label: 'B', dwellSeconds: 0 }])
  expect(changeRouteStop(changed, 0).stops).toEqual([{ waypointIndex: 1, label: 'B', dwellSeconds: 0 }])
  expect(changeRouteStop(route, 22, {})).toBe(route)
})

it('retains station photos and identity after reordering repeated coordinates or removing a waypoint', async () => {
  const { routeWithPoints } = await import('./service-route-stops')
  const route={waypoints:[[105,10],[106,11],[105,10]],waypointIds:['a','b','c'],stops:[{id:'station',waypointId:'c',waypointIndex:2,label:'Bến quay lại',imageUrls:['/uploads/quay.webp']}]}
  const reordered=routeWithPoints(route,[route.waypoints[2]!,route.waypoints[0]!],['c','a'])
  expect(reordered.stops).toEqual([{...route.stops[0],waypointIndex:0}])
  expect(routeWithPoints(route,[route.waypoints[0]!],['a']).stops).toEqual([])
  expect(route.stops[0]?.waypointIndex).toBe(2)
})
it('shows exactly two differently colored endpoints for an itinerary and keeps shaping points hidden', async () => {
  const { routeMarkers }=await import('./service-route-stops')
  const route={waypoints:[[105,10],[106,11],[107,12]],stops:[]}
  const markers=routeMarkers(route,'itinerary')
  expect(markers.map(m=>m.label)).toEqual(['Xuất phát','Kết thúc'])
  expect(markers.map(m=>m.waypointIndex)).toEqual([0,2])
  expect(markers.map(m=>m.point)).toEqual([route.waypoints[0],route.waypoints[2]])
  expect(markers[0]?.color).not.toBe(markers[1]?.color)
})
it('exposes stop metadata and waypointIndex on routeMarkers for interactive map popovers', async () => {
  const { routeMarkers } = await import('./service-route-stops')
  const route = {
    waypoints: [[105.78, 10.03], [105.79, 10.04]],
    stops: [
      {
        id: 'stop-1',
        waypointIndex: 1,
        label: 'Trạm Chợ Xuân Khánh',
        description: 'Gần cổng chính chợ',
        activities: ['pickup'],
        dwellSeconds: 45,
        imageUrls: ['/uploads/cho.webp'],
      },
    ],
  }
  const markers = routeMarkers(route, 'line')
  expect(markers).toHaveLength(1)
  expect(markers[0]).toMatchObject({
    waypointIndex: 1,
    id: 'stop-1',
    label: 'Trạm Chợ Xuân Khánh',
    description: 'Gần cổng chính chợ',
    activities: ['pickup'],
    dwellSeconds: 45,
    imageUrls: ['/uploads/cho.webp'],
  })
})

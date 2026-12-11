import { expect, it } from 'vitest'
import { servingRoute } from './serving-route'
import { isWaterwayRoute } from './waterway-route-chevron'
const details = () => ({ group: 'transport', serviceAreaMode: 'route', serviceRoute: { waypoints: [[105, 10], [106, 11]], geometry: { type: 'LineString', coordinates: [[105, 10], [105.5, 10.5], [106, 11]] }, stops: [{ waypointIndex: 1, label: 'Điểm tự khai báo', dwellSeconds: 15 }] } })
it('keeps approved road geometry distinct from shaping points and copies display data', () => {
  const source = details(), route = servingRoute(source)!
  expect(route.geometry.coordinates).toHaveLength(3)
  expect(route.waypoints).toHaveLength(2)
  expect(route.stops).toEqual(source.serviceRoute.stops)
  route.geometry.coordinates[0]![0] = 0
  expect(source.serviceRoute.geometry.coordinates[0]![0]).toBe(105)
})
it('does not make a straight line when geometry is missing or malformed', () => {
  for (const geometry of [undefined, { type: 'Polygon', coordinates: [[105, 10], [106, 11]] }, { type: 'LineString', coordinates: [[105, 10]] }, { type: 'LineString', coordinates: [[105, 91], [106, 11]] }, { type: 'LineString', coordinates: [['105', 10], [106, 11]] }]) {
    expect(servingRoute({ ...details(), serviceRoute: { ...details().serviceRoute, geometry } })).toBeNull()
  }
})
it('does not expose food or manual-area routes and drops invalid stop references', () => {
  expect(servingRoute({ ...details(), group: 'food' })).toBeNull()
  expect(servingRoute({ ...details(), serviceAreaMode: 'manual' })).toBeNull()
  const source = details(); source.serviceRoute.stops.push({ waypointIndex: 8, label: 'Out of range', dwellSeconds: 0 })
  expect(servingRoute(source)?.stops).toHaveLength(1)
})
it('preserves rich stop metadata (description, activities, imageUrls, id, null dwellSeconds) for map popovers', () => {
  const source = {
    group: 'transport',
    serviceAreaMode: 'route',
    serviceRoute: {
      waypoints: [[105, 10], [106, 11]],
      geometry: { type: 'LineString', coordinates: [[105, 10], [106, 11]] },
      stops: [
        {
          id: 'stop-1',
          waypointId: 'wp-1',
          waypointIndex: 0,
          label: 'Bến Ninh Kiều',
          description: 'Đón khách gần cổng công viên',
          imageUrls: ['/uploads/stop-1.webp'],
          activities: ['pickup', 'dropoff'],
          dwellSeconds: null,
        },
      ],
    },
  }
  const route = servingRoute(source)!
  expect(route.stops).toEqual(source.serviceRoute.stops)
})
it('preserves waterway metadata and identifies boat/provider_waterway routes', () => {
  const boatRoute = servingRoute({
    group: 'transport',
    vehicleType: 'boat',
    serviceAreaMode: 'route',
    serviceRoute: {
      vehicle: 'boat',
      pathSource: 'provider_waterway',
      waypoints: [[105.788, 10.033], [105.786, 10.026]],
      geometry: { type: 'LineString', coordinates: [[105.788, 10.033], [105.786, 10.026]] },
    },
  })!
  expect(boatRoute.vehicle).toBe('boat')
  expect(boatRoute.pathSource).toBe('provider_waterway')
  expect(isWaterwayRoute(boatRoute)).toBe(true)
  expect(isWaterwayRoute(servingRoute(details()))).toBe(false)
})

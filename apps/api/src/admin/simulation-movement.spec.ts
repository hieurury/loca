import { it, expect, vi } from 'vitest';
import {
  advanceMotion,
  motionStops,
  pathMetrics,
  routePoint,
} from './simulation-motion.js';
import { AdminSimulationService } from './admin-simulation.service.js';
const points = [
  { lat: 10, lng: 105 },
  { lat: 10, lng: 105.0001 },
  { lat: 10, lng: 105.0002 },
];
it('stops at the crossed station, retains dwell, then waits at the terminal before completion', () => {
  const path = pathMetrics(points);
  const m = {
    path,
    meters: 0,
    speed: 100,
    at: 0,
    stops: motionStops(
      path,
      points,
      [
        { waypointIndex: 1, dwellSeconds: 3 },
        { waypointIndex: 2, dwellSeconds: 2 },
      ],
      [0, 1, 2],
    ),
    nextStop: 0,
    dwellRemaining: 0,
  };
  expect(advanceMotion(m, 1000).speedKmH).toBe(0);
  expect(routePoint(path, m.meters)).toEqual(points[1]);
  expect(m.dwellRemaining).toBe(3);
  advanceMotion(m, 2000);
  expect(m.dwellRemaining).toBe(2);
  // Resuming after a paused period resets the tick origin, preserving remaining dwell.
  m.at = 100000;
  advanceMotion(m, 101000);
  expect(m.dwellRemaining).toBe(1);
  advanceMotion(m, 102000);
  expect(m.meters).toBe(path.cumulative[1]);
  expect(advanceMotion(m, 103000).completed).toBe(false);
  expect(m.meters).toBe(path.total);
  expect(m.dwellRemaining).toBe(2);
  advanceMotion(m, 104000);
  expect(advanceMotion(m, 105000).completed).toBe(true);
});
it('uses occurrence indices for a loop that revisits the same coordinate', () => {
  const loop = [points[0], points[1], points[0], points[2], points[0]];
  const path = pathMetrics(loop);
  const stops = motionStops(
    path,
    loop,
    [{ waypointIndex: 2 }, { waypointIndex: 4 }],
    [0, 1, 2, 3, 4],
  );
  expect(stops.map((s) => s.distance)).toEqual([
    path.cumulative[2],
    path.total,
  ]);
});
it('runs a published waterway even if the request selects a road vehicle, with no road call', async () => {
  const getDirections = vi.fn();
  const movement = new Map();
  const service: any = Object.assign(
    Object.create(AdminSimulationService.prototype),
    {
      queue: Promise.resolve(),
      motion: movement,
      state: { require: vi.fn() },
      presence: { onlineIds: async () => ['s'] },
      services: {
        getServiceById: async () => ({
          locationType: 'mobile',
          connectionDetails: {
            vehicleType: 'boat',
            movementPattern: 'itinerary',
            serviceRoute: {
              vehicle: 'boat',
              waypoints: points.map((p) => [p.lng, p.lat]),
              geometry: {
                type: 'LineString',
                coordinates: points.map((p) => [p.lng, p.lat]),
              },
              stops: [],
            },
          },
        }),
      },
      maps: { getDirections },
      applyPoint: vi.fn(),
      audit: vi.fn(),
      list: async () => ({}),
    },
  );
  await service.startMotion(
    { id: 'admin', sessionId: 'session' },
    's',
    12,
    'car',
    undefined,
    'published',
  );
  expect(movement.get('s').path.points).toEqual(points);
  expect(getDirections).not.toHaveBeenCalled();
});

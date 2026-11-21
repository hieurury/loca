import { BadRequestException } from '@nestjs/common';
import {
  validSimulationPoint,
  type SimulationPoint,
} from '../tracking/simulation-state.js';
export function meters(a: SimulationPoint, b: SimulationPoint) {
  const r = Math.PI / 180,
    h =
      Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
      Math.cos(a.lat * r) *
        Math.cos(b.lat * r) *
        Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}
export function decodeRoute(encoded: string) {
  if (typeof encoded !== 'string' || !encoded.length || encoded.length > 500000)
    throw new BadRequestException('Chưa có đường đi hợp lệ');
  let i = 0,
    lat = 0,
    lng = 0;
  const points: SimulationPoint[] = [];
  function part() {
    let value = 0,
      shift = 0,
      b;
    do {
      if (i >= encoded.length || shift > 30)
        throw new BadRequestException('Polyline không hợp lệ');
      b = encoded.charCodeAt(i++) - 63;
      if (b < 0 || b > 63)
        throw new BadRequestException('Polyline không hợp lệ');
      value |= (b & 31) << shift;
      shift += 5;
    } while (b >= 32);
    return value & 1 ? ~(value >> 1) : value >> 1;
  }
  while (i < encoded.length) {
    lat += part();
    lng += part();
    const p = { lat: lat / 1e5, lng: lng / 1e5 };
    if (!validSimulationPoint(p))
      throw new BadRequestException('Tuyến có tọa độ không hợp lệ');
    points.push(p);
  }
  if (points.length < 2) throw new BadRequestException('Cần ít nhất hai điểm');
  return points;
}
export function pathMetrics(points: SimulationPoint[]) {
  const cumulative = [0];
  for (let i = 1; i < points.length; i++)
    cumulative.push(cumulative.at(-1)! + meters(points[i - 1], points[i]));
  return { points, cumulative, total: cumulative.at(-1)! };
}
export function routePoint(
  path: ReturnType<typeof pathMetrics>,
  distance: number,
) {
  if (distance <= 0) return path.points[0];
  if (distance >= path.total) return path.points.at(-1)!;
  let i = 1;
  while (path.cumulative[i] < distance) i++;
  const span = path.cumulative[i] - path.cumulative[i - 1],
    t = span ? (distance - path.cumulative[i - 1]) / span : 0,
    a = path.points[i - 1],
    b = path.points[i];
  return { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
}

export function routeBearing(a: SimulationPoint, b: SimulationPoint) {
  const r = Math.PI / 180,
    y = Math.sin((b.lng - a.lng) * r) * Math.cos(b.lat * r),
    x =
      Math.cos(a.lat * r) * Math.sin(b.lat * r) -
      Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lng - a.lng) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
}

/** Match stops along ordered geometry, never restart a search at a crossing. */
export function motionStops(
  path: ReturnType<typeof pathMetrics>,
  waypoints: SimulationPoint[],
  stops: any[],
  indices?: number[],
) {
  let cursor = 0;
  const distances = waypoints.map((p, index) => {
    if (index === 0) return 0;
    if (index === waypoints.length - 1) return path.total;
    if (
      indices?.[index] !== undefined &&
      path.cumulative[indices[index]] !== undefined
    ) {
      cursor = indices[index];
      return path.cumulative[cursor];
    }
    let best = cursor,
      distance = Infinity;
    for (let i = cursor; i < path.points.length; i++) {
      const d = meters(p, path.points[i]);
      if (d < distance) {
        distance = d;
        best = i;
      }
    }
    cursor = best;
    return path.cumulative[best];
  });
  return [...stops]
    .sort((a, b) => a.waypointIndex - b.waypointIndex)
    .map((stop) => ({
      distance: distances[stop.waypointIndex],
      seconds: stop.dwellSeconds ?? 0,
      label: stop.label || `Trạm ${stop.waypointIndex + 1}`,
    }))
    .filter((stop) => Number.isFinite(stop.distance));
}

export function advanceMotion(
  m: {
    meters: number;
    speed: number;
    at: number;
    path: ReturnType<typeof pathMetrics>;
    stops: ReturnType<typeof motionStops>;
    nextStop: number;
    dwellRemaining: number;
  },
  now: number,
) {
  let seconds = Math.max(0, Math.min(5, (now - m.at) / 1000));
  m.at = now;
  if (m.dwellRemaining > 0) {
    const used = Math.min(seconds, m.dwellRemaining);
    m.dwellRemaining -= used;
    seconds -= used;
  }
  let moving = m.dwellRemaining <= 0;
  if (moving) {
    const next = Math.min(m.path.total, m.meters + (seconds * m.speed) / 3.6);
    const stop = m.stops[m.nextStop];
    if (stop && stop.distance <= next) {
      m.meters = stop.distance;
      m.dwellRemaining = stop.seconds;
      m.nextStop++;
      moving = false;
    } else m.meters = next;
  }
  const completed =
    m.meters >= m.path.total &&
    m.dwellRemaining <= 0 &&
    m.nextStop >= m.stops.length;
  return { speedKmH: !completed && moving ? m.speed : 0, completed };
}

import { BadRequestException } from '@nestjs/common';
import type { MapService } from '../map/map.service.js';

/** Geometry is always reconstructed from Directions, never trusted from a submitted profile. */
export async function resolveServiceAreaRoute(
  details: Record<string, any>,
  maps: Pick<MapService, 'getDirections'>,
): Promise<Record<string, any>> {
  if (details.group !== 'transport' || details.serviceAreaMode !== 'route')
    return details;
  const request = details.serviceRoute;
  if (request.vehicle === 'boat') {
    const coordinates = request.waypoints.map((p: number[]) => [...p]);
    let distanceMeters = 0;
    const rad = Math.PI / 180;
    for (let i = 1; i < coordinates.length; i++) {
      const a = coordinates[i - 1],
        b = coordinates[i];
      const h =
        Math.sin(((b[1] - a[1]) * rad) / 2) ** 2 +
        Math.cos(a[1] * rad) *
          Math.cos(b[1] * rad) *
          Math.sin(((b[0] - a[0]) * rad) / 2) ** 2;
      distanceMeters +=
        6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
    }
    if (distanceMeters > 3000000)
      throw new BadRequestException('Đường thủy quá dài');
    return {
      ...details,
      serviceRoute: {
        ...request,
        geometry: { type: 'LineString', coordinates },
        distanceMeters,
        waypointGeometryIndices: coordinates.map((_: unknown, i: number) => i),
        pathSource: 'provider_waterway',
      },
    };
  }
  const coordinates: number[][] = [];
  const waypointGeometryIndices = [0];
  let distanceMeters = 0,
    durationSeconds = 0;
  for (let i = 1; i < request.waypoints.length; i++) {
    // Keep long route submissions below the per-IP burst tier; no retry/fallback on quota failure.
    if (i > 1) await new Promise((resolve) => setTimeout(resolve, 250));
    const a = request.waypoints[i - 1],
      b = request.waypoints[i];
    const data = await maps.getDirections(
      `${a[1]},${a[0]}`,
      `${b[1]},${b[0]}`,
      request.vehicle,
    );
    const route = data?.routes?.[0],
      leg = route?.legs?.[0];
    const line = decodeRoute(route?.overview_polyline?.points);
    if (
      line.length < 2 ||
      !Number.isFinite(leg?.distance?.value) ||
      leg.distance.value < 0 ||
      !Number.isFinite(leg?.duration?.value) ||
      leg.duration.value < 0
    )
      throw new BadRequestException(
        'Không tìm được đường thực tế giữa các điểm đã chọn',
      );
    coordinates.push(...line);
    waypointGeometryIndices.push(coordinates.length - 1);
    distanceMeters += leg.distance.value;
    durationSeconds += leg.duration.value;
    if (coordinates.length > 30000 || distanceMeters > 3000000)
      throw new BadRequestException('Tuyến quá dài, hãy chọn phạm vi ngắn hơn');
  }
  return {
    ...details,
    serviceRoute: {
      ...request,
      geometry: { type: 'LineString', coordinates },
      distanceMeters,
      durationSeconds,
      waypointGeometryIndices,
      pathSource: 'road_directions',
    },
  };
}
export function decodeRoute(encoded: unknown): number[][] {
  if (typeof encoded !== 'string' || encoded.length > 200000) return [];
  const polyline = encoded;
  const points: number[][] = [];
  let index = 0,
    lat = 0,
    lng = 0;
  function number() {
    let shift = 0,
      result = 0,
      b = 0;
    do {
      if (index >= polyline.length || shift > 30)
        throw Error('Invalid polyline');
      b = polyline.charCodeAt(index++) - 63;
      if (b < 0 || b > 63) throw Error('Invalid polyline');
      result |= (b & 31) << shift;
      shift += 5;
    } while (b >= 32);
    return result & 1 ? ~(result >> 1) : result >> 1;
  }
  try {
    while (index < encoded.length) {
      lat += number();
      lng += number();
      if (Math.abs(lat / 1e5) > 90 || Math.abs(lng / 1e5) > 180) return [];
      points.push([lng / 1e5, lat / 1e5]);
    }
  } catch {
    return [];
  }
  return points;
}

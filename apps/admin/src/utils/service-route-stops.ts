/** A declared stop points at one ordered route waypoint; it is not a verified station. */
export interface DeclaredRouteStop {
  waypointIndex: number;
  waypointId?: string;
  id?: string;
  label?: string;
  description?: string;
  imageUrls?: string[];
  activities?: string[];
  dwellSeconds?: number | null;
}

export type ServingRoute = {
  movementPattern?: string;
  geometry: { type: "LineString"; coordinates: [number, number][] };
  waypoints?: [number, number][];
  stops?: DeclaredRouteStop[];
  distanceMeters?: number;
  vehicle?: string;
};

export type RouteMarkerItem = {
  point: [number, number];
  waypointIndex: number;
  label: string;
  color: string;
  number: string;
  id?: string;
  description?: string;
  imageUrls?: string[];
  activities?: string[];
  dwellSeconds?: number | null;
};

const validCoordPair = (p: unknown): p is [number, number] =>
  Array.isArray(p) &&
  p.length === 2 &&
  p.every((v) => typeof v === "number" && Number.isFinite(v)) &&
  Math.abs(p[0]!) <= 180 &&
  Math.abs(p[1]!) <= 90;

export function stopsForPoints(
  value: unknown,
  pointCount: number,
): DeclaredRouteStop[] {
  if (!Array.isArray(value) || pointCount <= 0) return [];
  return value
    .filter(
      (stop): stop is DeclaredRouteStop =>
        !!stop &&
        typeof stop === "object" &&
        Number.isInteger(stop.waypointIndex) &&
        stop.waypointIndex >= 0 &&
        stop.waypointIndex < pointCount,
    )
    .map((stop) => ({ ...stop }))
    .sort((a, b) => a.waypointIndex - b.waypointIndex);
}

/** Validate and normalize published route geometry and stops for Admin display. */
export function servingRoute(details: unknown): ServingRoute | null {
  if (!details || typeof details !== "object") return null;
  const d = details as Record<string, any>;
  if (d.group !== "transport" || d.serviceAreaMode !== "route") return null;
  const r = d.serviceRoute;
  const coordinates = r?.geometry?.coordinates;
  if (
    r?.geometry?.type !== "LineString" ||
    !Array.isArray(coordinates) ||
    coordinates.length < 2 ||
    coordinates.length > 30000 ||
    !coordinates.every(validCoordPair)
  ) {
    return null;
  }

  const waypoints =
    Array.isArray(r.waypoints) && r.waypoints.every(validCoordPair)
      ? r.waypoints.map((p: [number, number]) => [...p] as [number, number])
      : undefined;

  const stops =
    waypoints && Array.isArray(r.stops)
      ? stopsForPoints(r.stops, waypoints.length)
          .filter(
            (s) =>
              (s.id == null || typeof s.id === "string") &&
              (s.waypointId == null || typeof s.waypointId === "string") &&
              (s.label == null || typeof s.label === "string") &&
              (s.description == null || typeof s.description === "string") &&
              (s.imageUrls == null ||
                (Array.isArray(s.imageUrls) &&
                  s.imageUrls.every((u: unknown) => typeof u === "string"))) &&
              (s.activities == null ||
                (Array.isArray(s.activities) &&
                  s.activities.every((a: unknown) => typeof a === "string"))) &&
              (s.dwellSeconds == null ||
                (typeof s.dwellSeconds === "number" &&
                  Number.isFinite(s.dwellSeconds))),
          )
          .map((s) => ({
            waypointIndex: s.waypointIndex,
            ...(typeof s.id === "string" ? { id: s.id } : {}),
            ...(typeof s.waypointId === "string"
              ? { waypointId: s.waypointId }
              : {}),
            ...(typeof s.label === "string" ? { label: s.label } : {}),
            ...(typeof s.description === "string"
              ? { description: s.description }
              : {}),
            ...(Array.isArray(s.imageUrls)
              ? { imageUrls: [...s.imageUrls] }
              : {}),
            ...(Array.isArray(s.activities)
              ? { activities: [...s.activities] }
              : {}),
            ...(s.dwellSeconds === undefined
              ? {}
              : { dwellSeconds: s.dwellSeconds }),
          }))
      : undefined;

  return {
    ...(typeof d.movementPattern === "string"
      ? { movementPattern: d.movementPattern }
      : {}),
    geometry: {
      type: "LineString",
      coordinates: coordinates.map(
        (p: [number, number]) => [...p] as [number, number],
      ),
    },
    ...(waypoints ? { waypoints } : {}),
    ...(stops ? { stops } : {}),
    ...(typeof r.distanceMeters === "number" &&
    Number.isFinite(r.distanceMeters)
      ? { distanceMeters: r.distanceMeters }
      : {}),
    ...(typeof r.vehicle === "string" ? { vehicle: r.vehicle } : {}),
  };
}

export function routeMarkers(
  route: Record<string, any>,
  pattern?: string,
): RouteMarkerItem[] {
  const points: unknown[] = Array.isArray(route?.waypoints)
    ? route.waypoints
    : [];
  if (pattern === "itinerary") {
    if (
      points.length < 2 ||
      !validCoordPair(points[0]) ||
      !validCoordPair(points[points.length - 1])
    ) {
      return [];
    }
    return [
      {
        point: points[0],
        waypointIndex: 0,
        label: "Xuất phát",
        color: "#047857",
        number: "A",
      },
      {
        point: points[points.length - 1] as [number, number],
        waypointIndex: points.length - 1,
        label: "Kết thúc",
        color: "#b91c1c",
        number: "B",
      },
    ];
  }
  return stopsForPoints(route?.stops, points.length).flatMap((s, i) => {
    const pt = points[s.waypointIndex];
    if (!validCoordPair(pt)) return [];
    return [
      {
        point: pt,
        waypointIndex: s.waypointIndex,
        label: s.label || `Trạm ${i + 1}`,
        color: "#0f766e",
        number: String(i + 1),
        ...(s.id !== undefined ? { id: s.id } : {}),
        ...(s.description !== undefined ? { description: s.description } : {}),
        ...(s.imageUrls !== undefined ? { imageUrls: s.imageUrls } : {}),
        ...(s.activities !== undefined ? { activities: s.activities } : {}),
        ...(s.dwellSeconds !== undefined
          ? { dwellSeconds: s.dwellSeconds }
          : {}),
      },
    ];
  });
}

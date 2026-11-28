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

/** Display approximation in metres from the ordered route; the stored stop stays put. */
export function rightSideStop(
  points: number[][],
  index: number,
): [number, number] {
  const [lng, lat] = points[index]!;
  const next = points[index + 1];
  const previous = points[index - 1];
  const longitudeScale = Math.cos((lat * Math.PI) / 180);
  for (const [from, to] of [
    [points[index], next],
    [previous, points[index]],
  ]) {
    if (!from || !to) continue;
    const east = (to[0]! - from[0]!) * longitudeScale;
    const north = to[1]! - from[1]!;
    const length = Math.hypot(east, north);
    if (!length || longitudeScale < 1e-6) continue;
    const offset = 6 / 111320 / length;
    return [lng! + (north * offset) / longitudeScale, lat! - east * offset];
  }
  return [lng!, lat!];
}
export function stopsForPoints(
  value: unknown,
  pointCount: number,
): DeclaredRouteStop[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (stop): stop is DeclaredRouteStop =>
        !!stop &&
        Number.isInteger(stop.waypointIndex) &&
        stop.waypointIndex >= 0 &&
        stop.waypointIndex < pointCount,
    )
    .map((stop) => ({ ...stop }))
    .sort((a, b) => a.waypointIndex - b.waypointIndex);
}
export function changeRouteStop(
  route: Record<string, any>,
  waypointIndex: number,
  value?: Omit<DeclaredRouteStop, "waypointIndex">,
): Record<string, any> {
  const count = route.waypoints?.length || 0;
  if (
    !Number.isInteger(waypointIndex) ||
    waypointIndex < 0 ||
    waypointIndex >= count
  )
    return route;
  const stops = stopsForPoints(route.stops, count).filter(
    (stop) => stop.waypointIndex !== waypointIndex,
  );
  if (value) stops.push({ waypointIndex, ...value });
  return {
    ...route,
    stops: stops.sort((a, b) => a.waypointIndex - b.waypointIndex),
  };
}

export const pointId = () => crypto.randomUUID();
/** Rebase stop indices by identity; revisiting a coordinate is a separate occurrence. */
export function routeWithPoints(
  route: Record<string, any>,
  points: number[][],
  ids: string[],
): Record<string, any> {
  const previousIds: string[] =
    route.waypointIds ??
    (route.waypoints ?? []).map((_: unknown, i: number) => ids[i] ?? pointId());
  const stops = stopsForPoints(route.stops, previousIds.length).flatMap(
    (stop) => {
      const waypointId = stop.waypointId ?? previousIds[stop.waypointIndex];
      const index = ids.indexOf(waypointId!);
      return index < 0
        ? []
        : [
            {
              ...stop,
              id: stop.id ?? pointId(),
              waypointId,
              waypointIndex: index,
            },
          ];
    },
  );
  return {
    ...route,
    waypoints: points,
    waypointIds: ids,
    stops: stops.sort((a, b) => a.waypointIndex - b.waypointIndex),
  };
}
export function routeMarkers(route: Record<string, any>, pattern?: string) {
  const points = route.waypoints ?? [];
  if (pattern === "itinerary")
    return points.length < 2
      ? []
      : [
          {
            point: points[0],
            waypointIndex: 0,
            label: "Xuất phát",
            color: "#047857",
            number: "A",
          },
          {
            point: points[points.length - 1],
            waypointIndex: points.length - 1,
            label: "Kết thúc",
            color: "#b91c1c",
            number: "B",
          },
        ];
  return stopsForPoints(route.stops, points.length).map((s, i) => {
    const id = (s as { id?: string }).id;
    return {
      point: points[s.waypointIndex],
      waypointIndex: s.waypointIndex,
      label: s.label || `Trạm ${i + 1}`,
      color: "#0f766e",
      number: String(i + 1),
      ...(id !== undefined ? { id } : {}),
      ...(s.description !== undefined ? { description: s.description } : {}),
      ...(s.imageUrls !== undefined ? { imageUrls: s.imageUrls } : {}),
      ...(s.activities !== undefined ? { activities: s.activities } : {}),
      ...(s.dwellSeconds !== undefined ? { dwellSeconds: s.dwellSeconds } : {}),
    };
  });
}

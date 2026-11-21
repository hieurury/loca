/** Vue's numeric inputs can produce numbers as well as strings. */
export function simulationPointFromFields(
  lat: unknown,
  lng: unknown,
): { lat: number; lng: number } | null {
  if (
    !["string", "number"].includes(typeof lat) ||
    !["string", "number"].includes(typeof lng) ||
    String(lat).trim() === "" ||
    String(lng).trim() === ""
  )
    return null;
  const point = { lat: Number(lat), lng: Number(lng) };
  return Number.isFinite(point.lat) &&
    Number.isFinite(point.lng) &&
    Math.abs(point.lat) <= 90 &&
    Math.abs(point.lng) <= 180
    ? point
    : null;
}

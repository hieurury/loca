/** LOCA's 2D GeoJSON exchange profile. Validation does not grant access. */
export type Position = [longitude: number, latitude: number];
export type Point = { type: 'Point'; coordinates: Position };
export type LineString = { type: 'LineString'; coordinates: Position[] };
export type Geometry = Point | LineString;
export type Properties = Record<string, unknown>;
export interface Feature<G extends Geometry | null = Geometry | null, P extends Properties = Properties> {
  type: 'Feature';
  id: string;
  geometry: G;
  properties: P;
}
export interface FeatureCollection<G extends Geometry | null = Geometry | null, P extends Properties = Properties> {
  type: 'FeatureCollection';
  features: Feature<G, P>[];
  metadata?: Properties;
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isPosition(value: unknown): value is Position {
  return Array.isArray(value) && value.length === 2 &&
    typeof value[0] === 'number' && Number.isFinite(value[0]) && Math.abs(value[0]) <= 180 &&
    typeof value[1] === 'number' && Number.isFinite(value[1]) && Math.abs(value[1]) <= 90;
}

export function isGeometry(value: unknown): value is Geometry {
  if (!object(value)) return false;
  if (value.type === 'Point') return isPosition(value.coordinates);
  return value.type === 'LineString' && Array.isArray(value.coordinates) &&
    value.coordinates.length >= 2 && value.coordinates.every(isPosition);
}

/** Strict LOCA subset, not a validator for every geometry allowed by RFC7946. */
export function isFeature(value: unknown): value is Feature {
  return object(value) && value.type === 'Feature' && typeof value.id === 'string' &&
    value.id.trim().length > 0 && Object.hasOwn(value, 'geometry') &&
    (value.geometry === null || isGeometry(value.geometry)) && object(value.properties);
}

export function isFeatureCollection(value: unknown): value is FeatureCollection {
  return object(value) && value.type === 'FeatureCollection' && Array.isArray(value.features) &&
    value.features.every(isFeature) && (!Object.hasOwn(value, 'metadata') || object(value.metadata));
}

/** Never coerces strings, invents coordinates, or guesses the coordinate order. */
export function toPoint(value: { latitude: unknown; longitude: unknown } | { lat: unknown; lng: unknown }): Point {
  const coordinates: unknown = 'latitude' in value
    ? [value.longitude, value.latitude]
    : [value.lng, value.lat];
  if (!isPosition(coordinates)) throw new TypeError('Invalid longitude/latitude pair');
  return { type: 'Point', coordinates };
}

export function fromPoint(value: unknown): { latitude: number; longitude: number } {
  if (!object(value) || value.type !== 'Point' || !isPosition(value.coordinates)) {
    throw new TypeError('Expected a valid 2D Point');
  }
  return { longitude: value.coordinates[0], latitude: value.coordinates[1] };
}

export function toLineString(coordinates: unknown): LineString {
  const geometry = { type: 'LineString', coordinates };
  if (!isGeometry(geometry) || geometry.type !== 'LineString') {
    throw new TypeError('LineString requires at least two valid positions');
  }
  return { type: 'LineString', coordinates: geometry.coordinates.map(([lng, lat]) => [lng, lat]) };
}

export function feature<G extends Geometry | null, P extends Properties>(id: string, geometry: G, properties: P): Feature<G, P> {
  const result: Feature<G, P> = { type: 'Feature', id, geometry, properties };
  if (!isFeature(result)) throw new TypeError('Invalid LOCA Feature');
  return result;
}

/** Map collections omit explicitly missing geometry; malformed data is rejected. */
export function mapCollection<G extends Geometry, P extends Properties>(
  features: readonly Feature<G | null, P>[], metadata?: Properties,
): FeatureCollection<G, P> {
  if (!features.every(isFeature) || (metadata !== undefined && !object(metadata))) {
    throw new TypeError('Invalid LOCA FeatureCollection');
  }
  const visible = features.filter((item): item is Feature<G, P> => item.geometry !== null);
  return { type: 'FeatureCollection', features: visible, ...(metadata === undefined ? {} : { metadata }) };
}

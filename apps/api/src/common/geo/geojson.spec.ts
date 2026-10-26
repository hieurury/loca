import { describe, expect, it } from 'vitest';
import { feature, fromPoint, isFeature, isFeatureCollection, isGeometry, isPosition, mapCollection, toLineString, toPoint } from './geojson.js';

describe('LOCA GeoJSON exchange boundaries', () => {
  it('roundtrips both named coordinate formats without reversing axes', () => {
    const point = toPoint({ latitude: 10.7769, longitude: 106.7009 });
    expect(point).toEqual({ type: 'Point', coordinates: [106.7009, 10.7769] });
    expect(toPoint({ lat: 10.7769, lng: 106.7009 })).toEqual(point);
    expect(fromPoint(point)).toEqual({ latitude: 10.7769, longitude: 106.7009 });
  });
  it.each([[0, 0], [-180, -90], [180, 90]])('accepts valid boundary %j', (lng, lat) => {
    expect(isPosition([lng, lat])).toBe(true);
  });
  it.each([
    [181, 10], [105, 91], [NaN, 10], [105, Infinity], ['105', 10],
    [105], [105, 10, 2], [undefined, 10], [null, 10],
  ])('rejects malformed position %j', (...position) => {
    expect(isPosition(position)).toBe(false);
    if (position.length <= 2) {
      expect(() => toPoint({ lng: position[0], lat: position[1] })).toThrow(TypeError);
    }
  });
  it('does not turn a missing point into zero or accept a LineString as a Point', () => {
    expect(() => fromPoint(null)).toThrow(TypeError);
    expect(() => fromPoint({ type: 'LineString', coordinates: [[105, 10], [106, 11]] })).toThrow(TypeError);
  });
  it('rejects incomplete lines and copies valid route coordinates', () => {
    for (const positions of [[], [[105, 10]], [[105, 10], [105, 95]]]) {
      expect(() => toLineString(positions)).toThrow(TypeError);
    }
    const source = [[105, 10], [106, 11]];
    const line = toLineString(source);
    source[0][0] = 0;
    expect(line.coordinates[0]).toEqual([105, 10]);
  });
  it('preserves stable id/properties and represents missing detail geometry explicitly', () => {
    const item = feature('service-1', toPoint({ lat: 0, lng: 0 }), { name: 'Example' });
    expect(isFeature(JSON.parse(JSON.stringify(item)))).toBe(true);
    expect(feature('missing', null, {})).toMatchObject({ geometry: null });
    expect(isFeature({ type: 'Feature', id: 'x', properties: {} })).toBe(false);
    expect(() => feature('', null, {})).toThrow(TypeError);
    expect(isFeature({ ...item, properties: null })).toBe(false);
  });
  it('omits missing map geometry, retains valid zero, and supports empty collections', () => {
    const point = feature('zero', toPoint({ lat: 0, lng: 0 }), {});
    const collection = mapCollection([point, feature('missing', null, {})], { count: 1 });
    expect(collection.features).toEqual([point]);
    expect(isFeatureCollection(collection)).toBe(true);
    expect(mapCollection([])).toEqual({ type: 'FeatureCollection', features: [] });
    expect(isFeatureCollection({ type: 'FeatureCollection', features: [null] })).toBe(false);
  });
  it('does not claim to validate unsupported GeoJSON geometries', () => {
    expect(isGeometry({ type: 'Polygon', coordinates: [] })).toBe(false);
    expect(isPosition([10, 105])).toBe(false);
    // Both values fit both axes: validation cannot infer semantic reversal.
    expect(isPosition([10, 20])).toBe(true);
  });
});

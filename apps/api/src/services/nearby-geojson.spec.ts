import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ServicesController } from './services.controller.js';
import { ServicesService } from './services.service.js';
import { nearbyGeoJSON, nearbyRepresentation } from './nearby-geojson.js';

const legacy = { items: [{ id: 'service-1', name: 'Taxi', latitude: 10, longitude: 105, distanceMeters: '250.0', operatingStatus: 'AVAILABLE', secret: 'not-public' }], count: 1, center: { lat: 10, lng: 105 }, radiusKm: 1 };
describe('nearby representation negotiation', () => {
  it.each([
    [undefined, 'json'], ['*/*', 'json'], ['application/*', 'json'], ['application/json', 'json'],
    ['application/geo+json', 'geojson'], ['application/json;q=0.4,application/geo+json;q=0.9', 'geojson'],
    ['application/geo+json;q=0,*/*;q=1', 'json'],
    ['application/json;q=0,application/*;q=1', 'geojson'],
    ['application/geo+json,application/json', 'json'],
  ])('selects %s -> %s', (header, expected) => expect(nearbyRepresentation(header)).toBe(expected));
  it.each(['text/html', 'application/json;q=0,application/geo+json;q=0'])('rejects unsupported %s', header => {
    expect(() => nearbyRepresentation(header)).toThrow(/Supported/);
  });
  it.each(['broken', 'application/json;q=2', 'application/json;q=x', 'application/json;q=0.5;q=0.3'])('rejects malformed %s', header => {
    expect(() => nearbyRepresentation(header)).toThrow(/Invalid Accept/);
  });
  it('allowlists properties and never invents coordinates for null/invalid rows', () => {
    const result = nearbyGeoJSON({ ...legacy, radiusKm: 100, items: [...legacy.items, { id: 'missing', latitude: null, longitude: null }] });
    expect(result.features).toHaveLength(1);
    expect(result.features[0]).toMatchObject({ id: 'service-1', geometry: { coordinates: [105, 10] }, properties: { distanceMeters: 250 } });
    expect(result.features[0].properties).not.toHaveProperty('secret');
    expect(result.features[0].properties).not.toHaveProperty('latitude');
    expect(result.metadata).toMatchObject({ count: 1, radiusMeters: 50000 });
  });
});

describe('nearby HTTP compatibility', () => {
  let app: INestApplication;
  const getNearbyServices = vi.fn().mockResolvedValue(legacy);
  beforeAll(async () => {
    const module = await Test.createTestingModule({ controllers: [ServicesController], providers: [{ provide: ServicesService, useValue: { getNearbyServices } }] }).overrideGuard(JwtAuthGuard).useValue({ canActivate: () => true }).overrideGuard(OptionalJwtAuthGuard).useValue({ canActivate: () => true }).overrideGuard(RolesGuard).useValue({ canActivate: () => true }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();
  });
  afterAll(async () => { await app?.close(); });
  it('keeps legacy JSON and query inputs unchanged', async () => {
    const response = await request(app.getHttpServer()).get('/services/nearby?lat=10&lng=105&radius=1');
    expect(response.status).toBe(200);
    expect(response.body).toEqual(legacy);
    expect(response.headers.vary).toContain('Accept');
    expect(getNearbyServices.mock.calls.at(-1)?.[0]).toMatchObject({ lat: 10, lng: 105, radius: 1 });
  });
  it('serves GeoJSON on the same URL', async () => {
    const response = await request(app.getHttpServer()).get('/services/nearby?lat=10&lng=105').set('Accept', 'application/geo+json');
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/geo+json');
    expect(response.headers.vary).toContain('Accept');
    expect(response.body.features[0].geometry).toEqual({ type: 'Point', coordinates: [105, 10] });
  });
  it('returns JSON errors and Vary for invalid Accept and invalid query', async () => {
    for (const [url, accept, status] of [
      ['/services/nearby?lat=10&lng=105', 'text/html', 406],
      ['/services/nearby?lat=10&lng=105', 'broken', 400],
      ['/services/nearby?lat=oops&lng=105', 'application/geo+json', 400],
      ['/services/nearby?lat=91&lng=105', 'application/geo+json', 400],
      ['/services/nearby?lat=10&lng=181', 'application/json', 400],
    ] as const) {
      const response = await request(app.getHttpServer()).get(url).set('Accept', accept);
      expect(response.status).toBe(status);
      expect(response.headers['content-type']).toContain('application/json');
      expect(response.headers.vary).toContain('Accept');
    }
  });
});

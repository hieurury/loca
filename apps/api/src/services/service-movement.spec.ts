import { describe, it, expect, vi } from 'vitest';
import {
  profileBaseLocation,
  assertProfileMovement,
  allowedLocationTypes,
} from './service-movement.js';
import { validateConnectionDetails } from './connection-details.js';
import { resolveServiceAreaRoute } from './service-area-route.js';
import { ServicesService } from './services.service.js';
const points = [
  [105.77, 10.03],
  [105.78, 10.04],
  [105.79, 10.03],
];
const itinerary = {
  schemaVersion: 2,
  group: 'transport',
  movementPattern: 'itinerary',
  serviceAreaMode: 'route',
  vehicleType: 'boat',
  serviceRoute: {
    vehicle: 'boat',
    waypoints: points,
    waypointIds: ['a', 'b', 'c'],
    stops: [],
  },
};
describe('reviewed service movement', () => {
  it('keeps GPS coordinates out of a mobile base on a partial edit', () => {
    expect(
      profileBaseLocation(
        null,
        { latitude: 10, longitude: 105 },
        'di-chuyen',
        {},
      ),
    ).toBeNull();
    expect(
      profileBaseLocation(
        null,
        { locationType: 'mobile', latitude: 10, longitude: 105 },
        'di-chuyen',
        {},
      ),
    ).toBeNull();
  });
  it('allows a rescue base or mobile rescue vehicle without changing its category', () => {
    expect(allowedLocationTypes('sua-chua-cuu-ho')).toEqual([
      'fixed',
      'mobile',
    ]);
    expect(
      profileBaseLocation(
        null,
        { locationType: 'fixed', latitude: 10, longitude: 105 },
        'sua-chua-cuu-ho',
        {},
      ),
    ).toBe('POINT(105 10)');
  });
  it('validates merged state even when a PATCH omits the itinerary', () => {
    expect(() =>
      profileBaseLocation(
        null,
        { locationType: 'fixed', latitude: 10, longitude: 105 },
        'van-tai',
        itinerary,
      ),
    ).toThrow('Di động');
    expect(() =>
      profileBaseLocation(
        null,
        { locationType: 'fixed', latitude: 10, longitude: 105 },
        'di-chuyen',
        {},
      ),
    ).toThrow('chỉ đăng ký Di động');
    expect(() =>
      profileBaseLocation(null, { locationType: 'fixed' }, 'an-uong', {}),
    ).toThrow('điểm đăng ký');
  });
  it('rejects invalid location choices and a half-coordinate update', () => {
    expect(() =>
      profileBaseLocation(null, { locationType: 'route' }, 'van-tai', {}),
    ).toThrow();
    expect(() =>
      profileBaseLocation(null, { latitude: 10 }, 'van-tai', {}),
    ).toThrow();
  });
  it('rebuilds water geometry from ordered points and never calls road Directions', async () => {
    const maps = { getDirections: vi.fn() };
    const validated = validateConnectionDetails(
      {
        ...itinerary,
        serviceRoute: {
          ...itinerary.serviceRoute,
          geometry: {
            type: 'LineString',
            coordinates: [
              [0, 0],
              [1, 1],
            ],
          },
        },
      },
      'di-chuyen',
    );
    const result = await resolveServiceAreaRoute(validated, maps);
    expect(result.serviceRoute.geometry.coordinates).toEqual(points);
    expect(result.serviceRoute.waypointGeometryIndices).toEqual([0, 1, 2]);
    expect(result.serviceRoute).not.toHaveProperty('durationSeconds');
    expect(result.serviceRoute.pathSource).toBe('provider_waterway');
    expect(maps.getDirections).not.toHaveBeenCalled();
  });
  it('keeps station identity, directions and photos; unknown dwell is not zero', () => {
    const stops = [
      {
        id: 'stop-b',
        waypointId: 'b',
        waypointIndex: 1,
        label: ' Bến giữa ',
        description: 'Cổng phía sông',
        imageUrls: ['/uploads/stop.webp'],
        activities: ['pickup'],
        dwellSeconds: null,
      },
    ];
    const result: any = validateConnectionDetails(
      {
        ...itinerary,
        movementPattern: 'line',
        serviceRoute: { ...itinerary.serviceRoute, stops },
      },
      'di-chuyen',
    );
    expect(result.serviceRoute.stops[0]).toEqual({
      ...stops[0],
      label: 'Bến giữa',
    });
  });
  for (const patch of [
    { movementPattern: 'free' },
    { movementPattern: 'line' },
    {
      serviceRoute: {
        ...itinerary.serviceRoute,
        stops: [{ waypointIndex: 1, label: 'Bến' }],
      },
    },
    {
      serviceRoute: { ...itinerary.serviceRoute, waypointIds: ['a', 'a', 'b'] },
    },
    {
      movementPattern: 'line',
      serviceRoute: {
        ...itinerary.serviceRoute,
        stops: [{ waypointIndex: 1, waypointId: 'a', label: 'Bến' }],
      },
    },
    {
      movementPattern: 'line',
      serviceRoute: {
        ...itinerary.serviceRoute,
        stops: [
          {
            waypointIndex: 1,
            label: 'Bến',
            imageUrls: ['javascript:alert(1)'],
          },
        ],
      },
    },
    { serviceRoute: { ...itinerary.serviceRoute, vehicle: 'car' } },
  ])
    it('rejects contradictory route metadata ' + JSON.stringify(patch), () =>
      expect(() =>
        validateConnectionDetails({ ...itinerary, ...patch }, 'di-chuyen'),
      ).toThrow(),
    );
  it('blocks publishing a fixed profile that contains a mobile itinerary', () =>
    expect(() => assertProfileMovement('POINT(105 10)', itinerary)).toThrow());
  it('preserves MOBILE when the pending-profile branch receives coordinates from a mobile editor', async () => {
    const profile: any = {
      id: 'p',
      status: 'PENDING',
      baseLocation: null,
      connectionDetails: {},
    };
    const query = vi.fn(async () => [
      { id: 'type', categorySlug: 'di-chuyen' },
    ]);
    const save = vi.fn(async (v) => v);
    const service: any = Object.assign(
      Object.create(ServicesService.prototype),
      {
        serviceRepo: {
          findOne: async () => ({
            id: 's',
            ownerId: 'o',
            serviceTypeId: 'type',
            approvalStatus: 'PENDING',
            baseLocation: null,
          }),
          save,
        },
        profileRepo: { findOne: async () => profile, save },
        dataSource: { query },
      },
    );
    await service.updateService('s', 'o', {
      name: 'Xe du lịch',
      latitude: 10,
      longitude: 105,
    });
    expect(profile.baseLocation).toBeNull();
    expect(
      query.mock.calls.some(([sql]) =>
        sql.includes('UPDATE services SET base_location'),
      ),
    ).toBe(false);
  });
});

for (const mobile of [true,false]) it(`changes sharing only when a reviewed profile changes location type, mobile=${mobile}`,async()=>{
  const current:any={id:'s',ownerId:'owner',approvalStatus:'APPROVED',baseLocation:mobile?'POINT(105 10)':null,isActive:true};
  const pending:any={id:'p',serviceId:'s',status:'PENDING',baseLocation:mobile?null:'POINT(106 11)',connectionDetails:{}};
  const presence:any={serviceId:'s',locationSharingEnabled:!mobile,status:'BUSY'};
  const save=vi.fn(async(_type,value)=>value);
  const runner={connect:vi.fn(),startTransaction:vi.fn(),commitTransaction:vi.fn(),rollbackTransaction:vi.fn(),release:vi.fn(),manager:{save}};
  const service:any=Object.assign(Object.create(ServicesService.prototype),{
    serviceRepo:{findOne:async()=>current},profileRepo:{findOne:async()=>pending},revisionRepo:{findOne:async()=>null},presenceRepo:{findOne:async()=>presence},auditRepo:{create:(v:any)=>v},dataSource:{createQueryRunner:()=>runner},
  });
  await service.approveRevision('s','p','admin');
  expect(current.baseLocation).toBe(pending.baseLocation);
  expect(presence.locationSharingEnabled).toBe(mobile);
  expect(presence.status).toBe('BUSY');expect(current.isActive).toBe(true);
  expect(runner.commitTransaction).toHaveBeenCalled();
});

import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:latlong2/latlong.dart';
import 'package:loca_mobile/core/services/mobile_api_service.dart';

void main() {
  test('itinerary exposes only start and finish markers while retaining the full path', () {
    const service = NearbyService(
      id: 'boat',
      name: 'Du thuyền',
      address: 'Bến',
      latitude: 10,
      longitude: 105,
      categoryName: 'Di chuyển',
      servingRoute: [LatLng(10, 105), LatLng(10.1, 105.1), LatLng(10.2, 105.2)],
      connectionDetails: {
        'movementPattern': 'itinerary',
        'serviceAreaMode': 'route',
        'serviceRoute': {
          'waypoints': [
            [105, 10],
            [105.1, 10.1],
            [105.2, 10.2],
          ],
          'stops': [],
        },
      },
    );
    expect(service.servingRoute, hasLength(3));
    expect(service.servingEndpoints.map((p) => p.label), [
      'Xuất phát',
      'Kết thúc',
    ]);
    expect(service.servingEndpoints.first.start, isTrue);
    expect(service.servingEndpoints.last.start, isFalse);
    expect(service.servingStops, isEmpty);
  });

  test('Decreasing route coordinates decode without unsigned jumps', () {
    final p = MobileApiService.decodePolyline("aff|@ixqdShc@r[");
    expect(p.length, 2);
    expect(p.last.latitude, closeTo(10.0254, 0.00001));
    expect(p.last.longitude, closeTo(105.76843, 0.00001));
  });
  test(
    'Empty nearby response stays empty instead of showing sample services',
    () async {
      final client = MockClient((request) async {
        expect(request.headers['Accept'], 'application/geo+json');
        return http.Response(
          '{"type":"FeatureCollection","features":[]}',
          200,
          headers: {'content-type': 'application/geo+json'},
        );
      });
      expect(
        await MobileApiService.getNearbyServices(
          lat: 10,
          lng: 105,
          client: client,
        ),
        isEmpty,
      );
    },
  );
  test(
    'GeoJSON maps a service to native UI coordinates and preserves zero',
    () async {
      final client = MockClient(
        (request) async => http.Response(
          jsonEncode({
            'type': 'FeatureCollection',
            'features': [
              {
                'type': 'Feature',
                'id': 'service-1',
                'geometry': {
                  'type': 'Point',
                  'coordinates': [0, 0],
                },
                'properties': {
                  'name': 'Taxi',
                  'distanceMeters': 250,
                  'locationType': 'mobile',
                },
              },
            ],
          }),
          200,
          headers: {'content-type': 'application/geo+json'},
        ),
      );
      final result = await MobileApiService.getNearbyServices(
        lat: 0,
        lng: 0,
        client: client,
      );
      expect(result.single.latitude, 0);
      expect(result.single.longitude, 0);
      expect(result.single.name, 'Taxi');
      expect(result.single.distanceKm, 0.25);
      expect(result.single.isMobile, isTrue);
    },
  );
  test('GeoJSON rejects malformed coordinates and legacy response', () async {
    expect(
      () => decodeNearbyGeoJSON({
        'type': 'FeatureCollection',
        'features': [
          {
            'type': 'Feature',
            'id': 'x',
            'geometry': {
              'type': 'Point',
              'coordinates': [10, 105],
            },
            'properties': {},
          },
        ],
      }),
      throwsFormatException,
    );
    await expectLater(
      MobileApiService.getNearbyServices(
        lat: 10,
        lng: 105,
        client: MockClient(
          (_) async => http.Response(
            '{"items":[]}',
            200,
            headers: {'content-type': 'application/json'},
          ),
        ),
      ),
      throwsException,
    );
  });
  test('Nearby failure is surfaced, not replaced by sample data', () async {
    final client = MockClient((_) async => http.Response('Unavailable', 503));
    await expectLater(
      MobileApiService.getNearbyServices(lat: 10, lng: 105, client: client),
      throwsException,
    );
  });
  test('Directions failure returns no invented route', () async {
    final client = MockClient((_) async => http.Response('{}', 429));
    expect(
      await MobileApiService.getDirections(
        origin: const LatLng(10, 105),
        destination: const LatLng(10.01, 105),
        client: client,
      ),
      isNull,
    );
  });
  test('Directions uses API polyline, distance and actual maneuver', () async {
    final client = MockClient(
      (_) async => http.Response(
        jsonEncode({
          'routes': [
            {
              'overview_polyline': {'points': '_p~iF~ps|U_ulLnnqC_mqNvxq`@'},
              'legs': [
                {
                  'distance': {'value': 300},
                  'duration': {'value': 80},
                  'steps': [
                    {
                      'start_location': {'lat': 38.5, 'lng': -120.2},
                      'html_instructions': '<b>Rẽ trái</b> &amp; đi tiếp',
                      'maneuver': 'turn-left',
                    },
                  ],
                },
              ],
            },
          ],
        }),
        200,
        headers: {'content-type': 'application/json; charset=utf-8'},
      ),
    );
    final route = await MobileApiService.getDirections(
      origin: const LatLng(38.5, -120.2),
      destination: const LatLng(43.252, -126.453),
      client: client,
    );
    expect(route!.points.length, 3);
    expect(route.distanceMeters, 300);
    expect(route.durationSeconds, 80);
    expect(route.steps.single.instruction, 'Rẽ trái & đi tiếp');
    expect(route.steps.single.maneuver, 'turn-left');
  });
}

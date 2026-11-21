import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:loca_mobile/core/services/mobile_api_service.dart';
import 'package:loca_mobile/features/map/presentation/widgets/goong_map_view.dart';
import 'package:loca_mobile/features/workspace/mobile_workspace.dart';
import 'package:maplibre_gl/maplibre_gl.dart' as ml;

class _MapPlatform extends ml.MapLibrePlatform {
  @override
  Widget buildView(
    Map<String, dynamic> creationParams,
    void Function(int) onPlatformViewCreated,
    Set<Factory<OneSequenceGestureRecognizer>>? gestureRecognizers,
  ) => const ColoredBox(color: Colors.white);
  @override
  Future<ml.CameraPosition?> updateMapOptions(
    Map<String, dynamic> optionsUpdate,
  ) async => null;
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Gps extends GeolocatorPlatform {
  @override
  Future<bool> isLocationServiceEnabled() async => true;
  @override
  Future<LocationPermission> checkPermission() async =>
      LocationPermission.whileInUse;
  @override
  Future<Position> getCurrentPosition({
    LocationSettings? locationSettings,
  }) async => Position(
    longitude: 105.77,
    latitude: 10.03,
    timestamp: DateTime.now(),
    accuracy: 5,
    altitude: 0,
    altitudeAccuracy: 0,
    heading: 0,
    headingAccuracy: 0,
    speed: 0,
    speedAccuracy: 0,
  );
  @override
  Stream<Position> getPositionStream({LocationSettings? locationSettings}) =>
      const Stream.empty();
}

void main() {
  const service = NearbyService(
    id: 'shop',
    name: 'Dịch vụ thử',
    address: 'Cần Thơ',
    latitude: 10.04,
    longitude: 105.78,
    categoryName: 'Dịch vụ',
  );
  final directions = {
    'routes': [
      {
        'overview_polyline': {'points': '_p~iF~ps|U_ulLnnqC_mqNvxq`@'},
        'legs': [
          {
            'distance': {'value': 500, 'text': '500 m'},
            'duration': {'value': 120, 'text': '2 phút'},
          },
        ],
      },
    ],
  };
  testWidgets('nearby vehicle marker refreshes at the next 3-second tick', (
    tester,
  ) async {
    final oldMap = ml.MapLibrePlatform.createInstance;
    ml.MapLibrePlatform.createInstance = _MapPlatform.new;
    addTearDown(() => ml.MapLibrePlatform.createInstance = oldMap);
    var longitude = 105.78;
    var nearbyRequests = 0;
    await http.runWithClient(
      () async {
        await tester.pumpWidget(
          MaterialApp(
            home: MobileWorkspace(isDark: false, onToggleTheme: () {}),
          ),
        );
        await tester.pumpAndSettle();
        double markerLongitude() => tester
            .widget<GoongMapView>(find.byType(GoongMapView))
            .services
            .single
            .longitude;
        expect(markerLongitude(), 105.78);
        final initialRequests = nearbyRequests;
        longitude = 105.781;
        await tester.pump(const Duration(seconds: 3));
        await tester.pumpAndSettle();
        expect(nearbyRequests, initialRequests + 1);
        expect(markerLongitude(), longitude);
        await tester.pumpWidget(const SizedBox());
      },
      () => MockClient((request) async {
        if (request.url.path != '/services/nearby') {
          return http.Response('{"features":[],"total":0}', 200);
        }
        nearbyRequests++;
        return http.Response(
          jsonEncode({
            'type': 'FeatureCollection',
            'features': [
              {
                'type': 'Feature',
                'id': 'moving-service',
                'geometry': {
                  'type': 'Point',
                  'coordinates': [longitude, 10.03],
                },
                'properties': {
                  'name': 'Taxi',
                  'locationType': 'mobile',
                  'distanceMeters': 500,
                },
              },
            ],
          }),
          200,
          headers: {'content-type': 'application/geo+json'},
        );
      }),
    );
  });

  for (final pending in [false, true]) {
    testWidgets(
      'exit clears route and ignores late response, pending=$pending',
      (tester) async {
        final oldMap = ml.MapLibrePlatform.createInstance,
            oldGps = GeolocatorPlatform.instance;
        ml.MapLibrePlatform.createInstance = _MapPlatform.new;
        GeolocatorPlatform.instance = _Gps();
        addTearDown(() {
          ml.MapLibrePlatform.createInstance = oldMap;
          GeolocatorPlatform.instance = oldGps;
        });
        final deferred = Completer<http.Response>();
        var requested = false;
        await http.runWithClient(
          () async {
            await tester.pumpWidget(
              MaterialApp(
                home: MobileWorkspace(isDark: false, onToggleTheme: () {}),
              ),
            );
            await tester.pumpAndSettle();
            GoongMapView map() =>
                tester.widget<GoongMapView>(find.byType(GoongMapView));
            map().onServiceTap(service);
            await tester.pumpAndSettle();
            await tester.tap(find.text('Đường đi'));
            if (pending) {
              await tester.pump();
              await tester.pump(const Duration(milliseconds: 200));
              await tester.pump();
              expect(deferred.isCompleted, isFalse);
              expect(
                find.bySemanticsLabel('Đang tìm tuyến đường'),
                findsOneWidget,
              );
            } else {
              await tester.pumpAndSettle();
            }
            expect(requested, isTrue);
            if (!pending) {
              expect(map().routePoints, isNotEmpty);
              expect(map().routeOrigin?.isUser, isTrue);
              expect(map().routeDestination?.label, 'Điểm đến');
              expect(
                map().routeDestination?.position.latitude,
                service.latitude,
              );
              expect(
                map().routeDestination?.position.longitude,
                service.longitude,
              );
            } else {
              expect(map().routePoints, isEmpty);
            }
            if (pending) {
              map().onMapTap();
            } else {
              await tester.tap(find.byTooltip('Đóng chi tiết'));
            }
            await tester.pumpAndSettle();
            expect(map().routePoints, isEmpty);
            expect(map().routeOrigin, isNull);
            expect(map().routeDestination, isNull);
            expect(map().selectedService, isNull);
            expect(map().showRadar, isTrue);
            if (pending) {
              deferred.complete(http.Response(jsonEncode(directions), 200));
              await tester.pumpAndSettle();
            }
            expect(map().routePoints, isEmpty);
            expect(find.textContaining('Đang tìm tuyến đường'), findsNothing);
            expect(tester.takeException(), isNull);
            await tester.pumpWidget(const SizedBox());
            await tester.pumpAndSettle();
          },
          () => MockClient((request) async {
            if (request.url.path == '/directions') {
              requested = true;
              return pending
                  ? deferred.future
                  : http.Response(jsonEncode(directions), 200);
            }
            if (request.url.path == '/services/nearby') {
              return http.Response(
                '{"type":"FeatureCollection","features":[]}',
                200,
                headers: {'content-type': 'application/geo+json'},
              );
            }
            if (request.url.path == '/services/shop') {
              return http.Response('{}', 200);
            }
            return http.Response('{"features":[],"total":0}', 200);
          }),
        );
      },
    );
  }
}

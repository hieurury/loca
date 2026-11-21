import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:loca_mobile/features/workspace/workspace_api.dart';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:latlong2/latlong.dart';
import 'package:loca_mobile/features/map/presentation/widgets/goong_map_view.dart';
import 'package:loca_mobile/features/map/presentation/widgets/near_approach_card.dart';
import 'package:loca_mobile/features/workspace/mobile_workspace.dart';
import 'package:maplibre_gl/maplibre_gl.dart' as ml;

class _Map extends ml.MapLibrePlatform {
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
  @override
  Widget buildView(
    Map<String, dynamic> creationParams,
    void Function(int) onPlatformViewCreated,
    Set<Factory<OneSequenceGestureRecognizer>>? gestureRecognizers,
  ) => const SizedBox();
  @override
  Future<ml.CameraPosition?> updateMapOptions(
    Map<String, dynamic> optionsUpdate,
  ) async => null;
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
  for (final adminMode in [false, true]) {
    testWidgets(
      'owner has one mobile source and independent fixed marker, admin=$adminMode',
      (tester) async {
        FlutterSecureStorage.setMockInitialValues({});
        final oldMap = ml.MapLibrePlatform.createInstance,
            oldGps = GeolocatorPlatform.instance;
        ml.MapLibrePlatform.createInstance = _Map.new;
        GeolocatorPlatform.instance = _Gps();
        addTearDown(() {
          ml.MapLibrePlatform.createInstance = oldMap;
          GeolocatorPlatform.instance = oldGps;
          FlutterSecureStorage.setMockInitialValues({});
        });
        const profile = {
          'id': 'owner',
          'services': [
            {'id': 'my-bike', 'isMobile': true},
            {'id': 'my-shop', 'isMobile': false},
          ],
        };
        var uploads = 0;
        Map<String, dynamic>? gps;
        final client = MockClient((request) async {
          Object body = {};
          if (request.url.path == '/auth/login') {
            body = {
              'accessToken': 'test-access',
              'refreshToken': 'test-refresh',
              'user': profile,
            };
          }
          if (request.url.path == '/auth/me') body = profile;
          if (request.url.path == '/auth/me/location') {
            if (request.method == 'PATCH') {
              uploads++;
              gps = {
                ...jsonDecode(request.body) as Map<String, dynamic>,
                'source': adminMode ? 'admin_simulation' : 'gps',
                if (adminMode) ...{
                  'lat': 10.0305,
                  'lng': 105.77,
                  'accuracy': 5,
                  'capturedAt': DateTime.now().millisecondsSinceEpoch,
                  'navigationEligible': true,
                },
              };
            }
            body = {'location': gps};
          }
          if (request.url.path == '/connections') {
            body = {
              'services': [
                {'id': 'my-bike', 'mine': true},
                {'id': 'my-shop', 'mine': true},
              ],
            };
          }
          if (request.url.path == '/services/nearby') {
            return http.Response(
              jsonEncode({
                'type': 'FeatureCollection',
                'features': [
                  {
                    'type': 'Feature',
                    'id': 'my-bike',
                    'geometry': {
                      'type': 'Point',
                      'coordinates': [105.8, 10.07],
                    },
                    'properties': {
                      'name': 'Xích lô của tôi',
                      'locationType': 'mobile',
                    },
                  },
                  {
                    'type': 'Feature',
                    'id': 'my-shop',
                    'geometry': {
                      'type': 'Point',
                      'coordinates': [105.77, 10.03],
                    },
                    'properties': {
                      'name': 'Cửa hàng của tôi',
                      'locationType': 'fixed',
                    },
                  },
                ],
              }),
              200,
              headers: {'content-type': 'application/geo+json; charset=utf-8'},
            );
          }
          return http.Response(
            jsonEncode(body),
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        });
        final account = WorkspaceApi(client: client);
        await account.login('owner@example.invalid', 'fixture');
        await http.runWithClient(() async {
          await tester.pumpWidget(
            MaterialApp(
              home: MobileWorkspace(
                isDark: false,
                onToggleTheme: () {},
                api: account,
              ),
            ),
          );
          await tester.pumpAndSettle();
          final map = tester.widget<GoongMapView>(find.byType(GoongMapView));
          expect(
            uploads,
            1,
            reason: 'mobile owner automatically starts device GPS without a second sharing switch',
          );
          expect(map.showUser, isTrue);
          expect(map.userPosition, LatLng(adminMode ? 10.0305 : 10.03, 105.77));
          expect(
            map.services.map((s) => s.id),
            ['my-shop'],
            reason: 'old mobile coordinate never creates a second owner marker; fixed registration stays even beside owner',
          );
          if (adminMode) {
            map.onServiceTap(map.services.single);
            await tester.pumpAndSettle();
            await tester.tap(find.text('Đường đi'));
            await tester.pumpAndSettle();
            final card = tester.widget<NearApproachCard>(
              find.byType(NearApproachCard),
            );
            expect(
              card.gps,
              isTrue,
              reason: 'server-authorized simulation is eligible for near navigation',
            );
            expect(card.origin, const LatLng(10.0305, 105.77));
            expect(
              find.byKey(const ValueKey('near-navigation-screen')),
              findsOneWidget,
            );
          }
          await tester.pumpWidget(const SizedBox());
        }, () => client);
      },
    );
  }
  for (final directionsAvailable in [true, false]) {
    testWidgets(
      'workspace uses live target and closes compass, directions=$directionsAvailable',
      (tester) async {
        final previousMap = ml.MapLibrePlatform.createInstance;
        final previousGps = GeolocatorPlatform.instance;
        ml.MapLibrePlatform.createInstance = _Map.new;
        GeolocatorPlatform.instance = _Gps();
        addTearDown(() {
          ml.MapLibrePlatform.createInstance = previousMap;
          GeolocatorPlatform.instance = previousGps;
        });
        var target = const Distance(roundResult: false)
            .offset(const LatLng(10.03, 105.77), 50, 90);
        var directionCalls = 0;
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
            map().onServiceTap(map().services.single);
            await tester.pumpAndSettle();
            await tester.tap(find.text('Đường đi'));
            await tester.pumpAndSettle();
            expect(find.byType(NearApproachCard), findsOneWidget);
            NearApproachCard card() =>
                tester.widget<NearApproachCard>(find.byType(NearApproachCard));
            expect(card().gps, isTrue);
            expect(card().accuracy, 5);
            expect(card().target, target);
            target = const Distance(roundResult: false)
                .offset(const LatLng(10.03, 105.77), 25, 270);
            await tester.pump(const Duration(seconds: 3));
            await tester.pumpAndSettle();
            expect(card().target, target);
            if (directionsAvailable) {
              expect(map().routeDestination?.position, target);
            }
            expect(
              directionCalls,
              1,
              reason:
                  'live arrow must not call Directions for each target update',
            );
            expect(
              find.byKey(const ValueKey('near-navigation-screen')),
              findsOneWidget,
            );
            await tester.tap(find.byTooltip('Về bản đồ'));
            await tester.pumpAndSettle();
            expect(
              find.byKey(const ValueKey('near-navigation-screen')),
              findsNothing,
            );
            await tester.tap(find.text('Mở màn la bàn'));
            await tester.pumpAndSettle();
            await tester.tap(find.byTooltip('Dừng chỉ đường'));
            await tester.pumpAndSettle();
            expect(find.byType(NearApproachCard), findsNothing);
            expect(map().routeDestination, isNull);
            expect(map().routePoints, isEmpty);
            await tester.pumpWidget(const SizedBox());
            expect(tester.takeException(), isNull);
          },
          () => MockClient((request) async {
            if (request.url.path == '/services/nearby') {
              return http.Response(
                jsonEncode({
                  'type': 'FeatureCollection',
                  'features': [
                    {
                      'type': 'Feature',
                      'id': 'coffee',
                      'geometry': {
                        'type': 'Point',
                        'coordinates': [target.longitude, target.latitude],
                      },
                      'properties': {
                        'name': 'Xe cà phê Lộc',
                        'locationType': 'mobile',
                        'distanceMeters': 50,
                      },
                    },
                  ],
                }),
                200,
                headers: {
                  'content-type': 'application/geo+json; charset=utf-8',
                },
              );
            }
            if (request.url.path == '/directions') {
              directionCalls++;
              return directionsAvailable
                  ? http.Response(
                      jsonEncode({
                        'routes': [
                          {
                            'overview_polyline': {
                              'points': '_p~iF~ps|U_ulLnnqC_mqNvxq`@',
                            },
                            'legs': [
                              {
                                'distance': {'value': 500, 'text': '500 m'},
                                'duration': {'value': 120, 'text': '2 phút'},
                              },
                            ],
                          },
                        ],
                      }),
                      200,
                    )
                  : http.Response('{}', 503);
            }
            return http.Response('{"features":[],"total":0}', 200);
          }),
        );
      },
    );
  }
}

import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:latlong2/latlong.dart';
import 'package:loca_mobile/features/map/presentation/widgets/goong_map_view.dart';
import 'package:loca_mobile/features/workspace/location_picker.dart';
import 'package:loca_mobile/features/workspace/workspace_api.dart';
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

void main() {
  testWidgets(
    'pickup preview shows labeled points, the route and its estimate',
    (tester) async {
      final oldMap = ml.MapLibrePlatform.createInstance;
      ml.MapLibrePlatform.createInstance = _MapPlatform.new;
      addTearDown(() => ml.MapLibrePlatform.createInstance = oldMap);
      const origin = LatLng(10.03, 105.77), pickup = LatLng(10.04, 105.78);
      final calls = <Uri>[];
      final api = WorkspaceApi(
        client: MockClient((request) async {
          calls.add(request.url);
          if (request.url.path == '/directions') {
            return http.Response(
              jsonEncode({
                'routes': [
                  {
                    'overview_polyline': {
                      'points': '_p~iF~ps|U_ulLnnqC_mqNvxq`@',
                    },
                    'legs': [
                      {
                        'distance': {'value': 850, 'text': '850 m'},
                        'duration': {'value': 240, 'text': '4 phút'},
                      },
                    ],
                  },
                ],
              }),
              200,
            );
          }
          return http.Response('{"address":"Địa chỉ thử"}', 200);
        }),
      );
      addTearDown(api.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: LocationPicker(
            initial: pickup,
            title: 'Chọn điểm đón',
            pointLabel: 'Điểm đón',
            role: PickerPointRole.pickup,
            currentLocation: origin,
            api: api,
            routes: [
              PickerRoute(
                from: origin,
                label: 'Bạn đến điểm đón',
                price: (_) => '25.000đ',
              ),
            ],
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 250));
      await tester.pumpAndSettle();
      final map = tester.widget<GoongMapView>(find.byType(GoongMapView));
      expect(map.pickingPoint, isTrue);
      expect(map.showUser, isTrue);
      expect(map.requests.single['mapLabel'], 'Điểm đón');
      expect(map.requests.single['pickerRole'], PickerPointRole.pickup);
      expect(map.routeLegs.single, isNotEmpty);
      expect(
        calls
            .singleWhere((url) => url.path == '/directions')
            .queryParameters['destination'],
        '10.04,105.78',
      );
      expect(find.text('850 m'), findsOneWidget);
      expect(find.text('4 phút'), findsOneWidget);
      expect(find.text('25.000đ'), findsOneWidget);
      expect(tester.takeException(), isNull);
      map.onPointTap!(origin);
      await tester.pump(const Duration(milliseconds: 250));
      await tester.pumpAndSettle();
      final samePoint = tester.widget<GoongMapView>(find.byType(GoongMapView));
      final shared = groupRouteMarkers([
        (
          position: samePoint.userPosition,
          label: 'Bạn',
          role: PickerPointRole.user,
          draftId: null,
        ),
        (
          position: origin,
          label: samePoint.requests.single['mapLabel'] as String,
          role: PickerPointRole.pickup,
          draftId: 'pickup',
        ),
        (
          position: const LatLng(10.04, 105.78),
          label: 'Điểm nhận hàng',
          role: PickerPointRole.destination,
          draftId: 'dropoff',
        ),
      ]);
      expect(shared, hasLength(2));
      expect(shared.first.map((marker) => marker.label), [
        'Bạn',
        samePoint.requests.single['mapLabel'],
      ]);
      expect(shared.first.first.position, origin);
      expect(shared.first.last.draftId, 'pickup');
      expect(samePoint.routeLegs, isEmpty);
    },
  );
}

import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:latlong2/latlong.dart';
import 'package:loca_mobile/features/workspace/delivery_panel.dart';
import 'package:loca_mobile/features/workspace/delivery_tariff_editor.dart';
import 'package:loca_mobile/features/workspace/workspace_api.dart';
import 'package:loca_mobile/core/services/mobile_api_service.dart';
import 'package:loca_mobile/core/theme/app_theme.dart';

void main() {
  testWidgets(
    'public delivery is current for its customer and incoming for the provider',
    (tester) async {
      final sessions = [
        {
          'id': 'public',
          'kind': 'COLLECTION',
          'status': 'PENDING',
          'customerId': 'customer',
          'details': {'summary': 'Tài liệu cần giao'},
          'offers': [],
        },
      ];
      Future<void> show(String actor, String tab) async {
        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: DeliverySessionList(
                actor: actor,
                sessions: sessions,
                tab: tab,
                onOpen: (_) {},
              ),
            ),
          ),
        );
        await tester.pump();
      }

      await show('provider', 'current');
      expect(find.text('Tài liệu cần giao'), findsNothing);
      await show('provider', 'processing');
      expect(find.text('Tài liệu cần giao'), findsOneWidget);
      await show('customer', 'current');
      expect(find.text('Tài liệu cần giao'), findsOneWidget);
      await tester.pumpWidget(const SizedBox());
    },
  );

  test('tariff accepts grouped VND and decimal km without mixing units', () {
    expect(deliveryTariffNumber('10.000'), 10000);
    expect(deliveryTariffNumber('10,000'), 10000);
    expect(deliveryTariffNumber('10,5'), null);
    expect(deliveryTariffNumber('3,5', distance: true), 3.5);
  });
  test('base tariff charges only distance above the included km', () {
    final p = {
      'deliveryBasePrice': 10000,
      'deliveryBaseDistanceKm': 3,
      'deliveryExtraPricePerKm': 5000,
    };
    expect(deliveryPrice(2000, p), 10000);
    expect(deliveryPrice(3000, p), 10000);
    expect(deliveryPrice(3500, p), 12500);
    expect(deliveryPrice(4000, p), 15000);
    expect(deliveryPrice(2000, {}), null);
  });
  testWidgets(
    'direct delivery reviews three steps and sends independent points with the locked service',
    (tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      final commands = <Map<String, dynamic>>[];
      final api = WorkspaceApi(
        client: MockClient((r) async {
          dynamic data = {};
          if (r.url.path == '/service-connections/services') {
            data = {
              'services': [
                {
                  'id': 'ship',
                  'name': 'Giao nhận',
                  'ownerId': 'provider',
                  'enabledModules': ['delivery'],
                  'connectionDetails': {
                    'deliveryBasePrice': 10000,
                    'deliveryBaseDistanceKm': 3,
                    'deliveryExtraPricePerKm': 5000,
                  },
                },
              ],
            };
          }
          if (r.url.path == '/geocode/reverse') {
            data = {'address': 'Địa chỉ đã chọn'};
          }
          if (r.url.path == '/service-connections/commands') {
            commands.add(jsonDecode(r.body));
            data = {
              'id': 'session',
              'version': 1,
              'kind': 'COLLECTION',
              'customerId': 'customer',
              'providerId': 'provider',
              'serviceId': 'ship',
              'status': 'PENDING',
              'createdAt': DateTime.now().toIso8601String(),
              'expiresAt': DateTime.now()
                  .add(const Duration(seconds: 60))
                  .toIso8601String(),
              'details': commands.last,
              'offers': [],
            };
          }
          if (r.url.path == '/service-connections/session') {
            data = {
              'session': {
                'id': 'session',
                'version': 1,
                'customerId': 'customer',
                'serviceId': 'ship',
                'status': 'PENDING',
                'createdAt': DateTime.now().toIso8601String(),
                'expiresAt': DateTime.now()
                    .add(const Duration(seconds: 60))
                    .toIso8601String(),
                'details': commands.last,
                'offers': [],
              },
            };
          }
          return http.Response(
            jsonEncode(data),
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      );
      api.user = {'id': 'customer'};
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          home: Scaffold(
            body: Align(
              alignment: Alignment.bottomCenter,
              child: SizedBox(
                key: const ValueKey('delivery-sheet'),
                height: 422,
                child: DeliveryPanel(
                  api: api,
                  serviceId: 'ship',
                  serviceName: 'Giao nhận',
                  initialPickup: const LatLng(10, 105),
                  initialDropoff: const LatLng(11, 106),
                  pickPoint: (_) async => null,
                  onRoutes: (_) {},
                  onPoints: (_, _) {},
                  onClose: () {},
                  onChanged: () {},
                  directions: (a, b) async => DirectionsRoute(
                    points: [a, b],
                    distanceMeters: 2000,
                    durationSeconds: 300,
                    distanceText: '2 km',
                    durationText: '5 phút',
                  ),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 30)),
      );
      await tester.pumpAndSettle();
      expect(find.text('10.000đ'), findsOneWidget);
      expect(commands, isEmpty);
      expect(find.text('1  Địa điểm'), findsOneWidget);
      final panel = tester.getRect(
        find.byKey(const ValueKey('delivery-sheet')),
      );
      final action = tester.getRect(
        find.widgetWithText(FilledButton, 'Tiếp tục'),
      );
      expect(action.bottom, closeTo(panel.bottom, 8));
      await tester.tap(find.text('Tiếp tục'));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.widgetWithText(TextField, 'Hàng cần giao'),
        'Túi tài liệu',
      );
      await tester.enterText(
        find.widgetWithText(TextField, 'Ghi chú giao hàng'),
        'Giao tại cổng',
      );
      await tester.ensureVisible(find.text('Tiếp tục'));
      await tester.tap(find.text('Tiếp tục'));
      await tester.pumpAndSettle();
      expect(find.text('Thời gian phản hồi'), findsOneWidget);
      expect(find.text('60 giây'), findsOneWidget);
      expect(find.textContaining('10.000000, 105.000000'), findsNothing);
      expect(commands, isEmpty);
      await tester.ensureVisible(find.text('Gửi yêu cầu giao hàng'));
      await tester.tap(find.text('Gửi yêu cầu giao hàng'));
      await tester.pumpAndSettle();
      expect(commands.single['serviceId'], 'ship');
      expect(commands.single['pickup'], {'lat': 10.0, 'lng': 105.0});
      expect(commands.single['dropoff'], {'lat': 11.0, 'lng': 106.0});
      expect(commands.single['estimate']['priceFrom'], 10000);
      expect(tester.takeException(), null);
      await tester.pumpWidget(const SizedBox());
      api.dispose();
    },
  );
  testWidgets(
    'provider previews price before accepting and completes handoff',
    (tester) async {
      final commands = <String>[];
      var status = 'PENDING', version = 1;
      final session = {
        'id': 's',
        'kind': 'COLLECTION',
        'customerId': 'customer',
        'providerId': 'provider',
        'serviceId': 'ship',
        'createdAt': DateTime.now().toIso8601String(),
        'expiresAt': DateTime.now()
            .add(const Duration(seconds: 60))
            .toIso8601String(),
        'details': {
          'summary': 'Tài liệu',
          'terms': 'Giao tại cổng',
          'pickup': {'lat': 10.0, 'lng': 105.0},
          'dropoff': {'lat': 11.0, 'lng': 106.0},
        },
        'offers': [],
      };
      final api = WorkspaceApi(
        client: MockClient((r) async {
          dynamic d = {};
          if (r.url.path.endsWith('/services')) {
            d = {
              'services': [
                {
                  'id': 'ship',
                  'ownerId': 'provider',
                  'name': 'Giao nhận',
                  'enabledModules': ['delivery'],
                  'connectionDetails': {
                    'deliveryBasePrice': 10000,
                    'deliveryBaseDistanceKm': 3,
                    'deliveryExtraPricePerKm': 5000,
                  },
                },
              ],
            };
          }
          if (r.url.path.endsWith('/commands')) {
            final c = jsonDecode(r.body);
            commands.add(c['type']);
            expect(c['expectedVersion'], version);
            status = {
              'accept': 'ACCEPTED',
              'pickedUp': 'PICKED_UP',
              'delivered': 'DELIVERED',
              'confirmReceived': 'COMPLETED',
            }[c['type']]!;
            version++;
            d = {...session, 'status': status, 'version': version};
          }
          if (r.url.path.endsWith('/s')) {
            d = {
              'session': {...session, 'status': status, 'version': version},
            };
          }
          return http.Response(
            jsonEncode(d),
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      );
      api.user = {'id': 'provider'};
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: DeliveryPanel(
                api: api,
                sessionId: 's',
                pickPoint: (_) async => null,
                onRoutes: (_) {},
                onPoints: (_, _) {},
                onClose: () {},
                onChanged: () {},
                directions: (a, b) async => DirectionsRoute(
                  points: [a, b],
                  distanceMeters: 2000,
                  durationSeconds: 300,
                  distanceText: '2 km',
                  durationText: '5 phút',
                ),
              ),
            ),
          ),
        ),
      );
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 30)),
      );
      await tester.pumpAndSettle();
      expect(find.text('10.000đ'), findsOneWidget);
      expect(commands, isEmpty);
      expect(find.text('Từ chối'), findsOneWidget);
      expect(find.text('Hủy yêu cầu'), findsNothing);
      for (final label in [
        'Nhận giao hàng',
        'Đã lấy hàng',
        'Đã giao đến điểm nhận',
      ]) {
        await tester.ensureVisible(find.text(label));
        await tester.tap(find.text(label));
        await tester.pumpAndSettle();
      }
      api.user = {'id': 'customer'};
      await tester.pump(const Duration(seconds: 1));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Xác nhận đã nhận hàng'));
      await tester.tap(find.text('Xác nhận đã nhận hàng'));
      await tester.pumpAndSettle();
      expect(commands, ['accept', 'pickedUp', 'delivered', 'confirmReceived']);
      expect(find.text('Đã hoàn tất'), findsOneWidget);
      expect(tester.takeException(), null);
      await tester.pumpWidget(const SizedBox());
      api.dispose();
    },
  );
  testWidgets('expired provider request shows reason and cannot be accepted', (
    tester,
  ) async {
    final api = WorkspaceApi(
      client: MockClient(
        (r) async => http.Response(
          jsonEncode(
            r.url.path.endsWith('/services')
                ? {'services': []}
                : {
                    'session': {
                      'id': 's',
                      'version': 2,
                      'customerId': 'customer',
                      'providerId': 'provider',
                      'status': 'CANCELLED',
                      'createdAt': DateTime.now()
                          .subtract(const Duration(minutes: 2))
                          .toIso8601String(),
                      'cancellationReason': 'Dịch vụ không phản hồi',
                      'details': {'summary': 'Tài liệu'},
                      'offers': [],
                    },
                  },
          ),
          200,
          headers: {'content-type': 'application/json; charset=utf-8'},
        ),
      ),
    );
    api.user = {'id': 'provider'};
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: DeliveryPanel(
              api: api,
              sessionId: 's',
              pickPoint: (_) async => null,
              onRoutes: (_) {},
              onPoints: (_, _) {},
              onClose: () {},
              onChanged: () {},
            ),
          ),
        ),
      ),
    );
    await tester.runAsync(
      () => Future<void>.delayed(const Duration(milliseconds: 30)),
    );
    await tester.pumpAndSettle();
    expect(find.text('Dịch vụ không phản hồi'), findsOneWidget);
    expect(find.text('Nhận giao hàng'), findsNothing);
    expect(tester.takeException(), null);
    await tester.pumpWidget(const SizedBox());
    api.dispose();
  });
  testWidgets(
    'connection-only provider automatically becomes available when contact closes',
    (tester) async {
      var status = 'ACCEPTED', version = 2, busy = true;
      final commands = <String>[];
      final api = WorkspaceApi(
        client: MockClient((r) async {
          final details = {
            'workflow': 'CONNECTION_ONLY',
            'providerBusy': busy,
            'summary': 'Trái cây',
            'terms': '20.000đ, nhận tại cổng',
          };
          Map<String, dynamic> current() => {
            'id': 's',
            'kind': 'COLLECTION',
            'customerId': 'customer',
            'providerId': 'provider',
            'serviceId': 'ship',
            'createdAt': DateTime.now().toIso8601String(),
            'status': status,
            'version': version,
            'details': details,
            'offers': [],
          };
          dynamic data = {};
          if (r.url.path.endsWith('/services')) data = {'services': []};
          if (r.url.path.endsWith('/s')) {
            data = {'session': current(), 'events': []};
          }
          if (r.url.path.endsWith('/commands')) {
            final command = jsonDecode(r.body);
            commands.add(command['type']);
            if (command['type'] == 'endConnection') {
              status = 'COMPLETED';
              busy = false;
            }
            if (command['type'] == 'setAvailable') busy = false;
            version++;
            data = current();
            data['details'] = {...details, 'providerBusy': busy};
          }
          return http.Response(
            jsonEncode(data),
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      );
      api.user = {'id': 'provider'};
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: DeliveryPanel(
                api: api,
                sessionId: 's',
                pickPoint: (_) async => null,
                onRoutes: (_) {},
                onPoints: (_, _) {},
                onClose: () {},
                onChanged: () {},
              ),
            ),
          ),
        ),
      );
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 30)),
      );
      await tester.pumpAndSettle();
      expect(find.text('Đã kết nối'), findsOneWidget);
      expect(find.text('Đã lấy hàng'), findsOneWidget);
      expect(find.text('Hủy yêu cầu'), findsNothing);
      expect(find.text('Đang bận · Chưa nhận yêu cầu mới'), findsNothing);
      await tester.ensureVisible(find.text('Kết thúc kết nối'));
      await tester.tap(find.text('Kết thúc kết nối'));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.widgetWithText(TextField, 'Lý do'),
        'Đã trao đổi xong',
      );
      await tester.tap(find.text('Xác nhận'));
      await tester.pumpAndSettle();
      expect(find.text('Kết nối đã kết thúc'), findsOneWidget);
      expect(find.text('Tôi đã sẵn sàng nhận yêu cầu mới'), findsNothing);
      expect(commands, ['endConnection']);
      expect(find.text('Đang bận · Chưa nhận yêu cầu mới'), findsNothing);
      await tester.pumpWidget(const SizedBox());
      api.dispose();
    },
  );
  testWidgets(
    'chat tab removes history and composer when the other participant ends the connection',
    (tester) async {
      var status = 'ACCEPTED', version = 2;
      final api = WorkspaceApi(
        client: MockClient((r) async {
          dynamic body = {};
          if (r.url.path.endsWith('/services')) body = {'services': []};
          if (r.url.path.endsWith('/s')) {
            body = {
              'session': {
                'id': 's',
                'kind': 'COLLECTION',
                'customerId': 'customer',
                'providerId': 'provider',
                'serviceId': 'ship',
                'status': status,
                'version': version,
                'details': {
                  'workflow': 'CONNECTION_ONLY',
                  'summary': 'Trái cây',
                },
                'offers': [],
              },
              'events': [
                {
                  'type': 'message',
                  'actorId': 'provider',
                  'data': {'text': 'PRIVATE channel text'},
                },
              ],
            };
          }
          return http.Response(
            jsonEncode(body),
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      );
      api.user = {'id': 'customer'};
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: DeliveryPanel(
                api: api,
                sessionId: 's',
                pickPoint: (_) async => null,
                onRoutes: (_) {},
                onPoints: (_, _) {},
                onClose: () {},
                onChanged: () {},
              ),
            ),
          ),
        ),
      );
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 30)),
      );
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.textContaining('Kênh chat'));
      await tester.tap(find.textContaining('Kênh chat'));
      await tester.pumpAndSettle();
      expect(find.text('PRIVATE channel text'), findsOneWidget);
      status = 'COMPLETED';
      version = 3;
      await tester.pump(const Duration(seconds: 1));
      await tester.pumpAndSettle();
      expect(find.text('PRIVATE channel text'), findsNothing);
      expect(find.widgetWithText(TextField, 'Tin nhắn'), findsNothing);
      expect(
        find.text('Kênh chat đã đóng. Chỉ Admin được xem lại lịch sử.'),
        findsOneWidget,
      );
      await tester.pumpWidget(const SizedBox());
      api.dispose();
    },
  );
}

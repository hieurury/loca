import 'dart:convert';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:loca_mobile/core/theme/app_theme.dart';
import 'package:loca_mobile/features/workspace/workspace_api.dart';
import 'package:loca_mobile/features/workspace/connection_sheet.dart';
import 'package:loca_mobile/features/workspace/login_sheet.dart';
import 'package:loca_mobile/features/workspace/mobile_workspace.dart';
import 'package:loca_mobile/features/workspace/nearby_cards.dart';
import 'package:loca_mobile/core/services/mobile_api_service.dart';

void main() {
  test('online heartbeat does not enable a service and stops as soon as logout starts', () async {
    final release = Completer<void>();
    var pulses = 0;
    final api = WorkspaceApi(
      client: MockClient((request) async {
        switch (request.url.path) {
          case '/auth/login':
            return http.Response(
              '{"accessToken":"test-access","refreshToken":"test-refresh","user":{"id":"owner"}}',
              200,
            );
          case '/auth/me':
            return http.Response(
              '{"id":"owner","services":[{"id":"shop","isActive":false}]}',
              200,
            );
          case '/services/presence/heartbeat':
            pulses++;
            expect(request.method, 'POST');
            expect(jsonDecode(request.body), isEmpty);
            return http.Response('{"serviceIds":[]}', 200);
          case '/auth/logout':
            await release.future;
            return http.Response('{"success":true}', 200);
        }
        throw StateError('Unexpected test route');
      }),
    );
    await api.maintainOnlinePresence();
    expect(pulses, 0);
    await api.login('test@example.invalid', 'test-only');
    await api.maintainOnlinePresence();
    expect(pulses, 1);
    final logout = api.logout();
    expect(api.authenticated, isFalse);
    await api.maintainOnlinePresence();
    expect(pulses, 1);
    release.complete();
    await logout;
    api.dispose();
  });

  test(
    '401 refresh retries the same command with its idempotency key',
    () async {
      var refreshed = false;
      final keys = <String>[];
      final api = WorkspaceApi(
        client: MockClient((request) async {
          if (request.url.path == '/auth/login') {
            return http.Response(
              jsonEncode({
                'accessToken': 'old',
                'refreshToken': 'refresh',
                'user': {'id': 'customer'},
              }),
              200,
            );
          }
          if (request.url.path == '/auth/me') {
            return http.Response('{"id":"customer"}', 200);
          }
          if (request.url.path == '/auth/refresh') {
            refreshed = true;
            return http.Response(
              '{"accessToken":"new","refreshToken":"renewed"}',
              200,
            );
          }
          keys.add(request.headers['Idempotency-Key']!);
          if (!refreshed) return http.Response('{}', 401);
          expect(request.headers['Authorization'], 'Bearer new');
          return http.Response('{"ok":true}', 200);
        }),
      );
      await api.login('person@example.com', 'password');
      await api.command({
        'type': 'cancel',
        'requestId': 'r',
        'expectedStatus': 'PENDING_OFFERS',
      });
      expect(keys.length, 2);
      expect(keys.first, keys.last);
      api.dispose();
    },
  );
  test('Rejected refresh clears authenticated state', () async {
    final api = WorkspaceApi(
      client: MockClient((request) async {
        if (request.url.path == '/auth/login') {
          return http.Response(
            '{"accessToken":"token","refreshToken":"refresh","user":{"id":"c"}}',
            200,
          );
        }
        if (request.url.path == '/auth/me') {
          return http.Response('{"id":"c"}', 200);
        }
        return http.Response('{"message":"Session expired"}', 401);
      }),
    );
    await api.login('person@example.com', 'password');
    await expectLater(api.snapshot(3), throwsException);
    expect(api.authenticated, false);
    expect(api.user, isNull);
    api.dispose();
  });
  Json snapshot(String status, {bool owner = false}) => {
    'serverTime': 1000,
    'services': [
      {'id': 's', 'name': 'Xe', 'mine': owner},
    ],
    'serviceTypes': [
      {'id': 't', 'name': 'Taxi / Xe hợp đồng'},
    ],
    'offers': [],
    'bookings': [],
    'requests': [
      {
        'id': 'r',
        'customerId': 'customer',
        'serviceId': 's',
        'serviceTypeId': 't',
        'status': status,
        'requirement': 'Tôi cần đến bến Ninh Kiều',
        'expiresAt': 301000,
        'createdAt': 1000,
        'rejectionReason': 'Xe đang bảo dưỡng',
      },
    ],
  };
  Widget sheet(Json data, List<Json> commands, {String actor = 'customer'}) =>
      MaterialApp(
        theme: AppTheme.lightTheme,
        home: Scaffold(
          body: SingleChildScrollView(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: ConnectionSheet(
                snapshot: data,
                actor: actor,
                busy: false,
                act: (c) async {
                  commands.add(c);
                },
                onCreate: () {},
                onClose: () {},
                onFocus: (_) {},
                onEdit: (_) {},
                sharing: false,
                onShare: (_) {},
              ),
            ),
          ),
        ),
      );
  testWidgets('Pending customer cancel is immediate and has no reason field', (
    tester,
  ) async {
    final commands = <Json>[];
    await tester.pumpWidget(sheet(snapshot('PENDING_OFFERS'), commands));
    await tester.ensureVisible(find.text('Hủy yêu cầu'));
    await tester.tap(find.text('Hủy yêu cầu'));
    await tester.pump();
    expect(commands.single, {
      'type': 'cancel',
      'requestId': 'r',
      'expectedStatus': 'PENDING_OFFERS',
    });
    expect(find.byType(TextField), findsNothing);
  });
  testWidgets('Provider refusal requires a non-empty reason and sends it', (
    tester,
  ) async {
    final commands = <Json>[];
    await tester.pumpWidget(
      sheet(
        snapshot('PENDING_ACCEPTANCE', owner: true),
        commands,
        actor: 'provider',
      ),
    );
    await tester.ensureVisible(find.text('Từ chối'));
    await tester.tap(find.text('Từ chối'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Xác nhận'));
    await tester.pump();
    expect(commands, isEmpty);
    await tester.enterText(find.byType(TextField), '  Xe đang bảo dưỡng  ');
    await tester.tap(find.text('Xác nhận'));
    await tester.pumpAndSettle();
    expect(commands.single['reason'], 'Xe đang bảo dưỡng');
    expect(commands.single['type'], 'reject');
  });
  testWidgets('Rejection reason is visible in the customer request sheet', (
    tester,
  ) async {
    await tester.pumpWidget(sheet(snapshot('REJECTED'), []));
    expect(find.text('Xe đang bảo dưỡng'), findsOneWidget);
    expect(find.text('Tạo yêu cầu mới'), findsNothing);
  });
  testWidgets('Public provider pick has no owner settings or raw coordinates', (
    tester,
  ) async {
    final data = snapshot('PENDING_OFFERS', owner: true);
    data['requests'][0]['eligibleServiceIds'] = ['s'];
    await tester.pumpWidget(sheet(data, [], actor: 'provider'));
    expect(find.text('Gửi đề nghị'), findsOneWidget);
    expect(find.text('Dịch vụ của bạn'), findsNothing);
    expect(find.textContaining('105.'), findsNothing);
  });
  testWidgets('Login fits a narrow phone with keyboard and large text', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final api = WorkspaceApi(
      client: MockClient((_) async => http.Response('{}', 500)),
    );
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.lightTheme,
        home: Scaffold(
          body: MediaQuery(
            data: const MediaQueryData(
              size: Size(320, 640),
              viewInsets: EdgeInsets.only(bottom: 250),
              textScaler: TextScaler.linear(1.3),
            ),
            child: LoginSheet(api: api),
          ),
        ),
      ),
    );
    await tester.pump();
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox());
    api.dispose();
  });
  testWidgets('Registration validates confirmation before calling the API', (
    tester,
  ) async {
    var calls = 0;
    final api = WorkspaceApi(
      client: MockClient((_) async {
        calls++;
        return http.Response('{}', 200);
      }),
    );
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.lightTheme,
        home: Scaffold(body: LoginSheet(api: api)),
      ),
    );
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Đăng ký'));
    await tester.tap(find.text('Đăng ký'));
    await tester.pumpAndSettle();
    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), 'Người dùng');
    await tester.enterText(fields.at(1), 'person@example.com');
    await tester.enterText(fields.at(3), 'password');
    await tester.enterText(fields.at(4), 'different');
    await tester.ensureVisible(
      find.widgetWithText(FilledButton, 'Tạo tài khoản'),
    );
    await tester.tap(find.widgetWithText(FilledButton, 'Tạo tài khoản'));
    await tester.pump();
    expect(find.text('Mật khẩu nhập lại chưa khớp'), findsOneWidget);
    expect(calls, 0);
    await tester.pumpWidget(const SizedBox());
    api.dispose();
  });
  testWidgets(
    'Nearby services are information cards with image, state and distance',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          home: Scaffold(
            body: NearbyCards(
              services: const [
                NearbyService(
                  id: 's',
                  name: 'Xanh SM',
                  address: 'Cần Thơ',
                  latitude: 10,
                  longitude: 105,
                  categoryName: 'Di chuyển',
                  distanceMeters: 250,
                ),
              ],
              onSelect: (_) {},
            ),
          ),
        ),
      );
      expect(find.text('Xanh SM'), findsOneWidget);
      expect(find.text('Di chuyển'), findsOneWidget);
      expect(find.text('Đang hoạt động'), findsOneWidget);
      expect(find.byType(ServiceAvatar), findsOneWidget);
      expect(find.byType(ActionChip), findsNothing);
      expect(tester.takeException(), isNull);
    },
  );
  for (final dark in [false, true]) {
    testWidgets('Compact cards fit narrow width and large text, dark=$dark', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(320, 640);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      var selected = false;
      await tester.pumpWidget(
        MaterialApp(
          theme: dark ? AppTheme.darkTheme : AppTheme.lightTheme,
          home: MediaQuery(
            data: const MediaQueryData(textScaler: TextScaler.linear(1.6)),
            child: Scaffold(
              body: Padding(
                padding: const EdgeInsets.all(16),
                child: NearbyCards(
                  services: const [
                    NearbyService(
                      id: 'long',
                      name: 'Dịch vụ có tên dài để kiểm tra bố cục trên điện thoại',
                      address: '',
                      latitude: 0,
                      longitude: 0,
                      categoryName: 'Di chuyển và vận tải trong khu vực',
                      distanceMeters: 250,
                    ),
                  ],
                  onSelect: (_) => selected = true,
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pump();
      expect(tester.takeException(), isNull);
      await tester.tap(find.byType(ServiceAvatar));
      expect(selected, isTrue);
      await tester.pumpWidget(const SizedBox());
    });
  }
  testWidgets('Map viewport and state survive keyboard resize', (tester) async {
    final heights = <double>[];
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetViewInsets);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.lightTheme,
        home: MobileWorkspace(
          isDark: false,
          onToggleTheme: () {},
          mapBuilder: (_) => LayoutBuilder(
            builder: (_, box) {
              heights.add(box.maxHeight);
              return const ColoredBox(color: Colors.white);
            },
          ),
        ),
      ),
    );
    await tester.pump();
    final initial = heights.last;
    tester.view.viewInsets = const FakeViewPadding(bottom: 300);
    await tester.pump();
    expect(heights.last, initial);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox());
  });
}

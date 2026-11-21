import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:loca_mobile/core/theme/app_theme.dart';
import 'package:loca_mobile/features/workspace/tourism_panel.dart';
import 'package:loca_mobile/features/workspace/preorder_panel.dart';
import 'package:loca_mobile/features/workspace/connection_sheet.dart';
import 'package:loca_mobile/features/workspace/workspace_api.dart';
import 'package:loca_mobile/features/workspace/mobile_workspace.dart';

Widget host(Widget child) => MaterialApp(
  theme: AppTheme.lightTheme,
  home: Scaffold(body: SingleChildScrollView(child: child)),
);
void main() {
  test(
    'Tourism GeoJSON preserves coordinates and uses distinct booking identity',
    () {
      final p = TourismPlace.fromFeature({
        'id': 'p',
        'geometry': {
          'coordinates': [105.7, 10.03],
        },
        'properties': {'name': 'Bến Ninh Kiều', 'categories': [], 'media': []},
      });
      expect(p.marker.id, 'tourism:p');
      expect(p.marker.longitude, 105.7);
      expect(p.marker.latitude, 10.03);
      expect(p.marker.coverImageUrl, isNull);
    },
  );
  testWidgets(
    'Preorder uses real menu, validates capability and sends exact selected quantity',
    (tester) async {
      Json? sent;
      final keys = <String>[];
      final bodies = <String>[];
      final api = WorkspaceApi(
        client: MockClient((request) async {
          if (request.url.path == '/services/shop') {
            return http.Response(
              jsonEncode({
                'enabledModules': ['order_food'],
                'connectionDetails': {
                  'menu': [
                    {'name': 'Nước ép ổi', 'price': 25000},
                  ],
                },
              }),
              200,
              headers: {'content-type': 'application/json; charset=utf-8'},
            );
          }
          if (request.url.path == '/service-connections/services') {
            return http.Response(
              '{"services":[{"id":"shop","enabledModules":["order_food"]}]}',
              200,
            );
          }
          sent = jsonDecode(request.body);
          keys.add(request.headers['Idempotency-Key']!);
          bodies.add(request.body);
          if (keys.length == 1) {
            return http.Response('{"message":"Retry"}', 503);
          }
          return http.Response('{}', 200);
        }),
      );
      var created = false;
      await tester.pumpWidget(
        host(
          PreorderMenu(
            api: api,
            serviceId: 'shop',
            login: () async => true,
            onCreated: () => created = true,
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Thêm Nước ép ổi'));
      await tester.pump();
      await tester.tap(find.text('Kiểm tra 1 món'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Gửi yêu cầu đặt món'));
      await tester.pumpAndSettle();
      expect(created, isFalse);
      await tester.tap(find.text('Gửi yêu cầu đặt món'));
      await tester.pumpAndSettle();
      expect(keys.length, 2);
      expect(keys.first, keys.last);
      expect(bodies.first, bodies.last);
      expect(sent?['items'], [
        {'name': 'Nước ép ổi', 'quantity': 1},
      ]);
      expect(sent?['type'], 'createPreorder');
      expect(DateTime.parse(sent!['readyAt']).isAfter(DateTime.now()), isTrue);
      expect(created, isTrue);
      await tester.pumpWidget(const SizedBox());
      api.dispose();
    },
  );
  testWidgets('Disabled preorder module never sends a create command', (
    tester,
  ) async {
    var writes = 0;
    final api = WorkspaceApi(
      client: MockClient((r) async {
        if (r.method == 'POST') writes++;
        return http.Response(
          r.url.path.startsWith('/services/')
              ? '{"enabledModules":["order_food"],"connectionDetails":{"menu":[{"name":"Ổi"}]}}'
              : '{"services":[{"id":"shop","enabledModules":[]}]}',
          200,
          headers: {'content-type': 'application/json; charset=utf-8'},
        );
      }),
    );
    await tester.pumpWidget(
      host(
        PreorderMenu(
          api: api,
          serviceId: 'shop',
          login: () async => true,
          onCreated: () {},
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Thêm Ổi'));
    await tester.pump();
    await tester.tap(find.text('Kiểm tra 1 món'));
    await tester.pump();
    await tester.tap(find.text('Gửi yêu cầu đặt món'));
    await tester.pumpAndSettle();
    expect(writes, 0);
    expect(find.text('Quán chưa bật nhận đặt món.'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    api.dispose();
  });
  testWidgets(
    'History shows completed own requests and hides unrelated sessions',
    (tester) async {
      await tester.pumpWidget(
        host(
          ConnectionSheet(
            snapshot: {
              'services': [],
              'requests': [
                {
                  'id': 'mine',
                  'customerId': 'me',
                  'status': 'COMPLETED',
                  'requirement': 'Chuyến đi của tôi',
                  'createdAt': 1,
                },
                {
                  'id': 'other',
                  'customerId': 'other',
                  'status': 'COMPLETED',
                  'requirement': 'Không phải của tôi',
                  'createdAt': 2,
                },
              ],
            },
            actor: 'me',
            busy: false,
            act: (_) async {},
            onCreate: () {},
            onClose: () {},
            onFocus: (_) {},
            onEdit: (_) {},
            sharing: false,
            onShare: (_) {},
          ),
        ),
      );
      expect(find.text('Chuyến đi của tôi'), findsOneWidget);
      expect(find.text('Không phải của tôi'), findsNothing);
      expect(find.text('Lịch sử'), findsOneWidget);
      expect(find.text('1'), findsOneWidget);
    },
  );
  testWidgets('Unified workspace fits 320px dark mode with large text', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.darkTheme,
        home: MediaQuery(
          data: const MediaQueryData(
            size: Size(320, 640),
            textScaler: TextScaler.linear(1.3),
          ),
          child: MobileWorkspace(
            isDark: true,
            onToggleTheme: () {},
            mapBuilder: (_) => const ColoredBox(color: Colors.grey),
          ),
        ),
      ),
    );
    await tester.pump();
    expect(tester.takeException(), isNull);
    expect(find.text('Yêu cầu dịch vụ'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });
}

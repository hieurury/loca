import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:loca_mobile/core/theme/app_theme.dart';
import 'package:loca_mobile/features/workspace/connection_sheet.dart';
import 'package:loca_mobile/features/workspace/delivery_panel.dart';
import 'package:loca_mobile/features/workspace/mobile_workspace.dart';
import 'package:loca_mobile/features/workspace/preorder_panel.dart';
import 'package:loca_mobile/features/workspace/request_card.dart';
import 'package:loca_mobile/features/workspace/workspace_api.dart';

void main() {
  final sessions = <Json>[
    {
      'id': 'fruit-order',
      'kind': 'PREORDER',
      'status': 'PENDING',
      'customerId': 'customer',
      'providerId': 'shop',
      'createdAt': '2026-11-09T03:00:00Z',
      'details': {
        'items': [
          {'quantity': 1, 'name': 'Ổi cắt sẵn — phần 250 g'},
          {'quantity': 1, 'name': 'Xoài cắt sẵn — phần 250 g'},
        ],
        'readyAt': '2026-11-09T03:15:00Z',
      },
    },
    {
      'id': 'delivery',
      'kind': 'COLLECTION',
      'status': 'PENDING',
      'customerId': 'other',
      'serviceId': null,
      'details': {'summary': 'Lấy trái cây tại tiệm và giao đến khách'},
    },
  ];
  Widget hub(
    List<Json> local, {
    bool dark = false,
    double scale = 1,
    List<Json> requests = const [],
    VoidCallback? onCreate,
    Future<void> Function()? onRefresh,
  }) => MaterialApp(
    theme: dark ? AppTheme.darkTheme : AppTheme.lightTheme,
    home: MediaQuery(
      data: MediaQueryData(textScaler: TextScaler.linear(scale)),
      child: Scaffold(
        body: Align(
          alignment: Alignment.bottomCenter,
          child: SizedBox(
            height: 480,
            child: ConnectionSheet(
              snapshot: {'requests': requests},
              localSessions: local,
              extraContent: (tab) => Column(
                children: [
                  DeliverySessionList(
                    sessions: local,
                    tab: tab,
                    actor: 'customer',
                    onOpen: (_) {},
                  ),
                  if (tab != 'current')
                    PreorderSessions(
                      sessions: local,
                      actor: 'customer',
                      history: tab == 'history',
                      command: (_) async {},
                    ),
                ],
              ),
              actor: 'customer',
              busy: false,
              act: (_) async {},
              onCreate: onCreate ?? () {},
              onClose: () {},
              onFocus: (_) {},
              onEdit: (_) {},
              sharing: false,
              onShare: (_) {},
              onRefresh: onRefresh,
            ),
          ),
        ),
      ),
    ),
  );

  testWidgets('outside request action opens hub before the creation chooser', (
    tester,
  ) async {
    await http.runWithClient(
      () async {
        await tester.pumpWidget(
          MaterialApp(
            home: MobileWorkspace(
              isDark: false,
              onToggleTheme: () {},
              mapBuilder: (_) => const ColoredBox(color: Colors.white),
            ),
          ),
        );
        await tester.pumpAndSettle();
        await tester.tap(find.text('Yêu cầu dịch vụ'));
        await tester.pumpAndSettle();
        expect(find.byType(ConnectionSheet), findsOneWidget);
        expect(find.text('Yêu cầu di chuyển / dịch vụ'), findsNothing);
        await tester.tap(find.text('Tạo yêu cầu mới'));
        await tester.pumpAndSettle();
        expect(find.text('Yêu cầu di chuyển / dịch vụ'), findsOneWidget);
        expect(find.text('Đặt giao hàng'), findsOneWidget);
        await tester.pumpWidget(const SizedBox());
        await tester.pumpAndSettle();
      },
      () => MockClient(
        (_) async => http.Response(
          '{"type":"FeatureCollection","features":[],"total":0}',
          200,
        ),
      ),
    );
  });

  testWidgets(
    'local orders choose processing, count incoming delivery and hide false empty state',
    (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(hub(sessions));
      expect(find.byType(RequestCard), findsNWidgets(2));
      expect(find.text('Chưa có yêu cầu trong mục này.'), findsNothing);
      expect(find.bySemanticsLabel('Đang xử lý, 2 yêu cầu'), findsOneWidget);
      expect(find.text('Tạo yêu cầu mới'), findsNothing);
      await tester.tap(find.text('Của tôi'));
      await tester.pump();
      expect(find.byType(RequestCard), findsNothing);
      expect(find.text('Chưa có yêu cầu trong mục này.'), findsOneWidget);
      expect(find.text('Tạo yêu cầu mới'), findsOneWidget);
      semantics.dispose();
    },
  );

  testWidgets(
    'history hides creation while scrolling and My requests restores the action',
    (tester) async {
      final history = List.generate(
        10,
        (i) => <String, dynamic>{
          'id': 'order-$i',
          'kind': 'PREORDER',
          'status': 'READY',
          'customerId': 'customer',
          'details': {
            'receivedAt': '2026-12-08T09:00:00.000Z',
            'items': [
              {'quantity': 1, 'name': 'Trái cây phần $i'},
            ],
          },
        },
      );
      var creates = 0;
      await tester.pumpWidget(hub(history, onCreate: () => creates++));
      final frame = tester.getRect(find.byKey(const ValueKey('request-hub')));
      expect(find.byKey(const ValueKey('create-request-footer')), findsNothing);
      final title = tester.getRect(find.text('Yêu cầu của tôi'));
      await tester.drag(
        find.byKey(const ValueKey('request-list-history')),
        const Offset(0, -900),
      );
      await tester.pumpAndSettle();
      expect(tester.getRect(find.text('Yêu cầu của tôi')), title);
      expect(find.byKey(const ValueKey('create-request-footer')), findsNothing);
      await tester.tap(find.text('Của tôi'));
      await tester.pump();
      expect(tester.getRect(find.byKey(const ValueKey('request-hub'))), frame);
      expect(
        find.byKey(const ValueKey('create-request-footer')),
        findsOneWidget,
      );
      await tester.tap(find.text('Tạo yêu cầu mới'));
      expect(creates, 1);
      expect(tester.takeException(), isNull);
    },
  );

  for (final dark in [false, true]) {
    testWidgets(
      '320px large text fits all tabs and retains order actions, dark=$dark',
      (tester) async {
        tester.view.physicalSize = const Size(320, 640);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        await tester.pumpWidget(
          hub(sessions, dark: dark, scale: 1.6, onRefresh: () async {}),
        );
        expect(find.text('Của tôi'), findsOneWidget);
        expect(find.text('Đang xử lý'), findsOneWidget);
        expect(find.text('Lịch sử'), findsOneWidget);
        expect(
          find.byKey(const ValueKey('create-request-footer')),
          findsNothing,
        );
        await tester.tap(find.text('Của tôi'));
        await tester.pump();
        final footer = tester.getRect(
          find.byKey(const ValueKey('create-request-footer')),
        );
        expect(footer.bottom, lessThanOrEqualTo(640));
        expect(footer.left, greaterThanOrEqualTo(0));
        await tester.tap(find.text('Đang xử lý'));
        await tester.pump();
        await tester.ensureVisible(find.text('Hủy đặt món'));
        expect(tester.takeException(), isNull);
        await tester.ensureVisible(find.text('Chi tiết'));
        await tester.tap(find.text('Chi tiết'));
        await tester.pump();
        expect(find.text('fruit-order'), findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );
  }
}

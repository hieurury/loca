import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:loca_mobile/core/services/mobile_api_service.dart';
import 'package:loca_mobile/features/workspace/service_detail_panel.dart';
import 'package:loca_mobile/features/workspace/preorder_panel.dart';
import 'package:loca_mobile/features/workspace/workspace_api.dart';

void main() {
  testWidgets(
    'details always show description and handle delayed menu loading while scrolling',
    (tester) async {
      final response = Completer<http.Response>();
      final api = WorkspaceApi(client: MockClient((_) => response.future));
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Align(
              alignment: Alignment.bottomCenter,
              child: SizedBox(
                width: 358,
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxHeight: 354),
                  child: SingleChildScrollView(
                    child: ServiceDetailPanel(
                      service: const NearbyService(
                        id: 'shop',
                        name: 'Tiệm trái cây',
                        address: 'Cần Thơ',
                        latitude: 10,
                        longitude: 105,
                        categoryName: 'Ăn uống',
                        description: 'Mô tả dịch vụ thử nghiệm',
                      ),
                      address: 'Cần Thơ',
                      loadingRoute: false,
                      owner: false,
                      bookingEnabled: false,
                      available: false,
                      onClose: () {},
                      onRoute: () {},
                      onBook: () {},
                      onManage: () {},
                      menu: PreorderMenu(
                        api: api,
                        serviceId: 'shop',
                        login: () async => false,
                        onCreated: () {},
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      );
      expect(find.text('Mô tả dịch vụ thử nghiệm'), findsOneWidget);
      expect(find.text('Thu gọn thông tin'), findsNothing);
      await tester.pump(const Duration(milliseconds: 80));
      expect(tester.takeException(), isNull);
      response.complete(
        http.Response(
          jsonEncode({
            'connectionDetails': {
              'menu': List.generate(
                8,
                (i) => {'name': 'Món $i', 'price': 20000},
              ),
            },
          }),
          200,
        ),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await tester.drag(
        find.byType(SingleChildScrollView),
        const Offset(0, -400),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await tester.drag(
        find.byType(SingleChildScrollView),
        const Offset(0, 1000),
      );
      await tester.pumpAndSettle();
      expect(find.text('Mô tả dịch vụ thử nghiệm'), findsOneWidget);
      expect(find.text('Thu gọn thông tin'), findsNothing);
      expect(tester.takeException(), isNull);
      expect(find.text('Thực đơn'), findsOneWidget);
    },
  );
}

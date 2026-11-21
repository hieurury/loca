import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:loca_mobile/core/constants/service_catalog.dart';
import 'package:loca_mobile/core/theme/app_theme.dart';
import 'package:loca_mobile/features/map/presentation/widgets/category_sheet.dart';
import 'package:loca_mobile/features/workspace/mobile_workspace.dart';
import 'package:loca_mobile/features/workspace/workspace_api.dart';

const category = {
  'id': 'repair-category',
  'slug': 'sua-chua-cuu-ho',
  'name': 'Sửa chữa & Cứu hộ',
  'isActive': true,
};
const repairType = {
  'id': 'repair-type',
  'name': 'Vá lốp lưu động',
  'categoryId': 'repair-category',
  'categorySlug': 'sua-chua-cuu-ho',
  'categoryName': 'Sửa chữa & Cứu hộ',
};

class TestApi extends WorkspaceApi {
  TestApi(http.Client client) : super(client: client) {
    user = {'id': 'customer', 'services': <Json>[]};
  }
  @override
  bool get authenticated => true;
  @override
  Future<void> restoreSession() async {}
  @override
  Future<void> syncBookingPush() async {}
}

void main() {
  test('taxonomy comes from API names and removes inactive categories', () {
    final list = ServiceCatalog.fromApi([
      category,
      {'slug': 'off', 'name': 'Old', 'isActive': false},
      {'slug': 'van-tai', 'name': 'Vận chuyển'},
    ]);
    expect(list.map((c) => c.name), ['Sửa chữa & Cứu hộ', 'Vận chuyển']);
    expect(ServiceCatalog.fromApi([]), isEmpty);
  });
  testWidgets(
    'category selector displays API taxonomy without obsolete groups',
    (tester) async {
      Set<String>? selected;
      await tester.pumpWidget(
        MaterialApp(
          debugShowCheckedModeBanner: false,
          theme: AppTheme.lightTheme,
          home: Scaffold(
            body: CategorySheet(
              categories: ServiceCatalog.fromApi([
                category,
                {'slug': 'van-tai', 'name': 'Vận chuyển'},
              ]),
              selected: const {},
              onChanged: (value) => selected = value,
            ),
          ),
        ),
      );
      expect(find.text('Sửa chữa & Cứu hộ'), findsOneWidget);
      expect(find.text('Vận chuyển'), findsOneWidget);
      expect(find.text('Di chuyển & Vận tải'), findsNothing);
      await tester.tap(find.text('Sửa chữa & Cứu hộ'));
      expect(selected, {'sua-chua-cuu-ho'});
    },
  );
  testWidgets(
    'public assistance form has only the customer support destination',
    (tester) async {
      await tester.runAsync(
        () =>
            (FontLoader('BeVietnamPro')..addFont(
                  rootBundle.load(
                    'assets/fonts/be-vietnam-pro/be-vietnam-pro-400.ttf',
                  ),
                ))
                .load(),
      );
      await tester.runAsync(
        () => (FontLoader(
          'MaterialIcons',
        )..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'))).load(),
      );
      await tester.runAsync(() => (FontLoader('packages/flutter_lucide/lucide')..addFont(rootBundle.load('packages/flutter_lucide/lib/fonts/lucide.ttf'))).load());
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final sent = <Json>[];
      final client = MockClient((request) async {
        final path = request.url.path;
        Object data = {};
        if (path.endsWith('/services/categories')) {
          data = [category];
        } else if (path.endsWith('/auth/me/location')) {
          data = {
            'location': {
              'lat': 10.03,
              'lng': 105.77,
              'source': 'admin_simulation',
              'accuracy': 5,
            },
          };
        } else if (path.endsWith('/connections/commands')) {
          final body = jsonDecode(request.body) as Json;
          sent.add(Map<String, dynamic>.from(body['command']));
          data = {
            'id': 'new',
            'pickup': body['command']['pickup'],
            'status': 'PENDING_OFFERS',
          };
        } else if (path.endsWith('/connections')) {
          data = {
            'requestCategories': [category],
            'serviceTypes': [repairType],
            'requests': [],
            'offers': [],
            'bookings': [],
            'services': [],
          };
        } else if (path.endsWith('/service-connections/mine') ||
            path.endsWith('/service-connections/discovery')) {
          data = {'sessions': []};
        } else if (path.contains('/geocode/')) {
          data = {'address': 'Chỗ khách yêu cầu hỗ trợ'};
        } else if (path.contains('/directions')) {
          data = {'routes': []};
        } else {
          data = {'type': 'FeatureCollection', 'features': [], 'total': 0};
        }
        return http.Response(
          jsonEncode(data),
          200,
          headers: {'content-type': 'application/json'},
        );
      });
      final key = GlobalKey();
      await http.runWithClient(() async {
        await tester.pumpWidget(
          RepaintBoundary(
            key: key,
            child: MaterialApp(
              debugShowCheckedModeBanner: false,
              theme: AppTheme.lightTheme,
              home: MobileWorkspace(
                api: TestApi(client),
                isDark: false,
                onToggleTheme: () {},
                mapBuilder: (_) => const ColoredBox(color: Color(0xffeef2ed)),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        await tester.tap(find.text('Yêu cầu dịch vụ'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Tạo yêu cầu mới'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Yêu cầu di chuyển / dịch vụ'));
        await tester.pumpAndSettle();
        expect(find.text('Điểm đến hỗ trợ (chỗ khách)'), findsOneWidget);
        expect(find.text('Điểm đón'), findsNothing);
        expect(find.text('Điểm đến (không bắt buộc)'), findsNothing);
        expect(tester.takeException(), isNull);
        await tester.runAsync(() async {
          final image =
              await (key.currentContext!.findRenderObject()
                      as RenderRepaintBoundary)
                  .toImage();
          final data = await image.toByteData(format: ui.ImageByteFormat.png);
          await File('/tmp/loca-assistance-215-mobile.png')
              .writeAsBytes(data!.buffer.asUint8List());
          image.dispose();
        });
        final note = find.byType(TextFormField).last;
        await tester.enterText(note, 'Xe thủng lốp, cần hỗ trợ tại chỗ');
        await tester.pumpAndSettle();
        await tester.ensureVisible(find.text('Đăng yêu cầu'));
        await tester.tap(find.text('Đăng yêu cầu'));
        await tester.pumpAndSettle();
        expect(sent.single['categoryId'], 'repair-category');
        expect(sent.single['pickup'], {'lat': 10.03, 'lng': 105.77});
        expect(sent.single.containsKey('destination'), isFalse);
        await tester.pumpWidget(const SizedBox());
        await tester.pumpAndSettle();
      }, () => client);
    },
  );
}

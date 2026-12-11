import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/services.dart';

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:latlong2/latlong.dart';
import 'package:loca_mobile/features/workspace/service_profile_screen.dart';
import 'package:loca_mobile/features/workspace/workspace_api.dart';
import 'package:loca_mobile/core/theme/app_theme.dart';

const type = {
  'id': 'food',
  'name': 'Quán ăn',
  'categoryName': 'Ăn uống',
  'slug': 'quan-an',
  'profileKind': 'food',
};
void main() {
  testWidgets(
    'editing keeps pending menu and never relocates the published service implicitly',
    (tester) async {
      Map<String, dynamic>? sent;
      final api = WorkspaceApi(
        client: MockClient((r) async {
          if (r.method == 'PATCH') {
            sent = jsonDecode(r.body);
            return http.Response('{}', 200);
          }
          final data = r.url.path.endsWith('/types')
              ? [type]
              : {
                  'id': 'shop',
                  'name': 'Published',
                  'serviceTypeId': 'food',
                  'latitude': 10,
                  'longitude': 105,
                  'pendingProfile': {
                    'name': 'Pending name',
                    'phone': '0900000000',
                    'address': 'Cần Thơ',
                    'connectionDetails': {
                      'schemaVersion': 2,
                      'group': 'food',
                      'profileKind': 'food',
                      'menu': [
                        {'name': 'Ổi', 'price': 10000},
                      ],
                    },
                  },
                };
          return http.Response(
            jsonEncode(data),
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      );
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          home: ServiceProfileScreen(
            api: api,
            initial: const LatLng(11, 106),
            serviceId: 'shop',
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Pending name'), findsOneWidget);
      final submit = find.text('Gửi hồ sơ xét duyệt');
      await tester.scrollUntilVisible(
        submit,
        300,
        scrollable: find
            .descendant(
              of: find.byType(ListView),
              matching: find.byType(Scrollable),
            )
            .first,
      );
      await tester.tap(submit);
      await tester.pumpAndSettle();
      expect(sent?['name'], 'Pending name');
      expect(sent?.containsKey('latitude'), isFalse);
      expect(sent?['locationType'], 'fixed');
      expect(sent?['connectionDetails']['menu'], [
        {'name': 'Ổi', 'price': 10000},
      ]);
      await tester.pumpWidget(const SizedBox());
      api.dispose();
    },
  );
  testWidgets(
    'new profile requires contact, taxonomy and an explicitly chosen point',
    (tester) async {
      var writes = 0;
      final api = WorkspaceApi(
        client: MockClient((r) async {
          if (r.method == 'POST') writes++;
          return http.Response(
            jsonEncode([type]),
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      );
      await tester.pumpWidget(
        MaterialApp(
          home: ServiceProfileScreen(api: api, initial: const LatLng(10, 105)),
        ),
      );
      await tester.pumpAndSettle();
      final submit = find.text('Gửi hồ sơ xét duyệt');
      await tester.scrollUntilVisible(
        submit,
        300,
        scrollable: find
            .descendant(
              of: find.byType(ListView),
              matching: find.byType(Scrollable),
            )
            .first,
      );
      await tester.tap(submit);
      await tester.pumpAndSettle();
      expect(writes, 0);
      expect(
        find.text('Cần số điện thoại hoặc website để khách liên hệ.'),
        findsOneWidget,
      );
      await tester.pumpWidget(const SizedBox());
      api.dispose();
    },
  );
  testWidgets(
    'new profile sends selected type and point without enabling booking',
    (tester) async {
      Map<String, dynamic>? sent;
      final api = WorkspaceApi(
        client: MockClient((r) async {
          if (r.method == 'POST') {
            sent = jsonDecode(r.body);
            return http.Response('{}', 200);
          }
          return http.Response(
            jsonEncode([type]),
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          );
        }),
      );
      await tester.pumpWidget(
        MaterialApp(
          home: ServiceProfileScreen(
            api: api,
            initial: const LatLng(0, 0),
            pickLocation: (_, _) async => const LatLng(10.1, 105.2),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byType(DropdownButtonFormField<String>).first);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Ăn uống · Quán ăn').last);
      await tester.pumpAndSettle();
      Future<void> fill(String label, String value) async {
        final field = find.byKey(ValueKey(label));
        await tester.scrollUntilVisible(
          field,
          200,
          scrollable: find
              .descendant(
                of: find.byType(ListView),
                matching: find.byType(Scrollable),
              )
              .first,
        );
        await tester.enterText(field, value);
      }

      await fill('Tên dịch vụ', 'Quán kiểm thử');
      await fill('Số điện thoại', '0900000000');
      await fill('Địa chỉ / khu vực hoạt động', 'Cần Thơ');
      final pick = find.text('Chọn vị trí trên bản đồ');
      await tester.scrollUntilVisible(
        pick,
        200,
        scrollable: find
            .descendant(
              of: find.byType(ListView),
              matching: find.byType(Scrollable),
            )
            .first,
      );
      await tester.pumpAndSettle();
      await tester.tap(pick);
      await tester.pumpAndSettle();
      final submit = find.text('Gửi hồ sơ xét duyệt');
      await tester.scrollUntilVisible(
        submit,
        200,
        scrollable: find
            .descendant(
              of: find.byType(ListView),
              matching: find.byType(Scrollable),
            )
            .first,
      );
      await tester.ensureVisible(submit);
      await tester.pumpAndSettle();
      await tester.tap(submit);
      await tester.pumpAndSettle();
      expect(sent?['serviceTypeId'], 'food');
      expect(sent?['latitude'], 10.1);
      expect(sent?['longitude'], 105.2);
      expect(sent?.containsKey('enabled'), isFalse);
      await tester.pumpWidget(const SizedBox());
      api.dispose();
    },
  );
  testWidgets(
    '320px large-text dark form fits and renders a reviewable screenshot',
    (tester) async {
      final loader = FontLoader('BeVietnamPro')
        ..addFont(
          rootBundle.load('assets/fonts/be-vietnam-pro/be-vietnam-pro-400.ttf'),
        );
      await tester.runAsync(() => loader.load());
      await tester.runAsync(
        () => (FontLoader(
          'MaterialIcons',
        )..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'))).load(),
      );
      tester.view.physicalSize = const Size(320, 720);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final api = WorkspaceApi(
        client: MockClient(
          (r) async => http.Response(
            jsonEncode([type]),
            200,
            headers: {'content-type': 'application/json; charset=utf-8'},
          ),
        ),
      );
      final boundary = GlobalKey();
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.darkTheme,
          home: MediaQuery(
            data: const MediaQueryData(
              size: Size(320, 720),
              textScaler: TextScaler.linear(1.3),
            ),
            child: RepaintBoundary(
              key: boundary,
              child: ServiceProfileScreen(
                api: api,
                initial: const LatLng(10, 105),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      if (Platform.environment['LOCA_PROFILE_SCREENSHOT'] == '1') {
        await tester.runAsync(() async {
          final image =
              await (boundary.currentContext!.findRenderObject()
                      as RenderRepaintBoundary)
                  .toImage();
          final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
          await File('/tmp/loca-profile-189-dark.png')
              .writeAsBytes(bytes!.buffer.asUint8List());
          image.dispose();
        });
      }
      await tester.pumpWidget(const SizedBox());
      api.dispose();
    },
  );
}

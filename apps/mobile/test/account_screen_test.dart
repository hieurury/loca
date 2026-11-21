import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:loca_mobile/core/theme/app_theme.dart';
import 'package:loca_mobile/features/workspace/account_screen.dart';
import 'package:loca_mobile/features/workspace/workspace_api.dart';

void main() {
  final user = {'fullName': 'Chủ cửa hàng', 'email': 'owner@example.test'};
  Json service({String approval = 'APPROVED'}) => {
    'id': 'shop',
    'name': 'Tiệm trái cây',
    'approvalStatus': approval,
    'isActive': false,
    'operatingStatus': 'OFFLINE',
    'serviceTypeName': 'Trái cây',
  };
  Widget screen(
    WorkspaceApi api, {
    double scale = 1,
    void Function(String?)? edit,
  }) => MaterialApp(
    debugShowCheckedModeBanner: false,
    theme: AppTheme.lightTheme,
    builder: (context, child) => MediaQuery(
      data: MediaQuery.of(context)
          .copyWith(textScaler: TextScaler.linear(scale)),
      child: child!,
    ),
    home: AccountScreen(
      api: api,
      onEditService: (id) async => edit?.call(id),
      onConfigureService: (_) async {},
      onFeedback: () {},
      onLogout: () async {},
    ),
  );
  http.Response response(dynamic data, [int code = 200]) => http.Response(
    jsonEncode(data),
    code,
    headers: {'content-type': 'application/json; charset=utf-8'},
  );

  testWidgets(
    'owner can toggle and change status with server errors preserving state',
    (tester) async {
      final record = service();
      final writes = <Json>[];
      final api = WorkspaceApi(
        client: MockClient((request) async {
          if (request.method == 'PATCH') {
            final body = jsonDecode(request.body) as Json;
            writes.add(body);
            if (body['status'] == 'BUSY') {
              return response({'message': 'Không thể đổi lúc này'}, 409);
            }
            return response({'isActive': true, 'status': 'AVAILABLE'});
          }
          return response(
            request.url.path == '/auth/me'
                ? user
                : {
                    'data': [record],
                    'total': 1,
                  },
          );
        }),
      );
      await tester.pumpWidget(screen(api));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.byType(Switch));
      await tester.tap(find.byType(Switch));
      await tester.pumpAndSettle();
      expect(writes.single, {'isActive': true});
      expect(tester.widget<Switch>(find.byType(Switch)).value, isTrue);
      await tester.ensureVisible(find.text('Sẵn sàng'));
      await tester.tap(find.text('Sẵn sàng'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Đang bận'));
      await tester.pumpAndSettle();
      expect(writes.last, {'status': 'BUSY'});
      expect(
        find.text('Thông tin vừa thay đổi. Hãy tải lại trước khi thử lại.'),
        findsOneWidget,
      );
      expect(find.text('Không thể đổi lúc này'), findsNothing);
      expect(tester.widget<Switch>(find.byType(Switch)).value, isTrue);
    },
  );

  testWidgets(
    'pending services cannot activate; edit and new route to distinct IDs',
    (tester) async {
      final edited = <String?>[];
      final api = WorkspaceApi(
        client: MockClient(
          (request) async => response(
            request.url.path == '/auth/me'
                ? user
                : {
                    'data': [service(approval: 'PENDING')],
                    'total': 1,
                  },
          ),
        ),
      );
      await tester.pumpWidget(screen(api, edit: edited.add));
      await tester.pumpAndSettle();
      expect(tester.widget<Switch>(find.byType(Switch)).onChanged, isNull);
      await tester.tap(find.text('Đăng ký mới'));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.byTooltip('Quản lý Tiệm trái cây'));
      await tester.tap(find.byTooltip('Quản lý Tiệm trái cây'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Chỉnh sửa hồ sơ'));
      await tester.pumpAndSettle();
      expect(edited, [null, 'shop']);
    },
  );

  testWidgets(
    'delete requires confirmation, then removes only selected service',
    (tester) async {
      var deleted = false;
      final api = WorkspaceApi(
        client: MockClient((request) async {
          if (request.method == 'DELETE') {
            expect(request.url.path, '/services/shop');
            deleted = true;
            return response({'success': true});
          }
          return response(
            request.url.path == '/auth/me'
                ? user
                : {
                    'data': deleted ? [] : [service()],
                    'total': deleted ? 0 : 1,
                  },
          );
        }),
      );
      await tester.pumpWidget(screen(api));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.byTooltip('Quản lý Tiệm trái cây'));
      await tester.tap(find.byTooltip('Quản lý Tiệm trái cây'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Xóa dịch vụ'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Giữ lại'));
      await tester.pumpAndSettle();
      expect(deleted, isFalse);
      await tester.ensureVisible(find.byTooltip('Quản lý Tiệm trái cây'));
      await tester.tap(find.byTooltip('Quản lý Tiệm trái cây'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Xóa dịch vụ'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Xóa dịch vụ'));
      await tester.pumpAndSettle();
      expect(deleted, isTrue);
      expect(find.text('Tiệm trái cây'), findsNothing);
    },
  );

  testWidgets(
    'personal validation blocks bad input and saves permitted fields',
    (tester) async {
      Json? sent;
      final api = WorkspaceApi(
        client: MockClient((request) async {
          if (request.method == 'PATCH') {
            sent = jsonDecode(request.body) as Json;
          }
          return response(user);
        }),
      )..user = user;
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          home: PersonalProfileScreen(api: api),
        ),
      );
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextFormField).at(0), 'A');
      await tester.tap(find.text('Lưu thay đổi'));
      await tester.pumpAndSettle();
      expect(sent, isNull);
      expect(find.text('Nhập họ tên từ 2 ký tự.'), findsOneWidget);
      await tester.enterText(find.byType(TextFormField).at(0), 'Tên mới');
      await tester.enterText(find.byType(TextFormField).at(2), '0900000000');
      await tester.tap(find.text('Lưu thay đổi'));
      await tester.pumpAndSettle();
      expect(sent, {'fullName': 'Tên mới', 'phone': '0900000000'});
    },
  );

  testWidgets(
    '320px and large type fit; touch targets and labels are accessible',
    (tester) async {
      tester.view.physicalSize = const Size(320, 900);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final handle = tester.ensureSemantics();

      final api = WorkspaceApi(
        client: MockClient(
          (request) async => response(
            request.url.path == '/auth/me'
                ? user
                : {
                    'data': [service()],
                    'total': 1,
                  },
          ),
        ),
      );
      await tester.pumpWidget(screen(api, scale: 1.6));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
      await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
      handle.dispose();
    },
  );
  for (final size in [
    const Size(320, 844),
    const Size(390, 844),
    const Size(844, 390),
  ]) {
    testWidgets('profile is primary, services use trailing controls at $size', (
      tester,
    ) async {
      for (final weight in [400, 600]) {
        await tester.runAsync(
          () =>
              (FontLoader('BeVietnamPro')..addFont(
                    rootBundle.load(
                      'assets/fonts/be-vietnam-pro/be-vietnam-pro-$weight.ttf',
                    ),
                  ))
                  .load(),
        );
      }
      await tester.runAsync(
        () => (FontLoader(
          'MaterialIcons',
        )..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'))).load(),
      );
      tester.view.physicalSize = size;
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final profile = {
        ...user,
        'fullName': 'Tiệm trái cây',
        'phone': '0900000000',
        'gender': 'FEMALE',
        'createdAt': '2026-10-31T00:00:00Z',
      };
      final api = WorkspaceApi(
        client: MockClient(
          (request) async => response(
            request.url.path == '/auth/me'
                ? profile
                : {
                    'data': [service()],
                    'total': 1,
                  },
          ),
        ),
      );
      final boundary = GlobalKey();
      await tester.pumpWidget(
        RepaintBoundary(key: boundary, child: screen(api)),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(find.text('owner@example.test'), findsOneWidget);
      expect(find.text('0900000000'), findsOneWidget);
      expect(find.text('Nữ'), findsOneWidget);
      expect(find.text('31/10/2026'), findsOneWidget);
      if (size.height > 600) {
        expect(
          tester.getTopLeft(find.text('Email')).dy,
          lessThan(tester.getTopLeft(find.text('Dịch vụ của tôi')).dy),
        );
      }
      if (Platform.environment['LOCA_ACCOUNT_SCREENSHOT'] == '1') {
        await tester.runAsync(() async {
          final image =
              await (boundary.currentContext!.findRenderObject()
                      as RenderRepaintBoundary)
                  .toImage();
          final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
          await File('/tmp/loca-account-${size.width.toInt()}.png')
              .writeAsBytes(bytes!.buffer.asUint8List());
          image.dispose();
        });
      }
      await tester.scrollUntilVisible(
        find.byType(Switch),
        200,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.pumpAndSettle();
      expect(
        tester.getCenter(find.byType(Switch)).dx,
        greaterThan(size.width / 2),
      );
      expect(
        tester.getCenter(find.byTooltip('Quản lý Tiệm trái cây')).dx,
        greaterThan(tester.getCenter(find.byType(Switch)).dx),
      );
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
      api.dispose();
    });
  }
}

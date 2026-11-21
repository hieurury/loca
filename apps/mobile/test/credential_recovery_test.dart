import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:loca_mobile/features/workspace/credential_recovery_screen.dart';
import 'package:loca_mobile/features/workspace/workspace_api.dart';
import 'package:loca_mobile/core/theme/app_theme.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    final loader = FontLoader('BeVietnamPro');
    loader.addFont(rootBundle.load('assets/fonts/be-vietnam-pro/be-vietnam-pro-400.ttf'));
    await loader.load();
  });
  testWidgets(
    'requests a code and allows resending without password fields filled',
    (tester) async {
      final paths = <String>[];
      final api = WorkspaceApi(
        client: MockClient((r) async {
          paths.add(r.url.path);
          expect(jsonDecode(r.body)['email'], 'person@example.invalid');
          return http.Response('{}', 200);
        }),
      );
      await tester.pumpWidget(
        MaterialApp(
          home: CredentialRecoveryScreen(
            api: api,
            initialEmail: 'person@example.invalid',
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Gửi mã khôi phục'));
      await tester.pumpAndSettle();
      expect(find.text('Mã xác thực'), findsOneWidget);
      final resend = find.text('Gửi lại mã');
      await tester.scrollUntilVisible(resend, 180, scrollable: find.byType(Scrollable).first);
      await tester.pumpAndSettle();
      await tester.tap(resend);
      await tester.pumpAndSettle();
      expect(paths, ['/auth/forgot-password', '/auth/forgot-password']);
      await tester.pumpWidget(const SizedBox());
      api.dispose();
    },
  );
  testWidgets('does not submit an invalid reset and displays a rejected code', (
    tester,
  ) async {
    var resets = 0;
    final api = WorkspaceApi(
      client: MockClient((r) async {
        if (r.url.path.endsWith('reset-password')) {
          resets++;
          return http.Response('{"message":"Expired code"}', 400);
        }
        return http.Response('{}', 200);
      }),
    );
    await tester.pumpWidget(
      MaterialApp(
        home: CredentialRecoveryScreen(
          api: api,
          initialEmail: 'person@example.invalid',
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Gửi mã khôi phục'));
    await tester.pumpAndSettle();
    final submit = find.text('Đặt mật khẩu mới');
    await tester.ensureVisible(submit);
    await tester.pumpAndSettle();
    await tester.tap(submit);
    await tester.pumpAndSettle();
    expect(resets, 0);
    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(1), '123456');
    await tester.enterText(fields.at(2), 'new-password');
    await tester.enterText(fields.at(3), 'new-password');
    await tester.ensureVisible(submit);
    await tester.pumpAndSettle();
    await tester.tap(submit);
    await tester.pumpAndSettle();
    expect(resets, 1);
    expect(
      find.text('Kiểm tra lại thông tin đã nhập hoặc yêu cầu mã mới.'),
      findsOneWidget,
    );
    expect(find.text('Expired code'), findsNothing);
    await tester.pumpWidget(const SizedBox());
    api.dispose();
  });
  testWidgets(
    'changing email clears the recovery draft and requests another code',
    (tester) async {
      final addresses = <String>[];
      final api = WorkspaceApi(
        client: MockClient((r) async {
          addresses.add(jsonDecode(r.body)['email'] as String);
          return http.Response('{}', 200);
        }),
      );
      await tester.pumpWidget(
        MaterialApp(
          home: CredentialRecoveryScreen(
            api: api,
            initialEmail: 'person@example.invalid',
          ),
        ),
      );
      await tester.tap(find.text('Gửi mã khôi phục'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextFormField).at(1), '123456');
      await tester.ensureVisible(find.text('Đổi email'));
      await tester.tap(find.text('Đổi email'));
      await tester.pumpAndSettle();
      expect(find.byType(TextFormField), findsOneWidget);
      await tester.enterText(
        find.byType(TextFormField),
        'other@example.invalid',
      );
      await tester.tap(find.text('Gửi mã khôi phục'));
      await tester.pumpAndSettle();
      expect(addresses, ['person@example.invalid', 'other@example.invalid']);
      expect(
        tester
            .widget<TextFormField>(find.byType(TextFormField).at(1))
            .controller!
            .text,
        isEmpty,
      );
      await tester.pumpWidget(const SizedBox());
      api.dispose();
    },
  );
  testWidgets('a successful reset returns to login only after server success', (
    tester,
  ) async {
    Json? sent;
    final api = WorkspaceApi(
      client: MockClient((r) async {
        if (r.url.path.endsWith('reset-password')) sent = jsonDecode(r.body);
        return http.Response('{}', 200);
      }),
    );
    bool? done;
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () async {
                done = await Navigator.push<bool>(
                  context,
                  MaterialPageRoute(
                    builder: (_) => CredentialRecoveryScreen(
                      api: api,
                      initialEmail: 'person@example.invalid',
                    ),
                  ),
                );
              },
              child: const Text('Mở khôi phục'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Mở khôi phục'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Gửi mã khôi phục'));
    await tester.pumpAndSettle();
    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(1), '123456');
    await tester.enterText(fields.at(2), 'test-password');
    await tester.enterText(fields.at(3), 'test-password');
    await tester.ensureVisible(find.text('Đặt mật khẩu mới'));
    await tester.tap(find.text('Đặt mật khẩu mới'));
    await tester.pumpAndSettle();
    expect(sent, {
      'email': 'person@example.invalid',
      'code': '123456',
      'newPassword': 'test-password',
    });
    expect(done, isTrue);
    expect(find.text('Mở khôi phục'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    api.dispose();
  });
  for (final dark in [false, true]) {
    testWidgets(
      'recovery form fits a phone in ${dark ? "dark" : "light"} mode',
      (tester) async {
        tester.view.physicalSize = const Size(390, 844);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        final boundary = GlobalKey();
        final api = WorkspaceApi(
          client: MockClient((_) async => http.Response('{}', 200)),
        );
        await tester.pumpWidget(
          RepaintBoundary(
            key: boundary,
            child: MaterialApp(
              debugShowCheckedModeBanner: false,
              theme: dark ? AppTheme.darkTheme : AppTheme.lightTheme,
              home: CredentialRecoveryScreen(
                api: api,
                initialEmail: 'person@example.invalid',
              ),
            ),
          ),
        );
        await tester.tap(find.text('Gửi mã khôi phục'));
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
        if (Platform.environment['LOCA_AUTH_SCREENSHOT'] == '1') {
          await tester.runAsync(() async {
            final image =
                await (boundary.currentContext!.findRenderObject()
                        as RenderRepaintBoundary)
                    .toImage();
            final bytes = await image.toByteData(
              format: ui.ImageByteFormat.png,
            );
            await File('/tmp/loca-auth-${dark ? "dark" : "light"}.png')
                .writeAsBytes(bytes!.buffer.asUint8List());
            image.dispose();
          });
        }
        await tester.ensureVisible(find.text('Gửi lại mã'));
        expect(
          tester.getRect(find.text('Gửi lại mã')).right,
          lessThanOrEqualTo(390),
        );
        await tester.pumpWidget(const SizedBox());
        api.dispose();
      },
    );
  }
}

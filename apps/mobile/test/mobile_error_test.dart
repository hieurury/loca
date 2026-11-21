import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:loca_mobile/core/services/mobile_error.dart';
import 'package:loca_mobile/features/workspace/workspace_api.dart';

void main() {
  test(
    'unifies login failures from different server messages and statuses',
    () async {
      const jsonHeaders = {'content-type': 'application/json; charset=utf-8'};
      final responses = [
        http.Response(
          '{"message":"Mật khẩu không chính xác. Còn 2 lần thử"}',
          401,
          headers: jsonHeaders,
        ),
        http.Response(
          '{"message":"Tài khoản đang bị khóa"}',
          403,
          headers: jsonHeaders,
        ),
        http.Response(
          '{"message":"Email không tồn tại"}',
          404,
          headers: jsonHeaders,
        ),
      ].iterator;
      final api = WorkspaceApi(
        client: MockClient((_) async {
          responses.moveNext();
          return responses.current;
        }),
      );
      addTearDown(api.dispose);

      for (var i = 0; i < 3; i++) {
        await expectLater(
          api.login('test@example.invalid', 'test-only'),
          throwsA(
            isA<MobileHttpError>().having(
              mobileErrorMessage,
              'text shown to user',
              'Không thể đăng nhập. Hãy kiểm tra email và mật khẩu. Nếu cần, dùng Quên mật khẩu hoặc Xác thực email.',
            ),
          ),
        );
      }
    },
  );

  test(
    'maps upload rejection and malformed responses without exposing the body',
    () async {
      final api = WorkspaceApi(
        client: MockClient((request) async {
          return request.url.path == '/feedback/media'
              ? http.Response('<html>private proxy details</html>', 413)
              : http.Response('<html>private details</html>', 200);
        }),
      );
      addTearDown(api.dispose);

      await expectLater(
        api.uploadFeedback('photo.jpg', [1], 'review'),
        throwsA(
          isA<MobileHttpError>().having(
            mobileErrorMessage,
            'text shown to user',
            contains('15 MB'),
          ),
        ),
      );
      await expectLater(
        api.snapshot(3),
        throwsA(
          isA<MobileError>().having(
            mobileErrorMessage,
            'text shown to user',
            'Chưa nhận được dữ liệu cần thiết. Vui lòng thử lại.',
          ),
        ),
      );
    },
  );

  test(
    'shows actionable messages for connectivity, timeout and throttling',
    () {
      expect(
        mobileErrorMessage(http.ClientException('http://private-host')),
        contains('kiểm tra mạng'),
      );
      expect(
        mobileErrorMessage(TimeoutException('private request')),
        contains('quá nhiều thời gian'),
      );
      expect(
        mobileErrorMessage(MobileHttpError(429, path: '/auth/login')),
        contains('đợi rồi thử lại'),
      );
      expect(
        mobileErrorMessage(StateError('private internal state')),
        'Chưa thể hoàn tất thao tác. Vui lòng thử lại.',
      );
    },
  );
}

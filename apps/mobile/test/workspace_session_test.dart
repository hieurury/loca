import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:loca_mobile/features/workspace/workspace_api.dart';

void main() {
  const storage = FlutterSecureStorage();
  const endpoint = 'https://preview.example.invalid';
  const profile = {'id': 'person'};
  Json tokens(String access, String refresh) => {
    'accessToken': access,
    'refreshToken': refresh,
    'user': profile,
  };

  WorkspaceApi client(MockClientHandler handler, {String baseUrl = endpoint}) {
    final api = WorkspaceApi(
      client: MockClient(handler),
      sessionStorage: storage,
      baseUrl: baseUrl,
    );
    addTearDown(api.dispose);
    return api;
  }

  http.Response json(Json body, [int status = 200]) =>
      http.Response(jsonEncode(body), status);

  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  test('restores a saved session and persists a rotated pair', () async {
    final first = client(
      (request) async => request.url.path == '/auth/login'
          ? json(tokens('first-access', 'first-refresh'))
          : json(profile),
    );
    await first.login('test@example.invalid', 'fixture-password');

    var refreshCalls = 0;
    final reopened = client((request) async {
      if (request.url.path == '/auth/refresh') {
        refreshCalls++;
        expect(jsonDecode(request.body), {'refreshToken': 'first-refresh'});
        return json(tokens('next-access', 'next-refresh'));
      }
      expect(request.url.path, '/auth/me');
      return request.headers['Authorization'] == 'Bearer next-access'
          ? json(profile)
          : json({}, 401);
    });
    await Future.wait([reopened.restoreSession(), reopened.restoreSession()]);
    expect(reopened.authenticated, isTrue);
    expect(reopened.user, profile);
    expect(refreshCalls, 1);

    final reopenedAgain = client((request) async {
      expect(request.url.path, '/auth/me');
      expect(request.headers['Authorization'], 'Bearer next-access');
      return json(profile);
    });
    await reopenedAgain.restoreSession();
    expect(reopenedAgain.authenticated, isTrue);

    final otherServer = client(
      (_) async => throw StateError('A different API has no saved tokens'),
      baseUrl: 'https://another.example.invalid',
    );
    await otherServer.restoreSession();
    expect(otherServer.authenticated, isFalse);
  });

  test(
    'retains the session through a server error and clears it on logout',
    () async {
      final first = client(
        (request) async => request.url.path == '/auth/login'
            ? json(tokens('access', 'refresh'))
            : json(profile),
      );
      await first.login('test@example.invalid', 'fixture-password');

      var unavailable = true;
      final reopened = client((request) async {
        if (request.url.path == '/auth/logout') {
          expect(jsonDecode(request.body), {'refreshToken': 'refresh'});
          throw http.ClientException('Offline');
        }
        return unavailable ? json({}, 503) : json(profile);
      });
      await expectLater(reopened.restoreSession(), throwsException);
      unavailable = false;
      await reopened.restoreSession();
      expect(reopened.user, profile);

      await expectLater(
        reopened.logout(),
        throwsA(isA<http.ClientException>()),
      );
      expect(reopened.authenticated, isFalse);
      final reopenedAfterLogout = client(
        (_) async => throw StateError('Signed out'),
      );
      await reopenedAfterLogout.restoreSession();
      expect(reopenedAfterLogout.authenticated, isFalse);
    },
  );

  test('a rejected refresh clears the saved session', () async {
    final first = client(
      (request) async => request.url.path == '/auth/login'
          ? json(tokens('access', 'refresh'))
          : json(profile),
    );
    await first.login('test@example.invalid', 'fixture-password');

    final reopened = client((_) async => json({}, 401));
    await reopened.restoreSession();
    expect(reopened.authenticated, isFalse);

    final reopenedAgain = client(
      (_) async => throw StateError('Expired session'),
    );
    await reopenedAgain.restoreSession();
    expect(reopenedAgain.authenticated, isFalse);
  });
}

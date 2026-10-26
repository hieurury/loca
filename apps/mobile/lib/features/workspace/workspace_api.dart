import 'dart:convert';
import 'dart:math';

import 'package:http/http.dart' as http;

import '../../core/constants/app_env.dart';

typedef Json = Map<String, dynamic>;

class WorkspaceApi {
  final http.Client client;
  final String baseUrl;
  String? _access, _refresh;
  Future<void>? _refreshing;
  Json? user;
  WorkspaceApi({http.Client? client, String? baseUrl})
    : client = client ?? http.Client(),
      baseUrl = baseUrl ?? AppEnv.apiBaseUrl;
  bool get authenticated => _access != null;
  static String commandKey() =>
      'mobile_${DateTime.now().microsecondsSinceEpoch}_${Random.secure().nextInt(1 << 30)}';
  Future<dynamic> call(
    String path, {
    String method = 'GET',
    Json? body,
    String? key,
    bool retry = true,
  }) async {
    final response = await client
        .send(
          http.Request(method, Uri.parse('$baseUrl$path'))
            ..headers.addAll({
              'Content-Type': 'application/json',
              if (_access != null) 'Authorization': 'Bearer $_access',
              'Idempotency-Key': ?key,
            })
            ..body = body == null ? '' : jsonEncode(body),
        )
        .timeout(const Duration(seconds: 15));
    final content = await response.stream.bytesToString();
    dynamic data;
    try {
      data = content.isEmpty ? null : jsonDecode(content);
    } catch (_) {
      data = null;
    }
    if (response.statusCode == 401 && retry && _refresh != null) {
      _refreshing ??= _renew();
      try {
        await _refreshing;
      } finally {
        _refreshing = null;
      }
      return call(path, method: method, body: body, key: key, retry: false);
    }
    if (response.statusCode >= 400) {
      final message = data is Map ? data['message'] : null;
      throw Exception(
        message is List
            ? message.join('\n')
            : message?.toString() ??
                  'Không kết nối được máy chủ (${response.statusCode}).',
      );
    }
    return data;
  }

  Future<void> _renew() async {
    try {
      final data = await call(
        '/auth/refresh',
        method: 'POST',
        body: {'refreshToken': _refresh},
        retry: false,
      );
      _access = data['accessToken'];
      _refresh = data['refreshToken'];
    } catch (_) {
      _access = null;
      _refresh = null;
      user = null;
      rethrow;
    }
  }

  Future<void> login(String email, String password) async {
    final data = await call(
      '/auth/login',
      method: 'POST',
      body: {
        'email': email.trim(),
        'password': password,
        'deviceInfo': 'LOCA Flutter Android',
      },
      retry: false,
    );
    _access = data['accessToken'];
    _refresh = data['refreshToken'];
    user = data['user'];
    try {
      user = Map<String, dynamic>.from(await call('/auth/me'));
    } catch (_) {
      /* Login response remains valid if profile temporarily unavailable. */
    }
  }

  Future<void> logout() async {
    try {
      if (_refresh != null) {
        await call(
          '/auth/logout',
          method: 'POST',
          body: {'refreshToken': _refresh},
        );
      }
    } finally {
      _access = null;
      _refresh = null;
      user = null;
    }
  }

  Future<Json> snapshot(double radius) async =>
      Map<String, dynamic>.from(await call('/connections?radarKm=$radius'));
  Future<dynamic> command(Json command) => call(
    '/connections/commands',
    method: 'POST',
    body: {'command': command},
    key: commandKey(),
  );
  void dispose() => client.close();
}

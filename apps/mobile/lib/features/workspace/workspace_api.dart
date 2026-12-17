import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

import '../../core/constants/app_env.dart';
import '../../core/services/mobile_error.dart';
import 'booking_push_client.dart';

typedef Json = Map<String, dynamic>;

class WorkspaceApi {
  final http.Client client;
  final String baseUrl;
  final FlutterSecureStorage? _sessionStorage;
  String? _access, _refresh;
  Future<void>? _refreshing, _restoring;
  Json? user;
  final _push = BookingPushClient();
  bool _registeringPush = false;
  String? _pushActor;
  DateTime? _pushAttempt;
  bool _loggingOut = false, _heartbeatBusy = false, _sessionLoaded = false;
  WorkspaceApi({
    http.Client? client,
    String? baseUrl,
    FlutterSecureStorage? sessionStorage,
  }) : client = client ?? http.Client(),
       baseUrl = baseUrl ?? AppEnv.apiBaseUrl,
       _sessionStorage =
           sessionStorage ??
           (!kIsWeb && (Platform.isAndroid || Platform.isIOS)
               ? const FlutterSecureStorage(
                   aOptions: AndroidOptions(storageNamespace: 'loca_session'),
                   iOptions: IOSOptions(
                     accessibility:
                         KeychainAccessibility.first_unlock_this_device,
                   ),
                 )
               : null);
  bool get authenticated => _access != null && !_loggingOut;
  String? get accessToken => _loggingOut ? null : _access;
  String get _sessionKey => 'loca.session:$baseUrl';

  Future<void> restoreSession() async {
    if (_sessionStorage == null || user != null || _loggingOut) return;
    await (_restoring ??= _restore().whenComplete(() {
      _restoring = null;
    }));
  }

  Future<void> _restore() async {
    if (!_sessionLoaded) {
      final stored = await _sessionStorage!.read(key: _sessionKey);
      if (stored != null) {
        try {
          if (jsonDecode(stored)
              case {
                'accessToken': final String access,
                'refreshToken': final String refresh,
              }
              when access.isNotEmpty && refresh.isNotEmpty) {
            _access = access;
            _refresh = refresh;
          }
        } on FormatException {
          // Treat unreadable credentials as an absent session.
        }
        if (_access == null) await _clearSession();
      }
      _sessionLoaded = true;
    }
    if (_access == null) return;
    try {
      user = Map<String, dynamic>.from(await call('/auth/me'));
    } on MobileHttpError catch (error) {
      if (error.status != 401) rethrow;
      if (_access != null) await _clearSession();
    }
  }

  Future<void> _saveSession(Json data) async {
    final access = data['accessToken'] as String;
    final refresh = data['refreshToken'] as String;
    await _sessionStorage?.write(
      key: _sessionKey,
      value: jsonEncode({'accessToken': access, 'refreshToken': refresh}),
    );
    _access = access;
    _refresh = refresh;
    _sessionLoaded = true;
    if (data['user'] case final Json profile) user = profile;
  }

  void Function()? onSessionExpired;

  Future<void> _clearSession({bool expired = false}) async {
    final hadSession = _access != null || _refresh != null || user != null;
    _access = null;
    _refresh = null;
    user = null;
    _sessionLoaded = true;
    _pushActor = null;
    _pushAttempt = null;
    await BookingPushClient.setAccount(null);
    try {
      await _push.disconnect().timeout(const Duration(seconds: 2));
    } catch (_) {
      // Android already cleared the local account and its notifications.
    }
    await _sessionStorage?.delete(key: _sessionKey);
    if (expired && hadSession && !_loggingOut) {
      onSessionExpired?.call();
    }
  }

  Future<void> syncBookingPush() async {
    final actor = user?['id'];
    if (!BookingPushClient.supported ||
        !authenticated ||
        actor is! String ||
        _pushActor == actor ||
        _registeringPush) {
      return;
    }
    final now = DateTime.now();
    if (_pushAttempt != null && now.difference(_pushAttempt!).inSeconds < 20) {
      return;
    }
    _pushAttempt = now;
    _registeringPush = true;
    try {
      await BookingPushClient.setAccount(actor);
      await _push
          .register((fid) async {
            if (!authenticated || user?['id'] != actor) return;
            await call(
              '/connections/push-devices/register',
              method: 'POST',
              body: {'fid': fid},
              retry: false,
            );
            if (authenticated && user?['id'] == actor) _pushActor = actor;
          })
          .timeout(const Duration(seconds: 10));
    } catch (_) {
      // Loading the workspace and acting on requests still use the LOCA API.
    } finally {
      _registeringPush = false;
    }
  }

  Future<void> _refreshAfter(String? access) async {
    if (access != _access) return;
    await (_refreshing ??= _renew().whenComplete(() {
      _refreshing = null;
    }));
  }

  static String commandKey() =>
      'mobile_${DateTime.now().microsecondsSinceEpoch}_${Random.secure().nextInt(1 << 30)}';

  Future<http.Response> _send(http.BaseRequest request) async =>
      http.Response.fromStream(await client.send(request));

  dynamic _readResponse(http.Response response, String path) {
    dynamic data;
    try {
      if (response.bodyBytes.isNotEmpty) {
        data = jsonDecode(utf8.decode(response.bodyBytes));
      }
    } on FormatException {
      if (response.statusCode < 400) {
        throw const MobileError(
          'Chưa nhận được dữ liệu cần thiết. Vui lòng thử lại.',
        );
      }
    }
    if (response.statusCode >= 400) {
      throw MobileHttpError(
        response.statusCode,
        path: path.split('?').first,
        code: data is Map ? data['code'] : null,
        serverMessage: data is Map && data['message'] is String
            ? data['message'] as String
            : null,
      );
    }
    return data;
  }

  Future<dynamic> call(
    String path, {
    String method = 'GET',
    Json? body,
    String? key,
    bool retry = true,
  }) async {
    final access = _access;
    final response = await _send(
      http.Request(method, Uri.parse('$baseUrl$path'))
        ..headers.addAll({
          'Content-Type': 'application/json',
          if (access != null) 'Authorization': 'Bearer $access',
          'Idempotency-Key': ?key,
        })
        ..body = body == null ? '' : jsonEncode(body),
    ).timeout(const Duration(seconds: 15));
    if (response.statusCode == 401 &&
        retry &&
        !_loggingOut &&
        _refresh != null) {
      await _refreshAfter(access);
      return call(path, method: method, body: body, key: key, retry: false);
    }
    return _readResponse(response, path);
  }

  Future<String> uploadServiceImage(
    String name,
    List<int> bytes, {
    bool retry = true,
  }) async {
    if (bytes.length > 5 * 1024 * 1024) {
      throw const MobileError('Ảnh tối đa 5 MB.');
    }
    final access = _access;
    final request = http.MultipartRequest(
      'POST',
      Uri.parse('$baseUrl/upload/image'),
    );
    if (access != null) request.headers['Authorization'] = 'Bearer $access';
    request.files.add(
      http.MultipartFile.fromBytes('file', bytes, filename: name),
    );
    final response = await _send(request).timeout(const Duration(seconds: 60));
    if (response.statusCode == 401 &&
        retry &&
        !_loggingOut &&
        _refresh != null) {
      await _refreshAfter(access);
      return uploadServiceImage(name, bytes, retry: false);
    }
    final result = _readResponse(response, '/upload/image');
    if (result case {'url': final String url}) {
      return Uri.parse(baseUrl).resolve(url).toString();
    }
    throw const MobileError('Chưa tải được ảnh điểm đón.');
  }

  Future<String> uploadFeedback(
    String name,
    List<int> bytes,
    String purpose, {
    bool retry = true,
  }) async {
    final access = _access;
    final request = http.MultipartRequest(
      'POST',
      Uri.parse('$baseUrl/feedback/media?purpose=$purpose'),
    );
    if (access != null) request.headers['Authorization'] = 'Bearer $access';
    request.files.add(
      http.MultipartFile.fromBytes('file', bytes, filename: name),
    );
    final response = await _send(request).timeout(const Duration(seconds: 60));
    if (response.statusCode == 401 &&
        retry &&
        !_loggingOut &&
        _refresh != null) {
      await _refreshAfter(access);
      return uploadFeedback(name, bytes, purpose, retry: false);
    }
    final data = _readResponse(response, '/feedback/media');
    if (data case {'reference': final String reference}
        when reference.isNotEmpty) {
      return reference;
    }
    throw const MobileError('Chưa tải được tệp. Vui lòng thử lại.');
  }

  Future<void> _renew() async {
    try {
      final data = await call(
        '/auth/refresh',
        method: 'POST',
        body: {'refreshToken': _refresh},
        retry: false,
      );
      await _saveSession(data as Json);
    } on MobileHttpError catch (error) {
      if (error.status == 401) await _clearSession(expired: true);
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
    await _saveSession(data as Json);
    try {
      user = Map<String, dynamic>.from(await call('/auth/me'));
    } catch (_) {
      /* Login response remains valid if profile temporarily unavailable. */
    }
  }

  Future<void> logout() async {
    _loggingOut = true;
    try {
      await _refreshing?.onError((_, _) {});
      final refresh = _refresh;
      final fid = _push.installationId;
      try {
        if (fid != null) {
          await BookingPushClient.setAccount(null);
          try {
            await call(
              '/connections/push-devices/revoke',
              method: 'POST',
              body: {'fid': fid},
              retry: false,
            ).timeout(const Duration(seconds: 2));
          } catch (_) {
            // Local notification delivery is already stopped.
          }
        }
        await _clearSession();
      } finally {
        if (refresh != null) {
          await call(
            '/auth/logout',
            method: 'POST',
            body: {'refreshToken': refresh},
            retry: false,
          );
        }
      }
    } finally {
      _loggingOut = false;
    }
  }

  Future<void> maintainOnlinePresence() async {
    if (!authenticated ||
        _heartbeatBusy ||
        (user?['services'] as List? ?? []).isEmpty) {
      return;
    }
    _heartbeatBusy = true;
    try {
      await call('/services/presence/heartbeat', method: 'POST', body: {});
    } catch (_) {
      // Lost connectivity does not renew the server lease or cancel a request.
    } finally {
      _heartbeatBusy = false;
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
  void dispose() {
    unawaited(_push.dispose());
    client.close();
  }
}

import 'dart:async';
import 'dart:io';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

class BookingPushClient {
  static bool get supported => !kIsWeb && Platform.isAndroid;
  static const _native = MethodChannel('loca/booking-alerts');

  static Future<void> setAccount(String? actor) async {
    if (!supported) return;
    try {
      await _native.invokeMethod<void>('setAccount', {'actor': actor});
    } on PlatformException {
      // Booking can still be used without push.
    } on MissingPluginException {
      // The native bridge is only available on Android builds.
    }
  }

  static Future<Map<String, String>?> takeRequest() async {
    if (!supported) return null;
    return _native.invokeMapMethod<String, String>('takeRequest');
  }

  static Future<void> dismissAnswered(
    String actor,
    String alertId,
    int expiresAt,
  ) async {
    if (!supported) return;
    try {
      await _native.invokeMethod<void>('dismissAnswered', {
        'actor': actor,
        'id': alertId,
        'expiresAt': expiresAt,
      });
    } on PlatformException {
      // The backend also sends the updated alert state.
    } on MissingPluginException {
      // Android only.
    }
  }

  static Future<List<Map<String, String>>> activeNotices() async {
    if (!supported) return [];
    final notices = await _native.invokeListMethod<Map<dynamic, dynamic>>(
      'activeNotices',
    );
    return notices
            ?.map((notice) => Map<String, String>.from(notice))
            .toList() ??
        [];
  }

  static Future<void> markViewed(
    String actor,
    String destination,
    String id,
  ) async {
    if (!supported) return;
    try {
      await _native.invokeMethod<void>('markViewed', {
        'actor': actor,
        'destination': destination,
        'id': id,
      });
    } on PlatformException {
      // The operating system keeps the notification available.
    } on MissingPluginException {
      // Android only.
    }
  }

  static void listen(VoidCallback? opened, VoidCallback? noticesChanged) {
    if (!supported) return;
    _native.setMethodCallHandler(
      opened == null && noticesChanged == null
          ? null
          : (call) async {
              if (call.method == 'opened') opened?.call();
              if (call.method == 'noticesChanged') noticesChanged?.call();
            },
    );
  }

  StreamSubscription<String>? _registration;
  FirebaseMessaging? _messaging;
  bool _askedPermission = false;
  String? installationId;

  Future<void> register(Future<void> Function(String) save) async {
    await Firebase.initializeApp();
    final messaging = FirebaseMessaging.instance;
    _messaging = messaging;
    _registration ??= messaging.onRegistered.listen((id) {
      installationId = id;
      unawaited(save(id).catchError((Object _) {}));
    }, onError: (Object _) {});
    if (!_askedPermission) {
      _askedPermission = true;
      await messaging.requestPermission();
    }
    await messaging.register();
  }

  Future<void> disconnect() async {
    final messaging = _messaging;
    await dispose();
    _messaging = null;
    installationId = null;
    if (messaging != null) await messaging.unregister();
  }

  Future<void> dispose() async {
    final subscription = _registration;
    _registration = null;
    await subscription?.cancel();
  }
}

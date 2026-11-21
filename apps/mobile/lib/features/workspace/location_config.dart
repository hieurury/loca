import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:latlong2/latlong.dart';

/// Opt-in localhost Web fixtures. Native devices and release use GPS.
class WorkspaceLocationConfig {
  static bool get testMode =>
      kIsWeb &&
      kDebugMode &&
      const bool.fromEnvironment('LOCA_TEST_LOCATION') &&
      ['localhost', '127.0.0.1', '::1'].contains(Uri.base.host);
  static const _positions = String.fromEnvironment(
    'LOCA_TEST_POSITIONS',
    defaultValue: '{}',
  );
  static LatLng? forActor(String? id) {
    if (!testMode) return null;
    try {
      final value = (jsonDecode(_positions) as Map)[id ?? 'guest'];
      if (value is! List || value.length != 2) return null;
      final lat = (value[0] as num).toDouble(),
          lng = (value[1] as num).toDouble();
      if (!lat.isFinite || !lng.isFinite || lat.abs() > 90 || lng.abs() > 180) {
        return null;
      }
      return LatLng(lat, lng);
    } catch (_) {
      return null;
    }
  }
}

bool withinRadar(LatLng center, LatLng point, double radiusKm) =>
    const Distance().as(LengthUnit.Meter, center, point) <= radiusKm * 1000;

String radarBbox(LatLng center, double radiusKm) {
  const distance = Distance();
  final north = distance.offset(center, radiusKm * 1000, 0);
  final south = distance.offset(center, radiusKm * 1000, 180);
  final east = distance.offset(center, radiusKm * 1000, 90);
  final west = distance.offset(center, radiusKm * 1000, 270);
  return '${west.longitude},${south.latitude},${east.longitude},${north.latitude}';
}

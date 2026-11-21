import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:latlong2/latlong.dart';

class CompassHeading {
  const CompassHeading(this.degrees, this.accuracy, this.capturedAt);
  final double degrees, accuracy;
  final DateTime capturedAt;

  static Stream<CompassHeading> watch(LatLng position) {
    if (kIsWeb || defaultTargetPlatform != TargetPlatform.android) {
      return const Stream.empty();
    }
    return const EventChannel('loca/compass')
        .receiveBroadcastStream({
          'lat': position.latitude,
          'lng': position.longitude,
        })
        .map((event) {
          final data = event as Map;
          return CompassHeading(
            (data['heading'] as num).toDouble(),
            (data['accuracy'] as num).toDouble(),
            DateTime.fromMillisecondsSinceEpoch(
              (data['capturedAt'] as num).toInt(),
            ),
          );
        });
  }
}

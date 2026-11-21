import 'dart:math' as math;

import 'package:latlong2/latlong.dart';

double normalizeDegrees(double value) => (value % 360 + 360) % 360;
double headingDelta(double target, double heading) =>
    (normalizeDegrees(target - heading) + 180) % 360 - 180;

/// Bearing to the actual target, never to the road-snapped route endpoint.
double targetBearing(LatLng origin, LatLng target) {
  final a = origin.latitude * math.pi / 180;
  final b = target.latitude * math.pi / 180;
  final longitude = (target.longitude - origin.longitude) * math.pi / 180;
  return normalizeDegrees(
    math.atan2(
          math.sin(longitude) * math.cos(b),
          math.cos(a) * math.sin(b) -
              math.sin(a) * math.cos(b) * math.cos(longitude),
        ) *
        180 /
        math.pi,
  );
}

enum ApproachStatus {
  far,
  locationUnavailable,
  headingUnavailable,
  nearby,
  ready,
}

class NearApproach {
  const NearApproach(this.status, this.meters, {this.angle});
  final ApproachStatus status;
  final double meters;
  final double? angle;

  static NearApproach resolve({
    required LatLng origin,
    required LatLng target,
    required DateTime now,
    required bool gps,
    double? accuracy,
    DateTime? capturedAt,
    double? heading,
    double? headingAccuracy,
    DateTime? headingAt,
    bool targetFresh = true,
  }) {
    // Distance.as rounds to whole metres. Keep precision at the 100 m boundary.
    final meters = const Distance(roundResult: false)(origin, target);
    if (meters >= 100) return NearApproach(ApproachStatus.far, meters);
    bool fresh(DateTime? at, int seconds) =>
        at != null &&
        now.difference(at) >= const Duration(seconds: -5) &&
        now.difference(at) <= Duration(seconds: seconds);
    if (!gps ||
        !targetFresh ||
        accuracy == null ||
        !accuracy.isFinite ||
        accuracy < 0 ||
        accuracy > 20 ||
        !fresh(capturedAt, 60)) {
      return NearApproach(ApproachStatus.locationUnavailable, meters);
    }
    if (meters <= math.max(5, accuracy)) {
      return NearApproach(ApproachStatus.nearby, meters);
    }
    if (heading == null ||
        !heading.isFinite ||
        headingAccuracy == null ||
        !headingAccuracy.isFinite ||
        headingAccuracy < 0 ||
        headingAccuracy > 20 ||
        !fresh(headingAt, 3)) {
      return NearApproach(ApproachStatus.headingUnavailable, meters);
    }
    return NearApproach(
      ApproachStatus.ready,
      meters,
      angle: headingDelta(targetBearing(origin, target), heading),
    );
  }
}

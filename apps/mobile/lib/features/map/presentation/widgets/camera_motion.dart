import 'dart:math' as math;

import 'package:flutter/widgets.dart';
import 'package:latlong2/latlong.dart';

/// Shared motion tuning. Distances are measured relative to the current map scale.
class CameraMotionPlan {
  final Duration duration;
  final double overviewZoom;
  final bool useOverview;
  const CameraMotionPlan(this.duration, this.overviewZoom, this.useOverview);
}

CameraMotionPlan planCameraMotion({
  required LatLng from,
  required LatLng to,
  required double fromZoom,
  required double toZoom,
  required Size viewport,
  bool reducedMotion = false,
}) {
  if (reducedMotion) return CameraMotionPlan(Duration.zero, toZoom, false);
  final meters = const Distance()(from, to);
  final baseZoom = math.min(fromZoom, toZoom);
  final latitude = ((from.latitude + to.latitude) / 2).clamp(-80.0, 80.0);
  final metersPerPixel =
      40075016.686 *
      math.cos(latitude * math.pi / 180) /
      (512 * math.pow(2, baseZoom));
  final span = math.max(240.0, math.min(viewport.width, viewport.height));
  final screens = meters / (metersPerPixel * span);
  final overview =
      (baseZoom - math.log(math.max(1.0, screens * 1.3)) / math.ln2).clamp(
        0.0,
        18.0,
      );
  final useOverview = meters > 50 && baseZoom - overview > .7;
  final zoomChange = (toZoom - fromZoom).abs();
  final duration = meters < 1
      ? (440 + zoomChange * 110).clamp(440.0, 1000.0)
      : (650 + math.log(1 + screens) * 230 + zoomChange * 90).clamp(
          650.0,
          2400.0,
        );
  return CameraMotionPlan(
    Duration(milliseconds: duration.round()),
    overview,
    useOverview,
  );
}

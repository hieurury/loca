import 'dart:math' as math;

import 'package:flutter/widgets.dart';
import 'package:latlong2/latlong.dart';

const routePinLabelMaxWidth = 160.0;

/// Free map area after reserving the detail sheet and device safe areas.
EdgeInsets routeCameraInsets(
  Size size,
  EdgeInsets safeArea, {
  bool detailPanel = true,
}) {
  if (detailPanel && size.width >= 700) {
    // The desktop/landscape detail panel occupies the rightmost 392px.
    return EdgeInsets.fromLTRB(
      safeArea.left + 24,
      safeArea.top + 24,
      safeArea.right + 16 + 392 + 16,
      safeArea.bottom + 36,
    );
  }
  return EdgeInsets.fromLTRB(
    safeArea.left + 24,
    safeArea.top + 24,
    safeArea.right + 24,
    safeArea.bottom +
        (size.height - safeArea.vertical) * (detailPanel ? .5 : .46) +
        36,
  );
}

class RouteCameraFrame {
  final LatLng center;
  final double zoom;
  const RouteCameraFrame(this.center, this.zoom);
}

double _worldY(double latitude) {
  final lat = latitude.clamp(-85.05112878, 85.05112878) * math.pi / 180;
  return (1 - math.log(math.tan(math.pi / 4 + lat / 2)) / math.pi) / 2;
}

/// MapLibre uses a 512px Mercator world at zoom zero.
RouteCameraFrame fitRouteCamera(
  List<LatLng> points,
  Size size,
  EdgeInsets padding, {
  bool markerFootprints = false,
  bool mobileDestination = false,
  bool directionEndpoints = false,
}) {
  assert(points.isNotEmpty);
  final width = math.max(1.0, size.width - padding.horizontal);
  final height = math.max(1.0, size.height - padding.vertical);
  if (markerFootprints) {
    Rect paintedBounds(double zoom) {
      final world = 512 * math.pow(2, zoom);
      Rect? bounds;
      for (var i = 0; i < points.length; i++) {
        final p = points[i];
        final point = Offset(
          (p.longitude + 180) / 360 * world,
          _worldY(p.latitude) * world,
        );
        final footprint = directionEndpoints
            ? const Rect.fromLTRB(
                -(routePinLabelMaxWidth + 20) / 2,
                -104,
                (routePinLabelMaxWidth + 20) / 2,
                0,
              )
            : i == points.length - 1
            ? Rect.fromLTRB(
                -124,
                mobileDestination ? -156 : -180,
                124,
                mobileDestination ? 56 : 20,
              )
            : i == 0
            ? const Rect.fromLTRB(-24, -24, 24, 24)
            : const Rect.fromLTRB(-6, -6, 6, 6);
        final painted = footprint.shift(point);
        bounds = bounds == null ? painted : bounds.expandToInclude(painted);
      }
      return bounds!;
    }

    double low = 0, high = 16.5;
    for (var i = 0; i < 48; i++) {
      final zoom = (low + high) / 2;
      final bounds = paintedBounds(zoom);
      if (bounds.width <= width && bounds.height <= height) {
        low = zoom;
      } else {
        high = zoom;
      }
    }
    final world = 512 * math.pow(2, low);
    final bounds = paintedBounds(low);
    final x = (bounds.center.dx + (padding.right - padding.left) / 2) / world;
    final y = (bounds.center.dy + (padding.bottom - padding.top) / 2) / world;
    return _frame(x, y, low);
  }
  final xs = points.map((p) => (p.longitude + 180) / 360);
  final ys = points.map((p) => _worldY(p.latitude));
  final minX = xs.reduce(math.min), maxX = xs.reduce(math.max);
  final minY = ys.reduce(math.min), maxY = ys.reduce(math.max);
  final zoom = math
      .min(
        math.log(width / (512 * math.max(1e-10, maxX - minX))) / math.ln2,
        math.log(height / (512 * math.max(1e-10, maxY - minY))) / math.ln2,
      )
      .clamp(0.0, 16.5);
  final world = 512 * math.pow(2, zoom);
  final x = (minX + maxX) / 2 + (padding.right - padding.left) / (2 * world);
  final y = (minY + maxY) / 2 + (padding.bottom - padding.top) / (2 * world);
  return _frame(x, y, zoom);
}

RouteCameraFrame _frame(double x, double y, double zoom) {
  final n = math.pi * (1 - 2 * y);
  return RouteCameraFrame(
    LatLng(
      math.atan((math.exp(n) - math.exp(-n)) / 2) * 180 / math.pi,
      x * 360 - 180,
    ),
    zoom,
  );
}

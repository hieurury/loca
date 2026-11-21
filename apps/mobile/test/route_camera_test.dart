import 'dart:math' as math;

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:loca_mobile/features/map/presentation/widgets/route_camera.dart';

double worldY(double latitude) =>
    (1 - math.log(math.tan(math.pi / 4 + latitude * math.pi / 360)) / math.pi) /
    2;
Offset project(LatLng point, RouteCameraFrame frame, Size size) {
  final world = 512 * math.pow(2, frame.zoom);
  return Offset(
    size.width / 2 + (point.longitude - frame.center.longitude) / 360 * world,
    size.height / 2 +
        (worldY(point.latitude) - worldY(frame.center.latitude)) * world,
  );
}

void main() {
  test('route pin tips and labels fit above the phone detail sheet', () {
    const size = Size(320, 640);
    final padding = routeCameraInsets(size, const EdgeInsets.only(top: 24));
    final points = [const LatLng(10.03, 105.76), const LatLng(10.032, 105.78)];
    final frame = fitRouteCamera(
      points,
      size,
      padding,
      markerFootprints: true,
      directionEndpoints: true,
    );
    for (final point in points) {
      final anchor = project(point, frame, size);
      expect(anchor.dy, lessThanOrEqualTo(size.height - padding.bottom + .001));
      expect(anchor.dy - 104, greaterThanOrEqualTo(padding.top - .001));
      expect(anchor.dx - 90, greaterThanOrEqualTo(padding.left - .001));
      expect(
        anchor.dx + 90,
        lessThanOrEqualTo(size.width - padding.right + .001),
      );
    }
  });

  for (final size in [
    const Size(320, 640),
    const Size(390, 844),
    const Size(844, 390),
    const Size(1440, 900),
  ]) {
    for (final mobile in [false, true]) {
      for (final route in [
        [
          const LatLng(10.03, 105.76),
          const LatLng(10.032, 105.765),
          const LatLng(10.031, 105.77),
        ],
        [const LatLng(10.03, 105.76), const LatLng(10.06, 105.76)],
        [const LatLng(10.03, 105.76), const LatLng(10.03, 105.79)],
        [const LatLng(21.03, 105.85), const LatLng(10.03, 105.77)],
        [const LatLng(10.03, 105.76), const LatLng(10.03, 105.76)],
      ]) {
        test(
          'route, endpoints and full marker labels fit unobscured area $size mobile=$mobile $route',
          () {
            const safe = EdgeInsets.fromLTRB(0, 24, 0, 20);
            final padding = routeCameraInsets(size, safe);
            final frame = fitRouteCamera(
              route,
              size,
              padding,
              markerFootprints: true,
              mobileDestination: mobile,
            );
            final bounds = Rect.fromLTRB(
              padding.left,
              padding.top,
              size.width - padding.right,
              size.height - padding.bottom,
            );
            final pixels = route.map((p) => project(p, frame, size)).toList();
            Rect? paintedBounds;
            for (var i = 0; i < pixels.length; i++) {
              final footprint = i == pixels.length - 1
                  ? Rect.fromLTRB(
                      -124,
                      mobile ? -156 : -180,
                      124,
                      mobile ? 56 : 20,
                    )
                  : i == 0
                  ? const Rect.fromLTRB(-24, -24, 24, 24)
                  : const Rect.fromLTRB(-6, -6, 6, 6);
              final painted = footprint.shift(pixels[i]);
              expect(painted.left, greaterThanOrEqualTo(bounds.left - .001));
              expect(painted.right, lessThanOrEqualTo(bounds.right + .001));
              expect(painted.top, greaterThanOrEqualTo(bounds.top - .001));
              expect(painted.bottom, lessThanOrEqualTo(bounds.bottom + .001));
              paintedBounds = paintedBounds == null
                  ? painted
                  : paintedBounds.expandToInclude(painted);
            }
            expect(paintedBounds!.center.dx, closeTo(bounds.center.dx, .001));
            expect(paintedBounds.center.dy, closeTo(bounds.center.dy, .001));
            expect(frame.zoom.isFinite, isTrue);
            expect(frame.zoom, inInclusiveRange(0, 16.5));
          },
        );
      }
    }
  }
}

import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:maplibre_gl/maplibre_gl.dart' as ml;
import 'package:loca_mobile/features/map/presentation/widgets/camera_motion.dart';
import 'package:loca_mobile/features/map/presentation/widgets/goong_map_view.dart';

class _Platform extends ml.MapLibrePlatform {
  bool created = false;
  final updates = <ml.CameraUpdate>[];
  final durations = <Duration>[];
  final pending = <Completer<bool>>[];
  @override
  Widget buildView(
    Map<String, dynamic> params,
    void Function(int) onCreated,
    Set<Factory<OneSequenceGestureRecognizer>>? gestures,
  ) {
    if (!created) {
      created = true;
      WidgetsBinding.instance.addPostFrameCallback((_) => onCreated(0));
    }
    return const ColoredBox(color: Colors.white);
  }

  @override
  Future<void> initPlatform(int id) async {}
  @override
  Future<bool> easeCamera(
    ml.CameraUpdate update, {
    Duration? duration,
    ml.CameraAnimationInterpolation? interpolation,
  }) {
    updates.add(update);
    durations.add(duration!);
    final result = Completer<bool>();
    pending.add(result);
    return result.future;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  CameraMotionPlan plan(
    double longitude, {
    double fromZoom = 16,
    double toZoom = 16,
    bool reduced = false,
  }) => planCameraMotion(
    from: const LatLng(10, 105),
    to: LatLng(10, longitude),
    fromZoom: fromZoom,
    toZoom: toZoom,
    viewport: const Size(390, 844),
    reducedMotion: reduced,
  );
  test('near targets glide directly; farther targets reveal more area and take longer', () {
    final near = plan(105.0001), medium = plan(105.02), far = plan(106);
    expect(near.useOverview, isFalse);
    expect(medium.useOverview, isTrue);
    expect(far.useOverview, isTrue);
    expect(far.overviewZoom, lessThan(medium.overviewZoom));
    expect(medium.overviewZoom, lessThan(16));
    expect(far.duration, greaterThan(medium.duration));
    expect(medium.duration, greaterThan(near.duration));
    expect(far.duration.inMilliseconds, lessThanOrEqualTo(2400));
  });
  test(
    'same distance at broad map scale does not force unnecessary zooming out',
    () {
      expect(plan(105.02).useOverview, isTrue);
      expect(plan(105.02, fromZoom: 9, toZoom: 9).useOverview, isFalse);
    },
  );
  test('zoom-only motion has a bounded soft duration and reduced motion is instant', () {
    final zoom = plan(105, toZoom: 17);
    expect(zoom.useOverview, isFalse);
    expect(zoom.duration.inMilliseconds, inInclusiveRange(440, 1000));
    final reduced = plan(106, reduced: true);
    expect(reduced.duration, Duration.zero);
    expect(reduced.useOverview, isFalse);
  });
  for (final interrupt in [false, true]) {
    testWidgets(
      'native motion stages preserve target and cancel superseded travel, interrupt=$interrupt',
      (tester) async {
        final old = ml.MapLibrePlatform.createInstance, platform = _Platform();
        ml.MapLibrePlatform.createInstance = () => platform;
        addTearDown(() => ml.MapLibrePlatform.createInstance = old);
        final key = GlobalKey<GoongMapViewState>();
        await tester.pumpWidget(
          MaterialApp(
            home: GoongMapView(
              key: key,
              styleUrl: 'test-style',
              initialCenter: const LatLng(10, 105),
              initialZoom: 16,
              userPosition: const LatLng(10, 105),
              services: const [],
              selectedService: null,
              showRadar: false,
              radiusKm: 3,
              isNavigating: false,
              vehiclePosition: const LatLng(10, 105),
              vehicleBearing: 0,
              routePoints: const [],
              onServiceTap: (_) {},
              onMapTap: () {},
              onGesture: () {},
            ),
          ),
        );
        await tester.pumpAndSettle();
        final motion = key.currentState!.animateTo(const LatLng(10, 106), 16);
        await tester.pump();
        expect(platform.updates, hasLength(1));
        if (interrupt) {
          final replacement = key.currentState!.animateTo(
            const LatLng(10.0001, 105.0001),
            16,
          );
          await tester.pump();
          expect(platform.updates, hasLength(2));
          platform.pending[0].complete(true);
          await tester.pump();
          expect(platform.updates, hasLength(2));
          platform.pending[1].complete(true);
          await replacement;
          await motion;
          final firstZoom = key.currentState!.zoomBy(1);
          final nextZoom = key.currentState!.zoomBy(1);
          await tester.pump();
          expect(platform.updates[2].toJson()[1]['zoom'], 17);
          expect(platform.updates[3].toJson()[1]['zoom'], 18);
          platform.pending[2].complete(true);
          platform.pending[3].complete(true);
          await firstZoom;
          await nextZoom;
        } else {
          final overview = platform.updates.first.toJson()[1]['zoom'] as num;
          expect(overview, lessThan(16));
          platform.pending[0].complete(true);
          await tester.pump();
          expect(platform.updates, hasLength(2));
          platform.pending[1].complete(true);
          await tester.pump();
          expect(platform.updates, hasLength(3));
          expect(platform.updates.last.toJson()[1]['zoom'], 16);
          expect(platform.updates.last.toJson()[1]['target'], [10.0, 106.0]);
          platform.pending[2].complete(true);
          await motion;
        }
        await tester.pumpWidget(const SizedBox());
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
      },
    );
  }
}

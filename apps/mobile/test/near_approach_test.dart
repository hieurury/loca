import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:loca_mobile/features/map/near_approach.dart';
import 'package:loca_mobile/features/map/compass_heading.dart';
import 'package:loca_mobile/features/map/presentation/widgets/near_approach_card.dart';

void main() {
  const origin = LatLng(10.03, 105.77);
  const distance = Distance(roundResult: false);
  final now = DateTime.now();
  NearApproach resolve({
    double meters = 50,
    double bearing = 90,
    double? heading = 0,
    double? accuracy = 5,
    double headingAccuracy = 5,
    bool gps = true,
    bool targetFresh = true,
    Duration age = Duration.zero,
    Duration headingAge = Duration.zero,
  }) => NearApproach.resolve(
    origin: origin,
    target: distance.offset(origin, meters, bearing),
    now: now,
    gps: gps,
    accuracy: accuracy,
    capturedAt: now.subtract(age),
    heading: heading,
    headingAccuracy: headingAccuracy,
    headingAt: now.subtract(headingAge),
    targetFresh: targetFresh,
  );

  test('strict sub-100m boundary uses unrounded distance', () {
    for (final m in [5.1, 25.0, 50.0, 99.9]) {
      expect(resolve(meters: m).status, ApproachStatus.ready, reason: '$m m');
    }
    for (final m in [100.001, 100.1, 120.0]) {
      expect(resolve(meters: m).status, ApproachStatus.far, reason: '$m m');
    }
  });
  test('arrow points directly at four cardinal targets relative to screen', () {
    for (final bearing in [0.0, 90.0, 180.0, 270.0]) {
      for (final heading in [0.0, 90.0, 180.0, 270.0, 359.0]) {
        expect(
          headingDelta(
            resolve(bearing: bearing, heading: heading).angle!,
            headingDelta(bearing, heading),
          ),
          closeTo(0, .01),
        );
      }
    }
    expect(headingDelta(1, 359), 2);
    expect(headingDelta(359, 1), -2);
  });
  test('quality gates remove misleading arrows', () {
    for (final value in [21.0, double.nan, double.infinity, -1.0]) {
      expect(
        resolve(accuracy: value).status,
        ApproachStatus.locationUnavailable,
      );
    }
    expect(resolve(accuracy: null).status, ApproachStatus.locationUnavailable);
    expect(resolve(gps: false).status, ApproachStatus.locationUnavailable);
    expect(
      resolve(targetFresh: false).status,
      ApproachStatus.locationUnavailable,
    );
    expect(
      resolve(age: const Duration(seconds: 61)).status,
      ApproachStatus.locationUnavailable,
    );
    expect(
      resolve(age: const Duration(seconds: -6)).status,
      ApproachStatus.locationUnavailable,
    );
    expect(resolve(heading: null).status, ApproachStatus.headingUnavailable);
    expect(
      resolve(heading: double.nan).status,
      ApproachStatus.headingUnavailable,
    );
    expect(
      resolve(headingAccuracy: 30).status,
      ApproachStatus.headingUnavailable,
    );
    expect(
      resolve(headingAge: const Duration(seconds: 4)).status,
      ApproachStatus.headingUnavailable,
    );
  });
  test('inside GPS error radius suppresses unstable bearing without claiming arrival', () {
    expect(resolve(meters: 0).status, ApproachStatus.nearby);
    expect(resolve(meters: 4).status, ApproachStatus.nearby);
    expect(resolve(meters: 10, accuracy: 15).status, ApproachStatus.nearby);
    expect(resolve(meters: 18, accuracy: 15).status, ApproachStatus.ready);
  });

  for (final width in [320.0, 390.0]) {
    testWidgets(
      'dedicated compass screen has large arrow and map/stop controls at $width',
      (tester) async {
        tester.view.physicalSize = Size(width, 844);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        final stream = StreamController<CompassHeading>();
        addTearDown(stream.close);
        var maps = 0, stops = 0;
        await tester.pumpWidget(
          MaterialApp(
            theme: width == 390 ? ThemeData.dark() : ThemeData.light(),
            home: NearApproachCard(
              fullScreen: true,
              destinationTitle: 'Xích lô anh Tài',
              origin: origin,
              target: distance.offset(origin, 50, 90),
              gps: true,
              accuracy: 5,
              capturedAt: DateTime.now(),
              headingStream: stream.stream,
              onMap: () => maps++,
              onClose: () => stops++,
            ),
          ),
        );
        stream.add(CompassHeading(0, 5, DateTime.now()));
        await tester.pump();
        expect(
          find.byKey(const ValueKey('near-navigation-screen')),
          findsOneWidget,
        );
        expect(
          tester.widget<Icon>(find.byIcon(Icons.navigation_rounded)).size,
          greaterThanOrEqualTo(200),
        );
        expect(find.text('Khoảng cách đường thẳng'), findsOneWidget);
        await tester.tap(find.text('Xem bản đồ tuyến đường'));
        expect(maps, 1);
        await tester.tap(find.byTooltip('Dừng chỉ đường'));
        expect(stops, 1);
        expect(tester.takeException(), isNull);
        await tester.pumpWidget(const SizedBox());
      },
    );
  }
  for (final width in [320.0, 390.0]) {
    testWidgets(
      'card rotates, loses stale heading, follows target and closes at $width',
      (tester) async {
        tester.view.physicalSize = Size(width, 844);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        final stream = StreamController<CompassHeading>();
        addTearDown(stream.close);
        var closed = false;
        var bearing = 90.0;
        Widget screen() => MaterialApp(
          home: Scaffold(
            body: NearApproachCard(
              origin: origin,
              target: distance.offset(origin, 50, bearing),
              gps: true,
              accuracy: 5,
              capturedAt: DateTime.now(),
              headingStream: stream.stream,
              onClose: () => closed = true,
            ),
          ),
        );
        await tester.pumpWidget(screen());
        expect(
          find.byKey(const ValueKey('target-direction-arrow')),
          findsNothing,
        );
        stream.add(CompassHeading(0, 5, DateTime.now()));
        await tester.pump();
        var arrow = tester.widget<AnimatedRotation>(
          find.byType(AnimatedRotation),
        );
        expect(arrow.turns, closeTo(.25, .001));
        bearing = 270;
        await tester.pumpWidget(screen());
        arrow = tester.widget<AnimatedRotation>(find.byType(AnimatedRotation));
        expect(normalizeDegrees(arrow.turns * 360), closeTo(270, .01));
        stream.add(
          CompassHeading(
            0,
            5,
            DateTime.now().subtract(const Duration(seconds: 5)),
          ),
        );
        await tester.pump();
        expect(
          find.byKey(const ValueKey('target-direction-arrow')),
          findsNothing,
        );
        expect(find.textContaining('hiệu chỉnh la bàn'), findsOneWidget);
        expect(tester.takeException(), isNull);
        await tester.tap(find.byTooltip('Đóng chỉ đường'));
        expect(closed, isTrue);
        await tester.pumpWidget(const SizedBox());
      },
    );
  }
}

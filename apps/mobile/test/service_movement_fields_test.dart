import 'dart:ui' as ui;
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:loca_mobile/core/theme/app_theme.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:loca_mobile/features/workspace/service_movement_fields.dart';
import 'package:loca_mobile/features/workspace/workspace_api.dart';

void main() {
  testWidgets(
    'station edits preserve identity, photo and unknown dwell; removal is explicit',
    (tester) async {
      await tester.runAsync(() async {
        await (FontLoader('BeVietnamPro')..addFont(
              rootBundle.load(
                'assets/fonts/be-vietnam-pro/be-vietnam-pro-400.ttf',
              ),
            ))
            .load();
        await (FontLoader(
          'MaterialIcons',
        )..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'))).load();
      });
      final key = GlobalKey<ServiceMovementFieldsState>();
      final imageKey = GlobalKey();
      final api = WorkspaceApi();
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          home: Scaffold(
            body: RepaintBoundary(
              key: imageKey,
              child: Material(
              color: AppTheme.lightTheme.scaffoldBackgroundColor,
              child: SingleChildScrollView(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: ServiceMovementFields(
                    key: key,
                    api: api,
                    initialPoint: const LatLng(10, 105),
                    enabled: true,
                    onChanged: () {},
                    initial: const {
                      'movementPattern': 'line',
                      'vehicleType': 'bus',
                      'serviceRoute': {
                        'vehicle': 'car',
                        'waypoints': [
                          [105, 10],
                        ],
                        'waypointIds': ['point-1'],
                        'stops': [
                          {
                            'id': 'stop-1',
                            'waypointId': 'point-1',
                            'waypointIndex': 0,
                            'label': 'Bến xuất phát',
                            'description': 'Cổng chính',
                            'imageUrls': [],
                            'dwellSeconds': null,
                            'activities': ['pickup'],
                          },
                        ],
                      },
                    },
                  ),
                ),
              ),
            ),
            ),
          ),
        ),
      );
      final name = find.byKey(const ValueKey('stop-1-name'));
      await tester.ensureVisible(name);
      await tester.enterText(name, 'Bến bên sông');
      await tester.pump();
      final route = key.currentState!.details()['serviceRoute'];
      expect(route['stops'][0]['label'], 'Bến bên sông');
      expect(route['stops'][0]['id'], 'stop-1');
      expect(route['stops'][0]['waypointId'], 'point-1');
      expect(route['stops'][0]['dwellSeconds'], isNull);
      expect(key.currentState!.validate(), contains('hai điểm'));
      final boundary =
          imageKey.currentContext!.findRenderObject() as RenderRepaintBoundary;
      await tester.runAsync(() async {
        final image = await boundary.toImage(pixelRatio: 1);
        final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
        await File('/tmp/loca220-mobile-station-390.png')
            .writeAsBytes(bytes!.buffer.asUint8List());
        image.dispose();
      });
      final clear = find.text('Bỏ cấu hình di chuyển');
      await tester.ensureVisible(clear);
      await tester.tap(clear);
      await tester.pump();
      expect(key.currentState!.hasMovement, isFalse);
      await tester.pumpWidget(const SizedBox());
      api.dispose();
    },
  );
}

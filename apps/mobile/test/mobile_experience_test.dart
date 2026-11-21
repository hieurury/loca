import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:loca_mobile/core/widgets/service_icon.dart';
import 'package:latlong2/latlong.dart';
import 'package:loca_mobile/features/map/presentation/widgets/map_search_bar.dart';
import 'package:loca_mobile/features/map/presentation/widgets/floating_map_controls.dart';
import 'package:loca_mobile/core/constants/app_env.dart';
import 'package:loca_mobile/core/constants/service_catalog.dart';
import 'package:loca_mobile/core/theme/app_theme.dart';
import 'package:loca_mobile/core/services/mobile_api_service.dart';
import 'package:loca_mobile/features/map/presentation/screens/map_screen.dart';
import 'package:loca_mobile/features/map/presentation/widgets/discovery_panel.dart';
import 'package:loca_mobile/features/map/presentation/widgets/quick_place_sheet.dart';
import 'package:loca_mobile/features/map/presentation/widgets/navigation_bottom_hud.dart';

const service = NearbyService(
  id: 'test',
  name: 'Cà phê bên góc phố',
  address: 'Ninh Kiều, Cần Thơ',
  latitude: 10.033,
  longitude: 105.77,
  categoryName: 'Ẩm thực',
  categorySlug: 'an-uong',
  distanceMeters: 320,
  operatingStatus: 'BUSY',
);
final route = DirectionsRoute(
  points: const [
    LatLng(10.030595, 105.768795),
    LatLng(10.032, 105.768795),
    LatLng(10.033, 105.77),
  ],
  distanceMeters: 320,
  durationSeconds: 90,
  distanceText: '320 m',
  durationText: '2 phút',
  steps: const [
    RouteInstruction(
      location: LatLng(10.030595, 105.768795),
      instruction: 'Đi thẳng',
    ),
    RouteInstruction(
      location: LatLng(10.032, 105.768795),
      instruction: 'Rẽ phải',
      maneuver: 'turn-right',
    ),
  ],
);
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(
          const MethodChannel('plugins.flutter.io/path_provider'),
          (_) async => Directory.systemTemp.path,
        );
  });
  test('LOCA marker categories follow service catalog slugs', () {
    NearbyService withSlug(String slug) => NearbyService(
      id: slug,
      name: slug,
      address: '',
      latitude: 10,
      longitude: 105,
      categoryName: '',
      categorySlug: slug,
    );

    expect(
      ServiceIconKind.fromService(withSlug('di-chuyen')),
      ServiceIconKind.transport,
    );
    expect(
      ServiceIconKind.fromService(withSlug('an-uong')),
      ServiceIconKind.food,
    );
    expect(
      ServiceIconKind.fromService(withSlug('thuc-pham')),
      ServiceIconKind.grocery,
    );
    expect(
      ServiceIconKind.fromService(withSlug('sua-chua-ky-thuat')),
      ServiceIconKind.repair,
    );
    expect(
      ServiceIconKind.fromService(withSlug('luu-tru')),
      ServiceIconKind.hotel,
    );
    expect(
      ServiceIconKind.fromService(withSlug('lam-dep-suc-khoe')),
      ServiceIconKind.wellness,
    );
    expect(
      ServiceIconKind.fromService(withSlug('dich-vu-khac')),
      ServiceIconKind.other,
    );
  });
  for (final size in [
    const Size(320, 640),
    const Size(390, 844),
    const Size(844, 390),
  ]) {
    testWidgets('Discovery, details and route fit $size', (tester) async {
      tester.view.physicalSize = size;
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          home: MapScreen(
            onToggleTheme: () {},
            isDark: false,
            loadServices: () async => [service],
            loadDirections: (_, destination) async => route,
            mapBuilder: (_) => const ColoredBox(color: Colors.white),
          ),
        ),
      );
      await tester.pump(const Duration(milliseconds: 400));
      expect(find.byType(DiscoveryPanel), findsOneWidget);
      await tester.tap(
        find.descendant(
          of: find.byType(DiscoveryPanel),
          matching: find.text(service.name),
        ),
      );
      await tester.pump(const Duration(milliseconds: 400));
      await tester.pump(const Duration(milliseconds: 500));
      expect(find.byType(QuickPlaceSheet), findsOneWidget);
      expect(find.text('Đang bận'), findsOneWidget);
      expect(tester.takeException(), isNull);
      await tester.ensureVisible(find.text('Xem đường đi'));
      await tester.tap(find.text('Xem đường đi'));
      await tester.pump(const Duration(milliseconds: 400));
      expect(find.byType(NavigationBottomHud), findsOneWidget);
      expect(find.textContaining('Xem trước tuyến đường'), findsOneWidget);
      await tester.ensureVisible(find.text('Thử hành trình'));
      await tester.tap(find.text('Thử hành trình'));
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 100)),
      );
      await tester.pump(const Duration(seconds: 1));
      final hud = tester.widget<NavigationBottomHud>(
        find.byType(NavigationBottomHud),
      );
      expect(hud.isSimulating, isTrue);
      expect(hud.remainingMeters, greaterThan(0));
      expect(hud.progress, greaterThan(0));
      expect(tester.takeException(), isNull);
      await tester.binding.handlePopRoute();
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 400));
      expect(find.byType(QuickPlaceSheet), findsOneWidget);
      expect(find.byType(NavigationBottomHud), findsNothing);
      await tester.pumpWidget(const SizedBox());
    });
  }
  testWidgets('Dark details with large text remain scrollable', (tester) async {
    tester.view.physicalSize = const Size(320, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.darkTheme,
        home: MediaQuery(
          data: const MediaQueryData(
            size: Size(320, 640),
            textScaler: TextScaler.linear(1.6),
          ),
          child: Scaffold(
            body: SingleChildScrollView(
              child: QuickPlaceSheet(service: service, onDirectionsTap: () {}),
            ),
          ),
        ),
      ),
    );
    await tester.pump(const Duration(milliseconds: 400));
    expect(tester.takeException(), isNull);
  });
  testWidgets('Category sheet keeps multiple choices and All resets them', (
    tester,
  ) async {
    Set<String> selected = {};
    final controller = TextEditingController();
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: StatefulBuilder(
            builder: (context, update) => MapSearchBar(
              controller: controller,
              categories: ServiceCatalog.fromApi([
                {'slug': 'an-uong', 'name': 'Ăn uống'},
                {'slug': 'sua-chua-cuu-ho', 'name': 'Sửa chữa & Cứu hộ'},
              ]),
              selectedCategories: selected,
              onCategoriesChanged: (value) => update(() => selected = value),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.byTooltip('Lọc danh mục'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Ăn uống'));
    await tester.pumpAndSettle();
    expect(selected, {'an-uong'});
    await tester.ensureVisible(find.text('Sửa chữa & Cứu hộ'));
    await tester.tap(find.text('Sửa chữa & Cứu hộ'));
    await tester.pumpAndSettle();
    expect(selected.length, 2);
    expect(find.text('2'), findsOneWidget);
    await tester.ensureVisible(find.widgetWithText(FilterChip, 'Tất cả'));
    await tester.tap(find.widgetWithText(FilterChip, 'Tất cả'));
    await tester.pumpAndSettle();
    expect(selected, isEmpty);
    await tester.pumpWidget(const SizedBox());
    controller.dispose();
  });
  testWidgets('Map toggles are direct and radar shows its current radius', (
    tester,
  ) async {
    bool dark = false, radar = false, satellite = false;
    double radius = 3;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: StatefulBuilder(
            builder: (context, update) => FloatingMapControls(
              onMyLocationTap: () {},
              onZoomInTap: () {},
              onZoomOutTap: () {},
              onToggleThemeTap: () => update(() => dark = !dark),
              isDark: dark,
              radiusKm: radius,
              showRadar: radar,
              satellite: satellite,
              onRadiusChanged: (value) => update(() => radius = value),
              onRadarChanged: (value) => update(() => radar = value),
              onSatelliteChanged: (value) => update(() => satellite = value),
            ),
          ),
        ),
      ),
    );
    expect(find.text('3 km'), findsOneWidget);
    await tester.tap(find.byTooltip('Bản đồ tối'));
    await tester.pump();
    expect(dark, isTrue);
    await tester.tap(find.byTooltip('Chuyển sang bản đồ vệ tinh'));
    await tester.pump();
    expect(satellite, isTrue);
    await tester.tap(find.byTooltip('Hiện vùng radar'));
    await tester.pump();
    expect(radar, isTrue);
    expect(find.byTooltip('Bán kính radar hiện tại: 3 km'), findsOneWidget);
    expect(
      AppEnv.goongStyleUrl(dark: false, satellite: false),
      contains('goong_map_web.json'),
    );
    expect(
      AppEnv.goongStyleUrl(dark: true, satellite: false),
      contains('goong_map_dark.json'),
    );
    expect(
      AppEnv.goongStyleUrl(dark: false, satellite: true),
      contains('goong_satellite.json'),
    );
    expect(
      AppEnv.goongStyleUrl(dark: false, satellite: false),
      isNot(contains('openstreetmap')),
    );
    await tester.pumpWidget(const SizedBox());
  });
}

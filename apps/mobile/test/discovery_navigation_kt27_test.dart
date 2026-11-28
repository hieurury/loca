import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:loca_mobile/core/services/mobile_api_service.dart';
import 'package:loca_mobile/core/theme/app_theme.dart';
import 'package:loca_mobile/features/workspace/mobile_workspace.dart'
    show CollapsedRouteBanner, extractReverseAddress;
import 'package:loca_mobile/features/workspace/radar_results.dart';
import 'package:loca_mobile/features/workspace/service_detail_panel.dart';
import 'package:loca_mobile/features/workspace/tourism_panel.dart';

void main() {
  final sampleRoute = DirectionsRoute(
    points: const [
      LatLng(10.0306, 105.7688),
      LatLng(10.0365, 105.7805),
    ],
    distanceMeters: 1450,
    durationSeconds: 300,
    distanceText: '1,45 km',
    durationText: '5 phút',
  );

  group('extractReverseAddress & tourism formatters (KT27)', () {
    test('prefers backend address field and falls back to formatted_address', () {
      expect(
        extractReverseAddress({
          'address': '12 Nguyễn Trãi, Ninh Kiều',
          'results': [
            {'formatted_address': 'Fallback Address'},
          ],
        }),
        '12 Nguyễn Trãi, Ninh Kiều',
      );
      expect(
        extractReverseAddress({
          'results': [
            {'formatted_address': 'Fallback Address'},
          ],
        }),
        'Fallback Address',
      );
      expect(extractReverseAddress({}), isNull);
      expect(extractReverseAddress(null), isNull);
    });

    test('formats weekdays and opening hours cleanly without raw array text', () {
      expect(formatTourismWeekdays([1, 2, 3, 4, 5, 6, 7]), 'Hằng ngày');
      expect(formatTourismWeekdays([1, 2, 3, 4, 5]), 'Thứ 2 – Thứ 6');
      expect(formatTourismWeekdays([6, 7]), 'Thứ 7, Chủ nhật');
      expect(formatTourismWeekdays([1, 3]), 'Thứ 2, Thứ 4');

      expect(
        formatTourismHours({'opens_at': '07:00', 'closes_at': '17:00'}),
        '07:00 – 17:00',
      );
      expect(
        formatTourismHours({'opens_at': '18:00', 'closes_at': '01:00'}),
        '18:00 – 01:00 (qua ngày)',
      );
      expect(formatTourismHours({'is_closed': true}), 'Đóng cửa');
      expect(formatTourismHours({}), 'Chưa có giờ cụ thể');
    });
  });

  testWidgets('RadarResults renders interactive tourism category filter chips', (
    tester,
  ) async {
    String? chosen;
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.lightTheme,
        home: Scaffold(
          body: RadarResults(
            places: const [],
            services: const [],
            center: const LatLng(10.0306, 105.7688),
            radiusKm: 3.0,
            loading: false,
            tourismCategories: const ['Di tích', 'Ẩm thực'],
            selectedTourismCategory: null,
            onTourismCategoryChanged: (v) => chosen = v,
            onRetry: () {},
            onPlace: (_) {},
            onService: (_) {},
          ),
        ),
      ),
    );

    expect(find.text('Tất cả du lịch'), findsOneWidget);
    expect(find.text('Di tích'), findsOneWidget);
    expect(find.text('Ẩm thực'), findsOneWidget);

    await tester.tap(find.text('Di tích'));
    await tester.pump();
    expect(chosen, 'Di tích');
  });

  testWidgets(
    'ServiceDetailPanel keeps stops collapsible without coordinates and exposes active route controls',
    (tester) async {
      String? switchedVehicle;
      var stopped = 0;
      var openedExternal = 0;

      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          home: Scaffold(
            body: SingleChildScrollView(
              child: ServiceDetailPanel(
                service: const NearbyService(
                  id: 'bus-14',
                  name: 'Xe buýt 14',
                  address: '',
                  latitude: 10.031,
                  longitude: 105.787,
                  categoryName: 'Di chuyển',
                  categorySlug: 'van-chuyen',
                  isMobile: true,
                  connectionDetails: {
                    'group': 'transport',
                    'vehicleType': 'bus',
                    'serviceRoute': {
                      'waypoints': [
                        [105.787, 10.031],
                        [105.792, 10.041],
                      ],
                      'stops': [
                        {
                          'label': 'Trạm Bến Ninh Kiều',
                          'address': 'Số 2 Hai Bà Trưng',
                          'dwellSeconds': 60,
                        },
                      ],
                    },
                  },
                ),
                address: 'Đường Hai Bà Trưng, Ninh Kiều',
                route: sampleRoute,
                vehicle: 'bike',
                loadingRoute: false,
                owner: false,
                bookingEnabled: false,
                available: true,
                onClose: () {},
                onRoute: () {},
                onSwitchVehicle: (v) => switchedVehicle = v,
                onStopRoute: () => stopped++,
                onExternalMap: () => openedExternal++,
                onBook: () {},
                onManage: () {},
              ),
            ),
          ),
        ),
      );

      expect(find.text('Xe máy'), findsOneWidget);
      expect(find.text('Ô tô'), findsOneWidget);
      expect(find.text('Bản đồ ngoài'), findsOneWidget);
      expect(find.text('Dừng'), findsOneWidget);

      await tester.tap(find.text('Ô tô'));
      await tester.pump();
      expect(switchedVehicle, 'car');

      await tester.tap(find.text('Bản đồ ngoài'));
      await tester.pump();
      expect(openedExternal, 1);

      await tester.tap(find.text('Dừng'));
      await tester.pump();
      expect(stopped, 1);

      // Stops list starts collapsed and never exposes raw coordinates after expanding.
      expect(find.text('Trạm Bến Ninh Kiều'), findsNothing);
      await tester.tap(find.text('Xem danh sách'));
      await tester.pump();
      expect(find.text('Trạm Bến Ninh Kiều'), findsOneWidget);
      expect(find.text('Số 2 Hai Bà Trưng'), findsOneWidget);
      expect(find.textContaining('10.031'), findsNothing);
      expect(find.textContaining('105.787'), findsNothing);
    },
  );

  testWidgets(
    'TourismDetail formats hours & price fallback and CollapsedRouteBanner exposes route actions',
    (tester) async {
      final place = TourismPlace(
        const {
          'name': 'Chùa Nam Nhã',
          'address': '612 Cách Mạng Tháng Tám, Bình Thủy',
          'opening_hours': [
            {
              'weekdays': [1, 2, 3, 4, 5, 6, 7],
              'opens_at': '07:00',
              'closes_at': '17:00',
            },
          ],
        },
        const NearbyService(
          id: 'tourism:nam-nha',
          name: 'Chùa Nam Nhã',
          address: '612 Cách Mạng Tháng Tám, Bình Thủy',
          latitude: 10.068,
          longitude: 105.758,
          categorySlug: 'tourism',
          categoryName: 'Di tích',
        ),
      );

      String? switchedDetail;
      String? switchedBanner;
      var stoppedBanner = 0;
      var externalBanner = 0;

      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          home: Scaffold(
            body: Column(
              children: [
                Expanded(
                  child: SingleChildScrollView(
                    child: TourismDetail(
                      place: place,
                      route: sampleRoute,
                      vehicle: 'bike',
                      onClose: () {},
                      onRoute: () {},
                      onSwitchVehicle: (v) => switchedDetail = v,
                      onStopRoute: () {},
                      onExternalMap: () {},
                    ),
                  ),
                ),
                CollapsedRouteBanner(
                  destinationLabel: 'Chùa Nam Nhã',
                  route: sampleRoute,
                  vehicle: 'car',
                  onSwitchVehicle: (v) => switchedBanner = v,
                  onExternalMap: () => externalBanner++,
                  onStop: () => stoppedBanner++,
                ),
              ],
            ),
          ),
        ),
      );

      expect(find.text('Hằng ngày'), findsOneWidget);
      expect(find.text('07:00 – 17:00'), findsOneWidget);
      expect(find.text('Chưa có thông tin giá vé'), findsOneWidget);
      expect(find.textContaining('Ngày ['), findsNothing);

      // First Ô tô / Xe máy is in TourismDetail, second in CollapsedRouteBanner.
      await tester.tap(find.text('Ô tô').first);
      await tester.pump();
      expect(switchedDetail, 'car');

      await tester.tap(find.text('Xe máy').last);
      await tester.pump();
      expect(switchedBanner, 'bike');

      await tester.tap(find.text('Bản đồ ngoài').last);
      await tester.pump();
      expect(externalBanner, 1);

      await tester.tap(find.text('Dừng').last);
      await tester.pump();
      expect(stoppedBanner, 1);
    },
  );
}

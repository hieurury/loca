import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:loca_mobile/core/services/mobile_api_service.dart';
import 'package:loca_mobile/core/theme/app_theme.dart';
import 'package:loca_mobile/features/workspace/service_detail_panel.dart';

void main() {
  for (final dark in [false, true]) {
    testWidgets(
      'Service details fit narrow large text and preserve capability, dark=$dark',
      (tester) async {
        tester.view.physicalSize = const Size(320, 640);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        var routes = 0, bookings = 0;
        Future<void> show(bool enabled, bool available) async {
          await tester.pumpWidget(
            MaterialApp(
              theme: dark ? AppTheme.darkTheme : AppTheme.lightTheme,
              home: MediaQuery(
                data: const MediaQueryData(textScaler: TextScaler.linear(1.6)),
                child: Scaffold(
                  body: SingleChildScrollView(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: ServiceDetailPanel(
                        service: const NearbyService(
                          id: 's',
                          name: 'Dịch vụ di chuyển Cần Thơ',
                          address: '',
                          latitude: 10,
                          longitude: 105,
                          categoryName: 'Di chuyển',
                          distanceMeters: 250,
                        ),
                        address: '',
                        loadingRoute: false,
                        owner: false,
                        bookingEnabled: enabled,
                        available: available,
                        onClose: () {},
                        onRoute: () => routes++,
                        onBook: () => bookings++,
                        onManage: () {},
                      ),
                    ),
                  ),
                ),
              ),
            ),
          );
          await tester.pump();
        }

        await show(false, false);
        expect(tester.takeException(), isNull);
        expect(find.text('Chưa có địa chỉ'), findsOneWidget);
        expect(find.text('Chưa tính tuyến'), findsOneWidget);
        expect(find.byType(FilledButton), findsNothing);
        await tester.ensureVisible(find.text('Xem đường đi'));
        await tester.tap(find.text('Xem đường đi'));
        expect(routes, 1);
        await show(true, false);
        await tester.ensureVisible(find.text('Hiện chưa nhận khách'));
        await tester.tap(find.text('Hiện chưa nhận khách'));
        expect(bookings, 0);
        await show(true, true);
        await tester.ensureVisible(find.text('Đặt phương tiện'));
        await tester.tap(find.text('Đặt phương tiện'));
        expect(bookings, 1);
        expect(tester.takeException(), isNull);
      },
    );
  }
}

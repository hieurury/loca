import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:loca_mobile/core/services/mobile_api_service.dart';
import 'package:loca_mobile/core/theme/app_theme.dart';
import 'package:loca_mobile/features/workspace/service_detail_panel.dart';

void main() {
  for (final mobile in [false, true]) {
    testWidgets('owner actions preserve fixed directions, mobile=$mobile', (
      tester,
    ) async {
      var routes = 0, manage = 0;
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          home: Scaffold(
            body: SingleChildScrollView(
              child: ServiceDetailPanel(
                service: NearbyService(
                  id: 'owned',
                  name: 'Dịch vụ của tôi',
                  address: 'Địa chỉ đăng ký',
                  latitude: 10,
                  longitude: 105,
                  categoryName: 'Dịch vụ',
                  isMobile: mobile,
                ),
                address: 'Địa chỉ đăng ký',
                loadingRoute: false,
                owner: true,
                bookingEnabled: false,
                available: true,
                onClose: () {},
                onRoute: () => routes++,
                onBook: () {},
                onManage: () => manage++,
              ),
            ),
          ),
        ),
      );
      expect(find.text('Quản lý dịch vụ'), findsOneWidget);
      await tester.tap(find.text('Quản lý dịch vụ'));
      expect(manage, 1);
      expect(find.text('Đường đi'), mobile ? findsNothing : findsOneWidget);
      if (!mobile) {
        await tester.tap(find.text('Đường đi'));
        expect(routes, 1);
      }
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('Food details keep the menu separate from service information', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: ServiceDetailPanel(
              service: const NearbyService(
                id: 'food',
                name: 'Tiệm trái cây',
                address: '',
                latitude: 10,
                longitude: 105,
                categoryName: 'Ăn uống',
                categorySlug: 'an-uong',
                description: 'Trái cây cắt sẵn',
                connectionDetails: {
                  'group': 'food',
                  'diningOptions': ['takeaway'],
                },
              ),
              menu: const Text('Ổi cắt sẵn'),
              address: '',
              loadingRoute: false,
              owner: false,
              bookingEnabled: false,
              available: true,
              onClose: () {},
              onRoute: () {},
              onBook: () {},
              onManage: () {},
            ),
          ),
        ),
      ),
    );
    expect(find.text('Mang đi'), findsOneWidget);
    expect(find.text('Ổi cắt sẵn'), findsNothing);
    await tester.tap(find.text('Thực đơn'));
    await tester.pumpAndSettle();
    expect(find.text('Mang đi'), findsNothing);
    expect(find.text('Ổi cắt sẵn'), findsOneWidget);
  });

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
        expect(find.text('Đường đi'), findsOneWidget);
        expect(find.byType(FilledButton), findsOneWidget);
        await tester.ensureVisible(find.text('Đường đi'));
        await tester.tap(find.text('Đường đi'));
        expect(routes, 1);
        await show(true, false);
        await tester.ensureVisible(find.text('Chưa nhận khách'));
        await tester.tap(find.text('Chưa nhận khách'));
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

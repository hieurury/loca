import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:loca_mobile/features/workspace/transport_profile_fields.dart';

void main() {
  testWidgets('transport edits survive being scrolled out of the form', (
    tester,
  ) async {
    final fields = GlobalKey<TransportProfileFieldsState>();
    final scroll = ScrollController();
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: ListView(
            controller: scroll,
            children: [
              TransportProfileFields(key: fields, initial: const {'seats': 2}),
              const SizedBox(height: 2000),
            ],
          ),
        ),
      ),
    );
    await tester.enterText(find.byKey(const ValueKey('seats')), '4');
    scroll.jumpTo(1600);
    await tester.pumpAndSettle();
    expect(fields.currentState?.details()['seats'], 4);
    await tester.pumpWidget(const SizedBox());
    scroll.dispose();
  });

  testWidgets('validates seats, price range and unit before submitting', (
    tester,
  ) async {
    final form = GlobalKey<FormState>();
    final fields = GlobalKey<TransportProfileFieldsState>();
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: Form(
              key: form,
              child: TransportProfileFields(key: fields, initial: const {}),
            ),
          ),
        ),
      ),
    );
    Future<void> fill(String key, String value) async {
      final finder = find.byKey(ValueKey(key));
      await tester.ensureVisible(finder);
      await tester.enterText(finder, value);
    }

    await fill('seats', '1.5');
    await fill('priceFrom', '20000');
    await fill('priceTo', '10000');
    expect(form.currentState!.validate(), isFalse);
    await fill('seats', '4');
    await fill('priceTo', '30000');
    await fill('priceUnit', 'chuyến');
    expect(form.currentState!.validate(), isTrue);
    expect(fields.currentState!.details()['seats'], 4);
    await fill('priceTo', '');
    expect(fields.currentState!.details().containsKey('priceTo'), isFalse);
  });
  testWidgets('route mode keeps route data out of manual area editor', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: TransportProfileFields(
              initial: {'serviceAreaMode': 'route'},
            ),
          ),
        ),
      ),
    );
    expect(find.byKey(const ValueKey('serviceArea')), findsNothing);
    expect(find.textContaining('Tuyến phục vụ đã khai báo'), findsOneWidget);
  });
}

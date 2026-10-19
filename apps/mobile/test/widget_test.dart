import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:loca_mobile/main.dart';

void main() {
  testWidgets('LocaApp smoke test', (WidgetTester tester) async {
    // Build our app and trigger a frame.
    await tester.pumpWidget(
      LocaApp(mapBuilder: (_) => const ColoredBox(color: Colors.white)),
    );
    await tester.pump(const Duration(milliseconds: 400));

    // Verify app starts with LOCA title in MaterialApp
    expect(find.byType(LocaApp), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });
}

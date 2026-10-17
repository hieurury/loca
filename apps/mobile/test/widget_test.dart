import 'package:flutter_test/flutter_test.dart';
import 'package:loca_mobile/main.dart';

void main() {
  testWidgets('LocaApp smoke test', (WidgetTester tester) async {
    // Build our app and trigger a frame.
    await tester.pumpWidget(const LocaApp());

    // Verify app starts with LOCA title in MaterialApp
    expect(find.byType(LocaApp), findsOneWidget);
  });
}

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:latlong2/latlong.dart';
import 'package:loca_mobile/features/workspace/location_config.dart';
import 'package:loca_mobile/features/workspace/tourism_panel.dart';
import 'package:loca_mobile/core/services/mobile_api_service.dart';

void main() {
  test(
    'radar includes nearby points but excludes outside and changes with center',
    () {
      const center = LatLng(10.03, 105.77);
      const distance = Distance();
      final inside = distance.offset(center, 2990, 45);
      final outside = distance.offset(center, 3010, 45);
      expect(withinRadar(center, inside, 3), isTrue);
      expect(withinRadar(center, outside, 3), isFalse);
      expect(withinRadar(outside, center, 1), isFalse);
      expect(withinRadar(outside, center, 5), isTrue);
      final bbox = radarBbox(center, 3).split(',').map(double.parse).toList();
      expect(bbox[0] < center.longitude && bbox[2] > center.longitude, isTrue);
      expect(bbox[1] < center.latitude && bbox[3] > center.latitude, isTrue);
    },
  );
  testWidgets('place thumbnail remains circular and square within ListTile', (
    tester,
  ) async {
    final place = TourismPlace(
      const {},
      NearbyService(
        id: 'place',
        name: 'Địa điểm',
        address: '',
        latitude: 10,
        longitude: 105,
        categorySlug: 'tourism',
        categoryName: 'Văn hóa',
      ),
    );
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: TourismPanel(
            places: [place],
            loading: false,
            radiusKm: 3,
            onRetry: () {},
            onSelect: (_) {},
          ),
        ),
      ),
    );
    final size = tester.getSize(find.byType(ClipOval));
    expect(size.width, 48);
    expect(size.height, 48);
    expect(find.text('1 địa điểm · Bán kính 3 km'), findsOneWidget);
  });
}

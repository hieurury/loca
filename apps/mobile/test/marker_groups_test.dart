import 'package:flutter_test/flutter_test.dart';
import 'package:loca_mobile/core/services/mobile_api_service.dart';
import 'package:loca_mobile/features/map/presentation/widgets/marker_groups.dart';

NearbyService item(String id, double lng) => NearbyService(
  id: id,
  name: id,
  address: '',
  latitude: 10,
  longitude: lng,
  categorySlug: 'tourism',
  categoryName: 'Du lịch',
);
void main() {
  test('zooming out groups items without losing any IDs and zooming in splits them', () {
    final items = [item('a', 105.77), item('b', 105.771), item('c', 106)];
    final far = groupMapMarkers(items, 10);
    expect(far.map((g) => g.length), contains(2));
    expect(far.expand((g) => g).map((s) => s.id).toSet(), {'a', 'b', 'c'});
    expect(groupMapMarkers(items, 18).length, 3);
  });
  test('four divides into three plus one, then into smaller children', () {
    final items = [
      item('a', 105.77),
      item('b', 105.7701),
      item('c', 105.7702),
      item('d', 105.772),
    ];
    final zoom = clusterExpansionZoom(items, 10);
    final groups = groupMapMarkers(items, zoom);
    expect(groups.map((g) => g.length).toList()..sort(), [1, 3]);
    final child = groups.firstWhere((g) => g.length == 3);
    final nextZoom = clusterExpansionZoom(child, zoom);
    expect(nextZoom, greaterThan(zoom));
    expect(groupMapMarkers(child, nextZoom).length, greaterThan(1));
    expect(groupMapMarkers(items, 20).length, 4);
  });
  test('coincident coordinates stay counted at maximum zoom', () {
    final items = [item('a', 105.77), item('b', 105.77)];
    expect(clusterExpansionZoom(items, 10), 20);
    expect(groupMapMarkers(items, 20).single.length, 2);
  });
}

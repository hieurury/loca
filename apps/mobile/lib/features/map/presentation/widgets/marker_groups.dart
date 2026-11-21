import 'dart:math' as math;

import '../../../../core/services/mobile_api_service.dart';

/// Screen-space connected groups. Every item belongs to exactly one group.
List<List<NearbyService>> groupMapMarkers(
  List<NearbyService> items,
  double zoom,
) {
  final world = 512 * math.pow(2, zoom);
  final points = items.map((s) {
    final lat = s.latitude.clamp(-85.0, 85.0) * math.pi / 180;
    return (
      x: (s.longitude + 180) / 360 * world,
      y: (1 - math.log(math.tan(math.pi / 4 + lat / 2)) / math.pi) / 2 * world,
    );
  }).toList();
  final parent = List.generate(items.length, (i) => i);
  int root(int i) {
    while (parent[i] != i) {
      i = parent[i];
    }
    return i;
  }

  for (var i = 0; i < items.length; i++) {
    for (var j = i + 1; j < items.length; j++) {
      final dx = (points[i].x - points[j].x).abs();
      final wrappedX = math.min(dx, world - dx);
      if (math.sqrt(
            math.pow(wrappedX, 2) + math.pow(points[i].y - points[j].y, 2),
          ) <
          52) {
        parent[root(j)] = root(i);
      }
    }
  }
  final groups = <int, List<NearbyService>>{};
  for (var i = 0; i < items.length; i++) {
    groups.putIfAbsent(root(i), () => []).add(items[i]);
  }
  return groups.values.toList();
}

/// First zoom at which this parent divides, preserving any child clusters.
double clusterExpansionZoom(List<NearbyService> members, double currentZoom) {
  for (var zoom = currentZoom + .5; zoom <= 20; zoom += .5) {
    if (groupMapMarkers(members, zoom).length > 1) return zoom;
  }
  return 20;
}

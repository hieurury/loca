import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:latlong2/latlong.dart';

import '../constants/app_env.dart';
import 'mobile_error.dart';

class NearbyService {
  final String id;
  final String name;
  final String? description;
  final String? avatarUrl;
  final String? coverImageUrl;
  final String? phone;
  final String address;
  final double latitude;
  final double longitude;
  final String categoryName;
  final String? categorySlug, serviceTypeSlug;
  final Map<String, dynamic> connectionDetails;
  final List<LatLng> servingRoute;
  bool get isWaterwayServingRoute {
    final route = connectionDetails['serviceRoute'];
    return connectionDetails['vehicleType'] == 'boat' ||
        (route is Map &&
            (route['vehicle'] == 'boat' ||
                route['pathSource'] == 'provider_waterway'));
  }
  List<({String label, LatLng point, bool start})> get servingEndpoints {
    if (connectionDetails['movementPattern'] != 'itinerary' ||
        servingRoute.length < 2) {
      return [];
    }
    return [
      (label: 'Xuất phát', point: servingRoute.first, start: true),
      (label: 'Kết thúc', point: servingRoute.last, start: false),
    ];
  }

  List<({int number, LatLng point})> get servingStops {
    if (connectionDetails['movementPattern'] == 'itinerary') return [];
    final route = connectionDetails['serviceRoute'];
    if (connectionDetails['serviceAreaMode'] != 'route' || route is! Map) {
      return [];
    }
    final waypoints = route['waypoints'];
    final stops = route['stops'];
    if (waypoints is! List || stops is! List) return [];
    final indices =
        stops
            .whereType<Map>()
            .map((stop) => stop['waypointIndex'])
            .whereType<int>()
            .where((index) => index >= 0 && index < waypoints.length)
            .toSet()
            .toList()
          ..sort();
    final result = <({int number, LatLng point})>[];
    for (final index in indices) {
      final p = waypoints[index];
      if (p is! List || p.length != 2 || p[0] is! num || p[1] is! num) continue;
      final lng = (p[0] as num).toDouble(), lat = (p[1] as num).toDouble();
      if (!lng.isFinite || !lat.isFinite || lng.abs() > 180 || lat.abs() > 90) {
        continue;
      }
      result.add((
        number: result.length + 1,
        point: _rightSideStop(waypoints, index, lat, lng),
      ));
    }
    return result;
  }

  static LatLng _rightSideStop(
    List waypoints,
    int index,
    double lat,
    double lng,
  ) {
    final longitudeScale = math.cos(lat * math.pi / 180);
    for (final step in [1, -1]) {
      final adjacent = index + step;
      if (adjacent < 0 || adjacent >= waypoints.length) continue;
      final point = waypoints[adjacent];
      if (point is! List ||
          point.length != 2 ||
          point[0] is! num ||
          point[1] is! num) {
        continue;
      }
      final east = (point[0] - lng) * longitudeScale * step;
      final north = (point[1] - lat) * step;
      final length = math.sqrt(east * east + north * north);
      if (!length.isFinite || length == 0 || longitudeScale < 1e-6) continue;
      final offset = 6 / 111320 / length;
      return LatLng(lat - east * offset, lng + north * offset / longitudeScale);
    }
    return LatLng(lat, lng);
  }

  final double? distanceMeters;
  final double? distanceKm;
  final String operatingStatus;
  final bool isMobile;

  const NearbyService({
    required this.id,
    required this.name,
    this.description,
    this.avatarUrl,
    this.coverImageUrl,
    this.phone,
    required this.address,
    required this.latitude,
    required this.longitude,
    required this.categoryName,
    this.categorySlug,
    this.serviceTypeSlug,
    this.connectionDetails = const {},
    this.servingRoute = const [],
    this.distanceMeters,
    this.distanceKm,
    this.operatingStatus = 'AVAILABLE',
    this.isMobile = false,
  });

  factory NearbyService.fromJson(Map<String, dynamic> json) {
    double parseDouble(dynamic val, double fallback) {
      if (val == null) return fallback;
      if (val is num) return val.toDouble();
      return double.tryParse(val.toString()) ?? fallback;
    }

    final details = json['connectionDetails'];
    return NearbyService(
      id: json['id']?.toString() ?? '',
      name: json['name']?.toString() ?? 'Dịch vụ',
      description: json['description']?.toString(),
      avatarUrl: json['avatarUrl']?.toString(),
      coverImageUrl:
          json['backgroundUrl']?.toString() ??
          json['coverImageUrl']?.toString(),
      phone: json['phone']?.toString(),
      address: json['address']?.toString() ?? '',
      latitude: parseDouble(json['latitude'], 10.030595),
      longitude: parseDouble(json['longitude'], 105.768795),
      categoryName: json['categoryName']?.toString() ?? 'Dịch vụ chung',
      categorySlug: json['categorySlug']?.toString(),
      serviceTypeSlug: json['serviceTypeSlug']?.toString(),
      connectionDetails: details is Map<String, dynamic> ? details : const {},
      servingRoute: _publishedRoute(details),
      distanceMeters: json['distanceMeters'] != null
          ? parseDouble(json['distanceMeters'], 0)
          : null,
      distanceKm: json['distanceKm'] != null
          ? parseDouble(json['distanceKm'], 0)
          : null,
      operatingStatus: json['operatingStatus']?.toString() ?? 'OFFLINE',
      isMobile:
          json['locationType'] == 'mobile' || json['isLiveLocation'] == true,
    );
  }

  static List<LatLng> _publishedRoute(dynamic details) {
    if (details is! Map || details['serviceAreaMode'] != 'route') {
      return const [];
    }
    final route = details['serviceRoute'];
    final geometry = route is Map ? route['geometry'] : null;
    if (geometry is! Map || geometry['type'] != 'LineString') return const [];
    final coordinates = geometry['coordinates'];
    if (coordinates is! List || coordinates.length < 2) return const [];
    final points = <LatLng>[];
    for (final point in coordinates) {
      if (point is! List || point.length < 2) return const [];
      final lng = point[0], lat = point[1];
      if (lat is! num ||
          lng is! num ||
          !lat.isFinite ||
          !lng.isFinite ||
          lat.abs() > 90 ||
          lng.abs() > 180) {
        return const [];
      }
      points.add(LatLng(lat.toDouble(), lng.toDouble()));
    }
    return List.unmodifiable(points);
  }
}

class CategoryItem {
  final String id;
  final String name;
  final String slug;

  const CategoryItem({
    required this.id,
    required this.name,
    required this.slug,
  });

  factory CategoryItem.fromJson(Map<String, dynamic> json) {
    return CategoryItem(
      id: json['id']?.toString() ?? '',
      name: json['name']?.toString() ?? '',
      slug: json['slug']?.toString() ?? '',
    );
  }
}

class RouteInstruction {
  final LatLng location;
  final String instruction, maneuver;
  const RouteInstruction({
    required this.location,
    required this.instruction,
    this.maneuver = '',
  });
  factory RouteInstruction.fromJson(Map<String, dynamic> json) {
    final start = json['start_location'] as Map<String, dynamic>;
    return RouteInstruction(
      location: LatLng(
        (start['lat'] as num).toDouble(),
        (start['lng'] as num).toDouble(),
      ),
      instruction:
          (json['html_instructions']?.toString() ?? 'Tiếp tục theo tuyến đường')
              .replaceAll(RegExp(r'<[^>]*>'), '')
              .replaceAll('&nbsp;', ' ')
              .replaceAll('&amp;', '&'),
      maneuver: json['maneuver']?.toString() ?? '',
    );
  }
}

class DirectionsRoute {
  final List<LatLng> points;
  final List<RouteInstruction> steps;
  final int distanceMeters;
  final int durationSeconds;
  final String distanceText;
  final String durationText;

  const DirectionsRoute({
    required this.points,
    this.steps = const [],
    required this.distanceMeters,
    required this.durationSeconds,
    required this.distanceText,
    required this.durationText,
  });
}

class MobileApiService {
  static String get baseUrl => AppEnv.apiBaseUrl;

  /// Lấy danh sách danh mục từ server
  static Future<List<CategoryItem>> getCategories() async {
    try {
      final response = await http
          .get(Uri.parse('$baseUrl/services/categories'))
          .timeout(const Duration(seconds: 15));
      if (response.statusCode == 200) {
        final List<dynamic> list = jsonDecode(response.body);
        return list.map((item) => CategoryItem.fromJson(item)).toList();
      }
    } catch (e) {
      debugPrint('Error fetching categories: ${e.runtimeType}');
    }
    return const [];
  }

  /// Lấy danh sách dịch vụ lân cận từ server
  static Future<List<NearbyService>> getNearbyServices({
    required double lat,
    required double lng,
    double radius = 10,
    String? category,
    http.Client? client,
  }) async {
    try {
      final uri = Uri.parse('$baseUrl/services/nearby').replace(
        queryParameters: {
          'lat': lat.toString(),
          'lng': lng.toString(),
          'radius': radius.toString(),
          if (category != null && category != 'all') 'category': category,
        },
      );

      final response = await (client?.get ?? http.get)(
        uri,
        headers: {'Accept': 'application/geo+json'},
      ).timeout(const Duration(seconds: 15));
      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        if (response.headers['content-type']
                ?.split(';')
                .first
                .trim()
                .toLowerCase() !=
            'application/geo+json') {
          throw const FormatException('API chưa hỗ trợ GeoJSON');
        }
        return decodeNearbyGeoJSON(data);
      }
    } catch (e) {
      debugPrint('Error fetching nearby services from API: ${e.runtimeType}');
    }

    throw const MobileError('Chưa tải được dịch vụ lân cận. Vui lòng thử lại.');
  }

  /// Lấy lộ trình chỉ đường từ API /directions
  static Future<DirectionsRoute?> getDirections({
    required LatLng origin,
    required LatLng destination,
    String vehicle = 'bike',
    http.Client? client,
  }) async {
    try {
      final uri = Uri.parse('$baseUrl/directions').replace(
        queryParameters: {
          'origin': '${origin.latitude},${origin.longitude}',
          'destination': '${destination.latitude},${destination.longitude}',
          'vehicle': vehicle,
        },
      );

      final res = await (client?.get ?? http.get)(uri)
          .timeout(const Duration(seconds: 20));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body);
        final routes = data['routes'] as List<dynamic>?;
        if (routes != null && routes.isNotEmpty) {
          final route = routes.first;
          final leg =
              route['legs'] != null && (route['legs'] as List).isNotEmpty
              ? route['legs'][0]
              : null;
          final polylineStr =
              route['overview_polyline']?['points'] as String? ?? '';
          final decodedPoints = decodePolyline(polylineStr);

          if (decodedPoints.length >= 2 &&
              decodedPoints.every(
                (p) =>
                    p.latitude.isFinite &&
                    p.longitude.isFinite &&
                    p.latitude.abs() <= 90 &&
                    p.longitude.abs() <= 180,
              ) &&
              leg?['distance']?['value'] is num &&
              leg?['duration']?['value'] is num) {
            return DirectionsRoute(
              points: decodedPoints,
              steps: ((leg?['steps'] as List<dynamic>?) ?? [])
                  .map(
                    (step) =>
                        RouteInstruction.fromJson(step as Map<String, dynamic>),
                  )
                  .toList(),
              distanceMeters: (leg['distance']['value'] as num).round(),
              durationSeconds: (leg['duration']['value'] as num).round(),
              distanceText:
                  leg['distance']['text']?.toString() ??
                  '${leg['distance']['value']} m',
              durationText:
                  leg['duration']['text']?.toString() ??
                  '${((leg['duration']['value'] as num) / 60).ceil()} phút',
            );
          }
        }
      }
    } catch (e) {
      debugPrint('Error getting directions: ${e.runtimeType}');
    }

    return null;
  }

  /// Giải mã chuỗi Google Encoded Polyline sang `List<LatLng>`
  static List<LatLng> decodePolyline(String encoded) {
    if (encoded.isEmpty) return [];
    List<LatLng> poly = [];
    int index = 0, len = encoded.length;
    int lat = 0, lng = 0;

    while (index < len) {
      int b, shift = 0, result = 0;
      do {
        b = encoded.codeUnitAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      // Arithmetic sign decoding also preserves negative deltas in Dart2JS.
      int dlat = ((result & 1) != 0 ? -(result >> 1) - 1 : (result >> 1));
      lat += dlat;

      shift = 0;
      result = 0;
      do {
        b = encoded.codeUnitAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      int dlng = ((result & 1) != 0 ? -(result >> 1) - 1 : (result >> 1));
      lng += dlng;

      poly.add(LatLng(lat / 1E5, lng / 1E5));
    }
    return poly;
  }
}

/// Wire adapter: preserve native UI models; never substitute a sample location.
List<NearbyService> decodeNearbyGeoJSON(dynamic data) {
  if (data is! Map ||
      data['type'] != 'FeatureCollection' ||
      data['features'] is! List) {
    throw const FormatException('Invalid FeatureCollection');
  }
  return (data['features'] as List).map((dynamic item) {
    if (item is! Map ||
        item['type'] != 'Feature' ||
        item['id'] is! String ||
        (item['id'] as String).trim().isEmpty ||
        item['geometry'] is! Map ||
        item['geometry']['type'] != 'Point' ||
        item['properties'] is! Map) {
      throw const FormatException('Invalid service Feature');
    }
    final coordinates = item['geometry']['coordinates'];
    if (coordinates is! List ||
        coordinates.length != 2 ||
        coordinates[0] is! num ||
        coordinates[1] is! num ||
        !(coordinates[0] as num).isFinite ||
        !(coordinates[1] as num).isFinite ||
        (coordinates[0] as num).abs() > 180 ||
        (coordinates[1] as num).abs() > 90) {
      throw const FormatException('Invalid service position');
    }
    final properties = Map<String, dynamic>.from(item['properties'] as Map);
    final distance = properties['distanceMeters'];
    return NearbyService.fromJson({
      ...properties,
      'id': item['id'],
      'longitude': coordinates[0],
      'latitude': coordinates[1],
      if (distance is num) 'distanceKm': distance / 1000,
    });
  }).toList();
}

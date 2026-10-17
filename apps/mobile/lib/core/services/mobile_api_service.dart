import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:latlong2/latlong.dart';
import '../constants/app_env.dart';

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
  final String? categorySlug;
  final double? distanceMeters;
  final double? distanceKm;
  final String operatingStatus;
  final double rating;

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
    this.distanceMeters,
    this.distanceKm,
    this.operatingStatus = 'AVAILABLE',
    this.rating = 4.8,
  });

  factory NearbyService.fromJson(Map<String, dynamic> json) {
    double parseDouble(dynamic val, double fallback) {
      if (val == null) return fallback;
      if (val is num) return val.toDouble();
      return double.tryParse(val.toString()) ?? fallback;
    }

    return NearbyService(
      id: json['id']?.toString() ?? '',
      name: json['name']?.toString() ?? 'Dịch vụ',
      description: json['description']?.toString(),
      avatarUrl: json['avatarUrl']?.toString(),
      coverImageUrl: json['backgroundUrl']?.toString() ?? json['coverImageUrl']?.toString(),
      phone: json['phone']?.toString(),
      address: json['address']?.toString() ?? '',
      latitude: parseDouble(json['latitude'], 10.030595),
      longitude: parseDouble(json['longitude'], 105.768795),
      categoryName: json['categoryName']?.toString() ?? 'Dịch vụ chung',
      categorySlug: json['categorySlug']?.toString(),
      distanceMeters: json['distanceMeters'] != null ? parseDouble(json['distanceMeters'], 0) : null,
      distanceKm: json['distanceKm'] != null ? parseDouble(json['distanceKm'], 0) : null,
      operatingStatus: json['operatingStatus']?.toString() ?? 'AVAILABLE',
      rating: 4.8,
    );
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

class DirectionsRoute {
  final List<LatLng> points;
  final int distanceMeters;
  final int durationSeconds;
  final String distanceText;
  final String durationText;

  const DirectionsRoute({
    required this.points,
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
      final response = await http.get(Uri.parse('$baseUrl/services/categories')).timeout(const Duration(seconds: 4));
      if (response.statusCode == 200) {
        final List<dynamic> list = jsonDecode(response.body);
        return list.map((item) => CategoryItem.fromJson(item)).toList();
      }
    } catch (e) {
      debugPrint('Error fetching categories: $e');
    }
    // Fallback danh mục mặc định
    return const [
      CategoryItem(id: 'all', name: 'Tất cả', slug: 'all'),
      CategoryItem(id: 'an-uong', name: 'Ăn uống', slug: 'an-uong'),
      CategoryItem(id: 'sua-chua', name: 'Sửa chữa & Cứu hộ', slug: 'sua-chua-ky-thuat'),
      CategoryItem(id: 'y-te', name: 'Y tế & Sức khỏe', slug: 'y-te-suc-khoe'),
      CategoryItem(id: 'du-lich', name: 'Du lịch & Lưu trú', slug: 'du-lich-luu-tru'),
    ];
  }

  /// Lấy danh sách dịch vụ lân cận từ server
  static Future<List<NearbyService>> getNearbyServices({
    required double lat,
    required double lng,
    double radius = 10,
    String? category,
  }) async {
    try {
      final uri = Uri.parse('$baseUrl/services/nearby').replace(queryParameters: {
        'lat': lat.toString(),
        'lng': lng.toString(),
        'radius': radius.toString(),
        if (category != null && category != 'all') 'category': category,
      });

      final response = await http.get(uri).timeout(const Duration(seconds: 4));
      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        final List<dynamic> items = data['items'] ?? [];
        if (items.isNotEmpty) {
          return items.map((item) => NearbyService.fromJson(item)).toList();
        }
      }
    } catch (e) {
      debugPrint('Error fetching nearby services from API: $e');
    }

    // Fallback danh sách dịch vụ thực tế Cần Thơ (khớp DB server) nếu chưa kết nối được
    return [
      const NearbyService(
        id: 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaaa',
        name: 'Cà Phê Muối Chú Long',
        description: 'Cà phê pha phin truyền thống thơm nồng và cà phê muối đặc sản béo ngậy. Không gian thoáng mát, wifi tốc độ cao.',
        avatarUrl: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=300&q=80',
        coverImageUrl: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=800&q=80',
        phone: '0918888777',
        address: 'Đường 30 Tháng 4, Phường Hưng Lợi, Quận Ninh Kiều, Cần Thơ',
        latitude: 10.030266,
        longitude: 105.772612,
        categoryName: 'Ăn uống',
        categorySlug: 'an-uong',
        distanceMeters: 420.0,
        distanceKm: 0.42,
        operatingStatus: 'AVAILABLE',
      ),
      const NearbyService(
        id: 'aaaaaaaa-4444-4aaa-8aaa-aaaaaaaaaaaa',
        name: 'Cứu Hộ & Vá Xe Lưu Động 24/7 Cần Thơ',
        description: 'Dịch vụ cứu hộ xe máy chuyên nghiệp: Vá vỏ săm lốp không ruột, kích bình ắc quy, thay bugi khẩn cấp.',
        avatarUrl: 'https://images.unsplash.com/photo-1619642751034-765dfdf7c58e?auto=format&fit=crop&w=300&q=80',
        coverImageUrl: 'https://images.unsplash.com/photo-1486006920555-c77dce18193b?auto=format&fit=crop&w=800&q=80',
        phone: '0977222333',
        address: 'Dịch vụ lưu động - Khu vực Xuân Khánh, Hưng Lợi, Ninh Kiều',
        latitude: 10.02807,
        longitude: 105.77049,
        categoryName: 'Sửa chữa & Kỹ thuật',
        categorySlug: 'sua-chua-ky-thuat',
        distanceMeters: 335.5,
        distanceKm: 0.34,
        operatingStatus: 'AVAILABLE',
      ),
      const NearbyService(
        id: 'aaaaaaaa-2222-4aaa-8aaa-aaaaaaaaaaaa',
        name: 'Tiệm Cơm Tấm Đêm Sài Gòn',
        description: 'Cơm tấm sườn bì chả nướng than thơm lừng, nước mắm pha kẹo đậm đà. Phục vụ ăn tại chỗ và giao tận nơi.',
        avatarUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=300&q=80',
        coverImageUrl: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80',
        phone: '0939111222',
        address: '120 Đường 30 Tháng 4, Phường Xuân Khánh, Quận Ninh Kiều, Cần Thơ',
        latitude: 10.033,
        longitude: 105.774229,
        categoryName: 'Ăn uống',
        categorySlug: 'an-uong',
        distanceMeters: 652.4,
        distanceKm: 0.65,
        operatingStatus: 'AVAILABLE',
      ),
      const NearbyService(
        id: 'aaaaaaaa-3333-4aaa-8aaa-aaaaaaaaaaaa',
        name: 'Xe Cà Phê Dạo Pha Phin - Chú Ba',
        description: 'Mô hình cà phê lưu động take-away. Cà phê Robusta nguyên chất Đắk Lắk pha phin tại chỗ, trà đào cam sả thanh mát.',
        avatarUrl: 'https://images.unsplash.com/photo-1517256064527-09c73fc73e38?auto=format&fit=crop&w=300&q=80',
        coverImageUrl: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=800&q=80',
        phone: '0903888999',
        address: 'Dịch vụ lưu động - Tuyến đường Nguyễn Văn Linh / 30 Tháng 4',
        latitude: 10.025517,
        longitude: 105.772848,
        categoryName: 'Ăn uống',
        categorySlug: 'an-uong',
        distanceMeters: 716.2,
        distanceKm: 0.72,
        operatingStatus: 'AVAILABLE',
      ),
    ];
  }

  /// Lấy lộ trình chỉ đường từ API /directions
  static Future<DirectionsRoute?> getDirections({
    required LatLng origin,
    required LatLng destination,
    String vehicle = 'bike',
  }) async {
    try {
      final uri = Uri.parse('$baseUrl/directions').replace(queryParameters: {
        'origin': '${origin.latitude},${origin.longitude}',
        'destination': '${destination.latitude},${destination.longitude}',
        'vehicle': vehicle,
      });

      final res = await http.get(uri).timeout(const Duration(seconds: 5));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body);
        final routes = data['routes'] as List<dynamic>?;
        if (routes != null && routes.isNotEmpty) {
          final route = routes.first;
          final leg = route['legs'] != null && (route['legs'] as List).isNotEmpty ? route['legs'][0] : null;
          final polylineStr = route['overview_polyline']?['points'] as String? ?? '';
          final decodedPoints = decodePolyline(polylineStr);

          if (decodedPoints.isNotEmpty) {
            return DirectionsRoute(
              points: decodedPoints,
              distanceMeters: leg?['distance']?['value'] ?? 1000,
              durationSeconds: leg?['duration']?['value'] ?? 300,
              distanceText: leg?['distance']?['text'] ?? '1.0 km',
              durationText: leg?['duration']?['text'] ?? '5 phút',
            );
          }
        }
      }
    } catch (e) {
      debugPrint('Error getting directions: $e');
    }

    // Fallback nội suy đoạn thẳng mượt mà nếu API ngoài giới hạn quota
    final steps = 15;
    final List<LatLng> fallbackPoints = [];
    for (int i = 0; i <= steps; i++) {
      final t = i / steps;
      final lat = origin.latitude + (destination.latitude - origin.latitude) * t;
      final lng = origin.longitude + (destination.longitude - origin.longitude) * t;
      fallbackPoints.add(LatLng(lat, lng));
    }

    return DirectionsRoute(
      points: fallbackPoints,
      distanceMeters: 550,
      durationSeconds: 180,
      distanceText: '550 m',
      durationText: '3 phút',
    );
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
      int dlat = ((result & 1) != 0 ? ~(result >> 1) : (result >> 1));
      lat += dlat;

      shift = 0;
      result = 0;
      do {
        b = encoded.codeUnitAt(index++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      int dlng = ((result & 1) != 0 ? ~(result >> 1) : (result >> 1));
      lng += dlng;

      poly.add(LatLng(lat / 1E5, lng / 1E5));
    }
    return poly;
  }
}

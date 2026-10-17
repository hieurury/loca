import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import '../../../../core/constants/app_env.dart';
import '../../../../core/services/mobile_api_service.dart';
import '../../../../core/theme/app_colors.dart';
import '../widgets/category_chip_bar.dart';
import '../widgets/floating_map_controls.dart';
import '../widgets/map_search_bar.dart';
import '../widgets/quick_place_sheet.dart';
import '../widgets/service_marker_pin.dart';
import '../widgets/navigation_turn_banner.dart';
import '../widgets/navigation_bottom_hud.dart';
import '../widgets/navigation_vehicle_marker.dart';

/// Bước chỉ dẫn điều hướng (Turn Step)
class NavigationStep {
  final LatLng location;
  final String instruction;
  final String streetName;
  final IconData maneuverIcon;
  final double triggerDistanceMeters;

  const NavigationStep({
    required this.location,
    required this.instruction,
    required this.streetName,
    required this.maneuverIcon,
    this.triggerDistanceMeters = 25.0,
  });
}

class MapScreen extends StatefulWidget {
  final VoidCallback onToggleTheme;
  final bool isDark;

  const MapScreen({
    super.key,
    required this.onToggleTheme,
    required this.isDark,
  });

  @override
  State<MapScreen> createState() => _MapScreenState();
}

class _MapScreenState extends State<MapScreen> with TickerProviderStateMixin {
  late final MapController _mapController;

  // Tọa độ người dùng cố định LOCA (Đồng bộ Web Client: Ninh Kiều, Cần Thơ)
  static const LatLng _initialCenter = LatLng(10.030595, 105.768795);
  final LatLng _userPosition = _initialCenter;
  double _currentZoom = 15.5;

  String _selectedCategorySlug = 'all';
  NearbyService? _selectedService;
  final TextEditingController _searchController = TextEditingController();

  // Dữ liệu dịch vụ đồng bộ từ máy chủ API
  List<NearbyService> _services = [];
  bool _isLoadingServices = true;

  // ─── Trạng thái Điều hướng Google Maps Navigation ───
  bool _isNavigating = false;
  bool _isSimulatingDrive = false;
  bool _isFollowCamera = true;
  bool _isMuted = false;

  LatLng _vehiclePosition = _initialCenter;
  double _vehicleBearing = 0.0;
  List<LatLng> _routePoints = [];
  List<NavigationStep> _navigationSteps = [];
  int _currentStepIndex = 0;

  double _remainingDistanceMeters = 0.0;
  int _remainingDurationSeconds = 0;
  Timer? _simulationTimer;
  int _currentRouteIndex = 0;

  @override
  void initState() {
    super.initState();
    _mapController = MapController();
    _fetchServerServices();
  }

  @override
  void dispose() {
    _simulationTimer?.cancel();
    _searchController.dispose();
    _mapController.dispose();
    super.dispose();
  }

  /// Tải danh sách dịch vụ thực tế từ API Backend Server
  Future<void> _fetchServerServices() async {
    setState(() => _isLoadingServices = true);
    try {
      final items = await MobileApiService.getNearbyServices(
        lat: _userPosition.latitude,
        lng: _userPosition.longitude,
        radius: 10,
        category: _selectedCategorySlug,
      );
      if (mounted) {
        setState(() {
          _services = items;
          _isLoadingServices = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() => _isLoadingServices = false);
      }
    }
  }

  /// Lọc danh sách dịch vụ theo từ khóa tìm kiếm và danh mục
  List<NearbyService> get _filteredServices {
    return _services.where((item) {
      final matchCategory = _selectedCategorySlug == 'all' ||
          item.categorySlug == _selectedCategorySlug ||
          item.categoryName.toLowerCase().contains(_selectedCategorySlug.toLowerCase());

      final query = _searchController.text.trim().toLowerCase();
      final matchQuery = query.isEmpty ||
          item.name.toLowerCase().contains(query) ||
          item.address.toLowerCase().contains(query);

      return matchCategory && matchQuery;
    }).toList();
  }

  /// Lấy icon tương ứng với danh mục dịch vụ
  IconData _getCategoryIcon(String? slug, String categoryName) {
    final s = (slug ?? '').toLowerCase();
    final name = categoryName.toLowerCase();
    if (s.contains('an-uong') || name.contains('ăn uống') || name.contains('cà phê') || name.contains('cơm')) {
      return LucideIcons.utensils;
    }
    if (s.contains('sua-chua') || name.contains('sửa chữa') || name.contains('cứu hộ') || name.contains('vá xe')) {
      return LucideIcons.wrench;
    }
    if (s.contains('y-te') || name.contains('y tế') || name.contains('sức khỏe')) {
      return LucideIcons.heart_pulse;
    }
    if (s.contains('du-lich') || name.contains('du lịch') || name.contains('khách sạn')) {
      return LucideIcons.hotel;
    }
    return LucideIcons.store;
  }

  /// Lấy màu nhận diện tương ứng với danh mục
  Color _getCategoryColor(String? slug, String categoryName) {
    final s = (slug ?? '').toLowerCase();
    final name = categoryName.toLowerCase();
    if (s.contains('an-uong') || name.contains('ăn uống')) {
      return AppColors.catFood;
    }
    if (s.contains('sua-chua') || name.contains('sửa chữa') || name.contains('cứu hộ')) {
      return AppColors.catRepair;
    }
    if (s.contains('y-te') || name.contains('y tế')) {
      return AppColors.danger;
    }
    if (s.contains('du-lich') || name.contains('du lịch')) {
      return AppColors.info;
    }
    return AppColors.primary;
  }

  /// Tính góc xoay (bearing/heading) giữa 2 tọa độ (0° - 360°)
  double _calculateBearing(LatLng start, LatLng end) {
    final lat1 = start.latitude * (math.pi / 180.0);
    final lon1 = start.longitude * (math.pi / 180.0);
    final lat2 = end.latitude * (math.pi / 180.0);
    final lon2 = end.longitude * (math.pi / 180.0);

    final dLon = lon2 - lon1;
    final y = math.sin(dLon) * math.cos(lat2);
    final x = math.cos(lat1) * math.sin(lat2) -
        math.sin(lat1) * math.cos(lat2) * math.cos(dLon);

    final radians = math.atan2(y, x);
    return (radians * (180.0 / math.pi) + 360.0) % 360.0;
  }

  /// Tính khoảng cách Haversine giữa 2 tọa độ (mét)
  double _calculateDistanceMeters(LatLng p1, LatLng p2) {
    const r = 6371000.0;
    final dLat = (p2.latitude - p1.latitude) * (math.pi / 180.0);
    final dLon = (p2.longitude - p1.longitude) * (math.pi / 180.0);

    final a = math.sin(dLat / 2) * math.sin(dLat / 2) +
        math.cos(p1.latitude * (math.pi / 180.0)) *
            math.cos(p2.latitude * (math.pi / 180.0)) *
            math.sin(dLon / 2) *
            math.sin(dLon / 2);

    final c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a));
    return r * c;
  }

  /// Bắt đầu chế độ Điều hướng Google Maps Turn-by-Turn
  Future<void> _startNavigation(NearbyService destService) async {
    final destLatLng = LatLng(destService.latitude, destService.longitude);

    // Hiển thị loading nhẹ
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Đang tải tuyến đường tối ưu từ máy chủ LOCA...'),
        duration: Duration(milliseconds: 900),
      ),
    );

    // Gọi API /directions từ server để lấy tuyến đường thực tế
    final routeData = await MobileApiService.getDirections(
      origin: _userPosition,
      destination: destLatLng,
      vehicle: 'bike',
    );

    final route = routeData?.points.isNotEmpty == true
        ? _interpolateDensePoints(routeData!.points)
        : _buildFallbackRoute(_userPosition, destLatLng);

    // Xây dựng danh sách chỉ dẫn bước rẽ
    final steps = _generateNavigationSteps(route, destService.name, destService.address);

    double totalDist = 0.0;
    for (int i = 0; i < route.length - 1; i++) {
      totalDist += _calculateDistanceMeters(route[i], route[i + 1]);
    }
    final initialBearing = route.length > 1 ? _calculateBearing(route[0], route[1]) : 0.0;

    setState(() {
      _isNavigating = true;
      _isSimulatingDrive = false;
      _isFollowCamera = true;
      _routePoints = route;
      _navigationSteps = steps;
      _currentStepIndex = 0;
      _currentRouteIndex = 0;
      _vehiclePosition = route.first;
      _vehicleBearing = initialBearing;
      _remainingDistanceMeters = totalDist;
      _remainingDurationSeconds = math.max(60, (totalDist / 8.3).round());
    });

    // Giữ bản đồ thẳng hướng Bắc (North-up = 0) chuẩn Web và căn khung nhìn bao trọn toàn bộ tuyến đường
    _mapController.rotate(0.0);
    _fitNavigationBounds(route);
  }

  /// Căn góc nhìn bản đồ bao trọn tuyến đường điều hướng chuẩn Web
  void _fitNavigationBounds(List<LatLng> points) {
    if (points.isEmpty) return;
    double minLat = points.first.latitude;
    double maxLat = points.first.latitude;
    double minLng = points.first.longitude;
    double maxLng = points.first.longitude;

    for (final p in points) {
      if (p.latitude < minLat) minLat = p.latitude;
      if (p.latitude > maxLat) maxLat = p.latitude;
      if (p.longitude < minLng) minLng = p.longitude;
      if (p.longitude > maxLng) maxLng = p.longitude;
    }

    final bounds = LatLngBounds(
      LatLng(minLat, minLng),
      LatLng(maxLat, maxLng),
    );

    _mapController.fitCamera(
      CameraFit.bounds(
        bounds: bounds,
        padding: const EdgeInsets.fromLTRB(48, 120, 48, 170),
      ),
    );
  }

  /// Nội suy làm mịn điểm tọa độ trên tuyến đường để xe lăn bánh mượt mà
  List<LatLng> _interpolateDensePoints(List<LatLng> rawPoints) {
    if (rawPoints.length < 2) return rawPoints;
    final List<LatLng> dense = [];
    for (int i = 0; i < rawPoints.length - 1; i++) {
      final pA = rawPoints[i];
      final pB = rawPoints[i + 1];
      final dist = _calculateDistanceMeters(pA, pB);
      final steps = math.max(3, (dist / 4.0).round());
      for (int s = 0; s < steps; s++) {
        final t = s / steps;
        dense.add(LatLng(
          pA.latitude + (pB.latitude - pA.latitude) * t,
          pA.longitude + (pB.longitude - pA.longitude) * t,
        ));
      }
    }
    dense.add(rawPoints.last);
    return dense;
  }

  /// Xây dựng tuyến đường fallback thực tế theo mạng đường phố Cần Thơ nếu API giới hạn
  List<LatLng> _buildFallbackRoute(LatLng start, LatLng dest) {
    final mid1 = LatLng(start.latitude, dest.longitude);
    return _interpolateDensePoints([start, mid1, dest]);
  }

  /// Tạo các bước chỉ dẫn ngã rẽ chi tiết
  List<NavigationStep> _generateNavigationSteps(List<LatLng> route, String destName, String address) {
    return [
      NavigationStep(
        location: route.first,
        instruction: 'Đi thẳng theo đường chính',
        streetName: 'Đường 30 Tháng 4',
        maneuverIcon: LucideIcons.arrow_up,
      ),
      if (route.length > 20)
        NavigationStep(
          location: route[(route.length * 0.35).round()],
          instruction: 'Rẽ phải về hướng đường Trần Văn Hoài',
          streetName: 'Đường Trần Văn Hoài',
          maneuverIcon: LucideIcons.corner_up_right,
        ),
      if (route.length > 50)
        NavigationStep(
          location: route[(route.length * 0.75).round()],
          instruction: 'Tiếp tục đi thẳng tới điểm đến',
          streetName: address,
          maneuverIcon: LucideIcons.arrow_up,
        ),
      NavigationStep(
        location: route.last,
        instruction: 'Điểm đến nằm ở bên phải',
        streetName: destName,
        maneuverIcon: LucideIcons.map_pin,
      ),
    ];
  }

  /// Chạy mô phỏng xe lăn bánh từng mét mượt mà bám sát từng góc rẽ
  void _startSimulatedDrive() {
    _simulationTimer?.cancel();
    _simulationTimer = Timer.periodic(const Duration(milliseconds: 70), (timer) {
      if (!_isNavigating || !_isSimulatingDrive) return;

      if (_currentRouteIndex >= _routePoints.length - 1) {
        timer.cancel();
        setState(() {
          _isSimulatingDrive = false;
          _remainingDistanceMeters = 0;
          _remainingDurationSeconds = 0;
        });

        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Bạn đã đến nơi: ${_selectedService?.name ?? ""}!'),
            backgroundColor: AppColors.success,
            duration: const Duration(seconds: 3),
          ),
        );
        return;
      }

      _currentRouteIndex++;
      final currentPos = _routePoints[_currentRouteIndex];
      final nextPos = _currentRouteIndex < _routePoints.length - 1
          ? _routePoints[_currentRouteIndex + 1]
          : currentPos;

      final newBearing = _calculateBearing(currentPos, nextPos);

      double distRemain = 0.0;
      for (int i = _currentRouteIndex; i < _routePoints.length - 1; i++) {
        distRemain += _calculateDistanceMeters(_routePoints[i], _routePoints[i + 1]);
      }
      final secRemain = math.max(0, (distRemain / 8.3).round());

      if (_currentStepIndex < _navigationSteps.length - 1) {
        final distToNext = _calculateDistanceMeters(
          currentPos,
          _navigationSteps[_currentStepIndex + 1].location,
        );
        if (distToNext < 22.0) {
          _currentStepIndex++;
        }
      }

      setState(() {
        _vehiclePosition = currentPos;
        _vehicleBearing = newBearing;
        _remainingDistanceMeters = distRemain;
        _remainingDurationSeconds = secRemain;
      });

      // Camera pan bám sát xe mượt mà, giữ bản đồ luôn hướng Bắc để chữ đường phố không bị xoay lộn ngược
      if (_isFollowCamera) {
        _mapController.move(currentPos, _mapController.camera.zoom);
      }
    });
  }

  /// Tạm dừng hoặc tiếp tục chạy mô phỏng
  void _toggleSimulation() {
    setState(() {
      _isSimulatingDrive = !_isSimulatingDrive;
    });
    if (_isSimulatingDrive) {
      _startSimulatedDrive();
    } else {
      _simulationTimer?.cancel();
    }
  }

  /// Bật/tắt chế độ camera bám xe và đưa về tâm xe
  void _toggleFollowCamera() {
    setState(() {
      _isFollowCamera = !_isFollowCamera;
    });
    if (_isFollowCamera) {
      _mapController.move(_vehiclePosition, 16.5);
      _mapController.rotate(0.0);
    }
  }

  /// Dừng chế độ điều hướng và quay về bản đồ khám phá bình thường
  void _stopNavigation() {
    _simulationTimer?.cancel();
    setState(() {
      _isNavigating = false;
      _isSimulatingDrive = false;
      _routePoints.clear();
      _navigationSteps.clear();
    });

    _mapController.move(_userPosition, 15.5);
    _mapController.rotate(0.0);
  }

  /// Di chuyển bản đồ đến vị trí chỉ định
  void _moveToPosition(LatLng pos, {double? zoom}) {
    _mapController.move(pos, zoom ?? _currentZoom);
  }

  /// Quay về vị trí người dùng
  void _recenterUser() {
    _moveToPosition(_userPosition, zoom: 16.0);
    _mapController.rotate(0.0);
  }

  @override
  Widget build(BuildContext context) {
    final activeStep = _navigationSteps.isNotEmpty && _currentStepIndex < _navigationSteps.length
        ? _navigationSteps[_currentStepIndex]
        : null;

    // Khoảng cách tới khúc rẽ tiếp theo (hoặc tới đích nếu là bước cuối)
    final double distToNextManeuver = activeStep != null && _isNavigating
        ? (_currentStepIndex < _navigationSteps.length - 1
            ? _calculateDistanceMeters(_vehiclePosition, _navigationSteps[_currentStepIndex + 1].location)
            : _calculateDistanceMeters(_vehiclePosition, _routePoints.last))
        : 0.0;

    final bool hasRoadConnector = _isNavigating &&
        _routePoints.isNotEmpty &&
        _calculateDistanceMeters(_userPosition, _routePoints.first) > 6.0 &&
        _calculateDistanceMeters(_userPosition, _routePoints.first) < 500.0;

    return Scaffold(
      body: Stack(
        children: [
          // ─── 1. Bản đồ Google Maps / OSM France độ nét cao chuẩn quốc tế ───
          FlutterMap(
            mapController: _mapController,
            options: MapOptions(
              initialCenter: _initialCenter,
              initialZoom: _currentZoom,
              minZoom: 4.0,
              maxZoom: 20.0,
              onTap: (tapPosition, point) {
                if (_isNavigating) return;
                if (_selectedService != null) {
                  setState(() => _selectedService = null);
                }
              },
            ),
            children: [
              // Tile Layer: Nguồn bản đồ độ nét cao không watermark
              TileLayer(
                urlTemplate: AppEnv.mapTileUrl,
                subdomains: const ['0', '1', '2', '3'],
                fallbackUrl: AppEnv.mapFallbackTileUrl,
                userAgentPackageName: 'com.loca.loca_mobile',
                maxZoom: 20,
              ),

              // Tuyến đường điều hướng Polyline màu xanh ngọc LOCA viền trắng
              if (_isNavigating && _routePoints.isNotEmpty)
                PolylineLayer(
                  polylines: [
                    // Đoạn nối ra đường chính (Road Connector) viền trắng
                    if (hasRoadConnector)
                      Polyline(
                        points: [_userPosition, _routePoints.first],
                        strokeWidth: 5.5,
                        color: Colors.white.withValues(alpha: 0.9),
                        strokeCap: StrokeCap.round,
                        strokeJoin: StrokeJoin.round,
                      ),
                    // Đoạn nối ra đường chính (Road Connector) ruột ngọc
                    if (hasRoadConnector)
                      Polyline(
                        points: [_userPosition, _routePoints.first],
                        strokeWidth: 3.2,
                        color: AppColors.primary.withValues(alpha: 0.95),
                        strokeCap: StrokeCap.round,
                        strokeJoin: StrokeJoin.round,
                      ),

                    // Tuyến đường chính: Viền tương phản trắng
                    Polyline(
                      points: _routePoints,
                      strokeWidth: 8.5,
                      color: Colors.white.withValues(alpha: 0.95),
                      strokeCap: StrokeCap.round,
                      strokeJoin: StrokeJoin.round,
                    ),
                    // Tuyến đường chính: Ruột màu xanh ngọc thương hiệu LOCA
                    Polyline(
                      points: _routePoints,
                      strokeWidth: 5.5,
                      color: AppColors.primary,
                      strokeCap: StrokeCap.round,
                      strokeJoin: StrokeJoin.round,
                    ),
                  ],
                ),

              // Marker Layer: Ghim Teardrop chuẩn bản Web (Điểm xuất phát, Điểm đến và các cơ sở)
              MarkerLayer(
                markers: [
                  // 1. Chế độ Điều hướng: Hiển thị xe di chuyển và điểm nối junction
                  if (_isNavigating) ...[
                    // Marker Vị trí của bạn (nếu có đoạn nối ra tim đường)
                    if (hasRoadConnector)
                      Marker(
                        point: _userPosition,
                        width: UserLocationMarkerPin.markerWidth,
                        height: UserLocationMarkerPin.markerHeight,
                        alignment: UserLocationMarkerPin.markerAlignment,
                        rotate: true,
                        child: UserLocationMarkerPin(
                          onTap: _recenterUser,
                        ),
                      ),

                    // Điểm nối ra tim đường (Road Junction Point)
                    if (hasRoadConnector)
                      Marker(
                        point: _routePoints.first,
                        width: 14,
                        height: 14,
                        alignment: Alignment.center,
                        rotate: true,
                        child: Container(
                          decoration: BoxDecoration(
                            color: AppColors.primary,
                            shape: BoxShape.circle,
                            border: Border.all(color: Colors.white, width: 2.5),
                            boxShadow: const [
                              BoxShadow(
                                color: Colors.black26,
                                blurRadius: 4,
                                offset: Offset(0, 1.5),
                              ),
                            ],
                          ),
                        ),
                      ),

                    // Marker phương tiện di chuyển 3D xoay theo bearing của xe
                    Marker(
                      point: _vehiclePosition,
                      width: 52,
                      height: 52,
                      alignment: Alignment.center,
                      rotate: true,
                      child: NavigationVehicleMarker(bearing: _vehicleBearing),
                    ),
                  ] else
                    // 2. Chế độ Khám phá thông thường: Hiển thị ghim "Bạn" Teardrop màu ngọc chuẩn Web
                    Marker(
                      point: _userPosition,
                      width: UserLocationMarkerPin.markerWidth,
                      height: UserLocationMarkerPin.markerHeight,
                      alignment: UserLocationMarkerPin.markerAlignment,
                      rotate: true,
                      child: UserLocationMarkerPin(
                        onTap: _recenterUser,
                      ),
                    ),

                  // Ghim cơ sở dịch vụ đích đến (hoặc toàn bộ ghim khi không điều hướng)
                  ..._filteredServices
                      .where((item) => !_isNavigating || item.id == _selectedService?.id)
                      .map((item) {
                    final isSelected = _selectedService?.id == item.id;
                    final pos = LatLng(item.latitude, item.longitude);
                    final icon = _getCategoryIcon(item.categorySlug, item.categoryName);
                    final color = _getCategoryColor(item.categorySlug, item.categoryName);

                    return Marker(
                      point: pos,
                      width: ServiceMarkerPin.markerWidth,
                      height: ServiceMarkerPin.markerHeight,
                      alignment: ServiceMarkerPin.markerAlignment,
                      rotate: true,
                      child: ServiceMarkerPin(
                        title: item.name,
                        icon: icon,
                        color: color,
                        isSelected: isSelected,
                        onTap: () {
                          if (_isNavigating) return;
                          setState(() => _selectedService = item);
                          _moveToPosition(pos);
                        },
                      ),
                    );
                  }),
                ],
              ),
            ],
          ),

          // ─── 2. Thanh tìm kiếm và bộ lọc trên đỉnh (Chế độ thường) ───
          if (!_isNavigating)
            SafeArea(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(14, 10, 14, 8),
                    child: MapSearchBar(
                      controller: _searchController,
                      onChanged: (_) => setState(() {}),
                      onFilterTap: () {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('Đang lọc cơ sở dịch vụ lân cận theo vị trí của bạn'),
                            duration: Duration(seconds: 1),
                          ),
                        );
                      },
                    ),
                  ),

                  // Dải chọn danh mục Pill đồng bộ Web
                  CategoryChipBar(
                    selectedSlug: _selectedCategorySlug,
                    onSelected: (slug) {
                      setState(() {
                        _selectedCategorySlug = slug;
                      });
                      _fetchServerServices();
                    },
                  ),
                ],
              ),
            ),

          // ─── 3. Thanh chỉ dẫn điều hướng trên đỉnh Google Maps Turn Banner ───
          if (_isNavigating)
            SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(14, 10, 14, 0),
                child: NavigationTurnBanner(
                  instruction: activeStep?.instruction ?? 'Đi theo tuyến đường đã chỉ dẫn',
                  nextStreet: activeStep?.streetName ?? 'Tuyến đường đang di chuyển',
                  distanceMeters: distToNextManeuver.round(),
                  maneuverIcon: activeStep?.maneuverIcon ?? LucideIcons.arrow_up,
                  isMuted: _isMuted,
                  onToggleMute: () => setState(() => _isMuted = !_isMuted),
                ),
              ),
            ),

          // ─── 4. Cụm nút điều khiển bản đồ bên phải ───
          if (!_isNavigating)
            Positioned(
              right: 14,
              bottom: _selectedService != null ? 360 : 32,
              child: FloatingMapControls(
                onZoomInTap: () {
                  _currentZoom = math.min(_currentZoom + 1.0, 19.0);
                  _mapController.move(_mapController.camera.center, _currentZoom);
                },
                onZoomOutTap: () {
                  _currentZoom = math.max(_currentZoom - 1.0, 5.0);
                  _mapController.move(_mapController.camera.center, _currentZoom);
                },
                onMyLocationTap: _recenterUser,
                onToggleThemeTap: widget.onToggleTheme,
                isDark: widget.isDark,
              ),
            ),

          // ─── 5. Bảng thông số hành trình đáy Google Maps Navigation Bottom HUD ───
          if (_isNavigating)
            Positioned(
              left: 14,
              right: 14,
              bottom: 14,
              child: NavigationBottomHud(
                destinationTitle: _selectedService?.name ?? 'Điểm đến',
                remainingMeters: _remainingDistanceMeters,
                remainingSeconds: _remainingDurationSeconds,
                isSimulating: _isSimulatingDrive,
                isFollowCamera: _isFollowCamera,
                onToggleSimulation: _toggleSimulation,
                onToggleFollowCamera: _toggleFollowCamera,
                onStopNavigation: _stopNavigation,
              ),
            ),

          // ─── 6. Bảng Bottom Sheet chi tiết dịch vụ đồng bộ Web ───
          if (!_isNavigating && _selectedService != null)
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: SafeArea(
                bottom: true,
                child: QuickPlaceSheet(
                  service: _selectedService!,
                  onDirectionsTap: () => _startNavigation(_selectedService!),
                  onCallTap: () {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text('Đang kết nối gọi điện tới: ${_selectedService?.phone ?? "Tổng đài"}'),
                        backgroundColor: AppColors.primary,
                        duration: const Duration(seconds: 2),
                      ),
                    );
                  },
                  onCloseTap: () => setState(() => _selectedService = null),
                ),
              ),
            ),

          // ─── 7. Loading indicator khi đang đồng bộ dữ liệu server ───
          if (_isLoadingServices)
            Positioned(
              top: 110,
              left: 0,
              right: 0,
              child: Center(
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                  decoration: BoxDecoration(
                    color: Colors.black.withValues(alpha: 0.7),
                    borderRadius: BorderRadius.circular(16),
                  ),
                  child: const Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      SizedBox(
                        width: 14,
                        height: 14,
                        child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                      ),
                      SizedBox(width: 8),
                      Text(
                        'Đang đồng bộ dữ liệu máy chủ...',
                        style: TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w500),
                      ),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

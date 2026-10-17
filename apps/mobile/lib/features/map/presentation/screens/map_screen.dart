import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:geolocator/geolocator.dart';
import '../../../../core/theme/app_colors.dart';
import '../widgets/category_chip_bar.dart';
import '../widgets/floating_map_controls.dart';
import '../widgets/map_search_bar.dart';
import '../widgets/quick_place_sheet.dart';
import '../widgets/service_marker_pin.dart';
import '../widgets/navigation_turn_banner.dart';
import '../widgets/navigation_bottom_hud.dart';
import '../widgets/navigation_vehicle_marker.dart';

class SamplePlace {
  final String id;
  final String title;
  final String categorySlug;
  final String categoryName;
  final LatLng position;
  final String address;
  final String phone;
  final double rating;
  final IconData icon;
  final Color color;

  const SamplePlace({
    required this.id,
    required this.title,
    required this.categorySlug,
    required this.categoryName,
    required this.position,
    required this.address,
    required this.phone,
    required this.rating,
    required this.icon,
    required this.color,
  });
}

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

  // Tọa độ mặc định: Bờ Hồ Hoàn Kiếm, Hà Nội
  static const LatLng _initialCenter = LatLng(21.028511, 105.854444);
  LatLng _userPosition = _initialCenter;
  double _currentZoom = 15.5;

  String _selectedCategorySlug = 'all';
  SamplePlace? _selectedPlace;
  final TextEditingController _searchController = TextEditingController();

  // Goong Map Tiles Key từ cấu hình LOCA
  static const String _goongTileKey = 'K08aFsn1NctLNmRcZQOivVE5rb9LZCwDiji2YG51';

  // ─── Trạng thái Điều hướng kiểu Google Maps ───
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

  // Danh sách địa điểm mẫu thực tế
  final List<SamplePlace> _samplePlaces = const [
    SamplePlace(
      id: '1',
      title: 'Cà phê Giảng - Trứng',
      categorySlug: 'an-uong',
      categoryName: 'Ẩm thực & Đồ uống',
      position: LatLng(21.0336, 105.8524),
      address: '39 Nguyễn Hữu Huân, Hoàn Kiếm, Hà Nội',
      phone: '0989 123 456',
      rating: 4.9,
      icon: LucideIcons.utensils,
      color: AppColors.catFood,
    ),
    SamplePlace(
      id: '2',
      title: 'Taxi Xanh SM Bờ Hồ',
      categorySlug: 'di-chuyen',
      categoryName: 'Di chuyển & Vận tải',
      position: LatLng(21.0265, 105.8562),
      address: 'Đinh Tiên Hoàng, Hoàn Kiếm, Hà Nội',
      phone: '1900 2088',
      rating: 4.8,
      icon: LucideIcons.car,
      color: AppColors.catTransport,
    ),
    SamplePlace(
      id: '3',
      title: 'Khách sạn Metropole',
      categorySlug: 'luu-tru',
      categoryName: 'Lưu trú & Khách sạn',
      position: LatLng(21.0252, 105.8576),
      address: '15 Ngô Quyền, Hoàn Kiếm, Hà Nội',
      phone: '024 3826 6919',
      rating: 4.9,
      icon: LucideIcons.bed,
      color: AppColors.catHotel,
    ),
    SamplePlace(
      id: '4',
      title: 'Tiệm Sửa Xe Tuấn Đạt',
      categorySlug: 'sua-chua',
      categoryName: 'Sửa chữa & Kỹ thuật',
      position: LatLng(21.0305, 105.8492),
      address: '12 Hàng Gai, Hoàn Kiếm, Hà Nội',
      phone: '0912 345 678',
      rating: 4.6,
      icon: LucideIcons.wrench,
      color: AppColors.catRepair,
    ),
    SamplePlace(
      id: '5',
      title: 'Viện Thẩm Mỹ Thu Cúc',
      categorySlug: 'lam-dep-suc-khoe',
      categoryName: 'Làm đẹp & Sức khỏe',
      position: LatLng(21.0298, 105.8584),
      address: '52 Lý Thường Kiệt, Hoàn Kiếm, Hà Nội',
      phone: '1900 1920',
      rating: 4.7,
      icon: LucideIcons.sparkles,
      color: AppColors.catBeauty,
    ),
  ];

  @override
  void initState() {
    super.initState();
    _mapController = MapController();
  }

  @override
  void dispose() {
    _simulationTimer?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  // Lọc địa điểm theo danh mục và từ khóa tìm kiếm
  List<SamplePlace> get _filteredPlaces {
    return _samplePlaces.where((p) {
      final matchCat = _selectedCategorySlug == 'all' || p.categorySlug == _selectedCategorySlug;
      final keyword = _searchController.text.trim().toLowerCase();
      final matchKeyword = keyword.isEmpty ||
          p.title.toLowerCase().contains(keyword) ||
          p.address.toLowerCase().contains(keyword);
      return matchCat && matchKeyword;
    }).toList();
  }

  // Định vị GPS hiện tại
  Future<void> _handleMyLocation() async {
    try {
      final serviceEnabled = await Geolocator.isLocationServiceEnabled();
      if (!serviceEnabled) {
        _moveToPosition(_userPosition);
        return;
      }

      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
        if (permission == LocationPermission.denied) {
          _moveToPosition(_userPosition);
          return;
        }
      }

      if (permission == LocationPermission.deniedForever) {
        _moveToPosition(_userPosition);
        return;
      }

      final position = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 5),
        ),
      );

      final newPos = LatLng(position.latitude, position.longitude);
      setState(() {
        _userPosition = newPos;
        if (!_isNavigating) {
          _vehiclePosition = newPos;
        }
      });
      _moveToPosition(newPos);
    } catch (_) {
      _moveToPosition(_userPosition);
    }
  }

  void _moveToPosition(LatLng pos, {double zoom = 16.0}) {
    _mapController.move(pos, zoom);
  }

  void _zoomIn() {
    setState(() {
      _currentZoom = (_currentZoom + 1).clamp(3.0, 19.0);
    });
    _mapController.move(_mapController.camera.center, _currentZoom);
  }

  void _zoomOut() {
    setState(() {
      _currentZoom = (_currentZoom - 1).clamp(3.0, 19.0);
    });
    _mapController.move(_mapController.camera.center, _currentZoom);
  }

  // ─── LOGIC ĐIỀU HƯỚNG DI CHUYỂN KIỂU GOOGLE MAPS ───

  /// Tính góc phương vị Bearing (độ) giữa 2 tọa độ
  double _calculateBearing(LatLng from, LatLng to) {
    final lat1 = from.latitude * (math.pi / 180);
    final lon1 = from.longitude * (math.pi / 180);
    final lat2 = to.latitude * (math.pi / 180);
    final lon2 = to.longitude * (math.pi / 180);

    final dLon = lon2 - lon1;
    final y = math.sin(dLon) * math.cos(lat2);
    final x = math.cos(lat1) * math.sin(lat2) - math.sin(lat1) * math.cos(lat2) * math.cos(dLon);

    final rad = math.atan2(y, x);
    final deg = rad * (180 / math.pi);
    return (deg + 360) % 360;
  }

  /// Tính khoảng cách Haversine (mét) giữa 2 điểm
  double _calculateDistanceMeters(LatLng p1, LatLng p2) {
    const double r = 6371000;
    final dLat = (p2.latitude - p1.latitude) * (math.pi / 180);
    final dLon = (p2.longitude - p1.longitude) * (math.pi / 180);
    final a = math.sin(dLat / 2) * math.sin(dLat / 2) +
        math.cos(p1.latitude * (math.pi / 180)) *
            math.cos(p2.latitude * (math.pi / 180)) *
            math.sin(dLon / 2) *
            math.sin(dLon / 2);
    final c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a));
    return r * c;
  }

  /// Khởi tạo tuyến đường di chuyển thực tế theo mạng lưới phố quanh Bờ Hồ Hoàn Kiếm
  void _startNavigation(SamplePlace place) {
    _simulationTimer?.cancel();

    // Sinh lộ trình di chuyển turn-by-turn với nhiều khúc rẽ thực tế
    final List<LatLng> generatedRoute = _generateStreetRoute(_userPosition, place.position);

    // Xây dựng danh sách các bước rẽ cụ thể
    final steps = _generateNavigationSteps(generatedRoute, place.title);

    // Tính tổng cự ly và thời gian ước tính (vận tốc trung bình ~30km/h trong phố)
    double totalDist = 0.0;
    for (int i = 0; i < generatedRoute.length - 1; i++) {
      totalDist += _calculateDistanceMeters(generatedRoute[i], generatedRoute[i + 1]);
    }
    final int estimatedSeconds = math.max(60, (totalDist / 8.3).round()); // 8.3 m/s ~ 30 km/h

    final initialBearing = generatedRoute.length > 1
        ? _calculateBearing(generatedRoute[0], generatedRoute[1])
        : 0.0;

    setState(() {
      _isNavigating = true;
      _isSimulatingDrive = true;
      _isFollowCamera = true;
      _selectedPlace = place;
      _routePoints = generatedRoute;
      _navigationSteps = steps;
      _currentStepIndex = 0;
      _currentRouteIndex = 0;
      _vehiclePosition = generatedRoute.first;
      _vehicleBearing = initialBearing;
      _remainingDistanceMeters = totalDist;
      _remainingDurationSeconds = estimatedSeconds;
    });

    // Xoay góc nhìn camera bám theo hướng xe và zoom cận cảnh kiểu Google Maps
    _mapController.move(_vehiclePosition, 17.5);
    _mapController.rotate(-initialBearing);

    // Bắt đầu chạy mô phỏng di chuyển mượt mà
    _startSimulatedDrive();
  }

  /// Sinh lộ trình đi qua các con phố thực tế quanh hồ Hoàn Kiếm
  List<LatLng> _generateStreetRoute(LatLng start, LatLng dest) {
    // Các ngã tư mốc thực tế quanh Bờ Hồ Hoàn Kiếm
    final waypoints = <LatLng>[
      start,
      // Điểm trên Đinh Tiên Hoàng
      const LatLng(21.0287, 105.8542),
      const LatLng(21.0298, 105.8538),
      // Ngã tư Hàng Gai - Lương Văn Can
      const LatLng(21.0312, 105.8518),
      // Cầu Gỗ - Nguyễn Hữu Huân
      const LatLng(21.0325, 105.8529),
      dest,
    ];

    // Nội suy phân đoạn đều đặn 6-8m để xe chuyển động siêu mượt
    final List<LatLng> densePoints = [];
    for (int i = 0; i < waypoints.length - 1; i++) {
      final pA = waypoints[i];
      final pB = waypoints[i + 1];
      final dist = _calculateDistanceMeters(pA, pB);
      final steps = math.max(6, (dist / 6).round());

      for (int step = 0; step < steps; step++) {
        final t = step / steps;
        densePoints.add(LatLng(
          pA.latitude + (pB.latitude - pA.latitude) * t,
          pA.longitude + (pB.longitude - pA.longitude) * t,
        ));
      }
    }
    densePoints.add(dest);
    return densePoints;
  }

  /// Tạo các chỉ dẫn rẽ chi tiết
  List<NavigationStep> _generateNavigationSteps(List<LatLng> route, String destName) {
    return [
      NavigationStep(
        location: route.first,
        instruction: 'Bắt đầu đi theo Đinh Tiên Hoàng',
        streetName: 'Đinh Tiên Hoàng',
        maneuverIcon: LucideIcons.arrow_up,
      ),
      if (route.length > 20)
        NavigationStep(
          location: route[(route.length * 0.25).round()],
          instruction: 'Rẽ trái vào Hàng Gai',
          streetName: 'Hàng Gai',
          maneuverIcon: LucideIcons.corner_up_left,
        ),
      if (route.length > 40)
        NavigationStep(
          location: route[(route.length * 0.60).round()],
          instruction: 'Rẽ phải vào Cầu Gỗ',
          streetName: 'Cầu Gỗ',
          maneuverIcon: LucideIcons.corner_up_right,
        ),
      NavigationStep(
        location: route.last,
        instruction: 'Điểm đến nằm ở bên phải',
        streetName: destName,
        maneuverIcon: LucideIcons.map_pin,
      ),
    ];
  }

  /// Chạy mô phỏng xe lăn bánh từng mét mượt mà
  void _startSimulatedDrive() {
    _simulationTimer?.cancel();
    _simulationTimer = Timer.periodic(const Duration(milliseconds: 70), (timer) {
      if (!_isNavigating || !_isSimulatingDrive) return;

      if (_currentRouteIndex >= _routePoints.length - 1) {
        // Đã hoàn thành hành trình tới đích
        timer.cancel();
        setState(() {
          _isSimulatingDrive = false;
          _remainingDistanceMeters = 0;
          _remainingDurationSeconds = 0;
        });

        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Bạn đã đến nơi: ${_selectedPlace?.title ?? ""}!'),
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

      // Cập nhật khoảng cách còn lại
      double distRemain = 0.0;
      for (int i = _currentRouteIndex; i < _routePoints.length - 1; i++) {
        distRemain += _calculateDistanceMeters(_routePoints[i], _routePoints[i + 1]);
      }
      final secRemain = math.max(0, (distRemain / 8.3).round());

      // Cập nhật bước rẽ tiếp theo
      if (_currentStepIndex < _navigationSteps.length - 1) {
        final distToNextStep = _calculateDistanceMeters(
          currentPos,
          _navigationSteps[_currentStepIndex + 1].location,
        );
        if (distToNextStep < 20.0) {
          _currentStepIndex++;
        }
      }

      setState(() {
        _vehiclePosition = currentPos;
        _vehicleBearing = newBearing;
        _remainingDistanceMeters = distRemain;
        _remainingDurationSeconds = secRemain;
      });

      // Nếu đang bật chế độ bám camera: tự động lia tâm và xoay bản đồ theo xe
      if (_isFollowCamera) {
        _mapController.move(currentPos, 17.5);
        _mapController.rotate(-newBearing);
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

  /// Bật/tắt chế độ khóa camera bám theo hướng xe
  void _toggleFollowCamera() {
    setState(() {
      _isFollowCamera = !_isFollowCamera;
    });
    if (_isFollowCamera) {
      _mapController.move(_vehiclePosition, 17.5);
      _mapController.rotate(-_vehicleBearing);
    }
  }

  /// Dừng chế độ điều hướng, khôi phục lại bản đồ phẳng bình thường
  void _stopNavigation() {
    _simulationTimer?.cancel();
    setState(() {
      _isNavigating = false;
      _isSimulatingDrive = false;
      _routePoints = [];
      _navigationSteps = [];
      _currentStepIndex = 0;
      _currentRouteIndex = 0;
    });

    // Trả bản đồ về góc hướng Bắc mặc định và góc nhìn tổng quan
    _mapController.rotate(0.0);
    _moveToPosition(_userPosition, zoom: 15.5);
  }

  @override
  Widget build(BuildContext context) {
    final currentStep = _navigationSteps.isNotEmpty && _currentStepIndex < _navigationSteps.length
        ? _navigationSteps[_currentStepIndex]
        : null;

    final distanceToNext = currentStep != null && _currentStepIndex < _navigationSteps.length - 1
        ? _calculateDistanceMeters(_vehiclePosition, _navigationSteps[_currentStepIndex + 1].location).round()
        : _remainingDistanceMeters.round();

    return Scaffold(
      body: Stack(
        children: [
          // ─── 1. Bản đồ tương tác (Flutter Map) ───
          FlutterMap(
            mapController: _mapController,
            options: MapOptions(
              initialCenter: _initialCenter,
              initialZoom: _currentZoom,
              minZoom: 4.0,
              maxZoom: 19.0,
              onTap: (tapPosition, point) {
                if (_isNavigating) return;
                if (_selectedPlace != null) {
                  setState(() => _selectedPlace = null);
                }
              },
            ),
            children: [
              // Tile Layer: Goong Map raster tiles kết hợp OSM fallback
              TileLayer(
                urlTemplate: 'https://tiles.goong.io/{z}/{x}/{y}.png?api_key=$_goongTileKey',
                fallbackUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                userAgentPackageName: 'com.loca.loca_mobile',
                maxZoom: 19,
              ),

              // Tuyến đường điều hướng (PolylineLayer)
              if (_isNavigating && _routePoints.isNotEmpty)
                PolylineLayer(
                  polylines: [
                    // Viền ngoài màu trắng tạo độ tương phản cao
                    Polyline(
                      points: _routePoints,
                      strokeWidth: 8.5,
                      color: Colors.white.withValues(alpha: 0.95),
                      strokeCap: StrokeCap.round,
                      strokeJoin: StrokeJoin.round,
                    ),
                    // Ruột tuyến đường màu xanh ngọc thương hiệu LOCA
                    Polyline(
                      points: _routePoints,
                      strokeWidth: 5.5,
                      color: AppColors.primary,
                      strokeCap: StrokeCap.round,
                      strokeJoin: StrokeJoin.round,
                    ),
                  ],
                ),

              // Marker Layer: Vị trí xe điều hướng và các điểm dịch vụ
              MarkerLayer(
                markers: [
                  // Marker người dùng / xe di chuyển
                  if (_isNavigating)
                    Marker(
                      point: _vehiclePosition,
                      width: 52,
                      height: 52,
                      alignment: Alignment.center,
                      child: NavigationVehicleMarker(bearing: _vehicleBearing),
                    )
                  else
                    Marker(
                      point: _userPosition,
                      width: 44,
                      height: 44,
                      child: const UserLocationPin(),
                    ),

                  // Ghim cơ sở dịch vụ đích đến (hoặc toàn bộ ghim khi không điều hướng)
                  ..._filteredPlaces
                      .where((place) => !_isNavigating || place.id == _selectedPlace?.id)
                      .map((place) {
                    final isSelected = _selectedPlace?.id == place.id;
                    return Marker(
                      point: place.position,
                      width: 90,
                      height: 60,
                      alignment: Alignment.topCenter,
                      child: ServiceMarkerPin(
                        title: place.title,
                        icon: place.icon,
                        color: place.color,
                        isSelected: isSelected,
                        onTap: () {
                          if (_isNavigating) return;
                          setState(() => _selectedPlace = place);
                          _moveToPosition(place.position);
                        },
                      ),
                    );
                  }),
                ],
              ),
            ],
          ),

          // ─── 2. Thanh tìm kiếm và bộ lọc trên đỉnh (Ẩn khi đang điều hướng) ───
          if (!_isNavigating)
            SafeArea(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 10, 16, 8),
                    child: MapSearchBar(
                      controller: _searchController,
                      onChanged: (_) => setState(() {}),
                      onFilterTap: () {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('Bộ lọc chi tiết đang được mở rộng'),
                            duration: Duration(seconds: 1),
                          ),
                        );
                      },
                    ),
                  ),

                  // Dải chọn danh mục nằm ngay dưới ô tìm kiếm
                  CategoryChipBar(
                    selectedSlug: _selectedCategorySlug,
                    onSelected: (slug) {
                      setState(() {
                        _selectedCategorySlug = slug;
                      });
                    },
                  ),
                ],
              ),
            ),

          // ─── 3. Thanh chỉ dẫn điều hướng trên đỉnh kiểu Google Maps (Chỉ hiện khi điều hướng) ───
          if (_isNavigating)
            SafeArea(
              child: NavigationTurnBanner(
                distanceMeters: distanceToNext,
                instruction: currentStep?.instruction ?? 'Đi thẳng theo tuyến đường',
                nextStreet: currentStep?.streetName ?? '',
                maneuverIcon: currentStep?.maneuverIcon ?? LucideIcons.arrow_up,
                isMuted: _isMuted,
                onToggleMute: () => setState(() => _isMuted = !_isMuted),
              ),
            ),

          // ─── 4. Cụm nút điều khiển nổi (Floating Controls - Ẩn khi điều hướng) ───
          if (!_isNavigating)
            Positioned(
              right: 16,
              bottom: _selectedPlace != null ? 240 : 36,
              child: FloatingMapControls(
                onMyLocationTap: _handleMyLocation,
                onZoomInTap: _zoomIn,
                onZoomOutTap: _zoomOut,
                onToggleThemeTap: widget.onToggleTheme,
                isDark: widget.isDark,
              ),
            ),

          // ─── 5. Quick Place Bottom Sheet (khi chọn địa điểm và chưa bắt đầu điều hướng) ───
          if (_selectedPlace != null && !_isNavigating)
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: QuickPlaceSheet(
                title: _selectedPlace!.title,
                categoryName: _selectedPlace!.categoryName,
                address: _selectedPlace!.address,
                phone: _selectedPlace!.phone,
                rating: _selectedPlace!.rating,
                onCloseTap: () => setState(() => _selectedPlace = null),
                onDirectionsTap: () => _startNavigation(_selectedPlace!),
                onCallTap: () {
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(
                      content: Text('Đang kết nối gọi điện: ${_selectedPlace!.phone}'),
                      duration: const Duration(seconds: 2),
                    ),
                  );
                },
              ),
            ),

          // ─── 6. Navigation Bottom HUD (Hiển thị khi đang điều hướng kiểu Google Maps) ───
          if (_isNavigating)
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: NavigationBottomHud(
                remainingSeconds: _remainingDurationSeconds,
                remainingMeters: _remainingDistanceMeters,
                destinationTitle: _selectedPlace?.title ?? 'Điểm đến',
                isSimulating: _isSimulatingDrive,
                isFollowCamera: _isFollowCamera,
                onToggleSimulation: _toggleSimulation,
                onToggleFollowCamera: _toggleFollowCamera,
                onStopNavigation: _stopNavigation,
              ),
            ),
        ],
      ),
    );
  }
}

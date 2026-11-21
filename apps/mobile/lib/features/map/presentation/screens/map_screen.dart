import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:latlong2/latlong.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../../../core/constants/app_env.dart';
import '../../../../core/constants/service_catalog.dart';
import '../../../../core/services/mobile_api_service.dart';
import '../../../../core/theme/app_layout.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../widgets/discovery_panel.dart';
import '../widgets/floating_map_controls.dart';
import '../widgets/goong_map_view.dart';
import '../widgets/map_search_bar.dart';
import '../widgets/quick_place_sheet.dart';
import '../widgets/navigation_turn_banner.dart';
import '../widgets/navigation_bottom_hud.dart';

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
  final Future<List<NearbyService>> Function()? loadServices;
  final Future<DirectionsRoute?> Function(LatLng, LatLng)? loadDirections;
  final WidgetBuilder? mapBuilder;

  const MapScreen({
    super.key,
    required this.onToggleTheme,
    required this.isDark,
    this.loadServices,
    this.loadDirections,
    this.mapBuilder,
  });

  @override
  State<MapScreen> createState() => _MapScreenState();
}

class _MapScreenState extends State<MapScreen> {
  final GlobalKey<GoongMapViewState> _goongMapKey = GlobalKey();

  // Tọa độ người dùng cố định LOCA (Đồng bộ Web Client: Ninh Kiều, Cần Thơ)
  static const LatLng _initialCenter = LatLng(10.030595, 105.768795);
  final LatLng _userPosition = _initialCenter;
  final double _currentZoom = 15.5;

  Set<String> _selectedCategories = {};
  double _radiusKm = 3;
  bool _showRadar = false, _satellite = false;
  final GlobalKey _panelKey = GlobalKey();
  final GlobalKey _mapKey = GlobalKey();
  NearbyService? _selectedService;
  final TextEditingController _searchController = TextEditingController();

  // Dữ liệu dịch vụ đồng bộ từ máy chủ API
  Future<void> _loadCategories() async {
    final data = await MobileApiService.getCategories();
    if (!mounted) return;
    setState(
      () => _catalogCategories = ServiceCatalog.fromApi([
        for (final category in data)
          {'slug': category.slug, 'name': category.name},
      ]),
    );
  }

  List<ServiceCategoryItem> _catalogCategories = [];
  List<NearbyService> _services = [];
  bool _isLoadingServices = true;

  // ─── Trạng thái Điều hướng Google Maps Navigation ───
  bool _isNavigating = false;
  bool _isSimulatingDrive = false;
  bool _isFollowCamera = true;
  bool _isLoadingRoute = false;
  String? _servicesError;
  int _servicesRequest = 0, _routeRequest = 0;
  double _traveledMeters = 0, _totalRouteMeters = 0;
  int _routeDuration = 0;
  bool _hasArrived = false;
  final Stopwatch _driveClock = Stopwatch();
  double _driveStartMeters = 0;
  List<double> _cumulativeMeters = [];
  List<double> _stepMeters = [];

  LatLng _vehiclePosition = _initialCenter;
  double _vehicleBearing = 0.0;
  List<LatLng> _routePoints = [];
  List<NavigationStep> _navigationSteps = [];
  int _currentStepIndex = 0;

  double _remainingDistanceMeters = 0.0;
  int _remainingDurationSeconds = 0;
  Timer? _simulationTimer;

  @override
  void initState() {
    super.initState();
    _fetchServerServices();
    unawaited(_loadCategories());
  }

  @override
  void dispose() {
    _simulationTimer?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  /// Tải danh sách dịch vụ thực tế từ API Backend Server
  Future<void> _fetchServerServices() async {
    final request = ++_servicesRequest;
    setState(() {
      _isLoadingServices = true;
      _servicesError = null;
    });
    try {
      final items =
          await (widget.loadServices?.call() ??
              MobileApiService.getNearbyServices(
                lat: _userPosition.latitude,
                lng: _userPosition.longitude,
                radius: _radiusKm,
              ));
      if (!mounted || request != _servicesRequest) return;
      items.sort(
        (a, b) => (a.distanceMeters ?? double.infinity).compareTo(
          b.distanceMeters ?? double.infinity,
        ),
      );
      setState(() {
        _services = items;
        _isLoadingServices = false;
      });
    } catch (_) {
      if (!mounted || request != _servicesRequest) return;
      setState(() {
        _isLoadingServices = false;
        _servicesError = 'Không tải được dịch vụ. Chạm tải lại để thử lại.';
      });
    }
  }

  /// Lọc danh sách dịch vụ theo từ khóa tìm kiếm và danh mục
  List<NearbyService> get _filteredServices {
    return _services.where((item) {
      final matchCategory =
          _selectedCategories.isEmpty ||
          _selectedCategories.any(
            (slug) =>
                item.categorySlug == slug ||
                (item.categorySlug?.startsWith('$slug-') ?? false),
          );
      final inRadius =
          _calculateDistanceMeters(
            _userPosition,
            LatLng(item.latitude, item.longitude),
          ) <=
          _radiusKm * 1000;
      final query = _searchController.text.trim().toLowerCase();
      final matchQuery =
          query.isEmpty ||
          item.name.toLowerCase().contains(query) ||
          item.address.toLowerCase().contains(query);

      return matchCategory && matchQuery && inRadius;
    }).toList();
  }

  /// Tính góc xoay (bearing/heading) giữa 2 tọa độ (0° - 360°)
  double _calculateBearing(LatLng start, LatLng end) {
    final lat1 = start.latitude * (math.pi / 180.0);
    final lon1 = start.longitude * (math.pi / 180.0);
    final lat2 = end.latitude * (math.pi / 180.0);
    final lon2 = end.longitude * (math.pi / 180.0);

    final dLon = lon2 - lon1;
    final y = math.sin(dLon) * math.cos(lat2);
    final x =
        math.cos(lat1) * math.sin(lat2) -
        math.sin(lat1) * math.cos(lat2) * math.cos(dLon);

    final radians = math.atan2(y, x);
    return (radians * (180.0 / math.pi) + 360.0) % 360.0;
  }

  /// Tính khoảng cách Haversine giữa 2 tọa độ (mét)
  double _calculateDistanceMeters(LatLng p1, LatLng p2) {
    const r = 6371000.0;
    final dLat = (p2.latitude - p1.latitude) * (math.pi / 180.0);
    final dLon = (p2.longitude - p1.longitude) * (math.pi / 180.0);

    final a =
        math.sin(dLat / 2) * math.sin(dLat / 2) +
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

    if (_isLoadingRoute) return;
    final request = ++_routeRequest;
    FocusScope.of(context).unfocus();
    setState(() => _isLoadingRoute = true);
    final routeData =
        await (widget.loadDirections?.call(_userPosition, destLatLng) ??
            MobileApiService.getDirections(
              origin: _userPosition,
              destination: destLatLng,
            ));
    if (!mounted ||
        request != _routeRequest ||
        _selectedService?.id != destService.id) {
      return;
    }
    setState(() => _isLoadingRoute = false);
    if (routeData == null || routeData.points.length < 2) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Chưa tìm được tuyến đường. Vui lòng thử lại sau.'),
        ),
      );
      return;
    }
    final route = routeData.points;
    final cumulative = <double>[0];
    for (int i = 1; i < route.length; i++) {
      cumulative.add(
        cumulative.last + _calculateDistanceMeters(route[i - 1], route[i]),
      );
    }
    final steps = routeData.steps
        .map(
          (step) => NavigationStep(
            location: step.location,
            instruction: step.instruction,
            streetName: '',
            maneuverIcon: step.maneuver.contains('left')
                ? LucideIcons.corner_up_left
                : step.maneuver.contains('right')
                ? LucideIcons.corner_up_right
                : LucideIcons.arrow_up,
          ),
        )
        .toList();
    steps.add(
      NavigationStep(
        location: route.last,
        instruction: 'Đến ${destService.name}',
        streetName: '',
        maneuverIcon: LucideIcons.map_pin,
      ),
    );
    final stepMeters = <double>[];
    int searchFrom = 0;
    for (final step in steps) {
      int closest = searchFrom;
      double nearest = double.infinity;
      for (int i = searchFrom; i < route.length; i++) {
        final distance = _calculateDistanceMeters(step.location, route[i]);
        if (distance < nearest) {
          nearest = distance;
          closest = i;
        }
      }
      stepMeters.add(cumulative[closest]);
      searchFrom = closest;
    }
    setState(() {
      _isNavigating = true;
      _isSimulatingDrive = false;
      _hasArrived = false;
      _isFollowCamera = false;
      _routePoints = route;
      _cumulativeMeters = cumulative;
      _stepMeters = stepMeters;
      _navigationSteps = steps;
      _currentStepIndex = steps.length > 1 ? 1 : 0;
      _traveledMeters = 0;
      _totalRouteMeters = cumulative.last;
      _routeDuration = routeData.durationSeconds;
      _vehiclePosition = route.first;
      _vehicleBearing = _calculateBearing(route[0], route[1]);
      _remainingDistanceMeters = _totalRouteMeters;
      _remainingDurationSeconds = _routeDuration;
    });
    _fitNavigationBounds(route);
  }

  /// Căn góc nhìn bản đồ bao trọn tuyến đường điều hướng chuẩn Web
  void _fitNavigationBounds(List<LatLng> points) {
    _goongMapKey.currentState?.fitRoute(points);
  }

  // Di chuyển theo mét/giây, độc lập với mật độ điểm của polyline.
  void _startSimulatedDrive() {
    _simulationTimer?.cancel();
    _driveStartMeters = _traveledMeters;
    _driveClock.reset();
    _driveClock.start();
    _simulationTimer = Timer.periodic(const Duration(milliseconds: 50), (
      timer,
    ) {
      if (!mounted || !_isNavigating || !_isSimulatingDrive) {
        timer.cancel();
        return;
      }
      final traveled = math.min(
        _totalRouteMeters,
        _driveStartMeters + _driveClock.elapsedMilliseconds / 1000 * 8.3,
      );
      int index = 0;
      while (index < _routePoints.length - 2 &&
          _cumulativeMeters[index + 1] <= traveled) {
        index++;
      }
      final length = _cumulativeMeters[index + 1] - _cumulativeMeters[index];
      final t = length <= 0
          ? 1.0
          : ((traveled - _cumulativeMeters[index]) / length).clamp(0.0, 1.0);
      final a = _routePoints[index], b = _routePoints[index + 1];
      final position = LatLng(
        a.latitude + (b.latitude - a.latitude) * t,
        a.longitude + (b.longitude - a.longitude) * t,
      );
      final arrived = traveled >= _totalRouteMeters;
      // Chuyển bước theo tiến trình, kể cả khi một nhịp vượt qua vị trí rẽ.
      while (_currentStepIndex < _navigationSteps.length - 1) {
        if (traveled + 8 < _stepMeters[_currentStepIndex]) break;
        _currentStepIndex++;
      }
      setState(() {
        _traveledMeters = traveled;
        _vehiclePosition = position;
        _vehicleBearing = _calculateBearing(a, b);
        _remainingDistanceMeters = math.max(0, _totalRouteMeters - traveled);
        _remainingDurationSeconds = _totalRouteMeters == 0
            ? 0
            : (_routeDuration * _remainingDistanceMeters / _totalRouteMeters)
                  .ceil();
        _hasArrived = arrived;
        if (arrived) _isSimulatingDrive = false;
      });
      if (_isFollowCamera) {
        _goongMapKey.currentState?.animateTo(position, 16.5);
      }
      if (arrived) {
        timer.cancel();
        _driveClock.stop();
      }
    });
  }

  /// Tạm dừng hoặc tiếp tục chạy mô phỏng
  void _toggleSimulation() {
    if (_hasArrived || _routePoints.length < 2) return;
    setState(() {
      _isSimulatingDrive = !_isSimulatingDrive;
    });
    if (_isSimulatingDrive) {
      _startSimulatedDrive();
    } else {
      _simulationTimer?.cancel();
      _driveClock.stop();
    }
  }

  /// Bật/tắt chế độ camera bám xe và đưa về tâm xe
  void _toggleFollowCamera() {
    setState(() {
      _isFollowCamera = !_isFollowCamera;
    });
    if (_isFollowCamera) {
      _goongMapKey.currentState?.animateTo(_vehiclePosition, 16.5);
    } else {
      _fitNavigationBounds(_routePoints);
    }
  }

  /// Dừng chế độ điều hướng và quay về bản đồ khám phá bình thường
  void _stopNavigation() {
    _simulationTimer?.cancel();
    _driveClock.stop();
    setState(() {
      _isNavigating = false;
      _isSimulatingDrive = false;
      _routePoints = [];
      _navigationSteps = [];
    });

    _goongMapKey.currentState?.animateTo(_userPosition, 15.5);
  }

  void _animateCamera(
    LatLng target,
    double zoom, {
    Offset offset = Offset.zero,
  }) {
    _goongMapKey.currentState?.animateTo(target, zoom, offset: offset);
  }

  void _selectService(NearbyService service) {
    FocusScope.of(context).unfocus();
    setState(() {
      _selectedService = service;
      _isLoadingRoute = false;
      _routeRequest++;
    });
    // Wait until AnimatedSwitcher has removed the discovery panel. Measuring
    // during its transition can return the outgoing panel's bounds and leave
    // the selected marker underneath the incoming detail sheet.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || _selectedService?.id != service.id) return;
      final map = _mapKey.currentContext?.findRenderObject() as RenderBox?;
      final mapHeight = map?.size.height ?? MediaQuery.of(context).size.height;

      // Cấu hình vị trí Marker theo tỷ lệ chiều cao màn hình:
      // - 0.48: Dời thêm 10% xuống thấp hơn nữa, định vị sát ngay trên mép Card chi tiết
      const targetRatio = 0.48;
      final targetY = mapHeight * targetRatio;

      // Tính offset lệch so với tâm màn hình (mapHeight / 2)
      final offset = Offset(0, targetY - mapHeight / 2.0);

      _animateCamera(
        LatLng(service.latitude, service.longitude),
        16,
        offset: offset,
      );
    });
  }

  void _recenterUser() {
    _animateCamera(_userPosition, 16);
  }

  @override
  Widget build(BuildContext context) {
    final activeStep =
        _navigationSteps.isNotEmpty &&
            _currentStepIndex < _navigationSteps.length
        ? _navigationSteps[_currentStepIndex]
        : null;

    final double distToNextManeuver = activeStep != null && _isNavigating
        ? math.max(0, _stepMeters[_currentStepIndex] - _traveledMeters)
        : 0;

    return PopScope(
      canPop:
          !_isNavigating &&
          _selectedService == null &&
          _searchController.text.isEmpty,
      onPopInvokedWithResult: (didPop, result) {
        if (didPop) return;
        if (_isNavigating) {
          _stopNavigation();
        } else {
          setState(() {
            _selectedService = null;
            _routeRequest++;
            _isLoadingRoute = false;
            _searchController.clear();
          });
        }
      },
      child: Scaffold(
        body: Stack(
          children: [
            RepaintBoundary(
              key: _mapKey,
              child:
                  widget.mapBuilder?.call(context) ??
                  GoongMapView(
                    key: _goongMapKey,
                    styleUrl: AppEnv.goongStyleUrl(
                      dark: widget.isDark,
                      satellite: _satellite,
                    ),
                    initialCenter: _initialCenter,
                    initialZoom: _currentZoom,
                    userPosition: _userPosition,
                    services: _filteredServices,
                    selectedService: _selectedService,
                    showRadar: _showRadar,
                    radiusKm: _radiusKm,
                    isNavigating: _isNavigating,
                    vehiclePosition: _vehiclePosition,
                    vehicleBearing: _vehicleBearing,
                    routePoints: _routePoints,
                    onServiceTap: (service) {
                      if (!_isNavigating) _selectService(service);
                    },
                    onGesture: () {
                      if (_isFollowCamera && _isNavigating) {
                        setState(() => _isFollowCamera = false);
                      }
                    },
                    onMapTap: () {
                      if (_isNavigating || _selectedService == null) return;
                      setState(() {
                        _selectedService = null;
                        _routeRequest++;
                        _isLoadingRoute = false;
                      });
                    },
                  ),
            ),
            // Bố cục responsive: bản đồ là nền, các panel luôn trong safe area.
            SafeArea(
              child: LayoutBuilder(
                builder: (context, constraints) {
                  final compact = constraints.maxHeight < 580;
                  final panelWidth = math.min(
                    AppLayout.panelWidth,
                    constraints.maxWidth - AppLayout.xxl,
                  );
                  return Stack(
                    children: [
                      Positioned(
                        top: AppLayout.lg,
                        left: AppLayout.lg,
                        right: AppLayout.lg,
                        child: Align(
                          alignment: Alignment.topLeft,
                          child: SizedBox(
                            width: panelWidth,
                            child: AnimatedSwitcher(
                              duration: AppLayout.duration(context),
                              child: _isNavigating
                                  ? NavigationTurnBanner(
                                      key: const ValueKey('turn'),
                                      instruction: _hasArrived
                                          ? 'Bạn đã đến điểm đến'
                                          : activeStep?.instruction ??
                                                'Đi theo tuyến đường',
                                      nextStreet: '',
                                      distanceMeters: distToNextManeuver
                                          .round(),
                                      maneuverIcon: _hasArrived
                                          ? LucideIcons.flag
                                          : activeStep?.maneuverIcon ??
                                                LucideIcons.arrow_up,
                                    )
                                  : MapSearchBar(
                                      categories: _catalogCategories,
                                      key: const ValueKey('search'),
                                      controller: _searchController,
                                      onChanged: (_) => setState(() {}),
                                      selectedCategories: _selectedCategories,
                                      onCategoriesChanged: (value) =>
                                          setState(() {
                                            _selectedCategories = value;
                                            _selectedService = null;
                                            _routeRequest++;
                                            _isLoadingRoute = false;
                                          }),
                                    ),
                            ),
                          ),
                        ),
                      ),
                      if (!_isNavigating &&
                          !compact &&
                          _selectedService == null)
                        Positioned(
                          right: AppLayout.lg,
                          bottom: 216,
                          child: FloatingMapControls(
                            onZoomInTap: () =>
                                _goongMapKey.currentState?.zoomBy(1),
                            onZoomOutTap: () =>
                                _goongMapKey.currentState?.zoomBy(-1),
                            onMyLocationTap: _recenterUser,
                            onToggleThemeTap: widget.onToggleTheme,
                            isDark: widget.isDark,
                            radiusKm: _radiusKm,
                            showRadar: _showRadar,
                            satellite: _satellite,
                            onRadarChanged: (value) =>
                                setState(() => _showRadar = value),
                            onRadiusChanged: (value) {
                              setState(() {
                                _radiusKm = value;
                                _showRadar = true;
                              });
                              _animateCamera(
                                _userPosition,
                                (14 - math.log(value) / math.ln2).clamp(
                                  8.0,
                                  17.0,
                                ),
                              );
                              _fetchServerServices();
                            },
                            onSatelliteChanged: (value) =>
                                setState(() => _satellite = value),
                          ),
                        ),
                      Positioned(
                        left: AppLayout.lg,
                        right: AppLayout.lg,
                        bottom: AppLayout.lg,
                        child: Align(
                          alignment: Alignment.bottomLeft,
                          child: SizedBox(
                            width: panelWidth,
                            child: ConstrainedBox(
                              key: _panelKey,
                              constraints: BoxConstraints(
                                maxHeight:
                                    constraints.maxHeight *
                                    (compact ? 0.48 : 0.58),
                              ),
                              child: SingleChildScrollView(
                                child: AnimatedSwitcher(
                                  duration: AppLayout.duration(context),
                                  switchInCurve: Curves.easeOutCubic,
                                  transitionBuilder: (child, animation) =>
                                      FadeTransition(
                                        opacity: animation,
                                        child: SlideTransition(
                                          position: Tween<Offset>(
                                            begin:
                                                MediaQuery.disableAnimationsOf(
                                                  context,
                                                )
                                                ? Offset.zero
                                                : const Offset(0, 0.06),
                                            end: Offset.zero,
                                          ).animate(animation),
                                          child: child,
                                        ),
                                      ),
                                  child: _isNavigating
                                      ? NavigationBottomHud(
                                          key: const ValueKey('navigation'),
                                          destinationTitle:
                                              _selectedService?.name ??
                                              'Điểm đến',
                                          remainingMeters:
                                              _remainingDistanceMeters,
                                          remainingSeconds:
                                              _remainingDurationSeconds,
                                          isSimulating: _isSimulatingDrive,
                                          isFollowCamera: _isFollowCamera,
                                          hasArrived: _hasArrived,
                                          progress: _totalRouteMeters == 0
                                              ? 0
                                              : _traveledMeters /
                                                    _totalRouteMeters,
                                          onToggleSimulation: _toggleSimulation,
                                          onToggleFollowCamera:
                                              _toggleFollowCamera,
                                          onStopNavigation: _stopNavigation,
                                        )
                                      : _selectedService != null
                                      ? QuickPlaceSheet(
                                          key: ValueKey(_selectedService!.id),
                                          service: _selectedService!,
                                          isLoading: _isLoadingRoute,
                                          onDirectionsTap: () =>
                                              _startNavigation(
                                                _selectedService!,
                                              ),
                                          onCallTap: () => showModalBottomSheet<void>(
                                            context: context,
                                            showDragHandle: true,
                                            builder: (context) => SafeArea(
                                              child: Padding(
                                                padding: const EdgeInsets.all(
                                                  AppLayout.xl,
                                                ),
                                                child: Column(
                                                  mainAxisSize:
                                                      MainAxisSize.min,
                                                  children: [
                                                    Text(
                                                      'Liên hệ dịch vụ',
                                                      style:
                                                          AppTextStyles.heading(),
                                                    ),
                                                    const SizedBox(
                                                      height: AppLayout.lg,
                                                    ),
                                                    SelectableText(
                                                      _selectedService?.phone ??
                                                          '',
                                                      style:
                                                          AppTextStyles.title(),
                                                    ),
                                                    const SizedBox(
                                                      height: AppLayout.lg,
                                                    ),
                                                    const Text(
                                                      'Chọn số điện thoại để sao chép và gọi.',
                                                    ),
                                                  ],
                                                ),
                                              ),
                                            ),
                                          ),
                                          onCloseTap: () => setState(() {
                                            _selectedService = null;
                                            _routeRequest++;
                                            _isLoadingRoute = false;
                                          }),
                                        )
                                      : DiscoveryPanel(
                                          key: const ValueKey('discovery'),
                                          services: _filteredServices,
                                          isLoading: _isLoadingServices,
                                          error: _servicesError,
                                          onRetry: _fetchServerServices,
                                          onSelect: _selectService,
                                        ),
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                    ],
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}

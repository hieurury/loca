import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';

import '../../core/constants/app_env.dart';
import '../../core/services/mobile_api_service.dart';
import '../../core/theme/app_layout.dart';
import 'tourism_panel.dart';
import 'location_config.dart';
import 'preorder_panel.dart';
import 'delivery_panel.dart';
import 'location_picker.dart';
import 'detail_sections.dart';
import 'delivery_tariff_editor.dart';
import 'account_screen.dart';
import 'self_location_sheet.dart';
import 'service_profile_screen.dart';
import '../map/presentation/widgets/goong_map_view.dart';
import '../map/presentation/widgets/near_approach_card.dart';
import 'map_workspace_chrome.dart';
import '../../core/services/mobile_error.dart';
import 'workspace_api.dart';
import 'booking_push_client.dart';
import 'login_sheet.dart';
import 'connection_sheet.dart';
import '../../core/constants/service_catalog.dart';
import 'request_card.dart';
import 'connection_feedback.dart';
import 'radar_results.dart';
import 'service_reviews.dart';
import 'service_detail_panel.dart';
import '../ai/ai_models.dart';
import '../ai/ai_api_service.dart';
import '../ai/ai_assistant_sheet.dart';
import '../ai/tour_plans_sheet.dart';

String? extractReverseAddress(dynamic data) {
  if (data is! Map) return null;
  final direct = data['address']?.toString().trim();
  if (direct != null && direct.isNotEmpty) return direct;
  final results = data['results'] as List?;
  final fallback = results?.firstOrNull?['formatted_address']
      ?.toString()
      .trim();
  return fallback != null && fallback.isNotEmpty ? fallback : null;
}

class MobileWorkspace extends StatefulWidget {
  final bool isDark;
  final VoidCallback onToggleTheme;
  final WidgetBuilder? mapBuilder;
  final WorkspaceApi? api;
  const MobileWorkspace({
    super.key,
    required this.isDark,
    required this.onToggleTheme,
    this.mapBuilder,
    this.api,
  });
  @override
  State<MobileWorkspace> createState() => _MobileWorkspaceState();
}

class _MobileWorkspaceState extends State<MobileWorkspace>
    with WidgetsBindingObserver {
  late final _api = widget.api ?? WorkspaceApi();
  late final AiApiService _aiApi = AiApiService(_api);
  final AiAssistantController _aiController = AiAssistantController();
  bool _aiOpen = false;
  bool _toursOpen = false;
  bool _aiMapStageActive = false;
  String? _aiMapStageLabel;
  List<NearbyService> _aiStagedMarkers = [];
  List<List<LatLng>> _aiTourRouteLegs = [];
  Map<String, String>? _pushLaunch;
  String? _notificationRequestId;
  bool _deliveryOpensChat = false;
  List<Map<String, String>> _mobileNotices = [];
  int _notificationOpenCount = 0;
  final _scaffold = GlobalKey<ScaffoldState>();
  bool _exploreOpen = false;
  String? _locationActor;
  Json? _resolvedLocation;
  int _locationRead = 0;
  bool _savingLocation = false;
  DateTime? _lastLocationUpload;
  bool get _hasLocation => _resolvedLocation != null;
  bool get _gps => _resolvedLocation?['source'] == 'gps';
  bool get _navigationPositionValid =>
      _gps ||
      (_resolvedLocation?['source'] == 'admin_simulation' &&
          _resolvedLocation?['navigationEligible'] == true);
  bool get _needsFreshNavigationGps {
    if (_routeEndpoints?.origin.isUser != true ||
        _resolvedLocation?['source'] == 'admin_simulation') {
      return false;
    }
    if (_gpsStream == null) return true;
    final acc = (_resolvedLocation?['accuracy'] as num?)?.toDouble();
    final cap = (_resolvedLocation?['capturedAt'] as num?)?.toInt();
    if (!_gps || acc == null || !acc.isFinite || acc > 20 || cap == null) {
      return true;
    }
    return DateTime.now().millisecondsSinceEpoch - cap >= 45000;
  }
  int _tourismVersion = 0;

  void _resetLocationActor() {
    final id = _api.user?['id'] as String?;
    if (_locationActor == (id ?? 'guest')) return;
    _locationActor = id ?? 'guest';
    _locationRead++;
    _lastLocationUpload = null;
    unawaited(_gpsStream?.cancel());
    _gpsStream = null;
    final point = id == null ? WorkspaceLocationConfig.forActor(null) : null;
    _resolvedLocation = point == null
        ? null
        : {
            'lat': point.latitude,
            'lng': point.longitude,
            'source': 'simulation',
          };
    _position = point ?? const LatLng(10.030595, 105.768795);
    _moving = false;
    _bearing = 0;
    _sharing = false;
    _clearDirections();
  }

  void _applyLocation(Json? sample, {bool center = false, Position? device}) {
    final previous = _position;
    final hadLocation = _hasLocation;
    final point = sample == null ? null : deliveryPoint(sample);
    setState(() {
      _resolvedLocation = point == null ? null : sample;
      if (point != null) _position = point;
      if (!_gps) {
        _moving = false;
        _bearing = 0;
      } else if (device != null) {
        _moving = device.speed.isFinite && device.speed > 1;
        _bearing = device.heading.isFinite ? device.heading : 0;
      }
    });
    if (point != null && (center || !hadLocation)) {
      _map.currentState?.animateTo(point, 16);
    }
    if (previous != _position) {
      unawaited(_loadTourism());
      unawaited(_loadNearby(force: true));
    }
    final endpoints = _routeEndpoints;
    if (endpoints?.origin.isUser == true) {
      final destination = _directionTarget ?? endpoints!.destination;
      if (point == null) {
        setState(_clearDirections);
      } else if (const Distance().as(
            LengthUnit.Meter,
            endpoints!.origin.position,
            point,
          ) >=
          15) {
        if (const Distance(roundResult: false)(point, destination.position) >=
            100) {
          unawaited(
            _drawRoute(
              point,
              destination.position,
              vehicle: _navVehicle,
              startsAtUser: true,
              originLabel: endpoints.origin.label,
              destinationLabel: endpoints.destination.label,
              serviceId: _directionServiceId,
            ),
          );
        }
      }
    }
  }

  Future<void> _syncAccountLocation() async {
    if (!_api.authenticated || _savingLocation) return;
    final revision = ++_locationRead;
    try {
      final data = await _api.call('/auth/me/location');
      if (mounted && revision == _locationRead) {
        _applyLocation(data['location'] as Json?);
      }
    } catch (_) {
      // A failed lookup must not replace a recently confirmed position.
    }
  }

  final _map = GlobalKey<GoongMapViewState>();
  final _search = TextEditingController();
  LatLng _position = const LatLng(10.030595, 105.768795);
  List<NearbyService> _services = [];
  List<TourismPlace> _places = [];
  TourismPlace? _place;
  String _layer = 'both';
  String? _tourismCategory;
  String? _tourismError;
  bool _tourismLoading = true;
  List<ServiceCategoryItem> _catalogCategories = [];
  String? _categoryError;
  String _requestPointLabel = 'Điểm đón';
  Json _snapshot = {};
  List<Json> _preorders = [];
  String? _preorderError;
  NearbyService? _selected;
  String? _visibleServingRouteId;
  String? _liveAddress;
  final Map<String, String> _addressCache = {};
  Set<String> _categories = {};
  double _radius = 3;
  bool _nearbyLoading = true;
  bool _requests = false,
      _busy = false,
      _polling = false,
      _foreground = true,
      _sharing = false;
  String? _error, _nearbyError;
  Json? _focused;
  bool _restored = false;
  bool _moving = false;
  double _bearing = 0;
  bool _locating = false;
  bool _nearNavigation = false;
  bool _deliveryOpen = false, _routeSelected = false;
  String? _deliveryServiceId,
      _deliveryName,
      _deliverySessionId,
      _linkedPreorderId,
      _deliveryInitialSummary,
      _deliveryInitialPickupAddress;
  LatLng? _deliveryPickup, _deliveryDropoff, _seedPickup, _seedDropoff;
  List<DirectionsRoute> _deliveryRoutes = [];
  GlobalKey<DeliveryPanelState> _deliveryPanelKey =
      GlobalKey<DeliveryPanelState>();
  List<LatLng> _selectedRoutePoints = [];
  DirectionsRoute? _route;
  ({RouteMapPoint origin, RouteMapPoint destination})? _routeEndpoints;
  String? _directionServiceId;
  DateTime? _nearbyAt;
  RouteMapPoint? get _directionTarget {
    final endpoint = _routeEndpoints?.destination;
    final service = _services
        .where((s) => s.id == _directionServiceId)
        .firstOrNull;
    if (endpoint == null || service == null) return endpoint;
    return RouteMapPoint(
      LatLng(service.latitude, service.longitude),
      endpoint.label,
    );
  }

  LatLng? _requestPickup, _requestDestination;
  static const _requestSheetFraction = .5;
  bool _loadingRoute = false;
  String _navVehicle = 'bike';
  DateTime? _lastServiceRerouteAt;
  static const _externalLinks = MethodChannel('loca/external-links');
  Timer? _poll, _onlinePoll, _nearbyPoll;
  StreamSubscription<Position>? _gpsStream;
  DateTime _lastPublished = DateTime.fromMillisecondsSinceEpoch(0);
  DateTime? _lastLiveAddressLookup;
  int _nearbyVersion = 0, _routeVersion = 0;
  bool _nearbyPolling = false;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _api.onSessionExpired = () {
      if (!mounted) return;
      Navigator.of(context).popUntil((route) => route.isFirst);
      setState(() {
        _locationActor = null;
        _resetLocationActor();
        _snapshot = {};
        _preorders = [];
        _preorderError = null;
        _restored = false;
        _requests = false;
        _sharing = false;
        _route = null;
        _focused = null;
        _pushLaunch = null;
        _notificationRequestId = null;
        _deliveryOpensChat = false;
        _mobileNotices = [];
        _deliverySessionId = null;
        _deliveryOpen = false;
      });
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'),
          behavior: SnackBarBehavior.floating,
        ),
      );
    };
    BookingPushClient.listen(
      () => unawaited(_openPushRequest()),
      () => unawaited(_refreshMobileNotices()),
    );
    unawaited(_openPushRequest());
    unawaited(_refreshMobileNotices());
    _resetLocationActor();
    unawaited(_loadNearby());
    _load();
    _loadTourism();
    unawaited(_loadCatalog());
    _nearbyPoll = Timer.periodic(const Duration(seconds: 3), (_) {
      if (_foreground && _layer != 'tourism') unawaited(_loadNearby());
    });
    _onlinePoll = Timer.periodic(const Duration(seconds: 20), (_) {
      // Keep presence while the runtime is alive, including background execution.
      _api.maintainOnlinePresence();
    });
    _poll = Timer.periodic(const Duration(seconds: 5), (_) {
      if (_foreground) {
        _load();
        unawaited(_refreshMobileNotices());
        _publishPosition();
      }
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    BookingPushClient.listen(null, null);
    _poll?.cancel();
    _onlinePoll?.cancel();
    _nearbyPoll?.cancel();
    _gpsStream?.cancel();
    _aiController.dispose();
    _api.dispose();
    _search.dispose();
    super.dispose();
  }

  void _openAiAssistant() {
    setState(() {
      _aiOpen = true;
      _toursOpen = false;
      _exploreOpen = false;
      _requests = false;
      _place = null;
      _selected = null;
      _deliveryOpen = false;
    });
  }

  void _openTourPlans() {
    setState(() {
      _toursOpen = true;
      _aiOpen = false;
      _exploreOpen = false;
      _requests = false;
      _place = null;
      _selected = null;
      _deliveryOpen = false;
    });
  }

  void _exitAiMapStage() {
    setState(() {
      _aiMapStageActive = false;
      _aiMapStageLabel = null;
      _aiStagedMarkers = [];
      _aiTourRouteLegs = [];
      _visibleServingRouteId = null;
    });
  }

  NearbyService? _resolveOrBuildMarker({
    required String id,
    required String entityType,
    required String name,
    LatLng? coordinates,
    String? address,
    String? categoryName,
    String? thumbnailUrl,
  }) {
    if (entityType == 'tourism') {
      final place = _places.where((p) => p.marker.id == id).firstOrNull;
      if (place != null) return place.marker;
    } else {
      final svc = _services.where((s) => s.id == id).firstOrNull;
      if (svc != null) return svc;
    }
    if (coordinates == null) return null;
    return NearbyService(
      id: id,
      name: name,
      address: address ?? '',
      latitude: coordinates.latitude,
      longitude: coordinates.longitude,
      categoryName: categoryName ??
          (entityType == 'tourism' ? 'Du lịch' : 'Dịch vụ'),
      avatarUrl: _aiApi.resolveMediaUrl(thumbnailUrl),
      operatingStatus: 'AVAILABLE',
      isMobile: false,
    );
  }

  Future<void> _handleAiCoordinateMap(AiStructuredPayload payload) async {
    if (!mounted) return;
    // 1. Tour itinerary takes priority
    if (payload.tourDraft != null && payload.tourDraft!.totalStops > 0) {
      _previewTourOnMap(payload.tourDraft!, fromAi: true);
      return;
    }

    // 2. Explicit show_service_route action (only emitted when user asked)
    final routeAction = payload.actions
        .where(
          (a) =>
              a.type == 'show_service_route' &&
              (a.serviceId ?? a.entityId) != null,
        )
        .firstOrNull;
    if (routeAction != null) {
      final targetId = routeAction.serviceId ?? routeAction.entityId!;
      NearbyService? target = _services
          .where((s) => s.id == targetId)
          .firstOrNull;
      if (target == null) {
        try {
          final raw = await _api.call('/services/$targetId');
          if (raw is Map<String, dynamic>) {
            target = NearbyService.fromJson(raw);
          }
        } catch (_) {}
      }
      if (!mounted) return;
      if (target != null && target.servingRoute.isNotEmpty) {
        setState(() {
          _clearDirections();
          _selected = target;
          _place = null;
          _visibleServingRouteId = target!.id;
          _aiMapStageActive = true;
          _aiMapStageLabel = 'Tuyến ${target.name}';
          _aiStagedMarkers = [target];
          _aiTourRouteLegs = [];
        });
        _map.currentState?.fitRoute(
          target.servingRoute,
          frameEndpoints: true,
        );
        return;
      }
    }

    // 3. Pin focused entity or references
    final staged = <NearbyService>[];
    final seenIds = <String>{};
    if (payload.focusedEntity != null) {
      final f = payload.focusedEntity!;
      final m = _resolveOrBuildMarker(
        id: f.id,
        entityType: f.entityType,
        name: f.name,
        coordinates: f.coordinates,
        address: f.address,
        categoryName: f.categoryName,
        thumbnailUrl: f.thumbnailUrl,
      );
      if (m != null && seenIds.add(m.id)) staged.add(m);
    }
    for (final ref in payload.references) {
      if (seenIds.contains(ref.id)) continue;
      final m = _resolveOrBuildMarker(
        id: ref.id,
        entityType: ref.entityType,
        name: ref.name,
        coordinates: ref.coordinates,
        address: ref.address,
        categoryName: ref.categoryName,
        thumbnailUrl: ref.thumbnailUrl,
      );
      if (m != null && seenIds.add(m.id)) staged.add(m);
    }

    if (staged.isEmpty) return;
    setState(() {
      _aiMapStageActive = true;
      _aiMapStageLabel = staged.length == 1
          ? staged.first.name
          : '${staged.length} điểm gợi ý';
      _aiStagedMarkers = staged;
      _aiTourRouteLegs = [];
    });

    final pts = staged.map((m) => LatLng(m.latitude, m.longitude)).toList();
    if (pts.length == 1) {
      _map.currentState?.animateTo(pts.first, 15.8);
    } else {
      _map.currentState?.fitRoute(pts, topInset: 136);
    }
  }

  void _previewTourOnMap(
    AiTourDraft draft, {
    int? dayNumber,
    String? period,
    bool fromAi = false,
  }) {
    final stops = <AiItineraryStop>[];
    for (final d in draft.days) {
      if (dayNumber != null && dayNumber > 0 && d.day != dayNumber) continue;
      for (final s in d.stops) {
        if (period != null && period.isNotEmpty && s.period != period) continue;
        if (s.coordinates != null) stops.add(s);
      }
    }

    if (stops.isEmpty) return;
    final markers = <NearbyService>[];
    final seen = <String>{};
    final pts = <LatLng>[];
    for (final s in stops) {
      pts.add(s.coordinates!);
      if (seen.add(s.entityId)) {
        final m = _resolveOrBuildMarker(
          id: s.entityId,
          entityType: s.entityType,
          name: s.name,
          coordinates: s.coordinates,
          address: s.address,
          categoryName: s.categoryName,
          thumbnailUrl: s.thumbnailUrl,
        );
        if (m != null) markers.add(m);
      }
    }

    final legs = <List<LatLng>>[];
    for (var i = 0; i < pts.length - 1; i++) {
      legs.add([pts[i], pts[i + 1]]);
    }

    setState(() {
      _clearDirections();
      _aiMapStageActive = true;
      _aiMapStageLabel = dayNumber != null && dayNumber > 0
          ? '${draft.title} · Ngày $dayNumber'
          : draft.title;
      _aiStagedMarkers = markers;
      _aiTourRouteLegs = legs;
    });

    if (pts.length == 1) {
      _map.currentState?.animateTo(pts.first, 15.5);
    } else {
      _map.currentState?.fitRoute(pts, topInset: 136);
    }
  }

  Future<void> _openAiReferenceDetail(AiReferenceItem ref) async {
    setState(() {
      _aiOpen = false;
      _toursOpen = false;
    });
    if (ref.entityType == 'tourism') {
      final place = _places.where((p) => p.marker.id == ref.id).firstOrNull;
      if (place != null) {
        _selectPlace(place);
        return;
      }
      if (ref.coordinates != null) {
        _map.currentState?.animateTo(ref.coordinates!, 16);
      }
      return;
    }

    NearbyService? svc = _services.where((s) => s.id == ref.id).firstOrNull;
    if (svc == null) {
      try {
        final raw = await _api.call('/services/${ref.id}');
        if (raw is Map<String, dynamic>) {
          svc = NearbyService.fromJson(raw);
        }
      } catch (_) {}
    }
    if (!mounted) return;
    if (svc != null) {
      _selectService(svc);
    } else if (ref.coordinates != null) {
      _map.currentState?.animateTo(ref.coordinates!, 16);
    }
  }

  Future<void> _navigateToAiReference(AiReferenceItem ref) async {
    if (ref.isOwnedByCurrentUser || ref.coordinates == null) return;
    setState(() {
      _aiOpen = false;
      _toursOpen = false;
    });
    if (!_hasLocation) await _locate();
    if (!mounted || !_hasLocation) return;
    final dest = ref.coordinates!;
    final distMeters = const Distance().as(LengthUnit.Meter, _position, dest);
    if (distMeters < 30) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Bạn đang ở ngay vị trí này rồi.')),
      );
      return;
    }
    await _drawRoute(
      _position,
      dest,
      vehicle: _navVehicle,
      startsAtUser: true,
      destinationLabel: ref.name,
      serviceId: ref.entityType == 'service' ? ref.id : null,
    );
  }

  Future<({LatLng point, String? address})?> _pickLocationForAiDraft(
    LatLng initial,
  ) async {
    final picked = await Navigator.of(context).push<LatLng>(
      MaterialPageRoute(
        builder: (_) => LocationPicker(
          initial: initial,
          api: _api,
          title: 'Chọn vị trí cần hỗ trợ',
          pointLabel: 'Vị trí cần hỗ trợ',
          currentLocation: _hasLocation ? _position : null,
          role: PickerPointRole.pickup,
        ),
      ),
    );
    if (picked == null) return null;
    final addr = await _aiApi.reverseGeocode(picked);
    return (point: picked, address: addr);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _foreground = state == AppLifecycleState.resumed;
    if (_foreground) {
      unawaited(_openPushRequest());
      unawaited(_refreshMobileNotices());
      _load(forceNearby: true);
      _api.maintainOnlinePresence();
    }
  }

  Future<void> _openPushRequest() async {
    try {
      final launch = await BookingPushClient.takeRequest();
      if (!mounted || launch == null) return;
      await _openMobileNotice(launch);
    } catch (_) {
      // The workspace still opens normally if there is no Android intent.
    }
  }

  Future<void> _refreshMobileNotices() async {
    try {
      final notices = await BookingPushClient.activeNotices();
      if (mounted && (notices.isNotEmpty || _mobileNotices.isNotEmpty)) {
        setState(() => _mobileNotices = notices);
      }
    } catch (_) {
      // The Android notification drawer can still be used.
    }
  }

  Future<void> _openMobileNotice(Map<String, String> notice) async {
    _pushLaunch = notice;
    await _load();
  }

  void _noticeViewed(String destination, String id) {
    final actor = _api.user?['id'];
    if (actor is String) {
      unawaited(BookingPushClient.markViewed(actor, destination, id));
    }
  }

  void _showNoticeDestination(Json snapshot) {
    final launch = _pushLaunch;
    if (launch == null || !mounted) return;
    final destination = launch['destination'] ?? 'booking';
    final id = launch['id'];
    if (id == null || launch['actor'] != _api.user?['id']) {
      _pushLaunch = null;
      return;
    }
    if (destination == 'feedback_request' ||
        destination == 'feedback_connection') {
      _pushLaunch = null;
      _restored = true;
      _noticeViewed(destination, id);
      unawaited(
        showDialog<void>(
          context: context,
          builder: (_) => FeedbackHistory(
            api: _api,
            sourceId: id,
            kind: destination == 'feedback_request'
                ? 'REQUEST'
                : 'CONNECTION',
          ),
        ),
      );
      return;
    }
    if (destination == 'delivery' || destination == 'delivery_chat') {
      final session = _preorders
          .where((item) => item['id'] == id && item['kind'] == 'COLLECTION')
          .firstOrNull;
      if (session != null) {
        _pushLaunch = null;
        _restored = true;
        _noticeViewed(destination, id);
        Navigator.of(context).popUntil((route) => route.isFirst);
        unawaited(
          _openDelivery(
            session: session,
            openChat: destination == 'delivery_chat',
          ),
        );
      } else if (_preorderError == null) {
        _pushLaunch = null;
      }
      return;
    }
    final matches = destination == 'preorder'
        ? _preorders.any(
            (session) => session['id'] == id && session['kind'] == 'PREORDER',
          )
        : rows(snapshot['requests']).any((request) => request['id'] == id);
    if (!matches) {
      if (_preorderError == null) _pushLaunch = null;
      return;
    }
    _pushLaunch = null;
    _restored = true;
    Navigator.of(context).popUntil((route) => route.isFirst);
    _noticeViewed(destination, id);
    _notificationRequestId = id;
    _notificationOpenCount++;
    _restored = true;
    _clearDirections();
    _deliveryOpen = false;
    _requests = true;
    _exploreOpen = false;
    _place = null;
    _selected = null;
    _focused = null;
  }

  Future<void> _loadCatalog() async {
    try {
      final value = await _api.call('/services/categories');
      if (!mounted) return;
      setState(() {
        _catalogCategories = ServiceCatalog.fromApi(rows(value));
        _categoryError = null;
        _categories = _categories.intersection(
          _catalogCategories.map((c) => c.slug).toSet(),
        );
      });
    } catch (_) {
      if (mounted) {
        setState(() => _categoryError = 'Không tải được danh mục dịch vụ.');
      }
    }
  }

  Future<void> _loadNearby({bool force = false}) async {
    if (_nearbyPolling && !force) return;
    final version = ++_nearbyVersion;
    _nearbyPolling = true;
    try {
      final items = await MobileApiService.getNearbyServices(
        lat: _position.latitude,
        lng: _position.longitude,
        radius: _radius,
      );
      if (!mounted || version != _nearbyVersion) return;
      final selected = _selected;
      final updated = items.where((s) => s.id == selected?.id).firstOrNull;
      setState(() {
        _services = items;
        _nearbyAt = DateTime.now();
        _nearbyError = null;
        if (updated != null && selected != null) {
          _selected = updated;
          if (updated.isMobile &&
              (updated.latitude != selected.latitude ||
                  updated.longitude != selected.longitude)) {
            _liveAddress = null;
          }
        }
      });
      final lastLookup = _lastLiveAddressLookup;
      if (updated != null &&
          updated.isMobile &&
          _liveAddress == null &&
          (lastLookup == null ||
              DateTime.now().difference(lastLookup) >=
                  const Duration(seconds: 15))) {
        unawaited(_resolveAddress(updated));
      }
      final activeEndpoints = _routeEndpoints;
      if (_directionServiceId != null &&
          activeEndpoints != null &&
          activeEndpoints.origin.isUser) {
        final targetSvc = items
            .where((s) => s.id == _directionServiceId)
            .firstOrNull;
        if (targetSvc != null && targetSvc.isMobile) {
          final nextPos = LatLng(targetSvc.latitude, targetSvc.longitude);
          final distToPrev = const Distance(roundResult: false)(
            _position,
            activeEndpoints.destination.position,
          );
          final distToNext = const Distance(roundResult: false)(
            _position,
            nextPos,
          );
          final moved = const Distance(roundResult: false)(
            activeEndpoints.destination.position,
            nextPos,
          );
          final lastReroute = _lastServiceRerouteAt;
          if (!_nearNavigation &&
              distToPrev >= 100 &&
              distToNext >= 100 &&
              moved >= 60 &&
              (lastReroute == null ||
                  DateTime.now().difference(lastReroute) >=
                      const Duration(seconds: 6))) {
            _lastServiceRerouteAt = DateTime.now();
            unawaited(
              _drawRoute(
                _position,
                nextPos,
                vehicle: _navVehicle,
                startsAtUser: true,
                originLabel: activeEndpoints.origin.label,
                destinationLabel: activeEndpoints.destination.label,
                serviceId: targetSvc.id,
                preserveExistingRoute: true,
              ),
            );
          }
        }
      }
    } catch (e) {
      if (mounted && version == _nearbyVersion) {
        setState(() => _nearbyError = mobileErrorMessage(e));
      }
    } finally {
      if (version == _nearbyVersion) {
        _nearbyPolling = false;
        if (mounted && _nearbyLoading) setState(() => _nearbyLoading = false);
      }
    }
  }

  Future<void> _load({bool forceNearby = false}) async {
    final nearby = forceNearby ? _loadNearby(force: true) : null;
    if (_polling) {
      await nearby;
      return;
    }
    _polling = true;
    try {
      await _api.restoreSession();
      if (!mounted) return;
      _resetLocationActor();
      if (_api.authenticated) {
        unawaited(_api.syncBookingPush());
        await _syncAccountLocation();
        if (!mounted) return;
        if (!_locating &&
            _foreground &&
            ((_gpsStream == null &&
                    rows(
                      _api.user?['services'],
                    ).any((s) => s['isMobile'] == true)) ||
                _needsFreshNavigationGps)) {
          unawaited(_locate(center: !_hasLocation));
        }
        if (!_api.authenticated) {
          setState(() {
            _resetLocationActor();
            _snapshot = {};
            _preorders = [];
            _requests = false;
            _deliveryOpen = false;
            _restored = false;
          });
          return;
        }
        final next = await _api.snapshot(_radius);
        if (!mounted) return;
        _snapshot = next;
        try {
          final local = await _api.call('/service-connections/mine');
          if (!mounted) return;
          final discovery = await _api.call(
            '/service-connections/discovery?radarKm=${Uri.encodeQueryComponent('$_radius')}',
          );
          if (!mounted) return;
          final own = rows(local['sessions']);
          _preorders = [
            ...own,
            ...rows(discovery['sessions'])
                .where((s) => !own.any((o) => o['id'] == s['id'])),
          ];
          _preorderError = null;
        } catch (e) {
          _preorderError = mobileErrorMessage(e);
        }
        _showNoticeDestination(next);
        if (!_restored) {
          _restored = true;
          final ongoing = rows(next['requests']).where(liveRequest).firstOrNull;
          if (ongoing != null) {
            _requests = true;
            if (ongoing['customerId'] == _api.user?['id'] &&
                ongoing['serviceId'] != null &&
                ongoing['categoryId'] == null) {
              unawaited(_focus(ongoing));
            }
          }
        }
        final active = rows(next['requests'])
            .where((r) => r['status'] == 'ACCEPTED')
            .firstOrNull;
        if (active == null && _sharing) {
          _sharing = false;
        }
        if (_focused != null) {
          final latest = rows(next['requests'])
              .where((r) => r['id'] == _focused!['id'])
              .firstOrNull;
          if (latest == null || !liveRequest(latest)) {
            _focused = null;
            _route = null;
            _routeVersion++;
          }
        }
      }
      if (mounted) setState(() => _error = null);
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = mobileErrorMessage(e);
          if (!_api.authenticated) {
            _resetLocationActor();
            _snapshot = {};
            _sharing = false;
            _requests = false;
            _restored = false;
            _pushLaunch = null;
            _notificationRequestId = null;
            _deliveryOpensChat = false;
            _mobileNotices = [];
            _deliverySessionId = null;
            _deliveryOpen = false;
          }
        });
      }
    } finally {
      _polling = false;
    }
    await nearby;
  }

  void _clearDirections() {
    _routeVersion++;
    _nearNavigation = false;
    _route = null;
    _routeEndpoints = null;
    _directionServiceId = null;
    _lastServiceRerouteAt = null;
    _loadingRoute = false;
    _focused = null;
    _routeSelected = false;
    _selectedRoutePoints = [];
  }

  void _closeMapPanel() {
    FocusScope.of(context).unfocus();
    final resetCamera = _route != null || _loadingRoute;
    setState(() {
      _exploreOpen = false;
      _requests = false;
      _notificationRequestId = null;
      _place = null;
      _selected = null;
      _clearDirections();
    });
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (resetCamera &&
          mounted &&
          _hasLocation &&
          !_deliveryOpen &&
          !_requests &&
          _selected == null &&
          _place == null) {
        _map.currentState?.fitRadar(_position, _radius, panelFraction: .18);
      }
    });
  }

  Future<void> _loadTourism() async {
    final version = ++_tourismVersion;
    if (mounted) {
      setState(() {
        _tourismLoading = true;
        _tourismError = null;
      });
    }
    try {
      final bbox = radarBbox(_position, _radius);
      final places = <TourismPlace>[];
      var page = 1;
      while (true) {
        final data = await _api.call(
          '/tourism/places?limit=100&page=$page&bbox=$bbox',
        );
        if (!mounted || version != _tourismVersion) return;
        final features = rows(data['features']);
        places.addAll(features.map(TourismPlace.fromFeature));
        if (features.isEmpty ||
            places.length >= (data['total'] as num? ?? places.length)) {
          break;
        }
        page++;
      }
      if (mounted) setState(() => _places = places);
    } catch (e) {
      if (mounted && version == _tourismVersion) {
        setState(() => _tourismError = mobileErrorMessage(e));
      }
    } finally {
      if (mounted && version == _tourismVersion) {
        setState(() => _tourismLoading = false);
      }
    }
  }

  void _selectPlace(TourismPlace place) {
    setState(() {
      _clearDirections();
      _place = place;
      _exploreOpen = false;
      _selected = null;
      _requests = false;
      _route = null;
    });
    _map.currentState?.animateTo(
      LatLng(place.marker.latitude, place.marker.longitude),
      16,
      offset: Offset(
        0,
        MediaQuery.sizeOf(context).width >= 700
            ? 0
            : -MediaQuery.sizeOf(context).height * .24,
      ),
    );
  }

  Future<void> _reportPlace(TourismPlace place) async {
    if (!await _login() || !mounted) return;
    final text = TextEditingController();
    String reason = 'WRONG_INFORMATION';
    bool sending = false;
    String? error;
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (context, update) => AlertDialog(
          title: Text('Báo thông tin · ${place.marker.name}'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                DropdownButtonFormField<String>(
                  initialValue: reason,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Vấn đề'),
                  items: [
                    for (final e in {
                      'WRONG_INFORMATION': 'Thông tin chưa đúng',
                      'WRONG_LOCATION': 'Vị trí chưa đúng',
                      'CLOSED': 'Địa điểm đóng cửa',
                      'DUPLICATE': 'Địa điểm trùng',
                      'INAPPROPRIATE_MEDIA': 'Hình ảnh không phù hợp',
                      'OTHER': 'Vấn đề khác',
                    }.entries)
                      DropdownMenuItem(value: e.key, child: Text(e.value)),
                  ],
                  onChanged: sending ? null : (v) => update(() => reason = v!),
                ),
                const SizedBox(height: 16),
                TextField(
                  controller: text,
                  maxLines: 3,
                  maxLength: 4000,
                  enabled: !sending,
                  decoration: const InputDecoration(
                    labelText: 'Mô tả thông tin cần sửa',
                  ),
                ),
                if (error != null)
                  Text(
                    error!,
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                    ),
                  ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: sending ? null : () => Navigator.pop(dialogContext),
              child: const Text('Quay lại'),
            ),
            FilledButton(
              onPressed: sending
                  ? null
                  : () async {
                      if (text.text.trim().isEmpty) {
                        update(() => error = 'Hãy mô tả thông tin cần sửa.');
                        return;
                      }
                      update(() => sending = true);
                      try {
                        await _api.call(
                          '/tourism/places/${place.marker.id.substring(8)}/reports',
                          method: 'POST',
                          body: {
                            'reason': reason,
                            'description': text.text.trim(),
                            'evidence': <String>[],
                          },
                        );
                        if (dialogContext.mounted) Navigator.pop(dialogContext);
                        _notice('Đã gửi báo cáo địa điểm.');
                      } catch (e) {
                        if (context.mounted) {
                          update(() {
                            error = mobileErrorMessage(e);
                            sending = false;
                          });
                        }
                      }
                    },
              child: Text(sending ? 'Đang gửi…' : 'Gửi báo cáo'),
            ),
          ],
        ),
      ),
    );
  }

  void _notice(String text) {
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
    }
  }

  Future<bool> _login({bool restoreRequests = true}) async {
    try {
      await _api.restoreSession();
    } catch (error) {
      _notice(mobileErrorMessage(error));
      return false;
    }
    if (!mounted) return false;
    if (_api.authenticated) return true;
    final mapSnapshot = await _map.currentState?.snapshot();
    if (!mounted) return false;
    final ok = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => AuthScreen(api: _api, mapSnapshot: mapSnapshot),
      ),
    );
    if (ok == true && mounted) {
      _restored = !restoreRequests;
      _resetLocationActor();
      setState(() => _requests = false);
      await _load(forceNearby: true);
      return true;
    }
    return false;
  }

  Future<void> _act(Json command) async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final type = command['type'];
      final baseCommand =
          type == 'offer' && !command.containsKey('radarKm')
          ? <String, dynamic>{...command, 'radarKm': _radius}
          : command;
      final payload =
          _hasLocation &&
              (type == 'progress' || type == 'confirm') &&
              !baseCommand.containsKey('point')
          ? <String, dynamic>{...baseCommand, 'point': pointJson(_position)}
          : baseCommand;
      await _api.command(payload);
      final actor = _api.user?['id'];
      if (actor is String) {
        final type = command['type'];
        if (command['requestId'] case final String id
            when type == 'accept' || type == 'reject') {
          final request = rows(_snapshot['requests'])
              .where((request) => request['id'] == id)
              .firstOrNull;
          unawaited(
            BookingPushClient.dismissAnswered(
              actor,
              id,
              (request?['expiresAt'] as num?)?.toInt() ?? 0,
            ),
          );
        } else if (command['offerId'] case final String id
            when type == 'select' || type == 'rejectOffer') {
          final offers = rows(_snapshot['offers']);
          final selected = offers
              .where((offer) => offer['id'] == id)
              .firstOrNull;
          for (final offer in offers.where(
            (offer) =>
                offer['id'] == id ||
                (type == 'select' &&
                    selected != null &&
                    offer['requestId'] == selected['requestId']),
          )) {
            unawaited(
              BookingPushClient.dismissAnswered(
                actor,
                offer['id'] as String,
                (offer['expiresAt'] as num?)?.toInt() ?? 0,
              ),
            );
          }
        }
      }
      await _load();
      if (mounted) setState(() {});
    } catch (e) {
      if (mounted) {
        setState(() => _error = mobileErrorMessage(e));
        _notice(_error!);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _locate({bool share = false, bool center = true}) async {
    if (_locating) return;
    _locating = true;
    final actor = _locationActor;
    try {
      if (!await Geolocator.isLocationServiceEnabled()) {
        throw const LocationServiceDisabledException();
      }
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission != LocationPermission.always &&
          permission != LocationPermission.whileInUse) {
        throw const PermissionDeniedException(null);
      }
      final p = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 15),
        ),
      );
      if (!mounted || actor != _locationActor) return;
      await _saveDeviceLocation(p, center: center);
      if (!mounted || actor != _locationActor) return;
      if (_gps && share) setState(() => _sharing = true);
      _gpsStream ??=
          Geolocator.getPositionStream(
            locationSettings: const LocationSettings(
              accuracy: LocationAccuracy.high,
            ),
          ).listen(
            (p) {
              if (!mounted ||
                  !_foreground ||
                  actor != _locationActor ||
                  _savingLocation ||
                  (_lastLocationUpload != null &&
                      DateTime.now().difference(_lastLocationUpload!) <
                          const Duration(seconds: 5))) {
                return;
              }
              unawaited(
                _saveDeviceLocation(p)
                    .then((_) {
                      _publishPosition();
                    })
                    .catchError((Object _) {}),
              );
            },
            onError: (_) {
              if (mounted) unawaited(_syncAccountLocation());
            },
          );
      if (share) await _publishPosition();
    } catch (error) {
      if (mounted && actor == _locationActor) {
        await _syncAccountLocation();
        if (!mounted || actor != _locationActor) return;
        if (center && _hasLocation) _map.currentState?.animateTo(_position, 16);
        if (!_hasLocation || share) _notice(locationErrorMessage(error));
      }
    } finally {
      _locating = false;
    }
  }

  Future<void> _saveDeviceLocation(Position p, {bool center = false}) async {
    if (_savingLocation) return;
    if (p.isMocked ||
        !p.accuracy.isFinite ||
        p.accuracy < 0 ||
        p.accuracy > 100 ||
        DateTime.now().difference(p.timestamp).inSeconds > 60) {
      throw const MobileError(
        'Cần GPS thật, mới và có sai số không quá 100 m.',
      );
    }
    final revision = ++_locationRead;
    final sample = {
      'lat': p.latitude,
      'lng': p.longitude,
      'accuracy': p.accuracy,
      'capturedAt': p.timestamp.millisecondsSinceEpoch,
    };
    _savingLocation = true;
    _lastLocationUpload = DateTime.now();
    try {
      final resolved = _api.authenticated
          ? (await _api.call(
                  '/auth/me/location',
                  method: 'PATCH',
                  body: sample,
                ))['location']
                as Json?
          : {...sample, 'source': 'gps'};
      if (mounted && revision == _locationRead) {
        _applyLocation(resolved, center: center, device: p);
      }
    } finally {
      _savingLocation = false;
    }
  }

  Future<Json?> _handoffLocation() async {
    await _locate(center: false);
    final sample = _resolvedLocation;
    if (!mounted ||
        sample?['source'] != 'gps' ||
        DateTime.now().millisecondsSinceEpoch - (sample!['capturedAt'] as num) >
            60000) {
      return null;
    }
    return {
      'lat': sample['lat'],
      'lng': sample['lng'],
      'accuracy': sample['accuracy'],
      'capturedAt': sample['capturedAt'],
    };
  }

  Future<void> _publishPosition() async {
    if (!_gps ||
        !_sharing ||
        !_foreground ||
        !_api.authenticated ||
        DateTime.now().difference(_lastPublished).inSeconds < 5) {
      return;
    }
    final active = rows(_snapshot['requests'])
        .where((r) => r['status'] == 'ACCEPTED')
        .firstOrNull;
    if (active == null) return;
    _lastPublished = DateTime.now();
    try {
      await _api.command({
        'type': 'position',
        'requestId': active['id'],
        'point': {'lat': _position.latitude, 'lng': _position.longitude},
        'source': 'gps',
      });
    } catch (e) {
      _notice(mobileErrorMessage(e));
    }
  }

  Future<void> _share(bool value) async {
    if (value) {
      await _locate(share: true);
    } else {
      final active = rows(_snapshot['requests'])
          .where((r) => r['status'] == 'ACCEPTED')
          .firstOrNull;
      if (active != null) {
        await _act({'type': 'stopPosition', 'requestId': active['id']});
      }
      if (mounted) setState(() => _sharing = false);
    }
  }

  Future<void> _focus(Json request) async {
    _noticeViewed('booking', request['id'] as String);
    setState(() => _focused = request);
    final pickup = request['pickup'] as Map;
    var origin = _position;
    final positions = _snapshot['positions']?[request['id']] as Map?;
    final peer = positions?.entries
        .where((e) => e.key != _api.user?['id'])
        .firstOrNull
        ?.value;
    if (request['customerId'] == _api.user?['id'] &&
        peer is Map &&
        peer['point'] is Map) {
      final p = peer['point'];
      origin = LatLng(
        (p['lat'] as num).toDouble(),
        (p['lng'] as num).toDouble(),
      );
    }
    if (request['customerId'] != _api.user?['id'] && !_hasLocation) {
      await _locate();
      if (!_hasLocation) return;
      origin = _position;
    }
    if (request['customerId'] == _api.user?['id'] && peer == null) {
      final service = _services
          .where((s) => s.id == request['serviceId'])
          .firstOrNull;
      if (service == null) {
        _notice('Chưa có vị trí phương tiện để vẽ tuyến.');
        return;
      }
      origin = LatLng(service.latitude, service.longitude);
    }
    await _drawRoute(
      origin,
      LatLng(
        (pickup['lat'] as num).toDouble(),
        (pickup['lng'] as num).toDouble(),
      ),
      startsAtUser: request['customerId'] != _api.user?['id'],
      originLabel: request['requestKind'] == 'ASSISTANCE'
          ? 'Người hỗ trợ'
          : 'Tài xế',
      destinationLabel: request['requestKind'] == 'ASSISTANCE'
          ? 'Điểm đến hỗ trợ (chỗ khách)'
          : 'Điểm đón',
    );
  }

  Future<void> _openExternalMap(
    LatLng target, {
    required bool isMobileService,
    required String label,
  }) async {
    if (isMobileService) {
      final proceed = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Vị trí xe có thể thay đổi'),
          content: Text(
            'Google Maps chỉ nhận vị trí hiện tại của $label tại thời điểm mở. Bạn có muốn mở bản đồ ngoài không?',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Theo dõi trên LOCA'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Mở Google Maps'),
            ),
          ],
        ),
      );
      if (proceed != true || !mounted) return;
    }
    final url =
        'https://www.google.com/maps/dir/?api=1&destination=${target.latitude},${target.longitude}';
    try {
      final opened = await _externalLinks.invokeMethod<bool>('openUrl', {
        'url': url,
      });
      if (opened != true) {
        _notice('Chưa mở được ứng dụng bản đồ ngoài.');
      }
    } catch (_) {
      _notice('Chưa mở được ứng dụng bản đồ ngoài.');
    }
  }

  Future<void> _drawRoute(
    LatLng origin,
    LatLng destination, {
    String? vehicle,
    bool startsAtUser = false,
    String originLabel = 'Điểm xuất phát',
    String destinationLabel = 'Điểm đến',
    String? serviceId,
    bool preserveExistingRoute = false,
  }) async {
    final chosenVehicle = vehicle ?? _navVehicle;
    final version = ++_routeVersion;
    setState(() {
      _loadingRoute = true;
      if (!preserveExistingRoute) {
        _route = null;
      }
      _directionServiceId = startsAtUser ? serviceId : null;
      _nearNavigation =
          startsAtUser &&
          const Distance(roundResult: false)(origin, destination) < 100;
      _routeEndpoints = (
        origin: RouteMapPoint(origin, originLabel, isUser: startsAtUser),
        destination: RouteMapPoint(destination, destinationLabel),
      );
    });
    if (startsAtUser && _needsFreshNavigationGps && !_locating && _foreground) {
      unawaited(_locate(center: false));
    }
    final route = await MobileApiService.getDirections(
      origin: origin,
      destination: destination,
      vehicle: chosenVehicle,
    );
    if (!mounted || version != _routeVersion) return;
    setState(() => _loadingRoute = false);
    if (route == null) {
      _notice('Chưa tải được tuyến đường. Thử lại sau.');
      return;
    }
    setState(() {
      _route = route;
      _navVehicle = chosenVehicle;
    });
    _map.currentState?.fitRoute(
      [origin, ...route.points, destination],
      frameEndpoints: true,
      directionEndpoints: true,
    );
  }

  Json? _reviewSummary;
  int _reviewGeneration = 0;

  Future<void> _loadReviewSummary(String id, int generation) async {
    try {
      final result = await _api.call('/feedback/services/$id/reviews?limit=1');
      if (mounted &&
          generation == _reviewGeneration &&
          _selected?.id == id &&
          result is Map &&
          result['summary'] is Map) {
        setState(
          () => _reviewSummary = Map<String, dynamic>.from(result['summary']),
        );
      }
    } catch (_) {
      // A map marker remains selectable when reviews are unavailable.
    }
  }

  Future<void> _selectService(NearbyService service) async {
    setState(() {
      _clearDirections();
      _selected = service;
      _visibleServingRouteId = null;
      _reviewSummary = null;
      _exploreOpen = false;
      _place = null;
      _requests = false;
      _route = null;
      _liveAddress = null;
    });
    unawaited(_loadReviewSummary(service.id, ++_reviewGeneration));
    _map.currentState?.animateTo(
      LatLng(service.latitude, service.longitude),
      16,
      offset: Offset(
        0,
        MediaQuery.sizeOf(context).width >= 700
            ? 0
            : -MediaQuery.sizeOf(context).height * .24,
      ),
    );
    await _resolveAddress(service);
  }

  Future<void> _resolveAddress(NearbyService service) async {
    if (!service.isMobile) return;
    _lastLiveAddressLookup = DateTime.now();
    String positionKey(NearbyService point) =>
        '${point.latitude.toStringAsFixed(4)},${point.longitude.toStringAsFixed(4)}';
    final key = positionKey(service);
    if (_addressCache.containsKey(key)) {
      setState(() => _liveAddress = _addressCache[key]);
      return;
    }
    try {
      final data = await _api.call(
        '/geocode/reverse?lat=${service.latitude}&lng=${service.longitude}',
      );
      final address = extractReverseAddress(data);
      if (address != null) _addressCache[key] = address;
      final selected = _selected;
      if (mounted &&
          selected != null &&
          selected.id == service.id &&
          positionKey(selected) == key) {
        setState(() => _liveAddress = address);
      }
    } catch (_) {
      /* Never substitute the registered address for a moving service. */
    }
  }

  Future<void> _openDelivery({
    NearbyService? service,
    Json? session,
    LatLng? pickup,
    LatLng? dropoff,
    String? linkedPreorderId,
    String? initialSummary,
    String? initialPickupAddress,
    bool openChat = false,
  }) async {
    if (!await _login() || !mounted) return;
    final id = session?['id'];
    if (id is String) _noticeViewed('delivery', id);
    setState(() {
      _deliveryOpen = true;
      _deliveryOpensChat = openChat;
      _deliveryPanelKey = GlobalKey<DeliveryPanelState>();
      _deliveryServiceId = service?.id;
      _deliveryName = service?.name;
      _deliverySessionId = session?['id'];
      _linkedPreorderId = linkedPreorderId;
      _deliveryInitialSummary = initialSummary;
      _deliveryInitialPickupAddress = initialPickupAddress;
      _seedPickup = pickup;
      _seedDropoff = dropoff;
      _deliveryRoutes = [];
      _requests = false;
      _selected = null;
      _place = null;
      _exploreOpen = false;
    });
  }

  Future<void> _openDeliveryFromPreorder(Json session) async {
    final preorderId = session['id']?.toString();
    if (preorderId == null || preorderId.isEmpty) return;
    final serviceId = session['serviceId']?.toString();
    LatLng? pickup;
    String? pickupAddress;
    if (serviceId != null && serviceId.isNotEmpty) {
      final localMatch = _services.where((s) => s.id == serviceId).firstOrNull;
      if (localMatch != null) {
        pickup = LatLng(localMatch.latitude, localMatch.longitude);
        pickupAddress = localMatch.address;
      } else {
        try {
          final detail = await _api.call('/services/$serviceId');
          final lat = (detail['latitude'] as num?)?.toDouble();
          final lng = (detail['longitude'] as num?)?.toDouble();
          if (lat != null && lng != null) pickup = LatLng(lat, lng);
          final addr = detail['address']?.toString().trim();
          if (addr != null && addr.isNotEmpty) pickupAddress = addr;
        } catch (_) {
          // User can still pick pickup point manually on map if service lookup fails.
        }
      }
    }
    final items = rows(session['details']?['items']);
    final itemSummary = items.isEmpty
        ? 'Lấy món từ đơn #${preorderId.substring(0, preorderId.length < 8 ? preorderId.length : 8)}'
        : items.map((i) => '${i['quantity']} × ${i['name']}').join(', ');
    if (!mounted) return;
    await _openDelivery(
      pickup: pickup,
      dropoff: _hasLocation ? _position : null,
      linkedPreorderId: preorderId,
      initialSummary: itemSummary,
      initialPickupAddress: pickupAddress,
    );
  }

  void _closeDelivery() {
    setState(() {
      _deliveryOpen = false;
      _deliveryRoutes = [];
      _deliveryPickup = null;
      _deliveryDropoff = null;
      _linkedPreorderId = null;
      _deliveryInitialSummary = null;
      _deliveryInitialPickupAddress = null;
      _routeSelected = false;
    });
    _load();
  }

  Future<LatLng?> _pickDelivery(String field) {
    final pickup = field == 'pickup';
    final a = _deliveryPickup;
    final b = _deliveryDropoff;
    final peer = pickup ? b : a;
    final service = _services
        .where((s) => s.id == _deliveryServiceId)
        .firstOrNull;
    final price = service?.connectionDetails;
    final provider = service == null
        ? null
        : LatLng(service.latitude, service.longitude);
    return Navigator.of(context).push<LatLng>(
      MaterialPageRoute(
        builder: (_) => LocationPicker(
          initial: (pickup ? a : b) ?? peer ?? _position,
          api: _api,
          title: pickup ? 'Chọn điểm lấy hàng' : 'Chọn điểm nhận hàng',
          pointLabel: pickup ? '1 · Lấy hàng' : '2 · Nhận hàng',
          role: pickup ? PickerPointRole.pickup : PickerPointRole.destination,
          currentLocation: _hasLocation ? _position : null,
          fixedPoints: [
            if (peer != null)
              (
                point: peer,
                label: pickup ? '2 · Nhận hàng' : '1 · Lấy hàng',
                role: pickup
                    ? PickerPointRole.destination
                    : PickerPointRole.pickup,
              ),
            if (provider != null)
              (
                point: provider,
                label: 'Dịch vụ giao hàng',
                role: PickerPointRole.provider,
              ),
          ],
          routes: [
            if (provider == null && peer == null && _hasLocation)
              PickerRoute(
                from: _position,
                label: pickup
                    ? 'Bạn đến điểm lấy hàng'
                    : 'Bạn đến điểm nhận hàng',
              ),
            if (provider != null && (pickup || a != null))
              PickerRoute(
                from: provider,
                to: pickup ? null : a,
                label: 'Xe đến điểm lấy hàng',
              ),
            if (peer != null)
              PickerRoute(
                from: pickup ? null : a,
                to: pickup ? b : null,
                label: 'Tuyến giao hàng',
                price: (route) {
                  final estimate = deliveryPrice(route.distanceMeters, price);
                  return estimate == null ? null : deliveryMoney(estimate);
                },
              ),
          ],
        ),
      ),
    );
  }

  void _pointTap(LatLng point) => _closeMapPanel();

  Future<void> _routeMenu(List<LatLng> points) async {
    FocusScope.of(context).unfocus();
    if (points.length < 2) return;
    setState(() {
      _routeSelected = true;
      _selectedRoutePoints = points;
    });
    final kind = await showModalBottomSheet<String>(
      context: context,
      useSafeArea: true,
      showDragHandle: true,
      builder: (context) => Padding(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Tuyến đường đã chọn',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            ExpansionTile(
              tilePadding: EdgeInsets.zero,
              title: const Text('Yêu cầu dịch vụ'),
              children: [
                ListTile(
                  leading: const Icon(Icons.directions_car_outlined),
                  title: const Text('Yêu cầu di chuyển'),
                  onTap: () => Navigator.pop(context, 'ride'),
                ),
                ListTile(
                  leading: const Icon(Icons.local_shipping_outlined),
                  title: const Text('Yêu cầu vận chuyển'),
                  onTap: () => Navigator.pop(context, 'delivery'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
    if (!mounted) return;
    if (kind == 'delivery') {
      await _openDelivery(
        pickup: points.first,
        dropoff: _hasLocation ? _position : points.last,
      );
    } else if (kind == 'ride') {
      _closeDelivery();
      setState(() => _routeSelected = true);
      await _create(
        seedPickup: _hasLocation ? _position : points.first,
        seedDestination: points.last,
        categorySlug: 'di-chuyen',
      );
    } else {
      setState(() => _routeSelected = false);
    }
  }

  void _openRequestHub() {
    setState(() {
      _clearDirections();
      _requests = true;
      _exploreOpen = false;
      _place = null;
      _selected = null;
    });
    unawaited(_load());
  }

  Future<void> _newRequest() async {
    final kind = await showModalBottomSheet<String>(
      context: context,
      useSafeArea: true,
      showDragHandle: true,
      builder: (context) => Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          ListTile(
            leading: const Icon(Icons.directions_car_outlined),
            title: const Text('Yêu cầu di chuyển / dịch vụ'),
            onTap: () => Navigator.pop(context, 'ride'),
          ),
          ListTile(
            leading: const Icon(Icons.local_shipping_outlined),
            title: const Text('Đặt giao hàng'),
            onTap: () => Navigator.pop(context, 'delivery'),
          ),
        ],
      ),
    );
    if (kind == 'delivery') {
      await _openDelivery();
    } else if (kind == 'ride') {
      await _create();
    }
  }

  Future<void> _create({
    NearbyService? service,
    Json? edit,
    LatLng? seedPickup,
    LatLng? seedDestination,
    String? categorySlug,
  }) async {
    if (!await _login() || !mounted) return;
    final existingPickup = seedPickup ?? deliveryPoint(edit?['pickup']);
    if (!_hasLocation && existingPickup == null) {
      await _locate();
      if (!mounted) return;
    }
    var ridePickup = existingPickup ?? _position;
    var pickupConfirmed = existingPickup != null || _hasLocation;
    var rideDestination = service == null
        ? (seedDestination ?? deliveryPoint(edit?['destination']))
        : null;
    final types = rows(_snapshot['serviceTypes']);
    final requestCategories = rows(_snapshot['requestCategories'])
        .where((c) => c['slug'] != 'van-tai')
        .toList();
    if (service != null ? types.isEmpty : requestCategories.isEmpty) {
      _notice('Chưa có dịch vụ được cấp tính năng yêu cầu.');
      return;
    }
    final capability = rows(_snapshot['services'])
        .where((s) => s['id'] == service?.id)
        .firstOrNull;
    if (service != null &&
        (capability?['available'] != true || capability?['mine'] == true)) {
      _notice('Dịch vụ hiện chưa nhận yêu cầu mới.');
      return;
    }
    String typeId =
        edit?['serviceTypeId'] ??
        capability?['serviceTypeId'] ??
        types.firstOrNull?['id'] ??
        '';
    String category =
        edit?['categoryId'] ??
        requestCategories.firstOrNull?['id'] ??
        types.firstOrNull?['categoryId'] ??
        '';
    int minutes = edit == null
        ? 5
        : (((edit['expiresAt'] as num) - (edit['createdAt'] as num)) / 60000)
              .round();
    if (categorySlug != null) {
      final selectedCategory = requestCategories
          .where((c) => c['slug'] == categorySlug)
          .firstOrNull;
      if (selectedCategory == null) {
        _notice('Danh mục Di chuyển hiện chưa nhận yêu cầu.');
        return;
      }
      category = selectedCategory['id'];
    }
    bool assistance() =>
        service?.categorySlug == 'sua-chua-cuu-ho' ||
        edit?['requestKind'] == 'ASSISTANCE' ||
        requestCategories.any(
          (c) => c['id'] == category && c['slug'] == 'sua-chua-cuu-ho',
        );
    bool mobility() => service != null
        ? !assistance()
        : requestCategories.any(
            (c) => c['id'] == category && c['slug'] == 'di-chuyen',
          );
    String meetingLabel() => assistance()
        ? 'Điểm đến hỗ trợ (chỗ khách)'
        : mobility()
        ? 'Điểm đón'
        : 'Vị trí yêu cầu';
    String providerLabel() =>
        assistance() ? 'Người hỗ trợ' : (mobility() ? 'Tài xế' : 'Nhà cung cấp');
    if (assistance()) rideDestination = null;
    Future<String> addressFor(LatLng p) async {
      try {
        final d = await _api.call(
          '/geocode/reverse?lat=${p.latitude}&lng=${p.longitude}',
        );
        return deliveryAddress(d?['address'], p);
      } catch (_) {
        return mapPointAddress;
      }
    }

    var pickupAddress = pickupConfirmed ? addressFor(ridePickup) : null;
    Future<String>? destinationAddress = rideDestination == null
        ? null
        : addressFor(rideDestination);
    Widget pointRow({
      required int step,
      required String title,
      required Future<String>? address,
      required String placeholder,
      required VoidCallback onTap,
    }) => FutureBuilder<String>(
      future: address,
      builder: (_, value) => RequestPointRow(
        step: step,
        title: title,
        address: value.data ?? placeholder,
        onTap: onTap,
      ),
    );
    String? formError;
    bool sending = false;
    final typeSlug = types
        .where((type) => type['id'] == typeId)
        .firstOrNull?['slug'];
    final vehicle = typeSlug == 'xe-om' ? 'bike' : 'car';
    final driver = service == null
        ? null
        : LatLng(service.latitude, service.longitude);
    final priceFacts = service == null ? null : servicePriceReference(service);
    Future<void> previewPickup() async {
      if (!pickupConfirmed) return;
      if (driver != null) {
        await _drawRoute(
          driver,
          ridePickup,
          vehicle: vehicle,
          originLabel: providerLabel(),
          destinationLabel: meetingLabel(),
        );
      } else if (!assistance() &&
          _hasLocation &&
          const Distance().as(LengthUnit.Meter, _position, ridePickup) >= 4) {
        await _drawRoute(
          _position,
          ridePickup,
          startsAtUser: true,
          destinationLabel: meetingLabel(),
        );
      } else if (mounted) {
        setState(_clearDirections);
        _map.currentState?.fitRoute(
          [ridePickup],
          panelFraction: _requestSheetFraction,
          directionEndpoints: true,
        );
      }
    }

    void showDraftPoints() => setState(() {
      _requestPointLabel = meetingLabel();
      _requestPickup = pickupConfirmed ? ridePickup : null;
      _requestDestination = rideDestination;
    });
    showDraftPoints();
    if (rideDestination != null) {
      await _drawRoute(ridePickup, rideDestination, originLabel: 'Điểm đón');
    } else {
      await previewPickup();
    }
    if (!mounted) return;
    String requirement = edit?['requirement'] ?? '';
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      barrierColor: Colors.transparent,
      builder: (sheetContext) => StatefulBuilder(
        builder: (context, update) => Padding(
          padding: EdgeInsets.only(
            bottom: MediaQuery.viewInsetsOf(context).bottom,
          ),
          child: ConstrainedBox(
            constraints: BoxConstraints(
              maxHeight:
                  MediaQuery.sizeOf(context).height * _requestSheetFraction,
            ),
            child: SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
                child: RequestSheetContent(
                  header: Row(
                    children: [
                      Expanded(
                        child: Text(
                          edit != null
                              ? 'Chỉnh sửa yêu cầu'
                              : service != null
                              ? (assistance()
                                    ? 'Yêu cầu hỗ trợ'
                                    : 'Đặt ${service.name}')
                              : categorySlug != null
                              ? 'Yêu cầu di chuyển'
                              : 'Yêu cầu dịch vụ',
                          style: Theme.of(context).textTheme.titleLarge,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                      IconButton(
                        onPressed: sending
                            ? null
                            : () => Navigator.pop(context),
                        icon: const Icon(Icons.close),
                        tooltip: 'Đóng yêu cầu',
                      ),
                    ],
                  ),
                  body: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (service == null &&
                          edit == null &&
                          categorySlug == null) ...[
                        DropdownButtonFormField<String>(
                          initialValue: category,
                          isExpanded: true,
                          decoration: const InputDecoration(
                            labelText: 'Danh mục',
                          ),
                          items: requestCategories
                              .map(
                                (c) => DropdownMenuItem(
                                  value: c['id'].toString(),
                                  child: Text(c['name'].toString()),
                                ),
                              )
                              .toList(),
                          onChanged: (v) => update(() {
                            category = v!;
                            if (!mobility()) {
                              rideDestination = null;
                              destinationAddress = null;
                            }
                            showDraftPoints();
                          }),
                        ),
                        const SizedBox(height: AppLayout.lg),
                      ],
                      DetailSection(
                        child: Column(
                          children: [
                            pointRow(
                              step: 1,
                              title: meetingLabel(),
                              address: pickupAddress,
                              placeholder: pickupConfirmed
                                  ? mapPointAddress
                                  : 'Chọn trên bản đồ',
                              onTap: () async {
                                final point = await Navigator.of(context).push<LatLng>(
                                  MaterialPageRoute(
                                    builder: (_) => LocationPicker(
                                      initial: ridePickup,
                                      api: _api,
                                      title:
                                          'Chọn ${meetingLabel().toLowerCase()}',
                                      priceReference: priceFacts,
                                      pointLabel: meetingLabel(),
                                      currentLocation: _hasLocation
                                          ? _position
                                          : null,
                                      role: assistance()
                                          ? PickerPointRole.destination
                                          : PickerPointRole.pickup,
                                      fixedPoints: [
                                        if (driver != null)
                                          (
                                            point: driver,
                                            label: providerLabel(),
                                            role: PickerPointRole.provider,
                                          ),
                                        if (rideDestination
                                            case final destination?)
                                          (
                                            point: destination,
                                            label: 'Điểm đến',
                                            role: PickerPointRole.destination,
                                          ),
                                      ],
                                      routes: [
                                        if (_hasLocation)
                                          PickerRoute(
                                            from: _position,
                                            label:
                                                'Bạn đến ${meetingLabel().toLowerCase()}',
                                          ),
                                        if (driver != null)
                                          PickerRoute(
                                            from: driver,
                                            label:
                                                '${providerLabel()} đến ${meetingLabel().toLowerCase()}',
                                            vehicle: vehicle,
                                          ),
                                        if (rideDestination
                                            case final destination?)
                                          PickerRoute(
                                            to: destination,
                                            label: 'Điểm đón đến điểm đến',
                                            vehicle: vehicle,
                                          ),
                                      ],
                                    ),
                                  ),
                                );
                                if (point != null && context.mounted) {
                                  update(() {
                                    ridePickup = point;
                                    pickupConfirmed = true;
                                    pickupAddress = addressFor(point);
                                  });
                                  showDraftPoints();
                                  if (rideDestination != null) {
                                    await _drawRoute(
                                      ridePickup,
                                      rideDestination!,
                                      originLabel: 'Điểm đón',
                                    );
                                  } else {
                                    await previewPickup();
                                  }
                                  if (context.mounted) update(() {});
                                }
                              },
                            ),
                            if (service == null && mobility()) ...[
                              const Divider(height: 1),
                              pointRow(
                                step: 2,
                                title: 'Điểm đến (không bắt buộc)',
                                address: destinationAddress,
                                placeholder: 'Chọn trên bản đồ',
                                onTap: () async {
                                  final point = await Navigator.of(context)
                                      .push<LatLng>(
                                        MaterialPageRoute(
                                          builder: (_) => LocationPicker(
                                            initial:
                                                rideDestination ?? ridePickup,
                                            api: _api,
                                            title: 'Chọn điểm đến',
                                            pointLabel: 'Điểm đến',
                                            currentLocation: _hasLocation
                                                ? _position
                                                : null,
                                            role: PickerPointRole.destination,
                                            fixedPoints: [
                                              (
                                                point: ridePickup,
                                                label: 'Điểm đón',
                                                role: assistance()
                                                    ? PickerPointRole
                                                          .destination
                                                    : PickerPointRole.pickup,
                                              ),
                                            ],
                                            routes: [
                                              PickerRoute(
                                                from: ridePickup,
                                                label: 'Điểm đón đến điểm đến',
                                                vehicle: vehicle,
                                              ),
                                            ],
                                          ),
                                        ),
                                      );
                                  if (point != null && context.mounted) {
                                    update(() {
                                      rideDestination = point;
                                      destinationAddress = addressFor(point);
                                    });
                                    showDraftPoints();
                                    await _drawRoute(
                                      ridePickup,
                                      point,
                                      originLabel: 'Điểm đón',
                                    );
                                    if (context.mounted) update(() {});
                                  }
                                },
                              ),
                            ],
                          ],
                        ),
                      ),
                      if (_route != null || priceFacts != null)
                        Padding(
                          padding: const EdgeInsets.only(top: 12),
                          child: DetailSection(
                            title: service != null && rideDestination == null
                                ? '${providerLabel()} đến ${meetingLabel().toLowerCase()}'
                                : 'Lộ trình dự kiến',
                            child: DetailFacts(
                              facts: [
                                if (_route case final route?) ...[
                                  ('Quãng đường', route.distanceText),
                                  ('Thời gian', route.durationText),
                                ],
                                if (priceFacts != null)
                                  ('Giá tham khảo', priceFacts),
                              ],
                            ),
                          ),
                        ),
                      const SizedBox(height: 10),
                      TextFormField(
                        initialValue: requirement,
                        onChanged: (value) => requirement = value,
                        maxLength: 1000,
                        minLines: 1,
                        maxLines: 3,
                        decoration: InputDecoration(
                          counterText: '',
                          labelText: assistance()
                              ? 'Sự cố / Nội dung cần hỗ trợ'
                              : service == null
                              ? 'Nội dung yêu cầu'
                              : 'Ghi chú cho tài xế (không bắt buộc)',
                        ),
                      ),
                      if (service == null)
                        DetailSection(
                          title: 'Thời hạn công khai',
                          child: Wrap(
                            spacing: AppLayout.sm,
                            children: [
                              for (final m in [5, 10, 15])
                                ChoiceChip(
                                  label: Text('$m phút'),
                                  labelStyle: Theme.of(context).textTheme.labelLarge,
                                  selected: minutes == m,
                                  onSelected: (_) => update(() => minutes = m),
                                ),
                            ],
                          ),
                        ),
                      const SizedBox(height: AppLayout.md),
                      if (formError != null)
                        Text(
                          formError!,
                          style: TextStyle(
                            color: Theme.of(context).colorScheme.error,
                          ),
                        ),
                    ],
                  ),
                  footer: FilledButton(
                    onPressed: sending
                        ? null
                        : () async {
                            if (!pickupConfirmed) {
                              update(
                                () => formError =
                                    'Chọn ${meetingLabel().toLowerCase()} trên bản đồ.',
                              );
                              return;
                            }
                            if ((service == null || assistance()) &&
                                requirement.trim().isEmpty) {
                              update(
                                () => formError = 'Nhập nội dung bạn cần.',
                              );
                              return;
                            }
                            update(() => sending = true);
                            try {
                              final note = requirement.trim();
                              final result = await _api.command({
                                'type': edit == null ? 'create' : 'edit',
                                if (edit != null) 'requestId': edit['id'],
                                if (service != null) 'serviceId': service.id,
                                if (edit == null && service != null)
                                  'serviceTypeId': typeId,
                                if (edit == null && service == null)
                                  'categoryId': category,
                                'pickup': {
                                  'lat': ridePickup.latitude,
                                  'lng': ridePickup.longitude,
                                },
                                if (rideDestination != null)
                                  'destination': pointJson(rideDestination!),
                                if (edit != null && rideDestination == null)
                                  'destination': null,
                                if (note.isNotEmpty) 'requirement': note,
                                if (service == null)
                                  'durationSeconds': minutes * 60,
                              });
                              if (!mounted || !context.mounted) return;
                              Navigator.pop(context);
                              setState(() {
                                _requests = true;
                                _selected = null;
                                if (result is Map && result['pickup'] != null) {
                                  _focused = Map<String, dynamic>.from(result);
                                }
                              });
                              await _load();
                            } catch (e) {
                              if (context.mounted) {
                                update(() {
                                  sending = false;
                                  formError = mobileErrorMessage(e);
                                });
                              }
                            }
                          },
                    child: Text(
                      sending
                          ? 'Đang gửi…'
                          : edit != null
                          ? 'Lưu thay đổi'
                          : service == null
                          ? 'Đăng yêu cầu'
                          : assistance()
                          ? 'Gửi yêu cầu hỗ trợ'
                          : 'Đặt phương tiện',
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
    if (mounted) {
      setState(() {
        _requestPickup = null;
        _requestDestination = null;
        _routeVersion++;
        _route = null;
        _routeEndpoints = null;
        _routeSelected = false;
        _selectedRoutePoints = [];
        _loadingRoute = false;
      });
    }
  }

  Future<void> _selfLocation() async {
    if (!_hasLocation) return;
    final account = await showModalBottomSheet<bool>(
      context: context,
      useSafeArea: true,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (context) => SelfLocationSheet(
        api: _api,
        position: _position,
        onAccount: () => Navigator.pop(context, true),
      ),
    );
    if (!mounted) return;
    if (account == true) {
      await _account();
    } else {
      await _load(forceNearby: true);
    }
  }

  Future<void> _account() async {
    if (!await _login() || !mounted) return;
    await Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) => AccountScreen(
          api: _api,
          onEditService: (id) => _editProfile(id),
          onConfigureService: _owner,
          onLogout: () async {
            try {
              await _api.logout();
            } catch (_) {
              /* Local credentials are cleared by logout. */
            }
            if (mounted) {
              setState(() {
                _locationActor = null;
                _resetLocationActor();
                _snapshot = {};
                _preorders = [];
                _preorderError = null;
                _restored = false;
                _requests = false;
                _sharing = false;
                _route = null;
                _focused = null;
                _pushLaunch = null;
                _notificationRequestId = null;
                _deliveryOpensChat = false;
                _mobileNotices = [];
                _deliverySessionId = null;
                _deliveryOpen = false;
              });
            }
          },
        ),
      ),
    );
    if (mounted) await _load(forceNearby: true);
  }

  Future<void> _editProfile([String? id]) async {
    final saved = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) =>
            ServiceProfileScreen(api: _api, initial: _position, serviceId: id),
      ),
    );
    if (saved == true && mounted) {
      try {
        _api.user = Map<String, dynamic>.from(await _api.call('/auth/me'));
      } catch (_) {
        /* normal refresh can retry */
      }
      await _load(forceNearby: true);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Đã gửi hồ sơ xét duyệt.')),
        );
      }
    }
  }

  Future<void> _owner(Json service) async {
    try {
      final config = await _api.call('/connections/configuration');
      final detail = await _api.call('/services/${service['id']}');
      final current = rows(config['services'])
          .where((s) => s['id'] == service['id'])
          .firstOrNull;
      if (!mounted) return;
      final assignedModules = (detail['modules'] as List? ?? []);
      final enabledModules = {...(detail['enabledModules'] as List? ?? [])};
      final approvedCapacity = current?['capacity'] as int?;
      bool enabled = current?['enabled'] == true;
      bool saving = false;
      String? error;
      await showModalBottomSheet<void>(
        context: context,
        useSafeArea: true,
        showDragHandle: true,
        builder: (context) => StatefulBuilder(
          builder: (context, update) => SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(AppLayout.xl),
              child: ListView(
                shrinkWrap: true,
                children: [
                  Text(
                    service['name'] ?? 'Quản lý dịch vụ',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                  if (assignedModules.contains('delivery'))
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: const Icon(Icons.payments_outlined),
                      title: const Text('Giá giao hàng'),
                      subtitle: const Text(
                        'Giá cơ bản, số km và giá vượt ngưỡng',
                      ),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => showModalBottomSheet<void>(
                        context: context,
                        isScrollControlled: true,
                        useSafeArea: true,
                        showDragHandle: true,
                        builder: (_) => DeliveryTariffEditor(
                          api: _api,
                          serviceId: service['id'],
                        ),
                      ),
                    ),
                  if (detail['locationType'] == 'mobile')
                    const ListTile(
                      contentPadding: EdgeInsets.zero,
                      leading: Icon(Icons.my_location),
                      title: Text('GPS của điện thoại đang đăng nhập'),
                      subtitle: Text(
                        'Vị trí dịch vụ cập nhật cùng vị trí của bạn.',
                      ),
                    ),
                  for (final module in const {
                    'order_food': 'Nhận đặt món',
                    'delivery': 'Nhận giao hàng',
                  }.entries)
                    if (assignedModules.contains(module.key))
                      SwitchListTile(
                        title: Text(module.value),
                        value: enabledModules.contains(module.key),
                        onChanged: saving
                            ? null
                            : (value) async {
                                update(() => saving = true);
                                try {
                                  await _api.call(
                                    '/service-connections/services/${service['id']}/modules',
                                    method: 'POST',
                                    body: {
                                      'moduleCode': module.key,
                                      'isEnabled': value,
                                    },
                                    key: WorkspaceApi.commandKey(),
                                  );
                                  if (context.mounted) {
                                    update(() {
                                      if (value) {
                                        enabledModules.add(module.key);
                                      } else {
                                        enabledModules.remove(module.key);
                                      }
                                      error = null;
                                    });
                                  }
                                  await _load();
                                } catch (e) {
                                  if (context.mounted) {
                                    update(() => error = mobileErrorMessage(e));
                                  }
                                } finally {
                                  if (context.mounted) {
                                    update(() => saving = false);
                                  }
                                }
                              },
                      ),
                  if (current != null) ...[
                    SwitchListTile(
                      title: Text(
                        current['moduleCode'] == 'technical_assistance'
                            ? 'Nhận yêu cầu hỗ trợ'
                            : 'Nhận đặt xe',
                      ),
                      value: enabled,
                      onChanged: saving || approvedCapacity == null
                          ? null
                          : (value) async {
                              update(() => saving = true);
                              try {
                                await _api.call(
                                  '/connections/services/${service['id']}/configuration',
                                  method: 'POST',
                                  body: {
                                    'capacity': approvedCapacity,
                                    'enabled': value,
                                  },
                                );
                                if (context.mounted) {
                                  update(() {
                                    enabled = value;
                                    error = null;
                                  });
                                }
                                await _load();
                              } catch (e) {
                                if (context.mounted) {
                                  update(() => error = mobileErrorMessage(e));
                                }
                              } finally {
                                if (context.mounted) {
                                  update(() => saving = false);
                                }
                              }
                            },
                    ),
                    Text('Sức chứa đã duyệt: ${approvedCapacity ?? 'Chưa có'}'),
                    if (approvedCapacity == null)
                      const Text(
                        'Khai sức chứa trong hồ sơ dịch vụ để gửi duyệt.',
                      ),
                  ],
                  if (error != null)
                    Text(
                      error!,
                      style: TextStyle(
                        color: Theme.of(context).colorScheme.error,
                      ),
                    ),
                  if (current != null && approvedCapacity != null && enabled)
                    OutlinedButton(
                      onPressed: saving
                          ? null
                          : () async {
                              try {
                                await _api.command({
                                  'type': 'ready',
                                  'serviceId': service['id'],
                                });
                                await _load();
                                if (context.mounted) Navigator.pop(context);
                              } catch (e) {
                                if (context.mounted) {
                                  update(() => error = mobileErrorMessage(e));
                                }
                              }
                            },
                      child: const Text('Đã phục vụ xong · Sẵn sàng'),
                    ),
                ],
              ),
            ),
          ),
        ),
      );
    } catch (e) {
      _notice(mobileErrorMessage(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final ownIds = {
      ...rows(_api.user?['services']).map((s) => s['id']),
      ...rows(_snapshot['services'])
          .where((s) => s['mine'] == true)
          .map((s) => s['id']),
    };
    final filtered = _services
        .where((s) => !(s.isMobile && ownIds.contains(s.id)))
        .where(
          (s) =>
              (_categories.isEmpty || _categories.contains(s.categorySlug)) &&
              ('${s.name} ${s.address}'.toLowerCase().contains(
                _search.text.toLowerCase(),
              )),
        )
        .toList();
    final places = _places
        .where(
          (p) =>
              withinRadar(
                _position,
                LatLng(p.marker.latitude, p.marker.longitude),
                _radius,
              ) &&
              '${p.marker.name} ${p.marker.address} ${p.marker.categoryName}'
                  .toLowerCase()
                  .contains(_search.text.toLowerCase()),
        )
        .toList();
    final tourismCategories = <String>{
      for (final p in places)
        for (final c in rows(p.properties['categories']))
          if ((c['name']?.toString() ?? '').trim().isNotEmpty)
            c['name'].toString().trim(),
    }.toList();
    final filteredPlaces = places
        .where(
          (p) =>
              _tourismCategory == null ||
              rows(p.properties['categories'])
                  .any((c) => c['name'] == _tourismCategory),
        )
        .toList();
    final markers = _aiMapStageActive && _aiStagedMarkers.isNotEmpty
        ? <NearbyService>[
            ..._aiStagedMarkers,
            if (_selected != null &&
                !_aiStagedMarkers.any((m) => m.id == _selected!.id))
              _selected!,
          ]
        : <NearbyService>[
            if (_layer != 'tourism') ...filtered,
            if (_layer != 'services') ...filteredPlaces.map((p) => p.marker),
          ];
    final actorId = _api.user?['id']?.toString() ?? '';
    final count =
        rows(_snapshot['requests']).where(liveRequest).length +
        _preorders
            .where((s) => localRequestGroup(s, actorId) != 'history')
            .length;
    final capability = rows(_snapshot['services'])
        .where((s) => s['id'] == _selected?.id)
        .firstOrNull;
    final types = rows(_snapshot['serviceTypes']);
    final categories = rows(_snapshot['requestCategories']);
    final requests = rows(_snapshot['requests'])
        .where((r) => r['status'] == 'PENDING_OFFERS')
        .map(
          (r) => <String, dynamic>{
            ...r,
            'mapLabel':
                '${categories.where((c) => c['id'] == r['categoryId']).firstOrNull?['name'] ?? types.where((t) => t['id'] == r['serviceTypeId']).firstOrNull?['name'] ?? 'Yêu cầu dịch vụ'}\n${r['requirement'] ?? ''}',
          },
        )
        .toList();
    for (final s in _preorders.where(
      (item) =>
          item['kind'] == 'COLLECTION' &&
          item['status'] == 'PENDING' &&
          item['serviceId'] == null,
    )) {
      final details = s['details'] is Map ? s['details'] as Map : const {};
      final point = details['pickup'] ?? details['pickupArea'];
      if (point is Map && point['lat'] != null && point['lng'] != null) {
        requests.add({
          'id': s['id'],
          'mapKind': 'delivery',
          'pickup': point,
          'mapLabel': 'Lấy–giao hộ\n${details['summary'] ?? ''}',
        });
      }
    }
    for (final r in rows(
      _snapshot['requests'],
    ).where((r) => r['status'] == 'ACCEPTED')) {
      final positions = _snapshot['positions']?[r['id']] as Map?;
      final peer = positions?.entries
          .where((e) => e.key != _api.user?['id'])
          .firstOrNull
          ?.value;
      if (peer is Map && peer['point'] is Map) {
        requests.add({
          ...r,
          'pickup': peer['point'],
          'mapLabel': r['customerId'] == _api.user?['id']
              ? 'Phương tiện của bạn'
              : 'Khách hàng',
        });
      }
    }
    for (final pair in [
      ('pickup', _deliveryPickup),
      ('dropoff', _deliveryDropoff),
    ]) {
      if (pair.$2 != null) {
        requests.add({
          'id': 'delivery-${pair.$1}',
          'draggable': _deliverySessionId == null,
          'pickup': pointJson(pair.$2!),
          'mapLabel': pair.$1 == 'pickup' ? '1 · Lấy hàng' : '2 · Nhận hàng',
          'deliveryStop': pair.$1 == 'pickup' ? 1 : 2,
        });
      }
    }
    for (final (point, label, role) in [
      (
        _requestPickup,
        _requestPointLabel,
        _requestPointLabel.startsWith('Điểm đến hỗ trợ')
            ? PickerPointRole.destination
            : PickerPointRole.pickup,
      ),
      (_requestDestination, 'Điểm đến', PickerPointRole.destination),
    ]) {
      if (point != null) {
        requests.add({
          'id': 'request-draft-${role.name}',
          'pickup': pointJson(point),
          'mapLabel': label,
          'pickerRole': role,
        });
      }
    }
    final content = _requests
        ? ConnectionSheet(
            key: ValueKey(_notificationOpenCount),
            initialRequestId: _notificationRequestId,
            api: _api,
            snapshot: _snapshot,
            localSessions: _preorders,
            extraContent: (tab) {
              final preorderFirst = _preorders.any(
                (session) =>
                    session['id'] == _notificationRequestId &&
                    session['kind'] == 'PREORDER' &&
                    localRequestGroup(session, _api.user?['id'] ?? '') == tab,
              );
              final preorderList = tab == 'current'
                  ? const SizedBox.shrink()
                  : PreorderSessions(
                      api: _api,
                      sessions: _preorders,
                      actor: _api.user?['id'] ?? '',
                      history: tab == 'history',
                      initialSessionId: _notificationRequestId,
                      onViewed: (id) => _noticeViewed('preorder', id),
                      onRequestDelivery: _openDeliveryFromPreorder,
                      command: (command) async {
                        await _api.call(
                          '/service-connections/commands',
                          method: 'POST',
                          body: command,
                          key: WorkspaceApi.commandKey(),
                        );
                        await _load();
                      },
                    );
              return Column(
                children: [
                  if (preorderFirst) preorderList,
                  DeliverySessionList(
                    actor: _api.user?['id'] ?? '',
                    sessions: _preorders,
                    tab: tab,
                    onOpen: (s) => _openDelivery(session: s),
                  ),
                  if (!preorderFirst) preorderList,
                ],
              );
            },
            actor: _api.user?['id'] ?? '',
            busy: _busy,
            viewingDetail: _focused != null,
            routeSummary: _route == null
                ? null
                : '${_route!.durationText} · ${_route!.distanceText}',
            error: _error,
            syncError: _preorderError,
            onRefresh: _load,
            act: _act,
            onCreate: _newRequest,
            onClose: _closeMapPanel,
            onFocus: _focus,
            onViewed: (id) => _noticeViewed('booking', id),
            onEdit: (r) => _create(edit: r),
            sharing: _sharing,
            onShare: _share,
          )
        : _place != null
        ? TourismDetail(
            place: _place!,
            onReport: () => _reportPlace(_place!),
            route: _route,
            vehicle: _navVehicle,
            onClose: _closeMapPanel,
            onSwitchVehicle: (v) {
              if (!_hasLocation || _place == null) return;
              unawaited(
                _drawRoute(
                  _position,
                  LatLng(_place!.marker.latitude, _place!.marker.longitude),
                  vehicle: v,
                  startsAtUser: true,
                  destinationLabel: _place!.marker.name,
                  preserveExistingRoute: true,
                ),
              );
            },
            onStopRoute: () => setState(_clearDirections),
            onExternalMap: _place == null
                ? null
                : () => unawaited(
                    _openExternalMap(
                      LatLng(_place!.marker.latitude, _place!.marker.longitude),
                      isMobileService: false,
                      label: _place!.marker.name,
                    ),
                  ),
            onRoute: () async {
              if (!_hasLocation) await _locate();
              if (_hasLocation && _place != null) {
                await _drawRoute(
                  _position,
                  LatLng(_place!.marker.latitude, _place!.marker.longitude),
                  vehicle: _navVehicle,
                  startsAtUser: true,
                  destinationLabel: _place!.marker.name,
                );
              }
            },
          )
        : _selected != null
        ? ServiceDetailPanel(
            api: _api,
            login: () => _login(restoreRequests: false),
            reviewSummary: _reviewSummary,
            service: _selected!,
            key: ValueKey(_selected!.id),
            menu:
                (capability?['enabledModules'] as List? ?? []).contains(
                      'order_food',
                    ) ||
                    (_selected!.connectionDetails['menu'] as List? ?? [])
                        .isNotEmpty
                ? PreorderMenu(
                    key: ValueKey(_selected!.id),
                    api: _api,
                    serviceId: _selected!.id,
                    owner: capability?['mine'] == true,
                    login: _login,
                    onCreated: () {
                      setState(() {
                        _selected = null;
                        _requests = true;
                      });
                      _load();
                    },
                  )
                : null,
            address: _selected!.isMobile
                ? (_liveAddress ?? 'Vị trí hiện tại trên bản đồ')
                : _selected!.address,
            route: _route,
            vehicle: _navVehicle,
            loadingRoute: _loadingRoute,
            owner: capability?['mine'] == true,
            bookingEnabled: capability?['bookingEnabled'] == true,
            available: capability?['available'] == true,
            onClose: _closeMapPanel,
            onSwitchVehicle: (v) {
              if (!_hasLocation || _selected == null) return;
              unawaited(
                _drawRoute(
                  _position,
                  LatLng(_selected!.latitude, _selected!.longitude),
                  vehicle: v,
                  startsAtUser: true,
                  serviceId: _selected!.id,
                  preserveExistingRoute: true,
                ),
              );
            },
            onStopRoute: () => setState(_clearDirections),
            onExternalMap: _selected == null
                ? null
                : () => unawaited(
                    _openExternalMap(
                      LatLng(_selected!.latitude, _selected!.longitude),
                      isMobileService: _selected!.isMobile,
                      label: _selected!.name,
                    ),
                  ),
            onDelivery:
                (capability?['enabledModules'] as List? ?? []).contains(
                  'delivery',
                ) &&
                    _selected!.operatingStatus.toUpperCase() == 'AVAILABLE'
                ? () => _openDelivery(service: _selected)
                : null,
            onBook: () => _create(service: _selected),
            onManage: _account,
            onServingRoute: () {
              final service = _selected;
              if (service == null || service.servingRoute.isEmpty) return;
              final show =
                  _visibleServingRouteId != service.id || _route != null;
              setState(() {
                _clearDirections();
                _visibleServingRouteId = show ? service.id : null;
              });
              if (show) {
                _map.currentState?.fitRoute(
                  service.servingRoute,
                  frameEndpoints: true,
                );
              }
            },
            showingServingRoute:
                _route == null && _visibleServingRouteId == _selected!.id,
            onRoute: () async {
              if (!_hasLocation) await _locate();
              if (_hasLocation && _selected != null) {
                await _drawRoute(
                  _position,
                  LatLng(_selected!.latitude, _selected!.longitude),
                  vehicle: _navVehicle,
                  startsAtUser: true,
                  serviceId: _selected!.id,
                );
              }
            },
          )
        : RadarResults(
            places: _layer == 'services' ? [] : filteredPlaces,
            services: _layer == 'tourism' ? [] : filtered,
            center: _position,
            radiusKm: _radius,
            tourismCategories: _layer == 'services' ? const [] : tourismCategories,
            selectedTourismCategory: _tourismCategory,
            onTourismCategoryChanged: (cat) =>
                setState(() => _tourismCategory = cat),
            loading:
                (_layer != 'services' && _tourismLoading) ||
                (_layer != 'tourism' && _nearbyLoading),
            error:
                [
                  if (_layer != 'services' && _tourismError != null)
                    _tourismError!,
                  if (_layer != 'tourism' && _nearbyError != null)
                    _nearbyError!,
                ].where((e) => e.isNotEmpty).join(' ').isEmpty
                ? null
                : [
                    if (_layer != 'services' && _tourismError != null)
                      _tourismError!,
                    if (_layer != 'tourism' && _nearbyError != null)
                      _nearbyError!,
                  ].join(' '),
            onRetry: () {
              _load(forceNearby: true);
              _loadTourism();
              unawaited(_loadCatalog());
            },
            onPlace: _selectPlace,
            onService: _selectService,
          );
    final focusMode =
        _deliveryOpen ||
        _requests ||
        _place != null ||
        _selected != null ||
        _aiOpen ||
        _toursOpen;
    final panelOpen =
        !_deliveryOpen &&
        !_aiOpen &&
        !_toursOpen &&
        (_requests || _place != null || _selected != null || _exploreOpen);
    return Scaffold(
      key: _scaffold,
      resizeToAvoidBottomInset: false,
      drawerScrimColor: const Color(0xFF0D2E28).withValues(alpha: .28),
      drawer: WorkspaceSidebar(
        name: _api.user?['fullName'],
        pending: count,
        dark: widget.isDark,
        onTheme: widget.onToggleTheme,
        onExplore: () {
          Navigator.pop(context);
          _closeMapPanel();
        },
        onList: () {
          Navigator.pop(context);
          setState(() {
            _clearDirections();
            _exploreOpen = true;
            _requests = false;
            _place = null;
            _selected = null;
            _aiOpen = false;
            _toursOpen = false;
          });
        },
        onAi: () {
          Navigator.pop(context);
          _openAiAssistant();
        },
        onTours: () {
          Navigator.pop(context);
          _openTourPlans();
        },
        onRequests: () {
          Navigator.pop(context);
          _openRequestHub();
        },
        onAccount: () {
          Navigator.pop(context);
          _account();
        },
      ),
      body: Stack(
        children: [
          Positioned.fill(
            child:
                widget.mapBuilder?.call(context) ??
                GoongMapView(
                  key: _map,
                  styleUrl: AppEnv.goongStyleUrl(
                    dark: widget.isDark,
                    satellite: false,
                  ),
                  initialCenter: _position,
                  initialZoom: 15.5,
                  userPosition: _position,
                  services: markers,
                  selectedService: _place?.marker ?? _selected,
                  selectedServiceRating:
                      _place == null &&
                          _selected != null &&
                          _reviewSummary != null
                      ? reviewSummaryLabel(_reviewSummary!)
                      : null,
                  showRadar: _hasLocation && !focusMode,
                  radarPanelFraction: _exploreOpen ? .5 : .18,
                  radiusKm: _radius,
                  isNavigating: false,
                  showUser: _hasLocation,
                  userMoving: _moving,
                  userBearing: _bearing,
                  onUserTap: _selfLocation,
                  vehiclePosition: _position,
                  vehicleBearing: 0,
                  routeOrigin: _route == null ? null : _routeEndpoints?.origin,
                  routeDestination: _route == null ? null : _directionTarget,
                  routePoints:
                      _route?.points ??
                      (_visibleServingRouteId == _selected?.id
                          ? _selected?.servingRoute
                          : null) ??
                      const [],
                  publishedServiceRoute:
                      _route == null &&
                      (_selected?.servingRoute.isNotEmpty ?? false) &&
                      _visibleServingRouteId == _selected?.id,
                  waterwayServiceRoute:
                      _route == null &&
                      (_selected?.isWaterwayServingRoute ?? false) &&
                      _visibleServingRouteId == _selected?.id,
                  routeLegs: _deliveryRoutes.isNotEmpty
                      ? _deliveryRoutes.map((r) => r.points).toList()
                      : _aiTourRouteLegs,
                  routeSelected: _routeSelected,
                  selectedRoutePoints: _selectedRoutePoints,
                  onDraftDrag: (id, p) =>
                      _deliveryPanelKey.currentState?.movePoint(
                        id == 'delivery-pickup' ? 'pickup' : 'dropoff',
                        p,
                      ),
                  onRouteTap: _route != null || _deliveryRoutes.isNotEmpty
                      ? _routeMenu
                      : null,
                  onPointTap: _pointTap,
                  requests: requests,
                  onRequestTap: (r) {
                    if (r['mapKind'] == 'delivery') {
                      final session = _preorders
                          .where((item) => item['id'] == r['id'])
                          .firstOrNull;
                      if (session != null) {
                        unawaited(_openDelivery(session: session));
                      }
                      return;
                    }
                    setState(() {
                      _notificationRequestId = r['id']?.toString();
                      _notificationOpenCount++;
                      _requests = true;
                    });
                    final original = rows(_snapshot['requests'])
                        .where((item) => item['id'] == r['id'])
                        .firstOrNull;
                    if (original != null) _focus(original);
                  },
                  onServiceTap: (service) {
                    final place = _places
                        .where((p) => p.marker.id == service.id)
                        .firstOrNull;
                    if (place != null) {
                      _selectPlace(place);
                    } else {
                      _selectService(service);
                    }
                  },
                  onMapTap: _closeMapPanel,
                  onGesture: () {
                    if (_exploreOpen) setState(() => _exploreOpen = false);
                  },
                ),
          ),
          if (_deliveryOpen)
            Positioned(
              left: 12,
              right: 12,
              bottom: 12 + MediaQuery.viewInsetsOf(context).bottom,
              child: SafeArea(
                top: false,
                child: Material(
                  color: theme.colorScheme.surface,
                  borderRadius: BorderRadius.circular(22),
                  clipBehavior: Clip.antiAlias,
                  child: ConstrainedBox(
                    constraints: BoxConstraints(
                      maxHeight:
                          (MediaQuery.sizeOf(context).height -
                                  MediaQuery.viewInsetsOf(context).bottom -
                                  MediaQuery.paddingOf(context).top -
                                  32)
                              .clamp(
                                0.0,
                                MediaQuery.sizeOf(context).height *
                                    _requestSheetFraction,
                              )
                              .toDouble(),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(14, 8, 14, 12),
                      child: DeliveryPanel(
                        key: _deliveryPanelKey,
                        api: _api,
                        openChat: _deliveryOpensChat,
                        linkedPreorderId: _linkedPreorderId,
                        initialSummary: _deliveryInitialSummary,
                        initialPickupAddress: _deliveryInitialPickupAddress,
                        onChatViewed: (id) =>
                            _noticeViewed('delivery_chat', id),
                        onSession: (id) {
                          if (mounted) {
                            setState(() => _deliverySessionId = id);
                          }
                        },
                        serviceId: _deliveryServiceId,
                        serviceName: _deliveryName,
                        sessionId: _deliverySessionId,
                        initialPickup: _seedPickup,
                        initialDropoff: _seedDropoff,
                        currentLocation: _hasLocation ? _position : null,
                        handoffLocation: _handoffLocation,
                        locate: () async {
                          await _locate();
                          return _hasLocation ? _position : null;
                        },
                        pickPoint: _pickDelivery,
                        onRoutes: (routes) {
                          if (!mounted) return;
                          setState(() => _deliveryRoutes = routes);
                          if (routes.isNotEmpty) {
                            _map.currentState?.fitRoute(
                              routes.expand((r) => r.points).toList(),
                              panelFraction: _requestSheetFraction,
                              topInset: 96,
                              directionEndpoints: true,
                            );
                          }
                        },
                        onPoints: (a, b) {
                          if (mounted && _deliveryOpen) {
                            WidgetsBinding.instance.addPostFrameCallback((_) {
                              if (mounted && _deliveryOpen) {
                                setState(() {
                                  _deliveryPickup = a;
                                  _deliveryDropoff = b;
                                });
                                if (_deliveryRoutes.isEmpty &&
                                    (a != null || b != null)) {
                                  _map.currentState?.fitRoute(
                                    [?a, ?b],
                                    panelFraction: _requestSheetFraction,
                                    topInset: 96,
                                    directionEndpoints: true,
                                  );
                                }
                              }
                            });
                          }
                        },
                        onEnded: _closeDelivery,
                        onClose: _closeDelivery,
                        onChanged: _load,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          SafeArea(
            child: LayoutBuilder(
              builder: (context, viewport) {
                final wide = viewport.maxWidth >= 700;
                final panelWidth = wide ? 392.0 : viewport.maxWidth - 32;
                final directionService = _services
                    .where((s) => s.id == _directionServiceId)
                    .firstOrNull;
                final target = _directionTarget?.position;
                return Stack(
                  children: [
                    if (!_nearNavigation &&
                        _routeEndpoints?.origin.isUser == true &&
                        _hasLocation &&
                        target != null &&
                        const Distance(roundResult: false)(_position, target) <
                            100 &&
                        !_deliveryOpen)
                      Positioned(
                        top: 12,
                        left: 16,
                        right: wide ? null : 16,
                        width: wide ? 392 : null,
                        child: NearApproachCard(
                          origin: _position,
                          target: target,
                          gps: _navigationPositionValid,
                          accuracy: (_resolvedLocation?['accuracy'] as num?)
                              ?.toDouble(),
                          capturedAt: _resolvedLocation?['capturedAt'] is num
                              ? DateTime.fromMillisecondsSinceEpoch(
                                  (_resolvedLocation!['capturedAt'] as num)
                                      .toInt(),
                                )
                              : null,
                          targetFresh:
                              _selected?.isMobile != true ||
                              (directionService != null &&
                                  _nearbyAt != null &&
                                  DateTime.now().difference(_nearbyAt!) <
                                      const Duration(seconds: 15)),
                          onClose: () => setState(_clearDirections),
                          onOpen: () => setState(() => _nearNavigation = true),
                        ),
                      ),
                    Positioned(
                      top: 12,
                      left: 16,
                      right: wide ? null : 16,
                      width: wide ? 460 : null,
                      child: _MapPresence(
                        visible: !focusMode,
                        fromTop: true,
                        child: WorkspaceMapHeader(
                          search: _search,
                          layer: _layer,
                          categories: _categories,
                          catalogCategories: _catalogCategories,
                          categoryError: _categoryError,
                          onRetryCategories: () {
                            unawaited(_loadCatalog());
                          },
                          onMenu: () => _scaffold.currentState?.openDrawer(),
                          onSearch: (_) => setState(() {
                            _clearDirections();
                            _exploreOpen = _search.text.isNotEmpty;
                            _place = null;
                            _selected = null;
                            _requests = false;
                          }),
                          onCategories: (v) => setState(() {
                            _categories = v;
                            _exploreOpen = true;
                          }),
                          onLayer: (v) => setState(() {
                            _clearDirections();
                            _layer = v;
                            _place = null;
                            _selected = null;
                          }),
                        ),
                      ),
                    ),
                    Positioned(
                      top: focusMode ? 12 : 124,
                      left: 16,
                      right: 16,
                      child: AiMapDirectorBanner(
                        visible: _aiMapStageActive && !_aiOpen && !_toursOpen,
                        meta: _aiMapStageLabel,
                        onClose: _exitAiMapStage,
                      ),
                    ),
                    Positioned(
                      top: 154,
                      right: 16,
                      child: _MapPresence(
                        visible: !focusMode,
                        fromTop: true,
                        child: WorkspaceMapTools(
                          onZoomIn: () => _map.currentState?.zoomBy(1),
                          onZoomOut: () => _map.currentState?.zoomBy(-1),
                          radius: _radius,
                          dark: widget.isDark,
                          onTheme: widget.onToggleTheme,
                          onRadius: (v) {
                            setState(() => _radius = v);
                            _map.currentState?.fitRadar(
                              _position,
                              v,
                              panelFraction: _exploreOpen ? .5 : .18,
                            );
                            _load(forceNearby: true);
                            _loadTourism();
                            unawaited(_loadCatalog());
                          },
                        ),
                      ),
                    ),
                    if (!panelOpen && !_deliveryOpen && _route == null)
                      Positioned(
                        bottom: 96,
                        left: wide ? null : 16,
                        right: 16,
                        width: wide ? 392 : null,
                        child: WorkspaceExplorePeek(
                          places: _layer == 'services' ? 0 : filteredPlaces.length,
                          services: _layer == 'tourism' ? 0 : filtered.length,
                          onOpen: () => setState(() => _exploreOpen = true),
                        ),
                      ),
                    if (!panelOpen &&
                        !_deliveryOpen &&
                        _route != null &&
                        target != null &&
                        _directionTarget != null)
                      Positioned(
                        bottom: 96,
                        left: wide ? null : 16,
                        right: 16,
                        width: wide ? 392 : null,
                        child: CollapsedRouteBanner(
                          destinationLabel:
                              _selected?.name ??
                              _place?.marker.name ??
                              directionService?.name ??
                              _directionTarget!.label,
                          route: _route!,
                          vehicle: _navVehicle,
                          loading: _loadingRoute,
                          onSwitchVehicle: (v) {
                            final origin =
                                _routeEndpoints?.origin.position ?? _position;
                            final startsAtUser =
                                _routeEndpoints?.origin.isUser ?? _hasLocation;
                            unawaited(
                              _drawRoute(
                                origin,
                                target,
                                vehicle: v,
                                startsAtUser: startsAtUser,
                                originLabel:
                                    _routeEndpoints?.origin.label ??
                                    'Điểm xuất phát',
                                destinationLabel: _directionTarget!.label,
                                serviceId: _directionServiceId,
                                preserveExistingRoute: true,
                              ),
                            );
                          },
                          onExternalMap: () => unawaited(
                            _openExternalMap(
                              target,
                              isMobileService:
                                  directionService?.isMobile == true,
                              label:
                                  _selected?.name ??
                                  _place?.marker.name ??
                                  directionService?.name ??
                                  _directionTarget!.label,
                            ),
                          ),
                          onStop: () => setState(_clearDirections),
                        ),
                      ),
                    Positioned(
                      bottom: 12,
                      left: wide ? null : 16,
                      right: 16,
                      width: wide ? 392 : null,
                      child: AnimatedSwitcher(
                        duration: MediaQuery.disableAnimationsOf(context)
                            ? Duration.zero
                            : const Duration(milliseconds: 300),
                        switchInCurve: Curves.easeOutCubic,
                        switchOutCurve: Curves.easeInCubic,
                        transitionBuilder: (child, animation) => FadeTransition(
                          opacity: animation,
                          child: SlideTransition(
                            position: Tween<Offset>(
                              begin: const Offset(0, .18),
                              end: Offset.zero,
                            ).animate(animation),
                            child: child,
                          ),
                        ),
                        child: !panelOpen
                            ? const SizedBox.shrink(key: ValueKey("closed"))
                            : MapFloatingSurface(
                                key: ValueKey(
                                  _requests
                                      ? "requests"
                                      : _place?.marker.id ??
                                            _selected?.id ??
                                            "discovery",
                                ),
                                radius: 30,
                                child: _requests
                                    ? SizedBox(
                                        height:
                                            viewport.maxHeight *
                                            _requestSheetFraction,
                                        child: content,
                                      )
                                    : ConstrainedBox(
                                        constraints: BoxConstraints(
                                          minHeight: _exploreOpen
                                              ? viewport.maxHeight * .5
                                              : _place != null ||
                                                    _selected != null
                                              ? viewport.maxHeight *
                                                    _requestSheetFraction
                                              : 0,
                                          maxHeight:
                                              viewport.maxHeight *
                                              _requestSheetFraction,
                                        ),
                                        child: SingleChildScrollView(
                                          key: PageStorageKey(
                                            _requests
                                                ? 'requests'
                                                : _place?.marker.id ??
                                                      _selected?.id ??
                                                      'discovery',
                                          ),
                                          padding: const EdgeInsets.fromLTRB(
                                            20,
                                            8,
                                            20,
                                            20,
                                          ),
                                          child: Column(
                                            mainAxisSize: MainAxisSize.min,
                                            crossAxisAlignment:
                                                CrossAxisAlignment.stretch,
                                            children: [
                                              Center(
                                                child: IconButton(
                                                  tooltip: 'Thu gọn khung',
                                                  onPressed: _closeMapPanel,
                                                  icon: Container(
                                                    width: 38,
                                                    height: 5,
                                                    decoration: BoxDecoration(
                                                      color: theme
                                                          .colorScheme
                                                          .outline,
                                                      borderRadius:
                                                          BorderRadius.circular(
                                                            5,
                                                          ),
                                                    ),
                                                  ),
                                                  style: IconButton.styleFrom(
                                                    minimumSize: const Size(
                                                      64,
                                                      28,
                                                    ),
                                                    padding: EdgeInsets.zero,
                                                  ),
                                                ),
                                              ),
                                              content,
                                            ],
                                          ),
                                        ),
                                      ),
                              ),
                      ),
                    ),
                    Positioned(
                      bottom: 20,
                      left: wide ? null : 16,
                      right: 16,
                      width: wide ? panelWidth : null,
                      child: _MapPresence(
                        visible: !panelOpen && !_deliveryOpen && !_aiOpen && !_toursOpen,
                        child: WorkspaceRequestAction(
                          onCreate: _openRequestHub,
                          onLocate: () => _locate(),
                          onAi: _openAiAssistant,
                          pending: count,
                        ),
                      ),
                    ),
                    if (_aiOpen || _toursOpen)
                      Positioned(
                        left: wide ? null : 12,
                        right: 12,
                        bottom: 12 + MediaQuery.viewInsetsOf(context).bottom,
                        width: wide ? 420 : null,
                        child: MapFloatingSurface(
                          radius: 28,
                          child: SizedBox(
                            height: (viewport.maxHeight -
                                    MediaQuery.viewInsetsOf(context).bottom -
                                    24)
                                .clamp(260.0, viewport.maxHeight * .78)
                                .toDouble(),
                            child: _aiOpen
                                ? AiAssistantSheet(
                                    controller: _aiController,
                                    aiApi: _aiApi,
                                    isAuthenticated: _api.authenticated,
                                    userLocation: _hasLocation
                                        ? _position
                                        : null,
                                    radiusKm: _radius,
                                    onClose: () =>
                                        setState(() => _aiOpen = false),
                                    onOpenTours: _openTourPlans,
                                    onRequireAuth: () =>
                                        _login(restoreRequests: false),
                                    onCoordinateMap: (payload) => unawaited(
                                      _handleAiCoordinateMap(payload),
                                    ),
                                    onOpenEntityDetail: (ref) => unawaited(
                                      _openAiReferenceDetail(ref),
                                    ),
                                    onNavigateEntity: (ref) => unawaited(
                                      _navigateToAiReference(ref),
                                    ),
                                    onPreviewTourOnMap: (
                                      draft, {
                                      dayNumber,
                                      period,
                                    }) =>
                                        _previewTourOnMap(
                                          draft,
                                          dayNumber: dayNumber,
                                          period: period,
                                          fromAi: true,
                                        ),
                                    onNavigateStop: (stop) => unawaited(
                                      _navigateToAiReference(
                                        stop.toReference(),
                                      ),
                                    ),
                                    onOpenStopDetail: (stop) => unawaited(
                                      _openAiReferenceDetail(
                                        stop.toReference(),
                                      ),
                                    ),
                                    onPickLocationOnMap:
                                        _pickLocationForAiDraft,
                                    onPreviewLocation: (point, label) {
                                      setState(() => _aiOpen = false);
                                      _map.currentState?.animateTo(point, 16);
                                    },
                                    onPublicRequestSubmitted: () {
                                      unawaited(_load());
                                      ScaffoldMessenger.of(
                                        context,
                                      ).showSnackBar(
                                        const SnackBar(
                                          content: Text(
                                            'Đã phát yêu cầu công khai đến các dịch vụ gần bạn.',
                                          ),
                                        ),
                                      );
                                    },
                                  )
                                : TourPlansSheet(
                                    aiApi: _aiApi,
                                    isAuthenticated: _api.authenticated,
                                    onClose: () =>
                                        setState(() => _toursOpen = false),
                                    onRequireAuth: () =>
                                        _login(restoreRequests: false),
                                    onOpenAiAssistant: _openAiAssistant,
                                    onPreviewTourOnMap: (
                                      draft, {
                                      dayNumber,
                                      period,
                                    }) =>
                                        _previewTourOnMap(
                                          draft,
                                          dayNumber: dayNumber,
                                          period: period,
                                        ),
                                    onNavigateStop: (stop) => unawaited(
                                      _navigateToAiReference(
                                        stop.toReference(),
                                      ),
                                    ),
                                    onOpenStopDetail: (stop) => unawaited(
                                      _openAiReferenceDetail(
                                        stop.toReference(),
                                      ),
                                    ),
                                    onPreviewPoint: (point, label) {
                                      _map.currentState?.animateTo(point, 16);
                                    },
                                  ),
                          ),
                        ),
                      ),
                    if (_loadingRoute)
                      const Positioned(
                        top: 138,
                        left: 36,
                        right: 36,
                        child: LinearProgressIndicator(
                          semanticsLabel: 'Đang tìm tuyến đường',
                        ),
                      ),
                  ],
                );
              },
            ),
          ),
          if (_foreground &&
              _mobileNotices.isNotEmpty &&
              _mobileNotices.first['actor'] == _api.user?['id'])
            Positioned(
              top: MediaQuery.paddingOf(context).top + 150,
              right: 16,
              left: 16,
              child: Align(
                alignment: Alignment.topCenter,
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 460),
                  child: _MobileNoticeBanner(
                    notice: _mobileNotices.first,
                    count: _mobileNotices.length,
                    onOpen: () =>
                        unawaited(_openMobileNotice(_mobileNotices.first)),
                    onDismiss: () {
                      final notice = _mobileNotices.first;
                      unawaited(
                        BookingPushClient.dismissAnswered(
                          notice['actor']!,
                          notice['alertId']!,
                          0,
                        ),
                      );
                    },
                  ),
                ),
              ),
            ),
          if (_nearNavigation &&
              _routeEndpoints?.origin.isUser == true &&
              _directionTarget != null)
            Positioned.fill(
              child: BlockSemantics(
                child: NearApproachCard(
                  fullScreen: true,
                  destinationTitle:
                      _selected?.name ?? _place?.marker.name ?? 'Điểm đến',
                  origin: _position,
                  target: _directionTarget!.position,
                  gps: _navigationPositionValid,
                  accuracy: (_resolvedLocation?['accuracy'] as num?)
                      ?.toDouble(),
                  capturedAt: _resolvedLocation?['capturedAt'] is num
                      ? DateTime.fromMillisecondsSinceEpoch(
                          (_resolvedLocation!['capturedAt'] as num).toInt(),
                        )
                      : null,
                  targetFresh:
                      _selected?.isMobile != true ||
                      (_services.any((s) => s.id == _directionServiceId) &&
                          _nearbyAt != null &&
                          DateTime.now().difference(_nearbyAt!) <
                              const Duration(seconds: 15)),
                  onClose: () => setState(_clearDirections),
                  onMap: () => setState(() => _nearNavigation = false),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _MobileNoticeBanner extends StatelessWidget {
  final Map<String, String> notice;
  final int count;
  final VoidCallback onOpen, onDismiss;

  const _MobileNoticeBanner({
    required this.notice,
    required this.count,
    required this.onOpen,
    required this.onDismiss,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Semantics(
      liveRegion: true,
      child: Material(
        color: theme.colorScheme.surface,
        elevation: 3,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: BorderSide(color: theme.colorScheme.outlineVariant),
        ),
        clipBehavior: Clip.antiAlias,
        child: ListTile(
          leading: Icon(
            Icons.notifications_active_outlined,
            color: theme.colorScheme.primary,
          ),
          title: Text(notice['title'] ?? 'Thông báo LOCA'),
          subtitle: Text(
            count > 1
                ? 'Xem cập nhật · ${count - 1} thông báo khác'
                : 'Xem cập nhật',
          ),
          onTap: onOpen,
          trailing: IconButton(
            tooltip: 'Bỏ qua thông báo',
            onPressed: onDismiss,
            icon: const Icon(Icons.close),
          ),
        ),
      ),
    );
  }
}

class _MapPresence extends StatelessWidget {
  final bool visible, fromTop;
  final Widget child;
  const _MapPresence({
    required this.visible,
    required this.child,
    this.fromTop = false,
  });
  @override
  Widget build(BuildContext context) {
    final duration = MediaQuery.disableAnimationsOf(context)
        ? Duration.zero
        : const Duration(milliseconds: 240);
    return IgnorePointer(
      ignoring: !visible,
      child: ExcludeSemantics(
        excluding: !visible,
        child: AnimatedSlide(
          offset: visible ? Offset.zero : Offset(0, fromTop ? -1.15 : 1.15),
          duration: duration,
          curve: Curves.easeInOutCubic,
          child: AnimatedOpacity(
            opacity: visible ? 1 : 0,
            duration: duration,
            child: child,
          ),
        ),
      ),
    );
  }
}

class CollapsedRouteBanner extends StatelessWidget {
  final String destinationLabel;
  final DirectionsRoute route;
  final String vehicle;
  final bool loading;
  final ValueChanged<String> onSwitchVehicle;
  final VoidCallback onExternalMap;
  final VoidCallback onStop;

  const CollapsedRouteBanner({
    super.key,
    required this.destinationLabel,
    required this.route,
    required this.vehicle,
    this.loading = false,
    required this.onSwitchVehicle,
    required this.onExternalMap,
    required this.onStop,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Material(
      color: theme.colorScheme.surface,
      elevation: 2,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(14),
        side: BorderSide(color: theme.colorScheme.outlineVariant),
      ),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Icon(
                  Icons.directions_outlined,
                  size: 20,
                  color: theme.colorScheme.primary,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        destinationLabel,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: theme.textTheme.titleSmall?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      Text(
                        '${route.durationText} · ${route.distanceText}',
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
                TextButton.icon(
                  onPressed: onStop,
                  icon: const Icon(Icons.close, size: 16),
                  label: const Text('Dừng'),
                ),
              ],
            ),
            const SizedBox(height: 6),
            Wrap(
              spacing: 8,
              runSpacing: 6,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                ChoiceChip(
                  label: const Text('Xe máy'),
                  selected: vehicle == 'bike',
                  onSelected: loading
                      ? null
                      : (_) {
                          if (vehicle != 'bike') onSwitchVehicle('bike');
                        },
                ),
                ChoiceChip(
                  label: const Text('Ô tô'),
                  selected: vehicle == 'car',
                  onSelected: loading
                      ? null
                      : (_) {
                          if (vehicle != 'car') onSwitchVehicle('car');
                        },
                ),
                OutlinedButton.icon(
                  onPressed: onExternalMap,
                  icon: const Icon(Icons.open_in_new, size: 16),
                  label: const Text('Bản đồ ngoài'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

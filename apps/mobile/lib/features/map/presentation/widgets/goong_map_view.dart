import '../../../../core/widgets/service_icon.dart';
import '../../../../core/theme/app_layout.dart';

import 'dart:async';

import 'marker_groups.dart';
import 'route_camera.dart';
import 'camera_motion.dart';

import 'dart:convert';
import 'dart:typed_data';
import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:latlong2/latlong.dart' as geo;
import 'package:maplibre_gl/maplibre_gl.dart' as ml;

import '../../../../core/services/mobile_api_service.dart';
import '../../../../core/theme/app_colors.dart';

class RouteMapPoint {
  const RouteMapPoint(this.position, this.label, {this.isUser = false});

  final geo.LatLng position;
  final String label;
  final bool isUser;
}

enum PickerPointRole { user, pickup, destination, provider, place }

typedef RouteMarker = ({
  geo.LatLng position,
  String label,
  PickerPointRole role,
  String? draftId,
});

List<List<RouteMarker>> groupRouteMarkers(Iterable<RouteMarker> markers) {
  final groups = <List<RouteMarker>>[];
  for (final marker in markers) {
    final group = groups
        .where(
          (group) =>
              const geo.Distance().as(
                geo.LengthUnit.Meter,
                group.first.position,
                marker.position,
              ) <
              1,
        )
        .firstOrNull;
    if (group == null) {
      groups.add([marker]);
    } else {
      group.add(marker);
    }
  }
  return groups;
}

class GoongMapView extends StatefulWidget {
  final List<Map<String, dynamic>> requests;
  final ValueChanged<Map<String, dynamic>>? onRequestTap;
  final bool showUser;
  final bool userMoving;
  final double userBearing;
  final VoidCallback? onUserTap;
  final String styleUrl;
  final geo.LatLng initialCenter;
  final double initialZoom;
  final geo.LatLng userPosition;
  final List<NearbyService> services;
  final NearbyService? selectedService;
  final String? selectedServiceRating;
  final bool showRadar;
  final double radiusKm;
  final double radarPanelFraction;
  final bool isNavigating;
  final geo.LatLng vehiclePosition;
  final double vehicleBearing;
  final List<geo.LatLng> routePoints;
  final RouteMapPoint? routeOrigin, routeDestination;
  final bool pickingPoint;
  final List<List<geo.LatLng>> routeLegs;
  final bool routeSelected, publishedServiceRoute, waterwayServiceRoute;
  final List<geo.LatLng> selectedRoutePoints;
  final void Function(String, geo.LatLng)? onDraftDrag;
  final ValueChanged<List<geo.LatLng>>? onRouteTap;
  final ValueChanged<geo.LatLng>? onPointTap;
  final ValueChanged<NearbyService> onServiceTap;
  final VoidCallback onMapTap;
  final VoidCallback onGesture;
  final VoidCallback? onMapReady;

  const GoongMapView({
    super.key,
    this.showUser = true,
    this.userMoving = false,
    this.userBearing = 0,
    this.onUserTap,
    this.requests = const [],
    this.onRequestTap,
    required this.styleUrl,
    required this.initialCenter,
    required this.initialZoom,
    required this.userPosition,
    required this.services,
    required this.selectedService,
    this.selectedServiceRating,
    required this.showRadar,
    required this.radiusKm,
    this.radarPanelFraction = .18,
    required this.isNavigating,
    required this.vehiclePosition,
    required this.vehicleBearing,
    required this.routePoints,
    this.routeOrigin,
    this.routeDestination,
    this.pickingPoint = false,
    this.routeLegs = const [],
    this.routeSelected = false,
    this.publishedServiceRoute = false,
    this.waterwayServiceRoute = false,
    this.selectedRoutePoints = const [],
    this.onDraftDrag,
    this.onRouteTap,
    this.onPointTap,
    required this.onServiceTap,
    required this.onMapTap,
    required this.onGesture,
    this.onMapReady,
  });

  @override
  State<GoongMapView> createState() => GoongMapViewState();
}

class GoongMapViewState extends State<GoongMapView> {
  static const double _fixedMarkerHeight = 112;
  static const double _fixedMarkerTop = 8;
  static const double _badgeCanvasSize = 52;
  static const double _badgeSize = 44;
  static const Color _positionBlue = Color(0xFF2563B7);
  static const Color _destinationGreen = Color(0xFF006C67);
  static const Color _departureAmber = Color(0xFF965120);
  static const double _spriteDensity = 3;
  static const String _serviceMarkerLayer = 'loca-service-markers';

  ml.MapLibreMapController? _controller;

  Future<Uint8List?> snapshot() async {
    try {
      return await _controller?.takeSnapshot().timeout(
        const Duration(milliseconds: 900),
      );
    } catch (_) {
      return null;
    }
  }

  bool _styleLoaded = false;
  bool _imagesReady = false, _syncing = false, _syncAgain = false;
  int _syncVersion = 0;
  double _zoom = 15.5;
  DateTime _lastRouteTap = DateTime.fromMillisecondsSinceEpoch(0);

  // ── Debounce: tránh clear/redraw liên tục khi pan/drag ──
  Timer? _syncDebounce;
  String _lastSyncHash = '';
  String? _syncingHash, _markerLayout, _overlayHash;
  bool _serviceMarkerLayerReady = false;
  Map<String, ml.Symbol> _serviceSymbols = {};
  final _serviceMarkerImages = <String>{};
  final _requestBubbleImages = <String>{};
  final _routeMarkerImages = <String>{};

  bool get _showDirections => widget.routeDestination != null;
  bool get _showRouteMarkers =>
      widget.pickingPoint ||
      _showDirections ||
      widget.routeLegs.isNotEmpty ||
      widget.publishedServiceRoute ||
      widget.requests.any(
        (request) =>
            request['pickerRole'] != null || request['deliveryStop'] != null,
      );

  ml.LatLng _point(geo.LatLng value) =>
      ml.LatLng(value.latitude, value.longitude);

  double _tourismMarkerScale(bool selected) =>
      (selected ? AppLayout.selectedMapMarkerScale : AppLayout.mapMarkerScale) *
      (kIsWeb ? .55 : 1);

  String _buildOverlayHash() {
    final buf = StringBuffer(widget.styleUrl);
    buf.write(
      '|nav=${widget.isNavigating}|self=${widget.showUser}|moving=${widget.userMoving}|heading=${widget.userBearing}',
    );
    buf.write('|radar=${widget.showRadar}|r=${widget.radiusKm}');
    buf.write('|vehicle=${widget.vehiclePosition}:${widget.vehicleBearing}');
    buf.write('|user=${widget.userPosition}');
    buf.write('|picker=${widget.pickingPoint}');
    for (final endpoint in [widget.routeOrigin, widget.routeDestination]) {
      buf.write(
        '|endpoint=${endpoint?.position}:${endpoint?.label}:${endpoint?.isUser}',
      );
    }
    buf.write(
      '|selectedPoints=${widget.selectedRoutePoints}|selected=${widget.routeSelected}|legs=${widget.routeLegs}|route=${widget.routePoints}',
    );
    buf.write(
      '|requests=${widget.requests}|published=${widget.publishedServiceRoute}|waterway=${widget.waterwayServiceRoute}|stops=${widget.publishedServiceRoute ? widget.selectedService?.servingStops : null}|endpoints=${widget.selectedService?.servingEndpoints}',
    );
    return buf.toString();
  }

  String _buildSyncHash(List<List<NearbyService>> groups) =>
      '${_buildOverlayHash()}|${_buildMarkerHash(groups, includePositions: true)}';

  String _buildMarkerHash(
    List<List<NearbyService>> groups, {
    bool includePositions = false,
  }) {
    final groupKeys = groups.map((g) => _groupKey(g.map((s) => s.id))).toList()
      ..sort();
    final buf = StringBuffer(
      '$groupKeys|${widget.isNavigating}|$_showDirections|${widget.routeLegs.isNotEmpty}',
    );
    buf.write(
      '|rating=${widget.selectedServiceRating}|sel=${widget.selectedService?.id}',
    );
    final services =
        widget.services
            .map(
              (service) => [
                service.id,
                service.name,
                service.categorySlug,
                service.categoryName,
                service.isMobile,
                ServiceIconKind.fromService(service).name,
                if (includePositions) ...[service.latitude, service.longitude],
              ].toString(),
            )
            .toList()
          ..sort();
    buf.write('|svc=$services');
    if (widget.selectedService case final selected?) {
      buf.write(
        '|label=${selected.name}:${selected.categoryName}:${selected.categorySlug}:${selected.isMobile}',
      );
      if (includePositions) {
        buf.write(':${selected.latitude}:${selected.longitude}');
      }
    }
    return buf.toString();
  }

  @override
  void initState() {
    super.initState();
    _zoom = widget.initialZoom;
  }

  @override
  void didUpdateWidget(covariant GoongMapView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.styleUrl != widget.styleUrl) {
      _cameraMotionVersion = (_cameraMotionVersion ?? 0) + 1;
      _styleLoaded = false;
      _imagesReady = false;
      _syncVersion++;
      _markerLayout = null;
      _serviceSymbols = {};
      _overlayHash = null;
      _serviceMarkerLayerReady = false;
      // MapLibre's widget options update applies the style once.

      return;
    }
    if (widget.routePoints.isEmpty) {
      _framedRoute = null;
      _viewportFitTimer?.cancel();
    }
    _scheduleSyncAnnotations();
  }

  @override
  void dispose() {
    _cameraMotionVersion = (_cameraMotionVersion ?? 0) + 1;
    _syncDebounce?.cancel();
    _viewportFitTimer?.cancel();
    _syncVersion++;
    // MapLibreMap owns and disposes its controller with the platform view.
    _controller = null;
    super.dispose();
  }

  /// Debounce 80ms: bỏ qua các lần gọi liên tiếp khi không có thay đổi thực.
  void _scheduleSyncAnnotations() {
    final hash = _buildSyncHash(_serviceGroups());
    if (hash == (_syncingHash ?? _lastSyncHash)) return;
    _syncDebounce?.cancel();
    _syncDebounce = Timer(const Duration(milliseconds: 80), () {
      if (!mounted) return;
      _syncAnnotations();
    });
  }

  Future<void> animateTo(
    geo.LatLng target,
    double zoom, {
    Offset offset = Offset.zero,
  }) async {
    final controller = _controller;
    if (controller == null) return;
    _zoomIntent = null;
    _lastZoomIntent = null;
    geo.LatLng finalTarget = target;
    if (offset != Offset.zero) {
      // MapLibre uses a 512px world tile. Apply the offset in projected
      // pixels so the selected marker stays centered above the detail sheet.
      final worldSize = 512 * math.pow(2.0, zoom);
      final latitude = target.latitude.clamp(-85.05112878, 85.05112878);
      final sinLat = math.sin(latitude * math.pi / 180);
      final targetY =
          .5 - math.log((1 + sinLat) / (1 - sinLat)) / (4 * math.pi);
      final centerY = (targetY - offset.dy / worldSize).clamp(0.0, 1.0);
      finalTarget = geo.LatLng(
        math.atan(
              (math.exp(math.pi * (1 - 2 * centerY)) -
                      math.exp(-math.pi * (1 - 2 * centerY))) /
                  2,
            ) *
            180 /
            math.pi,
        target.longitude - offset.dx / worldSize * 360,
      );
    }

    await _transitionCamera(
      ml.CameraPosition(
        target: _point(finalTarget),
        zoom: zoom,
        bearing: 0,
        tilt: 0,
      ),
    );
  }

  int? _cameraMotionVersion;
  double? _zoomIntent;
  DateTime? _lastZoomIntent;

  Future<void> _transitionCamera(
    ml.CameraPosition target, {
    bool zoomOnly = false,
  }) async {
    final controller = _controller;
    if (controller == null || !mounted) return;
    final version = (_cameraMotionVersion ?? 0) + 1;
    _cameraMotionVersion = version;
    final from =
        controller.cameraPosition ??
        ml.CameraPosition(target: _point(widget.initialCenter), zoom: _zoom);
    final plan = planCameraMotion(
      from: geo.LatLng(from.target.latitude, from.target.longitude),
      to: geo.LatLng(target.target.latitude, target.target.longitude),
      fromZoom: from.zoom,
      toZoom: target.zoom,
      viewport: MediaQuery.sizeOf(context),
      reducedMotion: MediaQuery.disableAnimationsOf(context),
    );
    final update = ml.CameraUpdate.newCameraPosition(target);
    if (plan.duration == Duration.zero) {
      await controller.moveCamera(update);
      return;
    }
    if (kIsWeb && plan.useOverview) {
      // The Web SDK's flyTo draws a continuous distance-dependent zoom arc.
      await controller.animateCamera(update, duration: plan.duration);
      return;
    }
    if (!plan.useOverview) {
      await controller.easeCamera(
        update,
        duration: plan.duration,
        interpolation: zoomOnly
            ? ml.CameraAnimationInterpolation.easeOut
            : ml.CameraAnimationInterpolation.easeInOut,
      );
      return;
    }
    // Native animateCamera does not provide Web's flyTo zoom arc. Reveal the
    // surrounding area, travel at that scale, then settle precisely at the target.
    final departure = ml.CameraPosition(
      target: from.target,
      zoom: plan.overviewZoom,
      bearing: 0,
      tilt: 0,
    );
    final arrival = ml.CameraPosition(
      target: target.target,
      zoom: plan.overviewZoom,
      bearing: 0,
      tilt: 0,
    );
    final stages = [departure, arrival, target];
    final fractions = [.28, .40, .32];
    for (var i = 0; i < stages.length; i++) {
      if (!mounted || version != _cameraMotionVersion) return;
      final completed = await controller.easeCamera(
        ml.CameraUpdate.newCameraPosition(stages[i]),
        duration: Duration(
          milliseconds: (plan.duration.inMilliseconds * fractions[i]).round(),
        ),
        interpolation: i == 1
            ? ml.CameraAnimationInterpolation.linear
            : ml.CameraAnimationInterpolation.easeInOut,
      );
      if (!completed) return;
    }
  }

  Future<void> zoomBy(double amount) async {
    final controller = _controller;
    if (controller == null) return;
    final now = DateTime.now();
    final previous = _lastZoomIntent;
    final base =
        previous != null && now.difference(previous).inMilliseconds < 900
        ? (_zoomIntent ?? _zoom)
        : _zoom;
    final zoom = (base + amount).clamp(0.0, 20.0);
    _lastZoomIntent = now;
    _zoomIntent = zoom;
    final current =
        controller.cameraPosition ??
        ml.CameraPosition(target: _point(widget.initialCenter), zoom: _zoom);
    await _transitionCamera(
      ml.CameraPosition(
        target: current.target,
        zoom: zoom,
        bearing: current.bearing,
        tilt: current.tilt,
      ),
      zoomOnly: true,
    );
  }

  Future<void> fitRadar(
    geo.LatLng center,
    double radiusKm, {
    double panelFraction = .18,
  }) => fitRoute(
    _radarPolygon(
      center,
      radiusKm,
    ).map((p) => geo.LatLng(p.latitude, p.longitude)).toList(),
    panelFraction: panelFraction,
    topInset: 148,
    rightInset: 84,
  );

  List<geo.LatLng>? _framedRoute;
  bool _framedDirections = false;
  Size? _framedSize;
  EdgeInsets? _framedSafeArea;

  Timer? _viewportFitTimer;
  Size? _pendingViewportSize;
  EdgeInsets? _pendingViewportSafeArea;

  void _fitAfterViewportResize(Size size, EdgeInsets safeArea) {
    if (_framedRoute == null ||
        widget.routePoints.isEmpty ||
        (_framedSize == size && _framedSafeArea == safeArea)) {
      return;
    }
    if (_viewportFitTimer?.isActive == true &&
        _pendingViewportSize == size &&
        _pendingViewportSafeArea == safeArea) {
      return;
    }
    _pendingViewportSize = size;
    _pendingViewportSafeArea = safeArea;
    _viewportFitTimer?.cancel();
    // Let the platform map's ResizeObserver/native viewport finish resizing first.
    _viewportFitTimer = Timer(const Duration(milliseconds: 200), () {
      if (mounted && widget.routePoints.isNotEmpty && _framedRoute != null) {
        fitRoute(
          _framedRoute!,
          frameEndpoints: true,
          directionEndpoints: _framedDirections,
        );
      }
    });
  }

  Future<void> fitRoute(
    List<geo.LatLng> points, {
    double panelFraction = .45,
    double topInset = 24,
    double rightInset = 24,
    bool frameEndpoints = false,
    bool directionEndpoints = false,
  }) async {
    final controller = _controller;
    if (controller == null || points.isEmpty) return;
    final size = MediaQuery.sizeOf(context);
    final safeArea = MediaQuery.paddingOf(context);
    final padding = frameEndpoints
        ? routeCameraInsets(
            size,
            safeArea,
            detailPanel: widget.selectedService != null,
          )
        : EdgeInsets.fromLTRB(
            24,
            topInset,
            rightInset,
            size.height * panelFraction + 24,
          );
    _zoomIntent = null;
    _lastZoomIntent = null;
    final frame = fitRouteCamera(
      points,
      size,
      padding,
      markerFootprints: frameEndpoints || directionEndpoints,
      mobileDestination: widget.selectedService?.isMobile == true,
      directionEndpoints: directionEndpoints,
    );
    if (frameEndpoints) {
      _framedRoute = List.of(points);
      _framedDirections = directionEndpoints;
      _framedSize = size;
      _framedSafeArea = safeArea;
    }
    await _transitionCamera(
      ml.CameraPosition(
        target: _point(frame.center),
        zoom: frame.zoom,
        bearing: 0,
        tilt: 0,
      ),
    );
  }

  void _onMapCreated(ml.MapLibreMapController controller) {
    _controller = controller;
    controller.onSymbolTapped.add((symbol) => _onSymbolTapped(symbol.data));
    controller.onFeatureTapped.add((_, _, id, layerId, _) {
      if (layerId == _serviceMarkerLayer) {
        _onSymbolTapped(_serviceSymbols[id]?.data);
      }
    });
    controller.onFeatureDrag.add((
      point,
      origin,
      current,
      delta,
      id,
      annotation,
      event,
    ) {
      if (event != ml.DragEventType.end || annotation is! ml.Symbol) return;
      final draftId = annotation.data?['draftId'];
      if (draftId is String) {
        widget.onDraftDrag?.call(
          draftId,
          geo.LatLng(current.latitude, current.longitude),
        );
      }
    });
    controller.onLineTapped.add((line) {
      if (widget.onRouteTap == null) return;
      final index = line.data?['routeLeg'];
      if (index is! int) return;
      _lastRouteTap = DateTime.now();
      final legs = widget.routeLegs.isEmpty
          ? [widget.routePoints]
          : widget.routeLegs;
      if (index < legs.length) widget.onRouteTap?.call(legs[index]);
    });
  }

  final Set<int> _clusterImages = {};

  void _onSymbolTapped(Map<String, dynamic>? data) {
    final group = data?['clusterIds'];
    if (group is List) {
      _lastRouteTap = DateTime.now();
      final ids = group.cast<String>().toSet();
      final members = widget.services.where((s) => ids.contains(s.id)).toList();
      if (members.isEmpty) return;
      final zoom = clusterExpansionZoom(members, _zoom);
      if (_zoom >= 19.9 && groupMapMarkers(members, 20).length == 1) {
        _showClusterChoices(
          members,
        ); // Truly coincident points cannot split by zoom.
      } else {
        final center = geo.LatLng(
          members.map((s) => s.latitude).reduce((a, b) => a + b) /
              members.length,
          members.map((s) => s.longitude).reduce((a, b) => a + b) /
              members.length,
        );
        final size = MediaQuery.sizeOf(context);
        unawaited(
          animateTo(
            center,
            zoom,
            offset: Offset(
              -30,
              (148 - size.height * widget.radarPanelFraction - 24) / 2,
            ),
          ),
        );
      }
      return;
    }
    _lastRouteTap = DateTime.now();
    if (data?['kind'] == 'user') {
      widget.onUserTap?.call();
      return;
    }
    final requestId = data?['requestId'];
    if (requestId != null) {
      for (final request in widget.requests) {
        if (request['id'] == requestId) {
          widget.onRequestTap?.call(request);
          return;
        }
      }
    }
    final id = data?['serviceId'] as String?;
    if (id == null) return;
    for (final service in widget.services) {
      if (service.id == id) {
        widget.onServiceTap(service);
        return;
      }
    }
  }

  Future<void> _onStyleLoaded() async {
    final style = await _controller?.getStyle();
    if (style != null) {
      final layers = (jsonDecode(style) as Map)['layers'] as List? ?? [];
      for (final layer in layers.whereType<Map>()) {
        final name = '${layer['id']} ${layer['source-layer'] ?? ''}'.replaceAll(
          ' ',
          '-',
        );
        if (layer['type'] == 'symbol' &&
            RegExp(
              r'(^|[-_])poi(s)?($|[-_])',
              caseSensitive: false,
            ).hasMatch(name)) {
          await _controller?.setLayerVisibility(layer['id'] as String, false);
        }
      }
    }
    _styleLoaded = true;
    _lastSyncHash = '';
    _markerLayout = null;
    _serviceSymbols = {};
    _overlayHash = null;
    _serviceMarkerLayerReady = false;
    _imagesReady = false;
    _clusterImages.clear();
    _stopImages.clear();
    _serviceMarkerImages.clear();
    _requestBubbleImages.clear();
    _routeMarkerImages.clear();
    // Message bubbles and their pins share an anchor; neither should suppress the other.
    await _controller?.setSymbolIconAllowOverlap(true);
    await _controller?.setSymbolIconIgnorePlacement(true);
    await _syncAnnotations();
    if (mounted) widget.onMapReady?.call();
    if (mounted && widget.showRadar && !widget.isNavigating) {
      await fitRadar(
        widget.userPosition,
        widget.radiusKm,
        panelFraction: widget.radarPanelFraction,
      );
    }
  }

  Future<void> _syncAnnotations() async {
    if (_syncing) {
      _syncAgain = true;
      return;
    }
    if (!_styleLoaded || _controller == null) return;
    final groups = _serviceGroups();
    final hash = _buildSyncHash(groups);
    if (hash == _lastSyncHash) return;
    _syncing = true;
    _syncingHash = hash;
    try {
      final synced = await _performSync(groups);
      if (synced && mounted && _styleLoaded) _lastSyncHash = hash;
    } finally {
      _syncing = false;
      _syncingHash = null;
      if (_syncAgain || hash != _buildSyncHash(_serviceGroups())) {
        _syncAgain = false;
        _scheduleSyncAnnotations();
      }
    }
  }

  List<List<NearbyService>> _serviceGroups() =>
      _showDirections || widget.routeLegs.isNotEmpty
      ? const []
      : widget.selectedService != null || widget.isNavigating
      ? widget.services.map((s) => [s]).toList()
      : groupMapMarkers(widget.services, _zoom);

  ml.LatLng _groupCenter(List<NearbyService> group) => ml.LatLng(
    group.map((s) => s.latitude).reduce((a, b) => a + b) / group.length,
    group.map((s) => s.longitude).reduce((a, b) => a + b) / group.length,
  );

  Future<void> _moveServiceSymbols(
    ml.MapLibreMapController controller,
    List<List<NearbyService>> groups, {
    required bool reducedMotion,
    required int version,
  }) async {
    final points = {
      for (final service in widget.services)
        service.id: ml.LatLng(service.latitude, service.longitude),
    };
    final centers = {
      for (final group in groups)
        if (group.length > 1)
          _groupKey(group.map((s) => s.id)): _groupCenter(group),
    };
    final selected = widget.selectedService;
    final moves = <({ml.Symbol symbol, ml.LatLng from, ml.LatLng to})>[];
    for (final symbol in _serviceSymbols.values) {
      final data = symbol.data!;
      final from = symbol.options.geometry;
      final to = data['clusterIds'] is List<String>
          ? centers[_groupKey(data['clusterIds'] as List<String>)]
          : (symbol.options.iconImage?.startsWith('loca-selection-') == true &&
                selected != null)
          ? ml.LatLng(selected.latitude, selected.longitude)
          : points[data['serviceId']];
      if (from != null && to != null && from != to) {
        moves.add((symbol: symbol, from: from, to: to));
      }
    }
    if (moves.isEmpty) return;
    final smooth = reducedMotion || moves.length > 12
        ? <ml.Symbol>{}
        : {
            for (final move in moves)
              if (const geo.Distance().as(
                        geo.LengthUnit.Meter,
                        geo.LatLng(move.from.latitude, move.from.longitude),
                        geo.LatLng(move.to.latitude, move.to.longitude),
                      ) <=
                      120 &&
                  (move.to.longitude - move.from.longitude).abs() < 180)
                move.symbol,
          };
    // Interpolate only between received fixes. Large jumps and reduced motion
    // go straight to the new position. Limit per-frame map updates in dense views.
    const durationMs = 650;
    final clock = Stopwatch()..start();
    var firstFrame = true;
    while (mounted && _styleLoaded && version == _syncVersion) {
      final t = (clock.elapsedMilliseconds / durationMs).clamp(0.0, 1.0);
      for (final move in moves) {
        if (!firstFrame && !smooth.contains(move.symbol)) continue;
        final position = smooth.contains(move.symbol) && t < 1
            ? ml.LatLng(
                ui.lerpDouble(move.from.latitude, move.to.latitude, t)!,
                ui.lerpDouble(move.from.longitude, move.to.longitude, t)!,
              )
            : move.to;
        move.symbol.options = move.symbol.options.copyWith(
          ml.SymbolOptions(geometry: position),
        );
      }
      await controller.setGeoJsonSource(
        _serviceMarkerLayer,
        _markerFeatures(_serviceSymbols.values),
      );
      if (t >= 1 || smooth.isEmpty) break;
      firstFrame = false;
      await Future<void>.delayed(const Duration(milliseconds: 40));
    }
  }

  String _groupKey(Iterable<String> ids) => (ids.toList()..sort()).join(',');

  Map<String, dynamic> _markerFeatures(Iterable<ml.Symbol> markers) => {
    'type': 'FeatureCollection',
    'features': markers.map((marker) => marker.toGeoJson()).toList(),
  };

  Future<bool> _performSync(List<List<NearbyService>> groups) async {
    final reducedMotion = MediaQuery.disableAnimationsOf(context);
    final imagePixelRatio = kIsWeb
        ? 1.0
        : MediaQuery.devicePixelRatioOf(context);
    final controller = _controller;
    if (!_styleLoaded || controller == null) return false;
    final version = ++_syncVersion;
    try {
      final layout = _buildMarkerHash(groups);
      if (_markerLayout == layout) {
        await _moveServiceSymbols(
          controller,
          groups,
          reducedMotion: reducedMotion,
          version: version,
        );
      } else {
        await _syncServiceMarkers(controller, groups, imagePixelRatio, version);
        if (!mounted || version != _syncVersion) return false;
        _markerLayout = layout;
      }
      final overlayHash = _buildOverlayHash();
      if (_overlayHash == overlayHash) {
        return mounted && version == _syncVersion;
      }

      await Future.wait([
        controller.clearSymbols(),
        controller.clearLines(),
        controller.clearFills(),
      ]);
      if (version != _syncVersion || !mounted) return false;
      if (!_imagesReady) {
        await _registerUserMarker(controller);
        await _registerUserMarker(controller, moving: true);
        await _registerBadge(
          controller,
          'loca-request-pin',
          _departureAmber,
          icon: Icons.assignment_outlined,
        );
        _imagesReady = true;
      }
      if (version != _syncVersion || !mounted) return false;

      if (widget.showRadar && !widget.isNavigating) {
        await controller.addFill(
          ml.FillOptions(
            geometry: [_radarPolygon(widget.userPosition, widget.radiusKm)],
            fillColor: '#00857D',
            fillOpacity: .10,
            fillOutlineColor: '#00857D',
          ),
        );
      }

      if (widget.showRadar && !widget.isNavigating) {
        await controller.addLine(
          ml.LineOptions(
            geometry: _radarPolygon(widget.userPosition, widget.radiusKm),
            lineColor: '#00857D',
            lineWidth: 2,
            lineOpacity: .65,
          ),
        );
      }
      final waterwayOnly =
          widget.waterwayServiceRoute && widget.routeLegs.isEmpty;
      final routeLegs = waterwayOnly
          ? const <List<geo.LatLng>>[]
          : widget.routeLegs.isEmpty
          ? [widget.routePoints]
          : widget.routeLegs;
      for (var i = 0; i < routeLegs.length; i++) {
        if (routeLegs[i].length < 2) continue;
        final route = routeLegs[i].map(_point).toList();
        await controller.addLine(
          ml.LineOptions(
            geometry: route,
            lineColor:
                widget.routeSelected &&
                    routeLegs[i].toString() ==
                        widget.selectedRoutePoints.toString()
                ? '#49E9CF'
                : '#FFFFFF',
            lineWidth:
                widget.routeSelected &&
                    routeLegs[i].toString() ==
                        widget.selectedRoutePoints.toString()
                ? 13
                : 9,
            lineOpacity: .95,
            lineJoin: 'round',
          ),
          {'routeLeg': i},
        );
        await controller.addLine(
          ml.LineOptions(
            geometry: route,
            lineColor: widget.publishedServiceRoute
                ? '#275E9D'
                : routeLegs.length > 1 && i == 0
                ? '#AA6840'
                : '#10745F',
            lineWidth: 5.5,
            lineOpacity: 1,
            lineJoin: 'round',
          ),
          {'routeLeg': i},
        );
      }

      final symbols = <ml.SymbolOptions>[];
      final data = <Map<String, dynamic>>[];
      if (waterwayOnly && widget.routePoints.length >= 2) {
        await _addWaterwayChevrons(controller, symbols, data, imagePixelRatio);
      }
      if (_showRouteMarkers) {
        await _addRouteMarkers(controller, symbols, data, imagePixelRatio);
      } else if (widget.showUser) {
        symbols.add(
          ml.SymbolOptions(
            geometry: _point(
              widget.isNavigating
                  ? widget.vehiclePosition
                  : widget.userPosition,
            ),
            iconImage: widget.userMoving ? 'loca-user-moving' : 'loca-user',
            iconSize: imagePixelRatio / _spriteDensity,
            iconRotate: widget.isNavigating
                ? widget.vehicleBearing
                : widget.userBearing,
            iconAnchor: 'center',
            zIndex: 30,
          ),
        );
        data.add(const {'kind': 'user'});
      }

      if (widget.publishedServiceRoute && widget.routeLegs.isEmpty) {
        for (final endpoint in widget.selectedService?.servingEndpoints ?? []) {
          final image = 'loca-itinerary-${endpoint.start}';
          if (!_routeMarkerImages.contains(image)) {
            await _registerRoutePin(
              controller,
              image,
              endpoint.label,
              endpoint.start
                  ? const Color(0xFF047857)
                  : const Color(0xFFB91C1C),
              Icons.flag,
              0,
            );
            _routeMarkerImages.add(image);
          }
          symbols.add(
            ml.SymbolOptions(
              geometry: _point(endpoint.point),
              iconImage: image,
              iconSize: imagePixelRatio / _spriteDensity,
              iconAnchor: 'bottom',
              iconOffset: endpoint.start
                  ? const Offset(-12, 0)
                  : const Offset(12, 0),
              zIndex: 40,
            ),
          );
          data.add({'kind': 'serving-endpoint', 'label': endpoint.label});
        }
        for (final stop in widget.selectedService?.servingStops ?? []) {
          await _registerServingStop(controller, stop.number);
          symbols.add(
            ml.SymbolOptions(
              geometry: _point(stop.point),
              iconImage: 'loca-serving-stop-${stop.number}',
              iconAnchor: 'center',
              iconSize: imagePixelRatio / _spriteDensity,
              zIndex: 40,
            ),
          );
          data.add(const {'kind': 'serving-stop'});
        }
      }

      for (final request in widget.requests) {
        final point = request['pickup'] as Map;
        if (request['pickerRole'] != null || request['deliveryStop'] != null) {
          continue;
        }
        if (widget.pickingPoint ||
            _showDirections ||
            widget.routeLegs.isNotEmpty ||
            widget.publishedServiceRoute) {
          continue;
        }
        final position = ml.LatLng(
          (point['lat'] as num).toDouble(),
          (point['lng'] as num).toDouble(),
        );
        final interaction = {
          'requestId': request['id'],
          if (request['draggable'] == true) 'draftId': request['id'],
        };
        symbols.add(
          ml.SymbolOptions(
            geometry: position,
            iconImage: 'loca-request-pin',
            draggable: request['draggable'] == true,
            iconSize: imagePixelRatio / _spriteDensity,
            iconAnchor: 'center',
          ),
        );
        data.add(interaction);
        final lines =
            (request['mapLabel'] ?? request['requirement'] ?? 'Yêu cầu dịch vụ')
                .toString()
                .split('\n');
        final title = lines.first;
        final content = lines.skip(1).join(' ').trim();
        final imageId = 'loca-request-${Object.hash(title, content)}';
        if (!_requestBubbleImages.contains(imageId)) {
          await _registerBubble(controller, imageId, title, content);
          if (!mounted || version != _syncVersion) return false;
          _requestBubbleImages.add(imageId);
        }
        final scale = imagePixelRatio / (2 * _spriteDensity);
        symbols.add(
          ml.SymbolOptions(
            geometry: position,
            iconImage: imageId,
            iconSize: scale,
            iconAnchor: 'bottom',
            iconOffset: Offset(0, -(_badgeSize / 2 + AppLayout.xs) / scale),
            zIndex: 45,
          ),
        );
        data.add(interaction);
      }
      if (version != _syncVersion || !mounted) return false;
      await controller.addSymbols(symbols, data);
      if (!mounted || version != _syncVersion) return false;
      _overlayHash = overlayHash;
      return true;
    } catch (error) {
      _markerLayout = null;
      _overlayHash = null;
      debugPrint('Goong annotation sync failed: ${error.runtimeType}');
      return false;
    }
  }

  Future<void> _syncServiceMarkers(
    ml.MapLibreMapController controller,
    List<List<NearbyService>> groups,
    double imagePixelRatio,
    int version,
  ) async {
    final markers = <String, ml.Symbol>{};
    void add(String id, ml.SymbolOptions options, Map<String, dynamic> data) {
      markers[id] = ml.Symbol(id, options, data);
    }

    for (final group in groups.where((group) => group.length > 1)) {
      final ids = group.map((service) => service.id).toList();
      await _registerCluster(controller, ids.length);
      add(
        'cluster:${_groupKey(ids)}',
        ml.SymbolOptions(
          geometry: _groupCenter(group),
          iconImage: 'loca-cluster-${ids.length}',
          iconSize: imagePixelRatio / _spriteDensity,
          iconAnchor: 'center',
          iconOffset: Offset.zero,
          iconOpacity: 1,
          zIndex: 35,
        ),
        {'clusterIds': ids},
      );
    }
    for (final group in groups.where((group) => group.length == 1)) {
      final service = group.single;
      final selected = service.id == widget.selectedService?.id;
      if (widget.isNavigating && !selected) continue;
      final tourism = service.categorySlug == 'tourism';
      final kind = ServiceIconKind.fromService(service);
      final imageId =
          'loca-${tourism ? "tourism" : "glyph"}-${kind.name}${selected ? "-selected" : ""}';
      if (!_serviceMarkerImages.contains(imageId)) {
        if (tourism) {
          await _registerTourismMarker(
            controller,
            imageId,
            kind,
            selected: selected,
          );
        } else {
          await _registerServiceBadge(
            controller,
            imageId,
            kind,
            selected: selected,
          );
        }
        if (!mounted || version != _syncVersion) return;
        _serviceMarkerImages.add(imageId);
      }
      add(
        'service:${service.id}',
        ml.SymbolOptions(
          geometry: ml.LatLng(service.latitude, service.longitude),
          iconImage: imageId,
          iconSize: tourism
              ? _tourismMarkerScale(selected)
              : imagePixelRatio / _spriteDensity,
          iconOpacity: widget.selectedService == null || selected ? 1 : .35,
          iconOffset: Offset.zero,
          iconAnchor: tourism ? 'bottom' : 'center',
          zIndex: selected ? 40 : 10,
        ),
        {'serviceId': service.id},
      );
    }
    if (widget.selectedService case final service?
        when !_showDirections && widget.routeLegs.isEmpty) {
      final subtitle = widget.selectedServiceRating ?? service.categoryName;
      final imageId =
          'loca-selection-${service.id}-${Object.hash(service.name, subtitle)}';
      if (!_serviceMarkerImages.contains(imageId)) {
        await _registerBubble(
          controller,
          imageId,
          service.name,
          subtitle,
          artKind: ServiceIconKind.fromService(service),
        );
        if (!mounted || version != _syncVersion) return;
        _serviceMarkerImages.add(imageId);
      }
      final scale = imagePixelRatio / (2 * _spriteDensity);
      final markerTop = service.categorySlug == 'tourism'
          ? (_fixedMarkerHeight - _fixedMarkerTop) *
                _tourismMarkerScale(true) /
                imagePixelRatio
          : _badgeSize / 2 + 3;
      add(
        'selection:${service.id}',
        ml.SymbolOptions(
          geometry: ml.LatLng(service.latitude, service.longitude),
          iconImage: imageId,
          iconSize: scale,
          iconOpacity: 1,
          iconAnchor: 'bottom',
          iconOffset: Offset(0, -(markerTop + AppLayout.xs) / scale),
          zIndex: 50,
        ),
        {'serviceId': service.id},
      );
    }
    if (!mounted || version != _syncVersion) return;
    if (!_serviceMarkerLayerReady) {
      await controller.addGeoJsonSource(
        _serviceMarkerLayer,
        _markerFeatures(const []),
        promoteId: 'id',
      );
      if (!mounted || version != _syncVersion) return;
      await controller.addSymbolLayer(
        _serviceMarkerLayer,
        _serviceMarkerLayer,
        const ml.SymbolLayerProperties(
          iconImage: ['get', 'iconImage'],
          iconSize: ['get', 'iconSize'],
          iconAnchor: ['get', 'iconAnchor'],
          iconOffset: ['get', 'iconOffset'],
          iconOpacity: ['get', 'iconOpacity'],
          symbolSortKey: ['get', 'zIndex'],
          iconAllowOverlap: true,
          iconIgnorePlacement: true,
        ),
      );
      if (!mounted || version != _syncVersion) return;
      _serviceMarkerLayerReady = true;
    }
    await controller.setGeoJsonSource(
      _serviceMarkerLayer,
      _markerFeatures(markers.values),
    );
    if (!mounted || version != _syncVersion) return;
    _serviceSymbols = markers;
  }

  final Set<int> _stopImages = {};

  Future<void> _registerServingStop(
    ml.MapLibreMapController controller,
    int number,
  ) async {
    if (_stopImages.contains(number)) return;
    await _registerBadge(
      controller,
      'loca-serving-stop-$number',
      _destinationGreen,
      diameter: 28,
      number: '$number',
    );
    _stopImages.add(number);
  }

  Future<void> _registerCluster(
    ml.MapLibreMapController controller,
    int count,
  ) async {
    if (_clusterImages.contains(count)) return;
    await _registerBadge(
      controller,
      'loca-cluster-$count',
      _destinationGreen,
      number: '$count',
    );
    _clusterImages.add(count);
  }

  Future<void> _addRouteMarkers(
    ml.MapLibreMapController controller,
    List<ml.SymbolOptions> symbols,
    List<Map<String, dynamic>> data,
    double imagePixelRatio,
  ) async {
    final origin = widget.routeOrigin;
    final destination = widget.routeDestination;
    final markers = <RouteMarker>[
      if (widget.showUser)
        (
          position: widget.userPosition,
          label: 'Bạn',
          role: PickerPointRole.user,
          draftId: null,
        ),
      for (final request in widget.requests)
        if (request['pickerRole'] is PickerPointRole ||
            request['deliveryStop'] is int)
          (
            position: geo.LatLng(
              (request['pickup']['lat'] as num).toDouble(),
              (request['pickup']['lng'] as num).toDouble(),
            ),
            label: request['mapLabel'] as String,
            role:
                request['pickerRole'] as PickerPointRole? ??
                (request['deliveryStop'] == 1
                    ? PickerPointRole.pickup
                    : PickerPointRole.destination),
            draftId: request['draggable'] == true
                ? request['id'] as String
                : null,
          ),
      if (origin != null && (!origin.isUser || !widget.showUser))
        (
          position: origin.position,
          label: origin.isUser ? 'Bạn' : origin.label,
          role: origin.isUser ? PickerPointRole.user : PickerPointRole.pickup,
          draftId: null,
        ),
      if (destination != null)
        (
          position: destination.position,
          label: destination.label,
          role: PickerPointRole.destination,
          draftId: null,
        ),
    ];
    for (final group in groupRouteMarkers(markers)) {
      final anchor = group.first;
      final label = group.map((marker) => marker.label).toSet().join(' · ');
      final (color, icon) = switch (anchor.role) {
        PickerPointRole.user => (
          _positionBlue,
          widget.userMoving ? Icons.navigation : Icons.my_location,
        ),
        PickerPointRole.pickup => (_departureAmber, Icons.trip_origin),
        PickerPointRole.destination => (_destinationGreen, Icons.flag),
        PickerPointRole.provider => (const Color(0xFF73508E), Icons.local_taxi),
        PickerPointRole.place => (_destinationGreen, Icons.place),
      };
      final heading =
          anchor.role == PickerPointRole.user &&
              widget.userMoving &&
              widget.userBearing.isFinite
          ? (widget.userBearing / 15).round() % 24
          : 0;
      final imageId =
          'loca-route-pin-${color.toARGB32()}-${icon.codePoint}-$heading-$label';
      if (!_routeMarkerImages.contains(imageId)) {
        await _registerRoutePin(
          controller,
          imageId,
          label,
          color,
          icon,
          heading,
        );
        _routeMarkerImages.add(imageId);
      }
      final draftIds = group
          .map((marker) => marker.draftId)
          .whereType<String>()
          .toSet();
      final draftId = draftIds.length == 1 ? draftIds.single : null;
      symbols.add(
        ml.SymbolOptions(
          geometry: _point(anchor.position),
          iconImage: imageId,
          iconAnchor: 'bottom',
          iconSize: imagePixelRatio / _spriteDensity,
          draggable: draftId != null,
          zIndex: 55,
        ),
      );
      data.add({
        if (widget.showUser && anchor.role == PickerPointRole.user)
          'kind': 'user',
        'draftId': ?draftId,
      });
    }
  }

  Future<void> _addWaterwayChevrons(
    ml.MapLibreMapController controller,
    List<ml.SymbolOptions> symbols,
    List<Map<String, dynamic>> data,
    double imagePixelRatio,
  ) async {
    const imageId = 'loca-waterway-chevron';
    if (!_routeMarkerImages.contains(imageId)) {
      const size = 28.0 * _spriteDensity / 2.0;
      final recorder = ui.PictureRecorder();
      final canvas = Canvas(recorder);
      final scale = size / 28.0;
      canvas.scale(scale, scale);
      // Upward chevron (^) so iconRotate = geographic bearing points along segment
      final path = Path()
        ..moveTo(6, 19)
        ..lineTo(14, 9)
        ..lineTo(22, 19);
      final haloPaint = Paint()
        ..color = const Color(0xF2FFFFFF)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 7.5
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round;
      final fgPaint = Paint()
        ..color = const Color(0xFF0F766E)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3.6
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round;
      canvas.drawPath(path, haloPaint);
      canvas.drawPath(path, fgPaint);
      final img = await recorder.endRecording().toImage(
        size.round(),
        size.round(),
      );
      final bytes = await img.toByteData(format: ui.ImageByteFormat.png);
      if (bytes != null) {
        await controller.addImage(imageId, bytes.buffer.asUint8List());
        _routeMarkerImages.add(imageId);
      }
    }
    final pts = widget.routePoints;
    for (var i = 0; i < pts.length - 1; i++) {
      final a = pts[i];
      final b = pts[i + 1];
      final dLat = b.latitude - a.latitude;
      final dLng = b.longitude - a.longitude;
      if (dLat == 0 && dLng == 0) continue;
      final lat1 = a.latitude * math.pi / 180;
      final lat2 = b.latitude * math.pi / 180;
      final dLon = dLng * math.pi / 180;
      final y = math.sin(dLon) * math.cos(lat2);
      final x =
          math.cos(lat1) * math.sin(lat2) -
          math.sin(lat1) * math.cos(lat2) * math.cos(dLon);
      final bearing = (math.atan2(y, x) * 180 / math.pi + 360) % 360;
      final h =
          math.pow(math.sin((lat2 - lat1) / 2), 2) +
          math.cos(lat1) * math.cos(lat2) * math.pow(math.sin(dLon / 2), 2);
      final meters = 6371000 * 2 * math.atan2(math.sqrt(h), math.sqrt(math.max(0.0, 1 - h)));
      final count = (meters / 70).round().clamp(3, 18);
      for (var k = 1; k <= count; k++) {
        final t = k / (count + 1);
        symbols.add(
          ml.SymbolOptions(
            geometry: ml.LatLng(
              a.latitude + dLat * t,
              a.longitude + dLng * t,
            ),
            iconImage: imageId,
            iconSize: imagePixelRatio / _spriteDensity,
            iconRotate: bearing,
            iconAnchor: 'center',
            zIndex: 15,
          ),
        );
        data.add(const {'kind': 'waterway-chevron'});
      }
    }
  }

  Future<void> _registerRoutePin(
    ml.MapLibreMapController controller,
    String id,
    String label,
    Color color,
    IconData icon,
    int heading,
  ) async {
    final dark = widget.styleUrl.contains('dark');
    final text = TextPainter(
      text: TextSpan(
        text: label,
        style: TextStyle(
          fontFamily: 'BeVietnamPro',
          fontWeight: FontWeight.w700,
          fontSize: 13,
          color: dark ? AppColors.darkText : color,
        ),
      ),
      textDirection: TextDirection.ltr,
      textAlign: TextAlign.center,
      maxLines: 2,
      ellipsis: '…',
    )..layout(maxWidth: routePinLabelMaxWidth);
    const pinHeight = 48.0;
    final labelHeight = text.height.ceilToDouble() + 12;
    final width = math.max(48.0, text.width.ceilToDouble() + 20);
    final height = labelHeight + 4 + pinHeight;
    final x = width / 2;
    final y = labelHeight + 4;
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder)..scale(_spriteDensity);
    final plate = RRect.fromRectAndRadius(
      Rect.fromLTWH(1, 1, width - 2, labelHeight - 2),
      const Radius.circular(9),
    );
    canvas.drawRRect(
      plate,
      Paint()..color = dark ? AppColors.darkSurface : Colors.white,
    );
    canvas.drawRRect(
      plate,
      Paint()
        ..color = dark ? AppColors.darkBorder : color.withValues(alpha: .35)
        ..style = PaintingStyle.stroke,
    );
    text.paint(canvas, Offset(x - text.width / 2, 6));

    final pin = Path()
      ..moveTo(x, height - 1)
      ..cubicTo(x - 4, y + 41, x - 20, y + 31, x - 20, y + 20)
      ..arcToPoint(Offset(x + 20, y + 20), radius: const Radius.circular(20))
      ..cubicTo(x + 20, y + 31, x + 4, y + 41, x, height - 1)
      ..close();
    canvas.drawPath(pin, Paint()..color = color);
    canvas.drawPath(
      pin,
      Paint()
        ..color = Colors.white
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..strokeJoin = StrokeJoin.round,
    );
    final glyph = TextPainter(
      text: TextSpan(
        text: String.fromCharCode(icon.codePoint),
        style: TextStyle(
          fontFamily: icon.fontFamily,
          package: icon.fontPackage,
          fontSize: 23,
          color: Colors.white,
        ),
      ),
      textDirection: TextDirection.ltr,
    )..layout();
    canvas.save();
    canvas.translate(x, y + 20);
    canvas.rotate(heading * math.pi / 12);
    glyph.paint(canvas, Offset(-glyph.width / 2, -glyph.height / 2));
    canvas.restore();
    await _addMarkerImage(controller, id, recorder, Size(width, height));
  }

  TextPainter _markerText(String text, Color color, double size) => TextPainter(
    text: TextSpan(
      text: text,
      style: TextStyle(
        color: color,
        fontFamily: 'BeVietnamPro',
        fontSize: size,
        fontWeight: FontWeight.w700,
      ),
    ),
    textDirection: TextDirection.ltr,
  )..layout();

  Future<void> _registerBadge(
    ml.MapLibreMapController controller,
    String id,
    Color color, {
    double diameter = _badgeSize,
    bool selected = false,
    IconData? icon,
    String? number,
  }) async {
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder)..scale(_spriteDensity);
    const center = Offset(_badgeCanvasSize / 2, _badgeCanvasSize / 2);
    final radius = diameter / 2;
    if (selected) {
      canvas.drawCircle(
        center,
        radius + 3,
        Paint()..color = color.withValues(alpha: .28),
      );
    }
    canvas.drawCircle(center, radius, Paint()..color = Colors.white);
    canvas.drawCircle(center, radius - 2, Paint()..color = color);
    final glyph = icon == null ? number! : String.fromCharCode(icon.codePoint);
    final text = icon == null
        ? _markerText(glyph, Colors.white, diameter == _badgeSize ? 16 : 12)
        : (TextPainter(
            text: TextSpan(
              text: glyph,
              style: TextStyle(
                fontFamily: icon.fontFamily,
                package: icon.fontPackage,
                fontSize: 24,
                color: Colors.white,
              ),
            ),
            textDirection: TextDirection.ltr,
          )..layout());
    text.paint(canvas, center - Offset(text.width / 2, text.height / 2));
    await _addMarkerImage(
      controller,
      id,
      recorder,
      const Size.square(_badgeCanvasSize),
    );
  }

  Future<void> _addMarkerImage(
    ml.MapLibreMapController controller,
    String id,
    ui.PictureRecorder recorder,
    Size size,
  ) async {
    final picture = recorder.endRecording();
    final image = await picture.toImage(
      (size.width * _spriteDensity).ceil(),
      (size.height * _spriteDensity).ceil(),
    );
    picture.dispose();
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    image.dispose();
    if (bytes != null) {
      await controller.addImage(id, bytes.buffer.asUint8List());
    }
  }

  void _showClusterChoices(List<NearbyService> members) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (sheetContext) => SafeArea(
        child: SizedBox(
          height: MediaQuery.sizeOf(sheetContext).height * .5,
          child: Material(
            child: ListView(
              children: [
                Padding(
                  padding: const EdgeInsets.all(20),
                  child: Text(
                    '${members.length} mục tại khu vực này',
                    style: Theme.of(sheetContext).textTheme.titleMedium,
                  ),
                ),
                for (final service in members)
                  ListTile(
                    leading: const Icon(Icons.place_outlined),
                    title: Text(service.name),
                    subtitle: Text(service.categoryName),
                    onTap: () {
                      Navigator.pop(sheetContext);
                      widget.onServiceTap(service);
                    },
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _registerTourismMarker(
    ml.MapLibreMapController controller,
    String id,
    ServiceIconKind kind, {
    required bool selected,
  }) async {
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder);
    final body = RRect.fromRectAndRadius(
      const Rect.fromLTWH(12, _fixedMarkerTop, 72, 72),
      const Radius.circular(25),
    );
    final silhouette = Path()
      ..addRRect(body)
      ..moveTo(37, 76)
      ..quadraticBezierTo(44, 91, 48, 103)
      ..quadraticBezierTo(52, 91, 59, 76)
      ..close();
    canvas.drawShadow(
      silhouette,
      const Color(0xFF123D31).withValues(alpha: .34),
      7,
      true,
    );
    canvas.drawPath(silhouette, Paint()..color = Colors.white);
    canvas.drawRRect(
      body,
      Paint()..color = selected ? kind.color : Colors.white,
    );
    final inner = RRect.fromRectAndRadius(
      const Rect.fromLTWH(18, 14, 60, 60),
      const Radius.circular(21),
    );
    canvas.drawRRect(
      inner,
      Paint()
        ..color = selected
            ? kind.color
            : Color.lerp(kind.color, Colors.white, .90)!,
    );
    ServiceIcon.paintGlyph(
      canvas,
      const Rect.fromLTWH(24, 20, 48, 48),
      kind,
      selected ? Colors.white : kind.color,
    );
    canvas.drawCircle(const Offset(75, 15), 9, Paint()..color = Colors.white);
    canvas.drawCircle(const Offset(75, 15), 5.5, Paint()..color = kind.color);
    canvas.drawCircle(const Offset(48, 104), 3, Paint()..color = kind.color);
    final image = await recorder.endRecording().toImage(
      96,
      _fixedMarkerHeight.toInt(),
    );
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    image.dispose();
    if (bytes != null) {
      await controller.addImage(id, bytes.buffer.asUint8List());
    }
  }

  Future<void> _registerUserMarker(
    ml.MapLibreMapController controller, {
    bool moving = false,
  }) => _registerBadge(
    controller,
    moving ? 'loca-user-moving' : 'loca-user',
    _positionBlue,
    icon: moving ? Icons.navigation : Icons.my_location,
  );

  Future<void> _registerServiceBadge(
    ml.MapLibreMapController controller,
    String id,
    ServiceIconKind kind, {
    required bool selected,
  }) => _registerBadge(
    controller,
    id,
    Color.lerp(kind.color, Colors.black, .18)!,
    selected: selected,
    icon: kind.mapGlyph,
  );

  Future<void> _registerBubble(
    ml.MapLibreMapController controller,
    String id,
    String title,
    String detail, {
    ServiceIconKind? artKind,
  }) async {
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder)..scale(_spriteDensity);
    final dark = widget.styleUrl.contains('dark');
    final left = artKind == null ? 20.0 : 96.0;
    final top = TextPainter(
      text: TextSpan(
        text: title,
        style: TextStyle(
          fontSize: 28,
          fontFamily: 'BeVietnamPro',
          height: 1.15,
          fontWeight: FontWeight.w700,
          color: dark ? AppColors.darkText : AppColors.lightText,
        ),
      ),
      maxLines: 1,
      ellipsis: '…',
      textDirection: TextDirection.ltr,
    )..layout(maxWidth: artKind == null ? 360 : 320);
    final body = TextPainter(
      text: TextSpan(
        text: detail,
        style: TextStyle(
          fontSize: 24,
          fontFamily: 'BeVietnamPro',
          height: 1.15,
          color: dark ? AppColors.darkTextMuted : AppColors.lightTextMuted,
        ),
      ),
      maxLines: artKind == null ? 2 : 1,
      ellipsis: '…',
      textDirection: TextDirection.ltr,
    )..layout(maxWidth: artKind == null ? 360 : 320);
    final width = math.max(top.width, body.width) + left + 20;
    final height = artKind == null
        ? (detail.isEmpty ? 72.0 : 58 + body.height + 18)
        : 104.0;
    const tail = 16.0;
    final background = dark ? AppColors.darkSurface : AppColors.lightSurface;
    final rect = RRect.fromRectAndRadius(
      Rect.fromLTWH(4, 4, width, height),
      const Radius.circular(30),
    );
    canvas.drawRRect(rect, Paint()..color = background);
    final pointer = Path()
      ..moveTo(rect.center.dx - 12, height + 3)
      ..lineTo(rect.center.dx + 12, height + 3)
      ..lineTo(rect.center.dx, height + tail)
      ..close();
    canvas.drawPath(pointer, Paint()..color = background);
    if (artKind != null) {
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          const Rect.fromLTWH(16, 20, 64, 64),
          const Radius.circular(22),
        ),
        Paint()..color = Color.lerp(background, artKind.color, .15)!,
      );
      ServiceIcon.paintGlyph(
        canvas,
        const Rect.fromLTWH(24, 28, 48, 48),
        artKind,
        dark ? Color.lerp(artKind.color, Colors.white, .65)! : artKind.color,
        forMap: true,
      );
    }
    top.paint(canvas, Offset(left, 20));
    if (detail.isNotEmpty) body.paint(canvas, Offset(left, 58));
    await _addMarkerImage(
      controller,
      id,
      recorder,
      Size(width + 8, height + tail),
    );
  }

  List<ml.LatLng> _radarPolygon(geo.LatLng center, double radiusKm) {
    const earthRadiusKm = 6371.0;
    final angular = radiusKm / earthRadiusKm;
    final lat1 = center.latitude * math.pi / 180;
    final lon1 = center.longitude * math.pi / 180;
    return List.generate(65, (index) {
      final bearing = index / 64 * 2 * math.pi;
      final lat2 = math.asin(
        math.sin(lat1) * math.cos(angular) +
            math.cos(lat1) * math.sin(angular) * math.cos(bearing),
      );
      final lon2 =
          lon1 +
          math.atan2(
            math.sin(bearing) * math.sin(angular) * math.cos(lat1),
            math.cos(angular) - math.sin(lat1) * math.sin(lat2),
          );
      return ml.LatLng(lat2 * 180 / math.pi, lon2 * 180 / math.pi);
    });
  }

  @override
  Widget build(BuildContext context) {
    _fitAfterViewportResize(
      MediaQuery.sizeOf(context),
      MediaQuery.paddingOf(context),
    );
    return ml.MapLibreMap(
      styleString: widget.styleUrl,
      initialCameraPosition: ml.CameraPosition(
        target: _point(widget.initialCenter),
        zoom: widget.initialZoom,
      ),
      minMaxZoomPreference: const ml.MinMaxZoomPreference(0, 20),
      onMapCreated: _onMapCreated,
      onStyleLoadedCallback: _onStyleLoaded,
      trackCameraPosition: true,
      compassEnabled: false,
      logoEnabled: false,
      attributionButtonPosition: ml.AttributionButtonPosition.bottomLeft,
      annotationOrder: const [
        ml.AnnotationType.fill,
        ml.AnnotationType.line,
        ml.AnnotationType.circle,
        ml.AnnotationType.symbol,
      ],
      onCameraMove: (position) {
        _zoom = position.zoom;
      },
      onCameraIdle: () {
        _zoom = _controller?.cameraPosition?.zoom ?? _zoom;
        _scheduleSyncAnnotations();
      },
      onCameraTrackingDismissed: widget.onGesture,
      onMapClick: (_, point) {
        if (DateTime.now().difference(_lastRouteTap).inMilliseconds < 350) {
          return;
        }
        if (widget.onPointTap != null) {
          widget.onPointTap!(geo.LatLng(point.latitude, point.longitude));
        } else {
          widget.onMapTap();
        }
      },
    );
  }
}

import '../../../../core/widgets/service_icon.dart';
import '../../../../core/theme/app_layout.dart';

import 'dart:async';
import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:latlong2/latlong.dart' as geo;
import 'package:maplibre_gl/maplibre_gl.dart' as ml;

import '../../../../core/services/mobile_api_service.dart';
import '../../../../core/theme/app_colors.dart';

enum LocaMarkerCategory {
  transport('transport', AppColors.catTransport),
  food('food', AppColors.catFood),
  grocery('grocery', AppColors.catGrocery),
  repair('repair', AppColors.catRepair),
  hotel('hotel', AppColors.catHotel),
  wellness('wellness', AppColors.catBeauty),
  other('other', AppColors.catOther);

  final String assetName;
  final Color color;
  const LocaMarkerCategory(this.assetName, this.color);

  static LocaMarkerCategory fromService(NearbyService service) {
    final value = '${service.categorySlug ?? ''} ${service.categoryName}'
        .toLowerCase();
    if (value.contains('di-chuyen') ||
        value.contains('vận tải') ||
        value.contains('transport')) {
      return transport;
    }
    if (value.contains('an-uong') ||
        value.contains('ẩm thực') ||
        value.contains('đồ uống') ||
        value.contains('cà phê')) {
      return food;
    }
    if (value.contains('thuc-pham') ||
        value.contains('nông sản') ||
        value.contains('tạp hóa')) {
      return grocery;
    }
    if (value.contains('sua-chua') ||
        value.contains('kỹ thuật') ||
        value.contains('cứu hộ')) {
      return repair;
    }
    if (value.contains('luu-tru') ||
        value.contains('khách sạn') ||
        value.contains('du lịch')) {
      return hotel;
    }
    if (value.contains('lam-dep') ||
        value.contains('sức khỏe') ||
        value.contains('y tế')) {
      return wellness;
    }
    return other;
  }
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
  final bool showRadar;
  final double radiusKm;
  final bool isNavigating;
  final geo.LatLng vehiclePosition;
  final double vehicleBearing;
  final List<geo.LatLng> routePoints;
  final ValueChanged<NearbyService> onServiceTap;
  final VoidCallback onMapTap;
  final VoidCallback onGesture;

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
    required this.showRadar,
    required this.radiusKm,
    required this.isNavigating,
    required this.vehiclePosition,
    required this.vehicleBearing,
    required this.routePoints,
    required this.onServiceTap,
    required this.onMapTap,
    required this.onGesture,
  });

  @override
  State<GoongMapView> createState() => GoongMapViewState();
}

class GoongMapViewState extends State<GoongMapView> {
  ml.MapLibreMapController? _controller;
  bool _styleLoaded = false;
  bool _imagesReady = false, _syncing = false, _syncAgain = false;
  int _syncVersion = 0;
  double _zoom = 15.5;

  // ── Debounce: tránh clear/redraw liên tục khi pan/drag ──
  Timer? _syncDebounce;
  String _lastSyncHash = '';

  ml.LatLng _point(geo.LatLng value) =>
      ml.LatLng(value.latitude, value.longitude);

  // Tạo hash đơn giản để phát hiện thay đổi dữ liệu thực sự
  String _buildSyncHash() {
    final buf = StringBuffer();
    buf.write(widget.styleUrl);
    buf.write(
      '|nav=${widget.isNavigating}|self=${widget.showUser}|moving=${widget.userMoving}|heading=${widget.userBearing}',
    );
    buf.write('|sel=${widget.selectedService?.id ?? ""}');
    buf.write('|radar=${widget.showRadar}');
    buf.write('|r=${widget.radiusKm}');
    buf.write(
      '|veh=${widget.vehiclePosition.latitude.toStringAsFixed(6)},'
      '${widget.vehiclePosition.longitude.toStringAsFixed(6)}',
    );
    buf.write(
      '|user=${widget.userPosition.latitude},${widget.userPosition.longitude}',
    );
    buf.write(
      '|route=${widget.routePoints.map((p) => '${p.latitude},${p.longitude}').join(';')}',
    );
    buf.write('|requests=${widget.requests}');
    buf.write(
      '|svc=${widget.services.map((s) => '${s.id}:${s.latitude}:${s.longitude}').join(',')}',
    );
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
      _styleLoaded = false;
      _imagesReady = false;
      _syncVersion++;
      // MapLibre's widget options update applies the style once.

      return;
    }
    _scheduleSyncAnnotations();
  }

  @override
  void dispose() {
    _syncDebounce?.cancel();
    _syncVersion++;
    _controller?.dispose();
    super.dispose();
  }

  /// Debounce 80ms: bỏ qua các lần gọi liên tiếp khi không có thay đổi thực.
  void _scheduleSyncAnnotations() {
    final hash = _buildSyncHash();
    if (hash == _lastSyncHash) return; // Dữ liệu không đổi → bỏ qua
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
    _zoom = zoom;

    geo.LatLng finalTarget = target;
    if (offset != Offset.zero) {
      // Chuyển đổi offset pixel màn hình thành độ lệch tọa độ địa lý (Web Mercator projection).
      // Khi offset.dy < 0 (muốn marker dời lên trên so với tâm màn hình),
      // tâm camera phải dời về phía Nam (giảm vĩ độ).
      final latRad = target.latitude * math.pi / 180.0;
      final metersPerPixel =
          (156543.03392 * math.cos(latRad)) / math.pow(2.0, zoom);

      final deltaLat = (offset.dy * metersPerPixel) / 111132.0;
      final metersPerLngDegree = 111320.0 * math.cos(latRad);
      final deltaLng = metersPerLngDegree > 0
          ? (offset.dx * metersPerPixel) / metersPerLngDegree
          : 0.0;

      finalTarget = geo.LatLng(
        target.latitude + deltaLat,
        target.longitude + deltaLng,
      );
    }

    await controller.animateCamera(
      ml.CameraUpdate.newCameraPosition(
        ml.CameraPosition(target: _point(finalTarget), zoom: zoom, bearing: 0),
      ),
      duration: const Duration(milliseconds: 450),
    );
  }

  Future<void> zoomBy(double amount) async {
    final controller = _controller;
    if (controller == null) return;
    _zoom = (_zoom + amount).clamp(4, 20);
    await controller.animateCamera(
      ml.CameraUpdate.zoomTo(_zoom),
      duration: const Duration(milliseconds: 240),
    );
  }

  Future<void> fitRoute(List<geo.LatLng> points) async {
    final controller = _controller;
    if (controller == null || points.isEmpty) return;
    final lats = points.map((point) => point.latitude);
    final lngs = points.map((point) => point.longitude);
    final bounds = ml.LatLngBounds(
      southwest: ml.LatLng(lats.reduce(math.min), lngs.reduce(math.min)),
      northeast: ml.LatLng(lats.reduce(math.max), lngs.reduce(math.max)),
    );
    await controller.animateCamera(
      ml.CameraUpdate.newLatLngBounds(
        bounds,
        left: 44,
        top: math.min(132, MediaQuery.sizeOf(context).height * .2),
        right: 44,
        bottom: math.min(360, MediaQuery.sizeOf(context).height * .45),
      ),
      duration: const Duration(milliseconds: 520),
    );
  }

  void _onMapCreated(ml.MapLibreMapController controller) {
    _controller = controller;
    controller.onSymbolTapped.add(_onSymbolTapped);
  }

  void _onSymbolTapped(ml.Symbol symbol) {
    if (symbol.data?['kind'] == 'user') {
      widget.onUserTap?.call();
      return;
    }
    final requestId = symbol.data?['requestId'];
    if (requestId != null) {
      for (final request in widget.requests) {
        if (request['id'] == requestId) {
          widget.onRequestTap?.call(request);
          return;
        }
      }
    }
    final id = symbol.data?['serviceId'] as String?;
    if (id == null) return;
    for (final service in widget.services) {
      if (service.id == id) {
        widget.onServiceTap(service);
        return;
      }
    }
  }

  Future<void> _onStyleLoaded() async {
    _styleLoaded = true;
    _lastSyncHash = '';
    _imagesReady = false;
    await _syncAnnotations();
  }

  Future<void> _syncAnnotations() async {
    if (_syncing) {
      _syncAgain = true;
      return;
    }
    if (!_styleLoaded || _controller == null) return;
    final hash = _buildSyncHash();
    if (hash == _lastSyncHash) return;
    _syncing = true;
    try {
      await _performSync();
      _lastSyncHash = hash;
    } finally {
      _syncing = false;
      if (_syncAgain || hash != _buildSyncHash()) {
        _syncAgain = false;
        _scheduleSyncAnnotations();
      }
    }
  }

  Future<void> _performSync() async {
    final controller = _controller;
    if (!_styleLoaded || controller == null) return;
    final version = ++_syncVersion;
    try {
      await Future.wait([
        controller.clearSymbols(),
        controller.clearLines(),
        controller.clearCircles(),
        controller.clearFills(),
      ]);
      if (version != _syncVersion || !mounted) return;
      if (!_imagesReady) {
        for (final category in LocaMarkerCategory.values) {
          await _registerServiceMarker(controller, category);
        }
        await _registerUserMarker(controller);
        await _registerUserMarker(controller, moving: true);
        await _registerVehicleMarker(controller, bike: false);
        await _registerVehicleMarker(controller, bike: true);
        _imagesReady = true;
      }
      if (version != _syncVersion || !mounted) return;

      if (widget.showRadar && !widget.isNavigating) {
        await controller.addFill(
          ml.FillOptions(
            geometry: [_radarPolygon(widget.userPosition, widget.radiusKm)],
            fillColor: '#3B82F6',
            fillOpacity: .08,
            fillOutlineColor: '#3B82F6',
          ),
        );
      }

      if (widget.routePoints.isNotEmpty) {
        final route = widget.routePoints.map(_point).toList();
        await controller.addLine(
          ml.LineOptions(
            geometry: route,
            lineColor: '#FFFFFF',
            lineWidth: 9,
            lineOpacity: .92,
            lineJoin: 'round',
          ),
        );
        await controller.addLine(
          ml.LineOptions(
            geometry: route,
            lineColor: '#10745F',
            lineWidth: 5.5,
            lineOpacity: 1,
            lineJoin: 'round',
          ),
        );
      }

      final symbols = <ml.SymbolOptions>[];
      final data = <Map<String, dynamic>>[];
      if (widget.showUser) {
        symbols.add(
          ml.SymbolOptions(
            geometry: _point(
              widget.isNavigating
                  ? widget.vehiclePosition
                  : widget.userPosition,
            ),
            iconImage: widget.userMoving ? 'loca-user-moving' : 'loca-user',
            iconSize: widget.isNavigating ? .85 : .75,
            iconRotate: widget.isNavigating
                ? widget.vehicleBearing
                : widget.userBearing,
            iconAnchor: 'center',
            zIndex: 30,
          ),
        );
      }
      if (widget.showUser) data.add(const {'kind': 'user'});

      for (final service in widget.services) {
        if (widget.isNavigating && service.id != widget.selectedService?.id) {
          continue;
        }
        final selected = service.id == widget.selectedService?.id;
        final category = LocaMarkerCategory.fromService(service);
        symbols.add(
          ml.SymbolOptions(
            geometry: ml.LatLng(service.latitude, service.longitude),
            iconImage: service.isMobile
                ? (service.name.toLowerCase().contains('bike') ||
                          service.name.toLowerCase().contains('ôm')
                      ? 'loca-bike'
                      : 'loca-car')
                : 'loca-${category.assetName}',
            // Native annotations need enough visual weight above basemap POIs.
            iconSize: selected
                ? AppLayout.selectedMapMarkerScale
                : AppLayout.mapMarkerScale,
            iconOpacity: widget.selectedService == null || selected ? 1 : .35,
            iconAnchor: service.isMobile ? 'center' : 'bottom',
            zIndex: selected ? 40 : 10,
          ),
        );
        data.add({'serviceId': service.id});
      }
      for (final request in widget.requests) {
        final point = request['pickup'] as Map;
        symbols.add(
          ml.SymbolOptions(
            geometry: ml.LatLng(
              (point['lat'] as num).toDouble(),
              (point['lng'] as num).toDouble(),
            ),
            iconImage: 'loca-user',
            iconSize: .8,
          ),
        );
        data.add({'requestId': request['id']});
        final lines =
            (request['mapLabel'] ?? request['requirement'] ?? 'Yêu cầu dịch vụ')
                .toString()
                .split('\n');
        final title = lines.first;
        final content = lines.skip(1).join(' ');
        final imageId = 'loca-request-${request['id']}';
        await _registerBubble(controller, imageId, title, content);
        symbols.add(
          ml.SymbolOptions(
            geometry: ml.LatLng(
              (point['lat'] as num).toDouble(),
              (point['lng'] as num).toDouble(),
            ),
            iconImage: imageId,
            iconSize: .5,
            iconAnchor: 'bottom',
            iconOffset: const Offset(0, -48),
            zIndex: 45,
          ),
        );
        data.add({'requestId': request['id']});
      }
      if (widget.selectedService case final service?) {
        await _registerBubble(
          controller,
          'loca-selection',
          service.name,
          service.categoryName,
          artKind: ServiceIconKind.fromCategory(
            service.categorySlug,
            service.categoryName,
            service.name,
          ),
        );
        symbols.add(
          ml.SymbolOptions(
            geometry: ml.LatLng(service.latitude, service.longitude),
            iconImage: 'loca-selection',
            iconSize: AppLayout.mapLabelScale,
            iconAnchor: 'bottom',
            iconOffset: Offset(
              0,
              service.isMobile
                  ? AppLayout.mobilePopoverOffset
                  : AppLayout.fixedPopoverOffset,
            ),
            zIndex: 50,
          ),
        );
        data.add({'serviceId': service.id});
      }
      await controller.addSymbols(symbols, data);
    } catch (error) {
      // A style swap disposes annotation managers while pending work completes.
      // The next style-loaded callback performs a clean synchronization.
      debugPrint('Goong annotation sync failed: $error');
    }
  }

  // ── Canvas marker: 96×120 px — lớn hơn để không bị POI nền lấn át ──
  // Mũi nhọn chạm đúng y=116 trong canvas 120px → iconAnchor='bottom' ghim chính xác
  Future<void> _registerServiceMarker(
    ml.MapLibreMapController controller,
    LocaMarkerCategory category,
  ) async {
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder);
    const w = 96.0, h = 120.0;

    // Bóng đổ rõ hơn để nổi lên trên POI nền
    final shadowPath = _pinPath(w, h, const Offset(0, 4));
    canvas.drawPath(
      shadowPath,
      Paint()
        ..color = Colors.black.withValues(alpha: .38)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 9),
    );
    // Bóng gần sắc nét hơn để tạo chiều sâu
    final shadowPath2 = _pinPath(w, h, const Offset(0, 2));
    canvas.drawPath(
      shadowPath2,
      Paint()
        ..color = Colors.black.withValues(alpha: .22)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 4),
    );

    final pin = _pinPath(w, h, Offset.zero);
    canvas.drawPath(pin, Paint()..color = category.color);

    // Viền trắng dày 4px để cắt rõ khỏi nền bản đồ
    canvas.drawPath(
      pin,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 4.5
        ..strokeJoin = StrokeJoin.round
        ..color = Colors.white,
    );

    // Badge icon ở trung tâm phần tròn
    const badgeCenter = Offset(48, 44);
    // Vòng trắng
    canvas.drawCircle(badgeCenter, 21, Paint()..color = Colors.white);
    // Viền nhẹ cùng màu category
    canvas.drawCircle(
      badgeCenter,
      21,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..color = category.color.withValues(alpha: .30),
    );
    ServiceIcon.paintGlyph(
      canvas,
      Rect.fromCenter(center: badgeCenter, width: 58, height: 58),
      ServiceIconKind.values[category.index],
      category.color,
    );

    final image = await recorder.endRecording().toImage(w.toInt(), h.toInt());
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    image.dispose();
    if (bytes != null) {
      await controller.addImage(
        'loca-${category.assetName}',
        bytes.buffer.asUint8List(),
      );
    }
  }

  /// Vẽ hình pin teardrop trong canvas w×h.
  /// Mũi nhọn tại (w/2, h-4) để iconAnchor='bottom' ghim tọa độ chính xác.
  Path _pinPath(double w, double h, Offset offset) {
    final cx = w / 2; // 48
    final tipY = h - 4; // 116 — mũi nhọn cách đáy 4px để chừa pixel aliasing
    final bodyR = w * 0.38; // ~36 — bán kính phần tròn

    return Path()
      ..moveTo(cx + offset.dx, tipY + offset.dy)
      ..cubicTo(
        // Cạnh phải xuống mũi nhọn
        cx + bodyR * 0.52 + offset.dx,
        tipY - h * 0.18 + offset.dy,
        cx + bodyR + offset.dx,
        cx + h * 0.06 + offset.dy,
        cx + bodyR + offset.dx,
        cx + offset.dy,
      )
      ..arcToPoint(
        Offset(cx - bodyR + offset.dx, cx + offset.dy),
        radius: Radius.circular(bodyR),
        clockwise: false,
      )
      ..cubicTo(
        // Cạnh trái từ tròn xuống mũi nhọn
        cx - bodyR + offset.dx,
        cx + h * 0.06 + offset.dy,
        cx - bodyR * 0.52 + offset.dx,
        tipY - h * 0.18 + offset.dy,
        cx + offset.dx,
        tipY + offset.dy,
      )
      ..close();
  }

  Future<void> _registerUserMarker(
    ml.MapLibreMapController controller, {
    bool moving = false,
  }) async {
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder);
    const center = Offset(28, 28);
    canvas.drawCircle(
      center,
      22,
      Paint()
        ..color = Colors.black.withValues(alpha: .18)
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 4),
    );
    canvas.drawCircle(center, 20, Paint()..color = Colors.white);
    canvas.drawCircle(center, 16, Paint()..color = AppColors.primary);
    if (moving) {
      final arrow = Path()
        ..moveTo(28, 16)
        ..lineTo(37, 37)
        ..lineTo(28, 32)
        ..lineTo(19, 37)
        ..close();
      canvas.drawPath(arrow, Paint()..color = Colors.white);
    } else {
      canvas.drawCircle(center, 5, Paint()..color = Colors.white);
    }
    final image = await recorder.endRecording().toImage(56, 56);
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    image.dispose();
    if (bytes != null) {
      await controller.addImage(
        moving ? 'loca-user-moving' : 'loca-user',
        bytes.buffer.asUint8List(),
      );
    }
  }

  Future<void> _registerVehicleMarker(
    ml.MapLibreMapController controller, {
    required bool bike,
  }) async {
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder);
    canvas.drawCircle(const Offset(48, 48), 46, Paint()..color = Colors.white);
    canvas.drawCircle(
      const Offset(48, 48),
      40,
      Paint()..color = LocaMarkerCategory.transport.color,
    );
    ServiceIcon.paintGlyph(
      canvas,
      const Rect.fromLTWH(10, 10, 76, 76),
      bike ? ServiceIconKind.bike : ServiceIconKind.transport,
      Colors.white,
    );
    final image = await recorder.endRecording().toImage(96, 96);
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    image.dispose();
    if (bytes != null) {
      await controller.addImage(
        bike ? 'loca-bike' : 'loca-car',
        bytes.buffer.asUint8List(),
      );
    }
  }

  Future<void> _registerBubble(
    ml.MapLibreMapController controller,
    String id,
    String title,
    String detail, {
    ServiceIconKind? artKind,
  }) async {
    final recorder = ui.PictureRecorder();
    final canvas = Canvas(recorder);
    final dark = widget.styleUrl.contains('dark');
    final left = artKind == null ? 20.0 : 96.0;
    final top = TextPainter(
      text: TextSpan(
        text: title,
        style: TextStyle(
          fontSize: 28,
          height: 1.15,
          fontWeight: FontWeight.w700,
          color: dark ? AppColors.darkText : AppColors.lightText,
        ),
      ),
      maxLines: 1,
      ellipsis: '…',
      textDirection: TextDirection.ltr,
    )..layout(maxWidth: 240);
    final body = TextPainter(
      text: TextSpan(
        text: detail,
        style: TextStyle(
          fontSize: 24,
          height: 1.15,
          color: dark ? AppColors.darkTextMuted : AppColors.lightTextMuted,
        ),
      ),
      maxLines: 1,
      ellipsis: '…',
      textDirection: TextDirection.ltr,
    )..layout(maxWidth: 240);
    final width = math.max(top.width, body.width) + left + 20;
    const height = 104.0, tail = 16.0;
    final background = dark ? AppColors.darkSurface : AppColors.lightSurface;
    final rect = RRect.fromRectAndRadius(
      Rect.fromLTWH(4, 4, width, height),
      const Radius.circular(20),
    );
    canvas.drawShadow(
      Path()..addRRect(rect),
      Colors.black.withValues(alpha: .18),
      4,
      true,
    );
    canvas.drawRRect(rect, Paint()..color = background);
    final pointer = Path()
      ..moveTo(width / 2 - 12, height + 3)
      ..lineTo(width / 2 + 12, height + 3)
      ..lineTo(width / 2, height + tail)
      ..close();
    canvas.drawPath(pointer, Paint()..color = background);
    if (artKind != null) {
      ServiceIcon.paintGlyph(
        canvas,
        const Rect.fromLTWH(16, 20, 64, 64),
        artKind,
        dark ? AppColors.primaryDark : AppColors.primary,
      );
    }
    top.paint(canvas, Offset(left, 20));
    if (detail.isNotEmpty) body.paint(canvas, Offset(left, 58));
    final image = await recorder.endRecording().toImage(
      (width + 8).ceil(),
      (height + tail).ceil(),
    );
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    image.dispose();
    if (bytes != null) {
      await controller.addImage(id, bytes.buffer.asUint8List());
    }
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
    return ml.MapLibreMap(
      styleString: widget.styleUrl,
      initialCameraPosition: ml.CameraPosition(
        target: _point(widget.initialCenter),
        zoom: widget.initialZoom,
      ),
      minMaxZoomPreference: const ml.MinMaxZoomPreference(4, 20),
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
      onCameraTrackingDismissed: widget.onGesture,
      onMapClick: (_, point) => widget.onMapTap(),
    );
  }
}

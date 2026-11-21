import 'dart:async';

import 'package:flutter/material.dart';
import 'package:latlong2/latlong.dart';

import '../../core/constants/app_env.dart';
import '../../core/services/mobile_api_service.dart';
import '../map/presentation/widgets/goong_map_view.dart';
import 'delivery_panel.dart' show mapPointAddress;
import 'detail_sections.dart';
import 'workspace_api.dart';

typedef PickerPoint = ({LatLng point, String label, PickerPointRole role});

/// A null endpoint is the point the user is choosing.
class PickerRoute {
  const PickerRoute({
    this.from,
    this.to,
    required this.label,
    this.vehicle = 'bike',
    this.price,
  }) : assert(from != null || to != null);

  final LatLng? from, to;
  final String label, vehicle;
  final String? Function(DirectionsRoute route)? price;
}

class LocationPicker extends StatefulWidget {
  final LatLng initial;
  final String title;
  final WorkspaceApi api;
  final LatLng? currentLocation;
  final PickerPointRole role;
  final String? pointLabel;
  final String? priceReference;
  final List<PickerPoint> fixedPoints;
  final List<PickerRoute> routes;
  const LocationPicker({
    super.key,
    required this.initial,
    required this.title,
    required this.api,
    this.currentLocation,
    this.role = PickerPointRole.place,
    this.pointLabel,
    this.priceReference,
    this.fixedPoints = const [],
    this.routes = const [],
  });
  @override
  State<LocationPicker> createState() => _LocationPickerState();
}

class _LocationPickerState extends State<LocationPicker> {
  late LatLng _point = widget.initial;
  final _address = TextEditingController();
  final _map = GlobalKey<GoongMapViewState>();
  int _generation = 0;
  bool _loading = false, _edited = false;
  String? _error;
  Timer? _routeDebounce;
  int _routeGeneration = 0;
  bool _routing = false;
  bool _mapReady = false;
  List<({PickerRoute plan, DirectionsRoute? route, bool samePoint})> _previews =
      [];
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _choose(_point);
    });
  }

  @override
  void dispose() {
    _generation++;
    _routeDebounce?.cancel();
    _routeGeneration++;
    _address.dispose();
    super.dispose();
  }

  Future<void> _choose(LatLng p) async {
    final g = ++_generation;
    setState(() {
      _point = p;
      _edited = false;
      _loading = true;
      _error = null;
      _address.clear();
    });
    _preview(p);
    try {
      final d = await widget.api.call(
        '/geocode/reverse?lat=${p.latitude}&lng=${p.longitude}',
      );
      if (!mounted || g != _generation) return;
      setState(() => _address.text = d?['address'] as String? ?? '');
    } catch (_) {
      /* A selected map point is usable even if its address cannot be resolved. */
    } finally {
      if (mounted && g == _generation) setState(() => _loading = false);
    }
  }

  void _preview(LatLng point) {
    if (widget.routes.isEmpty) return;
    _routeDebounce?.cancel();
    final generation = ++_routeGeneration;
    setState(() {
      _routing = true;
      _previews = [];
    });
    _routeDebounce = Timer(const Duration(milliseconds: 220), () async {
      final previews = await Future.wait(
        widget.routes.map((plan) async {
          final from = plan.from ?? point;
          final to = plan.to ?? point;
          final samePoint = const Distance().as(LengthUnit.Meter, from, to) < 4;
          final route = samePoint
              ? null
              : await MobileApiService.getDirections(
                  origin: from,
                  destination: to,
                  vehicle: plan.vehicle,
                  client: widget.api.client,
                );
          return (plan: plan, route: route, samePoint: samePoint);
        }),
      );
      if (!mounted || generation != _routeGeneration) return;
      setState(() {
        _previews = previews;
        _routing = false;
      });
      _framePreview();
    });
  }

  void _framePreview() {
    if (!_mapReady || _previews.isEmpty) return;
    final points = [
      _point,
      for (final entry in widget.fixedPoints) entry.point,
      for (final entry in _previews) ...[
        entry.plan.from ?? _point,
        if (entry.route case final route?) ...route.points,
        entry.plan.to ?? _point,
      ],
    ];
    if (points.any((point) => point != _point)) {
      _map.currentState?.fitRoute(
        points,
        panelFraction: .52,
        topInset: 76,
        directionEndpoints: true,
      );
    }
  }

  Widget _estimate(BuildContext context) {
    final theme = Theme.of(context);
    if (_routing) return const LinearProgressIndicator();
    if (_previews.isEmpty) return const SizedBox.shrink();
    return DetailSection(
      title: 'Ước tính lộ trình',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final (index, preview) in _previews.indexed) ...[
            if (index > 0) const Divider(height: 16),
            Text(preview.plan.label, style: theme.textTheme.labelLarge),
            const SizedBox(height: 4),
            if (preview.route case final route?)
              DetailFacts(
                facts: [
                  ('Quãng đường', route.distanceText),
                  ('Thời gian', route.durationText),
                  if (preview.plan.price?.call(route) case final price?)
                    ('Giá dự kiến', price),
                ],
              )
            else
              Text(
                preview.samePoint
                    ? 'Hai vị trí trùng nhau'
                    : 'Chưa tính được tuyến',
                style: theme.textTheme.bodySmall,
              ),
          ],
          if (widget.priceReference case final price?) ...[
            const Divider(height: 16),
            DetailFacts(facts: [('Giá tham khảo', price)]),
          ],
        ],
      ),
    );
  }

  Future<void> _resolve() async {
    final g = ++_generation;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final d = await widget.api.call(
        '/geocode/forward?address=${Uri.encodeComponent(_address.text.trim())}',
      );
      if (d == null) throw Exception();
      if (!mounted || g != _generation) return;
      final p = LatLng(
        (d['latitude'] as num).toDouble(),
        (d['longitude'] as num).toDouble(),
      );
      _map.currentState?.animateTo(p, 16);
      await _choose(p);
    } catch (_) {
      if (mounted && g == _generation) {
        setState(
          () => _error = 'Chưa tìm được địa chỉ. Hãy chạm điểm trên bản đồ.',
        );
      }
    } finally {
      if (mounted && g == _generation) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final markers = [
      ...widget.fixedPoints,
      (
        point: _point,
        label: widget.pointLabel ?? widget.title,
        role: widget.role,
      ),
    ];
    final theme = Theme.of(context);
    return Scaffold(
      resizeToAvoidBottomInset: false,
      appBar: AppBar(title: Text(widget.title)),
      body: LayoutBuilder(
        builder: (context, viewport) => Stack(
          children: [
            Positioned.fill(
              child: GoongMapView(
                key: _map,
                styleUrl: AppEnv.goongStyleUrl(
                  dark: Theme.of(context).brightness == Brightness.dark,
                  satellite: false,
                ),
                initialCenter: widget.initial,
                initialZoom: 16,
                userPosition: widget.currentLocation ?? widget.initial,
                services: const [],
                selectedService: null,
                showRadar: false,
                radiusKm: 3,
                isNavigating: false,
                showUser: widget.currentLocation != null,
                pickingPoint: true,
                vehiclePosition: widget.initial,
                vehicleBearing: 0,
                routePoints: const [],
                routeLegs: [
                  for (final preview in _previews)
                    if (preview.route case final route?) route.points,
                ],
                onServiceTap: (_) {},
                onMapTap: () {},
                onGesture: () {},
                onPointTap: _choose,
                onMapReady: () {
                  _mapReady = true;
                  _framePreview();
                },
                requests: [
                  for (final (index, marker) in markers.indexed)
                    {
                      'id': 'pick-$index',
                      'pickup': {
                        'lat': marker.point.latitude,
                        'lng': marker.point.longitude,
                      },
                      'mapLabel': marker.label,
                      'pickerRole': marker.role,
                    },
                ],
              ),
            ),
            Positioned(
              left: 16,
              right: 16,
              bottom: 20 + MediaQuery.viewInsetsOf(context).bottom,
              child: SafeArea(
                top: false,
                child: Material(
                  color: theme.colorScheme.surface,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(18),
                    side: BorderSide(color: theme.colorScheme.outline),
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: ConstrainedBox(
                    constraints: BoxConstraints(
                      maxHeight:
                          (viewport.maxHeight * .5 -
                                  MediaQuery.viewInsetsOf(context).bottom / 2)
                              .clamp(145, 410)
                              .toDouble(),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Flexible(
                            child: SingleChildScrollView(
                              padding: const EdgeInsets.only(top: 6),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  TextField(
                                    controller: _address,
                                    onChanged: (_) {
                                      _generation++;
                                      setState(() {
                                        _edited = true;
                                        _loading = false;
                                      });
                                    },
                                    onSubmitted: (_) => _resolve(),
                                    textInputAction: TextInputAction.search,
                                    decoration: InputDecoration(
                                      labelText: 'Địa chỉ',
                                      hintText: mapPointAddress,
                                      suffixIcon: IconButton(
                                        tooltip: 'Tìm địa chỉ',
                                        onPressed: _loading ? null : _resolve,
                                        icon: const Icon(Icons.search),
                                      ),
                                    ),
                                  ),
                                  if (_error != null)
                                    Padding(
                                      padding: const EdgeInsets.only(top: 8),
                                      child: Text(
                                        _error!,
                                        style: TextStyle(
                                          color: theme.colorScheme.error,
                                        ),
                                      ),
                                    ),
                                  const SizedBox(height: 10),
                                  _estimate(context),
                                ],
                              ),
                            ),
                          ),
                          const SizedBox(height: 8),
                          FilledButton(
                            onPressed: _edited
                                ? null
                                : () => Navigator.pop(context, _point),
                            child: const Text('Dùng địa điểm này'),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:latlong2/latlong.dart';

import '../../core/services/mobile_api_service.dart';
import '../../core/services/mobile_error.dart';
import '../../core/constants/app_env.dart';
import '../map/presentation/widgets/goong_map_view.dart';
import 'workspace_api.dart';
import 'location_picker.dart';
import 'feedback_file_picker.dart';

/// A profile draft. Choosing points never publishes locations or starts movement.
class ServiceMovementFields extends StatefulWidget {
  final WorkspaceApi api;
  final Json initial;
  final LatLng initialPoint;
  final bool enabled;
  final VoidCallback onChanged;
  const ServiceMovementFields({
    super.key,
    required this.api,
    required this.initial,
    required this.initialPoint,
    required this.enabled,
    required this.onChanged,
  });
  @override
  State<ServiceMovementFields> createState() => ServiceMovementFieldsState();
}

class ServiceMovementFieldsState extends State<ServiceMovementFields> {
  late Json route = jsonDecode(
    jsonEncode(widget.initial['serviceRoute'] ?? {}),
  );
  late String? pattern = widget.initial['movementPattern'];
  late String? vehicleType = widget.initial['vehicleType'];
  bool busy = false;
  bool _cleared = false;
  String? _error;
  int _serial = 0;
  final _map = GlobalKey<GoongMapViewState>();
  String _id() => 'm${DateTime.now().microsecondsSinceEpoch}_${_serial++}';
  List get points => route['waypoints'] as List? ?? [];
  List<Json> get stops => (route['stops'] as List? ?? [])
      .map((v) => Map<String, dynamic>.from(v))
      .toList();
  bool get hasRoute =>
      !_cleared &&
      (pattern == 'itinerary' || pattern == 'line' || route.isNotEmpty);
  bool get hasMovement => pattern != null || route.isNotEmpty;
  List<String> get ids => List<String>.from(route['waypointIds'] ?? []);
  @override
  void initState() {
    super.initState();
    _identities();
  }

  void _identities() {
    if (ids.length != points.length) {
      route['waypointIds'] = [for (final _ in points) _id()];
    }
    route['stops'] = [
      for (final stop in stops)
        {
          ...stop,
          'id': stop['id'] ?? _id(),
          'waypointId': ids[stop['waypointIndex'] as int],
        },
    ];
  }

  Json details() => {
    'movementPattern': pattern,
    if (pattern != null) 'movementSchemaVersion': 1,
    if (vehicleType != null) 'vehicleType': vehicleType,
    'serviceAreaMode': hasRoute ? 'route' : 'manual',
    if (hasRoute) 'serviceRoute': route,
  };
  String? validate() {
    if (pattern == null) {
      return 'Chọn cách vận hành: Di động, Lộ trình hoặc Tuyến.';
    }
    if (hasRoute && (points.length < 2 || route['geometry'] == null)) {
      return 'Chọn ít nhất hai điểm và dựng đường hoàn tất.';
    }
    if (pattern == 'line' &&
        (stops.isEmpty ||
            stops.any((s) => (s['label'] ?? '').toString().trim().isEmpty))) {
      return 'Tuyến cần điểm dừng có tên.';
    }
    return null;
  }

  void _changePattern(String? value) {
    if (value == 'free' && points.isNotEmpty) {
      setState(() => _error = 'Xóa đường đã khai báo trước khi chọn Di động.');
      return;
    }
    if (value == 'itinerary' && stops.isNotEmpty) {
      setState(() => _error = 'Bỏ đánh dấu các trạm trước khi chọn Lộ trình.');
      return;
    }
    setState(() {
      pattern = value;
      _cleared = false;
      _error = null;
    });
    widget.onChanged();
  }

  void _setStop(int index, Json? patch) {
    final next = stops.where((s) => s['waypointIndex'] != index).toList();
    if (patch != null) {
      next.add({
        ...patch,
        'waypointIndex': index,
        'waypointId': ids[index],
        'id': patch['id'] ?? _id(),
      });
    }
    next.sort(
      (a, b) =>
          (a['waypointIndex'] as int).compareTo(b['waypointIndex'] as int),
    );
    setState(() => route['stops'] = next);
  }

  Future<void> _pick([int? index]) async {
    final current = index == null
        ? widget.initialPoint
        : LatLng(points[index][1], points[index][0]);
    final picked = await Navigator.of(context).push<LatLng>(
      MaterialPageRoute(
        builder: (_) => LocationPicker(
          api: widget.api,
          initial: current,
          title: 'Chọn điểm ${index == null ? points.length + 1 : index + 1}',
        ),
      ),
    );
    if (!mounted || picked == null) return;
    final next = [...points], nextIds = [...ids];
    if (index == null) {
      next.add([picked.longitude, picked.latitude]);
      nextIds.add(_id());
    } else {
      next[index] = [picked.longitude, picked.latitude];
    }
    setState(() {
      route = {...route, 'waypoints': next, 'waypointIds': nextIds}
        ..remove('geometry');
    });
    await _build();
    widget.onChanged();
  }

  Future<void> _edit(int index, int delta) async {
    final order = List.generate(points.length, (i) => i);
    if (delta == 0) {
      order.removeAt(index);
    } else {
      final j = index + delta;
      final old = order[index];
      order[index] = order[j];
      order[j] = old;
    }
    final nextIds = [for (final i in order) ids[i]];
    final nextStops = <Json>[];
    for (final s in stops) {
      final newIndex = nextIds.indexOf(s['waypointId']);
      if (newIndex >= 0) nextStops.add({...s, 'waypointIndex': newIndex});
    }
    setState(
      () => route = {
        ...route,
        'waypoints': [for (final i in order) points[i]],
        'waypointIds': nextIds,
        'stops': nextStops,
      }..remove('geometry'),
    );
    await _build();
    widget.onChanged();
  }

  Future<void> _build() async {
    if (points.length < 2) return;
    setState(() {
      busy = true;
      _error = null;
    });
    try {
      final mode = route['vehicle'] ?? (vehicleType == 'boat' ? 'boat' : 'car');
      final coordinates = <List<num>>[];
      num distance = 0, duration = 0;
      if (mode == 'boat') {
        for (final p in points) {
          coordinates.add(List<num>.from(p));
        }
        for (int i = 1; i < points.length; i++) {
          distance += const Distance()(
            LatLng(points[i - 1][1], points[i - 1][0]),
            LatLng(points[i][1], points[i][0]),
          );
        }
      } else {
        for (int i = 1; i < points.length; i++) {
          if (i > 1) {
            await Future<void>.delayed(const Duration(milliseconds: 250));
          }
          if (!mounted) return;
          final a = points[i - 1], b = points[i];
          final data = await widget.api.call(
            '/directions?${Uri(queryParameters: {'origin': '${a[1]},${a[0]}', 'destination': '${b[1]},${b[0]}', 'vehicle': '$mode'}).query}',
          );
          final leg = data['routes'][0],
              line = MobileApiService.decodePolyline(
                leg['overview_polyline']['points'],
              );
          if (line.length < 2) throw const FormatException();
          coordinates.addAll(line.map((p) => [p.longitude, p.latitude]));
          distance += leg['legs'][0]['distance']['value'] as num;
          duration += leg['legs'][0]['duration']['value'] as num;
        }
      }
      if (!mounted) return;
      setState(
        () => route = {
          ...route,
          'vehicle': mode,
          'geometry': {'type': 'LineString', 'coordinates': coordinates},
          'distanceMeters': distance,
          if (mode != 'boat') 'durationSeconds': duration,
        },
      );
    } catch (_) {
      if (mounted) {
        setState(
          () => _error = 'Chưa dựng được đường. Giữ các điểm để thử lại.',
        );
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _image(int index) async {
    setState(() => busy = true);
    try {
      final file = await pickFeedbackFile();
      if (file == null) return;
      if (!RegExp(
        r'\.(jpe?g|png|webp)$',
        caseSensitive: false,
      ).hasMatch(file.$1)) {
        throw const FormatException('Chọn ảnh JPG, PNG hoặc WebP.');
      }
      final url = await widget.api.uploadServiceImage(file.$1, file.$2);
      if (mounted) {
        final s = stops.firstWhere((s) => s['waypointIndex'] == index);
        _setStop(index, {
          ...s,
          'imageUrls': [...s['imageUrls'] ?? [], url],
        });
      }
    } catch (e) {
      if (mounted) {
        setState(
          () => _error = mobileErrorMessage(
            e,
            fallback: 'Chưa tải được ảnh điểm đón.',
          ),
        );
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final enabled = widget.enabled && !busy;
    final coordinates = (route['geometry']?['coordinates'] as List? ?? [])
        .map((p) => LatLng((p[1] as num).toDouble(), (p[0] as num).toDouble()))
        .toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        DropdownButtonFormField<String>(
          key: ValueKey('pattern-$pattern'),
          initialValue: pattern,
          decoration: const InputDecoration(labelText: 'Cách vận hành'),
          items: const [
            DropdownMenuItem(value: 'free', child: Text('Di động')),
            DropdownMenuItem(value: 'itinerary', child: Text('Lộ trình')),
            DropdownMenuItem(value: 'line', child: Text('Tuyến')),
          ],
          onChanged: enabled ? _changePattern : null,
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          initialValue: vehicleType,
          decoration: const InputDecoration(labelText: 'Loại phương tiện'),
          items: const [
            DropdownMenuItem(value: 'boat', child: Text('Tàu / Thuyền')),
            DropdownMenuItem(value: 'bus', child: Text('Xe buýt')),
            DropdownMenuItem(value: 'van', child: Text('Xe nhiều chỗ')),
            DropdownMenuItem(value: 'cyclo', child: Text('Xích lô')),
            DropdownMenuItem(value: 'car', child: Text('Ô tô')),
            DropdownMenuItem(value: 'motorbike', child: Text('Xe máy')),
            DropdownMenuItem(value: 'taxi', child: Text('Taxi')),
            DropdownMenuItem(value: 'truck', child: Text('Xe tải')),
            DropdownMenuItem(value: 'bicycle', child: Text('Xe đạp')),
            DropdownMenuItem(value: 'electric', child: Text('Xe điện')),
            DropdownMenuItem(value: 'other', child: Text('Khác')),
          ],
          onChanged: enabled
              ? (v) {
                  if (points.isNotEmpty &&
                      (v == 'boat') != (route['vehicle'] == 'boat')) {
                    setState(
                      () => _error = 'Xóa đường trước khi đổi giữa đường bộ và đường thủy.',
                    );
                    return;
                  }
                  setState(() => vehicleType = v);
                }
              : null,
        ),
        if (hasRoute) ...[
          const SizedBox(height: 12),
          Text(
            vehicleType == 'boat'
                ? 'Đường thủy hiển thị mũi tên hướng di chuyển giữa các điểm (chỉ cần chọn điểm đầu, điểm cuối hoặc các bến chính).'
                : 'Chọn nhiều điểm để dựng đúng đường đi mong muốn.',
          ),
          DropdownButtonFormField<String>(
            key: ValueKey('route-${route['vehicle']}-${vehicleType == 'boat'}'),
            initialValue:
                route['vehicle'] ?? (vehicleType == 'boat' ? 'boat' : 'car'),
            decoration: const InputDecoration(labelText: 'Cách dựng đường'),
            items: [
              if (vehicleType != 'boat') ...const [
                DropdownMenuItem(value: 'car', child: Text('Đường bộ · Ô tô')),
                DropdownMenuItem(
                  value: 'bike',
                  child: Text('Đường bộ · Xe máy'),
                ),
              ],
              if (vehicleType == 'boat')
                const DropdownMenuItem(
                  value: 'boat',
                  child: Text('Đường thủy · Hướng di chuyển'),
                ),
            ],
            onChanged: enabled
                ? (v) async {
                    setState(
                      () =>
                          route = {...route, 'vehicle': v}..remove('geometry'),
                    );
                    await _build();
                  }
                : null,
          ),
          if (coordinates.length >= 2)
            SizedBox(
              height: 220,
              child: GoongMapView(
                key: _map,
                styleUrl: AppEnv.goongStyleUrl(
                  dark: Theme.of(context).brightness == Brightness.dark,
                  satellite: false,
                ),
                initialCenter: coordinates.first,
                initialZoom: 13,
                userPosition: coordinates.first,
                services: const [],
                selectedService: null,
                showUser: false,
                showRadar: false,
                radiusKm: 3,
                isNavigating: false,
                vehiclePosition: coordinates.first,
                vehicleBearing: 0,
                routePoints: coordinates,
                waterwayServiceRoute:
                    vehicleType == 'boat' || route['vehicle'] == 'boat',
                routeOrigin: RouteMapPoint(coordinates.first, 'Xuất phát'),
                routeDestination: RouteMapPoint(coordinates.last, 'Kết thúc'),
                onServiceTap: (_) {},
                onMapTap: () {},
                onGesture: () {},
                onMapReady: () => _map.currentState?.fitRoute(coordinates),
              ),
            ),
          for (int i = 0; i < points.length; i++) _pointFields(i, enabled),
          OutlinedButton.icon(
            onPressed: enabled && points.length < 64 ? () => _pick() : null,
            icon: const Icon(Icons.add_location_alt_outlined),
            label: Text('Thêm điểm · ${points.length}/64'),
          ),
          if (_error != null && points.length >= 2)
            TextButton(
              onPressed: enabled ? _build : null,
              child: const Text('Thử dựng lại đường'),
            ),
          TextButton(
            onPressed: enabled
                ? () {
                    setState(() => route = {});
                    widget.onChanged();
                  }
                : null,
            child: const Text('Xóa đường và các điểm dừng'),
          ),
        ],
        if (hasMovement)
          TextButton(
            onPressed: enabled
                ? () {
                    setState(() {
                      route = {};
                      pattern = null;
                      _cleared = true;
                    });
                    widget.onChanged();
                  }
                : null,
            child: const Text('Bỏ cấu hình di chuyển'),
          ),
        if (busy) const LinearProgressIndicator(),
        if (_error != null)
          Text(
            _error!,
            style: TextStyle(color: Theme.of(context).colorScheme.error),
          ),
        const SizedBox(height: 16),
      ],
    );
  }

  Widget _pointFields(int i, bool enabled) {
    final stop = stops.where((s) => s['waypointIndex'] == i).firstOrNull;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Điểm ${i + 1} · ${points[i][1]}, ${points[i][0]}'),
          Wrap(
            children: [
              TextButton(
                onPressed: enabled ? () => _pick(i) : null,
                child: const Text('Đổi vị trí'),
              ),
              IconButton(
                tooltip: 'Đưa điểm lên',
                onPressed: enabled && i > 0 ? () => _edit(i, -1) : null,
                icon: const Icon(Icons.arrow_upward),
              ),
              IconButton(
                tooltip: 'Đưa điểm xuống',
                onPressed: enabled && i < points.length - 1
                    ? () => _edit(i, 1)
                    : null,
                icon: const Icon(Icons.arrow_downward),
              ),
              IconButton(
                tooltip: 'Xóa điểm ${i + 1}',
                onPressed: enabled ? () => _edit(i, 0) : null,
                icon: const Icon(Icons.delete_outline),
              ),
            ],
          ),
          if (pattern != 'itinerary')
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('Điểm dừng phục vụ'),
              value: stop != null,
              onChanged: enabled
                  ? (v) => _setStop(
                      i,
                      v == true
                          ? {
                              'label': '',
                              'dwellSeconds': null,
                              'activities': ['pickup', 'dropoff'],
                            }
                          : null,
                    )
                  : null,
            ),
          if (stop != null) ...[
            TextFormField(
              key: ValueKey('${stop['id']}-name'),
              initialValue: stop['label'],
              enabled: enabled,
              maxLength: 120,
              decoration: const InputDecoration(labelText: 'Tên điểm dừng'),
              onChanged: (v) => _setStop(i, {...stop, 'label': v}),
            ),
            TextFormField(
              key: ValueKey('${stop['id']}-description'),
              initialValue: stop['description'],
              enabled: enabled,
              maxLength: 1000,
              maxLines: 2,
              decoration: const InputDecoration(
                labelText: 'Hướng dẫn tìm điểm đón',
              ),
              onChanged: (v) => _setStop(i, {...stop, 'description': v}),
            ),
            TextFormField(
              key: ValueKey('${stop['id']}-dwell'),
              initialValue: stop['dwellSeconds']?.toString(),
              enabled: enabled,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                labelText: 'Thời gian dừng (giây)',
                hintText: 'Chưa khai báo',
              ),
              validator: (v) =>
                  v != null &&
                      v.isNotEmpty &&
                      (int.tryParse(v) == null ||
                          int.parse(v) < 0 ||
                          int.parse(v) > 600)
                  ? 'Nhập số nguyên từ 0 đến 600.'
                  : null,
              onChanged: (v) =>
                  _setStop(i, {...stop, 'dwellSeconds': int.tryParse(v)}),
            ),
            DropdownButtonFormField<String>(
              initialValue:
                  (stop['activities'] as List? ?? ['pickup', 'dropoff']).join(
                    ',',
                  ),
              decoration: const InputDecoration(
                labelText: 'Hoạt động tại điểm',
              ),
              items: const [
                DropdownMenuItem(
                  value: 'pickup,dropoff',
                  child: Text('Đón và trả khách'),
                ),
                DropdownMenuItem(value: 'pickup', child: Text('Đón khách')),
                DropdownMenuItem(value: 'dropoff', child: Text('Trả khách')),
                DropdownMenuItem(value: 'rest', child: Text('Dừng nghỉ')),
              ],
              onChanged: enabled
                  ? (v) => _setStop(i, {...stop, 'activities': v!.split(',')})
                  : null,
            ),
            for (final url in stop['imageUrls'] as List? ?? [])
              Row(
                children: [
                  Expanded(
                    child: Image.network(
                      url,
                      height: 90,
                      fit: BoxFit.cover,
                      errorBuilder: (_, _, _) =>
                          const Text('Chưa tải được ảnh điểm đón'),
                    ),
                  ),
                  IconButton(
                    tooltip: 'Bỏ ảnh',
                    onPressed: enabled
                        ? () => _setStop(i, {
                            ...stop,
                            'imageUrls': (stop['imageUrls'] as List)
                                .where((v) => v != url)
                                .toList(),
                          })
                        : null,
                    icon: const Icon(Icons.close),
                  ),
                ],
              ),
            OutlinedButton.icon(
              onPressed:
                  enabled && (stop['imageUrls'] as List? ?? []).length < 5
                  ? () => _image(i)
                  : null,
              icon: const Icon(Icons.add_photo_alternate_outlined),
              label: const Text('Thêm ảnh điểm đón'),
            ),
          ],
        ],
      ),
    );
  }
}

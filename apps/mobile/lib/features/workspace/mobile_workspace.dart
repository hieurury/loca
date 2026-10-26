import '../../core/widgets/service_icon.dart';

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';

import '../../core/constants/app_env.dart';
import '../../core/services/mobile_api_service.dart';
import '../../core/theme/app_layout.dart';
import '../../core/theme/app_radius.dart';
import '../../core/theme/app_shadows.dart';
import '../map/presentation/widgets/goong_map_view.dart';
import '../map/presentation/widgets/map_search_bar.dart';
import 'workspace_api.dart';
import 'login_sheet.dart';
import 'connection_sheet.dart';
import 'nearby_cards.dart';
import 'service_detail_panel.dart';

class MobileWorkspace extends StatefulWidget {
  final bool isDark;
  final VoidCallback onToggleTheme;
  final WidgetBuilder? mapBuilder;
  const MobileWorkspace({
    super.key,
    required this.isDark,
    required this.onToggleTheme,
    this.mapBuilder,
  });
  @override
  State<MobileWorkspace> createState() => _MobileWorkspaceState();
}

class _MobileWorkspaceState extends State<MobileWorkspace>
    with WidgetsBindingObserver {
  final _api = WorkspaceApi();
  final _map = GlobalKey<GoongMapViewState>();
  final _search = TextEditingController();
  LatLng _position = const LatLng(10.030595, 105.768795);
  List<NearbyService> _services = [];
  Json _snapshot = {};
  NearbyService? _selected;
  String? _liveAddress;
  final Map<String, String> _addressCache = {};
  Set<String> _categories = {};
  double _radius = 3;
  bool _nearbyExpanded = true;
  bool _nearbyLoading = true;
  bool _requests = false,
      _busy = false,
      _polling = false,
      _foreground = true,
      _sharing = false,
      _gps = false;
  String? _error;
  Json? _focused;
  bool _restored = false;
  bool _moving = false;
  double _bearing = 0;
  final Set<String> _serviceSharing = {};
  DateTime _lastServicePublish = DateTime.fromMillisecondsSinceEpoch(0);
  DirectionsRoute? _route;
  bool _loadingRoute = false;
  Timer? _poll;
  StreamSubscription<Position>? _gpsStream;
  DateTime _lastPublished = DateTime.fromMillisecondsSinceEpoch(0),
      _lastNearby = DateTime.fromMillisecondsSinceEpoch(0);
  int _routeVersion = 0;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _load();
    _poll = Timer.periodic(const Duration(seconds: 5), (_) {
      if (_foreground) {
        _load();
        _publishPosition();
        _publishServicePosition();
      }
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _poll?.cancel();
    _gpsStream?.cancel();
    _api.dispose();
    _search.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _foreground = state == AppLifecycleState.resumed;
    if (_foreground) _load();
  }

  Future<void> _load({bool forceNearby = false}) async {
    if (_polling) return;
    _polling = true;
    String? loadError;
    try {
      if (forceNearby ||
          DateTime.now().difference(_lastNearby).inSeconds >= 15) {
        try {
          final items = await MobileApiService.getNearbyServices(
            lat: _position.latitude,
            lng: _position.longitude,
            radius: _radius,
          );
          if (!mounted) return;
          _services = items;
          if (_selected != null) {
            final updated = items
                .where((s) => s.id == _selected!.id)
                .firstOrNull;
            if (updated != null) {
              final moved =
                  updated.latitude != _selected!.latitude ||
                  updated.longitude != _selected!.longitude;
              _selected = updated;
              if (moved && updated.isMobile) {
                _liveAddress = null;
                unawaited(_resolveAddress(updated));
              }
            }
          }
          _lastNearby = DateTime.now();
        } catch (e) {
          if (mounted) setState(() => loadError = _message(e));
        }
      }
      if (_api.authenticated) {
        final next = await _api.snapshot(_radius);
        if (!mounted) return;
        _snapshot = next;
        if (!_restored) {
          _restored = true;
          final ongoing = rows(next['requests']).where(liveRequest).firstOrNull;
          if (ongoing != null) {
            _requests = true;
            if (ongoing['customerId'] == _api.user?['id'] &&
                ongoing['serviceId'] != null) {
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
      if (mounted) setState(() => _error = loadError);
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = _message(e);
          if (!_api.authenticated) {
            _snapshot = {};
            _sharing = false;
            _requests = false;
            _restored = false;
          }
        });
      }
    } finally {
      _polling = false;
      if (mounted) setState(() => _nearbyLoading = false);
    }
  }

  String _message(Object e) => e.toString().replaceFirst('Exception: ', '');
  void _notice(String text) {
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
    }
  }

  Future<bool> _login() async {
    if (_api.authenticated) return true;
    final ok = await Navigator.of(context)
        .push<bool>(MaterialPageRoute(builder: (_) => AuthScreen(api: _api)));
    if (ok == true && mounted) {
      _restored = false;
      setState(() => _requests = false);
      await _load();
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
      await _api.command(command);
      await _load();
      if (mounted) setState(() {});
    } catch (e) {
      if (mounted) {
        setState(() => _error = _message(e));
        _notice(_error!);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _locate({bool share = false}) async {
    try {
      if (!await Geolocator.isLocationServiceEnabled()) {
        throw Exception('Hãy bật vị trí trên điện thoại.');
      }
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        throw Exception(
          'Chưa có quyền vị trí. Bạn có thể cấp quyền trong Cài đặt ứng dụng.',
        );
      }
      final p = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 20),
        ),
      );
      if (!mounted) return;
      setState(() {
        _position = LatLng(p.latitude, p.longitude);
        _gps = true;
        if (share) _sharing = true;
      });
      _map.currentState?.animateTo(_position, 16);
      await _load(forceNearby: true);
      _gpsStream ??=
          Geolocator.getPositionStream(
            locationSettings: const LocationSettings(
              accuracy: LocationAccuracy.high,
              distanceFilter: 10,
            ),
          ).listen(
            (p) {
              if (!mounted || !_foreground) return;
              setState(() {
                _position = LatLng(p.latitude, p.longitude);
                _moving = p.speed.isFinite && p.speed > 1;
                _bearing = p.heading.isFinite ? p.heading : 0;
              });
              _publishPosition();
            },
            onError: (_) {
              if (mounted) setState(() => _sharing = false);
            },
          );
      if (share) await _publishPosition();
    } catch (e) {
      _notice(_message(e));
    }
  }

  Future<void> _publishPosition() async {
    if (!_sharing ||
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
      _notice(_message(e));
    }
  }

  Future<void> _publishServicePosition() async {
    if (!_gps ||
        !_foreground ||
        !_api.authenticated ||
        _serviceSharing.isEmpty ||
        DateTime.now().difference(_lastServicePublish).inSeconds < 10) {
      return;
    }
    _lastServicePublish = DateTime.now();
    for (final id in _serviceSharing.toList()) {
      try {
        await _api.call(
          '/services/$id/presence',
          method: 'PATCH',
          body: {
            'locationSharingEnabled': true,
            'latitude': _position.latitude,
            'longitude': _position.longitude,
          },
        );
      } catch (e) {
        _notice(_message(e));
      }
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
    if (request['customerId'] != _api.user?['id'] && !_gps) {
      await _locate();
      if (!_gps) return;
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
    );
  }

  Future<void> _drawRoute(LatLng origin, LatLng destination) async {
    final version = ++_routeVersion;
    setState(() => _loadingRoute = true);
    final route = await MobileApiService.getDirections(
      origin: origin,
      destination: destination,
    );
    if (!mounted || version != _routeVersion) return;
    setState(() => _loadingRoute = false);
    if (route == null) {
      _notice('Chưa tải được tuyến đường. Thử lại sau.');
      return;
    }
    setState(() => _route = route);
    _map.currentState?.fitRoute(route.points);
  }

  Future<void> _selectService(NearbyService service) async {
    _routeVersion++;
    setState(() {
      _selected = service;
      _requests = false;
      _route = null;
      _liveAddress = null;
    });
    await _resolveAddress(service);
  }

  Future<void> _resolveAddress(NearbyService service) async {
    if (!service.isMobile) return;
    final key =
        '${service.latitude.toStringAsFixed(4)},${service.longitude.toStringAsFixed(4)}';
    if (_addressCache.containsKey(key)) {
      setState(() => _liveAddress = _addressCache[key]);
      return;
    }
    try {
      final data = await _api.call(
        '/geocode/reverse?lat=${service.latitude}&lng=${service.longitude}',
      );
      final results = data is Map ? data['results'] as List? : null;
      final address = results?.firstOrNull?['formatted_address']?.toString();
      if (address != null) _addressCache[key] = address;
      if (mounted && _selected?.id == service.id) {
        setState(() => _liveAddress = address);
      }
    } catch (_) {
      /* Never substitute the registered address for a moving service. */
    }
  }

  Future<void> _create({NearbyService? service, Json? edit}) async {
    if (!await _login() || !mounted) return;
    if (!_gps) {
      await _locate();
      if (!_gps || !mounted) return;
    }
    final types = rows(_snapshot['serviceTypes']);
    if (types.isEmpty) {
      _notice('Chưa có dịch vụ được cấp tính năng yêu cầu.');
      return;
    }
    final capability = rows(_snapshot['services'])
        .where((s) => s['id'] == service?.id)
        .firstOrNull;
    final requirement = TextEditingController(text: edit?['requirement'] ?? '');
    String typeId =
        edit?['serviceTypeId'] ??
        capability?['serviceTypeId'] ??
        types.first['id'];
    String category =
        types.where((t) => t['id'] == typeId).firstOrNull?['categoryId'] ??
        types.first['categoryId'];
    int minutes = edit == null
        ? 5
        : (((edit['expiresAt'] as num) - (edit['createdAt'] as num)) / 60000)
              .round();
    String? formError;
    bool sending = false;
    if (service != null) {
      await _drawRoute(LatLng(service.latitude, service.longitude), _position);
    }
    if (!mounted) return;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (sheetContext) => StatefulBuilder(
        builder: (context, update) => Padding(
          padding: EdgeInsets.fromLTRB(
            AppLayout.xl,
            0,
            AppLayout.xl,
            MediaQuery.viewInsetsOf(context).bottom + AppLayout.xl,
          ),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                SizedBox(
                  height: AppLayout.serviceAvatar,
                  child: Align(
                    alignment: Alignment.centerLeft,
                    child: ServiceIcon(
                      kind: ServiceIconKind.fromCategory(
                        null,
                        types
                                .where((t) => t['id'] == typeId)
                                .firstOrNull?['categoryName']
                                ?.toString() ??
                            '',
                      ),
                      width: AppLayout.serviceAvatar,
                      height: AppLayout.serviceAvatar,
                    ),
                  ),
                ),
                const SizedBox(height: AppLayout.md),
                Text(
                  edit != null
                      ? 'Chỉnh sửa yêu cầu'
                      : service != null
                      ? 'Đặt ${service.name}'
                      : 'Bạn cần dịch vụ gì?',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const SizedBox(height: AppLayout.lg),
                if (service == null && edit == null) ...[
                  DropdownButtonFormField<String>(
                    initialValue: category,
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'Danh mục'),
                    items:
                        {
                              for (final t in types)
                                t['categoryId']: t['categoryName'],
                            }.entries
                            .map(
                              (e) => DropdownMenuItem(
                                value: e.key.toString(),
                                child: Text(e.value.toString()),
                              ),
                            )
                            .toList(),
                    onChanged: (v) => update(() {
                      category = v!;
                      typeId = types.firstWhere(
                        (t) => t['categoryId'] == v,
                      )['id'];
                    }),
                  ),
                  const SizedBox(height: AppLayout.lg),
                  DropdownButtonFormField<String>(
                    key: ValueKey(category),
                    initialValue: typeId,
                    isExpanded: true,
                    decoration: const InputDecoration(
                      labelText: 'Loại dịch vụ',
                    ),
                    items: types
                        .where((t) => t['categoryId'] == category)
                        .map(
                          (t) => DropdownMenuItem(
                            value: t['id'].toString(),
                            child: Text(t['name']),
                          ),
                        )
                        .toList(),
                    onChanged: (v) => update(() => typeId = v!),
                  ),
                  const SizedBox(height: AppLayout.lg),
                ],
                TextField(
                  controller: requirement,
                  maxLength: 1000,
                  maxLines: 3,
                  decoration: InputDecoration(
                    labelText: service == null
                        ? 'Nội dung yêu cầu'
                        : 'Ghi chú cho tài xế (không bắt buộc)',
                  ),
                ),
                if (service == null)
                  Wrap(
                    spacing: AppLayout.sm,
                    children: [
                      for (final m in [5, 10, 15])
                        ChoiceChip(
                          label: Text('$m phút'),
                          selected: minutes == m,
                          onSelected: (_) => update(() => minutes = m),
                        ),
                    ],
                  ),
                const SizedBox(height: AppLayout.md),
                const Text('Điểm đón: vị trí GPS hiện tại của bạn'),
                if (_route != null)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: AppLayout.md),
                    child: Text(
                      '${_route!.durationText} · ${_route!.distanceText}',
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                  ),
                if (formError != null)
                  Text(
                    formError!,
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                    ),
                  ),
                const SizedBox(height: AppLayout.xl),
                FilledButton(
                  onPressed: sending
                      ? null
                      : () async {
                          if (service == null &&
                              requirement.text.trim().isEmpty) {
                            update(() => formError = 'Nhập nội dung bạn cần.');
                            return;
                          }
                          update(() => sending = true);
                          try {
                            final result = await _api.command({
                              'type': edit == null ? 'create' : 'edit',
                              if (edit != null) 'requestId': edit['id'],
                              if (service != null) 'serviceId': service.id,
                              if (edit == null) 'serviceTypeId': typeId,
                              'pickup': {
                                'lat': _position.latitude,
                                'lng': _position.longitude,
                              },
                              'requirement': requirement.text.trim(),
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
                                formError = _message(e);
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
                        : 'Đặt phương tiện',
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _account() async {
    if (!await _login() || !mounted) return;
    final user = _api.user!;
    await showModalBottomSheet<void>(
      context: context,
      useSafeArea: true,
      showDragHandle: true,
      builder: (context) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(AppLayout.xl),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                user['fullName'] ?? 'Tài khoản',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const SizedBox(height: AppLayout.sm),
              Text(
                user['email'] ?? '',
                style: Theme.of(context).textTheme.bodySmall,
              ),
              const SizedBox(height: AppLayout.lg),
              const Divider(),
              for (final s in rows(
                _snapshot['services'],
              ).where((s) => s['mine'] == true))
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(LucideIcons.car),
                  title: Text(s['name'] ?? 'Dịch vụ'),
                  trailing: const Icon(LucideIcons.chevron_right),
                  onTap: () {
                    Navigator.pop(context);
                    _owner(s);
                  },
                ),
              TextButton(
                onPressed: () async {
                  Navigator.pop(context);
                  try {
                    await _api.logout();
                  } catch (_) {
                    /* Local session is cleared even if logout endpoint is unavailable. */
                  }
                  if (mounted) {
                    setState(() {
                      _snapshot = {};
                      _restored = false;
                      _requests = false;
                      _sharing = false;
                      _serviceSharing.clear();
                      _route = null;
                      _focused = null;
                    });
                  }
                },
                child: const Text('Đăng xuất'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _owner(Json service) async {
    try {
      final config = await _api.call('/connections/configuration');
      final detail = await _api.call('/services/${service['id']}');
      final current = rows(config['services'])
          .where((s) => s['id'] == service['id'])
          .firstOrNull;
      if (!mounted || current == null) return;
      bool enabled = current['enabled'] == true;
      bool active = detail['isActive'] == true;
      int capacity = (current['capacity'] ?? 1) as int;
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
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    service['name'] ?? 'Quản lý dịch vụ',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Hoạt động'),
                    value: active,
                    onChanged: saving
                        ? null
                        : (v) async {
                            update(() => saving = true);
                            try {
                              await _api.call(
                                '/services/${service['id']}/status',
                                method: 'PATCH',
                                body: {'isActive': v},
                              );
                              await _load(forceNearby: true);
                              if (context.mounted) {
                                update(() {
                                  active = v;
                                  saving = false;
                                });
                              }
                            } catch (e) {
                              if (context.mounted) {
                                update(() {
                                  error = _message(e);
                                  saving = false;
                                });
                              }
                            }
                          },
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Chia sẻ GPS từ điện thoại này'),
                    value: _serviceSharing.contains(service['id']),
                    onChanged: saving
                        ? null
                        : (value) async {
                            update(() => saving = true);
                            if (value) {
                              await _locate();
                              if (_gps) {
                                _serviceSharing.add(service['id']);
                                await _publishServicePosition();
                              }
                            } else {
                              try {
                                await _api.call(
                                  '/services/${service['id']}/presence',
                                  method: 'PATCH',
                                  body: {'locationSharingEnabled': false},
                                );
                                _serviceSharing.remove(service['id']);
                              } catch (e) {
                                error = _message(e);
                              }
                            }
                            if (context.mounted) update(() => saving = false);
                          },
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Nhận đặt phương tiện'),
                    value: enabled,
                    onChanged: saving ? null : (v) => update(() => enabled = v),
                  ),
                  if ((current['capacityCeiling'] ?? 0) > 1)
                    DropdownButtonFormField<int>(
                      initialValue: capacity,
                      decoration: const InputDecoration(
                        labelText: 'Số yêu cầu có thể tiếp nhận',
                      ),
                      items: [
                        for (int i = 1; i <= current['capacityCeiling']; i++)
                          DropdownMenuItem(value: i, child: Text('$i')),
                      ],
                      onChanged: saving
                          ? null
                          : (v) => update(() => capacity = v!),
                    ),
                  if (error != null)
                    Text(
                      error!,
                      style: TextStyle(
                        color: Theme.of(context).colorScheme.error,
                      ),
                    ),
                  FilledButton(
                    onPressed: saving
                        ? null
                        : () async {
                            update(() => saving = true);
                            try {
                              await _api.call(
                                '/connections/services/${service['id']}/configuration',
                                method: 'POST',
                                body: {
                                  'capacity': capacity,
                                  'enabled': enabled,
                                },
                              );
                              if (context.mounted) Navigator.pop(context);
                              await _load();
                            } catch (e) {
                              if (context.mounted) {
                                update(() {
                                  error = _message(e);
                                  saving = false;
                                });
                              }
                            }
                          },
                    child: Text(saving ? 'Đang lưu…' : 'Lưu cấu hình'),
                  ),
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
                                update(() => error = _message(e));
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
      _notice(_message(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final ownIds = rows(_snapshot['services'])
        .where((s) => s['mine'] == true)
        .map((s) => s['id'])
        .toSet();
    final filtered = _services
        .where(
          (s) =>
              !(_gps &&
                  ownIds.contains(s.id) &&
                  const Distance().as(
                        LengthUnit.Meter,
                        _position,
                        LatLng(s.latitude, s.longitude),
                      ) <
                      15),
        )
        .where(
          (s) =>
              (_categories.isEmpty || _categories.contains(s.categorySlug)) &&
              ('${s.name} ${s.address}'.toLowerCase().contains(
                _search.text.toLowerCase(),
              )),
        )
        .toList();
    final count = rows(_snapshot['requests']).where(liveRequest).length;
    final capability = rows(_snapshot['services'])
        .where((s) => s['id'] == _selected?.id)
        .firstOrNull;
    final types = rows(_snapshot['serviceTypes']);
    final requests = rows(_snapshot['requests'])
        .where((r) => r['status'] == 'PENDING_OFFERS')
        .map(
          (r) => <String, dynamic>{
            ...r,
            'mapLabel':
                '${types.where((t) => t['id'] == r['serviceTypeId']).firstOrNull?['name'] ?? 'Yêu cầu dịch vụ'}\n${r['requirement'] ?? ''}',
          },
        )
        .toList();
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
    return Scaffold(
      resizeToAvoidBottomInset: false,
      body: Stack(
        children: [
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
                services: filtered,
                selectedService: _selected,
                showRadar: false,
                radiusKm: _radius,
                isNavigating: false,
                showUser: _gps,
                userMoving: _moving,
                userBearing: _bearing,
                onUserTap: _account,
                vehiclePosition: _position,
                vehicleBearing: 0,
                routePoints: _route?.points ?? [],
                requests: requests,
                onRequestTap: (r) {
                  setState(() => _requests = true);
                  final original = rows(_snapshot['requests'])
                      .where((item) => item['id'] == r['id'])
                      .firstOrNull;
                  if (original != null) _focus(original);
                },
                onServiceTap: _selectService,
                onMapTap: () => setState(() => _selected = null),
                onGesture: () {},
              ),
          if (_loadingRoute)
            const Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: LinearProgressIndicator(
                semanticsLabel: 'Đang tìm tuyến đường',
              ),
            ),
          SafeArea(
            child: LayoutBuilder(
              builder: (context, constraints) => Stack(
                children: [
                  Positioned(
                    top: AppLayout.md,
                    left: AppLayout.md,
                    right: AppLayout.md,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Align(
                          alignment: Alignment.centerLeft,
                          child: Material(
                            color: theme.colorScheme.surface,
                            borderRadius: AppRadius.md,
                            child: Padding(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 12,
                                vertical: 6,
                              ),
                              child: Text(
                                'LOCA · Khám phá',
                                style: theme.textTheme.labelLarge?.copyWith(
                                  color: theme.colorScheme.onSurface,
                                ),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(height: AppLayout.sm),
                        Row(
                          children: [
                            Expanded(
                              child: MapSearchBar(
                                controller: _search,
                                onChanged: (_) => setState(() {}),
                                selectedCategories: _categories,
                                onCategoriesChanged: (v) =>
                                    setState(() => _categories = v),
                              ),
                            ),
                            const SizedBox(width: AppLayout.sm),
                            Material(
                              color: theme.colorScheme.surface,
                              borderRadius: AppRadius.md,
                              elevation: 2,
                              child: IconButton(
                                tooltip: 'Tài khoản',
                                onPressed: _account,
                                icon: const Icon(LucideIcons.user_round),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  Positioned(
                    right: AppLayout.md,
                    top: constraints.maxHeight * AppLayout.controlsTopFraction,
                    child: Material(
                      color: theme.colorScheme.surface,
                      borderRadius: AppRadius.lg,
                      elevation: 2,
                      child: Column(
                        children: [
                          IconButton(
                            tooltip: 'Vị trí của tôi',
                            onPressed: () => _locate(),
                            icon: const Icon(LucideIcons.locate_fixed),
                          ),
                          IconButton(
                            tooltip: 'Đổi giao diện',
                            onPressed: widget.onToggleTheme,
                            icon: Icon(
                              widget.isDark
                                  ? LucideIcons.sun
                                  : LucideIcons.moon,
                            ),
                          ),
                          PopupMenuButton<double>(
                            tooltip: 'Phạm vi tìm kiếm',
                            icon: const Icon(LucideIcons.radar),
                            initialValue: _radius,
                            itemBuilder: (_) => [
                              for (final km in [1.0, 3.0, 5.0, 10.0])
                                PopupMenuItem(
                                  value: km,
                                  child: Text('${km.toInt()} km'),
                                ),
                            ],
                            onSelected: (v) {
                              setState(() => _radius = v);
                              _load(forceNearby: true);
                            },
                          ),
                        ],
                      ),
                    ),
                  ),
                  Positioned(
                    bottom: 0,
                    left: 0,
                    right: 0,
                    child: ConstrainedBox(
                      constraints: BoxConstraints(
                        maxHeight:
                            constraints.maxHeight * AppLayout.sheetMaxFraction,
                      ),
                      child: Container(
                        decoration: BoxDecoration(
                          color: theme.colorScheme.surface,
                          borderRadius: const BorderRadius.vertical(
                            top: Radius.circular(AppLayout.sheetRadius),
                          ),
                          boxShadow: AppShadows.lg,
                        ),
                        child: Material(
                          color: theme.colorScheme.surface,
                          borderRadius: const BorderRadius.vertical(
                            top: Radius.circular(AppLayout.sheetRadius),
                          ),
                          clipBehavior: Clip.antiAlias,
                          child: SingleChildScrollView(
                            padding: const EdgeInsets.all(AppLayout.lg),
                            child: _requests
                                ? ConnectionSheet(
                                    snapshot: _snapshot,
                                    actor: _api.user?['id'] ?? '',
                                    busy: _busy,
                                    routeSummary: _route == null
                                        ? null
                                        : '${_route!.durationText} · ${_route!.distanceText}',
                                    error: _error,
                                    act: _act,
                                    onCreate: () => _create(),
                                    onClose: () =>
                                        setState(() => _requests = false),
                                    onFocus: _focus,
                                    onEdit: (r) => _create(edit: r),
                                    sharing: _sharing,
                                    onShare: _share,
                                  )
                                : _selected != null
                                ? ServiceDetailPanel(
                                    service: _selected!,
                                    address: _selected!.isMobile
                                        ? (_liveAddress ??
                                              'Vị trí hiện tại trên bản đồ')
                                        : _selected!.address,
                                    route: _route,
                                    loadingRoute: _loadingRoute,
                                    owner: capability?['mine'] == true,
                                    bookingEnabled:
                                        capability?['bookingEnabled'] == true,
                                    available: capability?['available'] == true,
                                    onClose: () =>
                                        setState(() => _selected = null),
                                    onBook: () => _create(service: _selected),
                                    onManage: () => _owner(capability!),
                                    onRoute: () async {
                                      if (!_gps) await _locate();
                                      if (_gps && _selected != null) {
                                        await _drawRoute(
                                          _position,
                                          LatLng(
                                            _selected!.latitude,
                                            _selected!.longitude,
                                          ),
                                        );
                                      }
                                    },
                                  )
                                : Column(
                                    mainAxisSize: MainAxisSize.min,
                                    crossAxisAlignment:
                                        CrossAxisAlignment.stretch,
                                    children: [
                                      if (_error != null)
                                        Row(
                                          children: [
                                            Expanded(
                                              child: Text(
                                                _error!,
                                                maxLines: 2,
                                                overflow: TextOverflow.ellipsis,
                                              ),
                                            ),
                                            IconButton(
                                              tooltip: 'Thử lại',
                                              onPressed: () =>
                                                  _load(forceNearby: true),
                                              icon: const Icon(
                                                LucideIcons.refresh_cw,
                                              ),
                                            ),
                                          ],
                                        ),
                                      Row(
                                        children: [
                                          Expanded(
                                            child: Column(
                                              crossAxisAlignment:
                                                  CrossAxisAlignment.start,
                                              children: [
                                                Text(
                                                  'Dịch vụ gần bạn',
                                                  style: theme
                                                      .textTheme
                                                      .titleMedium,
                                                ),
                                                const SizedBox(
                                                  height: AppLayout.xs,
                                                ),
                                                Text(
                                                  _nearbyLoading
                                                      ? 'Đang tìm dịch vụ…'
                                                      : '${filtered.length} dịch vụ · Bán kính ${_radius.toInt()} km',
                                                  style:
                                                      theme.textTheme.bodySmall,
                                                ),
                                              ],
                                            ),
                                          ),
                                          IconButton(
                                            tooltip: _nearbyExpanded
                                                ? 'Thu gọn danh sách'
                                                : 'Mở danh sách',
                                            onPressed: () => setState(
                                              () => _nearbyExpanded =
                                                  !_nearbyExpanded,
                                            ),
                                            icon: Icon(
                                              _nearbyExpanded
                                                  ? LucideIcons.chevron_down
                                                  : LucideIcons.chevron_up,
                                            ),
                                          ),
                                          if (!_gps)
                                            IconButton(
                                              tooltip: 'Dùng vị trí hiện tại',
                                              onPressed: () => _locate(),
                                              style: IconButton.styleFrom(
                                                backgroundColor: theme
                                                    .colorScheme
                                                    .primaryContainer,
                                                foregroundColor:
                                                    theme.colorScheme.primary,
                                              ),
                                              icon: const Icon(
                                                LucideIcons.locate_fixed,
                                              ),
                                            ),
                                        ],
                                      ),
                                      if (_nearbyLoading)
                                        const Padding(
                                          padding: EdgeInsets.symmetric(
                                            vertical: AppLayout.lg,
                                          ),
                                          child: LinearProgressIndicator(
                                            semanticsLabel: 'Đang tải dịch vụ',
                                          ),
                                        ),
                                      if (_nearbyExpanded &&
                                          !_nearbyLoading &&
                                          (_error == null ||
                                              filtered.isNotEmpty))
                                        Padding(
                                          padding: const EdgeInsets.symmetric(
                                            vertical: AppLayout.md,
                                          ),
                                          child: NearbyCards(
                                            services: filtered,
                                            onSelect: (s) {
                                              _selectService(s);
                                              _map.currentState?.animateTo(
                                                LatLng(s.latitude, s.longitude),
                                                16,
                                              );
                                            },
                                          ),
                                        ),
                                      const SizedBox(height: AppLayout.sm),
                                      FilledButton.icon(
                                        onPressed: () async {
                                          if (await _login() && mounted) {
                                            setState(() => _requests = true);
                                          }
                                        },
                                        icon: const Icon(
                                          LucideIcons.plus,
                                          size: AppLayout.icon,
                                        ),
                                        label: Text(
                                          count > 0
                                              ? 'Yêu cầu dịch vụ · $count'
                                              : 'Yêu cầu dịch vụ',
                                        ),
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
          ),
        ],
      ),
    );
  }
}

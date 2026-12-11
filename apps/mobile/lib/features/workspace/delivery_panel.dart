import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:latlong2/latlong.dart';

import '../../core/services/mobile_api_service.dart';
import '../../core/services/mobile_error.dart';
import 'workspace_api.dart';
import 'booking_push_client.dart';
import 'connection_feedback.dart';
import 'request_card.dart';
import 'detail_sections.dart';
import 'connection_sheet.dart' show rows;

bool _deliveryInProgress(dynamic status) =>
    const ['ACCEPTED', 'PICKED_UP'].contains(status);

String deliveryStatus(dynamic s, [dynamic details]) =>
    details is Map &&
        details['workflow'] == 'CONNECTION_ONLY' &&
        s == 'ACCEPTED'
    ? 'Đã kết nối'
    : details is Map &&
          details['workflow'] == 'CONNECTION_ONLY' &&
          s == 'COMPLETED'
    ? 'Kết nối đã kết thúc'
    : const {
            'PENDING': 'Chờ phản hồi',
            'ACCEPTED': 'Đang đến lấy hàng',
            'PICKED_UP': 'Đã lấy hàng',
            'DELIVERED': 'Đã giao · chờ xác nhận',
            'COMPLETED': 'Đã hoàn tất',
            'CANCELLED': 'Đã hủy',
            'REJECTED': 'Đã từ chối',
            'NEEDS_RESOLUTION': 'Cần trao đổi xử lý',
            'RESOLVED': 'Đã xử lý',
          }[s] ??
          '$s';
Json pointJson(LatLng p) => {'lat': p.latitude, 'lng': p.longitude};
LatLng? deliveryPoint(dynamic p) =>
    p is Map && p['lat'] is num && p['lng'] is num
    ? LatLng((p['lat'] as num).toDouble(), (p['lng'] as num).toDouble())
    : null;
const mapPointAddress = 'Điểm đã ghim trên bản đồ';

String deliveryAddress(Object? address, LatLng? point) {
  final text = address?.toString().trim() ?? '';
  final isCoordinate = RegExp(r'^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$')
      .hasMatch(text);
  if (text.isNotEmpty && !isCoordinate) return text;
  return point == null ? '' : mapPointAddress;
}

num? deliveryPrice(num meters, Json? price) {
  if (price == null) return null;
  final b = price['deliveryBasePrice'],
      k = price['deliveryBaseDistanceKm'],
      e = price['deliveryExtraPricePerKm'];
  if (b is num &&
      k is num &&
      e is num &&
      b.isFinite &&
      k.isFinite &&
      e.isFinite &&
      b >= 0 &&
      k > 0 &&
      e >= 0) {
    return (b + math.max(0, meters / 1000 - k) * e).round();
  }
  final from = price['priceFrom'], unit = price['priceUnit'];
  if (from is! num || !from.isFinite || from < 0) return null;
  final factor = unit == 'km'
      ? meters / 1000
      : ['chuyến', 'trip', 'lượt'].contains(unit)
      ? 1
      : null;
  return factor == null ? null : (from * factor / 1000).ceil() * 1000;
}

String deliveryMoney(num? price) => price == null
    ? 'Chưa có giá tham khảo'
    : '${price.round().toString().replaceAllMapped(RegExp(r'(\d)(?=(\d{3})+(?!\d))'), (m) => '${m[1]}.')}đ';

class DeliveryPanel extends StatefulWidget {
  final Future<DirectionsRoute?> Function(LatLng, LatLng)? directions;
  final Future<LatLng?> Function()? locate;
  final Future<Json?> Function()? handoffLocation;
  final ValueChanged<String>? onSession;
  final WorkspaceApi api;
  final String? serviceId, serviceName, sessionId;
  final String? linkedPreorderId, initialSummary, initialPickupAddress;
  final LatLng? initialPickup, initialDropoff, currentLocation;
  final Future<LatLng?> Function(String field) pickPoint;
  final ValueChanged<List<DirectionsRoute>> onRoutes;
  final void Function(LatLng? pickup, LatLng? dropoff) onPoints;
  final VoidCallback onClose, onChanged;
  final VoidCallback? onEnded;
  final bool openChat;
  final ValueChanged<String>? onChatViewed;
  const DeliveryPanel({
    super.key,
    required this.api,
    this.directions,
    this.onSession,
    this.onEnded,
    this.locate,
    this.handoffLocation,
    this.serviceId,
    this.serviceName,
    this.sessionId,
    this.linkedPreorderId,
    this.initialSummary,
    this.initialPickupAddress,
    this.initialPickup,
    this.initialDropoff,
    this.currentLocation,
    required this.pickPoint,
    required this.onRoutes,
    required this.onPoints,
    required this.onClose,
    required this.onChanged,
    this.openChat = false,
    this.onChatViewed,
  });
  @override
  State<DeliveryPanel> createState() => DeliveryPanelState();
}

class DeliveryPanelState extends State<DeliveryPanel>
    with WidgetsBindingObserver {
  final _pickup = TextEditingController(),
      _dropoff = TextEditingController(),
      _goods = TextEditingController(),
      _notes = TextEditingController(),
      _offer = TextEditingController(),
      _message = TextEditingController();
  LatLng? _a, _b;
  Json? _session, _service;
  List<Json> _own = [], _events = [];
  bool _chatTab = false,
      _chatVerified = false,
      _foreground = true;
  int _incoming = 0, _seenIncoming = 0;
  bool get connectionOnly =>
      (_session?['details'] as Map?)?['workflow'] == 'CONNECTION_ONLY';
  String? _offerId, _error, _syncError, _key, _signature;
  int _step = 0, _version = 0;
  bool _busy = false, _routing = false, _loading = false;
  DirectionsRoute? _cargo, _approach;
  Timer? _timer;
  int _ticks = 0;
  int _publicMinutes = 5, _directSeconds = 60;
  List<int> _publicOptions = [5, 10, 15];
  bool get customer => _session?['customerId'] == widget.api.user?['id'];
  bool get provider => _session?['providerId'] == widget.api.user?['id'];
  LatLng? _lastCourierOrigin;
  LatLng? _privateCourierPos;
  bool _hasActiveOwnDelivery = false;
  int get seconds {
    final s = _session;
    if (s == null || s['status'] != 'PENDING') return 0;
    final end =
        DateTime.tryParse(s['expiresAt'] ?? '') ??
        DateTime.parse(s['createdAt']).add(const Duration(seconds: 60));
    return math.max(
      0,
      (end.difference(DateTime.now()).inMilliseconds / 1000).ceil(),
    );
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _a = widget.initialPickup;
    _b = widget.initialDropoff;
    if (widget.initialSummary != null && widget.initialSummary!.isNotEmpty) {
      _goods.text = widget.initialSummary!;
    }
    if (widget.initialPickupAddress != null &&
        widget.initialPickupAddress!.isNotEmpty) {
      _pickup.text = widget.initialPickupAddress!;
    }
    _chatTab = widget.openChat;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      _load();
      if (_a != null) _setPoint('pickup', _a!);
      if (_b != null) _setPoint('dropoff', _b!);
      if (_a != null && _b != null) _route();
    });
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      setState(() {});
      if (++_ticks % (_chatTab ? 1 : 5) == 0 && !_busy && _foreground) _load();
    });
  }

  @override
  void didUpdateWidget(covariant DeliveryPanel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (!provider ||
        !_deliveryInProgress(_session?['status']) ||
        widget.currentLocation == oldWidget.currentLocation) {
      return;
    }
    final next = widget.currentLocation, last = _lastCourierOrigin;
    if (next != null &&
        last != null &&
        const Distance().as(LengthUnit.Meter, last, next) < 15) {
      return;
    }
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _route();
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _foreground = state == AppLifecycleState.resumed;
    if (!mounted) return;
    setState(() {
      _chatVerified = false;
      _events = [];
    });
    if (_foreground) _load();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _timer?.cancel();
    _version++;
    for (final c in [_pickup, _dropoff, _goods, _notes, _offer, _message]) {
      c.dispose();
    }
    super.dispose();
  }

  void movePoint(String field, LatLng point) {
    if (_session == null) _setPoint(field, point);
  }

  String? _confirmationDeadline(Object? value, BuildContext context) {
    final deadline = DateTime.tryParse(value?.toString() ?? '')?.toLocal();
    if (deadline == null) return null;
    final local = MaterialLocalizations.of(context);
    return '${local.formatShortDate(deadline)} ${local.formatTimeOfDay(TimeOfDay.fromDateTime(deadline))}';
  }

  Future<void> _load() async {
    if (_loading) return;
    _loading = true;
    try {
      final catalog = await widget.api.call('/service-connections/services');
      final services = rows(catalog['services']);
      if (!mounted) return;
      final policy = catalog['policies']?['delivery'];
      if (policy != null) {
        _directSeconds = policy['directSeconds'] as int;
        _publicOptions = [
          policy['publicShortMinutes'] as int,
          policy['publicMediumMinutes'] as int,
          policy['publicLongMinutes'] as int,
        ];
        if (!_publicOptions.contains(_publicMinutes)) {
          _publicMinutes = _publicOptions.first;
        }
      }
      _own = services
          .where(
            (s) =>
                s['ownerId'] == widget.api.user?['id'] &&
                (s['enabledModules'] as List? ?? []).contains('delivery'),
          )
          .toList();
      _offerId ??= _own.firstOrNull?['id'];
      final id = _session?['id'] ?? widget.sessionId;
      if (id != null) {
        final detail = await widget.api.call('/service-connections/$id');
        final s = detail['session'];

        if (!mounted) return;
        if (_session != null &&
            (s['version'] as num) < (_session!['version'] as num)) {
          return;
        }
        final ended =
            _deliveryInProgress(_session?['status']) &&
            ['DELIVERED', 'COMPLETED'].contains(s['status']) &&
            connectionOnly;
        final fullyCompleted =
            _deliveryInProgress(_session?['status']) &&
            s['status'] == 'COMPLETED' &&
            connectionOnly;
        _chatVerified = _deliveryInProgress(s['status']) && _foreground;
        _events = _chatVerified ? rows(detail['events']) : [];
        _incoming = _events
            .where(
              (e) =>
                  e['type'] == 'message' &&
                  e['actorId'] != widget.api.user?['id'],
            )
            .length;
        if ((_chatTab && _chatVerified) || !_deliveryInProgress(s['status'])) {
          _seenIncoming = _incoming;
          widget.onChatViewed?.call(s['id'] as String);
        }
        if (ended) {
          _chatTab = false;
          _message.clear();
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (mounted) {
              widget.onChanged();
              if (fullyCompleted) widget.onEnded?.call();
            }
          });
        }
        final statusChanged = _session?['status'] != s['status'];
        _session = Map<String, dynamic>.from(s);
        // KT35: Shipper posts private position; Customer fetches private positions
        if (_deliveryInProgress(s['status'])) {
          if (provider && widget.currentLocation != null) {
            unawaited(
              widget.api
                  .call(
                    '/service-connections/$id/position',
                    method: 'POST',
                    body: {
                      'lat': widget.currentLocation!.latitude,
                      'lng': widget.currentLocation!.longitude,
                    },
                  )
                  .catchError((_) => null),
            );
          } else if (customer) {
            try {
              final posResp = await widget.api.call(
                '/service-connections/$id/positions',
              );
              final posList = rows(posResp['positions']);
              final firstPos = posList.firstOrNull;
              if (firstPos != null &&
                  firstPos['lat'] is num &&
                  firstPos['lng'] is num) {
                _privateCourierPos = LatLng(
                  (firstPos['lat'] as num).toDouble(),
                  (firstPos['lng'] as num).toDouble(),
                );
              }
            } catch (_) {}
          }
        } else {
          _privateCourierPos = null;
        }
        // KT40d: Check if provider already has another active delivery
        if (!customer && s['status'] == 'PENDING') {
          try {
            final mineResp = await widget.api.call('/service-connections/mine');
            _hasActiveOwnDelivery = rows(mineResp['sessions']).any(
              (item) =>
                  item['kind'] == 'COLLECTION' &&
                  item['providerId'] == widget.api.user?['id'] &&
                  _deliveryInProgress(item['status']),
            );
          } catch (_) {}
        }
        final d = _session!['details'] as Map;
        final a = deliveryPoint(d['pickup']), b = deliveryPoint(d['dropoff']);
        final changed = a != _a || b != _b;
        _a = a;
        _b = b;
        _pickup.text = deliveryAddress(d['pickupAddress'], a);
        _dropoff.text = deliveryAddress(d['dropoffAddress'], b);
        if (changed) {
          widget.onPoints(a, b);
        }
        if (changed || statusChanged) _route();
      }
      final idService = widget.serviceId ?? _session?['serviceId'] ?? _offerId;
      final next = services.where((s) => s['id'] == idService).firstOrNull;
      final changed = jsonEncode(next) != jsonEncode(_service);
      _service = next;
      _syncError = null;
      if (changed) _route();
      setState(() {});
    } on MobileHttpError catch (e) {
      if (e.status == 401) {
        if (mounted) {
          setState(() {
            _chatVerified = false;
            _events = [];
          });
        }
        return;
      }
      if (mounted) {
        setState(() {
          _syncError = mobileErrorMessage(
            e,
            fallback: 'Chưa tải được cập nhật. Đang thử lại…',
          );
          _chatVerified = false;
          _events = [];
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _syncError = 'Chưa tải được cập nhật. Đang thử lại…';
          _chatVerified = false;
          _events = [];
        });
      }
    } finally {
      _loading = false;
    }
  }

  Future<void> _setPoint(String field, LatLng p) async {
    final old = field == 'pickup' ? _a : _b;
    setState(() {
      if (field == 'pickup') {
        _a = p;
        _pickup.text = mapPointAddress;
      } else {
        _b = p;
        _dropoff.text = mapPointAddress;
      }
      _error = null;
    });
    widget.onPoints(_a, _b);
    if (old != p) _route();
    try {
      final data = await widget.api.call(
        '/geocode/reverse?lat=${p.latitude}&lng=${p.longitude}',
      );
      if (!mounted || (field == 'pickup' ? _a : _b) != p) return;
      setState(
        () => (field == 'pickup' ? _pickup : _dropoff).text = deliveryAddress(
          data?['address'],
          p,
        ),
      );
    } catch (_) {
      /* Coordinates remain usable; manual address is editable. */
    }
  }

  Future<void> _resolve(String field) async {
    final text = (field == 'pickup' ? _pickup : _dropoff).text.trim();
    try {
      final parts = text
          .split(',')
          .map((v) => double.tryParse(v.trim()))
          .toList();
      LatLng? p;
      if (parts.length == 2 &&
          parts.every((v) => v != null) &&
          parts[0]!.abs() <= 90 &&
          parts[1]!.abs() <= 180) {
        p = LatLng(parts[0]!, parts[1]!);
      } else {
        final d = await widget.api.call(
          '/geocode/forward?address=${Uri.encodeComponent(text)}',
        );
        if (d != null) {
          p = LatLng(
            (d['latitude'] as num).toDouble(),
            (d['longitude'] as num).toDouble(),
          );
        }
      }
      if (p == null) throw Exception();
      if (mounted) await _setPoint(field, p);
    } catch (_) {
      if (mounted) {
        setState(
          () => _error = 'Chưa xác định được địa chỉ. Hãy chọn trên bản đồ.',
        );
      }
    }
  }

  Future<void> _route() async {
    final v = ++_version;
    final a = _a, b = _b;
    if (a == null || b == null) {
      setState(() {
        _cargo = null;
        _approach = null;
        _routing = false;
      });
      widget.onRoutes([]);
      return;
    }
    setState(() {
      _routing = true;
      _cargo = null;
      _approach = null;
    });
    widget.onRoutes([]);
    try {
      final cargo =
          await (widget.directions?.call(a, b) ??
              MobileApiService.getDirections(origin: a, destination: b));
      if (!mounted || v != _version) return;
      if (cargo == null) {
        throw const MobileError(
          'Chưa tìm được tuyến. Kiểm tra kết nối và thử lại.',
        );
      }
      DirectionsRoute? approach, remaining;
      final lat = _service?['latitude'], lng = _service?['longitude'];
      final courier = provider && _deliveryInProgress(_session?['status'])
          ? widget.currentLocation
          : customer && _deliveryInProgress(_session?['status'])
          ? _privateCourierPos
          : lat is num && lng is num
          ? LatLng(lat.toDouble(), lng.toDouble())
          : null;
      _lastCourierOrigin = courier;
      final status = _session?['status'];
      if (courier != null && (status == null || _deliveryInProgress(status))) {
        final destination = status == 'PICKED_UP' ? b : a;
        final leg =
            await (widget.directions?.call(courier, destination) ??
                MobileApiService.getDirections(
                  origin: courier,
                  destination: destination,
                ));
        if (status == 'PICKED_UP') {
          remaining = leg;
        } else {
          approach = leg;
        }
      }
      if (!mounted || v != _version) return;
      setState(() {
        _cargo = cargo;
        _approach = approach;
      });
      widget.onRoutes(switch (status) {
        'PICKED_UP' => [?remaining],
        'DELIVERED' || 'COMPLETED' || 'CANCELLED' || 'REJECTED' => [],
        _ => [?approach, cargo],
      });
    } catch (e) {
      if (mounted && v == _version) {
        setState(
          () => _error = mobileErrorMessage(
            e,
            fallback: 'Chưa thể tiếp tục giao hàng. Vui lòng thử lại.',
          ),
        );
      }
    } finally {
      if (mounted && v == _version) setState(() => _routing = false);
    }
  }

  Future<void> _handoff(String type) async {
    if (!connectionOnly) {
      await _command(type);
      return;
    }
    if (_busy) return;
    final id = _session?['id'];
    setState(() => _busy = true);
    Json? sample;
    try {
      sample = await widget.handoffLocation?.call();
      if (mounted && sample == null) {
        setState(
          () => _error =
              'Cần GPS thật với sai số không quá 100 m để xác nhận bàn giao.',
        );
      }
    } catch (error) {
      if (mounted) setState(() => _error = locationErrorMessage(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
    if (!mounted || _session?['id'] != id || sample == null) return;
    await _command(type, {'location': sample});
  }

  Future<void> _command(String type, [Json extra = const {}]) async {
    if (_busy) return;
    final body = type == 'createCollection'
        ? {'type': type, ...extra}
        : {
            'type': type,
            'sessionId': _session!['id'],
            'expectedVersion': _session!['version'],
            ...extra,
          };
    final sig = jsonEncode(body);
    if (_signature != sig) {
      _signature = sig;
      _key = WorkspaceApi.commandKey();
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (type == 'report') {
        await widget.api.call(
          '/service-connections/reports',
          method: 'POST',
          key: _key,
          body: {
            'sessionId': _session!['id'],
            'subjectId': customer
                ? _session!['providerId']
                : _session!['customerId'],
            'statement': extra['reason'],
          },
        );
        _key = null;
        _signature = null;
        return;
      }
      final r = await widget.api.call(
        '/service-connections/commands',
        method: 'POST',
        body: body,
        key: _key,
      );
      final actor = widget.api.user?['id'];
      if (actor is String &&
          _session?['id'] is String &&
          ['accept', 'reject', 'cancel', 'selectOffer'].contains(type)) {
        unawaited(
          BookingPushClient.dismissAnswered(
            actor,
            _session!['id'].toString(),
            0,
          ),
        );
      }
      if (!mounted) return;
      setState(() => _session = Map<String, dynamic>.from(r['session'] ?? r));
      if (type == 'message') _message.clear();
      if (type == 'endConnection') {
        _events = [];
        _message.clear();
        _chatVerified = false;
        _chatTab = false;
        widget.onEnded?.call();
      }
      if (type == 'createCollection') widget.onSession?.call(_session!['id']);
      _key = null;
      _signature = null;
      widget.onChanged();
      await _load();
    } catch (e) {
      if (mounted) {
        setState(
          () => _error = mobileErrorMessage(
            e,
            fallback: 'Chưa cập nhật được đơn giao hàng. Vui lòng thử lại.',
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _reviewOffer(Json offer) async {
    final yes = await showModalBottomSheet<bool>(
      context: context,
      useSafeArea: true,
      constraints: BoxConstraints(
        maxHeight: MediaQuery.sizeOf(context).height * .5,
      ),
      builder: (context) => SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
          child: RequestSheetContent(
            header: Row(
              children: [
                Expanded(
                  child: Text(
                    'Xác nhận kết nối dịch vụ',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                ),
                IconButton(
                  tooltip: 'Đóng xác nhận',
                  onPressed: () => Navigator.pop(context, false),
                  icon: const Icon(Icons.close),
                ),
              ],
            ),
            body: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                _deliveryPoints(),
                if (offer['terms'] case final String terms
                    when terms.trim().isNotEmpty) ...[
                  const SizedBox(height: 8),
                  DetailSection(
                    title: 'Điều kiện của dịch vụ',
                    child: Text(terms),
                  ),
                ],
              ],
            ),
            footer: FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Chấp nhận và kết nối'),
            ),
          ),
        ),
      ),
    );
    if (yes == true && mounted) {
      await _command('selectOffer', {'offerId': offer['id']});
    }
  }

  Future<void> _reason(String type) async {
    var typedReason = '';
    final reason = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(
          type == 'reject'
              ? 'Từ chối yêu cầu'
              : type == 'endConnection'
              ? 'Kết thúc kết nối'
              : type == 'report'
              ? 'Báo vấn đề'
              : 'Hủy giao hàng',
        ),
        scrollable: true,
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (type == 'endConnection')
              const Text(
                'Dừng trao đổi và chia sẻ vị trí. Không hủy thỏa thuận hoặc xác nhận đã giao hàng.',
              ),
            if (type == 'report')
              const Text(
                'Phản ánh được xem xét riêng, không tự kết thúc kết nối.',
              ),
            if (['PICKED_UP', 'DELIVERED'].contains(_session?['status']))
              const Padding(
                padding: EdgeInsets.only(bottom: 12),
                child: Text(
                  'Hàng đã được lấy. Thao tác này chuyển yêu cầu sang cần xử lý; hai bên cần trao đổi về hàng hóa.',
                ),
              ),
            TextField(
              onChanged: (value) => typedReason = value,
              maxLength: 1000,
              maxLines: 3,
              decoration: const InputDecoration(labelText: 'Lý do'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Quay lại'),
          ),
          FilledButton(
            onPressed: () {
              final optionalPendingCancel =
                  type == 'cancel' && customer && _session?['status'] == 'PENDING';
              if (optionalPendingCancel || typedReason.trim().isNotEmpty) {
                Navigator.pop(context, typedReason.trim());
              }
            },
            child: const Text('Xác nhận'),
          ),
        ],
      ),
    );
    if (reason != null) {
      await _command(type, reason.isEmpty ? const {} : {'reason': reason});
    }
  }

  void _next() {
    setState(() => _error = null);
    if (_step == 0) {
      if (_a == null || _b == null) {
        setState(() => _error = 'Chọn đủ điểm lấy và điểm nhận.');
        return;
      }
      if (_a == _b) {
        setState(() => _error = 'Hai địa điểm cần khác nhau.');
        return;
      }
    }
    if (_step == 1 &&
        (_goods.text.trim().isEmpty || _notes.text.trim().isEmpty)) {
      setState(() => _error = 'Nhập hàng cần giao và ghi chú giao hàng.');
      return;
    }
    if (_step < 2) {
      setState(() => _step++);
      return;
    }
    _command('createCollection', {
      'pickup': pointJson(_a!),
      'dropoff': pointJson(_b!),
      'pickupAddress': _pickup.text.trim(),
      'dropoffAddress': _dropoff.text.trim(),
      'summary': _goods.text.trim(),
      'terms': _notes.text.trim(),
      if (widget.linkedPreorderId != null)
        'linkedPreorderId': widget.linkedPreorderId,
      if (widget.serviceId != null) 'serviceId': widget.serviceId,
      if (widget.serviceId == null) 'durationSeconds': _publicMinutes * 60,
      if (_cargo != null)
        'estimate': {
          'distanceMeters': _cargo!.distanceMeters,
          'durationSeconds': _cargo!.durationSeconds,
          'currency': 'VND',
          if (_price != null) 'priceFrom': _price,
          if (_price != null) 'priceTo': _price,
        },
    });
  }

  num? get _price => _cargo == null
      ? null
      : deliveryPrice(
              _cargo!.distanceMeters,
              _service?['connectionDetails'] is Map
                  ? Map<String, dynamic>.from(_service!['connectionDetails'])
                  : null,
            ) ??
            _session?['details']?['estimate']?['priceFrom'];
  Widget _address(String label, String field) {
    final controller = field == 'pickup' ? _pickup : _dropoff;
    return DetailSection(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          TextField(
            controller: controller,
            maxLength: 500,
            textInputAction: TextInputAction.search,
            onTap: () {
              if (controller.text == mapPointAddress) {
                controller.selection = TextSelection(
                  baseOffset: 0,
                  extentOffset: controller.text.length,
                );
              }
            },
            onSubmitted: (_) => _resolve(field),
            onChanged: (_) {
              setState(() {
                if (field == 'pickup') {
                  _a = null;
                } else {
                  _b = null;
                }
              });
              _version++;
              _cargo = null;
              _approach = null;
              widget.onRoutes([]);
              widget.onPoints(_a, _b);
            },
            decoration: InputDecoration(
              labelText: label,
              counterText: '',
              suffixIcon: IconButton(
                tooltip: 'Tìm $label',
                onPressed: () => _resolve(field),
                icon: const Icon(Icons.search),
              ),
            ),
          ),
          Row(
            children: [
              Expanded(
                child: TextButton.icon(
                  onPressed: () async {
                    final p = await widget.pickPoint(field);
                    if (mounted && p != null) _setPoint(field, p);
                  },
                  style: TextButton.styleFrom(alignment: Alignment.centerLeft),
                  icon: const Icon(Icons.place_outlined, size: 18),
                  label: const Text('Chọn trên bản đồ'),
                ),
              ),
              IconButton(
                tooltip: 'Dùng vị trí của tôi',
                onPressed: () async {
                  final p =
                      widget.currentLocation ?? await widget.locate?.call();
                  if (!mounted) return;
                  if (p != null) {
                    _setPoint(field, p);
                  } else {
                    setState(
                      () => _error = 'Chưa lấy được vị trí. Hãy cấp quyền GPS hoặc chọn trên bản đồ.',
                    );
                  }
                },
                icon: const Icon(Icons.my_location, size: 20),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _summary() {
    final cargo = _cargo;
    final approach = _approach;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_routing)
          const LinearProgressIndicator(
            semanticsLabel: 'Đang tính tuyến giao hàng',
          ),
        if (cargo != null)
          DetailSection(
            title: 'Tuyến giao hàng',
            help: _price == null
                ? null
                : provider
                ? 'Tiền nhận dự kiến theo giá tham khảo, chưa trừ chi phí vận hành.'
                : 'Phí tham khảo chưa gồm phụ phí và chặng đến lấy hàng. Hai bên xác nhận khi kết nối.',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                DetailFacts(
                  facts: [
                    ('Quãng đường', cargo.distanceText),
                    ('Thời gian', cargo.durationText),
                    if (_price != null)
                      (
                        provider ? 'Tiền nhận dự kiến' : 'Phí dự kiến',
                        deliveryMoney(_price),
                      ),
                  ],
                ),
                if (approach != null)
                  ExpansionTile(
                    visualDensity: VisualDensity.compact,
                    tilePadding: EdgeInsets.zero,
                    title: const Text('Chặng đến lấy hàng'),
                    children: [
                      DetailFacts(
                        facts: [
                          (
                            'Đến điểm lấy',
                            '${approach.distanceText} · ${approach.durationText}',
                          ),
                          (
                            'Cả hành trình',
                            '${((approach.distanceMeters + cargo.distanceMeters) / 1000).toStringAsFixed(1)} km · ${((approach.durationSeconds + cargo.durationSeconds) / 60).ceil()} phút',
                          ),
                        ],
                      ),
                    ],
                  ),
              ],
            ),
          ),
      ],
    );
  }

  Widget _deliveryPoints() => DetailSection(
    child: Column(
      children: [
        RequestPointRow(
          step: 1,
          title: 'Lấy hàng',
          address: _pickup.text.isEmpty
              ? 'Chưa chia sẻ địa điểm'
              : _pickup.text,
        ),
        const Divider(height: 1),
        RequestPointRow(
          step: 2,
          title: 'Nhận hàng',
          address: _dropoff.text.isEmpty
              ? 'Chưa chia sẻ địa điểm'
              : _dropoff.text,
        ),
      ],
    ),
  );

  Widget _sessionView() {
    final s = _session!, d = s['details'] as Map, status = s['status'];
    final confirmDeadline = _confirmationDeadline(d['confirmBy'], context);
    final pending = status == 'PENDING' && seconds > 0;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          deliveryStatus(status, d),
          style: Theme.of(context).textTheme.titleMedium,
        ),
        if (status == 'PENDING') Text('Còn $seconds giây phản hồi'),
        if (s['cancellationReason'] != null) Text(s['cancellationReason']),
        const SizedBox(height: 12),
        if (connectionOnly && _deliveryInProgress(status))
          Row(
            children: [
              Expanded(
                child: TextButton(
                  onPressed: () => setState(() => _chatTab = false),
                  child: const Text('Thỏa thuận'),
                ),
              ),
              Expanded(
                child: TextButton(
                  onPressed: () {
                    setState(() {
                      _chatTab = true;
                      _chatVerified = false;
                    });
                    _load();
                  },
                  child: Text(
                    'Kênh chat${_incoming > _seenIncoming ? ' (${_incoming - _seenIncoming} mới)' : ''}',
                  ),
                ),
              ),
              IconButton(
                onPressed: _loading ? null : () => _load(),
                tooltip: 'Làm mới phiên',
                icon: const Icon(Icons.refresh),
              ),
            ],
          ),
        if (!connectionOnly || !_deliveryInProgress(status) || !_chatTab) ...[
          Text(d['summary'] ?? 'Giao hàng'),
          const SizedBox(height: 8),
          _deliveryPoints(),
          const SizedBox(height: 8),
          _summary(),
          if (d['terms'] != null || s['acceptedTerms'] != null)
            ExpansionTile(
              tilePadding: EdgeInsets.zero,
              title: const Text('Ghi chú'),
              children: [
                Text(d['terms'] ?? s['acceptedTerms']),
                if (s['acceptedTerms'] != null &&
                    d['terms'] != null &&
                    s['acceptedTerms'] != d['terms'])
                  Text('Ghi chú của dịch vụ: ${s['acceptedTerms']}'),
              ],
            ),
          if (pending && provider) ...[
            FilledButton(
              onPressed: _busy ? null : () => _command('accept'),
              child: Text(connectionOnly ? 'Nhận kết nối' : 'Nhận giao hàng'),
            ),
            TextButton(
              onPressed: _busy ? null : () => _reason('reject'),
              child: const Text('Từ chối'),
            ),
          ],
          if (pending &&
              !customer &&
              s['serviceId'] == null &&
              _own.isNotEmpty &&
              !_hasActiveOwnDelivery &&
              !rows(s['offers']).any(
                (o) =>
                    o['providerId'] == widget.api.user?['id'] &&
                    o['status'] == 'PENDING',
              )) ...[
            DropdownButtonFormField<String>(
              initialValue: _offerId,
              decoration: const InputDecoration(labelText: 'Dịch vụ nhận việc'),
              items: _own
                  .map(
                    (s) => DropdownMenuItem(
                      value: s['id'].toString(),
                      child: Text(s['name']),
                    ),
                  )
                  .toList(),
              onChanged: (v) {
                setState(() => _offerId = v);
                _load();
              },
            ),
            TextField(
              controller: _offer,
              maxLength: 2000,
              decoration: const InputDecoration(
                labelText: 'Thời gian và phí đề nghị',
              ),
            ),
            FilledButton(
              onPressed: _busy
                  ? null
                  : () {
                      if (_offer.text.trim().isNotEmpty) {
                        _command('offer', {
                          'serviceId': _offerId,
                          'terms': _offer.text.trim(),
                        });
                      }
                    },
              child: const Text('Gửi đề nghị'),
            ),
          ],
          for (final o in rows(s['offers']).where(
            (item) => const ['PENDING', 'SELECTED', 'ACCEPTED'].contains(
              item['status'],
            ),
          ))
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(o['terms'] ?? ''),
              subtitle: Text(
                const {
                      'PENDING': 'Đang chờ',
                      'SELECTED': 'Đã chọn',
                      'ACCEPTED': 'Đã kết nối',
                      'WITHDRAWN': 'Đã rút đề nghị',
                      'INVALIDATED': 'Không còn hiệu lực',
                      'REJECTED': 'Đã bỏ qua',
                      'EXPIRED': 'Đã hết hạn',
                    }[o['status']] ??
                    'Đang xử lý',
              ),
              trailing: pending && o['status'] == 'PENDING'
                  ? (customer
                        ? TextButton(
                            onPressed: _busy ? null : () => _reviewOffer(o),
                            child: const Text('Chọn'),
                          )
                        : o['providerId'] == widget.api.user?['id']
                        ? TextButton(
                            onPressed: _busy
                                ? null
                                : () => _command('withdrawOffer', {
                                    'offerId': o['id'],
                                  }),
                            child: const Text('Rút'),
                          )
                        : null)
                  : null,
            ),
        ],
        if (connectionOnly &&
            (customer || provider) &&
            (_deliveryInProgress(status) ||
                ['DELIVERED', 'COMPLETED'].contains(status))) ...[
          if (_chatTab && _deliveryInProgress(status))
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 12),
              child: Text(
                'Hai bên tự thực hiện theo thỏa thuận. Kết thúc kết nối không xác nhận hàng đã giao.',
              ),
            ),
          if (_deliveryInProgress(status) && _chatTab) ...[
            Text(
              'Kênh chat của kết nối',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const Text(
              'Kênh đóng khi kết nối kết thúc. Sau đó chỉ Admin được xem lại lịch sử.',
            ),
            if (!_chatVerified) const Text('Đang kiểm tra trạng thái kênh…'),
            if (_chatVerified)
              for (final e in _events.where((e) => e['type'] == 'message'))
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(
                    e['actorId'] == widget.api.user?['id']
                        ? 'Bạn'
                        : 'Bên còn lại',
                  ),
                  subtitle: Text('${(e['data'] as Map?)?['text'] ?? ''}'),
                ),
            if (_chatVerified)
              TextField(
                controller: _message,
                maxLength: 2000,
                minLines: 1,
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: 'Tin nhắn',
                  hintText: 'Thông tin liên hệ và cách thực hiện',
                ),
              ),
            OutlinedButton(
              onPressed: _busy
                  ? null
                  : () {
                      if (_chatVerified && _message.text.trim().isNotEmpty) {
                        _command('message', {'text': _message.text.trim()});
                      }
                    },
              child: const Text('Gửi tin nhắn'),
            ),
            OutlinedButton(
              onPressed: _busy ? null : () => _reason('endConnection'),
              child: const Text('Kết thúc kết nối'),
            ),
          ],
          if (_deliveryInProgress(status) && !_chatTab)
            OutlinedButton(
              onPressed: _busy ? null : () => _reason('endConnection'),
              child: const Text('Kết thúc kết nối'),
            ),
          if (status == 'COMPLETED')
            const Text('Kênh chat đã đóng. Chỉ Admin được xem lại lịch sử.'),
        ],
        if ((status == 'COMPLETED' || (status == 'DELIVERED' && customer)) &&
            (customer || provider))
          ConnectionFeedback(
            api: widget.api,
            kind: 'CONNECTION',
            id: s['id'],
            customer: customer,
          ),
        if (provider && status == 'ACCEPTED')
          FilledButton(
            onPressed: _busy ? null : () => _handoff('pickedUp'),
            child: const Text('Đã lấy hàng'),
          ),
        if (provider && status == 'PICKED_UP')
          FilledButton(
            onPressed: _busy ? null : () => _handoff('delivered'),
            child: const Text('Đã giao đến điểm nhận'),
          ),
        if (['DELIVERED', 'COMPLETED'].contains(status) &&
            d['serviceContact'] is Map)
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(
              d['serviceContact']['name']?.toString() ?? 'Liên hệ dịch vụ',
            ),
            subtitle: d['serviceContact']['phone'] == null
                ? null
                : Text(d['serviceContact']['phone'].toString()),
          ),
        if (status == 'DELIVERED')
          Text(
            confirmDeadline != null
                ? 'Đơn tự hoàn tất lúc $confirmDeadline nếu khách chưa gửi phản ánh.'
                : 'Đơn tự hoàn tất khi hết hạn xác nhận nếu khách chưa gửi phản ánh.',
          ),
        if (customer && status == 'DELIVERED')
          FilledButton(
            onPressed: _busy ? null : () => _command('confirmReceived'),
            child: const Text('Xác nhận đã nhận hàng'),
          ),
        if (status == 'NEEDS_RESOLUTION')
          const Text(
            'Hàng đã được lấy. Hai bên cần trao đổi xử lý trước khi kết thúc.',
          ),
        if ((!connectionOnly || status == 'PENDING') &&
            (customer || (provider && status != 'PENDING')) &&
            ['PENDING', 'ACCEPTED', 'PICKED_UP'].contains(status))
          TextButton(
            onPressed: _busy ? null : () => _reason('cancel'),
            child: const Text('Hủy yêu cầu'),
          ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final drafting = widget.sessionId == null && _session == null;
    final labels = ['Địa điểm', 'Hàng hóa', 'Xác nhận'];
    return RequestSheetContent(
      scrollKey: ValueKey((drafting, _step)),
      header: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      drafting ? 'Đặt giao hàng' : 'Yêu cầu giao hàng',
                      style: theme.textTheme.titleLarge,
                    ),
                    if ((widget.serviceName ?? _service?['name'])
                        case final String name)
                      Text(
                        name,
                        style: theme.textTheme.bodySmall,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                  ],
                ),
              ),
              IconButton(
                tooltip: 'Đóng giao hàng',
                onPressed: widget.onClose,
                icon: const Icon(Icons.close),
              ),
            ],
          ),
          if (drafting)
            Padding(
              padding: const EdgeInsets.only(top: 8, bottom: 12),
              child: Wrap(
                spacing: 6,
                runSpacing: 5,
                children: [
                  for (final (index, label) in labels.indexed)
                    Semantics(
                      selected: index == _step,
                      label: 'Bước ${index + 1} trên ${labels.length}, $label',
                      child: ExcludeSemantics(
                        child: DecoratedBox(
                          decoration: BoxDecoration(
                            color: index == _step
                                ? theme.colorScheme.primaryContainer
                                : theme.colorScheme.surfaceContainerLow,
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Padding(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 9,
                              vertical: 6,
                            ),
                            child: Text(
                              '${index + 1}  $label',
                              style: theme.textTheme.labelMedium?.copyWith(
                                color: index == _step
                                    ? theme.colorScheme.onPrimaryContainer
                                    : theme.colorScheme.onSurfaceVariant,
                                fontWeight: index == _step
                                    ? FontWeight.w700
                                    : FontWeight.w500,
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
        ],
      ),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_syncError != null)
            Text(_syncError!, style: theme.textTheme.bodySmall),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Semantics(
                liveRegion: true,
                child: Text(
                  _error!,
                  style: TextStyle(color: theme.colorScheme.error),
                ),
              ),
            ),
          if (widget.sessionId != null && _session == null) ...[
            const LinearProgressIndicator(),
            TextButton(onPressed: _load, child: const Text('Tải lại yêu cầu')),
          ] else if (_session != null)
            _sessionView()
          else ...[
            if (_step == 0) ...[
              _address('Điểm lấy hàng', 'pickup'),
              const SizedBox(height: 8),
              _address('Điểm nhận hàng', 'dropoff'),
            ],
            if (_step == 1)
              DetailSection(
                title: 'Thông tin hàng hóa',
                help: 'Tránh đưa thông tin liên hệ riêng vào ghi chú của yêu cầu công khai.',
                child: Column(
                  children: [
                    TextField(
                      controller: _goods,
                      maxLength: 200,
                      decoration: const InputDecoration(
                        labelText: 'Hàng cần giao',
                        counterText: '',
                      ),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: _notes,
                      maxLength: 2000,
                      minLines: 2,
                      maxLines: 3,
                      decoration: const InputDecoration(
                        labelText: 'Ghi chú giao hàng',
                        counterText: '',
                      ),
                    ),
                  ],
                ),
              ),
            if (_step == 2) ...[
              _deliveryPoints(),
              const SizedBox(height: 8),
              DetailSection(
                child: DetailFacts(
                  facts: [
                    ('Hàng cần giao', _goods.text),
                    if (_notes.text.trim().isNotEmpty) ('Ghi chú', _notes.text),
                    if (widget.serviceId != null)
                      ('Thời gian phản hồi', '$_directSeconds giây'),
                  ],
                ),
              ),
              if (widget.serviceId == null) ...[
                const SizedBox(height: 8),
                DetailSection(
                  title: 'Thời hạn công khai',
                  child: Wrap(
                    spacing: 8,
                    children: [
                      for (final minutes in _publicOptions)
                        ChoiceChip(
                          label: Text('$minutes phút'),
                          selected: _publicMinutes == minutes,
                          onSelected: (_) =>
                              setState(() => _publicMinutes = minutes),
                        ),
                    ],
                  ),
                ),
              ],
            ],
            if (_step != 1) ...[const SizedBox(height: 8), _summary()],
          ],
        ],
      ),
      footer: drafting
          ? Row(
              children: [
                if (_step > 0)
                  TextButton(
                    onPressed: _busy
                        ? null
                        : () => setState(() {
                            _step--;
                            _error = null;
                          }),
                    child: const Text('Quay lại'),
                  ),
                Expanded(
                  child: FilledButton(
                    onPressed: _busy ? null : _next,
                    child: Text(
                      _busy
                          ? 'Đang gửi…'
                          : _step < 2
                          ? 'Tiếp tục'
                          : widget.serviceId != null
                          ? 'Gửi yêu cầu giao hàng'
                          : 'Đăng tìm shipper',
                    ),
                  ),
                ),
              ],
            )
          : null,
    );
  }
}

class DeliverySessionList extends StatelessWidget {
  final List<Json> sessions;
  final String tab, actor;
  final ValueChanged<Json> onOpen;
  const DeliverySessionList({
    super.key,
    required this.sessions,
    required this.tab,
    required this.actor,
    required this.onOpen,
  });
  @override
  Widget build(BuildContext context) {
    final items =
        sessions
            .where(
              (s) =>
                  s['kind'] == 'COLLECTION' &&
                  localRequestGroup(s, actor) == tab,
            )
            .toList()
          ..sort((a, b) => '${b['createdAt']}'.compareTo('${a['createdAt']}'));
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        for (final s in items)
          RequestCard(
            key: ValueKey(s['id']),
            title: 'Giao hàng',
            status: deliveryStatus(s['status'], s['details']),
            terminal: localRequestGroup(s, actor) == 'history',
            icon: Icons.local_shipping_outlined,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  s['details']?['summary'] ?? 'Giao hàng',
                  style: Theme.of(context).textTheme.bodyMedium,
                ),
                if (s['cancellationReason'] != null) ...[
                  const SizedBox(height: 8),
                  RequestFact('Lý do', s['cancellationReason'].toString()),
                ],
                const SizedBox(height: 8),
                Align(
                  alignment: Alignment.centerLeft,
                  child: OutlinedButton.icon(
                    onPressed: () => onOpen(s),
                    icon: const Icon(Icons.arrow_forward, size: 18),
                    label: Text(
                      localRequestGroup(s, actor) == 'history'
                          ? 'Xem chi tiết'
                          : 'Theo dõi giao hàng',
                    ),
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

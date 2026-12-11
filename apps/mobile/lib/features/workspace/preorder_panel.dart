import 'dart:async';

import 'package:flutter/material.dart';

import 'booking_push_client.dart';
import '../../core/services/mobile_error.dart';
import 'workspace_api.dart';
import 'connection_feedback.dart';
import 'nearby_cards.dart' show formatServicePrice;
import 'request_card.dart';
import 'detail_sections.dart';
import 'connection_sheet.dart' show rows;

String preorderStatus(dynamic status) =>
    const {
      'PENDING': 'Chờ quán xác nhận',
      'ACCEPTED': 'Quán đang chuẩn bị',
      'READY': 'Món đã sẵn sàng',
      'REJECTED': 'Đã từ chối',
      'CANCELLED': 'Đã hủy',
      'COMPLETED': 'Đã hoàn tất',
    }[status] ??
    status.toString();

String preorderDisplayStatus(Json session) {
  final details = session['details'] is Map
      ? session['details'] as Map
      : const {};
  if (details['completionMethod'] == 'AUTO') return 'Tự động hoàn tất';
  if (details['receivedAt'] != null) return 'Đã lấy món';
  if (session['expiredAt'] != null || session['status'] == 'EXPIRED') {
    return 'Đã hết hạn';
  }
  return preorderStatus(session['status']);
}

String? preorderReason(Json session) {
  final details = session['details'] is Map
      ? session['details'] as Map
      : const {};
  for (final raw in [
    session['cancellationReason'],
    details['cancellationReason'],
    details['rejectionReason'],
    session['reason'],
  ]) {
    final text = raw?.toString().trim() ?? '';
    if (text.isNotEmpty) return text;
  }
  return null;
}

String? preorderNote(Json session) {
  final details = session['details'] is Map
      ? session['details'] as Map
      : const {};
  for (final raw in [details['note'], details['notes']]) {
    final text = raw?.toString().trim() ?? '';
    if (text.isNotEmpty) return text;
  }
  return null;
}

class PreorderMenu extends StatefulWidget {
  final WorkspaceApi api;
  final String serviceId;
  final bool owner;
  final String? activityStatus;
  final bool isActive;
  final Future<bool> Function() login;
  final VoidCallback onCreated;
  const PreorderMenu({
    super.key,
    required this.api,
    required this.serviceId,
    this.owner = false,
    this.activityStatus,
    this.isActive = true,
    required this.login,
    required this.onCreated,
  });
  @override
  State<PreorderMenu> createState() => _PreorderMenuState();
}

class _PreorderMenuState extends State<PreorderMenu> {
  List<Json> _menu = [];
  final Map<int, int> _quantities = {};
  final TextEditingController _noteController = TextEditingController();
  bool _loading = true, _busy = false, _review = false, _enabled = false;
  late bool _isOwner = widget.owner;
  late bool _isActive = widget.isActive;
  late String? _activityStatus = widget.activityStatus;
  int _minutes = 15;
  DateTime? _customReadyAt;
  Json? _pendingBody;
  String? _pendingSignature, _pendingKey;
  String? _error;

  bool get _pausedOrOffline =>
      !_isActive ||
      const ['OFFLINE', 'PAUSED', 'UNAVAILABLE'].contains(_activityStatus);

  bool get _isBusyShop => _activityStatus == 'BUSY';

  bool get _canOrder => _enabled && !_isOwner && !_pausedOrOffline;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _noteController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final detail = await widget.api.call('/services/${widget.serviceId}');
      final menu = rows(detail['connectionDetails']?['menu']);
      final currentUserId = widget.api.user?['id'];
      if (mounted) {
        setState(() {
          _menu = menu;
          _enabled = (detail['enabledModules'] as List? ?? []).contains(
            'order_food',
          );
          _isOwner =
              widget.owner ||
              (currentUserId != null && detail['ownerId'] == currentUserId);
          if (detail['isActive'] is bool) _isActive = detail['isActive'] as bool;
          if (detail['activityStatus'] is String) {
            _activityStatus = detail['activityStatus'] as String;
          }
        });
      }
    } catch (e) {
      if (mounted) {
        setState(
          () => _error = mobileErrorMessage(
            e,
            fallback: 'Chưa tải được thông tin đặt trước. Vui lòng thử lại.',
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _pickCustomTime() async {
    final now = DateTime.now();
    final initial = _customReadyAt ?? now.add(Duration(minutes: _minutes));
    final picked = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(initial),
      helpText: 'Chọn giờ nhận món',
      cancelText: 'Hủy',
      confirmText: 'Chọn',
    );
    if (picked == null || !mounted) return;
    final candidate = DateTime(
      now.year,
      now.month,
      now.day,
      picked.hour,
      picked.minute,
    );
    if (candidate.isBefore(now.subtract(const Duration(minutes: 1)))) {
      setState(
        () => _error = 'Thời gian nhận món phải từ hiện tại trở đi.',
      );
      return;
    }
    setState(() {
      _error = null;
      _customReadyAt = candidate;
    });
  }

  Future<void> _send() async {
    if (!await widget.login() || !mounted) return;
    if (_isOwner) {
      setState(() => _error = 'Bạn không thể tự đặt món tại quán của mình.');
      return;
    }
    if (_pausedOrOffline) {
      setState(
        () => _error = 'Quán hiện đang tạm dừng hoặc ngoại tuyến, chưa nhận đơn.',
      );
      return;
    }
    final now = DateTime.now();
    final readyAt = _customReadyAt ?? now.add(Duration(minutes: _minutes));
    if (readyAt.isBefore(now.subtract(const Duration(minutes: 1)))) {
      setState(
        () => _error = 'Thời gian nhận món phải từ hiện tại trở đi.',
      );
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      // Authoritative capability check; menu availability alone grants no permission.
      final capabilities = await widget.api.call(
        '/service-connections/services',
      );
      final service = rows(capabilities['services'])
          .where((s) => s['id'] == widget.serviceId)
          .firstOrNull;
      if (!(service?['enabledModules'] as List? ?? []).contains('order_food')) {
        throw const MobileError('Quán chưa bật nhận đặt món.');
      }
      final items = [
        for (final entry in _quantities.entries)
          if (entry.value > 0)
            {'name': _menu[entry.key]['name'], 'quantity': entry.value},
      ];
      final note = _noteController.text.trim();
      final signature =
          '${widget.serviceId}:${_customReadyAt?.toIso8601String() ?? _minutes}:$note:$items';
      final cachedReadyAt = _pendingBody?['readyAt'] is String
          ? DateTime.tryParse(_pendingBody!['readyAt'] as String)
          : null;
      final cachedStale =
          cachedReadyAt != null &&
          cachedReadyAt.isBefore(now.subtract(const Duration(minutes: 1)));
      if (_pendingSignature != signature || cachedStale) {
        _pendingSignature = signature;
        _pendingKey = WorkspaceApi.commandKey();
        _pendingBody = {
          'type': 'createPreorder',
          'serviceId': widget.serviceId,
          'items': items,
          'readyAt': readyAt.toUtc().toIso8601String(),
          if (note.isNotEmpty) 'note': note,
        };
      }
      await widget.api.call(
        '/service-connections/commands',
        method: 'POST',
        key: _pendingKey,
        body: _pendingBody,
      );
      _pendingSignature = null;
      _pendingKey = null;
      _pendingBody = null;
      if (mounted) widget.onCreated();
    } catch (e) {
      if (mounted) {
        setState(
          () => _error = mobileErrorMessage(
            e,
            fallback: 'Chưa gửi được yêu cầu đặt trước. Vui lòng thử lại.',
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const LinearProgressIndicator(semanticsLabel: 'Đang tải thực đơn');
    }
    if (_menu.isEmpty && _error == null) {
      return const Text('Chưa có món trong thực đơn.');
    }
    final selected = _quantities.entries.where((e) => e.value > 0).toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        const SizedBox(height: 20),
        if (_enabled && !_isOwner && _pausedOrOffline)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Text(
              'Quán hiện đang tạm dừng hoặc ngoại tuyến, chưa nhận đặt món.',
              style: TextStyle(color: Theme.of(context).colorScheme.error),
            ),
          ),
        if (_canOrder && _isBusyShop)
          Container(
            margin: const EdgeInsets.only(bottom: 10),
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: Theme.of(context).colorScheme.tertiaryContainer,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Text(
              'Quán hiện đang đông khách, thời gian chuẩn bị có thể lâu hơn.',
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: Theme.of(context).colorScheme.onTertiaryContainer,
              ),
            ),
          ),
        if (_canOrder)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text(
              _review ? '2 · Kiểm tra món đã chọn' : '1 · Chọn món',
              style: Theme.of(context).textTheme.titleMedium,
            ),
          ),
        if (_error != null)
          Row(
            children: [
              Expanded(
                child: Text(
                  _error!,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              ),
              IconButton(
                onPressed: _busy ? null : _load,
                tooltip: 'Tải lại thực đơn',
                icon: const Icon(Icons.refresh),
              ),
            ],
          ),
        for (var i = 0; i < _menu.length; i++)
          if (!_review || (_quantities[i] ?? 0) > 0)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 8),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(_menu[i]['name'].toString()),
                        if (_menu[i]['price'] is num)
                          Text(
                            formatServicePrice(_menu[i]['price'] as num),
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                      ],
                    ),
                  ),
                  if (_canOrder)
                    IconButton(
                      tooltip: 'Giảm ${_menu[i]['name']}',
                      onPressed: _busy || (_quantities[i] ?? 0) == 0
                          ? null
                          : () => setState(
                              () => _quantities[i] = (_quantities[i] ?? 0) - 1,
                            ),
                      icon: const Icon(Icons.remove),
                    ),
                  if (_canOrder) Text('${_quantities[i] ?? 0}'),
                  if (_canOrder)
                    IconButton(
                      tooltip: 'Thêm ${_menu[i]['name']}',
                      onPressed: _busy
                          ? null
                          : () => setState(
                              () => _quantities[i] = (_quantities[i] ?? 0) + 1,
                            ),
                      icon: const Icon(Icons.add),
                    ),
                ],
              ),
            ),
        if (_canOrder && _review) ...[
          const SizedBox(height: 8),
          DetailSection(
            title: 'Thời gian nhận món',
            child: Wrap(
              spacing: 8,
              runSpacing: 6,
              children: [
                for (final m in [15, 30, 60])
                  ChoiceChip(
                    label: Text('$m phút nữa'),
                    selected: _customReadyAt == null && _minutes == m,
                    onSelected: _busy
                        ? null
                        : (_) => setState(() {
                            _customReadyAt = null;
                            _minutes = m;
                          }),
                  ),
                ChoiceChip(
                  label: Text(
                    _customReadyAt != null
                        ? 'Lúc ${_customReadyAt!.hour.toString().padLeft(2, '0')}:${_customReadyAt!.minute.toString().padLeft(2, '0')}'
                        : 'Chọn giờ khác',
                  ),
                  selected: _customReadyAt != null,
                  onSelected: _busy ? null : (_) => _pickCustomTime(),
                ),
              ],
            ),
          ),
          const SizedBox(height: 8),
          TextField(
            controller: _noteController,
            enabled: !_busy,
            maxLength: 2000,
            minLines: 2,
            maxLines: 3,
            decoration: const InputDecoration(
              labelText: 'Ghi chú cho quán (tùy chọn)',
              hintText: 'Ít cay, không hành, yêu cầu riêng…',
              border: OutlineInputBorder(),
            ),
          ),
          TextButton(
            onPressed: _busy ? null : () => setState(() => _review = false),
            child: const Text('Chọn lại món'),
          ),
        ],
        if (_canOrder)
          FilledButton(
            onPressed: _busy || selected.isEmpty
                ? null
                : () {
                    if (_review) {
                      _send();
                    } else {
                      setState(() => _review = true);
                    }
                  },
            child: Text(
              _busy
                  ? 'Đang gửi…'
                  : _review
                  ? 'Gửi yêu cầu đặt món'
                  : 'Kiểm tra ${selected.fold<int>(0, (n, e) => n + e.value)} món',
            ),
          ),
      ],
    );
  }
}

class PreorderSessions extends StatefulWidget {
  final WorkspaceApi? api;
  final List<Json> sessions;
  final String actor;
  final bool history;
  final String? initialSessionId;
  final ValueChanged<String>? onViewed;
  final ValueChanged<Json>? onRequestDelivery;
  final Future<void> Function(Json) command;
  const PreorderSessions({
    super.key,
    required this.sessions,
    this.api,
    required this.actor,
    this.history = false,
    this.initialSessionId,
    this.onViewed,
    this.onRequestDelivery,
    required this.command,
  });
  @override
  State<PreorderSessions> createState() => _PreorderSessionsState();
}

class _PreorderSessionsState extends State<PreorderSessions> {
  final Set<String> _expanded = {};
  @override
  void initState() {
    super.initState();
    final id = widget.initialSessionId;
    if (id != null) _expanded.add(id);
  }

  bool _busy = false;
  String? _error;
  Future<void> _act(Json session, String type) async {
    String? reason;
    final customerPendingCancel =
        type == 'cancel' &&
        session['customerId'] == widget.actor &&
        session['status'] == 'PENDING';
    if (customerPendingCancel) {
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: const Text('Hủy đặt món'),
          content: const Text(
            'Bạn có chắc muốn hủy yêu cầu đặt món đang chờ quán xác nhận?',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Quay lại'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Xác nhận hủy'),
            ),
          ],
        ),
      );
      if (confirmed != true) return;
    } else if (type == 'reject' || type == 'cancel') {
      final controller = TextEditingController();
      reason = await showDialog<String>(
        context: context,
        builder: (context) => AlertDialog(
          title: Text(type == 'reject' ? 'Từ chối đặt món' : 'Hủy đặt món'),
          content: TextField(
            controller: controller,
            maxLength: 1000,
            decoration: const InputDecoration(labelText: 'Lý do'),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Quay lại'),
            ),
            FilledButton(
              onPressed: () {
                if (controller.text.trim().isNotEmpty) {
                  Navigator.pop(context, controller.text.trim());
                }
              },
              child: const Text('Xác nhận'),
            ),
          ],
        ),
      );
      if (reason == null) return;
    }
    if (!mounted) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.command({
        'type': type,
        'sessionId': session['id'],
        'expectedVersion': session['version'],
        'reason': ?reason,
      });
      if (const {'accept', 'reject', 'cancel', 'ready'}.contains(type)) {
        final sid = session['id']?.toString() ?? '';
        if (sid.isNotEmpty) {
          final expiresAt = DateTime.now()
              .add(const Duration(minutes: 10))
              .millisecondsSinceEpoch;
          unawaited(
            BookingPushClient.dismissAnswered(widget.actor, sid, expiresAt),
          );
        }
      }
    } catch (e) {
      if (mounted) {
        setState(
          () => _error = mobileErrorMessage(
            e,
            fallback: 'Chưa cập nhật được lượt đặt. Vui lòng thử lại.',
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final visible =
        widget.sessions
            .where(
              (s) =>
                  s['kind'] == 'PREORDER' &&
                  localRequestGroup(s, widget.actor) ==
                      (widget.history ? 'history' : 'processing'),
            )
            .toList()
          ..sort((a, b) {
            final target = widget.initialSessionId;
            if (a['id'] == target && b['id'] != target) return -1;
            if (b['id'] == target && a['id'] != target) return 1;
            return '${b['createdAt']}'.compareTo('${a['createdAt']}');
          });
    if (visible.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_error != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: Semantics(
              liveRegion: true,
              child: Text(
                _error!,
                style: TextStyle(color: theme.colorScheme.error),
              ),
            ),
          ),
        for (final s in visible)
          RequestCard(
            key: ValueKey(s['id']),
            title: 'Đặt món',
            status: preorderDisplayStatus(s),
            terminal: localRequestGroup(s, widget.actor) == 'history',
            icon: Icons.restaurant_outlined,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                for (final item in rows(s['details']?['items']))
                  Padding(
                    padding: const EdgeInsets.only(bottom: 6),
                    child: Text(
                      '${item['quantity']} × ${item['name']}',
                      style: theme.textTheme.bodyMedium,
                    ),
                  ),
                if (s['details']?['readyAt'] != null) ...[
                  const SizedBox(height: 6),
                  RequestFact(
                    'Nhận món lúc',
                    requestDate(s['details']['readyAt']),
                  ),
                ],
                if (preorderReason(s) != null)
                  RequestFact('Lý do', preorderReason(s)!),
                if (_expanded.contains(s['id'])) ...[
                  const Divider(height: 20),
                  RequestFact('Mã yêu cầu', s['id'].toString()),
                  if (s['createdAt'] != null)
                    RequestFact('Đã tạo', requestDate(s['createdAt'])),
                  if (preorderNote(s) != null)
                    RequestFact('Ghi chú', preorderNote(s)!),
                ],
                if (s['details']?['receivedAt'] != null && widget.api != null)
                  ConnectionFeedback(
                    api: widget.api!,
                    kind: 'CONNECTION',
                    id: s['id'],
                    customer: s['customerId'] == widget.actor,
                  ),
                Wrap(
                  spacing: 8,
                  runSpacing: 4,
                  children: [
                    TextButton.icon(
                      onPressed: () {
                        final id = s['id'] as String;
                        setState(() {
                          if (!_expanded.add(id)) _expanded.remove(id);
                        });
                        if (_expanded.contains(id)) widget.onViewed?.call(id);
                      },
                      icon: Icon(
                        _expanded.contains(s['id'])
                            ? Icons.expand_less
                            : Icons.expand_more,
                        size: 18,
                      ),
                      label: Text(
                        _expanded.contains(s['id']) ? 'Thu gọn' : 'Chi tiết',
                      ),
                    ),
                    if (s['customerId'] == widget.actor &&
                        ['PENDING', 'ACCEPTED'].contains(s['status']))
                      OutlinedButton.icon(
                        onPressed: _busy ? null : () => _act(s, 'cancel'),
                        icon: const Icon(Icons.close, size: 18),
                        label: const Text('Hủy đặt món'),
                      ),
                    if (s['providerId'] == widget.actor &&
                        s['status'] == 'PENDING') ...[
                      FilledButton.tonalIcon(
                        onPressed: _busy ? null : () => _act(s, 'accept'),
                        icon: const Icon(Icons.check, size: 18),
                        label: const Text('Tiếp nhận'),
                      ),
                      OutlinedButton(
                        onPressed: _busy ? null : () => _act(s, 'reject'),
                        child: const Text('Từ chối'),
                      ),
                    ],
                    if (s['customerId'] == widget.actor &&
                        s['status'] == 'READY' &&
                        s['details']?['receivedAt'] == null) ...[
                      FilledButton.tonal(
                        onPressed: _busy
                            ? null
                            : () => _act(s, 'confirmReceived'),
                        child: const Text('Đã lấy món'),
                      ),
                      if (widget.onRequestDelivery != null)
                        OutlinedButton.icon(
                          onPressed: _busy
                              ? null
                              : () => widget.onRequestDelivery!(s),
                          icon: const Icon(
                            Icons.local_shipping_outlined,
                            size: 18,
                          ),
                          label: const Text('Nhờ giao hộ'),
                        ),
                    ],
                    if (s['providerId'] == widget.actor &&
                        s['status'] == 'ACCEPTED') ...[
                      FilledButton.tonalIcon(
                        onPressed: _busy ? null : () => _act(s, 'ready'),
                        icon: const Icon(Icons.check, size: 18),
                        label: const Text('Món đã sẵn sàng'),
                      ),
                      OutlinedButton.icon(
                        onPressed: _busy ? null : () => _act(s, 'cancel'),
                        icon: const Icon(Icons.close, size: 18),
                        label: const Text('Hủy đơn'),
                      ),
                    ],
                  ],
                ),
              ],
            ),
          ),
      ],
    );
  }
}

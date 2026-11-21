import 'package:flutter/material.dart';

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

class PreorderMenu extends StatefulWidget {
  final WorkspaceApi api;
  final String serviceId;
  final Future<bool> Function() login;
  final VoidCallback onCreated;
  const PreorderMenu({
    super.key,
    required this.api,
    required this.serviceId,
    required this.login,
    required this.onCreated,
  });
  @override
  State<PreorderMenu> createState() => _PreorderMenuState();
}

class _PreorderMenuState extends State<PreorderMenu> {
  List<Json> _menu = [];
  final Map<int, int> _quantities = {};
  bool _loading = true, _busy = false, _review = false, _enabled = false;
  int _minutes = 15;
  Json? _pendingBody;
  String? _pendingSignature, _pendingKey;
  String? _error;
  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final detail = await widget.api.call('/services/${widget.serviceId}');
      final menu = rows(detail['connectionDetails']?['menu']);
      if (mounted) {
        setState(() {
          _menu = menu;
          _enabled = (detail['enabledModules'] as List? ?? []).contains(
            'order_food',
          );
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

  Future<void> _send() async {
    if (!await widget.login() || !mounted) return;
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
      final signature = '${widget.serviceId}:$_minutes:$items';
      if (_pendingSignature != signature) {
        _pendingSignature = signature;
        _pendingKey = WorkspaceApi.commandKey();
        _pendingBody = {
          'type': 'createPreorder',
          'serviceId': widget.serviceId,
          'items': items,
          'readyAt': DateTime.now()
              .add(Duration(minutes: _minutes))
              .toUtc()
              .toIso8601String(),
        };
      }
      await widget.api.call(
        '/service-connections/commands',
        method: 'POST',
        key: _pendingKey,
        body: _pendingBody,
      );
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
        if (_enabled)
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
                  if (_enabled)
                    IconButton(
                      tooltip: 'Giảm ${_menu[i]['name']}',
                      onPressed: _busy || (_quantities[i] ?? 0) == 0
                          ? null
                          : () => setState(
                              () => _quantities[i] = (_quantities[i] ?? 0) - 1,
                            ),
                      icon: const Icon(Icons.remove),
                    ),
                  if (_enabled) Text('${_quantities[i] ?? 0}'),
                  if (_enabled)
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
        if (_review) ...[
          const SizedBox(height: 8),
          DetailSection(
            title: 'Thời gian nhận món',
            child: Wrap(
              spacing: 8,
              children: [
                for (final m in [15, 30, 60])
                  ChoiceChip(
                    label: Text('$m phút nữa'),
                    selected: _minutes == m,
                    onSelected: _busy
                        ? null
                        : (_) => setState(() => _minutes = m),
                  ),
              ],
            ),
          ),
          TextButton(
            onPressed: _busy ? null : () => setState(() => _review = false),
            child: const Text('Chọn lại món'),
          ),
        ],
        if (_enabled)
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
  final Future<void> Function(Json) command;
  const PreorderSessions({
    super.key,
    required this.sessions,
    this.api,
    required this.actor,
    this.history = false,
    this.initialSessionId,
    this.onViewed,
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
    if (type == 'reject' || type == 'cancel') {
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
            status: preorderStatus(s['status']),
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
                if (s['reason'] != null)
                  RequestFact('Lý do', s['reason'].toString()),
                if (_expanded.contains(s['id'])) ...[
                  const Divider(height: 20),
                  RequestFact('Mã yêu cầu', s['id'].toString()),
                  if (s['createdAt'] != null)
                    RequestFact('Đã tạo', requestDate(s['createdAt'])),
                  if (s['details']?['notes'] != null)
                    RequestFact('Ghi chú', s['details']['notes'].toString()),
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
                        s['details']?['receivedAt'] == null)
                      FilledButton.tonal(
                        onPressed: _busy
                            ? null
                            : () => _act(s, 'confirmReceived'),
                        child: const Text('Đã lấy món'),
                      ),
                    if (s['providerId'] == widget.actor &&
                        s['status'] == 'ACCEPTED')
                      FilledButton.tonalIcon(
                        onPressed: _busy ? null : () => _act(s, 'ready'),
                        icon: const Icon(Icons.check, size: 18),
                        label: const Text('Món đã sẵn sàng'),
                      ),
                  ],
                ),
              ],
            ),
          ),
      ],
    );
  }
}

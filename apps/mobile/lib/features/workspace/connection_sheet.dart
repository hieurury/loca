import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/theme/app_layout.dart';
import 'workspace_api.dart';
import 'connection_feedback.dart';
import 'request_card.dart';

List<Json> rows(dynamic value) => (value as List? ?? [])
    .map((e) => Map<String, dynamic>.from(e as Map))
    .toList();
bool liveRequest(Json r) =>
    ['PENDING_ACCEPTANCE', 'PENDING_OFFERS', 'ACCEPTED'].contains(r['status']);
String requestStatus(String? status) => switch (status) {
  'PENDING_ACCEPTANCE' => 'Đang chờ phản hồi',
  'PENDING_OFFERS' => 'Đang tìm dịch vụ',
  'ACCEPTED' => 'Đã kết nối',
  'REJECTED' => 'Dịch vụ đã từ chối',
  'COMPLETED' => 'Đã gặp nhau',
  'CANCELLED' => 'Đã hủy',
  'EXPIRED' => 'Đã hết hạn',
  _ => 'Yêu cầu dịch vụ',
};

class ConnectionSheet extends StatefulWidget {
  final Json snapshot;
  final WorkspaceApi? api;
  final List<Json> localSessions;
  final Widget Function(String tab)? extraContent;
  final String actor;
  final String? initialRequestId;
  final bool busy;
  final bool viewingDetail;
  final String? error;
  final Future<void> Function()? onRefresh;
  final String? syncError;
  final String? routeSummary;
  final Future<void> Function(Json) act;
  final VoidCallback onCreate, onClose;
  final ValueChanged<Json> onFocus, onEdit;
  final ValueChanged<String>? onViewed;
  final bool sharing;
  final ValueChanged<bool> onShare;
  const ConnectionSheet({
    super.key,
    required this.snapshot,
    this.api,
    this.localSessions = const [],
    this.extraContent,
    required this.actor,
    this.initialRequestId,
    required this.busy,
    this.viewingDetail = false,
    this.error,
    this.onRefresh,
    this.syncError,
    this.routeSummary,
    required this.act,
    required this.onCreate,
    required this.onClose,
    required this.onFocus,
    this.onViewed,
    required this.onEdit,
    required this.sharing,
    required this.onShare,
  });
  @override
  State<ConnectionSheet> createState() => _ConnectionSheetState();
}

class _ConnectionSheetState extends State<ConnectionSheet> {
  String? _expanded;
  String? _tab;
  bool _refreshing = false;

  @override
  void initState() {
    super.initState();
    final id = widget.initialRequestId;
    if (id == null) return;
    final request = rows(widget.snapshot['requests'])
        .where((request) => request['id'] == id)
        .firstOrNull;
    if (request != null) {
      _tab = _group(request);
      _expanded = id;
    } else {
      final session = widget.localSessions
          .where((session) => session['id'] == id)
          .firstOrNull;
      if (session != null) _tab = localRequestGroup(session, widget.actor);
    }
  }

  void _toggleDetails(String id) {
    setState(() => _expanded = _expanded == id ? null : id);
    if (_expanded == id) widget.onViewed?.call(id);
  }

  Future<void> _refresh() async {
    setState(() => _refreshing = true);
    try {
      await widget.onRefresh?.call();
    } finally {
      if (mounted) setState(() => _refreshing = false);
    }
  }

  String _group(Json r) {
    if (!liveRequest(r)) return 'history';
    if (r['status'] == 'PENDING_OFFERS' && r['customerId'] == widget.actor) {
      return 'current';
    }
    return 'processing';
  }

  bool _mine(Json r, List<Json> services) =>
      r['customerId'] == widget.actor ||
      services.any((s) => s['id'] == r['serviceId'] && s['mine'] == true) ||
      rows(widget.snapshot['offers']).any(
        (o) =>
            o['requestId'] == r['id'] &&
            services.any((s) => s['id'] == o['serviceId'] && s['mine'] == true),
      );
  Future<void> _reason(Json r, String type) async {
    final controller = TextEditingController();
    final reason = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(type == 'reject' ? 'Lý do từ chối' : 'Lý do hủy kết nối'),
        content: TextField(
          controller: controller,
          autofocus: true,
          maxLength: 1000,
          maxLines: 3,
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
    // Dialog reverse animation can still reference its controller.
    if (reason != null) {
      await widget.act({
        'type': type,
        'requestId': r['id'],
        'reason': reason,
        if (type == 'cancel') 'expectedStatus': r['status'],
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context), snap = widget.snapshot;
    final services = rows(snap['services']),
        offers = rows(snap['offers']),
        types = rows(snap['serviceTypes']);
    final requests = rows(snap['requests'])
      ..sort((a, b) {
        final target = widget.initialRequestId;
        if (a['id'] == target && b['id'] != target) return -1;
        if (b['id'] == target && a['id'] != target) return 1;
        return (b['createdAt'] as num).compareTo(a['createdAt'] as num);
      });
    final owned = requests.where((r) => _mine(r, services)).toList();
    // Discovery remains separate from personal history; providers can still offer.
    final nearby = requests
        .where(
          (r) =>
              !_mine(r, services) &&
              r['status'] == 'PENDING_OFFERS' &&
              (r['eligibleServiceIds'] as List? ?? []).isNotEmpty,
        )
        .toList();
    int count(String group) =>
        owned.where((r) => _group(r) == group).length +
        (group == 'processing' ? nearby.length : 0) +
        widget.localSessions
            .where((s) => localRequestGroup(s, widget.actor) == group)
            .length;
    final tab =
        _tab ??
        (count('current') > 0
            ? 'current'
            : count('processing') > 0
            ? 'processing'
            : count('history') > 0
            ? 'history'
            : 'current');
    final visible = owned.where((r) => _group(r) == tab).toList();
    if (tab == 'processing') visible.addAll(nearby);
    final localFirst = widget.localSessions.any(
      (session) =>
          session['id'] == widget.initialRequestId &&
          localRequestGroup(session, widget.actor) == tab,
    );
    final extra = widget.extraContent?.call(tab);
    final showCreate =
        !visible.any((r) => r['id'] == _expanded) &&
        !widget.viewingDetail &&
        (tab == 'current' || count(tab) == 0);
    return LayoutBuilder(
      builder: (context, constraints) => SizedBox(
        key: const ValueKey('request-hub'),
        height: constraints.hasBoundedHeight
            ? constraints.maxHeight
            : MediaQuery.sizeOf(context).height * .5,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 8, 0),
              child: Row(
                children: [
                  Expanded(
                    child: Semantics(
                      header: true,
                      child: Text(
                        'Yêu cầu của tôi',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontSize: 20,
                        ),
                      ),
                    ),
                  ),
                  if (widget.onRefresh != null)
                    IconButton(
                      tooltip: 'Làm mới yêu cầu',
                      onPressed: _refreshing || widget.busy ? null : _refresh,
                      icon: _refreshing
                          ? const SizedBox.square(
                              dimension: 18,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(LucideIcons.refresh_cw, size: 20),
                    ),
                  IconButton(
                    tooltip: 'Đóng yêu cầu',
                    onPressed: widget.onClose,
                    icon: const Icon(LucideIcons.x, size: 20),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
              child: Container(
                decoration: BoxDecoration(
                  color: theme.colorScheme.surfaceContainerLow,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: theme.colorScheme.outline),
                ),
                padding: const EdgeInsets.all(4),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    for (final entry in const {
                      'current': 'Của tôi',
                      'processing': 'Đang xử lý',
                      'history': 'Lịch sử',
                    }.entries)
                      Expanded(
                        child: Semantics(
                          button: true,
                          excludeSemantics: true,
                          selected: tab == entry.key,
                          label: '${entry.value}, ${count(entry.key)} yêu cầu',
                          onTap: () => setState(() {
                            _tab = entry.key;
                            _expanded = null;
                          }),
                          child: Material(
                            color: tab == entry.key
                                ? theme.colorScheme.primaryContainer
                                : Colors.transparent,
                            borderRadius: BorderRadius.circular(8),
                            child: InkWell(
                              borderRadius: BorderRadius.circular(8),
                              onTap: () => setState(() {
                                _tab = entry.key;
                                _expanded = null;
                              }),
                              child: ConstrainedBox(
                                constraints: const BoxConstraints(
                                  minHeight: 56,
                                ),
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(
                                    vertical: 7,
                                    horizontal: 2,
                                  ),
                                  child: Column(
                                    children: [
                                      Text(
                                        entry.value,
                                        textAlign: TextAlign.center,
                                        style: theme.textTheme.labelMedium
                                            ?.copyWith(
                                              color: tab == entry.key
                                                  ? theme
                                                        .colorScheme
                                                        .onPrimaryContainer
                                                  : theme
                                                        .colorScheme
                                                        .onSurfaceVariant,
                                              fontWeight: tab == entry.key
                                                  ? FontWeight.w700
                                                  : FontWeight.w500,
                                            ),
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        '${count(entry.key)}',
                                        style: theme.textTheme.bodySmall,
                                      ),
                                    ],
                                  ),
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
            Expanded(
              child: SingleChildScrollView(
                key: ValueKey('request-list-$tab'),
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 4),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (widget.error != null || widget.syncError != null)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: Semantics(
                          liveRegion: true,
                          child: Text(
                            [
                              widget.error,
                              widget.syncError,
                            ].whereType<String>().join('\n'),
                            style: theme.textTheme.bodyMedium?.copyWith(
                              color: theme.colorScheme.error,
                            ),
                          ),
                        ),
                      ),
                    if (widget.routeSummary != null)
                      RequestFact('Tuyến đường', widget.routeSummary!),
                    if (localFirst && extra != null) extra,
                    if (tab == 'history' && widget.api != null)
                      TextButton(
                        onPressed: () => showDialog<void>(
                          context: context,
                          builder: (_) => FeedbackHistory(api: widget.api!),
                        ),
                        child: const Text('Theo dõi báo cáo'),
                      ),
                    if (count(tab) == 0)
                      Padding(
                        padding: const EdgeInsets.symmetric(
                          vertical: 32,
                          horizontal: 12,
                        ),
                        child: Column(
                          children: [
                            const Icon(LucideIcons.inbox, size: 28),
                            const SizedBox(height: 12),
                            Text(
                              'Chưa có yêu cầu trong mục này.',
                              textAlign: TextAlign.center,
                              style: theme.textTheme.bodyMedium,
                            ),
                            const SizedBox(height: 6),
                            Text(
                              tab == 'history'
                                  ? 'Các yêu cầu đã kết thúc sẽ xuất hiện ở đây.'
                                  : 'Bạn có thể tạo yêu cầu mới ở bên dưới.',
                              textAlign: TextAlign.center,
                              style: theme.textTheme.bodySmall,
                            ),
                          ],
                        ),
                      ),
                    for (final r in visible)
                      RequestCard(
                        key: ValueKey(r['id']),
                        title:
                            rows(snap['requestCategories'])
                                .where((c) => c['id'] == r['categoryId'])
                                .firstOrNull?['name'] ??
                            types
                                .where((t) => t['id'] == r['serviceTypeId'])
                                .firstOrNull?['name'] ??
                            'Dịch vụ',
                        status: requestStatus(r['status']),
                        terminal: !liveRequest(r),
                        icon: LucideIcons.handshake,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            if ((r['requirement'] ?? '').toString().isNotEmpty)
                              Padding(
                                padding: const EdgeInsets.symmetric(
                                  vertical: AppLayout.md,
                                ),
                                child: Text(
                                  r['requirement'],
                                  style: theme.textTheme.bodyLarge,
                                ),
                              ),
                            if (r['requestKind'] == 'ASSISTANCE')
                              const Padding(
                                padding: EdgeInsets.symmetric(vertical: 8),
                                child: Text(
                                  'Điểm đến hỗ trợ: chỗ khách yêu cầu.',
                                ),
                              ),
                            if (r['status'] == 'REJECTED')
                              Padding(
                                padding: const EdgeInsets.symmetric(
                                  vertical: AppLayout.md,
                                ),
                                child: Text(
                                  r['rejectionReason'] ??
                                      'Nhà cung cấp đã từ chối.',
                                ),
                              ),
                            if (r['status'] == 'COMPLETED' &&
                                widget.api != null)
                              ConnectionFeedback(
                                api: widget.api!,
                                kind: 'REQUEST',
                                id: r['id'],
                                customer: r['customerId'] == widget.actor,
                              ),
                            if (liveRequest(r)) ...[
                              TextButton.icon(
                                onPressed: () => widget.onFocus(r),
                                icon: const Icon(LucideIcons.map_pin),
                                label: const Text('Xem vị trí và tuyến đường'),
                              ),
                              if (r['status'] != 'ACCEPTED')
                                Text(
                                  'Còn ${((r['expiresAt'] as num) - ((snap['serverTime'] ?? DateTime.now().millisecondsSinceEpoch) as num)) ~/ 60000 + 1} phút',
                                  style: theme.textTheme.bodySmall,
                                ),
                              if (r['customerId'] == widget.actor) ...[
                                TextButton.icon(
                                  onPressed: () =>
                                      _toggleDetails(r['id'] as String),
                                  icon: const Icon(LucideIcons.list),
                                  label: Text(
                                    'Danh sách phản hồi (${offers.where((o) => o['requestId'] == r['id'] && o['status'] == 'PENDING').length})',
                                  ),
                                ),
                                if (_expanded == r['id'])
                                  for (final o in offers.where(
                                    (o) =>
                                        o['requestId'] == r['id'] &&
                                        o['status'] == 'PENDING',
                                  ))
                                    ListTile(
                                      contentPadding: EdgeInsets.zero,
                                      title: Text(
                                        services
                                                .where(
                                                  (s) =>
                                                      s['id'] == o['serviceId'],
                                                )
                                                .firstOrNull?['name'] ??
                                            'Dịch vụ',
                                      ),
                                      trailing: FilledButton(
                                        onPressed: widget.busy
                                            ? null
                                            : () => widget.act({
                                                'type': 'select',
                                                'offerId': o['id'],
                                              }),
                                        child: const Text('Chọn'),
                                      ),
                                    ),
                                Wrap(
                                  spacing: AppLayout.sm,
                                  children: [
                                    OutlinedButton(
                                      onPressed: widget.busy
                                          ? null
                                          : () {
                                              if (r['status'] == 'ACCEPTED') {
                                                _reason(r, 'cancel');
                                              } else {
                                                widget.act({
                                                  'type': 'cancel',
                                                  'requestId': r['id'],
                                                  'expectedStatus': r['status'],
                                                });
                                              }
                                            },
                                      child: const Text('Hủy yêu cầu'),
                                    ),
                                    if (r['status'] == 'PENDING_OFFERS')
                                      FilledButton.tonal(
                                        onPressed: widget.busy
                                            ? null
                                            : () => widget.onEdit(r),
                                        child: const Text('Chỉnh sửa'),
                                      ),
                                  ],
                                ),
                              ] else ...[
                                if (r['status'] == 'PENDING_ACCEPTANCE')
                                  Wrap(
                                    spacing: AppLayout.sm,
                                    children: [
                                      FilledButton(
                                        onPressed: widget.busy
                                            ? null
                                            : () => widget.act({
                                                'type': 'accept',
                                                'requestId': r['id'],
                                              }),
                                        child: const Text('Tiếp nhận'),
                                      ),
                                      OutlinedButton(
                                        onPressed: widget.busy
                                            ? null
                                            : () => _reason(r, 'reject'),
                                        child: const Text('Từ chối'),
                                      ),
                                    ],
                                  ),
                                if (r['status'] == 'PENDING_OFFERS')
                                  for (final s in services.where(
                                    (s) =>
                                        s['mine'] == true &&
                                        (r['eligibleServiceIds'] as List? ?? [])
                                            .contains(s['id']),
                                  ))
                                    Builder(
                                      builder: (context) {
                                        final offer = offers
                                            .where(
                                              (o) =>
                                                  o['requestId'] == r['id'] &&
                                                  o['serviceId'] == s['id'] &&
                                                  o['status'] == 'PENDING',
                                            )
                                            .firstOrNull;
                                        return FilledButton(
                                          onPressed: widget.busy
                                              ? null
                                              : () => widget.act(
                                                  offer == null
                                                      ? {
                                                          'type': 'offer',
                                                          'requestId': r['id'],
                                                          'serviceId': s['id'],
                                                        }
                                                      : {
                                                          'type':
                                                              'withdrawOffer',
                                                          'offerId':
                                                              offer['id'],
                                                        },
                                                ),
                                          child: Text(
                                            offer == null
                                                ? 'Gửi đề nghị'
                                                : 'Rút đề nghị',
                                          ),
                                        );
                                      },
                                    ),
                                if (r['status'] == 'ACCEPTED')
                                  OutlinedButton(
                                    onPressed: widget.busy
                                        ? null
                                        : () => _reason(r, 'cancel'),
                                    child: const Text('Hủy kết nối'),
                                  ),
                              ],
                              if (r['status'] == 'ACCEPTED') ...[
                                if (r['progress'] != null)
                                  Padding(
                                    padding: const EdgeInsets.symmetric(
                                      vertical: 8,
                                    ),
                                    child: Text(
                                      r['progress'] == 'READY'
                                          ? 'Dịch vụ đã sẵn sàng'
                                          : r['requestKind'] == 'ASSISTANCE'
                                          ? 'Người hỗ trợ đã đến chỗ khách'
                                          : 'Dịch vụ đã đến điểm hẹn',
                                      style: theme.textTheme.titleMedium,
                                    ),
                                  ),
                                if (r['customerId'] != widget.actor &&
                                    r['progress'] == null)
                                  OutlinedButton(
                                    onPressed: widget.busy
                                        ? null
                                        : () => widget.act({
                                            'type': 'progress',
                                            'requestId': r['id'],
                                            'progress':
                                                rows(
                                                  snap['requestCategories'],
                                                ).any(
                                                  (c) =>
                                                      c['id'] ==
                                                          r['categoryId'] &&
                                                      c['slug'] == 'an-uong',
                                                )
                                                ? 'READY'
                                                : 'ARRIVED',
                                            'expectedStatus': 'ACCEPTED',
                                          }),
                                    child: Text(
                                      r['requestKind'] == 'ASSISTANCE'
                                          ? 'Đã đến chỗ khách'
                                          : 'Thông báo đã sẵn sàng',
                                    ),
                                  ),
                                if (r['categoryId'] == null)
                                  SwitchListTile(
                                    contentPadding: EdgeInsets.zero,
                                    title: const Text(
                                      'Chia sẻ vị trí trực tiếp',
                                    ),
                                    value: widget.sharing,
                                    onChanged: widget.busy
                                        ? null
                                        : widget.onShare,
                                  ),
                                Builder(
                                  builder: (context) {
                                    final booking = rows(snap['bookings'])
                                        .where((b) => b['requestId'] == r['id'])
                                        .firstOrNull;
                                    final confirmed =
                                        booking?[r['customerId'] == widget.actor
                                            ? 'customerConfirmedAt'
                                            : 'providerConfirmedAt'] !=
                                        null;
                                    return FilledButton.icon(
                                      onPressed: widget.busy || confirmed
                                          ? null
                                          : () => widget.act({
                                              'type': 'confirm',
                                              'requestId': r['id'],
                                            }),
                                      icon: const Icon(LucideIcons.check),
                                      label: Text(
                                        confirmed
                                            ? 'Đã xác nhận · Chờ bên còn lại'
                                            : 'Xác nhận đã gặp nhau',
                                      ),
                                    );
                                  },
                                ),
                              ],
                            ],

                            if (!liveRequest(r)) ...[
                              TextButton.icon(
                                onPressed: () =>
                                    _toggleDetails(r['id'] as String),
                                icon: Icon(
                                  _expanded == r['id']
                                      ? LucideIcons.chevron_up
                                      : LucideIcons.chevron_down,
                                  size: 18,
                                ),
                                label: Text(
                                  _expanded == r['id']
                                      ? 'Thu gọn chi tiết'
                                      : 'Xem chi tiết',
                                ),
                              ),
                              if (_expanded == r['id'])
                                RequestFact(
                                  'Đã tạo',
                                  requestDate(r['createdAt']),
                                ),
                            ],
                          ],
                        ),
                      ),
                    if (!localFirst && extra != null) extra,
                  ],
                ),
              ),
            ),
            if (showCreate)
              Container(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
                decoration: BoxDecoration(
                  border: Border(
                    top: BorderSide(color: theme.colorScheme.outline),
                  ),
                ),
                child: FilledButton.icon(
                  key: const ValueKey('create-request-footer'),
                  style: FilledButton.styleFrom(
                    minimumSize: const Size.fromHeight(48),
                  ),
                  onPressed: widget.busy ? null : widget.onCreate,
                  icon: const Icon(LucideIcons.plus, size: 20),
                  label: const Text('Tạo yêu cầu mới'),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

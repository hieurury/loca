import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/theme/app_layout.dart';
import 'workspace_api.dart';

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
  final String actor;
  final bool busy;
  final String? error;
  final String? routeSummary;
  final Future<void> Function(Json) act;
  final VoidCallback onCreate, onClose;
  final ValueChanged<Json> onFocus, onEdit;
  final bool sharing;
  final ValueChanged<bool> onShare;
  const ConnectionSheet({
    super.key,
    required this.snapshot,
    required this.actor,
    required this.busy,
    this.error,
    this.routeSummary,
    required this.act,
    required this.onCreate,
    required this.onClose,
    required this.onFocus,
    required this.onEdit,
    required this.sharing,
    required this.onShare,
  });
  @override
  State<ConnectionSheet> createState() => _ConnectionSheetState();
}

class _ConnectionSheetState extends State<ConnectionSheet> {
  String? _expanded;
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
    final requests = rows(
      snap['requests'],
    )..sort((a, b) => (b['createdAt'] as num).compareTo(a['createdAt'] as num));
    final visible = requests
        .where((r) => liveRequest(r) || r['status'] == 'REJECTED')
        .toList();
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: Text('Yêu cầu dịch vụ', style: theme.textTheme.titleLarge),
            ),
            IconButton(
              tooltip: 'Đóng yêu cầu',
              onPressed: widget.onClose,
              icon: const Icon(LucideIcons.x),
            ),
          ],
        ),
        if (widget.routeSummary != null)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: AppLayout.sm),
            child: Text(
              widget.routeSummary!,
              style: theme.textTheme.titleLarge,
            ),
          ),
        if (widget.error != null)
          Text(widget.error!, style: TextStyle(color: theme.colorScheme.error)),
        if (visible.isEmpty) ...[
          const Padding(
            padding: EdgeInsets.symmetric(vertical: AppLayout.xl),
            child: Text('Chưa có yêu cầu đang chờ.'),
          ),
          FilledButton.icon(
            onPressed: widget.busy ? null : widget.onCreate,
            icon: const Icon(LucideIcons.plus),
            label: const Text('Tạo yêu cầu'),
          ),
        ],
        for (final r in visible) ...[
          const Divider(height: AppLayout.xl),
          Text(
            requestStatus(r['status']),
            style: theme.textTheme.labelLarge?.copyWith(
              color: theme.colorScheme.primary,
            ),
          ),
          const SizedBox(height: AppLayout.sm),
          Text(
            types
                    .where((t) => t['id'] == r['serviceTypeId'])
                    .firstOrNull?['name'] ??
                'Dịch vụ',
            style: theme.textTheme.titleLarge,
          ),
          if ((r['requirement'] ?? '').toString().isNotEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: AppLayout.md),
              child: Text(r['requirement'], style: theme.textTheme.bodyLarge),
            ),
          if (r['status'] == 'REJECTED')
            Padding(
              padding: const EdgeInsets.symmetric(vertical: AppLayout.md),
              child: Text(r['rejectionReason'] ?? 'Nhà cung cấp đã từ chối.'),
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
                onPressed: () => setState(
                  () => _expanded = _expanded == r['id'] ? null : r['id'],
                ),
                icon: const Icon(LucideIcons.list),
                label: Text(
                  'Danh sách phản hồi (${offers.where((o) => o['requestId'] == r['id'] && o['status'] == 'PENDING').length})',
                ),
              ),
              if (_expanded == r['id'])
                for (final o in offers.where(
                  (o) => o['requestId'] == r['id'] && o['status'] == 'PENDING',
                ))
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(
                      services
                              .where((s) => s['id'] == o['serviceId'])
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
                      onPressed: widget.busy ? null : () => widget.onEdit(r),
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
                      (r['eligibleServiceIds'] as List? ?? []).contains(
                        s['id'],
                      ),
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
                                        'type': 'withdrawOffer',
                                        'offerId': offer['id'],
                                      },
                              ),
                        child: Text(
                          offer == null ? 'Gửi đề nghị' : 'Rút đề nghị',
                        ),
                      );
                    },
                  ),
              if (r['status'] == 'ACCEPTED')
                OutlinedButton(
                  onPressed: widget.busy ? null : () => _reason(r, 'cancel'),
                  child: const Text('Hủy kết nối'),
                ),
            ],
            if (r['status'] == 'ACCEPTED') ...[
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Chia sẻ vị trí trực tiếp'),
                value: widget.sharing,
                onChanged: widget.busy ? null : widget.onShare,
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
        ],
        if (visible.isNotEmpty && !visible.any(liveRequest))
          Padding(
            padding: const EdgeInsets.only(top: AppLayout.lg),
            child: FilledButton.icon(
              onPressed: widget.busy ? null : widget.onCreate,
              icon: const Icon(LucideIcons.plus),
              label: const Text('Tạo yêu cầu mới'),
            ),
          ),
      ],
    );
  }
}

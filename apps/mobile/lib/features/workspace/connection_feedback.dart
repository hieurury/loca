import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';

import 'connection_sheet.dart' show rows;
import '../../core/services/mobile_error.dart';
import 'workspace_api.dart';

import 'feedback_file_picker.dart';
import 'booking_push_client.dart';

class ConnectionFeedback extends StatefulWidget {
  final WorkspaceApi api;
  final String kind, id;
  final bool customer;
  const ConnectionFeedback({
    super.key,
    required this.api,
    required this.kind,
    required this.id,
    required this.customer,
  });

  @override
  State<ConnectionFeedback> createState() => _ConnectionFeedbackState();
}

class _ConnectionFeedbackState extends State<ConnectionFeedback> {
  bool _tracked = false, _reported = false;
  int _generation = 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant ConnectionFeedback oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.id != widget.id || oldWidget.kind != widget.kind) {
      _tracked = false;
      _reported = false;
      _load();
    }
  }

  Future<void> _load() async {
    final generation = ++_generation;
    try {
      final form = await widget.api.call(
        '/feedback/forms/${widget.kind}/${widget.id}',
      );
      if (!mounted || generation != _generation) return;
      setState(() {
        _tracked = form['canTrackReport'] == true;
        _reported = form['canReport'] == false;
      });
    } catch (_) {
      // The form displays a request error when opened.
    }
  }

  Future<void> _open(bool review) async {
    final generation = _generation;
    final sent = await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (_) => _FeedbackDialog(
        api: widget.api,
        kind: widget.kind,
        id: widget.id,
        review: review,
      ),
    );
    if (sent != true || !mounted || generation != _generation) return;
    if (!review) {
      _generation++;
      setState(() {
        _reported = true;
        _tracked = true;
      });
    }
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          review ? 'Đánh giá đã được đăng.' : 'Đã gửi báo cáo để xem xét.',
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      if (widget.customer)
        FilledButton(
          onPressed: () => _open(true),
          child: const Text('Đánh giá'),
        ),
      if (!_reported)
        FilledButton.tonal(
          onPressed: () => _open(false),
          child: const Text('Báo cáo'),
        ),
      if (_tracked)
        FilledButton.tonal(
          onPressed: () => showDialog<void>(
            context: context,
            builder: (_) => FeedbackHistory(
              api: widget.api,
              sourceId: widget.id,
              kind: widget.kind,
            ),
          ),
          child: const Text('Theo dõi báo cáo'),
        ),
    ],
  );
}

class _FeedbackDialog extends StatefulWidget {
  final WorkspaceApi api;
  final String kind, id;
  final bool review;
  const _FeedbackDialog({
    required this.api,
    required this.kind,
    required this.id,
    required this.review,
  });

  @override
  State<_FeedbackDialog> createState() => _FeedbackDialogState();
}

class _FeedbackDialogState extends State<_FeedbackDialog> {
  final _text = TextEditingController();
  Json? _form;
  List<Json> _targets = [];
  String? _target, _reason, _error, _payload;
  String? _key;
  bool _loading = true, _busy = false;
  int _stars = 0;
  List<String> _existingMedia = [];
  bool _reviewHidden = false;
  final _files = <(String, Uint8List, String?)>[];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final form = Map<String, dynamic>.from(
        await widget.api.call('/feedback/forms/${widget.kind}/${widget.id}')
            as Map,
      );
      if (!mounted) return;
      setState(() {
        _form = form;
        _targets = rows(form['targets']);
        _target = _targets.firstOrNull?['target'];
        if (widget.review && form['review'] is Map) {
          final previous = form['review'] as Map;
          _stars = previous['rating'] as int;
          _text.text = previous['comment'] as String;
          _existingMedia = [
            for (final item in (previous['media'] as List? ?? const []))
              if (item != null) item.toString(),
          ];
          _reviewHidden = previous['hidden'] == true;
        }
      });
    } catch (e) {
      if (mounted) {
        setState(
          () => _error = mobileErrorMessage(
            e,
            fallback: 'Chưa thể gửi phản hồi. Vui lòng thử lại.',
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _pick() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final file = await pickFeedbackFile();
      if (!mounted || file == null) return;
      setState(() => _files.add((file.$1, file.$2, null)));
    } catch (_) {
      if (mounted) {
        setState(
          () =>
              _error = 'Không mở được tệp. Hãy chọn ảnh hoặc MP4 tối đa 15 MB.',
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _send() async {
    if (_busy || _form == null) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final media = <String>[];
      for (var i = 0; i < _files.length; i++) {
        final (name, bytes, saved) = _files[i];
        final reference =
            saved ??
            await widget.api.uploadFeedback(
              name,
              bytes,
              widget.review ? 'review' : 'report',
            );
        if (!mounted) return;
        _files[i] = (name, bytes, reference);
        media.add(reference);
      }
      final mergedReviewMedia = widget.review
          ? [..._existingMedia, ...media]
          : media;
      final local = widget.kind == 'CONNECTION' && !widget.review;
      final path = widget.review
          ? '/feedback/reviews'
          : local
          ? '/service-connections/reports'
          : '/feedback/reports';
      final body = <String, dynamic>{
        if (local) ...{
          'sessionId': widget.id,
          'subjectId': _form!['subjectId'],
        } else ...{
          'sourceKind': widget.kind,
          'sourceId': widget.id,
        },
        if (widget.review) ...{
          'rating': _stars,
          'comment': _text.text.trim(),
          if (_form!['review'] != null || mergedReviewMedia.isNotEmpty)
            'media': mergedReviewMedia,
        } else ...{
          'target': _target,
          'reason': _reason,
          'statement': _text.text.trim(),
          'evidence': media,
        },
      };
      final payload = jsonEncode(body);
      if (payload != _payload) {
        _payload = payload;
        _key = WorkspaceApi.commandKey();
      }
      await widget.api.call(path, method: 'POST', body: body, key: _key);
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(
          () => _error = mobileErrorMessage(
            e,
            fallback: 'Chưa thể cập nhật phản hồi. Vui lòng thử lại.',
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final review = widget.review;
    final options = rows(
      _targets
          .where((item) => item['target'] == _target)
          .firstOrNull?['reasons'],
    );
    final available = _form?[review ? 'canReview' : 'canReport'] == true;
    final valid = review
        ? _stars > 0
        : _reason != null &&
              (_reason != 'OTHER' || _text.text.trim().length >= 10);
    return PopScope(
      canPop: !_busy,
      child: AlertDialog(
        scrollable: true,
        title: Text(
          review
              ? (_form?['review'] == null ? 'Đánh giá dịch vụ' : 'Sửa đánh giá')
              : 'Báo cáo kết nối',
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (review && _reviewHidden)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: Text(
                  'Đánh giá hiện đang bị quản trị viên ẩn khỏi hiển thị công khai.',
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              ),
            if (_loading) const LinearProgressIndicator(),
            if (_form != null)
              Text(
                (review || _target == 'SERVICE'
                        ? _form!['serviceName']
                        : _form!['subjectName'])
                    .toString(),
              ),
            if (_form != null && !available)
              Text(
                review
                    ? 'Bạn không có quyền đánh giá dịch vụ này.'
                    : 'Bạn đã gửi báo cáo cho phiên này.',
              ),
            if (available) ...[
              if (review) ...[
                const Text('Số sao *'),
                Wrap(
                  children: [
                    for (var n = 1; n <= 5; n++)
                      IconButton(
                        tooltip: '$n sao',
                        isSelected: _stars == n,
                        onPressed: _busy
                            ? null
                            : () => setState(() => _stars = n),
                        icon: Icon(
                          n <= _stars ? Icons.star : Icons.star_border,
                        ),
                      ),
                  ],
                ),
              ] else ...[
                Text(
                  _target == 'SERVICE'
                      ? 'Đối tượng · Dịch vụ'
                      : 'Đối tượng · Người dùng',
                ),
                DropdownButtonFormField<String>(
                  key: ValueKey(_target),
                  initialValue: _reason,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Lý do *'),
                  items: options
                      .map(
                        (r) => DropdownMenuItem<String>(
                          value: r['code'],
                          child: Text(
                            r['label'],
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      )
                      .toList(),
                  onChanged: _busy
                      ? null
                      : (value) => setState(() => _reason = value),
                ),
              ],
              TextField(
                controller: _text,
                enabled: !_busy,
                onChanged: (_) => setState(() {}),
                minLines: 2,
                maxLines: 4,
                maxLength: review ? 2000 : 5000,
                decoration: InputDecoration(
                  labelText: review
                      ? 'Bình luận'
                      : _reason == 'OTHER'
                      ? 'Mô tả vấn đề *'
                      : 'Thông tin bổ sung',
                ),
              ),
              TextButton.icon(
                onPressed: _busy || _files.length >= 3 ? null : _pick,
                icon: const Icon(Icons.attach_file),
                label: const Text('Thêm ảnh hoặc video'),
              ),
              for (var i = 0; i < _files.length; i++)
                ListTile(
                  title: Text(_files[i].$1, overflow: TextOverflow.ellipsis),
                  trailing: IconButton(
                    tooltip: 'Bỏ tệp',
                    onPressed: _busy
                        ? null
                        : () => setState(() => _files.removeAt(i)),
                    icon: const Icon(Icons.close),
                  ),
                ),
            ],
            if (_error != null)
              Semantics(liveRegion: true, child: Text(_error!)),
          ],
        ),
        actions: [
          TextButton(
            onPressed: _busy ? null : () => Navigator.pop(context),
            child: const Text('Đóng'),
          ),
          if (available)
            FilledButton(
              onPressed: valid && !_busy ? _send : null,
              child: Text(
                _busy
                    ? 'Đang xử lý…'
                    : review
                    ? (_form?['review'] == null
                          ? 'Đăng đánh giá'
                          : 'Lưu thay đổi')
                    : 'Gửi báo cáo',
              ),
            ),
        ],
      ),
    );
  }
}

class FeedbackHistory extends StatefulWidget {
  final WorkspaceApi api;
  final String? sourceId, kind;
  const FeedbackHistory({
    super.key,
    required this.api,
    this.sourceId,
    this.kind,
  });
  @override
  State<FeedbackHistory> createState() => _FeedbackHistoryState();
}

class _FeedbackHistoryState extends State<FeedbackHistory> {
  List<Json> _items = [];
  List<Json> _tourismReports = [];
  bool _loading = true;
  String? _error;
  String? _notice;

  @override
  void initState() {
    super.initState();
    unawaited(_refresh());
  }

  Future<void> _refresh() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final loaded = await _load();
      if (!mounted) return;
      setState(() {
        _items = loaded.$1;
        _tourismReports = loaded.$2;
        _error = null;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = mobileErrorMessage(
          e,
          fallback: 'Chưa thể tải báo cáo. Vui lòng thử lại.',
        );
      });
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<(List<Json>, List<Json>)> _load() async {
    final query = widget.sourceId == null
        ? ''
        : '?sourceId=${widget.sourceId}&sourceKind=${widget.kind}';
    final localQuery = widget.sourceId == null
        ? ''
        : '?sessionId=${widget.sourceId}';
    final direct = widget.kind == 'CONNECTION'
        ? <Json>[]
        : rows(
            (await widget.api.call('/feedback/mine$query') as Map)['reports'],
          );
    final local = widget.kind == 'REQUEST'
        ? <Json>[]
        : rows(
            (await widget.api.call(
              '/service-connections/reports/mine$localQuery',
            ) as Map)['reports'],
          );
    var tourism = <Json>[];
    if (widget.sourceId == null) {
      try {
        final tr = await widget.api.call('/tourism/reports/mine');
        if (tr is List) {
          tourism = rows(tr);
        } else if (tr is Map) {
          tourism = rows(tr['data'] ?? tr['reports']);
        }
      } catch (_) {}
    }
    final reports = [...direct, ...local]
        .where(
          (r) => widget.sourceId == null || r['sessionId'] == widget.sourceId,
        )
        .toList();
    final actor = widget.api.user?['id'];
    if (mounted && actor is String) {
      for (final report in reports) {
        final id = report['sessionId'];
        if (id is String) {
          final destination = direct.contains(report)
              ? 'feedback_request'
              : 'feedback_connection';
          unawaited(BookingPushClient.markViewed(actor, destination, id));
        }
      }
    }
    return (reports, tourism);
  }

  Future<void> _respond(Json report, {required bool appeal}) async {
    final label = appeal ? 'Kháng cáo' : 'Giải trình';
    var draft = '';
    final statement = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(label),
        content: TextField(
          autofocus: true,
          minLines: 2,
          maxLines: 4,
          maxLength: 5000,
          onChanged: (value) => draft = value,
          decoration: InputDecoration(
            labelText: 'Nội dung ${label.toLowerCase()} *',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Quay lại'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, draft.trim()),
            child: const Text('Gửi'),
          ),
        ],
      ),
    );
    if (statement == null || !mounted) return;
    if (statement.length < 10) {
      setState(() => _error = 'Nội dung cần ít nhất 10 ký tự.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final root = report['sourceKind'] == null
          ? 'service-connections'
          : 'feedback';
      await widget.api.call(
        '/$root/reports/${report['id']}/actions',
        method: 'POST',
        key: WorkspaceApi.commandKey(),
        body: {
          'type': appeal ? 'appeal' : 'respond',
          'expectedVersion': report['version'],
          'statement': statement,
        },
      );
      if (mounted) {
        setState(
          () => _notice = appeal ? 'Đã gửi kháng cáo.' : 'Đã gửi giải trình.',
        );
      }
      await _refresh();
    } catch (e) {
      if (mounted) {
        setState(() {
          _loading = false;
          _error = mobileErrorMessage(
            e,
            fallback: 'Chưa gửi được phản hồi. Vui lòng thử lại.',
          );
        });
      }
    }
  }

  String _formatDate(dynamic value) {
    final dt = DateTime.tryParse(value?.toString() ?? '')?.toLocal();
    if (dt == null) return '';
    String two(int v) => v.toString().padLeft(2, '0');
    return '${two(dt.day)}/${two(dt.month)}/${dt.year} ${two(dt.hour)}:${two(dt.minute)}';
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    scrollable: true,
    title: const Text('Theo dõi báo cáo'),
    content: Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_loading) const LinearProgressIndicator(),
        if (_error != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text(
              _error!,
              style: TextStyle(color: Theme.of(context).colorScheme.error),
            ),
          ),
        if (_notice != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Semantics(liveRegion: true, child: Text(_notice!)),
          ),
        if (!_loading && _items.isEmpty && _tourismReports.isEmpty && _error == null)
          const Text('Chưa có báo cáo để hiển thị.'),
        for (final report in _items) ...[
          if ((report['serviceName'] ?? '').toString().isNotEmpty)
            Text(
              report['serviceName'].toString(),
              style: Theme.of(context).textTheme.labelMedium,
            ),
          Text(
            (report['reasonLabel'] ?? 'Báo cáo kết nối').toString(),
            style: Theme.of(context).textTheme.titleSmall,
          ),
          if (_formatDate(report['createdAt']).isNotEmpty)
            Text(
              _formatDate(report['createdAt']),
              style: Theme.of(context).textTheme.bodySmall,
            ),
          if ((report['statement'] ?? '').toString().isNotEmpty)
            Text(report['statement'].toString()),
          if (report['evidence'] is List && (report['evidence'] as List).isNotEmpty)
            Text(
              'Bằng chứng đính kèm: ${(report['evidence'] as List).length} tệp',
              style: Theme.of(context).textTheme.bodySmall,
            ),
          if (report['status'] == 'DECIDED')
            const Text('Admin đã ra quyết định.'),
          if (report['status'] == 'CLOSED')
            const Text('Đã có quyết định cuối cùng.'),
          if (report['status'] == 'OPEN')
            const Text('Đang chờ quản trị viên xem xét.'),
          if (report['status'] == 'APPEALED')
            const Text('Đang chờ xem xét lại / kháng cáo.'),
          for (final item in rows(report['history'])) ...[
            Text(switch (item['outcome']) {
              'SUBSTANTIATED' => 'Có căn cứ',
              'UNSUBSTANTIATED' => 'Không có căn cứ',
              'INSUFFICIENT_EVIDENCE' => 'Chưa đủ căn cứ',
              _ => item['type'] == 'appeal' ? 'Kháng cáo' : 'Giải trình',
            }),
            if (_formatDate(item['at']).isNotEmpty)
              Text(
                _formatDate(item['at']),
                style: Theme.of(context).textTheme.bodySmall,
              ),
            Text(item['statement'].toString()),
            if (item['sanction'] != null)
              Text('Biện pháp xử lý · ${item['sanction']}'),
          ],
          if (report['status'] == 'DECIDED' &&
              report['subjectId'] == widget.api.user?['id']) ...[
            if (!rows(report['history'])
                .any((entry) => entry['type'] == 'respond'))
              TextButton(
                onPressed: () => _respond(report, appeal: false),
                child: const Text('Giải trình'),
              ),
            TextButton(
              onPressed: () => _respond(report, appeal: true),
              child: const Text('Kháng cáo'),
            ),
          ],
          const Divider(),
        ],
        if (_tourismReports.isNotEmpty) ...[
          Padding(
            padding: const EdgeInsets.only(top: 8, bottom: 4),
            child: Text(
              'Báo cáo địa điểm du lịch (${_tourismReports.length})',
              style: Theme.of(context).textTheme.titleSmall,
            ),
          ),
          for (final tr in _tourismReports) ...[
            Text(
              (tr['placeName'] ?? (tr['place'] is Map ? (tr['place'] as Map)['name'] : null) ?? 'Địa điểm du lịch')
                  .toString(),
              style: Theme.of(context).textTheme.titleSmall,
            ),
            if (_formatDate(tr['createdAt']).isNotEmpty)
              Text(
                _formatDate(tr['createdAt']),
                style: Theme.of(context).textTheme.bodySmall,
              ),
            if ((tr['description'] ?? '').toString().isNotEmpty)
              Text(tr['description'].toString()),
            Text(
              tr['status'] == 'RESOLVED'
                  ? 'Đã xử lý'
                  : tr['status'] == 'REJECTED'
                  ? 'Từ chối'
                  : 'Đang xem xét',
              style: Theme.of(context).textTheme.bodySmall,
            ),
            const Divider(),
          ],
        ],
      ],
    ),
    actions: [
      TextButton(
        onPressed: _loading ? null : _refresh,
        child: const Text('Làm mới'),
      ),
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Đóng'),
      ),
    ],
  );
}

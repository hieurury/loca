import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'connection_sheet.dart' show rows;
import 'detail_sections.dart';
import 'feedback_file_picker.dart';
import '../../core/services/mobile_error.dart';
import 'workspace_api.dart';

String reviewSummaryLabel(Json summary) {
  final count = summary['count'] as num? ?? 0;
  if (count == 0) return 'Chưa có đánh giá';
  final average = summary['average'] as num? ?? 0;
  return '${average.toStringAsFixed(1).replaceAll('.', ',')} / 5 sao · $count đánh giá';
}

class ServiceReviews extends StatefulWidget {
  final WorkspaceApi api;
  final String serviceId;
  final bool owner;
  final Future<bool> Function()? login;
  const ServiceReviews({
    super.key,
    required this.api,
    required this.serviceId,
    this.owner = false,
    this.login,
  });
  @override
  State<ServiceReviews> createState() => _ServiceReviewsState();
}

class _ServiceReviewsState extends State<ServiceReviews> {
  int _page = 1;
  late Future<Json> _data = _load();

  Future<Json> _load() async {
    final data = Map<String, dynamic>.from(
      await widget.api.call(
        '/feedback/services/${widget.serviceId}/reviews?page=$_page&limit=5',
      ) as Map,
    );
    if (data['directReviewEnabled'] == true &&
        widget.api.authenticated &&
        !widget.owner) {
      try {
        final own = await _ownReview();
        if (own?['isOwner'] == true) {
          data['directReviewEnabled'] = false;
        } else {
          data['ownReview'] = own?['review'];
        }
      } catch (_) {
        // Không xóa danh sách đánh giá công khai khi tải "Đánh giá của tôi" gặp lỗi (KT52d).
      }
    }
    return data;
  }

  Future<Json?> _ownReview() async {
    final data = await widget.api.call(
      '/feedback/services/${widget.serviceId}/reviews/mine',
    ) as Map;
    final review = data['review'];
    return {
      'isOwner': data['isOwner'] == true,
      'review': review is Map ? Map<String, dynamic>.from(review) : null,
    };
  }

  void _turn(int page) => setState(() {
    _page = page;
    _data = _load();
  });

  @override
  Widget build(BuildContext context) => FutureBuilder(
    future: _data,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const LinearProgressIndicator();
      }
      if (snapshot.hasError) {
        final cs = Theme.of(context).colorScheme;
        return Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: cs.errorContainer,
            borderRadius: BorderRadius.circular(12),
          ),
          child: Column(
            children: [
              Text(
                'Chưa tải được đánh giá.',
                style: TextStyle(color: cs.onErrorContainer),
              ),
              TextButton(
                onPressed: () => _turn(_page),
                child: const Text('Thử lại'),
              ),
            ],
          ),
        );
      }
      final data = snapshot.data!;
      final summary = Map<String, dynamic>.from(data['summary'] as Map);
      final total = summary['count'] as num;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const SizedBox(height: 12),
          DetailSection(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Wrap(
                  crossAxisAlignment: WrapCrossAlignment.center,
                  spacing: 10,
                  runSpacing: 6,
                  children: [
                    _RatingStars(
                      rating: (summary['average'] as num?)?.round() ?? 0,
                    ),
                    Text(
                      reviewSummaryLabel(summary),
                      style: Theme.of(context).textTheme.titleSmall,
                    ),
                  ],
                ),
                if (data['directReviewEnabled'] == true &&
                    !widget.owner &&
                    (widget.api.authenticated || widget.login != null)) ...[
                  const SizedBox(height: 10),
                  FilledButton.icon(
                    onPressed: _write,
                    icon: const Icon(Icons.rate_review_outlined, size: 18),
                    label: Text(
                      data['ownReview'] == null
                          ? 'Viết đánh giá'
                          : 'Sửa đánh giá',
                    ),
                  ),
                ],
              ],
            ),
          ),
          for (final review in rows(data['reviews'])) ...[
            const SizedBox(height: 10),
            _ReviewEntry(
              review: review,
              baseUrl: widget.api.baseUrl,
              onMedia: (id) => _showMedia(context, id),
            ),
          ],
          if (total > 5)
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                TextButton(
                  onPressed: _page > 1 ? () => _turn(_page - 1) : null,
                  child: const Text('Trước'),
                ),
                Text('Trang $_page'),
                TextButton(
                  onPressed: _page * 5 < total ? () => _turn(_page + 1) : null,
                  child: const Text('Tiếp'),
                ),
              ],
            ),
        ],
      );
    },
  );

  Future<void> _write() async {
    if (!widget.api.authenticated && await widget.login?.call() != true) return;
    if (!mounted) return;
    Json? previous;
    try {
      previous = await _ownReview();
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              mobileErrorMessage(
                error,
                fallback: 'Chưa gửi được đánh giá. Vui lòng thử lại.',
              ),
            ),
          ),
        );
      }
      return;
    }
    if (!mounted) return;
    final posted = await showDialog<bool>(
      context: context,
      builder: (context) => _ServiceReviewForm(
        api: widget.api,
        serviceId: widget.serviceId,
        previous: previous,
      ),
    );
    if (mounted && posted == true) {
      _turn(1);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            previous == null ? 'Đánh giá đã được đăng.' : 'Đã lưu thay đổi.',
          ),
        ),
      );
    }
  }

  Future<void> _showMedia(BuildContext context, String id) async {
    final url = Uri.parse('${widget.api.baseUrl}/feedback/media/$id');
    final file = widget.api.client.get(url);
    await showDialog<void>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Tệp đánh giá'),
        content: FutureBuilder(
          future: file,
          builder: (context, snapshot) {
            if (snapshot.connectionState != ConnectionState.done) {
              return const LinearProgressIndicator();
            }
            final response = snapshot.data;
            if (response?.statusCode != 200) {
              return const Text('Không tải được tệp.');
            }
            if (response!.headers['content-type']?.startsWith('image/') ==
                true) {
              return Image.memory(response.bodyBytes);
            }
            return Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.videocam_outlined, size: 42),
                const SizedBox(height: 8),
                const Text('Tệp video MP4 đính kèm'),
                const SizedBox(height: 12),
                FilledButton.icon(
                  onPressed: () {
                    Clipboard.setData(ClipboardData(text: url.toString()));
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('Đã sao chép liên kết video.'),
                        behavior: SnackBarBehavior.floating,
                      ),
                    );
                  },
                  icon: const Icon(Icons.copy),
                  label: const Text('Sao chép liên kết video'),
                ),
              ],
            );
          },
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Đóng'),
          ),
        ],
      ),
    );
  }
}

class _RatingStars extends StatelessWidget {
  const _RatingStars({required this.rating, this.onSelect});

  final int rating;
  final ValueChanged<int>? onSelect;

  @override
  Widget build(BuildContext context) {
    Widget star(int n, double size) => Icon(
      n <= rating ? Icons.star_rounded : Icons.star_outline_rounded,
      color: ratingStarColor(context),
      size: size,
    );
    final select = onSelect;
    if (select != null) {
      return Wrap(
        children: [
          for (var n = 1; n <= 5; n++)
            IconButton(
              tooltip: '$n sao',
              isSelected: n == rating,
              onPressed: () => select(n),
              icon: star(n, 25),
            ),
        ],
      );
    }
    return Semantics(
      label: '$rating trên 5 sao',
      excludeSemantics: true,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [for (var n = 1; n <= 5; n++) star(n, 16)],
      ),
    );
  }
}

class _ReviewEntry extends StatelessWidget {
  const _ReviewEntry({
    required this.review,
    required this.baseUrl,
    required this.onMedia,
  });

  final Json review;
  final String baseUrl;
  final ValueChanged<String> onMedia;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context), c = theme.colorScheme;
    final name = review['reviewerName']?.toString().trim() ?? '';
    final displayName = name.isEmpty ? 'Người dùng LOCA' : name;
    final comment = review['comment']?.toString().trim() ?? '';
    final verified = review['verified'] == true;
    final rawAvatar = review['reviewerAvatarUrl']?.toString() ?? '';
    final avatar = rawAvatar.startsWith('/uploads/')
        ? Uri.tryParse(baseUrl)?.resolve(rawAvatar)
        : Uri.tryParse(rawAvatar);
    final media = (review['media'] as List? ?? [])
        .whereType<String>()
        .where((value) => RegExp(r'^media:[a-f0-9-]{36}$').hasMatch(value))
        .toList();
    final initials = Center(
      child: Text(displayName.characters.first.toUpperCase()),
    );
    return DetailSection(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              CircleAvatar(
                radius: 19,
                backgroundColor: c.primaryContainer,
                foregroundColor: c.onPrimaryContainer,
                child: ClipOval(
                  child:
                      avatar != null &&
                          ['http', 'https'].contains(avatar.scheme)
                      ? Image.network(
                          avatar.toString(),
                          width: 38,
                          height: 38,
                          fit: BoxFit.cover,
                          errorBuilder: (_, _, _) => initials,
                        )
                      : initials,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(displayName, style: theme.textTheme.titleSmall),
                    const SizedBox(height: 3),
                    Wrap(
                      crossAxisAlignment: WrapCrossAlignment.center,
                      spacing: 8,
                      runSpacing: 5,
                      children: [
                        _RatingStars(
                          rating: (review['rating'] as num?)?.toInt() ?? 0,
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 7,
                            vertical: 4,
                          ),
                          decoration: BoxDecoration(
                            color: verified
                                ? c.primaryContainer
                                : c.surfaceContainerHighest,
                            borderRadius: BorderRadius.circular(6),
                          ),
                          child: Text(
                            verified ? 'Đã kết nối' : 'Chưa kết nối',
                            style: theme.textTheme.labelSmall?.copyWith(
                              color: verified
                                  ? c.onPrimaryContainer
                                  : c.onSurfaceVariant,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
          if (comment.isNotEmpty) ...[
            const SizedBox(height: 9),
            Text(comment, style: theme.textTheme.bodyMedium),
          ],
          if (media.isNotEmpty)
            Wrap(
              children: [
                for (final (index, item) in media.indexed)
                  TextButton.icon(
                    onPressed: () => onMedia(item.substring(6)),
                    icon: const Icon(Icons.attachment, size: 16),
                    label: Text('Tệp ${index + 1}'),
                  ),
              ],
            ),
        ],
      ),
    );
  }
}

class _ServiceReviewForm extends StatefulWidget {
  final WorkspaceApi api;
  final String serviceId;
  final Json? previous;
  const _ServiceReviewForm({
    required this.api,
    required this.serviceId,
    this.previous,
  });

  @override
  State<_ServiceReviewForm> createState() => _ServiceReviewFormState();
}

class _ServiceReviewFormState extends State<_ServiceReviewForm> {
  late int? _rating = widget.previous?['rating'] as int?;
  late String _comment = widget.previous?['comment'] as String? ?? '';
  late final List<String> _existingMedia = [
    for (final item in (widget.previous?['media'] as List? ?? const []))
      if (item != null) item.toString(),
  ];
  final _files = <(String, Uint8List, String?)>[];
  String _error = '';
  String? _key;
  bool _sending = false;

  Future<void> _pickFile() async {
    if (_existingMedia.length + _files.length >= 3) {
      setState(() => _error = 'Tối đa 3 tệp đính kèm.');
      return;
    }
    setState(() {
      _sending = true;
      _error = '';
    });
    try {
      final file = await pickFeedbackFile();
      if (!mounted || file == null) return;
      setState(() {
        _files.add((file.$1, file.$2, null));
        _key = null;
      });
    } catch (_) {
      if (mounted) {
        setState(() => _error = 'Chọn ảnh hoặc MP4 tối đa 15 MB.');
      }
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _submit() async {
    if (_rating == null || _sending) return;
    setState(() {
      _sending = true;
      _error = '';
    });
    try {
      final uploaded = <String>[];
      for (var i = 0; i < _files.length; i++) {
        final (name, bytes, saved) = _files[i];
        final ref = saved ?? await widget.api.uploadFeedback(name, bytes, 'review');
        if (!mounted) return;
        _files[i] = (name, bytes, ref);
        uploaded.add(ref);
      }
      final mergedMedia = [..._existingMedia, ...uploaded];
      await widget.api.call(
        '/feedback/reviews',
        method: 'POST',
        key: _key ??= WorkspaceApi.commandKey(),
        body: {
          'serviceId': widget.serviceId,
          'rating': _rating,
          'comment': _comment.trim(),
          if (widget.previous != null || mergedMedia.isNotEmpty)
            'media': mergedMedia,
        },
      );
      if (mounted) Navigator.pop(context, true);
    } catch (error) {
      if (mounted) {
        setState(() {
          _error = mobileErrorMessage(
            error,
            fallback: 'Chưa cập nhật được đánh giá. Vui lòng thử lại.',
          );
        });
      }
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(widget.previous == null ? 'Viết đánh giá' : 'Sửa đánh giá'),
    scrollable: true,
    content: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (widget.previous?['hidden'] == true)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text(
              'Đánh giá hiện đang bị quản trị viên ẩn khỏi hiển thị công khai.',
              style: TextStyle(color: Theme.of(context).colorScheme.error),
            ),
          ),
        _RatingStars(
          rating: _rating ?? 0,
          onSelect: _sending
              ? null
              : (value) => setState(() {
                  _rating = value;
                  _key = null;
                }),
        ),
        const SizedBox(height: 10),
        TextFormField(
          initialValue: _comment,
          enabled: !_sending,
          decoration: const InputDecoration(
            labelText: 'Nhận xét (không bắt buộc)',
          ),
          maxLength: 2000,
          maxLines: 3,
          onChanged: (value) {
            _comment = value;
            _key = null;
          },
        ),
        if (_existingMedia.isNotEmpty)
          Wrap(
            spacing: 6,
            children: [
              for (var i = 0; i < _existingMedia.length; i++)
                InputChip(
                  label: Text('Tệp cũ ${i + 1}'),
                  onDeleted: _sending
                      ? null
                      : () => setState(() {
                          _existingMedia.removeAt(i);
                          _key = null;
                        }),
                ),
            ],
          ),
        if (_files.isNotEmpty)
          Wrap(
            spacing: 6,
            children: [
              for (var i = 0; i < _files.length; i++)
                InputChip(
                  label: Text(_files[i].$1),
                  onDeleted: _sending
                      ? null
                      : () => setState(() {
                          _files.removeAt(i);
                          _key = null;
                        }),
                ),
            ],
          ),
        OutlinedButton.icon(
          onPressed: _sending || _existingMedia.length + _files.length >= 3
              ? null
              : _pickFile,
          icon: const Icon(Icons.attach_file),
          label: const Text('Chọn ảnh hoặc video'),
        ),
        if (_error.isNotEmpty)
          Text(
            _error,
            style: TextStyle(color: Theme.of(context).colorScheme.error),
          ),
      ],
    ),
    actions: [
      TextButton(
        onPressed: _sending ? null : () => Navigator.pop(context),
        child: const Text('Hủy'),
      ),
      FilledButton(
        onPressed: _rating == null || _sending ? null : _submit,
        child: Text(
          _sending
              ? 'Đang gửi…'
              : widget.previous == null
              ? 'Đăng đánh giá'
              : 'Lưu thay đổi',
        ),
      ),
    ],
  );
}

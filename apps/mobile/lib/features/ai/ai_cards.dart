import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:latlong2/latlong.dart';

import 'ai_api_service.dart';
import 'ai_models.dart';

String formatDistanceKm(double? km) {
  if (km == null || !km.isFinite || km < 0) return '';
  if (km < 1) {
    final meters = (km * 1000).round();
    return '$meters m';
  }
  return '${km.toStringAsFixed(1)} km';
}

String formatVnd(num? price) {
  if (price == null) return '';
  final s = price.round().toString();
  final buf = StringBuffer();
  for (var i = 0; i < s.length; i++) {
    final fromRight = s.length - i;
    buf.write(s[i]);
    if (fromRight > 1 && fromRight % 3 == 1) buf.write('.');
  }
  return '${buf.toString()} đ';
}

/// Compact, high-density entity card used both inline (1–3 refs) and in
/// paginated lists (4+ refs).
class AiEntityCard extends StatelessWidget {
  final AiReferenceItem item;
  final AiApiService? aiApi;
  final bool compact;
  final VoidCallback? onOpenDetail;
  final VoidCallback? onNavigate;

  const AiEntityCard({
    super.key,
    required this.item,
    this.aiApi,
    this.compact = false,
    this.onOpenDetail,
    this.onNavigate,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = theme.colorScheme;
    final isOwned = item.isOwnedByCurrentUser;
    final isPlace = item.entityType == 'tourism';
    final isService = !isPlace;
    final showDistance =
        !isOwned && item.distanceKm != null && item.distanceKm! > 0.03;
    final canNavigate =
        !isOwned && item.coordinates != null && onNavigate != null;
    final thumbUrl = aiApi?.resolveMediaUrl(item.thumbnailUrl) ?? item.thumbnailUrl;

    return Container(
      margin: const EdgeInsets.symmetric(vertical: 4),
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: isOwned
              ? c.primary.withValues(alpha: .42)
              : c.outlineVariant.withValues(alpha: .8),
        ),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: .04),
            blurRadius: 8,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onOpenDetail,
        child: Padding(
          padding: EdgeInsets.all(compact ? 10 : 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _EntityThumb(
                    url: thumbUrl,
                    isPlace: isPlace,
                    size: compact ? 44 : 52,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Wrap(
                          spacing: 6,
                          runSpacing: 4,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            if (isOwned)
                              _StatusBadge(
                                label: 'Dịch vụ của bạn',
                                color: c.primary,
                                background: c.primaryContainer,
                              )
                            else if (isService)
                              _StatusBadge(
                                label: item.currentlyOnline == true
                                    ? 'Đang trực tuyến'
                                    : 'Chưa trực tuyến',
                                color: item.currentlyOnline == true
                                    ? const Color(0xFF0E7C66)
                                    : c.onSurfaceVariant,
                                background: item.currentlyOnline == true
                                    ? const Color(0xFFE6F4F1)
                                    : c.surfaceContainerHighest,
                                showDot: true,
                              ),
                            if (item.categoryName != null &&
                                item.categoryName!.isNotEmpty)
                              _StatusBadge(
                                label: item.categoryName!,
                                color: c.secondary,
                                background: c.secondaryContainer.withValues(
                                  alpha: .55,
                                ),
                              ),
                            if (showDistance)
                              Text(
                                formatDistanceKm(item.distanceKm),
                                style: theme.textTheme.labelSmall?.copyWith(
                                  color: c.onSurfaceVariant,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            if (item.ratingAverage != null &&
                                item.ratingAverage! > 0)
                              Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const Icon(
                                    Icons.star_rounded,
                                    size: 14,
                                    color: Color(0xFFE09F24),
                                  ),
                                  const SizedBox(width: 2),
                                  Text(
                                    item.ratingAverage!.toStringAsFixed(1),
                                    style: theme.textTheme.labelSmall?.copyWith(
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                ],
                              ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(
                          item.name,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.titleSmall?.copyWith(
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        if (item.address != null &&
                            item.address!.trim().isNotEmpty) ...[
                          const SizedBox(height: 2),
                          Text(
                            item.address!,
                            maxLines: compact ? 1 : 2,
                            overflow: TextOverflow.ellipsis,
                            style: theme.textTheme.bodySmall?.copyWith(
                              color: c.onSurfaceVariant,
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              ),
              if (canNavigate || onOpenDetail != null) ...[
                const SizedBox(height: 8),
                Row(
                  children: [
                    if (canNavigate) ...[
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: onNavigate,
                          style: OutlinedButton.styleFrom(
                            minimumSize: const Size(0, 34),
                            padding: const EdgeInsets.symmetric(horizontal: 10),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(10),
                            ),
                          ),
                          icon: const Icon(LucideIcons.navigation, size: 14),
                          label: const Text(
                            'Chỉ đường',
                            style: TextStyle(fontSize: 12),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                    ],
                    if (onOpenDetail != null)
                      Expanded(
                        child: FilledButton.tonalIcon(
                          onPressed: onOpenDetail,
                          style: FilledButton.styleFrom(
                            minimumSize: const Size(0, 34),
                            padding: const EdgeInsets.symmetric(horizontal: 10),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(10),
                            ),
                          ),
                          icon: const Icon(LucideIcons.info, size: 14),
                          label: const Text(
                            'Chi tiết',
                            style: TextStyle(fontSize: 12),
                          ),
                        ),
                      ),
                  ],
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// Deep inspection card for a single focused entity (menu + verified reviews).
class AiFocusedEntityCard extends StatefulWidget {
  final AiFocusedEntity entity;
  final AiApiService? aiApi;
  final VoidCallback? onOpenDetail;
  final VoidCallback? onNavigate;

  const AiFocusedEntityCard({
    super.key,
    required this.entity,
    this.aiApi,
    this.onOpenDetail,
    this.onNavigate,
  });

  @override
  State<AiFocusedEntityCard> createState() => _AiFocusedEntityCardState();
}

class _AiFocusedEntityCardState extends State<AiFocusedEntityCard> {
  bool _menuExpanded = false;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = theme.colorScheme;
    final e = widget.entity;
    final menu = e.menu;
    final visibleMenu = _menuExpanded ? menu : menu.take(6).toList();
    final reviews = e.reviews;
    final thumbUrl =
        widget.aiApi?.resolveMediaUrl(e.thumbnailUrl) ?? e.thumbnailUrl;

    return Container(
      margin: const EdgeInsets.symmetric(vertical: 6),
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: c.primary.withValues(alpha: .35)),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: .05),
            blurRadius: 12,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _EntityThumb(
                  url: thumbUrl,
                  isPlace: e.entityType == 'tourism',
                  size: 56,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Wrap(
                        spacing: 6,
                        runSpacing: 4,
                        children: [
                          if (e.entityType == 'service')
                            _StatusBadge(
                              label: e.currentlyOnline == true
                                  ? 'Đang trực tuyến'
                                  : 'Chưa trực tuyến',
                              color: e.currentlyOnline == true
                                  ? const Color(0xFF0E7C66)
                                  : c.onSurfaceVariant,
                              background: e.currentlyOnline == true
                                  ? const Color(0xFFE6F4F1)
                                  : c.surfaceContainerHighest,
                              showDot: true,
                            ),
                          if (e.categoryName != null &&
                              e.categoryName!.isNotEmpty)
                            _StatusBadge(
                              label: e.categoryName!,
                              color: c.secondary,
                              background: c.secondaryContainer.withValues(
                                alpha: .55,
                              ),
                            ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Text(
                        e.name,
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      if (e.address != null && e.address!.isNotEmpty) ...[
                        const SizedBox(height: 2),
                        Text(
                          e.address!,
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: c.onSurfaceVariant,
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
            if (e.hours != null && e.hours!.isNotEmpty) ...[
              const SizedBox(height: 8),
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(LucideIcons.clock, size: 13, color: c.onSurfaceVariant),
                  const SizedBox(width: 4),
                  Flexible(
                    child: Text(e.hours!, style: theme.textTheme.bodySmall),
                  ),
                ],
              ),
            ],
            if (menu.isNotEmpty) ...[
              const SizedBox(height: 12),
              Row(
                children: [
                  Icon(LucideIcons.utensils, size: 14, color: c.primary),
                  const SizedBox(width: 6),
                  Text(
                    'Thực đơn (${e.totalMenuCount > 0 ? e.totalMenuCount : menu.length} món)',
                    style: theme.textTheme.labelLarge?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 6),
              for (final m in visibleMenu)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 3),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          m.name,
                          style: theme.textTheme.bodySmall?.copyWith(
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      if (m.price != null)
                        Text(
                          formatVnd(m.price),
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: c.primary,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                    ],
                  ),
                ),
              if (menu.length > 6)
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(
                    onPressed: () =>
                        setState(() => _menuExpanded = !_menuExpanded),
                    style: TextButton.styleFrom(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 4,
                      ),
                      minimumSize: Size.zero,
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                    ),
                    child: Text(
                      _menuExpanded
                          ? 'Thu gọn thực đơn'
                          : 'Xem toàn bộ thực đơn (${menu.length} món)',
                      style: const TextStyle(fontSize: 12),
                    ),
                  ),
                ),
            ],
            if (reviews != null && reviews.count > 0) ...[
              const SizedBox(height: 12),
              Divider(height: 1, color: c.outlineVariant.withValues(alpha: .6)),
              const SizedBox(height: 10),
              Row(
                children: [
                  const Icon(
                    Icons.star_rounded,
                    size: 18,
                    color: Color(0xFFE09F24),
                  ),
                  const SizedBox(width: 4),
                  Text(
                    reviews.average.toStringAsFixed(1),
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(width: 6),
                  Text(
                    '(${reviews.count} đánh giá công khai)',
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: c.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 6),
              Wrap(
                spacing: 6,
                runSpacing: 4,
                children: [
                  _StatusBadge(
                    label: 'Đã xác thực: ${reviews.verifiedCount}',
                    color: const Color(0xFF0E7C66),
                    background: const Color(0xFFE6F4F1),
                  ),
                  _StatusBadge(
                    label: 'Trực tiếp: ${reviews.unverifiedCount}',
                    color: c.onSurfaceVariant,
                    background: c.surfaceContainerHighest,
                  ),
                ],
              ),
              if (reviews.discrepancyWarning != null &&
                  reviews.discrepancyWarning!.isNotEmpty) ...[
                const SizedBox(height: 8),
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFFF6E5),
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(
                      color: const Color(0xFFE09F24).withValues(alpha: .5),
                    ),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(
                        LucideIcons.triangle_alert,
                        size: 15,
                        color: Color(0xFFB45309),
                      ),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          reviews.discrepancyWarning!,
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: const Color(0xFF92400E),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
              if (reviews.distribution.isNotEmpty) ...[
                const SizedBox(height: 8),
                for (final star in [5, 4, 3, 2, 1])
                  _RatingBarRow(
                    star: star,
                    count: reviews.distribution[star] ?? 0,
                    total: reviews.count,
                  ),
              ],
              if (reviews.samples.isNotEmpty) ...[
                const SizedBox(height: 8),
                for (final s in reviews.samples.take(3))
                  Container(
                    margin: const EdgeInsets.only(bottom: 6),
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(
                      color: c.surfaceContainerLow,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Text(
                              s.reviewerName ?? 'Người dùng LOCA',
                              style: theme.textTheme.labelSmall?.copyWith(
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            const SizedBox(width: 6),
                            Text(
                              '★ ${s.rating}',
                              style: theme.textTheme.labelSmall?.copyWith(
                                color: const Color(0xFFB45309),
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            if (s.verified) ...[
                              const SizedBox(width: 6),
                              const Icon(
                                Icons.verified_rounded,
                                size: 13,
                                color: Color(0xFF0E7C66),
                              ),
                            ],
                          ],
                        ),
                        if (s.comment.isNotEmpty) ...[
                          const SizedBox(height: 2),
                          Text(s.comment, style: theme.textTheme.bodySmall),
                        ],
                      ],
                    ),
                  ),
              ],
            ],
            const SizedBox(height: 10),
            Row(
              children: [
                if (e.coordinates != null && widget.onNavigate != null) ...[
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: widget.onNavigate,
                      style: OutlinedButton.styleFrom(
                        minimumSize: const Size(0, 38),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                      ),
                      icon: const Icon(LucideIcons.navigation, size: 15),
                      label: const Text('Chỉ đường'),
                    ),
                  ),
                  const SizedBox(width: 8),
                ],
                if (widget.onOpenDetail != null)
                  Expanded(
                    child: FilledButton.tonalIcon(
                      onPressed: widget.onOpenDetail,
                      style: FilledButton.styleFrom(
                        minimumSize: const Size(0, 38),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                      ),
                      icon: const Icon(LucideIcons.info, size: 15),
                      label: const Text('Xem chi tiết'),
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _RatingBarRow extends StatelessWidget {
  final int star;
  final int count;
  final int total;

  const _RatingBarRow({
    required this.star,
    required this.count,
    required this.total,
  });

  @override
  Widget build(BuildContext context) {
    final c = Theme.of(context).colorScheme;
    final ratio = total > 0 ? (count / total).clamp(0.0, 1.0) : 0.0;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Row(
        children: [
          SizedBox(
            width: 24,
            child: Text('$star★', style: Theme.of(context).textTheme.labelSmall),
          ),
          Expanded(
            child: ClipRRect(
              borderRadius: BorderRadius.circular(4),
              child: LinearProgressIndicator(
                value: ratio,
                minHeight: 6,
                backgroundColor: c.surfaceContainerHighest,
                color: const Color(0xFFE09F24),
              ),
            ),
          ),
          const SizedBox(width: 8),
          SizedBox(
            width: 24,
            child: Text(
              '$count',
              textAlign: TextAlign.end,
              style: Theme.of(context).textTheme.labelSmall?.copyWith(
                color: c.onSurfaceVariant,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Interactive card for sending a public service request right from AI chat.
class AiPublicRequestDraftCard extends StatefulWidget {
  final AiPublicRequestDraft draft;
  final AiApiService aiApi;
  final bool isAuthenticated;
  final LatLng? userLocation;
  final VoidCallback? onRequireAuth;
  final Future<({LatLng point, String? address})?> Function(LatLng initial)?
      onPickLocationOnMap;
  final void Function(LatLng point, String label)? onPreviewLocation;
  final VoidCallback? onSubmitted;

  const AiPublicRequestDraftCard({
    super.key,
    required this.draft,
    required this.aiApi,
    required this.isAuthenticated,
    this.userLocation,
    this.onRequireAuth,
    this.onPickLocationOnMap,
    this.onPreviewLocation,
    this.onSubmitted,
  });

  @override
  State<AiPublicRequestDraftCard> createState() =>
      _AiPublicRequestDraftCardState();
}

class _AiPublicRequestDraftCardState extends State<AiPublicRequestDraftCard> {
  late final TextEditingController _requirementCtrl;
  late int _durationMinutes;
  late LatLng _pickup;
  String? _address;
  bool _loadingAddress = false;
  bool _submitting = false;
  bool _submitted = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _requirementCtrl = TextEditingController(text: widget.draft.requirement);
    final mins = (widget.draft.durationSeconds / 60).round();
    _durationMinutes = [5, 10, 15].contains(mins) ? mins : 10;
    _pickup =
        widget.draft.pickup ??
        widget.userLocation ??
        const LatLng(10.030595, 105.768795);
    _address = widget.draft.pickupLabel;
    if (_address == null || _address!.trim().isEmpty) {
      _resolveAddress();
    }
  }

  @override
  void dispose() {
    _requirementCtrl.dispose();
    super.dispose();
  }

  Future<void> _resolveAddress() async {
    setState(() => _loadingAddress = true);
    final addr = await widget.aiApi.reverseGeocode(_pickup);
    if (!mounted) return;
    setState(() {
      _loadingAddress = false;
      _address =
          addr ??
          '${_pickup.latitude.toStringAsFixed(5)}, ${_pickup.longitude.toStringAsFixed(5)}';
    });
  }

  Future<void> _pickOnMap() async {
    final picker = widget.onPickLocationOnMap;
    if (picker == null) return;
    final picked = await picker(_pickup);
    if (!mounted || picked == null) return;
    setState(() {
      _pickup = picked.point;
      _address = picked.address;
    });
    if (_address == null || _address!.trim().isEmpty) {
      await _resolveAddress();
    }
  }

  Future<void> _useCurrentLocation() async {
    final u = widget.userLocation;
    if (u == null) return;
    setState(() {
      _pickup = u;
      _address = null;
    });
    await _resolveAddress();
  }

  Future<void> _submit() async {
    if (!widget.isAuthenticated) {
      widget.onRequireAuth?.call();
      return;
    }
    final req = _requirementCtrl.text.trim();
    if (req.isEmpty) {
      setState(() => _error = 'Vui lòng nhập nội dung yêu cầu.');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await widget.aiApi.createPublicServiceRequest(
        categoryId: widget.draft.categoryId,
        pickup: _pickup,
        durationSeconds: _durationMinutes * 60,
        requirement: req,
      );
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _submitted = true;
      });
      widget.onSubmitted?.call();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = e.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = theme.colorScheme;

    return Container(
      margin: const EdgeInsets.symmetric(vertical: 6),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(
          color: _submitted
              ? const Color(0xFF0E7C66)
              : c.primary.withValues(alpha: .4),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(
                _submitted ? LucideIcons.circle_check : LucideIcons.radio,
                size: 18,
                color: _submitted ? const Color(0xFF0E7C66) : c.primary,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  _submitted
                      ? 'Đã gửi yêu cầu công khai'
                      : 'Yêu cầu dịch vụ công khai · ${widget.draft.categoryName}',
                  style: theme.textTheme.titleSmall?.copyWith(
                    fontWeight: FontWeight.w700,
                    color: _submitted ? const Color(0xFF0E7C66) : c.onSurface,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _requirementCtrl,
            enabled: !_submitted && !_submitting,
            maxLines: 3,
            minLines: 2,
            decoration: InputDecoration(
              labelText: 'Nội dung cần hỗ trợ',
              isDense: true,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
              ),
            ),
          ),
          const SizedBox(height: 10),
          Text(
            'Thời gian chờ phản hồi',
            style: theme.textTheme.labelMedium?.copyWith(
              color: c.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 8,
            children: [
              for (final mins in [5, 10, 15])
                ChoiceChip(
                  label: Text('$mins phút'),
                  selected: _durationMinutes == mins,
                  onSelected: _submitted || _submitting
                      ? null
                      : (_) => setState(() => _durationMinutes = mins),
                ),
            ],
          ),
          const SizedBox(height: 10),
          InkWell(
            borderRadius: BorderRadius.circular(12),
            onTap: () => widget.onPreviewLocation?.call(
              _pickup,
              _address ?? 'Vị trí cần hỗ trợ',
            ),
            child: Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: c.surfaceContainerLow,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                children: [
                  Icon(LucideIcons.map_pin, size: 16, color: c.primary),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      _loadingAddress
                          ? 'Đang xác định địa chỉ...'
                          : (_address ??
                                '${_pickup.latitude.toStringAsFixed(5)}, ${_pickup.longitude.toStringAsFixed(5)}'),
                      style: theme.textTheme.bodySmall,
                    ),
                  ),
                ],
              ),
            ),
          ),
          if (!_submitted) ...[
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 6,
              children: [
                if (widget.onPickLocationOnMap != null)
                  OutlinedButton.icon(
                    onPressed: _submitting ? null : _pickOnMap,
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size(0, 34),
                      padding: const EdgeInsets.symmetric(horizontal: 10),
                    ),
                    icon: const Icon(LucideIcons.map_pin, size: 14),
                    label: const Text(
                      'Chọn lại trên bản đồ',
                      style: TextStyle(fontSize: 12),
                    ),
                  ),
                if (widget.userLocation != null)
                  TextButton.icon(
                    onPressed: _submitting ? null : _useCurrentLocation,
                    style: TextButton.styleFrom(
                      minimumSize: const Size(0, 34),
                      padding: const EdgeInsets.symmetric(horizontal: 10),
                    ),
                    icon: const Icon(LucideIcons.locate_fixed, size: 14),
                    label: const Text(
                      'Vị trí của tôi',
                      style: TextStyle(fontSize: 12),
                    ),
                  ),
              ],
            ),
          ],
          if (_error != null) ...[
            const SizedBox(height: 8),
            Text(
              _error!,
              style: theme.textTheme.bodySmall?.copyWith(color: c.error),
            ),
          ],
          if (!_submitted) ...[
            const SizedBox(height: 10),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                onPressed: _submitting ? null : _submit,
                style: FilledButton.styleFrom(
                  minimumSize: const Size(0, 42),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                icon: _submitting
                    ? const SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(LucideIcons.send, size: 16),
                label: Text(
                  widget.isAuthenticated
                      ? 'Xác nhận gửi yêu cầu công khai'
                      : 'Đăng nhập để gửi yêu cầu',
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Shared itinerary timeline widget (Day split-button with inline Period
/// dropdown + horizontal scrollable Progress Timeline + focused stop card).
class TourItineraryTimelineWidget extends StatefulWidget {
  final List<AiItineraryDay> days;
  final AiApiService? aiApi;
  final int initialDayNumber;
  final String? initialPeriod;
  final ValueChanged<int>? onDayChanged;
  final ValueChanged<String?>? onPeriodChanged;
  final ValueChanged<AiItineraryStop>? onActiveStopChanged;
  final ValueChanged<AiItineraryStop>? onNavigateStop;
  final ValueChanged<AiItineraryStop>? onOpenStopDetail;

  const TourItineraryTimelineWidget({
    super.key,
    required this.days,
    this.aiApi,
    this.initialDayNumber = 0,
    this.initialPeriod,
    this.onDayChanged,
    this.onPeriodChanged,
    this.onActiveStopChanged,
    this.onNavigateStop,
    this.onOpenStopDetail,
  });

  @override
  State<TourItineraryTimelineWidget> createState() =>
      _TourItineraryTimelineWidgetState();
}

class _TourItineraryTimelineWidgetState
    extends State<TourItineraryTimelineWidget> {
  late int _selectedDay;
  String? _selectedPeriod;
  int _activeIndex = 0;

  @override
  void initState() {
    super.initState();
    _selectedDay = widget.initialDayNumber > 0
        ? widget.initialDayNumber
        : (widget.days.isNotEmpty ? widget.days.first.day : 1);
    _selectedPeriod = widget.initialPeriod;
  }

  @override
  void didUpdateWidget(covariant TourItineraryTimelineWidget oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.days != oldWidget.days) {
      final validDay = widget.days.any((d) => d.day == _selectedDay);
      if (!validDay && widget.days.isNotEmpty) {
        _selectedDay = widget.days.first.day;
        _selectedPeriod = null;
        _activeIndex = 0;
      }
    }
  }

  AiItineraryDay? get _currentDay =>
      widget.days.where((d) => d.day == _selectedDay).firstOrNull ??
      widget.days.firstOrNull;

  List<String> get _availablePeriods {
    final day = _currentDay;
    if (day == null) return const [];
    final seen = <String>[];
    for (final s in day.stops) {
      if (s.period.isNotEmpty && !seen.contains(s.period)) {
        seen.add(s.period);
      }
    }
    return seen;
  }

  List<AiItineraryStop> get _visibleStops {
    final day = _currentDay;
    if (day == null) return const [];
    if (_selectedPeriod == null) return day.stops;
    return day.stops.where((s) => s.period == _selectedPeriod).toList();
  }

  void _selectDay(int dayNumber) {
    if (_selectedDay == dayNumber) return;
    setState(() {
      _selectedDay = dayNumber;
      _selectedPeriod = null;
      _activeIndex = 0;
    });
    widget.onDayChanged?.call(dayNumber);
    widget.onPeriodChanged?.call(null);
    final stops = _visibleStops;
    if (stops.isNotEmpty) widget.onActiveStopChanged?.call(stops.first);
  }

  void _selectPeriod(String? period) {
    setState(() {
      _selectedPeriod = period;
      _activeIndex = 0;
    });
    widget.onPeriodChanged?.call(period);
    final stops = _visibleStops;
    if (stops.isNotEmpty) widget.onActiveStopChanged?.call(stops.first);
  }

  void _selectStopIndex(int index) {
    final stops = _visibleStops;
    if (stops.isEmpty) return;
    final clamped = index.clamp(0, stops.length - 1);
    setState(() => _activeIndex = clamped);
    widget.onActiveStopChanged?.call(stops[clamped]);
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = theme.colorScheme;
    if (widget.days.isEmpty) return const SizedBox.shrink();

    final stops = _visibleStops;
    final safeIdx = stops.isEmpty ? 0 : _activeIndex.clamp(0, stops.length - 1);
    final focusedStop = stops.isNotEmpty ? stops[safeIdx] : null;
    final periods = _availablePeriods;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              for (final day in widget.days) ...[
                _buildDayPill(context, day, periods),
                const SizedBox(width: 8),
              ],
            ],
          ),
        ),
        const SizedBox(height: 10),
        if (stops.length >= 2) ...[
          SizedBox(
            height: 44,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: stops.length,
              separatorBuilder: (_, _) => Center(
                child: Container(
                  width: 22,
                  height: 2,
                  color: c.primary.withValues(alpha: .35),
                ),
              ),
              itemBuilder: (context, idx) {
                final stop = stops[idx];
                final active = idx == safeIdx;
                return InkWell(
                  borderRadius: BorderRadius.circular(20),
                  onTap: () => _selectStopIndex(idx),
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 180),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: active ? c.primary : c.surfaceContainerLow,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(
                        color: active ? c.primary : c.outlineVariant,
                      ),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        CircleAvatar(
                          radius: 10,
                          backgroundColor: active
                              ? c.onPrimary
                              : c.primaryContainer,
                          child: Text(
                            '${idx + 1}',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              color: c.primary,
                            ),
                          ),
                        ),
                        const SizedBox(width: 6),
                        ConstrainedBox(
                          constraints: const BoxConstraints(maxWidth: 110),
                          child: Text(
                            stop.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: active
                                  ? FontWeight.w700
                                  : FontWeight.w500,
                              color: active ? c.onPrimary : c.onSurface,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
          const SizedBox(height: 8),
        ],
        if (focusedStop != null)
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: c.surface,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: c.outlineVariant.withValues(alpha: .8)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    _StatusBadge(
                      label:
                          'Chặng ${safeIdx + 1}/${stops.length} · ${kPeriodLabels[focusedStop.period] ?? focusedStop.period}',
                      color: c.primary,
                      background: c.primaryContainer,
                    ),
                    const Spacer(),
                    if (stops.length > 1) ...[
                      IconButton(
                        tooltip: 'Điểm trước',
                        onPressed: safeIdx > 0
                            ? () => _selectStopIndex(safeIdx - 1)
                            : null,
                        icon: const Icon(LucideIcons.chevron_left, size: 18),
                        style: IconButton.styleFrom(
                          minimumSize: const Size(30, 30),
                          padding: EdgeInsets.zero,
                        ),
                      ),
                      IconButton(
                        tooltip: 'Điểm tiếp',
                        onPressed: safeIdx < stops.length - 1
                            ? () => _selectStopIndex(safeIdx + 1)
                            : null,
                        icon: const Icon(LucideIcons.chevron_right, size: 18),
                        style: IconButton.styleFrom(
                          minimumSize: const Size(30, 30),
                          padding: EdgeInsets.zero,
                        ),
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _EntityThumb(
                      url: widget.aiApi?.resolveMediaUrl(
                            focusedStop.thumbnailUrl,
                          ) ??
                          focusedStop.thumbnailUrl,
                      isPlace: focusedStop.entityType == 'tourism',
                      size: 46,
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            focusedStop.name,
                            style: theme.textTheme.titleSmall?.copyWith(
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          if (focusedStop.address != null &&
                              focusedStop.address!.isNotEmpty) ...[
                            const SizedBox(height: 2),
                            Text(
                              focusedStop.address!,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              style: theme.textTheme.bodySmall?.copyWith(
                                color: c.onSurfaceVariant,
                              ),
                            ),
                          ],
                          if (focusedStop.note.isNotEmpty) ...[
                            const SizedBox(height: 4),
                            Text(
                              focusedStop.note,
                              style: theme.textTheme.bodySmall?.copyWith(
                                color: c.onSurface,
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ],
                ),
                if (widget.onNavigateStop != null ||
                    widget.onOpenStopDetail != null) ...[
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      if (focusedStop.coordinates != null &&
                          widget.onNavigateStop != null) ...[
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: () =>
                                widget.onNavigateStop!(focusedStop),
                            style: OutlinedButton.styleFrom(
                              minimumSize: const Size(0, 34),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                              ),
                            ),
                            icon: const Icon(LucideIcons.navigation, size: 14),
                            label: const Text(
                              'Chỉ đường',
                              style: TextStyle(fontSize: 12),
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                      ],
                      if (widget.onOpenStopDetail != null)
                        Expanded(
                          child: FilledButton.tonalIcon(
                            onPressed: () =>
                                widget.onOpenStopDetail!(focusedStop),
                            style: FilledButton.styleFrom(
                              minimumSize: const Size(0, 34),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                              ),
                            ),
                            icon: const Icon(LucideIcons.map_pin, size: 14),
                            label: const Text(
                              'Xem điểm',
                              style: TextStyle(fontSize: 12),
                            ),
                          ),
                        ),
                    ],
                  ),
                ],
              ],
            ),
          ),
      ],
    );
  }

  Widget _buildDayPill(
    BuildContext context,
    AiItineraryDay day,
    List<String> availablePeriods,
  ) {
    final c = Theme.of(context).colorScheme;
    final selected = day.day == _selectedDay;
    final periodText = _selectedPeriod == null
        ? 'Cả ngày'
        : (kPeriodLabels[_selectedPeriod!] ?? _selectedPeriod!);

    if (!selected || availablePeriods.length <= 1) {
      return ChoiceChip(
        label: Text('Ngày ${day.day} (${day.stops.length})'),
        selected: selected,
        onSelected: (_) => _selectDay(day.day),
      );
    }

    return PopupMenuButton<String?>(
      tooltip: 'Lọc theo buổi',
      onSelected: (value) => _selectPeriod(value == '__ALL__' ? null : value),
      itemBuilder: (_) => [
        const PopupMenuItem<String?>(
          value: '__ALL__',
          child: Text('Cả ngày'),
        ),
        for (final p in availablePeriods)
          PopupMenuItem<String?>(
            value: p,
            child: Text(kPeriodLabels[p] ?? p),
          ),
      ],
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
        decoration: BoxDecoration(
          color: c.primary,
          borderRadius: BorderRadius.circular(18),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              'Ngày ${day.day} · $periodText',
              style: TextStyle(
                color: c.onPrimary,
                fontSize: 12,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(width: 4),
            Icon(LucideIcons.chevron_down, size: 14, color: c.onPrimary),
          ],
        ),
      ),
    );
  }
}

class _EntityThumb extends StatelessWidget {
  final String? url;
  final bool isPlace;
  final double size;

  const _EntityThumb({
    this.url,
    required this.isPlace,
    required this.size,
  });

  @override
  Widget build(BuildContext context) {
    final c = Theme.of(context).colorScheme;
    final fallback = Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: c.primaryContainer.withValues(alpha: .6),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Icon(
        isPlace ? LucideIcons.landmark : LucideIcons.store,
        size: size * .46,
        color: c.primary,
      ),
    );
    if (url == null || url!.trim().isEmpty) return fallback;
    return ClipRRect(
      borderRadius: BorderRadius.circular(12),
      child: Image.network(
        url!,
        width: size,
        height: size,
        fit: BoxFit.cover,
        errorBuilder: (_, _, _) => fallback,
      ),
    );
  }
}

class _StatusBadge extends StatelessWidget {
  final String label;
  final Color color;
  final Color background;
  final bool showDot;

  const _StatusBadge({
    required this.label,
    required this.color,
    required this.background,
    this.showDot = false,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (showDot) ...[
            Container(
              width: 6,
              height: 6,
              decoration: BoxDecoration(color: color, shape: BoxShape.circle),
            ),
            const SizedBox(width: 4),
          ],
          Text(
            label,
            style: TextStyle(
              color: color,
              fontSize: 11,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}

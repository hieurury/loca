import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:latlong2/latlong.dart';

import 'ai_api_service.dart';
import 'ai_cards.dart';
import 'ai_models.dart';

class TourPlansSheet extends StatefulWidget {
  final AiApiService aiApi;
  final bool isAuthenticated;
  final VoidCallback onClose;
  final VoidCallback? onRequireAuth;
  final VoidCallback? onOpenAiAssistant;
  final void Function(AiTourDraft draft, {int? dayNumber, String? period})?
      onPreviewTourOnMap;
  final ValueChanged<AiItineraryStop>? onNavigateStop;
  final ValueChanged<AiItineraryStop>? onOpenStopDetail;
  final void Function(LatLng point, String label)? onPreviewPoint;

  const TourPlansSheet({
    super.key,
    required this.aiApi,
    required this.isAuthenticated,
    required this.onClose,
    this.onRequireAuth,
    this.onOpenAiAssistant,
    this.onPreviewTourOnMap,
    this.onNavigateStop,
    this.onOpenStopDetail,
    this.onPreviewPoint,
  });

  @override
  State<TourPlansSheet> createState() => _TourPlansSheetState();
}

enum _TourView { list, detail, wizard }

class _TourPlansSheetState extends State<TourPlansSheet> {
  _TourView _view = _TourView.list;
  String _sourceFilter = 'ALL'; // ALL | AI | MANUAL
  bool _loading = false;
  String? _error;
  List<TourPlanSummary> _tours = [];
  TourPlanDetail? _activeDetail;

  // Wizard state
  String? _editingId;
  int _wizardStep = 1;
  final _titleCtrl = TextEditingController();
  final _descCtrl = TextEditingController();
  int _durationDays = 1;
  int _activeDay = 1;
  String _activePeriod = 'morning';
  final Map<int, List<AiItineraryStop>> _stopsByDay = {};

  // Catalog state
  String _catalogFilter = 'tour_friendly';
  String _catalogQuery = '';
  bool _catalogLoading = false;
  List<TourCatalogItem> _catalog = [];
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    if (widget.isAuthenticated) {
      unawaited(_loadTours());
    }
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    _descCtrl.dispose();
    super.dispose();
  }

  AiTourDraft _detailToDraft(TourPlanDetail detail) => AiTourDraft(
    title: detail.title,
    areaName: detail.areaName,
    description: detail.description,
    source: detail.source,
    days: detail.days,
    savedTourId: detail.id,
  );

  int get _totalDraftStops =>
      _stopsByDay.values.fold(0, (sum, list) => sum + list.length);

  Future<void> _loadTours() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final list = await widget.aiApi.listTours();
      if (!mounted) return;
      setState(() {
        _tours = list;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  Future<void> _openDetail(String id) async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final detail = await widget.aiApi.getTourDetail(id);
      if (!mounted) return;
      setState(() {
        _activeDetail = detail;
        _view = _TourView.detail;
        _loading = false;
      });
      widget.onPreviewTourOnMap?.call(_detailToDraft(detail));
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = e.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  Future<void> _deleteActiveTour() async {
    final detail = _activeDetail;
    if (detail == null) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Xóa chuyến tham quan?'),
        content: Text('Bạn có chắc muốn xóa "${detail.title}" không?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Hủy'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Xóa'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    try {
      await widget.aiApi.deleteTour(detail.id);
      if (!mounted) return;
      setState(() {
        _activeDetail = null;
        _view = _TourView.list;
      });
      await _loadTours();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    }
  }

  void _startWizard([TourPlanDetail? editing]) {
    _editingId = editing?.id;
    _wizardStep = 1;
    _titleCtrl.text = editing?.title ?? '';
    _descCtrl.text = editing?.description ?? '';
    _durationDays = (editing?.days.length ?? 1).clamp(1, 5);
    _activeDay = 1;
    _activePeriod = 'morning';
    _stopsByDay.clear();
    if (editing != null) {
      for (final d in editing.days) {
        _stopsByDay[d.day] = [...d.stops];
      }
    }
    setState(() => _view = _TourView.wizard);
    unawaited(_loadCatalog());
  }

  Future<void> _loadCatalog() async {
    setState(() => _catalogLoading = true);
    try {
      String entityType = 'all';
      String? categorySlug;
      bool includeUtility = false;
      if (_catalogFilter == 'tourism') {
        entityType = 'tourism';
      } else if (_catalogFilter == 'food') {
        entityType = 'service';
        categorySlug = 'an-uong';
      } else if (_catalogFilter == 'mobility') {
        entityType = 'service';
        categorySlug = 'di-chuyen';
        includeUtility = true;
      }
      final items = await widget.aiApi.searchTourCatalog(
        query: _catalogQuery,
        entityType: entityType,
        categorySlug: categorySlug,
        includeUtility: includeUtility,
      );
      if (!mounted) return;
      setState(() {
        _catalog = items;
        _catalogLoading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _catalogLoading = false);
    }
  }

  void _addCatalogStop(TourCatalogItem item) {
    setState(() {
      final list = _stopsByDay.putIfAbsent(_activeDay, () => []);
      list.add(
        AiItineraryStop(
          period: _activePeriod,
          entityType: item.entityType,
          entityId: item.id,
          name: item.name,
          address: item.address,
          categoryName: item.categoryName,
          coordinates: item.coordinates,
          thumbnailUrl: item.thumbnailUrl,
          currentlyOnline: item.currentlyOnline,
        ),
      );
    });
  }

  void _removeDraftStop(int day, int index) {
    setState(() {
      _stopsByDay[day]?.removeAt(index);
    });
  }

  void _moveDraftStop(int day, int index, int delta) {
    final list = _stopsByDay[day];
    if (list == null) return;
    final target = index + delta;
    if (target < 0 || target >= list.length) return;
    setState(() {
      final item = list.removeAt(index);
      list.insert(target, item);
    });
  }

  Future<void> _saveWizard() async {
    final title = _titleCtrl.text.trim();
    if (title.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Vui lòng nhập tên chuyến tham quan.')),
      );
      return;
    }
    if (_totalDraftStops == 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Vui lòng chọn ít nhất 1 điểm dừng.')),
      );
      return;
    }
    final days = <AiItineraryDay>[
      for (var d = 1; d <= _durationDays; d++)
        if ((_stopsByDay[d] ?? const []).isNotEmpty)
          AiItineraryDay(
            day: d,
            title: 'Ngày $d',
            stops: _stopsByDay[d]!,
          ),
    ];
    setState(() => _saving = true);
    try {
      final saved = _editingId == null
          ? await widget.aiApi.createTour(
              title: title,
              description: _descCtrl.text.trim().isEmpty
                  ? null
                  : _descCtrl.text.trim(),
              source: 'MANUAL',
              days: days,
            )
          : await widget.aiApi.updateTour(
              _editingId!,
              title: title,
              description: _descCtrl.text.trim().isEmpty
                  ? null
                  : _descCtrl.text.trim(),
              days: days,
            );
      if (!mounted) return;
      setState(() {
        _saving = false;
        _activeDetail = saved;
        _view = _TourView.detail;
      });
      widget.onPreviewTourOnMap?.call(_detailToDraft(saved));
      unawaited(_loadTours());
    } catch (e) {
      if (!mounted) return;
      setState(() => _saving = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = theme.colorScheme;

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 12, 8, 8),
          child: Row(
            children: [
              if (_view != _TourView.list)
                IconButton(
                  tooltip: 'Quay lại',
                  onPressed: () => setState(() => _view = _TourView.list),
                  icon: const Icon(LucideIcons.arrow_left, size: 20),
                )
              else
                Container(
                  width: 36,
                  height: 36,
                  margin: const EdgeInsets.only(left: 4),
                  decoration: BoxDecoration(
                    color: c.primaryContainer,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Icon(LucideIcons.route, color: c.primary, size: 19),
                ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  _view == _TourView.list
                      ? 'Chuyến tham quan'
                      : _view == _TourView.detail
                          ? (_activeDetail?.title ?? 'Chi tiết chuyến')
                          : (_editingId == null
                                ? 'Tạo chuyến tham quan'
                                : 'Chỉnh sửa chuyến'),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              IconButton(
                tooltip: 'Đóng',
                onPressed: widget.onClose,
                icon: const Icon(LucideIcons.x, size: 20),
              ),
            ],
          ),
        ),
        Divider(height: 1, color: c.outlineVariant.withValues(alpha: .6)),
        Expanded(
          child: !widget.isAuthenticated
              ? _buildGuestView(context)
              : switch (_view) {
                  _TourView.list => _buildListView(context),
                  _TourView.detail => _buildDetailView(context),
                  _TourView.wizard => _buildWizardView(context),
                },
        ),
      ],
    );
  }

  Widget _buildGuestView(BuildContext context) {
    final theme = Theme.of(context);
    final c = theme.colorScheme;
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(LucideIcons.route, size: 42, color: c.primary),
            const SizedBox(height: 12),
            Text(
              'Đăng nhập để lưu lịch trình',
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              'Bạn có thể tạo chuyến tham quan thủ công hoặc lưu trực tiếp lịch trình do Trợ lý LOCA gợi ý.',
              textAlign: TextAlign.center,
              style: theme.textTheme.bodySmall?.copyWith(
                color: c.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: widget.onRequireAuth,
              child: const Text('Đăng nhập ngay'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildListView(BuildContext context) {
    final theme = Theme.of(context);
    final c = theme.colorScheme;
    final filtered = _tours.where((t) {
      if (_sourceFilter == 'ALL') return true;
      return t.source == _sourceFilter;
    }).toList();

    return ListView(
      padding: const EdgeInsets.all(14),
      children: [
        Row(
          children: [
            Expanded(
              child: FilledButton.icon(
                onPressed: () => _startWizard(),
                icon: const Icon(LucideIcons.plus, size: 16),
                label: const Text('Tạo chuyến mới'),
              ),
            ),
            if (widget.onOpenAiAssistant != null) ...[
              const SizedBox(width: 8),
              OutlinedButton.icon(
                onPressed: widget.onOpenAiAssistant,
                icon: const Icon(LucideIcons.sparkles, size: 16),
                label: const Text('Nhờ AI'),
              ),
            ],
          ],
        ),
        const SizedBox(height: 10),
        Wrap(
          spacing: 6,
          children: [
            for (final f in const [
              ('ALL', 'Tất cả'),
              ('AI', 'Từ Trợ lý AI'),
              ('MANUAL', 'Tự tạo'),
            ])
              ChoiceChip(
                label: Text(f.$2, style: const TextStyle(fontSize: 12)),
                selected: _sourceFilter == f.$1,
                onSelected: (_) => setState(() => _sourceFilter = f.$1),
              ),
          ],
        ),
        const SizedBox(height: 12),
        if (_loading)
          const Padding(
            padding: EdgeInsets.all(32),
            child: Center(child: CircularProgressIndicator()),
          )
        else if (_error != null)
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              children: [
                Text(_error!, style: TextStyle(color: c.error)),
                const SizedBox(height: 8),
                TextButton(
                  onPressed: _loadTours,
                  child: const Text('Thử lại'),
                ),
              ],
            ),
          )
        else if (filtered.isEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 36),
            child: Column(
              children: [
                Icon(
                  LucideIcons.compass,
                  size: 38,
                  color: c.onSurfaceVariant,
                ),
                const SizedBox(height: 10),
                Text(
                  'Chưa có chuyến tham quan nào.',
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: c.onSurfaceVariant,
                  ),
                ),
              ],
            ),
          )
        else
          for (final tour in filtered)
            Card(
              margin: const EdgeInsets.only(bottom: 10),
              elevation: 0,
              color: c.surfaceContainerLow,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
                side: BorderSide(color: c.outlineVariant.withValues(alpha: .7)),
              ),
              child: InkWell(
                borderRadius: BorderRadius.circular(16),
                onTap: () => unawaited(_openDetail(tour.id)),
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 3,
                            ),
                            decoration: BoxDecoration(
                              color: tour.source == 'AI'
                                  ? c.primaryContainer
                                  : c.secondaryContainer,
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Text(
                              tour.source == 'AI' ? 'Trợ lý AI' : 'Tự tạo',
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w700,
                                color: tour.source == 'AI'
                                    ? c.primary
                                    : c.secondary,
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Text(
                            '${tour.daysCount} ngày · ${tour.stopsCount} điểm',
                            style: theme.textTheme.labelSmall?.copyWith(
                              color: c.onSurfaceVariant,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Text(
                        tour.title,
                        style: theme.textTheme.titleSmall?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      if (tour.description != null &&
                          tour.description!.isNotEmpty) ...[
                        const SizedBox(height: 4),
                        Text(
                          tour.description!,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: c.onSurfaceVariant,
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ),
      ],
    );
  }

  Widget _buildDetailView(BuildContext context) {
    final detail = _activeDetail;
    if (detail == null) return const SizedBox.shrink();
    final draft = _detailToDraft(detail);

    return ListView(
      padding: const EdgeInsets.all(14),
      children: [
        if (detail.description != null && detail.description!.isNotEmpty) ...[
          Text(
            detail.description!,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              color: Theme.of(context).colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: 10),
        ],
        TourItineraryTimelineWidget(
          days: draft.days,
          aiApi: widget.aiApi,
          onDayChanged: (day) => widget.onPreviewTourOnMap?.call(
            draft,
            dayNumber: day,
          ),
          onPeriodChanged: (period) => widget.onPreviewTourOnMap?.call(
            draft,
            period: period,
          ),
          onNavigateStop: widget.onNavigateStop,
          onOpenStopDetail: widget.onOpenStopDetail,
        ),
        const SizedBox(height: 14),
        Row(
          children: [
            Expanded(
              child: FilledButton.icon(
                onPressed: () {
                  widget.onPreviewTourOnMap?.call(draft);
                  widget.onClose();
                },
                icon: const Icon(LucideIcons.map, size: 16),
                label: const Text('Xem trên bản đồ'),
              ),
            ),
            const SizedBox(width: 8),
            IconButton.outlined(
              tooltip: 'Chỉnh sửa',
              onPressed: () => _startWizard(detail),
              icon: const Icon(LucideIcons.pencil, size: 18),
            ),
            const SizedBox(width: 4),
            IconButton.outlined(
              tooltip: 'Xóa chuyến',
              onPressed: () => unawaited(_deleteActiveTour()),
              icon: const Icon(LucideIcons.trash, size: 18),
            ),
          ],
        ),
      ],
    );
  }

  Widget _buildWizardView(BuildContext context) {
    final theme = Theme.of(context);
    final c = theme.colorScheme;

    if (_wizardStep == 1) {
      return ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            'Bước 1/2 · Thông tin cơ bản',
            style: theme.textTheme.labelLarge?.copyWith(
              color: c.primary,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _titleCtrl,
            decoration: InputDecoration(
              labelText: 'Tên chuyến tham quan',
              hintText: 'VD: Khám phá Cần Thơ cuối tuần',
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(14),
              ),
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _descCtrl,
            maxLines: 2,
            decoration: InputDecoration(
              labelText: 'Mô tả ngắn (tuỳ chọn)',
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(14),
              ),
            ),
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Text('Số ngày dự kiến:', style: theme.textTheme.titleSmall),
              const Spacer(),
              IconButton.outlined(
                onPressed: _durationDays > 1
                    ? () => setState(() => _durationDays--)
                    : null,
                icon: const Icon(LucideIcons.minus, size: 16),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 14),
                child: Text(
                  '$_durationDays ngày',
                  style: theme.textTheme.titleSmall?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              IconButton.outlined(
                onPressed: _durationDays < 5
                    ? () => setState(() => _durationDays++)
                    : null,
                icon: const Icon(LucideIcons.plus, size: 16),
              ),
            ],
          ),
          const SizedBox(height: 20),
          FilledButton.icon(
            onPressed: () {
              if (_titleCtrl.text.trim().isEmpty) {
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(
                    content: Text('Vui lòng nhập tên chuyến tham quan.'),
                  ),
                );
                return;
              }
              setState(() => _wizardStep = 2);
            },
            icon: const Icon(LucideIcons.arrow_right, size: 16),
            label: const Text('Tiếp tục chọn điểm dừng'),
          ),
        ],
      );
    }

    final currentDayStops = _stopsByDay[_activeDay] ?? const [];

    return ListView(
      padding: const EdgeInsets.all(14),
      children: [
        Row(
          children: [
            TextButton.icon(
              onPressed: () => setState(() => _wizardStep = 1),
              icon: const Icon(LucideIcons.chevron_left, size: 16),
              label: const Text('Bước 1'),
            ),
            const Spacer(),
            Text(
              'Bước 2/2 · Đã chọn $_totalDraftStops điểm',
              style: theme.textTheme.labelLarge?.copyWith(
                color: c.primary,
                fontWeight: FontWeight.w700,
              ),
            ),
          ],
        ),
        const SizedBox(height: 6),
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [
            for (var d = 1; d <= _durationDays; d++)
              ChoiceChip(
                label: Text(
                  'Ngày $d (${_stopsByDay[d]?.length ?? 0})',
                  style: const TextStyle(fontSize: 12),
                ),
                selected: _activeDay == d,
                onSelected: (_) => setState(() => _activeDay = d),
              ),
          ],
        ),
        const SizedBox(height: 6),
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [
            for (final p in kPeriodLabels.entries)
              ChoiceChip(
                label: Text(p.value, style: const TextStyle(fontSize: 11)),
                selected: _activePeriod == p.key,
                visualDensity: VisualDensity.compact,
                onSelected: (_) => setState(() => _activePeriod = p.key),
              ),
          ],
        ),
        if (currentDayStops.isNotEmpty) ...[
          const SizedBox(height: 10),
          Text(
            'Điểm dừng Ngày $_activeDay',
            style: theme.textTheme.labelLarge?.copyWith(
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 6),
          for (var i = 0; i < currentDayStops.length; i++)
            Container(
              margin: const EdgeInsets.only(bottom: 6),
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              decoration: BoxDecoration(
                color: c.primaryContainer.withValues(alpha: .35),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          currentDayStops[i].name,
                          style: theme.textTheme.bodySmall?.copyWith(
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        Text(
                          kPeriodLabels[currentDayStops[i].period] ??
                              currentDayStops[i].period,
                          style: theme.textTheme.labelSmall?.copyWith(
                            color: c.onSurfaceVariant,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    onPressed: i > 0
                        ? () => _moveDraftStop(_activeDay, i, -1)
                        : null,
                    icon: const Icon(LucideIcons.arrow_up, size: 15),
                    visualDensity: VisualDensity.compact,
                  ),
                  IconButton(
                    onPressed: i < currentDayStops.length - 1
                        ? () => _moveDraftStop(_activeDay, i, 1)
                        : null,
                    icon: const Icon(LucideIcons.arrow_down, size: 15),
                    visualDensity: VisualDensity.compact,
                  ),
                  IconButton(
                    onPressed: () => _removeDraftStop(_activeDay, i),
                    icon: const Icon(LucideIcons.x, size: 15),
                    visualDensity: VisualDensity.compact,
                  ),
                ],
              ),
            ),
        ],
        const SizedBox(height: 10),
        TextField(
          onChanged: (v) {
            _catalogQuery = v;
            unawaited(_loadCatalog());
          },
          decoration: InputDecoration(
            hintText: 'Tìm địa điểm hoặc dịch vụ...',
            prefixIcon: const Icon(LucideIcons.search, size: 16),
            isDense: true,
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(12),
            ),
          ),
        ),
        const SizedBox(height: 8),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              for (final f in const [
                ('tour_friendly', 'Phù hợp tham quan'),
                ('tourism', 'Điểm du lịch'),
                ('food', 'Ăn uống'),
                ('mobility', 'Hỗ trợ di chuyển'),
              ])
                Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: ChoiceChip(
                    label: Text(f.$2, style: const TextStyle(fontSize: 11)),
                    selected: _catalogFilter == f.$1,
                    visualDensity: VisualDensity.compact,
                    onSelected: (_) {
                      setState(() => _catalogFilter = f.$1);
                      unawaited(_loadCatalog());
                    },
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        if (_catalogLoading)
          const Padding(
            padding: EdgeInsets.all(20),
            child: Center(child: CircularProgressIndicator()),
          )
        else
          for (final item in _catalog.take(20))
            ListTile(
              dense: true,
              contentPadding: const EdgeInsets.symmetric(horizontal: 6),
              leading: CircleAvatar(
                backgroundColor: c.primaryContainer,
                child: Icon(
                  item.entityType == 'tourism'
                      ? LucideIcons.landmark
                      : LucideIcons.store,
                  size: 16,
                  color: c.primary,
                ),
              ),
              title: Text(
                item.name,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontWeight: FontWeight.w600),
              ),
              subtitle: Text(
                item.categoryName ?? item.address ?? '',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
              onTap: item.coordinates != null
                  ? () => widget.onPreviewPoint?.call(
                        item.coordinates!,
                        item.name,
                      )
                  : null,
              trailing: FilledButton.tonal(
                onPressed: () => _addCatalogStop(item),
                style: FilledButton.styleFrom(
                  minimumSize: const Size(0, 30),
                  padding: const EdgeInsets.symmetric(horizontal: 10),
                ),
                child: const Text('+ Thêm', style: TextStyle(fontSize: 12)),
              ),
            ),
        const SizedBox(height: 12),
        FilledButton.icon(
          onPressed: _saving ? null : _saveWizard,
          icon: _saving
              ? const SizedBox(
                  width: 16,
                  height: 16,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : const Icon(LucideIcons.check, size: 16),
          label: Text(
            _editingId == null ? 'Lưu chuyến tham quan' : 'Cập nhật chuyến',
          ),
        ),
      ],
    );
  }
}

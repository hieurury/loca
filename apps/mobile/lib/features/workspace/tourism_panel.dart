import 'package:flutter/material.dart';

import '../../core/services/mobile_api_service.dart';
import '../../core/constants/app_env.dart';
import 'workspace_api.dart';
import 'detail_sections.dart';
import 'connection_sheet.dart' show rows;

/// Public GeoJSON stays distinct from service capabilities and booking IDs.
class TourismPlace {
  final Json properties;
  final NearbyService marker;
  const TourismPlace(this.properties, this.marker);
  factory TourismPlace.fromFeature(Json feature) {
    final p = Map<String, dynamic>.from(feature['properties'] as Map);
    final coordinates = feature['geometry']['coordinates'] as List;
    final categories = rows(p['categories']);
    final media = rows(p['media']);
    final cover =
        media.where((m) => m['is_cover'] == true).firstOrNull ??
        media.firstOrNull;
    return TourismPlace(
      p,
      NearbyService(
        id: 'tourism:${feature['id']}',
        name: p['name']?.toString() ?? 'Địa điểm du lịch',
        address: p['address']?.toString() ?? '',
        description: p['description']?.toString(),
        latitude: (coordinates[1] as num).toDouble(),
        longitude: (coordinates[0] as num).toDouble(),
        categorySlug: 'tourism',
        categoryName: categories.map((c) => c['name']).join(' · '),
        coverImageUrl: cover?['url'] == null
            ? null
            : Uri.parse(AppEnv.apiBaseUrl)
                  .resolve(cover!['url'].toString())
                  .toString(),
      ),
    );
  }
}

class TourismPanel extends StatefulWidget {
  final List<TourismPlace> places;
  final bool loading;
  final double? radiusKm;
  final String? category;
  final ValueChanged<String?>? onCategoryChanged;
  final String? error;
  final VoidCallback onRetry;
  final ValueChanged<TourismPlace> onSelect;
  const TourismPanel({
    super.key,
    required this.places,
    required this.loading,
    this.radiusKm,
    this.category,
    this.onCategoryChanged,
    this.error,
    required this.onRetry,
    required this.onSelect,
  });
  @override
  State<TourismPanel> createState() => _TourismPanelState();
}

class _TourismPanelState extends State<TourismPanel> {
  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final categories = <String>{
      for (final p in widget.places)
        for (final c in rows(p.properties['categories'])) c['name'].toString(),
    };
    final places = widget.places
        .where(
          (p) =>
              widget.category == null ||
              rows(p.properties['categories'])
                  .any((c) => c['name'] == widget.category),
        )
        .toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                'Địa điểm quanh bạn',
                style: theme.textTheme.titleMedium,
              ),
            ),
            IconButton(
              tooltip: 'Tải lại địa điểm',
              onPressed: widget.loading ? null : widget.onRetry,
              icon: const Icon(Icons.refresh),
            ),
          ],
        ),
        Text(
          '${places.length} địa điểm${widget.radiusKm == null ? '' : ' · Bán kính ${widget.radiusKm!.toInt()} km'}',
          style: theme.textTheme.bodySmall,
        ),
        if (widget.loading)
          const LinearProgressIndicator(semanticsLabel: 'Đang tải địa điểm'),
        if (widget.error != null)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: Text(
              'Chưa tải được địa điểm. ${widget.error}',
              style: TextStyle(color: theme.colorScheme.error),
            ),
          ),
        if (categories.isNotEmpty)
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: const Text('Tất cả'),
                    selected: widget.category == null,
                    onSelected: (_) => widget.onCategoryChanged?.call(null),
                  ),
                ),
                for (final category in categories)
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      label: Text(category),
                      selected: widget.category == category,
                      onSelected: (_) =>
                          widget.onCategoryChanged?.call(category),
                    ),
                  ),
              ],
            ),
          ),
        if (!widget.loading && widget.error == null && places.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 16),
            child: Text(
              'Chưa có địa điểm phù hợp trong radar. Thử tăng bán kính hoặc đổi bộ lọc.',
            ),
          ),
        for (final place in places)
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: SizedBox(
              width: 48,
              height: 48,
              child: ClipOval(
                child: _PlaceImage(url: place.marker.coverImageUrl),
              ),
            ),
            title: Text(
              place.marker.name,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
            ),
            subtitle: Text(
              place.marker.categoryName,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
            ),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => widget.onSelect(place),
          ),
      ],
    );
  }
}

String formatTourismWeekdays(dynamic raw) {
  if (raw is! List) return 'Giờ mở cửa';
  final ordered = raw
      .whereType<num>()
      .map((e) => e.toInt())
      .where((d) => d >= 1 && d <= 7)
      .toSet()
      .toList()
    ..sort();
  if (ordered.isEmpty) return 'Giờ mở cửa';
  if (ordered.length == 7) return 'Hằng ngày';
  if (ordered.join(',') == '1,2,3,4,5') return 'Thứ 2 – Thứ 6';
  if (ordered.join(',') == '6,7') return 'Thứ 7, Chủ nhật';
  return ordered.map((d) => d == 7 ? 'Chủ nhật' : 'Thứ ${d + 1}').join(', ');
}

String formatTourismHours(Map<dynamic, dynamic> entry) {
  if (entry['is_closed'] == true) return 'Đóng cửa';
  final opens = entry['opens_at']?.toString().trim() ?? '';
  final closes = entry['closes_at']?.toString().trim() ?? '';
  if (opens.isEmpty || closes.isEmpty || opens == 'null' || closes == 'null') {
    return 'Chưa có giờ cụ thể';
  }
  final overnight = closes.compareTo(opens) < 0 ? ' (qua ngày)' : '';
  return '$opens – $closes$overnight';
}

class TourismDetail extends StatelessWidget {
  final TourismPlace place;
  final DirectionsRoute? route;
  final String vehicle;
  final VoidCallback onClose, onRoute;
  final ValueChanged<String>? onSwitchVehicle;
  final VoidCallback? onStopRoute, onExternalMap;
  final VoidCallback? onReport;
  const TourismDetail({
    super.key,
    required this.place,
    this.route,
    this.vehicle = 'bike',
    required this.onClose,
    required this.onRoute,
    this.onSwitchVehicle,
    this.onStopRoute,
    this.onExternalMap,
    this.onReport,
  });
  @override
  Widget build(BuildContext context) {
    final p = place.properties;
    final admission = p['admission'];
    final price = admission?['kind'] == 'FREE'
        ? 'Miễn phí tham quan'
        : admission?['minimum_amount'] != null
        ? 'Từ ${admission['minimum_amount']} ${admission['currency'] ?? 'VND'}'
        : p['ticket_price']?.toString() ?? 'Chưa có thông tin giá vé';
    final hours = rows(p['opening_hours']);
    final contacts = [
      if (p['phone']?.toString().trim().isNotEmpty == true)
        ('Điện thoại', p['phone'].toString()),
      if (p['website']?.toString().trim().isNotEmpty == true)
        ('Website', p['website'].toString()),
    ];
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                place.marker.name,
                style: Theme.of(context).textTheme.titleLarge,
              ),
            ),
            IconButton(
              tooltip: 'Trở về địa điểm',
              onPressed: onClose,
              style: IconButton.styleFrom(
                backgroundColor: Theme.of(context)
                    .colorScheme
                    .surfaceContainerLow,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                ),
              ),
              icon: const Icon(Icons.arrow_back, size: 18),
            ),
          ],
        ),
        Align(
          alignment: Alignment.centerLeft,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            decoration: BoxDecoration(
              color: Theme.of(context).colorScheme.primaryContainer,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Text(
              place.marker.categoryName,
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: Theme.of(context).colorScheme.primary,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ),
        const SizedBox(height: 12),
        DetailSection(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              DetailFacts(
                facts: [
                  ('Giá vé', price),
                  if (route != null) ('Quãng đường', route!.distanceText),
                  if (route != null) ('Thời gian dự kiến', route!.durationText),
                ],
              ),
              if (place.marker.address.isNotEmpty) ...[
                const SizedBox(height: 12),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(
                      Icons.place_outlined,
                      size: 18,
                      color: Theme.of(context).colorScheme.primary,
                    ),
                    const SizedBox(width: 7),
                    Expanded(child: Text(place.marker.address)),
                  ],
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 10),
        FilledButton.icon(
          onPressed: onRoute,
          icon: const Icon(Icons.directions_outlined),
          label: const Text('Chỉ đường đến đây'),
        ),
        if (route != null) ...[
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              if (onSwitchVehicle != null) ...[
                ChoiceChip(
                  label: const Text('Xe máy'),
                  selected: vehicle == 'bike',
                  onSelected: (_) {
                    if (vehicle != 'bike') onSwitchVehicle!('bike');
                  },
                ),
                ChoiceChip(
                  label: const Text('Ô tô'),
                  selected: vehicle == 'car',
                  onSelected: (_) {
                    if (vehicle != 'car') onSwitchVehicle!('car');
                  },
                ),
              ],
              if (onExternalMap != null)
                OutlinedButton.icon(
                  onPressed: onExternalMap,
                  icon: const Icon(Icons.open_in_new, size: 16),
                  label: const Text('Bản đồ ngoài'),
                ),
              if (onStopRoute != null)
                TextButton.icon(
                  onPressed: onStopRoute,
                  icon: const Icon(Icons.close, size: 16),
                  label: const Text('Dừng'),
                ),
            ],
          ),
        ],
        if (place.marker.coverImageUrl != null)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 16),
            child: SizedBox(
              height: 182,
              child: ClipRRect(
                borderRadius: BorderRadius.circular(22),
                child: _PlaceImage(url: place.marker.coverImageUrl),
              ),
            ),
          ),
        if (hours.isNotEmpty) ...[
          const SizedBox(height: 10),
          DetailSection(
            title: 'Giờ tham quan',
            child: DetailFacts(
              facts: [
                for (final entry in hours)
                  (
                    formatTourismWeekdays(entry['weekdays']),
                    formatTourismHours(entry),
                  ),
              ],
            ),
          ),
        ],
        if (place.marker.description?.trim().isNotEmpty == true) ...[
          const SizedBox(height: 10),
          DetailSection(
            title: 'Giới thiệu',
            child: Text(place.marker.description!),
          ),
        ],
        if (contacts.isNotEmpty) ...[
          const SizedBox(height: 10),
          DetailSection(
            title: 'Liên hệ',
            child: DetailFacts(facts: contacts),
          ),
        ],
        if (p['visit_notes']?.toString().trim().isNotEmpty == true) ...[
          const SizedBox(height: 10),
          DetailSection(
            title: 'Lưu ý',
            child: Text(p['visit_notes'].toString()),
          ),
        ],
        for (final image in rows(p['media']))
          if (image['credit'] != null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(
                'Ảnh: ${image['credit']}',
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ),
        const SizedBox(height: 16),
        if (onReport != null)
          TextButton.icon(
            onPressed: onReport,
            icon: const Icon(Icons.flag_outlined),
            label: const Text('Báo thông tin chưa đúng'),
          ),
      ],
    );
  }
}

class _PlaceImage extends StatelessWidget {
  final String? url;
  const _PlaceImage({this.url});
  @override
  Widget build(BuildContext context) {
    final fallback = ColoredBox(
      color: Theme.of(context).colorScheme.surfaceContainerHighest,
      child: const Center(child: Icon(Icons.landscape_outlined)),
    );
    if (url == null || url!.isEmpty) return fallback;
    return Image.network(
      url!,
      fit: BoxFit.cover,
      webHtmlElementStrategy: WebHtmlElementStrategy.fallback,
      errorBuilder: (_, error, stack) => fallback,
    );
  }
}

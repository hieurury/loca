import 'package:flutter/material.dart';
import 'package:latlong2/latlong.dart';

import '../../core/services/mobile_api_service.dart';
import 'tourism_panel.dart';
import 'nearby_cards.dart' show serviceStatus;

class RadarResults extends StatelessWidget {
  final List<TourismPlace> places;
  final List<NearbyService> services;
  final LatLng center;
  final double radiusKm;
  final bool loading;
  final String? error;
  final List<String> tourismCategories;
  final String? selectedTourismCategory;
  final ValueChanged<String?>? onTourismCategoryChanged;
  final VoidCallback onRetry;
  final ValueChanged<TourismPlace> onPlace;
  final ValueChanged<NearbyService> onService;
  const RadarResults({
    super.key,
    required this.places,
    required this.services,
    required this.center,
    required this.radiusKm,
    required this.loading,
    this.error,
    this.tourismCategories = const [],
    this.selectedTourismCategory,
    this.onTourismCategoryChanged,
    required this.onRetry,
    required this.onPlace,
    required this.onService,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final entries = <({NearbyService marker, TourismPlace? place})>[
      for (final p in places) (marker: p.marker, place: p),
      for (final s in services) (marker: s, place: null),
    ];
    double distance(NearbyService s) => const Distance().as(
      LengthUnit.Meter,
      center,
      LatLng(s.latitude, s.longitude),
    );
    entries.sort((a, b) => distance(a.marker).compareTo(distance(b.marker)));
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                'Khám phá quanh đây',
                style: theme.textTheme.titleMedium,
              ),
            ),
            IconButton(
              tooltip: 'Tải lại danh sách',
              onPressed: loading ? null : onRetry,
              icon: const Icon(Icons.refresh),
            ),
          ],
        ),
        Text(
          '${entries.length} kết quả · Bán kính ${radiusKm.toInt()} km',
          style: theme.textTheme.bodySmall,
        ),
        if (tourismCategories.isNotEmpty) ...[
          const SizedBox(height: 8),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: const Text('Tất cả du lịch'),
                    selected: selectedTourismCategory == null,
                    onSelected: (_) => onTourismCategoryChanged?.call(null),
                  ),
                ),
                for (final cat in tourismCategories)
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      label: Text(cat),
                      selected: selectedTourismCategory == cat,
                      onSelected: (_) => onTourismCategoryChanged?.call(cat),
                    ),
                  ),
              ],
            ),
          ),
        ],
        if (loading) const LinearProgressIndicator(),
        if (error != null)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 12),
            child: Text(
              error!,
              style: TextStyle(color: theme.colorScheme.error),
            ),
          ),
        if (!loading && error == null && entries.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 20),
            child: Text(
              'Chưa có kết quả trong radar. Thử tăng bán kính hoặc đổi bộ lọc.',
            ),
          ),
        for (final entry in entries)
          ListTile(
            key: ValueKey(entry.marker.id),
            contentPadding: const EdgeInsets.symmetric(vertical: 6),
            leading: SizedBox.square(
              dimension: 48,
              child: ClipOval(
                child:
                    entry.marker.coverImageUrl == null &&
                        entry.marker.avatarUrl == null
                    ? ColoredBox(
                        color: theme.colorScheme.surfaceContainerLow,
                        child: Icon(
                          entry.place != null
                              ? Icons.place_outlined
                              : Icons.storefront_outlined,
                        ),
                      )
                    : Image.network(
                        entry.marker.avatarUrl ?? entry.marker.coverImageUrl!,
                        fit: BoxFit.cover,
                        webHtmlElementStrategy: WebHtmlElementStrategy.fallback,
                        errorBuilder: (_, error, stack) =>
                            const Icon(Icons.place_outlined),
                      ),
              ),
            ),
            title: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Text(
                    entry.marker.name,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                const SizedBox(width: 8),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 6,
                    vertical: 2,
                  ),
                  decoration: BoxDecoration(
                    color: theme.colorScheme.primaryContainer,
                    borderRadius: BorderRadius.circular(4),
                  ),
                  child: Text(
                    entry.place != null ? 'Du lịch' : 'Dịch vụ',
                    style: theme.textTheme.labelSmall?.copyWith(
                      color: theme.colorScheme.onPrimaryContainer,
                    ),
                  ),
                ),
              ],
            ),
            subtitle: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const SizedBox(height: 4),
                Text(
                  entry.marker.categoryName,
                  style: theme.textTheme.bodySmall,
                ),
                if (entry.place == null)
                  Text(
                    serviceStatus(entry.marker.operatingStatus),
                    style: theme.textTheme.bodySmall,
                  ),
              ],
            ),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => entry.place != null
                ? onPlace(entry.place!)
                : onService(entry.marker),
          ),
      ],
    );
  }
}

import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_shadows.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/theme/app_layout.dart';
import '../../../../core/services/mobile_api_service.dart';
import 'quick_place_sheet.dart';

class DiscoveryPanel extends StatelessWidget {
  final List<NearbyService> services;
  final bool isLoading;
  final String? error;
  final VoidCallback onRetry;
  final ValueChanged<NearbyService> onSelect;
  const DiscoveryPanel({
    super.key,
    required this.services,
    required this.isLoading,
    required this.onRetry,
    required this.onSelect,
    this.error,
  });
  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        borderRadius: AppRadius.lg,
        boxShadow: AppShadows.lg,
      ),
      padding: const EdgeInsets.only(top: AppLayout.md, bottom: AppLayout.sm),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppLayout.lg),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Khám phá quanh bạn',
                        style: AppTextStyles.heading(
                          color: theme.colorScheme.onSurface,
                        ),
                      ),
                      const SizedBox(height: AppLayout.xs),
                      Text(
                        isLoading
                            ? 'Đang tìm dịch vụ lân cận…'
                            : '${services.length} địa điểm trong khu vực',
                        style: AppTextStyles.caption(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  tooltip: 'Tải lại dịch vụ',
                  onPressed: isLoading ? null : onRetry,
                  icon: const Icon(LucideIcons.refresh_cw, size: 20),
                ),
              ],
            ),
          ),
          if (isLoading)
            const Padding(
              padding: EdgeInsets.all(AppLayout.lg),
              child: LinearProgressIndicator(minHeight: 2),
            )
          else if (error != null || services.isEmpty)
            Padding(
              padding: const EdgeInsets.all(AppLayout.lg),
              child: Row(
                children: [
                  Icon(
                    LucideIcons.search,
                    color: Theme.of(context).colorScheme.primary,
                  ),
                  const SizedBox(width: AppLayout.md),
                  Expanded(
                    child: Text(
                      error ?? 'Chưa tìm thấy dịch vụ. Thử từ khóa hoặc danh mục khác.',
                      style: AppTextStyles.body(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ),
                ],
              ),
            )
          else
            SizedBox(
              height:
                  112 + (MediaQuery.textScalerOf(context).scale(14) - 14) * 5,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.all(AppLayout.md),
                itemCount: services.length,
                separatorBuilder: (_, index) =>
                    const SizedBox(width: AppLayout.md),
                itemBuilder: (context, index) {
                  final service = services[index];
                  return SizedBox(
                    width: 272,
                    child: Material(
                      color: theme.colorScheme.surfaceContainerLow,
                      borderRadius: AppRadius.md,
                      child: InkWell(
                        borderRadius: AppRadius.md,
                        onTap: () => onSelect(service),
                        child: Padding(
                          padding: const EdgeInsets.all(AppLayout.md),
                          child: Row(
                            children: [
                              ClipRRect(
                                borderRadius: AppRadius.sm,
                                child: ServiceImage(
                                  url: service.avatarUrl,
                                  height: AppLayout.thumbnail,
                                  width: AppLayout.thumbnail,
                                ),
                              ),
                              const SizedBox(width: AppLayout.md),
                              Expanded(
                                child: Column(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      service.name,
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                      style: AppTextStyles.body(
                                        color: theme.colorScheme.onSurface,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                    const SizedBox(height: AppLayout.xs),
                                    Text(
                                      service.distanceMeters == null
                                          ? service.categoryName
                                          : '${formatMeters(service.distanceMeters!)} · ${service.categoryName}',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: AppTextStyles.caption(
                                        color:
                                            theme.colorScheme.onSurfaceVariant,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
        ],
      ),
    );
  }
}

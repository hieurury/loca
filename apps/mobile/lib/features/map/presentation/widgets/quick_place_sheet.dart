import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_shadows.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/theme/app_layout.dart';
import '../../../../core/services/mobile_api_service.dart';

class QuickPlaceSheet extends StatelessWidget {
  final NearbyService service;
  final VoidCallback? onDirectionsTap, onCallTap, onCloseTap;
  final bool isLoading;
  const QuickPlaceSheet({
    super.key,
    required this.service,
    this.onDirectionsTap,
    this.onCallTap,
    this.onCloseTap,
    this.isLoading = false,
  });
  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final available = service.operatingStatus == 'AVAILABLE';
    final status = switch (service.operatingStatus) {
      'AVAILABLE' => 'Sẵn sàng phục vụ',
      'BUSY' => 'Đang bận',
      'PAUSED' => 'Tạm nghỉ',
      _ => 'Ngoại tuyến',
    };
    return Container(
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        borderRadius: AppRadius.lg,
        boxShadow: AppShadows.lg,
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (service.coverImageUrl?.isNotEmpty == true)
            ServiceImage(
              url: service.coverImageUrl,
              height: AppLayout.cover,
              width: double.infinity,
            ),
          Padding(
            padding: const EdgeInsets.all(AppLayout.lg),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        service.categoryName.toUpperCase(),
                        style: AppTextStyles.caption(
                          color: Theme.of(context).colorScheme.primary,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    IconButton(
                      tooltip: 'Đóng chi tiết',
                      onPressed: onCloseTap,
                      icon: const Icon(LucideIcons.x, size: 20),
                    ),
                  ],
                ),
                Text(
                  service.name,
                  style: AppTextStyles.title(
                    color: theme.colorScheme.onSurface,
                  ),
                ),
                const SizedBox(height: AppLayout.sm),
                Wrap(
                  spacing: AppLayout.md,
                  runSpacing: AppLayout.sm,
                  children: [
                    Text(
                      status,
                      style: AppTextStyles.caption(
                        color: available
                            ? theme.colorScheme.primary
                            : theme.colorScheme.onSurfaceVariant,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    if (service.distanceMeters != null)
                      Text(
                        formatMeters(service.distanceMeters!),
                        style: AppTextStyles.caption(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: AppLayout.md),
                Text(
                  service.address,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: AppTextStyles.body(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
                if (service.description?.isNotEmpty == true) ...[
                  const SizedBox(height: AppLayout.sm),
                  Text(
                    service.description!,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: AppTextStyles.body(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
                const SizedBox(height: AppLayout.lg),
                Row(
                  children: [
                    Expanded(
                      child: FilledButton.icon(
                        onPressed: isLoading ? null : onDirectionsTap,
                        icon: isLoading
                            ? const SizedBox.square(
                                dimension: 16,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                ),
                              )
                            : const Icon(LucideIcons.navigation, size: 18),
                        label: Text(
                          isLoading ? 'Đang tìm tuyến…' : 'Xem đường đi',
                        ),
                      ),
                    ),
                    if (service.phone?.isNotEmpty == true) ...[
                      const SizedBox(width: AppLayout.sm),
                      IconButton.filledTonal(
                        tooltip: 'Xem số điện thoại',
                        onPressed: onCallTap,
                        icon: const Icon(LucideIcons.phone, size: 20),
                      ),
                    ],
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

String formatMeters(double meters) => meters < 1000
    ? '${meters.round()} m'
    : '${(meters / 1000).toStringAsFixed(1)} km';

class ServiceImage extends StatelessWidget {
  final String? url;
  final double height, width;
  const ServiceImage({
    super.key,
    this.url,
    required this.height,
    required this.width,
  });
  @override
  Widget build(BuildContext context) {
    final placeholder = Container(
      height: height,
      width: width,
      color: Theme.of(context).colorScheme.surfaceContainerHighest,
      child: Icon(
        LucideIcons.store,
        color: Theme.of(context).colorScheme.primary,
        size: 24,
      ),
    );
    return url?.isNotEmpty != true
        ? placeholder
        : Image.network(
            url!,
            height: height,
            width: width,
            fit: BoxFit.cover,
            errorBuilder: (_, error, stack) => placeholder,
            loadingBuilder: (_, child, progress) =>
                progress == null ? child : placeholder,
          );
  }
}

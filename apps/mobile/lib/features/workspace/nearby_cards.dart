import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/services/mobile_api_service.dart';
import '../../core/widgets/service_icon.dart';
import '../../core/theme/app_layout.dart';
import '../map/presentation/widgets/quick_place_sheet.dart';

/// Shared identity block for nearby cards and the selected service sheet.
class ServiceAvatar extends StatelessWidget {
  final NearbyService service;
  const ServiceAvatar({super.key, required this.service});
  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(AppLayout.cardRadius),
      child:
          service.avatarUrl?.isNotEmpty == true ||
              service.coverImageUrl?.isNotEmpty == true
          ? ServiceImage(
              url: service.avatarUrl ?? service.coverImageUrl,
              height: AppLayout.serviceAvatar,
              width: AppLayout.serviceAvatar,
            )
          : ServiceIcon(
              kind: ServiceIconKind.fromCategory(
                service.categorySlug,
                service.categoryName,
                service.name,
              ),
              width: AppLayout.serviceAvatar,
              height: AppLayout.serviceAvatar,
            ),
    );
  }
}

String serviceStatus(String status) => switch (status) {
  'AVAILABLE' => 'Đang hoạt động',
  'BUSY' => 'Đang bận',
  'PAUSED' => 'Tạm nghỉ',
  _ => 'Ngoại tuyến',
};

class NearbyCards extends StatelessWidget {
  final List<NearbyService> services;
  final ValueChanged<NearbyService> onSelect;
  const NearbyCards({
    super.key,
    required this.services,
    required this.onSelect,
  });
  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    if (services.isEmpty) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: AppLayout.lg),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const ServiceIcon(
              kind: ServiceIconKind.neighborhood,
              width: AppLayout.serviceAvatar,
              height: AppLayout.serviceAvatar,
            ),
            const SizedBox(width: AppLayout.md),
            Expanded(
              child: Text(
                'Chưa có dịch vụ trong phạm vi này. Thử tăng phạm vi tìm kiếm.',
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
            ),
          ],
        ),
      );
    }
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (var index = 0; index < services.length; index++) ...[
          if (index > 0) const SizedBox(height: AppLayout.md),
          DecoratedBox(
            decoration: BoxDecoration(
              color: theme.colorScheme.surface,
              borderRadius: BorderRadius.circular(AppLayout.cardRadius),
              border: Border.all(color: theme.colorScheme.outline),
            ),
            child: Material(
              color: Colors.transparent,
              borderRadius: BorderRadius.circular(AppLayout.cardRadius),
              child: InkWell(
                borderRadius: BorderRadius.circular(AppLayout.cardRadius),
                onTap: () => onSelect(services[index]),
                child: Padding(
                  padding: const EdgeInsets.all(AppLayout.md),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.center,
                    children: [
                      ServiceAvatar(service: services[index]),
                      const SizedBox(width: AppLayout.md),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              services[index].name,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: theme.textTheme.titleSmall?.copyWith(
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            const SizedBox(height: AppLayout.xs),
                            Text(
                              services[index].categoryName,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: theme.textTheme.bodySmall,
                            ),
                            const SizedBox(height: AppLayout.xs),
                            Text(
                              serviceStatus(services[index].operatingStatus),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: theme.textTheme.bodySmall?.copyWith(
                                color:
                                    services[index].operatingStatus ==
                                        'AVAILABLE'
                                    ? theme.colorScheme.primary
                                    : theme.colorScheme.onSurfaceVariant,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: AppLayout.sm),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          if (services[index].distanceMeters != null)
                            Text(
                              formatMeters(services[index].distanceMeters!),
                              style: theme.textTheme.bodySmall?.copyWith(
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          const SizedBox(height: AppLayout.sm),
                          Icon(
                            LucideIcons.chevron_right,
                            size: AppLayout.iconSmall,
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ],
    );
  }
}

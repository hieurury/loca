import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/services/mobile_api_service.dart';
import '../../core/theme/app_layout.dart';
import '../../core/theme/app_radius.dart';
import '../map/presentation/widgets/quick_place_sheet.dart';
import 'nearby_cards.dart';

/// Native translation of the selected Sleek service-detail screen.
/// Capability and address values are supplied by the existing workspace.
class ServiceDetailPanel extends StatelessWidget {
  final NearbyService service;
  final String address;
  final DirectionsRoute? route;
  final bool loadingRoute, owner, bookingEnabled, available;
  final VoidCallback onClose, onRoute, onBook, onManage;
  const ServiceDetailPanel({
    super.key,
    required this.service,
    required this.address,
    this.route,
    required this.loadingRoute,
    required this.owner,
    required this.bookingEnabled,
    required this.available,
    required this.onClose,
    required this.onRoute,
    required this.onBook,
    required this.onManage,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context), colors = theme.colorScheme;
    Widget fact(String label, String value) => Padding(
      padding: const EdgeInsets.all(AppLayout.md),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: theme.textTheme.bodySmall),
          const SizedBox(height: AppLayout.xs),
          Text(value, style: theme.textTheme.titleSmall),
        ],
      ),
    );
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            ServiceAvatar(service: service),
            const SizedBox(width: AppLayout.md),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(service.name, style: theme.textTheme.titleLarge),
                  Text(service.categoryName, style: theme.textTheme.bodySmall),
                  const SizedBox(height: AppLayout.xs),
                  Text(
                    serviceStatus(service.operatingStatus),
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: service.operatingStatus == 'AVAILABLE'
                          ? colors.primary
                          : colors.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ),
            IconButton(
              tooltip: 'Đóng chi tiết',
              onPressed: onClose,
              icon: const Icon(LucideIcons.x),
            ),
          ],
        ),
        const SizedBox(height: AppLayout.lg),
        DecoratedBox(
          decoration: BoxDecoration(
            border: Border.all(color: colors.outline),
            borderRadius: AppRadius.md,
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.all(AppLayout.md),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(
                      LucideIcons.map_pin,
                      size: AppLayout.icon,
                      color: colors.onSurfaceVariant,
                    ),
                    const SizedBox(width: AppLayout.md),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            service.isMobile ? 'Địa chỉ hiện tại' : 'Địa chỉ',
                            style: theme.textTheme.bodySmall,
                          ),
                          const SizedBox(height: AppLayout.xs),
                          Text(
                            address.isEmpty ? 'Chưa có địa chỉ' : address,
                            style: theme.textTheme.bodyMedium,
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              const Divider(height: 1),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: fact(
                      route == null ? 'Khoảng cách gần đúng' : 'Quãng đường',
                      route?.distanceText ??
                          (service.distanceMeters == null
                              ? 'Chưa có dữ liệu'
                              : formatMeters(service.distanceMeters!)),
                    ),
                  ),
                  Expanded(
                    child: fact(
                      'Thời gian di chuyển',
                      loadingRoute
                          ? 'Đang tìm tuyến…'
                          : route?.durationText ?? 'Chưa tính tuyến',
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
        if (service.description?.isNotEmpty == true)
          Padding(
            padding: const EdgeInsets.only(top: AppLayout.md),
            child: Text(
              service.description!,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: colors.onSurfaceVariant,
              ),
            ),
          ),
        const SizedBox(height: AppLayout.lg),
        if (owner)
          FilledButton.icon(
            onPressed: onManage,
            icon: const Icon(LucideIcons.settings_2),
            label: const Text('Quản lý dịch vụ'),
          )
        else ...[
          OutlinedButton.icon(
            onPressed: loadingRoute ? null : onRoute,
            icon: const Icon(LucideIcons.navigation, size: AppLayout.icon),
            label: Text(loadingRoute ? 'Đang tìm tuyến…' : 'Xem đường đi'),
          ),
          if (bookingEnabled) ...[
            const SizedBox(height: AppLayout.sm),
            FilledButton(
              onPressed: available ? onBook : null,
              child: Text(
                available ? 'Đặt phương tiện' : 'Hiện chưa nhận khách',
              ),
            ),
          ],
        ],
      ],
    );
  }
}

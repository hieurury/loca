import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_shadows.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/theme/app_layout.dart';

class NavigationBottomHud extends StatelessWidget {
  final int remainingSeconds;
  final double remainingMeters, progress;
  final String destinationTitle;
  final bool isSimulating, isFollowCamera, hasArrived;
  final VoidCallback onToggleSimulation, onToggleFollowCamera, onStopNavigation;
  const NavigationBottomHud({
    super.key,
    required this.remainingSeconds,
    required this.remainingMeters,
    required this.destinationTitle,
    required this.isSimulating,
    required this.isFollowCamera,
    required this.onToggleSimulation,
    required this.onToggleFollowCamera,
    required this.onStopNavigation,
    this.progress = 0,
    this.hasArrived = false,
  });
  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      padding: const EdgeInsets.all(AppLayout.lg),
      decoration: BoxDecoration(
        color: theme.colorScheme.surface,
        borderRadius: AppRadius.lg,
        boxShadow: AppShadows.lg,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  hasArrived
                      ? 'Đã đến điểm đến'
                      : '${(remainingSeconds / 60).ceil()} phút',
                  style: AppTextStyles.title(
                    color: Theme.of(context).colorScheme.primary,
                  ),
                ),
              ),
              IconButton(
                tooltip: 'Đóng tuyến đường',
                onPressed: onStopNavigation,
                icon: const Icon(LucideIcons.x, size: 20),
              ),
            ],
          ),
          Text(
            destinationTitle,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: AppTextStyles.body(
              color: theme.colorScheme.onSurface,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: AppLayout.xs),
          Text(
            '${remainingMeters < 1000 ? '${remainingMeters.round()} m' : '${(remainingMeters / 1000).toStringAsFixed(1)} km'} · ${isSimulating
                ? 'Đang mô phỏng'
                : hasArrived
                ? 'Kết thúc mô phỏng'
                : 'Xem trước tuyến đường'}',
            style: AppTextStyles.caption(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: AppLayout.lg),
          ClipRRect(
            borderRadius: AppRadius.sm,
            child: LinearProgressIndicator(
              value: progress.clamp(0, 1),
              minHeight: 4,
              color: Theme.of(context).colorScheme.primary,
            ),
          ),
          const SizedBox(height: AppLayout.md),
          Row(
            children: [
              Expanded(
                child: FilledButton.icon(
                  onPressed: hasArrived ? null : onToggleSimulation,
                  icon: Icon(
                    isSimulating ? LucideIcons.pause : LucideIcons.play,
                    size: 18,
                  ),
                  label: Text(
                    isSimulating
                        ? 'Tạm dừng'
                        : progress > 0
                        ? 'Tiếp tục mô phỏng'
                        : 'Thử hành trình',
                  ),
                ),
              ),
              const SizedBox(width: AppLayout.sm),
              IconButton.filledTonal(
                tooltip: isFollowCamera
                    ? 'Xem toàn tuyến'
                    : 'Theo vị trí mô phỏng',
                onPressed: onToggleFollowCamera,
                icon: Icon(
                  isFollowCamera ? LucideIcons.expand : LucideIcons.crosshair,
                  size: 20,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

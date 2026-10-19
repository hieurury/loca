import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_shadows.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/theme/app_layout.dart';

class NavigationTurnBanner extends StatelessWidget {
  final int distanceMeters;
  final String instruction, nextStreet;
  final IconData maneuverIcon;
  const NavigationTurnBanner({
    super.key,
    required this.distanceMeters,
    required this.instruction,
    required this.nextStreet,
    this.maneuverIcon = LucideIcons.arrow_up,
  });
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(AppLayout.lg),
    decoration: const BoxDecoration(
      color: AppColors.primary,
      borderRadius: AppRadius.lg,
      boxShadow: AppShadows.md,
    ),
    child: Row(
      children: [
        Icon(maneuverIcon, size: 32, color: Colors.white),
        const SizedBox(width: AppLayout.lg),
        Expanded(
          child: AnimatedSwitcher(
            duration: AppLayout.duration(context),
            child: Column(
              key: ValueKey(instruction),
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  distanceMeters < 1000
                      ? '$distanceMeters m'
                      : '${(distanceMeters / 1000).toStringAsFixed(1)} km',
                  style: AppTextStyles.title(color: Colors.white),
                ),
                const SizedBox(height: AppLayout.xs),
                Text(
                  instruction,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: AppTextStyles.body(color: Colors.white),
                ),
                if (nextStreet.isNotEmpty)
                  Text(
                    nextStreet,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppTextStyles.caption(color: Colors.white),
                  ),
              ],
            ),
          ),
        ),
      ],
    ),
  );
}

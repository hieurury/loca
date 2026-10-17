import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_shadows.dart';
import '../../../../core/theme/app_text_styles.dart';

class MapSearchBar extends StatelessWidget {
  final TextEditingController? controller;
  final ValueChanged<String>? onChanged;
  final VoidCallback? onFilterTap;
  final VoidCallback? onProfileTap;

  const MapSearchBar({
    super.key,
    this.controller,
    this.onChanged,
    this.onFilterTap,
    this.onProfileTap,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final surfaceColor = isDark ? AppColors.darkSurface : AppColors.lightSurface;
    final borderColor = isDark ? AppColors.darkBorder : AppColors.lightBorder;
    final textMuted = isDark ? AppColors.darkTextMuted : AppColors.lightTextMuted;

    return Container(
      decoration: BoxDecoration(
        color: surfaceColor,
        borderRadius: AppRadius.md,
        border: Border.all(color: borderColor, width: 1),
        boxShadow: AppShadows.md,
      ),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      child: Row(
        children: [
          // Icon kính lúp tìm kiếm
          const Icon(
            LucideIcons.search,
            size: 20,
            color: AppColors.primary,
          ),
          const SizedBox(width: 10),

          // Ô nhập liệu tìm kiếm
          Expanded(
            child: TextField(
              controller: controller,
              onChanged: onChanged,
              style: AppTextStyles.body(
                color: isDark ? AppColors.darkText : AppColors.lightText,
              ),
              decoration: InputDecoration(
                hintText: 'Tìm dịch vụ, địa điểm lân cận...',
                hintStyle: AppTextStyles.body(color: textMuted),
                border: InputBorder.none,
                isDense: true,
                contentPadding: const EdgeInsets.symmetric(vertical: 8),
              ),
            ),
          ),

          // Vạch ngăn cách tinh tế
          Container(
            height: 20,
            width: 1,
            color: borderColor,
            margin: const EdgeInsets.symmetric(horizontal: 6),
          ),

          // Nút bộ lọc
          IconButton(
            onPressed: onFilterTap,
            icon: Icon(
              LucideIcons.sliders_horizontal,
              size: 19,
              color: textMuted,
            ),
            splashRadius: 20,
            padding: EdgeInsets.zero,
            constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
            tooltip: 'Bộ lọc dịch vụ',
          ),

          // Nút hồ sơ / menu
          if (onProfileTap != null) ...[
            const SizedBox(width: 4),
            InkWell(
              onTap: onProfileTap,
              borderRadius: AppRadius.full,
              child: Container(
                width: 28,
                height: 28,
                decoration: BoxDecoration(
                  color: AppColors.primarySubtleLight,
                  shape: BoxShape.circle,
                  border: Border.all(color: AppColors.primary, width: 1.5),
                ),
                child: const Icon(
                  LucideIcons.user,
                  size: 16,
                  color: AppColors.primary,
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_radius.dart';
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
        color: surfaceColor.withValues(alpha: 0.96),
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: borderColor.withValues(alpha: 0.8), width: 1),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: isDark ? 0.35 : 0.08),
            blurRadius: 16,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
      child: Row(
        children: [
          // Icon kính lúp tìm kiếm
          const Icon(
            LucideIcons.search,
            size: 19,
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
                contentPadding: const EdgeInsets.symmetric(vertical: 10),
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
              size: 18,
              color: textMuted,
            ),
            splashRadius: 20,
            padding: EdgeInsets.zero,
            constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
            tooltip: 'Bộ lọc dịch vụ',
          ),

          // Nút hồ sơ / avatar
          if (onProfileTap != null) ...[
            const SizedBox(width: 4),
            InkWell(
              onTap: onProfileTap,
              borderRadius: AppRadius.full,
              child: Container(
                width: 30,
                height: 30,
                decoration: BoxDecoration(
                  color: AppColors.primarySubtleLight,
                  shape: BoxShape.circle,
                  border: Border.all(color: AppColors.primary, width: 1.5),
                ),
                child: const Center(
                  child: Icon(LucideIcons.user, size: 16, color: AppColors.primary),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

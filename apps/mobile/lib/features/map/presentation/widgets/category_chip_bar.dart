import 'package:flutter/material.dart';
import '../../../../core/constants/service_catalog.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_shadows.dart';
import '../../../../core/theme/app_text_styles.dart';

class CategoryChipBar extends StatelessWidget {
  final String selectedSlug;
  final ValueChanged<String> onSelected;

  const CategoryChipBar({
    super.key,
    required this.selectedSlug,
    required this.onSelected,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final surfaceColor = isDark ? AppColors.darkSurface : AppColors.lightSurface;
    final borderColor = isDark ? AppColors.darkBorder : AppColors.lightBorder;
    final textMuted = isDark ? AppColors.darkTextMuted : AppColors.lightTextMuted;
    final textColor = isDark ? AppColors.darkText : AppColors.lightText;

    return SizedBox(
      height: 40,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 16),
        itemCount: ServiceCatalog.categories.length,
        separatorBuilder: (context, index) => const SizedBox(width: 8),
        itemBuilder: (context, index) {
          final item = ServiceCatalog.categories[index];
          final isSelected = item.slug == selectedSlug;

          return InkWell(
            onTap: () => onSelected(item.slug),
            borderRadius: AppRadius.sm,
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 200),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: isSelected
                    ? (isDark ? AppColors.primarySubtleDark : AppColors.primarySubtleLight)
                    : surfaceColor,
                borderRadius: AppRadius.sm,
                border: Border.all(
                  color: isSelected ? AppColors.primary : borderColor,
                  width: isSelected ? 1.5 : 1,
                ),
                boxShadow: isSelected ? AppShadows.sm : null,
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    item.icon,
                    size: 16,
                    color: isSelected ? AppColors.primary : item.color,
                  ),
                  const SizedBox(width: 6),
                  Text(
                    item.name,
                    style: AppTextStyles.caption(
                      color: isSelected ? AppColors.primary : (isSelected ? textColor : textMuted),
                      fontWeight: isSelected ? FontWeight.w600 : FontWeight.w500,
                    ),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

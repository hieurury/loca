import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_shadows.dart';
import '../../../../core/theme/app_text_styles.dart';
import '../../../../core/theme/app_layout.dart';
import '../../../../core/constants/service_catalog.dart';

class CategoryChipBar extends StatelessWidget {
  final List<ServiceCategoryItem> categories;
  final String selectedSlug;
  final ValueChanged<String> onSelected;
  const CategoryChipBar({
    super.key,
    this.categories = const [],
    required this.selectedSlug,
    required this.onSelected,
  });
  @override
  Widget build(BuildContext context) => SizedBox(
    height: AppLayout.control,
    child: ListView.separated(
      scrollDirection: Axis.horizontal,
      padding: const EdgeInsets.symmetric(horizontal: AppLayout.lg),
      itemCount: categories.length + 1,
      separatorBuilder: (_, index) => const SizedBox(width: AppLayout.sm),
      itemBuilder: (context, index) {
        final item = index == 0 ? ServiceCatalog.all : categories[index - 1];
        final selected = item.slug == selectedSlug;
        return Semantics(
          selected: selected,
          button: true,
          child: AnimatedContainer(
            duration: AppLayout.duration(context),
            curve: Curves.easeOutCubic,
            decoration: BoxDecoration(
              color: selected
                  ? AppColors.primary
                  : Theme.of(context).colorScheme.surface,
              borderRadius: AppRadius.md,
              boxShadow: AppShadows.sm,
            ),
            child: Material(
              color: Colors.transparent,
              child: InkWell(
                borderRadius: AppRadius.md,
                onTap: () => onSelected(item.slug),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: AppLayout.md),
                  child: Row(
                    children: [
                      Icon(
                        item.icon,
                        size: 16,
                        color: selected ? Colors.white : AppColors.primary,
                      ),
                      const SizedBox(width: AppLayout.sm),
                      Text(
                        item.name,
                        style: AppTextStyles.caption(
                          color: selected
                              ? Colors.white
                              : Theme.of(context).colorScheme.onSurface,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        );
      },
    ),
  );
}

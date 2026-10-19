import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../../../core/constants/service_catalog.dart';
import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_shadows.dart';
import '../../../../core/theme/app_layout.dart';

class MapSearchBar extends StatelessWidget {
  final TextEditingController controller;
  final ValueChanged<String>? onChanged;
  final Set<String> selectedCategories;
  final ValueChanged<Set<String>>? onCategoriesChanged;
  const MapSearchBar({
    super.key,
    required this.controller,
    this.onChanged,
    this.selectedCategories = const {},
    this.onCategoriesChanged,
  });
  @override
  Widget build(BuildContext context) => Material(
    color: Theme.of(context).colorScheme.surface,
    borderRadius: AppRadius.md,
    child: Container(
      decoration: const BoxDecoration(
        borderRadius: AppRadius.md,
        boxShadow: AppShadows.sm,
      ),
      child: Row(
        children: [
          const Padding(
            padding: EdgeInsets.only(left: AppLayout.lg),
            child: Icon(LucideIcons.search, size: 20),
          ),
          Expanded(
            child: TextField(
              controller: controller,
              onChanged: onChanged,
              textInputAction: TextInputAction.search,
              onSubmitted: (_) => FocusScope.of(context).unfocus(),
              decoration: InputDecoration(
                hintText: 'Tìm dịch vụ quanh bạn',
                border: InputBorder.none,
                contentPadding: const EdgeInsets.all(AppLayout.md),
                suffixIcon: ValueListenableBuilder<TextEditingValue>(
                  valueListenable: controller,
                  builder: (_, value, child) => value.text.isEmpty
                      ? const SizedBox.shrink()
                      : IconButton(
                          tooltip: 'Xóa tìm kiếm',
                          onPressed: () {
                            controller.clear();
                            onChanged?.call('');
                          },
                          icon: const Icon(LucideIcons.x, size: 18),
                        ),
                ),
              ),
            ),
          ),
          MenuAnchor(
            builder: (context, menu, child) => Tooltip(
              message: 'Lọc danh mục',
              child: TextButton(
                onPressed: () {
                  FocusScope.of(context).unfocus();
                  menu.isOpen ? menu.close() : menu.open();
                },
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(LucideIcons.sliders_horizontal, size: 18),
                    if (selectedCategories.isNotEmpty) ...[
                      const SizedBox(width: AppLayout.xs),
                      Text('${selectedCategories.length}'),
                    ],
                    const Icon(LucideIcons.chevron_down, size: 14),
                  ],
                ),
              ),
            ),
            menuChildren: [
              CheckboxMenuButton(
                closeOnActivate: false,
                value: selectedCategories.isEmpty,
                onChanged: (_) => onCategoriesChanged?.call({}),
                child: const Text('Tất cả'),
              ),
              ...ServiceCatalog.categories
                  .where((c) => c.slug != 'all')
                  .map(
                    (category) => CheckboxMenuButton(
                      closeOnActivate: false,
                      value: selectedCategories.contains(category.slug),
                      onChanged: (value) {
                        final next = Set<String>.of(selectedCategories);
                        value == true
                            ? next.add(category.slug)
                            : next.remove(category.slug);
                        onCategoriesChanged?.call(next);
                      },
                      child: Text(category.name),
                    ),
                  ),
            ],
          ),
        ],
      ),
    ),
  );
}

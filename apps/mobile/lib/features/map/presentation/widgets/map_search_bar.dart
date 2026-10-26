import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import 'category_sheet.dart';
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
        boxShadow: AppShadows.md,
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
                hintText: 'Tìm dịch vụ',
                filled: false,
                enabledBorder: InputBorder.none,
                focusedBorder: InputBorder.none,
                disabledBorder: InputBorder.none,
                isDense: true,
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
          IconButton(
            tooltip: 'Lọc danh mục',
            onPressed: () {
              FocusScope.of(context).unfocus();
              showModalBottomSheet<void>(
                context: context,
                useSafeArea: true,
                isScrollControlled: true,
                constraints: BoxConstraints(
                  maxHeight: MediaQuery.sizeOf(context).height * .85,
                ),
                builder: (_) => CategorySheet(
                  selected: selectedCategories,
                  onChanged: (value) => onCategoriesChanged?.call(value),
                ),
              );
            },
            icon: Badge(
              isLabelVisible: selectedCategories.isNotEmpty,
              label: Text('${selectedCategories.length}'),
              child: const Icon(
                LucideIcons.sliders_horizontal,
                size: AppLayout.icon,
              ),
            ),
          ),
        ],
      ),
    ),
  );
}

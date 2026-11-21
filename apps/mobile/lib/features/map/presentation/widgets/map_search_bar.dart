import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import 'category_sheet.dart';
import '../../../../core/constants/service_catalog.dart';
import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_layout.dart';

class MapSearchBar extends StatelessWidget {
  final TextEditingController controller;
  final String hintText;
  final ValueChanged<String>? onChanged;
  final List<ServiceCategoryItem> categories;
  final String? categoryError;
  final VoidCallback? onRetryCategories;
  final Set<String> selectedCategories;
  final ValueChanged<Set<String>>? onCategoriesChanged;
  const MapSearchBar({
    super.key,
    required this.controller,
    this.hintText = 'Tìm dịch vụ',
    this.onChanged,
    this.categories = const [],
    this.categoryError,
    this.onRetryCategories,
    this.selectedCategories = const {},
    this.onCategoriesChanged,
  });
  @override
  Widget build(BuildContext context) => Material(
    color: Theme.of(context).colorScheme.surface,
    borderRadius: AppRadius.md,
    child: Container(
      decoration: const BoxDecoration(borderRadius: AppRadius.md),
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
                hintText: hintText,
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
                  categories: categories,
                  error: categoryError,
                  onRetry: () {
                    Navigator.pop(context);
                    onRetryCategories?.call();
                  },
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

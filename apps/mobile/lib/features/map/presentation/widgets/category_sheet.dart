import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../../../core/constants/service_catalog.dart';
import '../../../../core/theme/app_layout.dart';
import '../../../../core/widgets/service_icon.dart';

class CategorySheet extends StatefulWidget {
  final Set<String> selected;
  final ValueChanged<Set<String>> onChanged;
  const CategorySheet({
    super.key,
    required this.selected,
    required this.onChanged,
  });
  @override
  State<CategorySheet> createState() => _CategorySheetState();
}

class _CategorySheetState extends State<CategorySheet> {
  late Set<String> selected = Set.of(widget.selected);
  void change(Set<String> value) {
    setState(() => selected = value);
    widget.onChanged(Set.of(value));
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final categories = ServiceCatalog.categories
        .where((c) => c.slug != 'all')
        .toList();
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(
          AppLayout.lg,
          0,
          AppLayout.lg,
          AppLayout.lg,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    'Khám phá dịch vụ',
                    style: theme.textTheme.titleLarge,
                  ),
                ),
                IconButton(
                  tooltip: 'Đóng danh mục',
                  onPressed: () => Navigator.pop(context),
                  icon: const Icon(LucideIcons.x),
                ),
              ],
            ),
            Text(
              'Chọn những dịch vụ bạn muốn thấy trên bản đồ.',
              style: theme.textTheme.bodySmall,
            ),
            const SizedBox(height: AppLayout.md),
            Align(
              alignment: Alignment.centerLeft,
              child: FilterChip(
                label: const Text('Tất cả'),
                selected: selected.isEmpty,
                onSelected: (_) => change({}),
              ),
            ),
            const SizedBox(height: AppLayout.sm),
            Flexible(
              child: SingleChildScrollView(
                child: Column(
                  children: categories.map((category) {
                    final active = selected.contains(category.slug);
                    return Padding(
                      padding: const EdgeInsets.only(bottom: AppLayout.sm),
                      child: Material(
                        color: active
                            ? theme.colorScheme.primaryContainer
                            : theme.colorScheme.surfaceContainerLow,
                        borderRadius: BorderRadius.circular(
                          AppLayout.cardRadius,
                        ),
                        clipBehavior: Clip.antiAlias,
                        child: ListTile(
                          contentPadding: const EdgeInsets.symmetric(
                            horizontal: AppLayout.md,
                          ),
                          leading: ServiceIcon(
                            kind: ServiceIconKind.fromCategory(
                              category.slug,
                              category.name,
                            ),
                            width: AppLayout.serviceAvatar,
                            height: AppLayout.serviceAvatar,
                          ),
                          title: Text(
                            category.name,
                            style: theme.textTheme.bodyMedium,
                          ),
                          trailing: Icon(
                            active
                                ? LucideIcons.square_check
                                : LucideIcons.square,
                            size: AppLayout.icon,
                            color: active
                                ? theme.colorScheme.primary
                                : theme.colorScheme.onSurfaceVariant,
                          ),
                          selected: active,
                          onTap: () {
                            final next = Set<String>.of(selected);
                            active
                                ? next.remove(category.slug)
                                : next.add(category.slug);
                            change(next);
                          },
                        ),
                      ),
                    );
                  }).toList(),
                ),
              ),
            ),
            const SizedBox(height: AppLayout.lg),
            FilledButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Xem trên bản đồ'),
            ),
          ],
        ),
      ),
    );
  }
}

import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../theme/app_colors.dart';

/// ServiceCategoryItem — Đại diện cho một danh mục dịch vụ trong hệ thống LOCA
class ServiceCategoryItem {
  final String slug;
  final String name;
  final IconData icon;
  final Color color;

  const ServiceCategoryItem({
    required this.slug,
    required this.name,
    required this.icon,
    required this.color,
  });
}

/// API taxonomy is authoritative; presentation never creates service definitions.
class ServiceCatalog {
  ServiceCatalog._();
  static const all = ServiceCategoryItem(
    slug: 'all',
    name: 'Tất cả',
    icon: LucideIcons.layout_grid,
    color: AppColors.primary,
  );
  static List<ServiceCategoryItem> fromApi(List<Map<String, dynamic>> rows) => [
    for (final row in rows)
      if (row['isActive'] != false &&
          row['slug'] is String &&
          row['name'] is String)
        ServiceCategoryItem(
          slug: row['slug'] as String,
          name: row['name'] as String,
          icon: switch (row['slug']) {
            'an-uong' => LucideIcons.utensils,
            'di-chuyen' => LucideIcons.car,
            'van-tai' => LucideIcons.truck,
            'sua-chua-cuu-ho' => LucideIcons.wrench,
            _ => LucideIcons.store,
          },
          color: switch (row['slug']) {
            'an-uong' => AppColors.catFood,
            'di-chuyen' || 'van-tai' => AppColors.catTransport,
            'sua-chua-cuu-ho' => AppColors.catRepair,
            _ => AppColors.catOther,
          },
        ),
  ];
}

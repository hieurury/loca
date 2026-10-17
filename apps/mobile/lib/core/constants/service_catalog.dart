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

/// LOCA_SERVICE_CATEGORIES — Danh mục dịch vụ chuẩn hoá theo docs/DESIGN_SYSTEM.md
class ServiceCatalog {
  ServiceCatalog._();

  static const List<ServiceCategoryItem> categories = [
    ServiceCategoryItem(
      slug: 'all',
      name: 'Tất cả',
      icon: LucideIcons.layout_grid,
      color: AppColors.primary,
    ),
    ServiceCategoryItem(
      slug: 'di-chuyen',
      name: 'Di chuyển & Vận tải',
      icon: LucideIcons.car,
      color: AppColors.catTransport,
    ),
    ServiceCategoryItem(
      slug: 'an-uong',
      name: 'Ẩm thực & Đồ uống',
      icon: LucideIcons.utensils,
      color: AppColors.catFood,
    ),
    ServiceCategoryItem(
      slug: 'thuc-pham',
      name: 'Thực phẩm & Nông sản',
      icon: LucideIcons.shopping_bag,
      color: AppColors.catGrocery,
    ),
    ServiceCategoryItem(
      slug: 'sua-chua',
      name: 'Sửa chữa & Kỹ thuật',
      icon: LucideIcons.wrench,
      color: AppColors.catRepair,
    ),
    ServiceCategoryItem(
      slug: 'luu-tru',
      name: 'Lưu trú & Khách sạn',
      icon: LucideIcons.bed,
      color: AppColors.catHotel,
    ),
    ServiceCategoryItem(
      slug: 'lam-dep-suc-khoe',
      name: 'Làm đẹp & Sức khỏe',
      icon: LucideIcons.sparkles,
      color: AppColors.catBeauty,
    ),
    ServiceCategoryItem(
      slug: 'dich-vu-khac',
      name: 'Dịch vụ khác',
      icon: LucideIcons.layers,
      color: AppColors.catOther,
    ),
  ];
}

import 'package:flutter/material.dart';

/// AppColors — Bảng màu nhận diện chuẩn LOCA theo `docs/DESIGN_SYSTEM.md`
/// Thiết kế màn hình ứng dụng theo design-taste-frontend.
class AppColors {
  AppColors._();
  static const Color artBackground = Color(0xFFFAFAF9);
  static const Color catRepair = Color(0xFFB39457);

  // ─── Thương hiệu & Hành động (Brand & Action) ───
  static const Color primary = Color(0xFF147D8D); // Map workspace primary
  static const Color primaryDark = Color(0xFF61CDDA);
  static const Color primaryHover = Color(0xFF0D6371); // Map workspace hover
  static const Color primarySubtleLight = Color(0xFFE9F4F6);
  static const Color primarySubtleDark = Color(0xFF17363F);

  static const Color accent = Color(0xFFC97857); // Coral 400
  static const Color accentHover = Color(0xFFA85D40); // Coral 500
  static const Color accentSubtleLight = Color(0xFFF5E9DD);
  static const Color accentSubtleDark = Color(0xFF4C1D0E);

  // ─── Trạng thái hệ thống (Semantic Status) ───
  static const Color success = Color(0xFF10B981); // Emerald 500
  static const Color warning = Color(0xFFF59E0B); // Amber 500
  static const Color danger = Color(0xFFEF4444); // Rose 500
  static const Color info = Color(0xFF3B82F6); // Blue 500

  // ─── Theme Sáng (Light Mode) ───
  static const Color lightBackground = Color(0xFFFAFAF9); // Slate 50
  static const Color lightSurface = Color(0xFFFFFFFF);
  static const Color lightSurfaceSubtle = Color(0xFFF2F2F0); // Slate 100
  static const Color lightBorder = Color(0xFFE3E3E0); // Slate 200
  static const Color lightText = Color(0xFF1C1C1E); // Slate 900
  static const Color lightTextMuted = Color(0xFF60666B); // Slate 500
  static const Color lightTextDisabled = Color(0xFFB4B4B4); // Slate 400

  // ─── Theme Tối (Dark Mode) ───
  static const Color darkBackground = Color(0xFF111111);
  static const Color darkSurface = Color(0xFF1C1C1C); // Slate 800
  static const Color darkSurfaceSubtle = Color(0xFF303030); // Slate 700
  static const Color darkBorder = Color(0xFF303030); // Slate 700
  static const Color darkText = Color(0xFFFAFAF9); // Slate 50
  static const Color darkTextMuted = Color(0xFFB4B4B4); // Slate 400
  static const Color darkTextDisabled = Color(0xFF60666B); // Slate 500

  // ─── Màu Danh mục Dịch vụ (Category Colors) ───
  static const Color catTransport = Color(0xFF318A79); // Di chuyển - Blue 600
  static const Color catFood = Color(0xFFC97857); // Ẩm thực - Orange 600
  static const Color catGrocery = Color(0xFF6D9161); // Thực phẩm - Green 600
  static const Color catHotel = Color(0xFF778DA0); // Lưu trú - Indigo 500
  static const Color catBeauty = Color(0xFFAA7D8B); // Làm đẹp - Rose 600
  static const Color catOther = Color(0xFF8D866B); // Dịch vụ khác - Teal 600
}

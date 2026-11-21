import 'package:flutter/material.dart';

/// AppColors — Bảng màu nhận diện chuẩn LOCA theo `docs/DESIGN_SYSTEM.md`
/// Thiết kế màn hình ứng dụng theo design-taste-frontend.
class AppColors {
  AppColors._();
  static const Color artBackground = Color(0xFFF1F7F4);
  static const Color catRepair = Color(0xFFB39457);

  // ─── Thương hiệu & Hành động (Brand & Action) ───
  static const Color primary = Color(0xFF006C67); // Map workspace primary
  static const Color primaryDark = Color(0xFF87DED0);
  static const Color primaryHover = Color(0xFF00564F); // Map workspace hover
  static const Color primarySubtleLight = Color(0xFFE0F3EC);
  static const Color primarySubtleDark = Color(0xFF23493F);

  static const Color accent = Color(0xFFB84F36); // Coral 400
  static const Color accentHover = Color(0xFF963C29); // Coral 500
  static const Color accentSubtleLight = Color(0xFFFFE5D9);
  static const Color accentSubtleDark = Color(0xFF4A2D25);

  // ─── Trạng thái hệ thống (Semantic Status) ───
  static const Color success = Color(0xFF10B981); // Emerald 500
  static const Color warning = Color(0xFFF59E0B); // Amber 500
  static const Color danger = Color(0xFFEF4444); // Rose 500
  static const Color info = Color(0xFF3B82F6); // Blue 500

  // ─── Theme Sáng (Light Mode) ───
  static const Color lightBackground = Color(0xFFF1F7F4); // Slate 50
  static const Color lightSurface = Color(0xFFFFFFFF);
  static const Color lightSurfaceSubtle = Color(0xFFEAF3EF); // Slate 100
  static const Color lightBorder = Color(0xFFD4E3DC); // Slate 200
  static const Color lightControlBorder = Color(0xFF768B7E);
  static const Color lightError = Color(0xFFA33831);
  static const Color lightText = Color(0xFF163B32); // Slate 900
  static const Color lightTextMuted = Color(0xFF485C52);
  static const Color lightTextDisabled = Color(0xFFB5CCC1); // Slate 400

  // ─── Theme Tối (Dark Mode) ───
  static const Color darkBackground = Color(0xFF0E211C);
  static const Color darkSurface = Color(0xFF182E27); // Slate 800
  static const Color darkSurfaceSubtle = Color(0xFF263F35); // Slate 700
  static const Color darkBorder = Color(0xFF263F35); // Slate 700
  static const Color darkText = Color(0xFFF1F7F4); // Slate 50
  static const Color darkTextMuted = Color(0xFFB5CCC1); // Slate 400
  static const Color darkTextDisabled = Color(0xFF526F65); // Slate 500

  // ─── Màu Danh mục Dịch vụ (Category Colors) ───
  static const Color catTransport = Color(0xFF087B75); // Di chuyển - Blue 600
  static const Color catFood = Color(0xFFB84F36); // Ẩm thực - Orange 600
  static const Color catGrocery = Color(0xFF528342); // Thực phẩm - Green 600
  static const Color catHotel = Color(0xFF496F9C); // Lưu trú - Indigo 500
  static const Color catBeauty = Color(0xFF9C5576); // Làm đẹp - Rose 600
  static const Color catOther = Color(0xFF6C7861); // Dịch vụ khác - Teal 600
}

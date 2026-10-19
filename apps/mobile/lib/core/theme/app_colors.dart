import 'package:flutter/material.dart';

/// AppColors — Bảng màu nhận diện chuẩn LOCA theo `docs/DESIGN_SYSTEM.md`
/// Tuyệt đối tuân thủ skill `thiet-ke-ui-dong-nhat`
class AppColors {
  AppColors._();

  // ─── Thương hiệu & Hành động (Brand & Action) ───
  static const Color primary = Color(0xFF242424); // Teal 600
  static const Color primaryHover = Color(0xFF171717); // Teal 700
  static const Color primarySubtleLight = Color(0xFFF4F4F5);
  static const Color primarySubtleDark = Color(0xFF2D2D31);

  static const Color accent = Color(0xFFD85A30); // Coral 400
  static const Color accentHover = Color(0xFFBF4B24); // Coral 500
  static const Color accentSubtleLight = Color(0xFFFBECE8);
  static const Color accentSubtleDark = Color(0xFF4C1D0E);

  // ─── Trạng thái hệ thống (Semantic Status) ───
  static const Color success = Color(0xFF10B981); // Emerald 500
  static const Color warning = Color(0xFFF59E0B); // Amber 500
  static const Color danger = Color(0xFFEF4444); // Rose 500
  static const Color info = Color(0xFF3B82F6); // Blue 500

  // ─── Theme Sáng (Light Mode) ───
  static const Color lightBackground = Color(0xFFFAFAFA); // Slate 50
  static const Color lightSurface = Color(0xFFFFFFFF);
  static const Color lightSurfaceSubtle = Color(0xFFF4F4F5); // Slate 100
  static const Color lightBorder = Color(0xFFE4E4E7); // Slate 200
  static const Color lightText = Color(0xFF18181B); // Slate 900
  static const Color lightTextMuted = Color(0xFF62626A); // Slate 500
  static const Color lightTextDisabled = Color(0xFFA1A1AA); // Slate 400

  // ─── Theme Tối (Dark Mode) ───
  static const Color darkBackground = Color(0xFF111113);
  static const Color darkSurface = Color(0xFF202023); // Slate 800
  static const Color darkSurfaceSubtle = Color(0xFF2D2D31); // Slate 700
  static const Color darkBorder = Color(0xFF2D2D31); // Slate 700
  static const Color darkText = Color(0xFFFAFAFA); // Slate 50
  static const Color darkTextMuted = Color(0xFFA1A1AA); // Slate 400
  static const Color darkTextDisabled = Color(0xFF62626A); // Slate 500

  // ─── Màu Danh mục Dịch vụ (Category Colors) ───
  static const Color catTransport = Color(0xFF2563EB); // Di chuyển - Blue 600
  static const Color catFood = Color(0xFFEA580C); // Ẩm thực - Orange 600
  static const Color catGrocery = Color(0xFF16A34A); // Thực phẩm - Green 600
  static const Color catRepair = Color(0xFFD85A30); // Sửa chữa - Coral 400
  static const Color catHotel = Color(0xFF6366F1); // Lưu trú - Indigo 500
  static const Color catBeauty = Color(0xFFE11D48); // Làm đẹp - Rose 600
  static const Color catOther = Color(0xFF242424); // Dịch vụ khác - Teal 600
}

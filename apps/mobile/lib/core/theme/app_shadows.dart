import 'package:flutter/material.dart';

/// AppShadows — Đổ bóng chuẩn hoá LOCA theo `docs/DESIGN_SYSTEM.md`
/// Ưu tiên đổ bóng nhẹ blur thấp thay cho viền border cứng
class AppShadows {
  AppShadows._();

  /// 0 1px 2px rgba(0,0,0,0.06) — Thẻ trên nền
  static const List<BoxShadow> sm = [
    BoxShadow(
      color: Color.fromRGBO(0, 0, 0, 0.06),
      blurRadius: 2,
      offset: Offset(0, 1),
    ),
  ];

  /// 0 2px 6px rgba(0,0,0,0.08) — Thẻ nổi bật hơn, floating search
  static const List<BoxShadow> md = [
    BoxShadow(
      color: Color.fromRGBO(0, 0, 0, 0.08),
      blurRadius: 6,
      offset: Offset(0, 2),
    ),
  ];

  /// 0 4px 16px rgba(0,0,0,0.12) — Modal, Bottom Sheet
  static const List<BoxShadow> lg = [
    BoxShadow(
      color: Color.fromRGBO(0, 0, 0, 0.12),
      blurRadius: 16,
      offset: Offset(0, 4),
    ),
  ];
}

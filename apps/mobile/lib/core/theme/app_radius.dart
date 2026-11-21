import 'package:flutter/material.dart';

/// AppRadius — Bo góc chuẩn hoá LOCA theo `docs/DESIGN_SYSTEM.md`
/// Mobile preview: bề mặt nổi mềm, bo góc thống nhất theo cấp độ.
class AppRadius {
  AppRadius._();

  /// 6px: Nút nhỏ, input field, chip/tag lọc dịch vụ
  static const double smValue = 12.0;
  static const BorderRadius sm = BorderRadius.all(Radius.circular(smValue));

  /// 8px: Thẻ (card) dịch vụ, modal nhỏ, danh sách
  static const double mdValue = 18.0;
  static const BorderRadius md = BorderRadius.all(Radius.circular(mdValue));

  /// 16px: Bottom sheet trên mobile, modal chính, khung bản đồ
  static const double lgValue = 28.0;
  static const BorderRadius lg = BorderRadius.all(Radius.circular(lgValue));

  /// 9999px: Status badge tròn, nút icon tròn (FAB)
  static const double fullValue = 9999.0;
  static const BorderRadius full = BorderRadius.all(Radius.circular(fullValue));
}

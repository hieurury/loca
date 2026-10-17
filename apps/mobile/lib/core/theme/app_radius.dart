import 'package:flutter/material.dart';

/// AppRadius — Bo góc chuẩn hoá LOCA theo `docs/DESIGN_SYSTEM.md`
/// Nguyên tắc: bo góc nhỏ và nhẹ nhàng, không bo tròn lớn kiểu viên thuốc
class AppRadius {
  AppRadius._();

  /// 6px: Nút nhỏ, input field, chip/tag lọc dịch vụ
  static const double smValue = 6.0;
  static const BorderRadius sm = BorderRadius.all(Radius.circular(smValue));

  /// 10px: Thẻ (card) dịch vụ, modal nhỏ, danh sách
  static const double mdValue = 10.0;
  static const BorderRadius md = BorderRadius.all(Radius.circular(mdValue));

  /// 14px: Bottom sheet trên mobile, modal chính, khung bản đồ
  static const double lgValue = 14.0;
  static const BorderRadius lg = BorderRadius.all(Radius.circular(lgValue));

  /// 9999px: Status badge tròn, nút icon tròn (FAB)
  static const double fullValue = 9999.0;
  static const BorderRadius full = BorderRadius.all(Radius.circular(fullValue));
}

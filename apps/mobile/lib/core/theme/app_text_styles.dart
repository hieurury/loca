import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// AppTextStyles — Typography Tokens theo `docs/DESIGN_SYSTEM.md`
class AppTextStyles {
  AppTextStyles._();

  static TextStyle title({Color? color}) => GoogleFonts.inter(
        fontSize: 22,
        fontWeight: FontWeight.w700,
        height: 1.25,
        color: color,
      );

  static TextStyle heading({Color? color}) => GoogleFonts.inter(
        fontSize: 18,
        fontWeight: FontWeight.w600,
        height: 1.3,
        color: color,
      );

  static TextStyle subheading({Color? color}) => GoogleFonts.inter(
        fontSize: 15,
        fontWeight: FontWeight.w500,
        height: 1.35,
        color: color,
      );

  static TextStyle body({Color? color, FontWeight? fontWeight}) => GoogleFonts.inter(
        fontSize: 14,
        fontWeight: fontWeight ?? FontWeight.w400,
        height: 1.45,
        color: color,
      );

  static TextStyle caption({Color? color, FontWeight? fontWeight}) => GoogleFonts.inter(
        fontSize: 12,
        fontWeight: fontWeight ?? FontWeight.w400,
        height: 1.4,
        color: color,
      );
}

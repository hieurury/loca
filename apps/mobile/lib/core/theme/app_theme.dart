import 'package:flutter/material.dart';

import 'app_colors.dart';
import 'app_radius.dart';
import 'app_layout.dart';

/// AppTheme — Cấu hình ThemeData cho cả Light Mode và Dark Mode
class AppTheme {
  AppTheme._();

  static ThemeData get lightTheme {
    const interFont = 'Roboto';
    return ThemeData(
      useMaterial3: true,
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size(0, AppLayout.control),
          shape: const RoundedRectangleBorder(borderRadius: AppRadius.md),
        ),
      ),
      iconButtonTheme: IconButtonThemeData(
        style: IconButton.styleFrom(
          minimumSize: const Size.square(AppLayout.control),
        ),
      ),
      brightness: Brightness.light,
      fontFamily: interFont,
      primaryColor: AppColors.primary,
      scaffoldBackgroundColor: AppColors.lightBackground,
      colorScheme: const ColorScheme.light(
        primary: AppColors.primary,
        onPrimary: Colors.white,
        secondary: AppColors.accent,
        onSecondary: Colors.white,
        surface: AppColors.lightSurface,
        surfaceContainerLow: AppColors.lightBackground,
        surfaceContainerHighest: AppColors.lightSurfaceSubtle,
        onSurfaceVariant: AppColors.lightTextMuted,
        onSurface: AppColors.lightText,
        error: AppColors.danger,
        onError: Colors.white,
      ),
      cardTheme: const CardThemeData(
        color: AppColors.lightSurface,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: AppRadius.md,
          side: BorderSide(color: AppColors.lightBorder, width: 1),
        ),
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: AppColors.lightSurface,
        foregroundColor: AppColors.lightText,
        elevation: 0,
        centerTitle: false,
      ),
      dividerColor: AppColors.lightBorder,
    );
  }

  static ThemeData get darkTheme {
    const interFont = 'Roboto';
    return ThemeData(
      useMaterial3: true,
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size(0, AppLayout.control),
          shape: const RoundedRectangleBorder(borderRadius: AppRadius.md),
        ),
      ),
      iconButtonTheme: IconButtonThemeData(
        style: IconButton.styleFrom(
          minimumSize: const Size.square(AppLayout.control),
        ),
      ),
      brightness: Brightness.dark,
      fontFamily: interFont,
      primaryColor: AppColors.darkText,
      scaffoldBackgroundColor: AppColors.darkBackground,
      colorScheme: const ColorScheme.dark(
        primary: AppColors.darkText,
        onPrimary: AppColors.darkBackground,
        secondary: AppColors.accent,
        onSecondary: Colors.white,
        surface: AppColors.darkSurface,
        surfaceContainerLow: AppColors.darkBackground,
        surfaceContainerHighest: AppColors.darkSurfaceSubtle,
        onSurfaceVariant: AppColors.darkTextMuted,
        onSurface: AppColors.darkText,
        error: AppColors.danger,
        onError: Colors.white,
      ),
      cardTheme: const CardThemeData(
        color: AppColors.darkSurface,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: AppRadius.md,
          side: BorderSide(color: AppColors.darkBorder, width: 1),
        ),
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: AppColors.darkSurface,
        foregroundColor: AppColors.darkText,
        elevation: 0,
        centerTitle: false,
      ),
      dividerColor: AppColors.darkBorder,
    );
  }
}

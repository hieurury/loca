import 'package:flutter/material.dart';

import 'app_colors.dart';
import 'app_radius.dart';
import 'app_layout.dart';
import 'app_text_styles.dart';

class AppTheme {
  AppTheme._();
  static ThemeData get lightTheme => _build(false);
  static ThemeData get darkTheme => _build(true);

  static ThemeData _build(bool dark) {
    final scheme = dark
        ? const ColorScheme.dark(
            primary: AppColors.primaryDark,
            onPrimary: AppColors.darkBackground,
            primaryContainer: AppColors.primarySubtleDark,
            onPrimaryContainer: AppColors.primaryDark,
            secondary: AppColors.accent,
            onSecondary: Colors.white,
            surface: AppColors.darkSurface,
            surfaceContainerLow: AppColors.darkBackground,
            surfaceContainerHighest: AppColors.darkSurfaceSubtle,
            onSurface: AppColors.darkText,
            onSurfaceVariant: AppColors.darkTextMuted,
            outline: AppColors.darkBorder,
            error: AppColors.danger,
          )
        : const ColorScheme.light(
            primary: AppColors.primary,
            onPrimary: Colors.white,
            primaryContainer: AppColors.primarySubtleLight,
            onPrimaryContainer: AppColors.primary,
            secondary: AppColors.accent,
            onSecondary: Colors.white,
            surface: AppColors.lightSurface,
            surfaceContainerLow: AppColors.lightBackground,
            surfaceContainerHighest: AppColors.lightSurfaceSubtle,
            onSurface: AppColors.lightText,
            onSurfaceVariant: AppColors.lightTextMuted,
            outline: AppColors.lightBorder,
            error: AppColors.lightError,
          );
    final base = ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      brightness: dark ? Brightness.dark : Brightness.light,
      fontFamily: 'BeVietnamPro',
    );
    final fieldBorder = OutlineInputBorder(
      borderRadius: AppRadius.md,
      borderSide: BorderSide(
        color: dark ? scheme.outline : AppColors.lightControlBorder,
      ),
    );
    return base.copyWith(
      scaffoldBackgroundColor: scheme.surface,
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: scheme.surface,
        surfaceTintColor: Colors.transparent,
        indicatorColor: scheme.surfaceContainerHighest,
        iconTheme: WidgetStatePropertyAll(
          IconThemeData(color: scheme.onSurface),
        ),
        labelTextStyle: WidgetStatePropertyAll(
          TextStyle(color: scheme.onSurface, fontSize: 12),
        ),
        height: 72,
      ),
      chipTheme: base.chipTheme.copyWith(
        selectedColor: scheme.primaryContainer,
        backgroundColor: scheme.surface,
        side: BorderSide.none,
        labelStyle: TextStyle(color: scheme.onSurface),
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.all(Radius.circular(14)),
        ),
      ),
      textTheme: base.textTheme.copyWith(
        headlineMedium: AppTextStyles.title(color: scheme.onSurface),
        titleLarge: AppTextStyles.title(color: scheme.onSurface),
        titleMedium: AppTextStyles.heading(color: scheme.onSurface),
        titleSmall: AppTextStyles.subheading(color: scheme.onSurface),
        bodyLarge: AppTextStyles.body(color: scheme.onSurface),
        bodyMedium: AppTextStyles.body(color: scheme.onSurface),
        bodySmall: AppTextStyles.caption(color: scheme.onSurfaceVariant),
        labelLarge: AppTextStyles.body(
          color: scheme.onSurface,
          fontWeight: FontWeight.w600,
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: scheme.surfaceContainerLow,
        floatingLabelBehavior: FloatingLabelBehavior.always,
        contentPadding: const EdgeInsets.all(AppLayout.lg),
        border: fieldBorder,
        enabledBorder: fieldBorder,
        focusedBorder: fieldBorder.copyWith(
          borderSide: BorderSide(color: scheme.primary),
        ),
        errorBorder: fieldBorder.copyWith(
          borderSide: BorderSide(color: scheme.error),
        ),
        labelStyle: AppTextStyles.body(color: scheme.onSurfaceVariant),
        hintStyle: AppTextStyles.body(color: scheme.onSurfaceVariant),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size(0, AppLayout.control),
          backgroundColor: scheme.primary,
          foregroundColor: scheme.onPrimary,
          textStyle: AppTextStyles.body(fontWeight: FontWeight.w600),
          shape: const RoundedRectangleBorder(borderRadius: AppRadius.md),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          minimumSize: const Size(0, AppLayout.control),
          side: BorderSide(color: scheme.outline),
          shape: const RoundedRectangleBorder(borderRadius: AppRadius.md),
        ),
      ),
      iconButtonTheme: IconButtonThemeData(
        style: IconButton.styleFrom(
          minimumSize: const Size.square(AppLayout.control),
          iconSize: AppLayout.icon,
        ),
      ),
      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: scheme.surface,
        surfaceTintColor: Colors.transparent,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(
            top: Radius.circular(AppLayout.sheetRadius),
          ),
        ),
        showDragHandle: true,
      ),
      cardTheme: CardThemeData(
        color: scheme.surfaceContainerLow,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppLayout.cardRadius),
        ),
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: scheme.surface,
        foregroundColor: scheme.onSurface,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: AppTextStyles.heading(color: scheme.onSurface),
      ),
      segmentedButtonTheme: SegmentedButtonThemeData(
        style: ButtonStyle(
          shape: const WidgetStatePropertyAll(
            RoundedRectangleBorder(borderRadius: AppRadius.md),
          ),
          side: WidgetStatePropertyAll(BorderSide(color: scheme.outline)),
          backgroundColor: WidgetStateProperty.resolveWith(
            (states) => states.contains(WidgetState.selected)
                ? scheme.primaryContainer
                : scheme.surface,
          ),
          foregroundColor: WidgetStateProperty.resolveWith(
            (states) => states.contains(WidgetState.selected)
                ? scheme.primary
                : scheme.onSurfaceVariant,
          ),
          textStyle: WidgetStatePropertyAll(
            AppTextStyles.body(fontWeight: FontWeight.w600),
          ),
        ),
      ),
      dividerTheme: DividerThemeData(color: scheme.outline, thickness: 1),
      dividerColor: scheme.outline,
    );
  }
}

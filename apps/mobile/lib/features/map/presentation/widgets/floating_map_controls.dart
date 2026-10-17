import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_shadows.dart';

class FloatingMapControls extends StatelessWidget {
  final VoidCallback onMyLocationTap;
  final VoidCallback onZoomInTap;
  final VoidCallback onZoomOutTap;
  final VoidCallback onToggleThemeTap;
  final bool isDark;

  const FloatingMapControls({
    super.key,
    required this.onMyLocationTap,
    required this.onZoomInTap,
    required this.onZoomOutTap,
    required this.onToggleThemeTap,
    required this.isDark,
  });

  @override
  Widget build(BuildContext context) {
    final surfaceColor = isDark ? AppColors.darkSurface : AppColors.lightSurface;
    final borderColor = isDark ? AppColors.darkBorder : AppColors.lightBorder;
    final textMuted = isDark ? AppColors.darkTextMuted : AppColors.lightTextMuted;

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        // Nút đổi theme Sáng/Tối
        _buildButton(
          icon: isDark ? LucideIcons.sun : LucideIcons.moon,
          color: textMuted,
          onTap: onToggleThemeTap,
          surfaceColor: surfaceColor,
          borderColor: borderColor,
          tooltip: isDark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối',
        ),
        const SizedBox(height: 10),

        // Cụm nút Zoom In & Zoom Out
        Container(
          decoration: BoxDecoration(
            color: surfaceColor,
            borderRadius: AppRadius.sm,
            border: Border.all(color: borderColor, width: 1),
            boxShadow: AppShadows.md,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              _buildIconButton(
                icon: LucideIcons.plus,
                onTap: onZoomInTap,
                color: textMuted,
                tooltip: 'Phóng to',
              ),
              Container(height: 1, width: 28, color: borderColor),
              _buildIconButton(
                icon: LucideIcons.minus,
                onTap: onZoomOutTap,
                color: textMuted,
                tooltip: 'Thu nhỏ',
              ),
            ],
          ),
        ),
        const SizedBox(height: 10),

        // Nút My Location (GPS)
        _buildButton(
          icon: LucideIcons.crosshair,
          color: AppColors.primary,
          onTap: onMyLocationTap,
          surfaceColor: surfaceColor,
          borderColor: borderColor,
          tooltip: 'Vị trí của tôi',
        ),
      ],
    );
  }

  Widget _buildButton({
    required IconData icon,
    required Color color,
    required VoidCallback onTap,
    required Color surfaceColor,
    required Color borderColor,
    required String tooltip,
  }) {
    return Container(
      decoration: BoxDecoration(
        color: surfaceColor,
        borderRadius: AppRadius.sm,
        border: Border.all(color: borderColor, width: 1),
        boxShadow: AppShadows.md,
      ),
      child: _buildIconButton(
        icon: icon,
        onTap: onTap,
        color: color,
        tooltip: tooltip,
      ),
    );
  }

  Widget _buildIconButton({
    required IconData icon,
    required VoidCallback onTap,
    required Color color,
    required String tooltip,
  }) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: AppRadius.sm,
        child: Tooltip(
          message: tooltip,
          child: Container(
            width: 40,
            height: 40,
            alignment: Alignment.center,
            child: Icon(icon, size: 20, color: color),
          ),
        ),
      ),
    );
  }
}

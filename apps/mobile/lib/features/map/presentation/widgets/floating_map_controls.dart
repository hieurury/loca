import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_shadows.dart';

class FloatingMapControls extends StatelessWidget {
  final VoidCallback onMyLocationTap,
      onZoomInTap,
      onZoomOutTap,
      onToggleThemeTap;
  final bool isDark, showRadar, satellite;
  final double radiusKm;
  final ValueChanged<double> onRadiusChanged;
  final ValueChanged<bool> onRadarChanged, onSatelliteChanged;
  const FloatingMapControls({
    super.key,
    required this.onMyLocationTap,
    required this.onZoomInTap,
    required this.onZoomOutTap,
    required this.onToggleThemeTap,
    required this.isDark,
    required this.radiusKm,
    required this.showRadar,
    required this.satellite,
    required this.onRadiusChanged,
    required this.onRadarChanged,
    required this.onSatelliteChanged,
  });
  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      decoration: BoxDecoration(
        color: scheme.surface,
        borderRadius: AppRadius.md,
        boxShadow: AppShadows.md,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          IconButton(
            tooltip: isDark ? 'Bản đồ sáng' : 'Bản đồ tối',
            onPressed: onToggleThemeTap,
            icon: Icon(isDark ? LucideIcons.sun : LucideIcons.moon, size: 20),
          ),
          _ToggleControl(
            tooltip: satellite
                ? 'Chuyển sang bản đồ đường phố'
                : 'Chuyển sang bản đồ vệ tinh',
            selected: satellite,
            onPressed: () => onSatelliteChanged(!satellite),
            icon: LucideIcons.layers,
          ),
          _ToggleControl(
            tooltip: showRadar ? 'Ẩn vùng radar' : 'Hiện vùng radar',
            selected: showRadar,
            onPressed: () => onRadarChanged(!showRadar),
            icon: LucideIcons.radar,
          ),
          PopupMenuButton<double>(
            tooltip: 'Bán kính radar hiện tại: ${_radiusLabel(radiusKm)}',
            onSelected: onRadiusChanged,
            itemBuilder: (_) => [
              ...[.5, 1.0, 3.0, 5.0, 10.0].map(
                (radius) => CheckedPopupMenuItem(
                  value: radius,
                  checked: radiusKm == radius,
                  child: Text('Bán kính ${_radiusLabel(radius)}'),
                ),
              ),
            ],
            child: SizedBox(
              width: 48,
              height: 32,
              child: Center(
                child: Text(
                  _radiusLabel(radiusKm),
                  style: Theme.of(context).textTheme.labelSmall?.copyWith(
                    fontWeight: FontWeight.w700,
                    color: showRadar ? scheme.primary : scheme.onSurfaceVariant,
                  ),
                ),
              ),
            ),
          ),
          IconButton(
            tooltip: 'Phóng to',
            onPressed: onZoomInTap,
            icon: const Icon(LucideIcons.plus, size: 20),
          ),
          IconButton(
            tooltip: 'Thu nhỏ',
            onPressed: onZoomOutTap,
            icon: const Icon(LucideIcons.minus, size: 20),
          ),
          IconButton(
            tooltip: 'Vị trí của tôi',
            onPressed: onMyLocationTap,
            icon: const Icon(LucideIcons.crosshair, size: 20),
          ),
        ],
      ),
    );
  }

  static String _radiusLabel(double value) => value < 1
      ? '${(value * 1000).round()} m'
      : '${value.toStringAsFixed(value % 1 == 0 ? 0 : 1)} km';
}

class _ToggleControl extends StatelessWidget {
  final String tooltip;
  final bool selected;
  final VoidCallback onPressed;
  final IconData icon;

  const _ToggleControl({
    required this.tooltip,
    required this.selected,
    required this.onPressed,
    required this.icon,
  });

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return IconButton(
      tooltip: tooltip,
      isSelected: selected,
      onPressed: onPressed,
      style: IconButton.styleFrom(
        backgroundColor: selected
            ? scheme.primaryContainer
            : Colors.transparent,
        foregroundColor: selected
            ? scheme.onPrimaryContainer
            : scheme.onSurfaceVariant,
      ),
      icon: Icon(icon, size: 20),
    );
  }
}

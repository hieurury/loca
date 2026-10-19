import 'package:flutter/material.dart';

import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_layout.dart';
import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_shadows.dart';

class ServiceMarkerPin extends StatelessWidget {
  static const double markerWidth = 48, markerHeight = 48;
  static const Alignment markerAlignment = Alignment.center;
  final String title;
  final IconData icon;
  final Color color;
  final bool isSelected;
  final VoidCallback onTap;
  const ServiceMarkerPin({
    super.key,
    required this.title,
    required this.icon,
    required this.color,
    required this.isSelected,
    required this.onTap,
  });
  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Semantics(
      label: title,
      selected: isSelected,
      button: true,
      child: GestureDetector(
        onTap: onTap,
        behavior: HitTestBehavior.opaque,
        child: AnimatedScale(
          scale: isSelected ? 1.12 : 1,
          duration: AppLayout.duration(context),
          curve: Curves.easeOutCubic,
          child: Stack(
            clipBehavior: Clip.none,
            alignment: Alignment.center,
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: isSelected ? scheme.onSurface : scheme.surface,
                  shape: BoxShape.circle,
                  border: Border.all(
                    color: isSelected ? scheme.surface : scheme.outlineVariant,
                    width: 2,
                  ),
                  boxShadow: AppShadows.md,
                ),
                child: Icon(
                  icon,
                  size: 20,
                  color: isSelected ? scheme.surface : scheme.onSurface,
                ),
              ),
              if (isSelected)
                Positioned(
                  top: 52,
                  left: -72,
                  right: -72,
                  child: Center(
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: AppLayout.sm,
                        vertical: AppLayout.xs,
                      ),
                      decoration: BoxDecoration(
                        color: scheme.onSurface,
                        borderRadius: AppRadius.sm,
                        boxShadow: AppShadows.sm,
                      ),
                      child: Text(
                        title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: scheme.surface,
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class UserLocationMarkerPin extends StatelessWidget {
  static const double markerWidth = 48, markerHeight = 48;
  static const Alignment markerAlignment = Alignment.center;
  final VoidCallback? onTap;
  const UserLocationMarkerPin({super.key, this.onTap});
  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Vị trí mẫu của bạn',
    button: true,
    child: GestureDetector(
      onTap: onTap,
      behavior: HitTestBehavior.opaque,
      child: Center(
        child: Container(
          width: 32,
          height: 32,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: AppColors.info.withValues(alpha: .15),
          ),
          child: Center(
            child: Container(
              width: 16,
              height: 16,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: AppColors.info,
                border: Border.all(color: Colors.white, width: 3),
                boxShadow: AppShadows.sm,
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

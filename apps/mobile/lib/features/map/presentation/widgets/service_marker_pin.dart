import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_shadows.dart';
import '../../../../core/theme/app_text_styles.dart';

/// UserLocationPin — Chấm định vị vị trí người dùng chuẩn hoá LOCA
class UserLocationPin extends StatelessWidget {
  const UserLocationPin({super.key});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Stack(
        alignment: Alignment.center,
        children: [
          // Vòng tỏa sóng ngoài
          Container(
            width: 38,
            height: 38,
            decoration: BoxDecoration(
              color: AppColors.primary.withValues(alpha: 0.2),
              shape: BoxShape.circle,
            ),
          ),
          // Vòng trắng ngăn cách
          Container(
            width: 20,
            height: 20,
            decoration: const BoxDecoration(
              color: Colors.white,
              shape: BoxShape.circle,
              boxShadow: AppShadows.sm,
            ),
          ),
          // Chấm ngọc Teal trung tâm
          Container(
            width: 14,
            height: 14,
            decoration: const BoxDecoration(
              color: AppColors.primary,
              shape: BoxShape.circle,
            ),
          ),
        ],
      ),
    );
  }
}

/// ServiceMarkerPin — Ghim hiển thị cơ sở dịch vụ trên bản đồ
class ServiceMarkerPin extends StatelessWidget {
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
    return GestureDetector(
      onTap: onTap,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          // Khối icon ghim
          AnimatedContainer(
            duration: const Duration(milliseconds: 200),
            padding: const EdgeInsets.all(6),
            decoration: BoxDecoration(
              color: isSelected ? color : Colors.white,
              shape: BoxShape.circle,
              border: Border.all(
                color: isSelected ? Colors.white : color,
                width: 2,
              ),
              boxShadow: isSelected ? AppShadows.lg : AppShadows.md,
            ),
            child: Icon(
              icon,
              size: isSelected ? 20 : 16,
              color: isSelected ? Colors.white : color,
            ),
          ),
          const SizedBox(height: 2),

          // Nhãn tên dịch vụ bên dưới
          Container(
            constraints: const BoxConstraints(maxWidth: 90),
            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
            decoration: BoxDecoration(
              color: isSelected ? color : Colors.white.withValues(alpha: 0.92),
              borderRadius: AppRadius.sm,
              boxShadow: AppShadows.sm,
            ),
            child: Text(
              title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              textAlign: TextAlign.center,
              style: AppTextStyles.caption(
                color: isSelected ? Colors.white : AppColors.lightText,
                fontWeight: FontWeight.w600,
              ).copyWith(fontSize: 10),
            ),
          ),
        ],
      ),
    );
  }
}

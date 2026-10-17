import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_shadows.dart';
import '../../../../core/theme/app_text_styles.dart';

/// UserLocationPin — Chấm định vị vị trí người dùng kèm Animation sóng Radar tỏa liên tục
class UserLocationPin extends StatefulWidget {
  const UserLocationPin({super.key});

  @override
  State<UserLocationPin> createState() => _UserLocationPinState();
}

class _UserLocationPinState extends State<UserLocationPin> with SingleTickerProviderStateMixin {
  late AnimationController _controller;
  late Animation<double> _pulseAnimation;
  late Animation<double> _fadeAnimation;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1800),
    )..repeat();

    _pulseAnimation = Tween<double>(begin: 0.8, end: 2.4).animate(
      CurvedAnimation(parent: _controller, curve: Curves.easeOutQuad),
    );

    _fadeAnimation = Tween<double>(begin: 0.45, end: 0.0).animate(
      CurvedAnimation(parent: _controller, curve: Curves.easeOutQuad),
    );
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Center(
      child: AnimatedBuilder(
        animation: _controller,
        builder: (context, child) {
          return Stack(
            alignment: Alignment.center,
            children: [
              // Vòng radar tỏa sóng chuyển động
              Transform.scale(
                scale: _pulseAnimation.value,
                child: Container(
                  width: 32,
                  height: 32,
                  decoration: BoxDecoration(
                    color: AppColors.primary.withValues(alpha: _fadeAnimation.value),
                    shape: BoxShape.circle,
                  ),
                ),
              ),
              // Vòng phát sáng phụ
              Container(
                width: 24,
                height: 24,
                decoration: BoxDecoration(
                  color: AppColors.primary.withValues(alpha: 0.22),
                  shape: BoxShape.circle,
                ),
              ),
              // Vòng trắng ngăn cách
              Container(
                width: 18,
                height: 18,
                decoration: const BoxDecoration(
                  color: Colors.white,
                  shape: BoxShape.circle,
                  boxShadow: AppShadows.sm,
                ),
              ),
              // Chấm ngọc Teal trung tâm
              Container(
                width: 12,
                height: 12,
                decoration: const BoxDecoration(
                  color: AppColors.primary,
                  shape: BoxShape.circle,
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

/// ServiceMarkerPin — Ghim hiển thị cơ sở dịch vụ trên bản đồ với Animation Scale mượt mà
class ServiceMarkerPin extends StatelessWidget {
  final String title;
  final IconData icon;
  final Color color;
  final String? avatarUrl;
  final bool isSelected;
  final VoidCallback onTap;

  const ServiceMarkerPin({
    super.key,
    required this.title,
    required this.icon,
    required this.color,
    this.avatarUrl,
    required this.isSelected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      behavior: HitTestBehavior.opaque,
      child: AnimatedScale(
        scale: isSelected ? 1.15 : 1.0,
        duration: const Duration(milliseconds: 250),
        curve: Curves.easeOutBack,
        child: SizedBox(
          width: 110,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
            // Ghim tròn nổi bật
            Container(
              padding: const EdgeInsets.all(3),
              decoration: BoxDecoration(
                color: Colors.white,
                shape: BoxShape.circle,
                boxShadow: [
                  BoxShadow(
                    color: (isSelected ? color : Colors.black).withValues(alpha: isSelected ? 0.35 : 0.15),
                    blurRadius: isSelected ? 12 : 6,
                    offset: const Offset(0, 3),
                  ),
                ],
                border: Border.all(
                  color: isSelected ? color : Colors.white,
                  width: isSelected ? 2.5 : 1.5,
                ),
              ),
              child: avatarUrl != null && avatarUrl!.isNotEmpty
                  ? ClipOval(
                      child: Image.network(
                        avatarUrl!,
                        width: isSelected ? 30 : 24,
                        height: isSelected ? 30 : 24,
                        fit: BoxFit.cover,
                        errorBuilder: (context, error, stackTrace) => _buildIconBody(),
                      ),
                    )
                  : _buildIconBody(),
            ),

            const SizedBox(height: 3),

            // Nhãn tên dịch vụ bên dưới
            Container(
              constraints: const BoxConstraints(maxWidth: 100),
              padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
              decoration: BoxDecoration(
                color: isSelected ? color : Colors.white.withValues(alpha: 0.95),
                borderRadius: AppRadius.sm,
                border: Border.all(
                  color: isSelected ? Colors.transparent : Colors.black12,
                  width: 0.6,
                ),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.1),
                    blurRadius: 4,
                    offset: const Offset(0, 2),
                  ),
                ],
              ),
              child: Text(
                title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                textAlign: TextAlign.center,
                style: AppTextStyles.caption(
                  color: isSelected ? Colors.white : AppColors.lightText,
                  fontWeight: FontWeight.w700,
                ).copyWith(fontSize: 10.5),
              ),
            ),
          ],
        ),
        ),
      ),
    );
  }

  Widget _buildIconBody() {
    return Container(
      width: isSelected ? 30 : 24,
      height: isSelected ? 30 : 24,
      decoration: BoxDecoration(
        color: isSelected ? color : color.withValues(alpha: 0.14),
        shape: BoxShape.circle,
      ),
      child: Center(
        child: Icon(
          icon,
          size: isSelected ? 16 : 14,
          color: isSelected ? Colors.white : color,
        ),
      ),
    );
  }
}

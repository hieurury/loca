import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_shadows.dart';

/// NavigationTurnBanner — Thanh chỉ dẫn rẽ và lộ trình trên đỉnh màn hình kiểu Google Maps
class NavigationTurnBanner extends StatelessWidget {
  final int distanceMeters;
  final String instruction;
  final String nextStreet;
  final IconData maneuverIcon;
  final bool isMuted;
  final VoidCallback onToggleMute;

  const NavigationTurnBanner({
    super.key,
    required this.distanceMeters,
    required this.instruction,
    required this.nextStreet,
    this.maneuverIcon = LucideIcons.arrow_up,
    this.isMuted = false,
    required this.onToggleMute,
  });

  String _formatDistance(int meters) {
    if (meters < 1000) {
      return '$meters m';
    }
    final km = (meters / 1000).toStringAsFixed(1);
    return '$km km';
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      decoration: BoxDecoration(
        color: AppColors.primary,
        borderRadius: AppRadius.md,
        boxShadow: AppShadows.lg,
        border: Border.all(
          color: Colors.white.withValues(alpha: 0.15),
          width: 1,
        ),
      ),
      child: Row(
        children: [
          // Icon hành động rẽ nổi bật
          Container(
            width: 46,
            height: 46,
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.18),
              borderRadius: AppRadius.sm,
            ),
            child: Icon(
              maneuverIcon,
              size: 28,
              color: Colors.white,
            ),
          ),
          const SizedBox(width: 14),

          // Thông tin khoảng cách & chỉ dẫn tiếp theo
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  _formatDistance(distanceMeters),
                  style: const TextStyle(
                    fontFamily: 'Inter',
                    fontSize: 22,
                    fontWeight: FontWeight.w800,
                    color: Colors.white,
                    letterSpacing: -0.5,
                    height: 1.1,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  nextStreet.isNotEmpty ? nextStreet : instruction,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontFamily: 'Inter',
                    fontSize: 13.5,
                    fontWeight: FontWeight.w600,
                    color: Colors.white.withValues(alpha: 0.92),
                  ),
                ),
              ],
            ),
          ),

          // Nút bật/tắt âm thanh hướng dẫn giọng nói
          IconButton(
            onPressed: onToggleMute,
            icon: Icon(
              isMuted ? LucideIcons.volume_x : LucideIcons.volume_2,
              color: Colors.white,
              size: 22,
            ),
            tooltip: isMuted ? 'Bật âm thanh chỉ đường' : 'Tắt âm thanh chỉ đường',
          ),
        ],
      ),
    );
  }
}

import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_shadows.dart';

/// NavigationBottomHud — Thanh thông số hành trình ở đáy màn hình kiểu Google Maps
class NavigationBottomHud extends StatelessWidget {
  final int remainingSeconds;
  final double remainingMeters;
  final String destinationTitle;
  final bool isSimulating;
  final bool isFollowCamera;
  final VoidCallback onToggleSimulation;
  final VoidCallback onToggleFollowCamera;
  final VoidCallback onStopNavigation;

  const NavigationBottomHud({
    super.key,
    required this.remainingSeconds,
    required this.remainingMeters,
    required this.destinationTitle,
    required this.isSimulating,
    required this.isFollowCamera,
    required this.onToggleSimulation,
    required this.onToggleFollowCamera,
    required this.onStopNavigation,
  });

  String _formatDuration(int seconds) {
    if (seconds <= 0) return 'Đã tới nơi';
    final minutes = (seconds / 60).ceil();
    if (minutes < 60) {
      return '$minutes phút';
    }
    final hours = minutes ~/ 60;
    final remainMins = minutes % 60;
    return '${hours}h ${remainMins}p';
  }

  String _formatDistance(double meters) {
    if (meters <= 0) return '0 m';
    if (meters < 1000) {
      return '${meters.round()} m';
    }
    return '${(meters / 1000).toStringAsFixed(1)} km';
  }

  String _calculateEta(int seconds) {
    final now = DateTime.now().add(Duration(seconds: seconds));
    final hour = now.hour.toString().padLeft(2, '0');
    final minute = now.minute.toString().padLeft(2, '0');
    return '$hour:$minute';
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final surfaceColor = isDark ? AppColors.darkSurface : AppColors.lightSurface;
    final borderColor = isDark ? AppColors.darkBorder : AppColors.lightBorder;
    final textMuted = isDark ? AppColors.darkTextMuted : AppColors.lightTextMuted;

    return Container(
      margin: const EdgeInsets.fromLTRB(14, 0, 14, 18),
      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
      decoration: BoxDecoration(
        color: surfaceColor,
        borderRadius: AppRadius.lg,
        boxShadow: AppShadows.lg,
        border: Border.all(color: borderColor, width: 1),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Hàng 1: Thời gian còn lại + Thông số khoảng cách & ETA + Nút Dừng
          Row(
            children: [
              // Cột hiển thị thời gian và quãng đường
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Row(
                      children: [
                        Text(
                          _formatDuration(remainingSeconds),
                          style: const TextStyle(
                            fontFamily: 'Inter',
                            fontSize: 22,
                            fontWeight: FontWeight.w800,
                            color: AppColors.success,
                            letterSpacing: -0.5,
                          ),
                        ),
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                          decoration: BoxDecoration(
                            color: AppColors.primarySubtleLight,
                            borderRadius: AppRadius.sm,
                          ),
                          child: const Text(
                            'Trực tiếp',
                            style: TextStyle(
                              fontFamily: 'Inter',
                              fontSize: 10,
                              fontWeight: FontWeight.w700,
                              color: AppColors.primary,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${_formatDistance(remainingMeters)}  •  Đến lúc ${_calculateEta(remainingSeconds)}',
                      style: TextStyle(
                        fontFamily: 'Inter',
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: textMuted,
                      ),
                    ),
                  ],
                ),
              ),

              // Cụm nút chức năng: Chạy mô phỏng + Khóa camera + Nút Dừng
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  // Nút Mô phỏng di chuyển chạy xe
                  InkWell(
                    onTap: onToggleSimulation,
                    borderRadius: AppRadius.full,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                      decoration: BoxDecoration(
                        color: isSimulating
                            ? AppColors.primary
                            : (isDark ? AppColors.darkSurfaceSubtle : AppColors.lightSurfaceSubtle),
                        borderRadius: AppRadius.full,
                        border: Border.all(
                          color: isSimulating ? AppColors.primary : borderColor,
                          width: 1,
                        ),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            isSimulating ? LucideIcons.pause : LucideIcons.play,
                            size: 14,
                            color: isSimulating ? Colors.white : AppColors.primary,
                          ),
                          const SizedBox(width: 5),
                          Text(
                            isSimulating ? 'Tạm dừng' : 'Chạy xe',
                            style: TextStyle(
                              fontFamily: 'Inter',
                              fontSize: 11.5,
                              fontWeight: FontWeight.w700,
                              color: isSimulating ? Colors.white : AppColors.primary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),

                  // Nút Khóa góc nhìn camera bám xe
                  IconButton.filledTonal(
                    onPressed: onToggleFollowCamera,
                    icon: Icon(
                      isFollowCamera ? LucideIcons.navigation_2 : LucideIcons.compass,
                      size: 18,
                      color: isFollowCamera ? AppColors.primary : textMuted,
                    ),
                    style: IconButton.styleFrom(
                      backgroundColor: isDark ? AppColors.darkSurfaceSubtle : AppColors.lightSurfaceSubtle,
                      padding: const EdgeInsets.all(8),
                      minimumSize: const Size(36, 36),
                    ),
                    tooltip: isFollowCamera ? 'Đang bám góc xe' : 'Khóa góc nhìn xe',
                  ),
                  const SizedBox(width: 8),

                  // Nút Dừng điều hướng (màu đỏ nổi bật)
                  IconButton.filled(
                    onPressed: onStopNavigation,
                    icon: const Icon(LucideIcons.x, size: 18, color: Colors.white),
                    style: IconButton.styleFrom(
                      backgroundColor: AppColors.danger,
                      padding: const EdgeInsets.all(8),
                      minimumSize: const Size(38, 38),
                    ),
                    tooltip: 'Dừng điều hướng',
                  ),
                ],
              ),
            ],
          ),

          const SizedBox(height: 8),

          // Tên điểm đến
          Text(
            'Đến: $destinationTitle',
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontFamily: 'Inter',
              fontSize: 12,
              fontWeight: FontWeight.w500,
              color: textMuted,
            ),
          ),
        ],
      ),
    );
  }
}

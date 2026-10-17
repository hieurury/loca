import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_shadows.dart';
import '../../../../core/theme/app_text_styles.dart';

class QuickPlaceSheet extends StatelessWidget {
  final String title;
  final String categoryName;
  final String address;
  final String phone;
  final double rating;
  final String distanceText;
  final VoidCallback? onDirectionsTap;
  final VoidCallback? onCallTap;
  final VoidCallback? onCloseTap;

  const QuickPlaceSheet({
    super.key,
    required this.title,
    required this.categoryName,
    required this.address,
    required this.phone,
    this.rating = 4.8,
    this.distanceText = '450m',
    this.onDirectionsTap,
    this.onCallTap,
    this.onCloseTap,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final surfaceColor = isDark ? AppColors.darkSurface : AppColors.lightSurface;
    final borderColor = isDark ? AppColors.darkBorder : AppColors.lightBorder;
    final textMuted = isDark ? AppColors.darkTextMuted : AppColors.lightTextMuted;
    final textColor = isDark ? AppColors.darkText : AppColors.lightText;

    return Container(
      decoration: BoxDecoration(
        color: surfaceColor,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(AppRadius.lgValue)),
        boxShadow: AppShadows.lg,
        border: Border(top: BorderSide(color: borderColor, width: 1)),
      ),
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 20),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Handle bar kéo mở
          Center(
            child: Container(
              width: 36,
              height: 4,
              decoration: BoxDecoration(
                color: borderColor,
                borderRadius: AppRadius.full,
              ),
            ),
          ),
          const SizedBox(height: 12),

          // Hàng tiêu đề & nút đóng
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Badge danh mục & khoảng cách
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                          decoration: BoxDecoration(
                            color: isDark ? AppColors.primarySubtleDark : AppColors.primarySubtleLight,
                            borderRadius: AppRadius.sm,
                          ),
                          child: Text(
                            categoryName,
                            style: AppTextStyles.caption(
                              color: AppColors.primary,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Text(
                          '•  Cách bạn $distanceText',
                          style: AppTextStyles.caption(color: textMuted),
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),

                    // Tên cơ sở dịch vụ
                    Text(
                      title,
                      style: AppTextStyles.heading(color: textColor),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ],
                ),
              ),

              if (onCloseTap != null)
                IconButton(
                  onPressed: onCloseTap,
                  icon: Icon(LucideIcons.x, size: 18, color: textMuted),
                  padding: EdgeInsets.zero,
                  constraints: const BoxConstraints(minWidth: 28, minHeight: 28),
                ),
            ],
          ),
          const SizedBox(height: 10),

          // Đánh giá sao & trạng thái hoạt động
          Row(
            children: [
              const Icon(LucideIcons.star, size: 14, color: AppColors.warning),
              const SizedBox(width: 4),
              Text(
                rating.toStringAsFixed(1),
                style: AppTextStyles.caption(color: textColor, fontWeight: FontWeight.w600),
              ),
              const SizedBox(width: 12),
              Container(
                width: 6,
                height: 6,
                decoration: const BoxDecoration(
                  color: AppColors.success,
                  shape: BoxShape.circle,
                ),
              ),
              const SizedBox(width: 6),
              Text(
                'Đang mở cửa',
                style: AppTextStyles.caption(color: AppColors.success, fontWeight: FontWeight.w500),
              ),
            ],
          ),
          const SizedBox(height: 10),

          // Địa chỉ
          Row(
            children: [
              Icon(LucideIcons.map_pin, size: 14, color: textMuted),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  address,
                  style: AppTextStyles.body(color: textMuted),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),

          // Hàng nút hành động CTA
          Row(
            children: [
              // Nút Chỉ đường (Accent Coral 400 theo DESIGN_SYSTEM.md)
              Expanded(
                child: ElevatedButton.icon(
                  onPressed: onDirectionsTap,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.accent,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    shape: const RoundedRectangleBorder(borderRadius: AppRadius.sm),
                    padding: const EdgeInsets.symmetric(vertical: 12),
                  ),
                  icon: const Icon(LucideIcons.navigation, size: 16),
                  label: Text('Chỉ đường', style: AppTextStyles.body(color: Colors.white, fontWeight: FontWeight.w600)),
                ),
              ),
              const SizedBox(width: 12),

              // Nút Gọi điện thoại (Primary Teal 600)
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: onCallTap,
                  style: OutlinedButton.styleFrom(
                    foregroundColor: AppColors.primary,
                    side: const BorderSide(color: AppColors.primary, width: 1.5),
                    shape: const RoundedRectangleBorder(borderRadius: AppRadius.sm),
                    padding: const EdgeInsets.symmetric(vertical: 12),
                  ),
                  icon: const Icon(LucideIcons.phone, size: 16),
                  label: Text('Liên hệ', style: AppTextStyles.body(color: AppColors.primary, fontWeight: FontWeight.w600)),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

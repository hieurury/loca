import 'package:flutter/material.dart';
import 'dart:math' as math;
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_shadows.dart';

/// NavigationVehicleMarker — Con trỏ phương tiện điều hướng xoay theo góc di chuyển kiểu Google Maps
class NavigationVehicleMarker extends StatelessWidget {
  final double bearing; // Góc xoay theo độ (0 = Bắc, 90 = Đông)

  const NavigationVehicleMarker({
    super.key,
    required this.bearing,
  });

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Transform.rotate(
        angle: bearing * (math.pi / 180),
        child: Stack(
          alignment: Alignment.center,
          children: [
            // Vòng sóng radar phát xung xanh nhạt
            Container(
              width: 52,
              height: 52,
              decoration: BoxDecoration(
                color: AppColors.primary.withValues(alpha: 0.16),
                shape: BoxShape.circle,
              ),
            ),

            // Vòng tròn trắng viền ngoài
            Container(
              width: 32,
              height: 32,
              decoration: const BoxDecoration(
                color: Colors.white,
                shape: BoxShape.circle,
                boxShadow: AppShadows.md,
              ),
            ),

            // Chấm tâm màu xanh ngọc
            Container(
              width: 24,
              height: 24,
              decoration: const BoxDecoration(
                color: AppColors.primary,
                shape: BoxShape.circle,
              ),
            ),

            // Mũi tên điều hướng chỉ góc di chuyển (Chevron 3D)
            CustomPaint(
              size: const Size(16, 16),
              painter: _ChevronArrowPainter(),
            ),
          ],
        ),
      ),
    );
  }
}

class _ChevronArrowPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = Colors.white
      ..style = PaintingStyle.fill;

    final path = Path()
      ..moveTo(size.width / 2, 1) // Đỉnh mũi tên
      ..lineTo(size.width - 2, size.height - 2) // Cánh phải
      ..lineTo(size.width / 2, size.height - 6) // Lõm đáy
      ..lineTo(2, size.height - 2) // Cánh trái
      ..close();

    canvas.drawPath(path, paint);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

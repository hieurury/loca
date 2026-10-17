import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_radius.dart';
import '../../../../core/theme/app_text_styles.dart';

/// Painter vẽ hình ghim Teardrop Pin kinh điển chuẩn hình học bản Web (viewBox 34x44)
/// Đường path: M 17,42.5 C 17,42.5 2.5,26.5 2.5,15.5 A 14.5,14.5 0 1,1 31.5,15.5 C 31.5,26.5 17,42.5 17,42.5 Z
class TeardropPinPainter extends CustomPainter {
  final Color pinColor;
  final bool isSelected;
  final bool isUserPin;

  TeardropPinPainter({
    required this.pinColor,
    this.isSelected = false,
    this.isUserPin = false,
  });

  @override
  void paint(Canvas canvas, Size size) {
    // 1. Vẽ bóng tiếp đất (Ground Shadow) mờ dưới chân ghim (tại y = 43.5)
    final shadowPaint = Paint()
      ..color = Colors.black.withValues(alpha: isSelected ? 0.35 : 0.22)
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 2.5);
    canvas.drawOval(
      Rect.fromCenter(center: const Offset(17, 43.5), width: 14, height: 4.5),
      shadowPaint,
    );

    // 2. Tạo Path ghim Teardrop hình học chuẩn xác từ bản Web
    final path = Path();
    path.moveTo(17, 42.5);
    // Nhánh cong bên trái từ mũi nhọn lên vòng tròn
    path.cubicTo(17, 42.5, 2.5, 26.5, 2.5, 15.5);
    // Vòng cung bán cầu trên: bán kính 14.5 từ (2.5, 15.5) sang (31.5, 15.5)
    path.arcToPoint(
      const Offset(31.5, 15.5),
      radius: const Radius.circular(14.5),
      largeArc: true,
      clockwise: true,
    );
    // Nhánh cong bên phải từ vòng tròn xuống mũi nhọn
    path.cubicTo(31.5, 26.5, 17, 42.5, 17, 42.5);
    path.close();

    // 3. Tô màu thân ghim
    final fillPaint = Paint()
      ..color = pinColor
      ..style = PaintingStyle.fill;
    canvas.drawPath(path, fillPaint);

    // 4. Viền trắng sắc nét tương phản cao
    final strokePaint = Paint()
      ..color = Colors.white
      ..style = PaintingStyle.stroke
      ..strokeWidth = isSelected ? 2.8 : 2.4
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    canvas.drawPath(path, strokePaint);

    // 5. Tâm tròn màu trắng đặc
    if (isUserPin) {
      // Pin người dùng: Chấm trắng nhỏ ở tâm (R = 4.5)
      final centerDotPaint = Paint()
        ..color = Colors.white
        ..style = PaintingStyle.fill;
      canvas.drawCircle(const Offset(17, 15.5), 4.5, centerDotPaint);
    } else {
      // Pin dịch vụ: Vòng tròn trắng lớn ở tâm (R = 9.0) làm nền cho Icon danh mục
      final centerCirclePaint = Paint()
        ..color = Colors.white
        ..style = PaintingStyle.fill;
      canvas.drawCircle(const Offset(17, 15.5), 9.0, centerCirclePaint);
    }
  }

  @override
  bool shouldRepaint(covariant TeardropPinPainter oldDelegate) {
    return oldDelegate.pinColor != pinColor ||
        oldDelegate.isSelected != isSelected ||
        oldDelegate.isUserPin != isUserPin;
  }
}

/// ServiceMarkerPin — Ghim cơ sở dịch vụ Teardrop chuẩn bản Web (34x44 + Label Pill)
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
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final labelBg = isDark
        ? AppColors.darkSurface.withValues(alpha: 0.95)
        : Colors.white.withValues(alpha: 0.96);
    final labelBorder = isDark ? AppColors.darkBorder : Colors.black12;
    final textColor = isDark ? AppColors.darkText : AppColors.lightText;

    return GestureDetector(
      onTap: onTap,
      behavior: HitTestBehavior.opaque,
      child: AnimatedScale(
        scale: isSelected ? 1.14 : 1.0,
        duration: const Duration(milliseconds: 220),
        curve: Curves.easeOutBack,
        child: SizedBox(
          width: 100,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              // Ghim Teardrop Pin 34x44 chuẩn Web
              SizedBox(
                width: 34,
                height: 44,
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    CustomPaint(
                      size: const Size(34, 44),
                      painter: TeardropPinPainter(
                        pinColor: color,
                        isSelected: isSelected,
                        isUserPin: false,
                      ),
                    ),
                    // Icon danh mục đặt tại tâm (cx: 17, cy: 15.5)
                    Positioned(
                      top: 7.5,
                      left: 9.0,
                      child: Icon(
                        icon,
                        size: 16,
                        color: color,
                      ),
                    ),
                  ],
                ),
              ),

              const SizedBox(height: 2),

              // Nhãn tên dịch vụ (Label Pill) đặt dưới mũi nhọn ghim chuẩn Web
              Container(
                constraints: const BoxConstraints(maxWidth: 96),
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2.5),
                decoration: BoxDecoration(
                  color: isSelected ? color : labelBg,
                  borderRadius: AppRadius.sm,
                  border: Border.all(
                    color: isSelected ? Colors.transparent : labelBorder,
                    width: 0.8,
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: isSelected ? 0.25 : 0.12),
                      blurRadius: isSelected ? 6 : 4,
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
                    color: isSelected ? Colors.white : textColor,
                    fontWeight: isSelected ? FontWeight.w700 : FontWeight.w600,
                  ).copyWith(fontSize: 10),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// UserLocationMarkerPin — Marker vị trí người dùng ("Bạn") Teardrop Pin màu xanh ngọc chuẩn Web
class UserLocationMarkerPin extends StatefulWidget {
  final VoidCallback? onTap;

  const UserLocationMarkerPin({super.key, this.onTap});

  @override
  State<UserLocationMarkerPin> createState() => _UserLocationMarkerPinState();
}

class _UserLocationMarkerPinState extends State<UserLocationMarkerPin>
    with SingleTickerProviderStateMixin {
  late final AnimationController _pulseController;
  late final Animation<double> _pulseScale;
  late final Animation<double> _pulseFade;

  @override
  void initState() {
    super.initState();
    _pulseController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 2000),
    )..repeat();

    _pulseScale = Tween<double>(begin: 0.6, end: 2.2).animate(
      CurvedAnimation(parent: _pulseController, curve: Curves.easeOutQuad),
    );
    _pulseFade = Tween<double>(begin: 0.45, end: 0.0).animate(
      CurvedAnimation(parent: _pulseController, curve: Curves.easeOutQuad),
    );
  }

  @override
  void dispose() {
    _pulseController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: widget.onTap,
      behavior: HitTestBehavior.opaque,
      child: SizedBox(
        width: 70,
        height: 70,
        child: Stack(
          alignment: Alignment.center,
          clipBehavior: Clip.none,
          children: [
            // Sóng radar tỏa tròn quanh mũi nhọn ghim
            Positioned(
              top: 26,
              child: AnimatedBuilder(
                animation: _pulseController,
                builder: (context, child) {
                  return Transform.scale(
                    scale: _pulseScale.value,
                    child: Container(
                      width: 28,
                      height: 28,
                      decoration: BoxDecoration(
                        color: AppColors.primary.withValues(alpha: _pulseFade.value),
                        shape: BoxShape.circle,
                      ),
                    ),
                  );
                },
              ),
            ),

            // Ghim Teardrop "Bạn" màu xanh ngọc chuẩn Web (34x44)
            Positioned(
              top: 0,
              child: SizedBox(
                width: 34,
                height: 44,
                child: CustomPaint(
                  size: const Size(34, 44),
                  painter: TeardropPinPainter(
                    pinColor: AppColors.primary,
                    isSelected: false,
                    isUserPin: true,
                  ),
                ),
              ),
            ),

            // Badge chữ "Bạn" nhỏ nhắn bo tròn dưới chân ghim chuẩn Web
            Positioned(
              bottom: 4,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1.5),
                decoration: BoxDecoration(
                  color: AppColors.primary,
                  borderRadius: BorderRadius.circular(6),
                  border: Border.all(color: Colors.white, width: 1.2),
                  boxShadow: [
                    BoxShadow(
                      color: AppColors.primary.withValues(alpha: 0.35),
                      blurRadius: 4,
                      offset: const Offset(0, 1.5),
                    ),
                  ],
                ),
                child: const Text(
                  'Bạn',
                  style: TextStyle(
                    color: Colors.white,
                    fontSize: 9.5,
                    fontWeight: FontWeight.w700,
                    height: 1.1,
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

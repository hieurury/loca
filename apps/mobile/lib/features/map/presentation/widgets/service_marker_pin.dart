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

  const TeardropPinPainter({
    required this.pinColor,
    this.isSelected = false,
    this.isUserPin = false,
  });

  @override
  void paint(Canvas canvas, Size size) {
    // 1. Đường dẫn Teardrop Pin chuẩn xác (tỷ lệ 34 x 44)
    final path = Path()
      ..moveTo(17, 42.5)
      ..cubicTo(17, 42.5, 2.5, 26.5, 2.5, 15.5)
      ..arcToPoint(
        const Offset(31.5, 15.5),
        radius: const Radius.circular(14.5),
        largeArc: false,
        clockwise: true,
      )
      ..cubicTo(31.5, 26.5, 17, 42.5, 17, 42.5)
      ..close();

    // 2. Đổ bóng tiếp đất chân ghim (Ground Shadow)
    final shadowPaint = Paint()
      ..color = Colors.black.withValues(alpha: isSelected ? 0.38 : 0.26)
      ..maskFilter = MaskFilter.blur(BlurStyle.normal, isSelected ? 3.5 : 2.5);

    canvas.save();
    canvas.translate(0, isSelected ? 3.5 : 2.4);
    canvas.drawPath(path, shadowPaint);
    canvas.restore();

    // 3. Tô thân ghim mang màu danh mục
    final fillPaint = Paint()
      ..color = pinColor
      ..style = PaintingStyle.fill;
    canvas.drawPath(path, fillPaint);

    // 4. Viền trắng sắc nét tương phản cao (#FFFFFF, 2.4px - 2.8px)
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

/// ServiceMarkerPin — Ghim cơ sở dịch vụ Teardrop chuẩn bản Web (34x44, điểm neo tại đáy tâm x=17, y=44)
class ServiceMarkerPin extends StatelessWidget {
  /// Kích thước hitbox chuẩn của Marker trong flutter_map (khớp 100% bản Web 34x44)
  static const double markerWidth = 34.0;
  static const double markerHeight = 44.0;

  /// Điểm neo tuyệt đối: đáy tâm (Alignment.bottomCenter) cắm chính xác mũi nhọn ghim vào tọa độ GPS
  static const Alignment markerAlignment = Alignment.bottomCenter;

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
        scale: isSelected ? 1.15 : 1.0,
        alignment: Alignment.bottomCenter, // Luôn scale nở lên trên, giữ mũi nhọn dính chặt tọa độ GPS
        duration: const Duration(milliseconds: 200),
        curve: Curves.easeOutBack,
        child: SizedBox(
          width: markerWidth,
          height: markerHeight,
          child: Stack(
            clipBehavior: Clip.none,
            alignment: Alignment.topCenter,
            children: [
              // 1. Thân ghim Teardrop Pin 34x44 chuẩn Web (mũi nhọn tại x=17, y=44)
              CustomPaint(
                size: const Size(markerWidth, markerHeight),
                painter: TeardropPinPainter(
                  pinColor: color,
                  isSelected: isSelected,
                  isUserPin: false,
                ),
              ),

              // 2. Icon danh mục đặt tại tâm vòng tròn trắng (cx: 17, cy: 15.5)
              Positioned(
                top: 7.5,
                left: 9.0,
                child: Icon(
                  icon,
                  size: 16,
                  color: color,
                ),
              ),

              // 3. Nhãn tên dịch vụ (Label Pill) đặt TRÀN RA NGOÀI dưới mũi nhọn ghim (y=44) chuẩn Web
              Positioned(
                top: 46.0,
                left: -70.0,
                right: -70.0,
                child: Center(
                  child: Container(
                    constraints: const BoxConstraints(maxWidth: 130),
                    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2.5),
                    decoration: BoxDecoration(
                      color: isSelected ? color : labelBg,
                      borderRadius: AppRadius.sm,
                      border: Border.all(
                        color: isSelected ? Colors.transparent : labelBorder,
                        width: 0.8,
                      ),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withValues(alpha: isSelected ? 0.28 : 0.12),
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
                      ).copyWith(fontSize: 10.5),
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

/// UserLocationMarkerPin — Marker vị trí người dùng ("Bạn") Teardrop Pin màu xanh ngọc chuẩn Web
class UserLocationMarkerPin extends StatefulWidget {
  /// Kích thước hitbox chuẩn của Marker trong flutter_map (khớp 100% bản Web 34x44)
  static const double markerWidth = 34.0;
  static const double markerHeight = 44.0;

  /// Điểm neo tuyệt đối: đáy tâm (Alignment.bottomCenter) cắm chính xác mũi nhọn ghim vào tọa độ GPS
  static const Alignment markerAlignment = Alignment.bottomCenter;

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
        width: UserLocationMarkerPin.markerWidth,
        height: UserLocationMarkerPin.markerHeight,
        child: Stack(
          alignment: Alignment.topCenter,
          clipBehavior: Clip.none,
          children: [
            // Sóng radar tỏa tròn quanh mũi nhọn chân ghim (tại đáy tâm x=17, y=44)
            Positioned(
              top: 30.0,
              left: 3.0,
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

            // Ghim Teardrop "Bạn" màu xanh ngọc chuẩn Web (34x44, mũi nhọn tại x=17, y=44)
            const CustomPaint(
              size: Size(UserLocationMarkerPin.markerWidth, UserLocationMarkerPin.markerHeight),
              painter: TeardropPinPainter(
                pinColor: AppColors.primary,
                isSelected: false,
                isUserPin: true,
              ),
            ),

            // Badge chữ "Bạn" nhỏ nhắn bo tròn dưới chân ghim chuẩn Web
            Positioned(
              top: 46.0,
              left: -30.0,
              right: -30.0,
              child: Center(
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 1.5),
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
            ),
          ],
        ),
      ),
    );
  }
}

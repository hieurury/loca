import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

/// One restrained Lucide vocabulary for categories, rows, map pins and popovers.
enum ServiceIconKind {
  transport(LucideIcons.car),
  food(LucideIcons.utensils),
  grocery(LucideIcons.shopping_basket),
  repair(LucideIcons.wrench),
  hotel(LucideIcons.bed_double),
  wellness(LucideIcons.heart_pulse),
  other(LucideIcons.store),
  neighborhood(LucideIcons.map_pin),
  bike(LucideIcons.bike);

  final IconData icon;
  const ServiceIconKind(this.icon);

  static ServiceIconKind fromCategory(
    String? slug, [
    String name = '',
    String serviceName = '',
  ]) {
    final key = '${slug ?? ''} $name'.toLowerCase();
    if (key.contains('di-chuyen') || key.contains('vận tải')) {
      final label = serviceName.toLowerCase();
      return label.contains('bike') || label.contains('ôm') ? bike : transport;
    }
    if (key.contains('an-uong') || key.contains('ẩm thực')) return food;
    if (key.contains('thuc-pham') || key.contains('nông sản')) return grocery;
    if (key.contains('sua-chua') || key.contains('kỹ thuật')) return repair;
    if (key.contains('luu-tru') ||
        key.contains('lưu trú') ||
        key.contains('du lịch')) {
      return hotel;
    }
    if (key.contains('lam-dep') || key.contains('sức khỏe')) return wellness;
    return other;
  }
}

class ServiceIcon extends StatelessWidget {
  final ServiceIconKind kind;
  final double? width, height;
  const ServiceIcon({super.key, required this.kind, this.width, this.height});

  static void paintGlyph(
    Canvas canvas,
    Rect target,
    ServiceIconKind kind,
    Color color,
  ) {
    final glyph = TextPainter(
      text: TextSpan(
        text: String.fromCharCode(kind.icon.codePoint),
        style: TextStyle(
          fontFamily: kind.icon.fontFamily,
          package: kind.icon.fontPackage,
          fontSize: target.shortestSide * .65,
          color: color,
        ),
      ),
      textDirection: TextDirection.ltr,
    )..layout();
    glyph.paint(
      canvas,
      Offset(
        target.center.dx - glyph.width / 2,
        target.center.dy - glyph.height / 2,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return SizedBox(
      width: width,
      height: height,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: colors.primaryContainer,
          shape: BoxShape.circle,
        ),
        child: Center(child: Icon(kind.icon, size: 20, color: colors.primary)),
      ),
    );
  }
}

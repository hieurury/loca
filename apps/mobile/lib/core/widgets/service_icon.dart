import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../services/mobile_api_service.dart';
import '../theme/app_colors.dart';

/// Shared service categories and their colors.
enum ServiceIconKind {
  transport(LucideIcons.car, AppColors.catTransport),
  food(LucideIcons.utensils, AppColors.catFood),
  grocery(LucideIcons.shopping_basket, AppColors.catGrocery),
  repair(LucideIcons.wrench, AppColors.catRepair),
  hotel(LucideIcons.bed_double, AppColors.catHotel),
  wellness(LucideIcons.heart_pulse, AppColors.catBeauty),
  other(LucideIcons.store, AppColors.catOther),
  tourism(LucideIcons.landmark, AppColors.primary),
  neighborhood(LucideIcons.map_pin, AppColors.primary),
  bike(LucideIcons.bike, Color(0xFF765097)),
  bus(LucideIcons.bus_front, Color(0xFF275E9D)),
  van(LucideIcons.bus, Color(0xFF285B72)),
  taxi(LucideIcons.car_taxi_front, Color(0xFF865A17)),
  freight(LucideIcons.truck, Color(0xFF764B32)),
  boat(LucideIcons.ship, Color(0xFF315F80)),
  coffee(LucideIcons.coffee, Color(0xFF825035));

  final IconData icon;
  final Color color;
  const ServiceIconKind(this.icon, this.color);

  IconData get mapGlyph => switch (this) {
    transport => Icons.directions_car_filled,
    food => Icons.restaurant,
    grocery => Icons.shopping_basket,
    repair => Icons.handyman,
    hotel => Icons.hotel,
    wellness => Icons.favorite,
    other => Icons.store,
    tourism => icon,
    neighborhood => Icons.place,
    bike => Icons.two_wheeler,
    bus => Icons.directions_bus_filled,
    van => Icons.airport_shuttle,
    taxi => Icons.local_taxi,
    freight => Icons.local_shipping,
    boat => Icons.directions_boat_filled,
    coffee => Icons.local_cafe,
  };

  static ServiceIconKind fromService(NearbyService service) => fromCategory(
    service.categorySlug,
    service.categoryName,
    service.name,
    service.serviceTypeSlug,
    service.connectionDetails['vehicleType']?.toString(),
  );

  static ServiceIconKind fromCategory(
    String? slug, [
    String name = '',
    String serviceName = '',
    String? serviceTypeSlug,
    String? vehicleType,
  ]) {
    final key = '${slug ?? ''} $name'.toLowerCase();
    if (key.contains('tourism')) return tourism;
    final type = serviceTypeSlug?.toLowerCase() ?? '';
    final label = serviceName.toLowerCase();
    if (key.contains('van-tai') || key.contains('vận tải')) return freight;
    if (key.contains('di-chuyen') ||
        key.contains('di chuyển') ||
        key.contains('transport')) {
      if (vehicleType == 'bus' ||
          type == 'xe-buyt' ||
          label.contains('xe buýt')) {
        return bus;
      }
      if (vehicleType == 'van') return van;
      if (vehicleType == 'boat' || type == 'tau-thuyen') return boat;
      if (vehicleType == 'taxi' ||
          type.contains('taxi') ||
          label.contains('taxi')) {
        return taxi;
      }
      if (const ['motorbike', 'bicycle', 'cyclo'].contains(vehicleType) ||
          type == 'xe-om' ||
          label.contains('bike') ||
          label.contains('xích lô')) {
        return bike;
      }
      return transport;
    }
    if (key.contains('an-uong') ||
        key.contains('ăn uống') ||
        key.contains('ẩm thực') ||
        key.contains('cà phê')) {
      return type.contains('ca-phe') || label.contains('cà phê')
          ? coffee
          : food;
    }
    if (key.contains('thuc-pham') ||
        key.contains('nông sản') ||
        key.contains('tạp hóa')) {
      return grocery;
    }
    if (key.contains('sua-chua') ||
        key.contains('kỹ thuật') ||
        key.contains('cứu hộ')) {
      return repair;
    }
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
    Color color, {
    bool forMap = false,
  }) {
    final icon = forMap ? kind.mapGlyph : kind.icon;
    final glyph = TextPainter(
      text: TextSpan(
        text: String.fromCharCode(icon.codePoint),
        style: TextStyle(
          fontFamily: icon.fontFamily,
          package: icon.fontPackage,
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
    final theme = Theme.of(context);
    final dark = theme.brightness == Brightness.dark;
    final foreground = dark
        ? Color.lerp(kind.color, Colors.white, .64)!
        : kind.color;
    return SizedBox(
      width: width,
      height: height,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: Color.lerp(theme.colorScheme.surface, kind.color, .13),
          shape: BoxShape.circle,
        ),
        child: Center(child: Icon(kind.icon, size: 20, color: foreground)),
      ),
    );
  }
}

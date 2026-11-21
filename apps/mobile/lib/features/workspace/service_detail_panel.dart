import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/services/mobile_api_service.dart';
import '../../core/widgets/service_icon.dart';
import '../map/presentation/widgets/quick_place_sheet.dart';
import 'detail_sections.dart';
import 'nearby_cards.dart';
import 'service_reviews.dart';
import 'workspace_api.dart';

/// Native translation of the selected Sleek service-detail screen.
/// Capability and address values are supplied by the existing workspace.
class ServiceDetailPanel extends StatefulWidget {
  final NearbyService service;
  final WorkspaceApi? api;
  final Json? reviewSummary;
  final Widget? menu;
  final String address;
  final DirectionsRoute? route;
  final bool loadingRoute, owner, bookingEnabled, available;
  final VoidCallback onClose, onRoute, onBook, onManage;
  final VoidCallback? onDelivery, onServingRoute;
  final bool showingServingRoute;
  final Future<bool> Function()? login;
  const ServiceDetailPanel({
    super.key,
    required this.service,
    this.api,
    this.reviewSummary,
    this.menu,
    required this.address,
    this.route,
    required this.loadingRoute,
    required this.owner,
    required this.bookingEnabled,
    required this.available,
    required this.onClose,
    required this.onRoute,
    required this.onBook,
    this.onDelivery,
    this.onServingRoute,
    this.showingServingRoute = false,
    this.login,
    required this.onManage,
  });

  @override
  State<ServiceDetailPanel> createState() => _ServiceDetailPanelState();
}

class _ServiceDetailPanelState extends State<ServiceDetailPanel> {
  bool _showMenu = false, _showReviews = false;

  @override
  void didUpdateWidget(covariant ServiceDetailPanel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.service.id != widget.service.id) {
      _showMenu = false;
      _showReviews = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final service = widget.service, owner = widget.owner;
    final route = widget.route, address = widget.address;
    final loadingRoute = widget.loadingRoute;
    final bookingEnabled = widget.bookingEnabled, available = widget.available;
    final onClose = widget.onClose, onManage = widget.onManage;
    final onRoute = widget.onRoute, onBook = widget.onBook;
    final menu = widget.menu;
    final details = service.connectionDetails;
    final kind = ServiceIconKind.fromService(service);
    final facts = _serviceFacts(service);
    final price = facts.where((fact) => fact.$1 == 'Giá tham khảo').firstOrNull;
    final schedule = facts
        .where((fact) => ['Giờ phục vụ', 'Ngày phục vụ'].contains(fact.$1))
        .toList();
    final profile = facts
        .where((fact) => fact != price && !schedule.contains(fact))
        .toList();
    final hasPublishedRoute = service.servingRoute.isNotEmpty;
    final theme = Theme.of(context), c = theme.colorScheme;
    final distance =
        route?.distanceText ??
        (service.distanceMeters == null
            ? 'Chưa có khoảng cách'
            : formatMeters(service.distanceMeters!));
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            ServiceIcon(kind: kind, width: 44, height: 44),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    service.categoryName,
                    style: theme.textTheme.labelMedium?.copyWith(
                      color: c.primary,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    service.name,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.titleLarge,
                  ),
                ],
              ),
            ),
            IconButton(
              tooltip: 'Đóng chi tiết',
              onPressed: onClose,
              icon: const Icon(LucideIcons.x, size: 20),
            ),
          ],
        ),
        const SizedBox(height: 8),
        if (menu != null || widget.api != null)
          Wrap(
            spacing: 8,
            children: [
              ChoiceChip(
                label: const Text('Thông tin'),
                selected: !_showMenu && !_showReviews,
                onSelected: (_) => setState(() {
                  _showMenu = false;
                  _showReviews = false;
                }),
              ),
              if (menu != null)
                ChoiceChip(
                  label: const Text('Thực đơn'),
                  selected: _showMenu && !_showReviews,
                  onSelected: (_) => setState(() {
                    _showMenu = true;
                    _showReviews = false;
                  }),
                ),
              if (widget.api != null)
                ChoiceChip(
                  label: const Text('Đánh giá'),
                  selected: _showReviews,
                  onSelected: (_) => setState(() => _showReviews = true),
                ),
            ],
          ),
        if (!_showReviews && !_showMenu) ...[
          const SizedBox(height: 14),
          if (owner)
            Row(
              children: [
                Expanded(
                  child: FilledButton.icon(
                    onPressed: onManage,
                    icon: const Icon(LucideIcons.settings_2, size: 18),
                    label: const Text('Quản lý dịch vụ'),
                  ),
                ),
                if (!service.isMobile) ...[
                  const SizedBox(width: 10),
                  Expanded(
                    child: FilledButton.tonalIcon(
                      onPressed: loadingRoute ? null : onRoute,
                      icon: const Icon(LucideIcons.navigation, size: 17),
                      label: Text(loadingRoute ? 'Đang tìm…' : 'Đường đi'),
                    ),
                  ),
                ],
              ],
            )
          else
            Row(
              children: [
                Expanded(
                  child: FilledButton.tonalIcon(
                    onPressed: loadingRoute ? null : onRoute,
                    icon: const Icon(LucideIcons.navigation, size: 17),
                    label: Text(loadingRoute ? 'Đang tìm…' : 'Đường đi'),
                  ),
                ),
                if (bookingEnabled) ...[
                  const SizedBox(width: 10),
                  Expanded(
                    child: FilledButton(
                      onPressed: available ? onBook : null,
                      child: Text(
                        available
                            ? (service.categorySlug == 'sua-chua-cuu-ho'
                                  ? 'Yêu cầu hỗ trợ'
                                  : 'Đặt phương tiện')
                            : (service.categorySlug == 'sua-chua-cuu-ho'
                                  ? 'Chưa tiếp nhận'
                                  : 'Chưa nhận khách'),
                        textAlign: TextAlign.center,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          const SizedBox(height: 12),
          DetailSection(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Wrap(
                  spacing: 10,
                  runSpacing: 6,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    DecoratedBox(
                      decoration: BoxDecoration(
                        color: service.operatingStatus == 'AVAILABLE'
                            ? c.primaryContainer
                            : c.surfaceContainerHighest,
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 5,
                        ),
                        child: Text(
                          serviceStatus(service.operatingStatus),
                          style: theme.textTheme.labelMedium?.copyWith(
                            color: service.operatingStatus == 'AVAILABLE'
                                ? c.onPrimaryContainer
                                : c.onSurfaceVariant,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                    if (widget.reviewSummary != null)
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            Icons.star_rounded,
                            size: 17,
                            color: ratingStarColor(context),
                          ),
                          const SizedBox(width: 3),
                          Text(
                            reviewSummaryLabel(widget.reviewSummary!),
                            style: theme.textTheme.bodySmall,
                          ),
                        ],
                      ),
                  ],
                ),
                const SizedBox(height: 12),
                DetailFacts(
                  facts: [
                    ('Quãng đường', distance),
                    if (route != null)
                      ('Thời gian dự kiến', route.durationText),
                    ?price,
                  ],
                ),
                const SizedBox(height: 10),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(LucideIcons.map_pin, size: 17, color: c.primary),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        address.isEmpty ? 'Chưa có địa chỉ' : address,
                        style: theme.textTheme.bodyMedium,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          if (!owner && widget.onDelivery != null)
            Padding(
              padding: const EdgeInsets.only(top: 10),
              child: FilledButton.icon(
                onPressed: widget.onDelivery,
                icon: const Icon(Icons.local_shipping_outlined),
                label: const Text('Đặt giao hàng'),
              ),
            ),
          if (hasPublishedRoute && widget.onServingRoute != null)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: OutlinedButton.icon(
                onPressed: widget.onServingRoute,
                icon: const Icon(LucideIcons.route, size: 17),
                label: Text(
                  widget.showingServingRoute
                      ? 'Ẩn tuyến phục vụ'
                      : 'Xem tuyến phục vụ',
                ),
              ),
            ),
        ],
        if (menu != null)
          Offstage(
            offstage: !_showMenu || _showReviews,
            child: TickerMode(enabled: _showMenu && !_showReviews, child: menu),
          ),
        if (_showReviews && widget.api != null)
          ServiceReviews(
            api: widget.api!,
            serviceId: service.id,
            owner: owner,
            login: widget.login,
          )
        else if (!_showMenu || menu == null) ...[
          const SizedBox(height: 12),
          if (profile.isNotEmpty)
            DetailSection(
              title: 'Thông tin phục vụ',
              child: DetailFacts(facts: profile),
            ),
          if (schedule.isNotEmpty) ...[
            const SizedBox(height: 10),
            DetailSection(
              title: 'Lịch phục vụ',
              child: DetailFacts(facts: schedule),
            ),
          ],
          if (details['serviceRoute'] case final Map published
              when hasPublishedRoute) ...[
            if (published['distanceMeters'] case final num meters) ...[
              const SizedBox(height: 10),
              DetailSection(
                title: details['movementPattern'] == 'itinerary'
                    ? 'Lộ trình'
                    : 'Tuyến phục vụ',
                child: DetailFacts(
                  facts: [
                    ('Chiều dài đường đi', formatMeters(meters.toDouble())),
                    if (details['movementPattern'] == 'itinerary')
                      ('Nhận diện', 'Cờ xanh: Xuất phát · Cờ đỏ: Kết thúc'),
                  ],
                ),
              ),
            ],
          ],
          if (details['movementPattern'] != 'itinerary' &&
              details['serviceRoute']?['stops'] is List)
            for (final stop
                in (details['serviceRoute']['stops'] as List).whereType<Map>())
              Padding(
                padding: const EdgeInsets.only(top: 12),
                child: DetailSection(
                  title: '${stop['label'] ?? 'Điểm dừng'}',
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (stop['description'] != null)
                        Text('${stop['description']}'),
                      if (stop['activities'] is List)
                        Text(
                          (stop['activities'] as List)
                              .map(
                                (v) =>
                                    {
                                      'pickup': 'Đón khách',
                                      'dropoff': 'Trả khách',
                                      'rest': 'Dừng nghỉ',
                                    }[v] ??
                                    '',
                              )
                              .join(' · '),
                        ),
                      Text(
                        stop['dwellSeconds'] == null
                            ? 'Chưa khai báo thời gian dừng'
                            : 'Dừng dự kiến ${stop['dwellSeconds']} giây',
                      ),
                      if (details['serviceRoute']['waypoints']
                          case final List points)
                        if (stop['waypointIndex'] case final int index
                            when index >= 0 && index < points.length)
                          Text(
                            'Vị trí: ${points[index][1]}, ${points[index][0]}',
                          ),
                      for (final image in stop['imageUrls'] as List? ?? [])
                        Padding(
                          padding: const EdgeInsets.only(top: 8),
                          child: Image.network(
                            Uri.parse(
                              widget.api?.baseUrl ?? MobileApiService.baseUrl,
                            ).resolve(image).toString(),
                            height: 130,
                            fit: BoxFit.cover,
                            errorBuilder: (_, _, _) =>
                                const Text('Chưa tải được ảnh điểm đón'),
                          ),
                        ),
                      const Text(
                        'Thông tin điểm dừng do đơn vị cung cấp, chưa xác minh trạm thực tế.',
                      ),
                    ],
                  ),
                ),
              ),
          if (service.description?.trim().isNotEmpty == true) ...[
            const SizedBox(height: 10),
            DetailSection(
              title: 'Giới thiệu',
              child: Text(
                service.description!,
                style: theme.textTheme.bodyMedium,
              ),
            ),
          ],
          if (service.coverImageUrl?.isNotEmpty == true)
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: Image.network(
                  service.coverImageUrl!,
                  height: 120,
                  fit: BoxFit.cover,
                  errorBuilder: (_, _, _) => const SizedBox.shrink(),
                ),
              ),
            ),
        ],
      ],
    );
  }
}

List<(String, String)> _serviceFacts(NearbyService service) {
  final detail = service.connectionDetails;
  final facts = <(String, String)>[];
  void add(String label, Object? value) {
    final text = value?.toString().trim() ?? '';
    if (text.isNotEmpty) facts.add((label, text));
  }

  const vehicles = {
    'motorbike': 'Xe máy',
    'car': 'Ô tô',
    'taxi': 'Taxi',
    'van': 'Xe nhiều chỗ',
    'bicycle': 'Xe đạp',
    'bus': 'Xe buýt / xe khách',
    'electric': 'Xe điện',
    'cyclo': 'Xích lô',
    'boat': 'Tàu / thuyền',
    'truck': 'Xe tải',
  };
  add('Loại hình', detail['businessType']);
  if (detail['group'] == 'transport') {
    add(
      'Cách vận hành',
      {
        'free': 'Di động',
        'itinerary': 'Lộ trình',
        'line': 'Tuyến',
      }[detail['movementPattern']],
    );
    final vehicle = detail['vehicle']?.toString().trim();
    add(
      'Phương tiện',
      vehicle?.isNotEmpty == true ? vehicle : vehicles[detail['vehicleType']],
    );
    if (detail['seats'] case final num seats) {
      add('Sức chứa', '${seats.toInt()} khách');
    }
    if (detail['serviceAreaMode'] != 'route') {
      add('Khu vực phục vụ', detail['serviceArea']);
    } else if (detail['movementPattern'] != 'itinerary') {
      add('Số trạm dừng', service.servingStops.length);
    }
  }
  if (detail['group'] == 'food') {
    add('Món nổi bật', detail['highlights']);
    const dining = {'eat_in': 'Dùng tại chỗ', 'takeaway': 'Mang đi'};
    if (detail['diningOptions'] case final List options) {
      add(
        'Hình thức phục vụ',
        options.map((option) => dining[option]).whereType<String>().join(' · '),
      );
    }
  }
  if (detail['schedule'] case final Map schedule) {
    const days = [
      'Thứ Hai',
      'Thứ Ba',
      'Thứ Tư',
      'Thứ Năm',
      'Thứ Sáu',
      'Thứ Bảy',
      'Chủ nhật',
    ];
    final opens = schedule['opensAt'], closes = schedule['closesAt'];
    if (opens is String && closes is String) {
      add(
        'Giờ phục vụ',
        '$opens – $closes${closes.compareTo(opens) < 0 ? ' (qua hôm sau)' : ''}',
      );
    }
    if (schedule['days'] case final List active) {
      final validDays = active
          .whereType<int>()
          .where((day) => day >= 1 && day <= 7)
          .toSet();
      add(
        'Ngày phục vụ',
        validDays.length == 7
            ? 'Hằng ngày'
            : validDays.map((day) => days[day - 1]).join(', '),
      );
    }
  } else {
    add('Giờ phục vụ', detail['hours']);
  }
  if (detail['group'] == 'transport' && detail['languages'] is List) {
    final languages = detail['languages'] as List;
    const labels = {
      'vi': 'Tiếng Việt',
      'en': 'Tiếng Anh',
      'zh': 'Tiếng Trung',
      'ja': 'Tiếng Nhật',
      'ko': 'Tiếng Hàn',
      'fr': 'Tiếng Pháp',
      'ru': 'Tiếng Nga',
      'th': 'Tiếng Thái',
      'de': 'Tiếng Đức',
      'es': 'Tiếng Tây Ban Nha',
    };
    add(
      'Ngôn ngữ',
      languages
          .map((language) => labels[language])
          .whereType<String>()
          .join(', '),
    );
  }
  add('Giá tham khảo', servicePriceReference(service));
  add('Liên hệ', service.phone);
  add('Lưu ý', detail['notes']);
  return facts;
}

String? servicePriceReference(NearbyService service) {
  final detail = service.connectionDetails;
  final from = detail['priceFrom'], to = detail['priceTo'];
  if (from is! num && to is! num) return null;
  final price = from is num && to is num && from != to
      ? '${formatServicePrice(from)} – ${formatServicePrice(to)}'
      : formatServicePrice((from is num ? from : to) as num);
  final unit = detail['priceUnit'];
  return unit is String && unit.isNotEmpty ? '$price / $unit' : price;
}

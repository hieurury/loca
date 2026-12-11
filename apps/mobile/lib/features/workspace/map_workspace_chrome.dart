import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/widgets/loca_mark.dart';
import '../../core/constants/service_catalog.dart';
import '../map/presentation/widgets/map_search_bar.dart';

/// Shared elevated material for controls that float above the live map.
class MapFloatingSurface extends StatelessWidget {
  final Widget child;
  final double radius;
  final EdgeInsetsGeometry padding;
  const MapFloatingSurface({
    super.key,
    required this.child,
    this.radius = 28,
    this.padding = EdgeInsets.zero,
  });
  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      borderRadius: BorderRadius.circular(radius),
      boxShadow: [
        BoxShadow(
          color: const Color(0xFF102F2A).withValues(alpha: .13),
          offset: const Offset(0, 8),
          blurRadius: 28,
        ),
        BoxShadow(
          color: Colors.black.withValues(alpha: .04),
          offset: const Offset(0, 2),
          blurRadius: 6,
        ),
      ],
    ),
    child: Stack(
      children: [
        // A transparent DOM surface prevents clicks reaching the HTML map
        // below Flutter controls. Native platforms need no extra surface.
        if (kIsWeb)
          Positioned.fill(
            child: HtmlElementView.fromTagName(
              tagName: 'div',
              isVisible: false,
            ),
          ),
        Material(
          color: Theme.of(context).colorScheme.surface,
          borderRadius: BorderRadius.circular(radius),
          clipBehavior: Clip.antiAlias,
          child: Padding(padding: padding, child: child),
        ),
      ],
    ),
  );
}

class WorkspaceMapHeader extends StatelessWidget {
  final TextEditingController search;
  final String layer;
  final List<ServiceCategoryItem> catalogCategories;
  final String? categoryError;
  final VoidCallback? onRetryCategories;
  final Set<String> categories;
  final VoidCallback onMenu;
  final ValueChanged<String> onSearch, onLayer;
  final ValueChanged<Set<String>> onCategories;
  const WorkspaceMapHeader({
    super.key,
    required this.search,
    required this.layer,
    this.catalogCategories = const [],
    this.categoryError,
    this.onRetryCategories,
    required this.categories,
    required this.onMenu,
    required this.onSearch,
    required this.onLayer,
    required this.onCategories,
  });
  @override
  Widget build(BuildContext context) {
    final c = Theme.of(context).colorScheme;
    return MapFloatingSurface(
      padding: const EdgeInsets.all(8),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              IconButton(
                tooltip: 'Mở menu',
                onPressed: onMenu,
                style: IconButton.styleFrom(
                  backgroundColor: c.primaryContainer,
                  foregroundColor: c.primary,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(18),
                  ),
                ),
                icon: const Icon(LucideIcons.menu),
              ),
              Expanded(
                child: MapSearchBar(
                  controller: search,
                  hintText: 'Khám phá quanh bạn',
                  onChanged: onSearch,
                  selectedCategories: categories,
                  categories: catalogCategories,
                  categoryError: categoryError,
                  onRetryCategories: onRetryCategories,
                  onCategoriesChanged: onCategories,
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Row(
            children: [
              for (final item in [
                ('both', 'Tất cả', LucideIcons.layers_2),
                ('tourism', 'Du lịch', LucideIcons.compass),
                ('services', 'Dịch vụ', LucideIcons.store),
              ])
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 2),
                    child: TextButton.icon(
                      onPressed: () => onLayer(item.$1),
                      style: TextButton.styleFrom(
                        backgroundColor: layer == item.$1
                            ? c.primary
                            : c.surfaceContainerLow,
                        foregroundColor: layer == item.$1
                            ? c.onPrimary
                            : c.onSurfaceVariant,
                        minimumSize: const Size(0, 42),
                        padding: const EdgeInsets.symmetric(horizontal: 8),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(16),
                        ),
                      ),
                      icon: Icon(item.$3, size: 16),
                      label: Text(
                        item.$2,
                        maxLines: 1,
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class WorkspaceMapTools extends StatelessWidget {
  final String? locationLabel;
  final double radius;
  final bool dark;
  final ValueChanged<double> onRadius;
  final VoidCallback onTheme, onZoomIn, onZoomOut;
  const WorkspaceMapTools({
    super.key,
    required this.radius,
    this.locationLabel,
    required this.dark,
    required this.onRadius,
    required this.onTheme,
    required this.onZoomIn,
    required this.onZoomOut,
  });
  @override
  Widget build(BuildContext context) => MapFloatingSurface(
    radius: 22,
    padding: const EdgeInsets.symmetric(vertical: 4),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Tooltip(
          message: 'Đổi bán kính: 1 → 3 → 5 → 10 km',
          child: TextButton(
            style: TextButton.styleFrom(
              padding: EdgeInsets.zero,
              minimumSize: const Size(60, 68),
              foregroundColor: Theme.of(context).colorScheme.onSurface,
            ),
            onPressed: () {
              const levels = [1.0, 3.0, 5.0, 10.0];
              onRadius(levels[(levels.indexOf(radius) + 1) % levels.length]);
            },
            child: SizedBox(
              width: 60,
              height: 68,
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  const Icon(LucideIcons.radar, size: 20),
                  const SizedBox(height: 4),
                  Text(
                    '${radius.toInt()} km',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ],
              ),
            ),
          ),
        ),
        IconButton(
          tooltip: 'Phóng to',
          onPressed: onZoomIn,
          icon: const Icon(LucideIcons.plus, size: 20),
        ),
        IconButton(
          tooltip: 'Thu nhỏ',
          onPressed: onZoomOut,
          icon: const Icon(LucideIcons.minus, size: 20),
        ),
        IconButton(
          tooltip: 'Đổi giao diện',
          onPressed: onTheme,
          icon: Icon(dark ? LucideIcons.sun : LucideIcons.moon, size: 20),
        ),
      ],
    ),
  );
}

class WorkspaceExplorePeek extends StatelessWidget {
  final int places, services;
  final VoidCallback onOpen;
  const WorkspaceExplorePeek({
    super.key,
    required this.places,
    required this.services,
    required this.onOpen,
  });
  @override
  Widget build(BuildContext context) {
    final c = Theme.of(context).colorScheme;
    return MapFloatingSurface(
      child: InkWell(
        onTap: onOpen,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                  color: c.primaryContainer,
                  borderRadius: BorderRadius.circular(18),
                ),
                child: Icon(LucideIcons.compass, color: c.primary, size: 25),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      'Khám phá quanh đây',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${places + services} kết quả trong radar',
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ],
                ),
              ),
              Icon(LucideIcons.chevron_up, color: c.primary, size: 20),
            ],
          ),
        ),
      ),
    );
  }
}

class WorkspaceRequestAction extends StatelessWidget {
  final VoidCallback onCreate, onLocate;
  final VoidCallback? onAi;
  final int pending;
  const WorkspaceRequestAction({
    super.key,
    required this.onCreate,
    required this.onLocate,
    this.onAi,
    this.pending = 0,
  });
  @override
  Widget build(BuildContext context) {
    final c = Theme.of(context).colorScheme;
    return Row(
      children: [
        MapFloatingSurface(
          radius: 20,
          child: IconButton(
            tooltip: 'Vị trí của tôi',
            onPressed: onLocate,
            style: IconButton.styleFrom(
              minimumSize: const Size(56, 56),
              foregroundColor: c.primary,
            ),
            icon: const Icon(LucideIcons.locate_fixed),
          ),
        ),
        if (onAi != null) ...[
          const SizedBox(width: 10),
          MapFloatingSurface(
            radius: 20,
            child: Tooltip(
              message: 'Trợ lý LOCA',
              child: InkWell(
                onTap: onAi,
                borderRadius: BorderRadius.circular(20),
                child: SizedBox(
                  height: 56,
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 14),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          LucideIcons.sparkles,
                          color: c.primary,
                          size: 20,
                        ),
                        const SizedBox(width: 6),
                        Text(
                          'Trợ lý AI',
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                            color: c.primary,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
        const SizedBox(width: 10),
        Expanded(
          child: DecoratedBox(
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(22),
              boxShadow: [
                BoxShadow(
                  color: c.primary.withValues(alpha: .24),
                  offset: const Offset(0, 8),
                  blurRadius: 22,
                ),
              ],
            ),
            child: FilledButton.icon(
              onPressed: onCreate,
              style: FilledButton.styleFrom(
                backgroundColor: c.primary,
                foregroundColor: c.onPrimary,
                minimumSize: const Size(0, 56),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(22),
                ),
                padding: const EdgeInsets.symmetric(horizontal: 12),
              ),
              icon: const Icon(LucideIcons.plus, size: 20),
              label: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Flexible(
                    child: Text(
                      'Yêu cầu dịch vụ',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
                    ),
                  ),
                  if (pending > 0) ...[
                    const SizedBox(width: 6),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 7,
                        vertical: 2,
                      ),
                      decoration: BoxDecoration(
                        color: c.onPrimary.withValues(alpha: 0.2),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        pending > 99 ? '99+' : '$pending',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: c.onPrimary,
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}

/// Animated pill banner shown below WorkspaceMapHeader when AI Map Director
/// is actively staging markers, routes, or tour itineraries on the map.
class AiMapDirectorBanner extends StatelessWidget {
  final bool visible;
  final String? meta;
  final VoidCallback onClose;

  const AiMapDirectorBanner({
    super.key,
    required this.visible,
    this.meta,
    required this.onClose,
  });

  @override
  Widget build(BuildContext context) {
    final c = Theme.of(context).colorScheme;
    final duration = MediaQuery.disableAnimationsOf(context)
        ? Duration.zero
        : const Duration(milliseconds: 240);
    return IgnorePointer(
      ignoring: !visible,
      child: AnimatedSlide(
        offset: visible ? Offset.zero : const Offset(0, -0.5),
        duration: duration,
        curve: Curves.easeOutCubic,
        child: AnimatedOpacity(
          opacity: visible ? 1 : 0,
          duration: duration,
          child: Center(
            child: MapFloatingSurface(
              radius: 999,
              padding: const EdgeInsets.fromLTRB(12, 6, 6, 6),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 8,
                    height: 8,
                    decoration: BoxDecoration(
                      color: c.primary,
                      shape: BoxShape.circle,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Flexible(
                    child: Text.rich(
                      TextSpan(
                        children: [
                          TextSpan(
                            text: 'Bản đồ được điều phối bởi Trợ lý LOCA',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: c.onSurface,
                            ),
                          ),
                          if (meta != null && meta!.trim().isNotEmpty)
                            TextSpan(
                              text: '  ·  ${meta!.trim()}',
                              style: TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w500,
                                color: c.onSurfaceVariant,
                              ),
                            ),
                        ],
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                  const SizedBox(width: 6),
                  InkWell(
                    onTap: onClose,
                    borderRadius: BorderRadius.circular(999),
                    child: Padding(
                      padding: const EdgeInsets.all(4),
                      child: Icon(
                        LucideIcons.x,
                        size: 15,
                        color: c.onSurfaceVariant,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class WorkspaceSidebar extends StatelessWidget {
  final String? name;
  final int pending;
  final bool dark;
  final VoidCallback onExplore, onList, onRequests, onAccount, onTheme;
  final VoidCallback? onAi, onTours;
  const WorkspaceSidebar({
    super.key,
    this.name,
    required this.pending,
    required this.dark,
    required this.onExplore,
    required this.onList,
    required this.onRequests,
    required this.onAccount,
    required this.onTheme,
    this.onAi,
    this.onTours,
  });
  @override
  Widget build(BuildContext context) {
    final c = Theme.of(context).colorScheme;
    return Drawer(
      width: MediaQuery.sizeOf(context).width.clamp(0, 360) * .86,
      backgroundColor: c.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.horizontal(right: Radius.circular(32)),
      ),
      child: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: ListView(
            children: [
              const SizedBox(height: 16),
              Row(
                children: [
                  const LocaMark(size: 48),
                  const SizedBox(width: 12),
                  Text(
                    'LOCA',
                    style: TextStyle(
                      fontSize: 30,
                      fontWeight: FontWeight.w800,
                      color: c.primary,
                      letterSpacing: -1,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              Text(
                'Khám phá và kết nối',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 6),
              Text(
                name ?? 'Một góc nhìn gần hơn về nơi bạn sống.',
                style: Theme.of(context).textTheme.bodySmall,
              ),
              const SizedBox(height: 32),
              _entry(
                context,
                LucideIcons.map,
                'Bản đồ khám phá',
                onExplore,
                selected: true,
              ),
              _entry(
                context,
                LucideIcons.compass,
                'Địa điểm & dịch vụ',
                onList,
              ),
              if (onAi != null)
                _entry(
                  context,
                  LucideIcons.sparkles,
                  'Trợ lý LOCA',
                  onAi!,
                ),
              if (onTours != null)
                _entry(
                  context,
                  LucideIcons.route,
                  'Chuyến tham quan',
                  onTours!,
                ),
              _entry(
                context,
                LucideIcons.inbox,
                'Yêu cầu của tôi',
                onRequests,
                count: pending,
              ),
              _entry(context, LucideIcons.user_round, 'Tài khoản', onAccount),
              const SizedBox(height: 24),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Giao diện tối'),
                secondary: const Icon(LucideIcons.moon, size: 20),
                value: dark,
                onChanged: (_) => onTheme(),
              ),
              const SizedBox(height: 16),
              Text(
                'LOCA · Không gian quanh bạn',
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _entry(
    BuildContext context,
    IconData icon,
    String text,
    VoidCallback action, {
    bool selected = false,
    int count = 0,
  }) {
    final c = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 14),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
        tileColor: selected ? c.primaryContainer : null,
        leading: Icon(
          icon,
          color: selected ? c.primary : c.onSurfaceVariant,
          size: 21,
        ),
        title: Text(
          text,
          style: TextStyle(
            fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
            color: selected ? c.primary : c.onSurface,
          ),
        ),
        trailing: count > 0 ? Badge(label: Text('$count')) : null,
        onTap: action,
      ),
    );
  }
}

import 'package:flutter/material.dart';

class DetailSection extends StatelessWidget {
  const DetailSection({super.key, this.title, this.help, required this.child});

  final String? title;
  final String? help;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: theme.colorScheme.surfaceContainerLow,
        border: Border.all(color: theme.colorScheme.outline),
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (title != null) ...[
            Row(
              children: [
                Expanded(
                  child: Text(title!, style: theme.textTheme.titleSmall),
                ),
                if (help != null)
                  Tooltip(
                    message: help!,
                    triggerMode: TooltipTriggerMode.tap,
                    child: const Padding(
                      padding: EdgeInsets.all(5),
                      child: Icon(Icons.help_outline, size: 18),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 10),
          ],
          child,
        ],
      ),
    );
  }
}

class RequestPointRow extends StatelessWidget {
  const RequestPointRow({
    super.key,
    required this.step,
    required this.title,
    required this.address,
    this.onTap,
  });

  final int step;
  final String title;
  final String address;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;
    final tint = step == 1
        ? (theme.brightness == Brightness.dark
              ? const Color(0xFFFFC68E)
              : const Color(0xFF965120))
        : colors.primary;
    return Material(
      color: Colors.transparent,
      child: ListTile(
        contentPadding: EdgeInsets.zero,
        visualDensity: VisualDensity.compact,
        leading: CircleAvatar(
          radius: 14,
          backgroundColor: tint.withValues(alpha: .12),
          foregroundColor: tint,
          child: Text(
            '$step',
            style: theme.textTheme.labelLarge?.copyWith(color: tint),
          ),
        ),
        title: Text(title, style: theme.textTheme.titleSmall),
        subtitle: Text(address, style: theme.textTheme.bodySmall),
        trailing: onTap == null
            ? null
            : const Icon(Icons.edit_location_alt_outlined, size: 20),
        onTap: onTap,
      ),
    );
  }
}

/// Keep the title and primary action visible while the form scrolls over the map.
class RequestSheetContent extends StatelessWidget {
  const RequestSheetContent({
    super.key,
    required this.header,
    required this.body,
    this.footer,
    this.scrollKey,
  });

  final Widget header;
  final Widget body;
  final Widget? footer;
  final Key? scrollKey;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final canPin =
          constraints.hasBoundedHeight &&
          constraints.maxHeight >=
              205 * MediaQuery.textScalerOf(context).scale(1);
      final content = Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          header,
          if (canPin)
            Flexible(
              child: SingleChildScrollView(key: scrollKey, child: body),
            )
          else
            body,
          if (footer != null) ...[const SizedBox(height: 8), footer!],
        ],
      );
      return constraints.hasBoundedHeight && !canPin
          ? SingleChildScrollView(key: scrollKey, child: content)
          : content;
    },
  );
}

class DetailFacts extends StatelessWidget {
  const DetailFacts({super.key, required this.facts});

  final List<(String, String)> facts;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return LayoutBuilder(
      builder: (context, constraints) {
        final twoColumns =
            constraints.maxWidth >= 232 &&
            MediaQuery.textScalerOf(context).scale(14) <= 21;
        const gap = 12.0;
        final columnWidth = (constraints.maxWidth - gap) / 2;
        return Wrap(
          spacing: gap,
          runSpacing: 12,
          children: [
            for (final (label, value) in facts)
              SizedBox(
                width: twoColumns && value.length <= 34
                    ? columnWidth
                    : constraints.maxWidth,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(label, style: theme.textTheme.bodySmall),
                    const SizedBox(height: 3),
                    Text(value, style: theme.textTheme.titleSmall),
                  ],
                ),
              ),
          ],
        );
      },
    );
  }
}

Color ratingStarColor(BuildContext context) =>
    Theme.of(context).brightness == Brightness.dark
    ? const Color(0xFFFFC764)
    : const Color(0xFFA96500);

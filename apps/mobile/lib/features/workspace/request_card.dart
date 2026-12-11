import 'package:flutter/material.dart';

import 'workspace_api.dart';

/// Used by the tabs, empty state and local-session lists alike.
String localRequestGroup(Json session, String actor) {
  final status = session['status'];
  if (session['kind'] == 'PREORDER' && status == 'READY') {
    final receivedAt = session['details'] is Map
        ? session['details']['receivedAt']
        : null;
    return receivedAt == null ? 'processing' : 'history';
  }
  if (status == 'DELIVERED') {
    return 'processing';
  }
  if (!const [
    'PENDING',
    'ACCEPTED',
    'PICKED_UP',
    'NEEDS_RESOLUTION',
  ].contains(status)) {
    return 'history';
  }
  if (session['kind'] == 'COLLECTION' &&
      status == 'PENDING' &&
      session['serviceId'] == null &&
      session['customerId'] == actor) {
    return 'current';
  }
  return 'processing';
}

String requestDate(dynamic value) {
  final date = value is num
      ? DateTime.fromMillisecondsSinceEpoch(value.toInt())
      : DateTime.tryParse(value?.toString() ?? '')?.toLocal();
  if (date == null) return value?.toString() ?? 'Chưa có thời gian';
  String two(int n) => n.toString().padLeft(2, '0');
  return '${two(date.hour)}:${two(date.minute)} · ${two(date.day)}/${two(date.month)}/${date.year}';
}

class RequestCard extends StatelessWidget {
  final String title, status;
  final IconData icon;
  final Widget child;
  final bool terminal;
  const RequestCard({
    super.key,
    required this.title,
    required this.status,
    required this.icon,
    required this.child,
    this.terminal = false,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context), colors = theme.colorScheme;
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: colors.surface,
        border: Border.all(color: colors.outline),
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.only(top: 2, right: 8),
                child: Icon(icon, size: 18, color: colors.onSurfaceVariant),
              ),
              Expanded(
                child: Text(
                  title,
                  style: theme.textTheme.titleSmall?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Align(
            alignment: Alignment.centerLeft,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
              decoration: BoxDecoration(
                color: terminal
                    ? colors.surfaceContainerHighest
                    : colors.primaryContainer,
                borderRadius: BorderRadius.circular(6),
              ),
              child: Text(
                status,
                style: theme.textTheme.labelMedium?.copyWith(
                  color: terminal
                      ? colors.onSurfaceVariant
                      : colors.onPrimaryContainer,
                ),
              ),
            ),
          ),
          const SizedBox(height: 12),
          Divider(height: 1, color: colors.outline),
          const SizedBox(height: 12),
          child,
        ],
      ),
    );
  }
}

class RequestFact extends StatelessWidget {
  final String label, value;
  const RequestFact(this.label, this.value, {super.key});
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 10),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: Theme.of(context).textTheme.bodySmall),
        const SizedBox(height: 2),
        Text(value, style: Theme.of(context).textTheme.titleSmall),
      ],
    ),
  );
}

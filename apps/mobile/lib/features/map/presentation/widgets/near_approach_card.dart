import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:latlong2/latlong.dart';

import '../../compass_heading.dart';
import '../../near_approach.dart';

class NearApproachCard extends StatefulWidget {
  const NearApproachCard({
    super.key,
    required this.origin,
    required this.target,
    required this.gps,
    required this.onClose,
    this.accuracy,
    this.capturedAt,
    this.targetFresh = true,
    this.headingStream,
    this.fullScreen = false,
    this.destinationTitle = 'Điểm đến',
    this.onMap,
    this.onOpen,
  });
  final LatLng origin, target;
  final bool gps, targetFresh;
  final double? accuracy;
  final DateTime? capturedAt;
  final VoidCallback onClose;
  final Stream<CompassHeading>? headingStream;
  final bool fullScreen;
  final String destinationTitle;
  final VoidCallback? onMap, onOpen;

  @override
  State<NearApproachCard> createState() => _NearApproachCardState();
}

class _NearApproachCardState extends State<NearApproachCard>
    with WidgetsBindingObserver {
  StreamSubscription<CompassHeading>? _subscription;
  Timer? _clock;
  CompassHeading? _heading;
  double _turns = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _listen();
    _clock = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() {});
    });
  }

  void _listen() {
    _subscription =
        (widget.headingStream ?? CompassHeading.watch(widget.origin)).listen(
          (sample) {
            if (mounted) setState(() => _heading = sample);
          },
          onError: (Object _) {
            if (mounted) setState(() => _heading = null);
          },
        );
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) {
      unawaited(_subscription?.cancel());
      _subscription = null;
      _heading = null;
    } else if (_subscription == null) {
      _listen();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _clock?.cancel();
    unawaited(_subscription?.cancel());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final approach = NearApproach.resolve(
      origin: widget.origin,
      target: widget.target,
      now: DateTime.now(),
      gps: widget.gps,
      accuracy: widget.accuracy,
      capturedAt: widget.capturedAt,
      heading: _heading?.degrees,
      headingAccuracy: _heading?.accuracy,
      headingAt: _heading?.capturedAt,
      targetFresh: widget.targetFresh,
    );
    if (approach.status == ApproachStatus.far && !widget.fullScreen) {
      return const SizedBox.shrink();
    }
    final colors = Theme.of(context).colorScheme;
    final ready = approach.status == ApproachStatus.ready;
    if (ready) {
      _turns += headingDelta(approach.angle!, _turns * 360) / 360;
    }
    final message = switch (approach.status) {
      ApproachStatus.ready => 'Hướng thẳng tới điểm đến',
      ApproachStatus.nearby => 'Bạn đang trong vùng sai số của điểm đến',
      ApproachStatus.headingUnavailable =>
        'Giữ máy nằm ngang, xoay hình số 8 để hiệu chỉnh la bàn',
      ApproachStatus.far =>
        'Đã ra ngoài 100 m. Trở về bản đồ để tiếp tục theo tuyến.',
      _ => 'Chờ vị trí mới có sai số tối đa 20 m',
    };
    Widget arrow(double size) => ready
        ? Semantics(
            label:
                'Hướng điểm đến ${approach.angle!.round()} độ so với đầu điện thoại',
            child: AnimatedRotation(
              key: const ValueKey('target-direction-arrow'),
              turns: _turns,
              duration: MediaQuery.disableAnimationsOf(context)
                  ? Duration.zero
                  : const Duration(milliseconds: 160),
              child: Icon(
                Icons.navigation_rounded,
                size: size,
                color: colors.primary,
              ),
            ),
          )
        : Icon(
            approach.status == ApproachStatus.nearby
                ? Icons.location_on_outlined
                : Icons.explore_off_outlined,
            size: size * .6,
            color: colors.onSurfaceVariant,
          );
    if (widget.fullScreen) {
      return PopScope(
        canPop: false,
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) widget.onMap?.call();
        },
        child: Scaffold(
          key: const ValueKey('near-navigation-screen'),
          backgroundColor: colors.surface,
          appBar: AppBar(
            title: const Text('Điều hướng gần'),
            leading: IconButton(
              tooltip: 'Về bản đồ',
              onPressed: widget.onMap,
              icon: const Icon(Icons.arrow_back),
            ),
            actions: [
              IconButton(
                tooltip: 'Dừng chỉ đường',
                onPressed: widget.onClose,
                icon: const Icon(Icons.close),
              ),
            ],
          ),
          body: SafeArea(
            top: false,
            child: LayoutBuilder(
              builder: (context, constraints) => SingleChildScrollView(
                child: ConstrainedBox(
                  constraints: BoxConstraints(minHeight: constraints.maxHeight),
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(24, 16, 24, 24),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          widget.destinationTitle,
                          textAlign: TextAlign.center,
                          style: Theme.of(context).textTheme.titleLarge,
                        ),
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 24),
                          child: arrow(
                            math.min(240, constraints.maxWidth - 64),
                          ),
                        ),
                        Column(
                          children: [
                            Text(
                              '${approach.meters.round()} m',
                              style: Theme.of(context).textTheme.displayMedium
                                  ?.copyWith(fontWeight: FontWeight.w600),
                            ),
                            const SizedBox(height: 8),
                            const Text('Khoảng cách đường thẳng'),
                            const SizedBox(height: 20),
                            Text(
                              message,
                              textAlign: TextAlign.center,
                              style: Theme.of(context).textTheme.bodyLarge,
                            ),
                            if (ready)
                              const Padding(
                                padding: EdgeInsets.only(top: 8),
                                child: Text(
                                  'Giữ máy nằm ngang và đi theo lối đi thực tế.',
                                  textAlign: TextAlign.center,
                                ),
                              ),
                            const SizedBox(height: 24),
                            SizedBox(
                              width: double.infinity,
                              child: OutlinedButton.icon(
                                onPressed: widget.onMap,
                                icon: const Icon(Icons.map_outlined),
                                label: const Text('Xem bản đồ tuyến đường'),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      );
    }
    return Material(
      key: const ValueKey('near-approach-card'),
      color: colors.surface,
      borderRadius: BorderRadius.circular(16),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 8, 4, 12),
        child: Row(
          children: [
            if (ready)
              Semantics(
                label:
                    'Hướng điểm đến ${approach.angle!.round()} độ so với đầu điện thoại',
                child: AnimatedRotation(
                  key: const ValueKey('target-direction-arrow'),
                  turns: _turns,
                  duration: MediaQuery.disableAnimationsOf(context)
                      ? Duration.zero
                      : const Duration(milliseconds: 160),
                  child: Icon(
                    Icons.arrow_upward_rounded,
                    size: 52,
                    color: colors.primary,
                  ),
                ),
              )
            else
              Icon(
                approach.status == ApproachStatus.nearby
                    ? Icons.near_me_outlined
                    : Icons.explore_off_outlined,
                size: 32,
                color: colors.onSurfaceVariant,
              ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${math.max(1, approach.meters.round())} m · đường thẳng',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 4),
                  Text(message, style: Theme.of(context).textTheme.bodySmall),
                  if (ready)
                    Text(
                      'Theo lối đi thực tế',
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  if (widget.onOpen != null)
                    TextButton(
                      onPressed: widget.onOpen,
                      child: const Text('Mở màn la bàn'),
                    ),
                ],
              ),
            ),
            IconButton(
              tooltip: 'Đóng chỉ đường',
              onPressed: widget.onClose,
              icon: const Icon(Icons.close, size: 20),
            ),
          ],
        ),
      ),
    );
  }
}

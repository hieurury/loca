import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:maplibre_gl/maplibre_gl.dart';

import 'core/constants/app_env.dart';
import 'core/theme/app_theme.dart';
import 'core/theme/app_layout.dart';

// Isolated proof of concept; main.dart remains the Linux entry.
void main() => runApp(const GoongPreview());

class GoongPreview extends StatefulWidget {
  const GoongPreview({super.key});
  @override
  State<GoongPreview> createState() => _GoongPreviewState();
}

class _GoongPreviewState extends State<GoongPreview> {
  static const center = LatLng(10.030595, 105.768795);
  MapLibreMapController? _controller;
  String _style = 'goong_map_web';
  bool _loaded = false;
  String _status = 'Đang tải Goong vector…';
  int _taps = 0;
  @override
  void dispose() {
    _controller?.dispose();
    super.dispose();
  }

  void _changeStyle(String style) {
    if (_style == style) return;
    setState(() {
      _style = style;
      _loaded = false;
      _status = 'Đang đổi lớp bản đồ…';
    });
  }

  Future<void> _onStyleLoaded() async {
    try {
      await _controller?.addCircle(
        const CircleOptions(
          geometry: center,
          circleRadius: 8,
          circleColor: '#3B82F6',
          circleStrokeColor: '#FFFFFF',
          circleStrokeWidth: 3,
        ),
      );
      if (mounted) {
        setState(() {
          _loaded = true;
          _status = 'Goong vector · Đã tải style và marker';
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() => _status = 'Style đã tải; chưa thêm được marker');
      }
    }
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'LOCA · Goong Web Test',
    debugShowCheckedModeBanner: false,
    theme: _style == 'goong_map_dark'
        ? AppTheme.darkTheme
        : AppTheme.lightTheme,
    home: Scaffold(
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 400),
          child: Stack(
            children: [
              MapLibreMap(
                initialCameraPosition: const CameraPosition(
                  target: center,
                  zoom: 15.5,
                ),
                styleString:
                    'https://tiles.goong.io/assets/$_style.json?api_key=${AppEnv.goongMapTilesKey}',
                onMapCreated: (controller) => _controller = controller,
                onStyleLoadedCallback: _onStyleLoaded,
                onMapClick: (_, coordinate) => setState(() {
                  _taps++;
                  _status =
                      'Chạm $_taps · ${coordinate.latitude.toStringAsFixed(5)}, ${coordinate.longitude.toStringAsFixed(5)}';
                }),
              ),
              SafeArea(
                child: Padding(
                  padding: const EdgeInsets.all(AppLayout.lg),
                  child: Column(
                    children: [
                      Card(
                        child: Padding(
                          padding: const EdgeInsets.all(AppLayout.md),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'Thử Goong trên Flutter Web',
                                style: TextStyle(fontWeight: FontWeight.w700),
                              ),
                              const SizedBox(height: AppLayout.sm),
                              Text(_status),
                              const SizedBox(height: AppLayout.md),
                              Wrap(
                                spacing: AppLayout.sm,
                                runSpacing: AppLayout.sm,
                                children: [
                                  ChoiceChip(
                                    label: const Text('Sáng'),
                                    selected: _style == 'goong_map_web',
                                    onSelected: (_) =>
                                        _changeStyle('goong_map_web'),
                                  ),
                                  ChoiceChip(
                                    label: const Text('Tối'),
                                    selected: _style == 'goong_map_dark',
                                    onSelected: (_) =>
                                        _changeStyle('goong_map_dark'),
                                  ),
                                  ChoiceChip(
                                    label: const Text('Vệ tinh'),
                                    selected: _style == 'goong_satellite',
                                    onSelected: (_) =>
                                        _changeStyle('goong_satellite'),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ),
                      const Spacer(),
                      Align(
                        alignment: Alignment.centerRight,
                        child: Card(
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              IconButton(
                                tooltip: 'Phóng to',
                                onPressed: !_loaded
                                    ? null
                                    : () => _controller?.animateCamera(
                                        CameraUpdate.zoomIn(),
                                      ),
                                icon: const Icon(LucideIcons.plus),
                              ),
                              IconButton(
                                tooltip: 'Thu nhỏ',
                                onPressed: !_loaded
                                    ? null
                                    : () => _controller?.animateCamera(
                                        CameraUpdate.zoomOut(),
                                      ),
                                icon: const Icon(LucideIcons.minus),
                              ),
                              IconButton(
                                tooltip: 'Về Cần Thơ',
                                onPressed: !_loaded
                                    ? null
                                    : () => _controller?.animateCamera(
                                        CameraUpdate.newLatLngZoom(
                                          center,
                                          15.5,
                                        ),
                                      ),
                                icon: const Icon(LucideIcons.crosshair),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: AppLayout.xxl),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

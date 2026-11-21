import 'package:flutter/material.dart';

import 'workspace_api.dart';
import 'service_movement_fields.dart';

import 'package:latlong2/latlong.dart';

/// Reviewed transport data only; route and tariff data stay in the parent draft.
class TransportProfileFields extends StatefulWidget {
  final Json initial;
  final bool enabled;
  final WorkspaceApi? api;
  final String locationType;
  final LatLng? initialPoint;
  const TransportProfileFields({
    super.key,
    required this.initial,
    this.enabled = true,
    this.api,
    this.locationType = 'mobile',
    this.initialPoint,
  });

  @override
  State<TransportProfileFields> createState() => TransportProfileFieldsState();
}

class TransportProfileFieldsState extends State<TransportProfileFields>
    with AutomaticKeepAliveClientMixin<TransportProfileFields> {
  @override
  bool get wantKeepAlive => true;
  final _movement = GlobalKey<ServiceMovementFieldsState>();
  bool get movementBusy => _movement.currentState?.busy ?? false;
  bool get hasMovement =>
      _movement.currentState?.hasMovement ??
      widget.initial['movementPattern'] != null;
  String? validateMovement() => _movement.currentState?.validate();
  final _controllers = <String, TextEditingController>{};
  static const _labels = {
    'vehicle': 'Mô tả phương tiện',
    'seats': 'Số chỗ ngồi',
    'serviceArea': 'Khu vực / hành trình phục vụ',
    'priceFrom': 'Giá tham khảo từ',
    'priceTo': 'Giá tham khảo đến',
    'priceUnit': 'Đơn vị giá',
  };
  bool get _hasRoute =>
      _movement.currentState?.hasRoute ??
      widget.initial['serviceAreaMode'] == 'route';

  @override
  void initState() {
    super.initState();
    for (final key in _labels.keys) {
      _controllers[key] = TextEditingController(
        text: '${widget.initial[key] ?? ''}',
      );
    }
  }

  @override
  void dispose() {
    for (final c in _controllers.values) {
      c.dispose();
    }
    super.dispose();
  }

  Json details() => {
    ...?_movement.currentState?.details(),
    for (final key in _labels.keys)
      if (!(key == 'serviceArea' && _hasRoute))
        key: ['seats', 'priceFrom', 'priceTo'].contains(key)
            ? num.tryParse(_controllers[key]!.text.trim().replaceAll(',', '.'))
            : _controllers[key]!.text.trim(),
  }..removeWhere((key, value) => value == null || value == '');

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (widget.api != null && widget.locationType == 'mobile')
          ServiceMovementFields(
            key: _movement,
            api: widget.api!,
            initial: widget.initial,
            initialPoint: widget.initialPoint ?? const LatLng(10.03, 105.77),
            enabled: widget.enabled,
            onChanged: () => setState(() {}),
          ),
        Text(
          'Thông tin phương tiện',
          style: Theme.of(context).textTheme.titleMedium,
        ),
        const SizedBox(height: 16),
        if (_hasRoute)
          const Padding(
            padding: EdgeInsets.only(bottom: 16),
            child: Text(
              'Tuyến phục vụ đã khai báo được giữ nguyên khi chỉnh sửa hồ sơ.',
            ),
          ),
        for (final entry in _labels.entries)
          if (!(entry.key == 'serviceArea' && _hasRoute))
            Padding(
              padding: const EdgeInsets.only(bottom: 16),
              child: TextFormField(
                key: ValueKey(entry.key),
                controller: _controllers[entry.key],
                enabled: widget.enabled,
                maxLength:
                    ['vehicle', 'serviceArea', 'priceUnit'].contains(entry.key)
                    ? 200
                    : 12,
                keyboardType:
                    ['seats', 'priceFrom', 'priceTo'].contains(entry.key)
                    ? const TextInputType.numberWithOptions(decimal: true)
                    : TextInputType.text,
                decoration: InputDecoration(
                  labelText: entry.value,
                  counterText: '',
                  suffixText: ['priceFrom', 'priceTo'].contains(entry.key)
                      ? 'đ'
                      : null,
                ),
                validator: (value) {
                  final raw = (value ?? '').trim();
                  if (entry.key == 'priceUnit' &&
                      raw.isEmpty &&
                      (_controllers['priceFrom']!.text.trim().isNotEmpty ||
                          _controllers['priceTo']!.text.trim().isNotEmpty)) {
                    return 'Nhập đơn vị cho giá tham khảo.';
                  }
                  if (raw.isEmpty ||
                      !['seats', 'priceFrom', 'priceTo'].contains(entry.key)) {
                    return null;
                  }
                  final number = num.tryParse(raw.replaceAll(',', '.'));
                  if (number == null ||
                      !number.isFinite ||
                      number < 0 ||
                      number > 1000000000) {
                    return 'Nhập số không âm, tối đa 1 tỷ.';
                  }
                  if (entry.key == 'seats' &&
                      (number < 1 || number > 60 || number != number.round())) {
                    return 'Nhập số chỗ nguyên từ 1 đến 60.';
                  }
                  final from = num.tryParse(
                    _controllers['priceFrom']!.text.trim().replaceAll(',', '.'),
                  );
                  if (entry.key == 'priceTo' && from != null && number < from) {
                    return 'Giá đến phải lớn hơn hoặc bằng giá từ.';
                  }
                  return null;
                },
              ),
            ),
      ],
    );
  }
}

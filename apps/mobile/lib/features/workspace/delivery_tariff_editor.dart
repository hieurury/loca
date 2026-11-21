import 'package:flutter/material.dart';

import '../../core/services/mobile_error.dart';
import 'workspace_api.dart';

num? deliveryTariffNumber(String value, {bool distance = false}) {
  final raw = value.trim();
  if (distance) return num.tryParse(raw.replaceAll(',', '.'));
  if (!RegExp(r'^\d+$|^\d{1,3}([., ]\d{3})+$').hasMatch(raw)) return null;
  return num.tryParse(raw.replaceAll(RegExp(r'[., ]'), ''));
}

class DeliveryTariffEditor extends StatefulWidget {
  final WorkspaceApi api;
  final String serviceId;
  const DeliveryTariffEditor({
    super.key,
    required this.api,
    required this.serviceId,
  });
  @override
  State<DeliveryTariffEditor> createState() => _DeliveryTariffEditorState();
}

class _DeliveryTariffEditorState extends State<DeliveryTariffEditor> {
  final _form = GlobalKey<FormState>();
  final _base = TextEditingController(),
      _km = TextEditingController(),
      _extra = TextEditingController();
  Json _details = {};
  bool _loading = true, _busy = false;
  String? _error;
  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final s = await widget.api.call('/services/${widget.serviceId}');
      final d =
          s['pendingProfile']?['connectionDetails'] ?? s['connectionDetails'];
      _details = Map<String, dynamic>.from(d ?? {});
      _base.text = '${_details['deliveryBasePrice'] ?? ''}';
      _km.text = '${_details['deliveryBaseDistanceKm'] ?? ''}';
      _extra.text = '${_details['deliveryExtraPricePerKm'] ?? ''}';
    } catch (_) {
      _error = 'Chưa tải được biểu phí. Vui lòng thử lại.';
    }
    if (mounted) setState(() => _loading = false);
  }

  @override
  void dispose() {
    _base.dispose();
    _km.dispose();
    _extra.dispose();
    super.dispose();
  }

  Widget _field(
    String label,
    String help,
    TextEditingController c, {
    bool distance = false,
  }) => Padding(
    padding: const EdgeInsets.only(top: 14),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(child: Text(label)),
            IconButton(
              tooltip: 'Hướng dẫn: $label',
              onPressed: () => showDialog<void>(
                context: context,
                builder: (context) => AlertDialog(
                  title: Text(label),
                  content: Text(help),
                  actions: [
                    TextButton(
                      onPressed: () => Navigator.pop(context),
                      child: const Text('Đã hiểu'),
                    ),
                  ],
                ),
              ),
              icon: const Icon(Icons.help_outline, size: 20),
            ),
          ],
        ),
        TextFormField(
          controller: c,
          keyboardType: TextInputType.numberWithOptions(decimal: distance),
          decoration: InputDecoration(
            labelText: label,
            suffixText: distance
                ? 'km'
                : label == 'Giá cơ bản'
                ? 'đ'
                : 'đ/km',
          ),
          validator: (v) {
            final n = deliveryTariffNumber(v ?? '', distance: distance);
            if (n == null ||
                !n.isFinite ||
                n < (distance ? 0.000001 : 0) ||
                n > 1000000000) {
              return distance
                  ? 'Nhập số km lớn hơn 0.'
                  : 'Nhập giá không âm, tối đa 1 tỷ đồng.';
            }
            return null;
          },
        ),
      ],
    ),
  );
  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.api.call(
        '/services/${widget.serviceId}',
        method: 'PATCH',
        body: {
          'connectionDetails': {
            ..._details,
            'deliveryBasePrice': deliveryTariffNumber(_base.text)!,
            'deliveryBaseDistanceKm': deliveryTariffNumber(
              _km.text,
              distance: true,
            )!,
            'deliveryExtraPricePerKm': deliveryTariffNumber(_extra.text)!,
          },
        },
      );
      if (mounted) {
        Navigator.pop(context);
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Đã gửi biểu phí. Hồ sơ đã công khai cần quản trị duyệt bản sửa.',
            ),
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        setState(
          () => _error = mobileErrorMessage(
            e,
            fallback: 'Chưa lưu được biểu phí. Vui lòng thử lại.',
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.fromLTRB(
      20,
      4,
      20,
      MediaQuery.viewInsetsOf(context).bottom + 24,
    ),
    child: SingleChildScrollView(
      child: Form(
        key: _form,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Giá giao hàng',
              style: Theme.of(context).textTheme.titleLarge,
            ),
            if (_loading)
              const LinearProgressIndicator()
            else ...[
              _field(
                'Giá cơ bản',
                'Phí lấy–giao trong số km tương ứng.',
                _base,
              ),
              _field(
                'Số km tương ứng',
                'Quãng đường đã bao gồm trong giá cơ bản. Chỉ phần vượt ngưỡng được tính thêm.',
                _km,
                distance: true,
              ),
              _field(
                'Giá vượt số km tương ứng',
                'Đơn giá mỗi km vượt ngưỡng. Tổng phí bằng giá cơ bản cộng số km vượt nhân đơn giá này.',
                _extra,
              ),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _busy || _details.isEmpty ? null : _save,
                child: Text(_busy ? 'Đang gửi…' : 'Gửi cập nhật biểu phí'),
              ),
            ],
            if (_error != null) ...[
              Text(
                _error!,
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
              TextButton(onPressed: _load, child: const Text('Thử lại')),
            ],
          ],
        ),
      ),
    ),
  );
}

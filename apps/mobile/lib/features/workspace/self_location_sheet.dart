import 'package:flutter/material.dart';
import 'package:latlong2/latlong.dart';

import '../../core/services/mobile_error.dart';
import 'workspace_api.dart';

/// Quick owner controls for the position currently represented by the self marker.
class SelfLocationSheet extends StatefulWidget {
  final WorkspaceApi api;
  final LatLng position;
  final VoidCallback onAccount;
  const SelfLocationSheet({
    super.key,
    required this.api,
    required this.position,
    required this.onAccount,
  });
  @override
  State<SelfLocationSheet> createState() => _SelfLocationSheetState();
}

class _SelfLocationSheetState extends State<SelfLocationSheet> {
  String? _address, _addressError, _servicesError, _actionError;
  List<Json> _services = [];
  final Set<String> _saving = {};
  bool _addressLoading = true, _servicesLoading = true;
  int _total = 0;
  @override
  void initState() {
    super.initState();
    _loadAddress();
    _loadServices();
  }

  Future<void> _loadAddress() async {
    setState(() {
      _addressLoading = true;
      _addressError = null;
    });
    try {
      final point = widget.position;
      final result = await widget.api.call(
        '/geocode/reverse?lat=${point.latitude}&lng=${point.longitude}',
      );
      final address = result['address']?.toString().trim();
      if (address == null || address.isEmpty) {
        throw Exception('Chưa xác định được địa chỉ hiện tại.');
      }
      if (mounted) setState(() => _address = address);
    } catch (_) {
      if (mounted) {
        setState(() => _addressError = 'Chưa xác định được địa chỉ hiện tại.');
      }
    } finally {
      if (mounted) setState(() => _addressLoading = false);
    }
  }

  Future<void> _loadServices() async {
    if (widget.api.user == null) {
      setState(() => _servicesLoading = false);
      return;
    }
    setState(() {
      _servicesLoading = true;
      _servicesError = null;
    });
    try {
      final result = await widget.api.call('/services/my?limit=2&page=1');
      final services = (result['data'] as List)
          .take(2)
          .map((s) => Map<String, dynamic>.from(s as Map))
          .toList();
      if (mounted) {
        setState(() {
          _services = services;
          _total = (result['total'] as num?)?.toInt() ?? services.length;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() => _servicesError = 'Chưa tải được dịch vụ của bạn.');
      }
    } finally {
      if (mounted) setState(() => _servicesLoading = false);
    }
  }

  Future<void> _toggle(Json service, bool active) async {
    final id = service['id'].toString();
    if (_saving.contains(id)) return;
    setState(() {
      _saving.add(id);
      _actionError = null;
    });
    try {
      final result = await widget.api.call(
        '/services/$id/status',
        method: 'PATCH',
        body: {'isActive': active},
      );
      if (mounted) {
        setState(() {
          service['isActive'] = result['isActive'];
          service['operatingStatus'] = result['status'];
        });
      }
    } catch (e) {
      if (mounted) {
        setState(
          () => _actionError = mobileErrorMessage(
            e,
            fallback:
                'Chưa cập nhật được trạng thái dịch vụ. Vui lòng thử lại.',
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _saving.remove(id));
    }
  }

  Widget _retry(String message, VoidCallback retry) => Row(
    children: [
      Expanded(child: Text(message)),
      TextButton(onPressed: retry, child: const Text('Thử lại')),
    ],
  );

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Row(
              children: [
                const Icon(Icons.my_location, size: 22),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'Vị trí của bạn',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                ),
                IconButton(
                  tooltip: 'Đóng thông tin vị trí',
                  onPressed: () => Navigator.pop(context),
                  icon: const Icon(Icons.close),
                ),
              ],
            ),
            const SizedBox(height: 8),
            if (_addressLoading)
              const Text('Đang tìm địa chỉ…')
            else if (_addressError != null)
              _retry(_addressError!, _loadAddress)
            else
              Text(_address!, style: Theme.of(context).textTheme.bodyLarge),
            if (widget.api.user != null) ...[
              const SizedBox(height: 24),
              Text(
                'Dịch vụ của tôi',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 12),
              if (_servicesLoading)
                const Padding(
                  padding: EdgeInsets.all(12),
                  child: Center(child: CircularProgressIndicator()),
                )
              else if (_servicesError != null)
                _retry(_servicesError!, _loadServices)
              else if (_services.isEmpty)
                const Text('Bạn chưa có dịch vụ nào.')
              else
                for (final service in _services)
                  Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
                    decoration: BoxDecoration(
                      color: colors.surfaceContainerLow,
                      border: Border.all(color: colors.outline),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                service['name']?.toString() ?? 'Dịch vụ',
                                style: Theme.of(context).textTheme.titleMedium,
                              ),
                              const SizedBox(height: 4),
                              Text(
                                service['approvalStatus'] != 'APPROVED'
                                    ? (service['approvalStatus'] == 'SUSPENDED'
                                          ? 'Đang đình chỉ'
                                          : 'Chưa được duyệt')
                                    : service['isActive'] != true
                                    ? 'Ngoại tuyến'
                                    : switch (service['operatingStatus']) {
                                        'BUSY' => 'Đang bận',
                                        'PAUSED' => 'Tạm dừng',
                                        _ => 'Sẵn sàng',
                                      },
                                style: Theme.of(context).textTheme.bodySmall,
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 8),
                        if (_saving.contains(service['id'].toString()))
                          const Padding(
                            padding: EdgeInsets.all(8),
                            child: SizedBox(
                              width: 16,
                              height: 16,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            ),
                          ),
                        Semantics(
                          label: 'Trực tuyến ${service['name']}',
                          child: Switch.adaptive(
                            value: service['isActive'] == true,
                            onChanged:
                                service['approvalStatus'] == 'APPROVED' &&
                                    !_saving.contains(service['id'].toString())
                                ? (value) => _toggle(service, value)
                                : null,
                          ),
                        ),
                      ],
                    ),
                  ),
              if (_actionError != null)
                Semantics(
                  liveRegion: true,
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    child: Text(
                      _actionError!,
                      style: TextStyle(color: colors.error),
                    ),
                  ),
                ),
            ],
            const SizedBox(height: 12),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton(
                onPressed: _saving.isEmpty ? widget.onAccount : null,
                child: Text(
                  widget.api.user == null
                      ? 'Đăng nhập'
                      : _total > 2
                      ? 'Xem tất cả $_total dịch vụ'
                      : 'Quản lý tài khoản & dịch vụ',
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

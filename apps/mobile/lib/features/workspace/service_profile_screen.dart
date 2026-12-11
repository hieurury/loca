import 'package:flutter/material.dart';
import 'package:latlong2/latlong.dart';

import 'feedback_file_picker.dart';
import 'location_picker.dart';
import 'transport_profile_fields.dart';
import '../../core/services/mobile_error.dart';
import 'workspace_api.dart';

/// Common reviewed profile fields. Existing category-specific details are preserved.
class ServiceProfileScreen extends StatefulWidget {
  final WorkspaceApi api;
  final LatLng initial;
  final String? serviceId;
  final Future<LatLng?> Function(BuildContext, LatLng)? pickLocation;
  const ServiceProfileScreen({
    super.key,
    required this.api,
    required this.initial,
    this.serviceId,
    this.pickLocation,
  });
  @override
  State<ServiceProfileScreen> createState() => _ServiceProfileScreenState();
}

class _ServiceProfileScreenState extends State<ServiceProfileScreen> {
  final _form = GlobalKey<FormState>();
  final _transport = GlobalKey<TransportProfileFieldsState>();
  final _name = TextEditingController(),
      _description = TextEditingController(),
      _phone = TextEditingController(),
      _website = TextEditingController(),
      _address = TextEditingController(),
      _business = TextEditingController(),
      _notes = TextEditingController(),
      _rideCapacity = TextEditingController();
  List<Json> _types = [];
  String? _categoryKey;
  Json? _type;
  String categoryKey(Json type) =>
      '${type['categoryId'] ?? type['categorySlug'] ?? type['categoryName'] ?? ''}';
  List<Json> get visibleTypes => _categoryKey == null
      ? _types
      : _types.where((t) => categoryKey(t) == _categoryKey).toList();
  Json _details = {};
  String _locationType = 'fixed';
  String? _avatarUrl, _backgroundUrl;
  LatLng? _point;
  bool _loading = true, _busy = false, _loaded = false;
  String? _error;
  bool get _hasRide => (_type?['modules'] as List? ?? []).any(
    (module) =>
        ['ride_hailing', 'technical_assistance'].contains(module['code']) &&
        module['isEnabled'] != false &&
        module['isActive'] != false,
  );
  bool get _assistance => _type?['categorySlug'] == 'sua-chua-cuu-ho';
  List<String> get _allowedLocations =>
      (_type?['allowedLocationTypes'] as List? ?? ['fixed', 'mobile'])
          .cast<String>();
  bool get _editing => widget.serviceId != null;
  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    for (final c in [
      _name,
      _description,
      _phone,
      _website,
      _address,
      _business,
      _notes,
      _rideCapacity,
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _loaded = false;
      _error = null;
    });
    try {
      final types = await widget.api.call('/services/types');
      _types = (types as List)
          .map((x) => Map<String, dynamic>.from(x))
          .toList();
      if (!_editing) {
        const foodNames = {
          'quan-com': 'Quán ăn',
          'quan-nhau-bbq': 'Quán nhậu',
          'quan-cafe-tra-sua': 'Quán nước',
          'tiem-banh-an-vat': 'Tiệm bánh & đồ ăn vặt',
        };
        final hasFoodGroup = _types.any((t) => t['slug'] == 'quan-com');
        _types = [
          for (final t in _types)
            if (!(hasFoodGroup && t['slug'] == 'tiem-bun-pho'))
              {
                ...t,
                if (foodNames.containsKey(t['slug']))
                  'name': foodNames[t['slug']],
              },
        ];
      }
      if (!_editing && _types.isNotEmpty) {
        _categoryKey = categoryKey(_types.first);
      }
      if (_editing) {
        final service = await widget.api.call('/services/${widget.serviceId}');
        final draft = Map<String, dynamic>.from(
          service['pendingProfile'] ?? service,
        );
        _name.text = draft['name'] ?? service['name'] ?? '';
        _description.text = draft['description'] ?? '';
        _phone.text = draft['phone'] ?? '';
        _website.text = draft['website'] ?? '';
        _address.text = draft['address'] ?? '';
        _locationType = draft.containsKey('baseLocation')
            ? (draft['baseLocation'] == null ? 'mobile' : 'fixed')
            : '${service['locationType'] ?? 'fixed'}'.toLowerCase();
        _details = Map<String, dynamic>.from(draft['connectionDetails'] ?? {});
        _avatarUrl = draft['avatarUrl']?.toString() ?? service['avatarUrl']?.toString();
        _backgroundUrl = draft['backgroundUrl']?.toString() ??
            service['backgroundUrl']?.toString() ??
            service['coverImageUrl']?.toString();
        _business.text = _details['businessType'] ?? '';
        _notes.text = _details['notes'] ?? '';
        _rideCapacity.text = _details['rideCapacity']?.toString() ?? '';
        final id = service['serviceTypeId'];
        _type = _types
            .where(
              (t) => t['id'] == id || t['slug'] == service['serviceTypeSlug'],
            )
            .firstOrNull;
        // Retired types remain editable without silently reclassifying the service.
        _type ??= {
          'id': id,
          'name': service['serviceTypeName'] ?? 'Loại hình hiện tại',
          'profileKind': _details['profileKind'] ?? _details['group'],
        };
      }
      _loaded = _editing || _types.isNotEmpty;
      if (!_loaded) _error = 'Chưa có loại hình đang hoạt động để đăng ký.';
    } catch (_) {
      _error = 'Chưa tải được hồ sơ hoặc danh mục. Vui lòng thử lại.';
    }
    if (mounted) setState(() => _loading = false);
  }

  Future<void> _pick() async {
    final initial = _point ?? widget.initial;
    final result = widget.pickLocation != null
        ? await widget.pickLocation!(context, initial)
        : await Navigator.of(context).push<LatLng>(
            MaterialPageRoute(
              builder: (_) => LocationPicker(
                api: widget.api,
                initial: initial,
                title: 'Vị trí dịch vụ',
              ),
            ),
          );
    if (result != null && mounted) setState(() => _point = result);
  }

  Future<void> _save() async {
    if (_busy) return;
    if (!_form.currentState!.validate()) return;
    if (_type == null || (!_editing && _point == null)) {
      setState(
        () => _error = _type == null
            ? 'Chọn loại hình dịch vụ.'
            : 'Chọn vị trí dịch vụ trên bản đồ.',
      );
      return;
    }
    final movementError = _locationType == 'mobile'
        ? _transport.currentState?.validateMovement()
        : null;
    if (_transport.currentState?.movementBusy == true ||
        movementError != null) {
      setState(
        () => _error = movementError ?? 'Chờ dựng đường hoặc tải ảnh hoàn tất.',
      );
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final group = _type!['profileKind'];
    final payload = <String, dynamic>{
      'name': _name.text.trim(),
      'description': _description.text.trim(),
      'phone': _phone.text.trim(),
      'website': _website.text.trim(),
      'address': _address.text.trim(),
      'locationType': _locationType,
      if (!_editing) ...{'serviceTypeId': _type!['id']},
      if (_point != null) ...{
        'latitude': _point!.latitude,
        'longitude': _point!.longitude,
      },
      if (group != null || _hasRide)
        'connectionDetails': {
          ...Map<String, dynamic>.from(_details)..removeWhere(
            (key, value) =>
                key == 'rideCapacity' ||
                group == 'transport' &&
                    [
                      'vehicle',
                      'seats',
                      'priceFrom',
                      'priceTo',
                      'priceUnit',
                      if (_details['serviceAreaMode'] != 'route') 'serviceArea',
                    ].contains(key),
          ),
          'schemaVersion': 2,
          'profileKind': group ?? 'generic',
          'group': group ?? 'generic',
          if (_hasRide) 'rideCapacity': 1,
          'businessType': _business.text.trim(),
          'notes': _notes.text.trim(),
          if (group == 'transport') ...?_transport.currentState?.details(),
        },
      if (_avatarUrl != null) 'avatarUrl': _avatarUrl,
      if (_backgroundUrl != null) 'coverImageUrl': _backgroundUrl,
    };
    if (payload['connectionDetails'] case final Map details) {
      if (_locationType == 'fixed' || details['movementPattern'] == null) {
        details.remove('movementPattern');
        details.remove('movementSchemaVersion');
      }
      if (_locationType == 'fixed' || details['serviceAreaMode'] != 'route') {
        details.remove('serviceRoute');
      }
    }
    try {
      await widget.api.call(
        _editing ? '/services/${widget.serviceId}' : '/services',
        method: _editing ? 'PATCH' : 'POST',
        body: payload,
      );
      if (mounted) Navigator.pop(context, true);
    } catch (error) {
      if (mounted) {
        setState(
          () => _error = mobileErrorMessage(
            error,
            fallback: 'Chưa lưu được hồ sơ dịch vụ. Vui lòng thử lại.',
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pickImage({required bool isCover}) async {
    setState(() => _busy = true);
    try {
      final file = await pickFeedbackFile();
      if (file == null) return;
      if (!RegExp(r'\.(jpe?g|png|webp)$', caseSensitive: false)
          .hasMatch(file.$1)) {
        throw const FormatException('Chọn ảnh JPG, PNG hoặc WebP.');
      }
      final url = await widget.api.uploadServiceImage(file.$1, file.$2);
      if (mounted) {
        setState(() {
          if (isCover) {
            _backgroundUrl = url;
          } else {
            _avatarUrl = url;
          }
          _error = null;
        });
      }
    } catch (error) {
      if (mounted) {
        setState(
          () => _error = mobileErrorMessage(
            error,
            fallback: 'Chưa tải được ảnh dịch vụ.',
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Widget _field(
    TextEditingController controller,
    String label, {
    int max = 255,
    int lines = 1,
    TextInputType? keyboard,
    bool required = false,
  }) => Padding(
    padding: const EdgeInsets.only(bottom: 16),
    child: TextFormField(
      key: ValueKey(label),
      controller: controller,
      enabled: !_busy,
      maxLength: max,
      maxLines: lines,
      keyboardType: keyboard,
      decoration: InputDecoration(labelText: label, counterText: ''),
      validator: (value) => required && (value ?? '').trim().isEmpty
          ? 'Vui lòng nhập ${label.toLowerCase()}'
          : null,
    ),
  );
  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !_busy,
    child: Scaffold(
      appBar: AppBar(
        title: Text(_editing ? 'Chỉnh sửa hồ sơ' : 'Đăng ký dịch vụ'),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : !_loaded
          ? Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(_error ?? 'Chưa tải được hồ sơ'),
                  TextButton(onPressed: _load, child: const Text('Thử lại')),
                ],
              ),
            )
          : SafeArea(
              child: Form(
                key: _form,
                child: ListView(
                  padding: const EdgeInsets.all(20),
                  children: [
                    Text(
                      'Hồ sơ sẽ được quản trị xét duyệt trước khi công khai. Chỉnh sửa không thay thế bản đã duyệt.',
                      style: Theme.of(context).textTheme.bodyMedium,
                    ),
                    const SizedBox(height: 24),
                    if ({
                          for (final t in _types)
                            categoryKey(t): t['categoryName'],
                        }.length >
                        1) ...[
                      DropdownButtonFormField<String>(
                        initialValue: _editing
                            ? categoryKey(_type ?? {})
                            : _categoryKey,
                        isExpanded: true,
                        decoration: const InputDecoration(
                          labelText: 'Danh mục dịch vụ',
                        ),
                        items: [
                          for (final entry in {
                            for (final t in _types)
                              categoryKey(t): t['categoryName'],
                          }.entries)
                            DropdownMenuItem(
                              value: entry.key,
                              child: Text('${entry.value}'),
                            ),
                        ],
                        onChanged: _editing || _busy
                            ? null
                            : (value) => setState(() {
                                _categoryKey = value;
                                _type = null;
                                _details = {};
                                _business.clear();
                                _notes.clear();
                                _rideCapacity.clear();
                              }),
                      ),
                      const SizedBox(height: 16),
                    ],
                    DropdownButtonFormField<String>(
                      key: ValueKey(_categoryKey),
                      initialValue: _type?['id'] as String?,
                      isExpanded: true,
                      decoration: const InputDecoration(
                        labelText: 'Loại hình dịch vụ',
                      ),
                      items: [
                        for (final t in visibleTypes)
                          DropdownMenuItem(
                            value: t['id'] as String,
                            child: Text(
                              '${t['categoryName']} · ${t['name']}',
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        if (_editing &&
                            !_types.any((t) => t['id'] == _type?['id']))
                          DropdownMenuItem(
                            value: _type?['id'] as String?,
                            child: Text('${_type?['name']}'),
                          ),
                      ],
                      onChanged: _editing || _busy
                          ? null
                          : (id) => setState(() {
                              _type = _types.firstWhere((t) => t['id'] == id);
                              if (_allowedLocations.length == 1) {
                                _locationType = _allowedLocations.first;
                              }
                            }),
                      validator: (v) =>
                          v == null ? 'Chọn loại hình dịch vụ' : null,
                    ),
                    const SizedBox(height: 16),
                    if (_hasRide)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 16),
                        child: Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: Theme.of(context)
                                .colorScheme
                                .surfaceContainerLow,
                            border: Border.all(
                              color: Theme.of(context).colorScheme.outline,
                            ),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Text(
                            _assistance
                                ? 'Mức tiếp nhận hỗ trợ đồng thời mặc định là 1 yêu cầu và do Quản trị viên điều chỉnh sau khi duyệt.'
                                : 'Sức chứa đặt xe đồng thời mặc định là 1 chuyến và do Quản trị viên điều chỉnh sau khi duyệt.',
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                        ),
                      ),
                    _field(_name, 'Tên dịch vụ', required: true),
                    _field(_description, 'Giới thiệu', max: 5000, lines: 3),
                    if (_type?['profileKind'] != null)
                      _field(_business, 'Loại hình cụ thể', max: 200),
                    _field(
                      _phone,
                      'Số điện thoại',
                      max: 20,
                      keyboard: TextInputType.phone,
                    ),
                    _field(_website, 'Website', keyboard: TextInputType.url),
                    FormField<bool>(
                      validator: (_) =>
                          _phone.text.trim().isEmpty &&
                              _website.text.trim().isEmpty
                          ? 'Cần số điện thoại hoặc website để khách liên hệ.'
                          : null,
                      builder: (state) => state.hasError
                          ? Padding(
                              padding: const EdgeInsets.only(bottom: 16),
                              child: Text(
                                state.errorText!,
                                style: TextStyle(
                                  color: Theme.of(context).colorScheme.error,
                                ),
                              ),
                            )
                          : const SizedBox(),
                    ),
                    Padding(
                      padding: const EdgeInsets.only(bottom: 16),
                      child: Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          OutlinedButton.icon(
                            onPressed: _busy
                                ? null
                                : () => _pickImage(isCover: false),
                            icon: const Icon(Icons.account_circle_outlined),
                            label: Text(
                              (_avatarUrl ?? '').isNotEmpty
                                  ? 'Đổi ảnh đại diện'
                                  : 'Tải ảnh đại diện',
                            ),
                          ),
                          OutlinedButton.icon(
                            onPressed: _busy
                                ? null
                                : () => _pickImage(isCover: true),
                            icon: const Icon(Icons.image_outlined),
                            label: Text(
                              (_backgroundUrl ?? '').isNotEmpty
                                  ? 'Đổi ảnh bìa'
                                  : 'Tải ảnh bìa',
                            ),
                          ),
                        ],
                      ),
                    ),
                    DropdownButtonFormField<String>(
                      key: ValueKey('location-$_locationType'),
                      initialValue: _locationType,
                      decoration: const InputDecoration(
                        labelText: 'Hình thức hoạt động',
                      ),
                      items: [
                        if (_allowedLocations.contains('fixed') ||
                            _locationType == 'fixed')
                          const DropdownMenuItem(
                            value: 'fixed',
                            child: Text('Cố định'),
                          ),
                        if (_allowedLocations.contains('mobile'))
                          const DropdownMenuItem(
                            value: 'mobile',
                            child: Text('Lưu động'),
                          ),
                      ],
                      onChanged: _busy
                          ? null
                          : (v) {
                              if (v == 'fixed' &&
                                  (_transport.currentState?.hasMovement ??
                                      false)) {
                                setState(
                                  () => _error = 'Bỏ cấu hình di chuyển trước khi chọn Cố định.',
                                );
                                return;
                              }
                              setState(() => _locationType = v!);
                            },
                    ),
                    const SizedBox(height: 16),
                    _field(
                      _address,
                      'Địa chỉ / khu vực hoạt động',
                      required: true,
                    ),
                    OutlinedButton.icon(
                      onPressed: _busy ? null : _pick,
                      icon: const Icon(Icons.place_outlined),
                      label: Text(
                        _point == null
                            ? (_editing
                                  ? 'Đổi vị trí (tùy chọn)'
                                  : 'Chọn vị trí trên bản đồ')
                            : '${_point!.latitude.toStringAsFixed(5)}, ${_point!.longitude.toStringAsFixed(5)}',
                      ),
                    ),
                    const SizedBox(height: 16),
                    if (_type?['profileKind'] == 'transport')
                      TransportProfileFields(
                        key: _transport,
                        initial: _details,
                        api: widget.api,
                        locationType: _locationType,
                        initialPoint: _point ?? widget.initial,
                        enabled: !_busy,
                      ),
                    if (_type?['profileKind'] != null)
                      _field(_notes, 'Lưu ý phục vụ', max: 1000, lines: 3),
                    if (_error != null)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 16),
                        child: Text(
                          _error!,
                          style: TextStyle(
                            color: Theme.of(context).colorScheme.error,
                          ),
                        ),
                      ),
                    FilledButton(
                      onPressed: _busy ? null : _save,
                      child: Text(_busy ? 'Đang gửi…' : 'Gửi hồ sơ xét duyệt'),
                    ),
                    const SizedBox(height: 20),
                  ],
                ),
              ),
            ),
    ),
  );
}

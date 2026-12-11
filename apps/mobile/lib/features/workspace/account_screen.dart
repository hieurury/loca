import 'package:flutter/material.dart';

import '../../core/services/mobile_error.dart';
import 'workspace_api.dart';

const _states = {
  'AVAILABLE': 'Sẵn sàng',
  'BUSY': 'Đang bận',
  'PAUSED': 'Tạm dừng',
  'OFFLINE': 'Ngoại tuyến',
};

/// Owner workspace. All mutations use the existing API ownership/approval rules.
class AccountScreen extends StatefulWidget {
  final WorkspaceApi api;
  final Future<void> Function(String? id) onEditService;
  final Future<void> Function(Json service) onConfigureService;
  final VoidCallback? onFeedback;
  final Future<void> Function() onLogout;
  const AccountScreen({
    super.key,
    required this.api,
    required this.onEditService,
    required this.onConfigureService,
    this.onFeedback,
    required this.onLogout,
  });
  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends State<AccountScreen> {
  List<Json> _services = [];
  final Set<String> _busy = {};
  bool _loading = true, _leaving = false, _refreshing = false;
  String? _error;
  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    if (_refreshing || _busy.isNotEmpty) return;
    _refreshing = true;
    try {
      final user = Map<String, dynamic>.from(await widget.api.call('/auth/me'));
      final services = <Json>[];
      for (var page = 1; ; page++) {
        final result = await widget.api.call(
          '/services/my?limit=100&page=$page',
        );
        final batch = (result['data'] as List)
            .map((item) => Map<String, dynamic>.from(item as Map))
            .toList();
        services.addAll(batch);
        if (batch.length < 100 ||
            services.length >= (result['total'] as num? ?? services.length)) {
          break;
        }
      }
      if (!mounted) return;
      widget.api.user = user;
      setState(() {
        _services = services;
        _loading = false;
        _error = null;
      });
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = mobileErrorMessage(
            e,
            fallback: 'Chưa cập nhật được tài khoản. Vui lòng thử lại.',
          );
          _loading = false;
        });
      }
    } finally {
      _refreshing = false;
    }
  }

  void _notice(String message) {
    if (mounted) {
      final messenger = ScaffoldMessenger.of(context);
      messenger.hideCurrentSnackBar();
      messenger.showSnackBar(SnackBar(content: Text(message)));
    }
  }

  Future<void> _status(Json service, Json body) async {
    final id = service['id'].toString();
    setState(() => _busy.add(id));
    try {
      final result = await widget.api.call(
        '/services/$id/status',
        method: 'PATCH',
        body: body,
      );
      if (!mounted) return;
      setState(() {
        service['isActive'] = result['isActive'];
        service['operatingStatus'] = result['status'];
      });
      _notice('Đã cập nhật trạng thái ${service['name']}.');
    } catch (e) {
      _notice(
        mobileErrorMessage(
          e,
          fallback: 'Chưa cập nhật được tài khoản. Vui lòng thử lại.',
        ),
      );
    } finally {
      if (mounted) setState(() => _busy.remove(id));
    }
  }

  Future<void> _chooseStatus(Json service) async {
    final status = await showModalBottomSheet<String>(
      context: context,
      useSafeArea: true,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (context) => SafeArea(
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(24, 0, 24, 12),
                child: Text(
                  'Trạng thái phục vụ',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
              ),
              for (final entry in _states.entries)
                ListTile(
                  title: Text(entry.value),
                  selected:
                      (service['isActive'] == true
                          ? service['operatingStatus']
                          : 'OFFLINE') ==
                      entry.key,
                  trailing:
                      (service['isActive'] == true
                              ? service['operatingStatus']
                              : 'OFFLINE') ==
                          entry.key
                      ? const Icon(Icons.check)
                      : null,
                  onTap: () => Navigator.pop(context, entry.key),
                ),
              const SizedBox(height: 16),
            ],
          ),
        ),
      ),
    );
    if (status != null && mounted) await _status(service, {'status': status});
  }

  Future<void> _delete(Json service) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Xóa dịch vụ?'),
        content: Text(
          '“${service['name']}” sẽ được gỡ khỏi danh sách dịch vụ. Thao tác này không hủy các yêu cầu đã có.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Giữ lại'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Xóa dịch vụ'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    final id = service['id'].toString();
    setState(() => _busy.add(id));
    try {
      await widget.api.call('/services/$id', method: 'DELETE');
      if (!mounted) return;
      setState(() => _services.removeWhere((s) => s['id'] == id));
      _notice('Đã xóa dịch vụ.');
      _busy.remove(id);
      await _load();
    } catch (e) {
      _notice(
        mobileErrorMessage(
          e,
          fallback: 'Chưa cập nhật được tài khoản. Vui lòng thử lại.',
        ),
      );
    } finally {
      if (mounted) setState(() => _busy.remove(id));
    }
  }

  Future<void> _cancelRevision(Json service) async {
    final serviceId = service['id']?.toString();
    final revisionId = service['pendingProfileId']?.toString();
    if (serviceId == null || revisionId == null || revisionId.isEmpty) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Hủy đề xuất cập nhật'),
        content: Text(
          'Hủy bản chỉnh sửa đang chờ duyệt của "${service['name'] ?? 'dịch vụ này'}"? Dịch vụ đang hoạt động vẫn giữ nguyên thông tin hiện tại.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Giữ lại'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Hủy đề xuất'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    setState(() => _busy.add(serviceId));
    try {
      await widget.api.call(
        '/services/$serviceId/revisions/$revisionId',
        method: 'DELETE',
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Đã hủy bản đề xuất cập nhật.'),
          behavior: SnackBarBehavior.floating,
        ),
      );
      await _load();
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              mobileErrorMessage(
                error,
                fallback: 'Chưa hủy được đề xuất cập nhật.',
              ),
            ),
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _busy.remove(serviceId));
    }
  }

  Future<void> _serviceActions(Json service) async {
    final approvalStatus =
        service['approvalStatus']?.toString().toUpperCase() ?? '';
    final isSuspended = approvalStatus == 'SUSPENDED';
    final hasPendingRev =
        service['hasPendingRevision'] == true &&
        (service['pendingProfileId']?.toString().isNotEmpty ?? false);
    final action = await showModalBottomSheet<String>(
      context: context,
      useSafeArea: true,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (context) => SafeArea(
        child: SingleChildScrollView(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(8, 0, 8, 16),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: Text(
                    service['name']?.toString() ?? 'Quản lý dịch vụ',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                ),
                if (!isSuspended)
                  ListTile(
                    leading: const Icon(Icons.edit_outlined),
                    title: const Text('Chỉnh sửa hồ sơ'),
                    onTap: () => Navigator.pop(context, 'edit'),
                  ),
                if (approvalStatus == 'APPROVED' && hasPendingRev)
                  ListTile(
                    leading: const Icon(Icons.undo_outlined),
                    title: const Text('Hủy đề xuất cập nhật'),
                    onTap: () => Navigator.pop(context, 'cancel_revision'),
                  ),
                if (approvalStatus == 'APPROVED')
                  ListTile(
                    leading: const Icon(Icons.tune),
                    title: const Text('Cài đặt nhận yêu cầu'),
                    onTap: () => Navigator.pop(context, 'settings'),
                  ),
                ListTile(
                  leading: Icon(
                    Icons.delete_outline,
                    color: Theme.of(context).colorScheme.error,
                  ),
                  title: Text(
                    'Xóa dịch vụ',
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                    ),
                  ),
                  onTap: () => Navigator.pop(context, 'delete'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
    if (!mounted) return;
    if (action == 'edit') await _edit(service['id'].toString());
    if (action == 'cancel_revision') await _cancelRevision(service);
    if (action == 'settings') {
      await widget.onConfigureService(service);
      if (mounted) await _load();
    }
    if (action == 'delete') await _delete(service);
  }

  Future<void> _edit(String? id) async {
    await widget.onEditService(id);
    if (mounted) await _load();
  }

  @override
  Widget build(BuildContext context) {
    final user = widget.api.user ?? {};
    final name = user['fullName']?.toString() ?? 'Tài khoản của tôi';
    return Scaffold(
      appBar: AppBar(
        title: const Text('Tài khoản'),
        actions: [
          IconButton(
            tooltip: 'Làm mới tài khoản',
            onPressed: _loading ? null : _load,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 32),
            children: [
              _profile(user, name),
              const SizedBox(height: 28),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      'Dịch vụ của tôi',
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                  ),
                  Flexible(
                    child: TextButton.icon(
                      onPressed: () => _edit(null),
                      icon: const Icon(Icons.add, size: 20),
                      label: const Text('Đăng ký mới'),
                      style: TextButton.styleFrom(
                        minimumSize: const Size(48, 48),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 4),
              if (_loading)
                const Center(
                  child: Padding(
                    padding: EdgeInsets.all(24),
                    child: CircularProgressIndicator(),
                  ),
                ),
              if (_error != null)
                Semantics(
                  liveRegion: true,
                  child: Column(
                    children: [
                      Text(
                        _error!,
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.error,
                        ),
                      ),
                      TextButton(
                        onPressed: _load,
                        child: const Text('Thử lại'),
                      ),
                    ],
                  ),
                ),
              if (!_loading && _error == null && _services.isEmpty)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 32),
                  child: Text(
                    'Bạn chưa có dịch vụ nào. Đăng ký dịch vụ để bắt đầu.',
                  ),
                ),
              for (final service in _services) _service(service),
              const SizedBox(height: 20),
              const Divider(),
              if (widget.onFeedback != null)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.rate_review_outlined),
                  title: const Text('Đánh giá & báo cáo'),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: widget.onFeedback,
                ),
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.logout),
                title: Text(_leaving ? 'Đang đăng xuất…' : 'Đăng xuất'),
                onTap: _leaving
                    ? null
                    : () async {
                        final confirmed = await showDialog<bool>(
                          context: context,
                          builder: (dialogContext) => AlertDialog(
                            title: const Text('Xác nhận đăng xuất'),
                            content: const Text(
                              'Bạn có chắc chắn muốn đăng xuất khỏi tài khoản LOCA này không?',
                            ),
                            actions: [
                              TextButton(
                                onPressed: () =>
                                    Navigator.pop(dialogContext, false),
                                child: const Text('Hủy'),
                              ),
                              FilledButton(
                                onPressed: () =>
                                    Navigator.pop(dialogContext, true),
                                child: const Text('Đăng xuất'),
                              ),
                            ],
                          ),
                        );
                        if (confirmed != true || !mounted) return;
                        setState(() => _leaving = true);
                        await widget.onLogout();
                        if (context.mounted) Navigator.pop(context);
                      },
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _editPersonal() async {
    final saved = await Navigator.of(context).push<bool>(
      MaterialPageRoute(builder: (_) => PersonalProfileScreen(api: widget.api)),
    );
    if (saved == true && mounted) {
      await _load();
      _notice('Đã cập nhật thông tin cá nhân.');
    }
  }

  String? _imageUrl(dynamic value) {
    final path = value?.toString().trim() ?? '';
    if (path.isEmpty) return null;
    final uri = Uri.tryParse(path);
    if (uri == null) return null;
    if (uri.hasScheme) {
      return ['https', 'http'].contains(uri.scheme) ? path : null;
    }
    return Uri.parse(widget.api.baseUrl).resolve(path).toString();
  }

  Widget _photo(dynamic source, Widget fallback, {required String label}) {
    final url = _imageUrl(source);
    return Semantics(
      image: true,
      label: label,
      child: url == null
          ? fallback
          : Image.network(
              url,
              fit: BoxFit.cover,
              width: double.infinity,
              height: double.infinity,
              excludeFromSemantics: true,
              errorBuilder: (_, error, stack) => fallback,
            ),
    );
  }

  Widget _profile(Json user, String name) {
    final colors = Theme.of(context).colorScheme;
    final gender = switch (user['gender']) {
      'MALE' => 'Nam',
      'FEMALE' => 'Nữ',
      _ => 'Chưa cập nhật',
    };
    final joined = DateTime.tryParse(user['createdAt']?.toString() ?? '');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SizedBox(
          height: 202,
          child: Stack(
            children: [
              Positioned(
                top: 0,
                left: 0,
                right: 0,
                height: 148,
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(16),
                  child: _photo(
                    user['backgroundUrl'],
                    ColoredBox(
                      color: colors.surfaceContainerHighest,
                      child: Center(
                        child: Icon(
                          Icons.landscape_outlined,
                          size: 40,
                          color: colors.onSurfaceVariant,
                        ),
                      ),
                    ),
                    label: 'Ảnh bìa',
                  ),
                ),
              ),
              Positioned(
                left: 12,
                top: 102,
                width: 88,
                height: 88,
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: colors.surface,
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(4),
                    child: ClipOval(
                      child: _photo(
                        user['avatarUrl'],
                        ColoredBox(
                          color: colors.primaryContainer,
                          child: Center(
                            child: Text(
                              name.isEmpty
                                  ? '?'
                                  : name.characters.first.toUpperCase(),
                              style: Theme.of(context).textTheme.headlineMedium,
                            ),
                          ),
                        ),
                        label: 'Ảnh đại diện',
                      ),
                    ),
                  ),
                ),
              ),
              Positioned(
                right: 0,
                top: 150,
                child: MediaQuery.textScalerOf(context).scale(16) > 20
                    ? IconButton.outlined(
                        tooltip: 'Sửa hồ sơ',
                        onPressed: _editPersonal,
                        icon: const Icon(Icons.edit_outlined),
                      )
                    : TextButton.icon(
                        onPressed: _editPersonal,
                        icon: const Icon(Icons.edit_outlined, size: 18),
                        label: const Text('Sửa hồ sơ'),
                        style: TextButton.styleFrom(
                          minimumSize: const Size(48, 48),
                        ),
                      ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        Semantics(
          header: true,
          child: Text(
            name,
            style: Theme.of(context).textTheme.headlineSmall
                ?.copyWith(fontWeight: FontWeight.w600),
          ),
        ),
        const SizedBox(height: 16),
        _info(Icons.mail_outline, 'Email', user['email']?.toString()),
        const SizedBox(height: 12),
        _info(Icons.phone_outlined, 'Điện thoại', user['phone']?.toString()),
        const SizedBox(height: 12),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(child: _info(Icons.person_outline, 'Giới tính', gender)),
            if (joined != null)
              Expanded(
                child: _info(
                  Icons.calendar_today_outlined,
                  'Tham gia',
                  '${joined.day.toString().padLeft(2, '0')}/${joined.month.toString().padLeft(2, '0')}/${joined.year}',
                ),
              ),
          ],
        ),
      ],
    );
  }

  Widget _info(IconData icon, String label, String? value) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Padding(
        padding: const EdgeInsets.only(top: 2),
        child: ExcludeSemantics(
          child: Icon(
            icon,
            size: 18,
            color: Theme.of(context).colorScheme.onSurfaceVariant,
          ),
        ),
      ),
      const SizedBox(width: 10),
      Expanded(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: Theme.of(context).textTheme.bodySmall),
            const SizedBox(height: 2),
            Text(
              value?.isNotEmpty == true ? value! : 'Chưa cập nhật',
              style: Theme.of(context).textTheme.bodyMedium,
            ),
          ],
        ),
      ),
    ],
  );

  Widget _service(Json service) {
    final approved = service['approvalStatus'] == 'APPROVED';
    final active = service['isActive'] == true;
    final busy = _busy.contains(service['id'].toString());
    final approval = switch (service['approvalStatus']) {
      'APPROVED' => 'Đã duyệt',
      'REJECTED' => 'Bị từ chối',
      'SUSPENDED' => 'Đang đình chỉ',
      _ => 'Chờ duyệt',
    };
    final status = active
        ? (_states[service['operatingStatus']] ?? 'Ngoại tuyến')
        : 'Ngoại tuyến';
    final name = service['name']?.toString() ?? 'Dịch vụ';
    return Semantics(
      container: true,
      explicitChildNodes: true,
      child: Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.fromLTRB(12, 14, 8, 14),
        decoration: BoxDecoration(
          color: Theme.of(context).colorScheme.surfaceContainerLow,
          border: Border.all(color: Theme.of(context).colorScheme.outline),
          borderRadius: BorderRadius.circular(14),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(name, style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 4),
                  Text(
                    service['serviceTypeName']?.toString() ??
                        service['categoryName']?.toString() ??
                        'Dịch vụ',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    '$approval${service['hasPendingRevision'] == true ? ' · Bản sửa chờ duyệt' : ''}',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  if (service['approvalStatus']?.toString().toUpperCase() ==
                      'SUSPENDED')
                    Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Text(
                        service['suspensionReason']?.toString().trim().isNotEmpty ==
                                true
                            ? 'Lý do đình chỉ: ${service['suspensionReason']}'
                            : 'Dịch vụ đang bị tạm đình chỉ.',
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: Theme.of(context).colorScheme.error,
                        ),
                      ),
                    )
                  else if (!approved)
                    Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Text(
                        service['rejectionReason']?.toString() ??
                            'Chỉ bật sau khi được duyệt',
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    )
                  else if (service['hasPendingRevision'] != true &&
                      (service['rejectionReason']?.toString().trim().isNotEmpty ??
                          false))
                    Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Text(
                        service['rejectionReason'].toString(),
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: Theme.of(context).colorScheme.error,
                        ),
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            SizedBox(
              width: 120,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.end,
                    children: [
                      Semantics(
                        label: 'Trực tuyến $name',
                        child: Switch.adaptive(
                          value: active,
                          onChanged: approved && !busy
                              ? (value) => _status(service, {'isActive': value})
                              : null,
                        ),
                      ),
                      SizedBox(
                        width: 48,
                        child: IconButton(
                          tooltip: 'Quản lý $name',
                          onPressed: busy
                              ? null
                              : () => _serviceActions(service),
                          icon: const Icon(Icons.more_vert),
                        ),
                      ),
                    ],
                  ),
                  if (approved)
                    TextButton(
                      onPressed: busy ? null : () => _chooseStatus(service),
                      style: TextButton.styleFrom(
                        minimumSize: const Size(48, 48),
                        padding: const EdgeInsets.symmetric(horizontal: 6),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Flexible(
                            child: Text(
                              status,
                              textAlign: TextAlign.end,
                              style: Theme.of(context).textTheme.bodySmall
                                  ?.copyWith(
                                    color: Theme.of(context)
                                        .colorScheme
                                        .primary,
                                  ),
                            ),
                          ),
                          const SizedBox(width: 2),
                          if (busy)
                            const SizedBox(
                              width: 14,
                              height: 14,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          else
                            const Icon(Icons.expand_more, size: 18),
                        ],
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class PersonalProfileScreen extends StatefulWidget {
  final WorkspaceApi api;
  const PersonalProfileScreen({super.key, required this.api});
  @override
  State<PersonalProfileScreen> createState() => _PersonalProfileScreenState();
}

class _PersonalProfileScreenState extends State<PersonalProfileScreen> {
  final _form = GlobalKey<FormState>();
  late final TextEditingController _name, _phone;
  String? _gender, _error;
  bool _saving = false;
  @override
  void initState() {
    super.initState();
    final user = widget.api.user ?? {};
    _name = TextEditingController(text: user['fullName']?.toString());
    _phone = TextEditingController(text: user['phone']?.toString());
    _gender = ['MALE', 'FEMALE'].contains(user['gender'])
        ? user['gender']
        : null;
  }

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await widget.api.call(
        '/auth/profile',
        method: 'PATCH',
        body: {
          'fullName': _name.text.trim(),
          if (_phone.text.trim().isNotEmpty) 'phone': _phone.text.trim(),
          if (_gender != null) 'gender': _gender,
        },
      );
      widget.api.user = Map<String, dynamic>.from(
        await widget.api.call('/auth/me'),
      );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() {
          _saving = false;
          _error = mobileErrorMessage(
            e,
            fallback: 'Chưa cập nhật được tài khoản. Vui lòng thử lại.',
          );
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Thông tin cá nhân')),
    body: SafeArea(
      child: Form(
        key: _form,
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            TextFormField(
              controller: _name,
              enabled: !_saving,
              decoration: const InputDecoration(labelText: 'Họ và tên'),
              textCapitalization: TextCapitalization.words,
              autofillHints: const [AutofillHints.name],
              maxLength: 100,
              validator: (value) => (value ?? '').trim().length < 2
                  ? 'Nhập họ tên từ 2 ký tự.'
                  : null,
            ),
            const SizedBox(height: 16),
            TextFormField(
              initialValue: widget.api.user?['email']?.toString(),
              readOnly: true,
              decoration: const InputDecoration(
                labelText: 'Email',
                helperText: 'Email dùng để đăng nhập.',
              ),
            ),
            const SizedBox(height: 20),
            TextFormField(
              controller: _phone,
              enabled: !_saving,
              keyboardType: TextInputType.phone,
              autofillHints: const [AutofillHints.telephoneNumber],
              decoration: const InputDecoration(labelText: 'Số điện thoại'),
              validator: (value) =>
                  value != null &&
                      (value.trim().isNotEmpty ||
                          (widget.api.user?['phone']?.toString().isNotEmpty ??
                              false)) &&
                      !RegExp(r'^\d{10}$').hasMatch(value.trim())
                  ? 'Nhập số điện thoại gồm 10 chữ số.'
                  : null,
            ),
            const SizedBox(height: 20),
            DropdownButtonFormField<String>(
              initialValue: _gender,
              decoration: const InputDecoration(
                labelText: 'Giới tính (không bắt buộc)',
              ),
              items: const [
                DropdownMenuItem(value: 'MALE', child: Text('Nam')),
                DropdownMenuItem(value: 'FEMALE', child: Text('Nữ')),
              ],
              onChanged: _saving
                  ? null
                  : (value) => setState(() => _gender = value),
            ),
            const SizedBox(height: 24),
            if (_error != null)
              Semantics(
                liveRegion: true,
                child: Padding(
                  padding: const EdgeInsets.only(bottom: 16),
                  child: Text(
                    _error!,
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                    ),
                  ),
                ),
              ),
            FilledButton(
              onPressed: _saving ? null : _save,
              child: Text(_saving ? 'Đang lưu…' : 'Lưu thay đổi'),
            ),
          ],
        ),
      ),
    ),
  );
}

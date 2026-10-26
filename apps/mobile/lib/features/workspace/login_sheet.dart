import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/theme/app_layout.dart';
import 'workspace_api.dart';

class AuthScreen extends StatelessWidget {
  final WorkspaceApi api;
  const AuthScreen({super.key, required this.api});
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Tài khoản LOCA'),
      leading: IconButton(
        tooltip: 'Về bản đồ',
        onPressed: () => Navigator.pop(context),
        icon: const Icon(LucideIcons.arrow_left),
      ),
    ),
    body: SafeArea(
      child: Align(
        alignment: Alignment.topCenter,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: AppLayout.panelWidth),
          child: LoginSheet(api: api),
        ),
      ),
    ),
  );
}

class LoginSheet extends StatefulWidget {
  final WorkspaceApi api;
  const LoginSheet({super.key, required this.api});
  @override
  State<LoginSheet> createState() => _LoginSheetState();
}

class _LoginSheetState extends State<LoginSheet> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController(),
      _password = TextEditingController(),
      _name = TextEditingController(),
      _phone = TextEditingController(),
      _confirm = TextEditingController(),
      _code = TextEditingController();
  bool _busy = false, _hidden = true, _register = false, _verify = false;
  String? _error, _notice;
  @override
  void dispose() {
    for (final c in [_email, _password, _name, _phone, _confirm, _code]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate() || _busy) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _busy = true;
      _error = null;
      _notice = null;
    });
    try {
      if (_verify) {
        await widget.api.call(
          '/auth/verify-email',
          method: 'POST',
          body: {'email': _email.text.trim(), 'code': _code.text.trim()},
        );
        if (!mounted) return;
        setState(() {
          _verify = false;
          _register = false;
          _notice = 'Email đã được xác thực. Bạn có thể đăng nhập.';
        });
      } else if (_register) {
        final data = await widget.api.call(
          '/auth/register',
          method: 'POST',
          body: {
            'email': _email.text.trim(),
            'password': _password.text,
            'fullName': _name.text.trim(),
            if (_phone.text.trim().isNotEmpty) 'phone': _phone.text.trim(),
          },
        );
        if (!mounted) return;
        setState(() {
          _verify = data['user']?['status'] == 'PENDING_VERIFICATION';
          _register = false;
          _notice = _verify
              ? 'Nhập mã xác thực được gửi tới email của bạn.'
              : 'Tài khoản đã được tạo. Đăng nhập để tiếp tục.';
        });
      } else {
        await widget.api.login(_email.text, _password.text);
        if (mounted) Navigator.pop(context, true);
      }
    } catch (e) {
      if (mounted) {
        setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Widget _field({
    required TextEditingController controller,
    TextInputType? keyboardType,
    TextInputAction? textInputAction,
    Iterable<String>? autofillHints,
    required InputDecoration decoration,
    String? Function(String?)? validator,
    ValueChanged<String>? onFieldSubmitted,
    bool obscureText = false,
    bool readOnly = false,
  }) {
    final theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(decoration.labelText ?? '', style: theme.textTheme.labelLarge),
        const SizedBox(height: AppLayout.sm),
        TextFormField(
          controller: controller,
          enabled: !_busy,
          keyboardType: keyboardType,
          textInputAction: textInputAction,
          autofillHints: autofillHints,
          validator: validator,
          onFieldSubmitted: onFieldSubmitted,
          obscureText: obscureText,
          readOnly: readOnly,
          decoration: InputDecoration(
            hintText: decoration.labelText,
            helperText: decoration.helperText,
            suffixIcon: decoration.suffixIcon,
            errorMaxLines: 3,
          ),
        ),
      ],
    );
  }

  Widget _gap() => const SizedBox(height: AppLayout.lg);
  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SingleChildScrollView(
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      padding: const EdgeInsets.all(AppLayout.lg),
      child: AutofillGroup(
        child: Form(
          key: _form,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                _verify
                    ? 'Xác thực email'
                    : _register
                    ? 'Tạo tài khoản'
                    : 'Đăng nhập LOCA',
                style: theme.textTheme.headlineMedium?.copyWith(
                  fontWeight: FontWeight.w700,
                ),
              ),
              _gap(),
              Text(
                _verify
                    ? 'Hoàn tất xác thực để sử dụng tài khoản.'
                    : _register
                    ? 'Thông tin của bạn dùng để kết nối với dịch vụ.'
                    : 'Đăng nhập để kết nối và quản lý dịch vụ.',
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: AppLayout.xl),
              if (!_verify) ...[
                SegmentedButton<bool>(
                  segments: const [
                    ButtonSegment(value: false, label: Text('Đăng nhập')),
                    ButtonSegment(value: true, label: Text('Đăng ký')),
                  ],
                  selected: {_register},
                  onSelectionChanged: _busy
                      ? null
                      : (v) => setState(() {
                          _register = v.first;
                          _error = null;
                          _notice = null;
                          _form.currentState?.reset();
                        }),
                ),
                const SizedBox(height: AppLayout.xl),
              ],
              if (_register) ...[
                _field(
                  controller: _name,
                  textInputAction: TextInputAction.next,
                  autofillHints: const [AutofillHints.name],
                  decoration: const InputDecoration(
                    labelText: 'Họ và tên',
                    prefixIcon: Icon(LucideIcons.user_round),
                  ),
                  validator: (v) => v!.trim().length >= 2
                      ? null
                      : 'Nhập họ và tên (ít nhất 2 ký tự)',
                ),
                _gap(),
              ],
              _field(
                controller: _email,
                readOnly: _verify,
                keyboardType: TextInputType.emailAddress,
                textInputAction: TextInputAction.next,
                autofillHints: const [AutofillHints.email],
                decoration: const InputDecoration(
                  labelText: 'Email',
                  prefixIcon: Icon(LucideIcons.mail),
                ),
                validator: (v) =>
                    RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$')
                        .hasMatch(v?.trim() ?? '')
                    ? null
                    : 'Nhập email hợp lệ',
              ),
              _gap(),
              if (_register) ...[
                _field(
                  controller: _phone,
                  keyboardType: TextInputType.phone,
                  textInputAction: TextInputAction.next,
                  autofillHints: const [AutofillHints.telephoneNumber],
                  decoration: const InputDecoration(
                    labelText: 'Số điện thoại (không bắt buộc)',
                    prefixIcon: Icon(LucideIcons.phone),
                  ),
                  validator: (v) =>
                      v!.trim().isEmpty ||
                          RegExp(r'^\d{10}$').hasMatch(v.trim())
                      ? null
                      : 'Số điện thoại gồm 10 chữ số',
                ),
                _gap(),
              ],
              if (_verify)
                _field(
                  controller: _code,
                  keyboardType: TextInputType.number,
                  autofillHints: const [AutofillHints.oneTimeCode],
                  decoration: const InputDecoration(
                    labelText: 'Mã xác thực',
                    prefixIcon: Icon(LucideIcons.shield_check),
                  ),
                  validator: (v) =>
                      v!.trim().isEmpty ? 'Nhập mã xác thực' : null,
                )
              else ...[
                _field(
                  controller: _password,
                  obscureText: _hidden,
                  autofillHints: [
                    _register
                        ? AutofillHints.newPassword
                        : AutofillHints.password,
                  ],
                  onFieldSubmitted: (_) {
                    if (!_register) _submit();
                  },
                  decoration: InputDecoration(
                    labelText: 'Mật khẩu',
                    helperText: _register ? 'Tối thiểu 6 ký tự' : null,
                    prefixIcon: const Icon(LucideIcons.lock),
                    suffixIcon: IconButton(
                      tooltip: _hidden ? 'Hiện mật khẩu' : 'Ẩn mật khẩu',
                      onPressed: () => setState(() => _hidden = !_hidden),
                      icon: Icon(
                        _hidden ? LucideIcons.eye : LucideIcons.eye_off,
                      ),
                    ),
                  ),
                  validator: (v) => v == null || v.isEmpty
                      ? 'Nhập mật khẩu'
                      : _register && v.length < 6
                      ? 'Mật khẩu tối thiểu 6 ký tự'
                      : null,
                ),
                if (_register) ...[
                  _gap(),
                  _field(
                    controller: _confirm,
                    obscureText: _hidden,
                    decoration: const InputDecoration(
                      labelText: 'Nhập lại mật khẩu',
                      prefixIcon: Icon(LucideIcons.lock_keyhole),
                    ),
                    validator: (v) => v == _password.text
                        ? null
                        : 'Mật khẩu nhập lại chưa khớp',
                  ),
                ],
              ],
              if (_notice != null)
                Padding(
                  padding: const EdgeInsets.only(top: AppLayout.lg),
                  child: Semantics(
                    liveRegion: true,
                    child: Text(
                      _notice!,
                      style: TextStyle(color: theme.colorScheme.primary),
                    ),
                  ),
                ),
              if (_error != null)
                Padding(
                  padding: const EdgeInsets.only(top: AppLayout.lg),
                  child: Semantics(
                    liveRegion: true,
                    child: Text(
                      _error!,
                      style: TextStyle(color: theme.colorScheme.error),
                    ),
                  ),
                ),
              const SizedBox(height: AppLayout.xl),
              FilledButton(
                onPressed: _busy ? null : _submit,
                child: _busy
                    ? const SizedBox.square(
                        dimension: 24,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : Text(
                        _verify
                            ? 'Xác thực email'
                            : _register
                            ? 'Tạo tài khoản'
                            : 'Đăng nhập',
                      ),
              ),
              if (_verify)
                TextButton(
                  onPressed: _busy
                      ? null
                      : () => setState(() => _verify = false),
                  child: const Text('Quay lại đăng nhập'),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

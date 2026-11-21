import 'package:flutter/material.dart';

import '../../core/services/mobile_error.dart';
import 'workspace_api.dart';

class CredentialRecoveryScreen extends StatefulWidget {
  final WorkspaceApi api;
  final String initialEmail;
  const CredentialRecoveryScreen({
    super.key,
    required this.api,
    this.initialEmail = '',
  });
  @override
  State<CredentialRecoveryScreen> createState() =>
      _CredentialRecoveryScreenState();
}

class _CredentialRecoveryScreenState extends State<CredentialRecoveryScreen> {
  final _form = GlobalKey<FormState>();
  late final _email = TextEditingController(text: widget.initialEmail);
  final _code = TextEditingController(),
      _password = TextEditingController(),
      _confirm = TextEditingController();
  bool _requested = false, _busy = false;
  String? _error, _notice;
  @override
  void dispose() {
    for (final c in [_email, _code, _password, _confirm]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _send({bool resend = false}) async {
    if (_busy || (!resend && !_form.currentState!.validate())) return;
    setState(() {
      _busy = true;
      _error = null;
      _notice = null;
    });
    try {
      final data = await widget.api.call(
        '/auth/forgot-password',
        method: 'POST',
        body: {'email': _email.text.trim()},
      );
      if (mounted) {
        setState(() {
          _requested = true;
          _code.clear();
          _notice = data['message'] as String? ?? 'Đã tiếp nhận yêu cầu. Nếu email đủ điều kiện khôi phục, hãy kiểm tra hộp thư và thư rác. Nếu chưa nhận được mã, hãy thử gửi lại sau ít phút.';
        });
      }
    } catch (e) {
      if (mounted) {
        setState(
          () => _error = mobileErrorMessage(
            e,
            fallback: 'Chưa gửi được mã khôi phục. Vui lòng thử lại.',
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _reset() async {
    if (_busy || !_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
      _notice = null;
    });
    try {
      await widget.api.call(
        '/auth/reset-password',
        method: 'POST',
        body: {
          'email': _email.text.trim(),
          'code': _code.text.trim(),
          'newPassword': _password.text,
        },
      );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(
          () => _error = mobileErrorMessage(
            e,
            fallback: 'Chưa đặt lại được mật khẩu. Vui lòng thử lại.',
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !_busy,
    child: Scaffold(
      appBar: AppBar(title: const Text('Khôi phục mật khẩu')),
      body: SafeArea(
        child: Form(
          key: _form,
          child: ListView(
            padding: const EdgeInsets.all(20),
            children: [
              const Text('Nhận mã qua email để đặt mật khẩu mới.'),
              const SizedBox(height: 24),
              TextFormField(
                controller: _email,
                readOnly: _requested,
                enabled: !_busy,
                keyboardType: TextInputType.emailAddress,
                autofillHints: const [AutofillHints.email],
                decoration: const InputDecoration(labelText: 'Email'),
                validator: (v) =>
                    RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$')
                        .hasMatch((v ?? '').trim())
                    ? null
                    : 'Nhập email hợp lệ.',
              ),
              if (_requested) ...[
                TextButton(
                  onPressed: _busy
                      ? null
                      : () {
                          setState(() {
                            _requested = false;
                            _code.clear();
                            _password.clear();
                            _confirm.clear();
                            _notice = null;
                            _error = null;
                            _form.currentState?.reset();
                          });
                        },
                  child: const Text('Đổi email'),
                ),
                const SizedBox(height: 16),
                TextFormField(
                  controller: _code,
                  enabled: !_busy,
                  keyboardType: TextInputType.number,
                  autofillHints: const [AutofillHints.oneTimeCode],
                  decoration: const InputDecoration(labelText: 'Mã xác thực'),
                  validator: (v) =>
                      RegExp(r'^\d{6}$').hasMatch((v ?? '').trim())
                      ? null
                      : 'Nhập mã gồm 6 số.',
                ),
                const SizedBox(height: 16),
                TextFormField(
                  controller: _password,
                  enabled: !_busy,
                  obscureText: true,
                  autofillHints: const [AutofillHints.newPassword],
                  decoration: const InputDecoration(labelText: 'Mật khẩu mới'),
                  validator: (v) => (v ?? '').length >= 6
                      ? null
                      : 'Mật khẩu cần ít nhất 6 ký tự.',
                ),
                const SizedBox(height: 16),
                TextFormField(
                  controller: _confirm,
                  enabled: !_busy,
                  obscureText: true,
                  autofillHints: const [AutofillHints.newPassword],
                  decoration: const InputDecoration(
                    labelText: 'Xác nhận mật khẩu mới',
                  ),
                  validator: (v) => v == _password.text
                      ? null
                      : 'Mật khẩu xác nhận không trùng khớp.',
                ),
                const SizedBox(height: 8),
                const Text(
                  'Mã có hiệu lực 15 phút. Gửi lại mã sẽ thay thế mã cũ.',
                ),
              ],
              const SizedBox(height: 16),
              if (_notice != null) Text(_notice!),
              if (_error != null)
                Text(
                  _error!,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _busy
                    ? null
                    : _requested
                    ? _reset
                    : _send,
                child: Text(
                  _busy
                      ? 'Đang xử lý…'
                      : _requested
                      ? 'Đặt mật khẩu mới'
                      : 'Gửi mã khôi phục',
                ),
              ),
              if (_requested)
                TextButton(
                  onPressed: _busy
                      ? null
                      : () async {
                          await _send(resend: true);
                        },
                  child: const Text('Gửi lại mã'),
                ),
            ],
          ),
        ),
      ),
    ),
  );
}

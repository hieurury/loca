import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';

import '../../core/theme/app_layout.dart';
import '../../core/widgets/loca_mark.dart';
import '../../core/services/mobile_error.dart';
import 'workspace_api.dart';
import 'credential_recovery_screen.dart';

class AuthScreen extends StatelessWidget {
  final WorkspaceApi api;
  final Uint8List? mapSnapshot;
  const AuthScreen({super.key, required this.api, this.mapSnapshot});
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: Theme.of(context).colorScheme.primary,
    body: Stack(
      fit: StackFit.expand,
      children: [
        if (mapSnapshot != null)
          ExcludeSemantics(
            child: IgnorePointer(
              child: ImageFiltered(
                imageFilter: ui.ImageFilter.blur(sigmaX: 3, sigmaY: 3),
                child: Image.memory(mapSnapshot!, fit: BoxFit.cover),
              ),
            ),
          ),
        ColoredBox(
          color: Theme.of(context).colorScheme.primary.withValues(alpha: .78),
        ),
        SafeArea(
          bottom: false,
          child: Align(
            alignment: Alignment.topCenter,
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 520),
              child: LoginSheet(
                api: api,
                showBack: true,
                transparentBackground: true,
              ),
            ),
          ),
        ),
      ],
    ),
  );
}

class LoginSheet extends StatefulWidget {
  final WorkspaceApi api;
  final bool showBack;
  final bool transparentBackground;
  const LoginSheet({
    super.key,
    required this.api,
    this.showBack = false,
    this.transparentBackground = false,
  });
  @override
  State<LoginSheet> createState() => _LoginSheetState();
}

class _LoginSheetState extends State<LoginSheet>
    with SingleTickerProviderStateMixin {
  late final AnimationController _transition;

  @override
  void initState() {
    super.initState();
    _transition = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 480),
    )..forward();
  }

  void _replayTransition() {
    if (MediaQuery.disableAnimationsOf(context)) {
      _transition.value = 1;
    } else {
      _transition.forward(from: 0);
    }
  }

  void _changeMode(bool register) {
    if (_busy || register == _register) return;
    setState(() {
      _register = register;
      _error = null;
      _notice = null;
      _form.currentState?.reset();
    });
    _replayTransition();
  }

  final _form = GlobalKey<FormState>();
  final _email = TextEditingController(),
      _password = TextEditingController(),
      _name = TextEditingController(),
      _phone = TextEditingController(),
      _confirm = TextEditingController(),
      _code = TextEditingController();
  bool _busy = false,
      _hidden = true,
      _register = false,
      _verify = false,
      _verifyRequested = false;
  String? _error, _notice;
  @override
  void dispose() {
    _transition.dispose();
    for (final c in [_email, _password, _name, _phone, _confirm, _code]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _resendVerification() async {
    if (_busy) return;
    if (!RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(_email.text.trim())) {
      setState(() => _error = 'Nhập email hợp lệ.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
      _notice = null;
    });
    try {
      final data = await widget.api.call(
        '/auth/resend-verification',
        method: 'POST',
        body: {'email': _email.text.trim()},
      );
      if (mounted) {
        setState(() {
          _verifyRequested = true;
          _code.clear();
          _notice = data['message'] as String? ?? 'Đã tiếp nhận yêu cầu. Nếu email đang chờ xác thực, hãy kiểm tra hộp thư và thư rác. Nếu chưa nhận được mã, hãy thử gửi lại sau ít phút.';
        });
      }
    } catch (e) {
      if (mounted) {
        setState(
          () => _error = mobileErrorMessage(
            e,
            fallback: 'Chưa gửi được mã xác thực. Vui lòng thử lại.',
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _recover() async {
    final done = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => CredentialRecoveryScreen(
          api: widget.api,
          initialEmail: _email.text.trim(),
        ),
      ),
    );
    if (done == true && mounted) {
      setState(() => _notice = 'Đã đặt mật khẩu mới. Vui lòng đăng nhập.');
    }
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
        if (!_verifyRequested) {
          await _resendVerification();
          return;
        }
        await widget.api.call(
          '/auth/verify-email',
          method: 'POST',
          body: {'email': _email.text.trim(), 'code': _code.text.trim()},
        );
        if (!mounted) return;
        setState(() {
          _verify = false;
          _verifyRequested = false;
          _register = false;
          _code.clear();
          _password.clear();
          _confirm.clear();
          _notice = 'Email đã được xác thực. Bạn có thể đăng nhập.';
        });
        _replayTransition();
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
        final msg = data['message'] as String?;
        setState(() {
          _verify = data['user']?['status'] == 'PENDING_VERIFICATION';
          _verifyRequested = _verify && !(msg?.contains('chưa gửi được email') ?? false);
          _register = false;
          _password.clear();
          _confirm.clear();
          _notice = _verify
              ? msg ??
                    'Nhập mã xác thực trong email. Mã có hiệu lực 24 giờ.'
              : 'Tài khoản đã được tạo. Đăng nhập để tiếp tục.';
        });
        _replayTransition();
      } else {
        await widget.api.login(_email.text, _password.text);
        if (mounted) Navigator.pop(context, true);
      }
    } catch (e) {
      if (mounted) {
        if (!_verify &&
            !_register &&
            e is MobileHttpError &&
            e.status == 403 &&
            e.code == 'EMAIL_NOT_VERIFIED') {
          setState(() {
            _verify = true;
            _verifyRequested = false;
            _password.clear();
            _error = null;
            _notice =
                'Tài khoản chưa hoàn tất xác thực email. Hãy bấm Gửi mã xác thực để nhận mã kích hoạt.';
          });
          _replayTransition();
          return;
        }
        setState(
          () => _error = mobileErrorMessage(
            e,
            fallback: 'Chưa hoàn tất yêu cầu xác thực. Vui lòng thử lại.',
          ),
        );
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
            hintText: decoration.labelText == 'Email'
                ? 'Email của bạn'
                : decoration.labelText,
            prefixIcon: decoration.prefixIcon,
            prefixIconColor: theme.colorScheme.primary,
            filled: true,
            fillColor: theme.colorScheme.surfaceContainerLow,
            floatingLabelBehavior: FloatingLabelBehavior.never,
            enabledBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(18),
              borderSide: BorderSide.none,
            ),
            focusedBorder: OutlineInputBorder(
              borderRadius: BorderRadius.circular(18),
              borderSide: BorderSide(
                color: theme.colorScheme.primary,
                width: 1.5,
              ),
            ),
            contentPadding: const EdgeInsets.symmetric(
              horizontal: 16,
              vertical: 18,
            ),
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
    return LayoutBuilder(
      builder: (context, viewport) => SingleChildScrollView(
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        child: ConstrainedBox(
          constraints: BoxConstraints(
            minHeight: viewport.maxHeight.isFinite ? viewport.maxHeight : 0,
          ),
          child: ColoredBox(
            color: widget.transparentBackground
                ? Colors.transparent
                : theme.colorScheme.primary,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                _AuthWelcome(
                  animation: _transition,
                  verify: _verify,
                  register: _register,
                  showBack: widget.showBack,
                  transparentBackground: widget.transparentBackground,
                ),
                ColoredBox(
                  color: widget.transparentBackground
                      ? Colors.transparent
                      : theme.colorScheme.primary,
                  child: _AuthMotion(
                    animation: _transition,
                    fullPanel: true,
                    child: Container(
                      width: double.infinity,
                      decoration: BoxDecoration(
                        color: theme.colorScheme.surface,
                        borderRadius: const BorderRadius.vertical(
                          top: Radius.circular(34),
                        ),
                      ),
                      padding: EdgeInsets.fromLTRB(
                        24,
                        28,
                        24,
                        28 + MediaQuery.paddingOf(context).bottom,
                      ),
                      child: AnimatedSize(
                        alignment: Alignment.topCenter,
                        duration: MediaQuery.disableAnimationsOf(context)
                            ? Duration.zero
                            : const Duration(milliseconds: 360),
                        curve: Curves.easeInOutCubic,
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
                                      : 'Chào mừng trở lại',
                                  style: theme.textTheme.headlineMedium
                                      ?.copyWith(fontWeight: FontWeight.w700),
                                ),
                                _gap(),
                                Text(
                                  _verify
                                      ? 'Hoàn tất xác thực để sử dụng tài khoản.'
                                      : _register
                                      ? 'Bắt đầu khám phá và kết nối theo cách của bạn.'
                                      : 'Những kết nối gần bạn, tiếp tục từ đây.',
                                  style: theme.textTheme.bodyMedium?.copyWith(
                                    color: theme.colorScheme.onSurfaceVariant,
                                  ),
                                ),
                                const SizedBox(height: AppLayout.xl),
                                if (!_verify) ...[
                                  Container(
                                    padding: const EdgeInsets.all(5),
                                    decoration: BoxDecoration(
                                      color:
                                          theme.colorScheme.surfaceContainerLow,
                                      borderRadius: BorderRadius.circular(20),
                                    ),
                                    child: Row(
                                      children: [
                                        for (final mode in [false, true])
                                          Expanded(
                                            child: TextButton(
                                              onPressed: _busy
                                                  ? null
                                                  : () => _changeMode(mode),
                                              style: TextButton.styleFrom(
                                                minimumSize: const Size(0, 46),
                                                backgroundColor:
                                                    _register == mode
                                                    ? theme.colorScheme.surface
                                                    : Colors.transparent,
                                                foregroundColor:
                                                    _register == mode
                                                    ? theme.colorScheme.primary
                                                    : theme
                                                          .colorScheme
                                                          .onSurfaceVariant,
                                                shape: RoundedRectangleBorder(
                                                  borderRadius:
                                                      BorderRadius.circular(15),
                                                ),
                                              ),
                                              child: Text(
                                                mode ? 'Đăng ký' : 'Đăng nhập',
                                                style: TextStyle(
                                                  fontWeight: _register == mode
                                                      ? FontWeight.w700
                                                      : FontWeight.w500,
                                                ),
                                              ),
                                            ),
                                          ),
                                      ],
                                    ),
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
                                    autofillHints: const [
                                      AutofillHints.telephoneNumber,
                                    ],
                                    decoration: const InputDecoration(
                                      labelText:
                                          'Số điện thoại (không bắt buộc)',
                                      prefixIcon: Icon(LucideIcons.phone),
                                    ),
                                    validator: (v) =>
                                        v!.trim().isEmpty ||
                                            RegExp(r'^\d{10}$')
                                                .hasMatch(v.trim())
                                        ? null
                                        : 'Số điện thoại gồm 10 chữ số',
                                  ),
                                  _gap(),
                                ],
                                if (_verify) ...[
                                  if (_verifyRequested) ...[
                                    Align(
                                      alignment: Alignment.centerRight,
                                      child: TextButton(
                                        onPressed: _busy
                                            ? null
                                            : () => setState(() {
                                                  _verifyRequested = false;
                                                  _code.clear();
                                                  _error = null;
                                                  _notice = null;
                                                }),
                                        child: const Text('Đổi email'),
                                      ),
                                    ),
                                    _field(
                                      controller: _code,
                                      keyboardType: TextInputType.number,
                                      autofillHints: const [
                                        AutofillHints.oneTimeCode,
                                      ],
                                      decoration: const InputDecoration(
                                        labelText: 'Mã xác thực',
                                        prefixIcon: Icon(
                                          LucideIcons.shield_check,
                                        ),
                                      ),
                                      validator: (v) =>
                                          RegExp(r'^[0-9]{6}$')
                                              .hasMatch((v ?? '').trim())
                                          ? null
                                          : 'Nhập mã gồm đúng 6 chữ số.',
                                    ),
                                  ],
                                ]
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
                                      helperText: _register
                                          ? 'Tối thiểu 6 ký tự'
                                          : null,
                                      prefixIcon: const Icon(LucideIcons.lock),
                                      suffixIcon: IconButton(
                                        tooltip: _hidden
                                            ? 'Hiện mật khẩu'
                                            : 'Ẩn mật khẩu',
                                        onPressed: () =>
                                            setState(() => _hidden = !_hidden),
                                        icon: Icon(
                                          _hidden
                                              ? LucideIcons.eye
                                              : LucideIcons.eye_off,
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
                                        prefixIcon: Icon(
                                          LucideIcons.lock_keyhole,
                                        ),
                                      ),
                                      validator: (v) => v == _password.text
                                          ? null
                                          : 'Mật khẩu nhập lại chưa khớp',
                                    ),
                                  ],
                                ],
                                if (_notice != null)
                                  Padding(
                                    padding: const EdgeInsets.only(
                                      top: AppLayout.lg,
                                    ),
                                    child: Semantics(
                                      liveRegion: true,
                                      child: Text(
                                        _notice!,
                                        style: TextStyle(
                                          color: theme.colorScheme.primary,
                                        ),
                                      ),
                                    ),
                                  ),
                                if (_error != null)
                                  Padding(
                                    padding: const EdgeInsets.only(
                                      top: AppLayout.lg,
                                    ),
                                    child: Semantics(
                                      liveRegion: true,
                                      child: Text(
                                        _error!,
                                        style: TextStyle(
                                          color: theme.colorScheme.error,
                                        ),
                                      ),
                                    ),
                                  ),
                                const SizedBox(height: AppLayout.xl),
                                FilledButton(
                                  style: FilledButton.styleFrom(
                                    minimumSize: const Size(
                                      double.infinity,
                                      56,
                                    ),
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(18),
                                    ),
                                  ),
                                  onPressed: _busy ? null : _submit,
                                  child: _busy
                                      ? const SizedBox.square(
                                          dimension: 24,
                                          child: CircularProgressIndicator(
                                            strokeWidth: 2,
                                          ),
                                        )
                                      : Text(
                                          _verify
                                              ? (_verifyRequested
                                                    ? 'Xác thực email'
                                                    : 'Gửi mã xác thực')
                                              : _register
                                              ? 'Tạo tài khoản'
                                              : 'Đăng nhập',
                                        ),
                                ),
                                const SizedBox(height: 20),
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.center,
                                  children: [
                                    Icon(
                                      LucideIcons.map_pin,
                                      size: 14,
                                      color: theme.colorScheme.onSurfaceVariant,
                                    ),
                                    const SizedBox(width: 6),
                                    Flexible(
                                      child: Text(
                                        'Khám phá gần hơn. Kết nối dễ hơn.',
                                        style: theme.textTheme.bodySmall,
                                        textAlign: TextAlign.center,
                                      ),
                                    ),
                                  ],
                                ),
                                if (!_verify && !_register)
                                  TextButton(
                                    onPressed: _busy ? null : _recover,
                                    child: const Text('Quên mật khẩu?'),
                                  ),
                                if (_verify && _verifyRequested)
                                  TextButton(
                                    onPressed: _busy
                                        ? null
                                        : _resendVerification,
                                    child: const Text('Gửi lại mã xác thực'),
                                  ),
                                if (_verify)
                                  TextButton(
                                    onPressed: _busy
                                        ? null
                                        : () => setState(() {
                                              _verify = false;
                                              _verifyRequested = false;
                                            }),
                                    child: const Text('Quay lại đăng nhập'),
                                  ),
                              ],
                            ),
                          ),
                        ),
                      ),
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
}

class _AuthWelcome extends StatelessWidget {
  final bool verify, register, showBack;
  final bool transparentBackground;
  final Animation<double> animation;
  const _AuthWelcome({
    required this.animation,
    required this.verify,
    required this.register,
    required this.showBack,
    required this.transparentBackground,
  });
  @override
  Widget build(BuildContext context) {
    final c = Theme.of(context).colorScheme;
    return Container(
      width: double.infinity,
      color: transparentBackground ? Colors.transparent : c.primary,
      padding: const EdgeInsets.fromLTRB(24, 12, 24, 28),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              if (showBack) ...[
                IconButton(
                  tooltip: 'Về bản đồ',
                  onPressed: () => Navigator.pop(context),
                  style: IconButton.styleFrom(
                    foregroundColor: c.onPrimary,
                    backgroundColor: c.onPrimary.withValues(alpha: .12),
                    minimumSize: const Size(42, 42),
                  ),
                  icon: const Icon(LucideIcons.arrow_left, size: 20),
                ),
                const SizedBox(width: 12),
              ],
              const LocaMark(size: 32),
              const SizedBox(width: 8),
              Text(
                'LOCA',
                style: TextStyle(
                  fontFamily: 'BeVietnamPro',
                  fontSize: 23,
                  fontWeight: FontWeight.w700,
                  letterSpacing: -.7,
                  color: c.onPrimary,
                ),
              ),
              const Spacer(),
              Icon(
                verify ? LucideIcons.shield_check : LucideIcons.compass,
                color: c.onPrimary.withValues(alpha: .75),
                size: 28,
              ),
            ],
          ),
          const SizedBox(height: 24),
          _AuthMotion(
            animation: animation,
            fromTop: true,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  verify
                      ? 'Chỉ còn một bước.'
                      : register
                      ? 'Một tài khoản.\nNhiều kết nối gần bạn.'
                      : 'Đi gần hơn.\nKết nối nhiều hơn.',
                  style: TextStyle(
                    fontFamily: 'BeVietnamPro',
                    fontSize: 27,
                    fontWeight: FontWeight.w700,
                    height: 1.22,
                    letterSpacing: -.7,
                    color: c.onPrimary,
                  ),
                ),
                const SizedBox(height: 12),
                Text(
                  verify
                      ? 'Xác thực email để bắt đầu hành trình.'
                      : 'Địa điểm, dịch vụ và những điều quanh bạn.',
                  style: TextStyle(
                    fontSize: 13,
                    height: 1.5,
                    color: c.onPrimary.withValues(alpha: .86),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// One animation drives both regions; the same live Form remains mounted.
/// This avoids duplicate form keys, lost input and overlapping outgoing fields.
class _AuthMotion extends StatelessWidget {
  final Animation<double> animation;
  final bool fromTop;
  final bool fullPanel;
  final Widget child;
  const _AuthMotion({
    required this.animation,
    required this.child,
    this.fromTop = false,
    this.fullPanel = false,
  });
  @override
  Widget build(BuildContext context) {
    if (MediaQuery.disableAnimationsOf(context)) return child;
    return AnimatedBuilder(
      animation: animation,
      child: child,
      builder: (context, child) {
        final progress = Curves.easeOutCubic.transform(animation.value);
        if (fullPanel) {
          return FractionalTranslation(
            translation: Offset(0, 1 - progress),
            child: child,
          );
        }
        return Opacity(
          opacity: .65 + .35 * progress,
          child: Transform.translate(
            offset: Offset(0, (fromTop ? -18 : 24) * (1 - progress)),
            child: child,
          ),
        );
      },
    );
  }
}

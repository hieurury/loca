import 'dart:async';
import 'dart:io';

import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;

class MobileError implements Exception {
  final String message;
  const MobileError(this.message);

  @override
  String toString() => message;
}

class MobileHttpError extends MobileError {
  final int status;
  final Object? code;

  MobileHttpError(this.status, {String? path, this.code, String? serverMessage})
    : super(_message(status, path, code, serverMessage));

  static String _message(
    int status,
    String? path,
    Object? code,
    String? serverMessage,
  ) {
    if (status == 429) {
      return 'Bạn thao tác quá nhiều lần. Vui lòng đợi rồi thử lại.';
    }
    if (status == 408 || status == 504) return _timeout;
    if (status >= 500) {
      return 'Hệ thống tạm thời chưa phản hồi. Vui lòng thử lại sau.';
    }

    if ((path == '/connections/commands' ||
            path == '/service-connections/commands') &&
        (status == 400 || status == 403 || status == 409) &&
        serverMessage != null &&
        serverMessage.trim().isNotEmpty &&
        !serverMessage.contains('<') &&
        !serverMessage.contains('http')) {
      return serverMessage.trim();
    }

    switch (path) {
      case '/auth/login':
        if (status == 403 && code == 'EMAIL_NOT_VERIFIED') {
          return 'Tài khoản chưa xác thực email. Hãy yêu cầu gửi mã xác thực để kích hoạt tài khoản.';
        }
        return 'Không thể đăng nhập. Hãy kiểm tra email và mật khẩu. Nếu cần, dùng Quên mật khẩu.';
      case '/auth/verify-email':
      case '/auth/reset-password':
        return 'Kiểm tra lại thông tin đã nhập hoặc yêu cầu mã mới.';
      case '/auth/register':
        return 'Chưa thể đăng ký. Hãy kiểm tra thông tin hoặc dùng Quên mật khẩu nếu bạn đã có tài khoản.';
      case '/auth/forgot-password':
      case '/auth/resend-verification':
        return 'Chưa gửi được yêu cầu. Hãy kiểm tra địa chỉ email và thử lại.';
      case '/feedback/media'
          when status == 400 || status == 413 || status == 415:
        return 'Hãy chọn ảnh JPEG, PNG, WebP hoặc video MP4 tối đa 15 MB.';
    }
    return switch (status) {
      400 || 422 => 'Một số thông tin chưa hợp lệ. Hãy kiểm tra và thử lại.',
      401 => 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
      403 => 'Bạn chưa có quyền thực hiện thao tác này.',
      404 || 410 => 'Nội dung này hiện không còn khả dụng. Hãy tải lại.',
      409 when code == 'EXPIRED' =>
        'Yêu cầu đã hết hạn. Hãy tải lại để xem trạng thái mới.',
      409 => 'Thông tin vừa thay đổi. Hãy tải lại trước khi thử lại.',
      _ => 'Chưa thể hoàn tất thao tác. Vui lòng thử lại.',
    };
  }
}

const _timeout = 'Phản hồi mất quá nhiều thời gian. Vui lòng thử lại.';

String mobileErrorMessage(
  Object? error, {
  String fallback = 'Chưa thể hoàn tất thao tác. Vui lòng thử lại.',
}) => switch (error) {
  MobileError(:final message) => message,
  TimeoutException() => _timeout,
  http.ClientException() || SocketException() =>
    'Chưa kết nối được với LOCA. Hãy kiểm tra mạng và thử lại.',
  _ => fallback,
};

String locationErrorMessage(Object error) => switch (error) {
  LocationServiceDisabledException() =>
    'Hãy bật vị trí trên điện thoại rồi thử lại.',
  PermissionDeniedException() =>
    'Hãy cấp quyền vị trí cho LOCA trong Cài đặt rồi thử lại.',
  TimeoutException() =>
    'Chưa xác định được vị trí. Hãy di chuyển đến nơi thoáng và thử lại.',
  _ => 'Chưa lấy được vị trí. Vui lòng thử lại.',
};

# Email xác thực và khôi phục mật khẩu — Nodemailer

Ngày 18/11/2026, người dùng chốt mức đủ chức năng: giữ Nodemailer và SMTP hiện có, gửi lại thủ công khi cần; không bổ sung nhà cung cấp, hàng đợi hoặc outbox. API dùng CredentialMailService.

## Cấu hình

Mẫu không có credential: [smtp.env.example](../../apps/api/smtp.env.example). Người vận hành tự đặt giá trị trong cấu hình riêng ngoàiGit; Agent không mở hoặc sửa .env thật và không nhận mật khẩu qua chat.

| Biến | Ý nghĩa |
|---|---|
| SMTP_HOST | Host máy chủ SMTP |
| SMTP_PORT | Mặc định587;465 nếu dùng TLS ngay khi kết nối |
| SMTP_SECURE | false cho587 (bắt buộc STARTTLS); true cho465 |
| SMTP_USER | Tài khoản SMTP |
| SMTP_PASSWORD | Mật khẩu SMTP hoặc mật khẩu ứng dụng phù hợp nhà cung cấp |
| SMTP_FROM | Địa chỉ người gửi đã được nhà cung cấp cho phép, có thể dạng LOCA <địa chỉ> |

Cách dùng secure/STARTTLS đối chiếu [tài liệu SMTP chính thức Nodemailer](https://nodemailer.com/smtp). Không tắt kiểm tra chứng chỉ hoặc bật SMTP debug trong ứng dụng. Nodemailer10.3.1 và @types/nodemailer8.0.2 đã được thêm, không nâng các dependency khác.

## Luồng

- Khi REQUIRE_EMAIL_VERIFICATION=true: đăng ký tạo user/security/profile/mã trong transaction; gửi email sau commit. Tài khoản giữ PENDING_VERIFICATION đến khi xác thực. Nếu SMTP lỗi sau commit, vẫn trả 201 cùng tài khoản chờ và message hướng dẫn gửi lại; không bắt đăng ký lần nữa.
- POST /auth/resend-verification gửi lại mã cho tài khoản đang chờ, vô hiệu hóa mã cũ; có giới hạn Redis. Nếu mail lỗi sau tạo tài khoản, dùng gửi lại, không tạo tài khoản khác.
- POST /auth/forgot-password tạo mã mới, vô hiệu mã reset cũ. POST /auth/reset-password tiêu thụ mã, đổi mật khẩu và thu hồi refresh trong cùng transaction. Đổi mật khẩu bằng mật khẩu hiện tại cũng vô hiệu mọi mã reset chưa dùng. Access token dùng credentialVersion nên bị từ chối sau thay đổi mật khẩu.
- Web và Flutter có xác thực/gửi lại mã và khôi phục mật khẩu; Admin khôi phục ngay trên trang đăng nhập qua cùng API. Form khôi phục cho đổi email bằng cách xóa nháp và yêu cầu mã mới. OTP đúng sáu chữ số; mã xác thực email có hạn 24 giờ, mã reset 15 phút. Web không tự đăng nhập tài khoản đang chờ xác thực; đổi mật khẩu thành công xóa phiên cục bộ đã bị thu hồi.
- SMTP thiếu cấu hình trả 503 chung trước khi cấp mã/tạo tài khoản cần xác minh. Với forgot/resend, lỗi vận chuyển sau cấp mã được ghi cảnh báo không chứa email, OTP hoặc lỗi SMTP; API chỉ xác nhận đã tiếp nhận yêu cầu, không xác nhận đã giao thư và không tiết lộ email có tồn tại. Gửi SMTP ở nhánh này không chặn phản hồi. Người dùng có thể gửi lại; Redis tiếp tục giới hạn số lần yêu cầu.
- Development không có SMTP_HOST giữ cơ chế code trong response đã có; không gửi mail thật, không áp dụng cho production. Chính sách REQUIRE_EMAIL_VERIFICATION và trạng thái tài khoản có sẵn được giữ nguyên.
- Chưa có outbox bền vững: lỗi SMTP không được coi là đã giao thư; người dùng có thể gửi lại. Token chỉ được lưu dạng hash. Đã nghiệm thu email xác thực qua Gmail thật theo yêu cầu người dùng, xem [Task210](../reviews/auth-210/README.md); luồng reset với hộp thư thật chưa được nghiệm thu.

## Kiểm tra

`npm test` tại apps/api bao gồm mock SMTP và các quy tắc auth. Sau build, `node tools/acceptance/smtp-189.mjs` chạy máy chủ nhận SMTP TLS dùng một lần trên loopback, CA tạm chỉ tin trong process con, không thay trust store hệ thống, không gửi ra ngoài và tự dọn chứng chỉ.

Test PostgreSQL cách ly: sau build API, chạy `node tools/acceptance/auth-transactions-189.mjs --auth-only`; không dùng database/tài khoản chính hoặc chạy migration. Kiểm tra mã email hết hạn/sai mục đích/dùng một lần, mã reset bị thu hồi sau đổi mật khẩu, transaction và các phiên cũ.

Bản xem form cách ly: `node tools/acceptance/auth-ui-preview-210.mjs`, Web tại 5200 và Admin tại 5201. Không đọc .env, gửi mail, đổi mật khẩu hoặc tạo tài khoản. [Kết quả và giới hạn Task210](../reviews/auth-210/README.md).

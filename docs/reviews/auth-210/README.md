# Auth tối thiểu — Task210

Ngày 18/11/2026. Hoàn thành mã nguồn, kiểm thử cách ly và nghiệm thu xác thực email/đăng nhập với SMTP Gmail thật theo tài khoản người dùng cung cấp.

## Quyết định và thay đổi

- Giữ Nodemailer/SMTP, API và schema hiện hành; gửi lại thủ công nếu không nhận được mã. Không tích hợp Resend, hàng đợi hoặc outbox.
- Đăng ký cần xác minh: nếu gửi SMTP lỗi sau commit, trả tài khoản PENDING_VERIFICATION và hướng dẫn gửi lại thay vì báo đăng ký thất bại. Thiếu cấu hình bắt buộc vẫn bị từ chối trước tạo tài khoản.
- Đổi hoặc reset mật khẩu thu hồi phiên và mọi mã reset còn hiệu lực trong cùng giao dịch. Giữ khóa Admin, chỉ cho xác minh tài khoản đang chờ.
- API bắt buộc OTP sáu chữ số. Web/Mobile giữ email trong bước nhập mã; Đổi email xóa nháp và yêu cầu mã mới. Gửi lại không bị chặn bởi mật khẩu chưa điền. Web phân biệt thông báo hoàn tất xác minh và reset; Flutter hiển thị hướng dẫn khi tạo tài khoản xong nhưng chưa gửi được mail.
- Admin có khôi phục ngay tại trang đăng nhập qua cùng API, không cần chuyển ứng dụng. Gửi lại và quên mật khẩu chỉ xác nhận đã tiếp nhận yêu cầu; lỗi SMTP được cảnh báo không chứa dữ liệu nhạy cảm.

## Kiểm chứng mới

| Kiểm tra | Kết quả |
| --- | --- |
| API: npm test -- src/auth | 6 file, 48 test đạt |
| Web/Admin: auth-security, CredentialRecovery, AdminApiSecurity | 3 file, 12 test đạt |
| Web và Admin: npm run typecheck | Đạt cả hai |
| API: npm run build | Đạt |
| Flutter: credential_recovery_test.dart và workspace_test.dart | 19 test đạt |
| Flutter analyze ba file auth sửa | Không có vấn đề |
| PostgreSQL: auth-transactions-189.mjs --auth-only | Rotation/race/rollback, thu hồi access và refresh, mã reset dùng một lần và bị thu hồi sau đổi mật khẩu; mã email hết hạn/sai mục đích/race dùng một lần đạt |
| SMTP TLS: smtp-189.mjs | Nodemailer giao thư tới sink loopback với chứng chỉ được xác minh; không gửi ra ngoài |
| Git diff --check | Đạt |

PostgreSQL dùng container mới, schema fixture tối thiểu, dữ liệu tổng hợp và không đọc .env. Container và dữ liệu đã dọn. SMTP dùng chứng chỉ tạm và tự dọn, không đổi trust store hệ thống. Không thay dữ liệu/tài khoản chính hoặc áp migration.

## Kiểm tra giao diện

- Preview Vite riêng 5200/5201 với envDir trống và API fixture tại cùng loopback; không gửi thư, đổi mật khẩu hoặc tạo tài khoản.
- Web: mở Quên mật khẩu, gửi yêu cầu fixture và quan sát form tại viewport 390×844; nội dung không tràn ngang, form cuộn tới các nút phía dưới. [Ảnh Web](web-recovery-dark.png).
- Admin: mở Quên mật khẩu và gửi yêu cầu fixture; quan sát đầy đủ các trường/nút trên desktop. [Ảnh Admin](admin-recovery.png). Chưa thực hiện đặt mật khẩu qua browser.
- Flutter: widget render 390×844, font BeVietnamPro thật, sáng/tối; cuộn và các bước gửi mã/đổi email/reset được kiểm tra bằng mock HTTP. [Sáng](mobile-recovery-light.png), [tối](mobile-recovery-dark.png). Đây là ảnh widget render, không phải ảnh chụp điện thoại vật lý.
- Giữ nhận diện và bố cục có sẵn, chỉ hoàn thiện trạng thái form; không vẽ lại giao diện hoặc đổi direction của Taste Skill. Script context Impeccable bị từ chối quyền thực thi; đọc trực tiếp các quy tắc harden và craft-floor để tiếp tục.

## Giới hạn vận hành

SMTP Gmail đã gửi được thư xác thực thật và tài khoản đã xác minh/đăng nhập thành công. Cấu hình SMTP vẫn do người dùng quản lý ngoài Git. Chưa nghiệm thu đặt lại mật khẩu với hộp thư thật hoặc SMTP của nhà cung cấp khác. Development không có SMTP_HOST tiếp tục chỉ trả mã trong API response, không gửi thư. Chính sách REQUIRE_EMAIL_VERIFICATION và tài khoản cũ được giữ nguyên. Chưa nghiệm thu auth trên thiết bị vật lý trong phiên này.

Forgot/resend gửi SMTP bất đồng bộ trong process và chỉ xác nhận tiếp nhận; chưa có khả năng bảo đảm gửi qua restart. Người dùng gửi lại thủ công, có giới hạn Redis. Đây là đánh đổi đã chọn cho phạm vi đủ chức năng, không phải bằng chứng bảo đảm giao thư.

## File chính

- API: auth.service.ts, DTO verify/reset và các kiểm thử auth.
- Web: CredentialRecoveryForm.vue, AuthPage.vue, auth.service.ts và kiểm thử form.
- Mobile: login_sheet.dart, credential_recovery_screen.dart và kiểm thử.
- Admin: LoginPage.vue, auth.service.ts và kiểm thử API công khai.
- Hướng dẫn: [Auth API](../../api/auth.md), [Email](../../api/email.md).
- Công cụ: [PostgreSQL cách ly](../../../tools/acceptance/auth-transactions-189.mjs), [preview cách ly](../../../tools/acceptance/auth-ui-preview-210.mjs).


## Nghiệm thu SMTP thật theo yêu cầu người dùng — 18/11/2026

- Người dùng cung cấp một tài khoản mới và cho phép giữ lại để tiếp tục test; cho phép đọc thư OTP LOCA trong hộp thư của mình. Không chép tên đăng nhập, mật khẩu hoặc OTP vào repository.
- Tài khoản đã tạo qua API: ID cfadeae1-09d2-4842-b3fe-db38fe45fb9b, role USER, HTTP 201, trạng thái PENDING_VERIFICATION. Đây là tài khoản kiểm thử được yêu cầu giữ lại, không phải dữ liệu tạm cần xóa.
- Đăng nhập trước xác thực trả 401, không cấp token. Chưa đăng nhập thành công hoặc đổi trạng thái bằng DB/mã development.
- SMTP kết nối tới Gmail nhưng đăng nhập bị từ chối, mã phản hồi 535; kiểm tra riêng thư LOCA trong hộp thư được phép chưa thấy thư mới.
- API phát triển đã được khởi động với yêu cầu xác minh email cho tiến trình. Không sửa hoặc đọc nội dung .env, không migration; chẩn đoán SMTP tạm chỉ thu nhóm lỗi và mã phản hồi, không in config, recipient, message hoặc OTP.
- Cần người dùng kiểm tra SMTP_USER và mật khẩu ứng dụng Google trong cấu hình riêng; sau khi lưu sẽ khởi động lại API, gửi lại mã, lấy mã từ email rồi xác thực và thử đăng nhập. Chưa nghiệm thu thành công toàn trình gửi mail thật.


### Kết quả sau khi người dùng cập nhật SMTP

- Người dùng xác nhận đã lưu cấu hình riêng; API được khởi động lại mà không đọc/in nội dung .env. Gmail chấp nhận gửi SMTP, thư xác thực LOCA đã xuất hiện trong đúng hộp thư được cho phép.
- Kết nối Gmail bảo vệ OTP bằng thông báo “one-time authentication code withheld”. Không dùng browser, mã development hoặc DB để vượt giới hạn này. Đã mở sẵn form xác thực thật; người dùng tự nhập mã và xác nhận thành công.
- Tài khoản ID cfadeae1-09d2-4842-b3fe-db38fe45fb9b đã chuyển ACTIVE, email_verified_at có giá trị. Đăng nhập bằng thông tin người dùng cung cấp trả 200/cấp token; GET /auth/me trả 200, đúng ID và tên hồ sơ.
- Đã đóng phiên test: logout trả 200 và access token vừa thu hồi bị GET /auth/me từ chối với 401. Giữ tài khoản USER, mật khẩu và hồ sơ để người dùng tiếp tục test; không tạo dịch vụ/dữ liệu nghiệp vụ khác.
- Gỡ preload chẩn đoán SMTP tạm và giữ API thông thường ở cổng 3000, với REQUIRE_EMAIL_VERIFICATION=true trong tiến trình. Web thật tại 127.0.0.1:5174 được giữ cho người dùng. Không migration, sửa .env, commit hoặc deploy.
- Phạm vi nghiệm thu thật đạt: đăng ký → chờ xác thực/chặn đăng nhập → gửi lại email qua Gmail → người dùng nhập OTP → ACTIVE/đăng nhập/đọc hồ sơ → đăng xuất/thu hồi phiên. Chưa thử reset mật khẩu với hộp thư thật hoặc auth trên điện thoại vật lý trong phiên này.

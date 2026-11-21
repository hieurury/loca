# Task189 — Củng cố LOCA, 2026-11-05

[Kế hoạch](../../architecture/stabilization-plan-189.md). Đây là bằng chứng phát triển/kiểm thử, không phải báo cáo luận văn hoặc xác nhận production-ready.

## Đã sửa và kiểm chứng

| Phạm vi | Source chính | Kết quả |
|---|---|---|
| Auth | auth.service/token.service/jwt.strategy trong apps/api/src/auth | Transaction đăng ký/đăng nhập/đổi/reset/xác thực, khóa theo user, rotation một lần, credentialVersion và giữ khóa Admin |
| Email/OTP | credential-mail.service, credential-rate.guard; apps/api/smtp.env.example | Nodemailer SMTP TLS/STARTTLS, giới hạn Redis, gửi lại mã, lỗi không lộ SMTP/OTP |
| Web auth | AuthPage, CredentialRecoveryForm, store/auth | Không tự login pending; xác thực/gửi lại/khôi phục; đổi mật khẩu xóa phiên cũ |
| Mobile | service_profile_screen, credential_recovery_screen, login_sheet, mobile_workspace | Form hồ sơ chung, giữ pending/menu/tuyến, không di chuyển ngầm; khôi phục/gửi lại mã; sheet tài khoản/quản lý cuộn được |
| Admin | tourism-import; npm test dùng shared Web runner | Retry auth giữ payload/key; concurrent refresh; CSV không cắt ô thừa, chặn header trống/trùng và nháy lỗi, JSON/GeoJSON validation |
| Booking | persistence/capacity-index, booking-store | Gom ACCEPTED theo service một lần; giữ occupancy cũ và không giải phóng capacity do COMPLETED |
| Du lịch | TourismCatalogPage, router, navbar, Home/TourismExplorer | Danh mục thẻ, tìm/lọc/phân trang, link chọn địa điểm trên map; hủy kết quả fetch cũ và ghi credit ảnh |

## Kiểm tra tự động

- API401/401 tests; build đạt. Các lỗi DB được chủ động tạo trong test GPS/rollback không phải lỗi runtime thực.
- Web214/214 tests; build/typecheck đạt. Có cảnh báo RouterLink trong renderer booking cũ; không có test thất bại. Build vẫn cảnh báo bundle Goong lớn/dynamic import không tách chunk.
- Admin24/24 checks (client API, phản hồi và nhập Du lịch qua runner Web); build đạt. Không gọi đây là độ bao phủ toàn Admin.
- Flutter49/49 tests; analyzer No issues; buildWeb đạt. Sau chỉnh cuối ẩn trường không có schema,4test profile/analyzer/buildWeb được chạy lại và đạt.
- PostgreSQL disposable: auth-transactions-189.mjs đạt concurrent rotation, rollback cấp token, thu hồi access/refresh, reset một lần, rollback password, từ chối snapshot password cũ, đếm5login sai đồng thời, reset mở khóa tạm và không mở khóa Admin. feedback-database-189.mjs đạt quyền, race/unique/idempotency, stale moderation và report→respond→decide→appeal→close. Schema fixture tối thiểu, không rehearsal migration production. Container tự xóa và đã báo dọn xong.
- smtp-189.mjs: Nodemailer thật gửi OTP qua TLS với CA tạm tới SMTP sink loopback. CA chỉ tin trong process con; đã dọn server/chứng chỉ, không gửi ra ngoài.
- Taste static lint hai component mới:0FAIL/0WARN. Browser CUA thay cho inspect.mjs; không ghi inspector tự động đã đạt.
- Git diff --check đạt. Không commit/push/merge/deploy, đọc/sửa .env hoặc migration DB chính. Dependency/lockfile chỉ bổ sung Nodemailer/types theo lựa chọn user.

## UI quan sát

- Danh mục fixture chỉ đọc5195: desktop1440/tablet768/mobile390, phân trang13địa điểm→trang2, filter còn6, empty và503/error, link sang đúng queryplace và nút Danh mục từ map quay về được. DOM390 không tràn ngang. Không coi dataset mẫu là địa điểm thật đã xác minh.
- [Ảnh Danh mục tablet](catalog-768.jpg). Đây là fixture, không DB thực.
- [Khôi phục Web390](recovery-direct-390.jpg): ảnh render CDP trực tiếp khớp DOM (form358px trong viewport390px). API screenshot thường từng trả ảnh co hẹp sai; các ảnh sai đã bỏ. Không nhập/gửi mật khẩu thật qua browser.
- [Form Mobile320tối](mobile-profile-320-dark.png): ảnh widget Flutter, font thật; chụp trước chỉnh cuối ẩn trường khi chưa chọn schema. Widget tests vẫn kiểm tra320/chữ1.3; không gọi đây là ảnh Android/iOS.
- Fixture map không có Goong config, nên chỉ xác nhận route/query và quay lại; không coi là đã flyTo/hiển thị marker thật. Instance map được giữ bằng KeepAlive hiện có, chưa nghiệm thu lại Goong thật trong Task189.

## Đo CPU capacity

[Bản đo](capacity-benchmark.json):500services/20.000requests,5rounds, kết quả trước/sau bằng nhau. Lần đầu khoảng130,83ms→0,545ms; bản đo lưu lại khoảng211,01ms→0,695ms khi chạy cùng các checks khác. Không dùng tỉ lệ này để tuyên bố cải thiện API/DB hoặc tải production. Khóa booking toàn cục và đọc toàn bộ lịch sử còn nguyên; cần bài đo tải/cạnh tranh trước khi thay đổi riêng.

## Phần chưa hoàn tất

1. Cấu hình SMTP thật và nghiệm thu hộp nhận do user quản lý: [hướng dẫn](../../api/email.md). Không nhận credential qua chat. SMTP không có outbox bền vững; gửi lỗi cần gửi lại.
2. Rehearsal migration/DB phản hồi đầy đủ và E2E hai vai trên API/Goong thực. Chưa áp schema đang chờ trên DB hiện hành.
3. GPS/quyền/chuyển nền trên thiết bị Android/iOS và E2E Web↔Mobile. Form Mobile mới chỉ sửa trường chung; editor menu/ảnh/tuyến đầy đủ vẫn chưa đồng bộ Web.
4. Đo tải booking toàn hệ thống, phân trang/retention lịch sử và thay khóa toàn cục. Không tự thay cơ chế khóa khi mới có benchmark CPU.
5. Nghiệm thu dữ liệu Du lịch thật và XLSX/import đầy đủ; source CSV/JSON và UI Danh mục đã được kiểm tra cách ly.

Task189 tiếp tục Đang làm do các mục này, không tuyên bố toàn bộ6đợt hoặc sản phẩm hoàn tất.

## Hiệu chỉnh cuối khi dọn preview

Browser fixture phát hiện v-show trên ServiceConnectionPanel/MapPreorderPanel có fragment root nên Vue bỏ qua directive. Home đã chuyển v-show sang div bao ngoài, giữ các component mounted và refs/state, không đổi nghiệp vụ hoặc dữ liệu. Build và64test booking/delivery được chạy lại sau sửa.

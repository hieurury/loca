# Kiểm chứng báo cáo, đánh giá và Admin — Task180

## Phạm vi bằng chứng

Đây là kiểm chứng source và giao diện bằng dữ liệu fixture có nhãn, không phải nghiệp vụ trên database thật. Browser đăng nhập Admin hiện hành trả Failed to fetch do backend không truy cập được. Không dùng kết quả fixture để kết luận đã áp schema hoặc chức năng đã hoạt động trên dữ liệu thật.

Fixture được chạy từ `tools/acceptance/feedback-ui-fixture-180.mjs` trên loopback riêng (Admin5194/Web5193), chặn toàn bộ fetch backend, dùng định danh và token giả chỉ trong origin thử. Mọi thao tác ghi trong browser chỉ sửa mảng fixture trong bộ nhớ; không tạo khiếu nại, đánh giá hay đổi quyền thật. Không có thông tin đăng nhập thực trong script.

## Quan sát browser

- Admin1440/768/390: font Be Vietnam Pro, palette Web; không tràn ngang ở các viewport được đo. Điều hướng desktop và menu mobile, hàng đợi/chi tiết trên mobile chuyển riêng.
- Báo cáo: mở đúng tên dịch vụ/hai bên/phiên, bằng chứng và giải trình; ghi quyết định có lý do, trạng thái đổi DECIDED và có lịch sử. Dữ liệu giả, không suy ra quyền/transaction API đã đạt.
- Đánh giá: Admin nhập lý do mới được ẩn, sau thao tác có trạng thái Đã ẩn và lịch sử kiểm duyệt.
- Cấu hình: vào Loại hình→Sửa→Tắt quyền, modal yêu cầu lý do, có focus vào textarea; kết quả fixture đổi thành Bật quyền. Không thay cấu hình thật.
- Web: phiên chưa hoàn tất bị khóa nút đánh giá nhưng vẫn có thể báo cáo; phiên hoàn tất cho gửi nhận xét, sau gửi đánh giá chuyển thành không thể gửi lại. Gửi báo cáo với bằng chứng tùy chọn xuất hiện trong danh sách theo dõi. Sáng/tối được quan sát ở hai app; Web390 không tràn ngang.
- Không kiểm chứng GPS/điện thoại vật lý, Flutter, unique/rollback/race PostgreSQL, thông báo ngoài ứng dụng hoặc backend thật trong lượt này.

## Ảnh

- [Admin desktop](admin-report-desktop.jpg)
- [Admin tablet](admin-report-tablet.jpg)
- [Admin mobile](admin-report-mobile.jpg)
- [Cấu hình chức năng](admin-module-configuration.jpg)
- [Phản hồi Web mobile](web-feedback-mobile.jpg)

Ảnh Web chụp trước lượt rút gọn nhãn đầu trang; quy tắc form và trạng thái không đổi. Dòng đánh dấu fixture ở mép ảnh giúp phân biệt với dữ liệu thật.

## Kiểm tra tự động

Kết quả cuối và bộ test cập nhật tại [Task180](../../../task/TASK_18.md). Test DB trong các suite mới dùng persistence mock để xác minh quyền, payload, lệnh khóa, stale state và rollback contract; không chứng minh PostgreSQL thực thi đúng các thuộc tính cạnh tranh.

Taste: static lint ba màn phản hồi mới đạt 0 FAIL/0 WARN. Khi gộp bảy màn/shell, có 0 FAIL/1 WARN vì dấu gạch biểu thị dữ liệu thiếu; giữ dấu này theo quy tắc trạng thái dữ liệu của app-screen, không thay bằng số0. Browser QA thực hiện qua CUA; chưa chạy bộ chấm điểm tự động `inspect.mjs`. Kiểm tra trực quan ba kích thước và đo DOM được ghi riêng, không coi như inspector đã đạt.

- Quản trị tài khoản: đã mở form USER fixture và hộp xác nhận đổi vai trò, hiển thị rõ tên/email giả, quyền ADMIN và lý do. Không bấm xác nhận cấp quyền hoặc xóa. [Ảnh hộp xác nhận](admin-account-confirmation.jpg).

Kết quả cuối: API372/372 tests (26files), Web192/192 (31files), API/Web/Admin build đạt. Admin typecheck/diff check đạt. Không có migration thực thi hoặc dữ liệu thật bị sửa.

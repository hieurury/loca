# Nghiệm thu Sửa chữa & Cứu hộ — Task215

Ngày 20/11/2026. Hoàn thành phạm vi mã nguồn và dữ liệu phát triển; chưa cài/nghiệm thu thiết bị thật vì ADB không có thiết bị.

## Dữ liệu và định nghĩa

Kiểm kê tất cả schema ứng dụng, các cột deleted_at/deleted/archive, trạng thái và 78 FK. Hai bảng có deleted_at là users/services, đều 0 bản ghi xóa mềm. Không có danh mục, loại hình, module hoặc danh mục du lịch inactive. Ba địa điểm du lịch PUBLISHED. Sáu dịch vụ ngoại tuyến là dữ liệu hợp lệ, không đồng nhất với xóa mềm. Không có orphan service/type/category trong JSON booking. Không có đối tượng thuộc phạm vi purge để xóa; giữ nguyên lịch sử/audit/backup.

Gỡ preset và metadata các nhóm lỗi thời khỏi catalog Web/Admin; thay bootstrap seed bằng ba danh mục hiện hành cùng danh mục mới. Gỡ helper đăng ký vận tải gộp và test cũ. Flutter bỏ enum danh mục/fallback tĩnh cũ, lấy taxonomy đang hoạt động từ API. Migration/tài liệu lịch sử được giữ làm bằng chứng, không dùng làm quyền runtime.

DML thêm Sửa chữa & Cứu hộ, sáu loại hình (gia dụng; điện lạnh/điều hòa; điện nước; sửa/bảo dưỡng xe; vá lốp lưu động; cứu hộ phương tiện), module technical_assistance và sáu liên kết cấp quyền. Đã rehearsal ROLLBACK rồi apply transaction và ghi một audit Admin. Không schema migration, không tự bật module cho dịch vụ hoặc tạo account/profile demo.

Cuối: 13 users ACTIVE, 12 services, 13 booking.requests giữ nguyên; bốn danh mục/19 loại hình; 0 users/services xóa mềm; 0 taxonomy inactive. Không đọc/sửa .env hoặc đưa credential vào bằng chứng.

## Mã nguồn và nghiệp vụ

| Phần | File chính | Kết quả |
| --- | --- | --- |
| Catalog | packages/service-catalog/src/index.ts; apps/api/src/database/seeds/seed_categories.sql; seed_repair_assistance.sql | Chỉ preset hiện hành; API sở hữu taxonomy/quyền |
| API | service-requests/domain/booking.ts; booking.service.ts; persistence/booking-store.ts; services.service.ts | ASSISTANCE do server suy ra; một điểm hỗ trợ; quyền, sức chứa và hạn chế đúng module |
| Web | ServiceConnectionPanel.vue; ConnectionNavigation.vue; PublicRequestSession.vue; RegisterServicePage.vue | Nhãn Người hỗ trợ/Điểm đến hỗ trợ; mô tả bắt buộc; Direct/Public; hồ sơ generic phù hợp |
| Admin | ServiceDetailPage.vue; BookingControlPage.vue; admin.service.ts | Gán module hỗ trợ, duyệt sức chứa, nhãn quản lý phù hợp |
| Flutter | service_catalog.dart; category_sheet.dart; mobile_workspace.dart; service_profile_screen.dart; connection_sheet.dart | Taxonomy API, nhóm đăng ký Ăn uống khớp Web, form một điểm; giữ Flutter và nhận diện LOCA |
| Android/thông báo | notification_channels.xml; public-request-notices.ts; booking-alerts.ts | Yêu cầu dịch vụ mới; Người hỗ trợ đã đến chỗ khách |

ASSISTANCE dùng trường pickup làm điểm gặp chung trong kho hiện hành; UI gọi Điểm đến hỗ trợ (chỗ khách). destination phải rỗng. Nội dung sự cố tối đa 1.000 ký tự, bắt buộc. Hai bên xác nhận gặp nhau; không coi kết thúc kết nối là nghiệm thu sửa chữa/bảo hành.

Sức chứa tối đa đọc từ hồ sơ đã duyệt, occupied hỗ trợ lưu trong config_data của service_module_configs, giữ qua đọc lại DB. Direct giữ chỗ sau hai xác nhận đến khi provider ready; Public giải phóng khi hai phía kết thúc, cùng quy tắc luồng tương ứng hiện hành. Chế tài được tách theo module.

## Kiểm chứng

- 207 API tests / 19 file đạt: services, booking, discovery, progress, module/taxonomy. HTTP test server cần quyền localhost; chạy có quyền đạt đầy đủ.
- 308 Web tests / 45 file đạt; cập nhật assertion cũ để giữ chỉ đường cho owner FIXED theo Task212.
- 154 Flutter tests đạt; analyzer phần Mobile chịu tác động và test mới sạch. Test mới gửi yêu cầu công khai chỉ một điểm, không destination, và chọn danh mục từ dữ liệu API.
- API/Web/Admin build đạt; Vite còn cảnh báo chunk lớn/dynamic import có sẵn. APK debug arm64 versionCode2015 build đạt và đã kiểm tra manifest. Artifact riêng: /tmp/loca-task215-arm64.apk. SHA256: 1ac802faf30a3ed5549613f810c03219ba1287ba16f78b6e8adefffcf77c662a.
- tools/acceptance/technical-assistance-215.mjs: 8 kiểm tra BookingService/BookingStore thật qua PostgreSQL, một transaction ROLLBACK. Direct accept/hai xác nhận/occupied bền vững/ready; Public offer/select/ARRIVED/hai xác nhận. Trước/sau không thêm account hoặc dữ liệu test bền vững.
- HTTP /services/categories trả bốn nhóm, sáu loại mới, profileKind generic. HTTP /services/types xác nhận thứ tự Ăn uống → Di chuyển → Vận chuyển → Sửa chữa & Cứu hộ, sáu loại hỗ trợ. Browser Web hiển thị bốn lựa chọn đúng. Không đăng nhập thay người dùng hoặc thu hồi phiên điện thoại.

Ảnh Web là giao diện thật đọc API; ảnh Mobile là widget render390×844 với API giả lập cách ly, không phải ảnh thiết bị.

![Danh mục Web](web-catalog.png)

![Form hỗ trợ Mobile](mobile-form.png)

## Giới hạn

Chưa nghiệm thu hai vai trò thật với hồ sơ sửa chữa đã đăng ký, GPS di chuyển hoặc push trên APK2015. Không tự tạo demo để lấp dữ liệu mới. Cần cài APK khi có thiết bị rồi kiểm tra bằng tài khoản hiện có. Không commit/push/deploy production.

[Thiết kế](../../architecture/repair-assistance-215.md). SRS/Functional Specifications/Class Dictionary đã bổ sung nghiệp vụ. Không thêm lớp hoặc quan hệ nên giữ cấu trúc sơ đồ lớp hiện hành.

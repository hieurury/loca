# Sửa chữa & Cứu hộ — Task215

Ngày 20/11/2026. Phạm vi được người dùng duyệt: kiểm kê/xóa hẳn đối tượng xóa mềm và định nghĩa cũ; bổ sung sửa chữa/cứu hộ có luồng giống đặt xe với duy nhất điểm đến hỗ trợ; đồng bộ danh mục và dữ liệu Mobile với Web.

## Kiểm kê trước thay đổi

DB phát triển: 13 USER ACTIVE, 12 dịch vụ; users.deleted_at/services.deleted_at đều 0. Không danh mục, loại hình, module hoặc danh mục du lịch inactive. Ba danh mục hiện hành: Ăn uống (5 loại), Di chuyển (5), Vận chuyển (3). Có 78 FK; không có đối tượng xóa mềm để purge, không xóa lịch sử hay đổi tác giả. HIDDEN du lịch là trạng thái xuất bản, không phải xóa mềm.

Preset dùng chung/seed còn 9 nhóm cũ và danh mục vận tải gộp đã bỏ. Chỉ gỡ định nghĩa runtime/bootstrap lỗi thời; tài liệu/migration lịch sử và backup được giữ để đối chiếu. Không chạy seed tài khoản.

## Thiết kế

- Danh mục Sửa chữa & Cứu hộ, mã sua-chua-cuu-ho; sáu loại: gia dụng, điện lạnh/điều hòa, điện nước, sửa/bảo dưỡng xe, vá lốp lưu động, cứu hộ phương tiện. Không tái tạo bốn loại sửa chữa cũ.
- Module technical_assistance độc lập ride_hailing/delivery. Dùng chung transaction, request/offer/booking, khả năng tiếp nhận, thông báo và chia sẻ vị trí đặt xe; không tạo subsystem ghép nối khác.
- Request JSON ghi requestKind=ASSISTANCE do server suy ra, client không cấp quyền bằng discriminator. pickup là điểm gặp dùng chung trong kho hiện hành; UI luôn gọi Điểm đến hỗ trợ (chỗ khách). destination phải rỗng với ASSISTANCE. Không yêu cầu nhập điểm xuất phát của khách; tuyến của người hỗ trợ từ vị trí dịch vụ tới điểm gặp.
- Gửi trực tiếp hoặc công khai theo danh mục; nội dung sự cố bắt buộc. Hai phía xác nhận gặp nhau; direct giữ BUSY tới khi provider chủ động sẵn sàng, cùng quy tắc đặt xe. Sức chứa tối đa đọc từ hồ sơ được duyệt; danh sách occupied của hỗ trợ lưu trong config_data của service_module_configs hiện có, giữ qua restart. Không mở rộng bảng capacity chỉ dành ride_hailing. Không diễn giải thành sửa xong/bảo hành/thanh toán.
- Mẫu generic giữ chuyên môn tự mô tả, lịch/ngôn ngữ/lưu ý và capacity duyệt cùng hồ sơ; không ép dữ liệu phương tiện vào hồ sơ sửa chữa.
- Mobile lấy taxonomy đang hoạt động từ API như Web, không dùng enum tĩnh để tạo danh mục; tên/loại hình/khả năng do API quyết định.

## UI và kiểm chứng

Giữ Flutter, layout bản đồ và nhận diện LOCA hiện có. Người dùng tìm hỗ trợ quanh vị trí, xem chuyên môn và gửi sự cố; provider tiếp nhận/đến chỗ khách. Dùng nhãn Người hỗ trợ, Điểm đến hỗ trợ, Nhận yêu cầu hỗ trợ, không Tài xế/Điểm đón. Danh sách rỗng và lỗi tải taxonomy phải thật, không tạo fallback 9 nhóm cũ.

Kiểm thử API: quyền module, direct/public, từ chối hai điểm, race/capacity, idempotency, progress, kết thúc/ACL. Web: đăng ký/nhãn/điểm và hồi quy. Flutter: taxonomy API/nhãn/chọn một điểm/chi tiết, analyzer và ảnh thiết bị nếu có. Dữ liệu mới chỉ là taxonomy/module; không thêm tài khoản/demo, không chỉnh lịch sử. Thay đổi DB bằng transaction DML có kiểm kê/rehearsal, không schema migration.

## Kết quả

Đã áp taxonomy/module mới sau rehearsal rollback, không schema migration. API/Web/Admin/Flutter đã nối cùng semantics và kiểm thử. 207 API/308 Web/154 Flutter và 8 kiểm tra PostgreSQL rollback đạt; analyzer sạch, builds đạt. APK2015 đã build; chưa cài/kiểm tra thiết bị thật. API getServiceTypes sắp xếp theo danh mục trước loại hình để Mobile giữ thứ tự như Web. [Bằng chứng và giới hạn](../reviews/repair-assistance-215/README.md).

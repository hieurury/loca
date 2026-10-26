# Cấu hình độc lập Ăn uống / Di chuyển

2026-10-26, Task153. Hoàn thành phạm vi cải tiến Web/API/Admin development.

## Thiết kế và dữ liệu

Giữ style LOCA/Taste app-screen accent-ladder và Be Vietnam Pro. Câu hỏi chính của form: dịch vụ phục vụ gì, vào lúc nào, khách cần biết gì trước khi liên hệ? Menu là đối tượng chính của Ăn uống; phương tiện và đơn vị giá là đối tượng riêng của Di chuyển. Không thêm dashboard, module giao dịch hoặc thay mobile.

- Ăn uống: thêm/xóa món; tên, giá VND tùy chọn, mô tả ngắn và tải ảnh JPG/PNG/WebP≤5MB. Không ảnh hoặc ảnh lỗi dùng icon UtensilsCrossed. Món không giá ghi Liên hệ giá. Hình thức tại chỗ/mang đi là nút chọn nhiều.
- Lịch: chọn ngày trong tuần và một khung giờ chung, hỗ trợ qua đêm; xóa lịch nếu chưa cố định. Ngôn ngữ chọn nhiều trong10lựa chọn, lưu ý nhập text.
- Di chuyển: component riêng chọn loại phương tiện, mô tả, số khách, khu vực; khoảng giá với đơn vị lượt/km/giờ/ngày. Không có menu/diningOptions.
- Preview/customer/admin cùng trình bày lịch/ngôn ngữ/menu/giá và icon mặc định. Ảnh tương đối được quy về API origin, không nhầm origin Web/Admin; upload đang chạy chặn chuyển bước.
- SchemaVersion2 trong connection_details thuộc SERVICE_PROFILE; whitelist lồng nhau/giới hạn số món/giá/giờ/ngôn ngữ/URL. V1 còn nhận/đọc được. Khi mở sửa v1, nội dung cũ được chuyển sang món hoặc lưu ý, không đoán lịch từ text; long highlights chia phần tối đa500ký tự. Ghi chú ghép dài cần người gửi rút gọn, không tự cắt mất.

Không cần bảng mới: menu chưa có vòng đời/đặt món/tồn kho hoặc tra cứu độc lập, cần đi cùng snapshot kiểm duyệt. Form và validator tách theo danh mục; control lịch/ngôn ngữ dùng chung. Sơ đồ giữ thuộc tính JSON hiện có, không thêm lớp/quan hệ/migration. Xem [quyết định](../../architecture/local-connection-pilot.md).

## Kiểm chứng

- Build API/Web/Admin đạt;73API tests/4files và105Web tests/12files đạt. Bao gồm v1 compatibility, v2 validation/cross-category, ngày/giờ/menu/ảnh/ngôn ngữ, per-item price0, icon/khônggiá, chuyển dữ liệu cũ và public/pending/moderation regression.
- 19kiểm tra HTTP trên DB development đạt:3vai trò login, uploadPNG và fetchảnh, lưu cấu hình v2 cả2nhóm, bản cũ còn công khai khi pending, admin nhận cấu trúc, lưu URL ảnh vào draft, duyệt công bố, không nhận trường danh mục khác. Chỉ sửa hai hồ sơ [Mẫu đánh giá152]; menu demo cuối dùng icon mặc định, giá35.000/40.000/khôngniêmyết. Phiên API test đã logout.
- CUA thực: thêm món/nhậpgiá/thêm-xóamón2, chọn hình thức/ngày/giờ/ngôn ngữ, chuyển loại sang Di chuyển không còn menu/dữ liệu nhóm cũ, chọn Xe máy/đơnvịkm. Desktop1440, tablet768 và390px không tràn ngang (body375≤viewport390). Ảnh: [menu](food-menu.png), [controls](food-controls.png), [mobile](food-mobile.png), [tablet](food-tablet.png), [Di chuyển](transport-tablet.png).
- Admin đã mở phiên bảnv5, thấy menu3món/icon/ngày/giờ; customer mở marker→chi tiết, thấy cùng dữ liệu đã duyệt. Ảnh [admin](admin-menu.png), [customer](customer-menu.png).
- Diff check đạt. Inspector CLI chưa có Chrome hệ thống như Task151; dùng CUA screenshots/DOM thay thế. Cảnh báo bundle lớn hiện có, không mở rộng refactor.

## Giới hạn

Upload ảnh được nghiệm thu qua HTTP thật, chưa chọn file bằng picker trình duyệt. Gửi/duyệt dữ liệu mới nghiệm thu API; browser kiểm tra form tương tác và dữ liệu admin/customer, chưa bấm toàn bộ chuỗi gửi→duyệt trên UI. Không chạy production/mobile/GPSvật lý, không migration/commit/push. Người dùng có thể tiếp tục đánh giá hai mẫu hiện hành trên Web/Admin.

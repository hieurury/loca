# Thử nghiệm kết nối địa phương: Di chuyển và Ăn uống

Task152, 2026-10-26. Phạm vi Web/API/Admin, mobile vẫn tạm dừng.

## Phân tích và quyết định

Dữ liệu riêng hiện chưa được lưu theo phiên bản kiểm duyệt; serviceConfig trong form không đủ để làm hồ sơ công khai. Thêm connection_details JSONB vào service_profiles, không nhét metadata vào description, không đổi module booking/capacity. JSON có schemaVersion1, group transport|food, phương thức kết nối contact (gọi/liên hệ), ngôn ngữ, giờ phục vụ, khoảng giá, đơn vị giá và lưu ý; transport có vehicle/seats/serviceArea, food có highlights/diningOptions. Các trường tùy chọn rỗng không hiển thị; server giới hạn/validate/whitelist theo category lấy từ DB, không tin group client.

Đăng ký chọn category/type trước, form có thông tin chung và phần chuyên biệt; loại đã live không đổi âm thầm qua chỉnh profile. Bản công khai chỉ đọc connection_details của published profile; owner tải pending để sửa tiếp; admin xem từng phiên bản rồi duyệt/từ chối theo luồng cũ. Lịch sử hồ sơ bao gồm phần cấu hình này. Không tự bật ride_hailing/order_food/delivery từ nội dung hồ sơ.

Hai nhóm thử nghiệm dùng taxonomy DB hiện có; không đổi ID/slug hoặc xóa danh mục khác. Danh mục Di chuyển có các loại phương tiện hiện có; Ăn uống có quán ăn/cafe/hàng rong theo nguồn type thật. Không tạo đơn hàng/giỏ hàng, tồn chỗ, thanh toán hoặc vòng đời chuyến đi. Thông tin giá chỉ tham khảo; customer gọi/chỉ đường và luồng kết nối hiện hành nếu module được quản trị cấp.

## Schema và triển khai

Migration additive tại apps/api/src/database/migrations/20261026_connection_details.sql; synchronize=false. Chỉ thực thi sau khi người dùng phê duyệt migration DB dev. Cần kiểm tra cột/tables bằng metadata trước thực thi, không mở/in .env. Không sửa DB tài khoản/dịch vụ cũ để tạo demo. Trước approve: hoàn thiện source/tests/build để thay đổi review được. Nếu chưa được phép, giữ DB và báo giới hạn runtime.

Khôi phục application riêng diff task, giữ cột/dữ liệu đã phát sinh, không tự DROP/reset. Rủi ro chính là lộ pending hoặc mất metadata qua edit; kiểm bằng regression public/owner/admin/version và input validation. Không thay policy ACL hiện hành.

## Task153 — cấu hình riêng từng danh mục

Ăn uống chuyển sang menu gồm tên, giá VND tùy chọn, ảnh upload tùy chọn (icon mặc định), mô tả ngắn; hình thức phục vụ dạng nhiều nút chọn. Lịch là các thứ trong tuần và một cặp giờ chung, hỗ trợ qua đêm bằng giờ kết thúc nhỏ hơn giờ bắt đầu. Ngôn ngữ chọn từ danh sách. Di chuyển có form riêng: loại phương tiện, số khách, khu vực và cách tính giá riêng; dùng chung control lịch/ngôn ngữ nhưng không dùng dữ liệu menu.

Không thêm bảng: các mục menu chưa có vòng đời, tồn kho, đặt món hoặc truy vấn độc lập; toàn bộ là snapshot của SERVICE_PROFILE. SchemaVersion2 phân biệt cấu trúc mới; API còn đọc/nhận version1 cho dữ liệu cũ. Không cần migration hay đổi số lớp/quan hệ. Nếu về sau có menu dùng chung nhiều hồ sơ, quản lý món độc lập hoặc tìm kiếm theo món thì phân tích bảng riêng lúc đó. API whitelist cấu trúc lồng nhau, giới hạn số món/ảnh/giá/giờ và không cấp quyền module. Customer/admin/preview dùng cùng trình bày dữ liệu; tất cả thay đổi vẫn kiểm duyệt theo phiên bản.

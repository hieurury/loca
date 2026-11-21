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

## Task154 — khu vực Di chuyển bằng tuyến thực

2026-10-27: hai tab manual/route. Người gửi chọn tối đa8điểm theo thứ tự, gọi Directions từng chặng bike/car và chỉ vẽ LineString API trả về. Đổi điểm/phương tiện làm tuyến cũ mất hiệu lực; có nút dựng lại/xóađiểm cuối/xóatuyến. Không fallback đường thẳng. Route thuộc snapshot connection_details transport, không thêm bảng/migration. Server bỏ geometry client và dựng lại từng chặng qua MapService/cache hiện có trước lưu; giới hạn điểm/độdài/geometry. Customer/admin xem tuyến đã duyệt trong bản đồ read-only. Không dùng GPS cá nhân mặc định, không geolocation tự động, không đổi quy trình nhận chuyến. Upstream429/error giữ draft, chặn gửi tuyến chưa dựng; có thể chuyển nhập tay.

Task154 bổ sung: editor tự tính sau thay đổi điểm/phương tiện, debounce200ms; kết quả stale bị loại qua generation, chặng cùng input được dùng lại qua promise cache giới hạn32. Không fit camera tự động sau mỗi lần chọn để tránh map nhảy. Lỗi API có nút thử tính lại; không geometry giả.

## Task155 — nhóm đăng ký Ăn uống rộng

Trang đăng ký gom các type hiện có thành4lựa chọn rộng (Quán ăn, Quán nhậu, Quán nước, Tiệm bánh & đồ ăn vặt). Giữ UUID/slug DB và hồ sơ cũ; Quán ăn dùng type quan-com làm đại diện, tiem-bun-pho không là lựa chọn mới riêng nhưng hồ sơ cũ vẫn sửa được. Đây là nhóm trình bày trong đăng ký, không xóa/di chuyển dịch vụ hoặc đổi quyền/module/typeID. Ô businessType mô tả tự do≤200ký tự, lưu trong food snapshotv2 và duyệt cùng profile; không mở danh mục mới hoặc dữ liệu taxonomy theo text. Không migration. Nếu cần đổi taxonomy vật lý/lọc tìm theo nhóm xuyên sản phẩm, đó là thay đổi dữ liệu riêng cần phân tích trước.

Task155 bổ sung Di chuyển: ba nhóm đăng ký dùng xe-om, shipper-giao-hang, thue-xe-may-oto làm đại diện. taxi-xe-hop và xe-tai-chuyen-nha giữ nguyên trong DB/hồ sơ cũ. businessType là trường chung của snapshotv2 food/transport, tối đa200ký tự; API whitelist/trim, customer/admin dùng cùng hàng hiển thị. Không đổi taxonomy vật lý/quyền/module, không migration.

## Task156 — tách danh mục hành khách và hàng hóa

Thay quyết định nhóm đăng ký Task155: hai category mới di-chuyen/van-tai, 5/3type mới có slug riêng để không thay category/typeID của hồ sơ đang tồn tại. Giữ di-chuyen-van-tai cho legacy/edit; ẩn khỏi đăng ký mới. Snapshot vẫn group transport, API chấp nhận cả3category và whitelist phương tiện mới. Vận tải ẩn số khách; tàu thuyền không gửi route đường bộ. Customer/admin metadata đồng bộ. Không bật module hoặc transactional workflow.

Migration additive 20261027_split_mobility_freight.sql INSERT ON CONFLICT DO NOTHING hai category/tám type, không ALTER, DELETE, UPDATE hồ sơ/type cũ. Đã áp dụng DB development ngày 2026-10-27 theo phép người dùng: thêm2category/8type; checksum toàn bộ services/service_profiles và số service_type_modules trước/sau giống nhau. Giữ bảng/lớp/quan hệ hiện tại. Rollback application giữ dữ liệu đã thêm, không tự xóa. Fresh setup cần áp dụng migration sau seed legacy. Chưa tự chuyển dịch vụ cũ sang nhóm mới; đó là phạm vi cần đánh giá dữ liệu riêng.

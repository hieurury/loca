# Kiểm chứng refactor bản đồ

Navigation hiện hành: Bản đồ / Danh mục. Danh mục dạng card chưa triển khai, tạm disabled. Bản đồ mặc định both; chọn Cả hai / Danh mục / Dịch vụ trong bộ lọc bên dưới. Mỗi lớp riêng có bộ lọc phù hợp. Không tạo map mới khi chuyển lớp; Home/KeepAlive giữ workspace.

- Web build/typecheck và168/168tests đạt. API245/245tests đạt sau chạy ngoài sandbox vì HTTP tests cần listen.
- Browser thật5173/API3000/loca_db: chuyển ba lớp cùng data-map-instance, dịch vụ hidden khi chọn Danh mục, bộ lọc tương ứng xuất hiện. Desktop và390px không tràn ngang. Ảnh map-navigation.png và map-navigation-mobile.png là giao diện hiện hành.
- map-lifecycle.json ghi12toggle/1canvas/0config vàtile-style requests của lần QA trước thay nhãn navigation; không lấy đó làm bằng chứng đo network mới sau đổi nhãn.
- Ba điểm thật có ảnh; photos.json lưu tác giả/giấy phép và photo-receipt.json ghi cập nhật. Chi tiết đã bỏ nguồn/geocode trong nội dung giới thiệu, giữ ghi công ảnh theo quyền sử dụng.
- Các file chính: HomePage, MapTopNavbar, GoongMap, TourismExplorer, TourismPlaceDetail, map-workspace, map.service và shared-map-workspace.md.

Chưa hồi quy toàn bộ đặt xe/đặt trước/GPS vật lý trong lượt thay navigation. Không thay schema, không triển khai trang card hoặc deploy server khác. Style/theme và pan vẫn có thể tải nền theo hành động thực tế; tối ưu không có nghĩa là không bao giờ tải tile.

- Hiệu chỉnh tiếp theo user: bộ lọc gộp một hàng, trái Du lịch / Dịch vụ / Cả hai; phải cuộn ngang các bộ lọc riêng. Tourism dùng Teleport vào host cùng hàng, không overlay hàng riêng. Cả hai cho phép hai nhóm lọc. Web build/typecheck đạt, browser cùng mapID,390px không tràn body. Ảnh filter-row-services.png.

Cập nhật172: dùng bốn danh mục và nút icon, bỏ place_kind qua migration đã được duyệt; xem category-migration-receipt.json và tourism-category-buttons.png. HTTPthật Di tích2/Văn hóa1/Khu du lịch0/Sinh thái0. Web168tests/tourism32tests/build3app đạt.

- Điều chỉnh UI tiếp theo: khi chọn Cả hai, hai custom list Danh mục du lịch / Danh mục dịch vụ thay hai hàng nút; chọn riêng vẫn giữ nút icon. Component MapCategorySelect dùng chung, chọn độc lập, có Tất cả, đóng ngoài/Escape, điều hướng phím. Build/typecheck đạt; browser đã chọn Di tích lịch sử và Ăn uống độc lập, ảnh combined-custom-lists.png. Không DB/API changes.

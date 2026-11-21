# Mobile map workspace

Task147: đưa luồng bản đồ Web đã được duyệt vào Flutter, không thay đổi nghiệp vụ/API/database.

- MapLibre/Goong native dùng lại widget bản đồ, theme và catalog hiện có.
- Session API riêng: access/refresh token chỉ trong bộ nhớ, tự refresh khi401; không đóng gói tài khoản hoặc mật khẩu trong APK. Khởi động lại cần đăng nhập.
- Workspace giữ vị trí GPS thật, request snapshot và tuyến Goong; sheet thay sidebar trên điện thoại. Chỉ gửi GPS trong phiên accepted khi người dùng bật chia sẻ; không tự mô phỏng chuyển động.
- Public request dùng snapshot ACL/radar của server, provider chủ động pick. Direct có tiếp nhận/từ chối kèm lý do; pending cancel không cần lý do, accepted cancel cần lý do, hai bên xác nhận gặp nhau.
- Poll snapshot tuần tự khi foreground, dừng khi background; giữ tuyến trong lúc gửi/chờ, không gọi Directions theo mỗi lần poll. Lỗi mạng không coi là kết thúc booking.
- Development: API_BASE_URL qua dart-define, ADB reverse3000 nối localhost của điện thoại với API máy phát triển; không cấu hình LAN cố định cho production.
- Kiểm tra: Flutter analyze/tests, build debug APK, cài/khởi chạy Redmi Note8Pro. Phân biệt kiểm tra tự động và nghiệm thu hai phía/GPS thực.

## Phạm vi bản native đầu tiên

- Đã triển khai: map native/search/category/radar, đăng nhập/refresh/logout, xem tài khoản, Direct/Public catalog/form/5–10–15phút, provider pick/offer/rút đề nghị, khách chọn, reject có lý do, cancel pending trực tiếp/accepted có lý do, edit public, hai xác nhận và GPS riêng accepted. Owner có activity, booking/capacity theo trần server và chia sẻ GPS dịch vụ độc lập.
- Tuyến Goong vẽ trước Direct, giữ qua gửi/chờ và xem lại request. Thông số dựa trên response Directions; chưa có turn-by-turn GPS/reroute. Marker đứng/di chuyển và peer riêng từ snapshot; địa chỉ mobile reverse khi chọn hoặc điểm thay đổi, cache theo ô tọa độ.
- Session chỉ memory, chưa secure persistent storage. Public không phát toast/notification tới provider. Polling foreground thay WebSocket native trong đợt đầu; Android background notifications chưa có.
- Chưa chuyển hồ sơ đăng ký/chỉnh sửa/upload ảnh và các màn hình ngoài map. Đây là bản native đợt đầu, không phải tuyên bố toàn bộ Web parity.

## Căn khung chỉ đường — Task191

`_drawRoute` đưa tọa độ xuất phát/đích thực vào camera cùng geometry Directions; không chỉ fit các điểm đã snap lên đường. `route_camera.dart` tính vùng bản đồ còn trống theo SafeArea và sheet52% ở điện thoại, hoặc phần bên trái panel392px khi layout rộng. Camera fit và căn giữa theo toàn bộ painted bounds: đường, chấm xuất phát, marker và nhãn dịch vụ (dự phòng cho kích thước native), thay vì chỉ tọa độ pin. Giữ bearing/tilt0, animate450ms; cho zoom xuống0 để tuyến xa không bị ép zoom tối thiểu4.

Camera tuyến nhớ lần fit gần nhất và tự fit lại sau khi viewport/SafeArea ổn định200ms; thao tác pan/zoom thông thường không tự giật về. Radar vẫn dùng fit bounds không có marker-footprint và các inset riêng. Không thay đường đi, vị trí fixture/GPS hoặc dữ liệu dịch vụ.

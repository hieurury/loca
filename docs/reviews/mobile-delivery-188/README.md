# Task188 — Nghiệm thu tích hợp mobile Flutter
Ngày 2026-11-04. [Thiết kế và ranh giới](../../architecture/mobile-delivery-workspace.md).

## Kết quả kiểm tra
- `flutter analyze --no-pub`: No issues found.
- `flutter test --no-pub`: 43 tests passed. Bao gồm ba bước giao hàng/direct payload, tiền tham khảo trước nhận, nhận→lấy→giao→khách xác nhận, chặn nhận khi hết hạn, phân nhóm public theo vai khách/shipper, biểu phí và nhập số tiếng Việt, tọa độ âm trong polyline, các luồng mobile cũ và320px/chữ1.3.
- `flutter build web --no-pub`: exit0, Built build/web; Wasm dry run succeeded. Artifact mới hơn source cuối. `git diff --check` đạt.
- Browser Flutter Web390×844: đăng nhập bằng account kiểm soát hiện có; nhập/tìm địa chỉ và tọa độ, chọn lại điểm bằng chạm map; giữ draft khi panel thu; tuyến/km/ETA; bước hàng và xác nhận60s; menu trên chặng có2loại, viền chặng sáng; form di chuyển đúng danh mục, địa chỉ chữ + tọa độ và trang chọn/tìm điểm.
- Browser320×640 tối: cuộn tớiCTA được, không có chrome khám phá/nút yêu cầu chung đè panel. Đã đóng mọi bản nháp, khôi phục giao diện sáng và viewport ban đầu.

## Ảnh giao diện Flutter thực
- [Địa điểm và tuyến390](locations-390.png)
- [Xác nhận giao hàng390](review-390.png)
- [Menu từ tuyến390](route-menu-390.png)
- [Di chuyển và địa chỉ390](ride-390.png)
- [Chọn/tìm địa điểm390](location-picker-390.png)
- [Panel tối320, cuộn tớiCTA](dark-320.png)

## Sửa lỗi được phát hiện khi kiểm tra
- Khung khám phá/CTA chung che panel đặt giao hàng; thu chrome này khi panel hoạt động.
- Nút bán kính tràn8px ở320px/chữlớn; điều chỉnh kích thước. Drawer cuộn được khi thiếu chiều cao.
- Capability đặt món dùng mã cũ PREORDER; đối chiếu server và dùng order_food.
- Dart2JS giải mã bước âm bằng bitwise complement thành số không dấu, làm tuyến/camera nhảy xa. Chuyển sang số học dấu, kiểm tra biên tọa độ và thêm hồi quy; browser đã thấy tuyến đúng Cần Thơ. Camera căn theo vùng phía trên panel.
- Không ghi đè phiên mới bằng kết quả poll cũ; giữ idempotency key khi retry cùngpayload; xóa ước tính cũ lúc đổi điểm/tính tuyến.

## Giới hạn và dữ liệu
Không có thiết bị Android/iOS kết nối (Flutter chỉ liệt kê Linux). Ảnh là Flutter Web ở viewport điện thoại, chưa thay thế nghiệm thu trên máy thật cho GPS/quyền hệ điều hành/kéo ghim native. Callback kéo ghim đã tích hợp theo MapLibre, browser kiểm chứng thao tác chọn lại bằng chạm. Chuỗi gửi/nhận/lấy/giao/xác nhận được kiểm bằng mock cách ly; không bấm gửi yêu cầu thật trong browser.

Không tạo tài khoản, hồ sơ hoặc session test vào DB chính. Chỉ đăng nhập account hiện có và dùng API đọc/geocode/directions. Form cập nhật biểu phí kết nối PATCH revision của chủ dịch vụ, không tự duyệt; chưa lưu thử trên hồ sơ thật. Không migration, dependency, lockfile hoặc .env thay đổi trong task này.

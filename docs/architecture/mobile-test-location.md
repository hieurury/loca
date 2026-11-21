# Vị trí Mobile và kiểm thử bằng Admin

Mặc định ứng dụng dùng GPS thiết bị khi cấp quyền. Tâm bản đồ ban đầu không được xem là GPS; địa chỉ dịch vụ FIXED cũng không thay vị trí của chủ. MOBILE dùng cùng nguồn GPS với tài khoản của thiết bị đăng nhập hiện hành.

## Nguồn kiểm thử hiện hành

Đăng nhập ứng dụng Admin → **Giả lập thực tế** (`/simulation`). Chỉ Admin có phiên còn hiệu lực được bật/chỉnh mode. Dùng tài khoản/dịch vụ đã được người dùng định nghĩa; không tạo account bổ sung và không login giả danh owner để phát vị trí.

Điểm tài khoản và các dịch vụ MOBILE cùng chủ được chọn từ một override quản trị. FIXED chỉ nhận điểm giả lập khi chọn chính dịch vụ đó, không sửa địa chỉ đăng ký. Mode trả nguồn `admin_simulation`, thời điểm/sai số do server cấp để kiểm tra bản đồ, chỉ đường và la bàn. Không giả thành GPS vật lý và không dùng để vượt điều kiện bàn giao cần GPS thật. Dừng mode/hết heartbeat trả về nguồn thật.

Công cụ `prepare-test-locations.mjs` đã ngừng vì cách cũ login từng tài khoản làm thu hồi phiên trên điện thoại và cố định số dòng nguồn. Không tạo `LOCA_TEST_POSITIONS` từ credential người dùng để thay thế mode Admin. Các fixture thuần bộ nhớ trong unit/widget test vẫn phục vụ kiểm tra cách ly, không tạo account trong DB.

Nguồn danh sách/credential hiện hành lưu owner-only, chỉ mục không nhạy cảm tại [bộ tài khoản](controlled-test-accounts.md). [Thiết kế giả lập Admin](admin-simulation-213.md).

## Radar địa điểm

API lấy bbox bao radar có phân trang; client lọc tiếp khoảng cách cầu chính xác theo tâm và bán kính. Marker, số lượng, danh sách và danh mục đều từ tập địa điểm trong radar. Đổi GPS/điểm Admin/bán kính tải lại địa điểm; phản hồi cũ không ghi đè phản hồi mới. Không có lối xem toàn bộ địa điểm mới trong phạm vi này.

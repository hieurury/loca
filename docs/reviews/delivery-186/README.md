# Task186 — bằng chứng kiểm tra
Ngày 2026-11-03.
- Web: 187/187 tests; API: 379/379 tests. Web typecheck/build đã qua; cảnh báo bundle size hiện có. API build qua trước bổ sung tariff, runtime watch compile 0 lỗi.
- Browser trước mở rộng tariff: sidebar trực tiếp không có tab chung/selector tìm shipper; ba bước gửi thành công, shipper xem hai địa chỉ/km/ETA/tiền trước nhận. Kéo ghim giao đổi tọa độ và tính lại route/reverse address.
- Máy chủ tự hủy QA186 đầu sau 60621ms, reason Dịch vụ không phản hồi, event expired. UI phiên thứ hai có countdown và preview trước nhận.
- Cleanup đã COMMIT đúng 2 ID QA186: 2 sessions, 4 events, 2 commands; 0 positions, 0 reports. Kiểm chứng 2 ID còn 0. Không tạo tài khoản/hồ sơ; không đụng phiên thật f3960204-7690-4b1d-831a-def6eb89e1fa.
- Chưa nghiệm thu lại browser cho hai chặng và biểu phí mới ở thời điểm ghi đầu; tiếp tục cập nhật bên dưới.

## Nghiệm thu bổ sung
- Browser bản cuối: marker dịch vụ và hai ghim, tuyến tiếp cận0.5km/3phút, lấy–giao1.0km/4phút, tổng1.5km/6phút; giá cơ bản10.000đ trên tuyến lấy–giao dưới3km. [Ảnh](two-leg-route.png). Đây là bản nháp không gửi nên không tạo thêm DBtest.
- Biểu phí được duyệt đúng revision, API công khai xác nhận base10000/km3/extra5000. Giá/km cũ giữ tương thích, UI ưu tiên bộ giá mới.
- Build Web và API đạt sau thay đổi; targeted18tests địa điểm/giá/facts đạt sau sửa cuối. Không thực hiện thanh toán, chưa turn-by-turn hoặc nghiệm thu Flutter.
- Form đăng ký bản nháp: đã chọn Vận chuyển/Giao hàng, thấy đúng3trường và mở dấu ? cho đơn giá vượt; giải thích công thức hiển thị đúng. [Ảnh hướng dẫn](tariff-help.png). Không bấm đăng ký/lưu, không tạo thêm hồ sơ.

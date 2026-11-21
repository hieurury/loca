# Mobile: yêu cầu dịch vụ trong bản đồ — Task188
Ngày 2026-11-04. Giữ Flutter hiện có và API đã duyệt, không đổi schema/dependency.

## Thiết kế và ranh giới
- Bản đồ là nền thao tác. Panel giao hàng tối đa72% chiều cao; khi chọn điểm, giữ sống bản nháp nhưng ẩn panel, hiển thị hướng dẫn chạm và nút quay lại. Chrome khám phá/yêu cầu chung thu lại để tránh đè nội dung.
- Ba bước địa điểm → hàng hóa → xác nhận. Hai địa điểm nhập địa chỉ/lat,lng, forward/reverse geocode qua API, chọn trên map hoặc GPS. Ghim bản nháp kéo được; vị trí GPS thật và điểm phiên đã gửi không kéo được.
- Thông tin chính: hai địa điểm, trạng thái/hạn phản hồi, hàng hóa, tuyến lấy–giao/km/ETA/phí và hành động tiếp theo. Chặng đến lấy/tổng hành trình, ghi chú/điều kiện nằm trong phần mở rộng. Không tự sinh tuyến hoặc giá khi dữ liệu thiếu.
- Direct từ marker dùng serviceId cố định, không có tìm shipper. Public từ mục yêu cầu hoặc chặng route không gán serviceId. Routes hai chặng dùng màu khác nhau; chọn một chặng mở menu yêu cầu theo loại, viền sáng chặng đó. Ride ưu tiên vị trí hiện tại làm điểm đón, delivery ưu tiên làm điểm nhận; không có GPS thì giữ endpoints.
- DeliveryPanel dùng service-connections: tạo/chi tiết/đề nghị/chọn/nhận/từ chối/lấy/giao/xác nhận/hủy. Poll5s, đồng hồ hiển thị1s, server chịu trách nhiệm hết hạn60s. Không timeout phía app làm mất trạng thái server. Reuse idempotency key khi retry cùng payload.
- Hub chung hiển thị COLLECTION cùng preorder/ride theo nhóm chờ công khai, đang xử lý và lịch sử; provider đủ điều kiện xem discovery. Preorder dùng capability order_food theo API hiện tại.
- Chủ vận chuyển sửa biểu phí ba trường qua revision reviewed profile. Không tự duyệt từ mobile. Hướng dẫn ? ngắn gọn, nêu liên kết ba trường; giữ dữ liệu profile khác khi PATCH.

## Triển khai liên quan
DeliveryPanel/DeliveryTariffEditor/LocationPicker; MobileWorkspace điều phối; GoongMapView quản lý multi-leg route, line tap, draft drag và point pick. Không sửa module web/API. Không tạo tài khoản/hồ sơ/session kiểm thử vàoDB chính.

## Kiểm chứng và giới hạn
Widget tests dùng HTTP/directions mock cách ly; build/analyze Flutter và xem bản Flutter Web ở viewport điện thoại. Môi trường chỉ thấy Linux, chưa có Android/iOS kết nối; không tuyên bố nghiệm thu thiết bị thật. Không thay package hoặc đọc cấu hình .env.

## Kiểm tra cuối
43 Flutter tests, analyzer không issue và build Web exit0. Bằng chứng browser390/320 tại [review](../reviews/mobile-delivery-188/README.md). Giải mã signed polyline dùng số học để tương thích Dart2JS; từ chối tọa độ ngoài biên. Căn camera theo Mercator/vùng trống trên panel. Public COLLECTION của khách ởcurrent, incoming của provider ởprocessing; kết thúc ởhistory. Chọn điểm di chuyển có tìm địa chỉ/chạm map và địa chỉ chữ kèm tọa độ; không phóng lại map do bàn phím. Không có Android/iOS thật để nghiệm thu; không tạoDBtest.

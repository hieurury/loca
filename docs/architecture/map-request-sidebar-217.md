# Sidebar yêu cầu trên bản đồ — Task217

## Phạm vi và quyết định trước triển khai

Theo phản hồi 20/11/2026, chuẩn hóa Web tạo/xem yêu cầu di chuyển và hỗ trợ. Giữ nhận diện LOCA, nghiệp vụ một điểm đến hỗ trợ và các quyền hiện hành; không đổi schema, API hay dữ liệu người dùng.

- Header duy nhất thuộc bảng yêu cầu, chứa nút quay lại, tên đối tượng và ngữ cảnh. Home chỉ làm khung gắn bảng; không thêm header cho cùng đối tượng.
- Body cuộn độc lập: trạng thái/thời hạn, nội dung cần hỗ trợ nổi bật, vị trí và ước tính tuyến, phản hồi dịch vụ. Không lặp tên đối tượng thành nhiều tiêu đề.
- Footer cố định chứa thao tác chính của trạng thái hiện tại; lý do từ chối/hủy gắn cùng thao tác xác nhận.
- Vị trí dùng chung DeliveryAddressField: nhập/tìm địa chỉ, GPS và chọn bản đồ, không dựng bộ chọn riêng cho cứu hộ.
- Mở chi tiết yêu cầu đang chờ tự tính đường từ vị trí dịch vụ sở hữu phù hợp (hoặc vị trí hiện tại nếu không có dịch vụ phù hợp). Chỉ dùng điểm API hiện có; không mở rộng quyền vị trí. Tuyến thật qua Directions; thiếu điểm/lỗi tuyến phải báo rõ, giữ ghim đích. Đổi yêu cầu/đóng bảng/kết thúc yêu cầu vô hiệu hóa kết quả bất đồng bộ cũ và xóa tuyến cũ. Lịch sử không tự dẫn đường.

## Cơ sở UI

[Material side sheets](https://m2.material.io/components/sheets-side) và [desktop components](https://m3.material.io/foundations/desktop/components) hỗ trợ thông tin phụ cạnh nội dung chính; áp dụng một vùng nội dung cuộn, thao tác luôn tiếp cận được, bản đồ vẫn tương tác. [WAI combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/) hướng dẫn nhập tự do, gợi ý có lựa chọn rõ ràng và bàn phím. Không thêm hệ nhận diện mới.

## Kiểm chứng dự kiến

Kiểm thử component cho một header/ba vùng, vị trí nhập–GPS–map, nút đúng footer, tuyến tự động và kết quả cũ không vẽ lại. Build và hồi quy Web; quan sát desktop/390px nếu công cụ trình duyệt hoạt động. Không gửi yêu cầu/đề nghị thật hoặc tạo tài khoản để kiểm thử.

## Kết quả kiểm chứng

Đã triển khai và kiểm chứng Web; [bằng chứng Task217](../reviews/map-request-sidebar-217/README.md). Public đang xử lý tiếp tục có tuyến đến vị trí yêu cầu, ưu tiên vị trí nhà cung cấp trong phiên được cấp quyền. Khi thiếu vị trí nhà cung cấp, không dùng vị trí khách làm nguồn giả. Camera đọc đúng khung đang hiển thị, đợi map sẵn sàng; màn hình hẹp dùng sheet tối đa64dvh. Khóa kết quả theo thế hệ và khóa quan sát ổn định để countdown/poll không gọi Directions mỗi giây.

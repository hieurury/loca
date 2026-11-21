> Công cụ demo độc lập này đã ngừng ở Task213. Dùng **Giả lập thực tế** trong ứng dụng Admin (`/simulation`) và đăng nhập ADMIN. Nội dung phía dưới là ghi chép lịch sử, không còn là hướng dẫn khởi chạy hiện hành.

# LOCA Demo báo cáo

Mở [bảng điều khiển](http://127.0.0.1:5195/). Mỗi web giữ phiên đăng nhập riêng.

| Vai trò | Web | Tài khoản trong danh sách của bạn |
| --- | --- | --- |
| Khách | [5196](http://127.0.0.1:5196/?layers=services) | Khách hàng |
| Shipper | [5197](http://127.0.0.1:5197/?layers=services) | Giao hộ 24h |
| Tiệm và vai ngoài phiên giao hộ | [5198](http://127.0.0.1:5198/?layers=services) | Tiệm trái cây tươi 68 |

## Khởi động lại

Cần Docker, Node 24, phụ thuộc API/Web đã cài và API phát triển phục vụ bản đồ trên cổng 3000. Nếu mã API đã thay đổi, build lại bằng **npm run build --prefix apps/api**. Chạy **node tools/simulator/report/run.mjs** từ thư mục dự án. Dùng thông tin trong danh sách riêng để đăng nhập từng web. Các nút trên dashboard điều phối kịch bản, còn các tab vai trò dùng để quan sát. Nếu tự thao tác trên web, hãy dùng web cho cả lượt đó vì dashboard lưu tiến độ của các thao tác được bấm tại bảng.

## Kịch bản trình bày

1. **Đặt trước trái cây**. Bấm **Đặt trái cây** và mở phiếu ở hai vai. Bấm **Tiệm báo đã soạn** để tiệm nhận rồi chuyển phiếu sang sẵn sàng. Lượt giao hộ tiếp theo sẽ liên kết với phiếu đang sẵn sàng.
2. **Yêu cầu giao hộ**. Chọn **Yêu cầu trực tiếp** rồi **Shipper nhận**, hoặc **Đăng yêu cầu công khai** → **Shipper gửi đề nghị** → **Khách chấp nhận đề nghị**. Phí tham khảo dùng biểu giá cấu hình của Giao hộ 24h và chặng lấy–giao. Ghi chú hiển thị riêng.
3. **Vị trí và thông báo**. Mở web khách, shipper và vai ngoài phiên. Bấm **Kiểm tra quyền** để thử đọc/ghi và kiểm tra đối tượng nhận sự kiện WebSocket. Bấm **Chạy giao hàng**. Shipper đi từ vị trí cấu hình đến vị trí khách trong danh sách, rồi giao tại **10.024970, 105.775196**. Hai chặng dùng Goong, cập nhật vị trí riêng và gửi tin nhắn ở các mốc xuất phát, lấy hàng, giao hàng. Có thể tạm dừng hoặc tiếp tục.
4. **Đóng kết nối**. Xem kết quả thu hồi vị trí, khóa chat, thu hồi lịch sử chat với thành viên và quyền xem lại của Admin.
5. **Di chuyển và hiện diện**. Mở **Điều khiển di chuyển**, chọn xe buýt, xích lô hoặc xe du lịch, bật trực tuyến rồi bấm chạy. Có thể thử trạng thái sẵn sàng, bận, tạm dừng và ngoại tuyến. Số waypoint theo danh sách đã cung cấp.
6. **Khám phá**. Mở **Bản đồ du lịch** để xem các địa điểm đã công bố.

## Ranh giới dữ liệu

- PostgreSQL và Redis chạy container tạm, API 3096 chỉ nghe loopback, JWT tách riêng. Các web dùng API và thư mục upload demo.
- DB chính được đọc trong chế độ chỉ đọc. Demo lấy schema hiện hành, danh mục và các tài khoản khớp danh sách cùng hồ sơ và cấu hình cần trình diễn. Demo bỏ lịch sử giao dịch, chat, vị trí, token và nhật ký cũ, cùng số điện thoại trong hồ sơ người dùng và dịch vụ. Trường tác giả bắt buộc của danh mục du lịch được gán cho Admin bản sao khi tác giả cũ nằm ngoài danh sách.
- API cổng 3000 chỉ phục vụ proxy GET cho các endpoint bản đồ cố định, không chuyển xác thực. Goong nhận tọa độ demo để chỉ đường. Các ảnh upload cũ và tính năng phụ thuộc schema chưa có ở nguồn có thể thiếu dữ liệu.
- Bảng điều khiển dành cho người đứng máy. Origin của các web vai trò bị chặn khi gọi lệnh điều khiển. Mọi truy cập kết nối trên web vẫn qua JWT và kiểm tra quyền tham gia. Dashboard không trả thông tin đăng nhập hoặc vị trí riêng.
- Hiện có 11 tài khoản sao chép và 9 dịch vụ được duyệt. **Chuyển trọ Ninh Kiều 2** có trong danh sách nhưng chưa có bản ghi hoạt động khớp.
- Nhấn **Ctrl+C** trong terminal demo để dừng và dọn dữ liệu tạm. Khởi động lại tạo phiên mới và các liên kết phiên cũ hết hiệu lực.

[Biên bản review và dọn dữ liệu](../../../docs/reviews/report-demo-196/README.md).

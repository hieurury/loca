# Demo kết nối và vị trí riêng — Task195

User yêu cầu11/11/2026: lấy tại vị trí bản thân đang hiển thị (10.030595,105.768795), giao10.024970,105.775196; mô phỏng shipper tới lấy/giao, xem realtime/thông báo và chứng minh hai kênh cách ly, người ngoài không đọc/tác động được. Không chuyển COLLECTION thành quy trình điều hành giao hàng.

Demo có API Nest thực với ConnectionsService/Controller/Gateway và JwtAuthGuard/JwtStrategy thực, PostgreSQL RAM riêng, tài khoản tổng hợp chỉ trong DB tạm. Endpoint đăng nhập demo phát JWT cho các vai giả, không thay hệ thống đăng nhập thật. Không dùng credential hoặc đơn của người dùng. Bản đồ/chỉ đường proxy GET sang API local, không đọc `.env` hay REST key. Simulator chỉ gửi vị trí qua endpoint riêng của phiên, không đưa hành trình tới presence công khai. Hai kênh có hai cặp khác nhau; tài khoản thứ năm ngoài cuộc thử đọc/gửi/đổi vị trí với ID biết trước. Không dùng việc ẩn UI làm bằng chứng ACL; lưu mã HTTP và Socket.IO thực.

Các mốc tới lấy/đã lấy/đang giao/đã giao là tin thông báo mô phỏng từ provider, vẫn ACCEPTED cho tới endConnection; không ép thêm nghiệp vụ, thanh toán hoặc bằng chứng giao. Web dùng thông báo tin mới hiện hành và chat để xem nội dung. Điều khiển demo tách riêng, nhãn Mô phỏng rõ; phải bấm Chạy, có dừng/tạm dừng/tốc độ. Tuyến lấy từ Directions thật, nội suy theo quãng đường; nếu quota/lỗi thì dừng, không bịa đường thẳng. Tọa độ đích thật của user được giữ ở cuối, có đoạn nối tới điểm snap nếu cần và chỉ báo khi đã tới.

Phần bổ sung sản phẩm: Web đọc vị trí riêng đã có API, hiện marker trong panel phiên của thành viên. Socket chỉ invalidation sessionId sau ghi vị trí; HTTP vẫn kiểm quyền mỗi lần. Response muộn, đổi vai/phiên, background, socket mất và kết thúc phải xóa marker; vị trí hết TTL30giây không được giữ như GPS mới. Không đọc GPS khách từ simulator. Địa chỉ lấy/giao chỉ trong detail đúng người; outsider thấy dịch vụ công khai, không thấy endpoint/chat/tọa độ phiên.

Kiểm tra domain/ACL hiện có; thêm component vị trí riêng và race; chạy demo HTTP/Socket.IO xuyên kênh và sau đóng, lưu receipt không JWT/password; xem hai tab Web và outsider; tài liệu hướng dẫn chạy lại, dừng và dọn DB/container. Không migration/DB chính/dependency/commit/deploy. Chưa tuyên bố bảo đảm giao vật lý, chống mọi tấn công hay thu hồi thông tin đã sao chép.


Kết quả, trạng thái bàn giao và giới hạn: [review Task195](../reviews/connection-demo-195/README.md). Cách khởi động/dừng/dọn: [hướng dẫn demo](../../tools/simulator/connection-demo/README.md).

# Kênh chat theo kết nối — Task193

Người dùng duyệt yêu cầu ngày10/11/2026: chat riêng khi đã kết nối; đóng cùng phiên; sau đóng chỉ Admin xem lịch sử, không ai gửi thêm. Yêu cầu này thay quyết định cho thành viên đọc lại chat sau đóng của Task192. Không mở rộng LOCA thành nền tảng điều hành giao hàng.

## Ranh giới và quyền

Mỗi phiên có kênh riêng theo sessionId. Tin nhắn tiếp tục là event message lưu bền cùng version/idempotency trong giao dịch hiện hành, không tạo schema/module thanh toán hay migration. Hai thành viên được đọc/gửi khi phiên đang kết nối; người gửi đề nghị chưa được chọn không tham gia chat. Sau đóng, detail API loại event message cho mọi người dùng thường, kể cả hai thành viên; Admin có quyền detail vẫn đọc được để xem xét phản ánh. Admin cũng không gửi chat sau đóng. Thỏa thuận, lý do kết thúc và phản ánh có vòng đời riêng, không bị xóa cùng quyền xem chat.

Dùng chatOpen và visibleConnectionEvents chung cho kiểm tra giai đoạn/đọc event. Cache-Control no-store ở detail/mine. Khi lệnh message đấu với endConnection, khóa phiên và expectedVersion giữ thứ tự nhất quán: không có message mới được ghi sau khi phiên đã kết thúc. Replay chỉ trả acknowledgment cũ, không tạo message mới hoặc trả lịch sử. Không thể thu hồi ảnh chụp/nội dung người dùng đã tự sao chép trước đó; không hứa xóa dữ liệu khỏi thiết bị ngoài quyền kiểm soát ứng dụng.

## Cập nhật trực tiếp

Namespace Socket.IO /service-connections dùng JWT và JwtStrategy hiện hành để kiểm tra tài khoản/credentialVersion. Chỉ server gán room theo actor xác thực; không có lệnh join phòng tùy ý từ client. Token hết hạn đóng socket. Sau commit command, controller gửi invalidation đến hai thành viên của phiên; payload chỉ sessionId, không chứa nội dung chat/vị trí. Client đọc lại qua HTTP có xác thực và kiểm tra quyền hiện thời.

Mất socket: Web xóa nội dung chat đang hiển thị, khóa composer trong lúc xác minh lại; có poll5giây và refresh/visibilitychange dự phòng. Đổi tài khoản/đóng panel/đóng phiên thu dọn bộ nhớ hiển thị. Serial/version/epoch chặn response cũ hoặc response của phiên khác làm hiện lại chat đã bị thu hồi. Tab ẩn được khóa phần chat; khi quay lại xác minh rồi mới hiển thị.

Web nhận invalidation trực tiếp, polling là dự phòng khi socket gián đoạn. Flutter hiện chưa có Socket.IO dependency: làm mới định kỳ1giây trong tab chat,5giây ngoài tab; khóa khi background, xác minh lại khi foreground và lọc lịch sử tại client. Quyền API đóng ngay cho cả hai client; không khẳng định native nhận invalidation Socket.IO tức thời trong đợt này.

## UI và thông báo

Theo chốt UI cuối của người dùng: mặc định xem kết nối/thỏa thuận; nút Mở kênh chat chuyển chính sidebar thành cửa sổ hội thoại, ẩn header/tab quản lý yêu cầu. Header có Quay lại kết nối, người đối thoại, refresh và nút thông tin/lưu ý; luồng tin dùng bong bóng hai phía, ô soạn cố định dưới cùng. Quay lại phục hồi giao diện kết nối và giữ nháp khi phiên vẫn mở. Có badge tin chưa đọc và đồng bộ trạng thái. Toast Tin nhắn mới mở đúng sessionId/channel=chat. Chỉ đánh dấu đọc khi cửa sổ chat đang hiển thị, trang có thể nhìn thấy và detail đã xác minh. Lưu localStorage theo actor/session chỉ là số lượng đã đọc, không lưu nội dung; có fallback bộ nhớ khi storage bị chặn. Không phải read receipt đồng bộ mọi thiết bị.

IncomingCount chỉ trả cho thành viên và phiên đang mở. Mine dùng một truy vấn tổng hợp các phiên, không tải nội dung message vào thông báo. Đóng kênh bỏ badge/toast message, xóa nháp và đưa sidebar về danh sách Lịch sử, dọn URL phòng/tuyến; tài xế vẫn chủ động khôi phục sẵn sàng theo Task192. Mở phiên lịch sử chỉ thấy thông tin kết nối và thông báo kênh đóng, không có lịch sử/composer cho thành viên.

Các nhóm thông báo: tin nhắn, yêu cầu mới, đề nghị, kết nối, kết thúc phiên, từ chối/hủy, đã sẵn sàng, cần xử lý, cập nhật khác. Dùng nhãn chữ, badge và viền màu theo ý nghĩa (info/success/attention/danger/neutral), không dựa vào màu đơn thuần. Người dùng có thể đóng thông báo; không tự gửi nội dung chat vào toast.

## Nghiệm thu

Domain/service kiểm tra quyền trước/sau đóng, Admin đọc lịch sử, phiên cũ, replay và race. Gateway có unit và Nest/Socket.IO thật với Auth/DB stub để kiểm tra room của hai thành viên, loại người ngoài, credential bị thu hồi và payload metadata. PostgreSQL cách ly chạy ConnectionsService thật với schema tối thiểu; không thay thế Auth/HTTP/DB chính đầy đủ. Browserfixture dùng domain và bộ lọc quyền thật, state trong bộ nhớ, hai origin Web để tách tài khoản; thử gửi tin, badge/toast, đánh dấu đọc, giữ tab mở khi bên kia đóng, sidebar reset, mobile/dark. Flutter widget/analyzer cho thu hồi nội dung và hồi quy. Xem kết quả tại [review](../reviews/chat-193/README.md).

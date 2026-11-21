# Kiểm chứng kênh chat kết nối — Task193

Hoàn tất phạm vi triển khai thử ngày 11/11/2026, theo chốt UI cuối: chính sidebar trở thành cửa sổ nhắn tin; nút **Quay lại kết nối** ở trên phục hồi giao diện thỏa thuận. Không đặt chat trong modal hoặc ghép lịch sử tin vào phần thông tin kết nối.

## Thay đổi

- Web: `ConnectionChatRoom.vue` chứa header người đối thoại, quay lại, làm mới, lưu ý thu gọn, bong bóng hai phía, lịch sử cuộn riêng và composer cố định dưới cùng. `MapDeliveryPanel.vue` điều phối quyền/nháp; `HomePage.vue` ẩn header/tab quản lý khi chat mở và phục hồi khi quay lại. Quay lại giữ nháp của phiên đang mở.
- API: kiểm tra quyền đọc/gửi theo trạng thái; sau đóng chỉ Admin xem event message. Không cho gửi tiếp kể cả còn giữ trang cũ. Socket.IO xác thực bằng JWT/JwtStrategy hiện hành, room do server gán, chỉ phát sessionId để client đọc lại qua HTTP có quyền; detail/mine không cache.
- Web cập nhật trực tiếp, badge chưa đọc, thông báo phân loại bằng nhãn và màu; không đưa nội dung tin vào toast. Kết thúc phiên xóa nội dung/nháp đang hiển thị, dọn URL/tuyến và reset sidebar về Lịch sử. Response cũ, đổi tài khoản và background được chặn/thu hồi.
- Flutter thu hồi lịch sử/composer sau đóng, khóa khi background và xác minh khi quay lại. Dùng polling hiện có, không thêm dependency.
- Shared model thêm metadata số tin đến. Các tài liệu Product và [thiết kế](../../architecture/connection-chat-193.md) mô tả quyền mới, thay quy tắc thành viên được đọc lại sau đóng tại Task192.

## Kiểm tra

| Lớp | Kết quả và phạm vi |
| --- | --- |
| Web | Chạy lại 11/11: 240/240 tests, 41 files; build/typecheck đạt. Có hồi quy sidebar chat, quay lại giữ nháp, gửi tin, thu hồi nội dung khi bên kia đóng và unread/notice. |
| API | Chạy lại 11/11: 69/69 tests, 6 files connections; Nest build đạt. Kiểm tra quyền, trạng thái, closed history, gateway, metadata và các luồng vận chuyển liên quan. |
| Socket.IO | Chạy lại 11/11: Nest/Socket.IO thật trên cổng tạm; hai thành viên nhận invalidation, người ngoài không nhận, credential bị thu hồi bị từ chối; chỉ sessionId. Auth/DB stub, không thay thế kiểm thử tích hợp Auth/HTTP/DB đầy đủ. [Receipt](realtime-acceptance.json). |
| PostgreSQL | Bằng chứng từ phiên trước: ConnectionsService thật với schema tối thiểu trên PostgreSQL cách ly, 18 kiểm tra gồm cạnh tranh nhận phiên, gửi/replay, thành viên không đọc sau đóng, Admin đọc và gửi muộn bị chặn. Database/container đã dọn. Không chạy lại trong đợt tiếp tục 11/11. [Receipt](service-acceptance.json). |
| Flutter | Chạy lại 11/11: 8/8 widget tests delivery; analyzer hai file delivery_panel/mobile_workspace sạch. |
| Browser | 11/11: Web thật nối API fixture trong bộ nhớ, dùng domain/visibleConnectionEvents thật. Gửi tin có bong bóng hai phía; quay lại khôi phục thỏa thuận, mở lại giữ nháp. Provider đóng bằng lệnh fixture khi khách giữ chat: sidebar về Lịch sử, URL phòng và chat bị dọn, toast kết thúc, Đang xử lý 0/Lịch sử 1. Mở lại chỉ thông tin phiên và nhãn Admin, không chat/composer. |
| Responsive | 11/11: desktop và 375×844 đã xem; 375px không overflow ngang, composer nằm trong viewport. Override kích thước đã phục hồi. |
| Diff | `git diff --check` đạt. Không commit/push/deploy/migration. |

## Ảnh

- [Sidebar chat desktop](sidebar-chat-desktop.png): UI cuối, tin nhận bên trái và tin gửi bên phải.
- [Sidebar chat 375px](sidebar-chat-375.png): UI cuối, có bản nháp chưa gửi để thử thu hồi.
- [Tự reset khi kết thúc](sidebar-ended-reset.png): UI trở về danh sách lịch sử.
- [Thông báo tin mới](new-message-notice.png): bằng chứng phiên trước cho badge/toast.
- `channel-open.png` và `channel-dark-375.png` là ảnh UI cũ trước chốt sidebar, chỉ giữ làm đối chiếu; không dùng để chứng minh bố cục cuối.

## Giới hạn và dữ liệu

Web dùng invalidation trực tiếp, poll 5 giây là dự phòng. Flutter chưa nhận Socket.IO: poll 1 giây trong chat, 5 giây ngoài chat; API khóa quyền ngay nhưng không khẳng định UI native đóng tức thời. Chưa nghiệm thu thiết bị Android/iOS thật hoặc toàn trình Auth/HTTP/UI trên DB chính. Không thể thu hồi nội dung người dùng đã tự sao chép trước đó.

Fixture chỉ có tài khoản/phiên giả trong bộ nhớ; không tạo hoặc sửa đơn, tài khoản hay lịch sử trong DB chính. Fixture/server QA tạm được dừng sau kiểm tra. API3000 và hai Web5173/5174 giữ chạy cho người dùng thử; không sửa `.env`, không chạy migration, không thêm dependency hoặc sửa lockfile trong Task193.


## Bổ sung theo phản hồi giá — 11/11/2026

Trước sửa, Web/Flutter ẩn giá khi có acceptedTerms và gắn nội dung text thành điều kiện đã thống nhất. Đã khôi phục hiển thị giá tham khảo sau kết nối trên cả hai client. Web dùng biểu phí hồ sơ shipper với tuyến lấy–giao, thêm dòng biểu phí gốc; tuyến trên map cũng giữ số tiền. Phần Ghi chú tách khỏi giá, giữ riêng ghi chú khách và dịch vụ nếu khác nhau. Màn hình xem đề nghị Web có giá tham khảo riêng, không yêu cầu nhập giá vào ghi chú. Không thay trường dữ liệu cũ hoặc sửa lịch sử.

Browserfixture đã kiểm chứng biểu phí15.000đ/4km đầu,3.000đ/km tiếp theo cho tuyến1,4km: giá15.000đ vẫn hiện ở trạng thái Đã kết nối, ghi chú “Có phí gửi xe, xíu anh tip thêm” riêng bên dưới. [Ảnh giá và ghi chú](price-and-notes.png).242/242tests toàn Web (41 files), gồm18paneltests và hai hồi quy mới cho hai vai đạt; Flutter8/8tests/analyzer, Web build đạt. Đây là biểu phí giả trong bộ nhớ, không sửa biểu phí dịch vụ thật.

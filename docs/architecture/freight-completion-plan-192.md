# Giao hộ ở mức hỗ trợ kết nối — Task192

Cập nhật quyền chat theo [Task193](connection-chat-193.md): sau kết thúc chỉ Admin được xem lịch sử. Quyết định này thay phần đọc lại của thành viên trong bản thiết kế dưới đây.

Quyết định được người dùng duyệt ngày 2026-11-10: LOCA kết nối các dịch vụ nhỏ lẻ; không phát triển quy trình điều hành giao hàng. Văn bản này thay kế hoạch quản lý hành trình được đề xuất trước đó, chưa triển khai.

## Phạm vi

- Khách xác nhận hai điểm, mô tả hàng và ghi chú; dịch vụ tiếp nhận hoặc gửi đề nghị có giá/thời gian/điều kiện dạng nội dung thỏa thuận.
- Khách xem lại địa chỉ và đề nghị trước chọn. Chấp nhận ghi snapshot nội dung đã thống nhất, mở trao đổi riêng.
- Chỉ giai đoạn chờ có hạn 60 giây; ETA và giá từ bản đồ là tham khảo, không là cước chốt hay hạn giao.
- Sau kết nối: không có mốc lấy/giao/xác nhận nhận hàng bắt buộc, không ảnh/GPS bắt buộc, không trả hàng/thu hộ/phạt tự động.
- Mỗi bên có thể kết thúc kết nối kèm lý do, dừng trao đổi/chia sẻ vị trí của phiên. Đây không phải hủy thỏa thuận thực hiện dịch vụ hoặc xác nhận hàng đã giao.
- Phản ánh dùng cơ chế riêng hiện có; không tự kết thúc kết nối hoặc xác định lỗi của đối tác.
- Tài xế Bận từ khi nhận kết nối. Khách kết thúc không tự làm tài xế sẵn sàng; tài xế kết thúc kết nối rồi chủ động chọn sẵn sàng. Không yêu cầu bằng chứng giao để mở lại.

## Triển khai

- COLLECTION mới có `details.workflow=CONNECTION_ONLY` do server gán, không nhận marker client tự gửi. Lịch sử không có marker giữ nguyên các mốc cũ.
- ACCEPTED biểu thị đã kết nối, COMPLETED biểu thị kết nối đã kết thúc cho workflow mới. Nhãn qua `connectionLabel`/deliveryStatus có ngữ cảnh, không đổi enum dùng chung với PREORDER.
- `endConnection` kiểm tra participant, trạng thái/version và lý do; `setAvailable` chỉ provider ở kết nối đã kết thúc. Busy được giữ trong `details.providerBusy` của phiên, không ghi đè trạng thái online/chủ động của hồ sơ dịch vụ.
- Guard admission dùng khóa giao dịch PostgreSQL theo providerId, kiểm tra busy giữa mọi hồ sơ delivery cùng owner. Áp dụng create direct, offer, accept và selectOffer; kiểm tra lại khi chọn đề nghị cũ. Không tuyên bố đã hợp nhất occupancy với generic ride booking.
- Nguồn busy là sessions, không là bộ đếm client. Không sửa presence để tránh làm lệch cơ chế hiện diện đang dùng; AVAILABLE/online của hồ sơ không đủ vượt guard busy. GET services bổ sung `busy` cho UI.
- Tin nhắn dùng event `message` lưu cùng giao dịch/idempotency; chỉ thành viên phiên được xem. Workflow mới chỉ gửi khi ACCEPTED; không mở chat lại sau kết thúc. Báo vấn đề dùng reports hiện có, không dựng quy trình mới.
- Web tách Trao đổi riêng/Xem thỏa thuận để thao tác chính không chìm dưới thông tin tuyến. Modal riêng cho xem/chấp nhận offer, kết thúc và phản ánh. Không hiện giá bản đồ như giá đã chốt sau nhận đề nghị.
- Flutter có cùng quyền/hành động, nhãn, trao đổi, xem đề nghị và trạng thái Bận. Giữ UI lịch sử cho phiên cũ.
- Không schema/dependency/migration. Dữ liệu JSON/event theo schema hiện hành; DB chính không được seed/test trong đợt này.

## Kiểm chứng và giới hạn

- Domain: direct/public, hủy trước nối, chặn mốc giao hàng sau nối, quyền/version/lý do, đóng và mở lại khả dụng, legacy compatibility.
- PostgreSQL tạm: ConnectionsService thật với schema tối thiểu kiểm thử, giao dịch nhận trực tiếp đấu chọn offer công khai qua hai hồ sơ cùng owner; một thành công. Kiểm tra idempotency, tin nhắn, quyền, giữ busy sau khách đóng và provider mở lại. Không thay thế nghiệm thu toàn bộ schema/Auth/Nest HTTP.
- Web component: hai role, modal xem đề nghị trước chọn, không còn CTA giao hàng trong workflow mới, đóng/mở sẵn sàng; chạy hồi quy/build.
- Flutter widget: kết nối → đóng → vẫn Bận → provider sẵn sàng; hồi quy lịch sử/analyzer.
- Browser fixture bộ nhớ: xem UI khách/tài xế, gửi tin, kết thúc, bố cục nhỏ và modal. Bản đồ có thể proxy read-only API local. Không dùng fixture làm bằng chứng GPS/giao hàng thật.
- Bằng chứng và kết quả cụ thể: [review](../reviews/connection-192/README.md).

## Chuyển tiếp

Đơn mới theo workflow mới; phiên đang chạy không marker không đổi ngữ nghĩa hoặc bị tự đóng. Không gán lại lịch sử cũ. Nếu rollback code cũ trong khi đã có workflow mới, client cũ không hiểu các CTA; phải giữ API đọc/đóng workflow mới và ngừng nhận mới trước, không chuyển nó thành giao hàng cũ.

## Ngoài phạm vi

Chở hàng/chuyển nhà có thể kết nối theo cách chung nhưng không được suy diễn hạn giao xe máy hoặc điều hành đội xe. Hợp nhất tài nguyên giữa generic chở khách và COLLECTION, chặn người dùng, chống spam mở/đóng liên tục và bảo đảm giao thực tế cần yêu cầu/thiết kế riêng; không tuyên bố đã có từ guard delivery trong đợt này.


## Quyết định thay thế về tiếp nhận — 2026-11-11

Theo yêu cầu mới của người dùng: khi shipper nhận kết nối, tự ngừng nhận mới; khi kết nối kết thúc, tự khôi phục tiếp nhận. Quy tắc này thay bước chủ động sẵn sàng sau đóng ở Task192. Không tự bật online hoặc ghi đè trạng thái tạm dừng/offline do chủ dịch vụ chọn. Cờ bận của phiên đã kết thúc không được chặn yêu cầu mới.

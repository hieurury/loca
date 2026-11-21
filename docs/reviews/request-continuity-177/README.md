# Yêu cầu công khai tiếp tục ngoài giao diện nối kết

Kiểm chứng 2026-11-01 trên ứng dụng thật: khách5173, tiệm5174 và xích lô5175, API3000. Hai yêu cầu nghiệm thu được tạo bằng UI; không chỉnh DB trực tiếp.

- Ăn uống: tạo nội dung trái cây/10p → tiệm bấm marker/gửi đề nghị → khách chọn → Đang xử lý. Khách đóng bảng và vào Hồ sơ; quán xác nhận chuẩn bị xong qua hộp thoại. Thông báo READY xuất hiện trên Hồ sơ. Khách mở lại từ thông báo, reload vẫn thấy đúng tiến độ, thử mở hủy/lý do/cảnh báo rồi Quay lại không làm hủy. Đóng bảng, chuyển Du lịch, mở lại được. Hai bên xác nhận hoàn tất → không còn trong Đang xử lý, có trong Lịch sử.
- Di chuyển: yêu cầu xích lô/10p → đề nghị/chọn. Thử tạo thêm có cảnh báo, Quay lại giữ phiên. Khách đóng bảng, xích lô xác nhận đến điểm đón, thông báo ARRIVED xuất hiện trên bản đồ bình thường. Mở lại từ thông báo, một bên xác nhận vẫn ACCEPTED, hai bên xác nhận → COMPLETED.
- SQL chỉ đọc đối chiếu đúng hai request: [receipt](receipt.json), mỗi phiên một offer ACCEPTED, hai xác nhận và0positions. Không mô phỏng GPS hay khẳng định giao hàng/vận chuyển ngoài đời.

Kiểm tra: API254/254; Web179/179; build API/Web và git diff --check đạt. Test bao gồm người ngoài/customer không được báo tiến độ, sai loại/field giả/phiên đóng bị từ chối, idempotency/first timestamp/capacity, đóng bảng + polling không mở lại, tab history không bị phiên active chiếm, mở lại đúng id, modal xác nhận và chặn gửi khi offline, thông báo không lặp do poll.

Ảnh: [ngoài trang bản đồ](progress-on-profile.png), [cảnh báo hủy](cancel-warning.png), [mở lại tiến độ](reopened-progress.png), [Du lịch trong lúc xử lý](tourism-while-processing.png), [tài xế đến](arrival-notice.png), [lịch sử](history.png).

Giới hạn: thông báo trong ứng dụng đồng bộ5giây khi trang hiện, phục hồi khi online/visibility; chưa có OS push khi đóng trình duyệt, chưa kiểm thử điện thoại/GPS vật lý hoặc tải production. Vite còn cảnh báo bundle lớn/dynamic import Goong có sẵn. Không schema/migration/dependency/.env changes. RuntimeAPI17358; giữ Web5173/5174/5175 và tab simulator5190 như trước, không tự chạy actor.

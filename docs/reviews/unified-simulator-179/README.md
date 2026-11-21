# Nghiệm thu trạng thái phục vụ và giả lập hợp nhất — Task179

Hoàn thành phạm vi Web/API và công cụ loopback ngày2026-11-01. Người dùng xác nhận Ăn uống Đông đúc vẫn nhận và hiển thị phải chờ.

## Kết quả

- Một trang điều khiển8dịch vụ thực tại http://127.0.0.1:5190/: bật/tắt online, chọn trạng thái, chạy/dừng và tốc độ độc lập. Mở trang không tự bật hoặc chạy. Dừng chuyển động vẫn heartbeat; Offline dừng chuyển động và ẩn marker. Trạng thái chưa đọc hiện Chưa đồng bộ.
- Đăng ký API/ORM và lần đầu duyệt mặc định offline, không sửa hàng loạt dữ liệu cũ. Owner có bộ chọn trạng thái trên bản đồ và Hồ sơ/Dịch vụ của tôi.
- AVAILABLE nhận trong capacity; food BUSY vẫn nhận và báo chờ; travel BUSY từ chối mới; PAUSED vẫn online nhưng từ chối mới. Existing accepted request được giữ, hoàn tất không ghi đè PAUSED/OFFLINE.
- Kiểm tra server tại create/offer/select và local preorder/collection; không chỉ chặn nút UI. Chặn đổi AVAILABLE khi capacity đầy và cập nhật trạng thái mâu thuẫn.
- Cập nhật trạng thái không bị phản hồi heartbeat cũ ghi đè. Controller serialize thay đổi và chờ GPS in-flight khi offline, không tự bật dịch vụ đã bị tắt từ ngoài.

## Bằng chứng

270APItests,184Webtests,21controller tests đạt; build API/Web và diff check đạt. Build Web còn cảnh báo bundle Goong lớn/dynamic import hiện có, không lỗi build.

[Receipt trạng thái thật](states-receipt.json): yêu cầu899890db-c47f-4faf-8b25-e01c1ef40973 COMPLETED; food PAUSED từ chối offer, BUSY nhận/chọn thành công, PAUSED sau nối kết vẫn hoàn tất và giữ trạng thái. Travel BUSY không khả dụng mới, AVAILABLE khả dụng. Không tạo giao dịch ngoài đời.

[Receipt điều khiển](controller-receipt.json): xích lô chạy Goong route thực5điểm/16lần cập nhật thành công; hoàn tất đường vẫn online, sau đó PAUSED vẫn hiển thị. Food BUSY đứng yên vẫn online.

Ảnh: [trang sẵn sàng](controller-ready.png), [hoàn tất đường](route-completed-online.png), [quán đông đúc trên bản đồ chính](food-wait-detail.png), [owner cập nhật trạng thái](profile-food-controls.png), [390px](controller-390.png). Viewport đã trả lại bình thường. Đã tắt các dịch vụ thử sau nghiệm thu; map công khai0marker dịch vụ tại thời điểm cleanup. Giữ hai tab gốc và tab controller, đóng tab kiểm tra tạm.

## Ranh giới

Không migration, thay dependency, đọc/sửa.env, reset tài khoản hoặc commit/push. Chưa kiểm chứng GPS vật lý, hệ điều hành mobile chạy nền hoặc tải production. Đã chạy một đường xích lô và luồng food, không tuyên bố mọi tuyến xe được nghiệm thu. Credentials của controller giữ ở file riêng quyền600 ngoài repo. Tạm dừng không hẹn tự bật theo paused_until trong phạm vi này.

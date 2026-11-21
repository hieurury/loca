# Review Web giao hàng — 10/11/2026

Phạm vi: giao diện yêu cầu giao hàng và danh sách yêu cầu; phân biệt marker/chặng và popover tuyến. Giữ API, thời hạn phản hồi và chuyển trạng thái nghiệp vụ hiện có.

## Thay đổi

- `MapDeliveryPanel.vue`: timer `mm:ss` lớn, thanh thời gian, sticky khi cuộn; cảnh báo ≤15 giây, hết hạn về 00:00. Dùng `expiresAt` server cho cả khách và dịch vụ. Trạng thái badge; hai địa chỉ có nền/viền và icon; khoảng cách, thời gian và phí có nhãn/đơn vị. Gỡ chú giải lặp, giữ ghi chú của khách và điều kiện đã thống nhất.
- `DeliveryReasonDialog.vue`: dialog native riêng ở top layer, autofocus lý do, khóa gửi khi trống/busy, Escape/Quay lại đóng; hủy sau lấy hàng vẫn nêu rõ chuyển sang cần xử lý. Không gọi command khi chỉ mở/đóng.
- `HomePage.vue` + `map-workspace.css`: số lượng ba tab dùng cùng tập lọc với danh sách; thẻ có nền/viền, badge và Chi tiết bên phải; bỏ chú giải và lối tạo giao hàng chen trước tiến trình, giữ tạo mới ở đáy.
- `GoongMap.vue` + `delivery-presentation.ts`: chặng tiếp cận và marker shipper đỏ, chặng giao và điểm lấy xanh ngọc; điểm giao cờ xanh dương. Chọn tuyến giữ màu của chặng, tuyến kia opacity .2; thoát lựa chọn khôi phục opacity. Popover 196px khi đóng, hai lựa chọn vẫn hoạt động, Escape được giữ.

## Bằng chứng

- Web **226/226 tests** (40 files) đạt; regression gồm countdown hai role, deadline server, hết hạn, modal bắt buộc lý do, command/version đúng, hủy khi đã lấy hàng và Quay lại không gửi.
- `npm run build` đạt, bao gồm TypeScript; còn cảnh báo chunk lớn/dynamic import Goong vốn có. `git diff --check` đạt.
- CUA browser: khách sáng, shipper tối; 1280×720, 940×900 và 375×812. Mở dialog riêng, focus/disabled/Quay lại; tab có số đếm, thẻ Chi tiết mở đúng phiên. Countdown giảm từng giây, chuyển cảnh báo và hết hạn.
- Chọn trực tiếp chặng đỏ → chặng xanh mờ; chọn lại chặng xanh → đỏ mờ; mở menu popover thấy đủ hai lựa chọn. Không gửi yêu cầu mới từ menu.
- Review dark mode bắt được cảnh báo/nhãn marker thiếu tương phản; đã sửa và đo lại timer `rgb(255,180,171)` trên `rgb(27,35,31)`.

Ảnh:

- [Chọn chặng đến lấy](selected-approach.png)
- [Chọn chặng giao và cảnh báo sắp hết hạn](selected-cargo-urgent.png)
- [Modal hủy riêng](cancel-dialog.png)
- [Modal 375px](cancel-375.png)
- [Shipper tối, timer cảnh báo](provider-dark-urgent.png)
- [Thẻ tiến trình và số lượng tab](request-list.png)
- [Chi tiết desktop](detail-desktop.png)
- [Chi tiết shipper 940px](provider-detail-940.png)

## Dữ liệu và giới hạn

Dùng API fixture tạm trong bộ nhớ tại3011/Web5177 với tài khoản giả `example.invalid`; chỉ proxy GET map/directions/geocode sang API local. Không tạo/sửa đơn, tài khoản hoặc hồ sơ trong DB thật; không thao tác hủy/nhận đơn người dùng đang test. Không đổi .env/dependency/lockfile, migration, commit hoặc deploy. Các ảnh là dữ liệu giả lập UI; không thay thế nghiệm thu giao nhận/GPS thật. Hai tab khách5173/shipper5174 giữ để người dùng tiếp tục test.

## Bổ sung phân nhóm badge trạng thái

Dùng chung `requestStatusTone` và bảng màu sáng/tối cho danh sách và chi tiết giao hàng: chờ vàng, đang thực hiện xanh dương, hoàn tất/sẵn sàng/đã xử lý xanh lá, hủy/từ chối đỏ, hết hạn/không xác định xám, cần xử lý cam. Giữ nhãn chữ, thêm chấm nhận diện. CUA đã đối chiếu lịch sử thật của shipper: hủy nền#fce5e4/chữ#a12b26, hoàn tất nền#def3e5/chữ#20633d; không thay dữ liệu nghiệp vụ. [Ảnh](status-history.png). Build và16tests liên quan đạt.

## Thao tác phía dịch vụ trước tiếp nhận

Theo phản hồi user: ở PENDING, provider chỉ thấy Nhận giao hàng/Từ chối, không còn Hủy yêu cầu. Khách vẫn có Hủy, sau tiếp nhận giữ xử lý hủy hiện có. Áp dụng Web/Mobile; các màn kết nối chung đã có điều kiện đúng, không sửa. Web67tests liên quan/build đạt; Mobile delivery widget tests đạt. Không đổi API/DB hoặc thời hạn.

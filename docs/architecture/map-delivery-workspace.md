# Giao hàng trong workspace bản đồ — Task185

Ngày2026-11-03. Theo chỉ dẫn người dùng, giao hàng thực hiện trên bản đồ chính; gỡ trang công cụ LocalConnectionsPage. Tài liệu này mô tả kỹ thuật, không sửa baseline sản phẩm để khớp source.

## Thiết kế đã áp dụng
- Một form Đặt giao hàng, không hỏi người dùng nhận hàng hay giao hàng. Trình tự1điểm lấy→2điểm giao→hàng/điều kiện→gửi. Mỗi điểm có cùng hai thao tác: chọn trên map chính hoặc dùng vị trí hiện tại. Không mở bản đồ thứ hai.
- Chọn shipper trực tiếp từ chi tiết hoặc Tìm shipper để nhận đề nghị; dùng cùng form/hợp đồng COLLECTION. Không nhầm với generic public request hoặc ride.
- Hai điểm là hai điểm công việc của shipper, không phải hai yêu cầu riêng; không tự coi người tạo luôn là người ở điểm lấy/nhận. Chưa chọn shipper, server giữ địa chỉ chính xác riêng tư.
- Người nhận việc: nhận/từ chối, đề nghị/rút đề nghị; khách chọn một; shipper báo lấy→giao, khách xác nhận nhận. Hủy có lý do, hủy sau lấy chuyểnNEEDS_RESOLUTION. Không đồng nhất hoàn tất giao hàng với xác nhận gặp củaRide.
- Một map giữ sống, panel requesthub, marker1/2; panel tạm thu đểpick và quay lại ngay sau chọn. Không giả tuyến đường hoặc ETA khi chưa gọiDirections.
- Requesthub bổ sung delivery: yêu cầu công khai/current, đang xử lý gồmPICKED_UP/DELIVERED/NEEDS_RESOLUTION, kết thúc/history. Poll5sforeground cập nhật phía kia; URLdelivery=id khôi phục phiên khi tải lại.
- Trang /local-connections bị gỡ source, URLcũ redirect vềmap (querycũ serviceId/sessionId đượcgiữ). Menu/CTA/thông báo/profile không dẫn tới công cụ cũ. Báo cáo/đánh giá dùng /feedback. Trang quản trị không thuộc UItest bị gỡ.

## Tác động và giới hạn
- Dùng nguyênAPI service-connections/module delivery, không migration hoặc thay quyền. Không đổi nghiệp vụWeb/Mobile chung. Đây làWebworkspace, chưa bổ sungFlutterCOLLECTION.
- Các trang/devscripts nghiệm thu không được đưa trở lại userflow. Không xóa lịch sử người dùng để dọn UI.
- Chưa có chỉ đường turn-by-turn shipper→lấy→giao hoặc xử lý thanh toán. Không tựkhai điều này đã hoàn thiện.
- Dữ liệu kiểmthử chỉ2phiênQA185 tạo bằngUI trên2account cósẵn; ghiID/dọnsau kiểmthử, giữaccount/service.

## Điều chỉnh Task186
Direct target dùng sidebar riêng và Teleport giữ một instance mỗi panel; hub vẫn quản lý tiến độ/lịch sử. DeliveryAddressField chung cho hai điểm, autocomplete/forward/reverse geocode có generation guard, draft marker kéo được (không gộp vào GPS cá nhân). Directions tính hai chặng, chặng tiếp cận khác màu, tổng km/phút hiển thị riêng; giá chỉ áp dụng lấy–giao.

Ba trường JSON reviewed profile: deliveryBasePrice, deliveryBaseDistanceKm, deliveryExtraPricePerKm. Validator yêu cầu đủ bộ, hữu hạn, giá không âm, ngưỡng dương. Giữ đọc biểu phí cũ; ưu tiên biểu phí cơ bản nếu đủ. Ước tính client không ràng buộc thanh toán. Giao hộ24h được cập nhật qua owner revision/admin approve theo yêu cầu: 10000đ/3km, vượt 5000đ/km.

COLLECTION lưu expiresAt=createdAt+60s; server sweep 1s, row lock SKIP LOCKED, CANCELLED/version+1, invalidates pending offers và event expired automatic. Chặn transition trễ bằng đồng hồ DB lấy lại sau khóa. PREORDER và phiên đã ACCEPTED không đổi. Không migration. Pending cũ fallback createdAt+60s.

Services chỉ trả vị trí khi presence chia sẻ và AVAILABLE/BUSY. Shipper đủ điều kiện có preview địa điểm public pending trước nhận; identity/competing offers vẫn ẩn. Flutter chưa được mở rộng trong task này; không tuyên bố đã nghiệm thu native mobile.

## Task187 — Yêu cầu từ tuyến đang hiển thị
Chọn đường dùng hit-test lớp route trong phạm vi7px, xác định toàn bộ chặng bằng legIndex (không dùng đầu/cuối fragment tile). Chặng được viền sáng, popover tại chỗ bấm mở submenu Di chuyển/Vận chuyển. Không chạy khi đang chọn điểm hoặc trong kết nối độc quyền. Không gửi yêu cầu khi mở form.

Sidebar theo loại độc lập với target dịch vụ; public request không gán serviceId. Di chuyển: vị trí hiện tại/đầu tuyến là điểm đón, đối tượng đang điều hướng/cuối tuyến là điểm đến. Vận chuyển: đối tượng đang điều hướng/cuối tuyến là điểm lấy, vị trí hiện tại/đầu tuyến là điểm giao. Chụp tọa độ đối tượng trước khi dừng điều hướng cũ; form nhận tuyến riêng, không để HUD hoặc cập nhật tuyến điều hướng cũ ghi đè. Ô địa chỉ nhận điểm gán sẵn ngay khi mở, tra tên địa chỉ và giữ tọa độ làm nội dung dự phòng khi chưa tra được. Form vẫn cho chỉnh. Các bản ghi chỉ được tạo khi người dùng xác nhận gửi. Không đổi API/schema hoặc thời hạn nghiệp vụ đã có.


## Public request — 19/11/2026

MapDeliveryPanel phát public-requests từ mine/discovery được phân quyền, độc lập với panel-state; HomePage hợp nhất vào connectionMarkers và điều hướng click public-delivery-ID về cùng yêu cầu. Chỉ projection summary/pickup, không terms/dropoff; lọc trạng thái, hết hạn, service/provider và version mới nhất, xóa nguồn khi đổi tài khoản.

Khách public PENDING có Sửa yêu cầu dùng lại ba bước và gửi editCollection trên ID/expectedVersion gốc, không tạo phiên mới hoặc gia hạn. Phiên thay đổi trong lúc sửa thì yêu cầu quay lại mở bản mới; không tự ghi đè. Hủy PENDING chỉ xác nhận, không textarea lý do; reject/endConnection/report giữ lý do bắt buộc. DeliveryAddressField giữ địa chỉ snapshot khi mở form sửa.

Di chuyển public chỉ bắt buộc pickup, destination tùy chọn. Web cho bỏ destination trước khi gửi hoặc khi sửa; lệnh edit generic nhận destination null để xóa, bỏ field thì giữ điểm cũ. Vận chuyển kiểm tra đủ hai điểm ở Web và domain/API.

# Kiểm thử Giao hộ24h — 2026-11-03

- Hồ sơ chính thức88cbed0d-ed37-4623-be6f-26677c304975: Giao hộ24h, type van-tai-giao-nhan, APPROVED, có số liên hệ user cung cấp, không website. Không tự khai tải/giá/loại xe.
- Thiếu liên kết delivery ở loại hình: đã bổ sung duy nhất liên kết này ở trạng thái tắt, rồi bật qua Admin API có expectedEnabled/reason và audit. Provider bật module qua service-connections. Không migration hoặc chỉnh source runtime.
- API thật: direct PENDING→ACCEPTED→PICKED_UP→DELIVERED→COMPLETED v5; public PENDING→offer→select→ACCEPTED→PICKED_UP→DELIVERED→COMPLETED v6. [Receipt](api-results.json).
- Web UI: login khách thành công, lịch sử hai phiên hiển thị Đã xác nhận nhận hàng; form Nhờ lấy và giao hộ có lựa chọn Giao hộ24h và Đăng nhu cầu để nhận đề nghị. [Ảnh](web-collection-form.png). Chưa click toàn bộ vòng đời hai phía bằng UI, không coi API là UI end-to-end.
- Mobile Flutter web5186 mở được map/drawer; source WorkspaceApi/PreorderPanel chưa có COLLECTION/createCollection/service-connections commands. Chưa thể test lấy–giao hộ trên mobile, không thay bằng generic public request. Chưa test điện thoại vật lý.
-18/18domain tests trước đó đạt. Chưa kiểm tra đầy đủ từ chối/hủy/race/refresh qua UI. Task184 cònĐanglàm.
- Cleanup: transaction chỉ xóa2IDQA184 có đúngsummary/statusCOMPLETED;11commands/11events/2sessions đãxóa,positions/reports0; kiểm tra2IDcòn0. Không tạo account ngoàiallowlist, không xóa shipper hoặc lịch sử phiên khác.


### Sửa marker di động — 2026-11-03
- Điều traDB: Giao hộ24h đã cólive_location đúngđiểmđầu, nhưnglocation_sharing_enabled=false; nhận định trước về thiếu tọa độ là sai.
- Sửa createService: presence của mobile dùng tọa độ nhập làm live_location và bật sharing ban đầu; vẫnOFFLINE/PENDING, chỉ lên public sau duyệt và online. Fixed giữsharingfalse. Không đổi hành vi opt-out của hồ sơ hiện có hoặc reset vị trí khi bậtonline.
- Giao hộ24h được bậtsharing qua API đúng yêu cầu; không ghiđèlive_location. Nearby và browser thấy marker Đang đứng yên. Offline→hidden,online→visible,ST_AsText vịtrígiữnguyên.
-14/14tests mobile-initial-location/operating-state/map-visibilityđạt; APIbuildđạt. Khôngtạoaccount/service/sessiontest. Ảnh docs/reviews/shipper-184/marker-fixed.png.

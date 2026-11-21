# Demo giao hộ realtime và cách ly kênh — Task195

Ngày11/11/2026. [Hướng dẫn chạy và các vai](../../../tools/simulator/connection-demo/README.md), [thiết kế/phạm vi](../../architecture/connection-demo-195.md).

## Nội dung demo

- Lấy tại vị trí bản thân đã quan sát trên Web:10.030595,105.768795. Giao đúng điểm người dùng cấp:10.024970,105.775196. Shipper bắt đầu10.032575,105.775038.
- Hai cặp khách/shipper thuộc hai kết nối A/B độc lập; thêm outsider và Admin tổng hợp. Dữ liệu chỉ ở PostgreSQL RAM riêng `loca195`, không thêm đơn/tài khoản/lịch sử trong DB chính.
- Shipper đi theo Directions bike thật, phát vị trí riêng1giây/điểm, tốc độ thời gian điều chỉnh được. Tới lấy/dừng/đã lấy/đã giao có tin `[Mô phỏng]` trong chat và thông báo tin mới của Web. Vị trí không được phát vào public presence. Các mốc không xác nhận giao vật lý hoặc thanh toán.
- Kết thúc A thu hồi chat/vị trí và reset UI; B vẫn mở. Demo mới tạo một A khác, không tái dùng ID hoặc nối lại kênh đã đóng.

## Thay đổi trong sản phẩm và công cụ

`apps/api/src/connections/connections.controller.ts`: vị trí riêng trả no-store; sau ghi/dừng chia sẻ phát invalidation sessionId qua gateway hiện hành, không nhúng vị trí/nội dung vào Socket.IO.

`apps/web/src/ui/components/MapDeliveryPanel.vue` và tests: đọc vị trí riêng qua HTTP có quyền, hiện marker của provider trong phiên đang mở; lọc theo provider, TTL30giây, chống response muộn/đổi phiên/đổi tài khoản, xóa khi background/disconnect/đóng. Poll5giây là dự phòng; Socket.IO cập nhật trực tiếp khi có vị trí mới.

`tools/simulator/connection-demo/`: Nest harness/controller điều phối, schema tối thiểu, bảng điều khiển, script khởi động/dọn và README. Login issuer là fixture tổng hợp; JwtAuthGuard/JwtStrategy, connection controllers/service/domain, Socket.IO và PostgreSQL thực. Không thay AuthService đăng nhập sản phẩm; không kiểm OTP/password hashing/refresh/device GPS trong demo. Danh sách map công khai trong harness là GeoJSON rỗng; không dùng sự rỗng đó để suy ra API đã bảo mật.

## Kiểm chứng

| Lớp | Kết quả |
| --- | --- |
| Web |245/245tests,41files; có hai hồi quy mới: chỉ hiện vị trí provider đúng phiên còn hạn và bỏ response vị trí về muộn sau đóng panel. |
| API |70/70connections tests,6files; Nest build đạt. |
| Build/review | Web typecheck/build, Node syntax check, Bash syntax check và git diff --check đạt. Vite vẫn có cảnh báo chunk/import Goong hiện có. |
| HTTP/JWT/Socket.IO |23 kiểm tra trước chạy: outsider/thành viên B không đọc detail/vị trí, không gửi vị trí/chat/đóng A; thành viên A không đọc vị trí B; không JWT401; bảng điều phối từ chối outsider403; invalidation A chỉ tới hai người của A, payload chỉ sessionId. |
| Di chuyển/thông báo |Đã chạy đủ tuyến, marker riêng di chuyển trên Web; chat có tới điểm lấy/đã lấy/đã giao; badge/toast tin mới và mở đúng chat. Tạm dừng giữ số điểm đã phát, tiếp tục phát lại. |
| Sau đóng |Vị trí trống, thành viên không đọc chat, Admin đọc lịch sử, ghi vị trí/chat tiếp bị từ chối, B vẫn ACCEPTED. Chi tiết từng lần chạy ở receipts bên dưới. |

Vòng đầy đủ trước crash đã phát56điểm, dừng đúng tọa độ giao,28 kiểm tra quyền/sau đóng đạt. [Receipt lịch sử](completed-run.json) thuộc container đã dọn. Sau crash đã khôi phục bằng script từ schema sạch và chạy đủ vòng lần nữa:56điểm, đúng tọa độ giao và30/30kiểm tra đạt, gồm chat muộn bị409. [Receipt đã xác minh](verified-run.json) thuộc instance hiện hành. Đã thử Demo mới tạo A khác, kiểm tra lại23/23trường hợp cách ly đạt; B vẫn giữ nguyên. [Trạng thái bàn giao](handoff.json): lượt mới được tạm dừng sau8điểm, bấm Tiếp tục để xem tiếp. Vị trí quá30giây không cập nhật sẽ ẩn cho tới khi tiếp tục, đúng TTL, không phải mất phiên.

## Bằng chứng và vận hành

- [Vị trí riêng và thông báo](live-position.png).
- [Chat các mốc giao giả lập](progress-chat.png).
- [Người ngoài bị từ chối](outsider-denied.png).
- [A kết thúc, UI tự reset](channel-ended.png).
- [Bảng điều phối và kiểm tra](controller-complete.png).
- [Receipt hiện hành](acceptance.json): ID A/B của lượt mới tại thời điểm kiểm tra quyền, không có JWT/mật khẩu.
- [Vòng đầy đủ30/30](verified-run.json), [trạng thái tạm dừng để user tiếp tục](handoff.json), [ảnh điều khiển tạm dừng](controller-paused.png).

Instance hiện hành được giữ chạy theo yêu cầu để người dùng xem/test, nên `cleanup:false` là có chủ ý. Tài khoản/phiên này nằm trong container `loca-task195-demo`, port55495, DB `loca195`; scope/ID được ghi ngay trong receipt. Ctrl+C ở terminal `run.sh` dừng tiến trình do script tạo và xóa container RAM, sau khi xác minh container không còn mới ghi cleanup:true. Sau crash, container cũ của Task195 đã được dừng trước khi tạo instance mới. Không xóa dữ liệu/tài khoản chính, không `.env`, migration, dependency/lockfile, commit hoặc deploy.

Giới hạn: demo chứng minh quyền với JWT hợp lệ của từng vai và vòng đời dữ liệu trong phạm vi connection, không phải kiểm thử xâm nhập toàn hệ thống hoặc bảo đảm giao hàng/GPS thật. Các credential demo công khai chỉ dành cho chuyển vai trong môi trường loopback; không dùng cho production. Chưa thử native Android/iOS.

# Task220 — Chuẩn hóa vận hành dịch vụ

Cập nhật21/11/2026. Hoàn thành phạm vi mã nguồn và chuẩn hóa8/8hồ sơ MOBILE đã duyệt. Người dùng đã cho phép gửi8/7điểm của hai xe du lịch thành phố1/3 tới Goong Directions; cả hai đã công bố Lộ trình ở phiên bản3.

## Thay đổi

- API phân biệt FIXED/MOBILE với free/itinerary/line. Kiểm tra hồ sơ sau ghép PATCH; tọa độ form không biến MOBILE thành FIXED; thay loại vị trí được duyệt thì đồng bộ cờ chia sẻ, giữ trạng thái kinh doanh/online độc lập.
- JSONB giữ waypoints tương thích, thêm mã ổn định/quan hệ điểm dừng, tên, mô tả, ảnh, hoạt động và thời gian dừng tùy chọn. Không migration. Hồ sơ cũ không tự trở thành Tuyến chỉ vì có hình học.
- Road: dựng từng chặng Directions. Boat: nối điểm, server dựng lại hình học từ điểm khai báo, không gọi Directions; không bịa ETA từ tốc độ đường bộ.
- Web chọn loại vị trí trước cấu hình. Editor cho thêm/xóa/sắp xếp điểm, upload ảnh bằng cơ chế hiện có. Khách thấy hai cờ xanh/đỏ của Lộ trình; Tuyến thấy trạm và thông tin điểm đón.
- Admin preview có danh sách điểm định hướng/thông tin trạm. Giả lập dừng đúng trạm, giữ thời gian chờ khi pause/resume, không chạy chuyển động cho FIXED. Flutter có biểu mẫu tương ứng, hình ảnh trạm và hai cờ công khai.

## Dữ liệu đã kiểm chứng

| Dịch vụ | Phiên bản công bố | Cấu hình |
| --- | --- | --- |
| Du thuyền Ninh Kiều | 3 | MOBILE / itinerary / boat,12điểm |
| Xe buýt14 | 3 | MOBILE / line / car,22điểm–22trạm |
| Xích lô chú tư | 2 | MOBILE / free |
| Xích lô anh Tài | 2 | MOBILE / free |
| Giao hàng Ninh Kiều | 2 | MOBILE / free |
| Giao hộ24h | 4 | MOBILE / free |
| Xe du lịch thành phố1 | 3 | MOBILE / itinerary / car,8điểm, không trạm |
| Xe du lịch thành phố3 | 3 | MOBILE / itinerary / car,7điểm, không trạm |

Đã rehearsal ROLLBACK phần chuẩn bị; tạo version PENDING mới và duyệt bằng phiên ADMIN qua API hiện có, sau đó logout. Không đăng nhập owner. Bản cũ giữ nguyên; hai đợt tạo tổng8audit chuẩn bị và phê duyệt qua API. Sau xử lý:14users,13services,12published,0profile PENDING. Cứu hộ24h vẫn FIXED/version1. Hai xe du lịch có hình học đường bộ143/154tọa độ từ8/7điểm đã cung cấp; không tự thêm đường về bến hoặc lịch chạy.

Trạm bus giữ tên Trạm1–22. Thời lượng0placeholder trước đây (Task206 ghi do chưa được cung cấp thời lượng) chuyển thành null/chưa khai báo. Không bịa ảnh, tên trạm thực tế, giờ xuất chuyến hoặc đường về bến. Bộ giả lập vẫn dùng được đường định sẵn của các dịch vụ free mà không biến chúng thành Tuyến công bố.

## Kiểm tra

- API:165tests/13files thuộc services và giả lập đạt, gồm HTTP loopback cách ly; API build đạt. Ca mới gồm tọa độ PATCH MOBILE, ràng buộc loại vị trí, duyệt đổi cờ chia sẻ, metadata trạm/ảnh/liên kết, boat không gọi Directions, dừng đầu/cuối và hành trình tự giao.
- Web:337tests/46files đạt; Web và Admin builds đạt. Cảnh báo bundle lớn/dynamic import hiện có vẫn còn; không mở rộng refactor dependency.
- Flutter:156tests toàn bộ đạt. Kiểm tra lại widget trạm sau sửa ảnh đạt; analyzer8file sạch. ADB không có thiết bị, chưa nghiệm thu native/GPS vật lý.
- Live ADMIN simulation: Du thuyền dùng đúng12điểm/hình học đã công bố, đã thấy marker di chuyển và pause giữ điểm. Stop kiểm chứng0override tài khoản/dịch vụ, online/status/isActive trở về trước test.0owner login/0tài khoản/0booking mới. Receipt `/tmp/loca220-waterway-live-check.json`.
- Kiểm tra sau đợt cuối: DB xác nhận8hồ sơ MOBILE có movementSchemaVersion1,8audit chuẩn bị,0PENDING. API công khai của hai xe du lịch khớp hoàn toàn điểm và hình học đã chuẩn bị; version2 còn APPROVED, version3 được công bố. Receipt đợt hai `/tmp/loca220-tour-normalize-receipt.json`; đối chiếu `/tmp/loca220-final-verification.json`. Không chạy lại bộ kiểm thử mã nguồn vì đợt này chỉ áp dữ liệu đã duyệt.
- Browser CUA: desktop1440, tablet768, mobile390, sáng/tối; đường thủy và hai cờ, trạm/đổi tên/đổi thứ tự giữ mô tả-vị trí, không tràn ngang. Ảnh preview dùng3điểm minh họa trong bộ nhớ, không ghi vào DB. Checkbox18px/label44px đã sửa sau vòng quan sát. Ảnh Flutter dùng font LOCA thật qua widget renderer, không phải ảnh thiết bị.
- Taste lint3component:0FAIL/2WARN; giữ xanh và vòng viền marker vị trí đang chọn vì đây là tín hiệu định vị chức năng có sẵn. Style framed-sheet/seed549134785, giữ palette/type LOCA, không thay shell. Impeccable launcher thiếu quyền thực thi; đã đọc trực tiếp quy tắc craft/Operate để tiếp tục.
- Git diff/check và link file trong phạm vi được kiểm tra; giữ dirty/untracked sẵn có. Không tài khoản mới, migration, .env, dependency/lockfile, commit/push/deploy production.

## File chính

- [Quyết định và cấu trúc](../../architecture/service-movement-220.md).
- [Quy tắc vị trí](../../../apps/api/src/services/service-movement.ts), [JSONB validator](../../../apps/api/src/services/connection-details.ts), [dựng đường](../../../apps/api/src/services/service-area-route.ts), [giả lập](../../../apps/api/src/admin/admin-simulation.service.ts).
- [Wizard Web](../../../apps/web/src/pages/RegisterServicePage.vue), [editor đường/trạm](../../../apps/web/src/ui/components/connection/ServiceRouteMap.vue), [thông tin trạm](../../../apps/web/src/ui/components/connection/RouteStopDetails.vue).
- [Biểu mẫu Flutter](../../../apps/mobile/lib/features/workspace/service_movement_fields.dart), [màn hồ sơ](../../../apps/mobile/lib/features/workspace/service_profile_screen.dart), [marker](../../../apps/mobile/lib/features/map/presentation/widgets/goong_map_view.dart).
- [Chuẩn bị dữ liệu](../../../tools/acceptance/service-movement-prepare-220.mjs), [áp dụng và duyệt](../../../tools/acceptance/service-movement-apply-220.mjs), [live waterway check](../../../tools/acceptance/service-movement-simulation-220.mjs), [preview chỉ đọc](../../../tools/acceptance/service-movement-220.mjs).

## Ảnh

![Lộ trình đường thủy và hai cờ](waterway-desktop.jpg)

![Biểu mẫu điểm dừng Web390px](stations-dark-390.jpg)

![Biểu mẫu điểm dừng Flutter390px](mobile-station-390.png)

## Trạng thái bàn giao

Điểm chờ Goong đã giải quyết: người dùng cho phép triển khai hai hồ sơ còn lại ngày21/11/2026. Prepare chỉ xử lý hai xe đường bộ, bỏ qua sáu hồ sơ đã chuẩn hóa; apply hoàn tất và kiểm chứng như trên. Không còn hồ sơ trong phạm vi chờ chuẩn hóa. Receipt tạm sáu hồ sơ của phiên trước không còn sau khi môi trường khởi động lại; không dựng lại receipt, bằng chứng hiện hành được đối chiếu trực tiếp từ DB/API.


Runtime phiên nghiệm thu UI trước: API3000/Web5173/Admin5174 đã trảHTTP200; preview5198 đã dừng và viewport được khôi phục. Phiên hoàn tất hai hồ sơ đã khởi động lại API3000 và kiểm chứng API công khai; không khởi động lại Web/Admin hoặc chạy giả lập. Phiên ADMIN của script đã logout. Chưa nghiệm thu native/GPS vật lý.

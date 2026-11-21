# Khả dụng shipper — Task194, 11/11/2026

## Nguyên nhân và cách sửa

`collectionBusy` và danh sách dịch vụ trước đây tính cả providerBusy của phiên COMPLETED. Đây là quy tắc Task192 giữ bận cho tới khi shipper bấm sẵn sàng, nên danh sách đang xử lý trống nhưng khách vẫn bị khóa Tiếp tục. Theo yêu cầu mới, chỉ phiên COLLECTION đang ACCEPTED/PICKED_UP/DELIVERED giữ bận. Lịch sử cũ không bị sửa; metadata của phiên kết nối đã đóng được chuẩn hóa khi đọc.

Nhận trực tiếp/chọn đề nghị và thay trạng thái presence được lưu trong cùng giao dịch, theo khóa owner có sẵn. Các hồ sơ delivery AVAILABLE của owner chuyển BUSY, vẫn online/trên bản đồ và không nhận mới. JSON phiên giữ ID và timestamp trạng thái đã tự đổi. Kết thúc tự khôi phục AVAILABLE chỉ nếu trạng thái còn BUSY và timestamp chưa bị thao tác khác thay đổi, hồ sơ còn hoạt động và không có phiên vận chuyển khác. Không bật lại PAUSED/OFFLINE, không tạo online lease hoặc tự bật dịch vụ đã tắt. Publish presence sau commit; broadcast lỗi không biến một giao dịch đã lưu thành thất bại giả.

Web cho đi tiếp các bước soạn nháp, chỉ chặn gửi khi đang có phiên khác và có thông báo lý do cạnh hành động. Bỏ bước bấm sẵn sàng thủ công sau đóng ở Web/Flutter. ServicesService cũng chặn ép AVAILABLE trong lúc còn kết nối vận chuyển, độc lập với số chỗ của generic booking. Lệnh cũ setAvailable giữ cho tương thích, không còn là bước cần thiết để nhận yêu cầu mới; guard bận vẫn theo phiên đang hoạt động.

## File chính

- API: `connections/connections.service.ts`, `connection.domain.ts`; `tracking/online-presence.service.ts`; `services/services.service.ts`; các tests tương ứng.
- Web: `MapDeliveryPanel.vue` và component tests.
- Flutter: `delivery_panel.dart`, `delivery_panel_test.dart`.
- [Thiết kế](../../architecture/delivery-availability-194.md), [quy tắc sản phẩm](../../product/FREIGHT_DESIGN.md#quyết-định-thay-thế-về-tiếp-nhận--2026-11-11), task194 và acceptance script `tools/acceptance/delivery-availability-194.mjs`.

## Bằng chứng

| Kiểm tra | Kết quả |
| --- | --- |
| API liên quan | 84/84 tests, 8 files: connections, online-presence, operating-state. Bao gồm lịch sử bận không làm provider kẹt, tự giải phóng, cấm ép AVAILABLE khi đang có phiên và không tạo lease khi publish. |
| Web | Toàn bộ 243/243 tests, 41 files. Sau tăng mức kiểm tra test mới, chạy lại panel19/19: đi tiếp hai bước được khi bận, có lý do và chặn đúng ở nút gửi. |
| Flutter | 8/8 delivery widget tests; analyzer sạch. Hồi quy kết thúc tự bỏ bận, không còn nút sẵn sàng thủ công. |
| Build | API Nest và Web typecheck/build đạt. Vite còn cảnh báo kích thước chunk/import Goong có sẵn. |
| PostgreSQL | ConnectionsService thật, schema tối thiểu trong DB RAM riêng:26 kiểm tra đạt. Nhận trực tiếp đấu chọn đề nghị công khai qua hai hồ sơ cùng owner chỉ một thành công; hai presence BUSY; đóng tự AVAILABLE; cờ bận lịch sử không chặn mới; PAUSED/OFFLINE và is_active=false được giữ. [Receipt](postgres-acceptance.json). |
| Browser thật | Trang khách5173/dịch vụ5174 hiện có. Mở Giao hộ24h thấy Có thể tiếp nhận, chọn hai điểm, bấm Tiếp tục chuyển sang Hàng hóa; chưa gửi đơn thật. [Ảnh](continue-working.png). |
| Review | `git diff --check` và đường dẫn tài liệu liên quan đạt. |

Không tạo dữ liệu thử trong DB chính hoặc sửa lịch sử/tài khoản/biểu phí; không migration/.env/dependency/lockfile/commit/deploy. DB tạm đã drop trong script; container RAM dừng sau kiểm tra. API3000 và Web5173/5174 giữ chạy. Chưa gửi nhận kết nối thật để nghiệm thu broadcast toàn trình trên dữ liệu chính; giao dịch tự đổi trạng thái được chứng minh bằng PostgreSQL cách ly, broadcast có unit test. Chưa nghiệm thu Android/iOS thật.

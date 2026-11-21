# Task214 — Yêu cầu công khai trước kết nối

## Phạm vi đã kiểm tra

- Bong bóng vận chuyển từ snapshot mine/discovery được API phân quyền; không chứa ghi chú, điểm giao hoặc danh tính riêng. Đóng panel vẫn giữ bubble; hủy, kết nối hoặc hết hạn thì gỡ.
- Khách sửa cùng yêu cầu public COLLECTION PENDING khi còn hạn/chưa kết nối. Giữ ID và thời hạn; vô hiệu hóa đề nghị cũ. Kiểm tra owner, trạng thái, expectedVersion và xung đột chọn đề nghị ở domain.
- Hủy PENDING chỉ xác nhận, không lý do. Từ chối/kết thúc kết nối vẫn cần lý do.
- Di chuyển chỉ bắt buộc điểm đón; thêm/bỏ điểm đến khi tạo hoặc sửa. Vận chuyển bắt buộc cả điểm lấy và điểm giao ở Web/API.

## Bằng chứng mới

- API: `cd apps/api && npm test -- src/connections src/service-requests/domain/booking.spec.ts src/service-requests/booking.service.spec.ts`: **121/121**, 10 file.
- Web: `cd apps/web && npm test -- src/ui/components/MapDeliveryPanel.test.ts src/ui/components/ServiceConnectionPanel.test.ts src/utils/public-delivery-markers.test.ts`: **116/117**. Ca lỗi có sẵn: `own detail hides customer-only actions and distance` kỳ vọng không có “Chỉ đường”, trái với owner directions đã được duyệt; không sửa tính năng để khớp assertion cũ.
- Chạy lại delivery panel + marker sau sửa cuối: **52/52**. Web và API `npm run build` đạt. Web có cảnh báo chunk lớn/dynamic import có sẵn, không phải lỗi build.
- Browser cách ly: HomePage/GoongMap/MapDeliveryPanel thật; API nghiệp vụ giả lập trong bộ nhớ, nền map cục bộ và tuyến thẳng tham khảo. Không tài khoản/DB thật, không kiểm chứng định tuyến đường bộ hoặc đồng bộ nhiều thiết bị bằng fixture này.
- Click bubble mở đúng phiên, sửa nội dung và lưu tăng version; bubble đổi nội dung. Đóng panel giữ bubble. Hủy không lý do thành công, bubble biến mất. 390px không tràn ngang (`documentWidth=viewport=390`), các địa chỉ/nút chọn vẫn dùng được; viewport đã reset.

## Ảnh

- [Sau sửa và đóng panel](bubble-after-close.jpg)
- [Nội dung đã sửa trên cùng phiên](edited-public-request.jpg)
- [Xác nhận hủy không lý do](cancel-without-reason.jpg)
- [Form sửa ở 390px](edit-390.jpg)

## Mã và quy tắc

- [Domain vận chuyển](../../../apps/api/src/connections/connection.domain.ts), [kiểm thử quyền và xung đột](../../../apps/api/src/connections/public-collection-edit.spec.ts).
- [Domain di chuyển](../../../apps/api/src/service-requests/domain/booking.ts), [panel vận chuyển](../../../apps/web/src/ui/components/MapDeliveryPanel.vue), [projection bubble](../../../apps/web/src/utils/public-delivery-markers.ts).
- [Quy tắc sản phẩm](../../product/FREIGHT_DESIGN.md), [API](../../architecture/local-connections-api.md), [workspace](../../architecture/map-delivery-workspace.md).

Chưa nghiệm thu tạo/sửa/hủy trên DB thật hoặc Mobile. Không schema/migration, dữ liệu/tài khoản mới, .env, dependency/lockfile, commit/push/deploy. Fixture tạm đã dừng sau kiểm tra.

# Service Request — review Phase 6

Đây là báo cáo review, không phải bộ quy tắc sản phẩm mới. Các phương án dưới đây chưa được phê duyệt nếu không ghi rõ.

## Phạm vi đã đồng bộ

[SRS](../product/SRS.md), [từ điển](../product/CLASS_DICTIONARY.md), [chức năng](../product/FUNCTIONAL_SPECIFICATIONS.md): Public Request dùng SERVICE_REQUEST ngay từ đầu, service_id có thể NULL trước khi lựa chọn dịch vụ; nhiều OFFER, tối đa một BOOKING; COMPLETED kết thúc kết nối/gặp nhau.
Direct giữ phản hồi 30 giây; chấp nhận tạo booking. Không thêm field/enum hoặc đối tượng nhu cầu công khai riêng. MDJ giữ nguyên.

## State machine hiện có

| Lớp | Bằng chứng hiện tại | Giới hạn |
| --- | --- | --- |
| SERVICE_REQUEST.status | F07 dùng PENDING_ACCEPTANCE; F09 dùng COMPLETED | Chưa có danh mục enum đầy đủ trong từ điển hoặc MDJ |
| REQUEST_OFFER.status | Có thuộc tính varchar | Không có tập giá trị chính thức để lập state machine |
| REQUEST_BOOKING | accepted_at, hai timestamp xác nhận, completed_at | Không thêm status |
| REQUEST_CANCELLATION | side, stage, reason_code, is_penalized | Không thêm status; phân loại sự kiện chưa có tập giá trị |

### Chuyển trạng thái xác nhận được

| Xuất phát | Sự kiện | Kết quả có bằng chứng |
| --- | --- | --- |
| Chưa có Direct Request | Tạo hợp lệ | PENDING_ACCEPTANCE |
| PENDING_ACCEPTANCE | Provider chấp thuận trong hạn | Tạo booking; tên trạng thái request sau chấp thuận chưa xác định |
| Đã ghép nối, chưa kết thúc (mô tả, không phải enum) | Đủ hai xác nhận hợp lệ | SERVICE_REQUEST COMPLETED, booking.completed_at được ghi |
| COMPLETED | Xác nhận lặp/đến muộn | Không mở lại phiên |

PENDING_ACCEPTANCE → COMPLETED không phải chuyển trực tiếp đã được xác nhận; giữa hai mốc còn thiếu tên trạng thái sau chấp thuận.
ACCEPT/REJECT/CANCEL/EXPIRE là hành động trong F07/F10; EXPIRED được dùng như kết quả trong bản F07 trước đồng bộ, chưa đủ bằng chứng coi là enum chính thức. OPEN từng gắn customer_demands và PROVIDER_TO_CUSTOMER từng mô tả chiều luồng, không được chuyển thành enum SERVICE_REQUEST.
Không lấy CANCELLED của SERVICE_PROFILE làm trạng thái SERVICE_REQUEST.

### Chưa đủ căn cứ

- Trạng thái khởi tạo Public Request và toàn bộ trạng thái OFFER.
- Trạng thái sau chấp thuận, từ chối, hủy và hết hạn của request/offer.
- Ảnh hưởng khi một offer khác được chọn, rút/sửa đề nghị, và thao tác đồng thời.
- Thời điểm gán service_id sau lựa chọn so với sau xác nhận thêm của provider.

## Booking policy tối thiểu — chỉ review

| Nội dung | Phân loại | Đề xuất/điểm cần chốt |
| --- | --- | --- |
| Direct response timeout 30 giây | Đã duyệt | Giữ thời gian hệ thống, không tự đổi |
| Public Request dùng chung request; tối đa một booking | Đã duyệt | Bất biến nghiệp vụ, không cần policy nhiều tầng |
| Hai xác nhận mới hoàn tất kết nối | Đã duyệt | Không đồng nghĩa hoàn thành chuyến xe |
| Hiệu lực Public Request | Chưa xác định | Duyệt một khoảng thời gian; không tự gán 30 giây |
| Hiệu lực offer | Chưa xác định | Đề xuất không cho offer được chọn sau hạn request; giá trị cụ thể chờ duyệt |
| Điều kiện nhận booking | Một phần có trong F06/F07 | Module/type phù hợp, dịch vụ AVAILABLE; booking_enabled/default, hạn chế người dùng và GPS cần chốt |
| Lưu policy | Đang đề xuất | Một bộ quy tắc cho module trước; chỉ cần phiên bản/snapshot nếu có yêu cầu thay đổi và truy vết |

Không thêm thuộc tính vào BOOKING_POLICY hoặc triển khai hệ thống policy nhiều tầng.

## Tương thích MDJ và khác biệt còn lại

MDJ có SERVICE_REQUEST, REQUEST_LOCATION, REQUEST_OFFER, REQUEST_BOOKING. Có association request–service với nhãn 0...1 ở đầu service, offer–request, offer–service và request–booking 0..1.
Do đó mô hình có thể biểu diễn hướng dùng chung đã duyệt, nhưng không coi toàn bộ UML đã hoàn chỉnh: bội số cũ nằm trong name thay vì multiplicity; cần review trực quan riêng.
Chưa có liên kết rõ xác định offer được chọn cho booking; không tự tạo cạnh/field hoặc suy ra rằng chọn offer lập tức tạo booking.
booking_enabled, hai estimate OFFER và cancelled_at có trong MDJ nhưng vẫn chưa đồng bộ vào từ điển vì chưa được duyệt trong phạm vi này.
BOOKING_POLICY còn rỗng; hai kiểu dữ liệu SERVICE_REVIEW còn lệch; các khác biệt Phase 4/5 ngoài phạm vi vẫn giữ nguyên.

## Quyết định còn mở và ảnh hưởng

1. Chọn offer tạo booking ngay: ít bước, nhưng provider phải chịu cam kết trong thời hạn offer. Xác nhận thêm: cho kiểm tra lại khả dụng, nhưng cần thời hạn, xử lý khách chờ và cạnh tranh. Chưa chọn phương án.
2. Enum request/offer và bảng chuyển trạng thái: cần duyệt trước khi đặc tả đầy đủ xử lý kết quả cuối.
3. Direct có OFFER hay không; nguồn estimate trước booking và cách lưu dấu offer được chọn.
4. Thời hạn public/offer; giới hạn đồng thời, gửi trùng, lựa chọn cạnh tranh và cách xử lý offer còn lại.
5. Quyền Guest, booking_enabled/default, GPS/estimate thiếu; không tự đặt ngưỡng.
6. Hủy trước/sau chấp thuận, actor hệ thống, quan hệ cancellation và cơ chế xem xét chế tài.

## Phạm vi backend đề xuất sau phê duyệt

Trước hết chốt các mục 1–6 và mapping dữ liệu với mô hình hiện hữu. Sau đó giao riêng thiết kế hợp đồng và xử lý nguyên tử: một booking/request, kiểm tra hiệu lực, quyền sở hữu, gửi lặp và tranh chấp kết quả.
Kiểm thử direct/public, chọn offer đồng thời, chấp thuận so với hết hạn/hủy, hai xác nhận, reconnect và giới hạn chia sẻ vị trí.
Không triển khai backend, schema hoặc migration trong Phase 6; không suy ra tài liệu đã phản ánh runtime.

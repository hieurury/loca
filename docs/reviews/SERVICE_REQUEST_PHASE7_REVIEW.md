# Service Request — Phase 7 review

Báo cáo riêng; PROPOSED/OPEN không phải quy tắc sản phẩm đã duyệt. Không thay thế báo cáo lịch sử Phase 6.

## APPROVED

- Guest chỉ xem bản đồ/tìm/lọc/thông tin công khai/điều hướng; không tạo request/offer/booking, đặt món/bàn/chỗ, đánh giá/quản lý dịch vụ; không dùng Guest Session làm requester.
- Direct phản hồi 30 giây, chấp thuận tạo booking; không bắt buộc OFFER.
- Public dùng SERVICE_REQUEST từ đầu, service_id có thể NULL. Provider gửi OFFER không tạo booking. Khách chọn hợp lệ sau kiểm tra hiệu lực/capacity sẽ tạo booking, không cần provider xác nhận thêm.
- Request có nhiều offer nhưng tối đa một booking thành công. Khách rời ứng dụng được xem lại offer còn hiệu lực; không tự ghép nối.
- Public duration do khách chọn trong giới hạn hệ thống, bắt đầu khi hệ thống chấp nhận tạo. offer.expires_at = MIN(offer.created_at + offer_timeout, request.expires_at).
- Hết hạn trước ghép nối: không nhận/chọn offer hoặc tạo booking, đóng tìm kiếm/thu hồi chia sẻ; muốn tiếp tục tạo request mới; không phạt. Offer không gia hạn request.
- Hạn tìm kiếm không tự hủy booking đã xác lập. Sau ghép nối đóng tìm kiếm, các offer khác không được chọn; chia sẻ riêng theo phiên và đủ hai xác nhận mới COMPLETED (không phải hoàn thành chuyến xe).
- Hủy trước ghép nối không phạt, không tạo booking sau hủy; sau ghép nối lưu người/thời điểm/lý do, đóng phiên, thu hồi chia sẻ; chỉ vi phạm hợp lệ mới tính phạt, không tự phạt lỗi mạng/GPS/sự cố khách quan.
- Capacity theo module/loại dịch vụ và SERVICE, không giới hạn chung theo owner; pending request/offer không mặc nhiên chiếm capacity. Booking hợp lệ sử dụng capacity, phải kiểm tra lại lúc tạo. Mặc định theo module/type, có thể cấu hình SERVICE trong giới hạn hệ thống.

## State machine

| Lớp | APPROVED/bằng chứng tên hiện có | OPEN |
| --- | --- | --- |
| SERVICE_REQUEST.status | PENDING_ACCEPTANCE trong F07; COMPLETED trong F09 | Tên trạng thái public ban đầu, sau ghép nối, từ chối, hủy, hết hạn |
| REQUEST_OFFER.status | Có field varchar, chưa có danh mục giá trị | Tên trạng thái đầu, được chọn, từ chối/rút, hết hiệu lực |
| REQUEST_BOOKING | accepted_at, hai xác nhận, completed_at | Không thêm status |
| REQUEST_CANCELLATION | Sự kiện với side/stage/reason_code/is_penalized | Không thêm status; các tập phân loại còn thiếu |

Các hành động ACCEPT/REJECT/CANCEL/EXPIRE không tự trở thành tên enum. Không tái sử dụng OPEN của đối tượng nhu cầu riêng cũ hoặc CANCELLED của hồ sơ dịch vụ.

| Xuất phát | Sự kiện | Kết quả xác nhận được |
| --- | --- | --- |
| Chưa có direct request | Tạo hợp lệ | PENDING_ACCEPTANCE |
| PENDING_ACCEPTANCE | Provider chấp thuận hợp lệ, đủ capacity | Tạo BOOKING; enum request sau chấp thuận OPEN |
| Public đang tìm kiếm (mô tả, không phải enum) | Khách chọn offer hợp lệ, đủ capacity | Một BOOKING, đóng lựa chọn offer khác; enum OPEN |
| Chưa ghép nối | Request hết hạn/khách hủy | Không booking mới; enum OPEN; không phạt |
| Đã ghép nối | Hạn tìm kiếm trôi qua | Giữ booking, không đổi chỉ vì hạn tìm kiếm |
| Phiên hợp lệ | Hai xác nhận hợp lệ | COMPLETED và completed_at |
| Đã ghép nối | Hủy hợp lệ | Sự kiện hủy, đóng quyền phiên; enum OPEN |

## BOOKING_POLICY và timeout

| Nội dung | Nhãn | Kết luận |
| --- | --- | --- |
| Direct 30 giây | APPROVED | Giữ nguyên |
| Giá trị/lựa chọn/min/max Public duration | OPEN | 5 phút là ví dụ, không phải mặc định |
| Giá trị offer_timeout | OPEN | 60 giây là ví dụ, không phải mặc định |
| Giới hạn offer bằng request | APPROVED | Công thức MIN; không kéo dài request |
| Quy tắc policy tối thiểu | PROPOSED | Mô tả thời hạn và điều kiện nhận booking; chưa cần rule engine/override nhiều tầng |
| Field/phiên bản/lưu trữ policy | OPEN | Không thêm field BOOKING_POLICY |

## Capacity và cạnh tranh

APPROVED: định hướng module/type/SERVICE và kiểm tra lại lúc booking; không thêm SERVICE_MODULE_CONFIG.
OPEN: đơn vị, giới hạn cụ thể từng module, quyền override, mapping lưu trữ, thời điểm hoàn trả capacity khi gặp nhau/hủy và liên hệ BUSY/AVAILABLE. COMPLETED là kết nối, không được tự suy ra chuyến xe kết thúc hay capacity vận chuyển đã rảnh.
PROPOSED: xác lập booking và sử dụng capacity như một quyết định không thể vượt giới hạn; yêu cầu gửi lặp trả cùng kết quả, không nhân booking. Đây là hướng thiết kế xử lý, chưa chọn cơ chế kỹ thuật.
OPEN: ưu tiên giữa chọn offer/chấp thuận với hủy/hết hạn/hoàn tất, xử lý tại đúng mốc expires_at; giới hạn số request hoặc offer của khách/provider; rút/sửa/gửi lại offer.

## Hủy và chế tài

APPROVED: không phạt hủy trước ghép nối/hết hạn, chỉ đếm vi phạm hợp lệ sau ghép nối theo điều kiện; không tự kết luận lỗi khách quan.
OPEN: điều kiện xác nhận vi phạm, ngưỡng, cửa sổ thời gian, loại chế tài, tự áp dụng hay đề xuất, cách xem xét/gỡ và lưu lịch sử. Không đặt con số.
OPEN: lưu hủy trước ghép nối thế nào; actor hệ thống/NULL cancelled_by; tranh chấp và bằng chứng.

## Chênh lệch mô hình cần duyệt riêng

- MDJ giữ nguyên: có các lớp/quan hệ request, offer, booking và service_id có nhãn bội số tùy chọn; chưa chuẩn hóa multiplicity cũ nằm trong name.
- Điểm đến tùy chọn đã là yêu cầu chức năng nhưng REQUEST_LOCATION hiện chỉ có một location; chưa có vai trò điểm đón/đích hoặc cấu trúc lưu. Không thêm field/lớp.
- duration Public được dùng làm đầu vào tính expires_at, chưa có thuộc tính duration; không tự thêm vì có thể chỉ cần lưu expires_at. Lựa chọn cách lưu OPEN.
- Chưa có mapping offer được chọn vào booking/request; cần chốt khả năng truy vết, giữ quan hệ cũ.
- booking_enabled, estimate OFFER, cancelled_at vẫn lệch MDJ/từ điển; không thêm field hoặc sửa kiểu trong Phase 7.
- SERVICE_REVIEW.rating/created_at còn lệch kiểu; PK/FK, nullability và một số composition/bội số cần review riêng.
- Capacity, policy và lịch sử tính vi phạm chưa có mô hình lưu đủ; không suy ra phải tạo lớp mới.

## Backend tiếp theo — chưa triển khai

1. Chốt enum, timeout/giới hạn, cạnh tranh, capacity và mapping điểm đến/offer; tách quyết định cần cho booking tối thiểu khỏi mở rộng chưa cần.
2. Giao riêng đối chiếu source/schema hiện có với product; không sửa hệ thống chỉ từ review tài liệu.
3. Sau duyệt: thiết kế quyền USER, tạo direct/public, lưu offer, lựa chọn/booking nguyên tử và chống lặp, thời hạn, hủy, quyền vị trí, hai xác nhận.
4. Kiểm thử race booking/capacity/hết hạn/hủy, Guest bị chặn, offer không tự booking, booking tồn tại qua hạn tìm kiếm và không tự phạt lỗi khách quan.

# Phase 9 — Service Request, policy và khả dụng

Báo cáo review/developer; các mục PROPOSED/OPEN chưa phải quy tắc product đã duyệt.
Nguồn: [SRS](../product/SRS.md), [từ điển](../product/CLASS_DICTIONARY.md), [chức năng](../product/FUNCTIONAL_SPECIFICATIONS.md), [MDJ](../product/CLASS_DIAGRAM.mdj), [review 6](SERVICE_REQUEST_PHASE6_REVIEW.md), [review 7](SERVICE_REQUEST_PHASE7_REVIEW.md) và đề xuất Phase 8 trong cuộc trao đổi. Không có file review Phase 8 tại thời điểm kiểm tra; không dựng lại thành lịch sử đã duyệt.

## APPROVED — phần đã đồng bộ

- SERVICE_REQUEST quản lý khám phá/ghép nối/kết nối; REQUEST_BOOKING ghi ghép nối và hai xác nhận.
- COMPLETED nghĩa hai bên đã gặp, không nghĩa hoàn tất vận chuyển. Presence có thể tiếp tục BUSY, không tự AVAILABLE hoặc giải phóng capacity do COMPLETED. Provider chủ động khôi phục khả dụng sau phục vụ, với điều kiện tiếp nhận còn hợp lệ.
- Phân biệt khả dụng vận hành, sử dụng capacity và khả năng nhận booking. Không áp capacity=1 toàn cục; một booking không tự làm mọi dịch vụ đa capacity ngừng nhận.
- Direct 30 giây; public nhiều offer, khách chọn hợp lệ sau kiểm tra request/offer/provider/service/capacity/concurrency mới tạo duy nhất một booking; không thêm bước provider xác nhận lại.
- Hủy trước ghép nối/hết hạn tự nhiên không phạt; sau ghép nối ghi nhận và đánh giá riêng. Người hủy không nhất thiết chịu trách nhiệm. Hạn chế đúng module/hành động, không mặc nhiên khóa USER.

## C. Request state machine — đề xuất cuối, chưa áp dụng

Giá trị xác nhận được: PENDING_ACCEPTANCE (F07), COMPLETED (F09). Các tên còn lại đều PROPOSED; EXPIRED từng là mô tả kết quả chưa có danh mục enum chính thức. ACCEPT/REJECT/CANCEL/EXPIRE là hành động.

| Trạng thái | Vào trạng thái / thao tác và điều kiện chuyển | Tiếp theo | Kết thúc |
| --- | --- | --- | --- |
| PENDING_ACCEPTANCE (hiện có) | Direct tạo; provider chấp thuận còn hạn/đủ điều kiện và capacity, từ chối, khách hủy, hết hạn | ACCEPTED / REJECTED / CANCELLED / EXPIRED | Không |
| PENDING_OFFERS (PROPOSED) | Public tạo; nhận offer, khách chọn hợp lệ, hủy hoặc hết hạn | ACCEPTED / CANCELLED / EXPIRED | Không |
| ACCEPTED (PROPOSED) | Booking đã xác lập duy nhất; theo dõi phiên, xác nhận gặp hoặc hủy hợp lệ | COMPLETED / CANCELLED | Không |
| COMPLETED (hiện có) | Hai xác nhận hợp lệ; xem lịch sử, lặp thao tác trả kết quả cũ | Không | Có |
| REJECTED (PROPOSED) | Provider từ chối direct trước ghép nối; không dùng khi một public offer bị từ chối | Không | Có |
| CANCELLED (PROPOSED) | Hủy hợp lệ trước/sau ghép nối; xem lịch sử | Không | Có |
| EXPIRED (PROPOSED) | Hết hạn khi chưa booking; xem lịch sử, cần request mới để tìm tiếp | Không | Có |

Hai luồng dùng chung ACCEPTED và các kết quả cuối; chỉ phân biệt hai giai đoạn chờ. Không thêm trạng thái có offer/đã đến/mất mạng hoặc vận chuyển. Xác nhận một phía nằm ở timestamp, không thêm enum.
OPEN: thời điểm chính xác tại hạn, quyền hủy sau một xác nhận, actor hệ thống, bằng chứng no-show. Không chuyển ACCEPTED thành EXPIRED do hạn tìm kiếm. COMPLETED không tự AVAILABLE.

## D. Offer state machine — đề xuất cuối, chưa áp dụng

| Trạng thái PROPOSED | Điều kiện vào / chuyển | Tiếp theo | Kết thúc |
| --- | --- | --- | --- |
| PENDING | Provider gửi, request còn nhận đề nghị; khách chọn/từ chối, provider rút, hết hạn hoặc parent đóng | ACCEPTED / REJECTED / WITHDRAWN / EXPIRED / INVALIDATED | Không |
| ACCEPTED | Khách chọn và booking xác lập thành công cùng quyết định; không chỉ mới click | Không | Có |
| REJECTED | Khách từ chối riêng offer; parent tiếp tục tìm | Không | Có |
| WITHDRAWN | Provider rút pending trước khi khách chọn thành công; parent tiếp tục tìm | Không | Có |
| EXPIRED | Hết hạn offer hoặc parent hết hạn khi chưa ghép nối | Không | Có |
| INVALIDATED | Parent bị hủy hoặc offer khác thắng trước hạn | Không | Có |

Cả sáu tên chưa duyệt. Quyền rút/từ chối từng offer cũng là PROPOSED. Giữ ACCEPTED cho offer đã thắng kể cả booking bị hủy sau đó. Không có SELECTED trung gian vì chọn thành công và booking phải cùng quyết định.
PROPOSED: khi request đóng do offer thắng/hủy, ghi nguyên nhân đóng, tránh background processing trễ biến lịch sử INVALIDATED thành EXPIRED. Tính hiệu lực khi thao tác vẫn kiểm tra parent và deadline, không phụ thuộc status cập nhật nền.

## E. Presence và capacity — giải pháp nhỏ nhất có thể mở rộng

APPROVED: presence quản lý vận hành; không dùng số request ACCEPTED làm toàn bộ mức sử dụng. COMPLETED kết nối không chứng minh tài nguyên vận chuyển rảnh.
PROPOSED: giữ presence là trạng thái vận hành chủ động; điều kiện nhận booking được tính từ quyền, enablement, khả dụng và capacity module. Bắt đầu bằng cấu hình logic module/type và phần ghi đè SERVICE+MODULE; chưa tạo lớp/bảng.
Với Ride Hailing một đơn vị phục vụ, booking hợp lệ chiếm năng lực; sau gặp nhau vẫn chiếm cho tới provider báo phục vụ xong/khôi phục. Mặc định 1 chỉ được dùng nếu duyệt cho loại dịch vụ cụ thể.
Với đa capacity cần số lượng sử dụng riêng theo module/tài nguyên/thời gian, không tự BUSY toàn cục khi một booking tồn tại.
Food: đơn đang xử lý; Table: chỗ/bàn theo khoảng; Tour: ghế theo chuyến; Appointment: nguồn lực theo lịch. Đây là hướng mở rộng, không triển khai các module này.
OPEN: đơn vị đo, mức tiêu thụ, cách giải phóng, quyền override và phạm vi BUSY toàn SERVICE so với module. Cần duyệt quy tắc trả capacity khi hủy và cách tránh lệnh AVAILABLE lặp làm giảm sử dụng hai lần.
PROPOSED lộ trình: Ride Hailing tối thiểu có thể dùng presence BUSY như chặn nhận mới cho loại đã duyệt một đơn vị, không gọi đó là bộ đếm booking. Chỉ chọn cách này khi quy định rõ khôi phục thủ công và đồng bộ lúc tạo booking. Khi hỗ trợ nhiều đơn vị, dùng sổ sử dụng theo SERVICE+MODULE và tài nguyên nếu cần; không đếm request chưa COMPLETED vì sẽ trả năng lực quá sớm.

## F. Timeout và BOOKING_POLICY

| Tham số | Nhãn | Giá trị |
| --- | --- | --- |
| Direct response | APPROVED | 30 giây |
| Public default/min/max | PROPOSED | 5 phút / 1 phút / 15 phút |
| Offer response | PROPOSED | 60 giây |

APPROVED: offer_expires_at=MIN(offer.created_at+offer_timeout,request_expires_at); offer không gia hạn request; request hết hạn làm pending offer không dùng được; booking trước hạn không tự hủy.
PROPOSED cấu hình tối thiểu: một policy theo module, năm tham số trên, giới hạn min<=default<=max và timeout dương. Không rule engine hoặc ghi đè policy nhiều tầng. Cấu hình capacity tách khỏi thời hạn, không nhét tất cả vào policy.
PROPOSED: hệ thống lấy thời gian có thẩm quyền sau khi giành quyền quyết định; chỉ thành công khi now<expires_at (đúng hạn từ chối), kiểm tra cả request và offer. Không dùng timestamp client hoặc thời gian transaction bắt đầu nếu đã chờ lâu.
Thông báo trễ không kéo dài hạn. Reconnect đọc snapshot chính thức và thời gian còn lại; gửi lại cùng command trả kết quả cũ. Expiration worker chỉ cập nhật biểu diễn, không quyết định quyền chọn offer đã quá hạn.
PROPOSED schema policy tối thiểu (chưa thêm): id, config_module_id, direct_response_timeout_s, public_default_duration_s, public_min_duration_s, public_max_duration_s, offer_response_timeout_s. Cách giữ phiên bản cấu hình nếu thay đổi là OPEN; deadline đã ghi của request/offer không tự đổi theo cấu hình mới.

## G. Hủy và restriction

APPROVED: trước ghép nối không phạt; sau ghép nối ghi cancellation rồi đánh giá trách nhiệm/vi phạm riêng. Tự hết hạn, lỗi mạng/GPS không tự phạt. Actor hủy khác bên chịu trách nhiệm.
PROPOSED: chỉ một kết luận vi phạm hợp lệ trên một sự kiện cho một bên, có chứng cứ, lý do, người/hệ thống đánh giá; chống đếm lại và cho phép sửa kết luận có lịch sử. Một xác nhận gặp nhau hoặc báo no-show một phía không đủ tự kết tội.
PROPOSED từ Phase 8: 3 vi phạm xác nhận trong 7 ngày trượt, hạn chế 24 giờ, ADMIN duyệt trước. Đây là phương án thí điểm, chưa mặc định áp dụng; chưa tự tăng bậc.
OPEN: thống kê theo bên/hành động/module hay theo SERVICE; mốc starts_at khi ADMIN duyệt; cửa sổ đếm khi xét trễ; cơ chế gia hạn/gỡ. Khuyến nghị không kéo dài restriction do retry.
PROPOSED: hết ends_at thì không còn hiệu lực; ADMIN có thể gỡ sớm/hủy kết luận với lý do và lịch sử. USER.status không tự LOCKED do hạn chế booking; lọc quyền theo module/hành động. Không triển khai tự động xử phạt.

## H. Khoảng thiếu và schema đề xuất — không áp dụng

CRITICAL = cần cho hành vi đã duyệt; IMPORTANT = cần độ bền/truy vết; OPTIONAL = có thể hoãn. Tên field dưới đây là ứng viên, chưa tạo.

| Mức | Lớp / hiện trạng | Đề xuất rõ và lý do |
| --- | --- | --- |
| CRITICAL | REQUEST_BOOKING đã có request_id và timestamps | Ràng buộc UNIQUE/PK request_id; FK đúng request; completed_at chỉ khi đủ hai xác nhận |
| CRITICAL | SERVICE_REQUEST có requester/service/type/status/expires_at | Chốt enum; service_id nullable lúc public chưa ghép, bắt buộc khi booking; requester phải USER hợp lệ; deadline và request mode/visibility phải phân biệt được direct/public |
| CRITICAL | REQUEST_OFFER có request/service/status/expires_at | FK, enum, offer deadline không vượt parent; tối đa một offer thắng/request; booking/request/service được chọn phải cùng dữ liệu |
| CRITICAL | REQUEST_LOCATION chỉ một location | Chọn cách lưu destination_location tùy chọn hoặc cấu trúc vai trò địa điểm; không bắt điểm đón đã duyệt trở thành tùy chọn. Thông tin mô tả đón/đích có thể tùy chọn |
| CRITICAL | SERVICE_PRESENCE có status; chưa có accounting capacity | Duyệt mapping năng lực đang phục vụ qua COMPLETED; nếu đa capacity, cần định danh SERVICE+MODULE, đơn vị/limit và mức sử dụng/phạm vi tài nguyên. Không dùng COUNT(request chưa completed) |
| CRITICAL | CONFIG_MODULE/SERVICE_TYPE_MODULE/SERVICE có enablement/type/owner | Xác định module của request: ứng viên config_module_id nếu không suy ra duy nhất; cấu hình SERVICE+MODULE và mặc định type/module chỉ sau duyệt |
| IMPORTANT | BOOKING chưa có selected offer | Ứng viên selected_offer_id nullable cho direct, FK OFFER, cùng request/service; truy vết offer public được chọn |
| IMPORTANT | MDJ có booking_enabled, cancelled_at, offer estimates; từ điển thiếu | Đồng bộ ý nghĩa/default/NULL trước thêm hoặc đổi bất cứ field nào |
| CRITICAL trước chế tài | CANCELLATION có cancelled_by/side/stage/reason/is_penalized | Cần phân biệt responsible_user_id với actor và bản ghi đánh giá riêng (cancellation_id, responsible_user_id, quyết định, căn cứ, thời điểm/người đánh giá); không thêm status cho CANCELLATION |
| CRITICAL trước chế tài | USER_RESTRICTION có user/type/level/starts/ends/source | Phạm vi config_module_id/action và liên kết quyết định căn cứ; cách gỡ có revoked_at/revoked_by/reason hoặc lịch sử tương đương. Không khóa toàn USER |
| IMPORTANT | Chưa có command identity trong model | Kho lưu idempotency theo actor/action/key, payload hash và kết quả; tên/cách lưu cần thiết kế riêng |
| IMPORTANT | Policy cấu hình chưa có dữ liệu | Các tham số policy tại mục F; FK module, giới hạn dương; cơ chế truy vết policy áp dụng khi thay đổi |
| OPTIONAL | duration chưa lưu | Có thể suy ra từ created_at/expires_at, chỉ lưu nếu cần bảo toàn lựa chọn gốc |

Không tự tạo Trip Management, status booking/cancellation hoặc bảng CUSTOMER_DEMAND. Không xóa hoặc thay thế các association hiện hữu.
Các khác biệt multiplicity nằm trong name, các cạnh trùng/aggregation và hai kiểu SERVICE_REVIEW tiếp tục để review riêng.

## I. Concurrency và idempotency — đề xuất triển khai sau duyệt

Bất biến: tối đa một booking và offer thắng/request; không booking từ request hủy/hết hạn, offer hết hạn/rút; không vượt capacity; COMPLETED/CANCELLED loại trừ; retry không nhân kết quả; notification không quyết định thành công.

| Race | Quyết định hợp lệ / ranh giới transaction |
| --- | --- |
| Chọn hai offer | Khóa/equivalent CAS request, offer được chọn và capacity module; chỉ một booking thắng, offer còn lại không tạo booking |
| Nhiều direct cùng dịch vụ | Cho tối đa khả năng tiếp nhận; bảo vệ chung tài nguyên capacity/presence, không chỉ khóa từng request |
| Hủy vs chấp thuận | Quyết định hợp lệ được xác lập trước thắng; command hủy trước ghép nối không được âm thầm đổi thành hủy sau ghép nối |
| Chọn vs hết hạn request/offer | Kiểm tra now<deadline bên trong phần quyết định sau chờ; muộn bị từ chối dù status nền còn pending |
| Rút vs chọn offer | Nếu duyệt withdrawal: rút thắng thì không booking; chọn thắng thì không rút offer đã ACCEPTED, hủy phiên là thao tác riêng |
| Hủy vs xác nhận thứ hai | Cùng khóa/quyền quyết định request/booking; chỉ một kết quả cuối. Một xác nhận chưa chặn hủy theo quyền; chi tiết quyền OPEN |
| Provider đổi availability vs booking | Cùng kiểm soát service/module eligibility+capacity; không tạo booking dựa trên snapshot AVAILABLE cũ |
| Reconnect/gửi lặp | Actor+action+key duy nhất; cùng key/nội dung trả kết quả đã ghi, khác nội dung từ chối; không replay làm phạt/release lặp |

Transaction: xác lập booking + kết quả request/offer + chiếm capacity; hủy + sự kiện + thu hồi quyền và release nếu quy tắc module cho phép; hai xác nhận + COMPLETED. Truyền thông bên ngoài sau commit qua cơ chế retry/outbox tương đương, không giữ khóa trong lúc gửi push.
Ràng buộc DB đề xuất: UNIQUE booking.request_id, partial unique offer thắng/request sau khi enum duyệt, FK và kiểm tra thời gian/số không âm; quan hệ liên bảng và capacity cần transaction/khóa hoặc conditional update, không chỉ CHECK riêng từng hàng. Thứ tự khóa ổn định, retry deadlock có giới hạn và cùng idempotency key.
Việc đổi khả dụng thủ công phải kiểm tra quyền và các điều kiện tiếp nhận; cách cập nhật mức sử dụng khi provider báo phục vụ xong là OPEN, không được xóa booking lịch sử.

## J. Quyết định còn cần phê duyệt

1. Bảy enum request và sáu enum offer; quyền reject/withdraw, có cho sửa/gửi lại offer không.
2. Các số 5/1/15 phút, 60 giây và biên now<expires_at.
3. Cách Ride Hailing duy trì mức sử dụng sau gặp nhau, trả năng lực thủ công, và áp dụng cho multi-capacity; đơn vị/override.
4. Module identity của request, selected offer, điểm đến và cấu hình policy/accounting tối thiểu.
5. Tiêu chí trách nhiệm, ngưỡng 3/7 ngày/24 giờ, ADMIN duyệt trước, scope restriction, gỡ và lịch sử.
6. Thứ tự quyết định giữa các thao tác cạnh tranh, idempotency retention, quyền hủy sau một xác nhận và actor hệ thống.

## K. Phạm vi tiếp theo

Duyệt các điểm chặn enum/capacity/deadline và schema tối thiểu; đồng bộ product/MDJ theo phê duyệt riêng, kiểm tra trực quan giữ ID/cạnh. Sau đó giao riêng khảo sát source/schema, lập kế hoạch migration an toàn và bộ test quyền, race, retry, deadline, presence BUSY qua COMPLETED. Chưa triển khai backend hoặc migration trong Phase 9.

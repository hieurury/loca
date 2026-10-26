# Tích hợp điều phối đặt xe và bản đồ

## Phạm vi đã được giao

Admin quản lý tiếp nhận, trần capacity, chính sách và xét duyệt hủy trong apps/admin. Web khách/chủ dịch vụ làm việc ngay trên bản đồ hiện hữu; /connections chuyển tiếp về bản đồ để giữ liên kết cũ. Không đưa bảng điều khiển quản trị hoặc nút mô phỏng vào Web người dùng.

## Luồng và giao diện

- Chi tiết dịch vụ → Đặt phương tiện → chọn điểm đón/điểm đến trên bản đồ hoặc lấy GPS theo lựa chọn → xem tóm tắt (dịch vụ, điểm đón, tuyến dự kiến nếu có, hạn phản hồi) → xác nhận gửi.
- Bảng đặt xe dùng chung vùng sidebar trái với chi tiết/danh sách; chỉ một bảng chiếm vùng này tại một thời điểm. Bấm từ dịch vụ cụ thể giữ tên dịch vụ, không mở select rỗng; dịch vụ chưa tiếp nhận không được gửi yêu cầu.
- Sau xác nhận gửi, khách thấy sidebar đang yêu cầu và đếm ngược theo expiresAt/serverTime. Refresh khôi phục yêu cầu đang chờ; chạm đóng bảng không được coi là hủy.
- Provider nhận thông báo nổi có số yêu cầu/thời hạn; click mới mở yêu cầu để xem điểm đón và chọn Chấp nhận kết nối/Từ chối. Đồng bộ request không tự mở bảng và không tự accept.
- Khi server xác nhận ACCEPTED, mở sidebar Kết nối riêng; ẩn marker dịch vụ công khai/bộ lọc và đợi map load và focus điểm hẹn một lần theo request id. Bản đồ chỉ bổ sung điểm hẹn/vị trí riêng có quyền; dẫn đường và chia sẻ/dừng GPS giữ theo lựa chọn.
- Không đóng phiên theo timeout tìm kiếm, cập nhật vị trí, mất mạng tạm thời hay refresh token của cùng tài khoản. Chỉ server báo COMPLETED (đủ hai xác nhận) hoặc CANCELLED mới kết thúc kết nối đang nhận; logout/đổi tài khoản gỡ dữ liệu riêng tại client, không biến thành hủy booking.
- COMPLETED không tự trả AVAILABLE. Khi server đóng kết nối, bỏ route/vị trí riêng và trả bộ lọc/marker khám phá; terminal state vẫn có thể xem trong bảng yêu cầu.
- Chiều ngược: khách chọn loại xe và gửi nhu cầu công khai; provider gửi/rút đề nghị; khách xem/chọn/bỏ qua trước hết hạn.
- Bận, từ chối, hết hạn, offer mất hiệu lực, lỗi mạng và GPS không khả dụng có nội dung xử lý riêng. Không tự gửi lại một lệnh thay đổi dữ liệu bằng key mới khi kết quả chưa rõ.
- Tọa độ chọn trên bản đồ là điểm hẹn do người dùng chọn, không phải vị trí GPS của họ. Không dùng tâm bản đồ cố định làm GPS. Không phát GPS giả trong runtime thật.

## Kiểm chứng

Giữ unit/integration regression của timeout, phân quyền, idempotency và giao dịch. Thay UI nghiệm thu bằng bảng nổi sản phẩm; công cụ QA nằm ngoài đường vào sản phẩm. Nghiệm thu qua ba phiên đã đăng nhập, API/DB dev được phép. Không ghi đè tài liệu product/MDJ đã duyệt, không migration/commit/deploy.


### Kiểm chứng UI luồng trái/thông báo — 2026-10-21

- Web: build đầy đủ và26 test đạt (12 test component kết nối,14 test HTML);18 test API booking/domain đạt.
- Bổ sung kiểm tra: sidebar chờ khôi phục/đếm ngược; provider phải click thông báo rồi accept; không tự accept; ACCEPTED qua hạn tìm kiếm/một xác nhận; hoàn tất/hủy; giữ phiên khi refresh token cùng người dùng hoặc lỗi đồng bộ tạm thời.
- Đã quan sát bản đồ thật: chọn dịch vụ → chi tiết → sidebar trái, giữ đúng tên và chặn gửi nếu dịch vụ chưa sẵn sàng. Chưa nghiệm thu lại hai tài khoản chạy đồng thời trong phiên chỉnh này; không đổi readiness/capacity hoặc DB để ép test thành công.

- Sau ủy quyền dùng tài khoản/cấu hình: dev-booking-smoke trên API/DB dev đạt21/21 với tài khoản thật, gồm race accept/two confirmations/cancel/private ACL. UI hai phiên vẫn chưa nghiệm thu lại vì browser origin gate từ chối localhost5173; không suy từ API thành đã đạt UI.

## Sidebar xem trước — Task 126 (2026-10-21)

- Web dùng hồ sơ công khai `/services/:id`, kết hợp availability từ `/connections`. Ảnh bìa chuẩn hóa `backgroundUrl`/`coverImageUrl`. Không truy vấn hồ sơ private của owner để điền giới tính hoặc tự tạo số sao.
- `booking-location.ts` chỉ trả điểm giả lập khi Vite DEV; HomePage và panel dùng chung điểm ĐH Cần Thơ. Production mặc định GPS thiết bị, lỗi GPS cho phép chọn thủ công. Vị trí mô phỏng có nhãn, không gửi với source GPS hoặc mở GPS thiết bị trong luồng chia sẻ ở bản DEV.
- Panel tính song song các chặng độc lập qua proxy Directions có sẵn: tài xế công khai → điểm đón, khách → điểm đón, điểm đón → điểm đến tùy chọn. Chặng khách bằng 0 được trình bày là đã ở điểm đón. Khách đi tới điểm đón hiện dùng ước tính đường bộ bằng bike vì proxy chưa có walking; không gọi là thời gian đi bộ.
- `preview-routes` và `drawBookingRoutes` vẽ từng LineString, dùng primary cho tài xế/chuyến đi và accent cho khách; marker hiện ETA. Loại kết quả lỗi thời bằng generation khi đổi điểm, đóng hoặc unmount; xóa preview khi rời draft. Đổi style khôi phục tuyến, không nối hai chặng thành đường giả.
- Nút Đặt phương tiện gọi create trực tiếp; không thay backend command, idempotency, accept, capacity hay private ACL. Estimate chỉ hỗ trợ xem trước, chưa lưu vào booking và chưa xác lập giá cước.

## Chờ phản hồi Direct — Task 127

Khách có PENDING_ACCEPTANCE được hiển thị tín hiệu kết nối User → Car, countdown và nút hủy. Countdown về0 chỉ báo đang kiểm tra; server EXPIRED mới mở thông báo chưa phản hồi và Đặt lại. Retry kiểm tra availability mới nhất, tạo request mới với thông tin chuyến cũ qua command/idempotency hiện hành; không hồi sinh request cũ. Hủy trước accept gửi cancel với expectedStatus, không dùng biểu mẫu lý do của hủy sau accept.

`waiting-map` mang request, vị trí khách và hồ sơ dịch vụ công khai. HomePage chiếu đúng hai marker (khi public service có tọa độ), ẩn marker khám phá, category filter và user marker mặc định bị trùng. Camera fit bounds chừa sidebar/navbar/controls hoặc bottom sheet trên mobile, giữ zoom tối đa16.5, cập nhật lại khi resize hoặc dữ liệu vị trí thay đổi. Không có tọa độ dịch vụ thì không bịa vị trí; không đọc private position trước ghép nối. Khi request kết thúc hoặc accept, xóa waiting-map và bàn giao lại luồng map hiện hành.

## Giản lược đầu vào Web — Task 128

Theo yêu cầu người dùng, nút bản đồ là Yêu cầu dịch vụ, chỉ mở các yêu cầu đang chờ/đang kết nối. Bỏ tìm phương tiện công khai, làm mới và lịch sử ở bảng này; form trực tiếp chỉ có nút Chọn điểm đón và giá trị Điểm đón. Không còn nhập điểm đến, khôi phục GPS hay Tìm xe khác. GPS mặc định và chọn điểm thủ công giữ nguyên; luồng Direct/wait/timeout/retry/accept vẫn dùng backend hiện hành. Module Public và dữ liệu lịch sử vẫn giữ ở backend, không bị xóa hoặc coi là bị loại khỏi phạm vi sản phẩm.

UI lấy availability từ snapshot, không lấy trạng thái AVAILABLE công khai thay cho quyền booking. Dịch vụ không có trong cấu hình booking hiển thị “Dịch vụ chưa được bật tính năng đặt phương tiện…”, dịch vụ hết chỗ/chưa sẵn sàng có lý do riêng. Không tự cấp capacity hoặc bật module qua thay đổi UI. DB đọc chỉ cho thấy Xe Ôm Chú Ba AVAILABLE nhưng không có capacity/module config, Taxi Task121 có capacity1 và enabled.

## Điều kiện nút trên chi tiết dịch vụ — Task 129

Snapshot `/connections` bổ sung `bookingEnabled = eligible && enabled`, tách khỏi `available` (còn xét presence/capacity). ServiceConnectionPanel phát booking-services từ snapshot sang HomePage; chi tiết nhận hai prop bookingEnabled/bookingAvailable. Không suy ra quyền đặt từ slug taxi/xe-om hoặc public AVAILABLE. Không có xác nhận capability, kể cả trước khi đăng nhập/đồng bộ, thì ẩn nút; capability bật nhưng tạm bận thì hiện nút chưa nhận khách ở trạng thái disabled. Backend vẫn kiểm tra command như trước. Không thay DB/capacity/quyền truy cập.

Chi tiết dùng ảnh bìa đầy ngang/avatar tròn giữa, nhóm chỉ đường/liên hệ hai cột, đặt xe thành hành động riêng nếu có capability. Bỏ hàng Giờ hoạt động chưa có nguồn dữ liệu. Khi mở lại hoặc đổi dịch vụ, cuộn nội dung về đầu để tránh ảnh bìa bị cắt do vị trí cuộn cũ.


## Điều hướng riêng sau ACCEPTED — Task 130

HomePage chuyển sang ConnectionNavigation, ẩn toàn bộ discovery/controls/drawer và chặn tương tác public. connection-lock lưu duy nhất id phiên trong sessionStorage, router đồng bộ trạng thái khi chuyển trang; lỗi mạng giữ khóa và màn khôi phục. Server terminal mới mở lại UI. ServiceConnectionPanel chiếu phiên/booking/serverTime/private positions và giữ các command xác nhận/hủy hiện hành.

GoongMap dùng arrow riêng48px, center theo vị trí mình, pitch55°, zoom17.5 và bearing theo tuyến; peer marker nhỏ. Chế độ toàn tuyến fit bounds chừa HUD; trở lại follow bám vị trí. Thoát phiên gỡ marker/tuyến và phục hồi camera/padding/input. Không dùng singleton điều hướng công khai.

Directions parser lấy steps dưới dạng plain text; geometry nội suy theo từng đoạn. DEV dùng điểm công khai của dịch vụ làm đầu tuyến mô phỏng tới điểm đón, tiến độ tính từ acceptedAt và gắn nhãn GPS mô phỏng; không gửi dữ liệu này thành private GPS. Production chỉ dùng private positions được cấp quyền, TTL30s; thiếu vị trí phải chia sẻ theo consent hiện hành. Route refresh tối đa10s/lần khi đầu mút đổi ít nhất15m; generation và endpoint key loại kết quả cũ. Nguồn mô phỏng lỗi có thể tải lại bằng Thử lại tuyến. Đến nơi không tự xác nhận/hoàn tất.

Kiểm chứng:40 Web tests và build đạt; hai phiên thật accept→HUD, một xác nhận giữ phiên, hai xác nhận trả UI; thử mở profile khi đang ACCEPTED bị đưa về màn kết nối. Đã kiểm tra toàn tuyến/follow, hộp thoại hủy yêu cầu lý do và layout390×844 (body390, HUD358px, arrow tâm195px). Chưa kiểm thử GPS thiết bị thật hoặc điều hướng giao thông thời gian thực.


## Hiển thị dịch vụ ngừng hoạt động — Task 131

Public nearby và search (cả count/data) yêu cầu services.is_active=true trước limit/phân trang. Bật hoạt động khác với AVAILABLE: dịch vụ BUSY vẫn có thể xuất hiện nếu đang bật. HomePage loại marker khi nhận status_changed/moved với isActive=false; bật lại tải khu vực hiện hành; polling vẫn là fallback. Owner và admin đổi trạng thái phát status_changed; payload vị trí dùng service.isActive thay vì suy từ AVAILABLE để không loại BUSY. Projection hồ sơ owner trả isActive đúng cho công tắc.

Admin getServices không thêm active filter; tọa độ ưu tiên service_presence.live_location, fallback base_location khi chưa có báo cáo. Không phụ thuộc location_sharing_enabled vì đây là giao diện quản trị được phân quyền hiện hành. Tắt hoạt động giữ nguyên live_location/location_updated_at. Không thay tọa độ chỉnh sửa hồ sơ admin, quyền endpoint hoặc vị trí riêng của phiên ACCEPTED.


## Nguồn vị trí khám phá ở DEV — Task 133

HomePage dùng resolveDevelopmentLocation theo auth identity, không khởi tạo mọi tài khoản tại cùng điểm khách. Customer ở ĐH Cần Thơ. Provider có một dịch vụ APPROVED dùng nguồn tọa độ của dịch vụ đó; nếu nhiều dịch vụ, chỉ chọn khi đúng một dịch vụ bật. Kiểm tra ownerId; không rõ/lỗi/thiếu tọa độ thì không hiện marker giả ở điểm khách. Đây là mô phỏng DEV, không phải đồng nhất vị trí kinh doanh với GPS thiết bị ở production. Generation chặn tọa độ trả trễ sau đổi tài khoản. Service detail dùng cùng chính sách tọa độ công khai với nearby. Chế độ điều hướng ACCEPTED và quyền GPS riêng giữ nguyên.


### Giữ identity qua token refresh

Login/refresh phải trả hồ sơ mở rộng như getProfile, bao gồm services theo owner. Phản hồi token từng thiếu services gây mất ngữ cảnh provider và watcher mô phỏng chuyển về điểm customer. Web dùng mergeAuthProfile ở cache refresh/event/store để giữ danh sách khi trường bị bỏ qua cho cùng actor, không giữ nếu server trả [] hoặc actor đổi. Resolver coi services undefined là chưa đủ dữ liệu, không suy ra customer. Không dùng cached service list để cấp quyền server; đây chỉ là ngữ cảnh hiển thị.

## Tách bộ phát vị trí và lỗi Directions — Task139

Thay thế nhánh mô phỏng điều hướng DEV của Task130: ConnectionNavigation chỉ đọc private position có TTL từ server, không lấy public service làm điểm chuyển động và không tiến marker theo acceptedAt. Tuyến đến điểm đón lưu trong request; vị trí người dùng và điểm đón là hai dữ liệu riêng. Kết quả Directions vẫn nhận khi provider chỉ di chuyển trong60m trong lúc tải, loại khi đổi phiên/nguồn đã hết hạn hoặc dịch chuyển xa. Gọi lại có ngưỡng15m/10s. Không tự xác nhận đến nơi.

Bộ phát ngoài ứng dụng: tools/simulator/simulate.js chỉ cập nhật presence và private position đúng service; simulate-user.mjs phát điểm khách cho phiên ACCEPTED. Chỉ khởi chạy/dừng bằng tiến trình CLI, độc lập activity/booking. Không còn operating-status command trong script xe. BOOKING_SIMULATION chỉ là cổng nhận nguồn mô phỏng ở backend dev, không phải bộ tự sinh vị trí; production vẫn từ chối nguồn này. Tọa độ mặc định DEV dùng khởi tạo khám phá, không tự chuyển động.

Directions upstream429 được trả429, cache thành công5phút tối đa200tuyến theo chính xác tọa độ/phương tiện, singleflight và backoff60–300giây; không cache lỗi thành tuyến. Web có cooldown60giây, thông báo và thử lại. Không suy diễn km/ETA hoặc polyline khi Goong chưa cấp dữ liệu. Quota ngoài hệ thống vẫn là giới hạn nghiệm thu tuyến thật.

### Bổ sung bảo vệ REST dùng chung — Task140

Directions/Geocode/Place dùng chung key nên cooldown429 dùng chung ở MapService, không còn tách riêng Directions. Backoff tăng60s/120s/240s tới30phút khi429 lặp; tôn trọng Retry-After dạng giây hoặc HTTP-date kể cả dài hơn mặc định. Reverse geocode cache ô4chữ số thập phân60s tối đa500, singleflight giữa các tab; không cache lỗi/địa chỉ rỗng. Log chỉ status429 và thời gian chờ, không query/key/body. Tiến trình khác dùng cùng key và nhiều instance API vẫn cần quota cấp tài khoản; cache/cooldown hiện là bộ nhớ từng tiến trình, không phải hạn mức phân tán.

## Public Request và sidebar — Task141

Bổ sung luồng chủ động thay phần ẩn tạo Public của Task128: ServiceConnectionPanel có catalog/category/type rồi form nội dung (requirement, ánh xạ khái niệm note) và thời hạn300/600/900giây, dùng create command hiện có. Taxonomy trả category/type active và được cấp module ride_hailing đang được backend hỗ trợ; không suy luận booking_service/order_food thành chức năng yêu cầu, không tự thêm/cấp module hoặc dựng tên ví dụ. Nếu sau này type ở danh mục khác được cấp module phù hợp thì category đó xuất hiện theo dữ liệu.

Nội dung lưu trong JSON booking.requests đã có, không migration. BookingStore chiếu vị trí dịch vụ từ presence đang chia sẻ hoặc base, active category vào eligibility. Snapshot radarKm0.1–50km (mặc định3; Web theo nút radar, null theo phạm vi khám phá mặc định5) kiểm tra khoảng cách địa lý/type/module/capacity/available/không tự gửi. Chỉ requester và provider phù hợp nhận tọa độ request; provider không nhận customerId trước ghép nối, có eligibleServiceIds để hiển thị đúng dịch vụ gửi offer. Offer kiểm tra lại phạm vi/quyền ở server; select vẫn do khách chủ động. Không cấp quyền capacity/module mới.

Gateway chỉ invalidation không tọa độ. Snapshot hợp lệ tạo marker chuông request và thông báo trong ứng dụng cho provider; bấm marker mở đúng request. Điểm yêu cầu của khách trùng self được hợp nhất nhãn Bạn · Đang yêu cầu; vị trí user thông thường vẫn không public. Request hủy/hết hạn/ghép nối được gỡ; local expiry không giữ marker quá thời hạn khi chờ đồng bộ.

Sidebar tự đóng sau terminal/hay public request không còn thuộc snapshot radar; đóng thủ công khi pending chỉ thu gọn, poll không bật lại. Mở detail đóng sidebar khi chưa ACCEPTED; mở sidebar đóng detail/drawer/popup. ACCEPTED giữ màn kết nối riêng. Request refresh sequence chặn kết quả radar/actor cũ trả trễ. Lỗi đồng bộ tạm thời được xóa khi refresh thành công, lỗi command vẫn giữ.

## Lý do từ chối và tuyến khi chờ — Task142

Command reject nhận reason bắt buộc/không trắng/tối đa1000ký tự; domain kiểm tra owner, thời hạn và PENDING_ACCEPTANCE trước lưu rejectionReason đã trim/rejectedAt vào JSON request hiện có. Snapshot membership giữ nguyên; không schema/migration hay backfill lý do cũ. Retry idempotency giữ nguyên lý do; đổi nội dung với cùng key bị từ chối.

Provider mở form lý do rồi xác nhận, chưa nhập không gửi command. REJECTED của khách là ngoại lệ đóng sidebar terminal của Task141: waitingCard giữ mở, hiển thị lý do plain text và Đặt lại/X. Phía provider vẫn đóng sau từ chối. Dữ liệu cũ không có lý do được ghi rõ thay tự bịa.

Transition booking→activity khi Direct pending giữ preview-routes, kể cả thu gọn sidebar. create không phát route=null; focusWaitingMap chỉ fit và vẽ lại geometry đã có, không clear. Khôi phục pending không có preview sẽ tải Directions thực một lần theo request khi có tọa độ service, có guard actor/request/dispose; không tự nội suy đường thẳng. Khi đóng kết quả/hủy/đổi request thì cleanup theo lifecycle hiện hành; ACCEPTED bàn giao sang điều hướng riêng.

## Public Request gọn, edit và bubble — Task143

Cancel reason chỉ bắt buộc khi ACCEPTED; pending customer được cancel không reason và lưu reason trống, không tự bịa nội dung. Frontend direct/public pending hủy một thao tác, giữ expectedStatus để chống race với accept/select. Luồng hủy sau ghép nối và refusal reason không thay đổi.

Command edit dành cho chủ Public pending: requirement/pickup/durationSeconds300/600/900; request id/createdAt giữ nguyên, expiresAt=createdAt+duration. API kiểm tra lại type/module, domain kiểm tra owner/live/public/điểm/nội dung/policy và thời hạn mới còn hiệu lực. Khi dữ liệu đổi, invalidate đề nghị pending; không tạo booking hoặc request mới. JSON persistence hiện hữu, không migration.

Own Public sidebar chỉ type24px/content18px, nút danh sách phản hồi và hủy/chỉnh sửa; tọa độ/countdown/trạng thái lặp và thông báo thừa bỏ khỏi summary. Editor giữ mở qua poll, nút đổi loại ẩn khi sửa để giữ loại đã xác nhận. Full list chỉ mở theo chủ ý.

GoongMap dùng requestBubbleHtml đã escape, cùng type/content trên self (gộp khi trùng điểm) và request marker của provider đã được lọc radar. Bubble co theo nội dung, max220px/58vw, padding12, type12px/content14px tối đa2dòng; full text mở trong sidebar. Bubble không gắn popup thứ hai ở marker request, cập nhật nội dung tại chỗ, click lấy record mới nhất. Layout kẹp bubble ngang trong viewport và ẩn khi điểm ra khỏi map. Không broadcast thêm danh tính hay thay vị trí.

# LOCA — Đặc tả chức năng hệ thống

## Các đối tượng sử dụng

- **Guest:** khách vãng lai chỉ khám phá dữ liệu công khai và điều hướng.

Guest chỉ xem bản đồ, tìm kiếm, lọc, xem thông tin dịch vụ công khai và điều hướng. Guest không tạo Direct/Public Request, offer hoặc booking; không đặt món/bàn/chỗ, đánh giá hoặc quản lý dịch vụ. Các nghiệp vụ này yêu cầu USER đăng nhập và đủ điều kiện; không dùng Guest Session làm chủ thể SERVICE_REQUEST.

- **USER:** người có tài khoản; có thể sở hữu và vận hành một hoặc nhiều dịch vụ.
- **Chủ dịch vụ:** USER có quan hệ sở hữu với dịch vụ cụ thể, không phải quyền đăng nhập tách biệt.
- **ADMIN:** quản trị viên duyệt hồ sơ, kiểm soát danh mục và xử lý vi phạm.

## F01 — Tra cứu dịch vụ trên bản đồ

### Tác nhân

Guest, USER.

### Tiền điều kiện

Có viewport/vị trí hoặc khu vực bản đồ.

### Luồng chính

1. mở trang map
2. lấy các marker có thể công khai
3. pan/zoom
4. cập nhật kết quả theo khu vực hiển thị/bán kính
5. chọn marker
6. popover thông tin. Với marker của mình, hiển thị địa chỉ hiện tại và độ chính xác bằng ngôn ngữ dễ hiểu, không hiển thị tọa độ kỹ thuật. Nếu tài khoản đang cung cấp dịch vụ đã bật hoạt động thì hiển thị dịch vụ đó; nếu không có thì ẩn phần dịch vụ.

### Điều kiện lọc

1. danh mục, loại, trạng thái vận hành, FIXED/MOBILE, bán kính 500 m / 1 / 3 / 5 km
2. kết hợp nhiều điều kiện cùng lúc.

Dịch vụ đã tắt trạng thái hoạt động không hiển thị trên bản đồ hoặc danh sách tìm kiếm của Guest/USER. Bản đồ quản trị vẫn hiển thị dịch vụ đó tại vị trí báo cáo gần nhất; nếu chưa báo cáo vị trí thì dùng vị trí đăng ký. Việc tắt hoạt động không xóa vị trí báo cáo đã lưu.

### Cách tìm kiếm

1. gợi ý có khoảng dừng ngắn khi nhập
2. Enter chốt kết quả và mở sidebar.

### Kết quả

marker và danh sách thể hiện cùng một bộ lọc, có trạng thái đang tải/trống/lỗi, xem tiếp danh sách kết quả, gom nhóm marker khi dày đặc.

### Ngoại lệ

vị trí thiết bị bị từ chối vẫn cho phép tìm theo tâm bản đồ; phạm vi bản đồ thay đổi phải hủy kết quả truy vấn cũ tránh ghi đè.

### Tiêu chí chấp nhận

danh sách không hiển thị PENDING/REJECTED, OFFLINE hoặc expired location như AVAILABLE, trừ khi người dùng chủ động lọc trạng thái và chính sách cho phép.

### Các lớp tham gia và sự phối hợp dữ liệu

SERVICE.id → SERVICE_PRESENCE.service_id để lấy trạng thái/vị trí; SERVICE.service_type_id → SERVICE_TYPE.id → SERVICE_CATEGORY.id để phân loại.

### Luồng thay thế

Khi không dùng được vị trí thiết bị, tìm theo tâm bản đồ.

### Hậu điều kiện

Marker và danh sách phản ánh cùng bộ lọc, hoặc hiển thị tải/trống/lỗi phù hợp.

### Quy tắc nghiệp vụ

Guest chỉ khám phá dữ liệu công khai; không được tạo request/offer/booking từ chức năng tra cứu.

## F02 — Điều hướng đến dịch vụ

### Tác nhân

Guest, USER.

### Luồng chính

1. mở popover
2. chọn điều hướng nội bộ LOCA hoặc bản đồ ngoài
3. FIXED dùng điểm ghim hợp lệ, MOBILE dùng vị trí chia sẻ vừa cập nhật.

### Chế độ cự ly gần

dưới 100 m chuyển hướng dẫn gần như chế độ điều hướng cự ly gần, nhưng chỉ khi độ chính xác vị trí và hướng di chuyển đủ chính xác; nếu không, giữ bản đồ và hướng dẫn thông thường.

### Đối với dịch vụ di động

cập nhật vị trí/ETA khi có dữ liệu, giới hạn tần suất cập nhật tuyến đường; hiển thị nhãn “cập nhật X giây trước”, cảnh báo nếu quá hạn và cho phép kết thúc.

### Ngoại lệ

hết quyền location, sai số GPS lớn, mất mạng, dịch vụ ngừng chia sẻ.

### Tiêu chí chấp nhận

nút bản đồ ngoài sử dụng tọa độ tại thời điểm chia sẻ kèm cảnh báo dịch vụ di động có thể dịch chuyển; không hứa dẫn đường realtime nếu không có nguồn dữ liệu tuyến đường khả dụng.

### Các lớp tham gia và sự phối hợp dữ liệu

SERVICE.id → SERVICE_PRESENCE.service_id; SERVICE.id → SERVICE_PROFILE.service_id để lấy địa điểm ghim hoặc vị trí hiện tại.

### Tiền điều kiện

Có dịch vụ được chọn và tọa độ hợp lệ theo chế độ vị trí.

### Luồng thay thế

Chọn bản đồ ngoài; nếu độ chính xác/hướng không đủ, giữ hướng dẫn thông thường thay cho chế độ cự ly gần.

### Hậu điều kiện

Hiển thị hướng dẫn tương ứng nguồn vị trí còn khả dụng hoặc cảnh báo dữ liệu quá hạn.

### Quy tắc nghiệp vụ

Guest được điều hướng nhưng không được dùng thao tác này để tạo booking; không cam kết realtime nếu thiếu nguồn dữ liệu.

## F03 — Đăng ký dịch vụ

### Tác nhân

USER đã xác thực.

### Luồng chính

1. (1) tên bắt buộc, mô tả/sđt/website tùy chọn
2. (2) chọn category
3. service type active
4. (3) chọn FIXED hoặc MOBILE, với FIXED chọn marker/address, MOBILE chọn GPS máy hiện tại hoặc thiết bị định vị nếu tích hợp
5. (4) tải ảnh
6. (5) gửi duyệt.

### Dữ liệu liên quan

tạo `services`, `service_profiles` PENDING và `service_presence` OFFLINE theo xử lý nhất quán; không public hồ sơ chờ duyệt.

### Quy tắc nghiệp vụ

một USER sở hữu nhiều SERVICE, mỗi SERVICE một SERVICE_TYPE; không tự cấp quyền admin; tọa độ phải được chuẩn hóa và kiểm tra vùng hợp lệ.

### Tiêu chí chấp nhận

upload lỗi có thể retry, submit trùng không tạo 2 dịch vụ, và theo dõi trạng thái hồ sơ.

### Các lớp tham gia và sự phối hợp dữ liệu

USER.id → SERVICE.owner_id → SERVICE_PROFILE.service_id; SERVICE.service_type_id → SERVICE_TYPE.id.

### Tiền điều kiện

USER đăng nhập và đủ điều kiện đăng ký; không phải Guest.

### Luồng thay thế

Tải ảnh lỗi được thử lại; hồ sơ chưa gửi thành công chưa được công khai.

### Ngoại lệ

Thông tin/vị trí không hợp lệ hoặc tải ảnh lỗi; xử lý theo điều kiện dữ liệu hiện có.

### Hậu điều kiện

Dịch vụ có hồ sơ PENDING và presence OFFLINE khi đăng ký thành công; không có bản công khai chưa duyệt.

## F04 — Quản lý hồ sơ phiên bản và kiểm duyệt

### Tác nhân

Owner, ADMIN.

### Luồng chính

1. owner sửa thông tin
2. tạo profile version mới PENDING
3. admin xem diff với published
4. approve/reject (ghi reason)
5. approve chuyển `published_profile_id` trong xử lý nhất quán và phát hành phiên bản công khai nhất quán.

### Quy tắc nghiệp vụ

chỉ một phiên bản có hiệu lực công khai; tránh hai admin phê duyệt đè nhau; bản REJECTED không ghi đè bản APPROVED.

### Tiêu chí chấp nhận

mọi quyết định lưu người duyệt và thời điểm; timeline dễ truy vết; giữ lịch sử (không xóa cứng dữ liệu cần kiểm toán).

### Các lớp tham gia và sự phối hợp dữ liệu

SERVICE.id → SERVICE_PROFILE.service_id; SERVICE.published_profile_id → SERVICE_PROFILE.id; SERVICE_PROFILE.reviewed_by → USER.id.

### Tiền điều kiện

Chủ dịch vụ hoặc ADMIN đăng nhập, có quyền trên hồ sơ/dịch vụ tương ứng.

### Luồng thay thế

Từ chối kèm lý do, không thay thế bản đã công khai.

### Ngoại lệ

Hai quản trị viên quyết định gần đồng thời; không cho phê duyệt ghi đè không nhất quán.

### Hậu điều kiện

Quyết định được lưu người/thời điểm; chỉ bản được chấp thuận hợp lệ được công khai.

## F05 — Bật/tắt dịch vụ, trạng thái và vị trí

### Tác nhân

Owner.

### Luồng chính

1. dịch vụ đã duyệt
2. bật AVAILABLE / BUSY / PAUSED / OFFLINE, chỉnh paused_until, bật/tắt location sharing, gửi tọa độ với timestamp/accuracy.

### Giao diện trong phiên kết nối

Sau khi chấp nhận, hai bên vào bản đồ điều hướng chuyên biệt và tạm thời không sử dụng các chức năng khác tới khi phiên kết thúc. Bản đồ thể hiện tuyến giữa hai bên, mũi tên vị trí của mình ở trung tâm trong chế độ bám 3D, chỉ dẫn và thời gian/khoảng cách còn lại. Nhà cung cấp được dẫn tới khách; khách được hướng dẫn chờ tại điểm đón. Có thể xem toàn tuyến và trở lại bám vị trí. Thiếu vị trí hoặc mất cập nhật không tự kết thúc phiên. Chỉ hai xác nhận gặp nhau hoặc hủy hợp lệ mới kết thúc kết nối.

### Quy tắc nghiệp vụ

Với Ride Hailing, hai bên xác nhận gặp nhau làm SERVICE_REQUEST đạt COMPLETED và hoàn tất kết nối, không kết thúc vận chuyển. SERVICE_PRESENCE có thể tiếp tục BUSY trong khi provider phục vụ khách; không tự chuyển AVAILABLE hoặc coi capacity đã được giải phóng chỉ vì request COMPLETED. Sau khi phục vụ xong, provider có thể chủ động khôi phục khả dụng trong các điều kiện tiếp nhận còn hợp lệ. Khả dụng vận hành, mức capacity đang sử dụng và khả năng nhận booking mới là ba khái niệm liên quan nhưng khác nhau. BUSY không mặc nhiên tương đương đúng một booking. Dịch vụ hỗ trợ đồng thời nhiều booking không trở nên không khả dụng toàn bộ chỉ vì có một booking; không cố định capacity bằng 1 cho mọi dịch vụ.

chỉ owner hoặc thiết bị được liên kết gửi vị trí; chống cập nhật GPS cũ/giả định đồng hồ ứng dụng người dùng; kiểm tra freshness và phép truy cập.

### Tiêu chí chấp nhận

OFFLINE ngắt broadcast; trạng thái SUSPENDED không thể tự bật dù presence trước đó AVAILABLE; không gộp `approval_status` với `presence.status`.

### Các lớp tham gia và sự phối hợp dữ liệu

SERVICE.id → SERVICE_PRESENCE.service_id; SERVICE_MODERATION_EVENT.service_id → SERVICE.id.

### Tiền điều kiện

Chủ dịch vụ đăng nhập, có quyền vận hành và dịch vụ đủ điều kiện.

### Luồng thay thế

Chủ dịch vụ tắt chia sẻ vị trí hoặc chuyển OFFLINE; không tiếp tục broadcast công khai.

### Ngoại lệ

GPS quá cũ, sai quyền hoặc dịch vụ bị đình chỉ không được xử lý như đang sẵn sàng.

### Hậu điều kiện

Trạng thái và dữ liệu vị trí hợp lệ được phản ánh; capacity được kiểm tra riêng theo module, không chỉ suy ra từ presence.

## F06 — Quản lý taxonomy và cấu hình chức năng

### Tác nhân

ADMIN; Owner điều chỉnh module áp dụng cho SERVICE.

### Luồng chính

1. admin quản lý `service_categories`, `service_types`, `config_modules`, `service_type_modules`
2. owner chỉ có thể bật module nếu type cho phép và module còn active.

### Tiêu chí chấp nhận

ẩn module không khả dụng; đổi cấu hình không làm mất dữ liệu request lịch sử; không bật `ride_hailing` cho type không hỗ trợ.

### Quy tắc nghiệp vụ

cấu hình cho phép theo loại dịch vụ và cấu hình kích hoạt của từng dịch vụ được đánh giá độc lập; chỉ bật khi đồng thời thỏa cả hai.
Capacity phụ thuộc module và loại dịch vụ, không áp dụng một giới hạn booking cố định cho toàn bộ SERVICE hoặc theo USER.owner_id. Một USER có thể quản lý nhiều SERVICE có năng lực riêng. Request/offer đang chờ không mặc nhiên chiếm capacity; booking hợp lệ sử dụng capacity theo module và phải kiểm tra lại capacity tại lúc xác lập.
Mặc định capacity theo module/loại dịch vụ, có thể có cấu hình riêng SERVICE trong giới hạn hệ thống. Cấu trúc lưu trữ, quyền override và tham số chưa được chốt. Ride Hailing xét năng lực tiếp nhận và tình trạng phục vụ; đặt món xét đơn đang xử lý; đặt bàn/chỗ xét khả dụng theo thời gian; tour xét chỗ còn trên chuyến. Đây là nguyên tắc năng lực, không mở rộng phạm vi đặt món thành thanh toán.

### Các lớp tham gia và sự phối hợp dữ liệu

SERVICE_TYPE.category_id → SERVICE_CATEGORY.id; SERVICE_TYPE_MODULE liên kết SERVICE_TYPE.id với CONFIG_MODULE.id.

### Tiền điều kiện

ADMIN hoặc chủ dịch vụ đăng nhập và có quyền thay đổi phần cấu hình tương ứng.

### Luồng thay thế

Module không khả dụng được ẩn, không được bật cho loại hình không hỗ trợ.

### Ngoại lệ

Cấu hình vượt giới hạn hệ thống hoặc không có quyền không được coi là cấu hình hợp lệ.

### Hậu điều kiện

Khả năng module được đánh giá theo loại hình/dịch vụ, giữ lịch sử yêu cầu; cấu trúc dữ liệu cấu hình capacity còn cần xác nhận.

## F07 — Yêu cầu trực tiếp đến dịch vụ (Direct Request)

### Tác nhân

USER đăng nhập và đủ điều kiện sử dụng booking; provider/chủ sở hữu dịch vụ AVAILABLE.

### Tiền điều kiện

- Khách đã chọn một dịch vụ cụ thể có khả năng `ride_hailing` theo cấu hình loại hình và dịch vụ.
- Có điểm đón được khách xác nhận; vị trí và estimate được đánh giá theo điều kiện khả dụng.
- Khách là USER đăng nhập; không dùng Guest Session. Ngưỡng hợp lệ GPS vẫn cần xác nhận.

### Luồng chính

1. Khách chọn dịch vụ cụ thể. Chỉ hiển thị thao tác đặt phương tiện khi dịch vụ đã được bật khả năng này và đủ điều kiện; trạng thái đang hoạt động không tự đồng nghĩa có thể đặt. Dịch vụ đã bật nhưng tạm hết khả năng tiếp nhận có trạng thái chưa nhận khách. Bảng đặt phương tiện hiển thị ảnh bìa, ảnh đại diện, tên, số điện thoại, giới tính và đánh giá khi có dữ liệu; trường chưa có dữ liệu được thể hiện rõ, không suy đoán thông tin người lái.
2. Điểm đón mặc định theo GPS của khách; chỉ đổi khi khách chủ động chọn điểm khác hoặc khôi phục vị trí hiện tại. Trước khi gửi, bản đồ thể hiện tuyến và khoảng cách/thời gian dự kiến của dịch vụ đến điểm đón và của khách đến điểm đón. Nếu khách đang ở điểm đón, thể hiện không cần di chuyển. Bảng đặt trực tiếp tập trung vào điểm đón, không có trường chọn điểm đến. Vị trí dịch vụ dùng trong bước xem trước là vị trí được phép hiển thị công khai; không mở quyền theo dõi riêng trước ghép nối.
3. Khách kiểm tra thông tin và bấm “Đặt phương tiện” để xác nhận điểm đón, gửi yêu cầu trực tiếp đến dịch vụ; không có màn xác nhận trung gian.
4. Tạo SERVICE_REQUEST gắn SERVICE qua `service_id`, trạng thái `PENDING_ACCEPTANCE`; thời hạn phản hồi là 30 giây kể từ lúc tạo theo thời gian hệ thống.
5. Gắn REQUEST_LOCATION vào yêu cầu và gửi thông báo tới provider qua kênh cập nhật trực tiếp.
6. Provider tiếp nhận hoặc từ chối yêu cầu trong thời hạn hiệu lực.
7. Khi được chấp nhận hợp lệ, kiểm tra lại khả năng tiếp nhận theo module và tạo REQUEST_BOOKING; mỗi request tối đa một booking. Direct Request không bắt buộc tạo REQUEST_OFFER.
8. Hai bên tham gia phiên kết nối riêng, chỉ các bên có quyền theo dõi vị trí/ETA; xác nhận gặp nhau theo F09.

### Luồng thay thế

- Provider từ chối: bắt buộc nhập lý do không rỗng, tối đa 1000 ký tự. Khách thấy kết quả và lý do ngay trong sidebar yêu cầu đang mở; sidebar ở lại đến khi khách đóng hoặc bắt đầu thao tác khác. Không tạo booking từ lần từ chối này.
- Trong thời gian chờ phản hồi, khách thấy tín hiệu kết nối từ người dùng tới phương tiện, đồng hồ đếm ngược và thao tác hủy. Bản đồ giữ tuyến hợp lệ đã hiển thị trước khi gửi, tập trung vào hai đối tượng khách và dịch vụ, tránh các vùng giao diện che khuất. Không dựng đường thay thế khi chưa có dữ liệu tuyến.
- Hết 30 giây chưa được tiếp nhận: yêu cầu không còn được chấp thuận; kết quả do hệ thống xác định, không phụ thuộc bộ đếm trên thiết bị. Hiển thị “Không nhận được phản hồi” từ dịch vụ và nút “Đặt lại”. Đặt lại tạo yêu cầu mới với thông tin chuyến đã chọn, kiểm tra lại điều kiện tiếp nhận; không khôi phục hiệu lực yêu cầu cũ.
- Khách hủy: xử lý theo F10; không suy ra tên enum mới từ hành động hủy.

### Ngoại lệ

Provider đăng xuất/mất mạng, dịch vụ chuyển BUSY, khách hủy, vị trí quá cũ hoặc nguồn estimate không khả dụng.
Cách tiếp tục khi thiếu GPS/estimate và giới hạn yêu cầu đồng thời còn cần xác nhận; không tự xem mất kết nối là một hành động hủy.

### Hậu điều kiện

Khi chấp nhận thành công, request có tối đa một booking gắn đúng dịch vụ. Khi từ chối hoặc hết hạn trước chấp nhận, không tạo booking từ yêu cầu phản hồi không hợp lệ.
Kết quả cuối phải nhất quán cho các bên; gửi lặp không tạo yêu cầu hoặc booking trùng, chấp nhận không được thắng đồng thời với hết hạn/hủy.

### Tiêu chí chấp nhận

Giữ thời hạn 30 giây do hệ thống quyết định. Chỉ thành viên phiên được theo dõi dữ liệu vị trí riêng tư.
Chỉ đủ hai xác nhận hợp lệ mới hoàn tất phiên kết nối, không đồng nghĩa hoàn thành chuyến vận chuyển.

### Các lớp tham gia và sự phối hợp dữ liệu

- SERVICE_REQUEST.requester_id → USER.id: khách tạo yêu cầu.
- SERVICE_REQUEST.service_id → SERVICE.id: dịch vụ cụ thể được chọn.
- SERVICE_REQUEST.id → REQUEST_LOCATION.request_id: điểm đón của yêu cầu.
- SERVICE_REQUEST.id → REQUEST_BOOKING.request_id: tối đa một kết quả ghép nối.
- REQUEST_BOOKING lưu estimate và hai mốc xác nhận; NOTIFICATION cập nhật cho các bên.

### Quy tắc nghiệp vụ

Trước chấp thuận phải kiểm tra request còn hiệu lực, quyền provider/dịch vụ và capacity; chỉ quyết định hợp lệ mới tạo booking duy nhất. Với Ride Hailing, hai bên xác nhận gặp nhau làm SERVICE_REQUEST đạt COMPLETED và hoàn tất kết nối, không kết thúc vận chuyển. SERVICE_PRESENCE có thể tiếp tục BUSY trong khi provider phục vụ khách; không tự chuyển AVAILABLE hoặc coi capacity đã được giải phóng chỉ vì request COMPLETED. Sau khi phục vụ xong, provider có thể chủ động khôi phục khả dụng trong các điều kiện tiếp nhận còn hợp lệ.

Capacity phụ thuộc module và loại dịch vụ, không áp dụng một giới hạn booking cố định cho toàn bộ SERVICE hoặc theo USER.owner_id. Một USER có thể quản lý nhiều SERVICE có năng lực riêng. Request/offer đang chờ không mặc nhiên chiếm capacity; booking hợp lệ sử dụng capacity theo module và phải kiểm tra lại capacity tại lúc xác lập.
Thời hạn tìm kiếm của request không tự hủy booking đã được xác lập hợp lệ trước đó.

## F08 — Yêu cầu công khai (Public Request)

### Tác nhân

Khách là USER đăng nhập và đủ điều kiện; provider là USER có quyền vận hành SERVICE phù hợp.

### Tiền điều kiện

Khách cho phép chia sẻ nhu cầu với provider phù hợp trong phạm vi được phép; khai báo loại dịch vụ mong muốn, điểm đón, điểm đến nếu có, thời hạn trong giới hạn hệ thống và thông tin cần thiết.
Không dùng Guest Session để tạo yêu cầu. Provider chỉ đề nghị phục vụ bằng dịch vụ mình có quyền vận hành.

### Luồng chính

Khách mở Yêu cầu dịch vụ, chọn danh mục rồi loại dịch vụ hiện hành được cấp chức năng nhận yêu cầu. Khách nhập nội dung nhu cầu, chọn thời gian tồn tại 5, 10 hoặc 15 phút trong giới hạn hệ thống và xác nhận vị trí yêu cầu. Không hiển thị loại chưa được cấp chức năng; không suy ra quyền từ tên danh mục.

1. Hệ thống chấp nhận tạo SERVICE_REQUEST ngay từ đầu và gắn REQUEST_LOCATION; service_id có thể NULL khi chưa lựa chọn dịch vụ.
2. Công khai yêu cầu cho provider phù hợp; không tạo đối tượng nhu cầu công khai riêng.
3. Provider chủ động gửi REQUEST_OFFER gắn request và dịch vụ cụ thể. Gửi offer chỉ là đề nghị phục vụ, không tạo booking.
4. Một request nhận nhiều offer; offer được lưu để khách xem lại khi quay lại trong thời gian hiệu lực, có thể thông báo offer mới.
5. Khách chủ động chọn một offer hợp lệ; không tự chọn tài xế hoặc ghép nối thay khách.
6. Hệ thống kiểm tra lại hiệu lực request/offer, điều kiện tiếp nhận và capacity của dịch vụ theo module.
7. Nếu hợp lệ, gắn dịch vụ được chọn và tạo REQUEST_BOOKING, không cần provider xác nhận thêm. Chỉ một offer dẫn đến booking thành công, tối đa một booking/request.
8. Kết thúc tìm kiếm, các offer khác không được chọn; hai bên vào phiên riêng và xác nhận gặp nhau theo F09.

### Luồng thay thế

- Khách rời ứng dụng khi chờ: không tự chọn offer; khách có thể xem các offer còn hiệu lực khi quay lại.
- Một offer hết hạn: không được chọn/tạo booking từ offer đó; không tự phạt hai bên.
- Request hết hạn trước ghép nối: không nhận thêm offer, không chọn offer cũ hoặc tạo booking; tất cả offer chưa chọn mất hiệu lực. Kết thúc tìm kiếm, thu hồi quyền chia sẻ theo phiên; muốn tiếp tục phải tạo request mới, không bị phạt vì hết hạn tự nhiên.
- Khách hủy trước ghép nối: không bắt buộc lý do; xử lý F10, không tạo booking hoặc áp dụng chế tài.
- Khách từ chối một offer: không tạo booking từ offer đó; cách ghi trạng thái cụ thể chưa được xác định.

### Ngoại lệ

Provider không còn capacity khi khách chọn, request/offer vừa hết hạn hoặc bị hủy, nhiều lựa chọn đến đồng thời, gửi lặp, mất mạng hoặc GPS không khả dụng.
Không tạo booking nếu điều kiện không còn hợp lệ. Không tự xử phạt vì lỗi mạng/GPS hoặc sự cố khách quan; quy tắc ưu tiên giữa các thao tác cạnh tranh còn cần review.

### Hậu điều kiện

SERVICE_REQUEST là yêu cầu gốc xuyên suốt, mỗi offer gắn đúng request và dịch vụ; chỉ một offer có thể dẫn đến booking thành công.
Booking được tạo hợp lệ trước khi thời hạn tìm kiếm kết thúc không bị tự hủy bởi thời hạn đó. Quyền vị trí sau ghép nối thuộc phiên kết nối riêng.

### Quy tắc nghiệp vụ

Trước tạo booking phải kiểm tra thời hạn request và offer, quyền provider/dịch vụ, capacity còn lại và ràng buộc booking đồng thời. Gửi offer không tạo booking; khách chọn hợp lệ mới xác lập, không cần provider xác nhận lại. Với Ride Hailing, hai bên xác nhận gặp nhau làm SERVICE_REQUEST đạt COMPLETED và hoàn tất kết nối, không kết thúc vận chuyển. SERVICE_PRESENCE có thể tiếp tục BUSY trong khi provider phục vụ khách; không tự chuyển AVAILABLE hoặc coi capacity đã được giải phóng chỉ vì request COMPLETED. Sau khi phục vụ xong, provider có thể chủ động khôi phục khả dụng trong các điều kiện tiếp nhận còn hợp lệ.

- Thời gian bắt đầu request do hệ thống xác định khi chấp nhận tạo; thời điểm hết hạn là created_at cộng thời lượng khách chọn trong giới hạn cho phép.
- REQUEST_OFFER.expires_at là MIN(thời điểm tạo offer cộng offer_timeout, SERVICE_REQUEST.expires_at). Không gia hạn request thông qua offer; chưa có giá trị offer_timeout mặc định được duyệt.
- Thời hạn request là giới hạn cao nhất của tìm kiếm/nhận offer, không phải thời hạn tự hủy booking đã xác lập.
- Chỉ chia sẻ điểm đón cho đối tượng phù hợp trong thời gian cần thiết; không cho bên ngoài thu thập vị trí khách qua dữ liệu công khai.
- Sidebar Public Request đang chờ ưu tiên loại dịch vụ và nội dung; danh sách phản hồi mở khi khách chọn xem chi tiết. Có thao tác hủy trực tiếp và chỉnh sửa, không bắt nhập lý do hủy trước ghép nối.
- Khách được sửa nội dung, vị trí và thời hạn của Public Request còn hiệu lực. Thời hạn vẫn tính từ lúc gửi ban đầu; không khôi phục yêu cầu đã hết hạn. Khi dữ liệu thay đổi, đề nghị cũ mất khả năng lựa chọn, nhà cung cấp phải gửi lại theo nội dung mới.
- Tại điểm yêu cầu trên bản đồ hai phía hiển thị bong bóng nhỏ gồm loại dịch vụ và tối đa hai dòng nội dung; bấm vào để xem đầy đủ trong sidebar.
- Public Request hiển thị trên bản đồ để nhà cung cấp chủ động chọn và gửi đề nghị, không phát thông báo trực tiếp đến nhà cung cấp. Chỉ nhà cung cấp có dịch vụ đúng loại, đủ điều kiện tiếp nhận và nằm trong phạm vi radar họ đang chọn tính từ vị trí dịch vụ được xem yêu cầu. Không công khai vị trí yêu cầu cho người xem không phù hợp.
- Thu gọn bảng yêu cầu không hủy yêu cầu đang chờ. Khi yêu cầu bị hủy hoặc kết thúc kết nối, bảng tự đóng, gỡ trạng thái công khai và nhường chỗ cho thông tin dịch vụ. Khách mở lại yêu cầu đang chờ từ nút Yêu cầu dịch vụ.
- Request và offer đang chờ không mặc nhiên chiếm capacity; kiểm tra capacity khi xác lập booking theo F06.

### Tiêu chí chấp nhận

Gửi offer không tạo booking; khách chọn offer hợp lệ mới có thể tạo booking sau kiểm tra, không cần provider xác nhận lại.
Không ghép nối mới sau hủy/hết hạn hoặc khi hết capacity; không tự hủy booking chỉ vì hạn tìm kiếm trôi qua. Chỉ đủ hai xác nhận theo F09 mới hoàn tất kết nối.

### Các lớp tham gia và sự phối hợp dữ liệu

- SERVICE_REQUEST.requester_id → USER.id: khách đăng nhập tạo nhu cầu.
- SERVICE_REQUEST.id → REQUEST_LOCATION.request_id: điểm đón.
- SERVICE_REQUEST.id → REQUEST_OFFER.request_id: nhiều đề nghị; REQUEST_OFFER.service_id → SERVICE.id: dịch vụ đề nghị.
- SERVICE_REQUEST.service_id → SERVICE.id: có thể NULL trước lựa chọn, xác định dịch vụ ghép nối khi tạo booking hợp lệ.
- SERVICE_REQUEST.id → REQUEST_BOOKING.request_id: tối đa một booking.
- NOTIFICATION và USER_DEVICE hỗ trợ thông báo; cách lưu điểm đến, thời lượng lựa chọn và capacity cần review mô hình, không tự thêm thuộc tính.

## F09 — Kết tập và kết thúc phiên

### Tác nhân

hai bên đã match.

### Luồng chính

1. tài xế xác nhận “đã đến”
2. khách xác nhận “đã gặp”, thứ tự có thể đảo
3. server xác nhận cả hai mốc
4. SERVICE_REQUEST đạt COMPLETED, ghi REQUEST_BOOKING.completed_at, đóng kênh kết nối riêng và dừng truyền vị trí riêng tư.

### Giao diện trong phiên kết nối

Sau khi chấp nhận, hai bên vào bản đồ điều hướng chuyên biệt và tạm thời không sử dụng các chức năng khác tới khi phiên kết thúc. Bản đồ thể hiện tuyến giữa hai bên, mũi tên vị trí của mình ở trung tâm trong chế độ bám 3D, chỉ dẫn và thời gian/khoảng cách còn lại. Nhà cung cấp được dẫn tới khách; khách được hướng dẫn chờ tại điểm đón. Có thể xem toàn tuyến và trở lại bám vị trí. Thiếu vị trí hoặc mất cập nhật không tự kết thúc phiên. Chỉ hai xác nhận gặp nhau hoặc hủy hợp lệ mới kết thúc kết nối.

### Quy tắc nghiệp vụ

Với Ride Hailing, hai bên xác nhận gặp nhau làm SERVICE_REQUEST đạt COMPLETED và hoàn tất kết nối, không kết thúc vận chuyển. SERVICE_PRESENCE có thể tiếp tục BUSY trong khi provider phục vụ khách; không tự chuyển AVAILABLE hoặc coi capacity đã được giải phóng chỉ vì request COMPLETED. Sau khi phục vụ xong, provider có thể chủ động khôi phục khả dụng trong các điều kiện tiếp nhận còn hợp lệ. Hoàn tất kết nối, hoàn tất vận chuyển và khôi phục khả dụng là ba sự kiện riêng; không suy ra sự kiện này từ sự kiện kia.

mốc thời gian ghi ở phía hệ thống, thao tác không tạo kết quả lặp; chỉ thành viên phiên có quyền xác nhận.

### Tiêu chí chấp nhận

confirm một phía không hoàn tất; mất kết nối được đồng bộ sau reconnect; thao tác sau completed không mở lại kênh kết nối riêng.
COMPLETED biểu thị kết thúc quá trình kết nối và xác nhận gặp nhau, không biểu thị hoàn thành chuyến vận chuyển. REQUEST_BOOKING không cần thêm status.

### Các lớp tham gia và sự phối hợp dữ liệu

REQUEST_BOOKING.request_id → SERVICE_REQUEST.id; hai bên tham gia xác nhận trên cùng phiên yêu cầu.

### Tiền điều kiện

Có booking hợp lệ và người xác nhận là USER thuộc phiên; chưa có kết quả cuối đối lập.

### Luồng thay thế

Hai xác nhận có thể đảo thứ tự; một xác nhận chưa đủ để hoàn tất.

### Ngoại lệ

Mất kết nối được đồng bộ sau kết nối lại; thao tác lặp/đến muộn không mở lại phiên.

### Hậu điều kiện

Đủ hai xác nhận: ghi completed_at, SERVICE_REQUEST COMPLETED, đóng quyền vị trí riêng tư. Thời hạn tìm kiếm của request không tự hủy booking đã được xác lập hợp lệ trước đó.

## F10 — Huỷ yêu cầu, hết hạn, xử lý lạm dụng

### Tác nhân

Khách USER tạo yêu cầu; hai thành viên sau ghép nối; hệ thống xử lý thời hạn và ADMIN xem xét theo quyền.

### Tiền điều kiện

Có SERVICE_REQUEST và xác định được yêu cầu chưa ghép nối hay đã có booking. Người thao tác phải có quyền tương ứng.

### Luồng chính

1. Khách hủy trước ghép nối: kết thúc tìm kiếm, các offer chưa chọn mất hiệu lực; không tạo booking sau hủy, không áp dụng chế tài.
2. Hủy sau ghép nối: ghi REQUEST_CANCELLATION, người hủy, thời điểm và lý do; kết thúc phiên kết nối và thu hồi quyền chia sẻ vị trí riêng tư.
3. Chỉ xem xét cộng số vi phạm khi đáp ứng điều kiện nghiệp vụ; không mặc định hủy sau ghép nối là vi phạm.
4. Khi vi phạm hợp lệ đạt ngưỡng, áp dụng hoặc đề xuất hạn chế theo chính sách được duyệt; ADMIN có thể xem xét. Người dùng thấy lý do phù hợp.

### Luồng thay thế

- Hết hạn request trước ghép nối: kết thúc tìm kiếm theo F08, không bị phạt và không tạo booking mới.
- Hết hạn offer: offer không được chọn; không tự phạt khách/provider.
- Từ chối là hành động riêng, không tự coi là hủy sau ghép nối hoặc vi phạm.

### Ngoại lệ

Mất mạng, GPS lỗi, provider không phản hồi hoặc sự cố khách quan không tự động dẫn tới xử phạt.
Thao tác hủy/chấp thuận/hoàn tất đến gần đồng thời phải giữ một kết quả cuối nhất quán; quy tắc ưu tiên cụ thể chưa được duyệt.

### Hậu điều kiện

Hủy trước ghép nối không có booking từ thao tác đến sau; hủy sau ghép nối có sự kiện truy vết và phiên riêng đã kết thúc.
Chỉ vi phạm hợp lệ được tính; hạn tìm kiếm không tự hủy booking đã xác lập. Không tự mở lại phiên COMPLETED.

### Quy tắc nghiệp vụ

Người thực hiện hủy không nhất thiết là người chịu trách nhiệm vi phạm. Đánh giá vi phạm tách biệt với sự kiện hủy; hạn chế phải theo phạm vi module/hành động phù hợp, không mặc nhiên khóa toàn bộ tài khoản chỉ vì chức năng booking bị hạn chế.

CANCEL/REJECT/EXPIRE mô tả hành động, không tự tạo enum. Ngưỡng, cửa sổ đếm vi phạm, hình thức chế tài và cách lưu sự kiện trước ghép nối còn cần duyệt; không đặt con số mặc định.
Không thêm status vào REQUEST_CANCELLATION. Việc ghi nhận hủy và đánh giá vi phạm là hai trách nhiệm khác nhau.

### Tiêu chí chấp nhận

Không phạt hủy trước ghép nối hoặc hết hạn tự nhiên; không phạt chỉ vì mạng/GPS. Hủy sau ghép nối phải lưu người, thời điểm, lý do; không có hai kết quả cuối đối lập với COMPLETED.

### Các lớp tham gia và sự phối hợp dữ liệu

SERVICE_REQUEST.id → REQUEST_CANCELLATION.request_id; cancelled_by → USER.id khi có tài khoản; USER_RESTRICTION.source_cancellation_id → REQUEST_CANCELLATION.id; USER_RESTRICTION.user_id → USER.id.
SERVICE_REQUEST và REQUEST_BOOKING xác định giai đoạn đã ghép nối; REQUEST_CANCELLATION.created_at ghi thời điểm sự kiện hủy được ghi nhận.

## F11 — Dashboard quản trị và kiểm toán

### Tác nhân

ADMIN.

### Luồng chính

duyệt hồ sơ, quản lý danh mục/loại/module, khóa tài khoản/đình chỉ dịch vụ, gỡ đình chỉ, lưu `admin_audit_logs` và `service_moderation_events`.

### Tiêu chí chấp nhận

phân biệt user LOCKED với service SUSPENDED; ghi actor, action, target, time, reason; thao tác quản trị yêu cầu authorization ở phía hệ thống.

### Các lớp tham gia và sự phối hợp dữ liệu

SERVICE_PROFILE.reviewed_by → USER.id; SERVICE_MODERATION_EVENT.service_id → SERVICE.id.

### Tiền điều kiện

ADMIN đăng nhập và có quyền quản trị tương ứng.

### Luồng thay thế

Gỡ đình chỉ hoặc xem xét lại theo quyền, lưu dấu quyết định và lý do.

### Ngoại lệ

Sai quyền hoặc thay đổi quản trị cạnh tranh không được tạo kết quả không nhất quán.

### Hậu điều kiện

Quyết định quản trị có actor, action, đối tượng, thời gian, lý do.

### Quy tắc nghiệp vụ

Không đồng nhất khóa tài khoản với đình chỉ dịch vụ; chỉ vi phạm hợp lệ theo chính sách đã duyệt mới dẫn đến chế tài.

## F12 — Tài khoản và phiên xác thực

### Tác nhân

USER, ADMIN.

### Tiền điều kiện

Người dùng cung cấp thông tin xác thực hoặc đang có phiên hợp lệ.

### Luồng chính

1. Người dùng đăng ký/đăng nhập.
2. Hệ thống xác minh tài khoản và trạng thái sử dụng.
3. Thông tin hồ sơ được cung cấp theo quyền truy cập.
4. Người dùng có thể kết thúc phiên hoặc cập nhật thông tin cá nhân.

### Kết quả

Tài khoản được xác thực và truy cập theo vai trò; thông tin bảo mật không được công khai.

### Ngoại lệ

Tài khoản chưa xác minh, bị khóa, thông tin xác thực sai hoặc phiên hết hạn.

### Tiêu chí chấp nhận

Không cho người dùng bị khóa truy cập chức năng bị cấm; không tiết lộ mật khẩu đã băm.

### Các lớp tham gia và sự phối hợp dữ liệu

USER.id → USER_SECURITY.user_id và USER_PROFILE.user_id; USER_DEVICE.user_id → USER.id.

### Luồng thay thế

Thông tin sai, tài khoản chưa xác minh/bị khóa hoặc phiên hết hạn được xử lý theo ngoại lệ hiện có.

### Hậu điều kiện

Phiên/thông tin tài khoản được cung cấp theo quyền; dữ liệu bảo mật không công khai.

### Quy tắc nghiệp vụ

Quy trình đăng ký/đăng nhập phục vụ thiết lập tài khoản; Guest không phải chủ thể của request. Sau xác thực, USER đủ điều kiện mới được dùng các nghiệp vụ yêu cầu tài khoản.



## Hồ sơ kết nối địa phương — thử nghiệm Di chuyển/Ăn uống

Provider chọn loại trước, khai báo thông tin chung và trường riêng theo nhóm, vị trí, ảnh rồi xem lại/gửi duyệt. Có thể sửa bản đề xuất và theo dõi kết quả; hồ sơ đã công khai giữ loại hiện hành, đăng ký riêng nếu cung cấp loại khác. Customer khám phá theo danh mục/loại, xem thông tin riêng đã duyệt và liên hệ/chỉ đường; không thấy nội dung đang chờ duyệt. Admin xem từng phiên bản và đối chiếu thông tin phục vụ với bản công khai, quyết định duyệt hoặc từ chối có lý do qua quy trình hồ sơ hiện hành.

Tiêu chí: không nhận trường sai nhóm hoặc quyền module giả; giá không âm, có đơn vị nếu nhập, giá tối đa không nhỏ hơn tối thiểu; số khách Di chuyển từ1đến60; danh sách ngôn ngữ hữu hạn; dữ liệu thiếu không hiện nội dung bịa. Không đổi vị trí thành quyền theo dõi riêng hoặc tự bật module qua hồ sơ.

### Cấu hình chuyên biệt của hai danh mục

- Ăn uống: thêm/xóa tối đa50món, mỗi món có tên bắt buộc khi thêm, giá không âm tùy chọn, ảnh tùy chọn và mô tả ngắn. Không ảnh dùng biểu tượng món ăn mặc định, kể cả ảnh không tải được; không giá ghi liên hệ giá. Chọn một hoặc cả hai hình thức tại chỗ/mang đi; giá gắn từng món, không dùng khoảng giá chung mới.
- Di chuyển: chọn loại phương tiện, mô tả bổ sung, số khách1–60, khu vực và khoảng giá tham khảo theo lượt/km/giờ/ngày. Không có thực đơn hoặc hình thức phục vụ ăn uống.
- Mỗi hồ sơ có thể chọn các ngày trong tuần và một khung giờ áp dụng chung, không cần lịch riêng từng ngày. Giờ kết thúc sớm hơn giờ bắt đầu được hiểu qua ngày hôm sau; không chấp nhận hai giờ giống nhau. Có thể bỏ lịch nếu chưa cố định.
- Chọn các ngôn ngữ có thể hỗ trợ; ghi lưu ý bằng văn bản. Nội dung và ảnh thuộc phiên bản gửi kiểm duyệt; khách chỉ thấy bản đã duyệt. Hồ sơ cũ giữ khả năng đọc; khi chỉnh theo mẫu mới, thông tin cũ được đưa vào các trường thích hợp hoặc lưu ý để người gửi rà lại.

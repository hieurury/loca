# LOCA — Đặc tả yêu cầu phần mềm

## 1. Giới thiệu

### 1.1. Mục đích

LOCA là nền tảng khám phá và kết nối dịch vụ địa phương trên bản đồ, chú trọng các dịch vụ cố định và di động như hàng quán, điểm bán, xe ôm hoặc phương tiện du lịch.

### 1.2. Phạm vi

Hệ thống hỗ trợ tìm kiếm, lọc, điều hướng, đăng ký và quản lý dịch vụ, kiểm duyệt hồ sơ, trạng thái hoạt động, định vị, kết nối đặt phương tiện, thông báo và đánh giá khi đủ điều kiện. Một người dùng có thể vừa sử dụng vừa sở hữu nhiều dịch vụ.

### 1.3. Thuật ngữ

- **Guest:** khách không đăng nhập.
- **USER:** tài khoản người dùng thông thường; quyền sở hữu dịch vụ được xác định theo quan hệ dữ liệu.
- **ADMIN:** tài khoản quản trị.
- **FIXED / MOBILE:** dịch vụ có địa điểm cố định / dịch vụ chia sẻ vị trí thay đổi.
- **Hồ sơ công khai:** phiên bản thông tin dịch vụ đã được phê duyệt và lựa chọn để hiển thị.
- **Hiện diện:** trạng thái vận hành của dịch vụ, khác với tình trạng phê duyệt.

## 2. Mô tả tổng thể

### 2.1. Bối cảnh sử dụng

Người tìm dịch vụ tương tác trước tiên với bản đồ. Chủ dịch vụ khai báo thông tin, chọn phân loại và phương thức chia sẻ vị trí, gửi hồ sơ để xét duyệt; sau khi được chấp thuận có thể bật trạng thái vận hành. Các bên có thể kết nối trực tiếp khi loại dịch vụ cho phép.

### 2.2. Nhóm người sử dụng

|Tác nhân|Mục tiêu chính|Giới hạn quyền|
|---|---|---|
|Guest|Xem bản đồ, tìm kiếm, lọc, xem dịch vụ công khai và điều hướng|Không tạo request/offer/booking, đặt món/bàn/chỗ, đánh giá hoặc quản lý dịch vụ|
|USER|Quản lý tài khoản, tìm kiếm, gửi/yêu cầu kết nối|Chỉ cập nhật dịch vụ do mình sở hữu|
|Chủ dịch vụ|Đăng ký, cập nhật, vận hành dịch vụ|Cần hồ sơ đủ điều kiện và không bị đình chỉ|
|ADMIN|Xét duyệt và kiểm soát tuân thủ|Quyền cần được kiểm soát, lưu dấu quyết định|

Guest chỉ xem bản đồ, tìm kiếm, lọc, xem thông tin dịch vụ công khai và điều hướng. Guest không tạo Direct/Public Request, offer hoặc booking; không đặt món/bàn/chỗ, đánh giá hoặc quản lý dịch vụ. Các nghiệp vụ này yêu cầu USER đăng nhập và đủ điều kiện; không dùng Guest Session làm chủ thể SERVICE_REQUEST.

### 2.3. Các phân hệ

1. Danh tính, hồ sơ, bảo mật và quản lý thiết bị.
2. Danh mục, loại hình và cấu hình khả năng dịch vụ.
3. Đăng ký dịch vụ, phiên bản hồ sơ, kiểm duyệt.
4. Trạng thái hoạt động, vị trí, tìm kiếm và điều hướng.
5. Yêu cầu dịch vụ và ghép nối hai chiều.
6. Thông báo, đánh giá, xử lý hành vi vi phạm.

## 3. Yêu cầu chức năng

|Mã|Tên yêu cầu|Mục tiêu / đầu ra|
|---|---|---|
|FR-01|Khám phá bản đồ|Hiển thị dịch vụ hợp lệ theo khu vực, bộ lọc và trạng thái|
|FR-02|Điều hướng|Chỉ dẫn đến vị trí ghim hoặc vị trí được chia sẻ còn hiệu lực|
|FR-03|Đăng ký dịch vụ|Khai báo thông tin, loại dịch vụ, vị trí và gửi kiểm duyệt|
|FR-04|Quản lý hồ sơ dịch vụ|Duy trì lịch sử phê duyệt và phiên bản công khai|
|FR-05|Quản lý hiện diện|Bật/tắt, bận, tạm dừng và cập nhật tọa độ dịch vụ|
|FR-06|Cấu hình loại hình|Danh mục, loại hình và khả năng được phép|
|FR-07|Yêu cầu trực tiếp đến dịch vụ|Khách chọn dịch vụ, tạo SERVICE_REQUEST và điểm đón; provider tiếp nhận/từ chối trong 30 giây; chấp nhận tạo REQUEST_BOOKING|
|FR-08|Yêu cầu công khai|USER tạo SERVICE_REQUEST, có thể chưa chọn dịch vụ; nhận nhiều offer; khách chọn offer hợp lệ để tạo booking sau kiểm tra hiệu lực và capacity, không cần provider xác nhận thêm|
|FR-09|Xác nhận gặp nhau|Cả hai phía xác nhận để hoàn tất phiên kết nối|
|FR-10|Hủy và chế tài|Lưu sự kiện hủy, áp dụng hạn chế theo chính sách|
|FR-11|Quản trị|Duyệt, đình chỉ/gỡ đình chỉ và kiểm soát danh mục|
|FR-12|Tài khoản|Đăng ký, xác thực, quản lý thông tin và trạng thái tài khoản|

Đối với đầu vào, luồng chính, trường hợp ngoại lệ và điều kiện nghiệm thu của từng yêu cầu, xem tài liệu **LOCA — Đặc tả chức năng hệ thống**. Bảng này không thay thế đặc tả chi tiết.

## 4. Yêu cầu dữ liệu và quy tắc nghiệp vụ

- Tài khoản và hồ sơ/bảo mật được quản lý riêng về trách nhiệm.
- Một người dùng có thể sở hữu nhiều dịch vụ; dịch vụ thuộc đúng một loại hình.
- Một phiên bản hồ sơ phải qua xét duyệt trước khi công khai; hồ sơ chờ duyệt không tự thay thế hồ sơ đã công khai.
- Trạng thái phê duyệt, đình chỉ và hoạt động là những khái niệm độc lập.
- Chia sẻ vị trí phải có sự cho phép, thời điểm cập nhật và độ chính xác; dữ liệu hết hiệu lực không được xem là tọa độ thời gian thực.
- Yêu cầu ghép nối có thời hạn, kết quả cuối cùng nhất quán; quyền truy cập vị trí riêng tư bị giới hạn trong phiên kết nối hợp lệ.
- Direct Request và Public Request dùng chung SERVICE_REQUEST. Public Request có thể chưa xác định dịch vụ khi tạo, không sử dụng đối tượng nhu cầu công khai riêng.
- Mỗi REQUEST_OFFER thuộc một request và dịch vụ cụ thể; chỉ một offer dẫn đến booking thành công. Mỗi request có tối đa một REQUEST_BOOKING.
- REQUEST_BOOKING ghi kết quả ghép nối và xác nhận gặp nhau hai phía. COMPLETED là hoàn tất phiên kết nối, không phải hoàn thành chuyến vận chuyển.

### 4.1. Yêu cầu trực tiếp và công khai

USER đăng nhập và đủ điều kiện mới được tạo yêu cầu. Direct Request gắn dịch vụ cụ thể; provider phản hồi trong 30 giây, chấp nhận hợp lệ tạo booking. Direct không bắt buộc có REQUEST_OFFER.
Public Request ghi loại dịch vụ mong muốn, điểm đón, điểm đến nếu có và thời hạn tìm kiếm khách chọn trong giới hạn hệ thống. Provider gửi offer là đề nghị phục vụ, không tạo booking. Khách chủ động chọn một offer; nếu request, offer và khả năng tiếp nhận còn hợp lệ, tạo booking mà không cần provider xác nhận lại. Không tự chọn tài xế hoặc tự ghép nối khách.
Khách có thể rời ứng dụng khi chờ; offer được lưu để xem lại trong thời gian hiệu lực, có thể thông báo khi có offer mới.

### 4.2. Thời hạn tìm kiếm và đề nghị

Thời hạn Public Request bắt đầu khi hệ thống chấp nhận tạo yêu cầu, bằng thời điểm tạo cộng khoảng thời gian khách chọn. Giá trị lựa chọn phải thuộc giới hạn hệ thống cho phép.
Thời điểm hết hạn offer là thời điểm sớm hơn giữa lúc tạo offer cộng thời gian phản hồi cho phép và thời điểm hết hạn request. Offer không gia hạn request.
Request hết hạn trước ghép nối thì ngừng nhận offer, không cho chọn offer cũ hoặc tạo booking; các offer chưa chọn mất hiệu lực, kết thúc tìm kiếm và thu hồi quyền chia sẻ theo phiên. Muốn tiếp tục, khách tạo request mới. Hết hạn tự nhiên không bị phạt.
Offer hết hạn không được chọn hoặc tạo booking và không tự gây chế tài. Thời hạn tìm kiếm của request không tự hủy booking đã được xác lập hợp lệ trước đó.
Sau ghép nối, kết thúc tìm kiếm, các offer khác không được chọn; hai bên sử dụng quyền chia sẻ riêng của phiên kết nối.

### 4.3. Hủy và chế tài

Khách được hủy trước ghép nối, không bị phạt; các offer chưa chọn mất hiệu lực và không được tạo booking sau hủy.
Hủy sau ghép nối phải ghi người hủy, thời điểm, lý do; kết thúc phiên và thu hồi quyền chia sẻ vị trí riêng tư. Chỉ vi phạm đáp ứng điều kiện nghiệp vụ mới được tính vào ngưỡng; không mặc định mọi lần hủy là vi phạm.
Mất mạng, GPS lỗi hoặc sự cố khách quan không tự động bị xử phạt. Khi vi phạm hợp lệ đạt ngưỡng, áp dụng hoặc đề xuất chế tài theo chính sách đã duyệt.

Người thực hiện hủy không nhất thiết là người chịu trách nhiệm vi phạm. Đánh giá vi phạm tách biệt với sự kiện hủy; hạn chế phải theo phạm vi module/hành động phù hợp, không mặc nhiên khóa toàn bộ tài khoản chỉ vì chức năng booking bị hạn chế.

### 4.4. Capacity theo module

Capacity phụ thuộc module và loại dịch vụ, không áp dụng một giới hạn booking cố định cho toàn bộ SERVICE hoặc theo USER.owner_id. Một USER có thể quản lý nhiều SERVICE có năng lực riêng. Request/offer đang chờ không mặc nhiên chiếm capacity; booking hợp lệ sử dụng capacity theo module và phải kiểm tra lại capacity tại lúc xác lập.
Ride Hailing xét năng lực tiếp nhận và tình trạng phục vụ; đặt món xét đơn đang xử lý; đặt bàn/chỗ xét năng lực còn trống theo thời gian; tour xét vị trí còn trống trên chuyến. Các ví dụ này không mở rộng phạm vi chức năng đặt món/thanh toán tại mục 7.
Cấu hình mặc định theo module/loại dịch vụ, có thể có cấu hình riêng SERVICE trong giới hạn hệ thống. Cấu trúc lưu trữ, quyền ghi đè và tham số cần review trước khi bổ sung mô hình dữ liệu.

### 4.5. Khả dụng vận hành và phiên kết nối

Với Ride Hailing, hai bên xác nhận gặp nhau làm SERVICE_REQUEST đạt COMPLETED và hoàn tất kết nối, không kết thúc vận chuyển. SERVICE_PRESENCE có thể tiếp tục BUSY trong khi provider phục vụ khách; không tự chuyển AVAILABLE hoặc coi capacity đã được giải phóng chỉ vì request COMPLETED. Sau khi phục vụ xong, provider có thể chủ động khôi phục khả dụng trong các điều kiện tiếp nhận còn hợp lệ.
Khả dụng vận hành, mức capacity đang sử dụng và khả năng nhận booking mới là ba khái niệm liên quan nhưng khác nhau. BUSY không mặc nhiên tương đương đúng một booking. Dịch vụ hỗ trợ đồng thời nhiều booking không trở nên không khả dụng toàn bộ chỉ vì có một booking; không cố định capacity bằng 1 cho mọi dịch vụ.
SERVICE_REQUEST chỉ quản lý tìm kiếm, ghép nối và kết nối; REQUEST_BOOKING ghi kết quả ghép nối và xác nhận. Không mở rộng vòng đời này thành quản lý toàn bộ hành trình vận chuyển.

## 5. Giao diện và tương tác

### 5.1. Giao diện bản đồ

Bản đồ là giao diện khám phá chính; có marker, popover tóm tắt, bộ lọc, thanh tìm kiếm, danh sách kết quả và tùy chọn điều chỉnh phạm vi. Marker và danh sách phải phản ánh cùng điều kiện lọc.

### 5.2. Giao diện chủ dịch vụ

Người sở hữu quản lý nhiều dịch vụ, trạng thái hiện diện, vị trí, hồ sơ chờ duyệt và thông báo yêu cầu kết nối.

### 5.3. Giao diện quản trị

Quản trị viên quản lý quy trình xét duyệt, phân loại, trạng thái kiểm soát và lý do quyết định.

## 6. Yêu cầu phi chức năng

### 6.1. Bảo mật và riêng tư

Không công khai thông tin xác thực hoặc vị trí riêng tư ngoài quyền đã được cấp. Mọi hành động ảnh hưởng đến quyền sở hữu hoặc quyết định quản trị phải được kiểm tra quyền.

### 6.2. Tính nhất quán

Không thể chấp nhận đồng thời hai kết quả cuối đối lập của cùng một yêu cầu; booking chỉ được xác lập khi năng lực tiếp nhận của module/dịch vụ cho phép, kể cả khi nhiều yêu cầu được xử lý đồng thời.

### 6.3. Khả dụng

Hệ thống cần thể hiện trạng thái đang tải, dữ liệu trống, lỗi định vị, mất mạng và vị trí cập nhật quá hạn một cách dễ hiểu.

### 6.4. Khả năng mở rộng

Danh mục, loại dịch vụ và tập module được tổ chức để có thể mở rộng mà không làm thay đổi các quy tắc sở hữu và kiểm duyệt cốt lõi.

## 7. Các giới hạn và phụ thuộc

Việc chỉ đường dựa trên dữ liệu tọa độ được cung cấp; dịch vụ di động có thể thay đổi vị trí liên tục. Tính năng đặt món trong phạm vi hiện được mô tả mang tính thống kê/trao đổi, không tương đương thanh toán hoặc thương mại điện tử đầy đủ.

## 8. Tiêu chí chấp nhận cấp hệ thống

1. Không hiển thị hồ sơ chưa duyệt như đã được công bố.
2. Marker, danh sách và các trạng thái vận hành thống nhất.
3. Chủ dịch vụ chỉ thay đổi các dịch vụ thuộc quyền sở hữu.
4. Một yêu cầu ghép nối chỉ đạt một kết quả cuối nhất quán.
5. Hai phía xác nhận gặp nhau trước khi phiên được hoàn tất.
6. Dữ liệu vị trí khách được chia sẻ có giới hạn và thu hồi khi phiên kết thúc.

## 9. Các yêu cầu còn mở — cần xác nhận trước khi khóa thiết kế

- Thời gian hợp lệ tối đa của tọa độ GPS, sai số cho phép và phương án khi mất tín hiệu.
- Bộ trạng thái đầy đủ và quy tắc chuyển trạng thái của yêu cầu/đề nghị; REQUEST_BOOKING và REQUEST_CANCELLATION không cần thêm status.
- Thời gian hiệu lực Public Request và REQUEST_OFFER; điều kiện tiếp nhận khi thiếu GPS hoặc estimate.
- Giới hạn yêu cầu đồng thời, xử lý cạnh tranh; ngưỡng vi phạm, cửa sổ thời gian, hình thức chế tài và xem xét khiếu nại.
- Cấu trúc lưu capacity, quyền cấu hình riêng dịch vụ và tham số theo module/loại hình.
- Phạm vi đánh giá, số lần đánh giá và nguyên tắc kiểm duyệt nội dung.
- Khả năng định vị bằng thiết bị chuyên biệt và ranh giới quản lý phương tiện nhiều thiết bị.

## 10. Cơ chế hoàn thiện đặc tả

Các mục trong phần 9 sẽ được cập nhật khi được xác nhận và chuyển thành yêu cầu chức năng/quy tắc dữ liệu tương ứng. Không coi sự vắng mặt của chi tiết là đồng ý với một giá trị mặc định.

## Thử nghiệm kết nối địa phương — Di chuyển và Ăn uống

Chủ dịch vụ chọn danh mục và loại trước khi khai báo hồ sơ. Thông tin chung gồm tên, giới thiệu, ảnh, liên hệ và vị trí. Thông tin riêng Di chuyển gồm loại và mô tả phương tiện, số khách phục vụ, khu vực hoạt động và khoảng giá theo đơn vị. Ăn uống gồm danh sách món/thức uống: tên món, giá và ảnh tùy chọn, mô tả ngắn; chọn hình thức dùng tại chỗ/mang đi. Món không có ảnh dùng biểu tượng mặc định; món chưa niêm yết giá hiển thị liên hệ giá. Lịch phục vụ gồm các ngày hoạt động trong tuần và một khung giờ chung (có thể qua đêm). Ngôn ngữ chọn từ danh sách; lưu ý nhập văn bản. Các phần không bắt buộc có thể để trống. Giá chỉ tham khảo, không là báo giá hoặc cam kết giao dịch.

Thông tin riêng thuộc từng phiên bản hồ sơ, được duyệt cùng hồ sơ. Khách chỉ xem nội dung đã được duyệt; thay đổi đang chờ không thay thế bản công khai. Quản trị được xem, đối chiếu, duyệt/từ chối và lưu lịch sử. Hồ sơ cũ chưa khai báo vẫn sử dụng được. Không tự cấp chức năng nhận booking qua việc nhập thông tin.

Trong thử nghiệm này khách khám phá, xem thông tin, gọi/liên hệ và chỉ đường; các luồng kết nối đã được cấp vẫn giữ quy tắc hiện hành. Chưa mở giỏ hàng, thanh toán, giao món, quản lý toàn hành trình hoặc quản lý tồn chỗ. Không thay các yêu cầu ngoài hai nhóm thử nghiệm.

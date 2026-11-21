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
|FR-05|Quản lý hiện diện|Quyền duyệt độc lập với online; chủ động bật/tắt trực tuyến, duy trì khi ứng dụng còn gửi tín hiệu kể cả chạy nền; logout tắt ngay, hết hạn tín hiệu thì ẩn marker/ngừng tiếp nhận mới; không hủy yêu cầu đang xử lý; dịch vụ mới mặc định offline; PAUSED online nhưng không nhận mới; BUSY Ăn uống còn sức chứa vẫn nhận và báo phải chờ, Di chuyển/vận tải không nhận mới|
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

Chức năng do hệ thống triển khai dưới dạng module. Admin gán module có sẵn cho loại hình. Chủ dịch vụ chọn bật hoặc tắt từng module đã được gán. Chỉ dịch vụ đã bật module tương ứng mới nhận được yêu cầu mới của nghiệp vụ đó. Một loại hình có thể được gán nhiều module.

Với đặt xe, chủ dịch vụ khai số chuyến có thể phục vụ đồng thời trong hồ sơ đăng ký hoặc chỉnh sửa dịch vụ. Admin xem xét sức chứa cùng hồ sơ. Sức chứa trong hồ sơ đang công bố có hiệu lực trong thời gian chờ duyệt bản chỉnh sửa. Khi mức mới thấp hơn số chuyến đang phục vụ, hệ thống giữ các chuyến hiện có và ngừng nhận thêm cho đến khi còn chỗ.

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
7. Tài khoản có tối đa một phiên đăng nhập hoạt động. Đăng nhập thành công trên thiết bị khác kết thúc phiên trước.
8. Marker của người dùng và điểm xuất phát chỉ đường lấy cùng vị trí đang có hiệu lực. Trong môi trường thử nghiệm, hệ thống dùng vị trí giả lập đã cấu hình nếu thiếu GPS hợp lệ.

## 9. Các yêu cầu còn mở — cần xác nhận trước khi khóa thiết kế

- Thời gian hợp lệ tối đa của tọa độ GPS, sai số cho phép và phương án khi mất tín hiệu.
- Bộ trạng thái đầy đủ và quy tắc chuyển trạng thái của yêu cầu/đề nghị; REQUEST_BOOKING và REQUEST_CANCELLATION không cần thêm status.
- Thời gian hiệu lực Public Request và REQUEST_OFFER; điều kiện tiếp nhận khi thiếu GPS hoặc estimate.
- Giới hạn yêu cầu đồng thời, xử lý cạnh tranh; ngưỡng vi phạm, cửa sổ thời gian, hình thức chế tài và xem xét khiếu nại.
- Cấu trúc lưu capacity, quyền cấu hình riêng dịch vụ và tham số theo module/loại hình.
- Nguyên tắc kiểm duyệt nội dung đánh giá.
- Khả năng định vị bằng thiết bị chuyên biệt và ranh giới quản lý phương tiện nhiều thiết bị.

## 10. Cơ chế hoàn thiện đặc tả

Các mục trong phần 9 sẽ được cập nhật khi được xác nhận và chuyển thành yêu cầu chức năng/quy tắc dữ liệu tương ứng. Không coi sự vắng mặt của chi tiết là đồng ý với một giá trị mặc định.

## Thử nghiệm kết nối địa phương — Di chuyển và Ăn uống

Chủ dịch vụ chọn danh mục và loại trước khi khai báo hồ sơ. Thông tin chung gồm tên, giới thiệu, ảnh, liên hệ và vị trí. Thông tin riêng Di chuyển gồm loại và mô tả phương tiện, số khách phục vụ, khu vực hoạt động và khoảng giá theo đơn vị. Ăn uống gồm danh sách món/thức uống: tên món, giá và ảnh tùy chọn, mô tả ngắn; chọn hình thức dùng tại chỗ/mang đi. Món không có ảnh dùng biểu tượng mặc định; món chưa niêm yết giá hiển thị liên hệ giá. Lịch phục vụ gồm các ngày hoạt động trong tuần và một khung giờ chung (có thể qua đêm). Ngôn ngữ chọn từ danh sách; lưu ý nhập văn bản. Các phần không bắt buộc có thể để trống. Giá chỉ tham khảo, không là báo giá hoặc cam kết giao dịch.

Thông tin riêng thuộc từng phiên bản hồ sơ, được duyệt cùng hồ sơ. Khách chỉ xem nội dung đã được duyệt; thay đổi đang chờ không thay thế bản công khai. Quản trị được xem, đối chiếu, duyệt/từ chối và lưu lịch sử. Hồ sơ cũ chưa khai báo vẫn sử dụng được. Không tự cấp chức năng nhận booking qua việc nhập thông tin.

Trong thử nghiệm này khách khám phá, xem thông tin, gọi/liên hệ và chỉ đường; các luồng kết nối đã được cấp vẫn giữ quy tắc hiện hành. Chưa mở giỏ hàng, thanh toán, giao món, quản lý toàn hành trình hoặc quản lý tồn chỗ. Không thay các yêu cầu ngoài hai nhóm thử nghiệm.

Khu vực phục vụ Di chuyển cho phép nhập thủ công hoặc khai báo tuyến gồm nhiều điểm theo thứ tự. Đường hiển thị phải lấy từ dịch vụ chỉ đường phù hợp phương tiện; tuyến được duyệt cùng hồ sơ trước khi công khai. Không thay đường API bằng đường thẳng giả khi tính tuyến thất bại.

Di chuyển áp dụng ba nhóm đăng ký rộng: Chở khách, Vận chuyển hàng hóa, Cho thuê phương tiện. Nhà cung cấp có thể nhập loại hình cụ thể tối đa 200 ký tự; nội dung được duyệt cùng phiên bản hồ sơ và hiển thị cho khách. Hồ sơ cũ giữ nguyên phân loại và lịch sử.

## Tách Di chuyển và Vận tải

Di chuyển phục vụ hành khách, gồm Xe ôm, Taxi, Xe buýt, Xe dịch vụ (xe điện du lịch, xích lô, xe đạp, xe khách…) và Tàu thuyền (đò, tàu, ca nô, thuyền du lịch). Vận tải phục vụ giao nhận hàng hóa, gồm Giao hàng/Chuyển phát, Chở hàng và Chuyển nhà/Chuyển trọ. Nhà cung cấp vẫn có thể tự nhập loại hình cụ thể; thông tin được duyệt cùng hồ sơ. Hành trình đường thủy được đơn vị cung cấp vạch bằng nhiều điểm theo thứ tự; đường đi nối lần lượt các điểm, không dùng điều hướng đường bộ. Văn bản bổ sung hướng dẫn hành trình khi cần. Hồ sơ thuộc danh mục gộp cũ được bảo toàn; không tự chuyển loại hoặc thay quyền chức năng.

## Kết nối địa phương theo mục tiêu

Hệ thống hỗ trợ khám phá, gửi nhu cầu, phản hồi và kết nối. Danh mục và loại hình phục vụ phân loại; nhiều loại hình có thể dùng chung mẫu thông tin, bổ sung trường có điều kiện. Mẫu thông tin có phiên bản, độc lập với tên hiển thị danh mục. Khả năng dịch vụ quyết định phương thức kết nối được phép, không suy quyền từ mô tả hoặc menu.

Đặt trước giúp khách đề nghị nội dung, số lượng mong muốn, thời gian nhận và ghi chú; nhà cung cấp chấp nhận/từ chối và có thể báo đã chuẩn bị xong. Báo sẵn sàng kết thúc chờ chuẩn bị, không xác nhận đã bàn giao hoặc thanh toán. Không yêu cầu vị trí khách, quản lý tồn kho hoặc bắt xác nhận từng giai đoạn. Menu và giá hiển thị là tham khảo; các bên tự thỏa thuận và chủ động cung cấp bằng chứng giao dịch ngoài hệ thống khi cần; hệ thống không khuyến khích trả trước hoặc xác minh chuyển tiền bên ngoài.

Khách có thể tự tạo yêu cầu lấy–giao hộ độc lập, chọn điểm lấy và giao, chọn dịch vụ trực tiếp hoặc nhận đề nghị. Khách và người nhận việc tự thỏa thuận nội dung, phí, khoản ứng nếu có. Liên kết với yêu cầu đặt trước chỉ hỗ trợ tham chiếu; không tự tạo, hủy hay hoàn tất yêu cầu kia. Nhà cung cấp món không mặc nhiên điều phối người giao. Chia sẻ vị trí riêng chỉ theo quyền của phiên thực tế, không công khai địa chỉ khách hoặc thu GPS để dự phòng tranh chấp. Việc mất mạng không phải hủy hoặc bằng chứng vi phạm.

Người dùng đã đăng nhập có thể đánh giá trực tiếp một dịch vụ công khai của người khác dù chưa từng kết nối. Mỗi người có một đánh giá cho mỗi dịch vụ và có thể sửa đánh giá đã gửi. Các đánh giá gắn với phiên đã hoàn tất được xác nhận theo lịch sử kết nối.

Báo cáo dịch vụ hoặc tài khoản là luồng ngoại lệ dành cho người tham gia phiên kết nối đủ điều kiện. Bên bị báo cáo có quyền giải trình; quản trị ghi nhận căn cứ và quyết định, các bên có quyền kháng cáo. Không tự kết luận vi phạm hoặc khóa tài khoản từ một cáo buộc, số báo cáo, lời phủ nhận hay dữ liệu vị trí đơn lẻ. Dữ liệu lịch sử phản ánh các hành động/xác nhận, không bảo đảm hàng đã được giao hoặc tiền đã chuyển. Có thể kết luận chưa đủ căn cứ. Không mở rộng thành xử lý thanh toán, đối soát, bảo đảm giao hàng hay điều phối ba bên.

Các quy tắc kết thúc riêng ở mục này áp dụng đặt trước/lấy hộ; không thay nghĩa hoàn tất kết nối gặp nhau của Ride Hailing.


### Tuyến phục vụ và điểm dừng

Xe buýt thuộc danh mục Di chuyển; xe buýt và xe du lịch có thể cùng sử dụng cấu hình tuyến phục vụ. Mỗi tuyến gồm các điểm định hướng theo thứ tự; điểm định hướng không mặc định là trạm dừng. Nhà cung cấp có thể đánh dấu điểm dừng tự khai báo, tên hiển thị và khoảng thời gian dừng. Những thông tin này chưa là xác nhận trạm đúng ngoài thực tế. Khi chưa có thông tin trạm, tuyến vẫn hợp lệ và không tự sinh trạm. Đường dùng để mô phỏng chuyển động trong nghiệm thu không tự trở thành tuyến phục vụ đã công bố.


## Phân hệ Du lịch

LOCA hỗ trợ khám phá địa điểm du lịch nhiều địa phương bằng chuẩn dữ liệu thống nhất. Du lịch độc lập với Dịch vụ, không liên kết địa điểm với SERVICE. Điều hướng chính có Bản đồ và Danh mục. Bản đồ mặc định mở cả hai lớp, có bộ lọc Cả hai / Danh mục / Dịch vụ và bộ lọc riêng tương ứng. Trang Danh mục dạng thẻ thuộc bước sau. Hai chế độ dùng chung một bản đồ được giữ sống, có thể hiển thị đồng thời hai lớp; chuyển lớp không tạo lại bản đồ. Dữ liệu nghiệp vụ vẫn độc lập.

| Mã | Yêu cầu | Quy tắc |
|---|---|---|
| FR-DL01 | Khám phá bản đồ du lịch | Guest, USER, ADMIN xem địa điểm công khai theo khu vực |
| FR-DL02 | Tìm kiếm và lọc | Theo tên, khu vực, loại và đặc điểm du lịch |
| FR-DL03 | Giới thiệu và chỉ đường | Xem thông tin, ảnh, xác minh hiện tại và đích tham quan hợp lệ |
| FR-DL04 | Báo cáo địa điểm | USER đăng nhập gửi sai vị trí/thông tin, đóng cửa, trùng, ảnh không phù hợp hoặc vấn đề khác; chỉ xem báo cáo của mình |
| FR-DL05 | Quản trị địa điểm | Chỉ ADMIN thêm/sửa, công khai/ẩn và quản lý phân loại |
| FR-DL06 | Nhập dữ liệu thống nhất | ADMIN ánh xạ tệp về chuẩn chung, kiểm tra lỗi/trùng, xem trước rồi áp dụng thành nháp |
| FR-DL07 | Xử lý báo cáo | ADMIN xác minh và ghi kết quả xử lý; báo cáo không tự đổi nội dung địa điểm |

USER không được thêm địa điểm hoặc sửa trực tiếp. Nguồn dữ liệu ngoài không mặc nhiên được coi là chính xác hay được phép công khai. Tình trạng công khai, hoạt động và xác minh độc lập. Profile 1–1 sửa trực tiếp, không lưu phiên bản cũ, bảng nguồn hoặc lịch sử nhập; nguồn lỗi/biến mất không tự xóa hoặc ẩn điểm. Đặc tả: [Du lịch](TOURISM_DESIGN.md).

### Yêu cầu công khai sau nối kết

Nhu cầu công khai đã được chọn đề nghị tiếp tục trong Đang xử lý, không khóa khách hoặc chủ dịch vụ tại màn hình nối kết. Người dùng được đóng bảng, khám phá các lớp bản đồ, dùng chức năng khác và mở lại yêu cầu. Thông báo trong ứng dụng phản ánh tiến độ do bên dịch vụ xác nhận, gồm đến điểm đón đối với Di chuyển và chuẩn bị xong đối với Ăn uống. Tiến độ không tự kết thúc yêu cầu; hai xác nhận hoàn tất mới chuyển vào Lịch sử. Hủy/hoàn tất có xác nhận, hủy sau nối kết có lý do và cảnh báo; mất mạng hoặc rời giao diện không tự thay đổi kết quả.


## Kết nối vận chuyển lấy–giao hộ

LOCA hỗ trợ khách xác nhận hai địa chỉ, mô tả nhu cầu và chấp nhận đề nghị về giá/thời gian/điều kiện để kết nối dịch vụ. Yêu cầu vận chuyển gửi trực tiếp có hạn phản hồi 60 giây. Với yêu cầu vận chuyển công khai, khách chọn thời hạn 5, 10 hoặc 15 phút kể từ lúc đăng. Sau khi kết nối, shipper báo đã lấy và đã giao hàng. Khi shipper báo đã giao, phiên làm việc và kênh trao đổi đóng. Đơn vào Lịch sử và hoàn tất khi khách xác nhận hoặc sau 72 giờ nếu khách chưa phản ánh. GPS được kiểm tra khi shipper báo lấy hoặc giao để đối chiếu vị trí bàn giao. Hệ thống không đặt hạn giao, điều phối trả hàng hay yêu cầu ảnh.

Hoàn tất phiên chỉ là kết thúc kết nối, không là hoàn tất vận chuyển. Mỗi bên có thể kết thúc kèm lý do, dừng trao đổi và chia sẻ vị trí của phiên; thao tác này không tự hủy thỏa thuận dịch vụ. Báo vấn đề là quy trình phản ánh riêng. Tài xế Bận ngừng nhận mới; chỉ tài xế chủ động khôi phục sẵn sàng sau kết thúc kết nối, không phụ thuộc chứng cứ giao hàng.


### Kênh trao đổi theo kết nối

Chỉ hai thành viên đã kết nối được trao đổi trong kênh riêng của phiên. Kết thúc kết nối đóng quyền gửi và xem lịch sử chat của thành viên; chỉ ADMIN được xem lại lịch sử để quản trị và xử lý phản ánh. Không cho tiếp tục chat bằng cách giữ màn hình cũ; phản ánh vẫn là quy trình riêng. Nội dung thỏa thuận và lý do kết thúc vẫn được xem theo quyền của kết nối.

Giao diện có khu vực chat/lưu ý riêng, thông báo tin chưa đọc và làm mới trạng thái. Khi phiên kết thúc, đóng kênh và cập nhật danh sách yêu cầu. Thông báo phân biệt tin nhắn, yêu cầu, đề nghị, kết nối, kết thúc, từ chối/hủy, sẵn sàng, cần xử lý và cập nhật khác bằng nhãn và định dạng phù hợp.


## Sửa chữa & Cứu hộ

Danh mục Sửa chữa & Cứu hộ gồm: Sửa chữa đồ gia dụng; Điện lạnh & Điều hòa; Điện nước dân dụng; Sửa chữa & Bảo dưỡng xe; Vá lốp lưu động; Cứu hộ phương tiện. Nhà cung cấp khai báo chuyên môn cụ thể, hình thức hoạt động, lịch/ngôn ngữ và lưu ý trong hồ sơ được kiểm duyệt. Không mặc định mọi dịch vụ hoạt động 24/7.

Khách tạo yêu cầu trực tiếp tới dịch vụ hoặc công khai theo danh mục, nhập sự cố/nội dung hỗ trợ và duy nhất một điểm đến hỗ trợ là chỗ khách cần phục vụ. Không yêu cầu điểm xuất phát của khách hoặc điểm đón. Người hỗ trợ di chuyển từ vị trí dịch vụ tới điểm đến hỗ trợ. Nhãn, thông báo và nội dung chỉ đường phải phân biệt người hỗ trợ với tài xế.

Tiếp nhận, đề nghị, chọn dịch vụ, thời hạn, hủy, kiểm tra khả năng phục vụ và xác nhận gặp nhau theo cơ chế yêu cầu dịch vụ hiện hành. Quyền tiếp nhận hỗ trợ kỹ thuật độc lập với gọi xe và giao hàng. Chủ dịch vụ được chọn có thể xác nhận đã đến chỗ khách. Hai bên xác nhận gặp nhau để hoàn tất phiên kết nối; việc sửa chữa/bảo trì, báo giá, thanh toán và bảo hành do hai bên thỏa thuận. Yêu cầu trực tiếp giữ khả năng phục vụ đang sử dụng đến khi chủ dịch vụ chủ động sẵn sàng; yêu cầu công khai giải phóng phần khả năng tiếp nhận khi hai phía kết thúc phiên theo quy tắc hiện hành.


### Loại vị trí và cách vận hành dịch vụ

Dịch vụ có loại vị trí Cố định hoặc Di động. Dịch vụ Di động có ba cách vận hành: Di động (không công bố đường đi cố định), Lộ trình (đường đi xác định, không dừng phục vụ giữa hành trình), Tuyến (đường đi xác định và các điểm dừng phục vụ). Lộ trình và Tuyến bắt buộc thuộc dịch vụ Di động. Loại dịch vụ chỉ đại diện phương tiện đang vận hành dùng Di động; loại có cả cơ sở và phương tiện lưu động cho phép nhà cung cấp chọn phù hợp. Cứu hộ là một trường hợp được chọn cả hai.

Nhà cung cấp dựng lộ trình bằng nhiều điểm định hướng để xác định đúng đường đi. Khách thấy đường đi và hai cờ khác màu kèm nhãn Xuất phát/Kết thúc; không hiển thị điểm định hướng trung gian như trạm. Du thuyền Ninh Kiều và hai xe du lịch thành phố 1/3 thuộc Lộ trình.

Tuyến có danh sách điểm dừng theo thứ tự, mỗi lần ghé có tên, vị trí, mô tả tìm điểm đón, ảnh nhận diện, hoạt động đón/trả/dừng nghỉ và thời gian dừng dự kiến nếu được khai báo. Thiếu thời lượng khác với khai báo không chờ. Những thông tin này do nhà cung cấp khai báo, chưa chứng minh trạm đã được xác minh thực tế.

Đường thủy nối từng cặp điểm được chọn theo đúng thứ tự; nhiều điểm giúp mô tả sát luồng đi hơn. Chuyển động giả lập bám đường nối này, không được chuyển sang điều hướng phương tiện trên cạn. Đường giả lập riêng của dịch vụ Di động không tự biến dịch vụ đó thành Lộ trình/Tuyến đã công bố.

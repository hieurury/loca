# Task 201–210

## Task201 — Duyệt sức chứa cùng hồ sơ dịch vụ

- 2026-11-12. Web và Mobile khai sức chứa khi loại hình được cấp chức năng gọi xe. Admin xem trong hồ sơ đăng ký hoặc chỉnh sửa. Booking lấy mức từ hồ sơ đang công bố. Hồ sơ cũ dùng mức sức chứa đã lưu.
- Admin khôi phục thống kê và biểu đồ, tách Chính sách đặt xe khỏi khu vực Báo cáo và xử lý. Khu vực xử lý gom báo cáo, kháng cáo, hủy sau ghép nối và hạn chế đặt xe.
- Không có migration. Kiểm chứng build và hồi quy theo phạm vi. Nghiệm thu bằng tài khoản thực còn riêng.

## Task202 — Cấu hình thời hạn theo chức năng dịch vụ

- 2026-11-12. Admin có chính sách đặt xe, đặt món và giao hàng. Chính sách đặt món áp dụng hạn quán phản hồi. Giao hàng áp dụng hạn trực tiếp, các lựa chọn hạn công khai và hạn xác nhận sau khi giao.
- Chính sách lưu trong dữ liệu hiện có và ghi nhật ký khi thay đổi. Mốc đã ghi trên yêu cầu cũ tiếp tục có hiệu lực. Web và Mobile đọc cấu hình hiện hành cho thời hạn giao hàng.
- Kiểm chứng build API, Web, Admin. 114 kiểm thử API, 27 kiểm thử giao hàng Web và 31 kiểm thử Admin đạt. Chưa nghiệm thu với tài khoản thật.

## Task203 — Bản đồ hệ thống quản trị

- Yêu cầu 12/11/2026. Dọn nền Goong, đồng bộ marker, thêm lớp Người dùng và Du lịch, xem hồ sơ phục vụ và giữ trạng thái bản đồ khi chuyển trang.
- Phương án và giới hạn dữ liệu xem [thiết kế bản đồ](../docs/architecture/admin-system-map.md). Dịch vụ và địa điểm dùng tọa độ đã lưu. Tài khoản không có nguồn vị trí riêng nên được quản trị từ danh sách.
- Triển khai dùng Pinia, KeepAlive và SSE quản trị qua tracking hiện hữu. Bổ sung link trực tiếp tới hồ sơ du lịch và hiển thị tuyến khai báo trên bản đồ.
- Kiểm chứng: build API, Admin và Web đạt. Kiểm thử API 118 ca, Admin 31 ca và marker Web 12 ca đạt. Preview trình duyệt kiểm tra ẩn POI giả lập, thay đổi tọa độ/trạng thái, lọc tài khoản chưa có dịch vụ, lịch phục vụ, giữ camera và popover, link đến hồ sơ du lịch. Chưa đối chiếu nền Goong và luồng Redis trên môi trường đang chạy.

## Task204 — Báo cáo và đánh giá sau kết nối

- Ngày nhận 13/11/2026. Trạng thái Đang làm.
- Dùng lại hai kho báo cáo theo nguồn phiên và kho đánh giá theo khóa duy nhất hiện có. Xác minh vai trò, đối tượng và trạng thái từ dữ liệu phiên. Giữ phản ánh giao hàng đang chờ xác nhận vì có tác dụng chặn tự hoàn tất.
- Chuẩn hóa lý do theo danh mục, vai trò và đối tượng. Ghi quyết định, biện pháp xử lý và kháng cáo trong hồ sơ; không tự thực thi chế tài khi chưa có chính sách tương ứng.
- Bổ sung modal từ chi tiết kết nối, danh sách công khai và điểm tổng trên bản đồ. Kiểm tra API, Web, Admin và Mobile trong môi trường cách ly.

- Điều chỉnh theo yêu cầu tiếp theo: gỡ trang Báo cáo & Đánh giá của người dùng trên Web và Mobile. Mở biểu mẫu cùng lịch sử ngay trên bản đồ. Trường bắt buộc đánh dấu `*`.
- API nhóm phản hồi/kết nối đạt 113 kiểm thử. Kiểm tra toàn bộ API ghi nhận một lỗi bản đồ quản trị ngoài phạm vi. Chưa áp migration hoặc nghiệm thu bằng PostgreSQL và thiết bị thật.
- Kiểm chứng sau khi gỡ trang riêng: build API, Web và Admin đạt; 256 Web, 124 Flutter và 113 API trong phạm vi đạt. Chrome 360/768/1280 px mở báo cáo, đánh giá và theo dõi từ kết nối trên bản đồ với API mô phỏng; lớp tải nền bản đồ được bỏ chặn trong bài kiểm tra. Kiểm tra diff đạt.

- Đã áp ba migration phản hồi trong một transaction trên PostgreSQL phát triển theo yêu cầu. Xác minh HTTP danh sách đánh giá công khai trả 200, tệp không tồn tại trả 404. PostgreSQL cách ly đã kiểm tra quyền theo phiên, sao không bình luận, chặn đánh giá trùng, quyền tệp, duyệt báo cáo, quyết định cho hai bên, kháng cáo và ẩn đánh giá. Đã rollback dữ liệu thử và dừng container. Chưa ghi dữ liệu thử bằng tài khoản thật.

- Theo phản hồi UI: hai hàng có nền, theo dõi theo hồ sơ đã gửi hoặc quyết định đã nhận, đối tượng xác định theo vai trò, thông báo sau thao tác, API lọc lịch sử theo bên tham gia. Build API/Web, 113 test API, 8 test Web, 13 test Flutter và kiểm tra Chrome 360/768/1280 với dữ liệu mô phỏng đạt.

## Task205 — Đánh giá trực tiếp dịch vụ

- Ngày 14/11/2026. Mở đánh giá cho người dùng đăng nhập từ trang dịch vụ trên Web và Flutter. Mỗi người gửi một đánh giá trực tiếp cho mỗi dịch vụ của người khác. Báo cáo tiếp tục gắn với phiên kết nối đủ điều kiện.
- Dùng chung nơi lưu và kiểm duyệt đánh giá. Thêm nguồn đánh giá trực tiếp và chỉ mục riêng, bảo toàn đánh giá theo phiên cùng quy tắc xác nhận kết nối. Admin lọc được nguồn mới.
- Kiểm chứng API phản hồi/báo cáo, kiểm tra kiểu source API/Web/Admin, Flutter analyzer và widget tests chi tiết dịch vụ đã đạt. PostgreSQL hiện còn ràng buộc cũ. Cần người dùng cho phép áp migration trước khi nghiệm thu ghi nhận đánh giá trực tiếp trên hệ thống đang chạy.
- Sau khi người dùng xác nhận, đã áp `20261114_direct_service_reviews.sql` vào PostgreSQL phát triển. API đánh giá Xích lô anh Tài trả `directReviewEnabled: true`. Hai chỉ mục hợp lệ, PostgreSQL chấp nhận đánh giá trực tiếp chỉ có sao và chặn đánh giá trùng. Kiểm tra nằm trong transaction đã rollback. Đánh giá có sẵn vẫn đọc được.

## Task206 — Tuyến di động và trạm Xe buýt 14

- Ngày 14/11/2026. Hai xe du lịch dùng danh sách 8 và 7 điểm cho mô phỏng di động. Hồ sơ công khai mô tả khu vực phục vụ. Xe buýt 14 có 22 trạm theo thứ tự tọa độ được cung cấp.
- Ba hồ sơ hiện có đã cập nhật qua luồng duyệt. Xe buýt giữ hình học đã công bố. API dùng lại hình học đã duyệt khi cách định tuyến và danh sách điểm giữ nguyên. Giả lập lấy trạm đã công bố khi các điểm khớp cấu hình. Thời gian dừng bổ sung mặc định 0 giây vì chưa có thời lượng được cung cấp.
- Xác nhận qua API và bảng giả lập cổng 5190 đủ 8/7/22 điểm, đủ 22 trạm. Chrome kiểm tra bật/tắt cờ trên ba chiều rộng với hình học đã công bố. Flutter kiểm tra analyzer và widget, chưa có thiết bị kết nối để nghiệm thu bản đồ.

## Task207 — Rà soát Flutter và cài thử trên Redmi

- Ngày 16/11/2026. Hoàn thành đợt rà soát, nhận diện và cài thử. Flutter tiếp tục dùng API hiện có cho bản đồ, tài khoản, đặt xe, đặt trước, giao hàng và kết nối. Hồi quy bao phủ các thao tác chính ở mức Flutter. Nghiệm thu luồng hai vai trò trên điện thoại còn riêng.
- Radar REST cập nhật mỗi 3 giây khi mở app. Trạng thái yêu cầu và kết nối đọc định kỳ mỗi 5 giây trong foreground, tải lại khi quay về app. Socket.IO có trên backend và Web. Chưa thấy Flutter đăng ký Socket.IO, push hệ thống hoặc cảm biến hướng riêng. Phiên đăng nhập Flutter hiện giữ trong bộ nhớ. Chính sách heartbeat của dịch vụ có thời hạn 90 giây.
- Nhận diện mobile dùng nét ghim mở, điểm định vị màu bạc hà và nền xanh LOCA. Áp dụng ở menu, màn hình xác thực và biểu tượng hệ thống. Android dùng adaptive icon và PNG dự phòng. Bộ PNG iOS khớp kích thước trong asset catalog.
- Kiểm chứng 124 kiểm thử Flutter, analyzer ba file Dart sửa và build APK ARM64. Analyzer toàn app còn 5 lint mức info ở mã và kiểm thử giao hàng. API danh mục và radar GeoJSON trả 200, Goong trả một tuyến, endpoint phiên trả 401 với khách. Handshake Socket.IO trả 200.
- Cài cập nhật qua ADB Wi‑Fi lên Redmi Note 8 Pro chạy Android 11, giữ dữ liệu package. Đã mở MainActivity, quan sát bản đồ sáng/tối và xác nhận điện thoại gọi API dev cổng 3000 qua ADB reverse trả HTTP 200.
- Phần tiếp theo cần nghiệm thu tài khoản và đặt xe hai vai trò trên máy thật, xác định cách xử lý phiên đăng nhập và yêu cầu khi app chạy nền, rồi kiểm tra push khi khóa máy và hướng khi đứng yên xoay điện thoại. Chưa kiểm trên iPhone và chưa thử GPS thật ngoài hiện trường.

## Task208 — Thử thông báo phản hồi trên Android

- Ngày 17/11/2026, đang làm. Giữ nghiệp vụ LOCA và dùng Firebase Cloud Messaging để chuyển cảnh báo tới bên cần phản hồi. [Kế hoạch](../docs/architecture/android-push-pilot.md).
- Lát cắt đặt xe đã nối yêu cầu trực tiếp tới dịch vụ và đề nghị tới khách. API ghi danh sách cảnh báo trong cùng giao dịch nghiệp vụ rồi gửi qua FCM. Android hiện biểu tượng LOCA và có nút Xem yêu cầu, Bỏ qua. Phản hồi thành công đóng cảnh báo trên điện thoại và API gửi trạng thái dừng tới thiết bị đã đăng ký.
- Người dùng đã thấy banner tin thử Firebase Console. 32 kiểm thử API, kiểm tra kiểu API, Flutter analyzer và 8 kiểm thử Flutter đạt. Đã build, cài và mở debug 2004. API cục bộ và Redmi qua ADB reverse cổng 3000 trả HTTP 200.
- Sau khi người dùng xác nhận ADC và phê duyệt, đã áp migration vào `loca_db`, kiểm tra hai bảng và chỉ mục, thử ghi trong giao dịch rollback. API phát triển cổng 3000 dùng ADC và gửi FCM cho `loca-5530c`. Redmi đã đăng ký.
- FCM validate-only trả 200. Hai lượt gửi thử qua hàng đợi khi app ở nền xuất hiện sau 1,70 giây và 2,09 giây. Đã xác nhận Android đặt cờ lặp chuông và gỡ cảnh báo theo sự kiện dừng. Dữ liệu thử đã dọn. Còn thử yêu cầu thật hai vai trò, mở đúng chi tiết và nghe âm lặp khi khóa màn hình hoặc mở khay.
- Người dùng báo đặt món chưa hiện thông báo. Nguồn là `service-connections`, tách khỏi luồng đặt xe. Đã nối các lệnh đặt món, lấy–giao, tin nhắn, cập nhật trạng thái, quyết định báo cáo và kháng cáo vào hàng đợi hiện có. Flutter mở theo đích và yêu cầu tương ứng. Android dùng âm báo LOCA cho hai kênh: yêu cầu cần phản hồi và cập nhật kết nối.
- Đã áp `20261117_mobile_notice_destinations.sql` vào `loca_db` theo phê duyệt và kiểm tra đủ ba cột. Kiểm tra kiểu và 161 kiểm thử API đạt, Flutter analyzer và 31 widget test đạt. Redmi đã bật lại mục **Cho phép phát âm thanh** riêng của LOCA. Android ghi nhận phát âm ở ca đang mở và chạy nền, xác nhận cờ lặp cho sự kiện cần phản hồi. Một đơn đặt món thật đến sau khoảng 1,20 giây và có bản ghi phát âm. Đã dọn các mã sự kiện thử, giữ nguyên đơn hiện có.
- Đã cài APK 2008 qua USB. Xác nhận thông báo nổi và thẻ Flutter khi đang mở bản đồ. Bấm thẻ đã tự gỡ thông báo và mở rộng đúng đơn đặt món ở đầu tab Lịch sử. Còn nghiệm thu chuông lặp khi khóa màn hình và các luồng thật còn lại.

## Task209 — Phiên đăng nhập và vị trí dùng chung

- Ngày 17/11/2026. Người dùng yêu cầu mỗi tài khoản chỉ có một phiên, vị trí hiển thị và chỉ đường dùng cùng một tọa độ. GPS hợp lệ được ưu tiên, tọa độ giả lập của tài khoản dùng khi thiếu GPS hợp lệ.
- Đăng nhập và làm mới tuần tự theo khóa tài khoản. JWT mang mã phiên của bản ghi làm mới. Đăng nhập mới thu hồi các phiên và đăng ký thông báo trước. Lần làm mới đầu tiên thu gọn các phiên cũ. Kênh riêng chỉ phát tín hiệu cập nhật vào phòng thuộc phiên đang có hiệu lực.
- Mẫu GPS riêng gắn với cả tài khoản và phiên. API kiểm tra sai số, thời điểm ghi và quyền trước khi lưu. Máy khách đọc kết quả đã chọn để hiển thị và chỉ đường. Điểm thử nghiệm lấy từ dịch vụ thuộc tài khoản, có nhãn mô phỏng. Bàn giao vẫn dùng GPS mới và quy tắc khoảng cách hiện có. [Thiết kế kỹ thuật](../docs/architecture/account-session-location.md).
- Đã áp migration vào PostgreSQL phát triển `loca_db` theo phê duyệt. Phép thử HTTP trên PostgreSQL và Redis cách ly xác nhận đúng một phiên sau hai lần đăng nhập song song, cả access và refresh cũ bị từ chối, làm mới giữ nguyên phiên, GPS ghi và đọc khớp, mẫu đến trễ không ghi đè, mẫu hết hạn trở về tọa độ cấu hình. Đã dọn DB và Redis thử.
- Kiểm tra kiểu API và web, 162 kiểm thử API, 262 kiểm thử Web, Flutter analyzer, 31 widget test và hai bộ kiểm thử giả lập đạt. Build debug 2009 thành công. ADB chưa thấy Redmi, còn cài APK và nghiệm thu GPS, marker và tuyến đường trên thiết bị thật.


## Task210 — Hoàn thiện xác thực email và khôi phục mật khẩu

- Nhận/cập nhật ngày 18/11/2026; Hoàn thành phạm vi triển khai và kiểm thử cách ly. User chốt mức đủ chức năng, giữ Nodemailer và SMTP hiện có; không tích hợp dịch vụ mới hoặc mở rộng kiến trúc.
- Phạm vi: đăng ký chờ xác thực, gửi lại mã, quên/reset mật khẩu, vô hiệu mã reset khi đổi mật khẩu; trạng thái form Web/Mobile và lối khôi phục Admin. Giữ chính sách kích hoạt hiện hành và dữ liệu tài khoản cũ.
- Thiết kế: tài khoản đã commit không bị báo đăng ký thất bại khi SMTP lỗi; gửi lại thủ công, thông báo khôi phục chung, OTP sáu số, transaction thu hồi mã và phiên. Không queue/outbox, schema, migration, dependency hoặc cấu hình bí mật mới.
- Kế hoạch kiểm chứng: test API/Web/Admin/Flutter liên quan; PostgreSQL dùng một lần cho mã dùng một lần/đổi mật khẩu/khóa tài khoản; SMTP TLS sink cục bộ và quan sát form. Không dùng tài khoản hay DB chính, không gửi ra ngoài.
- Baseline rà soát: API 36, Web 5 và Flutter 2 test liên quan đạt. SMTP runtime/hộp thư thật chưa kiểm chứng; không đọc hoặc sửa .env.

- Kết quả: sửa đăng ký khi SMTP lỗi, thu hồi mã reset khi đổi mật khẩu, validation OTP; hoàn thiện form Web/Mobile và khôi phục trực tiếp Admin. [Bằng chứng và file](../docs/reviews/auth-210/README.md). API 48, Web/Admin 12, Flutter 19 test; build API, typecheck Web/Admin, analyzer và diff check đạt. SMTP TLS sink và PostgreSQL dùng một lần đạt, dữ liệu/container đã dọn. Chưa nghiệm thu SMTP/hộp thư thật hoặc auth trên điện thoại vật lý; không .env, migration, DB chính, dependency, commit hoặc deploy.

- Nghiệm thu thật 18/11/2026 theo yêu cầu mới: đã tạo một tài khoản được người dùng yêu cầu giữ lại, ID cfadeae1-09d2-4842-b3fe-db38fe45fb9b (USER/PENDING_VERIFICATION). HTTP đăng ký 201, đăng nhập trước xác thực 401. Gmail từ chối SMTP với mã 535; chưa nhận thư/chưa xác thực/chưa đăng nhập thành công. Chờ người dùng cập nhật thông tin SMTP riêng để tiếp tục; không dùng mã development thay email. [Chi tiết](../docs/reviews/auth-210/README.md).

- Sau cập nhật SMTP riêng: Gmail đã nhận thư xác thực thật. Kết nối Gmail ẩn OTP nên người dùng tự nhập trên Web đã mở sẵn. API xác nhận tài khoản ID cfadeae1-09d2-4842-b3fe-db38fe45fb9b ACTIVE/email_verified_at có giá trị; login và /auth/me 200, đúng hồ sơ. Logout 200 và access cũ 401. Giữ tài khoản để test; gỡ chẩn đoán tạm, giữ API 3000/Web 5174. [Bằng chứng/giới hạn](../docs/reviews/auth-210/README.md). Chưa nghiệm thu reset qua hộp thư thật hoặc auth trên thiết bị vật lý.

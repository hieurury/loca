# Task211 — La bàn điều hướng dưới 100 m trên Mobile

- Nhận ngày 19/11/2026. Phạm vi STANDARD; hoàn thành mã nguồn, kiểm thử và cài bản cuối qua USB. Đang giữ demo theo yêu cầu người dùng.
- Yêu cầu: hoàn thiện mũi tên chỉ thẳng mục tiêu khi điều hướng dưới 100 m; dùng bộ giả lập vị trí hiện có và Redmi đang kết nối để nghiệm thu.
- Đối chiếu: FUNCTIONAL_SPECIFICATIONS mục chế độ cự ly gần yêu cầu vị trí/hướng đủ chính xác. Chưa có mũi tên hoặc nguồn la bàn trong MobileWorkspace; các widget navigation cũ chưa được nối vào workspace hiện hành.
- Phác thảo: helper khoảng cách/bearing và chất lượng; Android rotation vector qua EventChannel, bù lệch Bắc từ; thẻ Flutter chỉ bật cho tuyến xuất phát từ người dùng. Mục tiêu dùng tọa độ đã chọn, theo cập nhật dịch vụ di động; tách hướng thiết bị khỏi hướng di chuyển GPS. Không thêm dependency/schema hoặc thay nghiệp vụ.
- Kiểm thử dự kiến: biên 100 m, bốn hướng, vòng 359°/0°, dữ liệu cũ/sai số lớn/thiếu cảm biến, đến gần đích, thoát tuyến; widget và thiết bị. Dùng vị trí thủ công simulator; ghi và khôi phục trạng thái actor sau test.
- Hiện trạng: Redmi Note 8 Pro nối Wi-Fi ADB; đã khởi động API và simulator hiện có. Bảo toàn các thay đổi có sẵn; không commit/push/migration.

## Kết quả

- Đã thêm `near_approach.dart` (distance không làm tròn, bearing tới tọa độ đích, góc tương đối, chất lượng), `compass_heading.dart`, `NearApproachCard` và Android `CompassSensor.kt`. MainActivity nối EventChannel/lifecycle; không thêm dependency.
- MobileWorkspace giữ mục tiêu riêng cho tuyến từ người dùng; cờ đích và thẻ đọc cùng tọa độ nearby hiện hành; không gọi Directions theo từng cập nhật mũi tên. Thoát tuyến xóa mục tiêu và bỏ listener. Khoảng cách trong thẻ được ghi rõ đường thẳng.
- Ngưỡng: khoảng cách thực <100 m, GPS sai số <=20 m/mới <=60 s, la bàn sai số <=20°/mới <=3 s. Trong max(5 m, sai số GPS) ẩn hướng bất ổn, không tự xác nhận đến nơi/booking. Nguồn la bàn Android, các nền tảng khác giữ bản đồ.
- Kiểm thử: 145 Flutter tests đạt; analyzer 7 file trong phạm vi sạch; full analyzer còn 4 info có sẵn trong delivery_panel_test.dart. Đã sửa riêng fixture thời gian GPS cũ của route_exit_test để kiểm tra luồng hợp lệ.
- Redmi đã cài thành công một bản debug 2011 và chạy cảm biến thật: đích Bắc/Đông/Nam/Tây cho mũi tên tương ứng; ca dưới 100 m hiện, chuyển 120 m tự ẩn. Ca trùng vị trí còn dao động GPS nên không coi là nghiệm thu vùng sai số thực địa. [Bằng chứng và giới hạn](../docs/reviews/compass-211/README.md).
- APK cuối build thành công sau đồng bộ cờ đích và chỉ đăng ký cảm biến trong 100 m. Bản cài lại bị mất ADB Wi-Fi; 192.168.1.5:41701 từ chối kết nối, adb devices/mDNS không còn máy. Không tuyên bố bản cuối đã cài. Artifact: `/tmp/loca-compass-2011.apk`, SHA256 `98b6333931580310facbfe55583fcd78b9d9501d829d1e0d3a3d592d1c6ec4a3`.
- Đã dọn mô phỏng: Xe cà phê Lộc trả về điểm khởi tạo simulator, OFFLINE/automatic/stopped, không manual pending. Read-only DB xác nhận inactive=true và vị trí khớp điểm khởi tạo trong 1 m. Không tạo tài khoản/booking hoặc thay lịch sử.
- API 3000 và simulator 5190 được giữ chạy, actor thử đã dừng. Không migration/env/dependency/commit/push. Tọa độ/receipt/ảnh thử giữ riêng ở /tmp, không lưu credential trong báo cáo.
- Bước tiếp: nhận IP:cổng Wireless debugging mới, `adb connect`, reverse3000, cài APK cuối bằng install -r; mở chỉ đường và kiểm tra lại cờ đích, đóng tuyến, xoay máy vật lý. Người dùng chưa trả lời yêu cầu hỗ trợ giữ/xoay điện thoại. Chưa xác minh hướng vật lý bằng chuẩn độc lập.
- Tài liệu developer: [mobile-near-approach](../docs/architecture/mobile-near-approach.md).

## Cập nhật USB — 19/11/2026

- Người dùng nối lại Redmi qua USB và yêu cầu bật lại để demo. Đã cài thành công chính artifact cuối `/tmp/loca-compass-2011.apk` bằng install -r, giữ dữ liệu; bản 2011 có lastUpdateTime mới. ADB reverse3000 hoạt động, Nearby API 200.
- Đã lấy GPS mới trên máy, bật Xe cà phê Lộc (actor-06), chuyển vị trí Thủ công và đặt đích khoảng 50 m phía Đông qua bộ giả lập hiện có. Không giả GPS hoặc tạo booking/tài khoản.
- Bản cuối đã mở chỉ đường: UI thực ghi `51 m · đường thẳng`, `Hướng thẳng tới điểm đến`, mũi tên +168° so với đầu điện thoại. Tuyến đường riêng hiển thị 166 m / 1 phút. Đã quan sát ảnh `/tmp/loca-compass-usb-demo.png`, xác nhận đúng nhãn mới của bản cuối.
- Giữ nguyên màn hình chỉ đường và actor ONLINE/manual để người dùng demo, theo yêu cầu mới; không khôi phục/tắt actor ngay lúc bàn giao. Trạng thái trước bật lại ở `/tmp/loca-compass-usb-before.json`. Khi người dùng kết thúc demo, trả actor về điểm khởi tạo/OFFLINE/automatic như lần dọn trước.
- Điểm chờ cài cuối do mất Wi-Fi đã được giải quyết. Chưa có phép đo hướng vật lý độc lập; người dùng có thể giữ máy nằm ngang và xoay để quan sát mũi tên. Không sửa mã nguồn/runtime config/DB schema trong lần mở demo này.

# Task212 — Một nguồn GPS cho dịch vụ di động và màn điều hướng cự ly gần

- Nhận ngày 19/11/2026, hoàn thành phạm vi mã nguồn và kiểm thử thiết bị. Người dùng duyệt rõ: dịch vụ di động theo GPS thiết bị đăng nhập duy nhất; cố định theo điểm đăng ký; chủ dịch vụ cố định có cả quản lý/chỉ đường. La bàn dưới 100 m chuyển sang màn hình riêng, mũi tên trung tâm và khoảng cách.
- Đang kiểm tra trên Redmi qua USB với tài khoản Xích lô chú tư trong danh sách riêng hiện hành; không chép credential. Simulator actor-02 không phát vị trí để tránh cạnh tranh nguồn GPS.
- Đối chiếu: Product F02 yêu cầu FIXED dùng điểm ghim, MOBILE dùng vị trí chia sẻ mới. Source đang ưu tiên live cho cả FIXED; Mobile chỉ ẩn marker owner khi cách GPS <15 m, nên có thể giữ hai điểm khi vị trí dịch vụ cũ ở xa. Auth/me chưa có metadata loại vị trí và Mobile chưa tự khởi động GPS cho owner di động.
- Phác thảo: GPS tài khoản là nguồn chuẩn; khi nhận mẫu mới đồng bộ presence của dịch vụ MOBILE, giữ nguyên điểm FIXED. Trả metadata phân loại từ hồ sơ đăng ký, gom marker MOBILE của owner về marker GPS. Bổ sung màn la bàn riêng trong stack workspace để nhận live GPS/đích/cảm biến, có trở về bản đồ và dừng chỉ đường. Không schema/dependency/migration.
- Kiểm thử dự kiến: tái hiện trước/sau trên Redmi, kiểm chứng tọa độ API và một marker owner; FIXED không theo GPS và có hai CTA; màn la bàn lớn 320/390 px, fallback chất lượng, trở về/thoát; kiểm thử API/Flutter phù hợp và APK thiết bị.

## Kết quả Task212

- Đã tái hiện: GPS thật của Xích lô chú tư lệch live_location cũ 4649.966 m. Đã sửa gốc: GPS của phiên cập nhật service_presence MOBILE cùng transaction; Redis phát tracking sau commit. Sau sửa/cài, mẫu thuộc phiên còn hiệu lực và độ lệch bằng 0 m. Simulator không đăng nhập/phát actor-02.
- Auth/profile trả isMobile theo loại đăng ký; Mobile tự lấy GPS cho owner MOBILE, bỏ nguồn phát riêng theo công tắc; không lấy điểm dịch vụ làm tọa độ tài khoản. Marker MOBILE owner về marker người dùng; FIXED không bị ẩn dù trùng GPS. Test tích hợp kiểm chứng tự upload GPS một lần, không giữ marker mobile cũ, vẫn giữ fixed.
- FIXED ưu tiên base_location trong detail/nearby/search, khoảng cách và phân loại, bỏ broadcast tọa độ presence lên fixed. Kiểm chứng HTTP/DB fixed có live point khác vẫn trả điểm đăng ký, fixed/false. Owner FIXED có quản lý và đường đi trên Mobile/Web.
- Màn la bàn riêng đã chạy trên Redmi: tên Xích lô anh Tài, mũi tên lớn trung tâm, khoảng cách 57–58 m (GPS dao động), nút về bản đồ/dừng. Đã kiểm tra thực về bản đồ giữ tuyến và mở lại; BlockSemantics ngăn đọc UI phía sau. Giữ phong cách Be Vietnam Pro và màu LOCA hiện có. Trình context Impeccable không chạy vì permission denied; đã đọc trực tiếp hướng dẫn/nguồn, dùng screenshot thiết bị và widget tests, không tuyên bố inspector browser đã chạy.
- Kiểm thử cuối: 150/150 Flutter tests; 154/154 API tests (12 file liên quan); analyzer 6 file phạm vi sạch; typecheck API runtime theo tsconfig.build.json đạt; build Web đạt. Tsc toàn API gồm test vẫn có 10 lỗi ở các test ngoài phạm vi, chi tiết /tmp/loca-task212-api-types.log, không sửa lan sang chúng. Không migration/dependency/lockfile/env/commit/push.
- APK debug arm64 2012 đã build/cài thành công qua USB, giữ đăng nhập Xích lô chú tư. Artifact /tmp/loca-location-navigation-2012.apk; SHA256 b50413466a3914a6539bc017a37d9f03b7c6054a289c5bd8ac49e6c85d95b123.
- Giữ demo màn riêng trên Redmi; Xích lô anh Tài (actor-03) ONLINE/manual làm đích khoảng 55 m từ GPS thật. Trạng thái trước bật ở /tmp/loca-task212-simulator-before.json. Khi kết thúc demo trả actor-03 về điểm cũ/OFFLINE/automatic. Demo coffee cũ actor-06 đã OFFLINE/automatic. GPS xích lô owner là dữ liệu thực theo yêu cầu, không hoàn nguyên về vị trí simulator cũ.
- Tài liệu cập nhật: Functional Specifications (quy tắc được người dùng duyệt), account-session-location, mobile-near-approach. [Bằng chứng/giới hạn](../docs/reviews/location-navigation-212/README.md). Chưa đo hướng/độ chính xác ngoài thực địa bằng chuẩn độc lập; không tuyên bố iOS có la bàn Android.

# Task213 — Bộ tài khoản kiểm soát và giả lập trong Admin

- Nhận 19/11/2026, ARCHITECTURAL. Hoàn thành phạm vi mã nguồn, purge được duyệt và kiểm chứng Admin; giới hạn thiết bị ghi trong bằng chứng.
- Yêu cầu được duyệt: không tự tạo tài khoản test/demo; giữ tài khoản mail Task210; xóa hẳn đối tượng đã xóa mềm; nguồn test chính nằm trong Admin và bắt buộc ADMIN. Người dùng xác nhận bộ 14 tài khoản lần nữa, đã cập nhật nguồn riêng 0600 và luật trong AGENTS, không lưu email/mật khẩu vào repository. Có 13 tài khoản trong DB, thiếu Chuyển trọ Ninh Kiều 2, không tạo bù.
- Phân tích trước sửa: Admin cũ có 29 admin audit, 6 booking audit, tác giả dữ liệu du lịch và một report IN_REVIEW; FK/NOT NULL ngăn purge trực tiếp. Người dùng cho phép migration và yêu cầu chuyển tác giả du lịch sang Admin hiện hành. Thiết kế ở [admin-simulation-213](../docs/architecture/admin-simulation-213.md).
- Đã áp migration `20261119_deleted_actor_history.sql` sau rehearsal rollback. Purge Admin cũ cùng profile/security/26 token; giữ 35 audit với snapshot UUID cũ, không gán hành động cũ sang người mới. Tác giả 3 địa điểm/4 danh mục/3 media và người xử lý report chuyển sang Admin hiện hành theo xác nhận, giữ UUID trước đổi. Kiểm kê cuối: 13 users được giữ, 0 ngoài nguồn, 0 xóa mềm; không thay backup lịch sử.
- AdminSimulationController/Service dùng JwtAuthGuard+Roles ADMIN, phiên điều khiển độc quyền/heartbeat45s, audit và quyền quản trị hiện hành. Điều khiển vị trí tài khoản/dịch vụ, trạng thái, tuyến, tốc độ, pause/resume/stop. Vị trí tạm không ghi địa chỉ FIXED; MOBILE đồng bộ chủ và mọi dịch vụ cùng nguồn. Detail/nearby/search lọc theo điểm giả lập trước khoảng cách/pagination. Redis không write-behind điểm tạm. Nhánh vị trí booking nội bộ kiểm tra lại role/phiên Admin, body client không thể giả quyền này.
- UI `/simulation` thuộc menu Hỗ trợ kiểm thử; không tự bật mode khi mở trang. Giữ phong cách Admin, có quản lý đầy đủ qua link, form tọa độ/map marker, trạng thái/tuyến/tốc độ. Nguồn loopback5190 cũ đã dừng và khóa ghi, các CLI giả lập độc lập đã ngừng sử dụng. Không owner login hoặc tạo tài khoản mới.
- HTTP thật: khách401, USER403, ADMIN200. Tích hợp FIXED độc lập, một nguồn owner/MOBILE, nearby điểm dời5km và reset đạt. Browser nhập điểm Xích lô chú tư publicAPI khớp, thử chạy tuyến Xích lô anh Tài/pause/resume/stop đạt; đã trả OFFLINE và dừng mode, xóa điểm tạm. 390px không tràn ngang, danh sách thu gọn; trả viewport mặc định.
- 217 API tests/22 file, 6 Web tests, 12 Flutter tests liên quan, analyzer Mobile phạm vi, API runtime typecheck, Admin build và kiểm thử legacy410 đạt. Sandbox chặn HTTP test listen; chạy lại quyền mạng cục bộ đạt. APK2013 đã build/cài qua USB, giữ dữ liệu; chưa nghiệm thu lại toàn bộ cảm biến/chuyến thật trên bản2013.
- [Bằng chứng/giới hạn](../docs/reviews/admin-simulation-213/README.md), [bộ tài khoản](../docs/architecture/controlled-test-accounts.md). Trang Admin hiện mở, mode tắt sau kiểm thử. Không commit/push/deploy/.env/dependency; chỉ migration đã được người dùng phê duyệt.

## Bổ sung Task213 — Khôi phục hai chế độ di chuyển

- Người dùng yêu cầu lại Theo cấu hình điểm đã cung cấp và Thủ công theo điểm chọn map; danh sách trái phải phân biệt từng tài khoản bằng nền/viền. Giữ bố cục, màu/chữ Admin theo Taste; không mở rộng nghiệp vụ sản phẩm.
- Nguồn điểm riêng đã được nối vào Admin qua `controlled-simulation-routes.ts`; chỉ trả điểm/phương tiện theo ID owner hiện có, không trả credential/email. Chạy cấu hình lấy điểm phía server; đường bộ qua Directions từng chặng, tàu thuyền theo đường thủy. UI hiện hai radio lựa chọn, số lượng/thứ tự điểm, marker đích thủ công màu vàng, pause trước khi chuyển chế độ và giữ chế độ hành trình khi chọn lại dịch vụ.
- Danh sách dùng khung/nền theo tài khoản, hàng dịch vụ cùng nhóm và viền nhấn nhóm chọn. Kiểm tra390px không tràn ngang, hai lựa chọn xếp dọc. Browser chạy thật cả cấu hình/thủ công trên Xích lô anh Tài đạt; đã trả OFFLINE, dừng mode. Xích lô chú tư2điểm và Xe buýt14 đủ22điểm đã đọc đúng.
- 83 API tests/11file, runtime typecheck và build Admin đạt. Không tạo tài khoản/booking, không migration/dependency/lockfile/.env/commit/push. [Bằng chứng](../docs/reviews/admin-simulation-213/README.md).

## Bổ sung Task213 — Áp dụng điểm ngay và sửa marker tài khoản

- Yêu cầu: bấm bản đồ áp dụng ngay, khóa vài giây chống spam; sửa thiếu marker, nhất là người dùng. Đã nối map click vào lệnh đặt điểm, UI phản hồi ngay/khóa3giây và API429 theo nhịp3giây. Dừng mọi motion MOBILE cùng chủ khi đặt thủ công, tránh tuyến cũ kéo điểm về.
- Marker Admin dùng override > GPS mới > điểm cấu hình đầu tiên, kể cả dòng chỉ một điểm; nhãn phân biệt cấu hình với GPS. Thiếu cả hai nguồn thì báo rõ và cho bấm map tạo điểm tạm, không bịa0,0. Tự căn camera khi chọn, kể cả chờ map tải; bỏ poll cũ khi cập nhật và không vẽ marker đích trùng do làm tròn.
- Browser kiểm chứng marker khách/chủ tiệm/MOBILE; tài khoản mail thiếu điểm đã bấm map có marker ngay. Hai click liên tiếp chỉ một audit, UI đếm ngược/khóa; public service detail khớp điểm người dùng MOBILE. Dừng mode đã xóa điểm tạm; không đổi trạng thái dịch vụ/tài khoản.
- 85API/6Web tests, runtime typecheck và Admin build đạt. Không tạo tài khoản/booking, migration/secret/dependency/lockfile/commit/push. [Bằng chứng](../docs/reviews/admin-simulation-213/README.md).


# Task214 — Bong bóng và chỉnh sửa yêu cầu vận chuyển công khai

- Nhận: 19/11/2026. Trạng thái: Hoàn thành mã nguồn và kiểm thử cách ly. Phân loại STANDARD.
- Người dùng yêu cầu: yêu cầu vận chuyển công khai phải có bong bóng trên map; hủy trước kết nối không nhập lý do; chủ yêu cầu được sửa khi chưa kết nối.
- Phạm vi: Web và lệnh domain/API COLLECTION; không thay schema, migration, tài khoản hoặc dữ liệu DB chính.
- Phát hiện: MapDeliveryPanel chưa phát projection marker công khai; HomePage chỉ nhận marker công khai từ luồng generic; API đã cho cancel PENDING không lý do nhưng UI luôn dùng DeliveryReasonDialog.
- Thiết kế: marker chỉ lấy snapshot mine/discovery đã được API phân quyền, gồm nội dung công khai và điểm lấy; không đưa điểm giao/ghi chú riêng vào bubble. Giữ marker sau đóng panel và thu hồi khi hết hạn/kết nối/hủy.
- Sửa: lệnh editCollection chỉ dành cho chủ yêu cầu COLLECTION công khai PENDING, chưa có service/provider và còn hạn; kiểm tra expectedVersion trong khóa giao dịch hiện có. Sửa nội dung/hai điểm/ghi chú/địa chỉ/ước tính, giữ createdAt/expiresAt, vô hiệu hóa đề nghị PENDING cũ. Không mở rộng quyền discovery.
- Kiểm tra dự kiến: domain quyền/trạng thái/thời hạn/version/đề nghị; UI bubble khi đóng panel, hủy không lý do, chỉnh sửa giữ hạn và không tạo phiên mới; build và browser fixture cách ly, không ghi dữ liệu nghiệp vụ thật.
- Bổ sung được người dùng chốt: Di chuyển chỉ bắt buộc điểm đón, điểm đến tùy chọn; Vận chuyển bắt buộc cả hai điểm. Web hiển thị nhãn tùy chọn và Bỏ điểm đến; edit generic nhận destination null để xóa, undefined giữ cũ, vô hiệu hóa đề nghị khi thay đổi.
- File chính: domain connection + public-collection-edit.spec; generic booking domain/service/tests; public-delivery-markers utility/tests; MapDeliveryPanel/tests, DeliveryReasonDialog, DeliveryAddressField, ServiceConnectionPanel/tests, HomePage và GoongMap. Bảo toàn các thay đổi đã có; không refactor ngoài phạm vi.
- Kết quả mới: 121 API tests/10 file đạt, 116/117 Web tests/3 file đạt. Một ca owner detail cũ kỳ vọng không có Chỉ đường vẫn lỗi; trái chức năng owner directions đã được duyệt trước đó, không đổi luồng để khớp assertion cũ. 52 ca delivery/marker chạy lại sau sửa cuối đều đạt. API và Web build đạt; Web còn cảnh báo chunk lớn/dynamic import có sẵn.
- Browser fixture dùng component HomePage/GoongMap/MapDeliveryPanel thật, dữ liệu phiên trong bộ nhớ và nền map cục bộ: bubble→mở cùng ID→sửa→lưu version tăng, nội dung bubble cập nhật; đóng panel vẫn còn bubble. Hủy PENDING không textarea lý do, xác nhận thành công và bubble biến mất. 390px documentWidth=viewport=390, đủ hai địa chỉ/nút chọn, viewport đã reset. Đã nâng bubble tránh chồng nhãn pickup trong chi tiết.
- Quyền marker giữ mine/discovery API hiện có, không mở discovery cho mọi tài khoản. Ghi chú/điểm giao không đi vào projection bubble; nguồn list bị thu hồi khi đổi tài khoản. Lệnh sửa giữ khóa/version/idempotency hiện hữu; không schema, migration, tài khoản, DB chính, dependency, lockfile, .env, commit/push/deploy.
- Tài liệu cập nhật: FREIGHT_DESIGN quy tắc được duyệt; local-connections-api và map-delivery-workspace kỹ thuật. [Bằng chứng/giới hạn](../docs/reviews/public-delivery-214/README.md). Chưa kiểm thử tạo/sửa/hủy trên DB thật hoặc thiết bị Mobile; không tuyên bố đã nghiệm thu các phần đó.


# Task215 — Dọn định nghĩa cũ và triển khai Sửa chữa & Cứu hộ

- Nhận 20/11/2026, ARCHITECTURAL, Hoàn thành phạm vi mã nguồn/dữ liệu phát triển; chưa nghiệm thu thiết bị thật.
- Phạm vi: rà toàn hệ thống/purge xóa mềm, thêm danh mục sửa chữa/cứu hộ giống đặt xe với một điểm đến hỗ trợ, đồng bộ Mobile/Web.
- Thiết kế/kiểm kê: [repair-assistance-215](../docs/architecture/repair-assistance-215.md). DB trước sửa không có user/service xóa mềm hoặc taxonomy inactive; không cần xóa lịch sử.
- Giữ tài khoản hiện có, không seed demo, không tự commit/push/deploy.
- Đã gỡ preset/metadata/seed lỗi thời và helper vận tải gộp; thêm Sửa chữa & Cứu hộ với sáu loại hình, module technical_assistance và sáu grants. DML đã rehearsal/rollback rồi apply; 13 tài khoản/12 dịch vụ/13 booking.requests giữ nguyên, 0 xóa mềm/inactive taxonomy; ghi một audit, không schema migration.
- API tái sử dụng Direct/Public, server suy ra ASSISTANCE, chỉ một điểm đến hỗ trợ (kho dùng pickup chung), chặn destination thứ hai; sức chứa duyệt qua hồ sơ và occupied bền vững trong config_data module. Quyền/hạn chế tách module, Direct giữ BUSY tới ready; Public giải phóng sau hai xác nhận.
- Web/Admin/Flutter dùng nhãn Người hỗ trợ/Điểm đến hỗ trợ; Mobile lấy taxonomy API thay enum/fallback cũ, nhóm đăng ký Ăn uống và thứ tự danh mục khớp Web. Android đổi nhãn thông báo yêu cầu dùng chung. Product và tài liệu developer đã đồng bộ.
- Kiểm chứng: 207 API/308 Web/154 Flutter tests đạt; 3 test hỗ trợ chạy lại sau chỉnh font đạt; analyzer phạm vi sạch; API/Web/Admin builds đạt. PostgreSQL integration 8 kiểm tra rollback, 0 tài khoản tạo/0 dữ liệu test bền vững. HTTP hai endpoint catalog đạt, browser Web đúng bốn nhóm.
- APK debug arm64 versionCode2015 tại /tmp/loca-task215-arm64.apk, SHA256 1ac802faf30a3ed5549613f810c03219ba1287ba16f78b6e8adefffcf77c662a. Chưa cài/GPS/FCM thiết bị thật vì ADB không có máy; không tự tạo hồ sơ demo.
- API phát triển dùng node dist/main.js ở3000, Web5173. Watcher Nest cũ gặp lỗi tìm dist/main sau rebuild, đã khởi động từ bản build và HTTP kiểm chứng lại. Không commit/push/deploy production.
- [Bằng chứng](../docs/reviews/repair-assistance-215/README.md). Bước tiếp khi có thiết bị: cài APK2015 và nghiệm thu hai vai trò/GPS/push bằng tài khoản hiện có.


# Task216 — Mở ba Web kiểm thử với tài khoản Cứu hộ 24h

- Nhận 20/11/2026, STANDARD, Hoàn thành phạm vi chuẩn bị môi trường test. Người dùng yêu cầu tạo/giữ đúng một tài khoản mới Cứu hộ 24h, hồ sơ theo điểm đã cung cấp; mở Web cứu hộ, khách và shipper hiện có. Không tạo tài khoản khác.
- Đã tạo qua auth/register và xác thực qua mã phát triển của API; userId ba3f4fe2-a032-4862-a0d5-66a41b6f954b. Không ghi email/mật khẩu/token vào repo. Credential ở nguồn owner-only; receipt riêng /tmp/loca216-account-receipt.json.
- API3000/Web5173 đang chạy; mở thêm Web5175 cứu hộ và5176 shipper để tách localStorage. Đã đăng nhập khách trên Web5173 qua auth chuẩn.
- Người dùng bổ sung số liên hệ; đã giữ nguyên, không tự thêm chữ số. Hồ sơ69a9c458-022d-4d30-af32-4b85249c6fb5 thuộc Cứu hộ phương tiện, cơ sở FIXED tại điểm được cấp, Admin duyệt, bật technical_assistance/capacity1/AVAILABLE/ONLINE. Đã kiểm chứng nút Yêu cầu hỗ trợ ở Web khách và switch Nhận yêu cầu hỗ trợ=1 ở Web cứu hộ.
- Web shipper dùng Giao hộ24h hiện có, ONLINE/AVAILABLE, Nhận giao hàng=1. Không tạo profile shipper mới hoặc booking thử. Ba tab đã đăng nhập và markDeliverable để giữ mở:5173 khách Nguyễn Minh Anh;5175 Cứu hộ24h;5176 Giao hộ24h.
- Nguồn tài khoản owner-only hiện có15mục; DB14users/13services. Vẫn không tạo bù tài khoản chuyển trọ thiếu. AGENTS và tài liệu controlled-test-accounts đã đồng bộ, không ghi credential.
- Bằng chứng giao diện /tmp/loca216-customer.png, /tmp/loca216-rescue.png, /tmp/loca216-shipper.png; receipt riêng có ID/trạng thái, không credential. Phiên Admin cấu hình đã logout. Không migration/dependency/commit/push/deploy production.
- Giữ tiến trình API3000 và ba Web để người dùng test. Chưa gửi yêu cầu thật trong công việc chuẩn bị này.


# Task217 — Chuẩn hóa sidebar yêu cầu và tuyến bản đồ

- Nhận 20/11/2026, STANDARD, hoàn thành phạm vi Web/kiểm chứng cách ly. Phạm vi Web theo ảnh người dùng: một header/body/footer, ô vị trí tìm/GPS/map, thông tin rõ và vẽ tuyến khi mở yêu cầu.
- Thiết kế trước sửa: [map-request-sidebar-217](../docs/architecture/map-request-sidebar-217.md). Giữ nghiệp vụ Task215; không có điểm không thống nhất với mô hình một điểm hỗ trợ.
- Bảo toàn thay đổi hiện có, ba phiên kiểm thử và yêu cầu thật của người dùng; không tạo tài khoản/booking, không thay DB/migration/dependency.

- Đã triển khai một header theo đối tượng, body cuộn, footer thao tác; tách ConnectionRequestActions dùng chung. Public đang xử lý cũng tách body/footer. Ô DeliveryAddressField dùng cho trực tiếp và công khai, giữ chữ khi xóa điểm cũ, có bàn phím và kiểm soát phản hồi cũ.
- Chi tiết tự vẽ Directions thật, ETA/km nổi bật; kết quả cũ không vẽ lại, hết hạn/đóng xóa tuyến và poll/countdown không gây gọi lại mỗi giây. Source từ dịch vụ phù hợp/vị trí được cấp quyền, marker đúng danh mục, camera tránh khung đang hiện; sheet tối đa64dvh giữ chỗ map trên màn hình nhỏ.
- 321/321 Web tests/45file và build đạt; diffcheck đạt. Browser kiểm chứng desktop/390px một header, ba vùng, footer cố định, không tràn ngang; nhập gợi ý Down/Enter, chọn map và khôi phục vị trí hiện hành đạt. Chưa GPS cảm biến/thiết bị Mobile hoặc giao dịch hai vai trò trên DB thật.
- Đã khôi phục API3000 và ba Vite5173/5175/5176, HTTP cuối đều200; không đăng nhập lại hoặc đổi dữ liệu tài khoản. Preview chỉ đọc đã dừng, tab thử đóng, viewport reset. Không tài khoản/booking/DB/migration/dependency/commit/push/deploy.
- File chính và ảnh: [bằng chứng Task217](../docs/reviews/map-request-sidebar-217/README.md). Giữ các thay đổi có sẵn của repository.


# Task218 — Đồng bộ trạng thái từ chối hồ sơ dịch vụ lần đầu

- Nhận 20/11/2026, STANDARD, hoàn thành. Người dùng báo đã từ chối nhưng Admin còn Chờ duyệt/nút phê duyệt.
- Kiểm tra chỉ đọc đúng dịch vụ0f9760e1-02bf-466a-857d-7a97fe89f2dd: services=PENDING, không published, is_active=false; profile v1/v2 đều REJECTED/có reviewed_at; không legacy revision. Không đọc credential hoặc sửa lịch sử.
- Nguyên nhân: nhánh rejectRevision/profile chỉ ghi lý do lên services, không chuyển trạng thái hồ sơ lần đầu; UI cho review dựa vào raw PENDING và cờ tổng hợp. Sửa để đồng bộ REJECTED cho hồ sơ lần đầu, giữ bản đã công khai khi từ chối revision, và chỉ hiện thao tác khi có đối tượng chờ hợp lệ. F04 hiện hành khớp, không đổi nghiệp vụ/schema.

- Đã sửa API rejectRevision: hồ sơ lần đầu chưa published chuyển service REJECTED cùng transaction; bản sửa bị từ chối giữ service đã công khai. approveService chặn trạng thái PENDING cũ khi không còn profile chờ. Admin dùng đối tượng PENDING thực, không dùng cờ tổng hợp cũ để hiện nút.
- Đã rehearsal ROLLBACK rồi COMMIT cập nhật đúng service người dùng nêu, điều kiện chặt một dòng/chưa published/không còn hồ sơ chờ. Fingerprint profile trước/sau khớp; giữ hai version, nội dung/người/thời điểm duyệt; không tạo lại quyết định hoặc gán lại tác giả.
- 129API/9file và49Admin/8file tests đạt; hai build/diffcheck đạt. Ba ca GeoJSON lượt đầu bị sandbox listen, chạy lại loopback được phép đã đạt. Trang Admin thật v1/v2 và kiểm duyệt đều Bị từ chối, tiêu đề Phiên bản hồ sơ, không còn nút duyệt/từ chối. API200, watcher đã nạp bản sửa; không tài khoản/migration/dependency/commit/push/deploy.
- [File, bằng chứng và giới hạn](../docs/reviews/service-review-218/README.md).


# Task219 — Thiết kế lại bảng điều hướng bản đồ với nền đặc

- Nhận 20/11/2026, STANDARD, hoàn thành phạm vi Web. Phạm vi NavigationHudBar được người dùng đánh dấu: bỏ glass/blur, rõ đích đến/ETA/quãng đường, đủ thao tác và thích ứng màn hình nhỏ; giữ nhận diện LOCA và luồng chỉ đường hiện hành.
- Quyết định trước sửa: một khối nền đặc, header đích đến, body số liệu/trạng thái, footer chọn Xe máy/Ô tô–bản đồ ngoài–dừng. Không thêm cơ chế đặt yêu cầu, tài khoản hoặc dữ liệu giả vào DB. Camera tránh khung điều hướng khi cần, không đổi thuật toán tìm đường.

- Đã thay HUD bằng header đích đến/body số liệu/footer hành động, nền đặc, bỏ glass/blur/glow và nhấp nháy trang trí; giữ icon danh mục, địa chỉ live, nút Xe máy/Ô tô/Bản đồ ngoài/Dừng44px. Chữ và giá trị dài giữ rõ; loading/error/gần đích có trạng thái đúng.
- Home chờ DOM trước fit, tránh launcher đè footer mobile; GoongMap đồng bộ canvas sau resize, chừa chiều cao HUD và cụm nút bên phải. Giữ thuật toán tìm đường/dữ liệu dịch vụ.
- 335/335Web tests/46file và build đạt; diffcheck đạt. Browser Web thật930/390px, Directions13phút4.44km, nền alpha1/backdrop none/header-body-footer đúng. Marker đích mobile nằm ngoài bảng/nút. Preview tối/tên dài390/loading-error-near320 đạt, tương phản chữ8.79–14.90:1. Không tạo booking/tài khoản hoặc đổi vị trí dịch vụ; preview đóng, viewport phục hồi, giữ phiên Bike để user xem.
- File/ảnh và giới hạn: [bằng chứng Task219](../docs/reviews/navigation-hud-219/README.md). Chưa GPS/điện thoại vật lý; không API/schema/dependency/migration/commit/push/deploy.


# Task220 — Chuẩn hóa Di động, Lộ trình, Tuyến và đường thủy

- Nhận20/11/2026, ARCHITECTURAL, Hoàn thành21/11/2026 trong phạm vi đã duyệt. User duyệt triển khai theo rà soát và bổ sung đường thủy nối điểm, marker bám đường khai báo.
- Phác thảo/tác động/kiểm chứng: [thiết kế Task220](../docs/architecture/service-movement-220.md). Phạm vi API/Web/Admin/Flutter/giả lập; không migration, tài khoản mới hoặc refactor ngoài phạm vi.
- Trạng thái đầu:13dịch vụ/12published,8MOBILE/5FIXED; xe buýt22trạm0giây, hai xe du lịch chỉ manual; du thuyền12điểm trong cấu hình riêng. Bảo toàn dirty/untracked có sẵn.
- Điểm không thống nhất đã báo và được user duyệt thay đổi: mô tả hai xe du lịch khu vực → Lộ trình; boat trước chỉ văn bản → đường nối điểm; phân biệt manual/route với cách vận hành; sửa lệch loại vị trí khi PATCH.
- Ở bước phác thảo chưa áp dữ liệu; kết quả triển khai và kiểm chứng ghi bên dưới.

- Cập nhật21/11/2026 Task220: hoàn thành mã nguồn API/Web/Admin/Flutter/giả lập. Loại vị trí kiểm tra sau ghép PATCH, duyệt đổi cờ chia sẻ; free/itinerary/line JSONB; boat nối điểm không Directions, hai cờ công khai; trạm có ID/mô tả/ảnh/hoạt động/dwell null. Web vị trí trước cấu hình, Flutter chỉnh được route/trạm.
- Đã rehearsal/chuẩn hóa6hồ sơ MOBILE và duyệt qua phiên ADMIN hiện có; giữ mọi version cũ,6audit chuẩn bị/6audit duyệt.14users/13services/12published/0PENDING; Cứu hộ FIXED giữ nguyên. Receipt /tmp/loca220-normalize-receipt.json.
-165API/337Web/156Flutter tests,3build và analyzer8file đạt. CUA1440/768/390 và widget screenshot đã quan sát; live Du thuyền12điểm/movement/pause/cleanup0override đạt. ADB không có thiết bị; chưa native/GPS thật. [Bằng chứng](../docs/reviews/service-movement-220/README.md).
- Chưa hoàn tất dữ liệu2xe du lịch1/3: auto-review chặn gửi8/7điểm tới Goong Directions do chưa có xác nhận riêng đích nhận. Đã gửi câu hỏi, đang chờ. Không tự vượt chặn; các phần không phụ thuộc đã hoàn tất. Script chuẩn bị mặc định bỏ qua2xe; chỉ dùng --allow-road-directions sau khi user cho phép. Giữ trạng thái Đang làm tới khi giải quyết phần này. Không migration/tài khoản mới/owner login/commit/deploy.

- Hoàn tất21/11/2026 sau khi user cho phép triển khai hai hồ sơ còn lại: gửi đúng8/7điểm đường bộ tới Goong qua API LOCA, prepare chỉ xử lý hai xe du lịch. Rehearsal ROLLBACK rồi tạo/duyệt version3 bằng ADMIN, giữ version2; đã logout. Hai hồ sơ MOBILE/itinerary/car, không trạm; không tự thêm lịch hoặc đường về bến.
- Đối chiếu trực tiếp DB/API công khai: hình học143/154tọa độ khớp kết quả chuẩn bị,14users/13services/12published/0PENDING, đủ8/8hồ sơ MOBILE chuẩn hóa và8audit chuẩn bị. Receipt đợt hai /tmp/loca220-tour-normalize-receipt.json, kiểm chứng /tmp/loca220-final-verification.json. Receipt tạm sáu hồ sơ phiên trước không còn sau khởi động lại môi trường; không dựng lại lịch sử.
- Điểm chờ Goong được giải quyết; Task220 hoàn thành phạm vi. Đợt cuối chỉ đổi dữ liệu, kiểm tra syntax script/diff/link, không chạy lại test mã nguồn. API3000 khởi động lại; không mở lại Web/Admin hoặc chạy giả lập. Giới hạn native/GPS vật lý vẫn như báo cáo.

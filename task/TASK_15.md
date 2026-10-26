# TASK_15 — Chi tiết công việc

## Task 141 — Yêu cầu công khai theo danh mục và radar; vòng đời sidebar

- Nhận2026-10-22. Hoàn thành phạm vi code/kiểm chứng hai phiên trước gián đoạn. Người dùng duyệt: bỏ qua Goong429; sidebar kết thúc yêu cầu không che chi tiết; tạo Public Request theo category/type cấp module, nội dung và thời hạn5/10/15phút, map/notification cho provider trong radar.
- Đối chiếu F06/F08: hiện backend chỉ triển khai module request ride_hailing; taxonomy thực có Xe ôm/Taxi. Không tự cấp module/khôi phục dịch vụ test hoặc dựng ví dụ Ăn uống/Xe di động chưa được cấp. UI lấy category/type thật; mọi category có type được cấp module này đều hiển thị. Phần yêu cầu đến provider dùng cùng vòng đời request/offer/booking hiện hành.
- Phác thảo trước sửa: bổ sung nội dung vào JSON request có sẵn (không migration); API taxonomy cócategory/type/module active, snapshot lọc type/eligible/radar từ vị trí dịch vụ (không tin vị trí client), radius từ cấu hình radar tab được kiểm tra0.1–50km. Offer kiểm tra lại phạm vi server. Payload WS chỉ invalidation không chứa vị trí; notification/map dựa snapshot đã lọc. Sidebar public độc lập với trạng thái search; có thể thu gọn khi chờ, server terminal tựđóng. Home đóng sidebar khi mở detail, giữ khóa kết nối ACCEPTED. Tests quyền/range/expiry và UI2phiên.

- Bàn giao Task141:79Web/24API tests và builds đạt ở phiên trước; tạo Public10phút→XanhSM nhận notification/marker→offer→khách xem→hủy gỡ cả2phía/đóngsidebar đã kiểm chứng. Đã ghi product/developer/design docs. Chưa thử GPS vật lý/mobile riêng; chỉ module request ride_hailing hiện được cấp, không tự cấp thêm.

## Task 142 — Lý do từ chối và giữ tuyến Direct khi chờ

- Nhận2026-10-23. Hoàn thành. User yêu cầu provider từ chối phải có lý do, khách đọc tại sidebar đang mở; giữ tuyến đã vẽ khi gửi request. Đối chiếu F07; cập nhật ngoại lệ REJECTED của Task141 theo yêu cầu mới.
- Sửa BookingRequest/reject command/API allowlist: reason bắt buộc không trắng/max1000, lưu rejectionReason/rejectedAt trong JSON hiện hữu, owner/live/status/idempotency vẫn kiểm tra. Không migration/backfill dữ liệu cũ.
- Web: form xác nhận từ chối có nhãn/khóa khi thiếu lý do; khách waitingCard REJECTED ở lại với lý do, X/Đặt lại; provider đóng sau từ chối. Tuyến booking preview giữ qua submit/pending/thu gọn, không emit null khi create; Home focus waiting không clear geometry. Reload pending tải Directions thật1lần theo request nếu chưa có tuyến, guard actor/request/unmount.
- Tests:82Web/26API Service Request tests, builds API/Web và diff check đạt. Thêm validation reason/owner/expiry/accepted/idempotency, formprovider/no submit trắng, sidebarcustomer, giữ geometry sau submit/thu gọn.
- UI thật hai tab5173/5174: XanhSM ban đầu BUSY,0chuyến; dùng nút Sẵn sàng nhận khách hiện hữu trước nghiệm thu. Goong thật trả tuyến2phút/631m; gửi Direct vẫn thấy tuyến lúc countdown27s. Provider nhập lý do rồi xác nhận trước hết hạn; khách hiện lý do trongsidebar, không tựđóng. Không tạo booking/accept, capacity không đổi; simulator không chạy. Hai tab giữ mở ở kết quả.
- Ảnh: `/tmp/loca-task142-route-preview.png`, `/tmp/loca-task142-route-waiting.png`, `/tmp/loca-task142-customer-refusal.png`. Tệp chính: domain/booking.ts, booking.service.ts, ServiceConnectionPanel.vue, HomePage.vue và tests/docs. Không commit/push/deploy/.env/dependency/migration.

## Task 143 — Public sidebar, chỉnh sửa và bong bóng yêu cầu

- Nhận2026-10-23. Hoàn thành. User duyệt: hủy trước ghép nối không lý do; sidebar gọn title/type/content/nút danh sách/hủy/chỉnh sửa; map hai phía có bubble type/content.
- Phác thảo: cancel reason chỉ bắt buộc ACCEPTED, lưu trống khi pending thay lý do bịa. edit command trên Public pending của customer, sửa nội dung/vị trí/thời hạn, giữ id/createdAt, deadline tính từ lần gửi gốc, không hồi sinh expired; invalidate offer đang chờ khi nội dung thay đổi để khách không chọn cam kết cũ. Catalog/module và range server kiểm tra lại. Bubble dùng dữ liệu server-filtered, escape HTML; self gộp marker và peer giữ marker request, không đổi tọa độ. Reuse tokens/styles, không migration/quyền/module mới.

- Kết quả Task143: hủy pending không form lý do cả UI/API; ACCEPTED vẫn bắt lý do. Public summary type/content lớn, danh sách theo nút, thêm editor trên cùng id/createdAt, deadline theo gốc và invalidate offer cũ. Bubble self/provider cùng nội dung đã escape, co theo nội dung max220px/2dòng theo chỉ dẫn bổ sung của user; clamp ngang, click mở sidebar, không popup thứ hai.
- Kiểm chứng:85Web/28API Service Request tests, API/Web build và diff check đạt. API thật tài khoản GrabBike: create→edit giữ id/createdAt/deadline gốc→cancel không reason đạt, đã hủy riêng request đó, không tác động yêu cầu hiện hành của khách. Tests cover pending/accepted reason, edit owner/expiry/invalidated offer, compact UI/edit giữ qua poll, chống HTML injection bubble.
- UI: user đang thao tác 2tab nên không ghi đè draft; quan sát request thực của user hiển thị compact sidebar/bubble provider. Tab đọc riêng cùng customer kiểm tra390×844: sidebar/buttons/bubble nằm đúng khung, không sửa dữ liệu; đã clear viewport và đóng tab. Giữ2tab user, server5175 thử nghiệm đã dừng, không thay CORS/chạy simulator.
- Ảnh `/tmp/loca-task143-provider-bubble.png`, `/tmp/loca-task143-customer-bubble.png`, `/tmp/loca-task143-mobile.png`. File chính: domain/booking.ts, booking.service.ts, ServiceConnectionPanel.vue, GoongMap.vue, style.css, utils/request-bubble.ts, tests và docs. Trạng thái hoàn thành2026-10-23. Không migration/.env/dependency/commit/push/deploy.

## Task 144 — Tinh gọn UI tiếp nhận yêu cầu theo ngữ cảnh

- Nhận2026-10-23, hoàn thành phần code và kiểm tra tự động. Người dùng yêu cầu bỏ khối quản lý dịch vụ, tọa độ và dữ liệu lặp trong sidebar provider; khảo sát UI và ghi nhớ nguyên tắc.
- Khảo sát tài liệu chính thức Uber “Getting a trip request” (https://help.uber.com/driving-and-delivering/article/getting-a-trip-request?nodeId=e7228ac8-7c7f-4ad6-b120-086d39f2c94c): yêu cầu đến tập trung thông tin chuyến và quyết định tiếp nhận. Không sao chép quy tắc thời hạn/nghiệp vụ Uber vào LOCA.
- ServiceConnectionPanel bỏ owner-config/ready/capacity khỏi request UI (OwnerServiceControls giữ tại chi tiết owner); loại dịch vụ24px, nội dung18px, deadline gọn, nút xem vị trí thay tọa độ. Nhận/Từ chối rõ hành động; public offer gửi xong chỉ trạng thái/rút, tên xe chỉ khi cần phân biệt. Bỏ notice thành công lặp, thu gọn timer Direct, empty state theo vai trò. Không đổi API/domain/module/radar/vòng đời.
- Bổ sung nguyên tắc nội dung theo ngữ cảnh vào docs/DESIGN_SYSTEM.md và skill UI references/design-rules.md; không nhồi nội dung để lấp khoảng trống.
- Kiểm chứng87/87Web tests, Web build và git diff --check đạt; tests mới kiểm tra provider không có owner-controls/coords và gửi offer không lặp CTA/tên. Log /tmp/loca-task144-tests.log và /tmp/loca-task144-build.log. Build cảnh báo bundle lớn hiện hữu.
- Đã kiểm tra hai tab thật5173/5174 đăng nhập đúng vai trò, hiện không có yêu cầu đang chờ nên chưa nghiệm thu thị giác trạng thái nhận yêu cầu mới/mobile trong phiên này; không tạo yêu cầu hoặc sửa dữ liệu chỉ để chụp ảnh. Hai tab được giữ mở; simulator vẫn dừng. Không commit/DB/env/dependency.

## Task 145 — Thiết kế lại toàn bộ giao diện trang bản đồ

- Đang làm2026-10-23. Phạm vi user mở rộng: navbar/search/menu, danh mục, controls, marker/popover, kết quả, service detail/owner controls, đặt xe/yêu cầu/phản hồi/điều hướng/modal, responsive/theme.
- Hướng trước triển khai: scoped map tokens; cụm điều hướng tách bề mặt, search luôn rõ; category icon/màu; panel co theo nội dung, hierarchy chữ và CTA; marker giữ hình học/animation đã sửa, làm nhận diện và popup thống nhất. Giữ API/quyền/module/radar/vòng đời/route hiện hành, không đổi DB/env/deps.
- Khảo sát chính thức Mapbox, Google Maps, Grab, Uber, Green SM, Be; quyết định và token trong DESIGN_SYSTEM. User yêu cầu hiện đại cho toàn map cho phép thay layout/bo góc cũ trong scope này. Kiểm tra desktop/mobile sáng/tối và khách/provider; kiểm tra tests/build/diff và trạng thái UI có thể quan sát.

- Hoàn thành triển khai2026-10-23: map-workspace.css scoped token sáng/tối; navbar/search/menu, chip danh mục, controls theo cụm, results/detail/owner/booking/request/offer/navigation/modal/loading/error thống nhất. Panel theo nội dung; icon/ảnh thật/hierarchy, một CTA chính. Owner không bìa lớn/duplicate status, capacity ceiling1 không hiện editor vô dụng. Bỏ mục menu chưa có handler; Dịch vụ mở được list không lọc.
- Sửa tương tác đi kèm: modal external nối đúng events; GPS popup không quay về tọa độ; popup không thay DOM khi HTML không đổi; owner-detail đóng self popup. HUD mobile resolver địa chỉ từ map. Helper map-layout căn tuyến/chi tiết tránh drawer/sheet và refit khi resize; marker root không bị ghi transform.
- Kiểm chứng cuối sau tiếp tục:93/93Web tests, Web build và git diff --check đạt (logs /tmp/loca-task145-tests.log và /tmp/loca-task145-build.log). Tests bổ sung framing/offset, modal, HUD địa chỉ live. Cảnh báo bundle lớn hiện hữu còn.
- Đã quan sát trước gián đoạn: map thật desktop1440/mobile390, owner switch chỉ đọc, list, service detail, preview tuyến631m/2phút, modal đóng, light/dark; fixture cô lập public/offer/reject/navigation và mobile. Không gửi booking mới/đổi trạng thái user. Chi tiết nguồn khảo sát, file và ảnh: docs/reviews/map-workspace-ui-2026-10-23.md.
- Dọn2file fixture tạm .ui-review.html/.ui-review.ts. Sau gián đoạn browser báo local browser use disabled trong Work settings, không thể dọn tab/khôi phục theme hoặc xem lại chỉnh cuối margin tuyến, identity booking và căn draft; không tuyên bố những chỉnh cuối đã nghiệm thu thị giác. User hiện có1tab5174 theo ambient; không tự mở lại tab khi công cụ bị tắt. Không DB/env/dependency/commit/push; simulator không khởi chạy.

## Task 146 — Sửa popover tràn, navigation liền khối và public chủ động chọn

- Hoàn thành2026-10-23. User báo self-popup hàng quản lý tràn, yêu cầu nối navigation/category, public không thông báo trực tiếp provider.
- Gốc lỗi: SDK giới hạn popup outer trong khi inner min-width240/width256 cộng padding; đồng nhất outer288px và inner100%/min-width0, wrap button. Navigation/category chung surface; search nền subtle; sidebar desktop top176 tránh khối mới.
- Public PENDING_OFFERS vẫn snapshot/map đúng radar/module, click để gửi offer; incoming notification chỉ PENDING_ACCEPTANCE gửi đích danh dịch vụ mine. Cập nhật F08 theo user phê duyệt, không đổi ACL/API/domain.
-94Web tests/build/diff đạt; thêm regression public không toast/autopen vẫn marker/pick CTA. UI thật provider đang có public của khách: thấy marker, không notification; self popup hàng quản lý trong khung, navigation liền khối. Ảnh /tmp/loca-task146-navigation-popup.png. Không hủy/sửa yêu cầu user, không đổi activity/DB/env.

## Task 147 — Native mobile map workspace và cài thiết bị

- Yêu cầu: đưa tính năng Web sang Flutter và cài điện thoại Wi-Fi ADB.
- Phác thảo: [mobile workspace](../docs/architecture/mobile-map-workspace.md); tái sử dụng MapLibre/theme; bổ sung session, sheet customer/provider, API lifecycle và GPS thật. Không đổi DB/nghiệp vụ, không nhúng credential, không simulator trong app mới.
- Thiết bị đã xác minh: Redmi Note8Pro, ADB192.168.1.13:35873; Flutter3.47. API/ping200, reverse3000 đã thiết lập.
- Trạng thái: đang triển khai/kiểm chứng.

### Triển khai và bằng chứng Task147

- Native workspace mới gồm session API, login sheet, request sheet và orchestration map; dùng lại theme/search/MapLibre, bổ sung request/peer marker và cập nhật hash vị trí tránh marker đứng yên khi dữ liệu đổi.
- Quy tắc Web giữ nguyên: public pick không notification, pending cancel không reason, reject bắt buộc reason, accepted hai xác nhận/chia sẻ GPS opt-in; activity không tự chạy mô phỏng. API/DB không sửa.
- Đã chạy Flutter analyze không lỗi,19 tests đạt (gồm7 test session/UI mới), build ARM64 debug đạt. Có script tools/mobile/install-dev.sh và hướng dẫn README, không chứa credential.
- Đã quan sát bản native đầu trên Redmi: map tải được, controls/search/bottom sheet hiện; GPS và theme được thao tác trên thiết bị. Ảnh riêng ngoài Git /tmp/loca-mobile-device-qa.png. Không coi đây là nghiệm thu gửi booking hai phía/GPS di chuyển thực.
- Build/cài cuối đang thực hiện; hai transport ADB là cùng một máy. Lần truyền đầu bị gián đoạn/parse APK khi file build thay đổi; các lần cuối dùng bản sao cố định ngoài build để tránh race.
- Giới hạn: session memory cần login lại khi process kết thúc; chưa secure persistence/WebSocket native/background notifications, hồ sơ đăng ký/chỉnh sửa/upload ảnh hoặc turn-by-turn/reroute. Phạm vi chi tiết docs/architecture/mobile-map-workspace.md. Không tuyên bố toàn bộ Web parity.

### Kết quả cài thiết bị — 2026-10-23 21:36:49

- APK cuối /tmp/loca-task147-final-arm64.apk đã cài Success, package com.loca.loca_mobile/version1.0.0; am start thành công, process2697; log lúc kiểm tra không có crash/unhandled exception/RenderFlex overflow.
- SHA256 d1121ed6979caedd7ba58b888e5fc96796a44fc0f9ad50cfc252cadc33f067f7. Analyze sạch,19/19 test, ARM64 build và diff check đạt.
- API nội bộ ban đầu timeout sau cài. Gỡ/gán lại reverse3000 qua serial IP192.168.1.13:35873 đã khôi phục; ảnh cuối /tmp/loca-mobile-task147-final.png xác minh bản đồ sáng,2dịch vụ XanhSM/GrabBike và CTA request. Có VPN transport nhưng chưa có bằng chứng VPN gây lỗi; không đổi VPN, không còn cần user tắt VPN.
- Hoàn thành triển khai/cài đợt native đầu tiên trong phạm vi đã nêu. Chưa nghiệm thu login/booking hai tài khoản trên điện thoại, GPS di chuyển thực hoặc toàn bộ Web parity. App mở cho người dùng kiểm tra, phiên mới cần đăng nhập.

## Task148 — Sửa trải nghiệm mobile sau nghiệm thu

- Yêu cầu: đồng bộ marker/ký hiệu/popover với web, thay nút quanh bạn bằng thẻ thông tin, sửa định tuyến, hoàn thiện đăng nhập/đăng ký, không reload map khi widget/keyboard đổi kích thước.
- Phạm vi: Flutter UI/client/render lifecycle; giữ nguyên API/domain/DB. Kiểm tra SDK native, nội dung hash annotation, route timeout/camera và auth API hiện hành trước sửa; không tạo tài khoản thật để chụp UI.
- Đang thực hiện; tái sử dụng source Task147 chưa commit, không ghi đè công việc khác.


## Task 149 — Kế hoạch chuyển dữ liệu địa lý sang GeoJSON

- Nhận/cập nhật: 2026-10-24, Asia/Ho_Chi_Minh. Loại ARCHITECTURAL.
- Trạng thái: Đang làm — hoàn thành lập kế hoạch, chưa triển khai runtime.
- Phạm vi được duyệt trong phiên: lập kế hoạch tuần tự. Giữ nguyên công việc mobile Task148 và mọi thay đổi có sẵn; chưa sửa code/API/schema, runtime, database, dependency/lockfile, .env; không commit/push/deploy/migration.

### Quyết định và giới hạn

GeoJSON RFC7946 cho dữ liệu địa lý: Point cho vị trí, LineString cho tuyến; Feature/FeatureCollection cho đối tượng kèm thuộc tính/danh sách. WGS84, độ thập phân, mảng [longitude, latitude]. Giữ PostGIS GEOGRAPHY(...,4326), Goong và JSON nghiệp vụ cho tài khoản/xét duyệt/request/offer/booking. Không thêm GeoServer/WFS hoặc đổi Customer/Provider. Polygon/MultiPolygon chỉ định nghĩa quy ước nếu cần; không xây chức năng vùng phục vụ mới.

Khảo sát source có chọn lọc: schema có GEOGRAPHY(POINT,4326); services.service.ts trả latitude/longitude và dùng ST_DWithin/ST_Distance; DTO có cả lat/lng và latitude/longitude, radius nearby đơn vị km. Web giải mã Goong polyline sang [lng,lat]; backend Directions trả upstream, không mặc định là GeoJSON dù comment ghi vậy. GoongMap.drawRoute mới chặn mảng rỗng, cần bảo đảm LineString>=2điểm. Gateway dùng Socket.IO/Redis, còn cần truy vết producer/consumer và quyền. Chưa kiểm định toàn hệ thống hoặc payload runtime.

### P1 — Kiểm kê và hợp đồng trước code

- Lập ma trận endpoint/event → producer → consumer Web/Mobile/Admin/simulator → tọa độ/đơn vị/quyền; đọc trạng thái mới nhất của Task148 trước sửa client.
- Tạo docs/architecture/geojson-contract.md: phạm vi, ví dụ, id ổn định, geometry/properties tối thiểu, null/missing geometry, tập rỗng; thời gian ISO8601 có múi giờ, khoảng cách m, thời gian s, accuracy/bearing/speed khi có. Tên trường chốt sau kiểm kê.
- Phân biệt thời gian thiết bị ghi nhận và server nhận; không tự đặt chính sách GPS cũ mới. Giữ nghiệp vụ/phân quyền sản phẩm; báo cáo khác biệt trước sửa product nếu có.
- Chốt tương thích: content negotiation HTTP trên cùng URL, handshake chọn định dạng realtime; response GeoJSON application/geo+json, pagination/envelope nếu cần. Không âm thầm thay payload URL/event cũ.
- Điều kiện qua: hợp đồng, mapping ảnh hưởng và cách chuyển/khôi phục cụ thể; không còn điểm mơ hồ cản triển khai.

### P2 — Kiểu dữ liệu, chuyển đổi, validation

- Helper/type nhỏ theo convention mỗi app, không mặc định tạo dependency/package mới. Chuyển named coordinates ↔ Position tại biên; adapter giữ Goong lat,lng và Flutter LatLng.
- Số hữu hạn, miền lat[-90,90]/lng[-180,180], cặp tọa độ, LineString>=2; Polygon khép kín/đủ điểm/hướng vòng theo RFC khi dùng. Không tạo tuyến giả khi thiếu route.
- Điều kiện qua: tests biên, chống đảo trục, hình học sai đạt; hợp đồng cũ vẫn hoạt động.

### P3 — HTTP dịch vụ bản đồ và client

- Nearby trước, sau đó nguồn danh sách/chi tiết bản đồ trong P1. Triển khai API → Web → Mobile → consumer còn lại qua kênh tương thích đã chốt.
- Feature<Point>/FeatureCollection theo P1; giữ visibility/approval/activity/location-sharing/ACL và cách tính khoảng cách. Không xuất nguyên DB row vào properties.
- Adapter client giữ domain/UI hiện hành khi cần; phối hợp Task148, không ghi đè sửa đổi mobile.
- Điều kiện qua: old/new contract tests, tập rỗng/fixed/mobile/ẩn/bán kính/vị trí và marker/list/detail đúng; tests/build phù hợp các app bị sửa đạt.

### P4 — Vị trí trực tiếp và vị trí riêng phiên kết nối

- Kiểm kê/chuyển producer, Redis/cache, simulator và consumer theo định dạng thương lượng P1; không đổi storage khi không cần.
- Giữ id ổn định, metadata GPS, thứ tự cập nhật/reconnect/freshness hiện hành. Quyền phía server trước phát dữ liệu; không dựa vào client ẩn marker hoặc mở rộng broadcast.
- Điều kiện qua: cập nhật liên tiếp/sai/cũ/đến trễ/reconnect, thu hồi vị trí sau hủy/kết thúc, tài khoản ngoài quyền không nhận tọa độ. Không tự đổi chính sách.

### P5 — Tuyến và hình học đón/đến

- Route thành Feature<LineString> tại biên đã chốt, properties distanceMeters/durationSeconds theo P1; giữ alternatives/metadata cần thiết và API upstream/client cũ.
- Point đón/đến ở biểu diễn bản đồ; command request/booking vẫn JSON nghiệp vụ. Phân biệt khoảng cách địa lý PostGIS với khoảng cách đường đi.
- Điều kiện qua: nhiều tuyến/không tuyến/timeout/429/1điểm/đảo trục; tuyến thật khi quota cho phép. Thiếu quota ghi rõ phần chỉ kiểm bằng fixture.

### P6 — Nghiệm thu và hoàn tất chuyển đổi

- Rà mọi consumer P1; regression Direct/Public/offer/accept/cancel/confirm để xác nhận không đổi nghiệp vụ; kiểm tra Web/Mobile/Admin/simulator trong phạm vi.
- Tests/typecheck/build phù hợp và bản đồ thực; GPS mô phỏng không coi là GPS vật lý. Viết docs/reviews/geojson-migration-acceptance.md khi thực sự nghiệm thu; cập nhật kiến trúc/task và giới hạn.
- Chỉ bỏ kênh cũ khi mọi consumer đã chuyển và phương án tương thích cho phép; không tự xóa sớm. Hoàn thành khi hợp đồng, quyền riêng tư, hồi quy và khôi phục được kiểm chứng.

### Tác động và khôi phục

Không dự kiến migration dữ liệu vì thay lớp trao đổi. Phát sinh nhu cầu schema thì phân tích/phê duyệt riêng, không tự chạy migration. Rủi ro: client cũ gãy, đảo trục/sai đơn vị, mất route metadata, lộ vị trí, GPS trễ. Kiểm soát bằng adapter, kênh tương thích, tests/ACL và nghiệm thu từng phần. Khôi phục bằng client quay về kênh cũ còn giữ và đảo riêng diff giai đoạn, không reset/clean/ghi đè công việc khác. Không cần backup riêng cho kế hoạch tài liệu.

### Tiến độ và bằng chứng

- [x] Lập kế hoạch, phạm vi, điều kiện nghiệm thu và khôi phục.
- [x] P1 hợp đồng/kiểm kê (2026-10-24, xem bổ sung bên dưới).
- [ ] P2 kiểu/chuyển đổi/validation.
- [ ] P3 HTTP và client.
- [ ] P4 realtime/vị trí riêng.
- [ ] P5 route/đón đến.
- [ ] P6 nghiệm thu/kết thúc tương thích.

Nguồn chuẩn đã đối chiếu trong trao đổi: https://www.rfc-editor.org/rfc/rfc7946.html . Các đường dẫn tài liệu GeoJSON ở trên là đầu ra dự kiến, chưa tạo. Phiên lập kế hoạch chỉ kiểm tra tài liệu/liên kết/diff, không chạy build. Mỗi phần triển khai phải bổ sung file sửa, bằng chứng và giới hạn thực tế. Bước tiếp: P1 khi người dùng yêu cầu bắt đầu; không tự triển khai trong phiên kế hoạch.


### P1 — Kết quả 2026-10-24

- Hoàn thành tài liệu [hợp đồng GeoJSON](../docs/architecture/geojson-contract.md): ma trận producer/consumer HTTP/tracking/connections/Goong/Web/Mobile/Admin/simulator, quy tắc geometry/properties/GPS/units/pagination/null và ví dụ.
- Chọn /geo/v1/* cùng namespace /geo-v1/tracking, giữ endpoint và command cũ; vị trí riêng giữ invalidation và đọc ACL, không đưa lên public socket. Đây là thiết kế chưa triển khai.
- Ghi nhận điểm chặn P4: gateway tracking broadcast toàn namespace, thiếu kiểm ownership tại đường ping đã đọc; presence có cả publish Redis và broadcast, cần kiểm trùng. Không xác nhận runtime an toàn hoặc sửa chính sách trong P1.
- Kiểm tra liên kết local, parse 2 ví dụ JSON và miền tọa độ/cấu trúc hình học đạt; git diff --check đạt. Chỉ tài liệu, không chạy build/test app hoặc thay runtime.
- P1 hoàn tất theo kiểm kê source; consumer ngoài repo chưa biết, cần rà lại source đang thay đổi trước mỗi phần. Task149 còn P2–P6; bước tiếp P2 khi được yêu cầu. Giữ nguyên Task148.


### Điều chỉnh P1 theo yêu cầu người dùng — 2026-10-24

Quyết định này thay phương án endpoint/namespace có phiên bản trong kết quả P1 trước đó (giữ bản ghi đó làm lịch sử). Dùng resource URL hiện tại; Accept:application/geo+json chọn GeoJSON, JSON là mặc định khi thiếu Accept hoặc */*. Vary:Accept và cache/ETag phân biệt representation; có quy tắc q/wildcard/406/400. Socket giữ /tracking, chọn định dạng qua handshake auth.locationFormat=json|geojson, không dùng prefix phiên bản và không phát chéo định dạng. Commands nghiệp vụ giữ JSON, không refactor endpoint ngoài phạm vi. Đã cập nhật hợp đồng và kiến trúc, chưa đổi runtime; P2–P6 còn lại. Kiểm tra liên kết/ví dụ JSON, đối chiếu diff và git diff --check; không build thuần tài liệu.

- Bổ sung 2026-10-24: tạo [bản quy tắc ngắn](../docs/architecture/geojson-rules.md), mỗi quy tắc kèm lý do; liên kết hai chiều với hợp đồng. Không đổi quyết định/runtime; kiểm tra link, ví dụ JSON và diff đạt.


## Task150 — Thay skill thiết kế và hoàn thiện mobile trên Redmi

- Nhận/cập nhật: 2026-10-26, Asia/Ho_Chi_Minh. Loại STANDARD. Trạng thái: Hoàn thành phạm vi thiết kế/UI và cài thiết bị; chưa nghiệm thu toàn bộ mobile.
- Bảo toàn Task148 và các thay đổi GeoJSON hiện có. Đã cài design-taste-frontend từ Leonxlnx/taste-skill qua CLI skills, xóa riêng skill thiết kế cũ thiet-ke-ui-dong-nhat theo yêu cầu. AGENTS/design system chuyển sang skill mới.
- Hướng UI ứng dụng: Achromatic ledger, seed393003800, giữ Roboto và màu bản đồ. Câu hỏi chính: dịch vụ nào gần người dùng và kết nối thế nào? Nhận diện LOCA trên bản đồ, thẻ phẳng, nền tối trung tính/nút chính tương phản, thu gọn danh sách, phân biệt đang tải và tập rỗng. File sửa: core/theme app_colors/app_radius/app_layout/app_text_styles/app_theme, workspace mobile_workspace/nearby_cards. Không đổi nghiệp vụ/API/DB/Web.
- Flutter analyze sạch,26tests đạt, APK ARM64 debug build đạt; cảnh báo SDK XML version không chặn build. Taste lint không hỗ trợ Dart; không tuyên bố inspector web đạt cho native.
- API dev đã khởi động để mobile truy cập, HTTP nearby200. Redmi192.168.1.13:41113 đã được cấp quyền ADB; ADB đã báo install Success và mở MainActivity; chưa nghiệm thu ảnh/tương tác bản mới. Ảnh trước /tmp/loca-taste-before.png. Không đổi pairing/VPN, không migration.
- Người dùng bổ sung skill design-mobile-apps từ sleekdotdesign/agent-skills trước khi làm tiếp. Đã cài/đọc SKILL, designing/implementing; chưa chỉnh UI tiếp. Không có SLEEK_API_KEY trong môi trường (chỉ kiểm tra có/không, không đọc .env).
- Cổng tự động từ chối khởi tạo xác thực Sleek vì cài skill chưa bao gồm liên kết tài khoản. Đã hỏi quyền kết nối; không thử cách vòng và chưa gửi nội dung dự án tới Sleek.
- Bước tiếp: sau khi được phép kết nối Sleek, tạo thiết kế/đối chiếu HTML và ảnh, áp dụng Flutter rồi nghiệm thu thiết bị. Chưa hoàn thiện toàn bộ mobile, chưa nghiệm thu booking hai phía/GPS di chuyển.

- Cập nhật: người dùng đã cho phép kết nối Sleek (2026-10-26); khởi tạo device flow thành công, đã gửi liên kết/mã công khai và đang chờ người dùng xác thực trên Sleek. Chưa tạo project hoặc gửi brief.

- Sleek kết nối thành công; project vUGQY0hfGXy, run ubxO1g7nuWE completed. Đã xuất HTML active version1, user shots/review shots từng màn hình và ảnh tổng vào docs/reviews/mobile-design-150; manifest ghi version ID để đối chiếu. Đã xem ảnh đầy đủ, hiển thị ảnh tổng cho người dùng.
- Sleek có nội dung minh họa khác API (8ký tự/password và link verification); triển khai giữ quy tắc hiện hành6ký tự và mã email, không sao chép dữ liệu giả. Giữ icon Lucide đã cài thay vì thêm Solar dependency; Flutter native thay HTML. Bản đồ mẫu Sleek là placeholder, app dùng Goong thật; dark là token thích ứng, không coi là Sleek đã xuất màn tối.
- Chuyển chi tiết sang ServiceDetailPanel: identity/status, địa chỉ, khoảng cách gần đúng phân biệt quãng đường tuyến, thời gian, action theo capability cũ. Form auth nhãn ngoài field, keyboard-dismiss/scroll; system bars theo theme. Analyze/26tests/build đạt sau sửa; bổ sung2widget tests quyền hành động và narrow/large text đang kiểm.

- Nghiệm thu máy: APK cập nhật16:29:18, Goong thật/hai dịch vụ API thật hiển thị; mở XanhSM thấy marker, panel địa chỉ/thông số/CTA đường đi; auth login/register nhãn rõ và scroll tới nút cuối. Ảnh native-home/detail/auth/register trong thư mục review. Chưa xác nhận bàn phím native vì thao tác cuộn dismiss keyboard; không ghi kiểm tra đó đạt. Hai test panel mới đạt (tổng28test), analyze/build cuối đạt. Đang cài bản cuối sửa riêng viền thẻ không bị Material che.

- Kết thúc UI: cài bản cuối thành công sau sửa viền, analyze sạch/26tests hiện có+2tests panel mới đạt/build ARM64/diff check đạt. Đã quan sát map tối và form tối với bàn phím thực, nút login vẫn nhìn thấy. Báo cáo [mobile design](../docs/reviews/mobile-design-150/README.md). Kết nối Sleek được người dùng cho phép và hoàn tất; không còn chặn auth. Giữ các phần Task148/149 chưa nghiệm thu, không tuyên bố booking hai phía/GPS/tuyến thật/email/iOS hoặc toàn bộ Web parity hoàn tất.

- APK cuối xác nhận lastUpdateTime16:36:23 trên Redmi; ảnh native-final.png cho thấy viền thẻ đúng và2dịch vụ thật; đã trả bản đồ sáng. Không có cài đặt hay API key Sleek trong APK.

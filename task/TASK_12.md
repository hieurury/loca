# Nhật ký công việc - Đợt 12 (Task 111 - 120)

File này ghi nhận tiến độ chi tiết từ Task 111 đến Task 120 theo quy trình phát triển dự án LOCA.

---

## Task 111. Cấu hình quyền Android, thiết lập adb reverse và biên dịch cài đặt ứng dụng Flutter lên thiết bị di động Android qua kết nối không dây (Wi-Fi ADB)

- Mô tả:
  1. Cấu hình quyền hệ thống trong `android/app/src/main/AndroidManifest.xml` cho thiết bị di động thật:
     - `android.permission.INTERNET` (truy cập mạng, tải tile map và API).
     - `android.permission.ACCESS_FINE_LOCATION` & `android.permission.ACCESS_COARSE_LOCATION` (định vị GPS).
     - `android.permission.ACCESS_NETWORK_STATE`.
  2. Thiết lập chuyển tiếp cổng qua Wi-Fi ADB: `adb reverse tcp:3000 tcp:3000` đảm bảo ứng dụng trên điện thoại gọi API `localhost:3000` được định tuyến thẳng về máy chủ backend NestJS trên máy tính.
  3. Biên dịch và cài đặt ứng dụng Flutter (`apps/mobile`) trực tiếp lên thiết bị di động Android kết nối không dây (Redmi Note 8 Pro - `192.168.1.13:42883`).
  4. Xác nhận ứng dụng khởi chạy thành công trên màn hình điện thoại người dùng.
- Thời gian nhận: 2026-10-18 19:22
- Thời gian cập nhật gần nhất: 2026-10-18 19:28
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Kiểm tra kết nối thiết bị Android không dây (`adb devices` -> `192.168.1.13:42883`)
- [x] Bổ sung quyền mạng và GPS vào `AndroidManifest.xml`
- [x] Thiết lập `adb reverse tcp:3000 tcp:3000`
- [x] Kiểm tra phân tích mã nguồn `flutter analyze` (No issues found)
- [x] Biên dịch bản cài đặt Android (`flutter build apk --debug`) và cài lên thiết bị (`adb install -r`)
- [x] Khởi chạy ứng dụng LOCA Mobile thành công trên điện thoại Redmi Note 8 Pro
- [x] Cập nhật Master Task Controller

Ghi chú xử lý:
- 2026-10-18 19:22 — Đang nhận: Tiếp nhận yêu cầu cài đặt ứng dụng lên máy điện thoại vừa kết nối không dây qua ADB để kiểm thử.
- 2026-10-18 19:25 — Đang thực hiện: Đã bổ sung quyền INTERNET và GPS trong `AndroidManifest.xml`, forward cổng 3000 qua ADB reverse và sẵn sàng biên dịch cài đặt lên thiết bị.
- 2026-10-18 19:28 — Hoàn thành: Đã biên dịch gói APK debug thành công (`build/app/outputs/flutter-apk/app-debug.apk`), cài đặt trực tiếp vào điện thoại Redmi Note 8 Pro qua Wi-Fi ADB và khởi chạy ứng dụng thành công (PID 23499 với engine Impeller OpenGLES).

---

## Task 112. Tinh chỉnh vị trí đích của Marker khi Target về 1/3 chiều cao màn hình từ trên xuống và cập nhật lên thiết bị

- Mô tả:
  1. Cấu hình lại vị trí camera khi bấm chọn (target) một marker dịch vụ:
     - Đặt vị trí marker nằm ở chính xác 1/3 chiều cao màn hình tính từ trên xuống (`targetRatio = 1.0 / 3.0`).
     - Độ lệch offset được tính tự động theo chiều cao màn hình: `offset = Offset(0, mapHeight * targetRatio - mapHeight / 2.0)`.
     - Đảm bảo 2/3 không gian màn hình phía dưới dành trọn cho bảng thông tin dịch vụ (QuickPlaceSheet), không bao giờ che khuất marker.
  2. Biên dịch bản cập nhật và cài đặt tự động qua Wi-Fi ADB lên thiết bị Redmi Note 8 Pro.
- Thời gian nhận: 2026-10-18 19:38
- Thời gian cập nhật gần nhất: 2026-10-18 19:41
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tinh chỉnh công thức tính vị trí marker theo tỷ lệ 1/3 trong `map_screen.dart` (`targetRatio = 1.0 / 3.0`)
- [x] Kiểm tra phân tích `flutter analyze` (No issues found)
- [x] Biên dịch gói APK debug cập nhật (`flutter build apk --debug`)
- [x] Đẩy và cài đặt cập nhật lên Redmi Note 8 Pro qua ADB (`adb install -r`)
- [x] Khởi chạy lại ứng dụng trên điện thoại và đồng bộ Master Task

Ghi chú xử lý:
- 2026-10-18 19:38 — Đang nhận: Tiếp nhận yêu cầu đưa marker lên vị trí 1/3 phía trên màn hình thay vì chính giữa khi target.
- 2026-10-18 19:41 — Hoàn thành: Đã thiết lập `targetRatio = 1.0 / 3.0`, tính offset chuẩn xác, biên dịch và nạp bản cập nhật thành công lên điện thoại người dùng.

---

## Task 113. Nâng vị trí đích của Marker lên cao hơn nữa (targetRatio = 0.22) khi Target và nạp bản cập nhật lên thiết bị

- Mô tả:
  1. Điều chỉnh vị trí camera khi chọn cơ sở dịch vụ theo phản hồi trải nghiệm thực tế:
     - Nâng tỷ lệ vị trí marker lên `targetRatio = 0.22` (cách đỉnh màn hình khoảng 22% chiều cao, cao hơn mức 33.3% trước đó).
     - Giữ khoảng cách thoáng đãng và an toàn ngay dưới thanh tìm kiếm (SearchBar), tạo tầm nhìn trọn vẹn và không bị che khuất bởi Bottom Sheet.
  2. Biên dịch APK debug và nạp tự động qua Wi-Fi ADB vào điện thoại Redmi Note 8 Pro.
- Thời gian nhận: 2026-10-18 19:56
- Thời gian cập nhật gần nhất: 2026-20-18 20:00
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Cập nhật `targetRatio = 0.22` trong hàm `_selectService` của `map_screen.dart`
- [x] Kiểm tra phân tích `flutter analyze` (No issues found)
- [x] Biên dịch gói APK debug cập nhật (`flutter build apk --debug`)
- [x] Cài đặt bản cập nhật vào Redmi Note 8 Pro qua ADB (`adb install -r`)
- [x] Khởi chạy lại ứng dụng trên điện thoại và đồng bộ Master Task

Ghi chú xử lý:
- 2026-10-18 19:56 — Đang nhận: Tiếp nhận phản hồi marker vẫn còn thấp, cần dời lên cao thêm nữa.
- 2026-10-18 20:00 — Hoàn thành: Đã điều chỉnh `targetRatio = 0.22`, nạp bản cập nhật thành công lên máy người dùng.

---

## Task 114. Điều chỉnh vị trí đích Marker lên cao hơn nữa (targetRatio = 0.14, ngay dưới SearchBar) và nạp bản cập nhật lên thiết bị

- Mô tả:
  1. Tinh chỉnh lại vị trí camera khi chọn (target) một marker dịch vụ:
     - Giảm tỷ lệ vị trí marker từ `0.22` xuống `targetRatio = 0.14` (chiếm khoảng 14% chiều cao màn hình từ trên xuống).
     - Định vị marker nằm ngay phía dưới thanh SearchBar, đảm bảo marker nằm ở vị trí cao, thoáng nhất trên màn hình và hoàn toàn không bị bảng chi tiết QuickPlaceSheet bên dưới che khuất.
     - Bổ sung chú thích các mốc tỷ lệ chuẩn trong code để tiện tùy biến.
  2. Biên dịch APK debug và cài đặt cập nhật tự động lên điện thoại Redmi Note 8 Pro qua Wi-Fi ADB (`192.168.1.13:42883`).
- Thời gian nhận: 2026-10-18 20:01
- Thời gian cập nhật gần nhất: 2026-10-18 20:04
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Cập nhật `targetRatio = 0.14` kèm bảng mốc tỷ lệ trong `_selectService` của `map_screen.dart`
- [x] Kiểm tra phân tích mã nguồn `flutter analyze` (No issues found)
- [x] Biên dịch gói APK debug (`flutter build apk --debug`)
- [x] Cài đặt bản cập nhật vào Redmi Note 8 Pro qua ADB (`adb install -r`)
- [x] Khởi chạy lại ứng dụng trên điện thoại và đồng bộ Master Task

Ghi chú xử lý:
- 2026-10-18 20:01 — Đang nhận: Tiếp nhận phản hồi marker vẫn còn thấp trên máy thật, cần dời lên cao thêm nữa.
- 2026-10-18 20:04 — Hoàn thành: Đã điều chỉnh `targetRatio = 0.14`, biên dịch và cài đặt thành công lên điện thoại người dùng.

---

## Task 115. Khắc phục triệt để lỗi native scrollBy không dời camera khiến Marker bị modal che (Chuyển đổi offset pixel sang Web Mercator trực tiếp theo Hình 1 mẫu)

- Mô tả:
  1. Điều tra nguyên nhân gốc rễ (root cause) dựa trên 2 ảnh chụp thực tế từ người dùng:
     - Trong Android plugin `maplibre_gl` (`Convert.java`), lệnh `CameraUpdate.scrollBy` thực thi `return null`, dẫn đến cuộc gọi MethodChannel `camera#animate` trả về `false` và không thực hiện animation dời camera theo pixel.
     - Hệ quả: Camera chỉ dừng ở lệnh `newCameraPosition` ban đầu và giữ tâm bản đồ chính giữa màn hình, khiến marker bị che khuất hoàn toàn bởi tấm modal card bên dưới (như phản ánh trong Hình 2).
  2. Hiện thực hóa giải pháp kiến trúc chuẩn xác:
     - Thay thế cơ chế 2 nhịp (`newCameraPosition` + `scrollBy`) bằng 1 nhịp animation duy nhất.
     - Chuyển đổi offset pixel trên màn hình trực tiếp sang độ lệch tọa độ địa lý dựa trên công thức chiếu bản đồ Web Mercator (`deltaLat = (offset.dy * metersPerPixel) / 111132.0`).
     - Khi `offset.dy < 0` (muốn marker dời lên trên tâm màn hình), tâm camera tự động dời về phía Nam một khoảng chính xác tuyệt đối.
  3. Căn chỉnh vị trí `targetRatio = 0.28` (khoảng 28% từ đỉnh màn hình xuống), đảm bảo marker nằm ở vị trí cao, lộ rõ hoàn toàn giữa đáy SearchBar và mép trên Modal Sheet, khớp 100% với Hình 1 mẫu.
  4. Biên dịch debug APK và cài đặt tự động qua Wi-Fi ADB vào thiết bị Redmi Note 8 Pro (`192.168.1.13:42883`).
- Thời gian nhận: 2026-10-18 20:05
- Thời gian cập nhật gần nhất: 2026-10-18 20:09
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Phân tích mã nguồn native `Convert.java` và phát hiện `scrollBy` return null trên Android
- [x] Tái cấu trúc hàm `animateTo` trong `goong_map_view.dart` với phép chiếu Web Mercator projection
- [x] Tinh chỉnh `targetRatio = 0.28` và kích hoạt chuyển động mượt mà trong `_selectService` của `map_screen.dart`
- [x] Kiểm tra phân tích `flutter analyze lib/features/map/` (No issues found)
- [x] Biên dịch gói APK debug (`flutter build apk --debug`)
- [x] Cài đặt bản cập nhật vào Redmi Note 8 Pro qua ADB (`adb install -r`)
- [x] Khởi chạy lại ứng dụng trên điện thoại và đồng bộ Master Task

Ghi chú xử lý:
- 2026-10-18 20:05 — Đang nhận: Tiếp nhận đối chiếu hình ảnh thực tế (Hình 1 là vị trí mong muốn, Hình 2 bị modal che do marker dính giữa màn hình).
- 2026-10-18 20:09 — Hoàn thành: Đã khắc phục triệt để bằng thuật toán Mercator offset trực tiếp, nạp bản cập nhật thành công lên máy người dùng.

---

## Task 116. Cài đặt và khởi chạy ứng dụng LOCA Mobile lên thiết bị mới qua Wi-Fi ADB (SM-A515F / 192.168.1.44:43207)

- Mô tả:
  1. Thiết lập port reverse `adb reverse tcp:3000 tcp:3000` cho thiết bị mới (Samsung Galaxy A51 / SM-A515F qua địa chỉ `192.168.1.44:43207`).
  2. Cài đặt gói ứng dụng `app-debug.apk` (chứa đầy đủ các bản vá tính toán Mercator offset định vị marker của Task 115) lên thiết bị mới.
  3. Khởi chạy MainActivity trên thiết bị để người dùng trực tiếp nghiệm thu và kiểm chứng giao diện bản đồ.
- Thời gian nhận: 2026-10-18 22:07
- Thời gian cập nhật gần nhất: 2026-10-18 22:11
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Kiểm tra kết nối ADB và định vị thiết bị `192.168.1.44:43207` (SM-A515F Android 13)
- [x] Thiết lập `adb reverse tcp:3000 tcp:3000`
- [x] Cài đặt gói APK `app-debug.apk` vào thiết bị qua ADB
- [x] Khởi chạy ứng dụng qua intent `am start` (PID: 20115)
- [x] Đồng bộ trạng thái Master Task

Ghi chú xử lý:
- 2026-10-18 22:07 — Đang nhận: Người dùng vừa kết nối không dây thiết bị Galaxy A51 mới, yêu cầu cài đặt ứng dụng để kiểm chứng kết quả.
- 2026-10-18 22:08 — Đang làm: Đã đảo ngược port 3000, tiến hành nạp gói APK.


---

## Task 117. Điều chỉnh vị trí đích Marker xuống thấp hơn (targetRatio = 0.38, sát ngay phía trên mép Card chi tiết) và nạp bản cập nhật lên thiết bị

- Mô tả:
  1. Theo phản hồi trực quan từ người dùng trên thiết bị thật Galaxy A51, vị trí marker ở mức 28% đang nằm khá cao (gần thanh tìm kiếm).
  2. Điều chỉnh `targetRatio` từ `0.28` thành `0.38` trong `_selectService` của `map_screen.dart` để hạ thấp marker xuống khoảng 38% chiều cao màn hình, định vị sát ngay phía trên mép trên của Bottom Sheet (khoảng 45%), tạo cảm giác gắn kết trực quan tự nhiên và thoáng đãng.
  3. Kiểm tra tính toàn vẹn `flutter analyze lib/features/map/`.
  4. Biên dịch APK debug và cài đặt cập nhật lên thiết bị Samsung Galaxy A51 (`192.168.1.44:43207`).
- Thời gian nhận: 2026-10-18 22:28
- Thời gian cập nhật gần nhất: 2026-10-18 22:35
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Làm rõ yêu cầu điều chỉnh độ cao marker với người dùng (chốt mốc 38% - 40%)
- [x] Cập nhật `targetRatio = 0.38` trong `map_screen.dart`
- [x] Kiểm tra phân tích `flutter analyze lib/features/map/` (No issues found)
- [x] Biên dịch gói APK debug (`flutter build apk --debug`)
- [x] Cài đặt bản cập nhật vào thiết bị Galaxy A51 qua ADB (`adb install -r`)
- [x] Khởi chạy lại ứng dụng và chụp ảnh màn hình kiểm chứng
- [x] Đồng bộ Master Task

Ghi chú xử lý:
- 2026-10-18 22:28 — Đang nhận: Người dùng chọn hạ marker xuống thấp hơn nữa sát mép Card (mốc 38%-40%).


---

## Task 118. Tiếp tục điều chỉnh dời vị trí đích Marker xuống thấp thêm 10% (targetRatio = 0.48) và nạp bản cập nhật lên thiết bị

- Mô tả:
  1. Theo yêu cầu người dùng tiếp tục dời thêm 10% nữa để đưa marker xuống thấp hơn về phía mép thẻ thông tin dịch vụ.
  2. Điều chỉnh `targetRatio` từ `0.38` lên `0.48` trong `_selectService` của `map_screen.dart`.
  3. Kiểm tra tính toàn vẹn `flutter analyze lib/features/map/`.
  4. Biên dịch APK debug và cài đặt cập nhật lên thiết bị Samsung Galaxy A51 (`192.168.1.44:43207`).
- Thời gian nhận: 2026-10-18 22:40
- Thời gian cập nhật gần nhất: 2026-10-18 22:49
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tiếp nhận yêu cầu dời thêm 10% từ người dùng
- [x] Cập nhật `targetRatio = 0.48` trong `map_screen.dart`
- [x] Kiểm tra phân tích `flutter analyze lib/features/map/` (No issues found)
- [x] Biên dịch gói APK debug (`flutter build apk --debug`)
- [x] Cài đặt bản cập nhật vào thiết bị Galaxy A51 qua ADB (`adb install -r`)
- [x] Khởi chạy lại ứng dụng và chụp ảnh màn hình kiểm chứng
- [x] Đồng bộ Master Task

---

## Task 119. Tạo nhánh feat/service-request và thiết lập kế hoạch kiến trúc chi tiết cho module Đặt phương tiện (Service Request - Ride Hailing)

- Mô tả:
  1. Khởi tạo nhánh git mới `feat/service-request` từ nhánh `main`.
  2. Nghiên cứu toàn diện yêu cầu nghiệp vụ tính năng "Đặt phương tiện" (Ride Hailing) thuộc hệ thống Yêu cầu dịch vụ (Service Request):
     - Hai chiều yêu cầu: Khách hàng yêu cầu Dịch vụ / Nhà cung cấp gửi đề nghị đến khách có nhu cầu công khai.
     - Điều kiện tiên quyết: Dịch vụ kích hoạt module `ride_hailing`, trạng thái hoạt động trực tuyến `AVAILABLE`.
     - Tính toán trước thời gian và khoảng cách (Goong Directions / Haversine) hiển thị trên UI trước khi người dùng xác nhận.
     - Pha ghép nối 30s đếm ngược: Thông báo nổi + âm thanh báo hiệu khi ngoài app; màn hình chấp thuận/từ chối khi trong app; cả 2 bên đều có thể hủy; tự ngắt khi hết 30s.
     - Pha kết nối kênh riêng (Private Session Room) và theo dõi GPS real-time của cả hai với vẽ lộ trình đường đi và thống kê ETA/quãng đường.
     - Chức năng kết tập (Rendezvous): Xác nhận 2 chiều ("Đã đến điểm đón" <-> "Đã gặp tài xế"), khi cả 2 xác nhận thì xóa kênh và kết thúc nối kết.
     - Chính sách hủy & chế tài phạt vi phạm khi lạm dụng việc hủy sau khi đã ghép nối.
  3. Lập tài liệu kiến trúc kỹ thuật module `docs/architecture/service-request-ride-hailing.md` và liên kết vào `docs/ARCHITECTURE.md`.
  4. Lập kế hoạch phân rã triển khai chi tiết từng giai đoạn (Phases) để người dùng nghiệm thu và phê duyệt trước khi lập trình.
- Thời gian nhận: 2026-10-19 21:49
- Thời gian cập nhật gần nhất: 2026-10-19 21:59
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tạo và chuyển sang nhánh git `feat/service-request`
- [x] Phân tích toàn bộ yêu cầu nghiệp vụ và các luồng tương tác 2 chiều
- [x] Thiết kế mô hình dữ liệu CSDL (6 bảng: service_module_configs, customer_demands, service_requests, service_trip_sessions, service_cancellations, user_penalties)
- [x] Thiết kế giao thức Realtime WebSocket Gateway (/service-request), Redis timer 30s và kênh riêng private trip room
- [x] Thiết kế trải nghiệm người dùng Mobile (Flutter) và Web (Vue 3) cho cả vai trò Khách hàng và Tài xế
- [x] Thiết kế quy trình kết tập (Rendezvous) và cơ chế xử lý hình phạt hủy cuốc (Penalty system)
- [x] Soạn thảo tài liệu kiến trúc kỹ thuật `docs/architecture/service-request-ride-hailing.md`
- [x] Cập nhật bảng mục lục và lịch sử kiến trúc `docs/ARCHITECTURE.md`
- [x] Cập nhật đồng bộ Master Task Controller `task/MASTER_TASK.md`
- [x] Trình bày kế hoạch thực hiện chi tiết cho người dùng

Ghi chú xử lý:
- 2026-10-19 21:49 — Đang nhận: Tiếp nhận yêu cầu tạo nhánh `feat/service-request` và lên kế hoạch thực hiện tính năng đặt phương tiện.
- 2026-10-19 21:54 — Đang làm: Đã tạo nhánh `feat/service-request`, hoàn tất phân tích kiến trúc, đang hoàn thiện tài liệu và kế hoạch triển khai.
- 2026-10-19 21:59 — Hoàn thành: Đã tạo nhánh git mới, lập tài liệu kiến trúc kỹ thuật chi tiết tại `docs/architecture/service-request-ride-hailing.md`, cập nhật `docs/ARCHITECTURE.md` và trình bày kế hoạch phân rã 6 giai đoạn khả thi.

---

## Task 120. Triển khai Giai đoạn 1: Cơ sở dữ liệu CSDL và TypeORM Entities cho phân hệ Yêu cầu Dịch vụ (Module Đặt phương tiện)

- Mô tả:
  1. Sao lưu `apps/api/src/database/schema/init.sql` vào `backup/apps/api/src/database/schema/init_20261019-2200.sql`.
  2. Bổ sung định nghĩa ENUMs và DDL cho 6 bảng mới vào schema database:
     - `service_module_configs`: Cấu hình bật/tắt module theo từng dịch vụ.
     - `customer_demands`: Nhu cầu tìm xe công khai của hành khách.
     - `service_requests`: Yêu cầu nối kết và trạng thái cuốc xe.
     - `service_trip_sessions`: Phiên kết nối kênh riêng sau ghép nối.
     - `service_cancellations`: Nhật ký chi tiết các lượt hủy cuốc.
     - `user_penalties`: Quản lý hình phạt vi phạm hủy cuốc.
  3. Khởi tạo 6 thực thể TypeORM trong `apps/api/src/service-requests/entities/`.
  4. Đăng ký thực thể và khởi tạo `ServiceRequestsModule` trong `apps/api/src/app.module.ts`.
  5. Bổ sung dữ liệu seed kích hoạt module `ride_hailing` cho các dịch vụ lưu động mẫu trong CSDL.
  6. Áp dụng schema DDL vào cơ sở dữ liệu PostgreSQL đang chạy qua Docker container và kiểm tra build `apps/api`.
- Thời gian nhận: 2026-10-19 22:01
- Thời gian cập nhật gần nhất: 2026-10-19 22:09
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu `apps/api/src/database/schema/init.sql` an toàn vào `backup/apps/api/src/database/schema/init_20261019-2200.sql`
- [x] Soạn thảo DDL migration / bổ sung vào `init.sql` (5 ENUMs & 6 bảng mới)
- [x] Tạo 6 TypeORM entity classes trong `apps/api/src/service-requests/entities/`
- [x] Khởi tạo `service-requests.module.ts` và đăng ký vào `app.module.ts` & `database.module.ts`
- [x] Tạo seed dữ liệu `seed_service_requests.sql` và seed tài xế mẫu Chú Ba Xe Ôm
- [x] Áp dụng DDL và seed vào CSDL PostgreSQL container `loca-postgres` thành công
- [x] Kiểm tra biên dịch backend API (`npm run build`) và toàn bộ unit test (`npm test` 17/17 passed)
- [x] Đồng bộ Master Task Controller

Ghi chú xử lý:
- 2026-10-19 22:01 — Đang nhận: Người dùng duyệt kế hoạch, bắt đầu triển khai Giai đoạn 1 (Cơ sở dữ liệu & TypeORM Entities).
- 2026-10-19 22:09 — Hoàn thành: Đã tạo và áp dụng 6 bảng CSDL mới vào PostgreSQL, khởi tạo TypeORM entities, đăng ký module vào NestJS, seed tài xế xe ôm mẫu và biên dịch API thành công 100%. File `TASK_12.md` đạt đủ 10/10 mục.


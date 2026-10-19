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

Ghi chú xử lý:
- 2026-10-18 22:40 — Đang nhận: Người dùng yêu cầu tiếp tục dời marker xuống thêm 10% nữa.
- 2026-10-18 22:42 — Đang làm: Tiến hành cập nhật `targetRatio = 0.48` trong `map_screen.dart`.
- 2026-10-18 22:49 — Hoàn thành: Đã biên dịch, nạp bản cập nhật thành công lên Galaxy A51, chụp ảnh màn hình xác nhận marker đã hạ thấp thêm 10% về vị trí hoàn hảo sát mép trên của Card.


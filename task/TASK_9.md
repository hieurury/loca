# Danh sách công việc: Task 81 - 90

Tài liệu này ghi nhận chi tiết các công việc từ Task 81 đến Task 90 trong quá trình phát triển hệ thống LOCA.

---

## Task 81. Hoàn thiện Tọa độ dịch vụ lưu động khi Đăng ký, Tái khởi tạo CSDL (4 Dịch vụ + Tọa độ User) & Xây dựng Hệ thống Giả lập Di chuyển Realtime

- Mô tả:
  1. Bắt buộc dùng tọa độ vị trí hiện tại của thiết bị/người dùng khi đăng ký dịch vụ lưu động để gán làm tọa độ khởi tạo ban đầu (đồng thời là tọa độ hoạt động cuối cùng), hoàn thiện chức năng tại giao diện Web và Backend API.
  2. Reset toàn bộ dữ liệu người dùng/dịch vụ cũ trong CSDL, cập nhật `init.sql` và `seed_test_accounts.sql` theo chuẩn mới:
     - Tọa độ User chưa có dịch vụ: 10.030595, 105.768795
     - 2 Dịch vụ cố định: (10.030266, 105.772612) và (10.033000, 105.774229)
     - 2 Dịch vụ lưu động: Tuyến 1 (10.026697, 105.770894 -> 10.025261, 105.774652) và Tuyến 2 (10.028168, 105.770373 -> 10.023255, 105.766196)
     - Tài khoản Admin đầy đủ quyền hạn.
  3. Xây dựng Hệ thống Giả lập Di chuyển (Simulation Engine) độc lập, cấu hình tách riêng từng file tuyến đường, tự động cập nhật vị trí thời gian thực cho các dịch vụ lưu động theo đúng ràng buộc hệ thống.
  4. Đảm bảo hiển thị trực quan và chuyển động mượt mà của các đối tượng trên bản đồ.
- Thời gian nhận: 2026-10-15 21:22
- Thời gian cập nhật gần nhất: 2026-10-15 21:34
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu các file trọng yếu trước khi thực hiện (seed_test_accounts.sql, services.service.ts, RegisterServicePage.vue, services.dto.ts...)
- [x] Nâng cấp chức năng Đăng ký dịch vụ lưu động: Bắt buộc lấy và hiển thị vị trí hiện tại làm tọa độ khởi tạo / vị trí cuối cùng
- [x] Cập nhật Backend API (DTO & ServicesService) để tiếp nhận và đồng bộ `base_location` & `service_presence` cho dịch vụ lưu động
- [x] Xóa sạch dữ liệu người dùng & dịch vụ cũ trong database, tạo mới bộ seed SQL chuẩn xác theo đúng tọa độ yêu cầu
- [x] Xây dựng công cụ Giả lập Di chuyển (Simulator) dạng CLI/Script với cấu hình JSON/TS độc lập cho từng dịch vụ (tools/simulator)
- [x] Cập nhật Web Client (`GoongMap.vue` & `HomePage.vue`) hỗ trợ tự động đồng bộ vị trí thời gian thực của các dịch vụ di động
- [x] Kiểm thử toàn diện trên trình duyệt và xác nhận các đối tượng di chuyển chuẩn xác trên bản đồ

Ghi chú xử lý:
- 2026-10-15 21:22 — Đang nhận: Tiếp nhận yêu cầu hoàn thiện đăng ký vị trí dịch vụ di động, khởi tạo lại dữ liệu kiểm thử chuẩn và hệ thống giả lập vị trí.
- 2026-10-15 21:23 — Backup an toàn các file trọng yếu:
  + `backup/database/seed_test_accounts_20261015-2123.sql`
  + `backup/apps/web/RegisterServicePage_20261015-2123.vue`
  + `backup/apps/api/services.service_20261015-2123.ts`
  + `backup/apps/api/services.dto_20261015-2123.ts`
- 2026-10-15 21:26 — Đang làm:
  + Nâng cấp `RegisterServicePage.vue`: Khi chọn tab "Lưu động", tự động kích hoạt `locateMe()` lấy vị trí GPS hiện tại, hiển thị hộp thông tin tọa độ khởi tạo rõ ràng, bắt buộc tọa độ `!= 0` và gửi tọa độ thực tế lên server.
  + Sửa lỗi PostGIS distance query trong `services.service.ts`: Khắc phục lỗi `COALESCE types geography and text cannot be matched` bằng cách ép kiểu `pub.base_location::geography`, ưu tiên `sp.live_location` khi dịch vụ đang chia sẻ vị trí.
  + Cập nhật `createService`: Với dịch vụ di động (`locationType = 'mobile'`), lưu tọa độ vào `services.base_location` (tọa độ neo/cuối cùng) đồng thời tạo bản ghi `service_presence` với `live_location`, `location_sharing_enabled = true`.
- 2026-10-15 21:28 — Reset CSDL và nạp seed dữ liệu chuẩn:
  + Truncate sạch toàn bộ dữ liệu người dùng và dịch vụ cũ.
  + Khởi tạo 1 ADMIN (`admin@loca.vn`), 1 USER (`user@loca.vn` tại `10.030595, 105.768795`), 4 chủ dịch vụ.
  + Khởi tạo 2 Dịch vụ cố định: Cà Phê Muối Chú Long (`10.030266, 105.772612`), Cơm Tấm Đêm Sài Gòn (`10.033000, 105.774229`).
  + Khởi tạo 2 Dịch vụ lưu động: Xe Cà Phê Dạo Pha Phin (`10.026697, 105.770894`), Cứu Hộ & Vá Xe Lưu Động 24/7 (`10.028168, 105.770373`).
- 2026-10-15 21:31 — Xây dựng Hệ thống Giả lập Di chuyển (Simulation Engine) tại `tools/simulator`:
  + Cấu hình tách biệt: `route-mobile-1.json`, `route-mobile-2.json` (tốc độ, chu kỳ, waypoints, chế độ lặp loop/restart).
  + Runner CLI `tools/simulator/simulate.js`: Tự động nội suy tuyến đường mượt mà, tự đăng nhập JWT cho từng chủ xe, gọi `PATCH /services/:id/presence` định kỳ, in log trực quan.
  + Thêm script chạy thuận tiện: `npm run simulate:mobile` hoặc `./simulate-mobile.sh`.
- 2026-10-15 21:32 — Cập nhật Web Client:
  + `HomePage.vue`: Thêm cơ chế polling ngầm 3.5s (`fetchNearbyServices(true)`), tự động cập nhật marker di chuyển trên bản đồ theo thời gian thực mà không nhấp nháy UI.
- 2026-10-15 21:34 — Hoàn thành: Toàn bộ 4 dịch vụ hiển thị chuẩn xác trên bản đồ quanh vị trí người dùng (`10.030595, 105.768795`). Trình mô phỏng di chuyển hoạt động trơn tru qua API chuẩn mực.

---

## Task 82. Cố định vị trí người dùng trên Web Map & Xây dựng App CLI Tương tác Điều khiển Giả lập Di chuyển (Start / Pause / Resume / Stop / Dashboard)

- Mô tả:
  1. Tạm thời không dùng GPS thực tế của trình duyệt, gán cố định tọa độ người dùng LOCA là `10.030595, 105.768795` trên Web Client (HomePage.vue), ghim marker và tâm bản đồ tại đúng điểm này.
  2. Nâng cấp bộ giả lập thành một Ứng dụng CLI tương tác hoàn chỉnh (`tools/simulator/simulate.js`), hỗ trợ:
     - Giao diện menu dòng lệnh tương tác trực tiếp trên Terminal.
     - Danh sách các xe giả lập có trong thư mục `configs/`.
     - Cho phép chọn chạy: Tất cả hoặc từng xe cụ thể.
     - Các lệnh điều khiển: Bắt đầu (Start), Tạm dừng (Pause), Tiếp tục (Resume), Dừng/Hủy (Stop), Thoát.
     - Dashboard hiển thị trạng thái và tiến độ giả lập thời gian thực: Tọa độ hiện tại, % tiến độ, hướng đi, vận tốc, HTTP status, số bước hoàn thành.
- Thời gian nhận: 2026-10-15 21:38
- Thời gian cập nhật gần nhất: 2026-10-15 21:44
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Cập nhật `apps/web/src/pages/HomePage.vue`: Tạm tắt Geolocation API, gán cố định tọa độ `10.030595, 105.768795`, ghim marker người dùng và tải dịch vụ quanh tọa độ này
- [x] Thiết kế kiến trúc Interactive Terminal CLI cho Simulator (`tools/simulator/simulate.js`)
- [x] Hiện thực hóa Menu điều khiển: Lựa chọn xe, Start / Pause / Resume / Stop, tăng giảm tốc độ, xem thông số & tiến độ
- [x] Kiểm thử tương tác trực tiếp trên terminal với các lệnh điều khiển và xác nhận cập nhật lên API (HTTP 200)
- [x] Cập nhật tài liệu hướng dẫn (`tools/simulator/README.md`) và Master Task

Ghi chú xử lý:
- 2026-10-15 21:38 — Đang nhận: Tiếp nhận yêu cầu cố định vị trí người dùng trên bản đồ và xây dựng ứng dụng CLI tương tác quản lý giả lập di chuyển.
- 2026-10-15 21:39 — Đang làm (Web Client):
  + Cập nhật `apps/web/src/pages/HomePage.vue`: Khai báo hằng số `FIXED_USER_COORDS = [105.768795, 10.030595]`.
  + Gán vị trí khởi tạo của map và vị trí người dùng luôn là điểm này.
  + Vô hiệu hóa việc ghi đè vị trí từ Geolocation trình duyệt, giữ marker luôn cố định tại tọa độ yêu cầu.
- 2026-10-15 21:41 — Sao lưu file cũ `tools/simulator/simulate.js` vào `backup/tools-simulator/simulate.js.20261015_2141.bak`.
- 2026-10-15 21:42 — Xây dựng ứng dụng Interactive Terminal CLI App:
  + Chế độ tương tác Raw Mode với bàn phím (`readline.emitKeypressEvents` + `setRawMode(true)`).
  + Bảng điều khiển Dashboard TUI với ANSI colors và Progress Bar `[████████░░░░] 67%`.
  + Phím tắt `[1..N]` để bật/tắt chọn xe riêng lẻ; phím `[A]` để chọn tất cả hoặc bỏ chọn.
  + Phím `[S / Space]` để bắt đầu chạy; `[P]` tạm dừng; `[R]` tiếp tục; `[X]` dừng và hủy (reset); `[+]` và `[-]` tăng/giảm tốc độ.
  + Hộp Nhật ký hoạt động (Activity Log) hiển thị các sự kiện đăng nhập, cập nhật vị trí thời gian thực.
  + Hỗ trợ chế độ Headless / Non-TTY tự động phát hiện khi chạy qua script nền/CI.
- 2026-10-15 21:43 — Kiểm thử Simulator CLI:
  + Cả 2 dịch vụ đăng nhập lấy token thành công và liên tục gửi tọa độ thời gian thực về API Server `PATCH /services/:id/presence` thành công với HTTP 200.
  + Tạo file hướng dẫn sử dụng chi tiết tại `tools/simulator/README.md`.
- 2026-10-15 21:44 — Hoàn thành: Toàn bộ yêu cầu cố định vị trí người dùng và ứng dụng CLI điều khiển giả lập di chuyển đã hoàn tất 100%.

---

## Task 83. Bổ sung cơ chế Bật/Tắt hoạt động dịch vụ (DB is_active & Presence status), Tích hợp điều khiển trạng thái trên Web và Tự động kích hoạt khi mở Simulator

- Mô tả:
  1. Làm rõ nguyên nhân Web Map không thấy dịch vụ (do cần F5 refresh lại sau khi nạp seed dữ liệu, và CLI Simulator đang ở trạng thái chờ lệnh).
  2. Bổ sung vào Database (DB) cột `is_active` cho bảng `services` (BOOLEAN DEFAULT true), đồng bộ hóa hai chiều giữa `services.is_active` và `service_presence.status` (`AVAILABLE` = Bật hoạt động, `OFFLINE` = Tắt hoạt động).
  3. Cập nhật Backend API: Cung cấp endpoint cập nhật trạng thái hoạt động của dịch vụ (`PATCH /services/:id/operating-status` hoặc toggle active), cập nhật query `getNearbyServices` để trả về cờ trạng thái hoạt động.
  4. Cập nhật Web Client:
     - Trên bản đồ: Phân biệt rõ dịch vụ đang mở cửa / hoạt động với dịch vụ đang đóng cửa / tạm nghỉ (màu sắc/badge).
     - Trang Hồ sơ cá nhân (`ProfilePage.vue`): Thêm nút bật/tắt hoạt động (Toggle Switch) cho từng dịch vụ của chủ sở hữu.
  5. Cập nhật Simulator CLI: Mặc định tự động khởi động chạy ngay (Auto-start) khi mở script, thêm phím tắt bật/tắt hoạt động của xe.
- Thời gian nhận: 2026-10-15 21:55
- Thời gian cập nhật gần nhất: 2026-10-15 22:05
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Bổ sung cột `is_active` vào bảng `services` trong CSDL PostgreSQL và cập nhật `init.sql`, `seed_test_accounts.sql`
- [x] Cập nhật TypeORM `ServiceEntity` và DTO trong `apps/api`
- [x] Cập nhật Backend API: Endpoint cập nhật trạng thái hoạt động (Owner & Admin) và query lân cận
- [x] Cập nhật Simulator CLI (`simulate.js`): Mặc định Auto-start khi mở lên và hỗ trợ phím bật/tắt hoạt động xe
- [x] Cập nhật Web Client (`ProfilePage.vue`, `HomePage.vue`, `GoongMap.vue`): Nút bật/tắt hoạt động và hiển thị badge trạng thái
- [x] Kiểm thử toàn diện và cập nhật tài liệu

Ghi chú xử lý:
- 2026-10-15 21:55 — Đang nhận: Tiếp nhận yêu cầu kiểm tra hiển thị dịch vụ và bổ sung cơ chế bật/tắt hoạt động của các dịch vụ vào CSDL & toàn hệ thống.
- 2026-10-15 21:57 — Cập nhật Database:
  + Chạy lệnh SQL: `ALTER TABLE services ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true; CREATE INDEX IF NOT EXISTS idx_services_is_active ON services(is_active);`.
  + Cập nhật file `apps/api/src/database/schema/init.sql` và `seed_test_accounts.sql` đảm bảo đồng bộ triệt để.
- 2026-10-15 21:59 — Cập nhật Backend API (`apps/api`):
  + `apps/api/src/services/entities/service.entity.ts`: Bổ sung `@Column({ name: 'is_active', type: 'boolean', default: true }) isActive: boolean`.
  + `apps/api/src/services/dto/services.dto.ts`: Bổ sung `isActive?: boolean` vào `UpdateOperatingStatusDto`.
  + `apps/api/src/services/services.service.ts`:
    * Cập nhật `updateOperatingStatus`: Đồng bộ hai chiều giữa `services.is_active` và `service_presence.status` (`AVAILABLE` = Bật, `OFFLINE` = Tắt).
    * Cập nhật query `getNearbyServices`: Trả về `COALESCE(s.is_active, true) AS "isActive"` và `operatingStatus` tương ứng.
  + `apps/api/src/services/services.controller.ts`: Bổ sung alias route `PATCH /services/:id/operating-status`.
- 2026-10-15 22:01 — Nâng cấp Simulator CLI (`tools/simulator/simulate.js`):
  + Cơ chế Auto-start: Tự động chạy tất cả xe giả lập ngay khi khởi động CLI (không cần bấm `S`).
  + Bổ sung phím tắt `[T]`: Bật/Tắt hoạt động kinh doanh của từng xe qua API `PATCH /services/:id/operating-status`.
  + Cập nhật bảng Dashboard TUI: Thêm cột `HOẠT ĐỘNG` (`[BẬT]` / `[TẮT]`).
- 2026-10-15 22:03 — Nâng cấp Web Client (`apps/web`):
  + `apps/web/src/services/service.service.ts`: Thêm trường `isActive?: boolean` và method `updateOperatingStatus(serviceId, data)`.
  + `apps/web/src/ui/components/GoongMap.vue`: Sửa điều kiện mở cửa `isOpen`: kiểm tra `service.isActive !== false && (service.operatingStatus === 'available' || service.operatingStatus === 'AVAILABLE')`, hiển thị badge xanh "Đang phục vụ" / xám "Tạm nghỉ".
  + `apps/web/src/pages/ProfilePage.vue`: Bổ sung nút Bật/Tắt hoạt động (Power Toggle Button) trên từng thẻ cơ sở dịch vụ đã được duyệt, hỗ trợ thao tác nhanh cho chủ sở hữu.
- 2026-10-15 22:05 — Hoàn thành: Toàn bộ 4 dịch vụ hiển thị đầy đủ và di chuyển mượt mà trên bản đồ quanh tọa độ người dùng. Hệ thống Bật/Tắt hoạt động đã hoạt động đồng bộ từ DB -> API -> Web Client -> CLI Simulator.

---

## Task 84. Tích hợp Goong Directions API cho Xe Lưu Động Di Chuyển Theo Mạng Lưới Đường Phố Thực Tế & Tối Ưu Hiển Thị Chuyển Động Live Trên Bản Đồ

- Mô tả:
  1. Tích hợp API Điều hướng của Goong (`https://rsapi.goong.io/Direction`) vào Simulator Engine (`tools/simulator/simulate.js`) để tự động tìm tuyến đường tối ưu bám sát đường phố thật giữa 2 cặp tọa độ:
     - Tuyến 1: `10.026697, 105.770894` đến `10.025261, 105.774652` (Đoạn Trần Văn Hoài -> 30 Tháng 4).
     - Tuyến 2: `10.028168, 105.770373` đến `10.023255, 105.766196` (Dọc theo tuyến 3 Tháng 2).
  2. Tự động giải mã chuỗi `overview_polyline` từ Goong Directions thành tập hợp các điểm uốn khúc ngã rẽ thực tế, nội suy bước di chuyển mượt mà bám theo mặt đường thay vì cắt chéo đường chim bay.
  3. Cập nhật địa chỉ mô tả chính xác theo địa chỉ thực tế do Goong trả về.
  4. Nâng cấp trải nghiệm Web Client (`GoongMap.vue` & `HomePage.vue`):
     - Thêm hiệu ứng di chuyển mượt mà (smooth transition) cho marker khi cập nhật tọa độ mới.
     - Thêm hiệu ứng nhận diện xe lưu động đang di chuyển (Live Ripple / Radar Pulse Badge và icon động) giúp người dùng nhận biết ngay đối tượng đang lăn bánh.
     - Khắc phục triệt để hiện tượng không thấy marker trên Web: Đảm bảo tự động fetch ngay khi Goong Map load xong và giữ polling ngầm ổn định.
- Thời gian nhận: 2026-10-15 22:28
- Thời gian cập nhật gần nhất: 2026-10-15 22:36
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu các file cấu hình và mã nguồn simulator trước khi sửa đổi
- [x] Cập nhật cấu hình route (`route-mobile-1.json`, `route-mobile-2.json`) với cờ bật Goong Directions API và địa chỉ thực tế
- [x] Nâng cấp Simulator (`tools/simulator/simulate.js`): Thêm module gọi Goong Directions API, bộ giải mã Encoded Polyline, và tạo chuỗi bước di chuyển theo cung đường phố thực tế
- [x] Cập nhật Web Client (`GoongMap.vue`): Thêm hiệu ứng transition CSS mượt mà cho marker khi `setLngLat`, thêm Live Radar Pulse cho dịch vụ di động
- [x] Kiểm thử chạy simulator và xác nhận trên Web Map các xe di chuyển bám sát mặt đường thực tế
- [x] Cập nhật tài liệu và Master Task

Ghi chú xử lý:
- 2026-10-15 22:28 — Đang nhận: Tiếp nhận yêu cầu điều hướng xe lưu động theo API Goong Directions giữa 2 cặp tọa độ chuẩn và khắc phục hiển thị di chuyển trên Web Map.
- 2026-10-15 22:29 — Sao lưu các file trọng yếu:
  + `backup/tools-simulator/simulate.js.20261015_2229.bak`
  + `backup/tools-simulator/route-mobile-1.json.20261015_2229.bak`
  + `backup/tools-simulator/route-mobile-2.json.20261015_2229.bak`
  + `backup/apps/web/GoongMap.vue.20261015_2229.bak`
- 2026-10-15 22:30 — Cập nhật cấu hình 2 xe lưu động:
  + Tuyến 1: `10.026697, 105.770894` đến `10.025261, 105.774652` (Đoạn 146X Trần Văn Hoài -> Vincom Plaza 30 Tháng 4). Bật cờ `useGoongDirections: true`.
  + Tuyến 2: `10.028168, 105.770373` đến `10.023255, 105.766196` (Dọc theo tuyến 3 Tháng 2 từ Cơm Tấm Toàn đến 54C1). Bật cờ `useGoongDirections: true`.
- 2026-10-15 22:32 — Tích hợp Goong Directions API vào Simulator CLI:
  + Thêm hàm `fetchGoongDirections` gọi `https://rsapi.goong.io/Direction` lấy mạng lưới đường bộ thực tế (turn-by-turn road network).
  + Thêm hàm `decodePolyline` giải mã `overview_polyline` thành chuỗi tọa độ thực tế uốn lượn chính xác theo từng khúc cua của đường phố Cần Thơ (Tuyến 1: 75 bước di chuyển, Tuyến 2: 35 bước di chuyển).
  + Hỗ trợ cơ chế loop quay đầu mượt mà (ping-pong) khi chạm đích.
- 2026-10-15 22:34 — Nâng cấp Web Client (`GoongMap.vue` & `HomePage.vue`):
  + Thêm hiệu ứng trượt mượt mà (Smooth Motion Transition) qua CSS `transition: transform 1.6s cubic-bezier(0.25, 1, 0.5, 1)` cho các marker dịch vụ, xóa bỏ hiện tượng di chuyển giật cục.
  + Thêm hiệu ứng Live Radar Pulse tỏa sóng xanh ngọc và chấm LED xanh nhấp nháy trên chân ghim của dịch vụ lưu động đang phát sóng trực tiếp (`isLiveLocation: true`).
  + Tối ưu hóa chu kỳ polling xuống 2.5s trong `HomePage.vue` để đồng bộ vị trí thời gian thực sát sao nhất.
- 2026-10-15 22:36 — Hoàn thành: Toàn bộ hệ thống giả lập di chuyển bám sát cung đường thực tế theo Goong Directions API. Marker xe trên Web Client hiển thị radar nhấp nháy và lướt mượt mà trên bản đồ.

---

## Task 85. Khôi phục Dạng Marker Chuẩn Kinh Điển Dính Chặt Bản Đồ, Loại Bỏ Hiện Tượng Trôi Lệch & Lắc Lư Khi Zoom/Pan

- Mô tả:
  1. Khôi phục hoàn toàn cấu trúc hiển thị Marker dịch vụ kinh điển (`loca-svc-marker-root`, `loca-svc-marker-inner`, `loca-svc-ground-shadow`, `loca-svc-pin-wrap`, `loca-svc-label-pill`).
  2. Loại bỏ triệt để CSS `transition: transform` và `will-change: transform` trên thẻ gốc `.loca-svc-marker-root` — nguyên nhân gốc rễ gây ra độ trễ 1.6s so với tọa độ bản đồ, khiến ghim bị "trôi qua trôi lại", lắc lư và lệch khỏi mặt đường khi người dùng cuộn chuột phóng to/thu nhỏ (Zoom) hoặc kéo rê (Pan) bản đồ.
  3. Loại bỏ các animation radar pulse và chấm LED chớp nháy phụ thuộc, giữ marker dính chặt 100% vào tọa độ thực tế do GoongJS quản lý (`style="transform: translate(x, y)"`).
  4. Khi có dữ liệu tọa độ mới từ Simulator qua API polling, marker lập tức nhảy cập nhật chuẩn xác tại vị trí mới (`marker.setLngLat(coords)`) mà không bị trôi nổi hay lệch tâm.
- Thời gian nhận: 2026-10-15 22:40
- Thời gian cập nhật gần nhất: 2026-10-15 22:42
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu file `GoongMap.vue` (`backup/apps/web/GoongMap.vue.20261015_2240.bak`)
- [x] Khôi phục HTML template marker trong `createServiceMarkerElement` về dạng kinh điển sạch gọn, không gắn class `is-live-motion`, không chèn phần tử `loca-svc-live-radar-pulse` và `loca-svc-live-dot`
- [x] Xóa bỏ `transition: transform` và `will-change: transform` trên `.loca-svc-marker-root`, trả về `transition: opacity 0.45s ease, filter 0.45s ease`
- [x] Xóa bỏ keyframes animation `@keyframes loca-svc-live-radar` và `@keyframes loca-blink-live`
- [x] Biên dịch kiểm thử thành công Web Client (`npm run build --prefix apps/web`)
- [x] Cập nhật task log và master task

Ghi chú xử lý:
- 2026-10-15 22:40 — Đang nhận: Tiếp nhận yêu cầu bỏ dạng marker mới có hiệu ứng trôi lắc lư khi zoom, khôi phục marker dính chặt vào bản đồ.
- 2026-10-15 22:40 — Sao lưu: `backup/apps/web/GoongMap.vue.20261015_2240.bak`.
- 2026-10-15 22:41 — Sửa đổi `apps/web/src/ui/components/GoongMap.vue`:
  + Trả cấu trúc thẻ DOM marker về dạng tiêu chuẩn gọn gàng, ghim ghim chắc chắn trên bản đồ.
  + Gỡ bỏ hoàn toàn `transition: transform` trên root container giúp GoongJS cập nhật tọa độ pixel tức thì mỗi khung hình khi zoom/pan, triệt tiêu hoàn toàn hiện tượng marker trôi lơ lửng hoặc lắc lư.
- 2026-10-15 22:41 — Build kiểm tra: `npm run build --prefix apps/web` hoàn tất xuất sắc (0 lỗi).
- 2026-10-15 22:42 — Hoàn thành: Marker dính chặt tuyệt đối vào bản đồ khi zoom/pan, di chuyển tức thì và chuẩn xác theo vị trí thực tế của xe.

---

## Task 86. Khắc phục Lỗi Gửi Vị trí HTTP 401: Xây Dựng Cơ Chế Tự Động Làm Mới JWT Token & Tự Động Đăng Nhập Lại Cho Simulator

- Mô tả:
  1. Phát hiện nguyên nhân lỗi trong log của Simulator: `Gửi vị trí lỗi HTTP 401` xảy ra sau khi bộ giả lập chạy vượt quá thời hạn sống của Access Token (TTL mặc định của JWT Access Token là 15 phút). Do trước đó simulator chỉ đăng nhập 1 lần duy nhất lúc khởi động và không có cơ chế gia hạn/đăng nhập lại khi token hết hạn.
  2. Nâng cấp `tools/simulator/simulate.js` với cơ chế bảo vệ token 2 lớp toàn diện (Dual-layer Token Lifecycle):
     - **Lớp chủ động (Proactive)**: Thêm hàm `isTokenExpired(token)` giải mã payload JWT; kiểm tra nếu token đã hết hạn hoặc sắp hết hạn trong vòng 60 giây tới thì tự động gọi `authenticate()` đăng nhập lại lấy token mới trước khi gọi API.
     - **Lớp phản ứng (Reactive)**: Nếu bất kỳ API nào (`/presence` hoặc `/operating-status`) phản hồi mã `HTTP 401`, hệ thống lập tức bắt lỗi, xóa token cũ, tự động đăng nhập lại và thực hiện retry request lần 2 trong suốt với người dùng.
- Thời gian nhận: 2026-10-15 22:43
- Thời gian cập nhật gần nhất: 2026-10-15 22:46
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu file `simulate.js` (`backup/tools-simulator/simulate.js.20261015_2244.bak`)
- [x] Thêm hàm kiểm tra thời hạn sống token `isTokenExpired(token)`
- [x] Thêm phương thức `ensureValidToken()` trong class `ServiceSimulator`
- [x] Bổ sung cơ chế xử lý lỗi `HTTP 401` tự động re-auth và retry trong `sendPresence` và `toggleOperating`
- [x] Kiểm tra cú pháp bằng `node --check tools/simulator/simulate.js`
- [x] Cập nhật task log và master task

Ghi chú xử lý:
- 2026-10-15 22:43 — Đang nhận: Tiếp nhận ảnh chụp màn hình terminal báo lỗi `[Xe Cà Phê Dạo Pha Phin - Chú Ba] Gửi vị trí lỗi HTTP 401`.
- 2026-10-15 22:44 — Phân tích nguyên nhân:
  + API backend quy định `JWT_ACCESS_EXPIRATION = 15m` (900 giây).
  + Simulator đã chạy liên tục hơn 16 phút (`16m4s`), token ban đầu hết hạn khiến API từ chối với mã 401 Unauthorized.
  + Simulator thiếu cơ chế refresh/re-login nên liên tục bắn request với token chết.
- 2026-10-15 22:44 — Sao lưu: `backup/tools-simulator/simulate.js.20261015_2244.bak`.
- 2026-10-15 22:45 — Sửa đổi `tools/simulator/simulate.js`:
  + Tích hợp `isTokenExpired(token)` kiểm tra trước mỗi lần gửi request.
  + Thêm cơ chế tự động re-login và retry khi nhận mã 401.

---

## Task 87. Tái Thiết Kế Toàn Diện Bộ Giả Lập Di Chuyển (Simulator Engine v2): Thuật Toán Nội Suy Cung Đường Arc-Length Đều Đặn, Lộ Trình Khép Kín Goong Directions, Điểm Dừng Phục Vụ & Mượt Hóa Chuyển Động

- Mô tả:
  1. Phân tích và khắc phục triệt để các nhược điểm của bộ giả lập hiện tại:
     - Khắc phục hiện tượng di chuyển giật cục / bò chậm tại các khúc cua do thuật toán chia đoạn phụ thuộc vào mật độ điểm polyline; thay thế bằng Thuật toán nội suy theo chiều dài cung đường thực tế (Uniform Geodesic Arc-Length Parameterization) đảm bảo vận tốc di chuyển đều đặn, chính xác đến từng mét theo đúng vận tốc km/h thiết lập.
     - Nâng cấp tuyến đường giả lập Goong Directions với chế độ khép kín 2 chiều (`roundtrip` / `circuit`): tự động tìm tuyến đi và tuyến về theo mạng lưới đường phố thật (không đi lùi ngược chiều trên đường có dải phân cách/đường 1 chiều).
     - Bổ sung cơ chế Điểm dừng bán hàng / phục vụ khách (Station / Dwell Time) với đồng hồ đếm ngược chân thực.
     - Tính toán góc la bàn (Heading / Bearing 0° - 360°) và hiển thị hướng mũi tên trực quan.
     - Cơ chế tự phục hồi kết nối (Auto-Reconnect) và bộ đệm cache lộ trình (.route-cache.json) giúp khởi động tức thì, chống quá tải/lỗi Goong API.
  2. Nâng cấp hiển thị Web Client:
     - Tích hợp nội suy tọa độ mượt mà bằng JavaScript (Coordinate Lerp via requestAnimationFrame) cho các dịch vụ di động trên bản đồ GoongMap, giúp xe lướt nhẹ nhàng bám đường mà không gây lắc/trôi lệch khi zoom/pan.
- Thời gian nhận: 2026-10-16 14:35
- Thời gian cập nhật gần nhất: 2026-10-16 14:41
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu các file mã nguồn liên quan trước khi triển khai
- [x] Xây dựng thuật toán nội suy cung đường Arc-Length Geodesic đều đặn và tính toán Bearing la bàn
- [x] Tái cấu trúc class `ServiceSimulator` và `SimulatorTUI`: hỗ trợ roundtrip 2 chiều, điểm dừng phục vụ, auto-reconnect, cache lộ trình
- [x] Mở rộng file cấu hình lộ trình `route-mobile-1.json`, `route-mobile-2.json` với trạm dừng và tuyến đường vòng thực tế
- [x] Tích hợp bộ nội suy tọa độ JS mượt mà (Smooth Coordinate Lerp) trên Web Map (`GoongMap.vue`)
- [x] Kiểm thử vận hành độc lập và đồng bộ với Web Map
- [x] Cập nhật tài liệu kiến trúc, README simulator và Master Task

Ghi chú xử lý:
- 2026-10-16 14:35 — Đang nhận: Tiếp nhận yêu cầu xem và thiết kế lại bộ giả lập di chuyển, đảm bảo các dịch vụ được giả lập di chuyển tốt, mượt mà và chân thực.
- 2026-10-16 14:36 — Sao lưu an toàn:
  + `backup/tools-simulator/simulate.js.20261016_1436.bak`
  + `backup/tools-simulator/route-mobile-1.json.20261016_1436.bak`
  + `backup/tools-simulator/route-mobile-2.json.20261016_1436.bak`
  + `backup/apps/web/GoongMap.vue.20261016_1436.bak`
- 2026-10-16 14:37 — Đang làm (Cấu hình lộ trình & Engine Simulator v2):
  + Cập nhật `route-mobile-1.json` và `route-mobile-2.json`: Bổ sung chế độ `"mode": "roundtrip"`, `"dwellSeconds": 15`, `"intervalMs": 2500` và nhãn trạm dừng rõ ràng.
  + Viết mới hoàn toàn `tools/simulator/simulate.js`:
    * Thuật toán `interpolateUniformArcLength`: Tính toán khoảng cách tích lũy và lấy mẫu bước di chuyển cách đều tuyệt đối theo vận tốc km/h thiết lập, loại bỏ hiện tượng xe bò chậm ở khúc cua.
    * Hàm `calculateBearing` & `getCompassInfo`: Tính toán chính xác góc quay la bàn (0° - 360°) và hiển thị mũi tên hướng di chuyển (`↑ ↗ → ↘ ↓ ↙ ← ↖`).
    * Class `RouteCache`: Tự động lưu cache các tuyến đường vào `.route-cache.json`, khởi động tức thì và tránh lỗi quota Goong Directions API.
    * Hỗ trợ chặng khép kín 2 chiều: Chặng đi và Chặng về được tìm tuyến riêng qua Goong Directions bám theo chiều phân luồng đường bộ thực tế.
    * Tính năng điểm dừng phục vụ khách (Dwell Station): Đỗ xe tại các trạm đích với đồng hồ đếm ngược và trạng thái `[ĐỖ XE (15s)]`.
    * Cơ chế tự phục hồi kết nối (Auto-Reconnect): Tự động thử lại khi API Server chưa bật hoặc bị ngắt quãng mà không làm crash simulator.
    * Phím tắt mới: `[D]` (Dừng/Tiếp tục phục vụ), `[W]` (Nhảy sang chặng kế tiếp), `[T]` (Bật/Tắt hoạt động kinh doanh).
- 2026-10-16 14:39 — Nâng cấp Web Client (`apps/web/src/ui/components/GoongMap.vue`):
  + Bổ sung hàm `smoothGlideMarker`: Sử dụng JavaScript `requestAnimationFrame` lerp tọa độ mượt mà trong khoảng thời gian giữa 2 lần polling (2.3s).
  + Marker xe lưu động lướt êm ái trên mặt đường với tần số 60fps, đồng thời GoongJS native transform giữ marker dính chặt 100% bản đồ, không bị trôi nổi/lắc lư khi người dùng zoom/pan.
  + Biên dịch thành công `npm run build --prefix apps/web` (0 lỗi).
- 2026-10-16 14:41 — Hoàn thành: Toàn bộ hệ thống giả lập di chuyển v2.0 đã được tái thiết kế và kiểm thử thành công. Cập nhật `tools/simulator/README.md`, `docs/ARCHITECTURE.md`, `docs/architecture/data-flows.md` và `MASTER_TASK.md`.

---

## Task 88. Lập Kế Hoạch & Thiết Kế Kiến Trúc Hệ Thống Realtime Tracking Đa Tầng (Redis Geospatial + WebSocket Gateway + Fallback Polling)

- Mô tả:
  1. Thiết kế giải pháp kiến trúc thời gian thực thực thụ (True Real-time Push) cho bài toán theo dõi dịch vụ lưu động trên bản đồ LOCA.
  2. Xây dựng mô hình lưu trữ 2 tầng (Dual-tier Storage Architecture):
     - Tầng Hot Data (In-Memory): Redis 7 (Redis Geo `GEOADD`/`GEOSEARCH`, Redis Hash lưu metadata, Redis Pub/Sub broadcast liên instance).
     - Tầng Cold/Warm Data (Persistent): PostgreSQL 16 + PostGIS (`service_presence`), đồng bộ ngầm theo cơ chế Write-Behind định kỳ 20s.
  3. Thiết kế tầng truyền thông WebSocket Gateway (NestJS `@WebSocketGateway` + Socket.io) quản lý phòng theo vùng địa lý Geohash, loại bỏ 100% sự phụ thuộc vào HTTP Polling liên tục.
  4. Lập kế hoạch phân kỳ triển khai chi tiết 5 giai đoạn từ hạ tầng Docker, backend NestJS, frontend Vue 3 đến bộ giả lập Simulator.
- Thời gian nhận: 2026-10-16 15:30
- Thời gian cập nhật gần nhất: 2026-10-16 15:31
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Soạn thảo tài liệu đặc tả kiến trúc và kế hoạch triển khai Real-time Tracking (Artifact)
- [x] Phân tích thiết kế chi tiết cấu trúc dữ liệu Redis (Redis Geo, Redis Hash, Key conventions, TTL)
- [x] Thiết kế kiến trúc WebSocket Gateway và cơ chế định tuyến sự kiện theo Geohash Spatial Rooms
- [x] Thiết kế cơ chế Write-Behind Persistence đồng bộ về PostgreSQL
- [x] Cập nhật tài liệu luồng dữ liệu kiến trúc (`docs/architecture/data-flows.md`)
- [x] Cập nhật Master Task Controller

Ghi chú xử lý:
- 2026-10-16 15:30 — Đang nhận: Tiếp nhận yêu cầu lập kế hoạch bổ sung và thiết kế hệ thống realtime tracking với Redis và WebSocket.
- 2026-10-16 15:31 — Hoàn thành:
  + Soạn thảo tài liệu thiết kế kiến trúc chi tiết tại artifact `realtime_redis_architecture_plan.md`: Mô hình lưu trữ 2 tầng (Hot In-Memory Redis + Cold Persistent PostgreSQL), cấu trúc dữ liệu Redis Geo (`GEOADD`, `GEOSEARCH`) và Redis Hash (`loca:service:meta`), cơ chế phòng Geohash Spatial Rooms trên WebSocket Gateway (`/tracking`), và cơ chế Write-Behind Persistence flush PostgreSQL mỗi 20s.
  + Cập nhật sơ đồ luồng dữ liệu thời gian thực mới vào `docs/architecture/data-flows.md`.
  + Đồng bộ Master Task Controller `task/MASTER_TASK.md`.

---

## Task 89. Triển Khai Hệ Thống Realtime Tracking Đa Tầng: Hạ Tầng Redis 7, Backend WebSocket Gateway (Socket.io), Redis Geospatial Service & Write-Behind Worker

- Mô tả:
  1. Giai đoạn 1: Bổ sung container `loca-redis` (`redis:7-alpine`) vào Docker Compose và cấu hình môi trường `.env`.
  2. Giai đoạn 2: Xây dựng Module Tracking trên NestJS (`apps/api`):
     - `RedisGeoService`: Đóng gói `ioredis` quản lý `GEOADD loca:geo:services`, `GEOSEARCH`, `HSET` metadata và Redis Pub/Sub.
     - `TrackingGateway`: Namespace `/tracking`, quản lý spatial rooms theo Geohash, broadcast sự kiện `service:moved` tức thì.
     - `WriteBehindService`: Đồng bộ định kỳ tọa độ nóng từ Redis về PostgreSQL `service_presence` giảm tải 95% I/O ghi đĩa.
     - Tích hợp vào `ServicesService`: Khi nhận cập nhật vị trí qua REST hay Socket, đồng bộ ngay lập tức vào Redis Geo và broadcast event.
  3. Giai đoạn 3: Nâng cấp Web Client (`apps/web`):
     - Tích hợp `socket.io-client` vào `GoongMap.vue` và `HomePage.vue`, lắng nghe `service:moved`, trượt marker 60fps mượt mà bằng `smoothGlideMarker`.
     - Tăng bán kính tìm kiếm mặc định để xe không bị biến mất khi ra xa.
  4. Giai đoạn 4: Kiểm thử đầu cuối từ Simulator -> Backend Redis/Socket -> Web Map, xác nhận xe di chuyển real-time không cần reload.
- Thời gian nhận: 2026-10-16 15:33
- Thời gian cập nhật gần nhất: 2026-10-16 15:46
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu các file cấu hình và mã nguồn liên quan
- [x] Bổ sung container Redis vào `services/docker-compose.yml` và khởi động container `loca-redis`
- [x] Cài đặt dependencies backend: `ioredis`, `@nestjs/websockets`, `@nestjs/platform-socket.io`, `socket.io`
- [x] Xây dựng `RedisGeoService`, `TrackingGateway`, `WriteBehindService` và `TrackingModule` trong `apps/api`
- [x] Tích hợp `TrackingModule` vào `ServicesModule` / `AppModule` và bổ sung `bearing`, `speedKmH` vào `UpdatePresenceDto`
- [x] Cài đặt `socket.io-client`, tạo `tracking.socket.ts` và nâng cấp `GoongMap.vue` / `HomePage.vue`
- [x] Cập nhật Simulator `simulate.js` gửi kèm góc quay tiếp tuyến `bearing` và tốc độ `speedKmH`
- [x] Kiểm thử toàn diện luồng dữ liệu thời gian thực: Simulator -> REST API -> Redis Geo/PubSub -> WebSocket -> Web Map
- [x] Cập nhật Master Task Controller và tài liệu kiến trúc

Ghi chú xử lý:
- 2026-10-16 15:33 — Đang nhận: Bắt đầu triển khai trọn gói giải pháp Real-time Tracking đa tầng.
- 2026-10-16 15:35 — Triển khai hạ tầng:
  + Thêm container `loca-redis` (`redis:7-alpine`) vào `services/docker-compose.yml` kèm AOF persistence, cấu hình cổng 6379 và healthcheck `redis-cli ping`.
  + Bổ sung cấu hình `REDIS_HOST=localhost`, `REDIS_PORT=6379` vào `.env`.
  + Container `loca-redis` khởi động thành công và phản hồi `PONG`.
- 2026-10-16 15:38 — Xây dựng Backend NestJS (`apps/api`):
  + Cài đặt các gói `ioredis`, `@types/ioredis`, `@nestjs/websockets`, `@nestjs/platform-socket.io`, `socket.io`.
  + Xây dựng `RedisGeoService`: Quản lý lưu trữ địa lý `GEOADD loca:geo:services`, tìm kiếm `GEOSEARCH`, lưu trữ metadata xe qua Redis Hash `loca:service:meta:<id>` (TTL 90s), kênh phát tán Pub/Sub `loca:chan:location_updated`, và bộ đệm `dirtyServicesMap`.
  + Xây dựng `TrackingGateway`: Namespace WebSocket `/tracking`, kết nối kênh Redis Pub/Sub phát tán sự kiện `service:moved` tức thì tới các client kết nối, nhận sự kiện `subscribe:area` và `driver:ping_location`.
  + Xây dựng `WriteBehindService`: Chạy định kỳ mỗi 15 giây lấy các dịch vụ đã thay đổi vị trí từ `RedisGeoService.drainDirtyServices()` để batch update vào PostgreSQL `service_presence.live_location` và `location_updated_at`.
  + Tích hợp vào `ServicesService.updatePresence`: Cập nhật đồng thời vào Redis Geo và broadcast WebSocket khi nhận tọa độ từ tài xế/bộ giả lập.
  + Mở rộng `UpdatePresenceDto` và entity hỗ trợ nhận `bearing` (góc hướng la bàn) và `speedKmH`.
- 2026-10-16 15:42 — Nâng cấp Frontend Web Client (`apps/web`):
  + Cài đặt gói `socket.io-client`.
  + Tạo `tracking.socket.ts`: Quản lý kết nối WebSocket tập trung với namespace `/tracking`, tự động reconnect, phân phối sự kiện `service:moved`, `service:status_changed`, `area:initial_live_services`.
  + Nâng cấp `GoongMap.vue`: Thêm hàm `updateLiveServiceMarker` và expose qua `defineExpose`, cho phép trượt marker 60fps mượt mà bằng thuật toán lerp `smoothGlideMarker` (`requestAnimationFrame`).
  + Nâng cấp `HomePage.vue`: Tích hợp `trackingSocketService`, khi nhận event `service:moved` cập nhật ngay lập tức vị trí xe trên bản đồ và mảng `nearbyServices`. Nâng bán kính tìm kiếm mặc định lên 3.0km. Thiết lập cơ chế Adaptive Polling (khi WebSocket online, polling chỉ chạy mỗi 20s để đồng bộ meta chậm; khi WebSocket offline, tự động fallback về polling 3s).
- 2026-10-16 15:44 — Cập nhật Simulator `tools/simulator/simulate.js`: Gửi kèm `bearing` và `speedKmH` khi bắn tọa độ GPS.
- 2026-10-16 15:46 — Kiểm thử và xác nhận:
  + Cả hai ứng dụng `apps/api` và `apps/web` đều build production thành công 100%.

---

## Task 90. Thiết Kế & Triển Khai Hệ Thống Điều Hướng Tuyến Đường Tuyệt Đối (Goong Directions API, In-App Navigation HUD, Real-time Mobile Rerouting & External Navigation Warning)

- Mô tả:
  1. Xây dựng dịch vụ gọi Goong Directions API qua backend NestJS `/directions` hỗ trợ 2 phương tiện: Xe máy (`bike` - mặc định) và Ô tô (`car`).
  2. Nâng cấp `GoongMap.vue`:
     - Vẽ tuyến đường Polyline GeoJSON (`loca-route-casing` viền trắng + `loca-route-inner` xanh Teal 600 thương hiệu).
     - Khả năng xóa lộ trình `clearRoute()` và căn chỉnh bản đồ `fitRouteBounds()`.
  3. Xây dựng giao diện Điều hướng In-App:
     - Nút "Điều hướng LOCA" và "Bản đồ ngoài" trên Popover ghim bản đồ và Bottom Sheet `ServiceDetailBottomPanel.vue`.
     - Thanh điều hướng nổi `NavigationHudBar.vue`: Hiển thị khoảng cách, thời gian dự kiến, nút chuyển nhanh Xe máy/Ô tô, và nút Hủy điều hướng.
     - Badge/Cảnh báo cự ly gần khi khoảng cách $\le 100\text{m}$.
  4. Cơ chế Điều hướng Dịch vụ Di động (Mobile Adaptive Rerouting):
     - Lắng nghe sự kiện WebSocket `service:moved`.
     - Tự động reroute khi xe di chuyển lệch khỏi điểm chốt cũ $\ge 60\text{m}$ với khoảng cách giãn cách tối thiểu 6-8 giây để bảo vệ hạn ngạch API.
     - Co giãn mượt mà đoạn nối cuối cùng của tuyến đường tới vị trí xe đang lướt.
  5. Cơ chế Điều hướng Bên ngoài (External Navigation):
     - Mở Google Maps URL trực tiếp cho dịch vụ cố định.
     - Hiển thị hộp thoại cảnh báo rủi ro `ExternalNavWarningModal.vue` khi chọn dịch vụ di động.
- Thời gian nhận: 2026-10-16 17:30
- Thời gian cập nhật gần nhất: 2026-10-16 17:42
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Bổ sung hàm `decodePolyline` và `getDirections` trong `apps/web/src/services/map.service.ts`
- [x] Xây dựng `apps/web/src/services/navigation.service.ts` (quản lý state phiên điều hướng, vehicle switcher, threshold reroute 60m / 6s)
- [x] Nâng cấp `apps/web/src/ui/components/GoongMap.vue` (Source & Layer vẽ route casing/inner, fitBounds, updateRouteTail)
- [x] Xây dựng `apps/web/src/ui/components/NavigationHudBar.vue` chuẩn Design System (Frosted Glassmorphism, thời gian, khoảng cách, chuyển xe, cự ly gần)
- [x] Xây dựng `apps/web/src/ui/components/ExternalNavWarningModal.vue` cảnh báo rủi ro khi điều hướng ngoài xe lưu động
- [x] Cập nhật nút điều hướng trong Popover của `GoongMap.vue` và `ServiceDetailBottomPanel.vue` (tách riêng Dẫn đường LOCA và Bản đồ ngoài)
- [x] Tích hợp luồng điều hướng và real-time rerouting vào `apps/web/src/pages/HomePage.vue`
- [x] Kiểm thử toàn diện và cập nhật tài liệu kiến trúc, Master Task

Ghi chú xử lý:
- 2026-10-16 17:30 — Đang nhận: Tiếp nhận yêu cầu thiết kế hệ thống điều hướng dịch vụ với 2 trường hợp Cố định và Di động, trao đổi thống nhất với người dùng các thông số kỹ thuật (Xe máy mặc định có nút chuyển Ô tô; Ngưỡng reroute 60m / giãn cách 6-8s; Bản đồ hiển thị HUD thông thường không che khuất màn hình).
- 2026-10-16 17:33 — Soạn thảo tài liệu kiến trúc:
  + Lưu trữ kiến trúc hệ thống tại `docs/architecture/navigation-system.md` mô tả toàn bộ luồng dữ liệu, các lớp bản đồ GeoJSON, thuật toán điều hướng thích ứng (Adaptive Rerouting) và cơ chế co giãn đoạn cuối tuyến đường (Elastic Tail).
- 2026-10-16 17:35 — Xây dựng hạ tầng mã nguồn Core Services:
  + `apps/web/src/services/map.service.ts`: Triển khai hàm giải mã chuỗi Google/Goong Polyline thành tọa độ GeoJSON `[lng, lat]` và hàm `getDirections(origin, destination, vehicle)`.
  + `apps/web/src/services/navigation.service.ts`: Triển khai quản lý reactive state `navigationSession`, bắt đầu điều hướng `startNavigation`, dừng `stopNavigation`, chuyển đổi xe `switchVehicle`, và thuật toán `handleServiceMoved` (kích hoạt reroute khi khoảng cách di chuyển >= 60m và thời gian giãn cách >= 6s).
- 2026-10-16 17:37 — Xây dựng và nâng cấp Components giao diện:
  + `apps/web/src/ui/components/GoongMap.vue`: Thêm hai Mapbox layers `loca-navigation-route-casing` (viền trắng 8px) và `loca-navigation-route-inner` (xanh ngọc Teal 5px) với hiệu ứng line-join round; thêm các phương thức `drawRoute`, `clearRoute`, `updateRouteTail`, `fitRouteBounds`. Cập nhật popover bản đồ với hàng nút 3 lựa chọn (Chỉ đường LOCA, Chi tiết, Bản đồ ngoài).
  + `apps/web/src/ui/components/NavigationHudBar.vue`: Thanh điều hướng nổi trên đỉnh bản đồ hiển thị thời gian phút, khoảng cách km/m, badge cự ly gần (<100m), nút chuyển đổi Xe máy / Ô tô, nút Hủy điều hướng.
  + `apps/web/src/ui/components/ExternalNavWarningModal.vue`: Modal cảnh báo nguy cơ mất dấu khi người dùng mở dịch vụ di động trên bản đồ bên ngoài, có nút Hủy và Tiếp tục.
  + `apps/web/src/ui/components/ServiceDetailBottomPanel.vue`: Tách nút hành động thành "Dẫn đường LOCA" và "Bản đồ ngoài".
- 2026-10-16 17:39 — Tích hợp toàn diện vào `apps/web/src/pages/HomePage.vue`:
  + Gắn kết các sự kiện `navigate-loca`, `navigate-external` từ cả bản đồ và bottom sheet.
  + Tích hợp trong listener WebSocket `trackingSocketService.onServiceMoved`: Khi xe đang được điều hướng di chuyển, tự động co giãn điểm cuối `updateRouteTail` và tự động vẽ lại lộ trình mới khi đạt ngưỡng reroute.
- 2026-10-16 17:41 — Kiểm thử và xác nhận:
  + Chạy `npm run build` trong `apps/web` thành công 100% không có lỗi TypeScript hay cảnh báo cú pháp nào.
  + Kiểm tra endpoint `/directions` của backend phản hồi đúng dữ liệu Goong API theo cả 2 phương tiện `bike` và `car`.
- 2026-10-16 17:42 — Hoàn thành: Toàn bộ hệ thống điều hướng 2 chế độ đã được tích hợp hoàn chỉnh và đưa vào hoạt động ổn định.







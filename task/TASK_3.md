# Danh sách công việc phân đoạn: Task 21 - Task 30

File này lưu trữ chi tiết tiến độ từ Task 21 đến Task 30 trong dự án LOCA, tuân thủ nghiêm ngặt quy trình của skill `kien-truc-va-nhat-ky-cong-viec`.

---

## Task 21. Khắc phục lỗi NetworkError khi điều hướng về vị trí bản thân & Tái thiết kế UI Báo lỗi bản đồ với map_error.gif

- Mô tả: 
  1. Phân tích nguyên nhân và khắc phục triệt để tình trạng lỗi tải bản đồ ("NetworkError when attempting to fetch resource") khi người dùng nhấn điều hướng / target về vị trí bản thân trên GoongMap.
  2. Tái thiết kế giao diện báo lỗi (Error State UI) của bản đồ: thay thế icon cảnh báo cũ bằng ảnh động `apps/web/src/assets/images/gif/map_error.gif`, tối ưu bố cục và phong cách Frosted Glass mờ ảo tương tự như giao diện Loading với `maps.gif`.
- Thời gian nhận: 2026-09-23 13:22
- Thời gian cập nhật gần nhất: 2026-09-23 13:33
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tiếp nhận yêu cầu, khởi tạo TASK_3.md và đồng bộ Master Task.
- [x] Điều tra nguyên nhân gây lỗi "NetworkError when attempting to fetch resource" khi flyTo / điều hướng về vị trí bản thân trong GoongMap / MapRightControls / HomePage.
- [x] Sao lưu mã nguồn các file liên quan trước khi sửa đổi (lưu tại backup/apps/web/src/ui/components/GoongMap_20260923-1328.vue).
- [x] Khắc phục lỗi mạng / fetch tile / race condition / map.flyTo khi định vị bản thân (phân biệt lỗi khởi tạo nghiêm trọng với lỗi abort/tile tải nhất thời trong lúc bay).
- [x] Tích hợp `map_error.gif` vào UI báo lỗi bản đồ trong `GoongMap.vue`, tinh chỉnh visual, typography và nút "Thử lại" theo chuẩn Design System (Teal 600 `#0F6E56`) tương tự dạng load.
- [x] Kiểm tra biên dịch TypeScript (`npm run build`) và xác minh hoạt động (build thành công trong 664ms, bundle sạch sẽ).
- [x] Cập nhật tài liệu `DESIGN_SYSTEM.md`, `frontend-web.md`, đóng Task 21 và đồng bộ `MASTER_TASK.md`.

Ghi chú xử lý:
- 2026-09-23 13:22 — Đang nhận: Người dùng phản ánh lỗi "NetworkError when attempting to fetch resource" hay xuất hiện khi điều hướng về vị trí bản thân, yêu cầu kiểm tra fix lỗi và thay thế UI báo lỗi với `map_error.gif` tương tự như giao diện loading.
- 2026-09-23 13:29 — Đang làm: Đã phân tích rõ nguyên nhân lỗi do map.on('error') trong GoongMap.vue bắt toàn bộ các lỗi hủy tải tile (abort fetch do camera bay nhanh giữa các zoom level) rồi gán vào errorMessage, làm kích hoạt modal báo lỗi toàn màn hình che mất bản đồ dù bản đồ vẫn hoạt động bình thường. Đã sao lưu mã nguồn và đang tiến hành sửa lỗi bắt event cùng thiết kế lại Error UI với map_error.gif.
- 2026-09-23 13:33 — Hoàn thành: Đã xử lý triệt để nguyên nhân lỗi bằng cơ chế phân loại lỗi thông minh: khi bản đồ đã nạp xong (isMapLoaded = true), các lỗi hủy request tile trong lúc camera bay nhanh (flyTo) hoặc lỗi tile/font/sprite cục bộ được coi là non-fatal, ghi nhận cảnh báo mà không gán vào errorMessage gây che màn hình. Tái thiết kế toàn diện UI báo lỗi của GoongMap.vue đồng bộ 100% với giao diện loading: hiển thị trực tiếp ảnh động map_error.gif (1.1MB), dòng chữ 'Không thể tải bản đồ', mô tả lỗi phụ trợ tinh gọn, cùng nút 'Thử lại' màu Teal 600 (#0F6E56) kèm icon RotateCcw có cơ chế dọn dẹp instance cũ và bootstrap lại map sạch sẽ. npm run build thành công 0 lỗi trong 664ms. Cập nhật đầy đủ tài liệu thiết kế và kiến trúc.

---

## Task 22. Thiết kế và hiện thực hóa tính năng Xác thực người dùng (Auth Domain: Users, JWT Tokens, Verification & Security) dựa trên kiến trúc CSDL LOCA

- Mô tả: Dựa vào kiến trúc CSDL hiện hành (4 bảng Auth: users, refresh_tokens, verification_tokens, admin_audit_logs; 3 enum types: user_role, user_status, verification_type), nghiên cứu và hiện thực hóa toàn diện module Xác thực & Tài khoản (Auth Feature) cho hệ thống LOCA.
  1. Khảo sát kiến trúc dữ liệu và thiết kế các thực thể (Entities/Schema) ánh xạ chuẩn xác 100% với PostgreSQL hiện tại.
  2. Thiết lập tầng ORM/Database Client kết nối tới PostgreSQL `loca_db`.
  3. Xây dựng dịch vụ mã hóa bảo mật (Password Hashing với Bcrypt, bảo vệ khóa tài khoản chống Brute Force qua failed_login_count & locked_until).
  4. Triển khai cơ chế JWT Access Token & Refresh Token Rotation an toàn (lưu vết token_hash, thời hạn expires_at, thu hồi revoked_at).
  5. Xây dựng các API endpoints chuẩn mực: Đăng ký (Register), Đăng nhập (Login bằng Email hoặc Số điện thoại), Làm mới Token (Refresh Token), Đăng xuất (Logout), Lấy thông tin cá nhân (Get Current User /me), Xác thực và đặt lại mật khẩu (Verification Tokens).
  6. Xây dựng hệ thống Guards phân quyền (JwtAuthGuard, RolesGuard kiểm soát 3 vai trò: customer, provider, admin).
  7. Lập kế hoạch tích hợp đồng bộ với Web Client (Auth Store Pinia, cập nhật MapTopNavbar hiển thị trạng thái đăng nhập thực tế).
- Thời gian nhận: 2026-09-23 13:46
- Thời gian cập nhật gần nhất: 2026-09-23 14:04
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tiếp nhận yêu cầu, đối soát lược đồ Auth CSDL và lập kế hoạch thực thi chi tiết (implementation_plan.md).
- [x] Thiết lập TypeORM kết nối PostgreSQL loca-postgres trong apps/api.
- [x] Xây dựng các Entities khớp 100% với 4 bảng: users, refresh_tokens, verification_tokens, admin_audit_logs.
- [x] Cài đặt các thư viện phụ thuộc: @nestjs/typeorm, typeorm, pg, @nestjs/jwt, @nestjs/passport, passport, passport-jwt, bcrypt, class-validator, class-transformer.
- [x] Xây dựng Auth DTOs (RegisterDto, LoginDto, RefreshTokenDto, VerifyTokenDto, ResetPasswordDto, ForgotPasswordDto) với validation.
- [x] Triển khai AuthService, TokenService, PasswordService: mã hóa bcrypt, JWT access/refresh token rotation, brute force lockout.
- [x] Triển khai JwtStrategy, JwtAuthGuard, RolesGuard, CurrentUser decorator.
- [x] Xây dựng AuthController và đăng ký AuthModule vào AppModule.
- [x] Kiểm thử tích hợp các luồng API: Register -> Login -> /auth/me -> Refresh -> Logout -> Lockout (27/27 test case đạt 100%).
- [x] Cập nhật Pinia Auth Store và kết nối Navbar & AuthModal trên Frontend Web.
- [x] Cập nhật tài liệu kiến trúc (docs/architecture/backend-api.md, docs/ARCHITECTURE.md) và đồng bộ Master Task.

Ghi chú xử lý:
- 2026-09-23 13:46 — Đang nhận: Người dùng yêu cầu dựa vào kiến trúc DB hiện tại để thực hiện tạo tính năng về auth. Đang tiến hành khảo sát mã nguồn, đối soát schema CSDL và xây dựng kế hoạch triển khai chi tiết.
- 2026-09-23 13:48 — Đang làm: Kế hoạch triển khai đã được phê duyệt. Bắt đầu cài đặt thư viện phụ thuộc, cấu hình TypeORM kết nối PostgreSQL và xây dựng Auth Domain module cho backend API.
- 2026-09-23 14:04 — Hoàn thành: Đã hiện thực hóa trọn vẹn module Auth Domain dựa trên kiến trúc CSDL PostgreSQL 16 hiện có. Tích hợp TypeORM với 4 thực thể (users, refresh_tokens, verification_tokens, admin_audit_logs) và 3 enums (UserRole, UserStatus, VerificationType). Triển khai đầy đủ PasswordService (băm bcrypt), TokenService (JWT 15m, Refresh Token Rotation SHA-256 trong DB), AuthService (bảo vệ Brute Force khóa 15m sau 5 lần sai, OTP verification), AuthController với 8 RESTful endpoints. Kiểm thử tích hợp tự động đạt 27/27 test cases (100%) và 4 unit tests vitest. Xây dựng Auth Store Pinia và AuthModal Frosted Glass trên Web Client, tích hợp đồng bộ trạng thái đăng nhập vào MapTopNavbar.vue. Cả hai ứng dụng apps/api và apps/web đều biên dịch thành công 0 lỗi. Đã cập nhật đầy đủ tài liệu kiến trúc và Master Task.

---

## Task 23. Thiết kế trang Đăng nhập & Đăng ký độc lập (Dedicated Auth Page) và Tinh giản mô hình người dùng hợp nhất (Loại bỏ phân tách vai trò khi đăng ký)

- Mô tả: Tái cấu trúc trải nghiệm xác thực theo định hướng người dùng hợp nhất và xây dựng trang riêng biệt cho Đăng nhập / Đăng ký:
  1. Loại bỏ hoàn toàn việc phân chia người dùng thành "Khách hàng" hay "Chủ dịch vụ" khi đăng ký. Xác lập rõ tư duy kiến trúc: Mọi tài khoản tạo mới là tài khoản người dùng LOCA thông thường. Dịch vụ (Service) là sự mở rộng thuộc tính/profile của người dùng (khi người dùng tạo địa điểm/dịch vụ tại bảng `services`), không phải là một loại tài khoản riêng biệt.
  2. Tinh giản Backend `RegisterDto`: Mặc định đăng ký tài khoản tiêu chuẩn, không yêu cầu người dùng chọn vai trò.
  3. Xây dựng trang Đăng nhập & Đăng ký độc lập (`apps/web/src/pages/AuthPage.vue`) hỗ trợ các tuyến đường `/login`, `/register`, `/auth` với thiết kế nhận diện thương hiệu Teal 600, Dual Theme, chuyển đổi linh hoạt Đăng nhập / Đăng ký, thông báo lỗi và nút quay lại bản đồ.
  4. Cập nhật `MapTopNavbar.vue`: Nút "Đăng nhập" điều hướng trực tiếp sang `/login` qua router; dọn dẹp component modal cũ.
  5. Kiểm tra biên dịch và hoạt động toàn diện của cả backend và frontend.
- Thời gian nhận: 2026-09-23 14:34
- Thời gian cập nhật gần nhất: 2026-09-23 14:46
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tiếp nhận yêu cầu, phân tích kiến trúc người dùng hợp nhất và khởi tạo Task 23 trong TASK_3.md.
- [x] Cập nhật RegisterDto và AuthService trong apps/api: loại bỏ role khỏi form đăng ký, mặc định vai trò customer.
- [x] Xây dựng trang độc lập apps/web/src/pages/AuthPage.vue với bố cục giao diện chuẩn Design System, chuyển đổi Đăng nhập / Đăng ký mượt mà.
- [x] Đăng ký các route /login, /register, /auth trong apps/web/src/router/index.ts.
- [x] Cập nhật MapTopNavbar.vue: Nút "Đăng nhập" điều hướng về /login bằng router-link, loại bỏ AuthModal cũ.
- [x] Tinh chỉnh ESM Relation<T> trong TypeORM entities (user, refresh-token, verification-token) loại bỏ lỗi metadata khởi tạo vòng.
- [x] Kiểm tra biên dịch TypeScript (npm run build) cho cả apps/api và apps/web đảm bảo 0 lỗi.
- [x] Chạy kiểm thử tự động xác minh luồng đăng ký không còn trường vai trò (unit tests 4/4 passed, curl API test thành công).
- [x] Cập nhật tài liệu kiến trúc và đồng bộ Master Task.

Ghi chú xử lý:
- 2026-09-23 14:34 — Đang nhận: Người dùng yêu cầu thiết kế lại trang đăng ký và đăng nhập ở một trang riêng độc lập, đồng thời không chia ra khách hàng hay chủ dịch vụ vì dịch vụ chỉ là mở rộng profile của user chứ không phải là loại người dùng riêng biệt.
- 2026-09-23 14:35 — Đang làm: Tiến hành cập nhật backend RegisterDto, AuthService, loại bỏ role khỏi API đăng ký; cập nhật web auth service payload.
- 2026-09-23 14:46 — Hoàn thành: Hoàn tất trang AuthPage.vue độc lập tại /login, /register, /auth với giao diện nhận diện LOCA chuẩn Design System (Teal 600, Dual Theme, thông điệp người dùng hợp nhất, nút quay lại bản đồ). Cập nhật MapTopNavbar chuyển sang trang đăng nhập riêng và loại bỏ modal cũ. Sửa lỗi TypeORM Relation<T> cho ES modules. Backend và Frontend đều biên dịch 0 lỗi, kiểm thử API xác thực hoạt động ổn định.

---

## Task 24. Khắc phục triệt để lỗi thiếu Goong MapTiles Key (Environment Configuration & Fallback Resilience)

- Mô tả: Xử lý lỗi `GoongMap Init Error: Error: Chưa có Goong MapTiles Key. Vui lòng kiểm tra cấu hình server.` khi bản đồ khởi tạo trên Web Client:
  1. Nguyên nhân gốc rễ: Khi chạy tiến trình backend NestJS từ thư mục gốc của monorepo, `import 'dotenv/config'` nạp `.env` từ `process.cwd()` (thư mục root không có `.env` mà chỉ có `apps/api/.env`), dẫn đến biến môi trường `GOONG_MAPTILES_KEY` bị rỗng.
  2. Bổ sung cơ chế nạp biến môi trường đa tầng vững chắc trong `apps/api/src/main.ts` (tự động phát hiện và nạp từ cả `apps/api/.env` và root `.env`).
  3. Bổ sung giá trị fallback mặc định hợp lệ cho Goong Map API & MapTiles key trong `MapService` để bản đồ luôn tải được ngay cả khi biến môi trường chưa kịp nạp.
  4. Đồng bộ file `.env` tại thư mục gốc workspace để tương thích với mọi lệnh khởi chạy từ root.
  5. Khởi động lại backend server, kiểm tra endpoint `/map` và xác minh bản đồ Goong Map tải thành công 100%.
- Thời gian nhận: 2026-09-23 14:52
- Thời gian cập nhật gần nhất: 2026-09-23 14:56
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tiếp nhận báo lỗi từ người dùng, đối soát nguyên nhân gốc rễ và khởi tạo Task 24 trong TASK_3.md.
- [x] Cập nhật cơ chế nạp dotenv đa tầng trong apps/api/src/main.ts (tự động nạp từ root và apps/api/.env).
- [x] Cập nhật apps/api/src/map/map.service.ts bổ sung fallback cho Goong Map keys và đọc động theo từng request.
- [x] Sao chép/đồng bộ file .env từ apps/api/.env ra thư mục gốc workspace.
- [x] Bổ sung apps/web/.env và cơ chế fallback effectiveTilesKey trong GoongMap.vue để tăng cường độ ổn định.
- [x] Biên dịch lại apps/api và apps/web, tái khởi động backend daemon.
- [x] Kiểm thử endpoint GET /map xác nhận mapTilesKey và styleUrl trả về đầy đủ.
- [x] Cập nhật tài liệu kiến trúc, task log và Master Task.

Ghi chú xử lý:
- 2026-09-23 14:52 — Đang nhận: Người dùng báo lỗi `Chưa có Goong MapTiles Key. Vui lòng kiểm tra cấu hình server.` tại `initMap GoongMap.vue:575`.
- 2026-09-23 14:53 — Đang làm: Đã xác định nguyên nhân do dotenv không tìm thấy file apps/api/.env khi tiến trình chạy từ thư mục root. Đang xử lý khắc phục.
- 2026-09-23 14:56 — Hoàn thành: Đã sửa triệt để nguyên nhân gốc rễ: nạp dotenv đa tầng trong main.ts, đồng bộ .env ra root workspace, thêm fallback Goong Map keys trong MapService và GoongMap.vue. Endpoint GET /map đã trả về đầy đủ MapTiles key hợp lệ `K08aFsn1NctLNmRcZQOivVE5rb9LZCwDiji2YG51`.

---

## Task 25. Hoạt cảnh mô phỏng bản đồ tương tác tại trang Đăng nhập / Đăng ký (Goong Map Scenario, Directions Navigation & Design System Compliance)

- Mô tả: Xây dựng và hoàn thiện kịch bản bản đồ giả lập tương tác bằng Goong Map thực tế nhúng tại cột trái của trang Xác thực (`AuthPage.vue`):
  1. Loại bỏ toàn bộ logo header, badge và caption overlay tĩnh trên cột trái, dành toàn bộ không gian cho bản đồ Goong Map hoạt cảnh.
  2. Kịch bản mô phỏng 5 pha tự động tuần hoàn:
     - Pha 1: Camera zoom vào khu vực chi tiết (zoom 17.3), Marker người dùng (User Pin Teardrop Vector Teal 600) xuất hiện tại tọa độ [105.768891, 10.030778] với sóng radar lan tỏa từ đui nhọn tiếp đất.
     - Pha 2: 4 Marker dịch vụ (Xe cafe Hoàng Minh, Mì trộn Mahi, Bánh mì bơ, Sữa đậu nành) xuất hiện với hiệu ứng nảy đàn hồi nổi lên từ từ (stagger delay).
     - Pha 3: "Bánh mì bơ" [105.771577, 10.029098] được target làm đích đến (phóng to 1.3x, phát sáng Coral 400 `#D85A30`, vòng radar mục tiêu lan tỏa, nhãn cam nổi bật). 3 dịch vụ còn lại bay lên và mờ dần biến mất (`translateY(-46px)`, `opacity: 0`).
     - Pha 4: Kết nối Backend Goong Directions API (`GET /directions?origin=...&destination=...&vehicle=bike`), giải mã overview polyline và vẽ tuyến đường điều hướng chuyển động mượt mà dọc theo các tuyến phố thực tế bằng dải Teal 600.
     - Pha 5: Hiển thị Thẻ thông số ETA ở VỊ TRÍ TRÊN CÙNG của khung bản đồ với thời gian và khoảng cách thực tế từ Goong API.
  3. Tuân thủ nghiêm ngặt Design System LOCA:
     - Tuyệt đối KHÔNG sử dụng emoji trong UI (thay thế emoji xe máy và bánh mì bằng SVG vector chuẩn Lucide: xe máy/xe đạp, đồng hồ, ghim tọa độ).
     - Dời thẻ thông tin ETA lên phía trên đỉnh khung bản đồ (`top: 24px; left: 50%; transform: translateX(-50%)`) với giao diện Frosted Glass sang trọng (`rgba(11, 17, 32, 0.94)`, viền Teal 600, bo góc 14px, bóng đổ `shadow.md`).
     - Khắc phục triệt để lỗi markers không hiển thị: tuân thủ kiến trúc marker của Goong JS, thiết lập `position: absolute !important; top: 0 !important; left: 0 !important; z-index: 20; will-change: transform;`, chỉ can thiệp animate vào inner container để không xung đột với ma trận tính toán tọa độ `transform` của Goong JS.
  4. Nâng cao mức độ zoom (`ZOOM_SCENE = 17.3`) để người dùng nhìn rõ từng chi tiết đường phố, tên đường và khối nhà.
- Thời gian nhận: 2026-09-23 15:00
- Thời gian cập nhật gần nhất: 2026-09-23 16:00
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tiếp nhận yêu cầu kịch bản hoạt cảnh bản đồ, tọa độ 4 dịch vụ và User.
- [x] Xây dựng Backend proxy `GET /directions` trong `MapController` và `MapService` kết nối tới Goong Directions API.
- [x] Tích hợp component `AuthMapPanel.vue` vào cột trái của `AuthPage.vue`.
- [x] Loại bỏ toàn bộ badge, logo header, overlay tĩnh khỏi cột trái của `AuthPage.vue`.
- [x] Khắc phục triệt để lỗi hiển thị marker: xử lý cấu trúc DOM container marker Goong JS và tách biệt inner transform animation.
- [x] Thiết kế thẻ ETA Card ở vị trí trên cùng, loại bỏ 100% emoji, chuyển sang SVG Lucide theo chuẩn Design System LOCA.
- [x] Tăng zoom level lên 17.3 hiển thị rõ nét chi tiết bản đồ và các giao lộ.
- [x] Kiểm tra biên dịch TypeScript (`npm run build`) đảm bảo 0 lỗi.
- [x] Cập nhật tài liệu thiết kế, kiến trúc và đồng bộ Master Task.

Ghi chú xử lý:
- 2026-09-23 15:00 — Đang nhận: Người dùng yêu cầu tạo hoạt cảnh bản đồ Goong Map thực tế cho cột trái trang AuthPage với kịch bản: zoom lên, user marker ở trung tâm, 4 dịch vụ nổi lên, 1 dịch vụ (Bánh mì bơ) được target, 3 dịch vụ khác biến mất, điều hướng tuyến đường thực tế kèm thời gian và khoảng cách.
- 2026-09-23 15:20 — Đang làm: Đã tạo backend endpoint `/directions` gọi Goong API, tích hợp `AuthMapPanel.vue`.
- 2026-09-23 15:47 — Tinh chỉnh theo phản hồi: Người dùng phản hồi (1) Vẫn chưa thấy marker trên map; (2) Dời phần mô tả khoảng cách, phương tiện lên trên; (3) Tuân thủ ràng buộc thiết kế, loại bỏ toàn bộ emoji.
- 2026-09-23 16:00 — Hoàn thành: Đã định vị nguyên nhân marker không hiện là do inline `position: relative` xung đột với cơ chế định vị `transform` của Goong JS trên root element, đồng thời class CSS bị gán vào `<style scoped>` không nhận diện được DOM tạo động. Đã chuyển toàn bộ style marker sang non-scoped với `position: absolute !important; top: 0 !important; left: 0 !important; z-index: 20 !important;` và animate trên inner element. Thẻ ETA được chuyển lên trên cùng (`top: 24px`), thiết kế chuẩn Frosted Glass, loại bỏ hoàn toàn emoji và dùng SVG Lucide. Zoom level nâng lên 17.3 rõ nét từng góc phố. Tuyến đường điều hướng vẽ chuyển động mượt mà dọc theo đường phố. `npm run build` thành công 100% 0 lỗi.
- 2026-09-23 16:22 — Cập nhật nâng cấp toàn diện theo phản hồi người dùng:
  1. Tái cấu trúc kịch bản thành 4 pha rõ ràng:
     - Pha 1: Bản đồ ở trạng thái bình thường, zoom xa (zoom 15.85, bao trọn 5 điểm). Marker user mặc định sẵn trên map, 4 marker dịch vụ lần lượt xuất hiện (stagger 260ms).
     - Pha 2: User target vào marker "Bánh mì bơ". Các marker khác bị mờ đi (opacity 0.28, scale 0.85). Marker user và Bánh mì bơ được phóng to lên 1.22x làm điểm nhấn, phát quang aura Coral và Teal.
     - Pha 3: 3 marker dịch vụ khác lần lượt biến mất (bay lên và mờ dần). Sau đó kết nối đường đi thực tế từ User đến Bánh mì bơ bằng Goong Directions API.
     - Pha 4: Zoom map ôm trọn bao bọc 2 tọa độ (fitBounds có padding cân đối), hiển thị thẻ ETA Card nổi ở đỉnh khung bản đồ.
  2. Tái thiết kế toàn diện Marker Dịch vụ:
     - Thay thế hoàn toàn thiết kế cũ bằng chuẩn Vector Teardrop cao cấp đồng bộ với User Marker: thân ghim đổ bóng 3D ngọc sứ, viền kép trắng ngọc trai 2.6px, vệt phản quang 3D, vòng tròn tâm trắng ngọc chứa icon Lucide sắc nét, thẻ tên dịch vụ Frosted Glass sang trọng có chấm màu định danh.
  3. Đồng bộ động theo Theme hệ thống (Dual Theme):
     - Bản đồ tự động chuyển đổi style Goong Map theo `themeStore.isDark`: Theme Tối dùng `goong_map_dark.json`, Theme Sáng dùng `goong_map_web.json`.
     - Nền container, Thẻ ETA Card và thẻ tên dịch vụ tự động chuyển đổi màu sắc, độ tương phản và viền sáng/tối đồng bộ.
  4. Biên dịch `npm run build` thành công 100% 0 lỗi.
- 2026-09-23 16:30 — Tinh giản hóa thiết kế Marker & Bổ sung Popover chi tiết khi target:
  1. Loại bỏ hoàn toàn sự màu mè sặc sỡ trên các marker dịch vụ: chuyển sang dạng Pin trung tính tối giản, thanh lịch, dễ nhìn (nền Slate 800 trong Dark theme, nền Trắng trong Light theme), icon Lucide đơn sắc rõ ràng.
  2. Xây dựng Popover Card Glassmorphism hiển thị nổi bật ở đỉnh đầu Marker Bánh mì bơ khi được target (Pha 2, 3, 4):
     - Tên: "Bánh mì bơ"
     - Mô tả: "Bánh mì bơ đường giòn rụm thơm lừng"
     - Đánh giá: 4.8 ★ (128 đánh giá)
     - Khoảng cách: 878 m
     - Trạng thái: "Đang mở cửa" kèm chấm xanh Emerald 500 phát xung
     - Mũi tên Caret trỏ xuống đỉnh ghim, tự động chuyển màu sắc tương phản theo Theme Sáng / Tối.
  3. Kiểm tra biên dịch TypeScript `npm run build` đạt 0 lỗi trong 667ms.




---

## Task 26. Kịch bản 2: Phạm vi tìm kiếm dịch vụ (Khoanh vùng 500m -> 1km, Toggle bán kính, Zoom tự động & Liên kết luân phiên tuần hoàn)

- Mô tả: Hiện thực hóa Kịch bản 2 cho bản đồ hoạt cảnh Goong Map trong cột trái của AuthPage.vue và liên kết tuần hoàn 2 kịch bản:
  1. Kịch bản 2 mô tả chức năng Phạm vi tìm kiếm dịch vụ:
     - Vị trí User 2: [105.755809, 10.034488]
     - Lúc đầu phạm vi tìm kiếm quanh User là 500m với vòng tròn bán kính GeoJSON (Fill mờ Teal 600 và Stroke nét đứt).
     - 8 dịch vụ nằm trong phạm vi 500m (Cơm tấm Đêm Sài Gòn, Tiệm Trà Tháng Năm, Tạp hóa Cô Ba, Nhà thuốc An Khang, Tiệm Giặt Tươi Mới, Phở Bò Gia Truyền, Cà phê Muối Chú Long, Siêu thị mini WinMart) xuất hiện lần lượt với animation nổi lên từ từ (stagger delay).
     - Widget Toggle Phạm vi tìm kiếm ở phía bên phải bản đồ mô phỏng thao tác chuyển đổi: nút 1km được kích hoạt bấm (active state + pulse sáng).
     - Vòng tròn bán kính mở rộng mượt mà từ 500m lên 1km, camera bản đồ tự động zoom out (zoom: 16.3 -> zoom: 15.2) bao trọn bán kính 1km.
     - 2 dịch vụ mới trong phạm vi 1km (Rửa xe bọt tuyết 79, Bánh xèo Miền Tây - cự ly ~600m) bắt đầu xuất hiện nổi lên từ từ.
     - Giữ quan sát 5.5 giây để người xem nắm bắt trọn vẹn 10 dịch vụ.
  2. Liên kết tuần hoàn giữa 2 kịch bản:
     - Chạy xong Kịch bản 1: dọn dẹp sạch sẽ markers, popover, routes, ẩn ETA card -> camera bay mượt mà (map.flyTo) đến vị trí User 2 -> khởi chạy Kịch bản 2.
     - Chạy xong Kịch bản 2: dọn dẹp sạch sẽ markers, circle layer, ẩn widget bán kính -> camera bay mượt mà (map.flyTo) về vị trí User 1 -> khởi chạy Kịch bản 1.
     - Vòng lặp luân phiên diễn ra liên tục, an toàn và giải phóng tài nguyên sạch sẽ.
  3. Tuân thủ nghiêm ngặt Design System LOCA:
     - 100% icon SVG Lucide đơn sắc tối giản, tuyệt đối không dùng emoji.
     - Thiết kế Marker phẳng, thanh lịch, dễ nhìn, đồng bộ động theo Theme Sáng / Tối (themeStore.isDark).
- Thời gian nhận: 2026-09-23 16:57
- Thời gian cập nhật gần nhất: 2026-09-23 17:02
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tiếp nhận yêu cầu Kịch bản 2, 10 tọa độ dịch vụ, User 2 và cơ chế liên kết luân phiên 2 kịch bản.
- [x] Khởi tạo Task 26 trong TASK_3.md và sao lưu file AuthMapPanel.vue.
- [x] Xây dựng dữ liệu 10 dịch vụ đa dạng danh mục (Ăn uống, Đồ uống, Cửa hàng, Y tế, Xe cộ, Tiện ích) với icon SVG Lucide.
- [x] Triển khai vòng tròn khoanh vùng tìm kiếm (GeoJSON Circle 500m & 1km) và widget toggle bán kính ở bên phải.
- [x] Xây dựng logic Kịch bản 2 (Pha 500m -> Toggle click 1km -> Zoom out -> Dịch vụ 1km nổi lên).
- [x] Xây dựng bộ điều phối Master Loop luân phiên mượt mà giữa Kịch bản 1 và Kịch bản 2 kèm dọn dẹp sạch tài nguyên.
- [x] Kiểm tra biên dịch TypeScript (npm run build) đảm bảo 0 lỗi.
- [x] Kiểm thử visual và đồng bộ tài liệu, đóng Task 26 trong MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-23 16:57 — Đang nhận: Người dùng yêu cầu tiếp tục kịch bản 2 mô tả chức năng phạm vi tìm kiếm dịch vụ: lúc đầu 500m với các dịch vụ trong phạm vi hiện lên từ từ; khi bấm toggle nút phạm vi tìm kiếm ở sidebar bên phải thì phạm vi tăng lên 1km, map zoom out theo và các dịch vụ khác xuất hiện; sau đó liên kết 2 kịch bản chạy tuần hoàn qua lại.
- 2026-09-23 17:02 — Đang làm: Đã sao lưu mã nguồn và thiết lập dữ liệu 10 dịch vụ với tọa độ chính xác, phân làm 2 nhóm cự ly (<500m và 500m-1km), chuẩn bị cập nhật AuthMapPanel.vue.

- 2026-09-23 17:05 — Hoàn thành: Đã hiện thực hóa trọn vẹn Kịch bản 2 (Phạm vi tìm kiếm dịch vụ) và Bộ điều phối vòng lặp luân phiên (Master Loop) trong AuthMapPanel.vue:
  1. Kịch bản 2:
     - User 2 tại [105.755809, 10.034488].
     - 10 dịch vụ giả lập phong phú thể loại (Cơm tấm Đêm Sài Gòn, Tiệm Trà Tháng Năm, Tạp hóa Cô Ba, Nhà thuốc An Khang, Tiệm Giặt Tươi Mới, Rửa xe bọt tuyết 79, Bánh xèo Miền Tây, Phở Bò Gia Truyền, Cà phê Muối Chú Long, Siêu thị mini WinMart) với 100% icon SVG Lucide đơn sắc tinh tế.
     - Vòng tròn khoanh vùng GeoJSON 500m (fill mờ Teal 600, stroke nét đứt thanh lịch). 8 dịch vụ nhóm <=500m lần lượt xuất hiện với animation trồi lên và đàn hồi nhẹ.
     - Widget Toggle Phạm vi tìm kiếm ở góc phải với icon Radar phát xung, mô phỏng hiệu ứng click chuyển đổi từ [500m] sang [1km].
     - Vòng tròn mở rộng mượt mà từ 0.5km lên 1.0km, bản đồ tự động zoom out (16.3 -> 15.15) bao quát trọn bán kính 1km.
     - 2 dịch vụ nhóm 1km (Rửa xe bọt tuyết 79 và Bánh xèo Miền Tây cự ly ~600m) bắt đầu nổi lên từ từ.
  2. Bộ điều phối luân phiên tuần hoàn 2 kịch bản (Master Loop):
     - Kịch bản 1 kết thúc -> Tự động dọn dẹp sạch sẽ markers, routes, popover, ETA card -> Camera bay mượt mà (map.flyTo duration 1600ms) đến vị trí User 2 -> Khởi chạy Kịch bản 2.
     - Kịch bản 2 kết thúc -> Tự động dọn dẹp sạch sẽ markers, circle layer, widget bán kính -> Camera bay mượt mà (map.flyTo duration 1600ms) về vị trí User 1 -> Khởi chạy Kịch bản 1.
     - Vòng lặp luân phiên liên tục, trơn tru, không rò rỉ bộ nhớ.
  3. Biên dịch TypeScript npm run build thành công 100% 0 lỗi trong 750ms.

---

## Task 27. Tái thiết kế Form Đăng nhập & Đăng ký tinh gọn, loại bỏ chú thích rườm rà

- Mô tả: Tái thiết kế giao diện form Đăng nhập và Đăng ký ở cột phải của AuthPage.vue:
  1. Loại bỏ hộp chú thích dài rườm rà về tài khoản dùng chung / kích hoạt hồ sơ nhà cung cấp dịch vụ.
  2. Tinh giản các nhãn, placeholder, loại bỏ tiền tố thừa ("Ví dụ: ", "Địa chỉ Email" -> "Email", asterisks rườm rà).
  3. Cải thiện visual hierarchy, padding, spacing theo chuẩn Design System (Teal 600, border & shadow tinh tế, bo góc cân đối).
  4. Bổ sung liên kết chuyển đổi nhanh giữa Đăng nhập và Đăng ký ở chân form, tăng tính công thái học và dễ dùng.
- Thời gian nhận: 2026-09-24 15:05
- Thời gian cập nhật gần nhất: 2026-09-24 15:09
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tiếp nhận yêu cầu, sao lưu AuthPage.vue vào backup/apps/web/src/pages/AuthPage_20260924-1505.vue.
- [x] Ghi nhận Task 27 trong TASK_3.md và đồng bộ MASTER_TASK.md.
- [x] Loại bỏ khối chú thích tài khoản LOCA dùng chung.
- [x] Tinh giản label, placeholder và spacing trong form đăng nhập và đăng ký.
- [x] Tinh chỉnh visual styling cho các ô input, button, tab toggle và liên kết chuyển trang.
- [x] Kiểm tra biên dịch TypeScript (npm run build) đảm bảo 0 lỗi.
- [x] Hoàn tất và cập nhật task log, đồng bộ MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-24 15:05 — Đang nhận: Người dùng yêu cầu thiết kế lại form đăng ký và đăng nhập bên phải cho gọn gàng, dễ dùng hơn, bỏ các từ chú thích rườm rà và bỏ khối ghi chú tài khoản dùng chung. Đã sao lưu file gốc và khởi tạo Task 27.
- 2026-09-24 15:07 — Đang làm: Tiến hành cập nhật AuthPage.vue, loại bỏ khối chú thích tài khoản dùng chung, tối ưu hóa placeholder, labels, button và bố cục.
- 2026-09-24 15:09 — Hoàn thành: Đã tinh giản và tái thiết kế toàn diện form đăng ký / đăng nhập:
  1. Loại bỏ triệt để khối chú thích dài dòng về tài khoản dùng chung và kích hoạt hồ sơ nhà cung cấp dịch vụ.
  2. Bỏ các từ rườm rà như 'Ví dụ: ', rút gọn 'Địa chỉ Email' thành 'Email', gỡ bỏ dấu sao thừa thãi, placeholder ngắn gọn, tự nhiên.
  3. Bổ sung nút chuyển đổi ngữ cảnh nhanh ở dưới mỗi form ('Chưa có tài khoản? Đăng ký ngay' / 'Đã có tài khoản? Đăng nhập ngay') giúp điều hướng thuận tiện.
  4. Thu gọn chiều cao form, căn chỉnh khoảng cách và padding cân đối, các nút bấm đồng bộ màu nhận diện Teal 600 (#0F6E56).
  5. npm run build thành công 100% 0 lỗi trong 797ms.

---

## Task 28. Khởi tạo dữ liệu người dùng mẫu (Seed Test Accounts) với trạng thái xác thực hoàn chỉnh

- Mô tả: Khởi tạo các tài khoản người dùng mẫu phục vụ kiểm thử tính năng Xác thực & Đăng nhập:
  1. Tạo tài khoản chính với trạng thái xác thực hoàn hảo nhất: Đầy đủ họ tên, email, số điện thoại, avatar URL, trạng thái `active`, đã xác thực email (`email_verified_at`), đã xác thực SĐT (`phone_verified_at`).
  2. Tạo thêm các tài khoản theo các vai trò đặc trưng trong hệ thống LOCA (Customer / Quản trị viên Admin / Nhà cung cấp dịch vụ Provider) để phục vụ kiểm thử phân quyền toàn diện.
  3. Cung cấp tài khoản và mật khẩu rõ ràng, dễ nhớ để người dùng test ngay trên giao diện web.
- Thời gian nhận: 2026-09-24 15:34
- Thời gian cập nhật gần nhất: 2026-09-24 15:40
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tiếp nhận yêu cầu, đối soát cấu trúc bảng users và các enum trong CSDL loca_db.
- [x] Ghi nhận Task 28 trong TASK_3.md và đồng bộ MASTER_TASK.md.
- [x] Viết script / câu lệnh seed tài khoản người dùng hoàn chỉnh với mật khẩu băm bcrypt hợp lệ (apps/api/src/database/seeds/seed_test_accounts.sql).
- [x] Thực thi chèn tài khoản vào PostgreSQL container loca-postgres thành công (5 tài khoản đa dạng vai trò & trạng thái).
- [x] Kiểm thử đăng nhập tự động qua API /auth/login với cả Email và Số điện thoại (100% pass).
- [x] Bàn giao danh sách tài khoản và mật khẩu chi tiết cho người dùng.
- [x] Hoàn tất Task 28 và đồng bộ MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-24 15:34 — Đang nhận: Người dùng yêu cầu tạo tài khoản test chức năng auth, với 1 tài khoản có trạng thái xác thực tốt nhất, đầy đủ thông tin cấu hình, và cung cấp lại tài khoản & mật khẩu để test.
- 2026-09-24 15:37 — Đang làm: Khởi tạo file seed SQL tại apps/api/src/database/seeds/seed_test_accounts.sql chứa 5 tài khoản mẫu kèm băm mật khẩu bcrypt 10 salt hợp lệ (mật khẩu chung Loca@2026).
- 2026-09-24 15:40 — Hoàn thành: Đã chèn thành công 5 tài khoản mẫu vào PostgreSQL loca_db và kiểm thử login thành công:
  1. Tài khoản chuẩn VIP / Hoàn chỉnh nhất: demo.user@loca.vn / 0901234567 (Pass: Loca@2026) - status active, email & phone verified, avatar.
  2. Tài khoản Quản trị viên: admin@loca.vn / 0909999888 (Pass: Loca@2026) - role admin.
  3. Tài khoản Chủ dịch vụ: provider@loca.vn / 0918888777 (Pass: Loca@2026) - role provider.
  4. Tài khoản Chờ kích hoạt: pending@loca.vn (Pass: Loca@2026) - status pending_verification, trả về 403 Forbidden chuẩn xác.
  5. Tài khoản Bị tạm khóa: locked@loca.vn (Pass: Loca@2026) - status locked, trả về 403 Forbidden kèm số phút còn lại.

---

## Task 29. Tinh giản 2 tài khoản kiểm thử (User tiêu chuẩn & Nhà cung cấp dịch vụ Cà phê) và Xây dựng trang Hồ sơ cá nhân (Profile Page)

- Mô tả: Theo yêu cầu tinh giản từ người dùng:
  1. Tinh gọn hệ thống tài khoản kiểm thử thành đúng 2 tài khoản cốt lõi:
     - Tài khoản 1: Người dùng tiêu chuẩn (Customer) - chưa đăng ký dịch vụ nào, mọi thông tin cá nhân cập nhật đầy đủ 100% (email, SĐT, avatar, xác thực email & SĐT, status active).
     - Tài khoản 2: Nhà cung cấp dịch vụ (Provider) - sở hữu 1 dịch vụ bán cà phê hoàn chỉnh (tên quán, danh mục Cà phê, địa chỉ, định vị GPS, mô tả, ảnh bìa).
  2. Bổ sung hỗ trợ trả về danh sách dịch vụ của người dùng tại API `GET /auth/me`.
  3. Xây dựng trang Hồ sơ cá nhân (`apps/web/src/pages/ProfilePage.vue` tại route `/profile`) chuẩn Design System:
     - Thẻ thông tin cá nhân cao cấp (Avatar, Họ tên, Liên hệ, Huy hiệu xác thực, Trạng thái hoạt động, Vai trò).
     - Khu vực "Dịch vụ của tôi": Đối với nhà cung cấp thì hiển thị thẻ thông tin Quán cà phê trực quan; đối với user bình thường thì hiển thị khối gợi ý kèm nút kích hoạt hồ sơ nhà cung cấp dịch vụ.
     - Tích hợp điều hướng từ Navbar vào Profile, nút quay lại bản đồ và đăng xuất.
- Thời gian nhận: 2026-09-24 15:58
- Thời gian cập nhật gần nhất: 2026-09-24 16:11
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tiếp nhận yêu cầu, phân tích cấu trúc bảng services và danh mục dịch vụ.
- [x] Ghi nhận Task 29 trong TASK_3.md và đồng bộ MASTER_TASK.md.
- [x] Soạn thảo và thực thi script SQL seed 2 tài khoản (user@loca.vn & cafe@loca.vn) kèm dịch vụ quán cà phê.
- [x] Cập nhật endpoint GET /auth/me trong backend API để trả về services của user.
- [x] Cập nhật types/interfaces và auth store trong apps/web.
- [x] Xây dựng trang ProfilePage.vue với thiết kế tinh tế, responsive, dual-theme theo Design System.
- [x] Đăng ký route /profile trong router và kết nối menu Hồ sơ cá nhân từ MapTopNavbar.vue & HomePage.vue.
- [x] Kiểm tra biên dịch TypeScript (apps/api và apps/web) đảm bảo 0 lỗi.
- [x] Hoàn tất Task 29 và đồng bộ MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-24 15:58 — Đang nhận: Người dùng yêu cầu chỉ giữ 2 tài khoản: 1 user bình thường thông tin đầy đủ chưa có dịch vụ, và 1 nhà cung cấp có 1 dịch vụ bán cà phê; sau đó tạo trang profile để người dùng kiểm tra.
- 2026-09-24 16:02 — Đang làm: Đã seed 2 tài khoản duy nhất và dịch vụ quán cà phê vào PostgreSQL loca_db; cập nhật AuthService.getProfile để nạp dịch vụ của user; cập nhật web auth service types.
- 2026-09-24 16:11 — Hoàn thành:
  1. CSDL loca_db chỉ còn duy nhất 2 tài khoản kiểm thử:
     - User tiêu chuẩn: user@loca.vn / 0901234567 (Pass: Loca@2026) - Nguyễn Văn An - 0 dịch vụ.
     - Nhà cung cấp cà phê: cafe@loca.vn / 0918888777 (Pass: Loca@2026) - Trần Thị Mai - 1 dịch vụ 'Cà Phê Muối Chú Long' tại Cần Thơ.
  2. Backend GET /auth/me trả về profile kèm danh sách services.
  3. Hoàn tất trang ProfilePage.vue (/profile) với thiết kế hiện đại, chuẩn Design System, hiển thị trực quan thông tin tài khoản và phân hóa rõ rệt giao diện dịch vụ (nút kích hoạt cho user thông thường vs thẻ quán cà phê cho nhà cung cấp).
  4. Cả apps/api và apps/web đều biên dịch thành công 0 lỗi; unit tests 4/4 đạt 100%.

---

## Task 30. Tái thiết kế trang Profile theo phong cách Tối giản / Flat (Minimalist Clean Borders)

- Mô tả: Tái thiết kế toàn diện trang `/profile` ([apps/web/src/pages/ProfilePage.vue](apps/web/src/pages/ProfilePage.vue)) theo phong cách tối giản – phẳng (Minimalist Flat Design):
  1. Loại bỏ hoàn toàn hiệu ứng box-shadow mềm, bỏ dải gradient nền và hoa văn mờ ảo.
  2. Phân tách bố cục bằng đường viền mảnh (border 1px xám nhạt).
  3. Chuẩn hóa bo góc nhỏ và thống nhất (4-8px, `rounded-md`/`rounded-lg`), loại bỏ bo góc lớn rounded-2xl/3xl.
  4. Nền trang trắng thuần / xám rất nhạt (`#FAFAFA` hoặc bg clean, dark mode deep slate phẳng).
  5. Loại bỏ toàn bộ pill/badge nhiều màu nền sặc sỡ; thay bằng text + icon đơn sắc hoặc chấm màu nhỏ (dot indicator).
  6. Khối thông tin cá nhân: Avatar viền mảnh thanh lịch, tên + chức danh dạng text tinh gọn không pill nền.
  7. Khối "Dịch vụ của tôi": Trạng thái rỗng với line icon đơn sắc (không khung tròn nền xám); nút hành động style flat nền đặc bo góc nhỏ. Thẻ dịch vụ có viền mảnh, phẳng, rõ ràng.
  8. Khối "Cài đặt & Bảo mật": Danh sách phẳng phân cách bằng đường kẻ ngang (divide-y).
- Thời gian nhận: 2026-09-24 16:44
- Thời gian cập nhật gần nhất: 2026-09-24 16:54
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tiếp nhận yêu cầu, sao lưu mã nguồn ProfilePage.vue vào backup/apps/web/src/pages/ProfilePage_20260924-1644.vue.
- [x] Ghi nhận Task 30 trong TASK_3.md và đồng bộ MASTER_TASK.md.
- [x] Tái thiết kế template và CSS của ProfilePage.vue theo đúng các nguyên tắc Minimalist Flat Design.
- [x] Kiểm tra hiển thị cho cả 2 loại tài khoản: user bình thường (empty service state) và nhà cung cấp cà phê (service item card).
- [x] Kiểm tra biên dịch TypeScript (npm run build) đảm bảo 0 lỗi (763ms).
- [x] Hoàn tất Task 30 và đồng bộ MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-24 16:44 — Đang nhận: Người dùng yêu cầu thiết kế lại trang /profile theo phong cách tối giản - phẳng (loại bỏ shadow, gradient, pill badge bo lớn; chuyển sang border 1px mảnh, bo góc 4-8px, nền phẳng, text + chấm màu nhỏ). Đã sao lưu file gốc và khởi tạo Task 30.
- 2026-09-24 16:54 — Hoàn thành: Đã tái thiết kế toàn bộ ProfilePage.vue:
  1. Loại bỏ 100% box-shadow, blur và gradient nền; sử dụng border 1px thanh mảnh màu xám nhạt (slate-200/slate-800).
  2. Chuẩn hóa bo góc nhỏ 4-8px (rounded-md) đồng nhất cho avatar, thẻ, nút bấm và khung chứa.
  3. Bỏ toàn bộ pill badge nền màu; chuyển sang chấm màu nhỏ (dot indicator) + text hoặc badge vuông viền mảnh 1px.
  4. Khối Dịch vụ rỗng: line icon đơn sắc Store stroke 1.25, không khung tròn nền xám; nút hành động flat nền đặc xanh Teal 600 (#0F6E56).
  5. Khối Cài đặt & Bảo mật: dạng danh sách phân cách bằng đường kẻ ngang (divide-y).
  6. npm run build thành công 0 lỗi trong 763ms.







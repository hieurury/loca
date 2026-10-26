# Kiến trúc hệ thống LOCA (Architecture Index Hub)

**LOCA – Hệ thống bản đồ thời gian thực hỗ trợ khám phá và kết nối dịch vụ địa phương**

Tài liệu này là trang chỉ mục điều hướng trung tâm mô tả kiến trúc tổng thể của hệ thống LOCA. Chi tiết kỹ thuật của từng thành phần được phân rã thành các tài liệu chuyên biệt trong thư mục [docs/architecture/](docs/architecture/).

---

## 1. Mô hình kiến trúc tổng quan

LOCA hoạt động theo mô hình Client-Server phân tán hỗ trợ đa nền tảng và xử lý dữ liệu vị trí không gian địa lý thời gian thực:

```text
+-------------------+  +---------------------+  +------------------+
|    Client Web     |  |    Client Mobile    |  |  Admin Dashboard |
| (Vue 3, Tailwind) |  |   (Flutter)  |  | (Vue 3, Indigo)  |
+---------+---------+  +----------+----------+  +--------+---------+
          |                       |                       |
          +-----------+-----------+-----------+-----------+
                      | (HTTP / WebSocket)
                      v
           +--------------------+
           |  NestJS API Server |
           |    (apps/api)      |
           | REST + WebSocket   |
           +----------+---------+
                      | (SQL / Spatial Query)
                      v
           +--------------------+
           | PostgreSQL/PostGIS |
           |   (services/)      |
           +--------------------+
```

---

## 2. Bảng mục lục tài liệu kiến trúc chi tiết

Hệ thống được chia nhỏ thành các module tài liệu độc lập nhằm tối ưu hóa việc tra cứu và bảo trì:

| Thành phần / Phân hệ | File tài liệu chi tiết | Vai trò chính | Trạng thái |
| --- | --- | --- | --- |
| **Backend API** | [docs/architecture/backend-api.md](docs/architecture/backend-api.md) | Server NestJS, cấu trúc module, TypeORM PostgreSQL, Auth & JWT, Services module + revision workflow | Hoạt động |
| **Frontend Web** | [docs/architecture/frontend-web.md](docs/architecture/frontend-web.md) | Web client Vue 3, Tailwind CSS v4, Router, Store Pinia, Goong Maps, Customer/Provider | Hoạt động |
| **Admin Dashboard** | [docs/architecture/admin-web.md](docs/architecture/admin-web.md) | Admin client Vue 3, Vite, Tailwind CSS v4, Router với auth guard role=admin, Sidebar Indigo | Hoạt động (port 5174) |
| **Mobile Client** | [docs/architecture/mobile.md](docs/architecture/mobile.md) | Flutter: khám phá dịch vụ, chi tiết, xem tuyến API và mô phỏng hành trình | Đã triển khai UI tối giản |
| **Database & GIS** | [docs/architecture/database-services.md](docs/architecture/database-services.md) | PostgreSQL 16 + PostGIS, Docker Compose, spatial indexes | Hoạt động |
| **Điều hướng & Routing** | [docs/architecture/navigation-system.md](docs/architecture/navigation-system.md) | Hệ thống điều hướng tuyến đường: Goong Directions, Adaptive Real-time Rerouting, Elastic Tail, HUD Bar | Hoạt động |
| **Yêu cầu Dịch vụ & Đặt xe** | [docs/architecture/service-request-ride-hailing.md](docs/architecture/service-request-ride-hailing.md) | Phân hệ Service Request 2 chiều, module Đặt phương tiện (Ride Hailing), đếm ngược 30s, Socket Gateway, xác nhận kết tập và chế tài vi phạm | Thiết kế kiến trúc |
| **Luồng dữ liệu** | [docs/architecture/data-flows.md](docs/architecture/data-flows.md) | Luồng đồng bộ vị trí realtime, tìm kiếm theo bán kính | Phác thảo |
| **Đặc tả Chức năng** | [docs/architecture/functional-specifications.md](docs/architecture/functional-specifications.md) | Mô tả chi tiết từng chức năng, vai trò đáp ứng, ràng buộc, quy trình và kết quả mong đợi | Hoạt động |

---

## 3. Cấu trúc thư mục toàn dự án

```text
/
├── apps/
│   ├── api/          # Server NestJS (Modular Monolith) — port 3000
│   ├── web/          # Web Client Vue 3 + Tailwind CSS v4 — port 5173
│   ├── admin/        # Admin Dashboard Vue 3 + Vite + Tailwind — port 5174
│   └── mobile/       # Mobile Client (Flutter)
├── services/         # Docker Compose cho PostgreSQL (PostGIS)
├── config/           # Cấu hình môi trường dùng chung
├── docs/             # Tài liệu kiến trúc và hướng dẫn vận hành
│   ├── ARCHITECTURE.md
│   └── architecture/
├── task/             # Nhật ký công việc (MASTER_TASK.md & TASK_n.md)
├── backup/           # Lưu trữ dữ liệu sao lưu trước thay đổi lớn
├── tools/            # Công cụ bổ trợ (tools/simulator - Giả lập di chuyển GPS dịch vụ lưu động)
├── .agents/          # Custom skills cho Agent (kien-truc-va-nhat-ky-cong-viec)
└── README.md         # Hướng dẫn tổng quan dự án
```

---

## 4. Lịch sử thay đổi kiến trúc toàn cục

| Ngày | Thành phần | Thay đổi | Lý do |
| --- | --- | --- | --- |
| 2026-09-21 | Toàn hệ thống | Khởi tạo dự án LOCA (NestJS, Vue 3, Tailwind v4, PostGIS Docker) | Bắt đầu phát triển dự án theo yêu cầu |
| 2026-09-22 | Frontend Web & Design System | Cấu hình bảng màu Teal 600, Coral 400, nền sáng Neutral, Dual Theme và bộ điều khiển MapRightControls | Đáp ứng yêu cầu nhận diện thương hiệu và tính năng điều khiển bản đồ |
| 2026-09-22 | Frontend Web & Map Features | Tích hợp Geolocation người dùng, Polygon vòng tròn bao phủ động tự ẩn và tái cấu trúc Popover kết nối | Hoàn thiện trải nghiệm định vị và thẩm mỹ UI |
| 2026-09-23 | Database & GIS | Đồng bộ chi tiết lược đồ Auth & Service domains, 6 Enums, quy ước thiết kế CSDL và quy tắc migration | Hoàn thiện kiến trúc CSDL LOCA và đồng bộ đối soát 100% với Docker container loca-postgres |
| 2026-09-23 | Database & GIS | Tích hợp sơ đồ quan hệ thực thể PlantUML ERD vào docs và tạo database-erd.puml | Trực quan hóa toàn diện schema CSDL cho nhóm phát triển và AI Agent |
| 2026-09-23 | Backend API & Web Client | Hiện thực hóa toàn diện tính năng Auth Domain (TypeORM, Bcrypt, JWT Token Rotation, Brute-force Lockout, 8 endpoints và AuthModal trên Web) | Thiết lập nền tảng định danh người dùng và xác thực bảo mật cho toàn bộ hệ thống LOCA |
| 2026-09-21 | Quản trị & Docs | Phân rã ARCHITECTURE.md thành các module con và áp dụng Master Task | Nâng cấp hệ thống theo skill kien-truc-va-nhat-ky-cong-viec |
| 2026-09-21 | Cấu hình Agent | Chuẩn hóa thư mục lưu trữ kỹ năng thành .agents (bỏ hoàn toàn .agent) | Thống nhất chuẩn Workspace Customizations |
| 2026-09-25 | Backend API | Xây dựng module Services: service_revisions, TypeORM entities, revision workflow 2 nhánh, 7 REST endpoints, 9 unit tests | Hoàn thiện luồng approval dịch vụ trên backend |
| 2026-09-25 | Admin Dashboard | Khởi tạo apps/admin: Vite 8 + Vue 3.5 + Tailwind 4 + Pinia 4, Auth guard role=admin, sidebar Indigo, 4 route module (dashboard/map/services/users), ConfirmDialog bắt buộc cho mọi hành động có tác động dữ liệu | Tách biệt môi trường Admin khỏi Customer/Provider web |
| 2026-10-02 | Toàn hệ thống & Database | Tái cấu trúc toàn diện kiến trúc CSDL, phân quyền và trạng thái: Chuẩn hóa ENUMs sang UPPERCASE, chuyển đổi sang mô hình Resource Ownership (loại bỏ role PROVIDER, người dùng mang role USER sở hữu service), bổ sung cơ chế đình chỉ SUSPENDED (lý do, thời hạn, người đình chỉ) và tạm dừng PAUSED (thời hạn), xóa sạch DB và nạp lại schema DDL mới từ init.sql, đồng bộ trọn bộ Backend API, Web Client và Admin Dashboard | Yêu cầu tái thiết kế kiến trúc chuẩn từ người dùng, làm rõ vai trò thực tế và dọn sạch dữ liệu rác |
| 2026-10-04 | Backend API & Database | Tái cấu trúc và hoàn thiện tính năng Auth theo chi tiết mô tả 3 lớp: USER, USER_SECURITY, USER_PROFILE (email NOT NULL, khóa ngoại locked_by -> users.id, gender enum MALE/FEMALE, phone length 10) | Tách biệt triệt để dữ liệu cốt lõi, bảo mật và hồ sơ cá nhân, tối ưu hiệu năng và tăng cường an toàn hệ thống |
| 2026-10-04 | Frontend Web & Admin | Xây dựng chuẩn Fetch API Wrapper và hoàn thiện bộ 10 API Xác thực (Auth Client Services) tương thích 3 lớp dữ liệu | Tập trung hóa kết nối HTTP, tự động xử lý token rotation, ApiError chuẩn, bảo đảm type-safety tuyệt đối cho Web và Admin |
| 2026-10-06 | Backend API & Tài liệu | Tích hợp Swagger OpenAPI (@nestjs/swagger) tại /docs và /api/docs, làm sạch tài khoản CSDL, lập tài liệu chi tiết 10 API Auth Domain tại docs/api/auth.md | Chuẩn hóa sơ đồ API trực quan cho toàn hệ thống và đặc tả chi tiết dữ liệu gọi API Auth |
| 2026-10-13 | Toàn hệ thống & Database | Tái cấu trúc chuẩn hóa thực thể Service Profile và Moderation Event: Thay thế vai trò service_revisions bằng service_profiles (hỗ trợ versioning, luồng phê duyệt, trạng thái CANCELLED/REJECTED/APPROVED), tách biệt nhật ký kiểm duyệt service_moderation_events thành 2 hành động độc lập SUSPENDED / UNSUSPENDED, cập nhật quan hệ published_profile_id và suspended_at | Tách bạch vai trò quản lý phiên bản hồ sơ kinh doanh và chế tài xử lý vi phạm, bảo toàn khả năng tương thích ngược API |
| 2026-10-15 | Dịch vụ Lưu động & GIS | Hoàn thiện cơ chế bắt buộc lấy tọa độ vị trí hiện tại làm điểm khởi tạo / tọa độ cuối cùng cho dịch vụ lưu động, chuẩn hóa seed CSDL với 4 dịch vụ (2 cố định, 2 lưu động) cùng tọa độ User mẫu, sửa lỗi COALESCE PostGIS distance, và xây dựng hệ thống giả lập di chuyển thời gian thực CLI cấu hình độc lập (tools/simulator) | Đáp ứng nghiệp vụ dịch vụ lưu động di chuyển thời gian thực trên bản đồ |
| 2026-10-15 | Web Client & Simulator CLI | Cố định tọa độ người dùng Web Client tại (10.030595, 105.768795), nâng cấp công cụ giả lập thành ứng dụng Terminal CLI tương tác thời gian thực (Interactive TUI: Start, Pause, Resume, Stop, Speed +/- và Dashboard tiến độ) | Hỗ trợ điều khiển linh hoạt việc kiểm thử các xe lưu động di chuyển trên bản đồ |
| 2026-10-16 | Simulator Engine & Web Client | Tái thiết kế toàn diện Simulator Engine v2.0: Thuật toán Arc-Length Geodesic Interpolation (vận tốc di chuyển đều đặn, chính xác theo km/h), chế độ Roundtrip 2 chiều khép kín bám sát chiều lưu thông đường bộ Goong Maps, điểm dừng đỗ phục vụ (Dwell time), tính toán Bearing la bàn động, bộ đệm lộ trình .route-cache.json, cơ chế tự phục hồi kết nối Auto-Reconnect, và tích hợp bộ trượt tọa độ mượt mà bằng JavaScript (Coordinate Lerp) trên Web GoongMap.vue | Đảm bảo chuyển động của các dịch vụ lưu động chân thực, mượt mà và bền bỉ trong suốt quá trình giả lập |
| 2026-10-16 | Hạ tầng Real-time & Tracking | Triển khai hạ tầng Redis 7 (Redis Geo, Redis Hash, Pub/Sub), WebSocket Gateway NestJS (/tracking) và cơ chế lưu trữ 2 tầng Write-Behind Persistence (đồng bộ PostgreSQL mỗi 15s), nâng cấp Web Client GoongMap.vue kết nối Socket.io client và lerp marker 60fps | Giải quyết triệt để vấn đề bản đồ không tự động cập nhật real-time khi xe lưu động di chuyển, loại bỏ 100% nhu cầu F5/reload thủ công, giảm 95% tải ghi đĩa cho cơ sở dữ liệu quan hệ |
| 2026-10-16 | Điều hướng & Tuyến đường (Routing) | Thiết kế & triển khai Hệ thống Điều hướng 2 chế độ (Cố định & Di động): Tích hợp Goong Directions API qua backend, giải mã polyline, vẽ tuyến đường viền trắng/xanh Teal, thanh HUD nổi (thời gian, khoảng cách, chuyển xe máy/ô tô, cự ly gần <100m), thuật toán Adaptive Real-time Rerouting bám sát xe lưu động (ngưỡng dịch chuyển >=60m, giãn cách >=6s) kèm cơ chế Elastic Tail, và Modal cảnh báo khi mở bản đồ ngoài | Hoàn thiện trải nghiệm dẫn đường thực tế cho khách hàng tiếp cận dịch vụ, xử lý triệt để bài toán xe lưu động di chuyển liên tục mà không làm vỡ hạn ngạch API |




| 2026-10-17 | Mobile Flutter | Cải cách UI tối giản Teal/neutral, panel khám phá responsive, chuyển cảnh có giảm chuyển động, chỉ dẫn API thật và mô phỏng theo thời gian | Cải thiện khả năng sử dụng, bỏ dữ liệu và tuyến đường giả |

| 2026-10-17 | Mobile | Monochrome, CARTO light/dark raster + vệ tinh, multi-filter dropdown, radius/radar và camera focus marker | Đồng bộ controls và xử lý đối tượng bị panel che |

| 2026-10-17 | Mobile Web thử nghiệm | Thêm entry Goong vector qua maplibre_gl; chạy riêng trên localhost:5181 | Xác minh hỗ trợ Web trước khi migrate màn hình Mobile |
| 2026-10-17 | Mobile Android | Chuyển renderer chính từ FlutterMap raster sang MapLibre + Goong vector; native annotations cho marker/radar/route và toggle controls | Đồng bộ với Web, loại CARTO/OpenStreetMap và Google raster khỏi Mobile |
| 2026-10-18 | Mobile Android | Thêm marker pin LOCA theo danh mục, tăng kích thước và camera focus chừa vùng an toàn cho panel; kết nối APK debug tới API LAN | Phân biệt dịch vụ với POI Goong và hiển thị dữ liệu server thật rõ ràng trên thiết bị |
| 2026-10-19 | Service Request & Đặt phương tiện | Thiết kế kiến trúc kỹ thuật module Yêu cầu dịch vụ & Đặt xe 2 chiều (Service Request - Ride Hailing), 6 bảng CSDL mới, quy trình ghép nối 30s, giao thức kết tập Rendezvous và chính sách xử phạt | Đáp ứng yêu cầu nghiệp vụ kết nối khách hàng và tài xế thời gian thực |

## Hợp đồng trao đổi địa lý GeoJSON

Quyết định thiết kế 2026-10-24: dùng [GeoJSON contract](architecture/geojson-contract.md) cho lớp dữ liệu bản đồ, triển khai tuần tự theo Task149. Giữ PostGIS/Goong và JSON nghiệp vụ; cùng resource URL dùng Accept chọn JSON/GeoJSON, Vary:Accept phân biệt cache; realtime giữ /tracking và chọn định dạng qua handshake. Không dùng prefix phiên bản; JSON mặc định giữ tương thích. P1 mới hoàn thành tài liệu/source mapping, chưa đổi runtime.

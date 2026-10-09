# Kiến trúc hệ thống LOCA (Architecture Index Hub)

**LOCA – Hệ thống bản đồ thời gian thực hỗ trợ khám phá và kết nối dịch vụ địa phương**

Tài liệu này là trang chỉ mục điều hướng trung tâm mô tả kiến trúc tổng thể của hệ thống LOCA. Chi tiết kỹ thuật của từng thành phần được phân rã thành các tài liệu chuyên biệt trong thư mục [docs/architecture/](docs/architecture/).

---

## 1. Mô hình kiến trúc tổng quan

LOCA hoạt động theo mô hình Client-Server phân tán hỗ trợ đa nền tảng và xử lý dữ liệu vị trí không gian địa lý thời gian thực:

```text
+-------------------+  +---------------------+  +------------------+
|    Client Web     |  |    Client Mobile    |  |  Admin Dashboard |
| (Vue 3, Tailwind) |  |   (Expo / Flutter)  |  | (Vue 3, Indigo)  |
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
| **Mobile Client** | [docs/architecture/mobile.md](docs/architecture/mobile.md) | Ứng dụng di động bản đồ cho người dùng cuối | Khung kiến trúc |
| **Database & GIS** | [docs/architecture/database-services.md](docs/architecture/database-services.md) | PostgreSQL 16 + PostGIS, Docker Compose, spatial indexes | Hoạt động |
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



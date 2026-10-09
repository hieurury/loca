# Kiến trúc Backend API (`apps/api`)

Tài liệu này mô tả chi tiết kiến trúc tầng máy chủ API của hệ sinh thái LOCA, bao gồm cấu trúc module, cơ chế kết nối cơ sở dữ liệu TypeORM, module Xác thực & Ủy quyền (Auth Domain), danh sách endpoints, các lớp bảo vệ và lịch sử thay đổi.

---

## 1. Vai trò và Công nghệ
- **Framework**: NestJS (TypeScript, ES Modules, Node.js v24).
- **Mục tiêu**: Cung cấp RESTful API và WebSocket Gateway xử lý dữ liệu không gian thời gian thực cho hệ thống LOCA.
- **Cổng giao tiếp mặc định**: `3000`.
- **Tầng dữ liệu (ORM)**: TypeORM (`@nestjs/typeorm` + `typeorm` + `pg`), kết nối PostgreSQL 16 + PostGIS (`loca_db`).
- **Mã hóa & Xác thực**: `bcrypt` (băm mật khẩu salt 10), `@nestjs/jwt` (JWT Access Token), SHA-256 (băm token xoay vòng trong DB).
- **Validation**: `class-validator`, `class-transformer` với `ValidationPipe` toàn cục.

---

## 2. Quy tắc tổ chức mã nguồn (Module-driven Architecture)
Mỗi tính năng/nghiệp vụ trong hệ thống được đóng gói thành một module độc lập trong thư mục `src/<domain>/`:
- `<domain>.controller.ts`: Tiếp nhận HTTP requests, xử lý routing, validation.
- `<domain>.service.ts`: Xử lý business logic, truy vấn database.
- `<domain>.module.ts`: Khai báo providers, controllers và exports.
- `dto/`: Data Transfer Objects với validation chặt chẽ.
- `entities/`: Định nghĩa thực thể TypeORM ánh xạ 1-1 với bảng PostgreSQL.
- `guards/` & `strategies/`: Lớp bảo vệ xác thực (JWT Guard, Roles Guard).
- `decorators/`: Custom Decorator trích xuất ngữ cảnh (`@CurrentUser()`, `@Roles()`).

---

## 3. Cấu trúc thư mục hiện tại

```text
apps/api/src/
├── auth/
│   ├── decorators/
│   │   ├── current-user.decorator.ts # Trích xuất thông tin user từ JWT
│   │   └── roles.decorator.ts        # Phân quyền vai trò (@Roles)
│   ├── dto/
│   │   ├── forgot-password.dto.ts    # DTO yêu cầu quên mật khẩu
│   │   ├── login.dto.ts              # DTO đăng nhập (identifier + password)
│   │   ├── refresh-token.dto.ts      # DTO xoay vòng token
│   │   ├── register.dto.ts           # DTO đăng ký tài khoản hợp nhất (email, phone, password, fullName - không chọn role)
│   │   ├── reset-password.dto.ts     # DTO đặt lại mật khẩu mới
│   │   └── verify-email.dto.ts       # DTO kích hoạt email
│   ├── entities/
│   │   ├── admin-audit-log.entity.ts # Thực thể bảng admin_audit_logs
│   │   ├── refresh-token.entity.ts   # Thực thể bảng refresh_tokens
│   │   ├── user.entity.ts            # Thực thể bảng users
│   │   └── verification-token.entity.ts # Thực thể bảng verification_tokens
│   ├── enums/
│   │   └── auth.enums.ts             # Enums: UserRole, UserStatus, VerificationType
│   ├── guards/
│   │   ├── jwt-auth.guard.ts         # Guard bảo vệ route bằng Bearer Token
│   │   └── roles.guard.ts            # Guard kiểm tra vai trò người dùng (RBAC)
│   ├── strategies/
│   │   └── jwt.strategy.ts           # Passport JWT Strategy trích xuất & nạp user
│   ├── auth.controller.ts            # Bộ 8 RESTful API Endpoints cho Auth
│   ├── auth.module.ts                # Module đóng gói Auth
│   ├── auth.service.ts               # Nghiệp vụ đăng ký, đăng nhập, khóa brute force, OTP
│   ├── auth.service.spec.ts          # Unit tests AuthService (Vitest, 4 cases)
│   ├── password.service.ts           # Dịch vụ mã hóa & so khớp bcrypt
│   └── token.service.ts              # Dịch vụ JWT, Refresh Token Rotation, SHA-256 hash
├── database/
│   ├── migrations/
│   │   └── 20260925_add_service_revisions.sql  # Migration: rejection_reason + service_revisions table
│   └── database.module.ts            # Cấu hình TypeORM kết nối PostgreSQL loca_db
├── health/
│   ├── health.controller.ts          # Route GET /ping
│   ├── health.service.ts             # Logic trả về { status, message, time }
│   └── health.module.ts              # Module Health
├── map/
│   ├── map.controller.ts             # Route GET /map
│   ├── map.module.ts                 # Module Map
│   └── map.service.ts                # Dịch vụ bản đồ
├── services/
│   ├── dto/
│   │   └── services.dto.ts           # UpdateServiceDto, UpdateOperatingStatusDto, ReviewServiceDto, RejectRevisionDto
│   ├── entities/
│   │   ├── service.entity.ts         # Thực thể bảng services (+ cột rejection_reason)
│   │   └── service-revision.entity.ts # Thực thể bảng service_revisions
│   ├── enums/
│   │   └── services.enums.ts         # Enums: OperatingStatus, ApprovalStatus, LocationType, RevisionStatus
│   ├── services.controller.ts        # 7 endpoints: GET service, PATCH update, PATCH status, GET revisions, approve/reject
│   ├── services.module.ts            # Module đóng gói Services
│   ├── services.service.ts           # Nghiệp vụ: 2-nhánh update, approve/reject service & revision
│   └── services.service.spec.ts      # Unit tests ServicesService (Vitest, 9 cases)
├── app.module.ts                     # Root module nạp DatabaseModule, AuthModule, ServicesModule...
└── main.ts                           # Bootstrap server, ValidationPipe, CORS
```

---

## 4. Chi tiết cơ chế Bảo mật & Xác thực (Auth Domain)

### A. Quản lý Mật khẩu & Khóa tài khoản chống Brute Force
- **Băm mật khẩu**: `PasswordService` sử dụng thuật toán `bcrypt` với 10 vòng salt, bảo đảm chống tấn công từ điển và dò quét bảng cầu vồng.
- **Bảo vệ Brute Force**:
  - Mỗi lần đăng nhập thất bại, hệ thống tăng `failed_login_count` của người dùng.
  - Khi `failed_login_count >= 5`, tài khoản lập tức chuyển sang `status = 'locked'` với thời hạn khóa 15 phút (`locked_until = now() + 15m`).
  - Mọi yêu cầu đăng nhập trong thời gian bị khóa đều bị từ chối với mã HTTP `403 Forbidden` và thông báo thời gian mở lại cụ thể.
  - Sau khi hết thời gian khóa hoặc đăng nhập thành công, hệ thống tự động reset `failed_login_count = 0` và `locked_until = null`.

### B. Cơ chế JWT Access Token & Refresh Token Rotation
- **Access Token**: JWT có thời hạn ngắn (15 phút), chứa payload `{ sub: user.id, email, phone, role }`. Được đính kèm trong header `Authorization: Bearer <token>`.
- **Refresh Token Rotation**:
  - Refresh token sinh chuỗi ngẫu nhiên 96 ký tự hex cryptographically secure.
  - Được băm bằng thuật toán SHA-256 và lưu vào bảng `refresh_tokens` với thời hạn 7 ngày (`expires_at`), liên kết khóa ngoại với `users.id`.
  - Khi client gọi `POST /auth/refresh`, token cũ lập tức bị thu hồi (`revoked_at = now()`) và hệ thống phát hành một cặp token mới.
  - **Chống Replay Attack**: Nếu một refresh token đã bị thu hồi hoặc hết hạn được gửi lên lại, hệ thống từ chối ngay lập tức với mã `401 Unauthorized`.
- **Đăng xuất (Logout)**: `POST /auth/logout` đánh dấu `revoked_at = now()` cho refresh token tương ứng, vô hiệu hóa phiên làm việc.

### C. Mã xác thực (Verification Tokens)
- Hỗ trợ 2 mục đích xác thực: `email_verify` (kích hoạt tài khoản) và `password_reset` (quên mật khẩu).
- Mã OTP 6 chữ số được băm bằng SHA-256 lưu trong bảng `verification_tokens` kèm thời hạn hết hạn (`expires_at`) và thời điểm sử dụng (`used_at`).
- Khi đặt lại mật khẩu thành công, toàn bộ refresh tokens đang hoạt động của người dùng sẽ bị thu hồi tự động để đảm bảo an toàn tối đa.

### D. Mô hình Người dùng 3 lớp (USER, USER_SECURITY, USER_PROFILE) & Quyền sở hữu tài nguyên (Resource Ownership)
- **Cấu trúc 3 lớp bảo mật**:
  1. `USER`: Thực thể cốt lõi (`id`, `email`, `role`, `status`, `email_verified_at`, `created_at`, `updated_at`, `deleted_at`). Bắt buộc email `NOT NULL UNIQUE` và các ràng buộc thời gian nghiêm ngặt (`email_verified_at >= created_at`, `updated_at >= created_at`, `deleted_at >= created_at`).
  2. `USER_SECURITY`: Dữ liệu nhạy cảm tách biệt (`user_id` PK=FK, `password_hash`, `failed_login_count >= 0`, `locked_until`, `locked_reason`, `locked_by` FK -> users.id, `last_login_at`, `password_changed_at`). Không bao giờ gửi về client.
  3. `USER_PROFILE`: Hồ sơ cá nhân (`user_id` PK=FK, `full_name`, `avatar_url`, `background_url`, `gender` enum `MALE`/`FEMALE`, `phone` 10 số, `updated_at`).
- **Tối ưu phản hồi API**: Client chỉ nhận payload gồm `USER` và `USER_PROFILE`, phân tách triệt để các thao tác CRUD và bảo vệ an toàn dữ liệu mật khẩu.
- **Nguyên tắc Resource Ownership**: Người dùng mang vai trò `USER` sở hữu dịch vụ thông qua `services.owner_id = users.id`. Không cấp role `PROVIDER` riêng; kiểm tra quyền truy cập dựa trên quan hệ sở hữu.
- **Quan hệ TypeORM ESM**: Sử dụng kiểu bọc `Relation<T>` của TypeORM để ngăn chặn triệt để lỗi metadata vòng lặp (`ReferenceError: Cannot access 'UserEntity' before initialization`) trong môi trường Node.js ES Modules.

---

## 5. Danh sách API Endpoints hiện tại

| Method | Endpoint | Yêu cầu xác thực | Mô tả nghiệp vụ | Dữ liệu đầu vào / Định dạng phản hồi |
| --- | --- | --- | --- | --- |
| `GET` | `/ping` | Công khai | Kiểm tra sức khỏe máy chủ | `{"status": "ok", "message": "pong", "time": "<ISO>"}` |
| `GET` | `/map` | Công khai | Lấy cấu hình dịch vụ bản đồ | Dữ liệu cấu hình bản đồ |
| `POST` | `/auth/register` | Công khai | Đăng ký tài khoản người dùng mới (Mô hình hợp nhất) | Body: `RegisterDto` (email, fullName, password, phone?)<br>Trả về: `{ user: UserProfile }` (mặc định role USER, không chứa password_hash) |
| `POST` | `/auth/login` | Công khai | Đăng nhập bằng Email hoặc Số điện thoại | Body: `LoginDto`<br>Trả về: `{ accessToken, refreshToken, expiresIn, user }` |
| `POST` | `/auth/refresh` | Công khai | Xoay vòng Refresh Token cấp token mới | Body: `RefreshTokenDto`<br>Trả về: `{ accessToken, refreshToken, expiresIn, user }` |
| `POST` | `/auth/logout` | Công khai | Đăng xuất và thu hồi Refresh Token | Body: `RefreshTokenDto`<br>Trả về: `{"success": true, "message": "Đăng xuất thành công"}` |
| `GET` | `/auth/me` | **Bearer Token** | Lấy thông tin cá nhân của người dùng hiện tại kèm thông tin dịch vụ sở hữu | Header: `Authorization: Bearer <accessToken>`<br>Trả về: Profile người dùng + service info |
| `POST` | `/auth/verify-email` | Công khai | Kích hoạt tài khoản bằng mã OTP email | Body: `VerifyEmailDto`<br>Trả về: `{"success": true, "message": "..."}` |
| `POST` | `/auth/forgot-password`| Công khai | Yêu cầu gửi mã xác thực đặt lại mật khẩu | Body: `ForgotPasswordDto`<br>Trả về: `{"success": true, "message": "..."}` |
| `POST` | `/auth/reset-password` | Công khai | Đặt lại mật khẩu mới với mã xác thực | Body: `ResetPasswordDto`<br>Trả về: `{"success": true, "message": "..."}` |
| `GET` | `/services/categories` | Công khai | Lấy danh sách danh mục dịch vụ đang hoạt động | Trả về: `ServiceCategoryEntity[]` |
| `GET` | `/services/nearby` | Công khai | Quét dịch vụ lân cận theo tọa độ GPS và bán kính không gian PostGIS (`ST_DWithin`, `ST_Distance`) | Query: `NearbyServicesDto` (`lat`, `lng`, `radius`, `category`, `keyword`, `limit`)<br>Trả về: `{ items, count, center, radiusKm }` |
| `GET` | `/services/search` | Công khai | Tìm kiếm và phân trang dịch vụ theo từ khóa, danh mục, tọa độ | Query: `SearchServicesDto` (`q`/`keyword`, `category`, `lat`, `lng`, `page`, `limit`)<br>Trả về: `{ items, total, page, limit, totalPages }` |
| `POST` | `/services` | **Bearer Token** | Đăng ký cơ sở dịch vụ mới cho người dùng | Body: `CreateServiceDto`<br>Trả về: `{ message, service }` |
| `GET` | `/services/:id` | Công khai | Lấy thông tin chi tiết một cơ sở dịch vụ | Trả về: `ServiceEntity` kèm tọa độ kinh/vĩ độ và slug danh mục |
| `PATCH` | `/services/:id` | **Chủ sở hữu/Admin** | Cập nhật dịch vụ (2 nhánh: pending/rejected→direct; approved→revision) | Body: `UpdateServiceDto`<br>Trả về: `{ directUpdate, message, service? revision? }` |
| `PATCH` | `/services/:id/status` | **Chủ sở hữu/Admin** | Toggle trạng thái vận hành kèm thời hạn tạm dừng `pausedUntil` | Body: `UpdateOperatingStatusDto`<br>Trả về: `ServiceEntity` |
| `GET` | `/services/:id/revisions` | **Chủ sở hữu/Admin** | Lịch sử đề xuất chỉnh sửa của dịch vụ | Trả về: `ServiceRevisionEntity[]` |
| `POST` | `/services/:id/approve` | **Admin** | Duyệt dịch vụ đang pending (không có revision) | Trả về: `ServiceEntity` với approval_status='APPROVED' |
| `POST` | `/services/:id/reject` | **Admin** | Từ chối dịch vụ đang pending | Body: `ReviewServiceDto`<br>Trả về: `ServiceEntity` với rejection_reason |
| `POST` | `/services/:id/suspend` | **Admin** | Đình chỉ dịch vụ vi phạm kèm lý do và thời hạn | Body: `SuspendServiceDto`<br>Trả về: `ServiceEntity` với approval_status='SUSPENDED' |
| `POST` | `/services/:id/unsuspend` | **Admin** | Hủy đình chỉ và khôi phục hoạt động cho dịch vụ | Trả về: `ServiceEntity` với approval_status='APPROVED' |
| `POST` | `/services/:id/revisions/:revisionId/approve` | **Admin** | Duyệt revision: copy nội dung sang services, approval_status không đổi | Trả về: `{ service, revision }` |
| `POST` | `/services/:id/revisions/:revisionId/reject` | **Admin** | Từ chối revision: services không đổi nội dung, ghi rejection_reason | Body: `RejectRevisionDto`<br>Trả về: `{ service, revision }` |
| `GET` | `/api/v1/admin/stats` | **Admin** | Lấy thống kê tổng quan thực tế cho Dashboard từ PostgreSQL | Trả về: `DashboardStatsResult` (services, users, pendingRequests, reports) |
| `GET` | `/api/v1/admin/services` | **Admin** | Lấy danh sách dịch vụ thực tế phân trang, lọc, tìm kiếm | Query: `AdminQueryServicesDto`<br>Trả về: `PaginatedResult<ServiceItem>` |
| `GET` | `/api/v1/admin/services/:id` | **Admin** | Lấy chi tiết dịch vụ thực tế | Trả về: `ServiceDetail` |
| `POST` | `/api/v1/admin/services/:id/approve` | **Admin** | Duyệt dịch vụ thật | Trả về: `ServiceEntity` |
| `POST` | `/api/v1/admin/services/:id/reject` | **Admin** | Từ chối dịch vụ thật kèm lý do | Body: `AdminRejectServiceDto` |
| `POST` | `/api/v1/admin/services/:id/suspend` | **Admin** | Đình chỉ dịch vụ thật kèm lý do và thời hạn | Body: `AdminSuspendServiceDto` |
| `POST` | `/api/v1/admin/services/:id/unsuspend` | **Admin** | Hủy đình chỉ dịch vụ thật | Trả về: `ServiceEntity` |
| `GET` | `/api/v1/admin/users` | **Admin** | Lấy danh sách người dùng thực tế phân trang, lọc, tìm kiếm | Query: `AdminQueryUsersDto`<br>Trả về: `PaginatedResult<UserItem>` |
| `GET` | `/api/v1/admin/users/:id` | **Admin** | Lấy chi tiết tài khoản người dùng thực tế | Trả về: `UserItem` |
| `PATCH` | `/api/v1/admin/users/:id/lock` | **Admin** | Khóa tài khoản người dùng thật | Trả về: `{ success, message }` |
| `PATCH` | `/auth/profile` | **Bearer Token** | Cập nhật thông tin cá nhân người dùng (`USER_PROFILE`) | Body: `UpdateProfileDto` (`fullName`, `avatarUrl`, `backgroundUrl`, `phone`, `gender`, `address`) |
| `POST` | `/auth/change-password` | **Bearer Token** | Đổi mật khẩu tài khoản (`USER_SECURITY`) | Body: `ChangePasswordDto` (`currentPassword`, `newPassword`) |
| `GET` | `/services/categories` | Công khai | Lấy danh sách danh mục hoạt động kèm types và modules | Trả về: `ServiceCategory[]` lồng `types` & `modules` |
| `GET` | `/services/types` | Công khai | Lấy danh sách loại hình dịch vụ con (tùy chọn lọc `?category=slug/uuid`) | Trả về: `ServiceType[]` kèm modules |
| `PATCH` | `/services/:id/presence` | **Chủ sở hữu** | Cập nhật vị trí realtime (`live_location`) & trạng thái hoạt động | Body: `UpdatePresenceDto` (`status`, `pausedUntil`, `locationSharingEnabled`, `latitude`, `longitude`, `accuracyM`) |
| `GET` | `/api/v1/admin/services/:id/moderation-events` | **Admin** | Lấy lịch sử sự kiện kiểm duyệt của dịch vụ (`SERVICE_MODERATION_EVENT`) | Trả về: `ServiceModerationEvent[]` |
| `GET` | `/directions` | Công khai | Chỉ đường giao thông Goong Maps (Optional Auth + Rate limit 60req/m) | Query: `origin`, `destination`, `vehicle` |

---

## 6. Lịch sử thay đổi cục bộ

| Ngày | Thay đổi | Chi tiết |
| --- | --- | --- |
| 2026-09-21 | Khởi tạo module Health | Xóa boilerplate hello world, tạo endpoint `/ping` và bật CORS |
| 2026-09-23 | Hiện thực hóa toàn diện Auth Domain | Tích hợp TypeORM kết nối PostgreSQL loca_db; xây dựng 4 entities (users, refresh_tokens, verification_tokens, admin_audit_logs); triển khai AuthService, TokenService, PasswordService, JwtStrategy, RolesGuard, AuthController với 8 endpoints; kiểm thử tích hợp 27/27 test case đạt 100% |
| 2026-09-23 | Tinh giản Mô hình Người dùng hợp nhất | Loại bỏ `role` khỏi `RegisterDto`, gán mặc định `customer` cho mọi đăng ký mới; dịch vụ là thực thể liên kết khóa ngoại với `users.id`; sửa lỗi ESM circular dependency bằng TypeORM `Relation<T>` |
| 2026-09-23 | Nạp dotenv Đa tầng & Fallback Map Key | Bổ sung cơ chế nạp .env đa tầng tại main.ts (quét root và apps/api/.env); đồng bộ .env ra root; bổ sung fallback Goong Map API & MapTiles key trong MapService giúp endpoint `/map` luôn cung cấp đầy đủ key |
| 2026-09-25 | Xây dựng module Services với revision workflow | Thêm cột `rejection_reason` vào bảng `services`; tạo bảng `service_revisions` với ENUM `revision_status` và unique partial index; xây dựng ServicesModule (entity, DTO, service, controller) với luồng 2 nhánh (pending/rejected→direct; approved→revision), Admin approve/reject service và revision (transaction-safe); ghi `admin_audit_logs`; 9 unit tests đạt 100% (Vitest); migration SQL chạy thành công trên loca_db |
| 2026-09-25 | Xây dựng AdminModule kết nối dữ liệu thật | Xây dựng module Admin backend (`AdminModule`, `AdminController`, `AdminService`, DTOs) cung cấp trọn bộ endpoint `/api/v1/admin/*` (stats, services, users, lock/unlock, approve/reject); loại bỏ hoàn toàn mock data trong hệ thống; liên kết chặt chẽ với cơ sở dữ liệu thực tế PostgreSQL |
| 2026-09-28 | Phát triển Không gian Dịch vụ & Tra cứu Bản đồ (Task 45) | Bổ sung endpoint public `GET /services/categories`, `GET /services/nearby` (PostGIS `ST_DWithin`, `ST_Distance`), `GET /services/search` (từ khóa, danh mục, tọa độ, phân trang); mở public `GET /services/:id` trả về kinh độ/vĩ độ/slug danh mục; phân cấp Guard JWT/Roles xuống method-level cho các thao tác bảo mật; hoàn tất tích hợp hệ sinh thái hiển thị bản đồ đa danh mục |
| 2026-10-02 | Tái cấu trúc toàn diện kiến trúc CSDL & Phân quyền | Chuẩn hóa ENUMs sang UPPERCASE; áp dụng mô hình Resource Ownership (loại bỏ role PROVIDER, mọi người dùng là USER sở hữu service); bổ sung cơ chế đình chỉ SUSPENDED (kèm lý do, thời hạn, người đình chỉ) và tạm dừng PAUSED (thời hạn); thêm trọn bộ endpoints suspend và unsuspend ở cả ServicesController và AdminController; đồng bộ database clean seed |
| 2026-10-04 | Tái cấu trúc theo Sơ đồ lớp (Class Diagram) & Hoàn thiện Base API (Task 57 & Task 58) | Tách `USER_SECURITY` và `USER_PROFILE`; tạo thực thể `SERVICE_CATEGORY`, `SERVICE_TYPE`, `CONFIG_MODULE`, `SERVICE_TYPE_MODULE`, `SERVICE_PRESENCE`, `SERVICE_MODERATION_EVENT`; thêm `PATCH /auth/profile`, `POST /auth/change-password`, `GET /services/types`, `PATCH /services/:id/presence`, `GET /api/v1/admin/services/:id/moderation-events`; hỗ trợ định vị realtime live location; 100% monorepo build & test pass |
| 2026-10-06 | Tích hợp Swagger OpenAPI & Lập tài liệu API Auth (Task 61) | Cài đặt và cấu hình `@nestjs/swagger` tại `/docs` và `/api/docs`; bổ sung Swagger decorators cho AuthController và các DTO; dọn dẹp sạch tài khoản người dùng trong CSDL (`loca-postgres`); biên soạn tài liệu chi tiết 10 API Auth Domain tại `docs/api/auth.md` |



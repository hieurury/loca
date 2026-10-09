# Danh sách công việc đợt 7 (Tasks 61 - 70)

File này ghi nhận chi tiết các công việc từ Task 61 đến Task 70 theo quy trình của `kien-truc-va-nhat-ky-cong-viec`.

---

## Task 61. Thiết lập Swagger OpenAPI, làm sạch tài khoản CSDL và lập tài liệu chi tiết API Auth (docs/api/auth.md)

- Mô tả: 
  1. Xóa toàn bộ dữ liệu tài khoản người dùng trong CSDL PostgreSQL (`loca-postgres`) theo yêu cầu làm sạch môi trường.
  2. Cài đặt và cấu hình Swagger UI / OpenAPI (@nestjs/swagger) cho backend API (`apps/api`), gắn các tag và decorator tài liệu hóa sơ đồ API.
  3. Xây dựng tài liệu chi tiết toàn bộ các API thuộc Auth Domain (địa chỉ, phương thức HTTP, headers, body, mục đích, phân tích các trường, ví dụ JSON request/response và mã lỗi) lưu trữ tại `docs/api/auth.md`.
  4. Cập nhật tài liệu kiến trúc hệ thống và đồng bộ trạng thái task.
- Thời gian nhận: 2026-10-06 15:05
- Thời gian cập nhật gần nhất: 2026-10-06 15:14
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu dữ liệu người dùng ra `backup/db/users_before_clear_20261006.sql` và thực hiện xóa toàn bộ tài khoản trong DB (`TRUNCATE TABLE users CASCADE`).
- [x] Cài đặt `@nestjs/swagger` và `swagger-ui-express` cho `apps/api`.
- [x] Cấu hình Swagger OpenAPI trong `apps/api/src/main.ts` tại `/docs` và `/api/docs`.
- [x] Bổ sung Swagger decorators (@ApiTags, @ApiOperation, @ApiResponse, @ApiBearerAuth) cho AuthController và các Auth DTOs (Register, Login, Refresh, Me, Profile, ChangePassword, VerifyEmail, ForgotPassword, ResetPassword).
- [x] Thêm @ApiTags cho các controllers còn lại (services, admin, map, upload, health).
- [x] Soạn thảo tài liệu kỹ thuật chi tiết toàn diện `docs/api/auth.md` và `docs/api/auth/index.md` đầy đủ địa chỉ API, công dụng, headers, request json và response json.
- [x] Kiểm thử Swagger UI và biên dịch `npm run build` thành công 100%.
- [x] Cập nhật tài liệu kiến trúc (`docs/ARCHITECTURE.md`, `docs/architecture/backend-api.md`).

Ghi chú xử lý:
- 2026-10-06 15:05 — Đang nhận: Tiếp nhận yêu cầu: clear sạch tài khoản trong DB, thiết lập Swagger OpenAPI cho hệ thống API hiện tại, và lập tài liệu chi tiết chuyên sâu về các API Auth vào thư mục docs/api/auth (file `docs/api/auth.md`).

---

## Task 62. Rà soát và đồng bộ kiến trúc CSDL theo mô tả sơ đồ lớp chi tiết (User & Service Domain)

- Mô tả: Tiếp nhận mô tả chi tiết sơ đồ lớp cho các nhóm bảng USER, USER_SECURITY, USER_PROFILE, SERVICE, SERVICE_PRESENCE, SERVICE_TYPE, SERVICE_CATEGORY, SERVICE_TYPE_MODULE, CONFIG_MODULE. Thực hiện rà soát toàn bộ schema init.sql, entity TypeORM, ERD PlantUML và tài liệu database-services.md để phát hiện và sửa chữa các điểm dư thừa, thiếu sót hoặc chưa đúng so với mô tả nghiệp vụ mới.
- Thời gian nhận: 2026-10-07 14:22
- Thời gian cập nhật gần nhất: 2026-10-07 14:28
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu `init.sql` vào `backup/db/init_20261007-1422.sql` trước khi sửa.
- [x] Rà soát và chỉnh sửa `init.sql`: cập nhật ràng buộc, kiểu dữ liệu, NOT NULL theo mô tả mới.
- [x] Rà soát và chỉnh sửa `database-erd.puml`: đồng bộ PlantUML với schema mới.
- [x] Cập nhật `docs/architecture/database-services.md`: đồng bộ mô tả bảng, enum, lịch sử thay đổi.
- [x] Cập nhật `task/MASTER_TASK.md` đồng bộ.

Ghi chú xử lý:
- 2026-10-07 14:22 — Đang nhận: Tiếp nhận mô tả chi tiết 9 lớp CSDL (USER, USER_SECURITY, USER_PROFILE, SERVICE, SERVICE_PRESENCE, SERVICE_TYPE, SERVICE_CATEGORY, SERVICE_TYPE_MODULE, CONFIG_MODULE). Phạm vi: rà soát `init.sql`, ERD PlantUML, tài liệu `database-services.md`. Sao lưu đã tạo tại `backup/db/init_20261007-1422.sql`.
- 2026-10-07 14:28 — Hoàn thành: Đã rà soát toàn bộ schema và phát hiện + sửa các vấn đề sau:
  1. Lỗi nghiêm trọng: `service_moderation_events.acted_by` là `VARCHAR(36)` không có FK ràng buộc thực sự → sửa thành `UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT` trong cả `init.sql` và entity TypeORM.
  2. Bổ sung index `idx_sme_acted_by` cho cột FK mới.
  3. Cập nhật comment ENUM `moderation_action` bổ sung `REJECTED` (đã có trong enum TypeScript nhưng thiếu trong comment SQL).
  4. Cập nhật bảng danh mục ENUM trong `database-services.md`: thêm `user_gender`, `revision_status`; sửa tham chiếu bảng `operating_status`; cập nhật giá trị `verification_type` sang UPPERCASE; loại bỏ `location_type` không còn dùng.
  5. Đồng bộ ERD `database-erd.puml`: sửa `acted_by` (uuid FK), `reviewed_by` (uuid FK), thêm quan hệ `users → service_moderation_events`.
  6. TypeScript biên dịch thành công 0 lỗi sau tất cả thay đổi.
  File bị ảnh hưởng: `apps/api/src/database/schema/init.sql`, `apps/api/src/services/entities/service-moderation-event.entity.ts`, `docs/architecture/database-erd.puml`, `docs/architecture/database-services.md`.

---

## Task 63. Bổ sung CRUD còn thiếu cho Services Domain (Provider + Admin) và sửa bug nhỏ

- Mô tả: Dựa trên kết quả phân tích CRUD, bổ sung các endpoint còn thiếu theo thứ tự ưu tiên: (P1) GET /services/my, DELETE /services/:id, DELETE /services/:id/revisions/:revisionId cho Provider; (P2) DELETE + PATCH role cho Admin/Users; (P3) Admin CRUD cho service_categories, service_types, config_modules. Đồng thời sửa các bug nhỏ trong DTO và query.
- Thời gian nhận: 2026-10-07 14:34
- Thời gian cập nhật gần nhất: 2026-10-07 14:47
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sửa bug: import thừa `LocationType`, thêm `@IsDateString` cho `pausedUntil` trong `services.dto.ts`.
- [x] Sửa bug: fix join query `getModerationEvents` trong `admin.service.ts`.
- [x] Thêm `GET /services/my` + service method `getMyServices`.
- [x] Thêm `DELETE /services/:id` (Provider xóa mềm dịch vụ của mình) + service method.
- [x] Thêm `DELETE /services/:id/revisions/:revisionId` (Provider hủy revision) + service method.
- [x] Thêm `DELETE /api/v1/admin/users/:id` + `PATCH /api/v1/admin/users/:id/role`.
- [x] Thêm Admin CRUD cho `service_categories`, `service_types`, `config_modules`.
- [x] Kiểm tra TypeScript biên dịch không lỗi (`nest build` exit code 0).

Ghi chú xử lý:
- 2026-10-07 14:47 — Hoàn thành: Đã bổ sung đầy đủ 100% các API CRUD còn thiếu và sửa toàn bộ lỗi được chỉ ra trong báo cáo phân tích CRUD:
  1. Provider Services CRUD:
     - `GET /services/my`: Lấy danh sách dịch vụ của Provider (phân trang, lọc theo approvalStatus & operatingStatus).
     - `DELETE /services/:id`: Provider xóa mềm dịch vụ của mình (chuyển presence sang OFFLINE).
     - `DELETE /services/:id/revisions/:revisionId`: Provider hủy đề xuất revision PENDING sang CANCELLED.
  2. Admin Users CRUD:
     - `DELETE /api/v1/admin/users/:id`: Xóa mềm người dùng và chuyển trạng thái DEACTIVATED (bảo vệ không xóa admin / chính mình).
     - `PATCH /api/v1/admin/users/:id/role`: Phân quyền / đổi vai trò (USER, ADMIN) kèm ghi nhận AdminAuditLog.
  3. Admin Metadata CRUD:
     - `service_categories`: Đầy đủ GET list, GET detail, POST create, PATCH update, DELETE (kiểm tra ràng buộc con).
     - `service_types`: Đầy đủ GET list (lọc theo category), GET detail, POST create, PATCH update, DELETE (kiểm tra dịch vụ phụ thuộc).
     - `config_modules`: Đầy đủ GET list, GET detail, POST create, PATCH update, DELETE.
  4. Sửa lỗi DTO & SQL:
     - Sửa import thừa `LocationType`, thêm `@IsDateString` cho `pausedUntil` trong `services.dto.ts`.
     - Sửa JOIN query ép kiểu `acted_by::text` trong `admin.service.ts:getModerationEvents`.
  5. Biên dịch `npm run build` thành công 100%, 0 lỗi TypeScript.
  File bị ảnh hưởng: `apps/api/src/services/dto/services.dto.ts`, `apps/api/src/services/services.service.ts`, `apps/api/src/services/services.controller.ts`, `apps/api/src/admin/dto/admin.dto.ts`, `apps/api/src/admin/admin.module.ts`, `apps/api/src/admin/admin.service.ts`, `apps/api/src/admin/admin.controller.ts`, `task/TASK_7.md`.

---

## Task 64. Chuẩn hóa chức năng Đăng nhập: Chỉ chấp nhận đăng nhập bằng Email

- Mô tả: Chỉnh sửa chức năng Đăng nhập trên toàn bộ hệ thống (Backend API, Web Client, Admin Dashboard) để chỉ chấp nhận đăng nhập bằng địa chỉ Email (loại bỏ cơ chế đăng nhập bằng số điện thoại). Cập nhật validation DTO với @IsEmail, form giao diện người dùng, Swagger API docs và tài liệu kỹ thuật.
- Thời gian nhận: 2026-10-08 13:06
- Thời gian cập nhật gần nhất: 2026-10-08 13:13
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Chỉnh sửa `LoginDto` (`apps/api/src/auth/dto/login.dto.ts`): Bắt buộc kiểm tra định dạng email với `@IsEmail()`, chuẩn hóa trường `email`, hỗ trợ transform fallback từ `identifier`.
- [x] Rà soát `AuthService.login` (`apps/api/src/auth/auth.service.ts`): Đảm bảo chỉ đăng nhập và tra cứu theo email.
- [x] Cập nhật giao diện Đăng nhập Web Client (`apps/web/src/pages/AuthPage.vue`): Đổi nhãn, placeholder và client validation sang email.
- [x] Cập nhật API client và Auth Store (`apps/web/src/services/auth.service.ts`, `apps/web/src/store/auth.ts`): Chuẩn hóa payload `email`.
- [x] Cập nhật Admin Client (`apps/admin/src/pages/LoginPage.vue`, `apps/admin/src/services/auth.service.ts`): Đảm bảo gửi payload `email`.
- [x] Cập nhật tài liệu API Auth (`docs/api/auth.md`, `docs/api/auth/index.md`) và Swagger description trong AuthController.
- [x] Kiểm tra type check & build cho cả API và Web/Admin (100% build thành công).

Ghi chú xử lý:
- 2026-10-08 13:06 — Đang nhận: Tiếp nhận yêu cầu chỉnh lại tính năng đăng nhập, hiện tại chỉ chấp nhận đăng nhập bằng email. Tiền hành rà soát backend DTO, service, Web Client và Admin Client.
- 2026-10-08 13:13 — Hoàn thành: Đã thực hiện hoàn tất 100% yêu cầu:
  1. Backend API (`apps/api`):
     - `LoginDto`: Bắt buộc kiểm tra `@IsEmail()`, chuẩn hóa trường `email`, dùng `@Transform` hỗ trợ fallback nếu client gửi qua `identifier`. Nếu gửi số điện thoại hay chuỗi không phải email sẽ bị chặn với mã lỗi 400 Bad Request.
     - `AuthService.login`: Tra cứu người dùng duy nhất bằng `email: lowercasedEmail`, không hỗ trợ số điện thoại.
     - `AuthController.login`: Cập nhật Swagger annotation phản ánh đăng nhập bằng email.
  2. Web Client (`apps/web`):
     - `AuthPage.vue`: Nhãn đổi thành "Địa chỉ Email", placeholder "Nhập địa chỉ email của bạn", type "email", client-side regex validation định dạng email RFC.
     - `auth.service.ts` & `auth.ts`: Chuẩn hóa LoginPayload sang `{ email, password }`.
  3. Admin Dashboard (`apps/admin`):
     - `adminAuthService.login`: Đồng bộ gửi payload `email`.
  4. Tài liệu: Cập nhật `docs/api/auth.md` và `docs/api/auth/index.md`.
  5. Cả 3 ứng dụng (`api`, `web`, `admin`) đều biên dịch `npm run build` thành công không có lỗi.
  File bị ảnh hưởng: `apps/api/src/auth/dto/login.dto.ts`, `apps/api/src/auth/auth.service.ts`, `apps/api/src/auth/auth.controller.ts`, `apps/web/src/pages/AuthPage.vue`, `apps/web/src/services/auth.service.ts`, `apps/web/src/store/auth.ts`, `apps/admin/src/services/auth.service.ts`, `docs/api/auth.md`, `docs/api/auth/index.md`, `task/TASK_7.md`, `task/MASTER_TASK.md`.


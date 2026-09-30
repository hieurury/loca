# Kiến trúc Database & Hạ tầng Dịch vụ (`services/`)

Tài liệu này mô tả chi tiết kiến trúc Cơ sở dữ liệu (CSDL) hiện tại của hệ thống LOCA, bao gồm hạ tầng Docker, sơ đồ thực thể các bảng, kiểu dữ liệu không gian PostGIS, các quy ước thiết kế và quy tắc bắt buộc khi thao tác chỉnh sửa schema.

---

## 1. Tổng quan hạ tầng & Công nghệ

- **Hệ quản trị CSDL**: PostgreSQL 16 (image `postgis/postgis:16-3.4-alpine`), kích hoạt sẵn tiện ích mở rộng PostGIS 3.4.
- **Cache / Realtime Broker**: Redis 7 (`redis:7-alpine`).
- **Môi trường chạy local**: Docker Compose tại thư mục `services/` (container `loca-postgres` và `loca_redis`).
- **Cổng giao tiếp**:
  - PostgreSQL: `5432`
  - Redis: `6379`
- **ORM / Migration Tool**: **Chưa chốt** (đang cân nhắc giữa TypeORM hoặc Prisma). Agent và lập trình viên không được tự ý giả định một ORM cụ thể khi sinh code — phải kiểm tra `package.json` hoặc xác nhận trước khi viết entity/schema.

---

## 2. Cấu hình biến môi trường & Bảo mật

Hệ thống sử dụng hai bộ biến môi trường độc lập cho hạ tầng và ứng dụng:

| Phạm vi | Tiền tố biến | Ví dụ biến môi trường | Giá trị mặc định (Compose) |
| --- | --- | --- | --- |
| **Docker Compose** (`services/`) | `POSTGRES_*` | `POSTGRES_USER`<br>`POSTGRES_PASSWORD`<br>`POSTGRES_DB`<br>`POSTGRES_PORT` | `loca_user`<br>`0772`<br>`loca_db`<br>`5432` |
| **Backend API** (`apps/api/`) | `DATABASE_*` | `DATABASE_HOST`<br>`DATABASE_PORT`<br>`DATABASE_USER`<br>`DATABASE_PASSWORD`<br>`DATABASE_NAME`<br>`DATABASE_URL` | Đồng bộ thủ công theo cấu hình Compose |

> [!WARNING]
> - Hai bộ biến này **đặt tên tiền tố khác nhau** (`POSTGRES_*` cho compose, `DATABASE_*` cho backend). Tuyệt đối **không** tự ý đổi tên biến ở một phía mà không đồng bộ phía còn lại.
> - File `.env` chứa mật khẩu và secret thật. Tuyệt đối **không** in nguyên văn giá trị secret ra log/màn hình và **không** commit file `.env` vào kho mã nguồn.

---

## 3. Sơ đồ cấu trúc bảng hiện có

Cơ sở dữ liệu hiện tại được chia thành 2 phân hệ (domain) độc lập:

### A. Nhóm Xác thực & Tài khoản (Auth Domain)

File nguồn DDL gốc: `auth_tables.sql` (bắt buộc chạy trước vì chứa bảng gốc `users`).

```text
users (Bảng tài khoản gốc)
 ├──< refresh_tokens        (FK: user_id -> users.id, ON DELETE CASCADE)
 ├──< verification_tokens   (FK: user_id -> users.id, ON DELETE CASCADE)
 └──< admin_audit_logs      (FK: admin_id -> users.id, ON DELETE RESTRICT)
```

- `users.role`: Kiểu ENUM `user_role` (`customer`, `provider`, `admin`) — 3 vai trò cố định của hệ thống, không dùng bảng `roles` riêng.
- `users.status`: Kiểu ENUM `user_status` (`active`, `locked`, `pending_verification`).
- **Không có bảng `provider_profiles`**: Toàn bộ thông tin nghiệp vụ vận hành của nhà cung cấp được gắn trực tiếp ở bảng `services`, không nằm ở cấp tài khoản người dùng.

### B. Nhóm Dịch vụ & Địa điểm (Service Domain)

File nguồn DDL gốc: `service_tables.sql` (chạy sau nhóm Auth vì có FK tham chiếu tới `users.id`).

```text
service_categories (Bảng danh mục, do Admin quản trị)
       │
       ▼ category_id
users ──┐
       │ provider_id
       ▼
    services (Dịch vụ / Địa điểm cung cấp)
       │
       ▼ service_id
service_menu_items (Danh sách món / mục dịch vụ của từng service)
```

- `services.provider_id` → `users.id` trực tiếp: Ràng buộc "chỉ user có role = provider mới được tạo service" được kiểm tra và đảm bảo ở tầng ứng dụng (application/service layer), không dùng CHECK constraint join bảng chéo trong Postgres.
- `services.category_id` → `service_categories.id` (`ON DELETE RESTRICT`).
- `services.approved_by` → `users.id` (FK tùy chọn lưu admin duyệt dịch vụ).
- `services.avatar_url` / `cover_image_url`: 2 cột ảnh đại diện và ảnh bìa cố định. Nếu có nhu cầu mở rộng bộ sưu tập ảnh (gallery) sau này sẽ tách bảng `service_images` riêng (chưa triển khai).
- `service_menu_items`: Bảng quan hệ 1-N lưu các món/hạng mục dịch vụ cụ thể thuộc về 1 `services`.

---

## 4. Danh mục các kiểu ENUM tùy biến trong CSDL

| Tên kiểu ENUM | Các giá trị cho phép | Bảng sử dụng | Diễn giải nghiệp vụ |
| --- | --- | --- | --- |
| `user_role` | `customer`, `provider`, `admin` | `users.role` | Phân quyền tài khoản trong hệ thống |
| `user_status` | `active`, `locked`, `pending_verification` | `users.status` | Trạng thái hoạt động của tài khoản |
| `location_type` | `fixed`, `mobile` | `services.location_type` | Loại hình điểm dịch vụ (cố định hoặc lưu động) |
| `service_status` | `available`, `busy`, `inactive`, `offline` | `services.status` | Trạng thái sẵn sàng phục vụ của dịch vụ |
| `approval_status` | `pending`, `approved`, `rejected` | `services.approval_status` | Trạng thái kiểm duyệt dịch vụ từ Quản trị viên |
| `verification_type` | `email_verify`, `password_reset` | `verification_tokens.type` | Loại mã xác thực token (kích hoạt email / đặt lại mật khẩu) |

---

## 5. Tính năng Không gian địa lý & PostGIS (GIS Spatial Capabilities)

- **Cột tọa độ địa lý**: `services.location` sử dụng kiểu dữ liệu `GEOGRAPHY(POINT, 4326)` của PostGIS (hệ tọa độ WGS 84 chuẩn toàn cầu). Lưu trữ cả kinh độ (lon) và vĩ độ (lat) dưới dạng Point chuẩn, không tách thành 2 cột số thực rời rạc.
- **Chỉ mục không gian**: Index GiST được thiết lập trực tiếp trên cột tọa độ:
  ```sql
  CREATE INDEX idx_services_location_gist ON public.services USING gist (location);
  ```
- **Hàm truy vấn không gian cốt lõi**:
  - `ST_DWithin(location, ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography, radius_in_meters)`: Tìm kiếm dịch vụ nằm trong bán kính quy định (tính theo mét trên mặt cầu elip Trái Đất).
  - `ST_Distance(location, ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography)`: Tính toán khoảng cách thực tế giữa người dùng và dịch vụ.

---

## 6. Quy ước thiết kế CSDL (Design Conventions)

Khi tạo mới hoặc điều chỉnh bảng, bắt buộc tuân thủ nghiêm ngặt các quy ước sau:

1. **Khóa chính (PK)**: Sử dụng kiểu `UUID PRIMARY KEY DEFAULT gen_random_uuid()` cho mọi bảng.
2. **Kiểu thời gian**: Dùng `TIMESTAMPTZ` (timestamp with time zone), tuyệt đối không dùng `TIMESTAMP` trần. Mọi bảng đều có cặp cột theo dõi:
   - `created_at TIMESTAMPTZ DEFAULT now() NOT NULL`
   - `updated_at TIMESTAMPTZ DEFAULT now() NOT NULL`
3. **Xóa mềm (Soft Delete)**: Các bảng trọng yếu cần lưu vết lịch sử (như `users`, `services`) phải có cột `deleted_at TIMESTAMPTZ NULL` thay vì xóa dòng vật lý.
4. **Quy tắc Enum vs Bảng riêng**:
   - Giá trị hữu hạn, cố định, hiếm khi thay đổi (role, status, type) → dùng kiểu `ENUM` của PostgreSQL.
   - Dữ liệu có thể mở rộng, chỉnh sửa hoặc quản lý bởi người dùng cuối (như danh mục dịch vụ) → tạo bảng riêng (`service_categories`).
5. **Quy chuẩn đặt tên (Naming Conventions)**:
   - Tất cả tên bảng, tên cột, tên index, tên constraint đều dùng `snake_case`.
   - Tên bảng ở dạng số nhiều (`users`, `services`, `admin_audit_logs`).
   - Cột khóa ngoại (FK) có định dạng `<tên_bảng_số_ít>_id` (ví dụ: `provider_id`, `service_id`, `admin_id`).
6. **Chỉ mục (Indexing)**: Luôn tạo index B-Tree cho mọi cột khóa ngoại (`FK`), các cột dùng để filter thường xuyên (`status`, `approval_status`, `role`), và index GiST cho cột dữ liệu không gian (`location`).
7. **Phân tách ranh giới nghiệp vụ (Domain Isolation)**: Không gộp thông tin của hai domain khác nhau vào cùng một bảng. Thông tin tài khoản xác thực (Auth) và thông tin kinh doanh dịch vụ (Service) phải nằm tách biệt ở hai bảng riêng.

---

## 7. Quy tắc bắt buộc khi Agent chỉnh sửa Schema CSDL

1. **Không sửa đè file SQL đã áp dụng**: Nếu schema đã chạy trên DB thật, không sửa trực tiếp file cũ mà phải tạo file migration mới theo thứ tự (ví dụ: `migrations/002_add_xxx.sql`).
2. **Không xóa cột / đổi kiểu phá hủy dữ liệu**: Tuyệt đối không xóa cột hoặc thay đổi kiểu dữ liệu của bảng đang có dữ liệu khi chưa có xác nhận từ người dùng.
3. **Thao tác với ENUM**: Có thể mở rộng giá trị ENUM bằng `ALTER TYPE ... ADD VALUE`, nhưng **tuyệt đối không xóa giá trị ENUM** đang tồn tại.
4. **Quy tắc thiết kế quan hệ 1-N**: Nếu một dịch vụ phát sinh nhiều bản ghi cùng loại (nhiều ảnh, nhiều món, nhiều đánh giá) → tách bảng quan hệ 1-nhiều riêng (như mẫu `service_menu_items`). Nếu chỉ là thuộc tính đơn lẻ duy nhất → thêm cột vào bảng `services`.
5. **Bổ sung Index kèm Foreign Key**: Khi tạo mới bất kỳ FK nào, luôn bổ sung lệnh tạo index tương ứng trong cùng lượt thay đổi.

---

## 8. Trạng thái đối soát thực tế trên Container `loca-postgres`

| Tên bảng | Số lượng cột | Kiểu khóa chính | Index đã tạo | Trạng thái trên DB thật |
| --- | --- | --- | --- | --- |
| `users` | 15 | UUID (`gen_random_uuid`) | `users_pkey`, `users_email_key`, `users_phone_key`, `idx_users_role`, `idx_users_status` | Khớp 100% |
| `refresh_tokens` | 6 | UUID (`gen_random_uuid`) | `refresh_tokens_pkey`, `idx_refresh_tokens_user_id`, `idx_refresh_tokens_token_hash` | Khớp 100% |
| `verification_tokens` | 7 | UUID (`gen_random_uuid`) | `verification_tokens_pkey`, `idx_verification_tokens_user_id` | Khớp 100% |
| `admin_audit_logs` | 8 | UUID (`gen_random_uuid`) | `admin_audit_logs_pkey`, `idx_admin_audit_logs_admin_id` | Khớp 100% |
| `service_categories` | 6 | UUID (`gen_random_uuid`) | `service_categories_pkey`, `service_categories_name_key`, `service_categories_slug_key` | Khớp 100% |
| `services` | 18 | UUID (`gen_random_uuid`) | `services_pkey`, `idx_services_provider_id`, `idx_services_category_id`, `idx_services_status`, `idx_services_approval_status`, `idx_services_location_gist` | Khớp 100% |
| `service_menu_items` | 8 | UUID (`gen_random_uuid`) | `service_menu_items_pkey`, `idx_service_menu_items_service_id` | Khớp 100% |

---

## 9. Lịch sử thay đổi cục bộ

| Ngày | Thay đổi | Chi tiết |
| --- | --- | --- |
| 2026-09-21 | Khởi tạo Docker Compose | Thiết lập PostgreSQL 16 + PostGIS Alpine với persistent volume và healthcheck |
| 2026-09-23 | Đồng bộ toàn diện kiến trúc CSDL LOCA | Ghi nhận chi tiết schema Auth & Service domains, 6 kiểu enum, các quy ước thiết kế, quy tắc chỉnh sửa schema và đối soát khớp 100% với container Docker loca-postgres |


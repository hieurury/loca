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

### C. Sơ đồ thực thể PlantUML (Entity Relationship Diagram)

Sơ đồ ERD trực quan hóa toàn bộ 7 thực thể, 6 kiểu ENUM, khóa chính (PK), khóa ngoại (FK), chỉ mục độc nhất (UQ) và mối quan hệ giữa các bảng. File mã nguồn độc lập lưu tại [database-erd.puml](file:///home/hieurury/Programs/LUAN%20VAN%20TOT%20NGHIEP/Projects/docs/architecture/database-erd.puml).

```plantuml
@startuml loca_database_erd
!theme plain
skinparam linetype ortho
skinparam roundcorner 6
skinparam shadowing false
skinparam handwritten false

skinparam class {
    BackgroundColor #FFFFFF
    ArrowColor #0F6E56
    BorderColor #CBD5E1
    HeaderBackgroundColor #F1F5F9
}

skinparam package {
    BackgroundColor #F8FAFC
    BorderColor #94A3B8
    FontColor #0F6E56
    FontStyle bold
}

title LOCA — Sơ đồ quan hệ thực thể Cơ sở dữ liệu (PostgreSQL 16 + PostGIS)

package "Auth Domain (Xác thực & Tài khoản)" {
  entity "users" as users {
    * id : uuid [PK]
    --
    email : varchar(255) [UQ]
    phone : varchar(20) [UQ]
    * password_hash : varchar(255)
    * full_name : varchar(255)
    avatar_url : text
    * role : user_role
    * status : user_status
    email_verified_at : timestamptz
    phone_verified_at : timestamptz
    * failed_login_count : smallint
    locked_until : timestamptz
    * created_at : timestamptz
    * updated_at : timestamptz
    deleted_at : timestamptz
  }

  entity "refresh_tokens" as refresh_tokens {
    * id : uuid [PK]
    --
    * user_id : uuid [FK]
    * token_hash : varchar(255)
    device_info : text
    * expires_at : timestamptz
    revoked_at : timestamptz
    * created_at : timestamptz
  }

  entity "verification_tokens" as verification_tokens {
    * id : uuid [PK]
    --
    * user_id : uuid [FK]
    * code_hash : varchar(255)
    * type : verification_type
    * expires_at : timestamptz
    used_at : timestamptz
    * created_at : timestamptz
  }

  entity "admin_audit_logs" as admin_audit_logs {
    * id : uuid [PK]
    --
    * admin_id : uuid [FK]
    * action : varchar(255)
    * target_type : varchar(255)
    target_id : uuid
    metadata : jsonb
    * created_at : timestamptz
  }
}

package "Service Domain (Dịch vụ & Địa điểm)" {
  entity "service_categories" as service_categories {
    * id : uuid [PK]
    --
    * name : varchar(255) [UQ]
    * slug : varchar(255) [UQ]
    icon_url : text
    * is_active : boolean
    * created_at : timestamptz
    * updated_at : timestamptz
  }

  entity "services" as services {
    * id : uuid [PK]
    --
    * provider_id : uuid [FK]
    * category_id : uuid [FK]
    * name : varchar(255)
    description : text
    avatar_url : text
    cover_image_url : text
    phone : varchar(20)
    address : text
    location : geography(Point, 4326)
    * location_type : location_type
    * location_sharing_enabled : boolean
    location_updated_at : timestamptz
    location_accuracy_m : numeric
    * status : service_status
    * approval_status : approval_status
    approved_by : uuid [FK]
    approved_at : timestamptz
    * created_at : timestamptz
    * updated_at : timestamptz
    deleted_at : timestamptz
  }

  entity "service_menu_items" as service_menu_items {
    * id : uuid [PK]
    --
    * service_id : uuid [FK]
    * name : varchar(255)
    description : text
    price : numeric
    image_url : text
    * is_available : boolean
    * display_order : smallint
    * created_at : timestamptz
    * updated_at : timestamptz
  }
}

package "Enums (Kiểu dữ liệu liệt kê)" {
  enum "user_role" as user_role {
    customer
    provider
    admin
  }

  enum "user_status" as user_status {
    active
    locked
    pending_verification
  }

  enum "location_type" as location_type {
    fixed
    mobile
  }

  enum "service_status" as service_status {
    available
    busy
    inactive
    offline
  }

  enum "approval_status" as approval_status {
    pending
    approved
    rejected
  }

  enum "verification_type" as verification_type {
    email_verify
    password_reset
  }
}

' Quan hệ Khóa ngoại (Foreign Keys)
users ||--o{ refresh_tokens : "user_id\n(CASCADE)"
users ||--o{ verification_tokens : "user_id\n(CASCADE)"
users ||--o{ admin_audit_logs : "admin_id\n(RESTRICT)"

users ||--o{ services : "provider_id\n(CASCADE)"
users ||--o{ services : "approved_by\n(RESTRICT)"
service_categories ||--o{ services : "category_id\n(RESTRICT)"
services ||--o{ service_menu_items : "service_id\n(CASCADE)"

' Tham chiếu kiểu Enum
users ..> user_role : "role"
users ..> user_status : "status"
verification_tokens ..> verification_type : "type"
services ..> location_type : "location_type"
services ..> service_status : "status"
services ..> approval_status : "approval_status"

@enduml
```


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
| 2026-09-23 | Bổ sung sơ đồ quan hệ PlantUML ERD | Thiết kế và tích hợp sơ đồ quan hệ thực thể PlantUML chi tiết (7 bảng, 6 enums, quan hệ FK) vào docs và tạo file database-erd.puml |



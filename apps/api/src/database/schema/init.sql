-- =============================================================================
-- LOCA Database - Schema khởi tạo chuẩn (init.sql)
-- PostgreSQL 16 + PostGIS
-- Kiến trúc: Resource Ownership, phân vai USER / ADMIN
-- Theo sơ đồ lớp: USER, USER_SECURITY, USER_PROFILE,
--                 SERVICE_CATEGORY, SERVICE_TYPE, CONFIG_MODULE, SERVICE_TYPE_MODULE,
--                 SERVICE, SERVICE_PRESENCE, SERVICE_REVISION, SERVICE_MODERATION_EVENT
-- Cập nhật: 2026-10-07
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =============================================================================
-- ENUM TYPES (UPPERCASE)
-- =============================================================================

-- role: ADMIN | USER
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
    CREATE TYPE user_role AS ENUM ('USER', 'ADMIN');

END IF;

END $$;

-- status: ACTIVE | LOCKED | PENDING_VERIFICATION | DEACTIVATED
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_status') THEN
    CREATE TYPE user_status AS ENUM ('ACTIVE', 'PENDING_VERIFICATION', 'LOCKED', 'DEACTIVATED');
  END IF;
END $$;

-- gender: MALE | FEMALE (USER_PROFILE)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_gender') THEN
    CREATE TYPE user_gender AS ENUM ('MALE', 'FEMALE');
  END IF;
END $$;

-- status: AVAILABLE | BUSY | PAUSED | OFFLINE  (SERVICE_PRESENCE)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'operating_status') THEN
    CREATE TYPE operating_status AS ENUM ('AVAILABLE', 'BUSY', 'PAUSED', 'OFFLINE');
  END IF;
END $$;

-- approval_status: PENDING | APPROVED | REJECTED | SUSPENDED  (SERVICE)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'approval_status') THEN
    CREATE TYPE approval_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED');
  END IF;
END $$;

-- status: PENDING | APPROVED | REJECTED | CANCELLED  (SERVICE_REVISION)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'revision_status') THEN
    CREATE TYPE revision_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
  END IF;
END $$;

-- status: PENDING | APPROVED | REJECTED | CANCELLED  (SERVICE_PROFILE)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'service_profile_status') THEN
    CREATE TYPE service_profile_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
  END IF;
END $$;

-- action: APPROVED | REJECTED | SUSPENDED | UNSUSPENDED  (SERVICE_MODERATION_EVENT)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'moderation_action') THEN
    CREATE TYPE moderation_action AS ENUM ('APPROVED', 'REJECTED', 'SUSPENDED', 'UNSUSPENDED');
  END IF;
END $$;

-- =============================================================================
-- BẢNG: users
-- Thông tin tài khoản cốt lõi (auth).
-- Dữ liệu bảo mật → user_security | Dữ liệu hiển thị → user_profiles
-- =============================================================================
CREATE TABLE IF NOT EXISTS users (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),

-- Thông tin đăng nhập
email VARCHAR(255) NOT NULL UNIQUE,

-- Phân quyền hệ thống
role user_role NOT NULL DEFAULT 'USER',

-- Trạng thái tài khoản
status user_status NOT NULL DEFAULT 'PENDING_VERIFICATION',
email_verified_at TIMESTAMPTZ,

-- Timestamps + soft delete
created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
deleted_at TIMESTAMPTZ,

-- Ràng buộc thời gian theo sơ đồ lớp (kèm dung sai 1s chống trôi mili-giây giữa app và DB)
CONSTRAINT chk_users_email_verified_at CHECK (email_verified_at IS NULL OR email_verified_at >= created_at - INTERVAL '1 second'),
    CONSTRAINT chk_users_updated_at CHECK (updated_at >= created_at - INTERVAL '1 second'),
    CONSTRAINT chk_users_deleted_at CHECK (deleted_at IS NULL OR deleted_at >= created_at - INTERVAL '1 second')
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);

CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);

CREATE INDEX IF NOT EXISTS idx_users_status ON users (status);

CREATE INDEX IF NOT EXISTS idx_users_deleted_at ON users (deleted_at)
WHERE
    deleted_at IS NULL;

-- =============================================================================
-- BẢNG: user_security
-- Dữ liệu bảo mật tách biệt (mật khẩu, khóa tài khoản).
-- PK = FK → users.id (1-1)
-- =============================================================================

CREATE TABLE IF NOT EXISTS user_security (
    user_id             UUID PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,

    password_hash       VARCHAR(255) NOT NULL,

-- Chống brute force
failed_login_count INT NOT NULL DEFAULT 0 CHECK (failed_login_count >= 0),
locked_until TIMESTAMPTZ,
locked_reason VARCHAR(500),
locked_by UUID REFERENCES users (id) ON DELETE SET NULL, -- FK → users.id (Admin đã khóa)

-- Audit
last_login_at       TIMESTAMPTZ,
    password_changed_at TIMESTAMPTZ
);

-- =============================================================================
-- BẢNG: user_profiles
-- Thông tin hiển thị / hồ sơ cá nhân của người dùng.
-- PK = FK → users.id (1-1)
-- =============================================================================
CREATE TABLE IF NOT EXISTS user_profiles (
    user_id UUID PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    full_name VARCHAR(255) NOT NULL,
    avatar_url TEXT,
    background_url TEXT,
    gender user_gender,
    phone VARCHAR(10) CHECK (
        phone IS NULL
        OR (
            length(phone) = 10
            AND phone ~ '^[0-9]{10}$'
        )
    ),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =============================================================================
-- BẢNG: refresh_tokens
-- Quản lý phiên đăng nhập (JWT Refresh Token Rotation)
-- =============================================================================
CREATE TABLE IF NOT EXISTS refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    token_hash VARCHAR(255) NOT NULL,
    device_info TEXT,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens (user_id);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_token_hash ON refresh_tokens (token_hash);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_expires ON refresh_tokens (expires_at)
WHERE
    revoked_at IS NULL;

-- =============================================================================
-- BẢNG: verification_tokens
-- Token xác thực email / OTP / reset mật khẩu
-- =============================================================================
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'verification_type') THEN
    CREATE TYPE verification_type AS ENUM ('EMAIL_VERIFY', 'PHONE_OTP', 'PASSWORD_RESET');

END IF;

END $$;

CREATE TABLE IF NOT EXISTS verification_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    code_hash VARCHAR(255) NOT NULL,
    type verification_type NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_verification_tokens_user_id ON verification_tokens (user_id);

-- =============================================================================
-- BẢNG: service_categories
-- Danh mục dịch vụ cấp cao nhất của hệ thống LOCA.
-- Ví dụ: Ẩm thực, Làm đẹp, Sức khỏe, Sửa chữa, Di chuyển, Lưu trú, Giải trí
-- =============================================================================
CREATE TABLE IF NOT EXISTS service_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    slug VARCHAR(100) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    description VARCHAR(500),
    is_active BOOLEAN NOT NULL DEFAULT true,
    sort_order SMALLINT NOT NULL DEFAULT 99,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_service_categories_slug ON service_categories (slug);

CREATE INDEX IF NOT EXISTS idx_service_categories_sort ON service_categories (sort_order)
WHERE
    is_active = true;

-- =============================================================================
-- BẢNG: service_types
-- Loại hình dịch vụ con trong một danh mục.
-- Ví dụ: Danh mục "Ẩm thực" → Types: Quán ăn, Cafe, Fastfood, Thực phẩm
-- =============================================================================
CREATE TABLE IF NOT EXISTS service_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    category_id UUID NOT NULL REFERENCES service_categories (id) ON DELETE RESTRICT,
    slug VARCHAR(100) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    description VARCHAR(500),
    is_active BOOLEAN NOT NULL DEFAULT true,
    sort_order SMALLINT NOT NULL DEFAULT 99
);

CREATE INDEX IF NOT EXISTS idx_service_types_category_id ON service_types (category_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_service_types_slug ON service_types (slug);

-- =============================================================================
-- BẢNG: config_modules
-- Danh sách module tính năng có thể bật cho dịch vụ (plug-and-play).
-- Ví dụ: order_food, booking_service, ride_hailing, delivery
-- =============================================================================
CREATE TABLE IF NOT EXISTS config_modules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    code VARCHAR(100) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    description VARCHAR(500),
    is_active BOOLEAN NOT NULL DEFAULT true,
    sort_order SMALLINT NOT NULL DEFAULT 99
);

-- =============================================================================
-- BẢNG: service_type_modules
-- Bảng nối (N-N): ServiceType ↔ ConfigModule
-- Xác định module nào được bật mặc định cho từng loại hình dịch vụ.
-- =============================================================================
CREATE TABLE IF NOT EXISTS service_type_modules (
    service_type_id UUID NOT NULL REFERENCES service_types (id) ON DELETE CASCADE,
    config_module_id UUID NOT NULL REFERENCES config_modules (id) ON DELETE CASCADE,
    is_enabled BOOLEAN NOT NULL DEFAULT true,
    PRIMARY KEY (
        service_type_id,
        config_module_id
    )
);

CREATE INDEX IF NOT EXISTS idx_stm_service_type_id ON service_type_modules (service_type_id);

CREATE INDEX IF NOT EXISTS idx_stm_config_module_id ON service_type_modules (config_module_id);

-- =============================================================================
-- BẢNG: services
-- Thực thể dịch vụ cốt lõi do người dùng tạo, Admin phê duyệt.
-- approval_status: PENDING | APPROVED | REJECTED | SUSPENDED
--
-- Dữ liệu tách biệt:
--   - Trạng thái vận hành & GPS → service_presence
--   - Lịch sử kiểm duyệt       → service_moderation_events
--   - Đề xuất chỉnh sửa        → service_revisions
-- =============================================================================
CREATE TABLE IF NOT EXISTS services (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),

-- FK → users.id (chủ sở hữu — Resource Ownership Model)
owner_id UUID NOT NULL REFERENCES users (id) ON DELETE RESTRICT,

-- FK → service_types.id (loại hình dịch vụ)
service_type_id UUID NOT NULL REFERENCES service_types (id) ON DELETE RESTRICT,

-- Nội dung thông tin dịch vụ
name VARCHAR(255) NOT NULL,
description TEXT,
avatar_url TEXT,
background_url TEXT,
phone VARCHAR(20),
website VARCHAR(255),
address TEXT,

-- Tọa độ địa chỉ cố định (địa điểm kinh doanh)
base_location GEOGRAPHY (POINT, 4326),

-- Trạng thái phê duyệt nội dung (Admin review)
approval_status approval_status NOT NULL DEFAULT 'PENDING',
rejection_reason TEXT,

-- Trạng thái bật/tắt hoạt động kinh doanh (Chủ dịch vụ / Admin điều khiển)
is_active BOOLEAN NOT NULL DEFAULT true,

-- Con trỏ đến phiên bản hồ sơ đã được duyệt (APPROVED)
published_profile_id UUID,

-- Thời điểm bị đình chỉ gần nhất (>= created_at)
suspended_at TIMESTAMPTZ,

-- Thời hạn bị đình chỉ (nếu approval_status = 'SUSPENDED'; NULL = vô thời hạn)
suspended_until TIMESTAMPTZ,

-- Timestamps + soft delete
created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_services_owner_id ON services (owner_id);

CREATE INDEX IF NOT EXISTS idx_services_service_type_id ON services (service_type_id);

CREATE INDEX IF NOT EXISTS idx_services_approval ON services (approval_status)
WHERE
    deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_services_is_active ON services (is_active)
WHERE
    deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_services_deleted_at ON services (deleted_at)
WHERE
    deleted_at IS NULL;

-- Index không gian (GIST) cho ST_DWithin — chỉ index dịch vụ đang APPROVED
CREATE INDEX IF NOT EXISTS idx_services_base_location_gist ON services USING GIST (base_location)
WHERE
    deleted_at IS NULL
    AND approval_status = 'APPROVED';

-- =============================================================================
-- BẢNG: service_profiles
-- Các phiên bản hồ sơ dịch vụ (nội dung chi tiết & xét duyệt phiên bản)
-- status: PENDING | APPROVED | REJECTED | CANCELLED
-- =============================================================================
CREATE TABLE IF NOT EXISTS service_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    service_id UUID NOT NULL REFERENCES services (id) ON DELETE CASCADE,
    version_no INT NOT NULL DEFAULT 1,
    name VARCHAR(255),
    description TEXT,
    avatar_url TEXT,
    background_url TEXT,
    phone VARCHAR(20),
    website VARCHAR(255),
    address TEXT,
    base_location TEXT,
    connection_details JSONB NOT NULL DEFAULT '{}'::jsonb,
    status service_profile_status NOT NULL DEFAULT 'PENDING',
    rejection_reason VARCHAR(1000),
    reviewed_by UUID REFERENCES users (id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_service_profiles_service_id ON service_profiles (service_id);

CREATE INDEX IF NOT EXISTS idx_service_profiles_reviewed_by ON service_profiles (reviewed_by);

CREATE UNIQUE INDEX IF NOT EXISTS uidx_service_profiles_pending ON service_profiles (service_id)
WHERE
    status = 'PENDING';

-- FK từ services.published_profile_id -> service_profiles.id
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_services_published_profile'
  ) THEN
    ALTER TABLE services
      ADD CONSTRAINT fk_services_published_profile
      FOREIGN KEY (published_profile_id) REFERENCES service_profiles (id) ON DELETE SET NULL;

END IF;

END $$;

-- =============================================================================
-- BẢNG: service_presence
-- Trạng thái vận hành & vị trí GPS thời gian thực của dịch vụ.
-- PK = FK → services.id (1-1)
-- Tách biệt để tối ưu write throughput khi cập nhật GPS liên tục.
-- status: AVAILABLE | BUSY | PAUSED | OFFLINE
-- =============================================================================

CREATE TABLE IF NOT EXISTS service_presence (
    service_id                  UUID PRIMARY KEY REFERENCES services (id) ON DELETE CASCADE,

    status                      operating_status NOT NULL DEFAULT 'OFFLINE',
    paused_until                TIMESTAMPTZ,  -- hẹn giờ khi status = 'PAUSED'

-- GPS thời gian thực (dịch vụ di động)
live_location               GEOGRAPHY(POINT, 4326),
    location_accuracy_m         NUMERIC(10, 2),
    location_sharing_enabled    BOOLEAN NOT NULL DEFAULT false,
    location_updated_at         TIMESTAMPTZ,

    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index không gian cho live_location (dịch vụ di động đang chia sẻ vị trí)
CREATE INDEX IF NOT EXISTS idx_service_presence_live_location_gist ON service_presence USING GIST (live_location)
WHERE
    location_sharing_enabled = true
    AND status = 'AVAILABLE';

CREATE INDEX IF NOT EXISTS idx_service_presence_status ON service_presence (status);

-- =============================================================================
-- BẢNG: service_revisions
-- Đề xuất chỉnh sửa nội dung dịch vụ (Provider gửi, Admin duyệt).
-- status: PENDING | APPROVED | REJECTED | CANCELLED
-- Ràng buộc: mỗi dịch vụ chỉ có 1 revision PENDING tại một thời điểm.
-- =============================================================================
CREATE TABLE IF NOT EXISTS service_revisions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),

-- FK → services.id
service_id UUID NOT NULL REFERENCES services (id) ON DELETE CASCADE,

-- Nội dung đề xuất (mirror các trường của services)
name VARCHAR(255) NOT NULL,
description TEXT,
avatar_url TEXT,
background_url TEXT,
phone VARCHAR(20),
website VARCHAR(255),
address TEXT,
base_location GEOGRAPHY (POINT, 4326),

-- Trạng thái review
status revision_status NOT NULL DEFAULT 'PENDING',
rejection_reason VARCHAR(1000),

-- Admin đã review
reviewed_by     UUID REFERENCES users (id) ON DELETE SET NULL,
    reviewed_at     TIMESTAMPTZ,

    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Unique partial index: mỗi dịch vụ chỉ có 1 revision PENDING
CREATE UNIQUE INDEX IF NOT EXISTS idx_service_revisions_one_pending ON service_revisions (service_id)
WHERE
    status = 'PENDING';

CREATE INDEX IF NOT EXISTS idx_service_revisions_service_id ON service_revisions (service_id);

CREATE INDEX IF NOT EXISTS idx_service_revisions_status ON service_revisions (status);

-- =============================================================================
-- BẢNG: service_moderation_events
-- Lịch sử kiểm duyệt dịch vụ (audit trail không thể xóa).
-- Mỗi hành động APPROVED / SUSPENDED / UNSUSPENDED của Admin → 1 event.
-- Thay thế các cột rải rác: approved_by, approved_at, suspension_reason...
-- =============================================================================
CREATE TABLE IF NOT EXISTS service_moderation_events (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),

-- FK → services.id
service_id UUID NOT NULL REFERENCES services (id) ON DELETE CASCADE,
action moderation_action NOT NULL,

-- Lý do: bắt buộc khi action = 'SUSPENDED'
reason VARCHAR(1000),

-- Thời hạn đình chỉ (chỉ khi action = 'SUSPENDED'; NULL = vô thời hạn)
suspended_until TIMESTAMPTZ,

-- Admin đã thực hiện (FK → users.id, SET NULL khi admin bị xóa để bảo toàn lịch sử)
acted_by        UUID NOT NULL REFERENCES users (id) ON DELETE RESTRICT,

    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sme_service_id ON service_moderation_events (service_id);

CREATE INDEX IF NOT EXISTS idx_sme_acted_by ON service_moderation_events (acted_by);

CREATE INDEX IF NOT EXISTS idx_sme_action ON service_moderation_events (action);

CREATE INDEX IF NOT EXISTS idx_sme_created_at ON service_moderation_events (created_at DESC);

-- =============================================================================
-- BẢNG: admin_audit_logs
-- Nhật ký hành động của Admin (general audit trail)
-- =============================================================================
CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    admin_id UUID NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    action VARCHAR(100) NOT NULL,
    target_type VARCHAR(100) NOT NULL,
    target_id UUID,
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_admin_id ON admin_audit_logs (admin_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_target ON admin_audit_logs (target_type, target_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON admin_audit_logs (action);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON admin_audit_logs (created_at DESC);

-- =============================================================================
-- PHÂN HỆ YÊU CẦU DỊCH VỤ & ĐẶT PHƯƠNG TIỆN (SERVICE REQUEST - RIDE HAILING)
-- =============================================================================

-- 1. ENUM TYPES
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'customer_demand_status') THEN
    CREATE TYPE customer_demand_status AS ENUM ('OPEN', 'MATCHED', 'EXPIRED', 'CANCELLED');

END IF;

END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'service_request_direction') THEN
    CREATE TYPE service_request_direction AS ENUM ('CUSTOMER_TO_PROVIDER', 'PROVIDER_TO_CUSTOMER');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'service_request_status') THEN
    CREATE TYPE service_request_status AS ENUM (
      'PENDING_ACCEPTANCE',
      'ACCEPTED',
      'REJECTED',
      'EXPIRED',
      'CANCELLED',
      'COMPLETED'
    );
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'trip_session_status') THEN
    CREATE TYPE trip_session_status AS ENUM (
      'ON_THE_WAY',
      'DRIVER_ARRIVED',
      'CUSTOMER_CONFIRMED',
      'BOTH_CONFIRMED',
      'CANCELLED'
    );
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_penalty_type') THEN
    CREATE TYPE user_penalty_type AS ENUM (
      'WARNING',
      'LOCK_REQUEST_15M',
      'LOCK_REQUEST_1H',
      'LOCK_REQUEST_24H'
    );
  END IF;
END $$;

-- =============================================================================
-- BẢNG: service_module_configs
-- Quản lý trạng thái bật/tắt module tính năng trên từng cơ sở dịch vụ
-- =============================================================================
CREATE TABLE IF NOT EXISTS service_module_configs (
    service_id UUID NOT NULL REFERENCES services (id) ON DELETE CASCADE,
    module_code VARCHAR(100) NOT NULL,
    is_enabled BOOLEAN NOT NULL DEFAULT true,
    config_data JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (service_id, module_code)
);

CREATE INDEX IF NOT EXISTS idx_smc_service_code ON service_module_configs (service_id, module_code);

CREATE INDEX IF NOT EXISTS idx_smc_module_enabled ON service_module_configs (module_code, is_enabled);

-- =============================================================================
-- BẢNG: customer_demands
-- Nhu cầu tìm xe công khai của hành khách xung quanh
-- =============================================================================
CREATE TABLE IF NOT EXISTS customer_demands (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    customer_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    module_code VARCHAR(100) NOT NULL DEFAULT 'ride_hailing',
    pickup_location GEOGRAPHY (POINT, 4326) NOT NULL,
    pickup_address TEXT NOT NULL,
    destination_location GEOGRAPHY (POINT, 4326),
    destination_address TEXT,
    note VARCHAR(255),
    status customer_demand_status NOT NULL DEFAULT 'OPEN',
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customer_demands_location_gist ON customer_demands USING GIST (pickup_location)
WHERE
    status = 'OPEN';

CREATE INDEX IF NOT EXISTS idx_customer_demands_status ON customer_demands (status);

CREATE INDEX IF NOT EXISTS idx_customer_demands_customer_id ON customer_demands (customer_id);

-- =============================================================================
-- BẢNG: service_requests
-- Giao dịch yêu cầu kết nối và trạng thái cuốc xe (30s countdown)
-- =============================================================================
CREATE TABLE IF NOT EXISTS service_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    direction service_request_direction NOT NULL,
    customer_id UUID NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    service_id UUID NOT NULL REFERENCES services (id) ON DELETE RESTRICT,
    provider_id UUID NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    demand_id UUID REFERENCES customer_demands (id) ON DELETE SET NULL,
    pickup_location GEOGRAPHY (POINT, 4326) NOT NULL,
    pickup_address TEXT NOT NULL,
    destination_location GEOGRAPHY (POINT, 4326),
    destination_address TEXT,
    estimated_distance_m NUMERIC(10, 2),
    estimated_duration_s INT,
    status service_request_status NOT NULL DEFAULT 'PENDING_ACCEPTANCE',
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_service_requests_customer ON service_requests (customer_id, status);

CREATE INDEX IF NOT EXISTS idx_service_requests_service ON service_requests (service_id, status);

CREATE INDEX IF NOT EXISTS idx_service_requests_provider ON service_requests (provider_id, status);

CREATE INDEX IF NOT EXISTS idx_service_requests_pending ON service_requests (status)
WHERE
    status = 'PENDING_ACCEPTANCE';

-- =============================================================================
-- BẢNG: service_trip_sessions
-- Phiên kết nối kênh riêng sau ghép nối thành công & xác nhận kết tập
-- =============================================================================
CREATE TABLE IF NOT EXISTS service_trip_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    request_id UUID NOT NULL UNIQUE REFERENCES service_requests (id) ON DELETE CASCADE,
    room_code VARCHAR(100) NOT NULL UNIQUE,
    status trip_session_status NOT NULL DEFAULT 'ON_THE_WAY',
    driver_arrived_at TIMESTAMPTZ,
    customer_confirmed_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sts_room_code ON service_trip_sessions (room_code);

CREATE INDEX IF NOT EXISTS idx_sts_request_id ON service_trip_sessions (request_id);

CREATE INDEX IF NOT EXISTS idx_sts_status ON service_trip_sessions (status);

-- =============================================================================
-- BẢNG: service_cancellations
-- Nhật ký chi tiết các lượt hủy cuốc
-- =============================================================================
CREATE TABLE IF NOT EXISTS service_cancellations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    request_id UUID NOT NULL REFERENCES service_requests (id) ON DELETE CASCADE,
    cancelled_by UUID NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    cancelled_role VARCHAR(20) NOT NULL,
    phase VARCHAR(30) NOT NULL,
    reason_code VARCHAR(100) NOT NULL,
    reason_text TEXT,
    is_penalty_applied BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cancellations_user ON service_cancellations (cancelled_by, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_cancellations_request ON service_cancellations (request_id);

-- =============================================================================
-- BẢNG: user_penalties
-- Quản lý hình phạt tài khoản vi phạm lạm dụng hủy cuốc
-- =============================================================================
CREATE TABLE IF NOT EXISTS user_penalties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    penalty_type user_penalty_type NOT NULL,
    reason TEXT NOT NULL,
    cancellation_id UUID REFERENCES service_cancellations (id) ON DELETE SET NULL,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_penalties_user ON user_penalties (user_id, expires_at);
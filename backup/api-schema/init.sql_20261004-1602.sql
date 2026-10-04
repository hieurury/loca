-- =============================================================================
-- LOCA Database - Schema khoi tao chuan (init.sql)
-- PostgreSQL 16 + PostGIS
-- Kien truc: Resource Ownership, vai tro he thong USER / ADMIN
-- Toan bo cac gia tri ENUM va trang thai duoc chuan hoa UPPERCASE
-- Cap nhat: 2026-10-02
-- =============================================================================

-- Kich hoat PostGIS extension (bat buoc cho luu tru toa do dia ly)
CREATE EXTENSION IF NOT EXISTS postgis;

-- Kich hoat pgcrypto extension (de su dung gen_random_uuid())
CREATE EXTENSION IF NOT EXISTS "pgcrypto";


-- =============================================================================
-- ENUM TYPES (UPPERCASE)
-- =============================================================================

-- 1. Vai tro he thong (System Role)
-- Mọi người dùng đều là USER (khách hàng tiêu dùng & có thể đăng ký dịch vụ).
-- ADMIN là người quản trị toàn hệ thống.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
    CREATE TYPE user_role AS ENUM ('USER', 'ADMIN');
  END IF;
END $$;

-- 2. Trang thai tai khoan nguoi dung (Account Status)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_status') THEN
    CREATE TYPE user_status AS ENUM ('ACTIVE', 'PENDING_VERIFICATION', 'LOCKED', 'DEACTIVATED');
  END IF;
END $$;

-- 3. Trang thai van hanh cua dich vu (Provider operating status)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'operating_status') THEN
    CREATE TYPE operating_status AS ENUM ('AVAILABLE', 'BUSY', 'PAUSED', 'OFFLINE');
  END IF;
END $$;

-- 4. Trang thai phe duyet / kiem duyet noi dung dich vu (Admin review)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'approval_status') THEN
    CREATE TYPE approval_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED');
  END IF;
END $$;

-- 5. Kieu hinh vi tri dich vu (Co dinh / Di dong)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'location_type') THEN
    CREATE TYPE location_type AS ENUM ('FIXED', 'MOBILE');
  END IF;
END $$;

-- 6. Trang thai de xuat sua doi dich vu (Revision status)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'revision_status') THEN
    CREATE TYPE revision_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
  END IF;
END $$;


-- =============================================================================
-- BANG: users
-- Luu thong tin tai khoan nguoi dung (USER, ADMIN)
-- =============================================================================
CREATE TABLE IF NOT EXISTS users (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Thong tin dang nhap
    email                   VARCHAR(255) UNIQUE,
    phone                   VARCHAR(20) UNIQUE,
    password_hash           VARCHAR(255) NOT NULL,

    -- Thong tin ca nhan hien thi
    full_name               VARCHAR(255) NOT NULL,
    avatar_url              TEXT,

    -- Phan quyen he thong
    role                    user_role NOT NULL DEFAULT 'USER',

    -- Trang thai tai khoan
    status                  user_status NOT NULL DEFAULT 'PENDING_VERIFICATION',
    email_verified_at       TIMESTAMPTZ,
    phone_verified_at       TIMESTAMPTZ,

    -- Bao mat: gioi han dang nhap that bai
    failed_login_count      SMALLINT NOT NULL DEFAULT 0,
    locked_until            TIMESTAMPTZ,

    -- Timestamps + soft delete
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at              TIMESTAMPTZ,

    CONSTRAINT users_email_or_phone_required CHECK (
        email IS NOT NULL OR phone IS NOT NULL
    )
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users (email) WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_phone ON users (phone) WHERE phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);
CREATE INDEX IF NOT EXISTS idx_users_deleted_at ON users (deleted_at) WHERE deleted_at IS NULL;


-- =============================================================================
-- BANG: refresh_tokens
-- Luu refresh token de quan ly phien dang nhap
-- =============================================================================
CREATE TABLE IF NOT EXISTS refresh_tokens (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    token           TEXT NOT NULL UNIQUE,
    expires_at      TIMESTAMPTZ NOT NULL,
    revoked         BOOLEAN NOT NULL DEFAULT false,
    revoked_at      TIMESTAMPTZ,
    ip_address      VARCHAR(45),
    user_agent      TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_token ON refresh_tokens (token);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_expires ON refresh_tokens (expires_at) WHERE revoked = false;


-- =============================================================================
-- BANG: verification_tokens
-- Luu token xac thuc email / OTP / reset mat khau
-- =============================================================================
CREATE TABLE IF NOT EXISTS verification_tokens (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    token       TEXT NOT NULL UNIQUE,
    type        VARCHAR(50) NOT NULL,   -- 'EMAIL_VERIFY', 'PHONE_OTP', 'PASSWORD_RESET'
    expires_at  TIMESTAMPTZ NOT NULL,
    used_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_verification_tokens_user_id ON verification_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_verification_tokens_token ON verification_tokens (token);


-- =============================================================================
-- BANG: service_categories
-- Danh muc dich vu: 8 danh muc chuan cua he thong LOCA
-- =============================================================================
CREATE TABLE IF NOT EXISTS service_categories (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(255) NOT NULL,
    slug        VARCHAR(100) NOT NULL UNIQUE,
    icon_url    TEXT,
    sort_order  SMALLINT NOT NULL DEFAULT 99,
    is_active   BOOLEAN NOT NULL DEFAULT true,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_service_categories_slug ON service_categories (slug);
CREATE INDEX IF NOT EXISTS idx_service_categories_sort ON service_categories (sort_order) WHERE is_active = true;


-- =============================================================================
-- BANG: services
-- Dich vu do nguoi dung (chu so huu) tao lap, Admin phe duyet
-- =============================================================================
CREATE TABLE IF NOT EXISTS services (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- FK -> users.id (chu so huu dich vu)
    provider_id                 UUID NOT NULL
                                    REFERENCES users (id)
                                    ON DELETE RESTRICT,

    -- FK -> service_categories.id
    category_id                 UUID NOT NULL
                                    REFERENCES service_categories (id)
                                    ON DELETE RESTRICT,

    -- Thong tin noi dung dich vu
    name                        VARCHAR(255) NOT NULL,
    description                 TEXT,
    avatar_url                  TEXT,
    cover_image_url             TEXT,
    phone                       VARCHAR(20),
    website                     VARCHAR(255),
    address                     TEXT,

    -- Toa do dia ly (GEOGRAPHY POINT, SRID 4326, don vi: met)
    location                    GEOGRAPHY(POINT, 4326),
    location_type               location_type,
    service_type_slug           VARCHAR(64),
    service_config              JSONB NOT NULL DEFAULT '{}',
    location_sharing_enabled    BOOLEAN NOT NULL DEFAULT false,
    location_updated_at         TIMESTAMPTZ,
    location_accuracy_m         NUMERIC(10, 2),

    -- Trang thai van hanh (Provider chu dong bat/tat)
    status                      operating_status NOT NULL DEFAULT 'OFFLINE',
    paused_until                TIMESTAMPTZ, -- Thoi gian hen gio tam dung (neu status = 'PAUSED')

    -- Trang thai phe duyet & dinh chi (Admin review / moderation)
    approval_status             approval_status NOT NULL DEFAULT 'PENDING',
    rejection_reason            TEXT,
    approved_by                 UUID REFERENCES users (id) ON DELETE SET NULL,
    approved_at                 TIMESTAMPTZ,

    -- Thong tin dinh chi dich vu (neu approval_status = 'SUSPENDED')
    suspension_reason           TEXT,
    suspended_until             TIMESTAMPTZ, -- Han ket thuc dinh chi (NULL = vo thoi han)
    suspended_at                TIMESTAMPTZ,
    suspended_by                UUID REFERENCES users (id) ON DELETE SET NULL,

    -- Timestamps + soft delete
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at                  TIMESTAMPTZ
);

-- Chi so tim kiem va loc
CREATE INDEX IF NOT EXISTS idx_services_provider_id ON services (provider_id);
CREATE INDEX IF NOT EXISTS idx_services_category_id ON services (category_id);
CREATE INDEX IF NOT EXISTS idx_services_approval ON services (approval_status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_services_status ON services (status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_services_type_slug ON services (service_type_slug);

-- Chi so khong gian (GIST) cho toan tu ST_DWithin: chi index nhung dich vu dang hoat dong va da approved
CREATE INDEX IF NOT EXISTS idx_services_location_gist ON services USING GIST (location)
    WHERE deleted_at IS NULL AND approval_status = 'APPROVED';


-- =============================================================================
-- BANG: service_revisions
-- De xuat chinh sua noi dung dich vu (chu dich vu gui, Admin duyet)
-- Dam bao moi dich vu chi co 1 ban revision 'PENDING' tai mot thoi diem
-- =============================================================================
CREATE TABLE IF NOT EXISTS service_revisions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- FK -> services.id (dich vu goc)
    service_id          UUID NOT NULL
                            REFERENCES services (id)
                            ON DELETE CASCADE,

    -- Nguoi dung da gui de xuat
    submitted_by        UUID NOT NULL
                            REFERENCES users (id)
                            ON DELETE CASCADE,

    -- Noi dung de xuat thay doi
    name                VARCHAR(255) NOT NULL,
    description         TEXT,
    category_id         UUID NOT NULL
                            REFERENCES service_categories (id)
                            ON DELETE RESTRICT,
    avatar_url          TEXT,
    cover_image_url     TEXT,
    phone               VARCHAR(20),
    website             VARCHAR(255),
    address             TEXT,
    location            GEOGRAPHY(POINT, 4326),
    location_type       location_type,
    service_type_slug   VARCHAR(64),
    service_config      JSONB NOT NULL DEFAULT '{}',

    -- Trang thai review
    status              revision_status NOT NULL DEFAULT 'PENDING',
    rejection_reason    TEXT,

    -- Admin da review
    reviewed_by         UUID REFERENCES users (id) ON DELETE SET NULL,
    reviewed_at         TIMESTAMPTZ,

    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Unique partial index: moi dich vu chi co 1 revision 'PENDING' tai mot thoi diem
CREATE UNIQUE INDEX IF NOT EXISTS idx_service_revisions_one_pending
    ON service_revisions (service_id)
    WHERE status = 'PENDING';

CREATE INDEX IF NOT EXISTS idx_service_revisions_service ON service_revisions (service_id);
CREATE INDEX IF NOT EXISTS idx_service_revisions_status ON service_revisions (status);


-- =============================================================================
-- BANG: admin_audit_logs
-- Ghi nhat ky hanh dong cua Admin (audit trail)
-- =============================================================================
CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id    UUID NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    action      VARCHAR(100) NOT NULL,
    target_type VARCHAR(100) NOT NULL,
    target_id   UUID,
    metadata    JSONB,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_admin_id ON admin_audit_logs (admin_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_target ON admin_audit_logs (target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON admin_audit_logs (action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON admin_audit_logs (created_at DESC);

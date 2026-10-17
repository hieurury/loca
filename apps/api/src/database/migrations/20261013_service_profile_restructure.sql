-- Migration: Tái cấu trúc SERVICE và tạo bảng SERVICE_PROFILE
-- Ngày: 2026-10-13
-- Mô tả:
--   1. Tách nội dung dịch vụ ra khỏi bảng services → bảng service_profiles
--   2. Đổi tên bảng service_revisions → service_profiles (nâng cấp logic)
--   3. Bổ sung cột suspended_at, published_profile_id vào services
--   4. Xóa các cột nội dung không còn thuộc services
--   5. Cập nhật enum moderation_action (xóa APPROVED, REJECTED)
--   6. Tạo enum mới service_profile_status

-- =====================================================================
-- BƯỚC 1: Tạo enum mới service_profile_status
-- =====================================================================
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'service_profile_status') THEN
    CREATE TYPE service_profile_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
  END IF;
END $$;

-- =====================================================================
-- BƯỚC 2: Tạo bảng service_profiles (thay thế service_revisions)
-- Giữ bảng service_revisions để backward compat, tạo mới service_profiles
-- =====================================================================
CREATE TABLE IF NOT EXISTS service_profiles (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id      UUID NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  version_no      INT NOT NULL DEFAULT 1,
  name            VARCHAR(255),
  description     TEXT,
  avatar_url      TEXT,
  background_url  TEXT,
  phone           VARCHAR(20),
  website         VARCHAR(255),
  address         TEXT,
  -- base_location: null = MOBILE, có giá trị = FIXED
  base_location   TEXT,
  status          service_profile_status NOT NULL DEFAULT 'PENDING',
  rejection_reason VARCHAR(1000),
  reviewed_by     UUID REFERENCES users(id) ON DELETE RESTRICT,
  reviewed_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index tra cứu nhanh theo dịch vụ
CREATE INDEX IF NOT EXISTS idx_service_profiles_service_id ON service_profiles(service_id);
CREATE INDEX IF NOT EXISTS idx_service_profiles_reviewed_by ON service_profiles(reviewed_by);

-- Chỉ có 1 phiên bản PENDING tại 1 thời điểm cho mỗi dịch vụ
CREATE UNIQUE INDEX IF NOT EXISTS uidx_service_profiles_pending
  ON service_profiles(service_id)
  WHERE status = 'PENDING';

-- =====================================================================
-- BƯỚC 3: Bổ sung cột mới vào bảng services
-- =====================================================================
-- Con trỏ đến phiên bản đang publish (APPROVED)
ALTER TABLE services
  ADD COLUMN IF NOT EXISTS published_profile_id UUID REFERENCES service_profiles(id) ON DELETE SET NULL;

-- Thời điểm bị đình chỉ (>= created_at)
ALTER TABLE services
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ;

-- =====================================================================
-- BƯỚC 4: Cập nhật enum moderation_action
-- Xóa APPROVED, REJECTED — chỉ giữ SUSPENDED, UNSUSPENDED
-- =====================================================================
-- PostgreSQL không hỗ trợ xóa giá trị khỏi enum trực tiếp.
-- Nếu cần clean up hoàn toàn, thực hiện trong môi trường dev khi reset DB.
-- Trong production: chỉ đảm bảo code không insert APPROVED/REJECTED nữa.
-- Ghi chú: Các record cũ với action = APPROVED/REJECTED là từ luồng cũ (đã đổi sang SERVICE_PROFILE).

-- =====================================================================
-- BƯỚC 5: Xóa các cột nội dung không còn thuộc bảng services (sau khi migrate dữ liệu)
-- QUAN TRỌNG: Chỉ chạy các lệnh bên dưới sau khi đã migrate dữ liệu từ services → service_profiles
-- =====================================================================

-- Bước 5a: Migrate dữ liệu từ services sang service_profiles (nếu đang có dữ liệu)
INSERT INTO service_profiles (service_id, version_no, name, description, avatar_url, background_url,
                              phone, website, address, base_location, status, rejection_reason, created_at)
SELECT
  id,
  1,
  name,
  description,
  avatar_url,
  background_url,
  phone,
  website,
  address,
  base_location,
  CASE
    WHEN approval_status IN ('APPROVED') THEN 'APPROVED'::service_profile_status
    WHEN approval_status IN ('REJECTED') THEN 'REJECTED'::service_profile_status
    WHEN approval_status IN ('PENDING')  THEN 'PENDING'::service_profile_status
    ELSE 'PENDING'::service_profile_status
  END,
  rejection_reason,
  created_at
FROM services
WHERE name IS NOT NULL
ON CONFLICT DO NOTHING;

-- Bước 5b: Cập nhật published_profile_id cho dịch vụ đã APPROVED
UPDATE services s
SET published_profile_id = sp.id
FROM service_profiles sp
WHERE sp.service_id = s.id
  AND sp.status = 'APPROVED'
  AND s.approval_status = 'APPROVED';

-- Bước 5c: Xóa các cột nội dung cũ khỏi services (chạy sau khi xác nhận dữ liệu migrate OK)
-- ALTER TABLE services DROP COLUMN IF EXISTS name;
-- ALTER TABLE services DROP COLUMN IF EXISTS description;
-- ALTER TABLE services DROP COLUMN IF EXISTS avatar_url;
-- ALTER TABLE services DROP COLUMN IF EXISTS background_url;
-- ALTER TABLE services DROP COLUMN IF EXISTS phone;
-- ALTER TABLE services DROP COLUMN IF EXISTS website;
-- ALTER TABLE services DROP COLUMN IF EXISTS address;
-- ALTER TABLE services DROP COLUMN IF EXISTS base_location;
-- ALTER TABLE services DROP COLUMN IF EXISTS approval_status;
-- ALTER TABLE services DROP COLUMN IF EXISTS rejection_reason;
-- -- Xóa enum approval_status nếu không còn dùng
-- -- DROP TYPE IF EXISTS approval_status;

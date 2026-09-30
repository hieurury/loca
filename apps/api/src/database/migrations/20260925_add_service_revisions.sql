-- =============================================================================
-- Migration: Thêm cột rejection_reason vào bảng services
--            Tạo bảng service_revisions với unique partial index
-- Áp dụng: loca_db (PostgreSQL 16 + PostGIS)
-- Ngày tạo: 2026-09-25
-- =============================================================================

-- Bước 1: Thêm cột rejection_reason vào bảng services
-- (Provider xem trực tiếp lý do bị từ chối mà không phải tra audit log)
ALTER TABLE services
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

-- Bước 2: Tạo kiểu ENUM revision_status (nếu chưa tồn tại)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'revision_status') THEN
    CREATE TYPE revision_status AS ENUM ('pending', 'approved', 'rejected');
  END IF;
END
$$;

-- Bước 3: Tạo bảng service_revisions
-- Lưu các đề xuất chỉnh sửa đang chờ duyệt của Provider
CREATE TABLE IF NOT EXISTS service_revisions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- FK đến dịch vụ gốc
    service_id      UUID NOT NULL
                        REFERENCES services (id)
                        ON DELETE CASCADE,

    -- Provider đã gửi đề xuất
    submitted_by    UUID NOT NULL
                        REFERENCES users (id)
                        ON DELETE CASCADE,

    -- Các trường nội dung đề xuất thay đổi (mirror services)
    name            VARCHAR(255) NOT NULL,
    description     TEXT,
    category_id     UUID NOT NULL
                        REFERENCES service_categories (id)
                        ON DELETE RESTRICT,
    avatar_url      TEXT,
    cover_image_url TEXT,
    phone           VARCHAR(20),
    address         TEXT,

    -- Toạ độ địa lý (GEOGRAPHY POINT, SRID 4326)
    location        GEOGRAPHY(POINT, 4326),
    location_type   location_type,          -- reuse enum đã có trong loca_db

    -- Trạng thái review
    status          revision_status NOT NULL DEFAULT 'pending',
    rejection_reason TEXT,

    -- Admin đã review
    reviewed_by     UUID REFERENCES users (id) ON DELETE SET NULL,
    reviewed_at     TIMESTAMPTZ,

    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Bước 4: Index tra cứu nhanh theo service_id
CREATE INDEX IF NOT EXISTS idx_service_revisions_service_id
    ON service_revisions (service_id);

-- Bước 5: Unique partial index
-- Mỗi service chỉ được có tối đa 1 revision đang pending
-- Đảm bảo ràng buộc nghiệp vụ tại tầng DB (fail-safe nếu race condition)
CREATE UNIQUE INDEX IF NOT EXISTS uq_service_revisions_one_pending
    ON service_revisions (service_id)
    WHERE status = 'pending';

-- =============================================================================
-- Rollback (chạy thủ công khi cần hoàn tác):
--   DROP TABLE IF EXISTS service_revisions;
--   DROP TYPE IF EXISTS revision_status;
--   ALTER TABLE services DROP COLUMN IF EXISTS rejection_reason;
-- =============================================================================

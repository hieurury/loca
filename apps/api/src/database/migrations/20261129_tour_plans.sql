-- Migration: Tour Plans (Chuyến tham quan cá nhân - gói gọn 1 bảng)
-- Ngày tạo: 2026-11-29
-- Ghi chú: Lưu chuyến tham quan do người dùng tạo thủ công hoặc xác nhận từ gợi ý Trợ lý AI LOCA.

CREATE TABLE IF NOT EXISTS tour_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(160) NOT NULL,
  description TEXT,
  area_name VARCHAR(120),
  source VARCHAR(16) NOT NULL DEFAULT 'MANUAL' CHECK (source IN ('AI', 'MANUAL')),
  status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
  days_count SMALLINT NOT NULL DEFAULT 1 CHECK (days_count >= 1 AND days_count <= 14),
  stops_count SMALLINT NOT NULL DEFAULT 0 CHECK (stops_count >= 0 AND stops_count <= 168),
  days_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_tour_plans_owner_active
  ON tour_plans (owner_id, updated_at DESC)
  WHERE deleted_at IS NULL;

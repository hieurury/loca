-- ==============================================================================
-- Migration: Thêm service_type_slug và service_config vào bảng services
-- Ngày: 2026-10-01
-- Mục đích: Lưu loại hình dịch vụ con và cấu hình module (JSONB)
-- ==============================================================================

-- Thêm cột loại hình dịch vụ con (slug từ service-catalog.ts)
ALTER TABLE services
  ADD COLUMN IF NOT EXISTS service_type_slug VARCHAR(64);

-- Thêm cột website
ALTER TABLE services
  ADD COLUMN IF NOT EXISTS website VARCHAR(255);

-- Thêm cột cấu hình module — lưu trạng thái các module đã bật và tùy chọn của chúng
-- Ví dụ: { "booking": { "canComeToCustomer": true }, "order": { "allowPreorder": true } }
ALTER TABLE services
  ADD COLUMN IF NOT EXISTS service_config JSONB DEFAULT '{}';

-- Index để query nhanh theo loại hình dịch vụ
CREATE INDEX IF NOT EXISTS idx_services_type_slug ON services (service_type_slug);

-- Ghi chú: cột location_type đã có từ init.sql ('fixed' | 'mobile')
-- Ghi chú: service_config là JSONB linh hoạt, không cần migration khi thêm module mới

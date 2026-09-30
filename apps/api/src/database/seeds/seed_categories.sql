-- ==============================================================================
-- Seed: 9 danh muc dich vu chuan hoa he thong LOCA
-- Dong bo voi apps/web/src/constants/categories.ts
-- Chay sau init.sql. Su dung ON CONFLICT de co the chay lai an toan.
-- Cap nhat: 2026-09-30
-- ==============================================================================

-- Xoa danh muc 'ca-phe-do-uong' cu (da duoc nhap vao 'an-uong' chinh thuc)
DELETE FROM service_categories WHERE slug = 'ca-phe-do-uong';

-- Chèn 9 danh muc chuan hoa (UPSERT - an toan khi chay lai)
INSERT INTO service_categories (name, slug, icon_url, sort_order, is_active)
VALUES
  -- 1. Di chuyen & Van tai
  ('Di chuyen & Van tai', 'di-chuyen', 'Car', 1, true),

  -- 2. Am thuc & Do uong (hop nhat ca-phe-do-uong cu)
  ('Am thuc & Do uong', 'an-uong', 'Utensils', 2, true),

  -- 3. Thuc pham & Nong san
  ('Thuc pham & Nong san', 'thuc-pham', 'ShoppingBag', 3, true),

  -- 4. Sua chua & Ky thuat
  ('Sua chua & Ky thuat', 'sua-chua', 'Wrench', 4, true),

  -- 5. Luu tru & Nghi duong
  ('Luu tru & Nghi duong', 'luu-tru', 'Bed', 5, true),

  -- 6. Lam dep & Suc khoe
  ('Lam dep & Suc khoe', 'lam-dep-suc-khoe', 'Sparkles', 6, true),

  -- 7. Giao duc & Day nghe (DANH MUC MOI)
  ('Giao duc & Day nghe', 'giao-duc-day-nghe', 'GraduationCap', 7, true),

  -- 8. The thao & Giai tri (DANH MUC MOI)
  ('The thao & Giai tri', 'the-thao-giai-tri', 'Trophy', 8, true),

  -- 9. Dich vu & Tien ich khac (danh muc fallback)
  ('Dich vu & Tien ich khac', 'dich-vu-khac', 'Layers', 9, true)

ON CONFLICT (slug) DO UPDATE SET
  name       = EXCLUDED.name,
  icon_url   = EXCLUDED.icon_url,
  sort_order = EXCLUDED.sort_order,
  is_active  = true,
  updated_at = NOW();

-- Xac nhan ket qua
SELECT slug, name, sort_order FROM service_categories ORDER BY sort_order;

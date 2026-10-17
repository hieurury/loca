-- ==============================================================================
-- DỮ LIỆU SEED TÀI KHOẢN & DỊCH VỤ KIỂM THỬ CHO HỆ THỐNG LOCA
-- Chuẩn kiến trúc: USER, USER_SECURITY, USER_PROFILE, SERVICE, SERVICE_PROFILE, SERVICE_PRESENCE, SERVICE_MODERATION_EVENT
--
-- DANH SÁCH TÀI KHOẢN (Tất cả mật khẩu: Loca@2026):
-- 1. admin@loca.vn          (Role: ADMIN) - Quản trị viên hệ thống
-- 2. user@loca.vn           (Role: USER)  - Khách hàng (Tọa độ: 10.030595, 105.768795, chưa có dịch vụ)
-- 3. cafe@loca.vn           (Role: USER)  - Chủ cơ sở Cố định 1: Cà Phê Muối Chú Long (10.030266, 105.772612)
-- 4. comtam@loca.vn         (Role: USER)  - Chủ cơ sở Cố định 2: Tiệm Cơm Tấm Đêm Sài Gòn (10.033000, 105.774229)
-- 5. mobile.cafe@loca.vn    (Role: USER)  - Chủ cơ sở Lưu động 1: Xe Cà Phê Dạo Pha Phin (10.026697, 105.770894 -> 10.025261, 105.774652)
-- 6. mobile.fix@loca.vn     (Role: USER)  - Chủ cơ sở Lưu động 2: Cứu Hộ & Vá Xe Lưu Động 24/7 (10.028168, 105.770373 -> 10.023255, 105.766196)
-- ==============================================================================

-- ─────────────────────────────────────────────────────────────────────────────
-- BƯỚC 1: XÓA SẠCH DỮ LIỆU NGƯỜI DÙNG & DỊCH VỤ CŨ
-- ─────────────────────────────────────────────────────────────────────────────
TRUNCATE TABLE
  refresh_tokens,
  verification_tokens,
  admin_audit_logs,
  service_moderation_events,
  service_presence,
  service_revisions,
  service_profiles,
  services,
  user_profiles,
  user_security,
  users
CASCADE;

-- ─────────────────────────────────────────────────────────────────────────────
-- BƯỚC 2: KHỞI TẠO TÀI KHOẢN NGƯỜI DÙNG (USERS + SECURITY + PROFILES)
-- Mật khẩu chung: Loca@2026 (bcrypt hash: $2b$10$XJLeqgK..zXheyeGUbQ/fehG3j6wZAoXuWqRYI8gip3RNnAk1MYo2)
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. ADMIN: admin@loca.vn
INSERT INTO users (id, email, role, status, email_verified_at, created_at, updated_at)
VALUES ('00000000-0000-4000-8000-000000000001', 'admin@loca.vn', 'ADMIN', 'ACTIVE', NOW(), NOW(), NOW());

INSERT INTO user_security (user_id, password_hash, failed_login_count, locked_until)
VALUES ('00000000-0000-4000-8000-000000000001', '$2b$10$XJLeqgK..zXheyeGUbQ/fehG3j6wZAoXuWqRYI8gip3RNnAk1MYo2', 0, NULL);

INSERT INTO user_profiles (user_id, full_name, avatar_url, gender, phone, updated_at)
VALUES ('00000000-0000-4000-8000-000000000001', 'Quản trị viên LOCA', 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&q=80', 'MALE', '0909999888', NOW());


-- 2. USER KHÁCH HÀNG (chưa có dịch vụ): user@loca.vn
-- Tọa độ người dùng được thiết lập chuẩn: 10.030595, 105.768795 (Khu vực ĐH Cần Thơ, Xuân Khánh)
INSERT INTO users (id, email, role, status, email_verified_at, created_at, updated_at)
VALUES ('11111111-1111-4111-8111-111111111111', 'user@loca.vn', 'USER', 'ACTIVE', NOW(), NOW(), NOW());

INSERT INTO user_security (user_id, password_hash, failed_login_count, locked_until)
VALUES ('11111111-1111-4111-8111-111111111111', '$2b$10$XJLeqgK..zXheyeGUbQ/fehG3j6wZAoXuWqRYI8gip3RNnAk1MYo2', 0, NULL);

INSERT INTO user_profiles (user_id, full_name, avatar_url, gender, phone, updated_at)
VALUES ('11111111-1111-4111-8111-111111111111', 'Nguyễn Văn An', 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=256&q=80', 'MALE', '0901234567', NOW());


-- 3. CHỦ CƠ SỞ CỐ ĐỊNH 1: cafe@loca.vn (Trần Thị Mai)
INSERT INTO users (id, email, role, status, email_verified_at, created_at, updated_at)
VALUES ('22222222-2222-4222-8222-222222222222', 'cafe@loca.vn', 'USER', 'ACTIVE', NOW(), NOW(), NOW());

INSERT INTO user_security (user_id, password_hash, failed_login_count, locked_until)
VALUES ('22222222-2222-4222-8222-222222222222', '$2b$10$XJLeqgK..zXheyeGUbQ/fehG3j6wZAoXuWqRYI8gip3RNnAk1MYo2', 0, NULL);

INSERT INTO user_profiles (user_id, full_name, avatar_url, gender, phone, updated_at)
VALUES ('22222222-2222-4222-8222-222222222222', 'Trần Thị Mai', 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=256&q=80', 'FEMALE', '0918888777', NOW());


-- 4. CHỦ CƠ SỞ CỐ ĐỊNH 2: comtam@loca.vn (Lê Hoàng Nam)
INSERT INTO users (id, email, role, status, email_verified_at, created_at, updated_at)
VALUES ('33333333-3333-4333-8333-333333333330', 'comtam@loca.vn', 'USER', 'ACTIVE', NOW(), NOW(), NOW());

INSERT INTO user_security (user_id, password_hash, failed_login_count, locked_until)
VALUES ('33333333-3333-4333-8333-333333333330', '$2b$10$XJLeqgK..zXheyeGUbQ/fehG3j6wZAoXuWqRYI8gip3RNnAk1MYo2', 0, NULL);

INSERT INTO user_profiles (user_id, full_name, avatar_url, gender, phone, updated_at)
VALUES ('33333333-3333-4333-8333-333333333330', 'Lê Hoàng Nam', 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=256&q=80', 'MALE', '0939111222', NOW());


-- 5. CHỦ CƠ SỞ LƯU ĐỘNG 1: mobile.cafe@loca.vn (Phạm Văn Ba)
INSERT INTO users (id, email, role, status, email_verified_at, created_at, updated_at)
VALUES ('44444444-4444-4444-8444-444444444440', 'mobile.cafe@loca.vn', 'USER', 'ACTIVE', NOW(), NOW(), NOW());

INSERT INTO user_security (user_id, password_hash, failed_login_count, locked_until)
VALUES ('44444444-4444-4444-8444-444444444440', '$2b$10$XJLeqgK..zXheyeGUbQ/fehG3j6wZAoXuWqRYI8gip3RNnAk1MYo2', 0, NULL);

INSERT INTO user_profiles (user_id, full_name, avatar_url, gender, phone, updated_at)
VALUES ('44444444-4444-4444-8444-444444444440', 'Phạm Văn Ba', 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=256&q=80', 'MALE', '0903888999', NOW());


-- 6. CHỦ CƠ SỞ LƯU ĐỘNG 2: mobile.fix@loca.vn (Võ Hoàng Vũ)
INSERT INTO users (id, email, role, status, email_verified_at, created_at, updated_at)
VALUES ('55555555-5555-4555-8555-555555555550', 'mobile.fix@loca.vn', 'USER', 'ACTIVE', NOW(), NOW(), NOW());

INSERT INTO user_security (user_id, password_hash, failed_login_count, locked_until)
VALUES ('55555555-5555-4555-8555-555555555550', '$2b$10$XJLeqgK..zXheyeGUbQ/fehG3j6wZAoXuWqRYI8gip3RNnAk1MYo2', 0, NULL);

INSERT INTO user_profiles (user_id, full_name, avatar_url, gender, phone, updated_at)
VALUES ('55555555-5555-4555-8555-555555555550', 'Võ Hoàng Vũ', 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=256&q=80', 'MALE', '0977222333', NOW());


-- ─────────────────────────────────────────────────────────────────────────────
-- BƯỚC 3: KHỞI TẠO 4 DỊCH VỤ (2 CỐ ĐỊNH + 2 LƯU ĐỘNG)
-- ─────────────────────────────────────────────────────────────────────────────

-- ═════════════════════════════════════════════════════════════════════════════
-- DỊCH VỤ CỐ ĐỊNH 1: Cà Phê Muối Chú Long (Tọa độ: 10.030266, 105.772612)
-- ═════════════════════════════════════════════════════════════════════════════
INSERT INTO services (
  id, owner_id, service_type_id, name, description, avatar_url, background_url,
  phone, website, address, base_location, approval_status, created_at, updated_at
) VALUES (
  'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaaa',
  '22222222-2222-4222-8222-222222222222',
  (SELECT id FROM service_types WHERE slug = 'quan-cafe-tra-sua' LIMIT 1),
  'Cà Phê Muối Chú Long',
  'Cà phê pha phin truyền thống thơm nồng và cà phê muối đặc sản béo ngậy. Không gian thoáng mát, wifi tốc độ cao, có phục vụ mang đi.',
  'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=300&q=80',
  'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=800&q=80',
  '0918888777',
  'https://facebook.com/caphemuoichulong',
  'Đường 30 Tháng 4, Phường Hưng Lợi, Quận Ninh Kiều, Cần Thơ',
  ST_SetSRID(ST_MakePoint(105.772612, 10.030266), 4326)::geography,
  'APPROVED',
  NOW(),
  NOW()
);

INSERT INTO service_profiles (
  id, service_id, version_no, name, description, avatar_url, background_url,
  phone, website, address, base_location, status, reviewed_by, reviewed_at, created_at
) VALUES (
  'bbbbbbbb-1111-4bbb-8bbb-bbbbbbbbbbba',
  'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaaa',
  1,
  'Cà Phê Muối Chú Long',
  'Cà phê pha phin truyền thống thơm nồng và cà phê muối đặc sản béo ngậy. Không gian thoáng mát, wifi tốc độ cao, có phục vụ mang đi.',
  'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=300&q=80',
  'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=800&q=80',
  '0918888777',
  'https://facebook.com/caphemuoichulong',
  'Đường 30 Tháng 4, Phường Hưng Lợi, Quận Ninh Kiều, Cần Thơ',
  'POINT(105.772612 10.030266)',
  'APPROVED',
  '00000000-0000-4000-8000-000000000001',
  NOW(),
  NOW()
);

UPDATE services SET published_profile_id = 'bbbbbbbb-1111-4bbb-8bbb-bbbbbbbbbbba'
WHERE id = 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaaa';

INSERT INTO service_presence (service_id, status, location_sharing_enabled, updated_at)
VALUES ('aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaaa', 'AVAILABLE', false, NOW());

INSERT INTO service_moderation_events (id, service_id, action, reason, acted_by, created_at)
VALUES (gen_random_uuid(), 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaaa', 'APPROVED', 'Hồ sơ đạt tiêu chuẩn', '00000000-0000-4000-8000-000000000001', NOW());


-- ═════════════════════════════════════════════════════════════════════════════
-- DỊCH VỤ CỐ ĐỊNH 2: Tiệm Cơm Tấm Đêm Sài Gòn (Tọa độ: 10.033000, 105.774229)
-- ═════════════════════════════════════════════════════════════════════════════
INSERT INTO services (
  id, owner_id, service_type_id, name, description, avatar_url, background_url,
  phone, website, address, base_location, approval_status, created_at, updated_at
) VALUES (
  'aaaaaaaa-2222-4aaa-8aaa-aaaaaaaaaaaa',
  '33333333-3333-4333-8333-333333333330',
  (SELECT id FROM service_types WHERE slug = 'quan-com' LIMIT 1),
  'Tiệm Cơm Tấm Đêm Sài Gòn',
  'Cơm tấm sườn bì chả nướng than thơm lừng, nước mắm pha kẹo đậm đà. Phục vụ ăn tại chỗ và giao tận nơi từ 16h00 đến 02h00 sáng.',
  'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=300&q=80',
  'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80',
  '0939111222',
  'https://facebook.com/comtamdemsaigon',
  '120 Đường 30 Tháng 4, Phường Xuân Khánh, Quận Ninh Kiều, Cần Thơ',
  ST_SetSRID(ST_MakePoint(105.774229, 10.033000), 4326)::geography,
  'APPROVED',
  NOW(),
  NOW()
);

INSERT INTO service_profiles (
  id, service_id, version_no, name, description, avatar_url, background_url,
  phone, website, address, base_location, status, reviewed_by, reviewed_at, created_at
) VALUES (
  'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbbba',
  'aaaaaaaa-2222-4aaa-8aaa-aaaaaaaaaaaa',
  1,
  'Tiệm Cơm Tấm Đêm Sài Gòn',
  'Cơm tấm sườn bì chả nướng than thơm lừng, nước mắm pha kẹo đậm đà. Phục vụ ăn tại chỗ và giao tận nơi từ 16h00 đến 02h00 sáng.',
  'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=300&q=80',
  'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80',
  '0939111222',
  'https://facebook.com/comtamdemsaigon',
  '120 Đường 30 Tháng 4, Phường Xuân Khánh, Quận Ninh Kiều, Cần Thơ',
  'POINT(105.774229 10.033000)',
  'APPROVED',
  '00000000-0000-4000-8000-000000000001',
  NOW(),
  NOW()
);

UPDATE services SET published_profile_id = 'bbbbbbbb-2222-4bbb-8bbb-bbbbbbbbbbba'
WHERE id = 'aaaaaaaa-2222-4aaa-8aaa-aaaaaaaaaaaa';

INSERT INTO service_presence (service_id, status, location_sharing_enabled, updated_at)
VALUES ('aaaaaaaa-2222-4aaa-8aaa-aaaaaaaaaaaa', 'AVAILABLE', false, NOW());

INSERT INTO service_moderation_events (id, service_id, action, reason, acted_by, created_at)
VALUES (gen_random_uuid(), 'aaaaaaaa-2222-4aaa-8aaa-aaaaaaaaaaaa', 'APPROVED', 'Hồ sơ cơ sở ẩm thực hợp lệ', '00000000-0000-4000-8000-000000000001', NOW());


-- ═════════════════════════════════════════════════════════════════════════════
-- DỊCH VỤ LƯU ĐỘNG 1: Xe Cà Phê Dạo Pha Phin - Chú Ba
-- Tuyến đường di chuyển: 10.026697, 105.770894 -> 10.025261, 105.774652
-- Tọa độ khởi tạo ban đầu: 10.026697, 105.770894
-- ═════════════════════════════════════════════════════════════════════════════
INSERT INTO services (
  id, owner_id, service_type_id, name, description, avatar_url, background_url,
  phone, website, address, base_location, approval_status, created_at, updated_at
) VALUES (
  'aaaaaaaa-3333-4aaa-8aaa-aaaaaaaaaaaa',
  '44444444-4444-4444-8444-444444444440',
  (SELECT id FROM service_types WHERE slug = 'quan-cafe-tra-sua' LIMIT 1),
  'Xe Cà Phê Dạo Pha Phin - Chú Ba',
  'Mô hình cà phê lưu động take-away. Cà phê Robusta nguyên chất Đắk Lắk pha phin tại chỗ, trà đào cam sả thanh mát. Di chuyển liên tục phục vụ sinh viên và người dân khu vực Xuân Khánh - Hưng Lợi.',
  'https://images.unsplash.com/photo-1517256064527-09c73fc73e38?auto=format&fit=crop&w=300&q=80',
  'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=800&q=80',
  '0903888999',
  'https://facebook.com/xecaphedaochuba',
  'Dịch vụ lưu động - Tuyến đường Nguyễn Văn Linh / 30 Tháng 4',
  ST_SetSRID(ST_MakePoint(105.770894, 10.026697), 4326)::geography,
  'APPROVED',
  NOW(),
  NOW()
);

INSERT INTO service_profiles (
  id, service_id, version_no, name, description, avatar_url, background_url,
  phone, website, address, base_location, status, reviewed_by, reviewed_at, created_at
) VALUES (
  'bbbbbbbb-3333-4bbb-8bbb-bbbbbbbbbbba',
  'aaaaaaaa-3333-4aaa-8aaa-aaaaaaaaaaaa',
  1,
  'Xe Cà Phê Dạo Pha Phin - Chú Ba',
  'Mô hình cà phê lưu động take-away. Cà phê Robusta nguyên chất Đắk Lắk pha phin tại chỗ, trà đào cam sả thanh mát. Di chuyển liên tục phục vụ sinh viên và người dân khu vực Xuân Khánh - Hưng Lợi.',
  'https://images.unsplash.com/photo-1517256064527-09c73fc73e38?auto=format&fit=crop&w=300&q=80',
  'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=800&q=80',
  '0903888999',
  'https://facebook.com/xecaphedaochuba',
  'Dịch vụ lưu động - Tuyến đường Nguyễn Văn Linh / 30 Tháng 4',
  'POINT(105.770894 10.026697)',
  'APPROVED',
  '00000000-0000-4000-8000-000000000001',
  NOW(),
  NOW()
);

UPDATE services SET published_profile_id = 'bbbbbbbb-3333-4bbb-8bbb-bbbbbbbbbbba'
WHERE id = 'aaaaaaaa-3333-4aaa-8aaa-aaaaaaaaaaaa';

INSERT INTO service_presence (
  service_id, status, live_location, location_accuracy_m, location_sharing_enabled, location_updated_at, updated_at
) VALUES (
  'aaaaaaaa-3333-4aaa-8aaa-aaaaaaaaaaaa',
  'AVAILABLE',
  ST_SetSRID(ST_MakePoint(105.770894, 10.026697), 4326)::geography,
  5.0,
  true,
  NOW(),
  NOW()
);

INSERT INTO service_moderation_events (id, service_id, action, reason, acted_by, created_at)
VALUES (gen_random_uuid(), 'aaaaaaaa-3333-4aaa-8aaa-aaaaaaaaaaaa', 'APPROVED', 'Mô hình xe đẩy lưu động đạt chuẩn an toàn', '00000000-0000-4000-8000-000000000001', NOW());


-- ═════════════════════════════════════════════════════════════════════════════
-- DỊCH VỤ LƯU ĐỘNG 2: Cứu Hộ & Vá Xe Lưu Động 24/7
-- Tuyến đường di chuyển: 10.028168, 105.770373 -> 10.023255, 105.766196
-- Tọa độ khởi tạo ban đầu: 10.028168, 105.770373
-- ═════════════════════════════════════════════════════════════════════════════
INSERT INTO services (
  id, owner_id, service_type_id, name, description, avatar_url, background_url,
  phone, website, address, base_location, approval_status, created_at, updated_at
) VALUES (
  'aaaaaaaa-4444-4aaa-8aaa-aaaaaaaaaaaa',
  '55555555-5555-4555-8555-555555555550',
  (SELECT id FROM service_types WHERE slug = 'va-xe-luu-dong' LIMIT 1),
  'Cứu Hộ & Vá Xe Lưu Động 24/7 Cần Thơ',
  'Dịch vụ cứu hộ xe máy chuyên nghiệp: Vá vỏ săm lốp không ruột, kích bình ắc quy, thay bugi, cấp xăng khẩn cấp. Trực chiến linh hoạt trên các tuyến đường chính tại Cần Thơ.',
  'https://images.unsplash.com/photo-1619642751034-765dfdf7c58e?auto=format&fit=crop&w=300&q=80',
  'https://images.unsplash.com/photo-1486006920555-c77dce18193b?auto=format&fit=crop&w=800&q=80',
  '0977222333',
  'https://facebook.com/vaxeluudongcantho',
  'Dịch vụ lưu động - Khu vực Xuân Khánh, Hưng Lợi, Ninh Kiều',
  ST_SetSRID(ST_MakePoint(105.770373, 10.028168), 4326)::geography,
  'APPROVED',
  NOW(),
  NOW()
);

INSERT INTO service_profiles (
  id, service_id, version_no, name, description, avatar_url, background_url,
  phone, website, address, base_location, status, reviewed_by, reviewed_at, created_at
) VALUES (
  'bbbbbbbb-4444-4bbb-8bbb-bbbbbbbbbbba',
  'aaaaaaaa-4444-4aaa-8aaa-aaaaaaaaaaaa',
  1,
  'Cứu Hộ & Vá Xe Lưu Động 24/7 Cần Thơ',
  'Dịch vụ cứu hộ xe máy chuyên nghiệp: Vá vỏ săm lốp không ruột, kích bình ắc quy, thay bugi, cấp xăng khẩn cấp. Trực chiến linh hoạt trên các tuyến đường chính tại Cần Thơ.',
  'https://images.unsplash.com/photo-1619642751034-765dfdf7c58e?auto=format&fit=crop&w=300&q=80',
  'https://images.unsplash.com/photo-1486006920555-c77dce18193b?auto=format&fit=crop&w=800&q=80',
  '0977222333',
  'https://facebook.com/vaxeluudongcantho',
  'Dịch vụ lưu động - Khu vực Xuân Khánh, Hưng Lợi, Ninh Kiều',
  'POINT(105.770373 10.028168)',
  'APPROVED',
  '00000000-0000-4000-8000-000000000001',
  NOW(),
  NOW()
);

UPDATE services SET published_profile_id = 'bbbbbbbb-4444-4bbb-8bbb-bbbbbbbbbbba'
WHERE id = 'aaaaaaaa-4444-4aaa-8aaa-aaaaaaaaaaaa';

INSERT INTO service_presence (
  service_id, status, live_location, location_accuracy_m, location_sharing_enabled, location_updated_at, updated_at
) VALUES (
  'aaaaaaaa-4444-4aaa-8aaa-aaaaaaaaaaaa',
  'AVAILABLE',
  ST_SetSRID(ST_MakePoint(105.770373, 10.028168), 4326)::geography,
  3.0,
  true,
  NOW(),
  NOW()
);

INSERT INTO service_moderation_events (id, service_id, action, reason, acted_by, created_at)
VALUES (gen_random_uuid(), 'aaaaaaaa-4444-4aaa-8aaa-aaaaaaaaaaaa', 'APPROVED', 'Đội cứu hộ có chứng chỉ kỹ thuật', '00000000-0000-4000-8000-000000000001', NOW());

-- ==============================================================================
-- DỮ LIỆU SEED TÀI KHOẢN KIỂM THỬ CHO HỆ THỐNG LOCA (CHUẨN KIẾN TRÚC MỚI)
-- Theo sơ đồ lớp: USER, USER_SECURITY, USER_PROFILE, SERVICE, SERVICE_PRESENCE, SERVICE_MODERATION_EVENT
--
-- 1. Người dùng thông thường: user@loca.vn / 0901234567 (Pass: Loca@2026) - Role: USER, 0 dịch vụ
-- 2. Người dùng có dịch vụ: cafe@loca.vn / 0918888777 (Pass: Loca@2026) - Role: USER, có 1 quán cà phê
-- 3. Quản trị viên hệ thống: admin@loca.vn / 0909999888 (Pass: Loca@2026) - Role: ADMIN
-- ==============================================================================

-- 1. USER 1: user@loca.vn (Nguyễn Văn An)
INSERT INTO users (id, email, role, status, email_verified_at, created_at, updated_at)
VALUES (
  '11111111-1111-4111-8111-111111111111',
  'user@loca.vn',
  'USER',
  'ACTIVE',
  NOW(),
  NOW(),
  NOW()
)
ON CONFLICT (email) DO UPDATE SET
  role = 'USER',
  status = 'ACTIVE',
  updated_at = NOW();

INSERT INTO user_security (user_id, password_hash, failed_login_count, locked_until)
VALUES (
  '11111111-1111-4111-8111-111111111111',
  '$2b$10$XJLeqgK..zXheyeGUbQ/fehG3j6wZAoXuWqRYI8gip3RNnAk1MYo2',
  0,
  NULL
)
ON CONFLICT (user_id) DO UPDATE SET
  password_hash = EXCLUDED.password_hash,
  failed_login_count = 0,
  locked_until = NULL;

INSERT INTO user_profiles (user_id, full_name, avatar_url, gender, phone, updated_at)
VALUES (
  '11111111-1111-4111-8111-111111111111',
  'Nguyễn Văn An',
  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=256&q=80',
  'MALE',
  '0901234567',
  NOW()
)
ON CONFLICT (user_id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  avatar_url = EXCLUDED.avatar_url,
  gender = EXCLUDED.gender,
  phone = EXCLUDED.phone,
  updated_at = NOW();


-- 2. USER 2: cafe@loca.vn (Trần Thị Mai - Chủ quán cà phê)
INSERT INTO users (id, email, role, status, email_verified_at, created_at, updated_at)
VALUES (
  '22222222-2222-4222-8222-222222222222',
  'cafe@loca.vn',
  'USER',
  'ACTIVE',
  NOW(),
  NOW(),
  NOW()
)
ON CONFLICT (email) DO UPDATE SET
  role = 'USER',
  status = 'ACTIVE',
  updated_at = NOW();

INSERT INTO user_security (user_id, password_hash, failed_login_count, locked_until)
VALUES (
  '22222222-2222-4222-8222-222222222222',
  '$2b$10$XJLeqgK..zXheyeGUbQ/fehG3j6wZAoXuWqRYI8gip3RNnAk1MYo2',
  0,
  NULL
)
ON CONFLICT (user_id) DO UPDATE SET
  password_hash = EXCLUDED.password_hash,
  failed_login_count = 0,
  locked_until = NULL;

INSERT INTO user_profiles (user_id, full_name, avatar_url, gender, phone, updated_at)
VALUES (
  '22222222-2222-4222-8222-222222222222',
  'Trần Thị Mai',
  'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=256&q=80',
  'FEMALE',
  '0918888777',
  NOW()
)
ON CONFLICT (user_id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  avatar_url = EXCLUDED.avatar_url,
  gender = EXCLUDED.gender,
  phone = EXCLUDED.phone,
  updated_at = NOW();


-- 3. USER 3: admin@loca.vn (Quản trị viên LOCA)
INSERT INTO users (id, email, role, status, email_verified_at, created_at, updated_at)
VALUES (
  '00000000-0000-4000-8000-000000000001',
  'admin@loca.vn',
  'ADMIN',
  'ACTIVE',
  NOW(),
  NOW(),
  NOW()
)
ON CONFLICT (email) DO UPDATE SET
  role = 'ADMIN',
  status = 'ACTIVE',
  updated_at = NOW();

INSERT INTO user_security (user_id, password_hash, failed_login_count, locked_until)
VALUES (
  '00000000-0000-4000-8000-000000000001',
  '$2b$10$XJLeqgK..zXheyeGUbQ/fehG3j6wZAoXuWqRYI8gip3RNnAk1MYo2',
  0,
  NULL
)
ON CONFLICT (user_id) DO UPDATE SET
  password_hash = EXCLUDED.password_hash,
  failed_login_count = 0,
  locked_until = NULL;

INSERT INTO user_profiles (user_id, full_name, avatar_url, gender, phone, updated_at)
VALUES (
  '00000000-0000-4000-8000-000000000001',
  'Quản trị viên LOCA',
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&q=80',
  'MALE',
  '0909999888',
  NOW()
)
ON CONFLICT (user_id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  avatar_url = EXCLUDED.avatar_url,
  gender = EXCLUDED.gender,
  phone = EXCLUDED.phone,
  updated_at = NOW();


-- 4. Dịch vụ: Cà Phê Muối Chú Long (Sở hữu bởi cafe@loca.vn)
DELETE FROM services WHERE owner_id = '22222222-2222-4222-8222-222222222222';

INSERT INTO services (
  id,
  owner_id,
  service_type_id,
  name,
  description,
  avatar_url,
  background_url,
  phone,
  website,
  address,
  base_location,
  approval_status,
  created_at,
  updated_at
) VALUES (
  '33333333-3333-4333-8333-333333333333',
  '22222222-2222-4222-8222-222222222222',
  (SELECT id FROM service_types WHERE slug = 'quan-cafe-tra-sua' LIMIT 1),
  'Cà Phê Muối Chú Long',
  'Cà phê pha phin truyền thống thơm nồng và cà phê muối đặc sản béo ngậy. Không gian thoáng mát, có wifi tốc độ cao, nhận giao hàng tận nơi trong bán kính 3km.',
  'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=300&q=80',
  'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=800&q=80',
  '0918888777',
  'https://facebook.com/caphemuoichulong',
  '3/2 Đường 30 Tháng 4, Phường Hưng Lợi, Quận Ninh Kiều, Cần Thơ',
  ST_SetSRID(ST_MakePoint(105.76015, 10.03212), 4326)::geography,
  'APPROVED',
  NOW(),
  NOW()
);

-- Khởi tạo SERVICE_PRESENCE cho quán cà phê
INSERT INTO service_presence (
  service_id,
  status,
  location_sharing_enabled,
  updated_at
) VALUES (
  '33333333-3333-4333-8333-333333333333',
  'AVAILABLE',
  false,
  NOW()
)
ON CONFLICT (service_id) DO UPDATE SET
  status = 'AVAILABLE',
  location_sharing_enabled = false,
  updated_at = NOW();

-- Ghi nhận SERVICE_MODERATION_EVENT
INSERT INTO service_moderation_events (
  id,
  service_id,
  action,
  acted_by,
  created_at
) VALUES (
  gen_random_uuid(),
  '33333333-3333-4333-8333-333333333333',
  'APPROVED',
  '00000000-0000-4000-8000-000000000001',
  NOW()
);

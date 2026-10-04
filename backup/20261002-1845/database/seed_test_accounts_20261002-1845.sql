-- ==============================================================================
-- DỮ LIỆU SEED 2 TÀI KHOẢN KIỂM THỬ DUY NHẤT CHO HỆ THỐNG LOCA
-- 1. User bình thường: user@loca.vn / 0901234567 (Pass: Loca@2026) - Chưa có dịch vụ
-- 2. Nhà cung cấp: cafe@loca.vn / 0918888777 (Pass: Loca@2026) - Có 1 quán cà phê
-- ==============================================================================

-- 1. Khởi tạo danh mục Cà phê & Đồ uống nếu chưa có
INSERT INTO service_categories (id, name, slug, icon_url, is_active)
VALUES (
    'aaaaaaaa-1111-4111-8111-111111111111',
    'Cà phê & Đồ uống',
    'ca-phe-do-uong',
    'coffee',
    true
)
ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    icon_url = EXCLUDED.icon_url,
    is_active = true;

-- 2. Dọn dẹp các tài khoản kiểm thử cũ không cần thiết
DELETE FROM refresh_tokens WHERE user_id NOT IN (
    SELECT id FROM users WHERE email IN ('user@loca.vn', 'cafe@loca.vn', 'admin@loca.vn')
);
DELETE FROM verification_tokens WHERE user_id NOT IN (
    SELECT id FROM users WHERE email IN ('user@loca.vn', 'cafe@loca.vn', 'admin@loca.vn')
);
DELETE FROM services WHERE provider_id NOT IN (
    SELECT id FROM users WHERE email IN ('user@loca.vn', 'cafe@loca.vn', 'admin@loca.vn')
);
DELETE FROM users WHERE email NOT IN ('user@loca.vn', 'cafe@loca.vn', 'admin@loca.vn');

-- 3. Khởi tạo / cập nhật User 1: User tiêu chuẩn đầy đủ thông tin, KHÔNG có dịch vụ
INSERT INTO users (
    id,
    email,
    phone,
    password_hash,
    full_name,
    avatar_url,
    role,
    status,
    email_verified_at,
    phone_verified_at,
    failed_login_count,
    locked_until
) VALUES (
    '11111111-1111-4111-8111-111111111111',
    'user@loca.vn',
    '0901234567',
    '$2b$10$XJLeqgK..zXheyeGUbQ/fehG3j6wZAoXuWqRYI8gip3RNnAk1MYo2',
    'Nguyễn Văn An',
    'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=256&q=80',
    'customer',
    'active',
    NOW(),
    NOW(),
    0,
    NULL
)
ON CONFLICT (email) DO UPDATE SET
    phone = EXCLUDED.phone,
    password_hash = EXCLUDED.password_hash,
    full_name = EXCLUDED.full_name,
    avatar_url = EXCLUDED.avatar_url,
    role = EXCLUDED.role,
    status = EXCLUDED.status,
    email_verified_at = EXCLUDED.email_verified_at,
    phone_verified_at = EXCLUDED.phone_verified_at,
    failed_login_count = 0,
    locked_until = NULL,
    updated_at = NOW();

-- 4. Khởi tạo / cập nhật User 2: Nhà cung cấp dịch vụ
INSERT INTO users (
    id,
    email,
    phone,
    password_hash,
    full_name,
    avatar_url,
    role,
    status,
    email_verified_at,
    phone_verified_at,
    failed_login_count,
    locked_until
) VALUES (
    '22222222-2222-4222-8222-222222222222',
    'cafe@loca.vn',
    '0918888777',
    '$2b$10$XJLeqgK..zXheyeGUbQ/fehG3j6wZAoXuWqRYI8gip3RNnAk1MYo2',
    'Trần Thị Mai',
    'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=256&q=80',
    'provider',
    'active',
    NOW(),
    NOW(),
    0,
    NULL
)
ON CONFLICT (email) DO UPDATE SET
    phone = EXCLUDED.phone,
    password_hash = EXCLUDED.password_hash,
    full_name = EXCLUDED.full_name,
    avatar_url = EXCLUDED.avatar_url,
    role = EXCLUDED.role,
    status = EXCLUDED.status,
    email_verified_at = EXCLUDED.email_verified_at,
    phone_verified_at = EXCLUDED.phone_verified_at,
    failed_login_count = 0,
    locked_until = NULL,
    updated_at = NOW();

-- 4b. Khởi tạo / cập nhật User 3: Tài khoản Quản trị viên (Admin)
INSERT INTO users (
    id,
    email,
    phone,
    password_hash,
    full_name,
    avatar_url,
    role,
    status,
    email_verified_at,
    phone_verified_at,
    failed_login_count,
    locked_until
) VALUES (
    '00000000-0000-4000-8000-000000000001',
    'admin@loca.vn',
    '0909999888',
    '$2b$10$cqlA5P74GBHGc.GawG1mDOcBKaDWyiwVrWDK541yoGVJXHgs5Y1gy',
    'Quản trị viên LOCA',
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&q=80',
    'admin',
    'active',
    NOW(),
    NOW(),
    0,
    NULL
)
ON CONFLICT (email) DO UPDATE SET
    phone = EXCLUDED.phone,
    password_hash = EXCLUDED.password_hash,
    full_name = EXCLUDED.full_name,
    avatar_url = EXCLUDED.avatar_url,
    role = 'admin',
    status = 'active',
    email_verified_at = EXCLUDED.email_verified_at,
    phone_verified_at = EXCLUDED.phone_verified_at,
    failed_login_count = 0,
    locked_until = NULL,
    updated_at = NOW();

-- 5. Khởi tạo dịch vụ Quán cà phê cho User 2 (cafe@loca.vn)
DELETE FROM services WHERE provider_id = (SELECT id FROM users WHERE email = 'cafe@loca.vn');

INSERT INTO services (
    id,
    provider_id,
    category_id,
    name,
    description,
    avatar_url,
    cover_image_url,
    phone,
    address,
    location,
    location_type,
    location_sharing_enabled,
    status,
    approval_status,
    approved_at
) VALUES (
    '33333333-3333-4333-8333-333333333333',
    (SELECT id FROM users WHERE email = 'cafe@loca.vn'),
    (SELECT id FROM service_categories WHERE slug IN ('an-uong', 'ca-phe-do-uong') LIMIT 1),
    'Cà Phê Muối Chú Long',
    'Cà phê pha phin truyền thống thơm nồng và cà phê muối đặc sản béo ngậy. Không gian thoáng mát, có wifi tốc độ cao, nhận giao hàng tận nơi trong bán kính 3km.',
    'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=300&q=80',
    'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=800&q=80',
    '0918888777',
    '3/2 Đường 30 Tháng 4, Phường Hưng Lợi, Quận Ninh Kiều, Cần Thơ',
    ST_SetSRID(ST_MakePoint(105.76015, 10.03212), 4326)::geography,
    'fixed',
    false,
    'available',
    'approved',
    NOW()
);

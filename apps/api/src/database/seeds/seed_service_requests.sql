-- ==============================================================================
-- SEED: Cấu hình module dịch vụ và Tài khoản Tài xế kiểm thử (Ride Hailing)
-- ==============================================================================

-- 1. Bật module cho các dịch vụ lưu động hiện có
INSERT INTO
    service_module_configs (
        service_id,
        module_code,
        is_enabled,
        config_data
    )
VALUES
    -- Cứu Hộ & Vá Xe Lưu Động: bật ride_hailing & booking_service
    (
        'aaaaaaaa-4444-4aaa-8aaa-aaaaaaaaaaaa',
        'ride_hailing',
        true,
        '{"vehicle_type": "Xe bán tải cứu hộ", "license_plate": "65C-123.45"}'
    ),
    (
        'aaaaaaaa-4444-4aaa-8aaa-aaaaaaaaaaaa',
        'booking_service',
        true,
        '{"service_type": "Cứu hộ tận nơi"}'
    ),
    -- Xe Cà Phê Dạo Pha Phin: bật order_food & delivery
    (
        'aaaaaaaa-3333-4aaa-8aaa-aaaaaaaaaaaa',
        'order_food',
        true,
        '{"menu_type": "Cà phê & Nước giải khát"}'
    ),
    (
        'aaaaaaaa-3333-4aaa-8aaa-aaaaaaaaaaaa',
        'delivery',
        true,
        '{"radius_km": 3}'
    )
ON CONFLICT (service_id, module_code) DO
UPDATE
SET
    is_enabled = EXCLUDED.is_enabled,
    config_data = EXCLUDED.config_data,
    updated_at = NOW();

-- 2. Khởi tạo tài khoản Tài xế chuyên biệt: driver.baom@loca.vn
-- Mật khẩu chung: Loca@2026
INSERT INTO
    users (
        id,
        email,
        role,
        status,
        email_verified_at,
        created_at,
        updated_at
    )
VALUES (
        '66666666-6666-4666-8666-666666666660',
        'driver.baom@loca.vn',
        'USER',
        'ACTIVE',
        NOW(),
        NOW(),
        NOW()
    )
ON CONFLICT (email) DO NOTHING;

INSERT INTO
    user_security (
        user_id,
        password_hash,
        failed_login_count,
        locked_until
    )
VALUES (
        '66666666-6666-4666-8666-666666666660',
        '$2b$10$XJLeqgK..zXheyeGUbQ/fehG3j6wZAoXuWqRYI8gip3RNnAk1MYo2',
        0,
        NULL
    )
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO
    user_profiles (
        user_id,
        full_name,
        avatar_url,
        gender,
        phone,
        updated_at
    )
VALUES (
        '66666666-6666-4666-8666-666666666660',
        'Trần Văn Ba (Chú Ba Xe Ôm)',
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=256&q=80',
        'MALE',
        '0908889999',
        NOW()
    )
ON CONFLICT (user_id) DO NOTHING;

-- 3. Khởi tạo dịch vụ Xe Ôm Lưu Động: aaaaaaaa-5555-4aaa-8aaa-aaaaaaaaaaaa
INSERT INTO
    services (
        id,
        owner_id,
        service_type_id,
        name,
        description,
        avatar_url,
        background_url,
        phone,
        address,
        base_location,
        approval_status,
        is_active,
        created_at,
        updated_at
    )
VALUES (
        'aaaaaaaa-5555-4aaa-8aaa-aaaaaaaaaaaa',
        '66666666-6666-4666-8666-666666666660',
        '4ef7237a-d4f2-489e-80ab-7d3d38987859', -- slug: xe-om
        'Xe Ôm Giá Rẻ LOCA - Chú Ba',
        'Đưa đón tận nơi nhanh chóng, an toàn, thân thiện. Phục vụ khu vực Ninh Kiều, ĐH Cần Thơ, Bến Ninh Kiều.',
        'https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=256&q=80',
        'https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?auto=format&fit=crop&w=1200&q=80',
        '0908889999',
        'Lưu động khu vực Xuân Khánh & Ninh Kiều, Cần Thơ',
        ST_SetSRID (
            ST_MakePoint (105.771200, 10.029800),
            4326
        )::geography,
        'APPROVED',
        true,
        NOW(),
        NOW()
    )
ON CONFLICT (id) DO
UPDATE
SET
    approval_status = 'APPROVED',
    is_active = true,
    updated_at = NOW();

-- 4. Khởi tạo service_presence cho Xe Ôm Chú Ba (Trạng thái AVAILABLE, vị trí live)
INSERT INTO
    service_presence (
        service_id,
        status,
        live_location,
        location_accuracy_m,
        location_sharing_enabled,
        location_updated_at,
        updated_at
    )
VALUES (
        'aaaaaaaa-5555-4aaa-8aaa-aaaaaaaaaaaa',
        'AVAILABLE',
        ST_SetSRID (
            ST_MakePoint (105.771200, 10.029800),
            4326
        )::geography,
        5.0,
        true,
        NOW(),
        NOW()
    )
ON CONFLICT (service_id) DO
UPDATE
SET
    status = 'AVAILABLE',
    location_sharing_enabled = true,
    live_location = ST_SetSRID (
        ST_MakePoint (105.771200, 10.029800),
        4326
    )::geography,
    updated_at = NOW();

-- 5. Bật module ride_hailing cho Xe Ôm Chú Ba
INSERT INTO
    service_module_configs (
        service_id,
        module_code,
        is_enabled,
        config_data
    )
VALUES (
        'aaaaaaaa-5555-4aaa-8aaa-aaaaaaaaaaaa',
        'ride_hailing',
        true,
        '{"vehicle_type": "Xe máy", "model": "Honda Wave RSX 110", "license_plate": "65B1-888.88", "helmets": 2}'
    )
ON CONFLICT (service_id, module_code) DO
UPDATE
SET
    is_enabled = true,
    config_data = EXCLUDED.config_data,
    updated_at = NOW();
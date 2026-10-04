-- ==============================================================================
-- Seed: 9 Danh mục dịch vụ, Các loại hình dịch vụ con và 4 Module cấu hình chuẩn LOCA
-- Đồng bộ với: apps/web/src/constants/service-catalog.ts
-- Theo sơ đồ lớp: CONFIG_MODULE, SERVICE_CATEGORY, SERVICE_TYPE, SERVICE_TYPE_MODULE
-- ==============================================================================

-- 1. BẢNG: config_modules
INSERT INTO config_modules (id, code, name, description, is_active, sort_order)
VALUES
  (gen_random_uuid(), 'order_food', 'Cho phép đặt món', 'Khách hàng có thể chọn món ăn, thức uống hoặc thực phẩm trực tiếp trên ứng dụng.', true, 1),
  (gen_random_uuid(), 'booking_service', 'Cho phép đặt dịch vụ', 'Khách hàng có thể đặt lịch hẹn hoặc đặt chỗ trước để được tiếp đón chu đáo.', true, 2),
  (gen_random_uuid(), 'ride_hailing', 'Cho phép gọi xe', 'Khách hàng có thể tạo yêu cầu đón và di chuyển trực tiếp với tài xế.', true, 3),
  (gen_random_uuid(), 'delivery', 'Cho phép giao tận nơi', 'Dịch vụ hỗ trợ giao hàng tận nơi hoặc nhân viên đến tận địa chỉ phục vụ.', true, 4)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  is_active = true,
  sort_order = EXCLUDED.sort_order;

-- 2. BẢNG: service_categories
INSERT INTO service_categories (id, slug, name, description, is_active, sort_order)
VALUES
  (gen_random_uuid(), 'an-uong', 'Ăn uống', 'Quán ăn, nhà hàng, quán cà phê, trà sữa, đồ ăn vặt và ẩm thực đa dạng.', true, 1),
  (gen_random_uuid(), 'di-chuyen-van-tai', 'Di chuyển & Vận tải', 'Dịch vụ vận chuyển hành khách, giao nhận hàng hóa và cho thuê phương tiện.', true, 2),
  (gen_random_uuid(), 'thuc-pham-nong-san', 'Thực phẩm & Nông sản', 'Nông sản sạch, rau củ quả tươi sống, hải sản và đặc sản vùng miền.', true, 3),
  (gen_random_uuid(), 'tap-hoa-tien-loi', 'Tạp hóa & Tiện lợi', 'Cửa hàng tiện lợi, bách hóa gia đình và cung cấp nhu yếu phẩm hàng ngày.', true, 4),
  (gen_random_uuid(), 'sua-chua-ky-thuat', 'Sửa chữa & Kỹ thuật', 'Cứu hộ xe máy, sửa chữa điện lạnh, thiết bị gia dụng và bảo trì kỹ thuật.', true, 5),
  (gen_random_uuid(), 'lam-dep-cham-soc', 'Làm đẹp & Chăm sóc', 'Salon tóc, spa thư giãn, chăm sóc da, nail và làm đẹp cá nhân.', true, 6),
  (gen_random_uuid(), 'du-lich-luu-tru', 'Du lịch & Lưu trú', 'Khách sạn, homestay, tour du lịch khám phá và trải nghiệm văn hóa địa phương.', true, 7),
  (gen_random_uuid(), 'y-te-suc-khoe', 'Y tế & Sức khỏe', 'Nhà thuốc tây, phòng khám chuyên khoa, dịch vụ y tế và chăm sóc sức khỏe.', true, 8),
  (gen_random_uuid(), 'giai-tri-the-thao', 'Giải trí & Thể thao', 'Sân bóng đá, rạp chiếu phim, bi-a, phòng gym và câu lạc bộ thể thao.', true, 9)
ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  is_active = true,
  sort_order = EXCLUDED.sort_order,
  updated_at = NOW();

-- 3. BẢNG: service_types
-- Danh mục: an-uong
INSERT INTO service_types (id, category_id, slug, name, description, is_active, sort_order)
SELECT gen_random_uuid(), c.id, t.slug, t.name, t.description, true, t.sort_order
FROM service_categories c
CROSS JOIN (VALUES
  ('quan-com', 'Quán cơm', 'Cơm tấm, cơm trưa bình dân, cơm gà, cơm niêu...', 1),
  ('tiem-bun-pho', 'Tiệm bún / Phở / Hủ tiếu', 'Món nước ăn sáng, trưa, tối (phở bò, bún bò, hủ tiếu nam vang...).', 2),
  ('quan-nhau-bbq', 'Quán nhậu / BBQ / Lẩu', 'Bia, lẩu, món nướng, hải sản tươi sống và không gian họp mặt.', 3),
  ('quan-cafe-tra-sua', 'Quán Cà phê / Trà sữa', 'Cà phê rang xay, trà sữa trân châu, trà trái cây giải khát.', 4),
  ('tiem-banh-an-vat', 'Tiệm bánh / Đồ ăn vặt', 'Bánh ngọt, bánh mì, đồ ăn nhanh, trà chiều.', 5)
) AS t(slug, name, description, sort_order)
WHERE c.slug = 'an-uong'
ON CONFLICT (slug) DO UPDATE SET
  category_id = EXCLUDED.category_id,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  is_active = true,
  sort_order = EXCLUDED.sort_order;

-- Danh mục: di-chuyen-van-tai
INSERT INTO service_types (id, category_id, slug, name, description, is_active, sort_order)
SELECT gen_random_uuid(), c.id, t.slug, t.name, t.description, true, t.sort_order
FROM service_categories c
CROSS JOIN (VALUES
  ('xe-om', 'Xe ôm', 'Chở khách bằng xe máy, chạy theo tuyến hoặc theo yêu cầu.', 1),
  ('taxi-xe-hop', 'Taxi / Xe hợp đồng', 'Xe 4-7 chỗ đưa đón sân bay, liên tỉnh, du lịch gia đình.', 2),
  ('shipper-giao-hang', 'Giao hàng / Shipper', 'Nhận chuyển tài liệu, bưu kiện, hàng hóa nội thành nhanh chóng.', 3),
  ('xe-tai-chuyen-nha', 'Xe tải / Chuyển nhà', 'Vận chuyển hàng hóa cồng kềnh, chuyển trọ, dọn văn phòng trọn gói.', 4),
  ('thue-xe-may-oto', 'Thuê xe máy / Ô tô tự lái', 'Cho thuê phương tiện di chuyển theo ngày hoặc theo tháng.', 5)
) AS t(slug, name, description, sort_order)
WHERE c.slug = 'di-chuyen-van-tai'
ON CONFLICT (slug) DO UPDATE SET
  category_id = EXCLUDED.category_id,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  is_active = true,
  sort_order = EXCLUDED.sort_order;

-- Danh mục: thuc-pham-nong-san
INSERT INTO service_types (id, category_id, slug, name, description, is_active, sort_order)
SELECT gen_random_uuid(), c.id, t.slug, t.name, t.description, true, t.sort_order
FROM service_categories c
CROSS JOIN (VALUES
  ('hai-san-tuoi-song', 'Hải sản tươi sống', 'Cá, tôm, mực, cua ghẹ tươi sống hoặc cấp đông tiêu chuẩn.', 1),
  ('thit-trung-tuoi', 'Thịt & Trứng gia cầm', 'Thịt bò, thịt heo, thịt gà tươi mới mỗi ngày.', 2),
  ('trai-cay-rau-cu-sach', 'Trái cây & Rau củ sạch', 'Rau VietGAP, trái cây miền Tây và củ quả tươi ngon.', 3),
  ('dac-san-vung-mien', 'Đặc sản vùng miền', 'Đặc sản làm quà, nem chả, bánh kẹo truyền thống.', 4)
) AS t(slug, name, description, sort_order)
WHERE c.slug = 'thuc-pham-nong-san'
ON CONFLICT (slug) DO UPDATE SET
  category_id = EXCLUDED.category_id,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  is_active = true,
  sort_order = EXCLUDED.sort_order;

-- Danh mục: tap-hoa-tien-loi
INSERT INTO service_types (id, category_id, slug, name, description, is_active, sort_order)
SELECT gen_random_uuid(), c.id, t.slug, t.name, t.description, true, t.sort_order
FROM service_categories c
CROSS JOIN (VALUES
  ('tiem-tap-hoa', 'Tiệm tạp hóa gia đình', 'Cung cấp gia vị, đồ hộp, bánh kẹo, đồ dùng thiết yếu.', 1),
  ('sieu-thi-mini', 'Siêu thị mini / Cửa hàng tiện lợi', 'Hàng tiêu dùng đa dạng, đồ ăn sẵn mở cửa tiện lợi.', 2),
  ('cua-hang-tien-ich', 'Cửa hàng văn phòng phẩm & Điện nước', 'Giấy vở, bút viết, đồ gia dụng nhỏ, thiết bị vệ sinh.', 3)
) AS t(slug, name, description, sort_order)
WHERE c.slug = 'tap-hoa-tien-loi'
ON CONFLICT (slug) DO UPDATE SET
  category_id = EXCLUDED.category_id,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  is_active = true,
  sort_order = EXCLUDED.sort_order;

-- Danh mục: sua-chua-ky-thuat
INSERT INTO service_types (id, category_id, slug, name, description, is_active, sort_order)
SELECT gen_random_uuid(), c.id, t.slug, t.name, t.description, true, t.sort_order
FROM service_categories c
CROSS JOIN (VALUES
  ('tiem-sua-xe-may', 'Tiệm sửa xe máy / Vá lốp', 'Bảo dưỡng xe, thay nhớt, vá vỏ ruột tại tiệm.', 1),
  ('va-xe-luu-dong', 'Vá xe lưu động / Cứu hộ 24/7', 'Cứu hộ tận nơi khi xe chết máy, thủng xăm dọc đường.', 2),
  ('sua-dien-nuoc-tai-nha', 'Sửa điện nước tại nhà', 'Khắc phục sự cố chập điện, rò rỉ đường ống nước gia đình.', 3),
  ('sua-dien-lanh-may-giat', 'Sửa điện lạnh / Máy giặt', 'Vệ sinh máy lạnh, sửa tủ lạnh, máy giặt tận nhà.', 4)
) AS t(slug, name, description, sort_order)
WHERE c.slug = 'sua-chua-ky-thuat'
ON CONFLICT (slug) DO UPDATE SET
  category_id = EXCLUDED.category_id,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  is_active = true,
  sort_order = EXCLUDED.sort_order;

-- Danh mục: lam-dep-cham-soc
INSERT INTO service_types (id, category_id, slug, name, description, is_active, sort_order)
SELECT gen_random_uuid(), c.id, t.slug, t.name, t.description, true, t.sort_order
FROM service_categories c
CROSS JOIN (VALUES
  ('salon-toc-barber', 'Salon tóc / Barbershop', 'Cắt tóc nam nữ, gội đầu dưỡng sinh, uốn nhuộm thời trang.', 1),
  ('spa-massage', 'Spa / Massage trị liệu', 'Massage body, xông hơi, chăm sóc phục hồi sức khỏe.', 2),
  ('tiem-nail-mi', 'Tiệm Nail / Nối mi', 'Chăm sóc móng nghệ thuật, nối mi, uốn mi thẩm mỹ.', 3)
) AS t(slug, name, description, sort_order)
WHERE c.slug = 'lam-dep-cham-soc'
ON CONFLICT (slug) DO UPDATE SET
  category_id = EXCLUDED.category_id,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  is_active = true,
  sort_order = EXCLUDED.sort_order;

-- Danh mục: du-lich-luu-tru
INSERT INTO service_types (id, category_id, slug, name, description, is_active, sort_order)
SELECT gen_random_uuid(), c.id, t.slug, t.name, t.description, true, t.sort_order
FROM service_categories c
CROSS JOIN (VALUES
  ('khach-san-nha-nghi', 'Khách sạn / Nhà nghỉ', 'Phòng lưu trú đầy đủ tiện nghi, sạch sẽ, an ninh.', 1),
  ('homestay-nghi-duong', 'Homestay / Villa', 'Không gian ấm cúng, trải nghiệm sinh hoạt cùng người bản địa.', 2),
  ('tour-huong-dan-vien', 'Tour du lịch / Hướng dẫn viên', 'Dẫn tour chợ nổi, miệt vườn, ẩm thực sông nước.', 3)
) AS t(slug, name, description, sort_order)
WHERE c.slug = 'du-lich-luu-tru'
ON CONFLICT (slug) DO UPDATE SET
  category_id = EXCLUDED.category_id,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  is_active = true,
  sort_order = EXCLUDED.sort_order;

-- Danh mục: y-te-suc-khoe
INSERT INTO service_types (id, category_id, slug, name, description, is_active, sort_order)
SELECT gen_random_uuid(), c.id, t.slug, t.name, t.description, true, t.sort_order
FROM service_categories c
CROSS JOIN (VALUES
  ('nha-thuoc-tay', 'Nhà thuốc tây', 'Bán thuốc theo đơn, thuốc thông thường, thực phẩm chức năng.', 1),
  ('phong-kham-chuyen-khoa', 'Phòng khám chuyên khoa / Nha khoa', 'Khám chữa bệnh, tư vấn sức khỏe, khám nha khoa.', 2),
  ('y-te-tai-nha', 'Dịch vụ y tế tại nhà', 'Tiêm truyền, thay băng rửa vết thương, chăm sóc người cao tuổi tận nhà.', 3)
) AS t(slug, name, description, sort_order)
WHERE c.slug = 'y-te-suc-khoe'
ON CONFLICT (slug) DO UPDATE SET
  category_id = EXCLUDED.category_id,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  is_active = true,
  sort_order = EXCLUDED.sort_order;

-- Danh mục: giai-tri-the-thao
INSERT INTO service_types (id, category_id, slug, name, description, is_active, sort_order)
SELECT gen_random_uuid(), c.id, t.slug, t.name, t.description, true, t.sort_order
FROM service_categories c
CROSS JOIN (VALUES
  ('san-bong-cau-long', 'Sân bóng đá / Cầu lông / Pickleball', 'Cho thuê sân bãi tập luyện và thi đấu thể thao theo giờ.', 1),
  ('cau-lac-bo-billiards', 'Câu lạc bộ Billiards (Bi-a)', 'Bàn bi-a lỗ, carom máy lạnh, phục vụ đồ uống.', 2),
  ('rap-phim-karaoke', 'Rạp phim / Phòng Karaoke', 'Phòng hát gia đình, giải trí âm thanh ánh sáng chất lượng cao.', 3),
  ('phong-gym-yoga', 'Phòng Gym / Yoga / Bơi lội', 'Trung tâm thể hình, lớp yoga, hồ bơi rèn luyện sức khỏe.', 4)
) AS t(slug, name, description, sort_order)
WHERE c.slug = 'giai-tri-the-thao'
ON CONFLICT (slug) DO UPDATE SET
  category_id = EXCLUDED.category_id,
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  is_active = true,
  sort_order = EXCLUDED.sort_order;

-- 4. BẢNG: service_type_modules (Liên kết N-N mặc định)
-- Quán cơm: order_food, delivery
-- Tiệm bún/phở: order_food, delivery
-- Quán nhậu/BBQ: booking_service, order_food
-- Quán cà phê/trà sữa: order_food, delivery
-- Tiệm bánh/ăn vặt: order_food, delivery
-- Xe ôm: ride_hailing
-- Taxi: ride_hailing
-- Shipper: delivery, booking_service
-- Xe tải: delivery, booking_service
-- Thuê xe: booking_service
INSERT INTO service_type_modules (service_type_id, config_module_id, is_enabled)
SELECT st.id, cm.id, true
FROM (VALUES
  ('quan-com', 'order_food'),
  ('quan-com', 'delivery'),
  ('tiem-bun-pho', 'order_food'),
  ('tiem-bun-pho', 'delivery'),
  ('quan-nhau-bbq', 'booking_service'),
  ('quan-nhau-bbq', 'order_food'),
  ('quan-cafe-tra-sua', 'order_food'),
  ('quan-cafe-tra-sua', 'delivery'),
  ('tiem-banh-an-vat', 'order_food'),
  ('tiem-banh-an-vat', 'delivery'),
  ('xe-om', 'ride_hailing'),
  ('taxi-xe-hop', 'ride_hailing'),
  ('shipper-giao-hang', 'delivery'),
  ('shipper-giao-hang', 'booking_service'),
  ('xe-tai-chuyen-nha', 'delivery'),
  ('xe-tai-chuyen-nha', 'booking_service'),
  ('thue-xe-may-oto', 'booking_service'),
  ('hai-san-tuoi-song', 'order_food'),
  ('hai-san-tuoi-song', 'delivery'),
  ('thit-trung-tuoi', 'order_food'),
  ('thit-trung-tuoi', 'delivery'),
  ('trai-cay-rau-cu-sach', 'order_food'),
  ('trai-cay-rau-cu-sach', 'delivery'),
  ('dac-san-vung-mien', 'order_food'),
  ('dac-san-vung-mien', 'delivery'),
  ('tiem-tap-hoa', 'order_food'),
  ('tiem-tap-hoa', 'delivery'),
  ('sieu-thi-mini', 'order_food'),
  ('sieu-thi-mini', 'delivery'),
  ('cua-hang-tien-ich', 'delivery'),
  ('tiem-sua-xe-may', 'booking_service'),
  ('va-xe-luu-dong', 'delivery'),
  ('va-xe-luu-dong', 'booking_service'),
  ('sua-dien-nuoc-tai-nha', 'delivery'),
  ('sua-dien-nuoc-tai-nha', 'booking_service'),
  ('sua-dien-lanh-may-giat', 'delivery'),
  ('sua-dien-lanh-may-giat', 'booking_service'),
  ('salon-toc-barber', 'booking_service'),
  ('spa-massage', 'booking_service'),
  ('tiem-nail-mi', 'booking_service'),
  ('tiem-nail-mi', 'delivery'),
  ('khach-san-nha-nghi', 'booking_service'),
  ('homestay-nghi-duong', 'booking_service'),
  ('tour-huong-dan-vien', 'booking_service'),
  ('nha-thuoc-tay', 'delivery'),
  ('nha-thuoc-tay', 'booking_service'),
  ('phong-kham-chuyen-khoa', 'booking_service'),
  ('y-te-tai-nha', 'delivery'),
  ('y-te-tai-nha', 'booking_service'),
  ('san-bong-cau-long', 'booking_service'),
  ('cau-lac-bo-billiards', 'booking_service'),
  ('rap-phim-karaoke', 'booking_service'),
  ('phong-gym-yoga', 'booking_service')
) AS mapping(type_slug, module_code)
JOIN service_types st ON st.slug = mapping.type_slug
JOIN config_modules cm ON cm.code = mapping.module_code
ON CONFLICT (service_type_id, config_module_id) DO NOTHING;

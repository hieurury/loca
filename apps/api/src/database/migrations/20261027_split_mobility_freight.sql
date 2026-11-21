-- Add separate passenger/freight categories. No schema or existing profile changes.
-- Apply explicitly after review. Existing legacy taxonomy and module grants stay intact.
BEGIN;
INSERT INTO service_categories(id,slug,name,description,is_active,sort_order) VALUES
(gen_random_uuid(),'di-chuyen','Di chuyển','Dịch vụ đưa đón và di chuyển dành cho hành khách.',true,2),
(gen_random_uuid(),'van-tai','Vận tải','Giao nhận bưu kiện, vận chuyển hàng hóa và chuyển nhà.',true,3)
ON CONFLICT (slug) DO NOTHING;
INSERT INTO service_types(id,category_id,slug,name,description,is_active,sort_order)
SELECT gen_random_uuid(), c.id, t.slug, t.name, t.description, true, t.sort_order
FROM (VALUES
('di-chuyen','di-chuyen-xe-om','Xe ôm','Đưa đón hành khách bằng xe máy.',1),
('di-chuyen','di-chuyen-taxi','Taxi','Taxi và dịch vụ đưa đón bằng ô tô.',2),
('di-chuyen','di-chuyen-xe-buyt','Xe buýt','Xe buýt phục vụ hành khách theo tuyến.',3),
('di-chuyen','di-chuyen-xe-dich-vu','Xe dịch vụ','Xe điện du lịch, xích lô, xe đạp, xe khách, xe hợp đồng…',4),
('di-chuyen','di-chuyen-tau-thuyen','Tàu thuyền','Đò, tàu, ca nô và thuyền du lịch.',5),
('van-tai','van-tai-giao-nhan','Giao hàng / Chuyển phát','Giao nhận tài liệu, bưu kiện và hàng hóa nhỏ.',1),
('van-tai','van-tai-cho-hang','Chở hàng','Vận chuyển hàng hóa nội thành hoặc liên tỉnh.',2),
('van-tai','van-tai-chuyen-nha','Chuyển nhà / Chuyển trọ','Vận chuyển đồ đạc, chuyển nhà, chuyển trọ hoặc văn phòng.',3)
) AS t(category_slug,slug,name,description,sort_order)
JOIN service_categories c ON c.slug=t.category_slug
ON CONFLICT (slug) DO NOTHING;
COMMIT;

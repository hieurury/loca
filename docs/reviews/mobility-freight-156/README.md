# Task156 — Di chuyển và Vận tải

2026-10-27: người dùng cho phép áp dụng script thêm danh mục development. Transaction thêm2category/8type; GET /services/categories trả đúng5/3type. Không ALTER/UPDATE/DELETE; checksum toàn bộ services/service_profiles và số quyền service_type_modules trước/sau không đổi. Legacy được giữ để sửa/xem; đăng ký mới dùng danh mục riêng.

Web113tests/15files và build sau chỉnh mặc địnhphươngtiện đạt. API57tests/2files liên quan và buildsAPI/Admin đạt từ lượt chuẩn bị; không thay API/Admin sau đó. git diff --check đạt.

CUA: chọn Di chuyển thấy5loại, tàu thuyền tự chọn boat, không tạo tuyến đường bộ; Vận tải có xe tải, không sốkhách. Dữ liệu QA chỉ ở form, chưa submit/duyệt/public toàn chuỗi với loại mới. Không kiểm GPSthật/mobile.

- [Danh sách Di chuyển](loca156-mobility.png)
- [Cấu hình tàu thuyền](loca156-boat-config.png)
- [Cấu hình Vận tải](loca156-freight-config.png)

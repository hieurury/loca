# Kế hoạch cấu hình Vận chuyển — Task182

Ngày 2026-11-03. Thiết kế đề xuất tại [FREIGHT_DESIGN](../product/FREIGHT_DESIGN.md). Người dùng duyệt tạm thời thiết kế và duyệt gói thu gọn danh mục ngày 2026-11-03; danh mục đã áp dụng qua API quản trị.

## Hiện trạng đã đối chiếu

- `apps/api/src/services/profile-schema.ts`: food, transport, generic đều phiên bản 2; van-tai được gán transport theo bảng tương thích.
- `apps/api/src/services/connection-details.ts`: transport hiện gồm vehicleType, vehicle, seats, serviceArea/route và khoảng giá. Chưa là schema hàng hóa có tải/kiện, kích thước, thiết bị hoặc hỗ trợ chuyển nhà.
- `packages/service-catalog/src/index.ts`: đã có van-tai và ba subtype; preset dùng cho hiển thị, không làm nguồn phân quyền.
- API công khai trả 11 danh mục. Ăn uống là food; Di chuyển, Vận tải và danh mục gộp cũ là transport; 7 nhóm còn lại là generic. Một số nhóm generic vẫn được gắn module, do đó generic không chứng minh “chưa cấu hình”. Module rỗng ở loại hình Di chuyển cũng không chứng minh mẫu đăng ký thiếu.
- SRS có đoạn cũ ba nhóm Di chuyển, đoạn tách Di chuyển/Vận tải và quy tắc lấy–giao hộ. Không sửa các đoạn baseline để ép khớp bản nháp. Lớp chịu ảnh hưởng dự kiến: SERVICE_CATEGORY, SERVICE_TYPE, SERVICE_PROFILE và mô tả mẫu; CONFIG_MODULE/SERVICE_TYPE_MODULE, SERVICE_REQUEST/REQUEST_BOOKING chỉ đổi sau đối chiếu riêng nếu mở chức năng.
- [Bằng chứng API](../reviews/freight-182/catalog-observed.json) chỉ xác nhận taxonomy/mẫu/module công khai, không xác nhận mọi luồng hoạt động hoặc số dịch vụ bị ảnh hưởng.

## Gói dọn danh mục đã duyệt

Giữ active: an-uong, di-chuyen, van-tai. Đề xuất đổi riêng name của van-tai từ Vận tải thành Vận chuyển, giữ ID/slug/subtype. Không tạo slug mới.

Đề xuất ngừng công bố 8 nhóm: di-chuyen-van-tai, thuc-pham-nong-san, tap-hoa-tien-loi, sua-chua-ky-thuat, lam-dep-cham-soc, du-lich-luu-tru, y-te-suc-khoe, giai-tri-the-thao. Đây là danh sách ngoài phạm vi ba nhóm người dùng muốn giữ, không kết luận tất cả chưa cấu hình. Danh mục gộp cũ có module, cần giữ bản cũ cho lịch sử.

Chỉ dùng PATCH /admin/categories/:id với isActive=false, không DELETE danh mục/loại hình/dịch vụ và không migration. Giữ module, loại hình và hồ sơ. Danh mục inactive sẽ mất khỏi taxonomy public và lựa chọn đăng ký; phải kiểm tra riêng hiệu ứng lên tìm kiếm, nearby, detail và yêu cầu đang mở. Không giả định isActive đã ẩn mọi marker hoặc vô hiệu toàn bộ khả năng giao dịch.

Du lịch có taxonomy riêng; không dọn dữ liệu địa điểm du lịch. Tiệm trái cây hoặc hồ sơ thuộc generic có thể bị ảnh hưởng phân loại; trước apply cần thống kê số hồ sơ và phiên còn mở theo từng danh mục, không tự chuyển chúng sang Ăn uống.

Automatic approval review từ chối lần ghi trước khi thực thi: chưa có bằng chứng mọi nhóm ngoài ba nhóm đều chưa cấu hình và chưa có phép đổi tên riêng. Không có PATCH nào chạy từ lệnh bị từ chối. Gate này đã được giải quyết bằng xác nhận rõ của người dùng ngày 2026-11-03; lần áp dụng sau xác nhận thành công.

Khi được duyệt: lưu snapshot ID/name/isActive/sortOrder; đối chiếu ảnh hưởng; PATCH tuần tự có audit; GET admin/public để xác minh đúng 3 nhóm; đăng ký/filter/search trên Web/Mobile; detail và lịch sử cũ vẫn truy cập theo quyền. Thất bại giữa chừng phải ghi rõ nhóm đã đổi và khôi phục từng trường từ snapshot. Không reset DB hoặc sửa credential.

## Thứ tự triển khai sau thiết kế

1. Duyệt phân nhóm, bộ trường, giới hạn, quyền xem và phạm vi chức năng trong bản product nháp.
2. Thiết kế descriptor riêng `freight` và phiên bản hồ sơ hàng hóa; không đổi cấu trúc transport-v2 của hồ sơ Di chuyển. Chốt backward compatibility cho van-tai cũ trước sửa mapping; dữ liệu cũ thiếu trường được xem, lần sửa cần bổ sung theo phiên bản mới.
3. Thiết kế validation phía API: mã lựa chọn, số hữu hạn/dương, đơn vị, ràng buộc mỗi kiện ≤ mỗi chuyến, điều kiện lạnh/bốc xếp/giá, từ chối trường sai nhóm. Không suy module từ slug/profileKind.
4. Thiết kế cấu hình admin, form đăng ký và detail Web/Mobile đồng bộ. Bố cục form: Loại dịch vụ → Phương tiện/hàng → Địa bàn/lịch → Giá/hỗ trợ → Xem lại. Mỗi bước chỉ mở trường đúng loại hình. Đọc skill UI trước triển khai.
5. Kiểm thử ba subtype cùng hồ sơ cũ, sửa-chờ-duyệt, bị từ chối, hiển thị bản published, bộ lọc có dữ liệu thiếu và kiểm tra quyền. Mẫu không có trường số ghế của hành khách.
6. Nếu mở lấy–giao hộ: đối chiếu request.kind hiện tại, snapshot hàng hóa từng yêu cầu và quyền địa chỉ; không dùng hai xác nhận gặp để báo “đã giao hàng”. Module delivery cũ không tự được coi là quyền shipping mới.
7. Chỉ lập migration khi cấu trúc lưu trữ đã rõ và được duyệt; không chạy migration trong pha thiết kế này.

## Kiểm chứng phiên hiện tại

Đã mở lại API3000 và Web5173/5175/5176, Admin5174 bằng lệnh dev; API taxonomy đọc thành công. Chưa chạy demo đặt/giao hàng hoặc nghiệm thu UI Vận chuyển. Không đổi source runtime, dependency, lockfile hoặc baseline SRS/MDJ. Tài liệu mới và task được kiểm tra đường dẫn/diff, không cần full build cho thay đổi thuần tài liệu.

## Kết quả sau xác nhận 2026-11-03

- API public còn đúng Ăn uống, Di chuyển, Vận chuyển (5/5/3 loại hình); 8 nhóm ngoài phạm vi inactive, giữ nguyên ID/slug/module/loại hình.
- [Trước](../reviews/freight-182/catalog-before.json) và [sau](../reviews/freight-182/catalog-after.json) là snapshot taxonomy không chứa credential; hoàn nguyên bằng PATCH từng name/isActive/sortOrder từ bản trước.
- SQL trước/sau cùng 11 danh mục, 42 loại hình, 23 dịch vụ, 31 hồ sơ, 0 bản ghi service_requests cũ. Đây là kiểm tra counts, không tuyên bố đã nghiệm thu mọi bảng phiên kết nối.
- Nhóm Tạp hóa có 2 dịch vụ chưa xóa (hồ sơ demo); vẫn giữ nguyên dữ liệu, không tự đổi danh mục. Các nhóm còn lại bị ẩn có 0 dịch vụ chưa xóa.
- Bộ lọc Web đổi từ preset cố định sang taxonomy active của API, không hiển thị nhóm inactive khi tải lỗi. Nhãn Vận chuyển được đồng bộ preset Web/Admin; thiết kế bố cục giữ nguyên.
- Chưa triển khai mẫu freight, form đăng ký mới hoặc migration; Du lịch độc lập giữ nguyên.

- Kiểm chứng sau apply: Web/Admin typecheck đạt (exit0), git diff --check đạt; browser Web lớp Dịch vụ hiện đúng Tất cả / Ăn uống / Di chuyển / Vận chuyển. Ảnh: [three-categories.png](../reviews/freight-182/three-categories.png). Không coi đây là nghiệm thu luồng Vận chuyển mới.


- Task182 cập nhật theo yêu cầu xóa hẳn DB ngày2026-11-03: đã DELETE transaction5 nhóm không có services/service_requests tham chiếu (Thực phẩm & Nông sản, Làm đẹp & Chăm sóc, Du lịch & Lưu trú, Y tế & Sức khỏe, Giải trí & Thể thao),17loại hình và24liên kết type-module; không xóa config_modules/dịch vụ/hồ sơ. Còn6nhóm trongDB:3nhóm chính active và3nhóm cũ inactive có8hồ sơ tham chiếu (gộpDi chuyển5/Sửa chữa1/Tạp hóa2). Đã hỏi user quyết định xóa hồ sơ/lịch sử liên quan hoặc phân loại lại trước khi xóa3nhóm còn lại. Chưa thực thi phần phụ thuộc. Admin mặc định lọc active và có nút hiện mục ngừng sử dụng; typecheck đạt.

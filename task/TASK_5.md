# Danh sách công việc đợt 5 (Tasks 41 - 50)

File này ghi nhận chi tiết các công việc từ Task 41 đến Task 50 theo quy trình của `kien-truc-va-nhat-ky-cong-viec`.

---

## Task 41. Khắc phục lỗi UnknownDependenciesException tại UploadModule làm sập Backend API & Phục hồi kết nối bản đồ Web Client

- Mô tả: Khi khởi động `apps/api`, `UploadModule` sử dụng `JwtAuthGuard` tại `UploadController` nhưng chưa nạp `AuthModule` vào danh sách `imports`, dẫn đến `UnknownDependenciesException` (không thể resolve `AuthModuleOptions` của `PassportModule`), khiến tiến trình NestJS bị dừng, cổng 3000 không mở và web client gặp lỗi `NetworkError / CORS request did not succeed` khi gọi API `/map` và `/auth/*`.
- Thời gian nhận: 2026-09-26 21:46
- Thời gian cập nhật gần nhất: 2026-09-26 21:48
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Phân tích log lỗi từ ảnh người dùng và terminal (NestJS ExceptionHandler: UnknownDependenciesException).
- [x] Bổ sung `AuthModule` vào `imports` của `apps/api/src/upload/upload.module.ts`.
- [x] Biên dịch lại `apps/api` (`npm run build`) và xác minh khởi động thành công.
- [x] Kiểm tra kết nối API cổng 3000 (`curl http://localhost:3000/map`, `POST /auth/login`, `GET /auth/me`).
- [x] Xác nhận giao diện Web Client tải bản đồ bình thường không còn lỗi NetworkError.

Ghi chú xử lý:
- 2026-09-26 21:46 — Đang nhận: Tiếp nhận ảnh chụp lỗi từ người dùng với thông báo "Không thể tải bản đồ", lỗi NetworkError và CORS request did not succeed do Backend port 3000 chưa hoạt động. Điều tra thấy lỗi `UnknownDependenciesException` của `JwtAuthGuard` trong `UploadModule`. Khởi tạo `task/TASK_5.md` và Task 41.
- 2026-09-26 21:48 — Hoàn thành: Đã thêm `AuthModule` vào `imports` của `UploadModule` trong `apps/api/src/upload/upload.module.ts`. Backend NestJS đã tự động nạp lại và khởi động thành công, lắng nghe tại http://localhost:3000. Đã test curl các endpoint `/map`, `/auth/login`, `/auth/me` đều trả về HTTP 200 OK. Frontend Web Client tại http://localhost:5173 đã có thể kết nối bình thường, không còn lỗi NetworkError.
  File bị ảnh hưởng: apps/api/src/upload/upload.module.ts, task/TASK_5.md, task/MASTER_TASK.md.

---

## Task 42. Tự động đồng bộ Địa chỉ khi Pick/Kéo ghim trên Bản đồ & Tái thiết kế Bố cục 2 Cột Trang Đăng ký Dịch vụ (Form bên trái, Live Preview bên phải)

- Mô tả: Người dùng phản hồi:
  1. Khi click hoặc kéo ghim trên bản đồ ở Bước 3, ô nhập địa chỉ không tự động cập nhật do sai đường dẫn API (`/api/v1/map/*` thay vì `http://localhost:3000/*`) và sai trường dữ liệu trả về (`data?.address` bị map nhầm thành `data?.results?.[0]?.formatted_address`).
  2. Giao diện trang Đăng ký Dịch vụ còn rời rạc, chưa đồng nhất và thiếu trực quan. Cần chuyển đổi toàn bộ trang thành bố cục 2 cột tiêu chuẩn:
     - Bên trái: Các bước đăng ký (Wizard Steps & Forms 1 -> 4).
     - Bên phải: Bảng Xem trước trực quan theo thời gian thực (Live Preview Card) cập nhật tức thì dữ liệu nhập (Tên, Ảnh bìa, Avatar, Danh mục, Địa chỉ, SĐT, Toạ độ).
- Thời gian nhận: 2026-09-26 22:15
- Thời gian nhận: 2026-09-26 22:15
- Thời gian cập nhật gần nhất: 2026-09-26 22:17
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu file gốc `apps/web/src/pages/RegisterServicePage.vue` vào `backup/apps/web/RegisterServicePage_20260926-2215.vue`.
- [x] Khắc phục hàm `reverseGeocode`, `autocompleteAddress`, `selectSuggestion`, `uploadFile` sử dụng đúng `API_BASE_URL` (`http://localhost:3000`) và parse đúng cấu trúc phản hồi từ API backend (`data?.address`).
- [x] Tái cấu trúc layout `RegisterServicePage.vue` thành bố cục 2 cột (Left: Form Steps, Right: Sticky Live Preview) chuẩn Design System (Teal 600, borders tinh tế, light/dark mode).
- [x] Đồng bộ dữ liệu real-time giữa các bước vào thẻ Preview (tự động cập nhật ảnh mẫu danh mục khi chọn ở Bước 2, cập nhật địa chỉ khi pick ở Bước 3, hiển thị ngay trên Preview).
- [x] Kiểm thử build TypeScript và xác nhận hoạt động tương tác mượt mà (`vue-tsc -b && vite build` 0 lỗi).

Ghi chú xử lý:
- 2026-09-26 22:15 — Đang nhận: Tiếp nhận yêu cầu sửa lỗi địa chỉ không tự động cập nhật khi pick map và thiết kế lại giao diện 2 cột Form + Live Preview. Đã sao lưu và khởi tạo Task 42.
- 2026-09-26 22:17 — Hoàn thành: Đã tái cấu trúc toàn diện `RegisterServicePage.vue`. Sửa toàn bộ các endpoint gọi API sang `API_BASE_URL` và lấy đúng trường `data?.address` từ backend, giúp ô input địa chỉ tự động cập nhật ngay lập tức khi người dùng click bản đồ hoặc kéo ghim. Chuyển đổi giao diện sang chuẩn 2 cột: Cột trái (7 cột) chứa Wizard navigation và Form nhập liệu từng bước; Cột phải (5 cột) là thẻ Live Preview gắn sticky cập nhật real-time dữ liệu cơ sở (Tên, Ảnh bìa, Logo, Danh mục, Địa chỉ, SĐT, Toạ độ). Build TypeScript thành công 0 lỗi.
  File bị ảnh hưởng: apps/web/src/pages/RegisterServicePage.vue, task/TASK_5.md, task/MASTER_TASK.md.

---

## Task 43. Tái thiết kế Danh mục Dịch vụ (Bố cục 1 hàng/danh mục, Avatar & Background bên trái, Mô tả & Hashtags bên phải, Chuẩn hóa hệ thống danh mục LOCA)

- Mô tả: Người dùng yêu cầu điều chỉnh Bước 2: Chọn danh mục:
  1. Chuẩn hóa danh mục dịch vụ theo yêu cầu:
     - Di chuyển: "Danh mục phương tiện di chuyển đi lại. Dành cho các dịch vụ chuyên chở khách hoặc hàng hóa như shipper, xe ôm, xe tải, xích lô,...."
     - Ăn uống: "Danh mục dành cho các dịch vụ về ẩm thực và ăn uống. Dịch vụ bao gồm buôn bán đồ ăn, thức uống, đặc sản, đồ ăn vặt,..."
     - Thực phẩm: "Danh mục dành cho các dịch vụ về buôn bán các sản phẩm chưa qua chế biến như các món đồ tươi sống hoặc đóng hộp. Dịch vụ bao gồm bán hải sản, bán nông sản, bán gia cầm, tạp hóa,..."
     - Bổ sung 4 danh mục: Sửa chữa & Kỹ thuật, Lưu trú & Nghỉ dưỡng, Làm đẹp & Sức khỏe, Dịch vụ đời sống khác.
  2. Tái cấu trúc giao diện: Mỗi danh mục hiển thị trên 1 hàng (Row Card):
     - Bên trái: Khung ảnh nền (Background) chất lượng cao kèm Avatar / Logo biểu trưng góc dưới.
     - Bên phải: Tên danh mục, Đoạn mô tả chi tiết và Dãy badge các hashtag (`#tag`).
  3. Cập nhật dữ liệu tương ứng trong CSDL và đồng bộ với thẻ Preview bên phải.
- Thời gian nhận: 2026-09-26 22:38
- Thời gian cập nhật gần nhất: 2026-09-26 22:40
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu file `apps/web/src/pages/RegisterServicePage.vue` vào `backup/apps/web/RegisterServicePage_20260926-2238.vue`.
- [x] Cập nhật bảng `service_categories` trong cơ sở dữ liệu PostgreSQL cho khớp với danh sách danh mục chuẩn hóa (Di chuyển, Ăn uống, Thực phẩm, Sửa chữa & Kỹ thuật, Lưu trú & Nghỉ dưỡng, Làm đẹp & Sức khỏe, Dịch vụ đời sống khác).
- [x] Sắp xếp thứ tự ưu tiên danh mục chuẩn hóa trong query `getCategories` của `services.service.ts`.
- [x] Định nghĩa metadata chi tiết cho từng danh mục trong `RegisterServicePage.vue` (Mô tả, Danh sách Hashtags, Ảnh bìa, Avatar).
- [x] Thiết kế lại layout Bước 2 thành dạng thẻ hàng ngang (1 hàng/danh mục: Trái là Background + Avatar, Phải là Tên + Mô tả + Hashtags badges + Checkmark radio).
- [x] Kiểm thử build TypeScript và xác nhận giao diện hiển thị mượt mà trên cả `apps/web` và `apps/api`.

Ghi chú xử lý:
- 2026-09-26 22:38 — Đang nhận: Tiếp nhận yêu cầu tái thiết kế danh mục thành bố cục 1 hàng/danh mục (Trái: background + avatar, Phải: mô tả + hashtags) cùng danh sách danh mục cụ thể (Di chuyển, Ăn uống, Thực phẩm, Sửa chữa, Lưu trú, Làm đẹp, Tiện ích khác). Khởi tạo Task 43.
- 2026-09-26 22:40 — Hoàn thành: Đã chuẩn hóa danh mục tại CSDL PostgreSQL (`service_categories`) và đồng bộ sắp xếp qua API backend. Cập nhật `RegisterServicePage.vue` với cấu trúc thẻ hàng ngang cao cấp: Mỗi danh mục chiếm trọn 1 hàng, bên trái là khung ảnh bìa kèm avatar đại diện nổi bật, bên phải là tên, đoạn mô tả chi tiết theo đúng nội dung người dùng yêu cầu cùng dàn badge hashtags trực quan. Đồng bộ real-time ngay sang thẻ xem trước bên phải khi người dùng chọn. Build 0 lỗi.
  File bị ảnh hưởng: apps/web/src/pages/RegisterServicePage.vue, apps/api/src/services/services.service.ts, task/TASK_5.md, task/MASTER_TASK.md.
---

## Task 44. Tái thiết kế toàn diện UI & Hệ thống Admin: Sửa lỗi hiển thị dữ liệu thực tế, Hoàn thiện CRUD & Kiểm duyệt dịch vụ, Khắc phục mâu thuẫn trạng thái hoạt động

- Mô tả: Rà soát và giải quyết triệt để các tồn đọng trên trang Quản trị Admin (`apps/admin`) và Backend API (`apps/api`):
  1. Khắc phục mâu thuẫn trạng thái: Dịch vụ đang "Chờ duyệt" nhưng cột hoạt động lại hiển thị dot xanh "Hoạt động". Chuẩn hóa lại logic: Dịch vụ chưa duyệt hoặc bị từ chối thì trạng thái vận hành phải là "Chưa kích hoạt" / `inactive` và giao diện admin phải hiển thị rõ ràng, không gây hiểu lầm.
  2. Khắc phục lỗi crash 500 khi Phê duyệt / Từ chối dịch vụ: Sửa lỗi `TypeORMError: Null value encountered in property 'ServiceEntity.deletedAt'` tại `apps/api/src/services/services.service.ts` do truyền `deletedAt: null as any`.
  3. Bổ sung đầy đủ thao tác CRUD dịch vụ cho Admin: Phê duyệt (Approve), Từ chối (Reject kèm nhập lý do), Tạm dừng/Kích hoạt lại (Toggle Status), và Xóa dịch vụ (Soft Delete).
  4. Loại bỏ hoàn toàn mock data trên Dashboard: Fetch dữ liệu hồ sơ chờ duyệt gần nhất từ API thực tế (`/services?approvalStatus=pending`), liên kết nút "Kiểm tra" vào đúng hồ sơ thực tế.
  5. Nâng cấp giao diện Quản lý dịch vụ (`ServicesPage.vue`) và Chi tiết dịch vụ (`ServiceDetailPage.vue`): Hiển thị đầy đủ thông tin (ảnh thumbnail, địa chỉ, số điện thoại, tọa độ, người đăng ký, ngày tạo, lý do từ chối), thêm cột Thao tác (Actions) trực quan ngay trên bảng dữ liệu, bổ sung modal xem chi tiết nhanh và toast thông báo chuyên nghiệp.
- Thời gian nhận: 2026-09-26 23:02
- Thời gian cập nhật gần nhất: 2026-09-26 23:12
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu các file trọng yếu: `apps/api/src/services/services.service.ts`, `apps/admin/src/pages/DashboardPage.vue`, `apps/admin/src/pages/services/ServicesPage.vue`, `apps/admin/src/pages/services/ServiceDetailPage.vue`.
- [x] Sửa lỗi TypeORM `deletedAt: null as any` thành `IsNull()` hoặc bỏ điều kiện thừa trong `apps/api/src/services/services.service.ts`.
- [x] Cập nhật logic tạo dịch vụ: Dịch vụ mới đăng ký mặc định có trạng thái vận hành `status = 'inactive'`, chỉ khi Admin duyệt mới chuyển sang `'available'`.
- [x] Cập nhật database PostgreSQL: Chuyển toàn bộ dịch vụ đang `pending` hoặc `rejected` về `status = 'inactive'`.
- [x] Bổ sung các endpoint Admin tại Backend: Soft delete service (`DELETE /api/v1/admin/services/:id`), toggle status (`PATCH /api/v1/admin/services/:id/status`).
- [x] Kết nối API Dashboard thực tế: Xóa mock data 3 hồ sơ giả định, fetch danh sách pending thực tế từ backend.
- [x] Tái thiết kế UI bảng dịch vụ Admin (`ServicesPage.vue`): Thêm cột Actions (Xem, Duyệt, Từ chối, Xóa), hiển thị thumbnail avatar/cover, khắc phục hiển thị trạng thái vận hành khi chưa duyệt.
- [x] Tái thiết kế UI trang / modal Chi tiết dịch vụ (`ServiceDetailPage.vue`): Trình bày thông tin đầy đủ, rõ ràng theo chuẩn design system LOCA (Teal 600 / Coral 400).
- [x] Kiểm thử toàn diện các luồng CRUD (Duyệt, Từ chối, Xóa, Tạm dừng) từ giao diện Admin.

Ghi chú xử lý:
- 2026-09-26 23:02 — Đang nhận: Tiếp nhận yêu cầu rà soát, sửa lỗi dữ liệu lệch/thiếu, khắc phục lỗi CRUD không hoạt động và sửa mâu thuẫn trạng thái chưa duyệt nhưng để đang hoạt động trên trang Admin. Khởi tạo Task 44.
- 2026-09-26 23:12 — Hoàn thành: Đã xử lý triệt để tất cả các vấn đề:
  1. Fix lỗi TypeORM 500 khi Approve/Reject do so sánh `deletedAt: null as any`.
  2. Khắc phục mâu thuẫn trạng thái: Khi đăng ký mới hoặc bị từ chối, `status` là `inactive`. Giao diện hiển thị badge slate dịu "Chưa kích hoạt" (Cần duyệt trước). Khi Admin bấm Duyệt, hệ thống tự động chuyển `status` sang `available` (Hoạt động).
  3. Bổ sung trọn vẹn API CRUD cho Admin: Soft-delete (`DELETE /services/:id`), Toggle trạng thái vận hành (`PATCH /services/:id/status`), Phê duyệt và Từ chối kèm lý do.
  4. Nâng cấp DashboardPage: Dữ liệu hồ sơ chờ duyệt được fetch trực tiếp từ API thực, bấm "Kiểm tra" điều hướng chính xác vào UUID của cơ sở.
  5. Tái thiết kế toàn diện UI ServicesPage & ServiceDetailPage: Giao diện bảng hiển thị chi tiết (Thumbnail avatar, ảnh bìa, tên in đậm, địa chỉ, SĐT, danh mục, trạng thái phê duyệt kèm lý do nếu bị từ chối, trạng thái vận hành kèm toggle nhanh, cột Thao tác với đầy đủ nút Xem, Duyệt, Từ chối, Xóa). Bổ sung Toast notification thông báo và Modal Preview chi tiết trực tiếp tại chỗ.
  6. Toàn bộ `apps/admin` và `apps/api` đều build thành công 100% với 0 lỗi TypeScript.
  File bị ảnh hưởng: apps/api/src/services/services.service.ts, apps/api/src/admin/admin.controller.ts, apps/admin/src/services/admin.service.ts, apps/admin/src/ui/components/StatusBadge.vue, apps/admin/src/pages/DashboardPage.vue, apps/admin/src/pages/services/ServicesPage.vue, apps/admin/src/pages/services/ServiceDetailPage.vue, task/TASK_5.md, task/MASTER_TASK.md.
---

## Task 45. Thiết lập hệ thống Danh mục chuẩn hóa (Icon/Màu sắc), Đồng bộ UI Marker & Popover phong cách Auth Demo, Xây dựng API và Giao diện Tìm kiếm & Bộ lọc Dịch vụ trên Bản đồ

- Mô tả: Hiện thực hóa trọn vẹn luồng hiển thị, tìm kiếm và bộ lọc dịch vụ theo yêu cầu:
  1. Thiết lập sẵn bảng danh mục & loại dịch vụ chuẩn hóa: Tích hợp icon Lucide cố định và bảng màu nhận diện riêng biệt cho từng danh mục (Di chuyển, Ăn uống, Thực phẩm, Sửa chữa, Lưu trú, Làm đẹp, Dịch vụ khác), tài liệu hóa vào `docs/DESIGN_SYSTEM.md`.
  2. Đồng bộ UI Marker & Popover trên bản đồ (`GoongMap.vue`) theo đúng phong cách demo trang Đăng ký/Đăng nhập (`AuthMapScene.vue`): Pin đầu tròn đui nhọn, viền và nhãn màu danh mục, icon Lucide sắc nét ở giữa, hiệu ứng nảy/radar khi active, popover thẻ dịch vụ hiện đại.
  3. Xây dựng Backend API: Mở endpoint công khai lấy danh mục (`GET /services/categories`), API tìm kiếm và quét dịch vụ theo bán kính không gian PostGIS (`GET /services/nearby` & `GET /services/search`).
  4. Xây dựng Giao diện Tìm kiếm & Bộ lọc trên Web (`HomePage.vue`): Thanh Filter Chips danh mục nhanh trên bản đồ, tích hợp thanh tìm kiếm thông minh và sidebar danh sách kết quả, liên kết 2 chiều với các marker trên bản đồ.
- Thời gian nhận: 2026-09-28 21:30
- Thời gian cập nhật gần nhất: 2026-09-28 21:50
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu các file quan trọng trước khi chỉnh sửa vào thư mục `backup/`.
- [x] Thiết lập bảng danh mục & loại dịch vụ chuẩn hóa (`apps/web/src/constants/categories.ts`), quy định icon Lucide và mã màu nhận diện; cập nhật `docs/DESIGN_SYSTEM.md`.
- [x] Bổ sung Backend API tìm kiếm và tra cứu dịch vụ theo bán kính PostGIS (`ST_DWithin`, `ST_Distance`) tại `apps/api/src/services/` và mở quyền truy cập công khai cho danh mục/tìm kiếm dịch vụ.
- [x] Nâng cấp `service.service.ts` tại Web Client để kết nối các API tìm kiếm, danh mục và dịch vụ lân cận.
- [x] Thiết kế lại Service Marker trong `GoongMap.vue` theo đúng template demo của `AuthMapScene.vue` (đầu tròn đui nhọn, icon danh mục, viền màu, badge tên, hiệu ứng radar nảy).
- [x] Thiết kế Popover thông tin dịch vụ trên bản đồ chuẩn Design System (ảnh thumbnail, tên, danh mục, khoảng cách, địa chỉ, trạng thái hoạt động).
- [x] Xây dựng Thanh bộ lọc danh mục (Category Filter Chips Bar) nổi trên bản đồ tại `HomePage.vue`.
- [x] Xây dựng Sidebar / Modal danh sách kết quả tìm kiếm và đồng bộ tương tác click vào item sẽ bay tới marker trên bản đồ.
- [x] Kiểm thử toàn diện trên cả backend (`apps/api`) và frontend (`apps/web`), đảm bảo 0 lỗi build.

Ghi chú xử lý:
- 2026-09-28 21:30 — Đang nhận: Tiếp nhận yêu cầu hoàn thiện hiển thị dịch vụ trên map, đồng bộ UI marker/popover theo demo Auth, thiết lập trước icon/màu sắc cho danh mục và xây dựng API + UI tìm kiếm, bộ lọc. Khởi tạo Task 45.
- 2026-09-28 21:50 — Hoàn thành:
  1. Đã thiết lập bảng 7 danh mục cốt lõi tại `apps/web/src/constants/categories.ts` (Di chuyển, Ăn uống, Thực phẩm, Sửa chữa, Lưu trú, Làm đẹp, Dịch vụ khác) với mã màu hex và SVG vector Lucide độc quyền; cập nhật tài liệu `docs/DESIGN_SYSTEM.md`.
  2. Bổ sung trọn vẹn Backend API (`apps/api`): `GET /services/categories`, `GET /services/nearby` (PostGIS `ST_DWithin`, `ST_Distance` tính km/meters), `GET /services/search` (tìm kiếm từ khóa, danh mục, tọa độ, phân trang), mở public `GET /services/:id` và phân cấp Guard bảo mật xuống method-level.
  3. Cập nhật `apps/web/src/services/service.service.ts` với đầy đủ DTOs và API client.
  4. Đồng bộ 100% hình thái Service Marker trong `GoongMap.vue` theo phong cách Auth Demo: ghim đầu tròn đui nhọn cắm chuẩn tọa độ, viền màu theo danh mục, nhãn Pill Badge tên cơ sở phía trên, sóng radar `ams-ring-a`/`ams-ring-b` xoay phát xung khi active.
  5. Popover thẻ dịch vụ hiện đại: Banner ảnh bìa, avatar bo tròn, badge phân loại danh mục, nhãn khoảng cách km, địa chỉ và nút xem chi tiết.
  6. Xây dựng component `CategoryFilterBar.vue` nổi dạng frosted glass panel với badge đếm cơ sở cho từng danh mục.
  7. Xây dựng component `ServicesResultsDrawer.vue` hỗ trợ xem danh sách cơ sở dạng thẻ, tìm kiếm nhanh, bấm vào cơ sở tự động kích hoạt `flyToService` và highlight marker.
  8. Kiểm thử runtime API: Các endpoint `/services/categories`, `/services/nearby`, `/services/search` phản hồi 200 OK với dữ liệu chuẩn. Biên dịch TypeScript cả `apps/api`, `apps/web`, `apps/admin` đạt 100% không lỗi.
  File bị ảnh hưởng: apps/api/src/services/dto/services.dto.ts, apps/api/src/services/services.service.ts, apps/api/src/services/services.controller.ts, apps/web/src/constants/categories.ts, apps/web/src/services/service.service.ts, apps/web/src/ui/components/GoongMap.vue, apps/web/src/ui/components/CategoryFilterBar.vue, apps/web/src/ui/components/ServicesResultsDrawer.vue, apps/web/src/pages/HomePage.vue, docs/DESIGN_SYSTEM.md, docs/architecture/backend-api.md, task/TASK_5.md, task/MASTER_TASK.md.

---

## Task 46. Tinh chỉnh Marker Người dùng (Pill 'Bạn', Chấm trắng tâm, Teardrop viền trắng), Bổ sung Marker Người dùng khác & Dữ liệu Dịch vụ thực tế (Khu vực ĐH Cần Thơ)

- Mô tả: Người dùng phản hồi về giao diện marker:
  1. Tinh chỉnh Marker Người dùng (User Marker): Không dùng giọt nước rỗng đơn điệu (như hình 2), mà làm đúng chuẩn hình 1: Có nhãn Pill "Bạn" màu xanh ngọc lục bảo chữ trắng bo góc ở trên đỉnh ghim, thân ghim giọt nước màu xanh lục viền trắng nổi bật, ở tâm đầu tròn có chấm tròn màu trắng sắc nét.
  2. Tinh chỉnh Service Marker & Nhãn tên: Đặt nhãn tên cơ sở dạng Pill màu đen/navy đậm (`#0f172a`), chữ trắng, bo góc nằm ngay dưới marker như ảnh mẫu ("Sữa đậu nành", "Xe cafe Hoàng Minh", "Mì trộn Mahi").
  3. Bổ sung tính năng hiển thị Người dùng khác (Other Users / Drivers / Community Members) trên bản đồ: Thêm layer / markers người dùng khác xung quanh khu vực với marker thân thiện, có tên người dùng.
  4. Bổ sung thêm nhiều dịch vụ thực tế đa dạng quanh khu vực ĐH Cần Thơ (Sữa đậu nành, Xe cafe Hoàng Minh, Mì trộn Mahi, Bánh mì C1 ĐHCT, Sửa xe cổng B, Cơm tấm đêm, Trà sữa...) vào cơ sở dữ liệu để bản đồ hiển thị trực quan, sống động.
- Thời gian nhận: 2026-09-28 22:00
- Thời gian cập nhật gần nhất: 2026-09-28 22:10
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu các file trọng yếu: `GoongMap.vue`, `HomePage.vue`, `DESIGN_SYSTEM.md` vào `backup/`.
- [x] Tinh chỉnh Marker Người dùng trong `GoongMap.vue`: Thêm nhãn "Bạn" trên đầu, chấm tròn trắng ở tâm, viền trắng sắc sảo chuẩn hình 1.
- [x] Tinh chỉnh nhãn tên Service Marker: Chuyển vị trí nhãn tên xuống dưới thân ghim, nền đen mờ bo góc với chữ trắng sắc nét chuẩn hình 1.
- [x] Xây dựng hỗ trợ hiển thị Marker Người dùng khác (`otherUsers` prop) trong `GoongMap.vue` với marker định danh người dùng lân cận.
- [x] Seed thêm các dịch vụ mẫu thực tế quanh khu vực Đại học Cần Thơ và một số người dùng khác đang trực tuyến vào hệ thống.
- [x] Cập nhật `HomePage.vue` truyền dữ liệu người dùng khác và đồng bộ tương tác.
- [x] Kiểm thử hiển thị, tương tác và kiểm tra build không lỗi.

Ghi chú xử lý:
- 2026-09-28 22:00 — Đang nhận: Người dùng gửi ảnh mẫu yêu cầu điều chỉnh User Marker (pill "Bạn", chấm tâm, giọt nước viền trắng) thay vì giọt nước trơn rỗng, đồng thời bổ sung thêm các dịch vụ mẫu và người dùng khác hiển thị trên bản đồ. Khởi tạo Task 46.
- 2026-09-28 22:10 — Hoàn thành:
  1. Đã tinh chỉnh hoàn toàn Marker Người dùng: Thêm thẻ Pill bo góc "Bạn" màu xanh ngọc lục bảo chữ trắng in đậm nổi trên đỉnh ghim; thân ghim giọt nước màu xanh lục viền trắng tinh sắc sảo; bổ sung chấm tròn trắng đặc tại tâm đầu tròn ghim khớp 100% với hình 1.
  2. Tinh chỉnh Service Marker: Thiết kế dạng Teardrop Drop Pin liền khối mượt mà với viền trắng 2.5px; chuyển nhãn tên cơ sở `.loca-svc-label-pill` xuống ngay dưới chân ghim với nền đen navy mờ `rgba(15, 23, 42, 0.92)`, viền mờ, chữ trắng in đậm rõ nét ("Sữa đậu nành", "Xe cafe Hoàng Minh", "Mì trộn Mahi").
  3. Bổ sung hỗ trợ Marker Người dùng khác (`NearbyUserItem` & prop `:other-users`): Marker giọt nước màu xanh lam viền trắng với icon User và nhãn tên bên dưới, click mở thẻ thông tin vai trò, trạng thái online và khoảng cách.
  4. Seed 6 cơ sở dịch vụ mẫu thực tế quanh khu vực Đại học Cần Thơ vào PostgreSQL: "Sữa đậu nành", "Xe cafe Hoàng Minh", "Mì trộn Mahi", "Bánh Mì C1 Đhct", "Vá Xe Cổng B ĐHCT", "Đội Shipper Ninh Kiều".
  5. Cập nhật `HomePage.vue`: Tích hợp danh sách 4 người dùng khác và truyền `:other-users="otherUsers"` vào `GoongMap.vue`.
  6. Cập nhật tài liệu [DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md).
  7. Biên dịch `apps/web` thành công 100% với 0 lỗi (`vue-tsc -b && vite build`).
  File bị ảnh hưởng: apps/web/src/ui/components/GoongMap.vue, apps/web/src/pages/HomePage.vue, docs/DESIGN_SYSTEM.md, task/TASK_5.md, task/MASTER_TASK.md.

---

## Task 47. Bảo mật Quyền riêng tư Khách hàng (Ẩn người dùng không cung cấp dịch vụ trên bản đồ công khai) & Chuẩn hóa Hệ thống Marker theo Base AuthMapPanel.vue

- Mô tả:
  1. Bảo mật và Quyền riêng tư người dùng:
     - Người dùng không cung cấp dịch vụ (khách hàng / customer) luôn luôn ở trạng thái private, tuyệt đối không hiển thị công khai trên bản đồ với người dùng khác.
     - Khách hàng chỉ được phép hiển thị ở một số giai đoạn cụ thể theo quy định hệ thống (ví dụ: chế độ đặt phương tiện, chia sẻ chuyến đi trong luồng booking).
     - Loại bỏ hoàn toàn logic hiển thị khách hàng thông thường khỏi bản đồ công khai tại `HomePage.vue` và `GoongMap.vue`. Trên bản đồ công khai, khách hàng chỉ nhìn thấy vị trí của chính mình (marker "Bạn") và các dịch vụ / cơ sở cung cấp dịch vụ đã duyệt (services).
  2. Đồng bộ UI Marker chuẩn theo `AuthMapPanel.vue` làm base cho toàn bộ hệ thống:
     - Thiết lập 1 kiểu dáng marker base duy nhất theo `AuthMapPanel.vue` cho toàn bộ hệ thống:
       + User Marker ("Bạn"): Ghim Teardrop màu Teal 600 (`#0F6E56`) viền trắng, chấm tròn trắng ở tâm (r=4.5), sóng radar elip tỏa dưới chân ghim (`loca-user-pulse-ring-1`), bóng tiếp đất ground-shadow, badge "Bạn" nổi trên đỉnh ghim (`loca-user-badge`).
       + Service Marker Base: Đồng bộ 100% style marker từ `AuthMapPanel.vue` (`loca-svc-marker-inner`, `loca-svc-pin-wrap`, ghim Teardrop chuẩn tỷ lệ AuthMapPanel, `loca-svc-ground-shadow` elip, nhãn pill tên cơ sở `loca-svc-label-pill` bên dưới chân ghim).
       + Giữ nguyên base style duy nhất cho toàn bộ marker dịch vụ, mỗi danh mục sẽ có icon vector Lucide và mã màu nhận diện riêng (lấy từ `categories.ts`), tạo sự phân biệt rõ ràng mà không làm thay đổi kiểu dáng marker base.
       + Popover thông tin dịch vụ: Chuẩn hóa theo `amp-popover-card` của `AuthMapPanel.vue` (header với status dot xanh lá, tiêu đề, mô tả ngắn, divider, meta rating sao vàng kèm cự ly khoảng cách m/km, nút xem chi tiết và mũi tên chỉ xuống chân ghim).
  3. Cập nhật tài liệu thiết kế `docs/DESIGN_SYSTEM.md` và kiểm thử toàn diện build hệ thống.
- Thời gian nhận: 2026-09-29 14:48
- Thời gian cập nhật gần nhất: 2026-09-29 14:56
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu các file trọng yếu trước khi thực hiện: `GoongMap.vue`, `HomePage.vue`, `DESIGN_SYSTEM.md` vào `backup/`.
- [x] Rà soát và gỡ bỏ toàn bộ việc hiển thị khách hàng không cung cấp dịch vụ khỏi `HomePage.vue` và `GoongMap.vue`; đảm bảo khách hàng luôn private trên bản đồ công khai.
- [x] Chuẩn hóa hàm render SVG Marker, DOM Element và CSS trong `GoongMap.vue` theo base thiết kế của `AuthMapPanel.vue` (User marker "Bạn", Service marker base, `loca-svc-label-pill`, `amp-popover-card`).
- [x] Đồng bộ icon và màu sắc đặc trưng của từng danh mục (`categories.ts`) trên cùng một base marker `AuthMapPanel` duy nhất.
- [x] Cập nhật tài liệu thiết kế `docs/DESIGN_SYSTEM.md` với đặc tả chi tiết base marker `AuthMapPanel`.
- [x] Kiểm thử build toàn bộ `apps/web` và `apps/api`, xác nhận không có bất kỳ lỗi runtime hay cú pháp.

Ghi chú xử lý:
- 2026-09-29 14:48 — Đang nhận: Người dùng yêu cầu rà soát bảo mật và logic hiển thị: Người dùng không cung cấp dịch vụ phải luôn private, không được public trên hệ thống; đồng thời lấy kiểu marker của AuthMapPanel.vue làm base duy nhất cho hệ thống (mỗi danh mục có icon và màu riêng nhưng style marker không đổi). Đã sao lưu file và khởi tạo Task 47.
- 2026-09-29 14:56 — Hoàn thành:
  1. Bảo mật & Quyền riêng tư khách hàng: Đã loại bỏ hoàn toàn việc broadcast và render khách hàng thông thường trên bản đồ công khai tại `HomePage.vue` và `GoongMap.vue`. Khách hàng luôn ở trạng thái private, chỉ nhìn thấy vị trí của chính mình (marker "Bạn") và các dịch vụ đã duyệt (`services`). Khách hàng chỉ được hiển thị ở các luồng đặc thù (như khi đang đặt xe / ride-hailing được hệ thống kích hoạt).
  2. Chuẩn hóa Base Marker theo `AuthMapPanel.vue`:
     - User Marker ("Bạn"): Ghim Teardrop màu Teal 600 (`#0F6E56`), chấm tròn trắng ở tâm (`r=4.5`), viền trắng 2.4px, sóng radar elip tỏa dưới chân (`loca-user-pulse-ring-1`), badge "Bạn" trên đỉnh ghim (`loca-user-badge`).
     - Base Service Marker: Thống nhất 1 base marker duy nhất cho toàn bộ hệ thống (width 34px, height 44px, thân Teardrop thon gọn mang màu danh mục, viền trắng 2.4px, tâm tròn trắng đặc R=9, icon vector Lucide ở tâm mang màu danh mục, nhãn tên pill bên dưới ghim `loca-svc-label-pill`).
     - Service Popover Card: Chuẩn hóa theo `amp-popover-card` của `AuthMapPanel.vue` với header tên + status dot xanh "Đang mở cửa", description, divider, meta rating sao vàng kèm cự ly khoảng cách m/km, nút xem chi tiết và mũi tên trỏ chân ghim.
  3. Cập nhật tài liệu `docs/DESIGN_SYSTEM.md` với đầy đủ quy định Base Marker và chính sách bảo mật khách hàng.
  4. Biên dịch TypeScript cả `apps/web` và `apps/api` đạt 100% không lỗi (`vue-tsc -b && vite build`, `nest build`).
  File bị ảnh hưởng: apps/web/src/pages/HomePage.vue, apps/web/src/ui/components/GoongMap.vue, docs/DESIGN_SYSTEM.md, task/TASK_5.md, task/MASTER_TASK.md.

---

## Task 48. Khôi phục Popover Dịch vụ Đầy đủ (Avatar, Background Cover, Badges), Cơ chế Toggle & Focus Marker (Làm mờ Marker khác, Auto Zoom In/Out), Khung Bottom Sheet Chi tiết Dịch vụ & Điều phối Layout Sidebar

- Mô tả:
  1. Phục hồi Popover Dịch vụ Đầy đủ và Trực quan:
     - Lấy lại phong cách popover trước đó: Thẻ cover background có gradient overlay, avatar nổi bật nhô lên từ mép ảnh bìa, badges danh mục (màu chuẩn hóa) và trạng thái (Đang phục vụ / Tạm nghỉ), tên cơ sở, khoảng cách m/km, mô tả ngắn gọn, địa chỉ đầy đủ, số điện thoại, nút xem chi tiết cơ sở.
  2. Cơ chế Toggle Popover & Untarget linh hoạt:
     - Click vào marker: Nếu đang chọn marker đó -> toggle đóng popover và untarget; nếu chưa chọn -> mở popover và target.
     - Nút đóng 'X' trên popover: Bấm dấu 'X' để tắt popover và untarget.
     - Click ra điểm bất kỳ bên ngoài bản đồ: Tự động đóng popover và untarget.
  3. Hiệu ứng Target/Focus Marker & Làm mờ các Marker còn lại:
     - Khi 1 marker được target: Marker được chọn duy trì độ rõ nét và nổi bật (`is-focused`), tất cả các marker dịch vụ khác trên bản đồ được làm mờ nhẹ nhàng (`is-dimmed`, opacity 0.25 - 0.3) để tập trung thị giác người dùng.
     - Khi untarget: Toàn bộ marker dịch vụ khôi phục lại độ mờ bình thường (opacity 1.0) với transition êm dịu.
  4. Auto Zoom In khi Target & Zoom Out về vị trí cũ khi Untarget:
     - Khi target marker: Lưu lại vị trí góc nhìn trước đó (`previousViewState`: center, zoom), sau đó bản đồ tự động bay `flyTo` phóng to lại gần marker (zoom 16.5).
     - Khi untarget (bấm X, toggle lại marker, click ra map, hoặc đóng bottom panel): Tự động `flyTo` thu nhỏ trở về vị trí và mức zoom ban đầu.
  5. Khung Bottom Sheet Chi tiết Dịch vụ (`ServiceDetailBottomPanel.vue`):
     - Khi người dùng bấm "Xem chi tiết cơ sở" trên popover: Mở khung chứa ở bottom (`Bottom Sheet`) trượt từ dưới lên để hiển thị toàn bộ thông tin chi tiết của cơ sở target (ảnh cover, avatar, badge danh mục, trạng thái, đánh giá sao, khoảng cách, hotline, giờ mở cửa, mô tả đầy đủ, tiện ích, các nút CTA chỉ đường và liên hệ).
     - Hỗ trợ nút đóng và thanh kéo thu nhỏ.
  6. Điều phối Layout Sidebar bên trái & Không đè/lấn chiếm Bottom Layout:
     - Sidebar bên trái (`ServicesResultsDrawer`) chỉ tự động xuất hiện khi người dùng đang tìm kiếm (có từ khóa tìm kiếm) hoặc đang sử dụng bộ lọc (danh mục khác 'all').
     - Khi Bottom Panel chi tiết mở lên ở đáy màn hình, layout của Sidebar bên trái và Bottom Panel được điều phối hài hòa: trên desktop Sidebar nằm gọn ở cột trái (`w-96`) và Bottom Panel nằm song song hoặc Sidebar tự động co giãn chiều cao phía trên Bottom Panel, tuyệt đối không đè hay lấn chiếm lẫn nhau.
- Thời gian nhận: 2026-09-29 15:32
- Thời gian cập nhật gần nhất: 2026-09-29 15:58
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu các file trọng yếu: `GoongMap.vue`, `HomePage.vue`, `ServicesResultsDrawer.vue`, `DESIGN_SYSTEM.md` vào `backup/`.
- [x] Tái cấu trúc hàm render HTML và CSS của Popover Dịch vụ trong `GoongMap.vue`: Khôi phục cover image, avatar tròn viền trắng, badges danh mục/trạng thái, tên, khoảng cách, địa chỉ, hotline và nút CTA.
- [x] Bổ sung cơ chế Toggle Marker (click lại để tắt, bấm X để tắt, click ra ngoài map để tắt) và sự kiện `unselect-service`.
- [x] Hiện thực hiệu ứng làm mờ các marker khác (`is-dimmed`) khi có 1 marker được target.
- [x] Hiện thực logic tự động Zoom In khi target (`flyTo` zoom 16.5) và khôi phục góc nhìn trước đó (Zoom Out) khi untarget.
- [x] Xây dựng component Bottom Sheet chi tiết dịch vụ `ServiceDetailBottomPanel.vue` chuẩn Design System LOCA.
- [x] Tinh chỉnh điều kiện hiển thị của Sidebar bên trái trong `HomePage.vue` (chỉ mở khi tìm kiếm hoặc lọc danh mục) và đồng bộ phối hợp layout không bị đè nhau với Bottom Sheet.
- [x] Cập nhật tài liệu thiết kế `docs/DESIGN_SYSTEM.md`.
- [x] Kiểm thử biên dịch `apps/web` và kiểm tra tương tác mượt mà.

Ghi chú xử lý:
- 2026-09-29 15:32 — Đang nhận: Người dùng yêu cầu khôi phục popover đầy đủ (avatar, background cover), bổ sung cơ chế toggle/đóng popover khi click lại hoặc bấm X hoặc click ngoài map, làm mờ các marker còn lại khi target, auto zoom in/out, hiển thị khung bottom detail panel khi bấm xem chi tiết, và sidebar bên trái chỉ hiện khi search/filter mà không đè layout bottom. Đã sao lưu và khởi tạo Task 48.
- 2026-09-29 15:58 — Hoàn thành:
  1. Đã khôi phục Popover Dịch vụ Đầy đủ trong `GoongMap.vue`: Ảnh bìa cover background kèm gradient overlay, nút đóng 'X' tròn nổi bật, avatar tròn viền trắng nhô lên từ mép ảnh bìa, badges danh mục & trạng thái hoạt động, tên cơ sở, đánh giá sao & cự ly khoảng cách GPS, mô tả vắn tắt, địa chỉ đầy đủ, hotline và nút bấm xem chi tiết cơ sở.
  2. Cơ chế Toggle & Untarget linh hoạt:
     - Click lại marker đang target -> Tắt popover và untarget.
     - Nút đóng 'X' trên popover -> Tắt popover và untarget.
     - Click ra nền bản đồ bất kỳ -> Tắt popover và untarget.
  3. Hiệu ứng Target & Focus: Marker được target phóng to nhẹ (`scale: 1.08`, `z-index: 50`), tất cả marker dịch vụ khác trên bản đồ được làm mờ êm ái (`.is-dimmed`, opacity `0.25`, grayscale `45%`), marker "Bạn" mờ nhẹ (`opacity: 0.55`). Khi untarget, tất cả khôi phục opacity 100%.
  4. Auto Zoom In & Zoom Out: Khi target marker, hệ thống lưu lại góc nhìn trước đó (`previousViewport`) và tự động bay `flyTo` phóng to lại gần marker (`zoom: 16.5`); khi untarget, tự động `flyTo` thu nhỏ trở về đúng tâm và mức zoom ban đầu.
  5. Xây dựng Khung Bottom Sheet Chi tiết Dịch vụ `ServiceDetailBottomPanel.vue`: Bấm xem chi tiết từ popover sẽ hiển thị bottom sheet trượt từ đáy màn hình lên, đầy đủ ảnh cover lớn, avatar, badge danh mục, trạng thái mở cửa, đánh giá, khoảng cách, hotline, địa chỉ, giờ hoạt động, mô tả, nút "Chỉ đường" (mở Google Maps) và nút "Gọi điện".
  6. Điều phối Layout Sidebar bên trái: Sidebar danh sách dịch vụ `ServicesResultsDrawer.vue` chỉ tự động xuất hiện khi người dùng đang tìm kiếm (có từ khóa) hoặc đang dùng bộ lọc (danh mục khác 'all'). Trên desktop, Sidebar nằm cột trái (`left-4 w-96`) và Bottom Sheet nằm ở bên cạnh (`lg:left-104 right-4`), không hề đè nhau; trên mobile, Sidebar nâng đáy lên `bottom-92` chừa trọn vẹn không gian cho Bottom Sheet. Nút mở danh sách ở góc dưới trái tự động ẩn khi Bottom Sheet đang mở.
  7. Cập nhật tài liệu thiết kế `docs/DESIGN_SYSTEM.md` mục 7.E.
  8. Kiểm thử biên dịch `apps/web` (`vue-tsc -b && vite build`) và `apps/api` (`nest build`) đều đạt 100% không lỗi.
  File bị ảnh hưởng: apps/web/src/ui/components/GoongMap.vue, apps/web/src/ui/components/ServicesResultsDrawer.vue, apps/web/src/ui/components/ServiceDetailBottomPanel.vue, apps/web/src/pages/HomePage.vue, docs/DESIGN_SYSTEM.md, task/TASK_5.md, task/MASTER_TASK.md.

---

## Task 49. Khắc phục Lỗi Vị trí Marker Bị Văng Góc Trái, Làm Mờ Marker (Không Biến Mất), Tinh Chỉnh Animation Êm Dịu, Hạ Chiều Cao Bottom Sheet & Tích Hợp Search Input Inline Trên Navbar

- Mô tả:
  1. Khắc phục triệt để lỗi Marker bị văng lên góc trên bên trái:
     - Nguyên nhân: Việc gán `transform: scale(...) !important` lên root element `.loca-svc-marker-root` của GoongJS Marker đã vô tình ghi đè `transform: translate(X, Y)` do GoongJS tính toán tọa độ địa lý, khiến marker mất vị trí và bị rơi về vị trí mặc định `(0, 0)` tại góc trên bên trái.
     - Khắc phục: Loại bỏ hoàn toàn mọi `transform` khỏi root element `.loca-svc-marker-root`. Mọi hiệu ứng scale/hover/target chuyển sang thực hiện trên thẻ con bên trong `.loca-svc-marker-inner`, đảm bảo `transform: translate(X, Y)` của GoongJS được bảo toàn 100%.
  2. Điều chỉnh hiệu ứng làm mờ (Dimming) các marker khác thay vì biến mất:
     - Khi target 1 marker: Các marker dịch vụ khác trên bản đồ chỉ bị làm mờ nhẹ (`opacity: 0.4`), duy trì nguyên vẹn vị trí địa lý của chúng, không bị biến mất hay dồn cục.
  3. Tinh chỉnh Animation nhẹ nhàng, từ tốn và mượt mà:
     - Tinh chỉnh `flyTo`: Giảm tốc độ từ `speed: 1.2` xuống `speed: 0.65`, kéo dài thời gian bay `duration: 1200ms`, dùng hàm chuyển động `easing: (t) => t * (2 - t)` giúp khung hình lướt êm ái, nhẹ nhàng, không gây giật mắt.
     - Tinh chỉnh transition của Marker, Popup và Bottom Sheet sang `0.45s cubic-bezier(0.25, 1, 0.5, 1)`.
  4. Thu gọn chiều cao Khung hiển thị chi tiết ở Bottom (`ServiceDetailBottomPanel.vue`):
     - Hạ chiều cao xuống khoảng 3/4 kích thước hiện tại: Giảm chiều cao ảnh bìa từ `h-36/44` xuống `h-24/28`, giảm max-height tổng thể xuống `max-h-[340px]`, tinh gọn padding và các ô thông tin để chừa không gian thoáng cho bản đồ.
  5. Tái thiết lập logic nút tìm kiếm trên Navbar (`MapTopNavbar.vue`):
     - Loại bỏ hoàn toàn modal riêng biệt (Spotlight search modal).
     - Khi click nút tìm kiếm: Mở trực tiếp ô input tìm kiếm ngay trên Navbar (Search Input inline mở rộng mượt mà tại chỗ).
     - Khi gõ từ khóa: Nút tìm kiếm đồng bộ theo dữ liệu search, đồng thời thanh Sidebar bên trái (`ServicesResultsDrawer`) tự động bung ra và render danh sách kết quả tương ứng với từ khóa tìm kiếm theo thời gian thực.
     - Đồng bộ 2 chiều từ khóa tìm kiếm giữa Navbar và Sidebar (có nút X để xóa nhanh).
- Thời gian nhận: 2026-09-29 16:22
- Thời gian cập nhật gần nhất: 2026-09-29 16:36
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu các file trọng yếu: `GoongMap.vue`, `ServiceDetailBottomPanel.vue`, `MapTopNavbar.vue`, `HomePage.vue`, `DESIGN_SYSTEM.md` vào `backup/`.
- [x] Sửa CSS trong `GoongMap.vue`: Xóa bỏ triệt để `transform` trên `.loca-svc-marker-root` để khắc phục lỗi marker nhảy lên góc trái; điều chỉnh độ mờ `.is-dimmed` thành `opacity: 0.38` để các marker khác không bị biến mất.
- [x] Tinh chỉnh thông số `flyTo` trong `GoongMap.vue` (`speed: 0.65`, `duration: 1200ms`, `curve: 1.3`, `easing`) cho chuyển động êm dịu, mượt mà.
- [x] Thu gọn chiều cao `ServiceDetailBottomPanel.vue` xuống 3/4 kích thước (ảnh bìa `h-24/28`, `max-h-85` ~340px).
- [x] Tái cấu trúc thanh tìm kiếm trong `MapTopNavbar.vue`: Bỏ Modal riêng, tích hợp ô input inline mở rộng ngay trên Navbar, đồng bộ dữ liệu search 2 chiều.
- [x] Cập nhật `HomePage.vue`: Đồng bộ từ khóa tìm kiếm với Navbar và kích hoạt Sidebar bên trái khi search.
- [x] Cập nhật tài liệu thiết kế `docs/DESIGN_SYSTEM.md`.
- [x] Kiểm thử biên dịch `apps/web` và kiểm tra hoạt động ổn định (build thành công 100% 0 lỗi).

Ghi chú xử lý:
- 2026-09-29 16:22 — Đang nhận: Người dùng gửi ảnh phản hồi marker bị nhảy lên góc trái, các marker khác bị biến mất thay vì làm mờ, animation quá nhanh gây khó nhìn, bottom sheet quá cao cần hạ xuống 3/4, và nút tìm kiếm cần mở input ngay trên navbar thay vì modal riêng để kích hoạt sidebar bên trái. Đã sao lưu và khởi tạo Task 49.
- 2026-09-29 16:36 — Hoàn thành:
  1. Khắc phục triệt để lỗi Marker bị văng lên góc trái: Đã xóa hoàn toàn thuộc tính CSS `transform` trên `.loca-svc-marker-root` (bảo toàn nguyên vẹn `translate(X, Y)` định vị tọa độ địa lý của GoongJS). Di chuyển toàn bộ scale/active sang thẻ con `.loca-svc-marker-inner`.
  2. Điều chỉnh làm mờ các marker khác: Marker không bị ẩn hay biến mất, duy trì nguyên vẹn vị trí với `.loca-svc-marker-root.is-dimmed` (`opacity: 0.38 !important; filter: grayscale(30%) opacity(0.9)`).
  3. Animation êm ái, nhẹ nhàng: Camera `flyTo` được tinh chỉnh tốc độ `speed: 0.65`, thời lượng `duration: 1200ms`, `curve: 1.3`, `easing: (t) => t * (2 - t)` loại bỏ triệt để hiện tượng giật cục.
  4. Hạ chiều cao Bottom Sheet: `ServiceDetailBottomPanel.vue` hạ thấp xuống 3/4 chiều cao cũ (`max-h-85` ~340px), cover `h-24/28`, avatar nhỏ gọn 52-60px, bố cục thông tin compact thanh thoát.
  5. Search Box Inline trên Navbar: `MapTopNavbar.vue` tích hợp ô input tìm kiếm mở rộng trực tiếp ngay trên thanh navbar thay thế hoàn toàn cho modal riêng biệt. Khi gõ từ khóa, Sidebar bên trái tự động hiển thị và lọc danh sách cơ sở theo thời gian thực. Hỗ trợ phím tắt ⌘K, Escape và nút X xóa nhanh.
  6. Toàn bộ `apps/web` build production thành công 100% với 0 lỗi TypeScript và 0 lỗi template.
  File bị ảnh hưởng: apps/web/src/ui/components/GoongMap.vue, apps/web/src/ui/components/ServiceDetailBottomPanel.vue, apps/web/src/ui/components/MapTopNavbar.vue, apps/web/src/pages/HomePage.vue, docs/DESIGN_SYSTEM.md, task/TASK_5.md, task/MASTER_TASK.md.

---

## Task 50. Vet bao mat, dong bo ha tang va chuan hoa danh muc dich vu (LOCA Security Hardening)

- Mo ta: Ra soat toan bo ma nguon theo ket qua kiem tra bao mat va thuc hien 3 nhom cong viec: (A) Va lo bao mat XSS, upload khong an toan, IDOR, lo du lieu, bi mat trong ma nguon, proxy Goong khong gioi han, loi nghiep vu; (B) Dong bo lockfile, DDL goc, tai lieu ha tang; (C) Chuan hoa 9 danh muc dich vu ve mot nguon duy nhat.
- Thoi gian nhan: 2026-09-30 15:22
- Thoi gian cap nhat gan nhat: 2026-09-30 21:34
- Trang thai: Hoan thanh

Danh sach cong viec con:
- [x] A1: XSS luu tru tren ban do - Tao escapeHtml, safeImageUrl, ra soat innerHTML/setHTML/v-html trong GoongMap.vue; bo rating/reviews gia
- [x] A2: Upload anh khong an toan - Viet lai upload.controller.ts: memoryStorage, magic bytes JPEG/PNG/GIF/WebP, ten file random hex, security headers /uploads
- [x] A3: IDOR o GET /services/:id/revisions - Them kiem tra so huu trong getRevisions; chi chu dich vu hoac admin moi xem duoc
- [x] A4: GET /services/:id lo du lieu chua duyet - Tao OptionalJwtAuthGuard, cap nhat getServiceById tra 404 neu chua approved voi user khong phai chu so huu
- [x] A5: Bi mat trong ma nguon - Xoa fallback secrets (JWT, DB password, Goong key), viet requireEnv() bat buoc co env
- [x] A6: Proxy Goong va CORS - Rate limiting 60req/phut/IP, DTO validation toa do/vehicle/place_id, CORS whitelist tu CORS_ORIGINS env, X-Content-Type-Options header cho /uploads; them JwtAuthGuard cho proxy endpoints
- [x] A7: Loi nghiep vu - createService dung QueryRunner transaction, rejectionReason bat buoc khi reject, PATCH /:id va /:id/status bo UserRole.ADMIN thua
- [x] B1: Dong bo script - Them test/typecheck/lint script vao admin/package.json
- [x] B2: DDL goc va docker - Tao database/schema/init.sql day du (ENUMs, tables, indexes, FKs), cap nhat docker-compose bo fallback password, mount init.sql
- [x] B3: Env template - Cap nhat config/default.env: xoa password cu, them bien moi (JWT_REFRESH_SECRET, GOONG_MAPTILES_KEY, CORS_ORIGINS, API_BASE_URL)
- [x] C1: Danh sach chuan 9 danh muc - Them giao-duc-day-nghe (Violet 600) va the-thao-giai-tri (Amber 600) vao categories.ts, ORDERED_CATEGORIES 9 muc
- [x] C2: Backend/DB - Tao seed_categories.sql idempotent (9 danh muc, ON CONFLICT); cap nhat getCategories() dung sort_order + fallback CASE 9 slugs
- [x] C3: Web frontend - ORDERED_CATEGORIES da dong bo 9 muc; admin lay categoryName tu API (khong can file rieng)

Ghi chu xu ly:
- 2026-09-30 15:22 - Dang nhan: Tiep nhan nhiem vu ra soat bao mat toan dien va chuan hoa. Da sao luu cac file trong yeu vao backup/. Bat dau thuc hien theo thu tu A -> B -> C.
- 2026-09-30 21:34 - Hoan thanh: Da hoan thanh toan bo 14 hang muc cong viec trong Task 50.
  (A) Bao mat: Viet lai upload.controller.ts voi magic bytes; them OptionalJwtAuthGuard; xoa tat ca fallback secrets trong auth.module.ts, jwt.strategy.ts, database.module.ts, map.service.ts; viet lai map.controller.ts voi rate limiting va validation day du; them security headers cho /uploads; CORS whitelist; sua IDOR revisions; XSS GoongMap.vue; transaction createService; rejectionReason bat buoc.
  (B) Ha tang: Tao schema/init.sql DDL day du; docker-compose bo fallback password bat buoc co env; config/default.env sach secret.
  (C) Danh muc: Them 2 danh muc moi (Giao duc Violet 600, The thao Amber 600), tong 9 danh muc; seed_categories.sql idempotent; getCategories() dung sort_order.
  File bi anh huong: apps/api/src/upload/upload.controller.ts, apps/api/src/main.ts, apps/api/src/map/map.service.ts, apps/api/src/map/map.controller.ts, apps/api/src/map/map.module.ts, apps/api/src/auth/auth.module.ts, apps/api/src/auth/strategies/jwt.strategy.ts, apps/api/src/auth/guards/optional-jwt-auth.guard.ts (moi), apps/api/src/database/database.module.ts, apps/api/src/database/schema/init.sql (moi), apps/api/src/database/seeds/seed_categories.sql (moi), apps/api/src/services/services.service.ts, apps/api/src/services/services.controller.ts, apps/api/src/services/dto/services.dto.ts, apps/web/src/utils/html.ts (moi), apps/web/src/utils/html.test.ts (moi), apps/web/src/constants/categories.ts, apps/web/src/ui/components/GoongMap.vue, apps/admin/package.json, services/docker-compose.yml, config/default.env, task/TASK_5.md, task/MASTER_TASK.md.


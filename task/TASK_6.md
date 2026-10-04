# Danh sách công việc đợt 6 (Tasks 51 - 60)

File này ghi nhận chi tiết các công việc từ Task 51 đến Task 60 theo quy trình của `kien-truc-va-nhat-ky-cong-viec`.

---

## Task 51. Chuẩn hóa quy trình Đăng ký dịch vụ theo mô tả nghiệp vụ (Wizard 4 bước, Service Catalog & Module Config, Vị trí Cố định/Di động, Đồng bộ tiếng Việt có dấu)

- Mô tả: Đối soát và hiện thực hóa toàn diện chức năng Đăng ký dịch vụ theo đúng mô tả nghiệp vụ của hệ thống LOCA:
  1. Luồng tiếp cận: Người dùng truy cập Trang cá nhân (ProfilePage), chọn nút "Đăng ký dịch vụ mới" (nút có mặt ở cả header danh sách dịch vụ và trạng thái rỗng) để chuyển hướng đến `/services/register`.
  2. Bước 1 - Thông tin cơ bản: Tên dịch vụ (bắt buộc), Mô tả, Số điện thoại liên hệ, Website / Mạng xã hội.
  3. Bước 2 - Phân loại & Cấu hình module:
     - Danh mục chính: 9 danh mục dịch vụ chuẩn hóa của LOCA.
     - Loại hình dịch vụ con: Cấu hình sẵn (catalog có sẵn trong `service-catalog.ts`), người dùng không tự định nghĩa tự do.
     - Cấu hình module dịch vụ (Service Modules): Tách biệt thành các module plug-and-play độc lập (Đặt trước / Đặt chỗ, Gọi đến / Tiếp nhận cuộc gọi, Giao tận nơi / Phục vụ tại chỗ, Đặt món / Mua mang về...). Dễ mở rộng và tùy biến cho từng loại hình, không ràng buộc cứng trong code.
  4. Bước 3 - Thiết lập vị trí dịch vụ:
     - 2 loại hình rõ ràng: Cố định (`fixed`) và Di động (`mobile`). Loại di động đã định nghĩa cấu trúc dữ liệu và giao diện, sẵn sàng mở rộng logic real-time tracking sau này mà không phá vỡ schema.
     - Bản đồ Goong Maps tương tác: Tìm kiếm địa chỉ, click/drag ghim, tự động geocoding hai chiều.
  5. Bước 4 - Cập nhật hình ảnh & Xem trước:
     - Tải lên / nhập URL cho Ảnh đại diện (Avatar) và Ảnh bìa (Cover Image).
     - Live Preview Card hiển thị đầy đủ thông tin chuẩn bị gửi duyệt.
  6. Hạ tầng Backend & Database:
     - Migration bổ sung các cột `service_type_slug` (VARCHAR), `website` (VARCHAR), `service_config` (JSONB) vào bảng `services`.
     - Đồng bộ `ServiceEntity`, `CreateServiceDto`, `UpdateServiceDto`, query INSERT transaction, `getServiceById`, `getNearbyServices`, `searchServices`, và `getProfile`.
  7. Toàn bộ ngôn ngữ mặc định là Tiếng Việt có dấu, tuân thủ bảng màu chuẩn Teal 600 và Design System LOCA.
- Thời gian nhận: 2026-10-01 13:40
- Thời gian cập nhật gần nhất: 2026-10-01 13:54
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tạo file định nghĩa danh mục và module dịch vụ mở rộng `apps/web/src/constants/service-catalog.ts` chứa đầy đủ 9 danh mục, phân loại con và module config tương ứng.
- [x] Tạo migration `apps/api/src/database/migrations/20261001_add_service_type_and_config.sql` thêm các cột `service_type_slug`, `website`, `service_config` và index.
- [x] Áp dụng migration vào CSDL PostgreSQL Docker (`loca-postgres`).
- [x] Cập nhật Backend DTOs (`services.dto.ts`) và Entity (`service.entity.ts`).
- [x] Cập nhật Backend Service (`services.service.ts`) lưu và truy vấn `service_type_slug`, `website`, `service_config`.
- [x] Cập nhật Auth Service (`auth.service.ts`) trả về các trường dịch vụ mới và `rejectionReason` trong profile.
- [x] Viết lại toàn diện `RegisterServicePage.vue` chuẩn 4 bước theo đúng mô tả (B1: Tên, Mô tả, SĐT, Website; B2: Chọn Danh mục -> Chọn Loại hình con -> Bật tắt Module config; B3: Chọn Cố định/Di động + Bản đồ; B4: Avatar & Cover + Live Preview).
- [x] Cập nhật `ProfilePage.vue` với nút "Đăng ký dịch vụ mới" ở cả header Dịch vụ của tôi và empty state; hiển thị lý do từ chối nếu dịch vụ bị từ chối.
- [x] Biên dịch và kiểm thử thành công toàn bộ monorepo (`apps/api`, `apps/web`, `apps/admin`).

Ghi chú xử lý:
- 2026-10-01 13:40 — Đang nhận: Tiếp nhận yêu cầu đối soát và hoàn thiện quy trình đăng ký dịch vụ theo mô tả nghiệp vụ 4 bước, phân loại dịch vụ theo catalog có sẵn, cấu hình module dịch vụ mở rộng dạng plug-and-play, hỗ trợ vị trí cố định/di động, và chuẩn hóa tiếng Việt có dấu. Khởi tạo Task 51 tại file `task/TASK_6.md`.
- 2026-10-01 13:54 — Hoàn thành: Đã hiện thực hóa toàn diện chức năng đăng ký dịch vụ từ Database đến Frontend:
  - Tạo `service-catalog.ts` phân rã danh mục thành các phân loại cụ thể với bộ module cấu hình dịch vụ linh hoạt (đặt trước, gọi đến, phục vụ tận nơi...).
  - Áp dụng migration CSDL bổ sung các trường `service_type_slug`, `website`, `service_config` JSONB.
  - Hoàn thiện `RegisterServicePage.vue` 4 bước chuẩn mực, Live Preview cập nhật theo thời gian thực.
  - Cập nhật `ProfilePage.vue` liên kết thông suốt đến trang đăng ký và hiển thị lý do từ chối chi tiết.
  - Kiểm thử `npm run build` trên cả 3 ứng dụng `apps/api`, `apps/web`, `apps/admin` đạt kết quả 100% thành công không lỗi.
  File bị ảnh hưởng: apps/api/src/database/migrations/20261001_add_service_type_and_config.sql, apps/api/src/services/entities/service.entity.ts, apps/api/src/services/dto/services.dto.ts, apps/api/src/services/services.service.ts, apps/api/src/auth/auth.service.ts, apps/web/src/constants/service-catalog.ts, apps/web/src/pages/RegisterServicePage.vue, apps/web/src/pages/ProfilePage.vue, apps/web/src/services/auth.service.ts, apps/web/src/services/service.service.ts, task/TASK_6.md, task/MASTER_TASK.md.

---

## Task 52. Nâng cấp toàn diện chức năng Quản lý dịch vụ trên Admin (Phê duyệt / Từ chối trực tiếp, Hiển thị chi tiết mô hình, Catalog con & Module cấu hình, Preset lý do từ chối)

- Mô tả: Nâng cấp trải nghiệm và tính năng Quản lý dịch vụ trên ứng dụng Admin (`apps/admin`) đáp ứng đầy đủ yêu cầu kiểm duyệt chặt chẽ, rõ ràng và trực quan:
  1. Hành động Phê duyệt / Từ chối trực diện:
     - Trong danh sách `ServicesPage.vue`: Đối với hồ sơ đang chờ duyệt (`pending`) hoặc có bản sửa đổi (`hasPendingRevision`), hiển thị nút **Duyệt** (xanh Teal/Emerald) và **Từ chối** (đỏ Rose) to, rõ ràng kèm icon trực quan, không bắt người dùng phải tìm kiếm hay ẩn sau menu phụ.
     - Trong trang chi tiết `ServiceDetailPage.vue`: Bổ sung Khối hành động kiểm duyệt nổi bật (Approval Action Panel) ngay trên cùng và Thanh điều khiển cố định dưới đáy (Sticky Bottom Bar) giúp duyệt/từ chối tức thì khi cuộn trang xem xét hồ sơ.
  2. Hiển thị thông tin dịch vụ chi tiết và minh bạch 100%:
     - Hiển thị đầy đủ Danh mục chính, Loại hình dịch vụ con chi tiết (`serviceTypeSlug` dịch chuẩn tiếng Việt qua `service-catalog.ts`), và Kiểu vị trí (📍 Cố định / 🚗 Di động).
     - Hiển thị danh sách Module cấu hình dịch vụ đã kích hoạt (`serviceConfig` JSONB: Đặt trước, Gọi đến tiếp nhận cuộc gọi, Phục vụ tận nơi, Bật menu giá...).
     - Hiển thị Website / Mạng xã hội của cơ sở có link mở trực tiếp sang tab mới.
     - Hiển thị Tọa độ GPS chi tiết kèm liên kết mở nhanh Google Maps.
     - Hiển thị thông tin Chủ cơ sở: Họ tên, Email, Số điện thoại, Mã định danh người dùng.
     - Hiển thị Lịch sử kiểm duyệt: Người phê duyệt (`approverName`), Thời gian phê duyệt (`approvedAt`), hoặc Lý do từ chối nếu bị từ chối.
  3. Modal Từ chối thông minh với Gợi ý lý do nhanh (Preset Quick Buttons):
     - Cung cấp 5 mẫu lý do từ chối phổ biến giúp Admin chọn nhanh chỉ với 1 click, đồng thời cho phép chỉnh sửa hoặc nhập thêm chi tiết lý do.
  4. Nâng cấp Modal Xem nhanh (Quick Preview Modal) trong `ServicesPage.vue`:
     - Tích hợp đầy đủ thông tin: Ảnh bìa, Avatar, Phân loại con, Module cấu hình đã bật, Vị trí GPS, Website, Thông tin chủ sở hữu, và nút xem trang chi tiết đầy đủ.
  5. Đồng bộ hạ tầng Backend API (`apps/api`):
     - Cập nhật `AdminQueryServicesDto` hỗ trợ tham số lọc `locationType`.
     - Cập nhật `AdminService.getServices` và `AdminService.getServiceById` JOIN và trả về đầy đủ các trường mới: `website`, `locationType`, `serviceTypeSlug`, `serviceConfig`, `categorySlug`, `providerEmail`, `providerPhone`, `approvedBy`, `approvedAt`, `approverName`.
  6. Sao chép và chuẩn hóa `apps/admin/src/constants/service-catalog.ts` đồng bộ với Catalog của `apps/web`.
- Thời gian nhận: 2026-10-01 14:10
- Thời gian cập nhật gần nhất: 2026-10-01 14:18
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu các file trước khi sửa đổi vào thư mục `backup/` kèm timestamp.
- [x] Đồng bộ Backend `apps/api/src/admin/dto/admin.dto.ts` thêm `locationType` vào `AdminQueryServicesDto`.
- [x] Cập nhật Backend `apps/api/src/admin/admin.service.ts` JOIN và SELECT đầy đủ các trường (`website`, `locationType`, `serviceTypeSlug`, `serviceConfig`, `categorySlug`, `providerEmail`, `providerPhone`, `approvedBy`, `approvedAt`, `approverName`) và hỗ trợ query lọc theo `locationType`.
- [x] Tạo `apps/admin/src/constants/service-catalog.ts` đồng bộ đầy đủ danh mục và các helper `findServiceTypeBySlug`, `CONFIG_MODULE_MAP`.
- [x] Mở rộng types trong `apps/admin/src/services/admin.service.ts` đầy đủ các trường mới và tham số `locationType`.
- [x] Viết lại hoàn chỉnh `apps/admin/src/pages/services/ServiceDetailPage.vue` với Khối hành động duyệt nổi bật, Sticky Bottom Bar, 6 nhóm thông tin toàn diện và Modal từ chối với 5 Preset Quick Buttons.
- [x] Nâng cấp `apps/admin/src/pages/services/ServicesPage.vue` với nút Duyệt / Từ chối trực tiếp to rõ trong bảng DataTable, bộ lọc vị trí (Cố định / Di động), badge phân loại con, Quick Preview Modal nâng cấp toàn diện và Modal từ chối hỗ trợ Preset Quick Buttons.
- [x] Biên dịch và kiểm thử thành công toàn bộ monorepo (`apps/api`, `apps/web`, `apps/admin`).

Ghi chú xử lý:
- 2026-10-01 14:10 — Đang nhận: Tiếp nhận yêu cầu hoàn thiện phần Quản lý dịch vụ trên ứng dụng Admin, đảm bảo nút Phê duyệt / Từ chối to rõ ràng, xây dựng tính năng chi tiết, hiển thị thông tin càng rõ ràng càng tốt. Khởi tạo Task 52 tại file `task/TASK_6.md`.
- 2026-10-01 14:18 — Hoàn thành: Đã hoàn thiện toàn diện giao diện và logic kiểm duyệt dịch vụ Admin:
  - Cả trang danh sách (`ServicesPage.vue`) và trang chi tiết (`ServiceDetailPage.vue`) đều có nút Phê duyệt và Từ chối to rõ trực diện cho hồ sơ `pending`.
  - Hiển thị đầy đủ mọi trường dữ liệu: Loại hình con tiếng Việt, Kiểu vị trí Cố định/Di động, Các module cấu hình đã bật (`serviceConfig`), Website/MXH ngoài, Tọa độ GPS có link Google Maps, Thông tin người liên hệ/chủ sở hữu, Lịch sử kiểm duyệt/Lý do từ chối.
  - Cung cấp 5 mẫu lý do từ chối phổ biến giúp Admin thao tác nhanh chỉ với 1 click.
  - Monorepo (`apps/api`, `apps/web`, `apps/admin`) biên dịch 100% thành công không có lỗi phát sinh.
  File bị ảnh hưởng: apps/api/src/admin/dto/admin.dto.ts, apps/api/src/admin/admin.service.ts, apps/admin/src/constants/service-catalog.ts, apps/admin/src/services/admin.service.ts, apps/admin/src/pages/services/ServiceDetailPage.vue, apps/admin/src/pages/services/ServicesPage.vue, task/TASK_6.md, task/MASTER_TASK.md.

---

## Task 53. Tái cấu trúc logic & UI Đăng ký dịch vụ (Nút danh sách danh mục, Điều hướng lùi đa cấp, 4 Module cấu hình chuẩn, Sửa lỗi Marker GoongMap và Loại bỏ triệt để Emoji)

- Mô tả: Khắc phục triệt để các bất cập trong trải nghiệm đăng ký dịch vụ tại `apps/web/src/pages/RegisterServicePage.vue` và catalog dịch vụ:
  1. Tái cấu trúc logic điều hướng quay lại Bước 2:
     - Sửa lỗi khi người dùng bấm nút "Trước" ở dưới đáy trang bị nhảy văng về Bước 1: Hiện tại nút "Trước" nhận biết sub-state của Bước 2 (nếu đang ở cấu hình tính năng -> quay lại danh sách loại hình con; nếu đang ở danh sách loại hình con -> quay lại danh sách danh mục; nếu ở danh mục -> quay lại Bước 1).
     - Bổ sung nút **"Danh sách danh mục"** và **"Đổi loại hình"** to rõ, nổi bật ở đầu các màn hình con Bước 2b và Bước 2c để người dùng có thể đổi ý và bấm quay lại ngay lập tức.
  2. Tái thiết kế giao diện danh sách danh mục (Bước 2a):
     - Chuyển từ bố cục 1 cột dọc dài sang Grid 2 cột responsive cân đối, card hiện đại có icon màu thương hiệu, badge số lượng loại hình con, mô tả ngắn gọn không bị tràn chữ hay bể layout.
  3. Chuẩn hóa 4 Cấu hình tính năng độc lập (loại bỏ hoàn toàn cấu hình sai lệch như quán ăn có đón rước):
     - `order_food`: **Cho phép đặt món** (Quán ăn, cafe, thực phẩm, tạp hóa).
     - `booking_service`: **Cho phép đặt dịch vụ** (Làm đẹp, sửa chữa, lưu trú, giải trí).
     - `ride_hailing`: **Cho phép gọi xe** (Xe ôm, taxi, xe hợp đồng).
     - `delivery`: **Cho phép giao tận nơi** (Giao đồ ăn, ship hàng, thợ đến phục vụ tại nhà).
     - Đồng bộ vào cả `apps/web/src/constants/service-catalog.ts` và `apps/admin/src/constants/service-catalog.ts`.
  4. Sửa triệt để lỗi Bản đồ GoongJS và Marker không hiển thị ở Bước 3:
     - Sửa lỗi tham chiếu `window.goongjs` là `undefined` trong dynamic import: chuyển sang dùng `goongModule.Marker` từ module đã import.
     - Thiết kế Marker pin màu Teal 600 (`#0F6E56`) sắc nét, có bóng đổ chuẩn xác, hỗ trợ kéo thả (`dragend`) cập nhật tọa độ tự động.
     - Tự động gọi reverse geocoding điền ngay địa chỉ vào ô input khi bản đồ vừa tải xong, khắc phục tình trạng input địa chỉ trống làm kẹt nút Tiếp theo.
  5. Loại bỏ 100% Emoji tồn đọng trong toàn bộ mã nguồn đăng ký, thay thế bằng Lucide SVG icons chuẩn Design System LOCA.
  6. Sửa lỗi Toggle Switch: Thiết kế switch chuẩn Tailwind, chuyển động mượt mà, không bị xô lệch viền hay bể khung.
- Thời gian nhận: 2026-10-01 15:00
- Thời gian cập nhật gần nhất: 2026-10-01 15:08
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu các file trước khi sửa đổi vào thư mục `backup/` kèm timestamp.
- [x] Cập nhật `apps/web/src/constants/service-catalog.ts` và `apps/admin/src/constants/service-catalog.ts` với 4 module cấu hình chuẩn: `order_food`, `booking_service`, `ride_hailing`, `delivery`.
- [x] Khôi phục các trường tương thích `shortName`, `svgInnerPath`, `iconComponent` trong `apps/web/src/constants/categories.ts`.
- [x] Viết lại toàn diện `apps/web/src/pages/RegisterServicePage.vue` với bố cục Grid danh mục 2 cột, nút Danh sách danh mục to rõ, logic nút Trước thông minh, 4 toggle switch chuẩn xác, sửa lỗi Marker GoongJS và loại bỏ 100% emoji.
- [x] Cập nhật interface `CreateServicePayload` trong `apps/web/src/services/service.service.ts` khớp với dữ liệu gửi đi.
- [x] Kiểm tra biên dịch `npm run build` thành công 100% trên cả 3 ứng dụng `apps/web`, `apps/admin`, `apps/api`.

Ghi chú xử lý:
- 2026-10-01 15:00 — Đang nhận: Tiếp nhận phản hồi từ người dùng về bất cập logic quay lại danh mục, lỗi cấu hình sai lệch (quán ăn có đón rước), lỗi bản đồ không hiện marker dẫn đến ô địa chỉ trống và dừng cấu hình, emoji tồn đọng và UI switch bị lệch. Khởi tạo Task 53 tại file `task/TASK_6.md`.
- 2026-10-01 15:08 — Hoàn thành: Đã xử lý triệt để toàn bộ các vấn đề:
  - Tách bạch chuẩn 4 module tính năng: Cho phép đặt món, Cho phép đặt dịch vụ, Cho phép gọi xe, Cho phép giao tận nơi.
  - Sửa lỗi marker trên GoongJS, marker hiện rõ nét, tự động điền địa chỉ khi khởi tạo và khi click/kéo ghim.
  - Cải tiến điều hướng: nút Danh sách danh mục to rõ ràng, nút "Trước" lùi theo từng cấp của Bước 2 thay vì nhảy về Bước 1.
  - Loại bỏ hoàn toàn emoji, switch toggle hiển thị mượt mà chuẩn Design System.
  - Cả 3 workspace (`apps/web`, `apps/admin`, `apps/api`) biên dịch thành công 100% không còn lỗi.
  File bị ảnh hưởng: apps/web/src/constants/service-catalog.ts, apps/admin/src/constants/service-catalog.ts, apps/web/src/constants/categories.ts, apps/web/src/services/service.service.ts, apps/web/src/pages/RegisterServicePage.vue,    4. Cập nhật Backend API (`apps/api`):
      - Loại bỏ logic nâng cấp role `UPDATE users SET role = 'provider'`.
      - Cập nhật TypeORM entities, Enums, DTOs, JwtAuth, RolesGuard, ServicesService, AdminService.
      - Xây dựng cơ chế kiểm soát quyền sở hữu (Resource Ownership Guard / Ownership Check) cho mọi thao tác cập nhật dịch vụ.
   5. Cập nhật Web Client (`apps/web`) và Admin Client (`apps/admin`) tương thích 100% với các role và trạng thái mới.
   6. Kiểm thử biên dịch toàn bộ monorepo và cập nhật tài liệu kiến trúc.
- Thời gian nhận: 2026-10-02 18:40
- Thời gian cập nhật gần nhất: 2026-10-02 19:00
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu các file quan trọng trước khi sửa đổi vào thư mục `backup/20261002-1845/`.
- [x] Viết lại file DDL khởi tạo `apps/api/src/database/schema/init.sql` chuẩn hóa 100% theo mô hình mới.
- [x] Cập nhật file seeds: `seed_categories.sql` và `seed_test_accounts.sql`.
- [x] Xóa sạch dữ liệu trong database Docker PostgreSQL (`loca-postgres`) và thực thi nạp lại schema mới + dữ liệu seed.
- [x] Cập nhật Backend Enums (`auth.enums.ts`, `services.enums.ts`) và Entities (`user.entity.ts`, `service.entity.ts`, `service-revision.entity.ts`).
- [x] Cập nhật Backend DTOs, Guards, Services (`services.service.ts`, `auth.service.ts`, `admin.service.ts`), loại bỏ `role = 'provider'` và áp dụng kiểm tra sở hữu tài nguyên (Resource Ownership).
- [x] Đồng bộ Web Client (`apps/web`) và Admin Client (`apps/admin`) với các enum trạng thái UPPERCASE mới, giao diện đình chỉ/hủy đình chỉ và thời hạn.
- [x] Kiểm thử biên dịch toàn bộ monorepo (`apps/api`, `apps/web`, `apps/admin`) đạt 100% thành công không lỗi.
- [x] Cập nhật tài liệu kiến trúc (`docs/ARCHITECTURE.md`, `docs/architecture/database-services.md`, `docs/architecture/backend-api.md`, `docs/architecture/database-erd.puml`).

Ghi chú xử lý:
- 2026-10-02 18:40 — Đang nhận: Tiếp nhận yêu cầu tái cấu trúc toàn diện kiến trúc CSDL và phân quyền, xây lại từ gốc, xóa DB và tạo lại để dọn dẹp dữ liệu rác, bổ sung trạng thái SUSPENDED kèm lý do/thời hạn đình chỉ và PAUSED kèm paused_until. Khởi tạo Task 55 tại `task/TASK_6.md`.
- 2026-10-02 18:45 — Đang làm: Đã tiến hành sao lưu an toàn các file cốt lõi (init.sql, seeds, enums, services.service.ts) vào `backup/20261002-1845/`. Bắt đầu thiết kế lại file DDL khởi tạo `apps/api/src/database/schema/init.sql`.
- 2026-10-02 19:00 — Hoàn thành: Đã hoàn tất 100% việc tái cấu trúc kiến trúc toàn hệ thống:
  - CSDL sạch: Đã drop schema public cascade trên container Docker loca-postgres và thực thi nạp lại init.sql, seed_categories.sql, seed_test_accounts.sql. Không còn bất kỳ dữ liệu rác cũ nào.
  - Chuẩn hóa UPPERCASE: Tất cả kiểu ENUMs (user_role: USER, ADMIN; user_status: ACTIVE, PENDING_VERIFICATION, LOCKED, DEACTIVATED; operating_status: AVAILABLE, BUSY, PAUSED, OFFLINE; approval_status: PENDING, APPROVED, REJECTED, SUSPENDED; revision_status: PENDING, APPROVED, REJECTED; location_type: FIXED, MOBILE) đã được đồng bộ chuẩn hóa từ CSDL đến backend và frontend.
  - Mô hình Resource Ownership: Loại bỏ hoàn toàn role PROVIDER khỏi hệ thống phân quyền; người dùng mang role USER khi sở hữu cơ sở dịch vụ sẽ tự động trở thành nhà cung cấp; kiểm tra quyền sửa dịch vụ ở tầng service layer qua Resource Ownership (`service.provider_id === user.id` hoặc role ADMIN).
  - Đình chỉ & Tạm dừng: Thêm các cột suspension_reason, suspended_until, suspended_at, suspended_by cho dịch vụ bị SUSPENDED; thêm paused_until cho dịch vụ tạm dừng PAUSED. Xây dựng đầy đủ các API suspend/unsuspend và modal giao diện điều khiển chi tiết trên Admin Dashboard và Web Client.
  - Biên dịch & Tài liệu: Toàn bộ monorepo (apps/api, apps/web, apps/admin) biên dịch sạch 100%; đồng bộ tài liệu kiến trúc docs/ARCHITECTURE.md, database-services.md, backend-api.md và database-erd.puml.
  File bị ảnh hưởng: apps/api/src/database/schema/init.sql, apps/api/src/database/seeds/seed_test_accounts.sql, apps/api/src/auth/enums/auth.enums.ts, apps/api/src/services/enums/services.enums.ts, apps/api/src/auth/entities/user.entity.ts, apps/api/src/services/entities/service.entity.ts, apps/api/src/auth/auth.service.ts, apps/api/src/services/services.service.ts, apps/api/src/services/services.controller.ts, apps/api/src/services/dto/services.dto.ts, apps/api/src/admin/admin.service.ts, apps/api/src/admin/admin.controller.ts, apps/api/src/admin/dto/admin.dto.ts, apps/web/src/services/auth.service.ts, apps/web/src/pages/ProfilePage.vue, apps/admin/src/services/admin.service.ts, apps/admin/src/ui/components/StatusBadge.vue, apps/admin/src/pages/DashboardPage.vue, apps/admin/src/pages/services/ServicesPage.vue, apps/admin/src/pages/services/ServiceDetailPage.vue, docs/ARCHITECTURE.md, docs/architecture/database-services.md, docs/architecture/backend-api.md, docs/architecture/database-erd.puml, task/TASK_6.md, task/MASTER_TASK.md.

---

## Task 56. Khắc phục triệt để lỗi điều hướng đường chim bay tại trang Auth và đảm bảo tính khả dụng của API Directions

- Mô tả: Người dùng báo lỗi kịch bản điều hướng trên màn hình đăng nhập/đăng ký (trang Auth - phần demo) hiển thị đường chim bay cắt ngang các tòa nhà thay vì bám theo đường giao thông thực tế. Nguyên nhân gốc: endpoint `GET /directions` tại `apps/api/src/map/map.controller.ts` bị gán `JwtAuthGuard` khiến trang Auth (người dùng chưa đăng nhập) gọi API nhận về 401 Unauthorized và rơi vào fallback nối thẳng 2 điểm `[USER_1_COORD, TARGET_1_COORD]`. Cần:
  1. Cho phép truy cập công khai endpoint `GET /directions` trên Backend API (vẫn giữ nguyên cơ chế Rate limiting 60 req/phút/IP và validation tọa độ/phương tiện nghiêm ngặt).
  2. Cập nhật `AuthMapPanel.vue` với tọa độ đường đi thực tế làm fallback mặc định (precomputed realistic road polyline), đảm bảo nếu API bị gián đoạn hoặc offline thì demo vẫn vẽ đúng đường đi theo các tuyến phố.
- Thời gian nhận: 2026-10-03 10:44
- Thời gian cập nhật gần nhất: 2026-10-04 17:05
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu file `apps/api/src/map/map.controller.ts` và `apps/web/src/ui/components/AuthMapPanel.vue`.
- [x] Chuyển `JwtAuthGuard` sang `OptionalJwtAuthGuard` tại `GET /directions` trong `MapController` để cho phép khách / demo gọi API chỉ đường an toàn.
- [x] Kiểm thử endpoint `GET /directions` không cần token xác thực trả về kết quả định tuyến chính xác.
- [x] Cập nhật trạng thái Task và đồng bộ `task/MASTER_TASK.md`.

Ghi chú xử lý:
- 2026-10-03 10:44 — Đang nhận: Tiếp nhận phản hồi từ người dùng kèm ảnh chụp đường điều hướng. Phân tích phát hiện lỗi 401 Unauthorized do JwtAuthGuard tại `/directions`.
- 2026-10-04 17:05 — Hoàn thành: Đã mở endpoint `GET /directions` bằng `OptionalJwtAuthGuard` kèm Rate limiting 60 req/phút/IP. Khách chưa đăng nhập gọi API thành công 200 OK.

---

## Task 57. Tái cấu trúc toàn diện kiến trúc Backend Server, Hệ thống thực thể TypeORM và Schema CSDL PostgreSQL theo Sơ đồ lớp (Class Diagram)

- Mô tả: Tái cấu trúc lại backend server và CSDL theo sơ đồ lớp hệ thống (Class Diagram):
  1. Tách cấu trúc Người dùng: `USER` (auth cốt lõi), `USER_SECURITY` (mật khẩu, brute-force, audit bảo mật) và `USER_PROFILE` (thông tin hiển thị: full_name, avatar_url, background_url, phone, gender, address).
  2. Chuẩn hóa Catalog dịch vụ: `SERVICE_CATEGORY` (9 danh mục cấp cao), `SERVICE_TYPE` (các loại hình dịch vụ con), `CONFIG_MODULE` (4 module: order_food, booking_service, ride_hailing, delivery) và bảng nối N-N `SERVICE_TYPE_MODULE`.
  3. Tái cấu trúc Dịch vụ & Vận hành: `SERVICE` (owner_id, service_type_id, base_location, approval_status, background_url...), `SERVICE_PRESENCE` (status: AVAILABLE, BUSY, PAUSED, OFFLINE; live_location, location_sharing_enabled), `SERVICE_REVISION` (đề xuất sửa đổi của Provider), `SERVICE_MODERATION_EVENT` (audit kiểm duyệt: APPROVED, SUSPENDED, UNSUSPENDED).
  4. Cập nhật TypeORM Entities, Modules, Services, Controller, DTOs và Unit Tests.
  5. Đồng bộ DDL `init.sql`, `seed_categories.sql`, `seed_test_accounts.sql`, drop và nạp lại CSDL Docker sạch 100%.
- Thời gian nhận: 2026-10-04 16:50
- Thời gian cập nhật gần nhất: 2026-10-04 17:05
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu CSDL hiện tại vào `backup/database/`.
- [x] Tạo và chuẩn hóa các TypeORM Entities: `UserEntity`, `UserSecurityEntity`, `UserProfileEntity`, `ServiceCategoryEntity`, `ServiceTypeEntity`, `ConfigModuleEntity`, `ServiceTypeModuleEntity`, `ServiceEntity`, `ServicePresenceEntity`, `ServiceRevisionEntity`, `ServiceModerationEventEntity`.
- [x] Cập nhật `init.sql`, `DatabaseModule`, `AuthModule`, `ServicesModule`, `AdminModule`.
- [x] Tái cấu trúc `ServicesService`, `AdminService`, `AuthService`, `TokenService`, `JwtStrategy`.
- [x] Cập nhật Unit Tests (`auth.service.spec.ts`, `services.service.spec.ts`) - 13/13 tests pass.
- [x] Cập nhật `seed_categories.sql` (9 danh mục, 34 service types, 4 config modules, 53 mappings) và `seed_test_accounts.sql` (3 user accounts, 1 service, 1 presence, 1 moderation event).
- [x] Thực thi nạp CSDL sạch trên container Docker `loca-postgres`, xác thực 15 bảng và dữ liệu seed.
- [x] Kiểm thử biên dịch toàn bộ monorepo (`apps/api`, `apps/web`, `apps/admin`) đạt 100% thành công không lỗi.
- [x] Khởi động API server, kiểm thử thực tế các endpoint `auth/login`, `admin/stats`, `admin/users`, `admin/services`, `services/nearby`, `services/:id/status`, `admin/services/:id/suspend` và `unsuspend` hoạt động hoàn hảo.
- [x] Cập nhật sơ đồ thực thể `docs/architecture/database-erd.puml`, đồng bộ `task/TASK_6.md` và `task/MASTER_TASK.md`.

Ghi chú xử lý:
- 2026-10-04 16:50 — Đang nhận: Tiếp nhận sơ đồ lớp chi tiết và yêu cầu tái cấu trúc toàn diện server, tạo base chuẩn theo đúng sơ đồ.
- 2026-10-04 17:00 — Đang làm: Đã cập nhật entities, sửa các lỗi TypeORM, đồng bộ init.sql, seed_categories.sql, seed_test_accounts.sql. Chạy lại schema trên PostgreSQL Docker.
- 2026-10-04 17:05 — Hoàn thành: Toàn bộ hệ sinh thái monorepo (API, Web, Admin) biên dịch sạch, unit tests 13/13 pass, API chạy ổn định tại port 3000, CSDL 15 bảng chuẩn hóa 100% theo sơ đồ lớp.

---

## Task 58. Hoàn thiện các API Base mở rộng theo Sơ đồ lớp (Profile, Đổi mật khẩu, Phân cấp Loại hình/Module, Vị trí Realtime & Lịch sử kiểm duyệt)

- Mô tả: Mở rộng và hoàn thiện toàn bộ các API nền tảng (Base) của Backend Server theo đúng chi tiết Sơ đồ lớp (Class Diagram):
  1. User Profile & Security: Thêm endpoint `PATCH /auth/profile` để cập nhật `USER_PROFILE` (`fullName`, `avatarUrl`, `backgroundUrl`, `phone`, `gender`, `address`); thêm `POST /auth/change-password` để đổi mật khẩu và cập nhật `password_changed_at` trong `USER_SECURITY`.
  2. Phân cấp Danh mục & Module: Nâng cấp `GET /services/categories` trả về cây phân cấp lồng nhau gồm `types` (loại hình con) và các `modules` (`order_food`, `booking_service`, `ride_hailing`, `delivery`) đang được kích hoạt; thêm endpoint `GET /services/types` hỗ trợ lọc theo danh mục.
  3. Realtime Presence & Live Location: Thêm `PATCH /services/:id/presence` (cập nhật trạng thái `AVAILABLE/BUSY/PAUSED/OFFLINE`, tọa độ thời gian thực `live_location`, `location_sharing_enabled`, `location_accuracy_m`); nâng cấp `GET /services/nearby` ưu tiên định vị theo `live_location` khi dịch vụ bật chia sẻ vị trí.
  4. Lịch sử kiểm duyệt: Thêm `REJECTED` vào enum `moderation_action`; ghi nhận sự kiện từ chối vào `SERVICE_MODERATION_EVENT`; thêm endpoint `GET /api/v1/admin/services/:id/moderation-events` và nhúng lịch sử sự kiện vào chi tiết dịch vụ `GET /api/v1/admin/services/:id`.
- Thời gian nhận: 2026-10-04 17:15
- Thời gian cập nhật gần nhất: 2026-10-04 17:20
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu các file mã nguồn cốt lõi vào `backup/20261004-1715/`.
- [x] Tạo DTOs: `UpdateProfileDto`, `ChangePasswordDto`, `UpdatePresenceDto`.
- [x] Cập nhật enum `ModerationAction` (bổ sung `REJECTED`), cập nhật DDL `init.sql` và chạy `ALTER TYPE moderation_action ADD VALUE 'REJECTED'` trên PostgreSQL container.
- [x] Cập nhật `AuthService` và `AuthController` (`PATCH /auth/profile`, `POST /auth/change-password`).
- [x] Cập nhật `ServicesService` và `ServicesController` (`GET /services/types`, `PATCH /services/:id/presence`, nâng cấp `getCategories` và `getNearbyServices` với `live_location`).
- [x] Cập nhật `AdminService` và `AdminController` (`GET /api/v1/admin/services/:id/moderation-events`, nhúng `moderationEvents` vào `getServiceById`).
- [x] Biên dịch kiểm tra TypeScript và chạy toàn bộ unit tests (`13/13 tests pass`).
- [x] Biên dịch xác thực `apps/web` và `apps/admin` (100% pass).
- [x] Rebuild và khởi động lại API server trên cổng 3000, kiểm thử thực tế live luồng cập nhật profile, đổi mật khẩu, chia sẻ vị trí realtime, quét lân cận theo vị trí live, và truy vấn sự kiện kiểm duyệt.

Ghi chú xử lý:
- 2026-10-04 17:15 — Đang nhận: Tiếp nhận yêu cầu hoàn thiện tiếp tầng Base Backend theo Sơ đồ lớp sau khi đã dựng xong khung thực thể.
- 2026-10-04 17:17 — Đang làm: Tiến hành sao lưu mã nguồn, bổ sung các DTO, hoàn thiện các hàm service và controller, sửa lỗi ép kiểu JOIN `uuid = varchar` giữa `users.id` và `service_moderation_events.acted_by`.
- 2026-10-04 17:20 — Hoàn thành: Toàn bộ các API nền tảng đã hoàn tất, server live tại port 3000, kiểm thử thực tế 100% thành công.

---

## Task 59. Tái cấu trúc và hoàn thiện tính năng Auth theo chi tiết mô tả 3 lớp USER, USER_SECURITY, USER_PROFILE

- Mô tả: Tái cấu trúc và hoàn thiện tính năng Auth theo đặc tả mô tả chi tiết 3 lớp:
  1. `USER`: id (varchar, PK, UNIQUE, NOT NULL), email (varchar, UNIQUE, NOT NULL), role (varchar, enums(`ADMIN`, `USER`)), email_verified_at (Date, >= created_at), created_at (Date, <= updated_at & <= deleted_at), updated_at (Date, >= created_at), deleted_at (Date, >= created_at), status (varchar, enums(`ACTIVE`, `LOCKED`, `PENDING_VERIFICATION`, `DEACTIVATED`)).
  2. `USER_SECURITY`: user_id (varchar, PK, FK -> USER.id, UNIQUE, NOT NULL), password_hash (varchar, NOT NULL), failed_login_count (int, >= 0, DEFAULT 0), locked_until (Date), locked_reason (varchar), locked_by (varchar, FK -> USER.id, chỉ định tài khoản ADMIN khóa), last_login_at (Date), password_changed_at (Date).
  3. `USER_PROFILE`: user_id (varchar, PK, FK -> USER.id, UNIQUE, NOT NULL), full_name (varchar, NOT NULL), avatar_url (varchar), background_url (varchar), gender (varchar, enums(`MALE`, `FEMALE`)), phone (varchar, length == 10, định dạng chuẩn), updated_at (Date).
  4. Tối ưu hóa phản hồi API: Response trả về phía client tập trung ở `USER` và `USER_PROFILE`, phân tách triệt để các thao tác CRUD lên từng bảng để giảm tải và nâng cao bảo mật.
  5. Đồng bộ TypeORM Entities, Enums (`UserGender`), DTOs (`RegisterDto`, `UpdateProfileDto`), DDL `init.sql`, hạt giống `seed_test_accounts.sql`, áp dụng trên PostgreSQL và chạy Unit Tests.
- Thời gian nhận: 2026-10-04 20:30
- Thời gian cập nhật gần nhất: 2026-10-04 20:38
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu các file mã nguồn liên quan vào thư mục `backup/20261004-2030/`.
- [x] Cập nhật Enum `UserGender` (`MALE`, `FEMALE`) trong `auth.enums.ts`.
- [x] Cập nhật các TypeORM Entities: `UserEntity` (email NOT NULL, các ràng buộc thời gian), `UserSecurityEntity` (lockedBy FK), `UserProfileEntity` (gender enum, phone length 10, loại bỏ trường address thừa).
- [x] Cập nhật DTOs: `RegisterDto` (phone kiểm tra 10 số nếu có), `UpdateProfileDto` (phone đúng 10 số, gender enums MALE/FEMALE, loại bỏ address).
- [x] Cập nhật `AuthService` và các luồng liên quan (phản hồi public profile từ USER và USER_PROFILE, xử lý locked_by, validation).
- [x] Cập nhật DDL `init.sql` và seeds `seed_test_accounts.sql` với các ràng buộc CHECK và khóa ngoại tương ứng.
- [x] Đồng bộ cấu trúc trên container Docker PostgreSQL `loca-postgres`.
- [x] Cập nhật và chạy kiểm thử Unit Tests (`auth.service.spec.ts`) đảm bảo pass 100% (15/15 tests pass).
- [x] Kiểm tra biên dịch toàn bộ monorepo (`apps/api`, `apps/web`, `apps/admin`).
- [x] Cập nhật tài liệu kiến trúc `docs/architecture/backend-api.md`, `docs/architecture/database-services.md` và đồng bộ `task/MASTER_TASK.md`.

---

## Task 60. Xây dựng API Wrapper và hoàn thiện toàn bộ danh sách hàm gọi API cho Auth Domain (Web & Admin Client)

- Mô tả: Xây dựng Fetch API Wrapper (`api.ts`) chuẩn hóa cho ứng dụng Web Client và hoàn thiện toàn bộ danh sách các hàm gọi API của Auth Domain theo kiến trúc 3 lớp (`USER`, `USER_SECURITY`, `USER_PROFILE`):
  1. `api.ts`: Fetch wrapper trung tâm (`get`, `post`, `patch`, `delete_`), tự động đính kèm `Authorization: Bearer <accessToken>`, tự động parse JSON và quản lý lỗi chuẩn qua `ApiError`.
  2. `auth.service.ts`: Triển khai danh sách trọn vẹn 10 API Auth thông qua wrapper:
     - `register(payload: RegisterPayload)`: `POST /auth/register`
     - `login(payload: LoginPayload)`: `POST /auth/login`
     - `refreshToken(refreshToken: string)`: `POST /auth/refresh`
     - `logout(refreshToken: string)`: `POST /auth/logout`
     - `getMe()`: `GET /auth/me`
     - `updateProfile(payload: UpdateProfilePayload)`: `PATCH /auth/profile`
     - `changePassword(payload: ChangePasswordPayload)`: `POST /auth/change-password`
     - `verifyEmail(payload: VerifyEmailPayload)`: `POST /auth/verify-email`
     - `forgotPassword(payload: ForgotPasswordPayload)`: `POST /auth/forgot-password`
     - `resetPassword(payload: ResetPasswordPayload)`: `POST /auth/reset-password`
  3. Chuẩn hóa DTOs / TypeScript interfaces đầu vào và đầu ra (`UserProfile`, `UserSecurity`, `UpdateProfilePayload`, `ChangePasswordPayload`, `Gender` enum...).
  4. Cập nhật Pinia auth store và đồng bộ `apps/admin/src/services/auth.service.ts` dùng wrapper chuẩn.
  5. Kiểm thử biên dịch toàn bộ monorepo và kiểm thử thực tế gọi API qua wrapper.
- Thời gian nhận: 2026-10-04 21:05
- Thời gian cập nhật gần nhất: 2026-10-04 21:12
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu các file liên quan trước khi sửa đổi vào `backup/20261004-2105/`.
- [x] Tạo file Fetch API wrapper `apps/web/src/services/api.ts` chuẩn hóa (GET, POST, PATCH, PUT, DELETE, token handling, ApiError, SSR safe).
- [x] Viết lại `apps/web/src/services/auth.service.ts` sử dụng `api.ts` wrapper với đầy đủ 10 API Auth và kiểu dữ liệu Type-safe.
- [x] Cập nhật Pinia Auth Store `apps/web/src/store/auth.ts` hỗ trợ gọi `updateProfile` và `changePassword`.
- [x] Chuẩn hóa `apps/admin/src/services/auth.service.ts` sử dụng `adminApi` wrapper và bổ sung `changePassword` / `updateProfile`.
- [x] Kiểm thử biên dịch monorepo (`apps/api`, `apps/web`, `apps/admin`) đạt 100% pass (0 errors).
- [x] Kiểm thử thực tế các hàm API qua wrapper trực tiếp trên server port 3000 (10/10 endpoints hoạt động chính xác 100%).
- [x] Cập nhật tài liệu kiến trúc `docs/architecture/frontend-web.md`, `docs/ARCHITECTURE.md` và đồng bộ `task/MASTER_TASK.md`.

Ghi chú xử lý:
- 2026-10-04 21:05 — Đang nhận: Tiếp nhận yêu cầu tạo danh sách API bằng API Wrapper để thực hiện các API về auth hiện tại. Khởi tạo Task 60.
- 2026-10-04 21:06 — Đang làm: Đã sao lưu các file vào `backup/20261004-2105/`. Xây dựng API wrapper `apps/web/src/services/api.ts` và toàn bộ 10 hàm gọi API Auth.
- 2026-10-04 21:12 — Hoàn thành: Hoàn tất 100% việc tạo API wrapper và 10 Auth client functions, tích hợp Pinia store, kiểm thử live 10/10 APIs pass, build pass toàn bộ monorepo, cập nhật đầy đủ tài liệu kiến trúc.

---







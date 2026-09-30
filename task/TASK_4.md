# Danh sách công việc phân đoạn: Task 31 - Task 40

File này lưu trữ chi tiết tiến độ từ Task 31 đến Task 40 trong dự án LOCA, tuân thủ nghiêm ngặt quy trình của skill `kien-truc-va-nhat-ky-cong-viec`.

---

## Task 31. Hoàn thiện giao diện Profile: Đồng bộ theme hệ thống, Avatar hình tròn góc dưới banner, Header tinh giản và Loại bỏ cài đặt bảo mật

- Mô tả: Tinh chỉnh lại trang Profile (`apps/web/src/pages/ProfilePage.vue`) theo phản hồi của người dùng:
  1. Đồng bộ hoàn hảo theme với CSS variables của hệ thống (`--bg-app`, `--bg-surface`, `--bg-surface-subtle`, `--border-subtle`, `--text-main`, `--text-muted`, `--color-primary`).
  2. Bố cục lại phần thông tin cá nhân: Có phần cover banner nhẹ nhàng, Avatar là hình tròn (`rounded-full`) đặt gối lên góc dưới của banner.
  3. Xóa bỏ hoàn toàn khu vực "Cài đặt tài khoản & Bảo mật".
  4. Điều chỉnh thanh Header trên cùng cho đồng bộ, cân đối và hợp lý hơn với phong cách toàn ứng dụng.
- Thời gian nhận: 2026-09-24 17:21
- Thời gian cập nhật gần nhất: 2026-09-24 17:31
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tiếp nhận phản hồi, phân tích các biến theme và yêu cầu avatar góc dưới.
- [x] Ghi nhận Task 31 trong TASK_4.md và đồng bộ MASTER_TASK.md.
- [x] Sao lưu mã nguồn trước khi chỉnh sửa (`backup/apps/web/src/pages/ProfilePage_20260924-1725.vue`).
- [x] Tái cấu trúc ProfilePage.vue với theme tokens chuẩn và avatar tròn góc dưới banner.
- [x] Loại bỏ hoàn toàn khối "Cài đặt tài khoản & Bảo mật".
- [x] Tinh chỉnh thanh Header đồng bộ với thương hiệu LOCA (logo vector chính thức, nút về bản đồ, nút đổi theme, nút đăng xuất).
- [x] Kiểm tra biên dịch TypeScript (`npm run build` trong `apps/web`) thành công 0 lỗi.
- [x] Hoàn tất Task 31 và đồng bộ MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-24 17:21 — Đang nhận: Người dùng yêu cầu đồng bộ theme chuẩn hệ thống, avatar hình tròn đặt ở góc dưới, xóa phần cài đặt tài khoản & bảo mật, và điều chỉnh header hợp lý hơn. Khởi tạo TASK_4.md và Task 31.

---

## Task 32. Xây dựng Module Services: migration service_revisions, entity, luồng approval 2 nhánh, revision workflow và test

- Mô tả: Triển khai toàn bộ module `services` cho Backend NestJS theo yêu cầu nghiệp vụ: (1) Thêm cột `rejection_reason` vào bảng `services`; (2) Tạo bảng mới `service_revisions`; (3) Sửa luồng Provider cập nhật dịch vụ theo 2 nhánh (pending/rejected → cập nhật trực tiếp; approved → tạo revision); (4) Sửa luồng Admin duyệt/từ chối với 3 sub-case; (5) Ghi admin_audit_logs; (6) Migration SQL + Entity TypeORM; (7) Unit test 5 case nghiệp vụ cốt lõi.
- Thời gian nhận: 2026-09-25 12:57
- Thời gian cập nhật gần nhất: 2026-09-25 13:05
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Đọc cấu trúc project, convention TypeORM, test (vitest), guard, decorator hiện có.
- [x] Sao lưu database.module.ts và app.module.ts trước khi sửa.
- [x] Tạo migration SQL: thêm rejection_reason, tạo revision_status enum, bảng service_revisions, index.
- [x] Tạo enums/services.enums.ts cho module services.
- [x] Tạo ServiceEntity (entity/service.entity.ts) ánh xạ bảng services.
- [x] Tạo ServiceRevisionEntity (entity/service-revision.entity.ts) ánh xạ bảng service_revisions.
- [x] Tạo DTOs: UpdateServiceDto, ReviewRevisionDto, ApproveServiceDto.
- [x] Viết ServicesService với đủ 5 phương thức nghiệp vụ.
- [x] Viết ServicesController với đủ các endpoints.
- [x] Tạo ServicesModule và đăng ký vào AppModule + DatabaseModule.
- [x] Viết unit test 9 case (services.service.spec.ts).
- [x] Cập nhật docs/architecture/backend-api.md.
- [x] Đóng task và đồng bộ MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-25 12:57 — Đang nhận: Người dùng yêu cầu xây dựng toàn bộ module services với revision workflow phức tạp. Đã đọc cấu trúc project: ORM là TypeORM, test framework là Vitest, test pattern dùng mock repository trực tiếp (không dùng NestJS Testing). Import paths dùng .js extension (ESM). Convention: entity dùng @Entity/@Column/@PrimaryGeneratedColumn, enum dùng enumName để map PostgreSQL native enum.
- 2026-09-25 13:00 — Đang làm: Đã backup database.module.ts và app.module.ts. Tạo xong: migration SQL (20260925_add_service_revisions.sql), enums, ServiceEntity, ServiceRevisionEntity, DTOs, ServicesService (5 phương thức, transaction-safe), ServicesController (7 endpoints), ServicesModule. Đăng ký vào DatabaseModule và AppModule.
- 2026-09-25 13:05 — Hoàn thành: Build TypeScript 0 lỗi. 13/13 tests pass (9 case mới + 4 case cũ). Migration chạy thành công trên loca_db (ALTER TABLE services ADD COLUMN rejection_reason, CREATE TABLE service_revisions, unique partial index uq_service_revisions_one_pending). Tài liệu backend-api.md được cập nhật.
  File bị ảnh hưởng: apps/api/src/services/* (tất cả file mới), apps/api/src/database/database.module.ts, apps/api/src/app.module.ts, apps/api/src/database/migrations/20260925_add_service_revisions.sql, docs/architecture/backend-api.md.
- 2026-09-24 17:25 — Đã tạo bản sao lưu tại `backup/apps/web/src/pages/ProfilePage_20260924-1725.vue`.
- 2026-09-24 17:26 — Đã tái cấu trúc toàn diện `ProfilePage.vue`:
  + Theme: Thay toàn bộ màu cứng sang các CSS variables hệ thống `--bg-app`, `--bg-surface`, `--bg-surface-subtle`, `--border-subtle`, `--text-main`, `--text-muted`. Thích ứng mượt mà cả Light Mode lẫn Dark Mode.
  + Header: Tái cấu trúc đồng bộ: Logo LOCA vector chính hãng với gradient pin bên trái; bên phải nhóm 3 nút chức năng gọn gàng gồm "Về bản đồ", Toggle Theme Sáng/Tối, và nút "Đăng xuất" đỏ nhạt khi hover.
  + Profile Card: Thiết kế vùng banner tinh tế với họa tiết điểm tọa độ (dot grid); Avatar bo tròn hoàn toàn (`rounded-full`) đặt nổi ở góc dưới của banner gối lên phần thân thẻ (`-mt-12 sm:-mt-14`).
  + Xóa sạch hoàn toàn khối "Cài đặt tài khoản & Bảo mật" theo đúng yêu cầu người dùng.
  + Khối Dịch vụ của tôi: Sử dụng chuẩn biến theme, hiển thị ảnh bìa, badge danh mục, trạng thái hoạt động, địa chỉ, số điện thoại và các nút thao tác phẳng.
- 2026-09-24 17:26 — Kiểm tra biên dịch `npm run build` đạt kết quả tuyệt đối 0 lỗi (Vite build thành công trong 939ms).
- 2026-09-24 17:31 — Hoàn thành Task 31.

---

## Task 33. Khởi tạo apps/admin — Admin Dashboard (Vue 3 + Vite + Tailwind CSS, scaffold routing, layout, trang quản lý)

- Mô tả: Tạo project Vite độc lập cho Admin Dashboard tại `apps/admin`, cùng stack với `apps/web` (Vue 3, Vite 8, Tailwind CSS 4, TypeScript 6, Vue Router 4, Pinia 4, Goong Maps SDK, lucide-vue-next). Scaffold đầy đủ layout sidebar Admin, auth guard role=admin, 4 route chính: /login, /dashboard, /map, /services (với sub-routes), /users (với sub-routes). Tất cả hành động có tác động dữ liệu phải có confirm dialog.
- Thời gian nhận: 2026-09-25 13:15
- Thời gian cập nhật gần nhất: 2026-09-25 13:26
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Kiểm tra convention apps/web (vite.config, package.json, style.css, folder structure, service layer pattern).
- [x] Ghi nhận task vào TASK_4.md và MASTER_TASK.md.
- [x] Tạo package.json, tsconfig.json, vite.config.ts cho apps/admin.
- [x] Tạo .env và index.html.
- [x] Tạo style.css kế thừa design token từ apps/web, bổ sung tông màu Admin (indigo/violet).
- [x] Tạo main.ts, App.vue.
- [x] Tạo AdminLayout.vue (sidebar + topbar + router-view).
- [x] Tạo router/index.ts với auth guard kiểm tra role=admin.
- [x] Tạo stores: auth.ts (admin-specific).
- [x] Tạo services: api.ts (fetch wrapper), auth.service.ts, admin.service.ts.
- [x] Tạo các pages: LoginPage, DashboardPage, MapPage, ServicesPage, ServiceDetailPage, UsersPage, UserDetailPage.
- [x] Tạo các components dùng chung: ConfirmDialog, StatusBadge, DataTable placeholder.
- [x] Cập nhật docs/ARCHITECTURE.md và docs/architecture/ cho admin-web.md.
- [x] Đóng task và đồng bộ MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-25 13:15 — Đang nhận: Người dùng yêu cầu scaffold toàn bộ apps/admin. Đã đọc xong convention của apps/web: stack Vite 8 + Vue 3.5 + Tailwind CSS 4 (@tailwindcss/vite plugin) + TypeScript 6 + Vue Router 4 + Pinia 4. HTTP client dùng native fetch (không axios). Icon: lucide-vue-next. Map: @goongmaps/goong-js. Folder convention: pages/, layouts/, router/, store/, services/, ui/components/, utils/. Style dùng @theme {} và CSS custom properties (--bg-app, --bg-surface, v.v.).
- 2026-09-25 13:26 — Hoàn thành: Build TypeScript 0 lỗi. Vite build thành công trong 535ms. Tất cả chunks code-split đúng. Cấu trúc apps/admin hoàn chỉnh: 3 service files, 1 Pinia store, router với auth guard, AdminLayout (sidebar Indigo), LoginPage (dark Indigo theme), DashboardPage (mock stats), MapPage (Goong + 4 view modes), ServicesPage + ServiceDetailPage (approve/reject confirm), UsersPage + UserDetailPage (lock/unlock confirm), 3 UI components (ConfirmDialog, StatusBadge, DataTable), utils/index.ts. Tài liệu: docs/ARCHITECTURE.md cập nhật (thêm Admin vào diagram + bảng mục lục + lịch sử), docs/architecture/admin-web.md tạo mới.
  File mới: apps/admin/* (toàn bộ 28 file), docs/architecture/admin-web.md. File chỉnh sửa: docs/ARCHITECTURE.md.

---

## Task 34. Tái thiết kế toàn diện UI Admin theo Design System & Phong cách thẩm mỹ apps/web

- Mô tả: Đọc kỹ quy chuẩn skill `thiet-ke-ui-dong-nhat` và phân tích thiết kế thực tế của `apps/web` để tái thiết kế toàn bộ UI của `apps/admin` đạt chuẩn thẩm mỹ cao cấp (premium, WOW effect), nhất quán và chuẩn mực:
  1. Đồng bộ và bổ sung design tokens Admin vào `docs/DESIGN_SYSTEM.md` (Admin Theme: Indigo 600 `#4F46E5`, Violet dark background, elevation, surfaces).
  2. Nâng cấp `style.css` của `apps/admin` (font, token, glassmorphism, transitions, custom scrollbar).
  3. Redesign `AdminLayout.vue`: Sidebar tối tinh xảo phong cách Indigo deep dark (`#0F0D24`), logo vector LOCA Admin, active indicator tinh tế, topbar nổi/glassmorphism mượt mà với Quick Action, breadcrumb, theme toggle, avatar profile.
  4. Redesign `LoginPage.vue`: Form đăng nhập sang trọng, badge bảo mật cao cấp, animation tinh tế, thông tin test account rõ ràng.
  5. Redesign `DashboardPage.vue`: 4 Stat Cards chuẩn mực với icon Indigo/Emerald/Amber/Rose, trend indicator, grid phân bổ dịch vụ & phân bố tài khoản, quick activity list.
  6. Redesign `DataTable.vue` & `StatusBadge.vue`: Table thanh lịch với hover states, pagination tinh tế, empty/loading states, status badges đồng nhất phong cách.
  7. Redesign `ConfirmDialog.vue`: Dialog chuẩn modal design system với icon minh họa theo loại hành động (danger/warning/info), backdrop blur, nút bấm rõ ràng.
  8. Redesign `ServicesPage.vue` & `ServiceDetailPage.vue`: Filter bar linh hoạt, badge revision pending cảnh báo nổi bật, so sánh thay đổi revision, actions duyệt/từ chối an toàn.
  9. Redesign `UsersPage.vue` & `UserDetailPage.vue`: Quản lý người dùng, hiển thị vai trò/trạng thái, nút khóa/mở tài khoản chuẩn ConfirmDialog.
  10. Redesign `MapPage.vue`: Bản đồ Goong quản trị với toolbar điều khiển view modes (heatmap, density, filter), overlay thông tin thống kê không gian.
- Thời gian nhận: 2026-09-25 13:31
- Thời gian cập nhật gần nhất: 2026-09-25 13:39
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Đọc lại skill `thiet-ke-ui-dong-nhat`, phân tích UI `apps/web` và design tokens hiện có.
- [x] Ghi nhận Task 34 vào TASK_4.md và đồng bộ MASTER_TASK.md.
- [x] Cập nhật `docs/DESIGN_SYSTEM.md` bổ sung phần dành riêng cho Admin Dashboard Tokens (Mục 10).
- [x] Sao lưu toàn bộ mã nguồn trước khi chỉnh sửa (`backup/apps/admin_20260925-1334/`).
- [x] Tinh chỉnh `apps/admin/src/style.css` đồng bộ chuẩn CSS Custom Properties, Deep Nightfall Indigo (#0F0D24), glassmorphism, và utility classes.
- [x] Redesign các shared components: `StatusBadge.vue` (indicator dot phát sáng nhẹ, không emoji), `ConfirmDialog.vue` (modal backdrop blur, bo góc 2xl, icon Lucide theo variant), `DataTable.vue` (bảng Enterprise phân trang, empty state Lucide, hover mượt).
- [x] Redesign `AdminLayout.vue`: Sidebar Deep Nightfall, Logo Vector SVG LOCA Admin chính thức, Section headers, active vertical indicator, Frosted Glass Topbar với breadcrumbs, Theme toggle Sáng/Tối, Avatar profile.
- [x] Redesign `LoginPage.vue`: Aura background lighting, Logo Vector SVG, Glassmorphism card, Demo fill account admin 1 chạm.
- [x] Redesign `DashboardPage.vue`: 4 Stat Cards chuẩn mực, 2 thanh phân loại trạng thái dịch vụ và người dùng, danh sách duyệt nhanh hồ sơ khẩn.
- [x] Redesign `ServicesPage.vue` và `ServiceDetailPage.vue`: Quick tabs, Toolbar lọc tìm kiếm, cảnh báo Revision pending nổi bật, duyệt/từ chối an toàn có ConfirmDialog.
- [x] Redesign `UsersPage.vue` và `UserDetailPage.vue`: Role tabs, Avatar tròn gối góc banner tương tự ProfilePage của apps/web, quản lý Khóa/Mở khóa có ConfirmDialog.
- [x] Redesign `MapPage.vue`: Floating toolbar chuyển đổi 4 view modes, widget thống kê không gian trực tiếp, đồng bộ theme sáng tối Goong Maps.
- [x] Kiểm tra biên dịch TypeScript `npm run build` đạt kết quả 0 lỗi trên cả `apps/admin` và `apps/web`.
- [x] Hoàn thành Task 34 và cập nhật MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-25 13:31 — Đang nhận: Người dùng yêu cầu đọc lại skill thiet-ke-ui-dong-nhat và xem UI web để thiết kế lại UI cho admin. Đã kiểm tra skill, xem các tokens và UI web. Tiến hành quy trình redesign có cấu trúc, chuẩn bị cập nhật DESIGN_SYSTEM.md và nâng cấp toàn bộ giao diện apps/admin.
- 2026-09-25 13:39 — Hoàn thành: Đã tái thiết kế toàn bộ 100% giao diện `apps/admin` tuân thủ nghiêm ngặt skill `thiet-ke-ui-dong-nhat` và kế thừa đẳng cấp thẩm mỹ từ `apps/web`. Build TypeScript 0 lỗi (Vite build thành công trong 552ms). `apps/web` vẫn build chuẩn 0 lỗi.
  File bị ảnh hưởng: docs/DESIGN_SYSTEM.md, apps/admin/src/style.css, apps/admin/src/ui/components/*, apps/admin/src/layouts/AdminLayout.vue, apps/admin/src/pages/*, apps/admin/src/services/admin.service.ts.

---

## Task 35. Chuẩn hóa màu sắc Admin theo bộ màu Teal 600 / Coral 400 của apps/web & Tinh giản phong cách tối giản, không màu mè

- Mô tả: Tiếp thu phản hồi của người dùng:
  1. Chuyển đổi toàn bộ màu sắc chủ đạo của `apps/admin` sang bộ màu nền tảng của `apps/web`: Primary Teal 600 (`#0F6E56`), Accent Coral 400 (`#D85A30`), bề mặt trung tính Neutral Slate (`#F8FAFC` / `#0B1120`, `#FFFFFF` / `#1E293B`, `#E2E8F0` / `#334155`).
  2. Tinh giản tối đa phong cách hiển thị: Loại bỏ ánh sáng aura, gradient nhiều màu, hiệu ứng bóng bẩy quá mức. Chuyển sang phong cách Clean, Minimalist, Flat / Clean Borders nhẹ nhàng, chắc chắn, tập trung vào công năng quản trị và trải nghiệm thị giác dịu mắt.
  3. Đồng bộ lại logo vector LOCA chuẩn (gradient Teal 600 với đốm la bàn Coral 400 y hệt web).
  4. Cập nhật `docs/DESIGN_SYSTEM.md`, `style.css`, layout và toàn bộ các trang Admin.
- Thời gian nhận: 2026-09-25 13:55
- Thời gian cập nhật gần nhất: 2026-09-25 13:59
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tiếp nhận phản hồi: Đổi sang bộ màu Teal 600 / Coral 400 của apps/web, tinh giản phong cách không màu mè.
- [x] Ghi nhận Task 35 vào TASK_4.md và đồng bộ MASTER_TASK.md.
- [x] Cập nhật `docs/DESIGN_SYSTEM.md` Mục 10: Quy định Admin dùng chung Color Palette Teal 600 / Coral 400 với apps/web.
- [x] Cập nhật `apps/admin/src/style.css`: Đưa Primary về T---

## Task 36. Thiết lập dữ liệu thực tế hệ thống (Loại bỏ 100% Mock Data, Xây dựng Module Admin API backend thật và Cấu hình 2 tài khoản người dùng: 1 người có dịch vụ, 1 người không có dịch vụ)

- Mô tả: Theo yêu cầu của người dùng:
  1. Loại bỏ toàn bộ mock data trên toàn hệ thống (đặc biệt là `mockStats()` và các hàm dữ liệu giả trong `apps/admin`).
  2. Thiết lập đúng 2 tài khoản người dùng thực tế trên hệ thống (kèm 1 tài khoản Admin để vận hành quản trị):
     - Người dùng 1: `user@loca.vn` (Khách hàng tiêu chuẩn - không có dịch vụ nào).
     - Người dùng 2: `cafe@loca.vn` (Nhà cung cấp dịch vụ - sở hữu đúng 1 dịch vụ thật "Cà Phê Muối Chú Long").
     - Tài khoản Admin: `admin@loca.vn` (Quản trị viên hệ thống).
  3. Xây dựng module Admin API backend thật (`AdminModule` tại `apps/api`) phục vụ toàn bộ các endpoint quản trị:
     - `GET /api/v1/admin/stats` (thống kê số lượng thực tế từ PostgreSQL: users, services theo trạng thái).
     - `GET /api/v1/admin/services` & `GET /api/v1/admin/services/:id` (danh sách & chi tiết dịch vụ thực tế, pagination, filter, search).
     - `POST /api/v1/admin/services/:id/approve` & `POST /api/v1/admin/services/:id/reject` (duyệt / từ chối dịch vụ thật).
     - `GET /api/v1/admin/users` & `GET /api/v1/admin/users/:id` (danh sách & chi tiết người dùng thực tế, pagination, filter, search).
     - `PATCH /api/v1/admin/users/:id/lock` & `PATCH /api/v1/admin/users/:id/unlock` (khóa / mở khóa tài khoản người dùng thật).
  4. Cập nhật `apps/admin/src/services/admin.service.ts` để gọi API thật 100%, xóa bỏ hoàn toàn mock data.
  5. Cập nhật key Goong Map trong `apps/admin/.env` đồng bộ với backend/web.
- Thời gian nhận: 2026-09-25 16:27
- Thời gian cập nhật gần nhất: 2026-09-25 16:39
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tiếp nhận yêu cầu: Thiết lập dữ liệu thật, bỏ hoàn toàn mock data, cấu hình 2 tài khoản user (1 có dịch vụ, 1 không có).
- [x] Sao lưu các file liên quan trước khi sửa đổi (`backup/apps/admin_20260925-1630` và `backup/apps/api_20260925-1630`).
- [x] Chuẩn hóa và làm sạch dữ liệu trong PostgreSQL loca_db (đúng 2 user: user@loca.vn 0 dịch vụ, cafe@loca.vn 1 dịch vụ thật, admin@loca.vn).
- [x] Cập nhật file seed `apps/api/src/database/seeds/seed_test_accounts.sql` phản ánh chuẩn xác dữ liệu thật này.
- [x] Xây dựng `AdminModule`, `AdminController`, `AdminService`, DTOs trong `apps/api` với đầy đủ các endpoint `/api/v1/admin/*` (stats, services, users, lock/unlock, approve/reject).
- [x] Đăng ký `AdminModule` vào `AppModule`.
- [x] Cập nhật `apps/admin/src/services/admin.service.ts`: Xóa bỏ hoàn toàn `mockStats()`, trỏ trực tiếp vào API thật.
- [x] Cập nhật biến môi trường `apps/admin/.env` (MapTiles key đồng bộ).
- [x] Kiểm thử tích hợp toàn bộ các endpoint Admin API backend (100% trả về dữ liệu thật từ DB).
- [x] Kiểm tra build TypeScript `npm run build` trên cả `apps/api`, `apps/admin`, `apps/web` (đạt 0 lỗi 100%).
- [x] Cập nhật tài liệu kiến trúc `docs/architecture/backend-api.md` và hoàn tất Task 36.

Ghi chú xử lý:
- 2026-09-25 16:27 — Đang nhận: Người dùng yêu cầu "thiết lập dữ liệu thật cho hệ thống, không dùng mock data, sẽ có 2 tài khoản user thật trên hệ thống, 1 người có 1 dịch vụ và người kia không có dịch vụ nào cả". Đã lập Task 36 và sao lưu file.
- 2026-09-25 16:39 — Hoàn thành: Đã xây dựng hoàn thiện `AdminModule` tại `apps/api/src/admin` kết nối trực tiếp PostgreSQL `loca_db`, loại bỏ 100% mock data khỏi `apps/admin`. Cơ sở dữ liệu hiện tại có chính xác:
  1. `user@loca.vn` (Nguyễn Văn An / Pass: `Loca@2026`): 0 dịch vụ (`services: []`).
  2. `cafe@loca.vn` (Trần Thị Mai / Pass: `Loca@2026`): sở hữu đúng 1 dịch vụ "Cà Phê Muối Chú Long" (toạ độ Cần Thơ, hoạt động, đã duyệt).
  3. `admin@loca.vn` (Quản trị viên LOCA / Pass: `admin123` / role `admin`): Bảng điều khiển Admin Dashboard hiển thị chuẩn xác số liệu thực tế (Tổng users: 3, Tổng dịch vụ: 1, Chờ duyệt: 0).
  File bị ảnh hưởng: apps/api/src/admin/*, apps/api/src/app.module.ts, apps/admin/src/services/admin.service.ts, apps/admin/.env, apps/api/src/database/seeds/seed_test_accounts.sql, docs/architecture/backend-api.md, task/TASK_4.md, task/MASTER_TASK.md.

---

## Task 37. Xây dựng Trang Đăng ký Dịch vụ cho người dùng (Service Registration Page) trên Web Client và API khởi tạo dịch vụ tại Backend

- Mô tả: Xây dựng trang và luồng đăng ký dịch vụ hoàn chỉnh cho người dùng:
  1. Backend API:
     - Thêm `GET /services/categories` trả về danh sách danh mục dịch vụ hoạt động (`service_categories`).
     - Thêm `POST /services` tiếp nhận dữ liệu đăng ký dịch vụ từ người dùng: tên cơ sở, danh mục, địa chỉ, toạ độ GPS (lat/long PostGIS geography), số điện thoại, mô tả, ảnh avatar, ảnh bìa, loại hình (cố định/di động). Dịch vụ mặc định ở trạng thái `pending` để chờ Admin duyệt; nâng cấp role user từ `customer` lên `provider`.
  2. Web Client:
     - Tạo trang `apps/web/src/pages/RegisterServicePage.vue` tại route `/services/register` tuân thủ nghiêm ngặt Design System (`docs/DESIGN_SYSTEM.md`, bảng màu Teal 600 / Coral 400, Clean Flat Borders, Dark/Light mode).
     - Form gồm các bước trực quan:
       * Thông tin cơ bản: Tên cơ sở, chọn Danh mục từ API, Số điện thoại hotline, Mô tả hoạt động.
       * Định vị vị trí: Nhập địa chỉ, bản đồ Goong Map mini trực quan để ghim/click chọn toạ độ hoặc lấy GPS hiện tại.
       * Hình ảnh & Loại hình: Ảnh đại diện, ảnh bìa, loại hình vị trí (cố định / lưu động).
       * Live Preview: Thẻ xem trước trực quan sinh động bên cạnh form.
     - Tích hợp nút chuyển hướng từ `ProfilePage.vue` ("Kích hoạt hồ sơ nhà cung cấp dịch vụ") sang `/services/register`.
     - Sau khi đăng ký thành công, điều hướng về Profile với toast thông báo và dịch vụ hiển thị trạng thái "Chờ phê duyệt".
- Thời gian nhận: 2026-09-25 16:44
- Thời gian cập nhật gần nhất: 2026-09-25 16:53
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tiếp nhận yêu cầu, phân tích luồng và cấu trúc dữ liệu.
- [x] Sao lưu các file trước khi chỉnh sửa.
- [x] Bổ sung DTO `CreateServiceDto` trong `apps/api/src/services/dto/services.dto.ts`.
- [x] Bổ sung phương thức `getCategories()` và `createService()` trong `ServicesService`.
- [x] Bổ sung endpoint `GET /services/categories` và `POST /services` trong `ServicesController`.
- [x] Tạo service API client cho frontend tại `apps/web/src/services/service.service.ts`.
- [x] Xây dựng giao diện `apps/web/src/pages/RegisterServicePage.vue` chuẩn Design System kèm bản đồ chọn toạ độ và live preview.
- [x] Đăng ký route `/services/register` trong `apps/web/src/router/index.ts`.
- [x] Kết nối nút "Kích hoạt hồ sơ nhà cung cấp dịch vụ" trong `ProfilePage.vue`.
- [x] Kiểm thử đăng ký dịch vụ bằng tài khoản `user@loca.vn`, kiểm tra hiển thị trên Web và Admin Dashboard.
- [x] Đóng task và đồng bộ MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-25 16:44 — Đang nhận: Người dùng yêu cầu "Tạo trang đăng ký dịch vụ cho chức năng đăng ký dịch vụ của người dùng". Đã lập Task 37 và tiến hành sao lưu mã nguồn tại `backup/apps/web_20260925-1646` và `backup/apps/api_20260925-1646`.
- 2026-09-25 16:53 — Hoàn thành:
  1. Backend API:
     - Tạo endpoint `GET /services/categories` trả về 8 danh mục phổ biến (Quán ăn, Cà phê, Khách sạn, Làm đẹp, Sửa chữa, v.v.).
     - Tạo endpoint `POST /services` tiếp nhận dữ liệu đăng ký dịch vụ, khởi tạo vị trí PostGIS `ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography`, trạng thái `operatingStatus: available`, `approvalStatus: pending`, đồng thời nâng cấp vai trò người dùng từ `customer` lên `provider`.
  2. Web Client:
     - Xây dựng trang `RegisterServicePage.vue` tại `/services/register` với thiết kế cao cấp, đồng bộ chuẩn Design System (Teal 600 `#0F6E56`, Coral 400 `#D85A30`, dark/light theme).
     - Tích hợp Goong Map mini tương tác để ghim/chọn toạ độ trực quan hoặc lấy vị trí hiện tại của thiết bị qua Geolocation API.
     - Tích hợp thẻ Xem trước (Live Preview Card) cập nhật theo thời gian thực khi người dùng nhập liệu.
     - Tích hợp nút chuyển hướng từ `ProfilePage.vue` ("Kích hoạt hồ sơ nhà cung cấp dịch vụ") sang `/services/register`.
  3. Kiểm thử đầu cuối (End-to-End Test):
     - Kiểm thử tạo dịch vụ qua API NestJS: Tạo thành công dịch vụ với trạng thái `pending`.
     - Kiểm tra Admin Portal (`apps/admin`): Dịch vụ mới lập tức hiển thị trên danh sách "Chờ duyệt" (`/services?status=pending`) để Admin phê duyệt hoặc từ chối.
     - Đặt lại dữ liệu mẫu theo đúng yêu cầu: `user@loca.vn` (0 dịch vụ, role `customer`) và `cafe@loca.vn` (1 dịch vụ, role `provider`).
     - Build thành công cả 2 ứng dụng: `npm --prefix apps/web run build` (0 lỗi), `npm --prefix apps/api run build` (0 lỗi).
  File bị ảnh hưởng: apps/web/src/pages/RegisterServicePage.vue, apps/web/src/services/service.service.ts, apps/web/src/router/index.ts, apps/web/src/pages/ProfilePage.vue, apps/api/src/services/services.controller.ts, apps/api/src/services/services.service.ts, apps/api/src/services/dto/services.dto.ts, task/TASK_4.md, task/MASTER_TASK.md.

---

## Task 38. Sửa lỗi Access Token Goong Map và Hoàn thiện Thiết lập Địa chỉ / Toạ độ Đa phương thức trên Trang Đăng ký Dịch vụ

- Mô tả: Người dùng phản hồi: "Lỗi map nên không thiết lập được địa chỉ" kèm hình ảnh thông báo lỗi: `Không thể tải bản đồ: An API access token is required to use Goong JS. See https://docs.goong.io`.
  1. Nguyên nhân: Tại `apps/web/src/pages/RegisterServicePage.vue`, biến `goong.accessToken` bị trỏ nhầm sang `import.meta.env.VITE_GOONG_API_KEY` (không tồn tại trong `.env`), trong khi thư viện Goong JS yêu cầu `goong.accessToken` phải được gán bằng Goong MapTiles Key (`VITE_GOONG_MAPTILES_KEY`).
  2. Khắc phục và Nâng cấp trải nghiệm:
     - Gán chuẩn xác `goong.accessToken = tilesKey` với fallback an toàn `K08aFsn1NctLNmRcZQOivVE5rb9LZCwDiji2YG51`.
     - Thêm thanh gợi ý chuyển nhanh thành phố: "Cần Thơ", "TP. Hồ Chí Minh", "Đà Nẵng", "Hà Nội". Khi click, bản đồ tự động bay (`flyTo`) đến trung tâm thành phố và cập nhật toạ độ ghim.
     - Bổ sung 2 ô nhập toạ độ thủ công (Vĩ độ / Latitude & Kinh độ / Longitude) cho phép người dùng xem, gõ hoặc dán toạ độ trực tiếp, đồng bộ 2 chiều với marker trên bản đồ.
     - Thêm nút "Thử tải lại bản đồ" khi có sự cố mạng. Ngay cả khi bản đồ tạm thời tải chậm, người dùng vẫn có thể nhập địa chỉ và toạ độ thủ công để hoàn tất gửi form đăng ký mà không bị chặn.
- Thời gian nhận: 2026-09-25 17:08
- Thời gian cập nhật gần nhất: 2026-09-25 17:13
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tiếp nhận phản hồi và ảnh chụp lỗi: "An API access token is required to use Goong JS".
- [x] Sao lưu file `apps/web/src/pages/RegisterServicePage.vue` tại `backup/apps/web/src/pages/RegisterServicePage_20260925-1710.vue`.
- [x] Phân tích nguyên nhân: Gán nhầm `VITE_GOONG_API_KEY` thay vì `VITE_GOONG_MAPTILES_KEY`.
- [x] Sửa gán `goong.accessToken = tilesKey` trong `initMiniMap()`.
- [x] Bổ sung thanh chọn nhanh thành phố (`cityPresets`: Cần Thơ, TP.HCM, Đà Nẵng, Hà Nội).
- [x] Bổ sung 2 ô input nhập toạ độ thủ công (Vĩ độ, Kinh độ) đồng bộ với bản đồ.
- [x] Bổ sung nút retry "Thử tải lại bản đồ" khi gặp sự cố kết nối.
- [x] Kiểm tra biên dịch TypeScript `npm --prefix apps/web run build` thành công 100% với 0 lỗi.
- [x] Hoàn tất Task 38 và cập nhật MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-25 17:08 — Đang nhận: Người dùng gửi ảnh chụp màn hình thông báo lỗi map trên trang đăng ký dịch vụ.
- 2026-09-25 17:13 — Hoàn thành: Đã sửa triệt để token của Goong JS, trang bị đầy đủ các phương thức định vị toạ độ (chọn thành phố nhanh, GPS vị trí hiện tại, click/kéo ghim trên map, nhập toạ độ thủ công). Đã build thành công `apps/web` (0 lỗi).
  File bị ảnh hưởng: apps/web/src/pages/RegisterServicePage.vue, task/TASK_4.md, task/MASTER_TASK.md.

---

## Task 39. Tích hợp Geocoding & Đồng bộ Hai Chiều (Bidirectional Sync) giữa Bản đồ và Địa chỉ Nhập liệu

- Mô tả: Hiện thực hóa cơ chế đồng bộ hai chiều thời gian thực (Bidirectional Synchronization) giữa dữ liệu địa chỉ và vị trí marker trên bản đồ:
  1. Chiều Bản đồ -> Địa chỉ (Reverse Geocoding):
     - Khi người dùng kéo thả marker (`dragend`) hoặc nhấp bất kỳ vị trí nào trên bản đồ mini (`click`), hệ thống tự động gọi Goong Reverse Geocoding API (`/geocode/reverse?lat=...&lng=...`) qua NestJS Backend để lấy địa chỉ chi tiết (tên địa điểm, số nhà, phường/xã, quận/huyện, tỉnh/thành) và tự động điền vào ô `address`.
     - Đồng thời cập nhật chính xác cặp toạ độ `latitude` và `longitude`.
     - Áp dụng tương tự khi người dùng nhấn "Vị trí hiện tại" (GPS) hoặc chọn nhanh thành phố.
  2. Chiều Ô Nhập Địa chỉ -> Bản đồ (Forward Geocoding & Place Autocomplete):
     - Khi người dùng gõ địa chỉ vào ô input: Tự động gọi Goong Place Autocomplete (`/places/autocomplete?input=...`) với debounce 300ms, hiển thị dropdown danh sách gợi ý địa điểm trực quan.
     - Khi người dùng chọn 1 gợi ý: Lấy toạ độ chính xác qua Goong Place Detail (`/places/detail?place_id=...`) hoặc Forward Geocode, tự động trỏ marker lên bản đồ, pan/flyTo mượt mà và zoom cận cảnh vị trí đó.
     - Nếu người dùng tự gõ địa chỉ và dừng gõ (debounce 800ms) hoặc nhấn Enter: Tự động kích hoạt Forward Geocoding (`/geocode/forward?address=...`), trỏ marker đến vị trí tương ứng đúng hoặc gần đúng nhất và cập nhật cặp toạ độ vào dữ liệu.
  3. Cơ chế chống vòng lặp vô hạn (Infinite Loop Prevention):
     - Sử dụng cờ hiệu `skipNextForward` và cơ chế debounce để ngăn chặn tình trạng reverse geocoding điền vào input kích hoạt ngược lại forward geocoding.
  4. Trải nghiệm người dùng cao cấp (Design System UX):
     - Input tích hợp biểu tượng tìm kiếm, loading spinner khi đang đồng bộ, nút xoá nhanh (X), dropdown gợi ý địa điểm có hover & icon MapPin.
     - Huy hiệu trạng thái "Đang đồng bộ với bản đồ..." hiển thị trực quan.
     - Cam kết 100% dữ liệu submit (`address`, `latitude`, `longitude`) luôn đồng nhất tuyệt đối với vị trí marker trên bản đồ.
- Thời gian nhận: 2026-09-25 17:30
- Thời gian cập nhật gần nhất: 2026-09-25 17:36
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Thiết kế kiến trúc đồng bộ 2 chiều (Reverse Geocode, Forward Geocode, Autocomplete, Place Detail).
- [x] Tạo bản sao lưu mã nguồn (`backup/apps/api_20260925-1735/` và `backup/apps/web_20260925-1735/`).
- [x] Xây dựng các hàm gọi Goong REST API tại Backend NestJS (`apps/api/src/map/map.service.ts` và `map.controller.ts`).
- [x] Kiểm thử trực tiếp 4 endpoints backend qua curl (Reverse, Forward, Autocomplete, Place Detail) đạt kết quả chính xác 100%.
- [x] Mở rộng client service tại Frontend (`apps/web/src/services/service.service.ts`).
- [x] Tích hợp logic xử lý sự kiện kéo thả marker, click bản đồ, chọn gợi ý và gõ địa chỉ vào `apps/web/src/pages/RegisterServicePage.vue`.
- [x] Tinh chỉnh UI ô địa chỉ: Biểu tượng tìm kiếm, icon loading, nút xoá địa chỉ, danh sách gợi ý autocomplete, huy hiệu trạng thái đồng bộ.
- [x] Kiểm tra biên dịch TypeScript `npm --prefix apps/web run build` (0 lỗi) và `npm --prefix apps/api run build` (0 lỗi).
- [x] Đóng Task 39 và cập nhật MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-25 17:30 — Đang nhận: Người dùng yêu cầu hệ thống phải tự gắn địa chỉ người dùng chọn trên bản đồ vào dữ liệu hoặc người dùng nhập địa chỉ trên input thì hệ thống cũng phải tự trỏ marker lên map với vị trí tương ứng đúng hoặc gần đúng nhất, đảm bảo tính nhất quán 2 chiều tuyệt đối giữa dữ liệu và bản đồ.
- 2026-09-25 17:36 — Hoàn thành: Đã xây dựng hoàn chỉnh hệ thống Geocoding 2 chiều qua Goong REST API trên NestJS API và Vue Web. Cả 2 ứng dụng build thành công 0 lỗi.
  File bị ảnh hưởng: apps/api/src/map/map.service.ts, apps/api/src/map/map.controller.ts, apps/web/src/services/service.service.ts, apps/web/src/pages/RegisterServicePage.vue, task/TASK_4.md, task/MASTER_TASK.md.

---

## Task 40. Sửa lỗi lưu token đăng nhập & Tái thiết kế Trang Đăng ký Dịch vụ (4 bước, Upload File, Pending Tab)

- Mô tả: Giải quyết 4 nhóm vấn đề:
  1. Lỗi mất phiên đăng nhập: `main.ts` chưa gọi `initAuth()` nên localStorage không được phục hồi khi tải lại trang.
  2. Tái thiết kế toàn diện `RegisterServicePage.vue` thành quy trình 4 bước (Wizard): Bước 1: Thông tin cơ bản, Bước 2: Chọn danh mục (có số lượng user, mô tả, ảnh demo mẫu sẵn theo danh mục), Bước 3: Địa chỉ (tab cố định/di động, bản đồ có thanh tìm kiếm + vị trí hiện tại, marker đồng bộ), Bước 4: Thương hiệu (upload avatar/background thật).
  3. Bổ sung hệ thống upload file cho server (NestJS Module `upload`, endpoint `POST /upload/image`, lưu vào `uploads/`).
  4. Thêm tab "Chờ duyệt" trên trang Profile cho dịch vụ ở trạng thái pending.
- Thời gian nhận: 2026-09-26 17:25
- Thời gian cập nhật gần nhất: 2026-09-26 17:35
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Đọc cấu trúc hiện tại và ghi nhận Task 40.
- [x] Sửa `apps/web/src/main.ts`: Gọi `initAuth()` trước khi mount.
- [x] Xây dựng hệ thống upload file tại Backend: Module `upload`, endpoint `POST /upload/image`, lưu file vào thư mục `uploads/`, trả về URL.
- [x] Cập nhật NestJS để serve static file tại `/uploads`.
- [x] Tái thiết kế `RegisterServicePage.vue` thành wizard 4 bước đơn giản/gọn gàng.
- [x] Cập nhật `ProfilePage.vue`: Thêm tab "Chờ duyệt" hiển thị dịch vụ pending.
- [x] Build kiểm tra 0 lỗi TypeScript toàn bộ apps (web + api).
- [x] Đóng task và cập nhật MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-26 17:25 — Đang nhận: Người dùng yêu cầu sửa lỗi mất session đăng nhập, tái thiết kế trang đăng ký dịch vụ thành 4 bước wizard đơn giản/gọn gàng, bổ sung upload file thật (không dùng link), và thêm tab chờ duyệt trên Profile.
- 2026-09-26 17:35 — Hoàn thành: (1) Sửa `main.ts` gọi `initAuth()` trước `app.mount()` → session được khôi phục từ localStorage khi reload trang. (2) Tái thiết kế hoàn toàn `RegisterServicePage.vue` thành wizard 4 bước gọn gàng (1064 dòng → ~840 dòng): Bước 1 thông tin, Bước 2 danh mục có ảnh demo mẫu sẵn theo từng danh mục (không cần chọn thủ công), Bước 3 địa chỉ cố định (tab disabled cho di động), Bước 4 upload ảnh thật. (3) Xây dựng `UploadModule` NestJS (upload.controller.ts + upload.module.ts) với endpoint `POST /api/v1/upload/image` dùng multer diskStorage, lưu file vào `uploads/`, serve static tại `/uploads/*`. (4) Thêm tab "Hoạt động / Chờ duyệt" tại ProfilePage. Build thành công 0 lỗi cả `apps/web` và `apps/api`.
  File bị ảnh hưởng: apps/web/src/main.ts, apps/web/src/pages/RegisterServicePage.vue, apps/web/src/pages/ProfilePage.vue, apps/api/src/upload/upload.controller.ts (mới), apps/api/src/upload/upload.module.ts (mới), apps/api/src/app.module.ts, apps/api/src/main.ts, task/TASK_4.md, task/MASTER_TASK.md.

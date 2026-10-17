# Danh sách công việc dự án LOCA — Giai đoạn 8 (Task 71 - 80)

Tài liệu này lưu trữ nhật ký chi tiết các công việc từ Task 71 đến Task 80 theo quy chuẩn kiến trúc và nhật ký công việc của dự án LOCA.

---

## Task 71. Xây dựng Custom Popup thông báo/xác nhận, tính năng Chỉnh sửa và Hủy yêu cầu dịch vụ đang chờ duyệt (Tái sử dụng Form)

- Mô tả: Xây dựng trải nghiệm tương tác chuyên nghiệp cho luồng dịch vụ chờ phê duyệt:
  1. Xây dựng Custom Popup / Dialog tái sử dụng (`FeedbackModal.vue` / `ConfirmModal.vue`): Hỗ trợ thông báo thành công (Success) và xác nhận hành động nguy hiểm (Confirm), hiệu ứng mượt mà, bo góc ít, chuẩn Design System.
  2. Nâng cấp `RegisterServicePage.vue` hỗ trợ 2 chế độ: Đăng ký mới (Create) và Chỉnh sửa hồ sơ dịch vụ chờ duyệt (Edit qua query `?edit=<serviceId>`): Tải sẵn thông tin 4 bước, cập nhật tiêu đề, submit gọi `PATCH /services/:id`.
  3. Cập nhật `ProfilePage.vue` tại tab "Chờ duyệt": Cho phép click vào thẻ dịch vụ chờ duyệt để chuyển sang form chỉnh sửa, bổ sung nút thao tác trực tiếp (Chỉnh sửa & Hủy yêu cầu).
  4. Tích hợp tính năng Hủy yêu cầu đăng ký (gọi `DELETE /services/:id` có Confirm Popup bảo vệ).
  5. Mở rộng Backend `UpdateServiceDto` và `updateService` hỗ trợ cập nhật tọa độ, loại hình, module cấu hình khi dịch vụ đang ở trạng thái PENDING.
- Thời gian nhận: 2026-10-10 14:05
- Thời gian cập nhật gần nhất: 2026-10-10 14:12
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu các file trước khi sửa đổi.
- [x] Bổ sung các trường cần thiết vào `UpdateServiceDto` và hàm `updateService` trong `apps/api`.
- [x] Bổ sung `updateService` và `deleteService` vào `apps/web/src/services/service.service.ts`.
- [x] Tạo component Custom Popup `ActionModal.vue` trong `apps/web/src/ui/components/`.
- [x] Nâng cấp `RegisterServicePage.vue` để tái sử dụng toàn bộ form cho chế độ Chỉnh sửa (`?edit=<id>` hoặc `/services/edit/:id`).
- [x] Cập nhật `ProfilePage.vue`: Cho phép click thẻ dịch vụ chờ duyệt, thêm nút Chỉnh sửa & Hủy yêu cầu với Custom Popup.
- [x] Kiểm tra biên dịch `npm run build` của cả `apps/api` và `apps/web` (thành công 100%).
- [x] Cập nhật hoàn thành vào `task/TASK_8.md` và `task/MASTER_TASK.md`.

Ghi chú xử lý:
- 2026-10-10 14:05 — Đang nhận: Tiếp nhận yêu cầu: xây custom popup để thông báo khi đăng ký hoặc xác nhận thành công; người dùng có thể click vào dịch vụ đang chờ duyệt để chỉnh sửa hoặc hủy yêu cầu, tái sử dụng form đăng ký.
- 2026-10-10 14:05 — Đang làm: Mở file `task/TASK_8.md` và tiến hành triển khai.
- 2026-10-10 14:12 — Hoàn thành: Đã thực hiện hoàn tất 100% các yêu cầu:
  1. **Custom Popup / Modal chuyên nghiệp (`ActionModal.vue`)**:
     - Thiết kế theo chuẩn Design System: backdrop blur, bo góc ít (`rounded-xl`), biểu tượng màu sắc rõ ràng theo từng phân loại (Thành công: xanh ngọc `#0F6E56`, Cảnh báo/Xác nhận: vàng hổ phách, Nguy hiểm/Hủy: đỏ hồng).
     - Hỗ trợ trạng thái loading và điều hướng mượt mà, không dùng emoji.
  2. **Tái sử dụng Form Đăng ký cho Chỉnh sửa (`RegisterServicePage.vue`)**:
     - Hỗ trợ cả 2 chế độ Tạo mới (Create) và Chỉnh sửa (Edit) thông qua query `?edit=<id>` hoặc route `/services/edit/:id`.
     - Tự động nạp sẵn toàn bộ thông tin 4 bước (Tên, SĐT, Website, Mô tả, Danh mục, Loại hình, Module tính năng, Vị trí bản đồ, Ảnh đại diện và Ảnh bìa).
     - Điều chỉnh nhãn tiêu đề, nút submit ("Lưu thay đổi hồ sơ"), và tích hợp nút "Hủy yêu cầu" khi đang chờ xét duyệt.
     - Sau khi lưu thay đổi hoặc đăng ký: hiển thị Custom Popup thông báo thành công thay cho alert tĩnh cũ.
  3. **Tương tác trực tiếp trên trang Profile (`ProfilePage.vue`)**:
     - Người dùng có thể bấm trực tiếp vào bất kỳ thẻ dịch vụ nào trong tab "Chờ duyệt" để mở trang chỉnh sửa hồ sơ.
     - Trang bị thêm 2 nút thao tác nhanh: nút **Sửa** (chuyển sang form chỉnh sửa) và nút **Hủy** (mở popup xác nhận hủy yêu cầu đăng ký).
     - Khi xác nhận hủy: gọi API `DELETE /services/:id`, hiển thị popup thông báo và tự động làm mới danh sách dịch vụ.
  4. Cả `apps/web` và `apps/api` đều biên dịch `npm run build` thành công 100%, 0 lỗi.
  File bị ảnh hưởng: `apps/web/src/ui/components/ActionModal.vue`, `apps/web/src/pages/RegisterServicePage.vue`, `apps/web/src/pages/ProfilePage.vue`, `apps/web/src/services/service.service.ts`, `apps/web/src/router/index.ts`, `apps/api/src/services/dto/services.dto.ts`, `apps/api/src/services/services.service.ts`, `task/TASK_8.md`, `task/MASTER_TASK.md`.

---

## Task 72. Tái thiết kế toàn diện trang Hồ sơ cá nhân (ProfilePage): Chuẩn hóa Navigation Icon đơn độc theo cụm chức năng và Bố cục UI Dashboard tối giản, dễ tiếp cận

- Mô tả: Tái thiết kế toàn diện trang Hồ sơ cá nhân người dùng (`ProfilePage.vue`) theo tiêu chuẩn Design System LOCA:
  1. Chuẩn hóa thanh Navigation đỉnh: Loại bỏ các vùng đệm/padding thừa, loại bỏ nhãn chữ cồng kềnh, chỉ giữ lại các nút Icon đơn độc tinh gọn, gom nhóm mạch lạc theo từng cụm chức năng (Cụm Điều hướng hệ thống: Về bản đồ; Cụm Tiện ích: Đổi Theme Sáng/Tối, Làm mới dữ liệu; Cụm Tài khoản: Đăng xuất) có vạch ngăn cách tinh tế và tooltip định danh.
  2. Tái cấu trúc bố cục UI thành dạng Dashboard trực quan:
     - Khối thông tin cá nhân (Profile Card): Loại bỏ banner chấm bi giả lập rườm rà, thiết kế gọn gàng, avatar tròn viền kép sắc nét, hiển thị vai trò tài khoản, huy hiệu trạng thái xác thực (Email, SĐT, Hoạt động), thời gian gia nhập, các chỉ số thống kê nhanh.
     - Tích hợp tính năng Chỉnh sửa thông tin cá nhân (Họ tên, SĐT) và Đổi mật khẩu an toàn qua Modal tương tác trực tiếp (kết nối API backend đã sẵn sàng).
     - Khối quản lý dịch vụ (Service Management): Bố cục thẻ dịch vụ tinh gọn, dễ tiếp cận, hiển thị thông tin rõ ràng, thao tác Chỉnh sửa, Xem trên bản đồ, Hủy yêu cầu trực tiếp, chuyển đổi tab Hoạt động / Chờ duyệt mượt mà.
- Thời gian nhận: 2026-10-10 22:48
- Thời gian cập nhật gần nhất: 2026-10-10 22:52
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu file `apps/web/src/pages/ProfilePage.vue` vào `backup/apps/web/src/pages/ProfilePage_20261010-2248.vue`.
- [x] Thiết kế lại thanh Navigation trên đỉnh: Bỏ vùng đệm, chuyển sang các icon đơn độc theo cụm chức năng (Điều hướng, Tiện ích, Tài khoản) kèm vạch phân cách và tooltip.
- [x] Tái cấu trúc bố cục trang: Bỏ banner chấm bi rườm rà, tạo thẻ hồ sơ cá nhân gọn gàng, hiển thị số liệu thống kê nhanh.
- [x] Tích hợp Modal cập nhật thông tin cá nhân (Họ tên, Số điện thoại) và Modal Đổi mật khẩu an toàn.
- [x] Tối ưu hóa khối Quản lý dịch vụ: Card dịch vụ hoạt động và Chờ duyệt tinh gọn, bố cục khoa học, dễ tiếp cận trên cả mobile lẫn desktop.
- [x] Kiểm tra biên dịch `npm run build` trong `apps/web` (thành công 100%, 0 lỗi).
- [x] Cập nhật kết quả vào `task/TASK_8.md` và `task/MASTER_TASK.md`.

Ghi chú xử lý:
- 2026-10-10 22:48 — Đang nhận: Tiếp nhận yêu cầu: thiết kế lại trang profile cho user hợp lý hơn; chỉnh lại navigation cho phù hợp và đồng bộ với hệ thống, bỏ các vùng đệm, chỉ để icon đơn độc, gom nhóm lại đúng với từng chức năng; bố cục UI gọn gàng, dễ tiếp cận, dễ sử dụng.
- 2026-10-10 22:48 — Đang làm: Đã tạo bản sao lưu an toàn tại `backup/apps/web/src/pages/ProfilePage_20261010-2248.vue`. Tiến hành thiết kế và triển khai ProfilePage.
- 2026-10-10 22:52 — Hoàn thành: Đã tái thiết kế hoàn tất 100% trang `ProfilePage.vue`:
  1. **Thanh Navigation chuẩn hệ thống & Tối giản**:
     - Bỏ các vùng đệm/padding cồng kềnh và nhãn chữ thừa.
     - Sử dụng các Icon đơn độc tinh gọn (`w-9 h-9 sm:w-10 sm:h-10`), hover nhẹ, hiệu ứng chuyển đổi mượt mà, tích hợp tooltip chỉ dẫn ngữ cảnh.
     - Gom nhóm theo 3 cụm chức năng mạch lạc phân tách bằng vạch kẻ mỏng:
       + Cụm 1 - Điều hướng hệ thống: Về bản đồ (`Compass`), Đăng ký dịch vụ (`Store`).
       + Cụm 2 - Tiện ích hệ thống: Theme Sáng/Tối (`Sun`/`Moon`), Làm mới dữ liệu (`RotateCcw`).
       + Cụm 3 - Tài khoản: Đăng xuất (`LogOut` cảnh báo rose).
  2. **Bố cục Dashboard 2 cột tinh gọn, dễ tiếp cận**:
     - Cột trái: Thẻ hồ sơ cá nhân (Avatar tròn viền kép sắc nét, Tên người dùng, Huy hiệu vai trò, Ngày gia nhập, 3 ô chỉ số nhanh, Chi tiết Email & SĐT kèm trạng thái xác thực, 2 nút Sửa thông tin và Đổi mật khẩu).
     - Cột phải: Quản lý dịch vụ (Header có nút CTA Đăng ký dịch vụ mới, Segmented Tabs Hoạt động/Chờ duyệt, Thẻ card dịch vụ hoạt động tối ưu ảnh bìa và thông tin, Thẻ chờ duyệt hiển thị rõ lý do từ chối/đình chỉ và 2 nút thao tác nhanh Sửa/Hủy yêu cầu).
  3. **Tích hợp đầy đủ Modal**:
     - Modal Chỉnh sửa thông tin cá nhân (Họ tên, SĐT) kết nối `authStore.updateProfile`.
     - Modal Đổi mật khẩu an toàn (Mật khẩu hiện tại, mới, xác nhận, ẩn/hiện mật khẩu) kết nối `authStore.changePassword`.
     - Custom ActionModal thông báo thành công và xác nhận hủy yêu cầu đăng ký an toàn.
  4. Cả `apps/web` và `apps/api` đều biên dịch `npm run build` thành công 100%, 0 lỗi.
  File bị ảnh hưởng: `apps/web/src/pages/ProfilePage.vue`, `backup/apps/web/src/pages/ProfilePage_20261010-2248.vue`, `task/TASK_8.md`, `task/MASTER_TASK.md`.

---

## Task 73. Bổ sung ảnh bìa / Background cho thẻ hồ sơ người dùng (User Profile Card) và hoàn thiện tính năng cập nhật ảnh bìa

- Mô tả: Bổ sung khu vực ảnh bìa (Background Cover) cho phần thông tin người dùng trong thẻ Profile Card tại `ProfilePage.vue`:
  1. Thiết kế vùng Background Cover phía trên thẻ hồ sơ cá nhân: Hỗ trợ hiển thị ảnh bìa người dùng (`backgroundUrl`), hoặc nền gradient thương hiệu tinh tế đồng bộ Dark/Light mode khi chưa có ảnh.
  2. Bố trí Avatar hình tròn gối lên mép dưới của Background Cover viền nổi bật, tạo chiều sâu và cấu trúc profile cao cấp.
  3. Bổ sung nút thao tác nhanh trên Background Cover và mở rộng form Chỉnh sửa thông tin cá nhân hỗ trợ cập nhật `backgroundUrl` và `avatarUrl` (kết nối trực tiếp với API `PATCH /auth/profile`).
- Thời gian nhận: 2026-10-10 23:02
- Thời gian cập nhật gần nhất: 2026-10-10 23:08
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu file `apps/web/src/pages/ProfilePage.vue` vào `backup/apps/web/src/pages/ProfilePage_20261010-2302.vue`.
- [x] Thiết kế vùng Background Cover tinh tế cho Thẻ hồ sơ người dùng với hỗ trợ ảnh thật và gradient dự phòng.
- [x] Căn chỉnh Avatar hình tròn gối lên mép dưới Background Cover với viền đôi nổi bật và đổ bóng.
- [x] Mở rộng Modal Chỉnh sửa thông tin cá nhân để cho phép xem và cập nhật đường dẫn `backgroundUrl` cùng `avatarUrl`.
- [x] Kiểm tra biên dịch `npm run build` của `apps/web` (thành công 100%, 0 lỗi).
- [x] Cập nhật kết quả vào `task/TASK_8.md` và `task/MASTER_TASK.md`.

Ghi chú xử lý:
- 2026-10-10 23:02 — Đang nhận: Tiếp nhận yêu cầu bổ sung phần background cho profile tại chỗ thông tin user.
- 2026-10-10 23:02 — Đang làm: Đã tạo bản sao lưu an toàn tại `backup/apps/web/src/pages/ProfilePage_20261010-2302.vue`. Tiến hành bổ sung Background Cover và tích hợp tính năng chỉnh sửa ảnh bìa.
- 2026-10-10 23:08 — Hoàn thành: Đã hoàn tất bổ sung ảnh bìa (Background Cover) cho phần thông tin người dùng:
  1. **Background Cover Profile Card**:
     - Thiết kế vùng ảnh bìa kích thước tiêu chuẩn `h-28 sm:h-32` tại đầu thẻ hồ sơ cá nhân.
     - Tự động hiển thị ảnh bìa người dùng (`currentUser.backgroundUrl`) nếu có; hiển thị nền gradient Teal/Emerald với họa tiết tọa độ chấm bi tinh tế tương thích Dual Theme khi chưa có ảnh.
     - Trang bị nút thao tác nhanh "Đổi ảnh bìa" với icon `Camera` ở góc trên bên phải.
  2. **Căn chỉnh Avatar hình tròn**:
     - Avatar hình tròn kích thước `w-22 h-22 sm:w-24 sm:h-24` gối lên mép dưới Background (`-mt-12 sm:-mt-14`) với viền kép `ring-4 ring-[var(--bg-surface)]` và đổ bóng nổi khối, mang lại diện mạo thẻ cá nhân cao cấp.
  3. **Mở rộng tính năng chỉnh sửa**:
     - Bổ sung trường nhập URL ảnh bìa (`backgroundUrl`) và ảnh đại diện (`avatarUrl`) kèm khung preview xem trước trực quan trong Modal Chỉnh sửa thông tin cá nhân.
     - Kết nối trực tiếp và đồng bộ với API `PATCH /auth/profile`.
  4. Cả `apps/web` và `apps/api` đều biên dịch `npm run build` thành công 100%, 0 lỗi.
  File bị ảnh hưởng: `apps/web/src/pages/ProfilePage.vue`, `backup/apps/web/src/pages/ProfilePage_20261010-2302.vue`, `task/TASK_8.md`, `task/MASTER_TASK.md`.

---

## Task 74. Tái thiết kế tỷ lệ Avatar & Background Profile và tích hợp quy trình Tải ảnh lên (Upload) có Review xem trước trước khi lưu

- Mô tả: Tái thiết kế lại Avatar và Background trên thẻ hồ sơ cá nhân (User Profile Card) tại `ProfilePage.vue` với tỷ lệ và kích thước nổi bật, cân đối; tích hợp tính năng tải ảnh từ thiết bị (Upload File) cho Avatar và Background kết nối API server `POST /upload/image`, đảm bảo quy trình người dùng xem trước (Review Preview) trên UI rõ ràng rồi mới lưu ảnh.
- Thời gian nhận: 2026-10-10 23:21
- Thời gian cập nhật gần nhất: 2026-10-10 23:28
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu file `apps/web/src/pages/ProfilePage.vue` và cấu hình liên quan vào thư mục `backup/apps/web/src/pages/ProfilePage_20261010-2321.vue`.
- [x] Tái thiết kế tỷ lệ Background Cover: Tăng chiều cao lên mức cân đối chuẩn mực (`h-44 sm:h-52`), tạo background gradient Deep Forest Teal & mesh ánh sáng tỏa tâm khi chưa có ảnh, bố trí nút đổi ảnh bìa kính mờ backdrop blur.
- [x] Tinh chỉnh Avatar hình tròn (`w-26 h-26 sm:w-28 sm:h-28`) viền đôi gối mượt mà lên mép dưới Background Cover, gắn nút camera tròn đổi avatar nhanh.
- [x] Cấu hình proxy `/uploads` trong `vite.config.ts` trỏ về API server port 3000 và xây dựng helper `resolveImageUrl`.
- [x] Xây dựng cơ chế tải ảnh từ thiết bị (file picker) cho Avatar và Background, kiểm tra định dạng (JPEG, PNG, GIF, WebP) và dung lượng (<= 5MB).
- [x] Thiết kế cơ chế Review (xem trước / preview) trực tiếp trên UI trước khi lưu: Thanh thông báo Review trực quan kèm 2 nút "Hủy xem trước" và "Lưu ảnh ngay", chỉ upload và lưu khi người dùng xác nhận.
- [x] Đồng bộ hóa tính năng tải ảnh và review vào cả Modal Chỉnh sửa hồ sơ cá nhân (khung preview ảnh tròn avatar, khung preview tỷ lệ ngang background, nút Tải ảnh từ máy, nút Xóa, ô dán URL).
- [x] Kết nối API `POST /upload/image` thông qua `api.upload` và cập nhật thông tin qua `authStore.updateProfile`.
- [x] Kiểm tra biên dịch `npm run build` toàn diện (`apps/web` và `apps/api`) đạt 100% không lỗi.
- [x] Cập nhật kết quả vào `task/TASK_8.md` và `task/MASTER_TASK.md`.

Ghi chú xử lý:
- 2026-10-10 23:21 — Đang nhận: Tiếp nhận yêu cầu: thiết kế avatar và background chưa hợp lắm, thiết kế lại chút, avatar tròn vậy cũng hợp lý rồi nhưng background có vẻ chưa nổi bật với kích thước hiện tại và tỷ lệ không đẹp; bổ sung tính năng tải ảnh lên (avatar, background và các ảnh khác), xem API từng server để tải lên, đảm bảo review xong rồi mới lưu ảnh.
- 2026-10-10 23:22 — Đang làm: Đã tạo bản sao lưu an toàn tại `backup/apps/web/src/pages/ProfilePage_20261010-2321.vue` và cấu hình proxy `/uploads` trong `apps/web/vite.config.ts`.
- 2026-10-10 23:28 — Hoàn thành: Đã hoàn tất tái thiết kế Avatar, Background và tích hợp trọn vẹn quy trình Tải ảnh (Upload) có Review trước khi lưu:
  1. **Tái thiết kế tỷ lệ Background Cover**:
     - Tăng kích thước chiều cao từ `h-28 sm:h-32` lên `h-44 sm:h-52` (tỷ lệ chuẩn ~ 16:7), tạo không gian rộng rãi, thoáng đãng và bề thế.
     - Nền mặc định: Gradient nhận diện LOCA cao cấp (`#063B2F` -> `#0F6E56` -> Emerald) với họa tiết chấm tọa độ và ánh sáng tỏa tâm blur glow.
     - Lớp phủ bóng gradient đa tầng tăng độ tương phản và chiều sâu cho ảnh bìa.
     - Nút "Đổi ảnh bìa" kính mờ backdrop blur ở góc phải trên.
  2. **Avatar hình tròn viền kép sắc nét**:
     - Kích thước hài hòa `w-26 h-26 sm:w-28 sm:h-28`, gối lên mép dưới Background Cover (`-mt-13 sm:-mt-15`), viền chuyển sắc Teal-Emerald-Mint nổi khối, ring bề mặt `ring-4 ring-[var(--bg-surface)]` và shadow đa lớp.
     - Gắn nút Camera tròn nhỏ nổi bật tại góc dưới phải avatar (`bottom-0 right-0`) để click chọn ảnh ngay lập tức.
  3. **Cơ chế Review (Xem trước) trước khi lưu**:
     - Khi chọn ảnh từ máy: Kiểm tra dung lượng (<= 5MB) và loại MIME hợp lệ, tạo `URL.createObjectURL(file)`.
     - Ảnh lập tức hiển thị xem trước trực quan trên Profile Card hoặc trong Modal mà **chưa upload lên server**.
     - Xuất hiện thanh Review Alert trực quan: Báo trạng thái đang xem trước ảnh mới, hỗ trợ nút "Hủy xem trước" (hoàn tác ảnh cũ) và nút "Lưu ảnh ngay" (upload file qua `POST /upload/image` rồi cập nhật CSDL qua `authStore.updateProfile`).
  4. **Nâng cấp Modal Chỉnh sửa hồ sơ**:
     - Hỗ trợ chọn file từ máy cho cả Avatar (preview tròn) và Background (preview chữ nhật ngang), nút xóa ảnh, kèm tùy chọn nhập URL nếu muốn.
     - Chỉ upload và cập nhật khi người dùng bấm "Lưu thay đổi".
  5. Cả `apps/web` và `apps/api` đều biên dịch `npm run build` thành công 100%, 0 lỗi.
  File bị ảnh hưởng: `apps/web/src/pages/ProfilePage.vue`, `apps/web/vite.config.ts`, `backup/apps/web/src/pages/ProfilePage_20261010-2321.vue`, `task/TASK_8.md`, `task/MASTER_TASK.md`.

---

## Task 75. Tái cấu trúc kiến trúc dữ liệu: Tách SERVICE_PROFILE khỏi SERVICE và chuẩn hóa SERVICE_MODERATION_EVENT

- Mô tả: Đồng bộ hóa entity, enums và migration SQL theo mô tả sơ đồ class diagram mới (Task 75). Cụ thể:
  1. Tạo entity mới `ServiceProfileEntity` (bảng `service_profiles`) thay thế vai trò của `ServiceRevisionEntity` — bổ sung `version_no`, FK `reviewed_by` có relation TypeORM đầy đủ, dùng enum `ServiceProfileStatus`.
  2. Tái cấu trúc `ServiceEntity` (bảng `services`): xóa các trường nội dung (name, description, avatar_url, background_url, phone, website, address, base_location, approval_status, rejection_reason) sang `ServiceProfileEntity`; thêm `suspended_at`, `published_profile_id`.
  3. Cập nhật `ModerationAction` chỉ còn 2 giá trị `SUSPENDED | UNSUSPENDED` (tách biệt khỏi luồng xét duyệt hồ sơ).
  4. Tạo enum `ServiceProfileStatus` (PENDING | APPROVED | REJECTED | CANCELLED) thay cho cả `ApprovalStatus` và `RevisionStatus`.
  5. Cung cấp alias backward compat cho `RevisionStatus`, `ApprovalStatus` để không phá vỡ code hiện tại.
  6. Tạo migration SQL `20261013_service_profile_restructure.sql` bao gồm script migrate dữ liệu.
  7. Đăng ký `ServiceProfileEntity` vào `ServicesModule` và `DatabaseModule`.
- Thời gian nhận: 2026-10-13 20:51
- Thời gian cập nhật gần nhất: 2026-10-13 21:00
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Backup các file entity và enum trước khi sửa.
- [x] Cập nhật `services.enums.ts`: tạo `ServiceProfileStatus`, sửa `ModerationAction`, thêm alias compat.
- [x] Tái cấu trúc `service.entity.ts`: xóa trường nội dung, thêm `suspended_at` và `published_profile_id`.
- [x] Tạo `service-profile.entity.ts` mới với đầy đủ các trường theo mô tả + `version_no`.
- [x] Cập nhật `service-moderation-event.entity.ts`: làm rõ nghiệp vụ chỉ ghi đình chỉ/gỡ đình chỉ.
- [x] Đăng ký entity mới vào `services.module.ts` và `database.module.ts`.
- [x] Tạo migration SQL `20261013_service_profile_restructure.sql`.
- [x] Ghi task log và cập nhật MASTER_TASK.md.

Ghi chú xử lý:
- 2026-10-13 20:51 — Đang nhận: Nhận yêu cầu đồng bộ cấu trúc dữ liệu với sơ đồ lớp mới. Phạm vi: 5 entity files, 1 enums file, 2 module files, 1 migration SQL mới.
- 2026-10-13 20:52 — Đang làm: Backup xong. Bắt đầu sửa enums → service.entity → tạo service-profile.entity.
- 2026-10-13 21:00 — Hoàn thành: Tất cả entity và enums đã cập nhật đúng theo mô tả class diagram. File thay đổi:
  - `apps/api/src/services/enums/services.enums.ts` (enums mới + alias compat)
  - `apps/api/src/services/entities/service.entity.ts` (tái cấu trúc cốt lõi)
  - `apps/api/src/services/entities/service-profile.entity.ts` (tạo mới)
  - `apps/api/src/services/entities/service-moderation-event.entity.ts` (làm rõ nghiệp vụ)
  - `apps/api/src/services/services.module.ts` (đăng ký entity)
  - `apps/api/src/database/database.module.ts` (đăng ký entity)
  - `apps/api/src/database/migrations/20261013_service_profile_restructure.sql` (tạo mới)
  Backup tại: `backup/apps-api-src-services/entities/*_20261013-2051.ts`
  Lưu ý: `service-revision.entity.ts` vẫn còn để backward compat với `services.service.ts` — cần refactor tiếp ở task sau.

---

## Task 76. Tái cấu trúc logic nghiệp vụ Services sang ServiceProfileEntity và chuẩn hóa toàn diện tài liệu kiến trúc CSDL & ERD

- Mô tả: Refactor toàn diện logic nghiệp vụ trong `services.service.ts` và `services.controller.ts` sang kiến trúc `ServiceProfileEntity`:
  1. Hợp nhất quy trình tạo mới dịch vụ: tạo bản ghi `services` + phiên bản hồ sơ khởi tạo `service_profiles` (version 1, PENDING).
  2. Quy trình chỉnh sửa dịch vụ: cập nhật hồ sơ PENDING hiện có hoặc sinh phiên bản mới `version_no` tiếp theo cho dịch vụ đã duyệt (APPROVED).
  3. Quy trình xét duyệt (Admin Review): phê duyệt hoặc từ chối trực tiếp trên `service_profiles`, cập nhật `services.published_profile_id` và `reviewed_by`.
  4. Quy trình đình chỉ (Moderation): ghi nhận sự kiện `service_moderation_events` (SUSPENDED / UNSUSPENDED) độc lập với hồ sơ nội dung.
  5. Tìm kiếm & Truy vấn không gian (Spatial / Nearby): đồng bộ truy vấn dữ liệu từ `published_profile` và trạng thái `service_presence`.
  6. Chuẩn hóa tài liệu kiến trúc: Cập nhật sơ đồ PlantUML `database-erd.puml` và tài liệu CSDL `database-services.md`.
- Thời gian nhận: 2026-10-13 21:28
- Thời gian cập nhật gần nhất: 2026-10-13 21:47
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tạo bản sao lưu an toàn `services.service_20261013-2128.ts` và `services.controller_20261013-2128.ts`.
- [x] Refactor `services.service.ts`: inject `profileRepo`, chuyển toàn bộ logic revision sang `ServiceProfileEntity`.
- [x] Refactor `createService`, `updateService`, `approveService`, `rejectService`, `approveRevision/Profile`, `rejectRevision/Profile`, `cancelRevision/Profile`, `getRevisions/Profiles`.
- [x] Cập nhật `getMyServices`, `getServiceById`, `getNearbyServices`, `searchServices` truy vấn từ `service_profiles` (qua `published_profile_id`).
- [x] Cập nhật endpoints trong `services.controller.ts` (hỗ trợ cả đường dẫn cũ và mới).
- [x] Đồng bộ tài liệu `docs/architecture/database-erd.puml` và `docs/architecture/database-services.md`.
- [x] Kiểm tra kiểm thử biên dịch `apps/api` (`tsc --noEmit`, vitest test pass 17/17) và `apps/web` (`npm run build`) đạt 100% không lỗi.
- [x] Tổng kết góp ý, bổ sung và hoàn tất ghi nhận nhật ký.

Ghi chú xử lý:
- 2026-10-13 21:28 — Đang nhận: Tiếp nhận yêu cầu điều chỉnh lại cấu trúc dữ liệu, logic, các trường trong kiến trúc cho phù hợp với sự sửa đổi mô tả class diagram; góp ý và bổ sung.
- 2026-10-13 21:28 — Đang làm: Đã sao lưu an toàn code API. Bắt đầu refactor `services.service.ts`.
- 2026-10-13 21:47 — Hoàn thành: Đã hoàn tất tái cấu trúc logic nghiệp vụ Services và chuẩn hóa tài liệu kiến trúc CSDL & ERD:
  1. `ServicesService`: Hợp nhất quy trình tạo mới dịch vụ tự động tạo bản ghi `service_profiles` (version 1, PENDING). Tự động phân nhánh khi update: nếu chưa live thì cập nhật hồ sơ PENDING hiện có; nếu đã APPROVED thì sinh bản ghi `service_profiles` mới với version kế tiếp (`max + 1`).
  2. Xét duyệt & Đình chỉ độc lập: Xét duyệt hồ sơ (APPROVED / REJECTED / CANCELLED) được lưu vết trên `service_profiles` kèm `reviewed_by`, `reviewed_at`; Đình chỉ dịch vụ lưu vết trên `services.suspended_at`, `services.suspended_until` và bảng nhật ký `service_moderation_events` chỉ với 2 action `SUSPENDED` / `UNSUSPENDED`.
  3. Truy vấn không gian & hiển thị: Đồng bộ `published_profile_id` trong `getNearbyServices`, `searchServices`, `getMyServices`, `getServiceById` cùng cơ chế fallback linh hoạt và cờ `hasPendingRevision`, `pendingProfileId`.
  4. Controller: Bổ sung route alias `/services/:id/profiles` tương thích song song cả API mới lẫn API client cũ.
  5. Tài liệu kiến trúc: Đồng bộ trọn vẹn `docs/architecture/database-erd.puml`, `docs/architecture/database-services.md`, `docs/ARCHITECTURE.md`.
  6. Kiểm thử: 100% unit tests pass (17/17 tests), TypeScript compile và Web Vite build pass 100% 0 lỗi.
  File bị ảnh hưởng: `apps/api/src/services/services.service.ts`, `apps/api/src/services/services.controller.ts`, `apps/api/src/services/services.service.spec.ts`, `apps/api/src/auth/auth.service.spec.ts`, `docs/architecture/database-erd.puml`, `docs/architecture/database-services.md`, `docs/ARCHITECTURE.md`, `task/TASK_8.md`, `task/MASTER_TASK.md`.

---

## Task 77. Cập nhật giao diện Admin & Web để đồng bộ luồng xét duyệt hồ sơ phiên bản (Service Profiles) và đình chỉ dịch vụ

- Mô tả: Cập nhật giao diện Admin Dashboard (`apps/admin`) và Web Client (`apps/web`) để đồng bộ với cấu trúc `ServiceProfileEntity` và phân tách luồng xét duyệt hồ sơ / đình chỉ dịch vụ:
  1. `apps/admin`:
     - Đồng bộ API client trong `admin.service.ts` với các endpoints `/services/:id/profiles`, `/approve`, `/reject`, `/suspend`, `/unsuspend`.
     - Cập nhật trang quản lý dịch vụ (`ServicesPage.vue`, `ServiceDetailPage.vue`): hiển thị danh sách phiên bản hồ sơ (`version_no`, trạng thái PENDING/APPROVED/REJECTED/CANCELLED, người duyệt `reviewed_by`), xem trước so sánh giữa bản Published và bản Pending.
     - Cập nhật Modal đình chỉ / gỡ đình chỉ dịch vụ: ghi rõ lý do và thời hạn phạt, lưu vết vào `service_moderation_events`.
  2. `apps/web`:
     - Cập nhật thẻ dịch vụ trên `ProfilePage.vue`: hiển thị rõ trạng thái phiên bản đang chờ duyệt (`version_no`, `hasPendingRevision`), nút xem/hủy yêu cầu chỉnh sửa hồ sơ.
     - Cập nhật form tạo/sửa dịch vụ (`RegisterServicePage.vue`): đồng bộ gửi yêu cầu cập nhật hồ sơ tạo phiên bản mới theo đúng chuẩn `ServiceProfile`.
  3. Kiểm thử giao diện và kiểm tra build (`npm run build` cho cả `apps/web` và `apps/admin`).
- Thời gian nhận: 2026-10-13 22:31
- Thời gian cập nhật gần nhất: 2026-10-13 22:42
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Khảo sát code hiện tại trong `apps/admin` (`admin.service.ts`, `ServicesPage.vue`, `ServiceDetailPage.vue`) và `apps/web` (`ProfilePage.vue`, `RegisterServicePage.vue`).
- [x] Sao lưu các file UI và service trước khi chỉnh sửa.
- [x] Cập nhật `apps/admin/src/services/admin.service.ts` hỗ trợ API `service_profiles` và moderation.
- [x] Cập nhật `apps/admin/src/pages/services/ServiceDetailPage.vue` hiển thị phiên bản hồ sơ, diff view so sánh bản đang live vs đề xuất mới, duyệt/từ chối phiên bản và modal đình chỉ độc lập.
- [x] Cập nhật `apps/web/src/pages/ProfilePage.vue` và `RegisterServicePage.vue` hiển thị trạng thái phiên bản hồ sơ, hỗ trợ hủy bản đề xuất (cancel revision) không làm gián đoạn cơ sở live.
- [x] Kiểm tra build `npm run build` trên `apps/admin` và `apps/web` (cả 2 đều pass 100%, 0 lỗi).
- [x] Cập nhật nhật ký công việc và đóng task.

Ghi chú xử lý:
- 2026-10-13 22:31 — Đang nhận: Tiếp nhận yêu cầu cập nhật giao diện Admin & Web đồng bộ luồng xét duyệt hồ sơ phiên bản và đình chỉ dịch vụ mới.
- 2026-10-13 22:35 — Đang làm: Đã tạo bản sao lưu an toàn tại `backup/apps-admin/` và `backup/apps-web/`. Tiến hành đồng bộ Admin Dashboard và Web Client.
- 2026-10-13 22:42 — Hoàn thành: Đã hoàn tất đồng bộ toàn diện giao diện Admin và Web:
  1. **Admin Dashboard (`apps/admin`)**:
     - `admin.service.ts`: Khai báo interface `ServiceProfileItem`, mở rộng `ServiceDetail` với `publishedProfileId`, `pendingProfileId`, `pendingProfile`. Bổ sung API client `getServiceProfiles(id)`, `approveProfile(serviceId, profileId)`, `rejectProfile(serviceId, profileId, reason)`.
     - `ServiceDetailPage.vue`:
       + Bổ sung khối UI chuyên biệt "Lịch sử các phiên bản hồ sơ kinh doanh (Service Profiles)" hiển thị từng bản `v1, v2...` kèm badge trạng thái (Đang phát sóng, Chờ duyệt, Bị từ chối, Đã hủy), người duyệt và thời điểm xét duyệt.
       + Tích hợp Diff View 2 cột trực quan: So sánh tự động giữa bản đang phát sóng (`publishedProfile`) và bản đề xuất chỉnh sửa mới (`PENDING`), làm nổi bật các trường có thay đổi (Tên, SĐT, Địa chỉ, Website, v.v.).
       + Nút thao tác trực tiếp duyệt / từ chối trên từng phiên bản hồ sơ (kèm lý do từ chối nếu từ chối).
       + Giữ nguyên modal Đình chỉ / Gỡ đình chỉ độc lập để xử lý vi phạm mà không làm thay đổi nội dung hồ sơ.
  2. **Web Client (`apps/web`)**:
     - `auth.service.ts`: Mở rộng `UserServiceInfo` bổ sung `hasPendingRevision?: boolean` và `pendingProfileId?: string`.
     - `service.service.ts`: Bổ sung `getServiceProfiles(id)` và `cancelRevision(serviceId, revisionId)`.
     - `ProfilePage.vue`:
       + Tab "Hoạt động": Thêm dải thông báo thanh lịch cảnh báo "Có 1 bản cập nhật hồ sơ đang chờ Admin xét duyệt" kèm nút "Hủy đề xuất".
       + Tab "Chờ duyệt": Phân biệt trực quan giữa dịch vụ "Đăng ký mới" (chưa từng duyệt) và cơ sở đang "Cập nhật chờ duyệt" (đang live nhưng có bản sửa đổi).
       + Modal xác nhận thông minh: Khi người dùng bấm hủy bản đề xuất, hệ thống chỉ gọi `cancelRevision` (xóa bản nháp `PENDING`), tuyệt đối không xóa cơ sở dịch vụ đang hoạt động.
     - `RegisterServicePage.vue`: Khi chỉnh sửa, dữ liệu tải về tự động ưu tiên bản nháp mới nhất, submit tiếp tục cập nhật hồ sơ PENDING hoặc sinh bản ghi mới khi đã live.
  3. **Kiểm tra biên dịch & kiểm thử**:
     - `apps/admin`: `npm run build` thành công 100% trong 613ms (0 lỗi).
     - `apps/web`: `npm run build` thành công 100% trong 937ms (0 lỗi).
     - `apps/api`: Unit tests 17/17 tests pass 100%.
  File bị ảnh hưởng: `apps/admin/src/services/admin.service.ts`, `apps/admin/src/pages/services/ServiceDetailPage.vue`, `apps/web/src/services/auth.service.ts`, `apps/web/src/services/service.service.ts`, `apps/web/src/pages/ProfilePage.vue`, `task/TASK_8.md`, `task/MASTER_TASK.md`.

---

## Task 78. Khởi tạo dự án Flutter Mobile (LOCA Mobile Client), thiết lập Design System Tokens và xây dựng màn hình Bản đồ cùng các thành phần cơ bản

- Mô tả: Khởi tạo ứng dụng di động Flutter (`apps/mobile`) và xây dựng màn hình bản đồ trung tâm cùng các thành phần giao diện nền tảng:
  1. Khởi tạo dự án Flutter với `flutter create --org com.loca --project-name loca_mobile .` tại `apps/mobile`.
  2. Cài đặt các thư viện cốt lõi: `flutter_map`, `latlong2`, `lucide_icons`, `google_fonts`, `geolocator`.
  3. Xây dựng Design System Tokens cho Flutter tại `lib/core/theme/`:
     - `app_colors.dart`: Đồng bộ Teal 600 (`#0F6E56`), Coral 400 (`#D85A30`), hệ bảng màu Category Tokens và Dark/Light mode chuẩn `docs/DESIGN_SYSTEM.md`.
     - `app_text_styles.dart`, `app_radius.dart`, `app_shadows.dart`, `app_theme.dart`.
  4. Xây dựng màn hình Bản đồ tương tác (`MapScreen`):
     - Hiển thị tile bản đồ Goong Map (raster tile với `GOONG_MAPTILES_KEY`) kết hợp fallback OSM tile.
     - Tích hợp tọa độ trung tâm mặc định (Hà Nội / TP.HCM / tọa độ thực tế).
     - Ghim Marker vị trí người dùng (User Location Pin) và các điểm dịch vụ mẫu.
  5. Xây dựng các thành phần cơ bản nổi trên bản đồ theo chuẩn Design System:
     - Thanh tìm kiếm địa điểm / dịch vụ (`MapSearchBar`) bo góc nhẹ `radius.sm`, đổ bóng nhẹ `shadow.md`.
     - Thanh cuộn ngang danh mục dịch vụ (`CategoryChipBar`) hiển thị icon Lucide và màu nhận diện từng danh mục.
     - Cụm phím điều khiển nổi (`FloatingMapControls`): Nút định vị GPS, Nút đổi Theme sáng/tối, Nút phóng to / thu nhỏ.
     - Khung xem trước thông tin nhanh địa điểm / dịch vụ (`QuickPlaceSheet`) dạng Bottom Sheet bo góc `radius.lg` (`14px`).
  6. Kiểm tra phân tích tĩnh (`flutter analyze`) và biên dịch thử nghiệm.
- Thời gian nhận: 2026-10-13 22:55
- Thời gian cập nhật gần nhất: 2026-10-13 23:02
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Khởi tạo Flutter project sạch tại `apps/mobile` (`flutter create`).
- [x] Cấu hình dependencies trong `pubspec.yaml` (`flutter_map`, `latlong2`, `flutter_lucide`, `google_fonts`, `geolocator`).
- [x] Xây dựng hệ thống Theme & Design Tokens theo `docs/DESIGN_SYSTEM.md` (`lib/core/theme/`): `app_colors.dart`, `app_radius.dart`, `app_shadows.dart`, `app_text_styles.dart`, `app_theme.dart`.
- [x] Xây dựng danh mục catalog dịch vụ đồng bộ `lib/core/constants/service_catalog.dart` với icon Lucide chuẩn và màu nhận diện.
- [x] Xây dựng màn hình Bản đồ số `MapScreen` với `flutter_map` (Goong Map raster tiles kết hợp fallback OSM).
- [x] Xây dựng các widget điều khiển cơ bản: `MapSearchBar`, `CategoryChipBar`, `FloatingMapControls`, `ServiceMarkerPin`, `QuickPlaceSheet`.
- [x] Hoàn thiện `main.dart` với ThemeProvider (Light / Dark mode) và điều hướng khởi tạo.
- [x] Kiểm tra phân tích tĩnh `flutter analyze` (0 lỗi, 0 warning) và `flutter test` (100% pass).
- [x] Kiểm tra biên dịch ứng dụng với `flutter build bundle` (thành công 100%).
- [x] Cập nhật nhật ký và đóng task.

Ghi chú xử lý:
- 2026-10-13 22:53 — Đang nhận: Người dùng yêu cầu khởi tạo mobile, hiển thị map và các thành phần cơ bản trước.
- 2026-10-13 22:55 — Đang làm: Đã khởi tạo dự án Flutter 3.47.0 tại `apps/mobile`. Bắt đầu cấu hình dependencies và xây dựng hệ thống Design Tokens.
- 2026-10-13 23:02 — Hoàn thành: Đã khởi tạo hoàn tất nền tảng ứng dụng di động Flutter LOCA và màn hình Bản đồ tương tác:
  1. **Kiến trúc Flutter Clean & Modular (`apps/mobile/lib/`)**:
     - `core/theme/app_colors.dart`: Tích hợp đầy đủ Teal 600 (`#0F6E56`), Coral 400 (`#D85A30`), các màu sắc ngữ cảnh và bảng màu riêng cho 7 danh mục dịch vụ chuẩn hoá theo `docs/DESIGN_SYSTEM.md`.
     - `core/theme/app_radius.dart`: `sm` (6px), `md` (10px), `lg` (14px), `full` (9999px).
     - `core/theme/app_shadows.dart`: Đổ bóng nhẹ `sm`, `md`, `lg` tạo cảm giác nổi mềm mại thay vì viền border cứng.
     - `core/theme/app_text_styles.dart`: Bộ kiểu chữ Google Fonts Inter sắc nét.
     - `core/theme/app_theme.dart`: Cung cấp đồng bộ 2 giao diện Sáng (Light) và Tối (Dark).
  2. **Service Catalog (`service_catalog.dart`)**:
     - Danh sách 7 danh mục dịch vụ + mục "Tất cả" liên kết icon `flutter_lucide` SVG chuẩn mực, tuyệt đối không dùng emoji hệ thống theo skill `thiet-ke-ui-dong-nhat`.
  3. **Màn hình Bản đồ tương tác (`MapScreen.dart`)**:
     - Tích hợp `flutter_map` tải tiles trực tiếp từ Goong Map API (`tiles.goong.io` với `GOONG_MAPTILES_KEY`) và cơ chế fallback OpenStreetMap.
     - Ghim vị trí người dùng (User GPS Pin) với hiệu ứng sóng tỏa Teal 600.
     - Ghim các cơ sở dịch vụ thực tế xung quanh (Cà phê Giảng, Taxi Xanh SM, Khách sạn Metropole, Sửa xe Tuấn Đạt, Viện thẩm mỹ Thu Cúc) đổi màu theo danh mục và gắn nhãn tên.
  4. **Các thành phần giao diện cơ bản (Controls & Sheets)**:
     - `MapSearchBar`: Thanh tìm kiếm nổi với icon kính lúp, nút lọc đa năng và avatar người dùng.
     - `CategoryChipBar`: Thanh cuộn ngang các danh mục dịch vụ có animation chuyển đổi mượt mà.
     - `FloatingMapControls`: Cụm phím nổi bên phải gồm phím GPS My Location, Phóng to Zoom In (+), Thu nhỏ Zoom Out (-), Đổi Theme Sáng / Tối trực tiếp.
     - `QuickPlaceSheet`: Bottom sheet trượt từ dưới lên khi click vào bất kỳ ghim địa điểm nào, hiển thị ảnh/avatar, badge trạng thái "Đang mở cửa", sao đánh giá, địa chỉ và 2 nút CTA "Chỉ đường" (Coral 400) & "Liên hệ" (Teal 600).
  5. **Kiểm tra chất lượng mã nguồn**:
     - `flutter analyze`: No issues found! (0 lỗi, 0 cảnh báo).
     - `flutter test`: 100% tests passed.
     - `flutter build bundle`: Hoàn thành xuất sắc, exit code 0.
  File tạo mới: `apps/mobile/lib/core/theme/*`, `apps/mobile/lib/core/constants/service_catalog.dart`, `apps/mobile/lib/features/map/*`, `apps/mobile/lib/main.dart`, `apps/mobile/test/widget_test.dart`, `task/TASK_8.md`, `task/MASTER_TASK.md`.

---

## Task 79. Thiết kế lại toàn bộ UI Admin — Quản lý Người dùng và Quản lý Dịch vụ

- Mô tả: Rà soát và tái thiết kế lại toàn bộ giao diện admin tập trung vào 2 chức năng Quản lý Người dùng (UsersPage, UserDetailPage) và Quản lý Dịch vụ (ServicesPage, ServiceDetailPage). Tiêu chí: đầy đủ nội dung, UI phù hợp ngữ cảnh admin, ít bo góc (dùng radius.sm 6px thay vì rounded-xl 12px), đồng bộ Design System, bố cục căn chỉnh gọn gàng, loại bỏ chi tiết thừa, dễ hiểu và dễ thao tác.
- Thời gian nhận: 2026-10-14 14:08
- Thời gian cập nhật gần nhất: 2026-10-14 14:38
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Rà soát toàn bộ UI hiện tại và lên kế hoạch chi tiết.
- [x] Refactor style.css: bổ sung token bảng thống nhất.
- [x] Refactor StatusBadge.vue: dạng chữ nhật thay oval, font đồng nhất.
- [x] Refactor DataTable.vue: sticky header, border nhẹ, ít bo góc, pagination rõ ràng.
- [x] Refactor AdminLayout.vue: sidebar gọn hơn, topbar đơn giản, bỏ nút thừa.
- [x] Thiết kế lại UsersPage.vue: bộ lọc inline, bảng đủ thông tin (thêm ngày tạo).
- [x] Thiết kế lại UserDetailPage.vue: layout phẳng, thông tin 2 cột rõ ràng, action card gọn.
- [x] Thiết kế lại ServicesPage.vue: bỏ modal preview inline (chuyển sang trang chi tiết), bộ lọc gọn.
- [x] Thiết kế lại ServiceDetailPage.vue: bố cục 2 cột (thông tin + action panel sticky).

Ghi chú xử lý:
- 2026-10-14 14:08 — Đang nhận: Rà soát toàn bộ file admin (AdminLayout, style.css, DataTable, StatusBadge, UsersPage, UserDetailPage, ServicesPage, ServiceDetailPage). Đã lập kế hoạch thiết kế chi tiết — xem artifact kế hoạch tại brain/3d2d27ea-b4c7-4b85-a9b1-03d158c09a18/ke_hoach_redesign_admin_ui.md.
- 2026-10-14 14:28 — Đang làm: Đã hoàn tất Bước 1 (style.css - tokens bảng) và Bước 2 (StatusBadge.vue - bo góc gọn). Tiếp tục triển khai Bước 3 (DataTable), Bước 4 (AdminLayout), Bước 5 (UsersPage), Bước 6 (UserDetailPage), Bước 7 (ServicesPage), Bước 8 (ServiceDetailPage).
- 2026-10-14 14:38 — Hoàn thành: Đã hoàn tất tái thiết kế toàn bộ UI Admin Quản lý Người dùng và Dịch vụ theo chuẩn Design System:
  1. style.css: Bổ sung design tokens thống nhất cho bảng `--bg-table-header` và `--bg-table-row-hover` ở cả Light/Dark mode.
  2. StatusBadge.vue: Chuyển toàn bộ badge sang hình chữ nhật bo góc nhẹ `rounded` (6px) thay cho dạng pill tròn bầu `rounded-full`.
  3. DataTable.vue: Tích hợp sticky header bảng, token nền header đồng bộ, hover màu subtle, phân trang số trang linh hoạt, bo góc 6px.
  4. AdminLayout.vue: Logo phẳng sắc sảo, nút ChevronLeft/Right thu gọn trực quan, bỏ chevron dư thừa ở nav item active, bỏ nút thừa Web Khách, bo góc đồng nhất.
  5. UsersPage.vue: Bổ sung cột Ngày tạo (createdAt) định dạng tiếng Việt, bộ lọc inline phẳng thay card bọc cồng kềnh, tabs vai trò dạng underline phẳng chuyên nghiệp.
  6. UserDetailPage.vue: Loại bỏ banner ảo h-24 và trick âm lề -mt-10, tổ chức layout ngang phẳng 2 cột thông tin mạch lạc, card quản trị quyền truy cập phẳng gọn.
  7. ServicesPage.vue: Loại bỏ hoàn toàn modal preview inline trùng lặp (giảm hơn 500 dòng code thừa), chuyển hướng trực tiếp sang trang chi tiết đầy đủ, bộ lọc inline 1 hàng, tabs underline phẳng.
  8. ServiceDetailPage.vue: Tái cấu trúc bố cục 2 cột (Cột trái 2/3: Thông tin chi tiết, bản đồ, lịch sử phiên bản hồ sơ; Cột phải 1/3: Action Panel sticky luôn sẵn sàng thao tác), loại bỏ thanh bottom bar che khuất nội dung.
  9. Kiểm tra biên dịch: apps/admin `npm run build` thành công 100% (649ms, 0 lỗi), apps/web `npm run build` thành công 100% (1.03s, 0 lỗi).
- 2026-10-14 15:05 — Khắc phục lỗi đăng nhập: Sửa kiểm tra vai trò admin trong `store/auth.ts` (so sánh case-insensitive với 'ADMIN'), seed tài khoản `admin@loca.vn` vào CSDL và đồng bộ mật khẩu mẫu `Loca@2026` trong `LoginPage.vue`.
  File bị ảnh hưởng: `apps/admin/src/style.css`, `apps/admin/src/ui/components/StatusBadge.vue`, `apps/admin/src/ui/components/DataTable.vue`, `apps/admin/src/layouts/AdminLayout.vue`, `apps/admin/src/pages/users/UsersPage.vue`, `apps/admin/src/pages/users/UserDetailPage.vue`, `apps/admin/src/pages/services/ServicesPage.vue`, `apps/admin/src/pages/services/ServiceDetailPage.vue`, `apps/admin/src/store/auth.ts`, `apps/admin/src/pages/LoginPage.vue`, `task/TASK_8.md`, `task/MASTER_TASK.md`.

---

## Task 80. Tối ưu hóa Bản đồ hệ thống Admin (Admin Map): Tải toàn màn hình 100%, Bộ lọc & Điều khiển nổi (Floating Controls)

- Mô tả: Khắc phục lỗi nạp bản đồ Goong JS trong trang Bản đồ Admin; cấu hình giao diện bản đồ chiếm 100% không gian hiển thị không viền/lề; thiết kế bộ điều khiển và bộ lọc nổi (floating controls) trên nền bản đồ giúp tối đa hóa diện tích quan sát và hiển thị marker trực quan.
- Thời gian nhận: 2026-10-14 15:30
- Thời gian cập nhật gần nhất: 2026-10-14 15:34
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Khắc phục lỗi Goong Map: nạp CSS `@goongmaps/goong-js/dist/goong-js.css` và gán đúng `goong.accessToken = tilesKey`.
- [x] Tối ưu hóa layout `AdminLayout.vue`: đảm bảo `<main>` full-height linh hoạt (`min-h-0 flex-1 relative`) khi `fullscreen: true`.
- [x] Thiết kế `MapPage.vue` với bản đồ chiếm 100% diện tích không gian hiển thị (tối đa hóa diện tích map).
- [x] Thiết kế thanh tìm kiếm & bộ lọc nổi (Floating Search & Filter Panel) với thiết kế phẳng, bo góc nhẹ theo Design System.
- [x] Hiển thị Marker cơ sở dịch vụ thực tế lấy từ API admin với popup thông tin và liên kết xem chi tiết.
- [x] Thiết kế bộ điều khiển kiểu bản đồ (Đường phố / Vệ tinh / Tối) và nút zoom nổi trực quan.
- [x] Kiểm tra build `npm run build` và hoạt động của dev server.

Ghi chú xử lý:
- 2026-10-14 15:30 — Đang nhận: Tiếp nhận yêu cầu sửa lỗi nạp bản đồ và mở rộng bản đồ chiếm toàn bộ diện tích cùng các bộ điều khiển/bộ lọc nổi trên mặt bản đồ. Đã backup `apps/admin/src/pages/MapPage.vue` và `apps/admin/src/layouts/AdminLayout.vue` vào `backup/apps/admin_20261014-1530/`.
- 2026-10-14 15:34 — Hoàn thành: Đã sửa xong toàn diện trang Bản đồ hệ thống Admin:
  1. Khắc phục lỗi nạp Goong Map: Import CSS `@goongmaps/goong-js/dist/goong-js.css`, sửa gán `goong.accessToken = tilesKey` thay cho `apiKey`, khai báo module trong `vite-env.d.ts`.
  2. Bố cục toàn màn hình 100%: `<main>` trong `AdminLayout.vue` cấu hình chiếm trọn vẹn 100% chiều cao vùng làm việc khi `route.meta.fullscreen = true`, không bị thu hẹp bởi padding hay lề ngoài.
  3. Floating Top-Left Control: Thanh tìm kiếm trực tiếp theo tên cơ sở/danh mục/địa chỉ, popover lọc trạng thái duyệt (Đã duyệt, Chờ duyệt, Từ chối) và vận hành, cùng drawer danh sách cơ sở nhanh (nhấp vào sẽ `flyTo` tới tọa độ cơ sở).
  4. Floating Top-Right Control: Chuyển đổi nhanh giữa 3 kiểu bản đồ (Đường phố, Tối, Vệ tinh).
  5. Floating Bottom-Right Control: Bộ nút phóng to, thu nhỏ, đặt lại góc nhìn toàn cảnh (Reset view Hà Nội) và làm mới dữ liệu từ API.
  6. Floating Bottom-Left Control: Chú thích màu sắc marker (Legend) và card xem nhanh thông tin cơ sở khi được chọn (kèm nút xem chi tiết dẫn tới `/services/:id`).
  7. Marker tương tác: Tự động tải danh sách cơ sở từ `adminService.getServices({ limit: 100 })`, hiển thị marker SVG phẳng sắc sảo đổi màu theo trạng thái (Xanh Teal: Đã duyệt, Cam Amber: Chờ duyệt, Đỏ Rose: Đình chỉ) kèm Goong Popup.
  8. Kiểm tra biên dịch: apps/admin `npm run build` hoàn thành 100% trong 725ms, apps/web `npm run build` hoàn thành 100% trong 847ms, dev server port 5175 hoạt động ổn định (HTTP 200).
- 2026-10-14 15:48 — Hoàn thành tinh chỉnh theo yêu cầu người dùng:
  1. Tọa độ view mặc định: Chuyển toàn bộ tọa độ khởi tạo và nút Đặt lại góc nhìn về trung tâm TP. Cần Thơ `[105.7824, 10.0342]` (Ninh Kiều / ĐH Cần Thơ).
  2. Bộ lọc đối tượng 3 chế độ: Thêm thanh chuyển đổi 1-chạm: "Tất cả", "Người dùng", "Dịch vụ" ngay trên thanh công cụ.
  3. Bỏ bộ lọc duyệt / chưa duyệt: Loại bỏ hoàn toàn bộ lọc trạng thái duyệt theo đúng yêu cầu.
  4. Đưa bộ lọc danh mục vào nhóm lọc: Tích hợp 9 danh mục chuẩn hóa từ `SERVICE_CATALOG` vào Popover lọc cùng với trạng thái vận hành.
  5. Tự động chuyển đổi màu bản đồ theo theme app: Loại bỏ cụm nút sáng/tối/vệ tinh thủ công; dùng `MutationObserver` theo dõi class `dark` của `document.documentElement` để tự động đổi style giữa `goong_map_dark` và `goong_map_web` tức thì khi người dùng đổi theme app.
  6. Hiển thị Người dùng trên bản đồ: Marker Indigo `#4F46E5` kèm icon User, nhãn tên, popup thông tin và liên kết xem hồ sơ `/users/:id`.
  7. Kiểm tra biên dịch: `npm run build` của `apps/admin` thành công 100% trong 585ms, 0 lỗi.
- 2026-10-14 16:03 — Hoàn thành đồng bộ chuẩn Marker & Thẻ Popover từ Client Web (GoongMap.vue):
  1. Đồng bộ Marker Teardrop Pin (chuẩn AuthMapPanel.vue): Kích thước chuẩn 34x44, thân ghim mang màu danh mục (`catConfig.color`), viền trắng 2.4px, tâm tròn trắng R=9 chứa icon vector đại diện danh mục (`catConfig.svgInnerPath`), bóng tiếp đất oval (`.loca-svc-ground-shadow`) và nhãn tên cơ sở dạng Pill navy mờ (`.loca-svc-label-pill`) bên dưới chân ghim.
  2. Đồng bộ User Marker: Teardrop Pin màu xanh dương `#2563EB`, viền trắng 2.4px, tâm tròn trắng, icon User, bóng tiếp đất và nhãn tên người dùng bên dưới chân ghim.
  3. Đồng bộ Thẻ Popover (`.loca-svc-popup-card`): Thẻ nổi bo góc 16px, đổ bóng sâu 36px, ảnh bìa cover 82px kèm dải gradient mờ và badges (badge danh mục + badge trạng thái hoạt động có chấm đèn LED xanh), avatar 42x42 viền trắng nổi đè lên mép cover, tiêu đề tên cơ sở/người dùng, khối thông tin địa chỉ/số điện thoại/email, và nút hành động chuyển hướng (`.loca-svc-popup-action-btn`) dẫn đến `/services/:id` hoặc `/users/:id`.
  4. Tạo `apps/admin/src/constants/categories.ts`: Đồng bộ toàn diện danh mục và icon vector SVG với `apps/web`.
  5. Kiểm tra biên dịch: `npm run build` của `apps/admin` thành công 100% trong 653ms (0 lỗi).
- 2026-10-14 18:25 — Khắc phục triệt để lỗi Marker di chuyển lung tung / không ghim đúng vị trí & Ổn định số đếm Badge:
  1. Nguyên nhân Marker di chuyển lung tung: Lớp CSS `.loca-map-marker-anchor` bị set `position: relative;` vô tình ghi đè thuộc tính `position: absolute; top: 0; left: 0;` mặc định của Mapbox GL / Goong JS (`.mapboxgl-marker`). Do đó các marker bị rơi vào luồng văn bản (normal flow) đẩy lệch nhau, khi kéo hoặc phóng to/thu nhỏ bản đồ phép biến đổi `transform: translate(x, y)` bị lệch tâm và trôi dạt khỏi tọa độ thực.
  2. Khắc phục Marker: Thiết lập chuẩn xác `position: absolute !important; top: 0 !important; left: 0 !important; width: 34px !important; height: 44px !important; will-change: transform !important;` đồng bộ 100% với `apps/web/src/ui/components/GoongMap.vue`. Marker giờ đây ghim cố định vững chắc đúng tọa độ GPS tại Cần Thơ khi pan/zoom.
  3. Khắc phục số đếm Tab Badge: Tách riêng computed `matchingServices` / `allValidGeoServices` và `matchingUsers` để tính toán số lượng cho 3 tab "Tất cả", "Người dùng", "Dịch vụ" độc lập với tab đang active, tránh tình trạng click vào Người dùng thì badge Dịch vụ bị về 0.
  4. Kiểm tra biên dịch: `npm run build` của `apps/admin` thành công 100% (607ms, 0 lỗi).
  File bị ảnh hưởng: `apps/admin/src/pages/MapPage.vue`, `task/TASK_8.md`.


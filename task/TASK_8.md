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


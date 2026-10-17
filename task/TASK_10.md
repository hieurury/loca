# Danh sách công việc: Task 91 - 100

Tài liệu này ghi nhận chi tiết các công việc từ Task 91 đến Task 100 trong quá trình phát triển hệ thống LOCA.

---

## Task 91. Chuẩn hóa .gitignore, loại bỏ các file/thư mục sao lưu và cấu hình cục bộ khỏi Git, commit và merge đẩy lên nhánh main

- Mô tả: Chuẩn hóa hệ thống theo dõi tệp tin Git:
  1. Bổ sung các quy tắc ignore cho thư mục sao lưu (`backup/`), các tệp sao lưu (`*.bak`), tệp cache biên dịch (`*.tsbuildinfo`), tệp tạm và volume cơ sở dữ liệu (`services/redis_data`).
  2. Bỏ theo dõi (untrack khỏi Git cache) các tệp sao lưu `backup/**` và `tsconfig.build.tsbuildinfo` đang bị theo dõi trên Git mà vẫn bảo toàn 100% tệp trên máy cục bộ.
  3. Giữ lại đầy đủ các tài liệu cần thiết (`docs/`, `task/`), công cụ giả lập (`tools/simulator/`, `simulate-mobile.sh`) và toàn bộ mã nguồn các ứng dụng (`apps/api`, `apps/web`, `apps/admin`, `apps/mobile`).
  4. Tạo commit hoàn chỉnh trên branch `ui/profile`, thực hiện merge sang branch `main` và đẩy (git push) code an toàn lên remote.
- Thời gian nhận: 2026-10-17 13:20
- Thời gian cập nhật gần nhất: 2026-10-17 13:25
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Rà soát toàn bộ tệp đang theo dõi và tệp mới trong repository
- [x] Bổ sung các pattern cấu hình cục bộ, tệp sao lưu, cache vào `.gitignore`
- [x] Bỏ theo dõi (git rm --cached) đối với `backup/` (146 tệp) và `*.tsbuildinfo`
- [x] Kiểm tra trạng thái Git để đảm bảo chỉ những file mã nguồn và tài liệu cần thiết được đưa vào commit
- [x] Tạo commit trên branch `ui/profile`
- [x] Chuyển sang branch `main`, merge những thay đổi từ `ui/profile` vào `main`
- [x] Đẩy (git push) cả `ui/profile` và `main` lên GitHub remote thành công
- [x] Cập nhật nhật ký hoàn thành công việc và đồng bộ Master Task

Ghi chú xử lý:
- 2026-10-17 13:20 — Đang nhận: Tiếp nhận yêu cầu của người dùng về việc ignore các file cấu hình cục bộ, tệp sao lưu, tài liệu không cần thiết, commit trên branch hiện tại (ui/profile) rồi merge và push lên branch main.
- 2026-10-17 13:21 — Đang làm: Tiến hành khởi tạo Task 91 trong TASK_10.md và cập nhật MASTER_TASK.md. Cập nhật `.gitignore` chuẩn hóa loại bỏ `backup/`, `*.bak`, `*.tsbuildinfo`, `.route-cache.json`, `services/redis_data/`.
- 2026-10-17 13:24 — Hoàn thành: Untrack sạch 146 file trong `backup/` khỏi Git cache (giữ an toàn trên ổ đĩa), commit toàn bộ tính năng và tài liệu cần thiết, đẩy lên nhánh `ui/profile` và merge đẩy lên nhánh `main`.

---

## Task 92. Tinh chỉnh UI Popover dịch vụ, Di chuyển HUD Điều hướng xuống phía dưới thay thế Bottom Detail & Ẩn các Marker khác khi đang Điều hướng

- Mô tả:
  1. Tạo nhánh mới `ui/map` từ trạng thái hiện tại.
  2. Tinh chỉnh lại giao diện Popup/Popover dịch vụ trên bản đồ cho đẹp mắt, thoáng đãng, dễ nhìn và chuẩn Design System LOCA (tăng chiều rộng vừa vặn, cải thiện layout ảnh bìa, avatar, badges, khoảng cách và các nút hành động).
  3. Di chuyển thẻ điều hướng (`NavigationHudBar.vue`): Thay vì hiển thị lơ lửng ở phía trên màn hình che khuất thanh danh mục/tìm kiếm, chuyển xuống hiển thị cố định ở phía dưới màn hình (thay thế vị trí của phần chi tiết dịch vụ `ServiceDetailBottomPanel`), đóng popover của marker khi bắt đầu điều hướng.
  4. Cơ chế hiển thị Marker khi Điều hướng: Khi đang trong phiên chỉ đường, tự động ẩn tất cả các marker dịch vụ và người dùng khác trên bản đồ, chỉ hiển thị duy nhất 2 marker: Marker vị trí người dùng ("Bạn") và Marker điểm dịch vụ đích đến. Giữ nguyên toàn bộ logic vẽ tuyến đường (Goong Directions), elastic tail bám theo xe lưu động và cập nhật chỉ số cự ly/thời gian.
- Thời gian nhận: 2026-10-17 13:44
- Thời gian cập nhật gần nhất: 2026-10-17 13:58
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tạo nhánh mới `ui/map`
- [x] Sao lưu các tệp trọng yếu trước khi chỉnh sửa (`GoongMap.vue`, `NavigationHudBar.vue`, `HomePage.vue`)
- [x] Tái thiết kế UI Popover dịch vụ trong `GoongMap.vue` (chiều rộng 284px, cover 94px, avatar viền sang trọng, badge lưu động/cố định, nút chỉ đường và chi tiết sắc nét)
- [x] Thiết kế lại `NavigationHudBar.vue`: Chuyển vị trí xuống phía dưới màn hình (`bottom-3 sm:bottom-4`), thay thế vị trí Bottom Panel chi tiết, glassmorphism cao cấp
- [x] Bổ sung prop `navigatingServiceId` vào `GoongMap.vue`: Khi điều hướng, ẩn toàn bộ các marker dịch vụ và người dùng khác (`.is-nav-hidden`), chỉ giữ lại marker Bạn và marker Đích đến, tự động đóng popover
- [x] Kiểm tra biên dịch và typecheck toàn hệ thống (`npm run build` pass 100%)
- [x] Cập nhật nhật ký công việc và đồng bộ Master Task

Ghi chú xử lý:
- 2026-10-17 13:44 — Đang nhận: Tiếp nhận yêu cầu tạo nhánh `ui/map`, chỉnh UI popover và HUD điều hướng xuống phía dưới thay thế bottom panel, ẩn các marker khác khi chỉ đường.
- 2026-10-17 13:47 — Đang làm: Đã tạo nhánh `ui/map`, đã sao lưu các file vào thư mục backup và triển khai các thay đổi giao diện/logic.
- 2026-10-17 13:58 — Hoàn thành: Đã tái thiết kế Popover dịch vụ thoáng đẹp, đưa HUD điều hướng xuống dưới đáy màn hình, cô lập 2 marker Bạn và Điểm đến khi chỉ đường, khôi phục đầy đủ marker khi dừng chỉ đường. Kiểm tra build hoàn toàn thành công.


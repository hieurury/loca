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

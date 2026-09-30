---
name: kien-truc-va-nhat-ky-cong-viec
description: >
  Quy trình bắt buộc để ghi nhận kiến trúc hệ thống, nhật ký công việc (task log) và sao lưu (backup)
  trong quá trình phát triển dự án. Phải dùng skill này bất cứ khi nào agent thiết kế, tạo mới, chỉnh sửa
  kiến trúc/cấu trúc thư mục/module của dự án; bất cứ khi nào agent bắt đầu, đang xử lý, tạm dừng hoặc
  hoàn thành một công việc (task); và bất cứ khi nào agent chỉnh sửa một file quan trọng hoặc thay đổi lớn
  cần sao lưu. Áp dụng cho mọi dự án phần mềm (web, mobile, backend, embedded) mà agent tham gia phát triển,
  kể cả khi người dùng không nhắc trực tiếp đến "task log", "backup" hay "kiến trúc".
---

# Skill: Kiến trúc & Nhật ký công việc

Skill này quy định cách agent phải ghi lại **kiến trúc hệ thống**, **nhật ký công việc (task log)** và
**sao lưu (backup)** trong suốt quá trình phát triển dự án, để bất kỳ ai (kể cả một agent khác hoặc một
phiên làm việc khác) đọc vào cũng hiểu được dự án đang ở đâu, đã làm gì, đang làm gì và vì sao.

Nguyên tắc xuyên suốt: **rõ ràng, đủ ý, không dài dòng, không dùng emoji vô nghĩa**. Dùng cú pháp văn bản
thuần (heading `#`, gạch đầu dòng `-`, in đậm `**...**`, checklist `[ ]` / `[x]`) để phân cấp và làm nổi
bật thông tin, tuyệt đối không dùng emoji để trang trí hoặc thay thế cho nội dung.

---

## 1. Tài liệu kiến trúc phân rã theo module

Để đảm bảo tài liệu kiến trúc dễ đọc, dễ bảo trì và không bị quá tải khi dự án phát triển lớn, tài liệu
được tổ chức theo mô hình phân rã:

```text
docs/
├── ARCHITECTURE.md                  # Trang tổng quan & mục lục điều hướng trung tâm
└── architecture/                    # Thư mục chứa tài liệu chi tiết cho từng module
    ├── backend-api.md               # Chi tiết kiến trúc API Server (NestJS, modules, auth, endpoints)
    ├── frontend-web.md              # Chi tiết kiến trúc Web Client (Vue 3, Tailwind, Router, Store)
    ├── mobile.md                    # Chi tiết kiến trúc Mobile Client (Expo / Flutter)
    ├── database-services.md         # Schema PostgreSQL, PostGIS, Docker, indexing không gian
    └── data-flows.md                # Luồng dữ liệu quan trọng (Realtime GPS, WebSocket, Tra cứu)
```

### Khi nào phải cập nhật

- Trước khi bắt đầu code cho một module/chức năng mới lần đầu: phải phác thảo kiến trúc vào file tương ứng trong `docs/architecture/`.
- Ngay sau khi thêm, xóa, đổi tên hoặc đổi vai trò của một file/thư mục/module có ảnh hưởng đến cấu trúc dự án.
- Ngay sau khi thay đổi luồng giao tiếp giữa các thành phần (API mới, thay đổi schema DB, thêm service...).
- Đây không phải việc làm "cuối phiên" — cập nhật ngay khi thay đổi xảy ra, không dồn lại.

### Nội dung của file tổng quan (`docs/ARCHITECTURE.md`)

Là trang chỉ mục điều hướng (Index Hub), luôn phản ánh đúng trạng thái hiện tại của dự án:
1. **Tổng quan kiến trúc** — mô hình tổng thể (Client-Server, Realtime Map, Spatial Computing) và tech stack.
2. **Sơ đồ cấu trúc thư mục toàn dự án** — cây thư mục ở mức tổng quan các app và service.
3. **Bảng mục lục liên kết tới các tài liệu chi tiết**:

   | Thành phần | File tài liệu chi tiết | Trạng thái |
   | --- | --- | --- |
   | Backend API | `docs/architecture/backend-api.md` | Hoạt động (Health/Ping) |
   | Web Client | `docs/architecture/frontend-web.md` | Hoạt động (Base UI & Ping) |
   | Mobile Client | `docs/architecture/mobile.md` | Khung kiến trúc |
   | Database & GIS | `docs/architecture/database-services.md` | Docker PostGIS 16 |
   | Luồng dữ liệu | `docs/architecture/data-flows.md` | Đang phác thảo |

4. **Lịch sử thay đổi kiến trúc toàn cục**:

   | Ngày | Thành phần | Thay đổi | Lý do |
   | --- | --- | --- | --- |

### Nội dung của từng file chi tiết trong `docs/architecture/<module>.md`

Mỗi file module tập trung sâu vào phần kỹ thuật của module đó:
- Danh sách file/thư mục nội bộ và vai trò cụ thể.
- Bảng API endpoints / Database tables / Store state của module.
- Các phụ thuộc (dependencies) và ràng buộc kỹ thuật.
- Lịch sử thay đổi cục bộ của module.

---

## 2. Nhật ký công việc: Master Task và các file Task chi tiết

Thư mục lưu trữ: `task/` (hoặc `docs/tasks/`).

Để loại bỏ hoàn toàn việc phải tìm kiếm, lục lọi xem task gần nhất đang làm là gì hoặc tổng số công việc
đã thực hiện, hệ thống nhật ký sử dụng cơ chế: **1 file điều khiển trung tâm (Master Task)** kết nối với
**các file task phân đoạn (Task chunks)**.

### A. File điều khiển trung tâm (`task/MASTER_TASK.md`)

File này là điểm đến đầu tiên bắt buộc của agent trước khi bắt đầu bất kỳ hành động nào. Nó cung cấp:
1. **Bảng chỉ số nhanh (Quick Metrics)**:
   - Tổng số task đã tạo: `<N>`
   - Task gần nhất đang thực hiện: `[Task ID] - [Tên Task]` (trỏ link đến dòng trong file tương ứng)
   - Task gần nhất đã hoàn thành: `[Task ID] - [Tên Task]`
   - Thống kê trạng thái: `Hoàn thành: X | Đang làm: Y | Đang nhận: Z | Chưa hoàn thành: W`
2. **Bảng tra cứu danh sách file task (Task Files Index)**:
   Giúp định vị ngay file task nào đang được ghi tiếp (chưa đầy 10 mục):

   | File | Khoảng Task | Số lượng hiện tại | Tình trạng | Ghi chú |
   | --- | --- | --- | --- | --- |
   | `task/TASK_1.md` | Task 01 - 10 | 1/10 | Đang mở | Ghi nhận task khởi tạo |
   | `task/TASK_2.md` | Task 11 - 20 | 0/10 | Chưa tạo | Sẽ mở khi TASK_1 đầy |

3. **Bảng tóm tắt toàn bộ danh sách task (Task Summary List)**:
   Mỗi dòng đại diện cho một task với link điều hướng nhanh:

   | ID | Tên công việc | File lưu trữ | Trạng thái | Ngày cập nhật |
   | --- | --- | --- | --- | --- |
   | Task 01 | Khởi tạo dự án LOCA | `task/TASK_1.md` | Hoàn thành | 2026-09-21 |

### B. Các file task chi tiết (`task/TASK_n.md`)

- Mỗi file chứa tối đa **10 công việc**. Đặt tên tuần tự: `TASK_1.md`, `TASK_2.md`, `TASK_3.md`, ...
- Khi file `TASK_n.md` đạt đủ 10 mục, tạo file `TASK_(n+1).md` và cập nhật thông tin này vào `MASTER_TASK.md`.
- Cấu trúc chuẩn của từng mục công việc:

```markdown
## Task <Số thứ tự>. <Tên công việc>

- Mô tả: <mô tả ngắn gọn, đủ ý về mục tiêu công việc>
- Thời gian nhận: <ngày giờ nhận việc>
- Thời gian cập nhật gần nhất: <ngày giờ>
- Trạng thái: Đang nhận | Đang làm | Hoàn thành | Chưa hoàn thành

Danh sách công việc con:
- [ ] <việc nhỏ 1>
- [ ] <việc nhỏ 2>
- [x] <việc nhỏ đã xong>

Ghi chú xử lý:
- <ngày giờ> — Đang nhận: <ghi nhận vừa nhận việc, phạm vi dự kiến>
- <ngày giờ> — Đang làm: <đang làm gì, vướng ở đâu nếu có>
- <ngày giờ> — Hoàn thành: <tóm tắt kết quả, file bị ảnh hưởng>
  (hoặc)
- <ngày giờ> — Chưa hoàn thành: <lý do dừng, phần nào xong, phần nào chưa, người sau cần làm tiếp gì>
```

### Quy tắc bắt buộc khi ghi nhận Task:

1. **Ghi nhận "Đang nhận" ngay lập tức**: Phải ghi vào file `TASK_n.md` và cập nhật `MASTER_TASK.md` ngay khi
   bắt đầu nhận việc từ người dùng, trước khi chạy bất kỳ lệnh code nào.
2. **Cập nhật tiến độ "Đang làm"**: Cập nhật mỗi khi có thay đổi quan trọng hoặc chuyển giai đoạn.
3. **Đóng task chuẩn xác**:
   - Khi xong: Đặt trạng thái "Hoàn thành", ghi tóm tắt kết quả và các file thay đổi.
   - Khi không xong hoặc dừng dở dang: Đặt trạng thái "Chưa hoàn thành", ghi rõ nguyên nhân và hướng dẫn cụ thể
     để agent tiếp theo có thể tiếp tục ngay lập tức mà không phải suy đoán.
4. **Đồng bộ Master Task**: Bất cứ khi nào tạo task mới hoặc thay đổi trạng thái task trong `TASK_n.md`, agent
   phải đồng bộ ngay thông tin vào `MASTER_TASK.md`.

---

## 3. Sao lưu (Backup)

### Khi nào phải backup

- Trước khi sửa một file có ảnh hưởng lớn đến kiến trúc hoặc logic cốt lõi (vd: file cấu hình chính, schema
  database, module trung tâm).
- Trước một đợt sửa đổi lớn hoặc tái cấu trúc (refactor) nhiều file cùng lúc.
- Trước khi thực hiện thao tác có rủi ro khó khôi phục (xóa, ghi đè hàng loạt, đổi cấu trúc dữ liệu).

Không backup tràn lan cho mọi thay đổi nhỏ — chỉ backup khi mức ảnh hưởng đủ lớn để việc mất bản gốc gây
chậm tiến độ hoặc hỏng kiến trúc không cứu vãn được.

### Cách thực hiện

- Vị trí lưu: `backup/<đường-dẫn-gốc-rút-gọn>/<tên-file>_<YYYYMMDD-HHmm>.<đuôi-file-gốc>`.
- Không backup vào cùng thư mục với file gốc.
- Sau khi backup, ghi lại trong "Ghi chú xử lý" của task tương ứng:
  - Vị trí file gốc.
  - Vị trí file backup.
  - Tóm tắt đã thay đổi gì so với bản backup (ngắn gọn, đủ hiểu).

---

## 4. Quy tắc trình bày chung

- Không dùng emoji trang trí hoặc emoji thay cho trạng thái/ý nghĩa (không dùng dấu tick xanh, dấu X đỏ,
  biểu tượng cảnh báo... dạng emoji). Dùng chữ thuần: "Hoàn thành", "Chưa hoàn thành", "Đang làm", "Đang nhận", checklist `[ ]`/`[x]`.
- Dùng heading, gạch đầu dòng, bảng markdown để phân cấp — không viết đoạn văn dài thay cho danh sách khi
  liệt kê nhiều mục.
- Ngắn gọn nhưng đủ ý: một dòng mô tả nên trả lời được "cái gì, ở đâu, vì sao" mà không cần đọc thêm gì khác.
- Ngôn ngữ nhất quán với ngôn ngữ làm việc của dự án (ở đây là tiếng Việt), trừ tên biến/hàm/đường dẫn kỹ thuật.

---

## 5. Quy trình tóm tắt khi agent nhận một công việc mới

Mỗi khi bắt đầu một lượt yêu cầu mới, agent thực hiện tuần tự:

1. **Kiểm tra Master Task**: Đọc `task/MASTER_TASK.md` để nắm ngay:
   - Task gần nhất là gì, trạng thái ra sao.
   - File task nào đang mở (`TASK_n.md`) và còn bao nhiêu chỗ trống (< 10 mục).
2. **Đọc Kiến trúc liên quan**: Đọc `docs/ARCHITECTURE.md` và file chi tiết trong `docs/architecture/<module>.md`
   liên quan đến phạm vi sắp làm việc.
3. **Mở Task mới**:
   - Mở file `TASK_n.md` hiện tại (nếu đã đủ 10 mục thì tạo `TASK_(n+1).md`).
   - Ghi entry task mới với trạng thái "Đang nhận" và checklist dự kiến.
   - Cập nhật số liệu và task đang active trong `task/MASTER_TASK.md`.
4. **Sao lưu an toàn**: Nếu công việc chạm vào file trọng yếu/cấu hình/schema, tiến hành sao lưu vào `backup/`
   và ghi chú đường dẫn backup vào task entry.
5. **Thực thi công việc**: Cập nhật trạng thái "Đang làm" khi có tiến độ đáng kể.
6. **Hoàn tất & Đồng bộ**:
   - Cập nhật tài liệu kiến trúc (`docs/architecture/` và `docs/ARCHITECTURE.md`) nếu có thay đổi cấu trúc/luồng dữ liệu.
   - Chuyển trạng thái task thành "Hoàn thành" (hoặc "Chưa hoàn thành" nếu dở dang).
   - Cập nhật đồng bộ lại `task/MASTER_TASK.md`.

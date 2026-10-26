# Quy trình theo phạm vi

## Phân loại công việc

| Loại | Phạm vi | Ghi nhận |
| --- | --- | --- |
| SMALL | Lỗi nhỏ, chỉnh UI hoặc nội dung | Không bắt buộc tạo TASK_n; cập nhật CURRENT khi cần tiến độ/bàn giao |
| STANDARD | Thêm hoặc chỉnh chức năng | Tạo task chi tiết khi cần theo dõi riêng; ghi mục tiêu, phạm vi, thay đổi và kết quả |
| ARCHITECTURAL | Kiến trúc, schema hoặc nghiệp vụ quan trọng | Phân tích tác động và phác thảo trước; tạo task chi tiết, kiểm tra sau khi sửa |

Phân loại theo tác động thực tế, không chỉ theo số file. Thao tác chỉ đọc không tự tạo task, backup hoặc ghi log.
Công việc dài/chuyển phiên cần CURRENT đủ mục tiêu, trạng thái, bằng chứng, blockers và bước tiếp theo.

## Trách nhiệm các file task

- CURRENT: trạng thái hiện hành, công việc tiếp tục và bàn giao; không sao chép toàn bộ lịch sử.
- INDEX: ánh xạ ID tới file và chất lượng nguồn chi tiết; không sao chép mô tả task.
- MASTER_TASK: nhật ký tổng hợp lâu dài, chỉ đọc khi đối chiếu hoặc cần cập nhật bản tóm tắt liên quan.
- TASK_n: mô tả chi tiết, thời gian nhận/cập nhật, mục tiêu, phạm vi, checklist, thay đổi, bằng chứng và kết quả.
- Trạng thái: Đang nhận, Đang làm, Hoàn thành, Chưa hoàn thành. Chỉ ghi Hoàn thành khi đủ bằng chứng; nếu dừng, ghi phần còn lại và cách tiếp tục.

Khi tạo task mới:
1. Tra INDEX, đối chiếu ID đã cấp trong MASTER_TASK và file chi tiết liên quan; chọn ID tăng tiếp theo, không tái sử dụng hoặc lấp khoảng thiếu.
2. Ghi TASK_n tối đa 10 task/file; chỉ tạo file kế tiếp khi thực sự cần task mới. Không tạo file dự kiến rỗng.
3. Thêm tóm tắt và cập nhật chỉ số liên quan ở MASTER_TASK; bảo toàn lịch sử, không nhân đôi dòng hoặc tự sửa mâu thuẫn cũ.
4. Cập nhật ánh xạ INDEX và trạng thái CURRENT. Không chép chi tiết task vào hai file này.
5. Khi tiến độ đổi đáng kể hoặc bàn giao, đồng bộ trạng thái task và tổng hợp liên quan; kiểm tra các nguồn không mâu thuẫn.

Giữ mô tả, checklist và ghi chú cũ. MISSING_DETAIL là chưa tìm đủ mô tả; PARTIAL_STRUCTURE là có nội dung nhưng cấu trúc thiếu/hỏng.
Không tự dựng lịch sử hoặc phục hồi heading khi bằng chứng chưa đủ; ghi nguồn và giới hạn độ tin cậy.
Được sửa file dirty/untracked trong phạm vi giao sau khi đọc trạng thái mới nhất, đánh giá và bảo toàn thay đổi sẵn có; kiểm tra diff sau sửa.
Nếu có chỉnh sửa đồng thời/xung đột không thể bảo toàn, bỏ qua file và báo cáo; không dùng dirty/untracked làm lý do từ chối mọi sửa đổi.

## Kiến trúc và tài liệu

- Trước phát triển module mới, phác thảo vai trò, ranh giới, phụ thuộc và luồng liên quan.
- Trước đổi kiến trúc, schema hoặc nghiệp vụ quan trọng, phân tích tác động tới thành phần, dữ liệu, tương thích, rủi ro và cách kiểm tra/khôi phục.
- Ghi quyết định kiến trúc quan trọng, lý do và đánh đổi trong tài liệu developer liên quan.
- Khi thiết kế thay đổi, cập nhật tài liệu kiến trúc trong cùng công việc, trước bàn giao; chỉ đọc/sửa phần thuộc phạm vi được phép.
- Product độc lập với source: khái niệm lớp, quan hệ, vai trò, quy tắc và luồng; không đường dẫn file triển khai, DTO, endpoint, trạng thái implement hay nhật ký refactor.
- Developer được mô tả source, framework, API, DTO, database, migration, deployment và kiểm chứng.
- Không suy ra trạng thái sản phẩm từ tên file hoặc sự vắng mặt của code; giữ yêu cầu chưa triển khai.
- Sửa link chỉ khi xác minh chắc chắn và được phép; kiểm tra đường dẫn tương đối, anchor và backlink nếu có di chuyển được duyệt.

## Git, secrets và backup theo rủi ro

- Dùng Git status/diff làm kiểm soát chính; diff chưa commit không phải bản sao lưu độc lập. Commit chỉ khi người dùng yêu cầu.
- Không backup mọi sửa đổi nhỏ. Backup bổ sung trước thay đổi rủi ro cao, khó khôi phục hoặc có yêu cầu riêng, trong phạm vi được duyệt.
- Trước thay đổi rủi ro cao, xác định dữ liệu cần giữ, cách restore và kiểm chứng; nếu chưa có phương án khả thi thì báo cáo trước thao tác phụ thuộc.
- Backup mới không chứa secrets; chọn lọc nội dung không nhạy cảm, không sao chép .env, credential hoặc log có secret.
- Nếu cần tạo backup, dùng vị trí riêng, không ghi đè; ghi nguồn, đích có timestamp, lý do, phạm vi và cách restore trong task. Không đặt cạnh file gốc.
- Không xóa, sửa hoặc di chuyển backup hiện có; không đọc .env trong backup và không coi đó là cấu hình.
- Tránh đọc secrets từ mọi nguồn; không xuất giá trị nhạy cảm từ tài liệu, log, cấu hình hoặc công cụ.
- Không tự commit/push/merge, clean/reset --hard, rewrite history, deploy, rotate secret hoặc chạy migration.

## Bàn giao

Dùng tiếng Việt, heading, bảng hoặc checklist rõ ràng; không emoji trang trí.
Nêu file thay đổi, lý do, kiểm tra, giới hạn và bước tiếp theo; cập nhật CURRENT theo trạng thái đã xác minh.

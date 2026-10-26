---
name: kien-truc-va-nhat-ky-cong-viec
description: >
  Dùng khi cần bàn giao công việc dài/chuyển phiên, quản lý tiến độ task,
  review/thay đổi thiết kế kiến trúc hoặc lập backup cho thay đổi lớn có rủi ro.
  Không tự ghi nhật ký hoặc đọc lịch sử cho thao tác chỉ đọc.
---

# Kiến trúc và nhật ký theo nhu cầu

- Khi cần tiến độ, đọc [CURRENT](../../../task/CURRENT.md).
- Khi tra lịch sử, đọc [INDEX](../../../task/INDEX.md), rồi chỉ TASK_n liên quan.
- MASTER_TASK chỉ dùng đối chiếu tổng hợp; không bắt buộc đọc trước mọi việc.
- Khi thay đổi kiến trúc, chỉ đọc tài liệu và source liên quan trong phạm vi được duyệt.
- Công việc dài/chuyển phiên, cập nhật task hoặc backup rủi ro lớn: đọc [quy trình](references/workflow.md).
- Được sửa tiếp file dirty/untracked trong phạm vi giao sau khi đọc trạng thái mới nhất, bảo toàn nội dung có sẵn và kiểm tra diff; xung đột thì bỏ qua/báo cáo.
- Module mới: phác thảo trước; đổi kiến trúc: phân tích tác động, ghi quyết định và cập nhật tài liệu liên quan.
- Không backup mỗi sửa đổi nhỏ; Git diff là kiểm soát chính, commit cần yêu cầu của người dùng.

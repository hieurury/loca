# Chuẩn bị reset tài khoản

User xác nhận phạm vi chuẩn bị: xóa toàn bộ tài khoản và dữ liệu dịch vụ/lịch sử liên quan, giữ danh mục/loại/quyền loại/cấu hình hệ thống. **Chưa duyệt thao tác xóa thực tế ở bước này.**

Snapshot chỉ đọc có13tài khoản,13dịch vụ;26bảng dự kiến clear,5bảng giữ. [Counts](reset-impact.json) và [FK graph](current-fk-plan.json) không chứa hàng dữ liệu hay credentials. [SQL review](reset-plan.sql) có danh sách rõ, kết thúcROLLBACK và chưa chạy. Không TRUNCATE CASCADE, không disable FK.

Giữ nguyên:

- `booking.policy`
- `public.config_modules`
- `public.service_categories`
- `public.service_type_modules`
- `public.service_types`

Giữ cả dữ liệu địa lý hệ thống spatial_ref_sys. Xóa cả booking.commands dù không có FK vì receipt cũ chứa identity/kết quả của tài khoản. admin audit thuộc lịch sử liên quan sẽ được xóa theo phạm vi user xác nhận; số liệu và backup phải có trước cutover. Nếu workflow schema được áp dụng sau snapshot này, các bảng sessions/events/positions/commands/reports phải được đưa vào danh sách reset và đối chiếu FK lại trước khi thực hiện.

Trước thực hiện: fresh encrypted backup và restore verification được duyệt; dừng API ghi/simulator; so fingerprint5bảng giữ; xác nhận lại số lượng và danh sách người dùng cung cấp. Sau reset: seed10account bằng đúng email/password user cung cấp (hai email đã sửa theo xác nhận); không log password, không đổi mật khẩu tài khoản cũ để giả làm reset. Bật dịch vụ/booking/module chỉ theo kịch bản kiểm thử được duyệt, không ẩn trong nút Chạy simulator.

Session/refresh/verification và vị trí cũ đều cần xóa; khởi động lại API để tránh cache trạng thái cũ. Không FLUSHALL Redis vì có thể có dữ liệu ngoài phạm vi; chỉ invalidate key namespace được xác minh là liên quan tài khoản cũ. Không xóa uploads/backup, không đổi.env.

Gate Task158 vẫn còn: chưa được phép sao chép full dữ liệu hiện tại để diễn tập backup; chưa rollout hai migration lên loca_db. Không suy diễn yêu cầu chuẩn bị reset thành phép bỏ qua backup hoặc thao tác destructive.

# Tự động tiếp nhận theo phiên vận chuyển — Task194

User duyệt ngày11/11/2026: nhận kết nối thì ngừng tiếp nhận, kết thúc thì tự tiếp nhận lại. Quyết định thay việc giữ providerBusy sau đóng và yêu cầu bấm sẵn sàng của Task192. Không điều hành việc giao hàng hoặc tự xác nhận giao thành công.

Nguồn chặn nhận mới là phiên COLLECTION đang ACCEPTED/PICKED_UP/DELIVERED; cờ providerBusy trong lịch sử đã đóng không được giữ tài xế bận. Đọc theo quy tắc mới nên không cần sửa lịch sử/DB để gỡ các phiên cũ. Guard và metadata Web phải dùng cùng quy tắc, khóa owner trong giao dịch khi nhận/đóng.

Khi nhận trực tiếp hoặc chọn đề nghị, giao dịch chuyển các hồ sơ delivery đang AVAILABLE của owner sang BUSY (vẫn online và trên bản đồ, ngừng nhận mới), lưu ID và timestamp đã tự đổi trong JSON phiên, chỉ phục hồi khi timestamp chưa bị thao tác khác thay đổi. Khi kết thúc, chỉ phục hồi các hồ sơ đó nếu còn BUSY, còn active và không còn phiên vận chuyển đang phục vụ; không tự bật hồ sơ offline/tạm dừng/đình chỉ. Không bật online thay chủ sở hữu hoặc tạo sự hiện diện Redis mới. Công bố trạng thái sau commit; mất broadcast có refresh/poll dự phòng.

Nút Tiếp tục cho phép hoàn thiện nháp; việc gửi vẫn kiểm tra khả dụng hiện hành. Dịch vụ đang bận phải có thông báo rõ cạnh nút, không để người dùng kẹt ở bước địa chỉ mà không biết lý do. Bỏ bước sẵn sàng thủ công sau kết thúc trong UI mới, vẫn giữ lệnh cũ cho tương thích và không cho lệnh này giải phóng phiên khác đang phục vụ.

Kiểm tra: domain tự giải phóng; API bỏ cờ cũ khỏi busy; giao dịch presence cùng session và concurrency hai hồ sơ; không phục hồi PAUSED/OFFLINE; cả hai vai thấy đúng khả dụng; Web hồi quy nút Tiếp tục/khóa gửi; Flutter tự sẵn sàng; PostgreSQL tạm và browserfixture. Không migration, không sửa dữ liệu thật để dựng kiểm thử.


Kết quả và giới hạn: [review Task194](../reviews/availability-194/README.md).

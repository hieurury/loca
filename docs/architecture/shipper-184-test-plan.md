# Giao hộ 24h — đăng ký và nghiệm thu Web/Mobile

Ngày2026-11-03. Tài khoản người dùng chỉ định, được giữ bền vững; không phải tài khoản test tự sinh. Credential và hai tọa độ mô phỏng nằm trong bảng riêng owner-only, không sao chép ở đây.

## Hiện trạng đã kiểm tra
- Tạo/xác thực tài khoản qua API, login HTTP200. Không đổi credential tài khoản khác. Bảng kiểm soát tăng từ11 lên12 dòng.
- Dịch vụ dự kiến van-tai-giao-nhan, danh mục Vận chuyển, locationType mobile. Hai điểm là đường mô phỏng, không công bố là tuyến phục vụ cố định. Không tự khai loại xe, tải hàng, giá, số điện thoại hoặc website.
- Chưa tạo hồ sơ vì cần liên hệ công khai: đã hỏi người dùng số điện thoại/website hoặc duyệt liên hệ minh họa.
- API service-connections hỗ trợ COLLECTION và module delivery; cần cấp cho loại hình qua Admin, provider chủ động bật module và online sau duyệt hồ sơ. Không coi nhãn shipper tự cấp quyền.
- Web có /local-connections, createCollection với serviceId là trực tiếp, không serviceId là nhận đề nghị.
- Flutter WorkspaceApi hiện gọi /connections và /connections/commands cho luồng public/ride; tìm source không thấy COLLECTION/createCollection hoặc service-connections. Chưa nghiệm thu giao diện thực tế, không lấy generic public request thay bằng chứng lấy–giao hộ.
- Test nền API connection.domain.spec:18/18 đạt, bao gồm chọn offer, lấy hàng/giao/nhận, hủy sau lấy và quyền riêng tư. Không thay thế test runtime/UI với shipper này.

## Ma trận thực hiện lần lượt
| Mục | Web | Mobile | Kết quả mong đợi |
|---|---|---|---|
| Hồ sơ/module/online | Chờ liên hệ | Chờ đối chiếu UI | Dịch vụ duyệt, đúng type, quyền delivery rõ |
| Chủ động | Chưa chạy | Chưa chạy | Khách chọn shipper→tạo lấy/giao→shipper nhận/từ chối |
| Bị động | Chưa chạy | Chưa chạy | Khách đăng nhu cầu→shipper đề nghị→khách chọn đúng một |
| Tiến độ | Chưa chạy | Chưa chạy | Nhận việc→đã lấy→đã giao→khách xác nhận nhận, đúng vai trò |
| Hủy/từ chối | Chưa chạy | Chưa chạy | Có lý do, hủy sau lấy không làm mất nghĩa vụ hàng đang giữ |
| Phiên bản/idempotency | Test nền đạt | Chưa chạy | Không nhận hai lần, stale409, không nhân đôi yêu cầu |
| Quyền riêng tư | Test nền đạt | Chưa chạy | Chưa chọn không lộ địa chỉ chính xác/đề nghị bên khác |
| Khôi phục | Chưa chạy | Chưa chạy | Tải lại/đăng nhập lại mở đúng phiên và lịch sử |

Ghi ID từng phiên test ngay khi tạo, dùng tiền tố QA184, không tạo account/hồ sơ ngoài danh sách; dọn dữ liệu tạm sau test trong phạm vi được phép và báo rõ nếu dọn bị chặn. Account/hồ sơ Giao hộ24h giữ lại. Không tiếp tục transaction cleanup183 khi chưa có duyệt lịch sử riêng.


Cập nhật: liên hệ đã được user cung cấp và hồ sơ đã tạo/duyệt; kết quả hiện hành tại [report](../reviews/shipper-184/README.md), thay trạng thái chờ liên hệ phía trên.

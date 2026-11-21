# Phạm vi giao diện Admin

## Quyết định thiết kế

- Taste app-screen: `framed-sheet`, seed `1350368607`, giữ palette/type hiện tại. Chọn vì quản trị làm việc dài với nhiều danh sách và hồ sơ.
- Cùng Web: Be Vietnam Pro đóng gói nội bộ, teal `#11695D`, coral `#B84D43`, nền xanh trung tính sáng/tối. Frame nhẹ, sheet trắng, navigation trung tính; không shadow trên panel.
- Câu hỏi chính: Tổng quan cần xử lý gì? Danh mục nào đang được phép dùng? Ai đã thay đổi đối tượng nào?
- Dấu hiệu riêng LOCA: logo ghim bản đồ, các khu vực dịch vụ/kết nối/du lịch và cấu hình tiếp nhận. Dữ liệu lấy từ API; không có sample/vanity metrics.
- Desktop: sidebar 232px, topbar48px, sheet inset8px, gutter24px. Tablet/điện thoại gập điều hướng; menu mở theo thao tác, sheet toàn màn hình trên điện thoại.

## Khả năng truy cập

| Khu vực | Phạm vi |
| --- | --- |
| Tổng quan | Số liệu API, hồ sơ chờ duyệt, đường dẫn quản trị; lỗi được hiển thị, không đổi lỗi thành số0 |
| Dịch vụ | Danh sách, hồ sơ, duyệt/từ chối, đình chỉ/gỡ, trạng thái, lịch sử hồ sơ qua các trang hiện có |
| Người dùng | Danh sách, chi tiết, khóa/mở khóa, đổi vai trò và xóa mềm USER |
| Du lịch | Địa điểm, phân loại, nhập dữ liệu, công khai/ẩn, báo cáo địa điểm hiện có |
| Tiếp nhận & chính sách | Sức chứa, thời hạn, xét hủy/hạn chế và nhật ký riêng hiện có |
| Danh mục & chức năng | CRUD danh mục/loại hình; tạo/sửa/ngừng chức năng; bật/tắt quyền chức năng trên liên kết loại hình đã được hỗ trợ |
| Nhật ký quản trị | Phân trang, lọc action/targetType, actor/time/target và chi tiết hệ thống trả về |

## Giới hạn cần giữ rõ

- API `PATCH /admin/service-types/:id/modules/:moduleId` chỉ bật/tắt liên kết đã tồn tại. Không dùng preset hiển thị để tạo quyền mới; liên kết chưa có hoặc mã chức năng không hỗ trợ bị từ chối. Bật yêu cầu danh mục/loại hình/chức năng active. Có khóa, kiểm tra trạng thái cũ, lý do và audit trong cùng transaction. Không có khái niệm chức năng bắt buộc trong mô hình hiện tại nên không tự đặt thêm hạn chế này.
- Không cung cấp xóa module vì có thể làm mất liên kết lịch sử; dùng ngừng sử dụng. Backend vẫn là nơi kiểm tra việc xóa phân loại có dữ liệu liên quan.
- Đổi vai trò và xóa mềm có lý do bắt buộc, xác nhận nêu tên tài khoản. API dùng chung advisory lock, đọc lại actor active ADMIN trong transaction; không tự đổi quyền/xóa bản thân; không xóa ADMIN. UI gửi expectedRole để ngăn quyết định từ dữ liệu cũ. Chỉ soft-delete USER, không xóa lịch sử/tham chiếu.
- Tổng quan đếm phê duyệt, không diễn giải APPROVED thành online hay đang nhận khách. Đã bỏ phần trăm tăng trưởng giả.
- Nhật ký tiếp nhận và nhật ký quản trị là hai nguồn; có đường dẫn riêng, không gộp và suy diễn tính đầy đủ của một nguồn.

## Kiểm tra source

- Taste lint shell + Dashboard + Catalog + Audit: 0 FAIL,0 WARN.
- API build và Admin build đạt. Bốn suite taxonomy/permission/module/account integrity: 49 tests đạt; bao gồm sai liên kết, inactive, unknown code, stale state, lý do và audit thất bại. Đây là unit tests với transaction giả lập; chưa chứng minh rollback trên DB thật.
- Thay đúng bốn literal màu cũ trong Admin sang màu Web, không đổi layout các màn hình cũ.
- Kiểm chứng browser và build toàn Admin được ghi trong bàn giao chung của task; ghi chú này không tự xác nhận API production hoặc thay đổi dữ liệu thật.

## Bảo toàn định danh chức năng và hiệu lực runtime

- Đổi mã hoặc xóa chức năng bị chặn nếu có bất kỳ liên kết loại hình hoặc cấu hình dịch vụ, kể cả liên kết tắt. Đổi tên/active vẫn được phép. Module update/delete khóa row và ghi audit cùng transaction.
- BookingStore nạp lại trạng thái type/category/module/grant trong mỗi command; ConnectionsService kiểm tra lại tại create/offer/accept/select. Đây là bằng chứng source, chưa phải nghiệm thu DB trực tiếp hoặc chạy đua transaction thật.
- Yêu cầu công khai theo danh mục cha có quy tắc riêng: domain booking bỏ qua enabled của module nhưng vẫn yêu cầu type/category active và dịch vụ đủ điều kiện. Do đó tắt module không đồng nghĩa chặn mọi yêu cầu công khai; UI nói rõ phạm vi và giữ hành vi hiện tại.
- Không có khái niệm chức năng bắt buộc trong mô hình để tự cấm tắt một quyền.

## Quản trị tài khoản

- `PATCH /admin/users/:id/role` nhận role, expectedRole tùy chọn và reason bắt buộc. `DELETE /admin/users/:id` nhận body `{reason}` bắt buộc. Các client cũ cần bổ sung reason trước khi gọi hai thao tác này.
- Giao diện cho xem lại lý do và vai trò trước khi xác nhận, tự khóa/xóa/đổi vai trò không được cung cấp. Khóa/mở khóa giữ hành vi chức năng nhưng dùng cùng advisory lock, đọc lại actor và cập nhật trạng thái/security/audit trong transaction để tránh ghi role cũ.
- Unit test hai quản trị viên hạ quyền chéo chứng minh thứ tự sau lock buộc đọc lại actor; mô hình test có mutex giả lập, chưa nghiệm thu cạnh tranh thật trên PostgreSQL.

- Audit chỉ công khai reason, oldRole/newRole thuộc USER|ADMIN, previousEnabled/isEnabled kiểu boolean; bỏ arbitrary metadata. Có unit tests cho việc lọc này.

- UserDetail theo dõi route id với generation guard; đổi target xóa draft/dialog và chặn kết quả tải/lưu chậm ảnh hưởng tài khoản khác.

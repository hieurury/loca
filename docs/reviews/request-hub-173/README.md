# Sidebar yêu cầu người dùng

Ba tab dùng chung dữ liệu thật từ snapshot phương tiện và đặt món, chỉ customerId của tài khoản hiện tại:

- Yêu cầu của tôi: yêu cầu công khai PENDING_OFFERS, chưa chọn dịch vụ.
- Đang xử lý: trực tiếp PENDING_ACCEPTANCE/ACCEPTED và món PENDING/ACCEPTED. Trạng thái chờ xác nhận được ghi rõ, không giả đã được nhận.
- Lịch sử: COMPLETED/READY/REJECTED/CANCELLED/EXPIRED. READY là kết thúc luồng đặt món theo mô hình hiện tại.

Tạo yêu cầu mới là nút dưới cùng. Không thêm API/polling/database. Bấm lịch sử mở chi tiết thật, nút quay lại trả về danh sách tập trung.

Build/typecheck,173tests đạt; browser lịch sử thật có ba dòng và mở chi tiết bị từ chối. Chưa tạo mới yêu cầu/vận hành hai role hoặc GPS vật lý trong lượt này. Ảnh lifecycle-history.png. route-selected.png và route-unselected.png kiểm chứng tuyến đã xóa khi bỏ chọn.

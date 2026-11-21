# Task196 — Review LOCA Demo báo cáo

[Hướng dẫn chạy và trình bày](../../../tools/simulator/report/README.md) · [Bảng điều khiển](http://127.0.0.1:5195/).

## Quyết định triển khai

API và web LOCA chạy cùng PostgreSQL/Redis tạm theo lượt. Bảng điều khiển dùng lại động cơ mô phỏng tuyến và các API sản phẩm. Đọc dữ liệu nguồn theo danh sách tài khoản cho phép và danh mục đã công bố. Giữ kiểm tra quyền sản phẩm và dọn toàn bộ dữ liệu trình diễn khi thoát.

## Dọn dữ liệu cũ

- Task195 đã dừng và container PostgreSQL RAM không còn. Launcher tạo tài khoản tổng hợp đã ngừng sử dụng. Bằng chứng cũ được giữ.
- Đã xóa các container PostgreSQL/Redis nghiệm thu Task121 và QA157 đã dừng cùng volume riêng. QA157 được kiểm tra trước, có 5 tài khoản test và 0 tài khoản thuộc danh sách.
- DB chính có 11 tài khoản hoạt động khớp danh sách và 0 tài khoản hoạt động ngoài danh sách. Admin test Task121 đã xóa mềm, còn tham chiếu từ 29 nhật ký quản trị, 6 nhật ký booking và danh mục/báo cáo du lịch. Giữ bản ghi để bảo toàn lịch sử.
- Task159 có 10 bản sao tài khoản trong danh sách và lịch sử nghiệm thu. Admin trong danh sách đã hạ quyền rồi xóa mềm tài khoản bootstrap qua API Task159. Đăng nhập lại của bootstrap trả HTTP 401, 8 hồ sơ duyệt và 18 nhật ký của tài khoản vẫn còn. Task159 đã dừng. Giữ bản phục hồi Task162 nguyên vẹn. Demo mới không dùng các môi trường cũ. Không ghi vào DB chính.

## Kiểm tra

- [Biên nhận](verified-run.json) ghi phiếu đặt trước sẵn sàng, hai lượt giao hộ trực tiếp/công khai, 14/14 kiểm tra quyền và tiến độ mỗi lượt, chuyển động xích lô và 3 địa điểm du lịch. Luồng công khai dùng giá cấu hình 10.000đ và đã thử tạm dừng/tiếp tục.
- 39 kiểm tra Node hồi quy simulator, parser và proxy đạt.
- Mở dashboard trong trình duyệt, kiểm tra bố cục và đóng kết nối từ UI. API kiểm chứng tài khoản được phân quyền, sự kiện realtime và trạng thái phiên. Các tab vai trò yêu cầu đăng nhập riêng. Chưa kiểm thử GPS thiết bị.

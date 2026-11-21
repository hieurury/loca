# Demo Mobile, Web và Admin — 2026-11-02

- Theo yêu cầu người dùng mở lại demo nghiệp vụ, khởi động API3000/Admin5174/Mobile5186 và Web5173. Không migration, không sửa DB trực tiếp hoặc source nghiệp vụ.
- Mobile hai phiên khách Nguyễn Minh Anh và Xích lô chú tư: đăng nhập qua UI, khách đăng nhu cầu Di chuyển10phút có tiền tố DEMO Mobile; xe vào Đang xử lý gửi đề nghị, khách chọn xe, hai bên xác nhận. Cả hai lịch sử hiển thị Đã gặp nhau. Dùng CDP mô phỏng điểm10.030595,105.768795 cho khách vì GPS mạng không khả dụng; không phải chuyến đi/GPS vật lý.
- Phát hiện: nút Thông báo đã sẵn sàng của xích lô nhận lỗi Tiến độ không phù hợp danh mục. Không sửa trong demo.
- Mobile chưa có form đăng ký dịch vụ: `_account` chỉ có đánh giá/báo cáo, dịch vụ hiện có và đăng xuất. Không tuyên bố nghiệm thu luồng đăng ký trên Mobile.
- Demo kiểm duyệt được thực hiện bằng Web5173 và Admin5174: tạo2hồ sơ mới có tiền tố DEMO02-11, loại Tiệm tạp hóa gia đình, owner là tài khoản demo Tiệm trái cây tươi68. Một hồ sơ được duyệt (giữ Offline); hồ sơ còn lại bị từ chối với lý do minh họa thiếu xác minh địa điểm. Chủ dịch vụ nhìn thấy đúng2nhánh và lý do. Không upload ảnh, không xóa dữ liệu thử.
- Bằng chứng UI: [khách hoàn tất](demo-customer-completed.png), [xe hoàn tất](demo-cyclo-completed.png), [hồ sơ được duyệt](demo-approved.png), [chủ thấy lý do từ chối](demo-rejected-owner.png), [Admin từ chối](demo-rejected-admin.png).
- Giữ4tab kết quả cho người dùng: Mobile khách, Mobile xe, Admin, Web hồ sơ. Chưa nghiệm thu mọi chức năng Mobile.

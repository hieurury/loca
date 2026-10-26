# Pilot kết nối Di chuyển / Ăn uống

2026-10-26 — đã áp dụng DB development theo phép người dùng và nghiệm thu luồng API ba vai trò.

## Phần đã có

- Provider chọn nhóm và loại dịch vụ trước, sau đó thông tin chung, dữ liệu riêng, vị trí và xem lại. Đăng ký mới giới hạn hai nhóm thử nghiệm; loại lấy từ taxonomy API. Hồ sơ cũ vẫn được chỉnh sửa.
- Di chuyển: phương tiện, số khách, khu vực; Ăn uống: món nổi bật, dùng tại chỗ/mang đi. Chung: giờ, ngôn ngữ, khoảng giá/đơn vị, ghi chú và điện thoại hoặc website.
- Dữ liệu lưu theo phiên bản hồ sơ và kiểm tra phía server theo nhóm thật. Không cấp module đặt xe/đặt món tự động. Đăng ký dịch vụ di động không tự bật chia sẻ vị trí công khai.
- Customer chỉ nhận dữ liệu phiên bản được duyệt. Chỉnh sửa chờ duyệt giữ nguyên bản công khai.
- Admin đối chiếu thông tin chuyên biệt giữa các phiên bản, duyệt/từ chối có lý do. Sửa URL API profiles và tên trường lý do từ chối; lỗi tải lịch sử hiện rõ thay vì giả như không có hồ sơ.

## Kiểm chứng

- API/Web/Admin build đạt; Web102 tests. API regression57 tests gồm validation, ACL, projection, edit/version, approve/reject và HTTP GeoJSON.
- Form thật trên trình duyệt: chọn hai nhóm, loại từ DB, phần riêng đổi đúng và xóa dữ liệu riêng nhóm trước; dữ liệu chung giữ khi đổi loại. Chưa gửi form hoặc tạo hồ sơ mẫu.
- Ảnh desktop: [Di chuyển](transport-form.png), [Ăn uống](food-form.png); [390px](food-mobile.png), [768px](food-tablet.png). 390px document width=viewport390, không tràn ngang.
- Diff check đạt. Cảnh báo bundle lớn hiện có; không mở rộng refactor.

## Triển khai sau phê duyệt

- Người dùng đã cho phép triển khai sau khi được giải thích tác động sơ đồ lớp. Đã chạy riêng migration cộng thêm cột; trước7profiles/sau7profiles, cả7 có giá trị rỗng. Không sửa dữ liệu hoặc quyền tài khoản cũ.
- 32 kiểm tra HTTP trên DB thật đạt cho cả hai nhóm: đăng ký, pending không công khai, owner không tự duyệt, admin từ chối có lý do, owner gửi lại, admin duyệt, khách thấy bản duyệt, khách không đọc lịch sử, bản sửa không lộ trước khi duyệt, công bố bản tiếp theo.
- Phát hiện/sửa bản sao legacy service_revisions có UUID khác profile nên trạng thái PENDING bị giữ sau duyệt. Duyệt/từ chối profile nay đồng bộ bản sao PENDING cùng dịch vụ; regression57tests đạt, thêm2kiểm tra live xác nhận admin không còn cờ pending giả.
- Customer có nút Trang liên hệ cho website HTTP(S), mở tab mới an toàn; hỗ trợ dịch vụ chỉ có website thay vì điện thoại. Build Web và102tests chạy lại đạt.
- Hai hồ sơ minh họa được giữ với nhãn [Mẫu đánh giá 152], chủ Trần Quốc Huy, trạng thái không sẵn sàng, không có module giao dịch mới. Tọa độ/giá/nội dung minh họa, không phải dịch vụ thực tế. ID Di chuyển:90c1a9de-1766-485e-b2cc-f71aa5697a7c; Ăn uống:d8053930-5d77-4fec-b7ee-143ecb03ba19. Các phiên API test đã logout.
- Sơ đồ StarUML thêm thuộc tính connection_details:JSON cùng attribute view vào SERVICE_PROFILE; vẫn21lớp, không thêm/xóa quan hệ. Bảng từ điển đồng bộ. JSON/ID duy nhất/tham chiếu hợp lệ; chưa render trực tiếp bằng StarUML.
- UI thật: admin lịch sử4phiên bản/bản hiện hành và dữ liệu chuyên biệt; customer mở marker/chi tiết, thấy facts và Trang liên hệ. Ảnh [admin](admin-food-approved.png), [customer](customer-food-approved.png), [thông tin phục vụ](customer-food-facts.png). Form provider trước đó đã xem hai nhóm ở desktop/390/768; thao tác gửi/duyệt/từ chối được nghiệm thu qua HTTP thật, chưa click toàn bộ chuỗi trên UI.
- Mobile giữ tạm dừng; không deploy production, không commit/push hoặc bật simulator. Web5173/API3000/Admin5174 sẵn để đánh giá.

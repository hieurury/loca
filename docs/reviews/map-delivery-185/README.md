# Đặt giao hàng trên bản đồ — nghiệm thu Web

Ngày: 2026-11-03.

## Kết quả

- Nút chi tiết dịch vụ đổi thành **Đặt giao hàng**, mở panel trong bản đồ chính.
- Một form chung gồm điểm lấy và điểm giao. Mỗi điểm hỗ trợ chọn trực tiếp trên map hoặc dùng vị trí hiện tại; không hỏi người dùng muốn nhận hay gửi hàng.
- Khi chọn điểm, panel thu lại để chạm map; chọn xong panel hiện lại, giữ nội dung đã nhập. Marker đánh dấu 1 · Lấy hàng và 2 · Giao hàng. Không dựng tuyến hay ETA giả.
- Chọn dịch vụ cụ thể hoặc Tìm shipper để nhận đề nghị. Đề nghị, lựa chọn, tiến độ và lịch sử giao hàng đều nằm trong request hub trên map.
- Gỡ LocalConnectionsPage.vue và CollectionPointsMap.vue; chuyển các liên kết CTA/menu/profile/notification sang map. URL cũ chỉ redirect để người dùng đang mở trang cũ không bị lỗi. Lịch sử/báo cáo đặt trước dẫn tới trang phản hồi hiện hành, không còn công cụ thử nghiệm.

## Kiểm chứng giao diện thật

Dùng khách Nguyễn Minh Anh và shipper Giao hộ 24h hiện có, không tạo tài khoản hoặc hồ sơ mới.

| Luồng | ID nghiệm thu, đã dọn | Kết quả |
| --- | --- | --- |
| Gửi trực tiếp | 7e4eca46-4946-43c9-991c-3e1a9f45db98 | Khách chọn hai điểm → gửi → shipper nhận → lấy → giao → khách xác nhận; COMPLETED v5 |
| Tìm shipper | 1476d517-81d3-4329-a455-9a1906082a6b | Khách đăng → shipper mở từ hub Đang xử lý → gửi đề nghị → khách chọn → lấy → giao → xác nhận; COMPLETED v6 |

- Toàn bộ chuyển trạng thái của hai luồng trên được bấm qua UI Web trên bản đồ, không dùng API script thay thế.
- Reload phía khách và shipper khôi phục phiên đúng theo URL. Trước khi được chọn, shipper chỉ thấy mô tả và thông báo địa chỉ sẽ được chia sẻ sau nhận việc; không lộ tọa độ chính xác.
- Đã bấm Dùng vị trí của tôi cho cả hai điểm, quan sát lỗi khi hai điểm trùng nhau, sau đó đổi điểm giao bằng map và gửi thành công. Vị trí khách dùng cấu hình development hiện có, không phải nghiệm thu GPS thiết bị vật lý.
- Đã xem desktop mặc định, 390×844 và 768×1024; không tràn ngang, panel cuộn được. Viewport đã reset sau kiểm tra. Các ảnh: [form](map-order-form.png), [hoàn tất công khai](public-completed.png), [Web 390px](mobile-web-390.png), [tablet](tablet-768.png).
- 184/184 kiểm thử Web đạt; build/typecheck đạt. Kiểm thử mới bao gồm chuẩn hóa event click map thành lat/lng, kiểm tra thiếu dữ liệu, giữ idempotency key sau lỗi mạng chưa rõ kết quả, phân nhóm trạng thái giao hàng. Test của trang công cụ đã gỡ được thay bằng test panel mới; các test nghiệp vụ API giữ nguyên.

## Dọn dữ liệu sau kiểm thử

Giao dịch có guard đúng hai ID, tiền tố QA185 và trạng thái COMPLETED đã xóa 2 sessions, 11 events, 11 commands. Positions/reports của hai phiên đều 0. Query sau dọn xác nhận hai ID còn 0. Tài khoản, dịch vụ và lịch sử khác được giữ nguyên. Hai tab nghiệm thu đã trả về bản đồ/form mới, không giữ màn báo lỗi ID đã xóa.

## Giới hạn

Không thay API/schema/module, không migration. Flutter native chưa tích hợp COLLECTION (Task184 riêng). Chưa bổ sung dẫn đường turn-by-turn shipper → điểm lấy → điểm giao, thanh toán hoặc phí tự động. Nhánh hủy/từ chối có UI và giữ quy tắc server, nhưng lần nghiệm thu này không tạo thêm phiên thật để chạy toàn bộ nhánh đó.

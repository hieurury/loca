# Đặt trước trên bản đồ chính — Task163

2026-10-30. Phạm vi theo yêu cầu người dùng: thao tác trực tiếp trên Home như luồng đặt xe, dùng API3000/database chính `loca_db`; không dùng trang kết nối riêng làm giao diện chính, không API mock/harness/fixtures cách ly.

## Thay đổi

- `apps/web/src/ui/components/MapPreorderPanel.vue`: panel cùng bố cục của đặt xe trên bản đồ; chọn menu tham khảo, số lượng mong muốn, thời gian nhận, ghi chú; danh sách phiên, chủ quán chấp nhận/từ chối/báo xong, hủy có lý do, trao đổi riêng, tiếp nhận theo module grant có sẵn. Không GPS, tồn kho, tổng tiền, thanh toán hoặc xác nhận nhận hàng.
- `HomePage.vue`: điều phối panel đặt trước/đặt xe/chi tiết/drawer; giữ chế độ độc quyền của ride. Điểm vào từ CTA trong chi tiết cửa hàng, nút Đặt trước trên map và tài khoản. Liên kết `/?preorder=<id>` khôi phục phiên sau tải lại.
- `ServiceDetailBottomPanel.vue`: CTA Đặt trước emit về Home, không điều hướng ra trang riêng. `MapTopNavbar.vue`: điểm vào bản đồ. `LocalConnectionUpdates.vue`: thông báo PREORDER mở đúng phiên trên Home; COLLECTION giữ đường dẫn riêng.
- Đồng bộ định kỳ5giây khi trang hiển thị/có mạng, join request đang chạy, không chồng poll. Giữ idempotency key theo payload khi kết quả mạng không rõ; busy chặn gửi kép. Kết quả tạo thành công chọn đúng ID trả về, không suy từ dòng mới nhất trong danh sách. Conflict tải lại trạng thái nhưng không tự thực hiện lại quyết định người dùng. Hủy/logout/unmount phân tách epoch để không nhận dữ liệu của tài khoản trước.
- Đối chiếu Functional Specifications “Kết nối đặt trước”: không đổi nghiệp vụ sản phẩm hoặc database. Không migration/đổi quyền tài khoản/reset trong Task163.

## Nghiệm thu UI chính thật

Hai origin đang đăng nhập độc lập: khách5173 (khách QA162), quán5174 (chủ mẫu đánh giá152 Ăn uống hiện có).

1. Khách mở `/`, click marker cửa hàng → Chi tiết → Đặt trước. URL vẫn Home. Menu lấy từ hồ sơ công bố của cửa hàng.
2. Chọn Cơm tấm sườn từ menu, số lượng2, thời gian sau30phút, ghi chú rõ QA163/không chế biến thanh toán thật → gửi bằng UI. Phiên `a33b2890-286d-47a1-a6da-add090c38843` PENDING.
3. Quán mở Đặt trước trên map; tab Tiếp nhận xác nhận đang nhận theo grant sẵn có. Thông báo yêu cầu mới có link Home; click mở đúng phiên trong panel bản đồ.
4. Quán Đồng ý nhận → ACCEPTED. Khách tự thấy cập nhật, không phải mở trang riêng. Hai bên gửi/đọc trao đổi trong panel.
5. Quán Báo đã chuẩn bị xong → READY. Khách tự thấy trạng thái/thông báo có link Home. Tải lại Home theo ID giữ phiên và nội dung.
6. SQL đối soát chỉ đọc: PREORDER/READY/version5/5events/**0positions**. Không đơn hàng/giao dịch tiền thật.
7. Sau bản mã cuối, tạo thêm1Bún cá từ menu, ghi QA163 rồi hủy có lý do trước chấp nhận: phiên `975939fc-18ad-414b-a508-4ec9a75bcf0a` CANCELLED; URL tự giữ đúng ID mới, quán thấy đã hủy và nhận thông báo.
8. Đóng panel đặt trước, mở/đóng Yêu cầu dịch vụ: panel đặt xe chính vẫn hiển thị danh mục. Không tạo chuyến xe mới trong bài test này.

Ảnh [khách đã nhận](customer-accepted.png), [khách READY](customer-ready.png), [quán READY](shop-ready.png), [điện thoại](customer-mobile.png). Ở390×844, document scrollWidth390, panel left8/right382/top128/bottom836; cuộn nội bộ. Mô phỏng CDP đã được xóa, viewport trả mặc định. Bản đồ Goong thật đã hiển thị.

## Kiểm tra và giới hạn

Web build/typecheck đạt;157tests hồi quy Web đạt trên bản mã cuối; git diff check đạt. Browser là bằng chứng cho component mới và hai nhánh READY/CANCELLED. Không tuyên bố đã test mọi nhánh lỗi mạng/offline/role, tải lớn, shipping, GPS vật lý hoặc mobile native. Link Báo cáo và lịch sử chi tiết vẫn đưa đến trang chuyên biệt; luồng đặt trước chính từ tạo đến kết thúc nằm trên bản đồ.

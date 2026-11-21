# Nghiệm thu đặt trước trên hệ thống chính — Task162

Ngày 2026-10-30. Người dùng đã duyệt backup/restore, áp migration và chạy hai site trên database hiện tại `loca_db`. Không reset database hoặc tài khoản; không triển khai sang máy chủ production khác.

## Chuyển đổi dữ liệu

- API chưa chạy và database không có client khác khi lấy backup/cutover.
- `tools/acceptance/main-rollout-162.mjs` tạo pg_dump nhất quán, mã hóa AES-256-GCM ngoài repo; key lưu riêng, thư mục0700/file0600. Không lưu dump rõ, không sao chép env.
- Đọc lại archive và key để giải mã; restore toàn bộ vào `loca-rollout162-restore`, container riêng `--network none`, không publish port. So số hàng và fingerprint **32 bảng hiện có**, áp hai migration trên bản restore và so lại. Nguồn vẫn khớp trước khi apply.
- Áp lần lượt `20261029_connection_workflows.sql`, `20261030_catalog_integrity.sql` vào `loca_db`; cả32bảng cũ giữ nguyên nội dung. Hash và vị trí backup trong [receipt](rollout.json). Không xóa backup/container phục hồi.
- Preflight sau apply xác nhận cấu trúc/validated constraints/indexes khớp signature nghiệm thu. Ba connection API thực tế dùng cùng role với migration; role có USAGE và DML trên năm bảng workflow.
- API build đạt; khởi động artifact mới cổng3000. Hai Vite site chính5173/5174, cùng API3000, hai localStorage origin riêng.

## Bài test UI thật

Site khách: http://localhost:5173/local-connections?sessionId=312d32d3-3d9e-40e0-9f41-f4fedd8177e4

Site cửa hàng: http://localhost:5174/local-connections?sessionId=312d32d3-3d9e-40e0-9f41-f4fedd8177e4

1. Xác minh hai site ban đầu cùng đăng nhập chủ dịch vụ; đăng xuất riêng5173. Credential khách Task121 không còn đăng nhập được; không đổi mật khẩu hoặc sửa tài khoản cũ. Tạo đúng một khách QA162 qua API đăng ký chuẩn, ACTIVE, lưu credential owner-only ngoài repo tại `~/.local/share/loca-acceptance-accounts/task162/customer.json`; đăng nhập bằng form UI bình thường.
2. Site5174 giữ phiên chủ dịch vụ hiện có, sở hữu `[Mẫu đánh giá 152] Ăn uống` (hồ sơ minh họa, không cửa hàng thực). Owner bật Đặt trước bằng UI trong grant đã có; không cấp thêm quyền loại hình hoặc bật delivery.
3. Khách gửi `[QA162] Bánh Flan trứng`, số lượng2, nhận sau30phút; ghi rõ thử nghiệm không làm bánh/thanh toán thực tế. UI hai phía thấy PENDING; cửa hàng nhận thông báo yêu cầu mới.
4. Cửa hàng chọn Đồng ý nhận; hai phía ACCEPTED, khách nhận thông báo chấp nhận. Khách không có nút chấp nhận/báo xong của chủ dịch vụ.
5. Hai bên gửi trao đổi riêng và thấy nội dung của nhau. Khi khách vừa gửi tin khiến version đổi, thao tác báo xong từ màn hình cũ bị từ chối với “Phiên đã thay đổi; tải lại trước khi thao tác”. Làm mới rồi báo xong thành công; không tự bỏ kiểm tra version hay gửi lặp mù.
6. Hai phía READY/“Đã chuẩn bị xong”, không yêu cầu xác nhận nhận hàng/thanh toán. Điều hướng tải lại theo sessionId trên cả hai site vẫn thấy đúng nội dung và trạng thái.
7. Đối soát SQL chỉ đọc: PREORDER, READY, version5,5events, **0 vị trí**. Không GPS khách, không tiền/tồn kho/giao dịch mua hàng.

Ảnh sau tải lại: [khách](customer-ready.png), [cửa hàng](shop-ready.png). Hai tab giữ mở cho người dùng.

## Giới hạn

Hoàn thành bài test đặt trước hai phía trên hệ thống chính local và chuyển đổi schema đã được duyệt. Không có reset tài khoản, shipping/ride regression toàn bộ trên DB chính, đo tải, GPS vật lý hoặc máy chủ từ xa trong bài test này. Cơ chế version hiện tại an toàn nhưng thao tác ngay sau tin nhắn bên kia có thể phải làm mới/thử lại; chưa thay đổi UX này trong phạm vi nghiệm thu.

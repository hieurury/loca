# Online tách khỏi quyền hoạt động

2026-11-01: kiểm chứng API3000, Web5173/5174, Redis và PostgreSQL hiện có; không migration hoặc sửa DB trực tiếp.

- [Receipt tiệm](receipt.json): lúc đầu0 dịch vụ online, bật tiệm→1 marker, logout→0 ngay; heartbeat không đăng nhập bị401, heartbeat bằng access token trước logout không bật lại, đăng nhập lại vẫn tắt. Quyền duyệt giữ APPROVED.
- [Receipt hết hạn](expiry-receipt.json): bật xích lô nghiệm thu rồi không gửi tiếp; sau95s marker không còn, APPROVED và intent vẫn giữ nguyên trước khi logout dọn phiên thử. Không chạy simulator hoặc gửi vị trí mô phỏng.
- Quan sát chính tab khách5174 bằng browser: [chỉ tiệm online](only-online-fruit.png), [đã offline](offline-map.png). Các POI có sẵn của nền Goong không phải marker dịch vụ LOCA. Tab5173 đang ở form đăng nhập; không ghi đè nội dung người dùng đang nhập.

Kiểm thử:264 API/180 Web/13 Flutter workspace đạt; API/Webbuild, Flutter analyze ba file sửa và git diff --check đạt. Bao phủ lease expiry/renewal, BUSY, logout đúng owner/thứ tự, heartbeat cũ/off, Redis fail closed, guest socket không thể ghi vị trí, Redis cũ không vượt bộ lọc, map/search/count áp online trước phân trang, admin không tạo giả online, yêu cầu accepted vẫn hoàn tất được, Web hidden vẫn heartbeat/dừng logout/bỏ response cũ, Flutter logout ngừng renewal trước khi response về.

Nguồn thay đổi: tracking online lease/gateway; auth logout/profile/token-owner; services heartbeat/map/search/detail/status; booking eligibility; local connection matching; App global heartbeat và auth logout/cross-tab; OwnerServiceControls nhãn Trực tuyến; Flutter workspace/API timer. Product SRS/F05/từ điển và developer routes/online design đồng bộ. Không đổi quyền duyệt, không hủy phiên, không dependency/.env/schema/commit/push.

Runtime cuối: API3000, Web5173/5174 được giữ chạy; kiểm thử trả các dịch vụ nghiệm thu về offline. Muốn hiện lại cần đăng nhập và chủ động bật trực tuyến. Nền duy trì nếu runtime còn thực thi; chưa kiểm chứng thiết bị thật hoặc bảo đảm OS cho phép chạy nền. Query hết hạn90s, cleanup/broadcast mỗi10s. Vite còn cảnh báo chunk lớn và mixed Goong import có sẵn.

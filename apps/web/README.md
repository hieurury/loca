# LOCA Web

Ứng dụng Vue 3 và TypeScript cho khách hàng và chủ dịch vụ. Người dùng có thể tìm điểm trên bản đồ, xem hồ sơ dịch vụ, gửi yêu cầu, đặt trước và theo dõi kết nối. Các luồng đăng nhập, chỉ đường và trợ lý cần API tương ứng.

## Cài đặt và chạy

Chuẩn bị [API](../api/README.md) trước. Kiểm tra [ping](http://localhost:3000/ping) rồi chạy từ thư mục gốc với Node.js 24 và npm.

~~~bash
cd apps/web
npm ci
cp -n .env.example .env.local
npm run dev
~~~

Mở [Web](http://localhost:5173) hoặc địa chỉ Vite in ra nếu cổng đã bận. Cấp quyền vị trí khi muốn tìm quanh vị trí thật. Khi thử tài khoản khách và chủ dịch vụ, dùng hai hồ sơ trình duyệt riêng để giữ phiên độc lập.

## Cấu hình trình duyệt

Chỉnh .env.local theo [file mẫu](.env.example) rồi khởi động lại Vite. Với bản phát hành, biên dịch lại sau khi thay đổi biến môi trường.

| Biến | Mục đích |
| --- | --- |
| VITE_API_BASE_URL | URL gốc, mặc định http://localhost:3000. Bỏ dấu gạch chéo cuối và phần /docs |
| VITE_API_URL | Tùy chọn cho socket theo dõi vị trí. Để trống để dùng chung địa chỉ API |
| VITE_GOONG_MAPTILES_KEY | Khóa bản đồ dùng cho trình duyệt, gồm cả màn hình đăng ký dịch vụ |
| VITE_GOONG_API_KEY | Khóa Goong REST cho các tác vụ phía trình duyệt có dùng khóa này |

Chỉ dùng khóa được phép phân phối tới trình duyệt. Giới hạn nguồn truy cập theo môi trường. Không đặt thông tin kết nối PostgreSQL, khóa JWT hoặc khóa AI trong biến VITE_.

## Kiểm tra sau khi chạy

1. Mở trang chủ, kiểm tra lớp bản đồ và thử tìm một địa điểm có dữ liệu.
2. Mở chi tiết dịch vụ, đóng lại rồi chuyển sang lớp du lịch. Chọn một địa điểm và kiểm tra các điểm khác hiện lại khi bỏ chọn.
3. Nếu có phiên được cấp, kiểm tra hồ sơ và danh sách yêu cầu. Chỉ gửi yêu cầu thật trong phạm vi kiểm thử đã thống nhất.

## Kiểm thử và tạo bản tĩnh

~~~bash
npm run typecheck
npm test
npm run build
npm run preview
~~~

Dùng `npm run test:watch` để chạy lại khi sửa mã. Vite tạo bản tĩnh ở dist. Preview dùng để kiểm tra bản vừa build. Khi triển khai, cấu hình máy chủ tĩnh để trả index.html cho đường dẫn Vue Router và chuyển tiếp /uploads tới API nếu dùng URL ảnh tương đối. Proxy trong [vite.config.ts](vite.config.ts) phục vụ lúc phát triển.

## Khi có lỗi

- **Trang mở được nhưng mất dữ liệu** — Kiểm tra Network, URL API và CORS. Trên thiết bị khác, localhost trỏ về chính thiết bị đó.
- **Bản đồ trắng** — Kiểm tra yêu cầu tải style và tile, hạn mức Goong và nguồn được phép dùng khóa.
- **Vị trí không cập nhật** — Kiểm tra quyền trình duyệt, kết nối Socket.IO và biến VITE_API_URL cũ. Dùng HTTPS khi thử vị trí ngoài localhost.

Mã gọi API nằm trong [services](src/services/), các trang chính trong [pages](src/pages/) và thành phần bản đồ trong [ui/components](src/ui/components/).

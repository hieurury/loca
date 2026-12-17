# LOCA Admin

Ứng dụng quản trị Vue 3 chạy độc lập với Web. Quản trị viên dùng ứng dụng để duyệt dịch vụ, xem bản đồ, xử lý báo cáo và đánh giá, quản lý dữ liệu du lịch và thực hiện giả lập có kiểm soát.

## Khởi động

Cần Node.js 24, npm, [API đang chạy](../api/README.md) và một tài khoản có quyền ADMIN. Từ thư mục gốc, chạy các lệnh sau.

~~~bash
cd apps/admin
npm ci
cp -n .env.example .env.local
npm run dev
~~~

Mở [trang quản trị](http://localhost:5174). Đăng nhập bằng tài khoản được cấp. Admin quản lý phiên riêng với Web. Nếu chưa có quyền, có thể kiểm tra build và test mà không cần đăng nhập.

## Cấu hình

- Đặt `VITE_API_BASE_URL=http://localhost:3000` trong .env.local cho máy phát triển. [Client Admin](src/services/api.ts) tự xử lý tiền tố /admin cho các tài nguyên quản trị. Tránh thêm tiền tố này vào URL gốc.
- Điền `VITE_GOONG_MAPTILES_KEY` trong [cấu hình mẫu tương ứng](.env.example) nếu cần hiển thị bản đồ. Chỉ dùng khóa được phép công khai. Giữ khóa bí mật ở API.
- Khởi động lại Vite sau khi chỉnh cấu hình. Nếu đổi cổng hoặc dùng tên miền riêng, đối chiếu origin với CORS_ORIGINS của API.

## Xác minh quyền và dữ liệu

Sau khi đăng nhập, mở danh sách dịch vụ và thử lọc. Ở phần phản hồi, chọn một hàng để xem chi tiết. Dừng ở bước xem nếu chỉ kiểm tra kết nối. Các quyết định duyệt, ẩn đánh giá và nhập dữ liệu có thể thay đổi dữ liệu dùng chung.

[Giả lập thực tế](http://localhost:5174/simulation) yêu cầu phiên ADMIN còn hiệu lực ở giao diện và API. Chọn đối tượng đã có trong [phạm vi kiểm thử](../../docs/architecture/controlled-test-accounts.md), ghi nhận trạng thái ban đầu và kết thúc giả lập sau khi thử. Thao tác qua API quản trị có lưu vết. Xem [thiết kế giả lập](../../docs/architecture/admin-simulation-213.md).

## Kiểm thử và build

Từ apps/admin, cài thêm phụ thuộc Web nếu chưa có. [Trình chạy kiểm thử](../../tools/acceptance/run-admin-tests-189.mjs) gọi Vitest của Web cho nhóm test Admin.

~~~bash
(cd ../web && npm ci)
npm run typecheck
npm test
npm run build
npm run preview
~~~

Bản biên dịch nằm ở dist. Mở [bản xem trước](http://localhost:4174) khi lệnh preview đang chạy. Bộ test kiểm tra các tình huống như phiên đăng nhập, lọc danh mục, phản hồi, duyệt dịch vụ và giả lập. Vẫn cần kiểm tra quyền trên API thật khi nghiệm thu.

## Xử lý lỗi

| Dấu hiệu | Cách kiểm tra |
| --- | --- |
| Trả về 401 | Kiểm tra phiên có hết hạn và đăng nhập lại ở Admin |
| Trả về 403 | Xác minh quyền của tài khoản cho thao tác đang thực hiện |
| Không tìm thấy Vitest | Cài phụ thuộc trong apps/web và chạy lại npm test từ apps/admin |
| Bản đồ không tải | Kiểm tra khóa tile và yêu cầu tải style trong Network |

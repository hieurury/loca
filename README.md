# LOCA

LOCA giúp người dùng tìm dịch vụ địa phương trên bản đồ, xem điểm du lịch, gửi yêu cầu và theo dõi kết nối với nhà cung cấp. Người quản trị dùng ứng dụng riêng để duyệt dịch vụ, xử lý phản hồi và quản lý dữ liệu.

| Thành phần | Công nghệ | Địa chỉ phát triển | Hướng dẫn |
| --- | --- | --- | --- |
| API | NestJS, TypeORM, PostgreSQL/PostGIS | [Kiểm tra API](http://localhost:3000/ping) và [Swagger](http://localhost:3000/docs) | [Cấu hình máy chủ](apps/api/README.md) |
| Web | Vue 3, TypeScript, Vite | [localhost:5173](http://localhost:5173) | [Bản đồ và dịch vụ](apps/web/README.md) |
| Admin | Vue 3, TypeScript, Vite | [localhost:5174](http://localhost:5174) | [Quản trị và giả lập](apps/admin/README.md) |
| Mobile | Flutter, MapLibre | Thiết bị hoặc máy ảo | [Cài đặt, ADB và GPS](apps/mobile/README.md) |

## 1. Chuẩn bị máy

Các lệnh dùng Bash trên Linux, macOS hoặc WSL. Cài Git, Node.js 24 và npm cho các app JavaScript. Cần Docker với Compose v2 nếu chạy PostgreSQL và Redis tại máy. Chỉ cần Flutter khi phát triển Mobile.

~~~bash
git clone --branch ui/admin https://github.com/hieurury/loca.git
cd loca
node --version
npm --version
docker compose version
~~~

Nếu đã có mã nguồn, mở thư mục chứa README này. Mỗi ứng dụng có bộ phụ thuộc riêng. Chạy các lệnh sau từ thư mục gốc. Có thể bỏ qua app chưa dùng.

~~~bash
(cd apps/api && npm ci)
(cd apps/web && npm ci)
(cd apps/admin && npm ci)
~~~

## 2. Cấu hình máy phát triển

Nếu đã có cấu hình, giữ nguyên và đối chiếu tên biến với file mẫu. Các lệnh dưới đây chỉ tạo file còn thiếu.

~~~bash
cp -n services/.env.example services/.env
cp -n apps/api/.env.example apps/api/.env
cp -n apps/web/.env.example apps/web/.env.local
cp -n apps/admin/.env.example apps/admin/.env.local
~~~

Điền thông số kết nối và tạo khóa JWT riêng trước khi chạy. Không đưa file chứa thông tin đăng nhập lên Git. Các biến Vite và giá trị biên dịch vào ứng dụng điện thoại đều có thể được người dùng đọc.

| Trong services | Trong API | Ý nghĩa |
| --- | --- | --- |
| POSTGRES_USER | DATABASE_USER | Vai trò PostgreSQL |
| POSTGRES_PASSWORD | DATABASE_PASSWORD | Mật khẩu của vai trò trên |
| POSTGRES_DB | DATABASE_NAME | Tên cơ sở dữ liệu |
| POSTGRES_PORT | DATABASE_PORT | Cổng trên máy chạy API, mặc định 5432 |

Với API chạy trực tiếp trên máy, đặt `DATABASE_HOST=127.0.0.1`, `PORT=3000` và điền `JWT_ACCESS_SECRET` trong cấu hình API. Đặt `VITE_API_BASE_URL=http://localhost:3000` cho Web và Admin. Xem [cấu hình API](apps/api/README.md) để bật bản đồ, email và AI.

## 3. Chọn cơ sở dữ liệu

**Đã có cơ sở dữ liệu LOCA** — Dùng kết nối được cấp, đối chiếu phiên bản schema với nhóm triển khai và chuyển sang bước 4 nếu dịch vụ đã chạy.

**Máy mới** — Có thể tạo môi trường cơ sở cho phát triển bằng các lệnh sau.

~~~bash
cd services
docker compose config --quiet
docker compose up -d
docker compose ps
cd ..
~~~

Đợi PostgreSQL và Redis báo `healthy`. Compose dùng cổng 5432 và 6379, lưu dữ liệu trong volume. [init.sql](apps/api/src/database/schema/init.sql) chỉ chạy khi PostgreSQL khởi tạo volume trống. Script này tạo cấu trúc cơ sở. Các tính năng như đặt dịch vụ, du lịch và AI còn cần schema bổ sung và dữ liệu phù hợp. Xem [giới hạn khởi tạo và cách kiểm tra](apps/api/README.md#kiểm-tra-cơ-sở-dữ-liệu) trước khi thử nghiệp vụ. Không chạy tuần tự mọi file SQL hoặc tự seed tài khoản.

## 4. Chạy các ứng dụng

Mỗi dòng dưới đây chạy ở một terminal riêng từ thư mục gốc. Khởi động API trước, mở đường dẫn kiểm tra trong bảng đầu trang và đợi phản hồi `pong`. Sau đó mở Web, Admin hoặc làm theo [hướng dẫn Mobile](apps/mobile/README.md).

~~~bash
(cd apps/api && npm run start:dev)
(cd apps/web && npm run dev)
(cd apps/admin && npm run dev)
~~~

Với Web, mở bản đồ và thử tìm dịch vụ. Với Admin, đăng nhập bằng tài khoản ADMIN hiện có. Nếu bản đồ trắng hoặc danh sách trống, kiểm tra khóa bản đồ, phản hồi API và dữ liệu trong vùng đang xem.

Dừng từng tiến trình bằng Ctrl+C. Dùng `(cd services && docker compose stop)` để tạm dừng hạ tầng cục bộ và `docker compose start` trong thư mục services để chạy lại. Giữ volume khi cần bảo toàn dữ liệu.

## 5. Kiểm tra trước khi bàn giao

~~~bash
(cd apps/api && npm test && npm run build)
(cd apps/web && npm test && npm run build)
(cd apps/admin && npm test && npm run build)
(cd apps/mobile && flutter pub get && flutter analyze && flutter test)
~~~

Admin dùng chung Vitest của Web. Cài phụ thuộc cả hai trước khi chạy test. Các bài kiểm thử tự động chưa xác nhận GPS, camera, gửi email hay luồng kết nối giữa hai thiết bị thật.

## Tài liệu dự án

- [Đặc tả sản phẩm](docs/product/README.md) mô tả yêu cầu và nghiệp vụ.
- [Cấu hình email](docs/api/email.md) hướng dẫn xác thực và khôi phục tài khoản.
- [Giả lập trên Admin](docs/architecture/admin-simulation-213.md) và [quy ước tài khoản](docs/architecture/controlled-test-accounts.md) mô tả cách dùng đối tượng hiện có.
- [Kế hoạch kiểm thử](docs/architecture/stabilization-plan-189.md) và [kết quả theo đợt](docs/reviews/stabilization-189/README.md) ghi lại phạm vi đã kiểm tra tại thời điểm tương ứng.

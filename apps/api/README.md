# LOCA API

API NestJS phục vụ Web, Admin và Mobile. Máy chủ xử lý đăng nhập, tìm dịch vụ theo vị trí, yêu cầu đặt dịch vụ, phản hồi, du lịch và cập nhật thời gian thực. TypeORM kết nối PostgreSQL có PostGIS.

## Chạy lần đầu

Dùng Node.js 24, npm và Bash. Từ thư mục gốc, hoàn thành [bước chuẩn bị cơ sở dữ liệu](../../README.md#3-chọn-cơ-sở-dữ-liệu). Sau đó chạy các lệnh sau nếu chưa cài API.

~~~bash
cd apps/api
npm ci
cp -n .env.example .env
~~~

Mở file vừa tạo trong trình soạn thảo cục bộ. Dùng [mẫu cấu hình](.env.example) để đối chiếu tên biến. Chạy lệnh Nest từ thư mục này để nạp đúng cấu hình và thư mục ảnh.

| Nhóm | Biến cần xem | Cách đặt |
| --- | --- | --- |
| Máy chủ | NODE_ENV, PORT | Dùng development và 3000 trên máy cá nhân |
| PostgreSQL | DATABASE_HOST, DATABASE_PORT, DATABASE_USER, DATABASE_PASSWORD, DATABASE_NAME | Điền từng biến theo kết nối đã cấp. Module TypeORM đọc các trường này trực tiếp |
| Phiên đăng nhập | JWT_ACCESS_SECRET, JWT_ACCESS_EXPIRATION, JWT_REFRESH_EXPIRATION_DAYS | Tạo chuỗi bí mật ngẫu nhiên riêng cho từng môi trường và chọn thời hạn phù hợp |
| Trình duyệt | CORS_ORIGINS | Danh sách origin cách nhau bằng dấu phẩy, gồm giao thức và cổng. Môi trường phát triển cho phép localhost |
| Goong | GOONG_API_KEY, GOONG_MAPTILES_KEY | Phân biệt khóa REST dùng cho tìm kiếm, chỉ đường với khóa hiển thị bản đồ |
| Email | REQUIRE_EMAIL_VERIFICATION, SMTP | Đối chiếu [mẫu SMTP](smtp.env.example) và [hướng dẫn email](../../docs/api/email.md) trước khi thử gửi mã |
| Trợ lý | AI_ENABLED, AI_PROVIDER_ORDER | Có thể đặt AI_ENABLED=false khi chưa có nhà cung cấp. Chỉ cấu hình khóa nhà cung cấp ở máy chủ |

## Kiểm tra cơ sở dữ liệu

Từ thư mục services, kiểm tra trạng thái và các bảng của một môi trường Compose đang chạy bằng truy vấn chỉ đọc.

~~~bash
docker compose ps
docker compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT PostGIS_Version();" -c "\dt public.*" -c "\dt booking.*"'
~~~

[Module cơ sở dữ liệu](src/database/database.module.ts) tắt đồng bộ schema tự động. [Schema ban đầu](src/database/schema/init.sql) đã có bảng service_revisions và chỉ mục cho trạng thái PENDING. Volume cũ giữ nguyên cấu trúc khi khởi động lại.

Để chạy đầy đủ nghiệp vụ, ưu tiên cơ sở dữ liệu phát triển đúng phiên bản. Nếu thiếu bảng, ghi lại tên bảng và đối chiếu [schema đặt dịch vụ](src/service-requests/persistence/schema.sql), [các thay đổi theo phiên bản](src/database/migrations/) và [quy trình chuyển đổi kết nối](../../docs/architecture/connection-rollout-158.md). Chỉ áp dụng thay đổi đã duyệt cho đúng phiên bản. Tìm kiếm vector cần thêm pgvector, xem [Compose tùy chọn](../../services/docker-compose.pgvector.yml).

## Khởi động và xác minh

Trong apps/api, chạy máy chủ theo dõi thay đổi.

~~~bash
npm run start:dev
~~~

Từ terminal khác, chạy `curl -fsS http://localhost:3000/ping`. Phản hồi có `status` là `ok`, `message` là `pong` và thời gian máy chủ. Mở [Swagger](http://localhost:3000/docs) để xem hợp đồng API. Ping xác nhận máy chủ trả lời HTTP. Kiểm tra riêng từng nghiệp vụ cần bảng dữ liệu hoặc dịch vụ ngoài.

## Kiểm thử và biên dịch

~~~bash
npm test
npm run build
npm run start:prod
~~~

Dừng máy chủ phát triển trước khi chạy bản biên dịch trên cùng cổng. Lệnh cuối chạy mã trong dist với cấu hình của môi trường hiện tại. Dùng `npm run test:watch` khi sửa test.

## Xử lý lỗi thường gặp

- **Không kết nối được PostgreSQL** — Kiểm tra cổng máy chủ, trạng thái container và quyền của vai trò. Đổi thông số Compose sau khi tạo volume không tự đổi mật khẩu trong PostgreSQL.
- **Thiếu JWT_ACCESS_SECRET** — Kiểm tra thư mục chạy và cấu hình máy chủ, sau đó khởi động lại.
- **Ảnh trả về 404** — Đối chiếu đường dẫn /uploads với thư mục uploads trong apps/api. Khi chuyển máy, quản lý ảnh cùng bản dữ liệu tương ứng.
- **Trình duyệt báo CORS** — Đối chiếu origin thực tế với CORS_ORIGINS, nhất là khi truy cập qua IP LAN hoặc HTTPS.

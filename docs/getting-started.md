# Hướng dẫn khởi chạy dự án LOCA

## 1. Yêu cầu môi trường
- Node.js >= 20 (Đã kiểm tra tương thích Node v24)
- Docker & Docker Compose
- Quản lý gói: `npm`

## 2. Khởi chạy Database (PostgreSQL / PostGIS)
Di chuyển vào thư mục `services` và khởi động container:
```bash
cd services
docker compose up -d
```
Container database sẽ chạy ở cổng `5432` với cấu hình mặc định:
- **User**: `loca_user`
- **Password**: `loca_secret_password`
- **Database**: `loca_db`

## 3. Khởi chạy Server API (`apps/api`)
```bash
cd apps/api
npm run start:dev
```
- Server sẽ chạy tại: `http://localhost:3000`
- Kiểm tra API Ping: `curl http://localhost:3000/ping`
- Kết quả phản hồi:
```json
{
  "status": "ok",
  "message": "pong",
  "time": "2026-09-21T10:19:12.502Z"
}
```

## 4. Khởi chạy Client Web (`apps/web`)
```bash
cd apps/web
npm run dev
```
- Ứng dụng web mở tại: `http://localhost:5173`
- Giao diện tích hợp sẵn Vue Router, Tailwind CSS v4, Lucide Icons và nút tương tác kiểm tra kết nối API realtime `/ping`.

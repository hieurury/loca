# LOCA – Hệ thống bản đồ thời gian thực hỗ trợ khám phá và kết nối dịch vụ địa phương

## 📌 Tổng quan dự án
LOCA là nền tảng bản đồ thời gian thực giúp người dùng dễ dàng khám phá, kết nối và tương tác với các dịch vụ địa phương xung quanh (quán ăn, quán cà phê, tiện ích, dịch vụ sửa chữa, sự kiện địa phương...).

## 📂 Kiến trúc thư mục

```text
├── apps/
│   ├── api/          # Server API sử dụng NestJS theo module nghiệp vụ
│   ├── web/          # Web Client sử dụng Vue 3, Vite, TailwindCSS v4, Vue Router, Pinia
│   ├── admin/        # Quản trị Vue 3: tài khoản, kiểm duyệt, cấu hình, Du lịch, phản hồi
│   └── mobile/       # Flutter: bản đồ, yêu cầu/kết nối, giao hàng và hồ sơ dịch vụ
├── services/         # Docker Compose PostgreSQL với PostGIS hỗ trợ không gian địa lý (GIS)
├── config/           # Cấu hình môi trường dùng chung
├── docs/             # Tài liệu kiến trúc và hướng dẫn khởi chạy
├── task/             # Nhật ký các công việc đã thực hiện
├── backup/           # Lưu trữ dữ liệu sao lưu
├── .agents/          # Custom skills và chỉ dẫn dành cho Agent
└── README.md
```

## 🚀 Hướng dẫn chạy nhanh

### 1. Chạy Database
```bash
cd services
docker compose up -d
```

### 2. Chạy API Server (NestJS)
```bash
cd apps/api
npm run start:dev
```
Endpoint: `http://localhost:3000/ping`

### 3. Chạy Web Client (Vue 3 + Vite)
```bash
cd apps/web
npm run dev
```
Truy cập: `http://localhost:5173`

## Kiểm tra và phạm vi nghiệm thu

- API: `cd apps/api` rồi `npm test` và `npm run build`.
- Web: `cd apps/web` rồi `npm test` và `npm run build`.
- Admin: `cd apps/admin` rồi `npm test` và `npm run build`. Bộ test dùng Vitest đã cài tại `apps/web`, bao phủ client Admin, phản hồi và nhập Du lịch; cần cài dependencies Web trước. Đây chưa phải toàn bộ UI Admin.
- Mobile: `cd apps/mobile` rồi `flutter test --no-pub` và `flutter analyze --no-pub`. Build/viewport Flutter Web không thay thế nghiệm thu GPS/quyền trên Android/iOS thật.
- Email xác thực/khôi phục: [cấu hình Nodemailer SMTP](docs/api/email.md).
- [Kế hoạch củng cố](docs/architecture/stabilization-plan-189.md) và [bằng chứng/giới hạn Task189](docs/reviews/stabilization-189/README.md).

Không tự chạy migration để khởi động hoặc chạy test. Các bài nghiệm thu DB dùng container cách ly được ghi riêng, không trỏ vào dữ liệu hiện có.

## Giả lập thực tế (công cụ hỗ trợ kiểm thử)

Vào ứng dụng Admin → **Giả lập thực tế** (`/simulation`), đăng nhập ADMIN hiện có. Công cụ điều chỉnh tài khoản/dịch vụ đang có, không tạo tài khoản test. Các controller loopback/CLI cũ đã ngừng. Xem [bộ tài khoản được giữ](docs/architecture/controlled-test-accounts.md) và [thiết kế](docs/architecture/admin-simulation-213.md).

# LOCA – Hệ thống bản đồ thời gian thực hỗ trợ khám phá và kết nối dịch vụ địa phương

## 📌 Tổng quan dự án
LOCA là nền tảng bản đồ thời gian thực giúp người dùng dễ dàng khám phá, kết nối và tương tác với các dịch vụ địa phương xung quanh (quán ăn, quán cà phê, tiện ích, dịch vụ sửa chữa, sự kiện địa phương...).

## 📂 Kiến trúc thư mục

```text
├── apps/
│   ├── api/          # Server API sử dụng NestJS (Clean architecture, Health/Ping endpoint)
│   ├── web/          # Web Client sử dụng Vue 3, Vite, TailwindCSS v4, Vue Router, Pinia
│   └── mobile/       # Mobile Client (Khung kiến trúc dự trù)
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

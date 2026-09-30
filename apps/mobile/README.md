# LOCA Mobile Client

Đây là thư mục dành cho ứng dụng di động của hệ thống **LOCA – Hệ thống bản đồ thời gian thực hỗ trợ khám phá và kết nối dịch vụ địa phương**.

## Định hướng công nghệ đề xuất
- **Framework**: React Native (Expo) hoặc Flutter
- **Tính năng chính**:
  - Bản đồ thời gian thực (Mapbox / Google Maps SDK)
  - Định vị GPS & Geofencing (bán kính khám phá dịch vụ)
  - Kết nối thời gian thực qua WebSocket/Socket.io
  - Khám phá dịch vụ địa phương, chỉ đường và tương tác tức thì

## Cấu trúc dự kiến khi triển khai
```text
mobile/
├── src/
│   ├── components/     # UI components dùng chung
│   ├── screens/        # Màn hình (Bản đồ, Dịch vụ, Hồ sơ, Cài đặt)
│   ├── navigation/     # Điều hướng Navigation
│   ├── services/       # API, Location & WebSocket service
│   ├── store/          # Quản lý state
│   └── assets/         # Hình ảnh, fonts, icons
├── package.json
└── README.md
```

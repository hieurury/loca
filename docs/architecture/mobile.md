# Kiến trúc Mobile Client (`apps/mobile`)

## 1. Định hướng nền tảng
- **Công nghệ đề xuất**: React Native (Expo) hoặc Flutter.
- **Vai trò**: Ứng dụng di động bản đồ thời gian thực dành cho người dùng di chuyển (định vị GPS chính xác cao, nhận thông báo dịch vụ gần nhất, tương tác chạm bản đồ).

---

## 2. Cấu trúc khung dự kiến

```text
apps/mobile/
├── src/
│   ├── components/     # UI components dùng chung (Marker, MapSheet, BottomNav)
│   ├── screens/        # Màn hình (Bản đồ tương tác, Chi tiết dịch vụ, Tìm kiếm, Tài khoản)
│   ├── navigation/     # React Navigation / Router
│   ├── services/       # Location tracking, API client, WebSocket listener
│   └── store/          # Quản lý state thiết bị và cache
├── package.json
└── README.md
```

---

## 3. Lịch sử thay đổi cục bộ

| Ngày | Thay đổi | Chi tiết |
| --- | --- | --- |
| 2026-09-21 | Khởi tạo khung tài liệu | Tạo thư mục và blueprint kiến trúc ứng dụng di động |

# Kiến trúc Mobile Client (`apps/mobile`)

## 1. Định hướng nền tảng
- **Công nghệ triển khai**: **Flutter 3.x / Dart 3.x** hỗ trợ đa nền tảng (Android, iOS, Linux Desktop, macOS, Windows, Web).
- **Thư viện GIS & Bản đồ**: `flutter_map: ^8.3.2`, `latlong2: ^0.10.1`, Goong Map Tile Layer API.
- **Biểu tượng & Giao diện**: `flutter_lucide: ^1.55.0`, `google_fonts: ^9.0.0` (font chữ Inter chuẩn Design System LOCA).
- **Định vị thiết bị**: `geolocator: ^14.1.1` (GPS độ chính xác cao).
- **Vai trò**: Ứng dụng di động bản đồ thời gian thực dành cho người dùng di chuyển (định vị GPS chính xác cao, tra cứu dịch vụ, chế độ điều hướng rẽ từng khúc turn-by-turn kiểu Google Maps).

---

## 2. Cấu trúc mã nguồn thực tế

```text
apps/mobile/
├── lib/
│   ├── core/
│   │   ├── constants/          # Danh mục dịch vụ chuẩn hoá (service_catalog.dart)
│   │   └── theme/              # Bảng Design Tokens LOCA (app_colors, app_theme, app_radius, app_shadows, app_text_styles)
│   ├── features/
│   │   └── map/
│   │       └── presentation/
│   │           ├── screens/
│   │           │   └── map_screen.dart             # Màn hình bản đồ trung tâm & Bộ điều khiển Turn-by-Turn Navigation
│   │           └── widgets/
│   │               ├── category_chip_bar.dart      # Thanh lọc danh mục trượt ngang
│   │               ├── floating_map_controls.dart  # Nút chức năng nổi (GPS, Zoom, Theme)
│   │               ├── map_search_bar.dart         # Ô tìm kiếm địa điểm & dịch vụ
│   │               ├── quick_place_sheet.dart      # Bottom Sheet thông tin nhanh cơ sở
│   │               ├── service_marker_pin.dart     # Marker dịch vụ & Marker người dùng
│   │               ├── navigation_turn_banner.dart # Banner chỉ dẫn khúc rẽ trên đỉnh kiểu Google Maps
│   │               ├── navigation_bottom_hud.dart  # Thanh thông số hành trình ở đáy (ETA, km, mô phỏng xe)
│   │               └── navigation_vehicle_marker.dart # Mũi tên điều hướng xe xoay theo góc di chuyển 3D
│   └── main.dart                                   # Điểm khởi chạy ứng dụng Flutter
├── linux/                      # Cấu hình biên dịch chạy Desktop Linux
├── pubspec.yaml                # Khai báo dependencies
└── README.md
```

---

## 3. Chế độ Điều hướng Di chuyển (Turn-by-turn Navigation Mode)

- **Turn Banner**: Hộp xanh ngọc `#0F6E56` ở đỉnh màn hình hiển thị cự ly đến khúc rẽ, icon hướng rẽ (rẽ trái/phải, đi thẳng) và tên đường chuẩn bị rẽ.
- **Camera Follow & Bearing**: Camera tự động xoay theo góc phương vị (`bearing`) của xe, tâm bản đồ bám sát tọa độ di chuyển.
- **Tuyến đường Polyline**: Vẽ lộ trình dẫn đường sắc nét viền trắng nổi bật.
- **Simulated Drive Engine**: Bộ mô phỏng di chuyển mượt mà bám sát từng mét đường, đếm ngược ETA và cự ly thời gian thực.
- **Bottom Navigation HUD**: Hiển thị thời gian còn lại (phút), quãng đường (km), giờ đến dự kiến (ETA), nút Chạy xe mô phỏng, nút Khóa góc nhìn xe và nút Dừng hành trình.

---

## 4. Lịch sử thay đổi cục bộ

| Ngày | Thay đổi | Chi tiết |
| --- | --- | --- |
| 2026-09-21 | Khởi tạo khung tài liệu | Tạo thư mục và blueprint kiến trúc ứng dụng di động |
| 2026-10-17 | Triển khai Turn-by-turn Navigation Mode | Bổ sung chế độ điều hướng di chuyển kiểu Google Maps trên Flutter, camera bearing follow, banner rẽ, HUD đáy và hỗ trợ Linux Desktop |

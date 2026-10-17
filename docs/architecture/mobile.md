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
│   │   ├── services/           # Kết nối API Backend Server (mobile_api_service.dart)
│   │   └── theme/              # Bảng Design Tokens LOCA (app_colors, app_theme, app_radius, app_shadows, app_text_styles)
│   ├── features/
│   │   └── map/
│   │       └── presentation/
│   │           ├── screens/
│   │           │   └── map_screen.dart             # Màn hình bản đồ trung tâm & Bộ điều khiển Turn-by-Turn Navigation
│   │           └── widgets/
│   │               ├── category_chip_bar.dart      # Thanh lọc danh mục trượt ngang dạng Pill đồng bộ Web
│   │               ├── floating_map_controls.dart  # Nút chức năng nổi (GPS, Zoom, Theme)
│   │               ├── map_search_bar.dart         # Ô tìm kiếm địa điểm & dịch vụ dạng floating glass
│   │               ├── quick_place_sheet.dart      # Bottom Sheet thông tin nhanh cơ sở có ảnh bìa & avatar đồng bộ Web
│   │               ├── service_marker_pin.dart     # Marker dịch vụ & Marker vị trí người dùng kèm Radar Pulse Animation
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

## 4. Tích hợp Bản đồ & Đồng bộ Dữ liệu Máy chủ (API Sync)

- **Bản đồ Độ nét cao Sạch Watermark**: Tải mượt mà, độ nét chuẩn, hiển thị trọn vẹn nhãn đường phố tiếng Việt, loại bỏ hoàn toàn dòng chữ "API KEY REQUIRED".
- **Cấu hình Môi trường Tập trung (`apps/mobile/.env` & `AppEnv`)**:
  - `GOONG_MAPTILES_KEY`: Key bản đồ Goong từ cấu hình hệ thống LOCA.
  - `GOONG_API_KEY`: Key API Goong phục vụ geocoding và directions.
  - `MAP_TILE_URL` & `MAP_FALLBACK_TILE_URL`: URL tile bản đồ đường phố tối ưu.
  - `API_BASE_URL`: Địa chỉ máy chủ Backend (`http://localhost:3000`).
- **Dữ liệu Thời gian thực từ Server (`http://localhost:3000`)**:
  - Quét dịch vụ lân cận qua `/services/nearby` tại tọa độ trung tâm cố định LOCA Cần Thơ (`10.030595, 105.768795`).
  - Lấy danh mục dịch vụ từ `/services/categories`.
  - Lấy tuyến đường điều hướng chuẩn xác từ API `/directions`.
- **Hiệu ứng Animation Sinh động**:
  - Radar Pulse Wave tỏa sóng liên tục tại vị trí người dùng.
  - Bounce Scale Animation khi tap vào marker địa điểm.
  - Slide-up Animation mượt mà cho Bottom Sheet chi tiết dịch vụ.

- **Thiết kế Marker Teardrop Pin Kinh Điển Chuẩn Web (`service_marker_pin.dart`)**:
  - Dùng hình học Teardrop Pin vector chuẩn xác (`M 17,42.5 C 17,42.5 2.5,26.5 2.5,15.5 A 14.5,14.5 0 1,1 31.5,15.5 C 31.5,26.5 17,42.5 17,42.5 Z`).
  - Thân ghim sơn màu danh mục, viền trắng 2.4px, đổ bóng tiếp đất mềm mại (`ground shadow`).
  - Tâm ghim là vòng tròn trắng đặc (R=9), chứa icon Lucide danh mục mang màu thương hiệu.
  - Nhãn tên địa điểm (Label Pill) nền trắng mờ viền nhẹ, tự động co giãn, nằm ngay dưới chân ghim.
  - Điểm neo mũi nhọn ghim cắm chính xác tuyệt đối vào tọa độ GPS thực địa (`Offset(0, -42.5)`).
- **Vẽ Bản Đồ & Điều Hướng Đồng Bộ Bản Web (`map_screen.dart`)**:
  - Tuyến đường điều hướng hiển thị 2 lớp Polyline sắc nét: casing viền trắng (8.5px) và ruột xanh ngọc `AppColors.primary` (5.5px).
  - Tự động vẽ đoạn nối nét đứt **Road Connector** kèm chấm tròn junction point khi vị trí xuất phát cách xa tim đường (> 6m).
  - Tự động ẩn toàn bộ marker dịch vụ phụ khi đang ở chế độ điều hướng, chỉ hiển thị marker Vị trí của bạn / Xe và marker Điểm đến để tránh gây rối mắt người dùng.

---

## 5. Lịch sử thay đổi cục bộ

| Ngày | Thay đổi | Chi tiết |
| --- | --- | --- |
| 2026-09-21 | Khởi tạo khung tài liệu | Tạo thư mục và blueprint kiến trúc ứng dụng di động |
| 2026-10-17 | Triển khai Turn-by-turn Navigation Mode | Bổ sung chế độ điều hướng di chuyển kiểu Google Maps trên Flutter, camera bearing follow, banner rẽ, HUD đáy và hỗ trợ Linux Desktop |
| 2026-10-17 | Đồng bộ UI Web, CartoDB Tile & Server API | Thiết kế lại UI đồng bộ bản Web (Frosted card, cover, avatar, badge), cấu hình CartoDB Voyager, kết nối dữ liệu máy chủ và animation sinh động |
| 2026-10-17 | Cấu hình .env, loại bỏ Watermark & fix overflow | Bổ sung file .env, class AppEnv, tile không watermark và xử lý triệt để lỗi RenderFlex overflowed trên Marker |
| 2026-10-17 | Tái thiết kế Marker Teardrop Pin & Road Connector | Chuẩn hóa Marker Teardrop Pin vector giống 100% bản Web, icon Lucide trong tâm tròn trắng, nhãn tên, mũi nhọn cắm chuẩn GPS, vẽ đoạn nối nét đứt ra tim đường và ẩn marker phụ khi điều hướng |


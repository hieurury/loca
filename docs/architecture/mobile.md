# Kiến trúc Mobile Client (`apps/mobile`)

## 1. Định hướng nền tảng
- **Công nghệ triển khai**: **Flutter 3.x / Dart 3.x** hỗ trợ đa nền tảng (Android, iOS, Linux Desktop, macOS, Windows, Web).
- **Thư viện GIS & Bản đồ**: `maplibre_gl: ^0.27.1`, `latlong2: ^0.10.1`, Goong vector styles và Map Tiles API.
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


## Cải cách Task 102 — thiết kế triển khai

Tái sử dụng widgets hiện có và bổ sung panel khám phá. Tokens khoảng cách/motion/layout nằm tại core/theme/app_layout.dart. Màn hình điều phối các trạng thái khám phá, chọn dịch vụ, tải tuyến và xem tuyến/mô phỏng. MobileApiService báo lỗi dữ liệu thay vì dùng mẫu khi request thất bại; DirectionsRoute mang steps thật từ Goong. Tiến trình mô phỏng tính theo quãng đường và thời gian thực, không phụ thuộc mật độ polyline. UI giới hạn chiều rộng trên desktop, safe area và vùng cuộn trên điện thoại.

### Hiện trạng sau Task 102 (ưu tiên so với mô tả lịch sử phía trên)

- `discovery_panel.dart`: danh sách ngang dịch vụ theo khoảng cách; trạng thái tải, rỗng, lỗi và tải lại.
- Các widget search/category/detail/navigation được tái thiết kế với tokens hiện có; surface thuần, màu Teal, ảnh có placeholder khi lỗi, không rating mặc định.
- `app_layout.dart`: spacing, kích thước control 48, max panel 480 và motion 280ms; marker scale/pulse tuân theo disableAnimations.
- Mobile dùng font hệ thống/Roboto, không tải font online khi khởi động.
- API danh sách rỗng giữ nguyên rỗng; lỗi có thông báo. Directions không dựng đường fallback, đọc HTML instructions/maneuver từ Goong.
- Mô phỏng 8.3m/s theo Stopwatch, nội suy quãng đường tích lũy; bước rẽ dùng mốc dọc tuyến, ETA dùng tỷ lệ thời lượng từ API; pause/resume và Back/đóng tuyến dọn timer. Đây là xem trước/mô phỏng, chưa phải dẫn đường GPS thực tế.
- Vị trí mẫu Cần Thơ vẫn giữ nguyên và được ghi rõ trong header. Mobile chưa có realtime tracking dịch vụ qua WebSocket.
- Tests: MockClient kiểm tra dữ liệu rỗng/lỗi/429 và polyline/steps thật; widget kiểm tra khám phá → chi tiết → mô phỏng → Back ở 320×640, 390×844, 844×390 và chi tiết dark/chữ 1.6×.

- Task 103: Linux runner mở mặc định 400×900 logical pixels (dọc 20:9) để kiểm tra bố cục điện thoại 6,67 inch; không cam kết kích thước vật lý trên desktop khi chưa hiệu chuẩn DPI.

## Task 104 — monochrome và điều khiển bản đồ

- Renderer vẫn FlutterMap raster. Nền đường phố đổi thành CARTO Positron (`light_all`) / Dark Matter (`dark_all`) theo theme; lớp vệ tinh tùy chọn Google raster. Nguồn tile được ghi attribution tương ứng. Đây không phải Goong Map; chỉ API điều hướng backend dùng Goong.
- Bỏ header LOCA và hàng category. `MapSearchBar` dùng MenuAnchor/CheckboxMenuButton, Set rỗng = tất cả, OR giữa các danh mục; dropdown giữ mở và hiển thị số bộ lọc.
- Controls có theme, street/satellite, radar toggle, radius 0.5/1/3/5/10km, zoom và recenter. Radius đồng bộ cả API nearby lẫn CircleLayer, lọc khoảng cách phía client tránh hiển thị dữ liệu cũ ngoài bán kính.
- Camera focus 420ms, lấy chiều cao panel thực để đặt marker giữa vùng trống. Selected service vẽ cuối cùng; các service khác AnimatedOpacity 0.35. Pan bằng tay hủy camera animation.
- Marker service tròn, vùng chạm 48, icon 20; chỉ hiện label khi chọn. User dot xanh lam riêng biệt. Palette Mobile trắng/đen than không thay Web.
- Tests thêm dropdown nhiều danh mục/tất cả, chuyển tile light/dark, bật radar; tests luồng cũ xác minh marker trên panel ở ba kích thước.

## Task 105 — Goong vector Web proof of concept

Entry thử riêng lib/goong_preview.dart dùng maplibre_gl và style Goong. Không thay main.dart/Linux. Chạy flutter run -d web-server -t lib/goong_preview.dart --web-port 5181. Xác minh WebGL, tải styles/tiles/glyphs/sprites, zoom/pan và đổi sáng/tối/vệ tinh trước khi chuyển toàn màn hình Mobile.

Kết quả Task 105: maplibre_gl 0.27.1 chạy Goong trên Flutter Web; đã xác minh trực quan style tối/vệ tinh, marker, zoom/recenter. Build: `flutter build web -t lib/goong_preview.dart --output build/goong-web`; serve: `python3 -m http.server 5181 --bind 127.0.0.1 --directory build/goong-web`. Bản thử không cần API local để hiển thị nền; dùng Goong Map Tiles Key cấu hình hiện có.

## Task 106 — Goong vector trên Mobile Android

- Màn hình chính dùng `MapLibreMap` với ba style Goong: `goong_map_web.json`, `goong_map_dark.json` và `goong_satellite.json`. `flutter_map`, CARTO/OpenStreetMap và Google raster đã được loại khỏi runtime Mobile.
- `goong_map_view.dart` quản lý annotation native: marker dịch vụ/người dùng, z-index và opacity khi chọn, polygon radar đúng bán kính địa lý, route casing và camera animation/fitting.
- Theme, đường phố/vệ tinh và radar là toggle trực tiếp. Bán kính hiện ngay trên control (`500 m`, `1 km`, `3 km`, `5 km`, `10 km`) và có menu riêng để đổi giá trị.
- Android build yêu cầu JDK 21 do `maplibre_gl 0.27.1`. Đã build/cài/chạy trên Redmi Note 8 Pro Android 11; MapLibre khởi tạo GPU và Goong vector hiển thị thành công. Linux không thuộc phạm vi kiểm thử của task này.
- `API_BASE_URL=localhost` trên điện thoại trỏ về chính điện thoại. Khi debug API máy phát triển, dùng `--dart-define=API_BASE_URL=http://<LAN-IP>:3000` hoặc `adb reverse tcp:3000 tcp:3000`.

## Task 107 — Marker LOCA và dữ liệu API trên Android

- `goong_map_view.dart` sinh ảnh pin teardrop 64×80 bằng Canvas, ánh xạ danh mục dịch vụ sang bảy nhóm màu/icon và đăng ký tuần tự với MapLibre để tránh tranh chấp annotation.
- Marker thường dùng `iconSize=1.98`, marker chọn `2.43`; selection giữ z-index cao và làm mờ các marker còn lại. Tên đã có trong panel nên không dùng text annotation, tránh lỗi glyph/collision khiến icon chọn biến mất.
- `map_screen.dart` đợi animation đổi discovery/detail panel kết thúc trước khi đo. Camera đặt mũi pin trong miền an toàn tính từ chiều cao marker thực 194.4px, search overlay và khoảng cách panel 64px, tránh dùng bounds của panel cũ.
- APK debug trên thiết bị dùng `API_BASE_URL=http://192.168.1.21:3000`; debug manifest cho phép HTTP cleartext trong môi trường phát triển. Bản phát hành cần dùng HTTPS.
- Đã cài và chạy trên Redmi Note 8 Pro Android 11; API `/services/nearby` trả bốn dịch vụ thật và marker hệ thống hiển thị trên Goong.

## Trang tài khoản Mobile — Task191, 2026-11-07

`features/workspace/account_screen.dart` là route riêng từ menu hoặc marker cá nhân, thay account bottomsheet. `AccountScreen` lấy `/auth/me` và phân trang `/services/my`; hiển thị tên, lối vào thông tin cá nhân, đăng ký mới và danh sách dịch vụ sở hữu. `PersonalProfileScreen` cập nhật tên/số điện thoại/giới tính qua `PATCH /auth/profile`, email chỉ đọc. Không đổi thông tin đăng nhập.

Mỗi dịch vụ có trạng thái duyệt, bản sửa đang chờ, công tắc trực tuyến và lựa chọn AVAILABLE/BUSY/PAUSED/OFFLINE qua API status hiện có. Không cho bật dịch vụ chưa APPROVED; lỗi API giữ trạng thái cũ và thông báo. Các tác vụ sửa/xóa nằm trong action sheet; xóa có xác nhận, gọi soft-delete hiện có, không tự hủy yêu cầu. Module nhận yêu cầu chỉ hiện khi `/connections/configuration` cấp cấu hình tương ứng, tránh gắn cài đặt phương tiện cho cửa hàng. Các cấu hình nâng cao giữ API hiện hành; bỏ công tắc hoạt động bị lặp.

`MobileWorkspace` giữ phiên đăng nhập/heartbeat, điều hướng editor dịch vụ và đồng bộ bản đồ sau khi trở về. Account không phát GPS và không thay cấu hình local fixture/GPS thiết bị. Widget tests dùng HTTP mock cho các hành động ghi; nghiệm thu tài khoản người dùng giữ nguyên dịch vụ.

Phản hồi UI tiếp theo Task191: trang tài khoản lấy hồ sơ làm phần chính, hiện cover/avatar theo URL đã lưu (URL tương đối resolve qua API base URL), email/điện thoại/giới tính/ngày tham gia trên trang. Ảnh thiếu/lỗi có fallback. Dịch vụ chuyển thành hàng phẳng với switch/menu/trạng thái bên phải; CTA đăng ký ở tiêu đề phần bên dưới. Không thay API ghi hoặc cấu hình vị trí. Kiểm tra bố cục 320/390px và ngang844px, chữ160% cùng vùng chạm48px; ảnh review dùng liên hệ giả lập.

Marker bản thân mở `SelfLocationSheet` trên map thay vì đẩy thẳng tới account. Sheet reverse-geocode `_position` hiện tại qua `/geocode/reverse` (response.address), tách lỗi/tải địa chỉ và dịch vụ; lấy `/services/my?limit=2&page=1` rồi giới hạn client thêm2. PATCH status qua isActive, giữ trạng thái cũ nếu lỗi; chỉ APPROVED có công tắc hoạt động. Quản lý đầy đủ đóng sheet rồi mở account; đóng sheet đồng bộ lại map. Không đổi nguồn local-fixture/GPS và không dùng địa chỉ cơ sở thay vị trí marker.

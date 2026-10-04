# Kiến trúc Frontend Web (`apps/web`)

## 1. Vai trò và Công nghệ
- **Core**: Vue 3 (Composition API, `<script setup>`), TypeScript, Vite.
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`).
- **Iconography**: Lucide Icons (`@lucide/vue`, `lucide-vue-next`).
- **Routing**: Vue Router v4.
- **State Management**: Pinia.
- **Cổng mặc định**: `5173`.

---

## 2. Quy tắc phân chia thư mục

```text
apps/web/src/
├── pages/             # Các trang chính của ứng dụng
│   ├── HomePage.vue       # Trang chủ LOCA với bản đồ và bộ điều khiển bên phải
│   ├── AuthPage.vue       # Trang Xác thực độc lập (/login, /register, /auth) với mô hình người dùng hợp nhất
│   └── NotFoundPage.vue   # Trang 404
├── ui/
│   └── components/    # Các UI components tái sử dụng
│       ├── GoongMap.vue           # Component bản đồ Goong Map với hệ thống slot mở rộng
│       ├── MapRightControls.vue   # Bộ điều khiển nổi bên phải (Zoom, Loại bản đồ, Theme)
│       └── MapTopNavbar.vue       # Thanh Navigation nổi phía trên (Logo, Menu, Tìm kiếm, Ngôn ngữ, Avatar)
├── layouts/           # Các layout dùng chung (DefaultLayout.vue)
├── services/          # Các service gọi API (api.service.ts, map.service.ts)
├── utils/             # Các hàm tiện ích toán học GIS (geo.ts: tính toán polygon hình tròn)
├── router/            # Cấu hình Vue Router (index.ts)
├── store/             # State management tập trung với Pinia
│   ├── index.ts           # Store thông tin chung (Server status ping)
│   └── theme.ts           # Store quản lý Theme Sáng / Tối và đồng bộ localStorage
├── App.vue            # Root Component
├── main.ts            # Entry point ứng dụng
└── style.css          # Entry style Tailwind v4 & Design Tokens (Teal 600, Coral 400, Dual Theme)
```

---

## 3. Bảng chức năng các thành phần chính

| Đường dẫn | Vai trò / Chức năng | Phụ thuộc chính |
| --- | --- | --- |
| `src/services/map.service.ts` | Gửi HTTP request tới API `/map` để lấy MapTiles Key và cấu hình bản đồ | `fetch`, `VITE_API_BASE_URL` |
| `src/utils/geo.ts` | Tạo Polygon GeoJSON đường tròn theo bán kính (km) và định dạng khoảng cách | Thuần TypeScript |
| `src/utils/gps-filter.ts` | Bộ lọc tín hiệu GPS thông minh (GpsSignalStabilizer): khử rung giật (Deadband ~8m), từ chối mẫu ngoại lai (Accuracy > 140m), làm mịn chuyển động (EMA) và đánh giá chất lượng tín hiệu | Thuần TypeScript |
| `src/ui/components/GoongMap.vue` | Khởi tạo `@goongmaps/goong-js`, quản lý marker định vị người dùng, render vòng tròn bao phủ động tự ẩn, cung cấp slots (`top`, `top-left`, `top-center`, `top-right`, `right`, `bottom-left`, `bottom-right`, `bottom`) và helpers | `@goongmaps/goong-js`, `geo.ts` |
| `src/ui/components/MapRightControls.vue` | Bộ điều khiển nổi bên phải màn hình: Zoom (+/-), La bàn, Định vị người dùng, Toggle Bán kính bao phủ (1-click chu kỳ), Toggle Loại bản đồ (Đường phố / Vệ tinh) và Nút chuyển theme Sáng/Tối | `lucide-vue-next`, `theme.ts`, `geo.ts` |
| `src/ui/components/MapTopNavbar.vue` | Thanh Navigation nổi phía trên (Frosted Glass): Logo Vector & tên thương hiệu LOCA, danh mục điều hướng (Khám phá, Dịch vụ, Địa điểm, Cộng đồng), phím tắt tìm kiếm ⌘K với popover danh mục, chọn ngôn ngữ VI/EN, và avatar người dùng với menu tài khoản | `lucide-vue-next` |
| `src/store/theme.ts` | Quản lý chế độ theme (`light` / `dark`), đồng bộ class `.dark` lên thẻ `<html>` và lưu `localStorage` | `pinia`, `vue` |
| `src/layouts/DefaultLayout.vue` | Layout toàn màn hình không có thanh cuộn thừa, tự động hỗ trợ dual theme và slot linh hoạt | `vue-router` |
| `src/pages/AuthPage.vue` | Trang Xác thực độc lập (`/login`, `/register`, `/auth`) với thiết kế Split Layout (Desktop) và Centered Card (Mobile); nhận diện thương hiệu Teal 600, chuyển đổi tab Đăng nhập/Đăng ký mượt mà, hỗ trợ quay lại bản đồ, nút toggle Theme và thông điệp khẳng định mô hình người dùng hợp nhất (không phân chia vai trò khi đăng ký) | `lucide-vue-next`, `auth.service.ts`, `auth.ts`, `theme.ts` |
| `src/pages/HomePage.vue` | Trang chủ hiển thị bản đồ toàn màn hình, yêu cầu quyền vị trí người dùng khi vào trang, kết nối MapTopNavbar (#top), MapRightControls (#right) và GoongMap với cơ chế tự động đồng bộ style bản đồ đường phố theo theme sáng/tối | `GoongMap.vue`, `MapRightControls.vue`, `MapTopNavbar.vue` |

| `src/services/api.ts` | HTTP Fetch Wrapper chuẩn: Đóng gói GET, POST, PATCH, PUT, DELETE, tự động đính kèm token, xử lý query params, parse JSON, chuẩn hóa lỗi `ApiError`, an toàn môi trường SSR/Node | Thuần Fetch, TypeScript |
| `src/services/auth.service.ts` | Danh sách 10 API Client Xác thực chuẩn hóa theo mô hình 3 lớp (`USER`, `USER_SECURITY`, `USER_PROFILE`): register, login, refreshToken, logout, getMe, updateProfile, changePassword, verifyEmail, forgotPassword, resetPassword | `api.ts` |

---

## 4. Lịch sử thay đổi cục bộ

| Ngày | Thay đổi | Chi tiết |
| --- | --- | --- |
| 2026-09-21 | Khởi tạo cấu trúc Web | Cấu hình Vite, Vue 3, Tailwind CSS v4, Vue Router, Pinia, Lucide Icons |
| 2026-09-21 | Tích hợp Goong Map & Slots UI | Cài đặt @goongmaps/goong-js, xây dựng GoongMap.vue với hệ thống slot và giao diện HomePage toàn màn hình |
| 2026-09-22 | Cấu hình màu sắc & Bộ điều khiển bản đồ | Thiết lập màu chủ đạo Teal 600, Coral 400, nền sáng Neutral, Dual Theme, xây dựng MapRightControls.vue và nâng cấp GoongMap.vue |
| 2026-09-22 | Tinh giản Controls & Đồng bộ Theme | Chuyển độ bao phủ sang toggle tuần hoàn 1-chạm (loại bỏ modal); tinh giản loại bản đồ chỉ còn Đường phố / Vệ tinh toggle trực tiếp; tự động đồng bộ sáng/tối cho bản đồ đường phố theo theme hệ thống |
| 2026-09-22 | Khắc phục đồng bộ Theme Bản đồ | Nâng cấp themeStore hỗ trợ prefers-color-scheme hệ điều hành; nạp theme sớm tại main.ts; tối ưu GoongMap.vue với setStyle { diff: false } và tự động đồng bộ phong cách sáng/tối ngay từ frame khởi tạo |
| 2026-09-22 | Nâng cấp Định vị & Marker Người dùng | Khắc phục lệch tâm marker root 44x44px; loại bỏ hoàn toàn gán cứng tọa độ mặc định; xóa bỏ kéo thả tự gán vị trí động, bắt buộc 100% qua GPS thực tế; tích hợp watchPosition liên tục; tính toán isAtUserLocation và flyTo tức thì |
| 2026-09-22 | Sửa triệt để lỗi Marker trôi & UI 5 tầng | Loại bỏ hoàn toàn race condition khởi tạo kép Goong JS trong GoongMap.vue bằng cờ isInitializingMap và gán instance sớm; tái thiết kế UI Marker GPS 5 tầng sang trọng (Dual Sonar Pulse 2.4s, Glass Aura, 3D Pearl Shield Ring, Emerald Teal 600 Core, Specular Glare Dot) bám dính tuyệt đối 1:1 với tọa độ bản đồ khi pan/zoom |
| 2026-09-22 | Tích hợp GIF maps.gif & Nâng cấp Loading | Tích hợp file GIF động maps.gif làm biểu tượng loading bản đồ; thiết kế lại card Glassmorphism, micro progress shimmer bar, bổ sung slot #loading và hiệu ứng chuyển cảnh mượt mà |
| 2026-09-22 | Tích hợp icon user_marker.png & Anchor Bottom | Sử dụng ảnh ghim user_marker.png làm marker vị trí người dùng; phân tích BBox và căn chỉnh chính xác anchor: 'bottom' để chân que cắm chạm đất đúng tọa độ GPS; bổ sung bóng tiếp đất và radar vi mô |
| 2026-09-22 | Thiết kế Marker Teardrop Vector & GSAP Animation | Loại bỏ ảnh raster tĩnh, thay thế bằng SVG Vector hình giọt nước đặc ruột màu Teal 600 (#0F6E56) viền ngọc trai thích ứng Dual Theme; tích hợp thư viện GSAP tạo hiệu ứng rơi nảy đàn hồi (bounce.out), nở bóng đất và radar sóng mỗi khi target/locate/click; anchor đáy cắm chính xác tuyệt đối tọa độ GPS |
| 2026-09-22 | Ổn định Tín hiệu GPS & Chống Nhảy Marker | Xây dựng GpsSignalStabilizer: loại bỏ mẫu sai số lớn (>140m), thiết lập Deadband 8m giữ cố định marker khi đứng yên, thuật toán EMA làm mịn tọa độ khi di chuyển; hợp nhất luồng watchPosition duy nhất, chặn kích hoạt GSAP ngoài ý muốn khi chạy ngầm; hiển thị nhãn chất lượng tín hiệu trên popup |
| 2026-09-23 | Thiết kế Top Floating Navbar & Slot #top | Bổ sung slot #top vào GoongMap.vue; xây dựng component MapTopNavbar.vue dạng nổi Frosted Glass đồng bộ với MapRightControls: Logo LOCA vector, các trang điều hướng, tìm kiếm thông minh ⌘K với popover danh mục, chọn ngôn ngữ VI/EN và avatar người dùng với menu tài khoản |
| 2026-09-23 | Fix NetworkError flyTo & Map Error UI GIF | Sửa lỗi map.on('error') chặn các lỗi abort tile khi flyTo/pan/zoom bản đồ; tái thiết kế giao diện báo lỗi đồng bộ với loading bằng map_error.gif, chữ 'Không thể tải bản đồ' và nút 'Thử lại' Teal 600 |
| 2026-09-23 | Hiện thực hóa Auth Domain & Bảo mật | Xây dựng authApiService, auth store Pinia, tích hợp nhận diện trạng thái xác thực người dùng trên MapTopNavbar (avatar, dropdown tài khoản, nút đăng xuất) |
| 2026-09-23 | Thiết kế Dedicated AuthPage & Mô hình Hợp nhất | Tái thiết kế toàn diện trang Đăng nhập / Đăng ký độc lập (`AuthPage.vue`) tại `/login`, `/register`, `/auth`; loại bỏ modal popover trên bản đồ; triệt tiêu phân chia vai trò khi đăng ký, khẳng định dịch vụ là sự mở rộng của profile người dùng |
| 2026-09-23 | Khắc phục Goong MapTiles Key & Fallback Resilience | Bổ sung fallback `effectiveTilesKey` tại `GoongMap.vue` (ưu tiên config server -> `VITE_GOONG_MAPTILES_KEY` -> default fallback), tạo file `apps/web/.env` đảm bảo bản đồ không bao giờ bị gián đoạn khởi tạo |
| 2026-10-04 | Chuẩn hóa API Wrapper & Bộ 10 Auth APIs Client | Xây dựng `api.ts` Fetch Wrapper chuẩn mực cho `apps/web` (đóng gói GET/POST/PATCH/PUT/DELETE, token handling, ApiError, SSR guard). Tái cấu trúc bộ 10 API xác thực trong `auth.service.ts` khớp mô hình 3 lớp (`USER`, `USER_SECURITY`, `USER_PROFILE`), bảo đảm type-safety tuyệt đối với Pinia store |








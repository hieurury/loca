# Hệ thống thiết kế LOCA (Design System Tokens)

Tài liệu này quy định bảng Design Tokens chuẩn cho toàn bộ giao diện của dự án LOCA (Web Vue 3 và Mobile Flutter), tuân thủ theo skill [design-taste-frontend](../.agents/skills/design-taste-frontend/SKILL.md). Mọi component, màn hình và phần tử UI bắt buộc phải áp dụng các token trong tài liệu này.

---

## 1. Bảng màu (Color Tokens)

Hệ thống màu sắc LOCA được thiết lập với bộ nhận diện chủ đạo: **Primary Teal 600** thanh lịch, **Accent Coral 400** mạnh mẽ và nổi bật cho các hành động CTA, cùng hệ nền **Neutral** hỗ trợ trọn vẹn 2 chế độ **Sáng (Light Mode)** và **Tối (Dark Mode)**.

### A. Màu thương hiệu & Hành động (Brand & Action Colors)
| Tên token | Giá trị HEX | Mô tả / Phạm vi áp dụng |
| --- | --- | --- |
| `color.primary` | `#0F6E56` (Teal 600) | Màu chủ đạo hệ thống, nút hành động chính, ghim bản đồ chính, trạng thái active |
| `color.primary-hover` | `#08503E` (Teal 700) | Trạng thái hover/active của nút hành động chính |
| `color.primary-subtle` | `#E6F4F1` (Light) / `#0A3F32` (Dark) | Nền phụ của tag active, badge thương hiệu nhẹ |
| `color.accent` | `#D85A30` (Coral 400) | Nút kêu gọi hành động (CTA), thông báo khẩn, ghim sự kiện nổi bật |
| `color.accent-hover` | `#BF4B24` (Coral 500) | Trạng thái hover/active của nút CTA |
| `color.accent-subtle` | `#FBECE8` (Light) / `#4C1D0E` (Dark) | Nền chip cảnh báo nhẹ, highlight quan trọng |
| `color.success` | `#10B981` (Emerald 500) | Trạng thái hoạt động, GPS kết nối thành công, online |
| `color.warning` | `#F59E0B` (Amber 500) | Cảnh báo, trạng thái chờ (loading/pending) |
| `color.danger` | `#EF4444` (Rose 500) | Lỗi kết nối, offline, hủy thao tác |

### B. Theme Sáng (Light Theme - Mặc định, nền sáng nhẹ)
| Tên token | Giá trị HEX | Dùng cho |
| --- | --- | --- |
| `color.background` | `#F8FAFC` (Slate 50) | Nền canvas ứng dụng, nền sáng dịu mắt |
| `color.surface` | `#FFFFFF` | Nền thẻ (card), thanh navbar, popover, floating control |
| `color.surface-subtle` | `#F1F5F9` (Slate 100) | Nền khối con, ô search/input, nút phụ |
| `color.border` | `#E2E8F0` (Slate 200) | Đường phân cách, viền thẻ nhẹ |
| `color.text` | `#0F172A` (Slate 900) | Chữ chính, tiêu đề có độ tương phản cao |
| `color.text-muted` | `#64748B` (Slate 500) | Chữ phụ, nhãn phụ, placeholder |
| `color.text-disabled` | `#94A3B8` (Slate 400) | Chữ bị vô hiệu hóa |

### C. Theme Tối (Dark Theme)
| Tên token | Giá trị HEX | Dùng cho |
| --- | --- | --- |
| `color.dark.background` | `#0B1120` | Nền canvas toàn bộ ứng dụng ban đêm |
| `color.dark.surface` | `#1E293B` (Slate 800) | Nền thẻ (card), floating control, modal |
| `color.dark.surface-subtle` | `#334155` (Slate 700) | Nền khối con, ô input, dropdown menu |
| `color.dark.border` | `#334155` (Slate 700) | Đường kẻ phân cách, viền khối tối |
| `color.dark.text` | `#F8FAFC` (Slate 50) | Chữ chính, tiêu đề |
| `color.dark.text-muted` | `#94A3B8` (Slate 400) | Chữ phụ, nhãn phụ, mô tả |
### D. Bảng màu & Icon Danh mục dịch vụ chuẩn hóa (Category Tokens)
Mỗi danh mục được gán cố định một màu nhận diện sắc nét, nền subtle tương thích 2 theme và một Icon Lucide SVG riêng biệt (tuyệt đối không dùng emoji hệ thống theo skill `design-taste-frontend`):

| Danh mục | Slug | Icon Lucide | Mã màu nhận diện | Nền Subtle (Light) | Nền Subtle (Dark) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Di chuyển & Vận tải** | `di-chuyen` | `Car` | `#2563EB` (Blue 600) | `#EFF6FF` | `#1E293B` |
| **Ẩm thực & Đồ uống** | `an-uong` | `Utensils` | `#EA580C` (Orange 600) | `#FFF7ED` | `#2A1B14` |
| **Thực phẩm & Nông sản** | `thuc-pham` | `ShoppingBag` | `#16A34A` (Green 600) | `#F0FDF4` | `#14291D` |
| **Sửa chữa & Kỹ thuật** | `sua-chua` | `Wrench` | `#D85A30` (Coral 400 - Accent) | `#FBECE8` | `#381E15` |
| **Lưu trú & Khách sạn** | `luu-tru` | `Bed` | `#6366F1` (Indigo 500) | `#EEF2FF` | `#1E2038` |
| **Làm đẹp & Sức khỏe** | `lam-dep-suc-khoe` | `Sparkles` | `#E11D48` (Rose 600) | `#FFF1F2` | `#33161D` |
| **Dịch vụ & Tiện ích khác** | `dich-vu-khac` | `Layers` | `#0F6E56` (Teal 600 - Primary) | `#E6F4F1` | `#132E27` |

---

## 2. Bo góc (Radius Tokens)

| Tên token | Giá trị | Dùng cho |
| --- | --- | --- |
| `radius.sm` | `6px` (`rounded-md`) | Nút nhỏ, input field, chip/tag lọc dịch vụ |
| `radius.md` | `10px` (`rounded-xl`) | Thẻ (card) dịch vụ, modal nhỏ, danh sách |
| `radius.lg` | `14px` (`rounded-2xl`) | Bottom sheet trên mobile, modal chính, khung bản đồ |
| `radius.full` | `9999px` (`rounded-full`) | Status badge tròn, nút icon tròn (FAB) |

---

## 3. Đổ bóng (Elevation / Shadow Tokens)

| Tên token | Giá trị CSS | Dùng cho |
| --- | --- | --- |
| `shadow.sm` | `0 1px 2px rgba(0, 0, 0, 0.2)` | Thẻ trên nền tối, input |
| `shadow.md` | `0 4px 12px rgba(0, 0, 0, 0.3)` | Card dịch vụ nổi bật, popover thông tin địa điểm |
| `shadow.lg` | `0 10px 25px rgba(0, 0, 0, 0.45)` | Modal, Bottom sheet bản đồ, Floating Action Button |

---

## 4. Thang khoảng cách (Spacing Scale)

Chỉ sử dụng các bội số pixel sau, không dùng giá trị lẻ:
- `4px` (`gap-1`, `p-1`): Khoảng cách icon và text ngắn
- `8px` (`gap-2`, `p-2`): Padding nút nhỏ, khoảng cách nhãn
- `12px` (`gap-3`, `p-3`): Padding ô nhập liệu, khoảng cách giữa các trường nhỏ
- `16px` (`gap-4`, `p-4`): Padding mặc định của card, khoảng cách giữa các phần tử
- `24px` (`gap-6`, `p-6`): Khoảng cách giữa các khối nội dung lớn
- `32px` (`gap-8`, `p-8`): Khoảng cách phân đoạn màn hình

---

## 5. Typography Tokens

| Tên token | Kích thước / Trọng số | Dùng cho |
| --- | --- | --- |
| `text.title` | `24px / Bold (700)` | Tiêu đề chính màn hình, tên địa điểm lớn |
| `text.heading` | `18px / SemiBold (600)` | Tiêu đề khối, tiêu đề card dịch vụ |
| `text.subheading` | `15px / Medium (500)` | Tiêu đề mục con, nhãn trường |
| `text.body` | `14px / Regular (400)` | Nội dung chính, mô tả địa điểm, địa chỉ |
| `text.caption` | `12px / Regular (400)` | Chú thích khoảng cách, thời gian, nhãn trạng thái |

---

## 7. Phần tử bản đồ & Bộ điều khiển trực tiếp (Map Elements & Direct Toggle Controls)

### A. Marker vị trí người dùng

Xem quy tắc **Marker Web — cập nhật 22/10/2026** bên dưới cho hình học, trạng thái và cách hợp nhất marker. Marker Bạn có nhận diện riêng, không còn dùng teardrop/bounce/radar cho mọi đối tượng.

### B. Vòng tròn độ bao phủ (Coverage Radius)
- **Các mức tiêu chuẩn**: `500m` (0.5km), `1km` (1.0km - Mặc định), `3km` (3.0km), `10km` (10.0km), và `Tắt`.
- **Lớp đệm (Fill)**: Nền Teal 600 (`#0F6E56`), độ mờ `16%`.
- **Đường viền (Stroke)**: Màu Teal 600, độ rộng `1.5px`, độ mờ `75%`, kiểu nét đứt (`dasharray: [2, 2]`).
- **Cơ chế Toggle trực tiếp**: Nhấn nút Radar để luân chuyển tuần hoàn `1km (Mặc định) -> 3km -> 10km -> 500m -> Tắt -> 1km`, không mở popup/modal gây cản trở tầm nhìn. Nút hiển thị badge mức bán kính hiện tại khi bật. Tự động mờ dần và ẩn sau 5 giây để tránh che khuất bản đồ.

### C. Cơ chế chuyển đổi Loại bản đồ & Đồng bộ Sáng/Tối (Map Style Toggle & Theme Sync)
- **2 chế độ tinh giản**: Bản đồ Đường phố (Street) và Ảnh Vệ tinh (Satellite).
- **Toggle 1-chạm**: Nhấn trực tiếp nút Map Type trên thanh bên phải để chuyển đổi giữa Street và Satellite mà không cần qua modal/popup.
- **Đồng bộ Sáng / Tối tự động**:
  - Khi ở chế độ **Đường phố**: Bản đồ tự động đổi kiểu theo theme hệ thống — Theme Sáng dùng `goong_map_web`, Theme Tối dùng `goong_map_dark`.
  - Khi ở chế độ **Vệ tinh**: Luôn giữ `goong_satellite` bất kể theme sáng hay tối.

### D. Lớp phủ tải bản đồ tối giản (Minimal Map Loading Overlay with Animated GIF)
- **Thiết kế tối giản thuần khiết (No Container/Card)**: Không sử dụng khung thẻ bao bọc (card/panel), không viền hay bóng đổ nhân tạo. Giao diện tải chỉ bao gồm hình ảnh động GIF và dòng chữ thông báo trạng thái đặt trên lớp nền mờ toàn màn hình `bg-(--bg-app)/80 backdrop-blur-md`.
- **Biểu tượng động trung tâm**: Hiển thị trực tiếp ảnh GIF động `maps.gif` (`assets/images/gif/maps.gif`) với kích thước tối ưu `112px - 128px` (`w-28 h-28 sm:w-32 sm:h-32`), không có khung vuông hay viền bao quanh.
- **Typography thông báo trạng thái**: Một dòng chữ duy nhất **"Đang tải bản đồ"** (`text-sm sm:text-base font-medium text-(--text-main) mt-2 tracking-wide`), không thêm tiêu đề phụ hay thanh tiến trình rườm rà.
- **Hiệu ứng chuyển cảnh (Fade Transition)**: Sử dụng `<Transition name="loca-loading-fade">` với hiệu ứng mờ dần (`opacity: 0`) và thu nhẹ (`scale 0.97`) trong `0.4s` khi bản đồ nạp xong, đảm bảo chuyển tiếp êm ái.

### E. Service Marker Base, Popover Đầy Đủ & Tương Tác Focus / Toggle
- Hình học phân biệt dịch vụ cố định, lưu động và chính chủ theo quy tắc Marker Web bên dưới. Không dùng một teardrop cho mọi đối tượng.
- **Service Popover tinh gọn** (cập nhật 2026-10-21):
  - Nền solid `--bg-surface`, chữ theo theme, bo góc `--radius-md`, bóng `--shadow-card`; không ảnh bìa, gradient hoặc kính mờ.
  - Rộng 256px, padding 16px; chỉ giữ danh mục, khoảng cách, tên, trạng thái và hai nút Chi tiết / Chỉ đường.
  - Khi mở chi tiết, ẩn popover để tránh hai khung che nhau.
- **Cơ chế Toggle & Tương tác Focus Marker**:
  - **Quy tắc kỹ thuật bắt buộc cho Marker GoongJS / Mapbox**:
    - **TUYỆT ĐỐI CẤM** gán thuộc tính CSS `transform` (như `transform: scale(...)` hay `translate`) lên phần tử gốc của Marker (`.loca-svc-marker-root`). GoongJS / Mapbox sử dụng inline style `transform: translate(x, y) translate(-50%, -100%)` để định vị tọa độ địa lý thực trên canvas. Nếu gán `transform` lên root, CSS sẽ ghi đè tọa độ địa lý khiến marker bị văng lên góc trên bên trái `(0, 0)` của bản đồ.
    - Mọi hiệu ứng phóng to (scale), nảy (bounce), dịch chuyển tương tác bắt buộc phải áp dụng lên thẻ con bên trong: `.loca-svc-marker-inner`.
  - **Toggle trên Marker**: Nhấp vào marker để mở popover và target; nhấp lại lần nữa vào chính marker đó để đóng popover và untarget.
  - **Tắt Popover linh hoạt**: Bấm nút 'X' trên popover hoặc click vào một điểm bất kỳ bên ngoài khoảng trống bản đồ sẽ tự động đóng popover và untarget.
  - Marker được chọn lên trên và có viền focus; marker Bạn giữ nguyên độ rõ. Không scale/bounce liên tục khi nhận vị trí. Nhãn selected được đặt phía trên để tránh nhãn Bạn phía dưới.

  - **Tự động Phóng to / Thu nhỏ êm ái (Smooth & Gentle Camera Animation)**:
    - Animation chuyển động camera `flyTo` được thiết lập tốc độ nhẹ nhàng, từ tốn: `speed: 0.65`, `duration: 1200ms`, `curve: 1.3`, `easing: (t) => t * (2 - t)` loại bỏ triệt để hiện tượng giật cục tốc độ cao, đem lại trải nghiệm êm ái, mượt mà.
    - Khi target marker: Lưu lại góc nhìn trước đó (`previousViewport`), bản đồ lướt nhẹ nhàng phóng to lại gần marker (zoom 16.2).
    - Khi untarget: Bản đồ lướt từ từ thu nhỏ trở về đúng tọa độ tâm và mức zoom ban đầu.
- **Khung chi tiết dịch vụ (`ServiceDetailBottomPanel.vue`)**:
  - Màn hình từ 768px: khung trái rộng 384px, cách trái 16px, trên 144px, dưới 24px. Nội dung cuộn độc lập.
  - Màn hình nhỏ hơn 768px: sheet dưới, cao tối đa 65dvh.
  - Dùng token surface/text/primary/radius/shadow hiện hành, ảnh bìa đơn giản, tên đầy đủ, địa chỉ và mô tả không cắt dòng.
  - Giữ Chỉ đường, Gọi điện, Bản đồ ngoài và Đặt phương tiện khi phù hợp. Không hiển thị đánh giá/xác minh/giờ hoạt động giả định; thiếu giờ thì ghi Chưa cập nhật.
  - Khi mở chi tiết, tạm ẩn danh sách tìm kiếm nhưng giữ bộ lọc; đóng chi tiết thì danh sách hiện lại nếu đang mở.

### F. Chính sách Bảo mật & Quyền riêng tư Người dùng (User Privacy & Display Policy)
- **Nguyên tắc cốt lõi**:
  - **Khách hàng (người dùng thông thường / không cung cấp dịch vụ) LUÔN LUÔN Ở TRẠNG THÁI PRIVATE**, tuyệt đối **KHÔNG** hiển thị công khai trên bản đồ cho người dùng khác thấy.
  - Khách hàng chỉ được phép hiển thị vị trí ở một số giai đoạn hoặc trường hợp cá biệt do hệ thống quy định (ví dụ: Chế độ đặt phương tiện / chia sẻ chuyến đi trong luồng booking khi cần kết nối tài xế).
  - Bản đồ trang chủ công khai chỉ hiển thị:
    1. Vị trí GPS của chính người dùng hiện tại (Marker "Bạn").
    2. Các cơ sở, dịch vụ và nhà cung cấp đã được quản trị viên phê duyệt (`services` có `approvalStatus = 'approved'`).
  - Nghiêm cấm broadcast tọa độ hoặc hiển thị danh sách người dùng vãng lai/khách hàng lên bản đồ công khai.

---

## 8. Thanh Navigation nổi phía trên (Top Floating Navbar)

Thanh Navigation trên đỉnh (`apps/web/src/ui/components/MapTopNavbar.vue`) được thiết kế đồng bộ hoàn hảo với khối Sidebar điều khiển bên phải (`MapRightControls.vue`), mang lại trải nghiệm khám phá không gian thông suốt và hiện đại.

### A. Phong cách và Cấu trúc tổng thể
- **Dạng nổi (Floating Bar)**: Căn giữa theo khung lưới `max-w-7xl mx-auto`, cách đỉnh 16px (`top-4 inset-x-4`), lơ lửng trên nền bản đồ không gian.
- **Hiệu ứng Frosted Glass**: Sử dụng lớp kính mờ `.glass-panel` với `background: var(--bg-surface-glass)`, `backdrop-filter: blur(12px)`, viền mờ `1px solid var(--border-subtle)`, bo góc `rounded-2xl` và bóng đổ sâu `shadow-xl`. Chiều cao tiêu chuẩn `h-14` (56px) đến `h-15` (60px).

### B. Cấu trúc bên trái (Brand & Navigation)
- **Vector Logo LOCA**: Biểu tượng ghim giọt nước kết hợp la bàn đa giác tinh xảo, dải màu gradient Teal 600 (`#189877` $\rightarrow$ `#0F6E56` $\rightarrow$ `#08503E`), viền kép ngọc trai trắng tương phản cao.
- **Tên thương hiệu**: Chữ in hoa `LOCA` (`font-black tracking-wide text-lg text-(--text-main)`) kèm dấu chấm định vị Teal 600 và huy hiệu `MAPS` tinh tế.
- **Vạch phân cách**: Đường kẻ dọc mảnh `w-px h-5 bg-(--border-subtle) mx-2 sm:mx-3`.
- **Danh mục điều hướng (Nav Links)**:
  - Khám phá (`Compass` - Mặc định active trên bản đồ)
  - Dịch vụ (`Layers` kèm badge `Mới` màu Coral 400)
  - Địa điểm (`MapPin`)
  - Cộng đồng (`Users`)
- **Trạng thái Active**: Nền `bg-[#0F6E56]/12`, chữ `text-[#0F6E56] font-semibold`, bo góc `rounded-xl`, đổ bóng vi mô `shadow-2xs`.
- **Responsive Mobile**: Trên màn hình `< 768px`, danh mục thu gọn thành nút Menu hamburger mở popover trượt nhẹ nhàng.

### C. Cấu trúc bên phải (Quick Actions & Profile)
- **Tìm kiếm Động Trực tiếp trên Navbar (Expandable Inline Search Box)**:
  - **Không sử dụng modal riêng**: Tuyệt đối không hiển thị modal spotlight pop-up che khuất màn hình hay ngắt quãng luồng trải nghiệm bản đồ của người dùng.
  - **Mở rộng trực tiếp tại Navbar**: Khi người dùng click nút tìm kiếm hoặc gõ phím tắt `⌘K` / `Ctrl+K`, nút tìm kiếm mở rộng thành ô input trực tiếp ngay trên thanh Navbar (`w-48 sm:w-60 md:w-68`), tự động focus con trỏ chuột.
  - **Đồng bộ thời gian thực với Sidebar kết quả**: Khi người dùng nhập từ khóa tìm kiếm, thanh Sidebar bên trái (`ServicesResultsDrawer`) tự động xuất hiện và hiển thị kết quả lọc cơ sở phù hợp theo thời gian thực.
  - **Tương tác nhanh**:
    - Nút xóa nhanh `X` để xóa toàn bộ từ khóa.
    - Nút `ESC` hoặc click ra ngoài (click-outside) để thu gọn ô input khi không có từ khóa.
    - Nút tìm kiếm ở trạng thái thu gọn sẽ hiển thị từ khóa đang tìm kiếm và highlight xanh Teal nổi bật, giúp người dùng nắm bắt ngữ cảnh tìm kiếm hiện tại.
- **Nút Chọn ngôn ngữ (Language Selector)**:
  - Biểu tượng `Globe` kèm nhãn ngôn ngữ viết hoa (`VI` / `EN`) và mũi tên `ChevronDown`.
  - Menu Dropdown: Chuyển đổi linh hoạt giữa Tiếng Việt và English kèm dấu tick `Check` xanh Teal.
- **Avatar Người dùng (User Avatar)**:
  - Khung tròn `w-9 h-9 sm:w-10 sm:h-10` nền gradient Teal 600 (`#0F6E56` $\rightarrow$ `#148A6D`), chữ cái đại diện nổi bật, vòng ring kép và chấm trạng thái online xanh ngọc (`bg-emerald-500`).
  - Menu Dropdown tài khoản: Hiển thị tóm tắt tên/email, các liên kết *Hồ sơ cá nhân*, *Địa điểm đã lưu*, *Cài đặt*, và nút *Đăng xuất* màu Coral 400 (`#D85A30`).
- **Tương tác thông minh**: Hỗ trợ đầy đủ click-outside để đóng các menu dropdown và bắt phím `Escape` để thoát nhanh.
- **Nút Chọn ngôn ngữ (Language Selector)**:
  - Biểu tượng `Globe` kèm nhãn ngôn ngữ viết hoa (`VI` / `EN`) và mũi tên `ChevronDown`.
  - Menu Dropdown: Chuyển đổi linh hoạt giữa Tiếng Việt và English kèm dấu tick `Check` xanh Teal.
- **Avatar Người dùng (User Avatar)**:
  - Khung tròn `w-9 h-9 sm:w-10 sm:h-10` nền gradient Teal 600 (`#0F6E56` $\rightarrow$ `#148A6D`), chữ cái đại diện nổi bật, vòng ring kép và chấm trạng thái online xanh ngọc (`bg-emerald-500`).
  - Menu Dropdown tài khoản: Hiển thị tóm tắt tên/email, các liên kết *Hồ sơ cá nhân*, *Địa điểm đã lưu*, *Cài đặt*, và nút *Đăng xuất* màu Coral 400 (`#D85A30`).
- **Tương tác thông minh**: Hỗ trợ đầy đủ click-outside để đóng các menu dropdown/search bar và bắt phím `Escape` để thoát nhanh.

---

## 9. Giao diện Báo lỗi bản đồ (Map Error State UI)

Khi xảy ra lỗi khởi tạo nghiêm trọng không thể phục hồi (thiếu API Key, sập server, mất WebGL Context), giao diện báo lỗi của bản đồ (`GoongMap.vue`) hiển thị đồng bộ hoàn hảo với phong cách của giao diện Loading (`maps.gif`):

- **Bố cục tối giản (Minimalist Layout)**: Không sử dụng hộp thoại modal hay khung viền hộp trắng cục bộ gây thô cứng, mà sử dụng lớp nền bán trong suốt `bg-(--bg-app)/80 backdrop-blur-md` bao phủ toàn bộ màn hình.
- **Biểu tượng động trực quan**: Hiển thị ảnh GIF động `map_error.gif` (`assets/images/gif/map_error.gif`) với kích thước tương đương `maps.gif` (`w-28 h-28 sm:w-32 sm:h-32 object-contain`).
- **Typography thông báo**: 
  - Tiêu đề cố định duy nhất: **"Không thể tải bản đồ"** (`text-sm sm:text-base font-medium text-(--text-main) mt-2 tracking-wide`).
  - Dòng mô tả lỗi phụ trợ: Hiển thị ngắn gọn, tinh tế (`text-xs text-(--text-muted) mt-1 max-w-xs text-center leading-relaxed`).
- **Nút hành động (Retry Button)**: Nút **"Thử lại"** màu Teal 600 (`bg-[#0F6E56] hover:bg-[#08503E] active:scale-95 text-white text-xs sm:text-sm font-semibold px-5 py-2 sm:py-2.5 rounded-xl shadow-md transition-all`) tích hợp icon `RotateCcw` xoay nhẹ khi hover.
- **Cơ chế lọc lỗi thông minh (Smart Non-fatal Error Suppression)**: Trong quá trình người dùng thao tác trên bản đồ (bay về vị trí cá nhân `flyTo`, pan, zoom), các lỗi hủy request tile (`NetworkError`, `AbortError`, `Failed to fetch`, 404 tile) được tự động nhận diện là lỗi nhất thời (non-fatal) và không bao giờ làm gián đoạn hay kích hoạt màn hình báo lỗi full-screen.

---

## 10. Hệ thống thiết kế Quản trị Admin Dashboard (Admin UI Design Tokens - apps/admin)

Để đảm bảo tính nhất quán trọn vẹn với toàn bộ nền tảng LOCA, ứng dụng `apps/admin` sử dụng **cùng bảng màu nhận diện thương hiệu** của `apps/web` (Teal 600 và Coral 400), áp dụng phong cách thiết kế **tối giản (Clean / Minimalist / Flat Borders)**, không sử dụng gradient lòe loẹt hay hiệu ứng màu mè rườm rà.

### A. Bảng màu Nền tảng dùng chung (Shared Platform Color Palette)
| Tên token | Giá trị HEX | Mô tả / Phạm vi áp dụng |
| --- | --- | --- |
| `color.primary` | `#0F6E56` (Teal 600) | Màu chủ đạo nền tảng, nút Primary, thanh active menu, điểm nhấn chính |
| `color.primary-hover` | `#08503E` (Teal 700) | Trạng thái hover/active của nút và liên kết |
| `color.primary-subtle` | `#E6F4F1` (Light) / `#0A3F32` (Dark) | Nền chip active, badge trạng thái nhẹ, highlight hàng |
| `color.accent` | `#D85A30` (Coral 400) | Nút hành động nổi bật (CTA), cảnh báo, đốm la bàn logo |
| `color.accent-hover` | `#BF4B24` (Coral 500) | Trạng thái hover của nút CTA |
| `color.sidebar` | `#0F172A` (Slate 900) | Nền thanh Sidebar Admin trung tính tối giản |
| `color.sidebar-hover` | `#1E293B` (Slate 800) | Trạng thái hover menu Sidebar |
| `color.sidebar-active` | `#0F6E56` (Teal 600) | Menu item đang chọn trong Sidebar |
| `color.danger` | `#EF4444` (Rose 500) | Nút từ chối, khóa tài khoản, trạng thái lỗi |
| `color.warning` | `#F59E0B` (Amber 500) | Trạng thái chờ duyệt (Pending), bản sửa đổi mới |
| `color.success` | `#10B981` (Emerald 500) | Trạng thái đã duyệt, hoạt động trực tuyến |

### B. Phong cách Thiết kế Tối giản (Clean Minimalist Design)
- **Đơn sắc & Thanh lịch**: Ưu tiên màu đơn sắc (solid color), viền mỏng nhẹ (`border border-[var(--border-subtle)]`), loại bỏ hoàn toàn các hiệu ứng aura, gradient đa sắc hoặc bóng bẩy kim loại.
- **Sidebar trung tính**: Chiều rộng `w-60` đến `w-64`, nền Slate 900 trung tính sạch sẽ, logo LOCA Vector Teal/Coral đồng bộ tuyệt đối với `apps/web`.
- **Thẻ nội dung phẳng**: Bo góc nhỏ và nhẹ nhàng (`rounded-xl` / 10px), đổ bóng siêu nhẹ (`shadow-xs` / `shadow-sm`) tạo cảm giác phẳng, tinh gọn, chắc chắn.
- **Hộp thoại xác nhận (ConfirmDialog Modal)**: Bắt buộc cho mọi hành động thay đổi dữ liệu (duyệt, từ chối, khóa, mở khóa) với thiết kế tối giản, rõ ràng, không hiệu ứng rườm rà.









## Mobile — trải nghiệm tối giản (Task 102)

- Giữ primary Teal #0F6E56, nền/surface/text theo AppColors; icon Lucide. Ghim dịch vụ dùng một màu Teal, phân biệt bằng icon.
- Khoảng cách: 4/8/12/16/24/32; control tối thiểu 48, thumbnail 64, cover 128; panel rộng tối đa 480 trên desktop.
- Radius: sm 6, md 10, lg 14; shadow sm/md/lg hiện có. Không gradient hoặc glass blur trang trí.
- Motion: nhanh 180ms, chuyển panel 280ms easeOutCubic, dịch chuyển 16px; tắt chuyển động khi hệ thống yêu cầu giảm animation.
- Phân cấp: heading 18, title 22, body 14, caption 12 từ AppTextStyles. Trạng thái dữ liệu/lỗi/không kết quả có hành động rõ ràng.
- Khám phá: header vị trí, tìm kiếm, danh mục, danh sách dịch vụ dưới bản đồ; chi tiết có ảnh thật hoặc placeholder, một CTA chỉ đường chính.
- Điều hướng: chỉ dùng tuyến và steps từ API; mô phỏng được ghi rõ, không tự bật; không tạo tuyến đường hoặc lời rẽ giả khi API lỗi.

- Mobile dùng font hệ thống/Roboto, giữ các cỡ chữ hiện có; không tải font qua mạng khi khởi động.

## Mobile monochrome — Task 104

- Mobile primary #242424, hover #171717; nền light #FAFAFA, surface #FFFFFF, nền phụ #F4F4F5; dark background #111113, surface #202023, phụ #2D2D31; chữ muted light #62626A/dark #A1A1AA. Web giữ nguyên màu thương hiệu.
- Accent địa lý #3B82F6 dùng cho vị trí của bạn, tuyến đường/radar để phân biệt trên nền trung tính. Selected marker đen nền trắng và viền tương phản; marker khác opacity 0.35 khi có selection.
- Marker service: vòng tròn 40, icon 20, tâm neo center; nhãn chỉ hiện khi chọn. User dot 16 và vòng độ chính xác 32; camera 420ms easeInOutCubic, tắt khi disableAnimations. Khoảng cách/control theo AppLayout.
- Bộ lọc dropdown checklist trong thanh tìm kiếm, Set rỗng = tất cả; số badge = số danh mục được chọn. Radar 0.5/1/3/5/10km, bật/tắt riêng.

## Mobile Goong controls — Task 106

- Nền bản đồ dùng vector style Goong sáng/tối/vệ tinh qua MapLibre; Mobile không dùng CARTO/OpenStreetMap hoặc Google raster.
- Theme, lớp vệ tinh và radar là nút toggle trực tiếp, trạng thái chọn dùng `primaryContainer`; không mở menu chỉ để bật/tắt.
- Bán kính radar luôn hiện dưới nút radar bằng nhãn ngắn `500 m` hoặc `n km`. Chạm nhãn mở danh sách bán kính; chọn bán kính đồng thời bật radar.
- Marker native là vòng tròn trung tính có viền trắng, tâm rõ trên mọi style; marker được chọn tăng kích thước, lên z-index cao nhất, hiện tên, các marker khác giảm opacity.

## Mobile marker LOCA — Task 107

- Marker dịch vụ dùng silhouette pin 64×80 riêng của LOCA, viền trắng và tâm icon nét đơn; không dùng vòng tròn giống POI nền Goong.
- Màu phân loại tiết chế: di chuyển `#2563EB`, ăn uống `#EA580C`, mua sắm `#16803C`, sửa chữa `#52525B`, lưu trú `#7C3AED`, chăm sóc `#DB2777`, còn lại `#242424`.
- Kích thước native mặc định `1.98`, khi chọn `2.43` (tăng đúng 50% từ Task 108); marker được chọn ở z-index cao nhất và marker khác giảm opacity.
- Tên dịch vụ nằm trong panel chi tiết, không lặp thành native map label. Cách này tránh glyph/collision của MapLibre làm ẩn cả marker khi chọn.
- Khi mở chi tiết, camera đợi chuyển panel hoàn tất rồi đo lại vùng trống. Tọa độ mũi pin được giới hạn để toàn bộ chiều cao pin chọn 194.4px nằm dưới search overlay và cách panel ít nhất 64px.


## Auth — chuẩn giao diện từ 2026-10-21

- Giữ bố cục bản đồ trái/form phải trên desktop, form một cột trên mobile và toàn bộ luồng xác thực hiện có.
- Form dùng `--bg-surface`, chữ `--text-main`/`--text-muted`, nút chính `--color-primary`, bo góc `--radius-sm`. Không thêm màu hay token mới.
- Nhãn 14px, input 16px, cao tối thiểu 48px; spacing theo thang hiện hành. Nhãn gắn input; nút hiện/ẩn mật khẩu và theme có tên truy cập; focus dùng primary.
- Chỉ giữ tiêu đề tác vụ; không dùng lời chào/quảng bá dài. Trường điện thoại ghi rõ không bắt buộc. Giữ nội dung điều khoản, không thay đổi tính pháp lý.
- Widget và popover minh họa trên bản đồ auth dùng nền solid `--bg-surface`, bo `--radius-md`, bóng `--shadow-card`; giữ nguyên hoạt cảnh và cách lấy dữ liệu.
- Lỗi/thành công có nội dung và role tương ứng, nền solid; giữ loading/disabled hiện có. Link khôi phục và pháp lý chưa có chức năng/trang đích vẫn là giới hạn có sẵn, cần công việc riêng.

- Auth: chỉ dùng hai tab để đổi đăng nhập/đăng ký, không thêm liên kết chuyển form bên dưới. Hai form cùng một ô grid lấy chiều cao theo form dài hơn; form ẩn dùng visibility/inert, nút gửi neo đáy. Tiêu đề, tab và nút gửi không đổi vị trí khi chuyển tab; không khóa chiều cao pixel gây cắt nội dung.


## Trang bản đồ — cập nhật 2026-10-21

- Navbar, menu, bộ lọc, điều khiển và danh sách dùng nền solid `--bg-surface`, bo `--radius-md`/`--radius-sm`, bóng `--shadow-card`; thay các biến thể kính mờ của những khối này.
- Bộ lọc dùng primary cho mục được chọn, trung tính cho mục còn lại; trạng thái có aria-pressed. Bỏ badge Mới/MAPS trang trí trên navbar; giữ điều hướng và hành động hiện có.
- Mobile thu gọn tìm kiếm/đăng nhập thành icon có tên truy cập; khi mở tìm kiếm ẩn logo để chừa chỗ nhập. Bộ lọc cuộn ngang trong vùng màn hình.
- Danh sách bắt đầu dưới thanh lọc, giữ thông tin thiết yếu; hỗ trợ Enter/Space và focus. Trạng thái available/AVAILABLE hiển thị nhất quán với popover/chi tiết.


## Hồ sơ và đăng ký dịch vụ — 2026-10-21

- Hồ sơ: bố cục ảnh bìa/avatar và danh sách dịch vụ theo bản cập nhật Task132 bên dưới. Không dùng metrics giả hoặc nhãn xác minh điện thoại chỉ dựa trên việc đã có số.
- Danh sách dịch vụ là vùng chính riêng; trạng thái chưa có dịch vụ chỉ có một nút đăng ký. Giữ thao tác xem trước/lưu ảnh và các luồng quản lý có sẵn.
- Hai trang dùng chung `apps/web/src/ui/styles/account-pages.css`: token surface/text/primary/radius hiện có, input16px/cao48px, focus rõ; không thêm token mới.
- Form đăng ký giữ 4 bước, rút ngắn nhãn/hướng dẫn, bỏ hashtag trang trí và điểm đánh giá giả trong bản xem trước. Giữ loại dịch vụ, tính năng, vị trí và quy tắc gửi.
- Hộp thoại hồ sơ dùng nền solid, nội dung cuộn theo chiều cao màn hình; input có label, nút icon có tên truy cập.


## Sidebar yêu cầu xe và kết nối riêng — 2026-10-21

- Đặt xe/yêu cầu/kết nối dùng sidebar trái (384px desktop), phối hợp với chi tiết/danh sách thay vì tạo bảng phải cạnh tranh. Mobile vẫn chừa thanh đầu và nút điều khiển, nội dung cuộn độc lập.
- Đã gửi: tiêu đề Đang yêu cầu dịch vụ, tên dịch vụ, điểm hẹn, số giây còn lại và thao tác hủy rõ ràng. Không dùng nút đóng để kết thúc ngầm yêu cầu.
- Provider: thông báo nổi solid; click để xem yêu cầu rồi Chấp nhận kết nối/Từ chối. Chấp nhận chuyển sang Kết nối riêng, giữ tới kết quả server; không nháy về khám phá theo GPS hay refresh token.

### Form đặt trực tiếp — Task 128

Ảnh bìa cao192px phủ ngang vùng nội dung; avatar80px dùng `--radius-full` (9999px theo radius.full hiện hành), nằm giữa và chồng nhẹ mép ảnh bìa. Khối tuyến đến điểm đón dùng surface-subtle, tiêu đề18px và số liệu22px để ưu tiên ETA/khoảng cách; nút chọn điểm đón ở trái nhãn/giá trị. Lý do chưa thể gửi nằm ngay trên nút chính, có mô tả truy cập cho trạng thái disabled. Không thêm màu hoặc shadow mới.

### Chi tiết dịch vụ — Task 129

Chi tiết đồng bộ hero192px/avatar80px tròn giữa với form đặt trực tiếp. Tiêu đề18px, status/khoảng cách căn giữa, nhóm Chỉ đường/Gọi điện có cùng chiều cao48px và chia đều bề ngang. CTA đặt phương tiện là hàng riêng, chỉ có khi capability được xác nhận. Khối địa chỉ/liên hệ phân cách nhẹ, bỏ mục thông tin trống, nút bản đồ ngoài giảm nhấn mạnh. Giữ token hiện hành và bottom sheet65dvh trên mobile.


### Điều hướng kết nối — Task 130

Thay sidebar bằng full-map, thẻ chỉ dẫn trên và dock ETA/xác nhận/hủy dưới, desktop tối đa520px; mobile chừa16px hai bên. Dùng surface/text/primary/radius/shadow hiện có, icon Lucide, không thêm token. Arrow48px bám giữa map nghiêng55°; chỉ một nút chuyển toàn tuyến/bám vị trí. Modal hủy có lý do bắt buộc, focus vào textarea và inert các thao tác nền. Chỉ dẫn khách chờ và nhà cung cấp di chuyển khác nhau; GPS mô phỏng phải có nhãn.


### Hồ sơ tài khoản — Task 132

Ảnh bìa phủ ngang192px nếu có ảnh; fallback nền solid112px, không ảnh giả. Avatar tròn96px (mobile80px) chồng mép bìa, camera gắn đúng vị trí; nút đổi bìa trên vùng bìa. Nhận diện/tên/vai trò/ngày tham gia đi cùng hai nút Sửa hồ sơ và Đổi mật khẩu; email/điện thoại thành hai nhóm có icon, mobile xếp dọc. Giữ preview ảnh và Lưu/Hủy.

Danh sách dịch vụ toàn chiều ngang: vùng ảnh192px bên trái, nội dung và nhóm nút bên phải; mobile xếp dọc, fallback ảnh96px để không phí diện tích. Dùng backgroundUrl trước coverImageUrl, avatar riêng và chung URL resolver/lỗi ảnh. Fallback icon từ metadata danh mục, không dùng Coffee cho mọi loại. Tên18px xuống dòng, mô tả14px tối đa hai dòng, địa chỉ đọc đầy đủ. Badge có chữ trạng thái, màu chữ text-main đảm bảo theme tối. Tab Đã duyệt/Cần xử lý mô tả đúng nhóm dữ liệu hiện hành. Nút Chỉnh sửa/Xem bản đồ/Bật tắt có icon và vùng chạm40px; pending dùng nút sửa rõ thay click toàn thẻ. Không thêm token.

- Bổ sung Task132: ảnh thẻ dịch vụ trong hồ sơ dùng cùng category coverDefault/avatarDefault với chi tiết trên bản đồ khi chưa có ảnh riêng. Ảnh lỗi lần lượt dùng fallback rồi icon; ảnh hồ sơ cá nhân độc lập, không lấy ảnh dịch vụ làm ảnh tài khoản.

### Popover vị trí của mình — Task134

Tiêu đề Vị trí của bạn, địa chỉ hiện tại14px xuống dòng và độ chính xác bằng ngôn ngữ thường. Không in kinh/vĩ độ hoặc nhãn Tín hiệu. Môi trường mô phỏng ghi Vị trí mô phỏng thay sai số giả. Phần Dịch vụ đang hoạt động chỉ xuất hiện khi có dịch vụ đã duyệt và bật hoạt động; không có thì không hiển thị lời nhắc. Dùng token surface/text/border hiện có, tách selector loca-self-popup.

## Marker Web — cập nhật 22/10/2026

Quy tắc tại đây thay thế hình học/animation marker Web cũ ở mục7A/7E. Khung control, popup và luồng đặt xe giữ nguyên.

| Đối tượng | Nhận diện | Trạng thái |
| --- | --- | --- |
| Chính bạn | Đĩa teal, viền kép tương phản, chấm tâm; nhãn Bạn luôn hiện | Di chuyển có đầu hướng; đứng yên bỏ đầu hướng |
| Xe đại diện vị trí của bạn | Một đĩa Bạn, nhãn Bạn · tên xe, popup có Chi tiết dịch vụ | Chỉ hợp nhất dịch vụ live/mobile của chính owner trong25m; cơ sở riêng vẫn hiện |
| Dịch vụ lưu động | Đĩa icon danh mục; heading xoay riêng, chữ đứng thẳng | Hai mẫu tọa độ ít thay đổi bỏ heading dù speed còn lớn; dữ liệu cũ là chưa rõ |
| Dịch vụ cố định | Ghim neo đáy, icon danh mục | Không nội suy chuyển động |
| Người khác được phép hiện | Đĩa icon người/xe; không giả dữ liệu heading | ACL giữ nguyên |

Token marker dùng chung trong style.css: hit44, disc36, self40, icon18, label12, label-gap8, pointer20×16/outset12; self dùng --color-primary, viền --marker-outline trắng, text --marker-on-color trắng; nhãn solid --bg-surface/--text-main, bo --radius-sm, bóng --shadow-card. Z-order self60, selected50, peer10. Focus outline dùng primary; không pulse/bounce tự động. prefers-reduced-motion bỏ nội suy và transition trang trí.

Chống chồng: own service cùng vị trí được hợp nhất; nhãn không ưu tiên bị ẩn nếu va chạm theo pixel màn hình. Các dịch vụ khác nhau sát nhau có số đếm và danh sách chọn trong popup, không thay tọa độ để né. Một target chỉ có một nội suy; cập nhật target trùng không reset RAF; không thay DOM gốc mỗi nhịp. Không transform root do Goong quản lý tọa độ.

### Marker trong xem trước đặt xe

- Dùng vị trí hiện hành của tài khoản từ bản đồ. Provider chưa có vị trí không được thay bằng điểm DEV của khách; cho chọn điểm đón trên bản đồ hoặc chờ vị trí.
- Điểm đón là điểm hẹn cố định sau khi chọn; origin theo vị trí hiện hành. Khi tài khoản rời vị trí chọn, nhãn nêu rõ đây là vị trí lúc chọn, không gọi là vị trí hiện tại.
- Không vẽ thêm marker customer trùng marker Bạn. Nếu điểm đón trong5m với Bạn, hợp nhất nhãn Bạn · Điểm đón; nếu tách ra, dùng icon điểm hẹn và nhãn phía trên, giữ Bạn phía dưới. Xe preview dùng icon đúng phương tiện và nguồn vị trí live, không icon người.
- Xem trước booking xóa đường nối/nhãn road-snap của chỉ đường cũ. Chỉ fit camera khi điểm hẹn/tuyến đích thay đổi, không fit mỗi nhịp vị trí. Tính lại tuyến live tối thiểu6s, origin dịch5m hoặc xe dịch60m; giữ tuyến cũ trong lúc cập nhật để tránh chớp.

### Chi tiết dịch vụ chính chủ

- Header “Dịch vụ của bạn”; thay nhóm thao tác khách bằng quản lý hoạt động và chức năng. Không hiển thị chỉ đường, gọi chính mình, đặt chính mình, mở bản đồ ngoài hoặc khoảng cách0m.
- Switch Hoạt động khác switch Nhận đặt xe. Chỉ hiện chức năng được configuration API cấp cho dịch vụ; không tự suy hỗ trợ từ tên/slug. Sức chứa chỉ trong trần được cấp; bật/tắt chức năng không lưu ngầm sức chứa đang chỉnh.
- Đang có chuyến thì khóa đổi hoạt động, vẫn cho tắt nhận mới. Khi BUSY nhưng không còn chuyến, owner có nút chủ động Sẵn sàng nhận khách; không tự ready/cancel/confirm. Đọc lại dữ liệu trước mutation, khóa lúc lưu, lỗi có Retry, nền kiểm tra10s.
- Tắt dịch vụ vẫn giữ panel quản lý; menu marker Bạn liệt kê Dịch vụ của bạn kể cả đã tắt để mở lại quản lý.
- Dịch vụ dùng vị trí live hiển thị Vị trí hiện tại qua reverse geocode, không địa chỉ đăng ký cũ; popup Bạn cùng nguồn. Cache ô tọa độ, ngưỡng25m/8s, chặn response cũ theo identity và backoff60s khi Goong429. Không ghi đè địa chỉ hồ sơ trong DB. Danh sách khám phá không gắn địa chỉ tĩnh lên xe live.

### Lỗi tìm tuyến đặt xe

Khi Directions giới hạn lượt, hiển thị nguyên nhân và nút Thử lại tuyến trong vùng thống kê; không hiện số km/ETA suy đoán. Điều hướng chỉ bám vị trí do server cung cấp, không tự tạo chuyển động theo thời gian. Trạng thái Hoạt động/Nhận đặt xe không điều khiển bộ phát giả lập bên ngoài.

### Sidebar yêu cầu chủ động

Nút Yêu cầu dịch vụ mở sidebar category → type được cấp chức năng → form nội dung, thời hạn5/10/15phút và vị trí. Dùng surface/text/primary/radius/spacing hiện có và icon Lucide. Quyền hiển thị lấy từ API, không thêm danh mục minh họa. Nút X thu gọn request pending, không hủy; terminal tự đóng, không để bảng rỗng che detail. Mỗi thời điểm chỉ một sidebar chiếm vùng trái.

Public Request dùng marker chuông, nhãn loại dịch vụ; provider bấm marker/notification để xem và gửi đề nghị. Self trùng điểm yêu cầu gộp nhãn Bạn · Đang yêu cầu thay chồng marker. Chỉ nhận dữ liệu đã lọc theo radar/quyền, không hiển thị khách xung quanh ngoài phạm vi request. Thông báo trong app, không tự xin quyền notification của trình duyệt.

### Từ chối yêu cầu trực tiếp

Nút Từ chối của provider mở textarea có nhãn Lý do từ chối và hai nút Xác nhận từ chối/Quay lại. Xác nhận khóa khi nội dung trắng, hết hạn hoặc đang gửi. Khách giữ sidebar kết quả, tiêu đề Yêu cầu bị từ chối, hiển thị lý do trong khối surface-subtle, chữ xuống dòng; không tự đóng trước khi đọc. Dùng tokens hiện có và không diễn giải HTML từ nội dung nhập. Tuyến đã tải giữ nguyên khi chuyển sang chờ phản hồi.

### Public Request: summary và bubble nhỏ

Sidebar đang chờ: Đang yêu cầu dịch vụ → loại24px → nội dung18px → nút Chi tiết danh sách yêu cầu → Hủy/Chỉnh sửa. Không tọa độ, countdown lớn hay trạng thái trùng. Phản hồi nằm trong danh sách mở theo nút; editor sửa nội dung/vị trí/thời hạn và giải thích thời hạn tính từ lần gửi gốc. Hủy pending không nhập lý do.

Bubble trên self/request marker dùng surface/text/shadow/radius hiện có: width theo nội dung, max220px/58vw, padding12px, type12px muted, nội dung14px tối đa2dòng. Type dài ellipsis; bấm bubble xem đầy đủ sidebar. Đuôi12px, khoảng cách16px, dịch ngang để nằm trong viewport; không đổi tọa độ marker. Cùng kiểu ở khách/provider.

## Nội dung UI theo ngữ cảnh yêu cầu dịch vụ

- Bảng yêu cầu tập trung loại dịch vụ, nội dung khách cần, thời hạn gọn và hành động tiếp theo; nội dung cần đọc nổi bật hơn nhãn/trạng thái phụ.
- Không chèn “Dịch vụ của bạn”, sức chứa, cấu hình hoặc thao tác sẵn sàng vào bảng tiếp nhận. Chủ dịch vụ quản lý bằng marker/chi tiết dịch vụ của mình.
- Không hiển thị tọa độ thô cho khách hoặc nhà cung cấp trong luồng yêu cầu. Dùng vị trí trên bản đồ; chỉ hiện địa chỉ khi có dữ liệu đáng tin cậy.
- Không lặp danh mục dưới marker khi popover đã có; không lặp tên dịch vụ của chủ tài khoản khi chỉ có một lựa chọn. Chỉ hiện tên khi cần phân biệt lựa chọn.
- Một trạng thái chỉ trình bày một lần. Sau gửi đề nghị, thay hành động gửi bằng trạng thái và hành động rút; không để nút gửi bị khóa cạnh cùng thông tin lặp.
- Khoảng trống không phải lý do thêm thẻ, huy hiệu hoặc thông tin không giúp quyết định. Chi tiết phụ mở theo nhu cầu.

## Trang bản đồ — hướng thiết kế 23/10/2026 (Task145)

Thay thế các mô tả navbar kính mờ/bo góc nhỏ cũ trong phạm vi trang bản đồ. Toàn bộ trang map dùng chung ngôn ngữ: các cụm điều hướng độc lập, tìm kiếm nổi bật, chip danh mục có icon màu, panel co theo nội dung với trần chiều cao, thông tin quan trọng lớn hơn nhãn; ảnh dịch vụ là nhận diện, không dùng ảnh trang trí giả. Chủ thể trên map, trạng thái và hành động có vai trò khác nhau. Không thêm KPI/rating/giá giả hoặc thẻ lấp khoảng trống.

Token scoped `.map-page` (không đổi các trang ngoài bản đồ):
| Token | Sáng | Tối | Vai trò |
| --- | --- | --- | --- |
| map surface | #FFFFFF | #172723 | Bề mặt chính |
| map subtle | #F0F5F2 | #223831 | Nền tương tác |
| map border | #DCE7E0 | #334C42 | Phân tách |
| map text | #182B24 | #F3F8F5 | Chữ chính |
| map muted | #64796F | #A4B9AE | Chữ phụ |
| map primary text | #0F6E56 | #69DDB6 | Icon/nhãn thương hiệu trên surface |
| map panel radius | 24px | 24px | Panel ngoài |
| map card radius | 16px | 16px | Card/nhận diện ảnh |
| map control radius | 12px | 12px | Input/nút |
| map chip radius | 9999px | 9999px | Bộ lọc/ngắn |
| map elevation | 0 12px 40px -12px rgb(17 45 33 / 24%), 0 2px 8px rgb(17 45 33 / 8%) | 0 12px 40px -12px rgb(0 0 0 / 60%), 0 2px 8px rgb(0 0 0 / 24%) | Cụm nổi |

Panel desktop giữ trái16/trên144/rộng384 để không phá camera hiện hành, chiều cao theo nội dung và max-height viewport-168. Mobile sheet dưới max55dvh, controls nằm trên vùng sheet, thanh tìm kiếm không tràn. Nút tối thiểu44px, primary48px, focus rõ, giảm chuyển động theo hệ điều hành. Popover yêu cầu vẫn max220px/2dòng; không làm lớn trở lại.

Nguồn tham khảo: Mapbox Search Box https://www.mapbox.com/search-box; Google Maps https://blog.google/products-and-platforms/products/maps/google-maps-updates-summer-travel-2024/; Grab https://www.grab.com/my/bottom-navigation/; Uber https://www.uber.com/us/en/ride/; Green SM https://www.greensm.com/vn-vi; Be https://be.com.vn/khach-hang-ca-nhan/dich-vu-van-chuyen/. Học cấu trúc search/map, hierarchy, so sánh lựa chọn và CTA; không sao chép nhận diện/luồng chưa có.

Bổ sung Task145: scope CSS `.map-page[data-map-workspace]`; map background sáng#F0F5F2/tối#0F1B17, border-hover sáng#C3D5CB/tối#496858. Chi tiết khảo sát/phạm vi và bằng chứng: [Review trang bản đồ23/10/2026](reviews/map-workspace-ui-2026-10-23.md). Navbar mới chỉ hiện điều hướng/hành động đang hoạt động; phần mô tả Địa điểm/Cộng đồng/ngôn ngữ/Đã lưu/Cài đặt ở trên là thiết kế lịch sử, chưa phải chức năng sẵn có.

## Điều chỉnh Task146 — navigation liền khối

Navigation/search/tài khoản và danh mục cùng một surface, một shadow, phân cách nhẹ; bỏ shadow/bề mặt riêng từng chip. Panel desktop top176px/max-height viewport-200px để tránh toolbar; mobile giữ sheet55dvh. Self popup outer288px/max viewport-48px, inner100%/min-width0, nút quản lý wrap và box-sizing border-box, không vượt SDK popup.

Điều chỉnh gọn navigation theo phản hồi23/10: khối chung max1040px/căn giữa, padding4px12px8px, hàng navigation48px/search44px/danh mục40px; desktop panel top136px. Vẫn một surface, không kéo nền xuyên màn hình. Mobile giữ chiều rộng viewport và cuộn ngang danh mục.

### Flutter map workspace — Task147

Mobile dùng cùng nhận diện emerald của map Web: primary #10745F, hover #0B5C4B, subtle sáng #EDF6F2/tối #173B33. Theme chung kế thừa; sheet nội dung cao tối đa55% safe viewport, cuộn khi bàn phím/chữ lớn. Search/danh mục chung surface; controls48, spacing4/8/12/16/24/32 và radius hiện có. Self marker chỉ xuất hiện khi đã có GPS thật; marker dịch vụ96px canvas được scale còn43–58px, không dùng tọa độ mặc định làm vị trí tài khoản.

### Task148 — kích thước native và thông tin quanh bạn

- Marker dịch vụ lưu động dùng đĩa car/bike như Web: thường36–38dp, chọn44dp; self42dp có viền trắng, đứng yên chấm/di chuyển mũi tên. Fixed pin giữ đuôi để phân biệt vị trí cố định. Popover canvas hiển thị tối đa204dp, chữ12dp, title+detail tối đa2dòng; không trùng nhãn dưới marker.
- Thẻ quanh bạn288×176dp, tăng chiều cao theo text scale; avatar64dp, tên18dp, danh mục/trạng thái/khoảng cách12dp. Dùng ảnh đã xuất bản, không số sao/địa chỉ giả; mobile address ghi vị trí trên bản đồ trước reverse.
- Auth là màn hình riêng có chuyển đăng nhập/đăng ký, nhãn trường, validation/confirm password, tiến trình và xác thực email theo API. Không để việc mở keyboard/auth làm thay kích thước native map bên dưới.
- Native map không resize khi keyboard mở; cập nhật annotation theo nội dung tọa độ/polyline, không theo identity của List; assets đăng ký một lần mỗi style. Style do SDK cập nhật một lần.


## Mobile — Taste Skill (2026-10-26)

Mobile giữ Roboto và màu nhận diện bản đồ; surface phẳng, nền tối trung tính, nút chính theo màu chữ tương phản, thẻ không đổ bóng. Typography 12/14/16/22; controls tối thiểu 48 logical pixels. Khung bản đồ nổi được dùng bóng nhẹ để phân biệt với dữ liệu bản đồ. Không thay token Web trong đợt mobile này.


Bản tham chiếu Sleek cho mobile: [manifest](reviews/mobile-design-150/manifest.json), project vUGQY0hfGXy, active version1 của ba màn. Flutter giữ Roboto/Lucide và brand teal; light background #FAFAF9, foreground #1C1C1E, border #E3E3E0. Không dùng ảnh avatar/địa chỉ minh họa hoặc nội dung nghiệp vụ sai trong mockup làm dữ liệu app. Form dùng nhãn ngoài ô nhập; chi tiết dịch vụ dùng một khối địa chỉ/thông số, CTA theo capability API.


## Web — Taste accent ladder (Task151, 2026-10-26)

Web dùng Be Vietnam Pro400/500/600/700 đóng gói cục bộ, giấy phép OFL trong public/fonts/be-vietnam-pro. Đã đổi từ DM Sans của bản draw vì kiểm tra cmap cho thấy thiếu một số ký tự Việt; Be Vietnam Pro đủ các ký tự nghiệm thu. Không đổi Flutter trong task151.

| Vai trò | Sáng | Tối |
|---|---|---|
| Nền | #F4F7F5 | #111714 |
| Surface | #FFFFFF | #1B231F |
| Chữ chính | #20352E | #F4F7F5 |
| Chữ phụ | #5C7066 | #B2C4B9 |
| Hành động | #11695D | #11695D |
| Chữ nhấn | #11695D | #8CDBBC |

Giữ xanh lục biển làm nhận diện; dùng các sắc nhạt cho nav/filter/input, màu đậm cho hành động chính. Màu đỏ chỉ lỗi/destructive. Surface solid, card nghỉ không bóng; shadow nhẹ cho panel/header/menu nổi trên bản đồ. Map panel radius16, card10, control8. Không đổi màu basemap nhà cung cấp hoặc quy tắc màu marker/dữ liệu.

Navbar có tiêu đề LOCA và ngữ cảnh kết nối; danh mục selected dùng tint, list dùng border nhẹ và thumbnail thật. Form login/register giữ chiều cao nội dung đang chọn, không chừa vùng rỗng theo form còn lại. Motion chỉ feedback, tôn trọng reduced motion.

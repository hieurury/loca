# Hệ thống thiết kế LOCA (Design System Tokens)

Tài liệu này quy định bảng Design Tokens chuẩn cho toàn bộ giao diện của dự án LOCA (Web Vue 3 và Mobile Flutter), tuân thủ theo skill [thiet-ke-ui-dong-nhat](.agents/skills/thiet-ke-ui-dong-nhat/SKILL.md). Mọi component, màn hình và phần tử UI bắt buộc phải áp dụng các token trong tài liệu này.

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
Mỗi danh mục được gán cố định một màu nhận diện sắc nét, nền subtle tương thích 2 theme và một Icon Lucide SVG riêng biệt (tuyệt đối không dùng emoji hệ thống theo skill `thiet-ke-ui-dong-nhat`):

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

### A. Marker vị trí người dùng (User Pin Teardrop Vector Marker with 'Bạn' Pill & Center White Dot)
- **Hình dạng Vector Teardrop (Chuẩn mực Template)**: Thiết kế dạng ghim giọt nước kinh điển với đầu trên tròn bầu mềm mại (`R = 15.5px`), hai sườn vuốt cong hội tụ xuống đui nhọn (pointed bottom tip).
- **Nhãn định danh "Bạn" trên đỉnh ghim**:
  - Hộp chữ nhật bo góc nhỏ (`border-radius: 6px`) nổi ngay sát trên đỉnh đầu ghim.
### A. Marker Vị trí Người dùng ("Bạn" - User Marker chuẩn Base AuthMapPanel.vue)
- **Kích thước & Cấu trúc cơ bản**:
  - Khung bao: Rộng 34px, cao 44px (`loca-map-marker-anchor`).
  - Anchor: `bottom`, điểm mũi nhọn tiếp đất tại `(17px, 42.5px)` cắm chính xác 100% vào tọa độ GPS thực tế.
- **Thẻ định danh "Bạn" trên đỉnh ghim (`loca-user-badge`)**:
  - Vị trí: Đặt nổi trên đỉnh ghim (`top: -18px; left: 50%; transform: translateX(-50%)`).
  - Màu nền: Teal 600 `#0F6E56` đồng nhất nhận diện thương hiệu, viền sáng mờ `1px solid rgba(255, 255, 255, 0.25)`.
  - Chữ: "Bạn" in đậm màu trắng tinh (`font-weight: 700`, `font-size: 9.5px`), bo góc `border-radius: 5px`, bóng đổ sâu `0 2px 6px rgba(0, 0, 0, 0.35)`.
- **Thân ghim & Chấm trắng tâm**:
  - Đường nét Teardrop chuẩn mực: `M 17,42.5 C 17,42.5 2.5,26.5 2.5,15.5 A 14.5,14.5 0 1,1 31.5,15.5 C 31.5,26.5 17,42.5 17,42.5 Z`.
  - Màu thân ghim: Teal 600 đặc ruột (`#0F6E56`), viền trắng dày `2.4px` (`stroke="#FFFFFF"`).
  - **Tâm ghim có chấm tròn trắng đặc** (`r = 4.5px`, `fill="#FFFFFF"`), tạo điểm nhấn định vị sắc nét và tinh tế.
- **Hiệu ứng sóng radar & bóng tiếp đất**:
  - Sóng radar elip tỏa từ chân ghim: `.loca-user-pulse-ring-1` (rộng 24px, cao 10px, viền Teal `#0F6E56` mờ, phát xung `loca-user-radar 2.4s ease-out infinite`).
  - Bóng tiếp xúc mặt đất: `.loca-user-ground-shadow` elip mờ mềm mại (16x4px, blur 1.2px) ở dưới đáy.
- **Animation GSAP khi Click/Target (`playUserMarkerAnimation`)**:
  - Nhấc lên đàn hồi 22px và rơi xuống nảy `bounce.out`, bóng tiếp đất nở ra tương ứng.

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
- **Quy tắc thiết kế đồng nhất**: Toàn bộ hệ thống sử dụng duy nhất **1 kiểu dáng Marker Base** kế thừa từ `AuthMapPanel.vue`. Mỗi danh mục sở hữu icon Lucide và màu sắc nhận diện riêng nhưng **style marker, tỷ lệ hình học và hiệu ứng không bao giờ thay đổi**.
- **Hình học & Kích thước**:
  - Kích thước chuẩn: Rộng 34px, cao 44px (`loca-map-marker-anchor`).
  - Đường nét Teardrop: `M 17,42.5 C 17,42.5 2.5,26.5 2.5,15.5 A 14.5,14.5 0 1,1 31.5,15.5 C 31.5,26.5 17,42.5 17,42.5 Z`.
  - Thân ghim: Mang màu sắc nhận diện danh mục (`categories.ts`), viền trắng nổi bật `stroke="#FFFFFF"` dày `2.4px` (dày lên `2.8px` khi được chọn).
  - Tâm tròn trắng đặc: `<circle cx="17" cy="15.5" r="9" fill="#FFFFFF"/>` làm nền tương phản tuyệt đối cho icon.
  - Icon danh mục: Icon vector Lucide tại tâm (15x15px), màu tương ứng với màu nhận diện của danh mục.
- **Nhãn tên cơ sở (Service Name Pill) đặt ở DƯỚI chân ghim**:
  - Vị trí: Đặt ngay bên dưới chân ghim (`top: 42px; left: 50%; transform: translateX(-50%)`).
  - Màu nền: Đen navy mờ `rgba(15, 23, 42, 0.90)`, viền mờ `1px solid rgba(255, 255, 255, 0.15)`, chữ trắng `font-weight: 600`, font Inter 10px, bo góc `6px`, bóng đổ sâu `0 3px 8px rgba(0, 0, 0, 0.35)`.
  - Khi Active/Selected: Thêm class `.is-target-label`, nhãn đổi sang màu danh mục tương ứng, scale `1.08`, bóng đổ rực rỡ.
- **Service Popover Card Đầy Đủ (Avatar, Background Cover, Badges, Thông tin & Thao tác)**:
  - Khung thẻ: Rộng 250px, bo góc 16px, viền kính mờ `var(--border-subtle)`, bóng đổ sâu `0 16px 36px rgba(0, 0, 0, 0.35)`.
  - Ảnh bìa (Cover Image): Cao 82px, kèm lớp phủ gradient đen mờ chuyển tiếp êm dịu.
  - Nút đóng 'X' tròn: Đặt ở góc trên bên phải ảnh bìa (`24x24px`, nền đen mờ `rgba(0,0,0,0.55)`, viền mờ), click để đóng popover và untarget.
  - Badges trên ảnh bìa: Badge danh mục (màu danh mục) + Badge trạng thái hoạt động ("Đang phục vụ" chấm xanh lá / "Tạm nghỉ" chấm xám).
  - Avatar cơ sở: Khung tròn `42x42px` viền trắng 2.5px nhô lên từ mép dưới của ảnh bìa (`margin-top: -24px`), đổ bóng nổi khối.
  - Tên cơ sở: Font Inter 13.5px, bold, cắt gọn thông minh khi quá dài.
  - Metadata: Đánh giá sao vàng (★ 4.8 / 120+ lượt) và cự ly khoảng cách GPS ("Cách 350 m").
  - Mô tả vắn tắt: 2 dòng giới thiệu ngắn gọn.
  - Chi tiết liên hệ: Địa chỉ đầy đủ (icon MapPin) và Số điện thoại hotline (icon Phone).
  - Nút hành động CTA: *"Xem chi tiết cơ sở"* màu Teal 600 (`#0F6E56`) kèm icon mũi tên, bấm để mở Khung Bottom Sheet.
- **Cơ chế Toggle & Tương tác Focus Marker**:
  - **Quy tắc kỹ thuật bắt buộc cho Marker GoongJS / Mapbox**:
    - **TUYỆT ĐỐI CẤM** gán thuộc tính CSS `transform` (như `transform: scale(...)` hay `translate`) lên phần tử gốc của Marker (`.loca-svc-marker-root`). GoongJS / Mapbox sử dụng inline style `transform: translate(x, y) translate(-50%, -100%)` để định vị tọa độ địa lý thực trên canvas. Nếu gán `transform` lên root, CSS sẽ ghi đè tọa độ địa lý khiến marker bị văng lên góc trên bên trái `(0, 0)` của bản đồ.
    - Mọi hiệu ứng phóng to (scale), nảy (bounce), dịch chuyển tương tác bắt buộc phải áp dụng lên thẻ con bên trong: `.loca-svc-marker-inner`.
  - **Toggle trên Marker**: Nhấp vào marker để mở popover và target; nhấp lại lần nữa vào chính marker đó để đóng popover và untarget.
  - **Tắt Popover linh hoạt**: Bấm nút 'X' trên popover hoặc click vào một điểm bất kỳ bên ngoài khoảng trống bản đồ sẽ tự động đóng popover và untarget.
  - **Hiệu ứng Focus & Làm mờ nhẹ (Dimming Không Biến Mất)**: Khi target vào 1 marker, marker đó được phóng to nhẹ tại thẻ con (`scale: 1.08`, `z-index: 50`), đồng thời **tất cả các marker dịch vụ khác trên bản đồ chỉ bị làm mờ nhẹ** (`.loca-svc-marker-root.is-dimmed`, `opacity: 0.38 !important; filter: grayscale(30%) opacity(0.9)`), tuyệt đối không biến mất, giúp người dùng vừa tập trung vào cơ sở đang xem vừa giữ được góc nhìn tổng thể các điểm xung quanh. Marker "Bạn" giữ hiển thị mờ nhẹ (`opacity: 0.6`). Khi untarget, toàn bộ marker hồi phục 100% độ rõ với transition mượt mà `0.45s`.
  - **Tự động Phóng to / Thu nhỏ êm ái (Smooth & Gentle Camera Animation)**:
    - Animation chuyển động camera `flyTo` được thiết lập tốc độ nhẹ nhàng, từ tốn: `speed: 0.65`, `duration: 1200ms`, `curve: 1.3`, `easing: (t) => t * (2 - t)` loại bỏ triệt để hiện tượng giật cục tốc độ cao, đem lại trải nghiệm êm ái, mượt mà.
    - Khi target marker: Lưu lại góc nhìn trước đó (`previousViewport`), bản đồ lướt nhẹ nhàng phóng to lại gần marker (zoom 16.2).
    - Khi untarget: Bản đồ lướt từ từ thu nhỏ trở về đúng tọa độ tâm và mức zoom ban đầu.
- **Khung chứa Bottom Sheet Chi tiết Dịch vụ (`ServiceDetailBottomPanel.vue`)**:
  - Kích hoạt khi bấm *"Xem chi tiết cơ sở"* từ Popover.
  - Chiều cao được tối ưu hóa: Hạ thấp xuống mức **3/4 chiều cao cũ** (`max-h-85` ~ 340px) để không che lấp tầm nhìn bản đồ.
  - Thiết kế compact tinh gọn: Ảnh bìa `h-24 sm:h-28`, Avatar `w-13 h-13 sm:w-15 sm:h-15`, padding và khoảng cách co gọn, hiển thị đầy đủ thông tin: Huy hiệu xác minh (`ShieldCheck`), Đánh giá chi tiết, Khoảng cách, Địa chỉ, Giờ mở cửa, Hotline, Tọa độ bản đồ, Nút *"Chỉ đường"* và *"Gọi điện"*.
  - Hiệu ứng trượt êm dịu từ dưới lên với `transition: all 0.45s cubic-bezier(0.22, 1, 0.36, 1)`.
  - Có thanh kéo ngang thu nhỏ và nút đóng 'X'.
- **Điều phối Layout Sidebar bên trái (Tránh đè/lấn chiếm Bottom Layout)**:
  - **Chỉ mở khi cần thiết**: Sidebar bên trái (`ServicesResultsDrawer`) chỉ tự động xuất hiện khi người dùng đang thực hiện tìm kiếm (có từ khóa tìm kiếm) hoặc đang dùng bộ lọc (chọn danh mục khác 'all'). Khi không search/filter thì ẩn hoàn toàn.
  - **Điều phối layout không đè nhau**:
    - Trên Desktop ($\ge$ 1024px): Sidebar nằm gọn ở cột trái (`w-96`, `left-4`), Bottom Panel tự động dịch sang cạnh bên (`left-104`, cách mép trái 416px). Cả hai hiển thị song song tuyệt đối không đè hay lấn chiếm một pixel nào của nhau.
    - Trên Mobile / Tablet ($<$ 1024px): Khi Bottom Panel mở, Sidebar bên trái tự động nâng `bottom` lên phía trên (`bottom-92`), chừa trọn vẹn không gian bên dưới cho Bottom Panel. Nút mở danh sách ở góc dưới trái tự động ẩn khi Bottom Panel đang mở.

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

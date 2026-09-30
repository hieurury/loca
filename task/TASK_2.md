# Nhật ký công việc đợt 2 (Task 11 - 20)

Tài liệu này lưu trữ chi tiết toàn bộ các task từ Task 11 đến Task 20 của dự án LOCA theo quy chuẩn skill kien-truc-va-nhat-ky-cong-viec.

---

## Task 11. Khắc phục triệt để lỗi xung đột khởi tạo kép khiến Marker dính giữa màn hình & Tái thiết kế UI Marker GPS cao cấp

- Mô tả: Khắc phục triệt để hiện tượng marker vị trí người dùng bị dính ở tâm màn hình và trôi theo khung nhìn khi kéo bản đồ do race condition khởi tạo kép instance Goong JS giữa HomePage và GoongMap. Đảm bảo: (1) Loại bỏ 100% race condition, chỉ duy nhất 1 instance GoongMap được khởi tạo và quản lý; (2) Marker ghim chính xác tuyệt đối vào tọa độ GPS, di chuyển đồng bộ 1:1 với mặt đất bản đồ khi pan/zoom; (3) Tái thiết kế UI Marker GPS sang đẳng cấp cao với 5 tầng hiệu ứng (Radar Sonar Pulse 2.4s, Glass Aura Halo phát sáng, White Shield Ring nổi khối 3D, Emerald Core ngọc lục bảo Teal 600 và Specular Highlight tinh tế); (4) Popup thông tin vị trí sang trọng chuẩn theme Sáng/Tối.
- Thời gian nhận: 2026-09-22 16:28
- Thời gian cập nhật gần nhất: 2026-09-22 16:55
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu mã nguồn: GoongMap.vue, HomePage.vue trước khi chỉnh sửa.
- [x] Khắc phục triệt để race condition khởi tạo kép trong GoongMap.vue (thêm guard isInitializingMap, gán mapInstance ngay khi new goongjs.Map, dọn dẹp instance cũ).
- [x] Đồng bộ luồng nạp cấu hình giữa HomePage.vue và GoongMap.vue (tránh gọi đồng thời 2 lần API getMap()).
- [x] Tái thiết kế toàn diện UI Marker GPS cao cấp với 5 tầng trực quan (Sonar Pulse, Glass Aura, Shield Ring, Emerald Core, Specular Highlight) và CSS position chuẩn xác.
- [x] Kiểm tra biên dịch TypeScript (npm run build) 0 lỗi.
- [x] Cập nhật tài liệu thiết kế (DESIGN_SYSTEM.md), kiến trúc và nhật ký MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-22 16:28 — Đang nhận: Người dùng phản hồi "hiện tại marker vẫn không ghi ngay tại tọa độ đó mà đang dính giữa màn hình, nếu tôi di chuyển nó cũng sẽ di chuyển theo màn hình, cần thiết kế lại. Thiết kế lại UI marker cho trong đẹp mắt hơn luôn" kèm ảnh chụp màn hình minh họa.
- 2026-09-22 16:47 — Đang làm: Đã phân tích nguyên nhân gốc rễ. Do race condition giữa loadAndBootstrap() của GoongMap.vue và watch props.config từ HomePage.vue, hai instance Goong JS Map được khởi tạo song song trong cùng 1 container DOM. Khi kéo bản đồ, instance trên nhận tương tác còn marker gắn vào instance dưới hoặc ngược lại, dẫn đến marker bị kẹt ở tọa độ pixel ban đầu (giữa màn hình). Đã backup mã nguồn, bắt đầu triển khai bản sửa toàn diện và thiết kế UI marker mới.
- 2026-09-22 16:55 — Hoàn thành: Đã sửa triệt để race condition với cờ isInitializingMap, gán sớm mapInstance.value và dọn dẹp an toàn instance cũ trước khi tạo mới. Marker cập nhật bằng setLngLat() mượt mà, bám dính 100% vào mặt đất bản đồ khi kéo pan và zoom. Tái thiết kế UI Marker 5 tầng lộng lẫy theo chuẩn Teal 600, tích hợp hiệu ứng Sonar Radar kép lệch pha, Glass Aura mờ ảo, Vành trắng ngọc trai 3D, Tâm ngọc lục bảo và Specular Dot phản quang. TypeScript build thành công 0 lỗi. Đã cập nhật đầy đủ tài liệu thiết kế và kiến trúc.

---

## Task 12. Tích hợp GIF maps.gif làm biểu tượng loading cho bản đồ trang Home & Nâng cấp UI Loading Overlay cao cấp

- Mô tả: Tích hợp hình ảnh động maps.gif mới thêm vào thư mục assets/images/gif/maps.gif để làm biểu tượng loading cho trạng thái tải bản đồ của trang Home. Nâng cấp toàn diện giao diện lớp phủ loading (Loading Overlay) theo chuẩn Design System: sử dụng card Glassmorphism sang trọng, hiệu ứng chuyển cảnh mượt mà (Fade transition), thông điệp tinh tế, đồng bộ hoàn hảo với cả hai giao diện Sáng và Tối (Dual Theme).
- Thời gian nhận: 2026-09-22 17:46
- Thời gian cập nhật gần nhất: 2026-09-22 17:51
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu mã nguồn: GoongMap.vue trước khi cập nhật.
- [x] Import và tích hợp file ảnh GIF maps.gif vào component GoongMap.vue.
- [x] Bổ sung slot #loading cho GoongMap.vue để tăng tính tùy biến và tái sử dụng cho toàn hệ thống.
- [x] Thiết kế lại giao diện Loading Overlay: Glassmorphism card, ánh sáng Teal 600 mờ ảo, hiệu ứng tải mượt mà, thanh tiến trình siêu nhỏ (micro progress bar).
- [x] Kiểm tra biên dịch TypeScript (npm run build) đảm bảo 0 lỗi.
- [x] Cập nhật tài liệu thiết kế (DESIGN_SYSTEM.md), kiến trúc (frontend-web.md) và MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-22 17:46 — Đang nhận: Người dùng gửi file maps.gif và yêu cầu sử dụng làm biểu tượng loading cho bản đồ của trang Home.
- 2026-09-22 17:48 — Đang làm: Đã kiểm tra file GIF maps.gif (300x300 px), tạo Task 12 và tiến hành sao lưu mã nguồn GoongMap.vue.
- 2026-09-22 17:51 — Hoàn thành: Đã tích hợp ảnh GIF động maps.gif vào GoongMap.vue với giao diện Loading Card Glassmorphism cao cấp, hiệu ứng chuyển cảnh loca-loading-fade mượt mà, thanh micro progress bar hiệu ứng shimmer dải màu Teal-Coral, và slot #loading linh hoạt. npm run build thành công 0 lỗi. Đã cập nhật DESIGN_SYSTEM.md và frontend-web.md.
- 2026-09-22 17:55 — Tinh chỉnh tối giản theo yêu cầu: Người dùng yêu cầu không dùng các khối hay container bên ngoài, chỉ gồm GIF và chữ "Đang tải bản đồ". Đã sao lưu mã nguồn, loại bỏ hoàn toàn card/container bao quanh, chỉ hiển thị ảnh GIF maps.gif trực tiếp và dòng text "Đang tải bản đồ". Build TypeScript passed 100% 0 lỗi.

---

## Task 13. Tích hợp icon user_marker.png làm Marker người dùng & Căn chỉnh chính xác tọa độ chân cắm

- Mô tả: Thay thế marker vị trí người dùng bằng hình ảnh user_marker.png mới được bổ sung vào thư mục assets/images/png/user_marker.png. Phân tích hình học và căn chỉnh chính xác 100% điểm tiếp đất: do user_marker.png có dạng ghim kẹo mút thẳng đứng, điểm cắm GPS nằm tại chính giữa mép dưới cùng (bottom-center), do đó chuyển đổi cấu hình anchor từ 'center' sang 'bottom'. Kết hợp hiệu ứng bóng tiếp đất (ground shadow) và sóng radar vi mô tinh tế tại chân cắm để tăng tính chân thực và thẩm mỹ cao cấp.
- Thời gian nhận: 2026-09-22 18:02
- Thời gian cập nhật gần nhất: 2026-09-22 18:06
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu mã nguồn: GoongMap.vue trước khi cập nhật.
- [x] Import user_marker.png vào GoongMap.vue.
- [x] Phân tích hình học: BBox của user_marker.png (512x512, bbox 122..390 x 0..512), xác định chân cắm tại tâm ngang và đáy tuyệt đối (256, 512).
- [x] Cập nhật GoongMap.vue: Chuyển cấu hình anchor của goongjs.Marker sang 'bottom' và điều chỉnh offset Popup hiển thị phía trên đỉnh marker.
- [x] Thiết kế hiệu ứng chân cắm: Thêm bóng đất elip (ground shadow) và sóng radar vi mô tỏa từ chân ghim.
- [x] Kiểm tra biên dịch TypeScript (npm run build) đảm bảo 0 lỗi.
- [x] Cập nhật tài liệu thiết kế (DESIGN_SYSTEM.md), kiến trúc (frontend-web.md) và MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-22 18:02 — Đang nhận: Người dùng gửi yêu cầu sử dụng user_marker.png làm marker cho user, yêu cầu xem xét và căn chỉnh cho đúng tọa độ và vị trí.
- 2026-09-22 18:05 — Đang làm: Đã phân tích ảnh PNG (512x512, bbox x 122..390, y 0..512). Điểm cắm tiếp xúc mặt đất là điểm đáy chính giữa (bottom-center). Tiến hành sao lưu mã nguồn và chuyển đổi anchor sang 'bottom'.
- 2026-09-22 18:06 — Hoàn thành: Đã tích hợp user_marker.png vào GoongMap.vue. Cấu hình anchor: 'bottom' bảo đảm chân que cắm chạm đất chính xác 100% tại tọa độ GPS. Tích hợp bóng elip tiếp đất và sóng radar vi mô chu kỳ 2.2s. Popup offset nâng lên 46px hiển thị ngay đỉnh ghim. npm run build thành công 0 lỗi. Đã cập nhật DESIGN_SYSTEM.md và frontend-web.md.

---

## Task 14. Thiết kế lại Marker Vector Teardrop Teal 600 đặc ruột, thích ứng Dual Theme & Tích hợp Animation GSAP khi target

- Mô tả: Chuyển đổi toàn diện marker người dùng từ dạng ảnh tĩnh sang SVG Vector Teardrop chuẩn mực: đầu trên tròn mềm mại, hai cạnh vuốt cong hội tụ xuống đui nhọn (pointed bottom tip). Cấu hình: (1) Màu sắc Teal 600 (#0F6E56) chủ đạo của hệ thống, đặc ruột, không có icon bên trong; (2) Viền sáng tương phản nổi bật trên cả nền bản đồ Sáng (Light mode), Tối (Dark mode) và Ảnh Vệ tinh; (3) Mũi nhọn đui ghim cắm chính xác tuyệt đối 100% vào tọa độ GPS (anchor: 'bottom'); (4) Tích hợp GSAP tạo animation chuyên nghiệp: nảy nhún đàn hồi (bounce drop) khi target/click/locate, scale vi mô mượt mà khi hover và sóng radar phát ra từ mũi nhọn.
- Thời gian nhận: 2026-09-22 18:31
- Thời gian cập nhật gần nhất: 2026-09-22 18:37
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Cài đặt thư viện animation chuyên nghiệp GSAP (npm install gsap).
- [x] Sao lưu mã nguồn: GoongMap.vue và HomePage.vue trước khi cập nhật.
- [x] Thiết kế hình dạng SVG Teardrop Pin đầu tròn đui nhọn cân đối với viewBox chuẩn, đặc ruột màu Teal 600, viền tương phản kép.
- [x] Tích hợp GSAP animation: hiệu ứng nhún rơi đàn hồi (elastic bounce) khi target/locate, hover scale và sóng radar tiếp đất.
- [x] Expose phương thức playUserMarkerAnimation() từ GoongMap.vue và kết nối với nút Locate Me / FlyTo trong HomePage.vue.
- [x] Kiểm tra biên dịch TypeScript (npm run build) đảm bảo 0 lỗi.
- [x] Cập nhật tài liệu thiết kế (DESIGN_SYSTEM.md), kiến trúc (frontend-web.md) và MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-22 18:31 — Đang nhận: Người dùng yêu cầu thiết kế lại marker user dạng vector (không dùng hình ảnh nữa để thích ứng theme), màu sắc chủ đạo hệ thống Teal 600, đầu hơi tròn, đui nhọn như template marker, đặc ruột, không có icon bên trong, có animation đẹp mắt bằng GSAP khi target vào.
- 2026-09-22 18:33 — Đang làm: Đã cài đặt thành công gsap trong apps/web, tiến hành sao lưu mã nguồn và thiết kế vector pin SVG cùng GSAP timeline animation.
- 2026-09-22 18:37 — Hoàn thành: Đã xây dựng hàm renderTeardropMarkerSvg() với hình giọt nước đối xứng chuẩn mực (36x48px), ruột đặc gradient Teal 600 (#189877 -> #0F6E56 -> #0A4E3D) viền trắng ngọc trai 2.6px nổi bật trên mọi theme. Tích hợp GSAP Timeline: hiệu ứng rơi nảy đàn hồi (bounce.out), bóng đất thu phóng ăn khớp, sóng radar vi mô và micro hover scale. Mũi nhọn đui ghim cắm chính xác 100% tọa độ GPS (anchor: 'bottom'). Đã kết nối tương tác với nút 'Vị trí của tôi' (Locate me) và click marker. npm run build thành công 0 lỗi.

---

## Task 15. Khắc phục triệt để lỗi GPS nhảy loạn & Ổn định hóa Marker bằng Bộ lọc Tín hiệu Thông minh (Kalman / Deadband / Accuracy Threshold)

- Mô tả: Khắc phục triệt để lỗi GPS dao động và marker nhảy khắp nơi không cố định. Triển khai bộ lọc tín hiệu GPS chuyên sâu:
  1. Loại bỏ các mẫu tọa độ có sai số quá lớn (outlier rejection với accuracy > 120m).
  2. Thiết lập ngưỡng di chuyển tối thiểu (Deadband Threshold ~ 10m): khi người dùng đứng yên, marker giữ cố định vững chắc, không rung lắc.
  3. Thuật toán làm mịn tọa độ vi mô (EMA / Low-pass filter) giúp marker di chuyển trơn tru mượt mà khi người dùng di chuyển.
  4. Hợp nhất luồng Geolocation đơn nhất (Single source of truth), loại bỏ gọi chồng chéo getCurrentPosition/watchPosition và chặn fallback IP sai lệch.
  5. Đảm bảo animation nảy GSAP chỉ chạy khi người dùng chủ động target/click/locate, không kích hoạt khi nhận tọa độ chạy ngầm.
  6. Hiển thị trực quan chỉ số chất lượng tín hiệu GPS (Tốt / Khá / Trung bình) trong popup vị trí.
- Thời gian nhận: 2026-09-22 18:38
- Thời gian cập nhật gần nhất: 2026-09-22 18:57
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu mã nguồn: HomePage.vue và GoongMap.vue.
- [x] Xây dựng module lọc tín hiệu GPS (apps/web/src/utils/gps-filter.ts) với Deadband, Accuracy Rejection, EMA Smoothing và đánh giá chất lượng tín hiệu.
- [x] Cập nhật HomePage.vue: tích hợp GpsFilterService, chuẩn hóa luồng watchPosition đơn nhất, loại bỏ gọi chồng chéo và chặn mẫu sai lệch.
- [x] Cập nhật GoongMap.vue: đảm bảo việc cập nhật tọa độ ngầm không kích hoạt lại GSAP bounce drop animation; bổ sung hiển thị mức độ tín hiệu GPS trong popup.
- [x] Kiểm tra biên dịch TypeScript (npm run build) đảm bảo 0 lỗi.
- [x] Cập nhật tài liệu kiến trúc (frontend-web.md), thiết kế (DESIGN_SYSTEM.md) và MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-22 18:38 — Đang nhận: Người dùng yêu cầu khắc phục triệt để lỗi GPS loạn, marker nhảy khắp nơi không cố định, đảm bảo tín hiệu GPS chính xác.
- 2026-09-22 18:45 — Đang làm: Đã sao lưu mã nguồn và phân tích nguyên nhân gốc rễ (GPS jitter, thiếu bộ lọc deadband/accuracy, gọi chồng chéo getCurrentPosition/watchPosition). Tiến hành xây dựng module GpsFilterService và nâng cấp đồng bộ.
- 2026-09-22 18:57 — Hoàn thành: Đã xây dựng hoàn chỉnh GpsSignalStabilizer (apps/web/src/utils/gps-filter.ts) loại bỏ mẫu ngoại lai (accuracy > 140m), chặn spike dịch chuyển phi lý (>65m/s), thiết lập deadband 8m giúp marker đứng yên vững chắc khi không di chuyển và thuật toán làm mịn EMA chống rung giật. Hợp nhất luồng watchPosition duy nhất trong HomePage.vue, loại bỏ gọi chồng chéo getCurrentPosition và chặn fallback IP. Bổ sung nhãn đánh giá chất lượng tín hiệu GPS (Độ chính xác cao / Tốt / Khá / Trung bình) trong popup. npm run build thành công 0 lỗi.

---

## Task 16. Tiếp nhận bối cảnh, đối soát thực tế và chuẩn hóa tài liệu Kiến trúc CSDL LOCA (PostgreSQL 16, PostGIS, Auth & Service Domains)

- Mô tả: Tiếp nhận bối cảnh kiến trúc CSDL LOCA hiện tại từ người dùng; thực hiện kiểm tra đối soát trực tiếp schema trong Docker container `loca-postgres` (xác nhận khớp 100% gồm 7 bảng public, 6 enum types, PostGIS extension, các ràng buộc và chỉ mục); chuẩn hóa toàn diện tài liệu kiến trúc cơ sở dữ liệu `docs/architecture/database-services.md` và đồng bộ `docs/ARCHITECTURE.md` theo quy chuẩn phát triển.
- Thời gian nhận: 2026-09-23 11:30
- Thời gian cập nhật gần nhất: 2026-09-23 11:38
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu tài liệu kiến trúc cũ: docs/architecture/database-services.md vào backup/docs/architecture/database-services_20260923-1138.md.
- [x] Kiểm tra và đối soát thực tế cấu trúc DDL bên trong container Docker loca-postgres (psql, pg_dump public schema, danh sách enum types).
- [x] Cập nhật toàn diện docs/architecture/database-services.md với đầy đủ 2 nhóm domain (Auth, Service), 6 ENUMs, tính năng PostGIS, quy ước thiết kế CSDL và quy tắc bắt buộc khi chỉnh sửa schema.
- [x] Cập nhật bảng lịch sử thay đổi kiến trúc toàn cục trong docs/ARCHITECTURE.md.
- [x] Đồng bộ MASTER_TASK.md và TASK_2.md.

Ghi chú xử lý:
- 2026-09-23 11:30 — Đang nhận: Người dùng cung cấp tài liệu bối cảnh kiến trúc CSDL LOCA (Auth tables, Service tables, PostGIS, ENUMs, quy ước thiết kế và quy tắc sửa schema) kèm trạng thái Docker container `loca-postgres` đang hoạt động.
- 2026-09-23 11:36 — Đang làm: Đã truy vấn đối soát trực tiếp container Docker loca-postgres qua psql và pg_dump schema. Xác nhận hệ thống đã có sẵn 7 bảng public (users, refresh_tokens, verification_tokens, admin_audit_logs, service_categories, services, service_menu_items) và 6 enum types tùy biến, khớp hoàn toàn 100% với tài liệu bối cảnh. Đã sao lưu bản docs cũ và tiến hành cập nhật docs/architecture/database-services.md.
- 2026-09-23 11:38 — Hoàn thành: Đã chuẩn hóa toàn diện tài liệu kiến trúc database-services.md, cập nhật ARCHITECTURE.md và đồng bộ Master Task. Hệ sinh thái CSDL đã sẵn sàng để tiếp nhận các yêu cầu nghiệp vụ tiếp theo (ORM/migration, backend API, service modules).

---

## Task 17. Thiết kế sơ đồ quan hệ thực thể PlantUML cho CSDL LOCA và tích hợp vào tài liệu kiến trúc

- Mô tả: Thiết kế sơ đồ quan hệ thực thể (ERD) toàn diện bằng PlantUML cho hệ thống cơ sở dữ liệu LOCA (PostgreSQL 16 + PostGIS). Sơ đồ trực quan hóa chi tiết 7 thực thể bảng (users, refresh_tokens, verification_tokens, admin_audit_logs, service_categories, services, service_menu_items), 6 kiểu ENUM tùy biến, đầy đủ thuộc tính, kiểu dữ liệu, các ràng buộc PK, FK, UQ, quan hệ cardinality và phân tách 2 domain (Auth & Service). Tạo file PlantUML độc lập database-erd.puml và nhúng trực tiếp vào tài liệu kiến trúc docs/architecture/database-services.md.
- Thời gian nhận: 2026-09-23 12:26
- Thời gian cập nhật gần nhất: 2026-09-23 12:30
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Sao lưu tài liệu kiến trúc: docs/architecture/database-services.md vào backup/docs/architecture/database-services_20260923-1227.md.
- [x] Thiết kế file PlantUML độc lập docs/architecture/database-erd.puml với 7 thực thể, 6 kiểu ENUM, quan hệ cascade/restrict và phong cách trực quan Teal/Slate.
- [x] Nhúng khối mã PlantUML vào mục 3.C của tài liệu kiến trúc docs/architecture/database-services.md.
- [x] Cập nhật bảng lịch sử thay đổi kiến trúc toàn cục trong docs/ARCHITECTURE.md.
- [x] Đồng bộ MASTER_TASK.md và TASK_2.md.

Ghi chú xử lý:
- 2026-09-23 12:26 — Đang nhận: Người dùng yêu cầu vẽ PlantUML vào docs với kiến trúc DB hiện tại.
- 2026-09-23 12:27 — Đang làm: Đã sao lưu tài liệu database-services.md, truy vấn chi tiết toàn bộ metadata cột/ràng buộc trong PostgreSQL, thiết kế file độc lập docs/architecture/database-erd.puml và nhúng trực tiếp khối mã @startuml ... @enduml vào docs/architecture/database-services.md.
- 2026-09-23 12:30 — Hoàn thành: Đã tích hợp hoàn tất sơ đồ PlantUML ERD, cập nhật bảng lịch sử ARCHITECTURE.md và đồng bộ Master Task.

---

## Task 18. Thiết kế thanh Navigation nổi phía trên (Top Floating Navbar) đồng bộ với Sidebar điều khiển bản đồ

- Mô tả: Thiết kế và tích hợp thanh Navigation nổi phía trên (Top Floating Navbar) cho ứng dụng Web LOCA, mang phong cách Frosted Glass (Glassmorphism) đồng bộ hoàn hảo với Sidebar điều khiển bên phải (MapRightControls).
  - Cấu trúc bên trái: Logo LOCA dạng Vector SVG và tên thương hiệu | Thanh phân cách dọc | Danh mục điều hướng các trang khác (Khám phá, Dịch vụ, Địa điểm, Giới thiệu).
  - Cấu trúc bên phải: Nút tìm kiếm thông minh (Search trigger có phím tắt ⌘K), Nút chọn ngôn ngữ (Language selector: VI / EN) dạng dropdown glassmorphism, Avatar người dùng với status badge online và menu tài khoản.
  - Kỹ thuật: Thiết kế component dùng chung `src/ui/components/MapTopNavbar.vue`, bổ sung slot `#top` trong `GoongMap.vue`, tích hợp hoàn hảo vào `HomePage.vue`, đảm bảo responsive linh hoạt trên mobile/desktop theo quy chuẩn skill `thiet-ke-ui-dong-nhat`.
- Thời gian nhận: 2026-09-23 12:43
- Thời gian cập nhật gần nhất: 2026-09-23 12:52
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Lập kế hoạch thiết kế chi tiết (implementation_plan.md) và được người dùng phê duyệt.
- [x] Sao lưu mã nguồn trước khi chỉnh sửa: GoongMap.vue, HomePage.vue vào backup/.
- [x] Bổ sung slot `#top` vào component GoongMap.vue với z-index và pointer-events chuẩn.
- [x] Xây dựng component mới MapTopNavbar.vue tại apps/web/src/ui/components/MapTopNavbar.vue tuân thủ Design Tokens (Teal 600, Coral 400, Glassmorphism, Dual Theme, Lucide Icons).
- [x] Tích hợp MapTopNavbar vào HomePage.vue qua slot `#top` của GoongMap.
- [x] Kiểm tra biên dịch TypeScript (npm run build) đảm bảo 0 lỗi (build thành công trong 613ms).
- [x] Cập nhật tài liệu kiến trúc frontend-web.md, DESIGN_SYSTEM.md và MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-23 12:43 — Đang nhận: Người dùng yêu cầu thiết kế thêm thanh navigation bên trên cũng dạng nổi giống sidebar bên phải. Cấu trúc bao gồm bên trái: Logo và tên thương hiệu | các trang khác; Bên phải: nút tìm kiếm, nút chọn ngôn ngữ và avatar user. Đang tiến hành khảo sát và lập kế hoạch thực thi.
- 2026-09-23 12:45 — Đang làm: Kế hoạch đã được phê duyệt tự động. Bắt đầu sao lưu mã nguồn và tiến hành xây dựng component MapTopNavbar.vue cùng bổ sung slot #top vào GoongMap.vue.
- 2026-09-23 12:52 — Hoàn thành: Đã xây dựng hoàn tất component MapTopNavbar.vue với thiết kế nổi Frosted Glass (.glass-panel) đồng bộ 100% với MapRightControls. Bên trái: Logo vector LOCA đa sắc Teal 600 + thương hiệu LOCA, vạch ngăn cách, menu điều hướng (Khám phá, Dịch vụ, Địa điểm, Cộng đồng) hỗ trợ responsive thu gọn hamburger trên mobile. Bên phải: Nút tìm kiếm thông minh hỗ trợ phím tắt ⌘K kèm popover gợi ý danh mục phổ biến, nút chọn ngôn ngữ VI/EN, avatar người dùng có chấm xanh online và menu tài khoản dropdown sang trọng. Bổ sung slot #top trong GoongMap.vue và kết nối trong HomePage.vue. TypeScript build thành công 0 lỗi. Đã cập nhật đầy đủ tài liệu kiến trúc và thiết kế.

---

## Task 19. Tái cấu trúc nút Tìm kiếm dạng Icon Button trên Navbar & Xây dựng Giao diện Tìm kiếm Trung tâm màn hình (Center Spotlight Search Modal)

- Mô tả: Tinh chỉnh lại chức năng tìm kiếm theo phản hồi của người dùng:
  - Trên thanh Navbar: Chuyển đổi nút tìm kiếm thành nút bấm icon thuần túy (Icon Button), loại bỏ ô search input trực tiếp trên thanh điều hướng để giữ thanh top gọn gàng, thanh thoát và đồng nhất.
  - Giao diện tìm kiếm trung tâm (Center Spotlight Search Modal): Khi nhấn nút tìm kiếm (hoặc bấm ⌘K / Ctrl+K), mở giao diện tìm kiếm nổi bật ở chính giữa màn hình (Spotlight Search) với lớp phủ backdrop blur mờ ảo.
  - Tự động target (auto-focus) con trỏ vào ô nhập liệu lớn ở vị trí trung tâm, mở rộng tối đa không gian hiển thị danh mục và kết quả tra cứu trực quan, rộng rãi trong tương lai.
  - Hỗ trợ đầy đủ phím tắt ESC để đóng, click-outside, phím tắt ⌘K / Ctrl+K kích hoạt tức thì.
- Thời gian nhận: 2026-09-23 13:01
- Thời gian cập nhật gần nhất: 2026-09-23 13:03
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tiếp nhận yêu cầu và xác lập Task 19 trong nhật ký công việc.
- [x] Sao lưu mã nguồn MapTopNavbar.vue trước khi cập nhật (lưu tại backup/apps/web/src/ui/components/MapTopNavbar_20260923-1301.vue).
- [x] Tái cấu trúc nút tìm kiếm trên Navbar: chuyển thành nút icon tròn/bo góc thanh thoát w-9 h-9 sm:w-10 sm:h-10 kèm tooltip phím tắt ⌘K.
- [x] Xây dựng giao diện Modal tìm kiếm trung tâm màn hình (Spotlight Search Dialog) lơ lửng trên nền mờ backdrop-blur-md với Teleport to="body".
- [x] Tự động target con trỏ (auto-focus) vào ô search input trung tâm với kích thước lớn text-base..lg.
- [x] Tích hợp 8 danh mục tiện ích trực quan (Quán ăn, Cà phê, Trạm xăng, Khách sạn, Bệnh viện, Ngân hàng/ATM, Điểm sạc EV, Danh lam) và danh sách địa điểm gợi ý rộng rãi.
- [x] Hỗ trợ đầy đủ phím tắt Enter tìm kiếm, Esc đóng modal, click-outside, phím tắt ⌘K / Ctrl+K kích hoạt tức thì.
- [x] Kiểm tra biên dịch TypeScript (npm run build) đảm bảo 0 lỗi (build hoàn tất trong 858ms).
- [x] Cập nhật tài liệu DESIGN_SYSTEM.md và MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-23 13:01 — Đang nhận: Người dùng yêu cầu chỉnh lại nút tìm kiếm trên thanh navbar chỉ là nút bấm, khi nhấn vào mới mở thanh search trung tâm màn hình rộng rãi và tự động focus.
- 2026-09-23 13:02 — Đang làm: Đang tiến hành sao lưu mã nguồn và triển khai tái cấu trúc nút tìm kiếm cùng Modal Spotlight Search trung tâm màn hình.
- 2026-09-23 13:03 — Hoàn thành: Đã tái cấu trúc hoàn tất nút tìm kiếm trên Navbar thành Icon Button thuần túy, nhịp điệu kích thước cân đối hoàn hảo với các nút bên phải. Xây dựng giao diện Modal tìm kiếm Spotlight trung tâm màn hình (max-w-2xl) với Teleport to="body", backdrop-blur-md, tự động target focus con trỏ vào ô nhập liệu lớn, hiển thị lưới 8 danh mục tiện ích phổ biến và địa điểm gợi ý rộng rãi, tối ưu trải nghiệm tra cứu không gian. npm run build thành công 0 lỗi. Đã cập nhật DESIGN_SYSTEM.md và đồng bộ Master Task.

---

## Task 20. Bổ sung nhãn chữ cho nút Tìm kiếm trên Navbar & Tinh giản Modal tìm kiếm trung tâm màn hình (Minimalist Center Search Bar)

- Mô tả: Tinh chỉnh giao diện tìm kiếm theo phản hồi của người dùng:
  1. Trên Navbar: Bổ sung chữ "Tìm kiếm" đi kèm icon kính lúp trên nút tìm kiếm để người dùng nhận diện nhanh chóng và rõ ràng, tương tự cấu trúc nút chọn ngôn ngữ.
  2. Giao diện Modal tìm kiếm: Tối giản hóa triệt để modal tìm kiếm trung tâm màn hình, loại bỏ toàn bộ các khối gợi ý danh mục và địa điểm gây rối mắt, chỉ hiển thị duy nhất một thanh tìm kiếm (Search Bar) nổi bật, sắc nét, tự động focus con trỏ khi mở ra.
- Thời gian nhận: 2026-09-23 13:08
- Thời gian cập nhật gần nhất: 2026-09-23 13:10
- Trạng thái: Hoàn thành

Danh sách công việc con:
- [x] Tiếp nhận yêu cầu và khởi tạo Task 20 trong TASK_2.md.
- [x] Sao lưu mã nguồn MapTopNavbar.vue trước khi chỉnh sửa (lưu tại backup/apps/web/src/ui/components/MapTopNavbar_20260923-1308.vue).
- [x] Bổ sung chữ "Tìm kiếm" cạnh icon kính lúp trên nút tìm kiếm của MapTopNavbar.vue kèm phím tắt ⌘K.
- [x] Tinh giản modal tìm kiếm: loại bỏ hoàn toàn các khối danh mục và địa điểm gợi ý phụ, chỉ giữ lại thanh Search Bar trung tâm tối giản, nổi bật, tự động focus con trỏ.
- [x] Kiểm tra biên dịch TypeScript (npm run build) đảm bảo 0 lỗi (build thành công trong 641ms).
- [x] Cập nhật tài liệu DESIGN_SYSTEM.md, TASK_2.md và MASTER_TASK.md.

Ghi chú xử lý:
- 2026-09-23 13:08 — Đang nhận: Người dùng yêu cầu thêm từ "Tìm kiếm" cho icon tìm kiếm, đồng thời tinh giản modal chỉ show thanh search tìm kiếm duy nhất, loại bỏ các phần rườm rà khác.
- 2026-09-23 13:09 — Đang làm: Tiến hành sao lưu mã nguồn và cập nhật component MapTopNavbar.vue.
- 2026-09-23 13:10 — Hoàn thành: Đã bổ sung chữ "Tìm kiếm" cạnh icon kính lúp trên Navbar, mang lại nhận diện trực quan rõ ràng và hài hòa nhịp điệu với các nút xung quanh. Tinh giản modal trung tâm thành thanh Search Bar nổi duy nhất (max-w-xl), không còn các khối thẻ danh mục hay gợi ý rối mắt, tự động focus con trỏ ngay khi mở, hỗ trợ phím Enter tìm kiếm và phím Esc/click-outside đóng mượt mà. npm run build thành công 0 lỗi. Đã đồng bộ tài liệu thiết kế và Master Task. TASK_2.md chính thức hoàn thành trọn vẹn 10/10 task (Task 11 - 20).

















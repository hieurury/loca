# Task187 — Chọn tuyến để yêu cầu dịch vụ
Ngày2026-11-04. Phạm vi Web.

- Browser bấm chặng lấy–giao, viền sáng toàn chặng; menu Yêu cầu dịch vụ mở submenu Di chuyển/Vận chuyển. [Popover](menu.png).
- Di chuyển mở sidebar riêng theo loại, không hiện hub tabs hoặc target shipper. Điểm đón dùng currentLocation, điểm đến là cuối chặng. Tuyến vẫn sáng khi mở sidebar. [Ảnh](ride-sidebar.png).
- Bấm lại tuyến đang sáng rồi chọn Vận chuyển: sidebar chuyển đúng loại, pickup10.031210/105.773010 (đầu chặng Directions), dropoff10.030595/105.768795 (currentLocation). Không chọn shipper, không gửi bản ghi.
- Toàn bộ190tests Web đạt, gồm3tests mới seed2đầu/currentLocation và body request khôngserviceId. Build/typecheck đạt; cảnh báo bundle size hiện có. Git diff --check đạt.
- Kiểm thử dùng bản nháp UI, không bấm Công khai/Gửi: không tạo tài khoản, hồ sơ hoặc session mới trong DB.
- Các thay đổi: GoongMap hit-test/selection/popover, HomePage điều phối sidebar, ServiceConnectionPanel/MapDeliveryPanel khởi tạo từ chặng. Không đổi API/schema. Chỉ đường private exclusive và thao tác chọn điểm không bị route click chặn.

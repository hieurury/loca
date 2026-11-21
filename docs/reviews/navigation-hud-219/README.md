# Task219 — Bảng điều hướng nền đặc

Hoàn thành phạm vi Web ngày20/11/2026 theo bình luận trên Bảng điều hướng hành trình. Giữ nhận diện LOCA, nguồn địa chỉ, tuyến và các sự kiện hiện có.

## Thiết kế đã triển khai

- Một khối nền đặc với header đích đến, body thời gian/quãng đường và footer thao tác. Bỏ lớp glass/backdrop blur, nền alpha, glow, ring và các hiệu ứng nhấp nháy trang trí. Icon theo danh mục; Xe máy dùng biểu tượng xe máy.
- Đích đến có tên, danh mục và địa chỉ; số liệu giữ nguyên toàn bộ đơn vị, gồm thời gian nhiều thành phần như “1 giờ12phút”. Thời gian quan trọng nhất, quãng đường phân biệt rõ.
- Footer giữ đủ Xe máy/Ô tô/Bản đồ ngoài/Dừng; nút chọn có aria-pressed và khóa khi đang tính tuyến. Chọn lại phương tiện hiện hành không phát sự kiện dư. Mobile giữ nhãn và vùng bấm44px, không giấu chức năng sau icon.
- Loading/error không hiển thị ước tính cũ. Gần đến đích không dùng distanceMeters cũ lớn hơn100m để viết thông báo mâu thuẫn. Dịch vụ lưu động vẫn lấy địa chỉ theo vị trí hiện hành và giữ cảnh báo cập nhật vị trí.
- Camera chừa đúng chiều cao bảng và cụm nút bên phải, đồng bộ canvas trước khi fit sau resize. Chờ DOM bố trí bảng trước khi căn tuyến lần đầu. Trong lúc chỉ đường, launcher Yêu cầu dịch vụ ẩn để không đè footer điện thoại; dừng chỉ đường trả lại launcher.

## Kiểm chứng mới

- `npm test` tại apps/web: **335/335 tests,46files đạt**. Có6ca mới cho trạng thái, sự kiện và ngữ nghĩa HUD;2ca mới cho padding camera. Giữ hồi quy địa chỉ lưu động hiện có.
- `npm run build`: đạt sau sửa cuối; còn cảnh báo chunk lớn/import Goong đã có. Git diff đã review trong phạm vi và diffcheck đạt.
- Trang Web thật localhost5173: mở Cứu hộ24h và chỉ đường, nhận Directions thật13phút/4.44km. DOM xác nhận HEADER/DIV/FOOTER, background rgb(255,255,255), backdrop-filter=none; cả4nút cao44px. Không gửi yêu cầu, tạo tài khoản hoặc điều chỉnh vị trí dịch vụ.
- Desktop930×900: bảng620×244.48px, đáy884. Màn hình390×844: bảng366×298.89px, top533.11/đáy832; document width=viewport390, bản đồ từ toolbar y170 đến bảng vẫn tương tác. Sau khi căn lại camera, marker đích x273–317/y376–420, tránh cụm nút bên phải và nằm trên bảng. Đã phục hồi viewport930×900, giữ phiên chỉ đường Bike để người dùng xem.
- [Preview chỉ có UI](../../../tools/acceptance/navigation-hud-219.mjs) kiểm tra dark/tên dài390px, loading/error/gần đích320px. Không tài khoản, không backend commands, không đổi theme của người dùng. Nền tối rgb(27,35,31), backdrop-filter=none. Tương phản đo trên dark: tên14.90:1, địa chỉ/nhãn8.79:1, thời gian9.93:1. Đủ4nút/footer trong viewport, không tràn ngang. Preview và tab thử đã đóng.
- Chưa nghiệm thu cảm biến/GPS hoặc điều hướng khi di chuyển trên thiết bị thật trong task này. Không sửa thuật toán Directions, API/schema, dependency/lockfile; không commit/push/deploy.

## File chính

- [NavigationHudBar.vue](../../../apps/web/src/ui/components/NavigationHudBar.vue): bố cục, bề mặt, nội dung và tương tác.
- [HomePage.vue](../../../apps/web/src/pages/HomePage.vue), [GoongMap.vue](../../../apps/web/src/ui/components/GoongMap.vue), [map-layout.ts](../../../apps/web/src/utils/map-layout.ts): tích hợp với map/viewport.
- [map-workspace.css](../../../apps/web/src/ui/styles/map-workspace.css): bỏ override khung HUD cũ. Hai file test component/map-layout lưu hồi quy.

| Web thật desktop | Web thật390px | Dark/tên dài390px |
| --- | --- | --- |
| [Ảnh](navigation-light-desktop.jpg) | [Ảnh](navigation-light-390.jpg) | [Ảnh](navigation-dark-390.jpg) |

[Đang tính đường320px](loading-320.jpg) · [Lỗi320px](error-320.jpg) · [Gần đến đích320px](near-320.jpg).

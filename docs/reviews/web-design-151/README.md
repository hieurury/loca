# Web LOCA — làm mới giao diện theo Taste

Ngày: 2026-10-26. Phạm vi UI Web; mobile tạm dừng theo yêu cầu.

## Hướng thiết kế

Taste app-screen **Accent ladder**, seed584359778. Một sắc xanh lục biển làm nhận diện; các mức nhạt tạo nền điều hướng/filter/input, màu đậm giữ cho hành động chính và trạng thái. Bản đồ địa phương cùng dịch vụ/khoảng cách thật là đặc trưng của sản phẩm; không thêm hero, KPI hoặc số liệu giả. Câu hỏi chính: có dịch vụ gì gần đây và kết nối thế nào?

Font cuối **Be Vietnam Pro**400/500/600/700, local với OFL. Đã thay DM Sans do bảng cmap thiếu một số chữ Việt, kể cả bản đầy đủ upstream; bốn font Be Vietnam Pro đã kiểm tra các ký tự Việt đại diện đạt. Đây là điều chỉnh typography từ draw để phù hợp ngôn ngữ sản phẩm. Không thêm dependency hoặc framework.

## Thay đổi

- [Tokens Web](../../../apps/web/src/style.css): palette sáng/tối, font, focus/reduced-motion, surface solid và card nghỉ không bóng.
- [Map workspace](../../../apps/web/src/ui/styles/map-workspace.css): nav/filter cùng hệ sắc độ, giảm radius/bóng, thẻ kết quả có viền nhẹ, hierarchy chi tiết, controls đủ kích thước chạm. Giữ shadow nhẹ cho overlays nằm trên bản đồ.
- [Navbar](../../../apps/web/src/ui/components/MapTopNavbar.vue): tiêu đề LOCA, ngữ cảnh kết nối; giữ nav/search/account.
- [Category](../../../apps/web/src/ui/components/CategoryFilterBar.vue): badge không dưới11px; không đổi bộ lọc nghiệp vụ.
- [Auth](../../../apps/web/src/pages/AuthPage.vue): h1, form có background/label rõ; sửa khoảng trống thừa do form inactive giữ chiều cao grid. Form đang chọn có chiều cao nội dung, state/logic hiện hành được giữ.
- [Index](../../../apps/web/index.html): langvi, preload local font và theme-color.

## Bằng chứng

Build đầy đủ và98tests/11files đạt; diff check đạt. Cảnh báo bundle>500kB còn lại, không mở rộng code splitting trong task UI.

Taste source lint:0FAIL/22WARN shadows. Cảnh báo còn ở map header/panel/popup/controls thực sự nổi trên canvas, focus/shadow none và legacy classes; không đổi tất cả thành phẳng vì cần tách khỏi nền bản đồ. CLI inspector không có Chrome hệ thống; sau người dùng reset đã dùng CUA để quan sát và đo trực tiếp. Không có before screenshot hợp lệ nên không bịa so sánh pixel hay điểm inspector.

| Kiểm tra UI thật | Kết quả |
|---|---|
|1440px sáng/tối|Map và2dịch vụ thật, nav/list và controls đã quan sát|
|768px|Navbar gọn, danh sách bên trái/canvas vẫn sử dụng được|
|390px|Menu mobile/filter cuộn riêng, sheet danh sách/chi tiết, document không tràn ngang|
|Tìm kiếm|GrabBike trả1kết quả; clear trở lại2|
|Chi tiết|Mở từ card→popup→chi tiết XanhSM; giữ dữ liệu thật|
|Auth|Login/register390px sáng/tối, đủ trường/CTA; không gửi form|
|Font|Computed font Be Vietnam Pro; cmap bốn weights có các glyph Việt nghiệm thu|
|Tương phản token|Light main13.04:1, muted4.71:1, button6.56:1; dark main14.90:1, muted8.79:1, accent7.46:1|

Ảnh: [desktop sáng](desktop-light.png), [desktop tối](desktop-dark.png), [tablet](tablet-list.png), [mobile map](mobile-map.png), [mobile chi tiết](mobile-detail.png), [login](mobile-login.png), [register](mobile-register.png), [register tối](mobile-register-dark.png).

## Giới hạn

Không kiểm chứng toàn bộ mọi màn profile/register-service sau đổi token toàn Web; không submit auth/booking, không tạo dữ liệu hoặc nghiệm thu GPS vật lý. Các luồng booking được regression bằng bộ98tests, không thay thế nghiệm thu hai phía UI trong phiên này. Giữ ảnh/avatar/dữ liệu công khai có sẵn, không tạo ảnh/đánh giá giả. Không sửa mobile/API/DB/env hoặc commit/push/deploy. Vite5173 và API3000 đã được khởi động lại sau reset, tab Web giữ mở với danh sách để người dùng xem.

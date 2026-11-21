# Task217 — Sidebar yêu cầu gắn với bản đồ

Kiểm chứng ngày 20/11/2026. Hoàn thành phạm vi Web theo phản hồi; không thay nghiệp vụ, API, schema hoặc dữ liệu tài khoản/yêu cầu thật.

## Kết quả

- Một header chứa tên dịch vụ/danh mục và ngữ cảnh; body cuộn riêng; footer giữ thao tác chính theo trạng thái. Bỏ header ngoài trùng lặp và thẻ tên nhà cung cấp bị lặp. Nội dung sự cố đóng khung, thời hạn tách riêng, thời gian/quãng đường làm nổi bật.
- Ô vị trí dùng chung: nhập/tìm địa chỉ, chọn gợi ý bằng phím mũi tên/Enter, Esc đóng gợi ý, chọn trên bản đồ và khôi phục vị trí bản thân. Đã sửa thứ tự phát sự kiện để parent xóa tọa độ cũ không làm mất chữ đang nhập. Bỏ phản hồi tìm kiếm cũ khi đổi điểm; lỗi tra địa chỉ có thông báo phục hồi. Các nút vị trí đo thực tế cao 44px.
- Chi tiết yêu cầu tự tính tuyến Directions đến điểm yêu cầu từ dịch vụ phù hợp hoặc vị trí người xem. Public đã nhận dùng vị trí nhà cung cấp trong phiên nếu có; khách không bị dùng làm điểm xuất phát thay cho nhà cung cấp thiếu vị trí. Có chọn nguồn khi sở hữu nhiều dịch vụ phù hợp. Lịch sử không tự dẫn đường.
- Kết quả đến muộn sau đóng/đổi yêu cầu không vẽ lại; hết hạn xóa tuyến; countdown/poll không liên tục gọi lại Directions. Không vẽ đường giả khi lỗi. Map chờ sẵn sàng trước khi vẽ, camera tránh đúng khung đang hiển thị; marker hỗ trợ giữ biểu tượng danh mục.
- Màn hình hẹp dùng sheet tối đa 64dvh để còn vùng bản đồ phía trên. Trạng thái Public đang thực hiện cũng tách nội dung và footer thao tác.

Thiết kế và nguồn nghiên cứu: [quyết định Task217](../../architecture/map-request-sidebar-217.md).

## Bằng chứng mới

- `npm test` tại apps/web: **321/321 tests, 45 files đạt**. Bao gồm kiểm tra hồi quy và ca mới cho ba vùng/header duy nhất, footer provider, một ô địa chỉ hỗ trợ, chữ nhập không mất, route tự động/đóng/đổi/lỗi/hết hạn/lịch sử/đã nhận và không gọi lại mỗi giây.
- `npm run build`: đạt sau sửa cuối. Còn cảnh báo chunk lớn và Goong vừa import tĩnh/vừa động đã có; không đổi dependency/lockfile.
- Git diff đã review trong phạm vi và `git diff --check` đạt. Các thay đổi có sẵn của repository được bảo toàn.
- Browser chạy HomePage, ServiceConnectionPanel và GoongMap thật trong [preview chỉ đọc](../../../tools/acceptance/map-request-sidebar-217.mjs). Identity/yêu cầu chỉ là dữ liệu hiển thị trong origin riêng, không tạo tài khoản hay booking trong DB; mọi lệnh ghi bị chặn. Tài nguyên bản đồ và GET geocoding/Directions dùng API phát triển thật.
- Desktop 1280×720: đúng một header; con trực tiếp của bảng là HEADER/DIV/FOOTER; body overflow auto, footer trong viewport; document width=viewport=1280. Tuyến trả 10 phút/5.33km cho dữ liệu minh họa, không phải cam kết thời gian phục vụ.
- 390×844: đúng một header, document width=viewport=390; sheet cao 540.16px, bắt đầu y=291.84, đáy footer y=832. Đã cuộn body và quan sát header/footer giữ chỗ, bản đồ vẫn thấy phía trên. Viewport đã reset.
- Browser đã nhập địa chỉ thật, nhận gợi ý và dùng Down/Enter; bấm map chọn điểm mới cập nhật địa chỉ/tuyến; nút Vị trí của tôi khôi phục điểm hiện hành của preview. Không gửi yêu cầu hoặc đề nghị. Vị trí này do môi trường kiểm thử cung cấp, chưa nghiệm thu cảm biến GPS vật lý.

| Chi tiết desktop | Sheet 390px | Vị trí sau cuộn |
| --- | --- | --- |
| [Ảnh](detail-desktop.png) | [Ảnh](detail-390.png) | [Ảnh](detail-390-scrolled.png) |

[Biểu mẫu trực tiếp](direct-desktop.png) · [Ô nhập và nút vị trí](location-controls.png).

## File và môi trường bàn giao

- [ServiceConnectionPanel](../../../apps/web/src/ui/components/ServiceConnectionPanel.vue), [ConnectionRequestActions](../../../apps/web/src/ui/components/ConnectionRequestActions.vue), [PublicRequestSession](../../../apps/web/src/ui/components/PublicRequestSession.vue): phân vùng, nội dung, thao tác và route.
- [DeliveryAddressField](../../../apps/web/src/ui/components/DeliveryAddressField.vue) cùng hai file test địa chỉ/bảng yêu cầu: dùng chung ô vị trí, bàn phím và kiểm tra bất đồng bộ.
- [HomePage](../../../apps/web/src/pages/HomePage.vue), [GoongMap](../../../apps/web/src/ui/components/GoongMap.vue), [map-workspace.css](../../../apps/web/src/ui/styles/map-workspace.css): bỏ header trùng, ghim/tuyến/camera, sheet và kích thước nút.
- Đã khôi phục API3000 và Web5173 khách/5175 cứu hộ/5176 shipper; HTTP lần cuối đều200. Không đăng nhập lại hoặc thay tài khoản hiện hành. Preview5197 và hai tab thử đã đóng; giữ tab Web của người dùng.
- Chưa gửi giao dịch hai vai trò trên DB thật, chưa nghiệm thu GPS thiết bị/Mobile trong task này. Không migration, commit, push hoặc deploy.

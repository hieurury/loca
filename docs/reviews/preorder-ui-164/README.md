# Chi tiết dịch vụ và đặt món — Task164

2026-10-30. Cải tiến theo phản hồi người dùng, nghiệm thu trực tiếp trên Web chính5173/5174, API3000 và `loca_db`. Không migration, reset, sửa quyền hoặc thay tài khoản. Yêu cầu người dùng đang chuẩn bị được giữ nguyên.

## Thiết kế và phạm vi

- Chi tiết dịch vụ: nhận diện gọn, tab Phục vụ / Thực đơn nếu có / Giới thiệu. Mẫu Ăn uống đã xem cả thông tin và menu; GrabBike đã xem Phục vụ/Giới thiệu và nút đặt phương tiện vẫn có. Thực đơn xem nhanh tối đa3món, Xem chi tiết chỉ mở menu; CTA Đặt món nằm trong preview và chân tab menu, không trộn vào các nút liên hệ phía trên. Chân menu đầy đủ cố định ngoài vùng cuộn.
- Menu dùng chung: tên món, mô tả, giá tham khảo, ảnh hợp lệ của quán; ảnh thiếu/lỗi có minh họa SVG dự phòng, không giả là ảnh chụp món thực tế. Mẫu đang dùng chưa có ảnh món. Cộng/trừ ngay trên từng món; không danh sách nhập món lặp bên dưới hoặc nút Thêm nội dung.
- Chọn món và Kiểm tra yêu cầu là hai bước riêng. Chỉ bước sau hiện món đã chọn, thời gian nhận và ghi chú; không tổng tiền/thanh toán/tồn kho/GPS. Trở lại món giữ số lượng; chuyển bước/tab đưa nội dung về đầu vùng cuộn.
- Quán: mở nhanh Yêu cầu đặt món ở map và nút tắt tại header; mặc định danh sách Đang diễn ra, không tự mở chi tiết khi yêu cầu mới đến. Chọn hàng để đọc chi tiết. Chờ xác nhận / Đang chuẩn bị có trạng thái rõ; READY/REJECTED/CANCELLED vào Lịch sử, tên hiển thị Đã làm xong / Đã từ chối / Đã hủy.
- Món và số lượng nổi bật trong chi tiết, ghi chú riêng. Footer có Từ chối màu đỏ và Nhận yêu cầu. Bấm từ chối mở ngay khung lý do, focus vào trường nhập, không gửi nếu chưa nhập. Sau nhận có Đã làm xong. Lý do giữ trong lịch sử.
- Chat tạm ẩn ở cả panel map và trang kết nối chi tiết; không xóa API hoặc dữ liệu trao đổi cũ. Hướng dẫn phụ dùng nút trợ giúp, không rải mô tả trên màn hình. Thông báo mobile chỉ hiện một thông báo để không che toàn bộ nội dung.

## File chính

- `apps/web/src/ui/components/ServiceDetailBottomPanel.vue`: tabs, preview/menu/CTA/nhận diện.
- `apps/web/src/ui/components/MapPreorderPanel.vue`: chọn món theo bước và hàng đợi/chi tiết/lịch sử.
- `apps/web/src/ui/components/MenuDishList.vue`, `apps/web/src/utils/menu-display.ts`: hiển thị món, ảnh an toàn, số lượng và nhóm trạng thái.
- `apps/web/src/ui/components/ConnectionFacts.vue`: tùy chọn tách menu khỏi thông tin phục vụ; mặc định cũ giữ cho nơi khác.
- `apps/web/src/ui/styles/map-workspace.css`: sửa CSS cũ chồng avatar/title và khoảng trống, chiều cao sheet mobile.
- `apps/web/src/pages/LocalConnectionsPage.vue`, `LocalConnectionUpdates.vue`: bỏ giao diện chat và thu gọn thông báo mobile.
- `docs/product/FUNCTIONAL_SPECIFICATIONS.md`: ghi yêu cầu UI mới được người dùng phê duyệt, không đường dẫn triển khai hoặc nhật ký trong nội dung sản phẩm.

## Nghiệm thu hai phía thật

1. Từ marker cửa hàng→Chi tiết→Xem chi tiết menu→Đặt món. Cộng2Cơm/1Bún trực tiếp, bước sau chỉ hiện các món đã chọn + thời gian/ghi chú. Không có chat/Thêm nội dung.
2. Phiên QA164 `852ec44c-da61-447a-aa48-f30465bd72ed`: quán ở danh sách thấy yêu cầu mới cạnh yêu cầu đang chuẩn bị, không tự bật chi tiết. Mở yêu cầu→Từ chối đỏ→nhập lý do→xác nhận. SQL REJECTED/version2/0positions. Cả khách và lịch sử quán thấy kết quả/lý do.
3. Phiên QA164 `481a3cba-9e99-433f-9b3c-8ee8c7ee6224`: tăng Bún lên2 rồi giảm1, chốt1Bún với ghi chú QA. Quán chọn hàng→Nhận yêu cầu→Đang chuẩn bị→Đã làm xong. SQL READY/version3/0positions. Không còn trong active, vào history; khách nhận cập nhật.
4. Phiên người dùng `0aab0348-2a93-466e-b1a3-b2b8432883db` vẫn ACCEPTED/version2/0positions, không bị xử lý trong nghiệm thu. Chỉ hai yêu cầu mới ghi QA164 được thao tác.
5. Nút xem nhanh ở header từ chi tiết quay về active; tab Lịch sử có cả đã làm xong, từ chối và hủy. Nút đặt xe và tab dịch vụ Di chuyển vẫn hiển thị; không tạo chuyến xe thật trong Task164.
6. Desktop1617px, tablet768px và mobile390px đã quan sát; scrollWidth bằng viewport768/390. Menu mobile có CTA cố định; panel request390 có left8/right382/top128/bottom836. Kiểm tra theme tối rồi trả sáng. Emulation được xóa sau QA, hai tab giữ mở ở menu khách và lịch sử quán.

## Kiểm tra

Web build/typecheck đạt.164tests/26files đạt (157 trước đó +4menu-display +2MenuDishList +1facts). Test bảo mật draft khi logout chuyển từ draft chat đã bỏ sang draft báo cáo còn dùng; vẫn kiểm tra xóa dữ liệu riêng khi logout. Bổ sung kiểm tra ảnh URL, escape nội dung provider, bảo toàn tên/số lượng khi menu đổi, giá0, không biến giá tham khảo thành tổng phải trả, nhóm active/history và tách menu không trùng.

`git diff --check` đạt. Không thêm dependency/lockfile. Build còn cảnh báo Goong import/chunk size hiện có.

## Ảnh

- [Thực đơn đầy đủ](menu-detail.png), [thông tin và preview](service-tabs.png).
- [Chọn món trực tiếp](menu-selection.png), [bước kiểm tra](review.png).
- [Danh sách quán](queue.png), [chi tiết yêu cầu](request.png), [nhập lý do](reject-reason.png), [lịch sử](history.png).
- [Menu390px](mobile-menu.png), [yêu cầu390px](mobile-request.png), [menu768px](tablet-menu.png), [theme tối](menu-dark.png), [tab Di chuyển](transport-tabs.png).

Một số ảnh ở bước kiểm thử đầu dùng biểu tượng dự phòng trước khi bổ sung minh họa SVG; ảnh menu cuối thể hiện bản minh họa mới. Snapshot tên/số lượng yêu cầu được giữ nguyên; ảnh/mô tả bổ sung theo menu công bố hiện tại, không được coi là snapshot lịch sử. Chưa thử ảnh quán tải lên bằng filepicker, kiểm thử tải/hàng nghìn yêu cầu, điện thoại vật lý hoặc offline mọi nhánh. Không thay nghiệp vụ READY kết thúc chờ thành một giai đoạn nhận hàng/thanh toán mới.

### Hiệu chỉnh ảnh dự phòng theo phản hồi tiếp theo

Người dùng yêu cầu không dùng minh họa tự tạo. Đã bỏ toàn bộ SVG minh họa và phân loại theo tên món; dùng icon UtensilsCrossed thống nhất cho món chưa có ảnh hoặc ảnh tải lỗi. Ảnh cửa hàng cung cấp vẫn được ưu tiên.14tests MenuDishList/ConnectionFacts và diff check đạt. Các ảnh chụp phía trên ghi nhận bản UI trước hiệu chỉnh icon này.

# Mobile — bản xem trước theo hướng mới

Trạng thái: chờ người dùng xem thiết kế; chưa nghiệm thu UI.

- Bản đồ phủ toàn viewport, các khối chức năng nổi trên nó.
- Header tìm kiếm/lớp dữ liệu một khối bo tròn. Drawer thay bottom navigation.
- Nút Yêu cầu dịch vụ riêng, luôn tiếp cận được; danh sách khám phá thu gọn mặc định.
- Popup và chi tiết cùng bề mặt nổi, bóng mềm, radius30; marker huy hiệu bo mềm có trạng thái chọn.
- Be Vietnam Pro 400/500/600/700 từ font OFL đã có trong Web. Không dependency/lockfile change.
- Palette: primary #006C67, mint #E0F3EC, paper #FFFFFF, text #163B32, muted #526F65; dark #182E27/#87DED0.
- Tính tương phản từ màu source: primary/white 6.29:1; ink/white12.31:1; muted/white5.50:1; primary/mint5.45:1; dark CTA10.69:1. Đây là phép tính màu, không phải nghiệm thu hiển thị thiết bị.

Không chạy test giao diện hoặc luồng nghiệp vụ trong vòng sửa thiết kế này theo yêu cầu người dùng. Build chỉ phục vụ xem trước tại http://localhost:5186.

## Bàn giao bản xem trước
- Build Flutter Web đạt; chỉ mở trang để hiển thị bản xem trước, không chạy vòng test UI/luồng.
- [Ảnh bản xem trước](preview-floating-map.jpg).
- Source: `apps/mobile/lib/features/workspace/map_workspace_chrome.dart` tạo các khối nổi/sidebar/CTA; `mobile_workspace.dart` giữ map full viewport và điều khiển mở panel.
- `goong_map_view.dart`: marker trạng thái chọn, kiểu huy hiệu, nhãn map nhỏ gọn. `service_detail_panel.dart` và `tourism_panel.dart`: popover mới.
- Tokens tại `apps/mobile/lib/core/theme/`; font OFL tại `apps/mobile/assets/fonts/be-vietnam-pro/`, khai báo trong pubspec, không thêm thư viện.
- Các kiểm tra/ảnh của thiết kế cũ không áp dụng cho bản này. Bài test cũ kiểm tra NavigationBar cần đổi kỳ vọng khi người dùng duyệt thiết kế và mở lại pha kiểm thử.

## Trang đăng nhập / đăng ký
- Header xanh ngọc với LOCA, tiêu đề hai dòng; form bo34 nối vào nền header, switch mode liền khối. Input có prefix icon, nền mint nhạt, focus teal; CTA56px.
- Source: `apps/mobile/lib/features/workspace/login_sheet.dart`. Giữ API, validation, verify-email và autofill; chưa test giao diện/luồng.

- Build và phân tích tĩnh trang xác thực mới đạt. Đã mở trang để người dùng xem trước; không đăng nhập, đăng ký tài khoản hoặc gửi biểu mẫu. Ảnh: [đăng nhập](login-preview.jpg), [đăng ký](register-preview.jpg).

## Form sát đáy và animation
- Nền trắng kéo đủ chiều cao viewport khi form ngắn; bỏ căn giữa dọc.
- Hero trượt18px từ trên xuống, form trượt24px từ dưới lên, fade nhẹ420ms; đổi chiều cao360ms. Một Form đang sống, có reduced-motion.
- Phân tích tĩnh/build đạt; chỉ mở bản xem trước, không chạy vòng test giao diện. [Ảnh cập nhật](login-bottom-motion-preview.jpg).

## Hiệu chỉnh mới nhất: toàn bộ panel
- Thay cách kéo nền trắng ở bước trên: panel trắng ôm nội dung và neo đáy, không có khoảng trắng dư trong form ngắn.
- Di chuyển cả Container trắng từ ngoài màn hình lên480ms, thay cho chuyển động chỉ phần field. Header giữ chuyển động từ trên xuống.
- Phân tích tĩnh/build đạt; chỉ mở preview, chưa chạy test UI/luồng. [Ảnh hiện tại](login-compact-panel-preview.jpg).

## Nền bản đồ cho xác thực
- Dùng ảnh chụp bản đồ hiện tại làm nền toàn màn hình, blur3px và lớp phủ xanh ngọc78%; giữ panel trắng ôm nội dung, neo đáy cùng animation.
- Không tạo thêm phiên bản đồ hoặc gửi vị trí đi đâu; ảnh giữ trong bộ nhớ. Nếu bản đồ chưa sẵn sàng hoặc chụp lỗi, dùng nền xanh hiện có.
- Chỉ phân tích tĩnh/build bản xem trước; chưa mở lại nghiệm thu UI theo yêu cầu người dùng.
- Kết quả: `flutter analyze --no-pub` không có lỗi; `flutter build web --no-pub` đạt.

## Popup ưu tiên bản đồ
- Panel neo đáy12px; chi tiết tối đa42% viewport, yêu cầu46%, khám phá56%; nội dung dài cuộn trong khối. Thông tin dịch vụ chính gọn, ảnh/mô tả/menu đặt trước nằm trong Thông tin thêm.
- Khi target dịch vụ/địa điểm/yêu cầu: header và bộ công cụ trượt/fade đi; CTA định vị/yêu cầu ẩn khi panel mở. Panel slide/fade300ms cả vào/ra; controls240ms, tôn trọng reduced motion.
- Nhãn yêu cầu trên marker có2dòng nội dung, rộng hơn và cho phép cùng hiện với pin thay vì bị collision ẩn. Chưa tạo yêu cầu mới để kiểm chứng nhãn trong vòng chỉnh UI này.
- Analyze/build đạt. Đã mở chi tiết Xích lô chú tư trên390×844: marker/nhãn hiện trên vùng map, panel gọn dưới đáy, header/tools/CTA ẩn. [Ảnh](map-focus-compact.png). Không chạy lại demo nghiệp vụ.

## Hiệu chỉnh lỗi Thông tin thêm
- User báo panel xám khi bung. Chưa tái hiện lỗi xám trên tab còn sống với xích lô/tiệm trái cây; không kết luận nguyên nhân chính xác chỉ từ ảnh.
- Thay ExpansionTile bằng nút mở/thu gọn có state, AnimatedSize và chiều ngang hữu hạn theo panel; bỏ HTML image fallback trong vùng co giãn. Giữ giới hạn42%/cuộn, ảnh lỗi được ẩn an toàn.
- Regression test `service_detail_expansion_test.dart`: mở khi menu tải chậm,8món, cuộn và toggle trong animation đạt. Analyze/build đạt; browser tiệm trái cây mở mô tả/thực đơn và cuộn không có khối xám. [Ảnh](more-info-fixed.png).

# Đồng bộ dịch vụ chính và demo tiệm trái cây — Task165

Ngày2026-10-31. Đích `loca_db`, API3000, Web chính khách5173 và tiệm5174. Nguồn là bảng tài khoản mới người dùng gửi trong phiên này; không dùng mật khẩu hoặc tên dịch vụ suy từ fixture cũ.

## Kết quả danh sách

Đúng8dịch vụ chưa xóa, đều APPROVED và đang hoạt động:

1. Xích lô chú tư.
2. Xích lô anh Tài.
3. Tiệm bánh mì Ngọc Ngạn.
4. Tiệm trái cây tươi 68.
5. Xe cà phê Lộc.
6. Xe du lịch thành phố 1.
7. Xe du lịch thành phố 3.
8. Xe buýt 14.

Tên giữ nguyên theo bảng, không thêm dịch vụ QA/mẫu hoặc đổi số xe3 thành2. Bốn dịch vụ thừa chưa xóa trước đó đã được xóa mềm qua admin API: GrabBike, mẫu đánh giá152 Ăn uống, một dịch vụ tên sssss, và shipper khu vực. Các dịch vụ đã xóa từ trước vẫn giữ trạng thái xóa; không khôi phục. Không xóa cứng tài khoản, hồ sơ, phiên hoặc báo cáo lịch sử.

[Receipt dữ liệu](receipt.json) ghi IDs/tên/chủ/tọa độ, bốn dịch vụ xóa mềm và vị trí backup, không email/mật khẩu. Mọi tọa độ trong bảng giữ nguyên: quán cố định dùng base location; năm xe dùng presence live location theo API chính, không ép tọa độ vào hồ sơ cố định. Ba tuyến đúng thứ tự8/7/22điểm, geometry dựng bằng Directions thật; không giả định các waypoint là trạm. Hai cặp điểm xích lô giữ trong kế hoạch riêng như đường mô phỏng, không biến thành tuyến phục vụ công khai.

Bán kính khách3km có7dịch vụ vì vị trí ban đầu xe buýt ngoài bán kính; đã đổi bộ lọc UI sang10km để quan sát đủ8. Đây không phải thiếu bản ghi. Vị trí khách trong DEV dùng đúng điểm bảng cung cấp qua biến môi trường của tiến trình Vite; không sửa `.env`, không xem đây là GPS vật lý.

## Tài khoản và liên hệ

- Đủ10tài khoản theo bảng đã đăng ký/đối chiếu, kiểm tra bcrypt và đăng nhập qua `/auth/login` đúng ID/role. Mật khẩu lấy nguyên từ bảng riêng, không đưa vào source/report. Chỉ tài khoản Admin trong bảng có roleADMIN; chín tài khoản còn lại USER. Quyền chủ dịch vụ theo sở hữu, không tự tạo bootstrap admin hoặc tài khoản QA mới.
- Các sửa email lỗi đã được người dùng duyệt trước vẫn áp dụng. Credential và tiến độ owner-only tại `~/.local/share/loca-acceptance-accounts/task165/`, file0600/thư mục0700. Browser đăng nhập form chuẩn ở cả hai origin bằng khách và chủ tiệm trong bảng, không giả token.
- API bắt buộc phone/website. Sau khi auto-review từ chối tự gán website mẫu chưa duyệt, người dùng đã cho phép rõ số điện thoại tự đặt và website mẫu có/không tùy dịch vụ. Đã dùng số giả lập đầu000 cho8dịch vụ, tránh trùng người thật; chỉ bánh mì và xe du lịch thành phố1 có websiteexample.com. Các liên hệ này phục vụ demo, không phải thông tin liên lạc thực. Không tiếp tục lệnh bị từ chối trước khi nhận câu trả lời mới.
- Ba dịch vụ ăn uống đã bật order_food bằng owner API trong grant loại hình đã có. Không tự cấp quyền ride/delivery hoặc đổi taxonomy; dùng loại hình rộng hiện có và businessType trong hồ sơ để thể hiện cụ thể.

## Nội dung tự nhiên từ subagent

Theo yêu cầu, một subagent soạn [service-copy.json](service-copy.json):8mô tả/giới thiệu, lịch/ngôn ngữ, ghi chú, menu4–5món cho quán. Không thêm tên dịch vụ, ảnh hoặc lời khẳng định về chứng nhận/đánh giá. Giá là tham khảo, không tồn kho. Món thiếu ảnh dùng icon mặc định đã chốt, không tạo minh họa.

## Demo UI chính hai phía

Phiên `1ff1a3a8-524b-4495-90be-63066630f770`:

1. Khách trong bảng đăng nhập Web5173, chọn marker Tiệm trái cây tươi68→Chi tiết→Thực đơn5món→Đặt món. Preview Phục vụ chỉ hiện3món.
2. Cộng2phần ổi250g và1ly trái cây thập cẩm500ml trực tiếp trên menu. Sang bước kiểm tra, giữ giờ nhận sau30phút, ghi chú tự nhiên yêu cầu cắt vừa ăn/để riêng muối.
3. Gửi từ UI; tiệm trong bảng đăng nhập Web5174 thấy yêu cầu trong danh sách, không tự bật chi tiết. Mở yêu cầu, đọc món/số lượng/ghi chú, Nhận yêu cầu→Đang chuẩn bị.
4. Tiệm bấm Đã làm xong. Khách thấy Đã làm xong và thông báo của tiệm. Tiệm có active0/history1 và yêu cầu nằm trong lịch sử.
5. SQL chỉ đọc xác nhận PREORDER/READY/version3/3events/**0positions**, gắn đúng Tiệm trái cây tươi68. Không chat, thanh toán, tồn kho hoặc xác nhận nhận hàng vật lý.

Hai tab đang giữ đăng nhập đúng tài khoản khách/tiệm, ở kết quả demo. Đây là thao tác trên app chính/database chính, không component harness hoặc trang nghiệm thu riêng.

## An toàn và kiểm chứng

- Backup mới mã hóa AES-256-GCM, key riêng ngoài repo, giải mã từ archive đã ghi và `pg_restore --list` đạt trước thay đổi. Không sửa/xóa backup cũ; không restore đè database hoặc chạy migration. Backup165 chưa diễn tập restore full-data riêng như rollout162, nên không tuyên bố có bằng chứng restore full-data mới trong task này.
- Tạo/cập nhật/duyệt dịch vụ, bật hoạt động, cập nhật vị trí và xóa mềm qua API chuẩn. SQL giới hạn khởi tạo đúng role/trạng thái/profile tài khoản được chỉ định và băm mật khẩu khi cần; các kiểm tra nguồn/allowlist/tọa độ chỉ đọc. Không cấp admin cho tài khoản ngoài bảng.
- Script [reconcile-services-165.mjs](../../../tools/acceptance/reconcile-services-165.mjs) mặc định chỉ chạy kế hoạch đọc, phải có cờapply và liên hệ đã duyệt mới ghi. Không chạy lại apply khi tiếp tục chỉ để xem demo. Node syntax/dry-run/diff check đạt; dry-run trả accounts10/desired8/current8/copyVerifiedtrue.
- Kiểm tra runtime:10login đúng;8hồ sơ đúng tên/chủ/tọađộ;3tuyến đúng thứ tự;8approved/active;8phone/2website;0dịchvụ ngoàiallowlist; phiên demoREADY/0positions. Không thay mãAPI/Web hoặc dependency trong task này, không chạy lại fullbuild/tests không liên quan.
- Không reset dữ liệu lịch sử/tài khoản ngoài phạm vi. Không khởi chạy mô phỏng chuyển động hoặc sửa runtime cách ly159.

## Ảnh

[Đủ8dịch vụ](map-eight-services.png) · [menu trái cây](fruit-menu.png) · [khách chốt yêu cầu](customer-review.png) · [hàng đợi tiệm](fruit-queue.png) · [tiệm nhận](fruit-accepted.png) · [khách thấy làm xong](customer-ready.png) · [tiệm làm xong](fruit-ready.png) · [lịch sử tiệm](fruit-history.png).

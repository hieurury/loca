# Một nguồn GPS và màn la bàn riêng — Task212

Ngày 19/11/2026, kiểm thử bằng Redmi Note 8 Pro qua USB, tài khoản Xích lô chú tư trong danh sách do người dùng quản lý. Không tạo tài khoản/booking, không thay địa chỉ hoặc cấu hình dịch vụ của tài khoản. Không chép credential hoặc tọa độ vào báo cáo.

## Lỗi đã tái hiện

Sau đăng nhập và lấy GPS thật, tọa độ tài khoản mới lệch 4649.966 m so với live_location cũ của dịch vụ xích lô. Mobile chỉ bỏ marker owner khi cách vị trí người dùng <15 m nên giữ hai nguồn khi cách xa. API còn ưu tiên live_location cho cả dịch vụ FIXED và cho phép dùng điểm dịch vụ làm vị trí tài khoản khi thiếu GPS.

## Thay đổi

- Mẫu GPS tài khoản được kiểm tra phiên hiện hành và đồng bộ các dịch vụ MOBILE đã duyệt cùng owner trong cùng giao dịch. Dùng bản ghi mới nhất đã nhận, giữ chống upload đến trễ; Redis phát tracking sau commit. Không thêm bảng/migration.
- FIXED theo base_location được duyệt; GPS chủ không làm dịch chuyển cơ sở hoặc đổi loại thành MOBILE. Detail, nearby, search và khoảng cách dùng cùng quy tắc; phân loại trong hồ sơ owner/admin cũng theo điểm đăng ký. Admin vẫn giữ tính năng xem vị trí báo cáo gần nhất hiện hành.
- Thiếu GPS mới trả vị trí tài khoản rỗng, không lấy điểm đăng ký/simulator làm vị trí “Bạn”. Owner MOBILE tự lấy GPS và dùng marker người dùng duy nhất; marker owner FIXED giữ độc lập, kể cả trùng hoặc cách xa GPS.
- Chủ FIXED có cả Quản lý dịch vụ và Đường đi trên Flutter; Web bổ sung Chỉ đường cạnh vùng điều khiển owner.
- Bấm Đường đi khi dưới 100 m mở màn riêng: tên đích, mũi tên lớn ở giữa, khoảng cách đường thẳng, trạng thái chất lượng; Về bản đồ giữ tuyến, Dừng chỉ đường xóa tuyến. Từ bản đồ có thể mở lại màn la bàn. Chặn semantics của giao diện phía sau.

## Bằng chứng mới

- Sau sửa và cài APK2012, phép đo DB chỉ đọc xác nhận GPS tài khoản là mẫu của phiên còn hiệu lực; độ lệch giữa GPS và vị trí dịch vụ xích lô bằng **0 m**. Mở ứng dụng không cần bật công tắc GPS riêng của dịch vụ.
- API detail của FIXED có live_location khác điểm đăng ký trả locationType=fixed, isLiveLocation=false và tọa độ trùng điểm đăng ký (kiểm tra trong 0.1 m).
- Redmi hiển thị một marker người dùng cho owner xích lô; không còn marker dịch vụ ở điểm cũ. Ảnh `/tmp/loca-task212-one-location.png`. Các marker du lịch hoặc dịch vụ khác là đối tượng riêng.
- Xích lô anh Tài được đặt thủ công cách GPS điện thoại khoảng 55 m để làm đích. Khi chọn Đường đi, máy hiển thị màn riêng khoảng **57–58 m**, mũi tên lớn dùng cảm biến thật. Ảnh `/tmp/loca-task212-compass-screen.png`.
- Kiểm tra thực thao tác Xem bản đồ tuyến đường → trở về bản đồ giữ tuyến, có Mở màn la bàn → mở lại màn riêng. Cây UI sau BlockSemantics chỉ còn các điều khiển của màn la bàn.
- Kiểm thử API: 154 test trong 12 file đạt, gồm GPS/phiên, projection vị trí, không phát tọa độ FIXED, sự kiện sau commit, auth, dịch vụ và write-behind. Build Web đạt.
- Toàn bộ 150 Flutter test đạt, gồm kiểm thử tích hợp owner tự lấy GPS, bỏ marker MOBILE cũ và giữ FIXED. Analyzer 6 file phạm vi sạch; typecheck runtime API theo tsconfig.build.json đạt. Typecheck API bao gồm mọi test vẫn có 10 lỗi ở các test ngoài phạm vi; xem /tmp/loca-task212-api-types.log. Không mở rộng sửa chúng.

## Trạng thái demo và giới hạn

Giữ tài khoản Xích lô chú tư trên Redmi, nguồn GPS thật duy nhất; simulator actor-02 không chạy. Demo cũ Xe cà phê Lộc đã tắt/automatic. Xích lô anh Tài (actor-03) đang ONLINE/manual làm đích cho màn mới. Trạng thái trước demo giữ riêng tại `/tmp/loca-task212-simulator-before.json`; khi người dùng kết thúc demo cần trả actor-03 về điểm ban đầu và OFFLINE/automatic. Không đăng nhập actor-02 qua simulator vì sẽ thu hồi phiên điện thoại.

Không dùng kết quả này để khẳng định độ chính xác đi bộ ngoài thực địa hoặc đo hướng bằng thiết bị chuẩn. GPS vẫn có sai số; dữ liệu kém/cũ không được hiển thị thành mũi tên chắc chắn. Nguồn la bàn thiết bị trong thay đổi này là Android; iOS/Web giữ phần bản đồ như trước.

[Thiết kế nguồn vị trí](../../architecture/account-session-location.md) · [Màn cự ly gần](../../architecture/mobile-near-approach.md) · [Task212](../../../task/TASK_22.md)

Artifact cuối `/tmp/loca-location-navigation-2012.apk` đã cài thành công. Ảnh demo cuối `/tmp/loca-task212-demo-final.png`, cây truy cập chỉ còn các điều khiển của màn riêng.

# Bộ giả lập thực tế trong Admin

Quyết định người dùng 19/11/2026: giả lập là công cụ kiểm thử phụ trợ nằm trong ứng dụng Admin, là nguồn test chủ yếu, dùng tài khoản/dịch vụ hiện có. Mọi lệnh cần JWT phiên còn hiệu lực và role ADMIN ở backend; không login bằng credential owner, không tạo tài khoản.

Ranh giới: trạng thái tài khoản/dịch vụ dùng các thao tác quản trị và audit hiện có. Điểm mô phỏng là override tạm trong bộ nhớ của runtime phát triển, có chủ phiên Admin và heartbeat; không sửa địa chỉ/điểm đăng ký FIXED. Đóng mode/hết heartbeat hoặc restart trả về nguồn dữ liệu thật. Mở trang không tự bật mode/online/chạy tuyến.

SimulationState nằm trong TrackingModule, cung cấp nguồn vị trí cho AccountLocationService và ServicesService. Các query detail/nearby/search dùng cùng biểu thức điểm được chọn trước filter/khoảng cách/pagination để không mất marker khi chuyển xa. Chỉ nội suy SQL từ UUID đã xác minh và tọa độ số hữu hạn đã kiểm tra; không nhận SQL từ client. Redis tracking có cờ simulation, không write-behind điểm tạm vào DB.

Điểm tài khoản MOBILE và các dịch vụ MOBILE cùng owner luôn cùng một nguồn; GPS thiết bị không ghi đè override quản trị trong phiên test. FIXED chỉ đổi điểm hiển thị khi Admin chọn đúng dịch vụ, không kéo theo vị trí chủ. Điểm admin_simulation có sai số/thời gian do server cấp, đủ cho test chỉ đường/la bàn; không được giả thành GPS vật lý hoặc dùng để qua điều kiện bàn giao yêu cầu GPS.

AdminSimulationController/Service: danh sách toàn bộ user/service hiện có; start/heartbeat/stop mode, trạng thái qua AdminService/ServicesService, điểm tài khoản/dịch vụ, route/speed/start/pause/stop. Tuyến đường qua Directions hiện có, không bịa đường thẳng cho phương tiện đường bộ. Không tự accept/complete booking. Phát vị trí cho kết nối đang ACCEPTED qua nhánh nội bộ kiểm tra lại ADMIN và phiên còn hiệu lực trong transaction; client không thể truyền quyền này qua body. Không thay quyền truy cập của người tham gia.

UI giữ kiểu chữ/màu/khoảng cách Admin hiện hành: danh sách tài khoản/dịch vụ trái, bản đồ và form điều khiển phải; một nút Bật chế độ ở đầu. Thể hiện ai đang điều khiển, nguồn điểm/hiệu lực, kết quả server và đường dẫn tới trang quản lý đầy đủ. Desktop và 390px, trạng thái trống/loading/lỗi/phân quyền.

Nguồn loopback 5190 cũ đã dừng và khóa ghi; các entrypoint chạy giả lập độc lập đã ngừng sử dụng. Không iframe trang bỏ qua xác thực, không chuyển credential roster vào browser/AdminAPI. Mã công cụ cũ chỉ giữ phần thuần toán/hướng dẫn lịch sử cần thiết, không là entrypoint điều khiển độc lập.

Kiểm thử: role/phiên/expiry, không owner login, không tạo account, nguồn điểm và filter SQL, reset, route/stop/throttle, audit; API thật với Admin đã có, USER403, browser Admin và kiểm tra vị trí từ Mobile. Không migration ngoài phần purge đã chuẩn bị riêng và được phê duyệt.

## Vận hành đã kiểm chứng

- Mở Admin → Hỗ trợ kiểm thử → Giả lập thực tế (`/simulation`), đăng nhập Admin hiện hành rồi bật chế độ. Chọn tài khoản/dịch vụ, nhập tọa độ hoặc chọn điểm trên bản đồ, áp dụng điểm; chọn trạng thái và tốc độ để chạy tuyến. Tuyến đã đăng ký dùng hình học hồ sơ; điểm đến tự chọn gọi Directions cho đường bộ, tàu thuyền dùng chặng đường thủy được chọn.
- Mỗi runtime chỉ một phiên Admin điều khiển, heartbeat mỗi 15 giây, hết hạn sau 45 giây. Dừng mode, rời trang hoặc restart xóa điểm tạm và lease online do giả lập cấp. Thay đổi trạng thái vẫn là thao tác quản trị được lưu; người thử cần trả trạng thái cũ khi kết thúc ca.
- Không bật trong production. Có thể tắt riêng bằng `LOCA_ADMIN_SIMULATION=false`; không thay .env trong Task213.
- Đã thử Admin thật, khách 401, USER 403; đổi điểm Xích lô chú tư và public API trả đúng điểm; owner/MOBILE dùng cùng nguồn. FIXED được giả lập riêng, điểm đăng ký không đổi. Query nearby đã thử chuyển điểm xa khoảng 5 km và vẫn trả đúng marker.
- Đã thử chạy tuyến Xích lô anh Tài, tạm dừng, tiếp tục, dừng và trả OFFLINE ban đầu. Đã dừng mode, không giữ override sau nghiệm thu. Giao diện 390 px không tràn ngang và thu gọn danh sách khi chọn đối tượng. APK2013 đã cài qua USB; chưa nghiệm thu lại toàn bộ chuyển động/la bàn trên APK2013 bằng cảm biến thực.
- [Bằng chứng và giới hạn](../reviews/admin-simulation-213/README.md). Bộ tài khoản chuẩn có 14 mục, DB có 13; tài khoản Chuyển trọ Ninh Kiều 2 còn thiếu và không được tự tạo bù.

## Bổ sung hai chế độ di chuyển — 19/11/2026

Theo yêu cầu tiếp của người dùng, UI có hai lựa chọn rõ ràng: **Theo cấu hình** và **Thủ công trên bản đồ**. Chế độ cấu hình lấy nguyên thứ tự các điểm trong nguồn tài khoản hiện hành, không phụ thuộc dịch vụ có công bố tuyến phục vụ hay không. Backend đọc nguồn riêng 0600, chỉ đối chiếu khóa tài khoản với owner hiện có; trả các điểm/phương tiện theo user/service ID, loại email và không trả mật khẩu. Chạy cấu hình chọn lại dữ liệu ở server thay vì tin danh sách điểm gửi từ client. Không tạo tài khoản hoặc đổi credential; các alias lỗi gõ đã xác nhận chỉ được dùng để đối chiếu.

Thủ công hiển thị tọa độ và marker đích màu vàng khi bấm bản đồ; có thể áp dụng điểm ngay hoặc chạy từ vị trí hiện tại tới điểm chọn. Chuyển chế độ khi đang chạy phải tạm dừng tuyến cũ thành công. Server trả chế độ của hành trình để giữ đúng lựa chọn khi chọn lại dịch vụ. Tuyến cấu hình đường bộ vẫn gọi Directions theo từng chặng; tàu thuyền theo điểm đường thủy được cung cấp. Tuyến phục vụ đã công bố vẫn là lựa chọn bổ sung trong nhóm cấu hình.

Danh sách bên trái chia từng tài khoản thành một khung có nền/viền; hàng chủ tài khoản có nền riêng, các dịch vụ nằm phía dưới trong cùng khung. Nhóm đang chọn có viền nhấn. Ở 390 px, hai lựa chọn xếp dọc và danh sách thu gọn sau chọn.

## Đặt điểm tức thì và marker người dùng — 19/11/2026

Trong chế độ Thủ công (hoặc khi chọn tài khoản người dùng), bấm bản đồ áp dụng vị trí ngay, không cần bấm thêm nút. Kéo marker và nút nhập tọa độ dùng cùng nhánh cập nhật. UI khóa thao tác đặt điểm trong lúc gửi và tối thiểu 3 giây sau phản hồi, có đếm ngược; API độc lập chặn yêu cầu đặt điểm liên tiếp bằng 429 và retryAfterMs trong 3 giây. Thay đổi vị trí thủ công dừng mọi hành trình MOBILE cùng chủ để điểm mới không bị tick tuyến cũ ghi đè. Tuyến tự động không bị chặn theo nhịp đặt điểm thủ công.

Marker tài khoản trong trang giả lập ưu tiên override Admin, rồi GPS mới của phiên còn hiệu lực, rồi điểm đầu trong nguồn cấu hình (kể cả tài khoản chỉ có một điểm). Điểm cấu hình được ghi rõ là giả lập, không được dùng thay GPS thật ở các luồng ứng dụng khác. Không có nguồn nào thì hiển thị thông báo thiếu điểm và cho Admin đặt trực tiếp; không bịa tọa độ 0,0. Dịch vụ vẫn ưu tiên điểm đăng ký/điểm đã báo; MOBILE thiếu điểm mới dùng điểm cấu hình để quan sát. Chọn đối tượng tự đưa marker vào vùng nhìn, kể cả khi bản đồ hoàn tất tải sau thao tác chọn.

UI hiển thị điểm đang gửi ngay, lấy trạng thái xác nhận từ server; bỏ phản hồi poll cũ trong khi có lệnh cập nhật. Tọa độ nhập khác đáng kể mới có marker đích màu vàng, tránh marker thứ hai do làm tròn sáu chữ số thập phân. Khi nhập một đích khác, vẫn có thể di chuyển theo đường đi tới tọa độ đó.

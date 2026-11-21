# Kế hoạch thử thông báo cuốc mới trên Android

## Kịch bản và phạm vi

Khách gửi yêu cầu đặt xe trực tiếp từ web. Redmi nhận thông báo khi LOCA ở nền hoặc màn hình khóa, phát chuông và rung, rồi mở đúng cuốc khi tài xế bấm **Xem cuốc**. Đây là lát cắt thử đầu tiên. Lát cắt tiếp theo thử chiều ngược lại: dịch vụ gửi đề nghị và khách nhận cảnh báo để phản hồi.

API xác định người nhận từ nghiệp vụ. Thông báo cần phản hồi dùng chuông lặp, gồm yêu cầu đặt xe, đặt món, giao hàng và đề nghị nhận yêu cầu. Cập nhật tiến độ, tin nhắn trong kết nối và kết quả báo cáo hoặc kháng cáo có âm báo một lần. Cả hai nhóm dùng thông báo nổi của Android và thẻ chưa xem trong Flutter. Xem thông báo, mở đúng chi tiết hoặc bấm **Bỏ qua** đóng thông báo ở thiết bị đó. Phản hồi nghiệp vụ, hủy hoặc hết hạn cũng đóng cảnh báo đang chờ. La bàn 100 m được nghiệm thu riêng.

API LOCA xác định người nhận, trạng thái và hạn phản hồi. PostgreSQL tiếp tục lưu yêu cầu. WebSocket hiện có tiếp tục làm mới giao diện. Firebase Cloud Messaging (FCM) chỉ vận chuyển thông báo Android. Mô hình sản phẩm đã có [USER_DEVICE và NOTIFICATION](../product/CLASS_DICTIONARY.md#user_device). Cần kiểm tra schema thực của môi trường thử trước khi chọn nơi lưu đăng ký thiết bị.

## 1. Xác nhận kênh gửi trên Redmi

- Chọn dự án Firebase thử nghiệm do chủ dự án quản lý. Đăng ký app Android với package `com.loca.loca_mobile`. Tích hợp Firebase cho Android và cấu hình quyền thông báo trên Android 13+. Giữ quyền gửi FCM ở môi trường backend, ngoài mã nguồn và cuộc chat.
- Khởi động API cục bộ, thiết lập lại ADB reverse nếu bản debug dùng localhost, rồi kiểm tra API từ điện thoại. Kết nối Internet của backend và thiết bị là điều kiện riêng để thử FCM.
- Cài bản Android thử lên Redmi theo kiểu cập nhật để giữ phiên đăng nhập. Gửi một tin thử có mã sự kiện và hạn ngắn. Xác nhận trình xử lý Android nhận được tin khi app ở nền và máy khóa, trước khi nối với API nghiệp vụ.

Kiểm tra ngày 17/11/2026: Redmi chạy Android 11 (API 30) và đăng ký được với Firebase. Người dùng xác nhận tin thử Console hiện nổi. Bản Android debug 2004 có trình xử lý thông báo nghiệp vụ đã được cài và mở trên Redmi. API cục bộ và HTTP từ Redmi qua ADB reverse cổng 3000 đã trả 200.

## 2. Nối với yêu cầu đặt xe trực tiếp

- Sau đăng nhập, Android đăng ký mã nhận FCM với API đã xác thực. API lấy tài khoản từ phiên đăng nhập. Cập nhật đăng ký khi mã đổi hoặc đổi tài khoản, thu hồi khi đăng xuất và vô hiệu hóa đăng ký khi FCM báo thiết bị đã mất đăng ký. Đối chiếu tài khoản hiện tại trên máy trước khi hiển thị thông báo nền để tránh tin còn trên đường tới phiên vừa đăng xuất.
- Trong [luồng đặt xe](../../apps/api/src/service-requests/booking.service.ts), xác định người nhận từ chủ dịch vụ cho yêu cầu trực tiếp mới và từ chủ yêu cầu cho đề nghị mới. Lưu sự kiện cùng giao dịch, rồi phát qua FCM sau khi commit. Dùng mã cảnh báo theo yêu cầu hoặc đề nghị để thao tác gửi lại cùng khóa không tạo thông báo thứ hai.
- Gửi bất đồng bộ ngay sau khi giao dịch thành công. Lỗi FCM được ghi nhận độc lập với kết quả đặt xe. Lượt gửi lại chỉ diễn ra khi yêu cầu còn có thể phản hồi. TTL bằng thời gian còn lại đến `expiresAt`; Android cũng kiểm tra hạn trước khi hiện cảnh báo. Payload mang mã sự kiện, mã yêu cầu, loại thông báo, hạn và nội dung tối thiểu để hiện ngay.
- Phát sự kiện dừng cảnh báo khi cuốc được xử lý hoặc hủy. Android tự đặt thời gian hết hạn theo cùng mốc để chuông dừng cả khi thông điệp cập nhật không đến. Dùng cờ cấu hình backend để bật gửi ở môi trường thử và tắt kênh gửi độc lập khi cần.

## 3. Hiện cảnh báo và mở cuốc

- Dùng trình xử lý Android để đăng ngay thông báo ưu tiên cao. Dùng biểu tượng LOCA đi kèm app, chuông riêng và rung theo cài đặt thông báo của máy. Thử cơ chế lặp âm thanh trên một thông báo, gắn cùng định danh để tránh báo trùng. Dừng khi người dùng chấp nhận, từ chối hoặc bỏ qua, khi bước phản hồi đã được giải quyết trên thiết bị khác, khi yêu cầu bị hủy hoặc hết hạn. Kiểm tra riêng lúc mở chi tiết và mở khay thông báo. Android có thể dừng âm lặp của thông báo khi mở khay, nên cần kiểm thử cách duy trì cảnh báo trên Redmi trước khi chốt cách triển khai.
- Nội dung bản thử là **LOCA · Yêu cầu đặt xe mới** hoặc **LOCA · Có đề nghị mới**, kèm biểu tượng LOCA và các nút **Xem yêu cầu**, **Bỏ qua**. Cảnh báo ngoài màn hình khóa dùng nội dung chung, phần chi tiết tải từ API sau khi khôi phục tài khoản.
- **Xem yêu cầu** khởi động hoặc đưa Flutter về trước, chờ khôi phục phiên, rồi tải và mở yêu cầu với API hiện có. Android hiển thị cảnh báo từ payload dữ liệu FCM trong cả hai trạng thái. Flutter đóng cảnh báo trên cùng điện thoại sau khi API chấp nhận thao tác phản hồi. Thiết bị khác nhận sự kiện dừng qua FCM và tự đóng khi hết hạn nếu mạng gián đoạn.
- Android dùng tài nguyên âm báo LOCA trong hai kênh ưu tiên cao, một cho yêu cầu cần phản hồi và một cho cập nhật kết nối. Flutter đọc danh sách thông báo chưa xem của Android. Nút mở chuyển tới yêu cầu đặt xe, đơn đặt món, đơn giao hàng, kênh chat hoặc kết quả báo cáo theo mã đích trong hàng đợi.

## 4. Điều kiện nghiệm thu

| Ca thử | Kết quả cần thấy |
| --- | --- |
| Đang mở, chạy nền, rồi khóa màn hình | Mỗi chế độ thử 10 lượt trên mạng ổn định. Mục tiêu thử nghiệm là ít nhất 9/10 lượt bắt đầu báo trong 2 giây, đo từ lúc API commit đến lúc thiết bị đăng thông báo. Ghi riêng số lượt trễ hoặc không đến. |
| Khóa lâu, rút USB, dùng Wi-Fi | Thông báo vẫn đến trong thử nghiệm chế độ tiết kiệm pin. Dùng API thử nghiệm truy cập được qua LAN hoặc HTTPS để nút **Xem cuốc** hoạt động khi không có reverse USB. |
| Chấp nhận, từ chối, bỏ qua, hủy và hết hạn | Chuông dừng đúng lúc. Bỏ qua chỉ đóng cảnh báo. Nếu mạng rớt, chuông tự dừng tại hạn. Tin đến muộn không làm một cuốc đã hết hạn reo lại. |
| Khách và dịch vụ đổi vai trò phản hồi | Yêu cầu đặt xe trực tiếp báo cho dịch vụ. Đề nghị cần khách xác nhận báo cho khách. Chỉ mở thông báo hoặc chi tiết chưa được tính là đã phản hồi. |
| Gửi lặp, tiến trình khởi động lại, đổi tài khoản | Một cuốc chỉ có một cảnh báo. Chạm mở đúng cuốc sau khi khởi động lại. Thiết bị vừa đăng xuất hoặc đổi vai không hiện cuốc của tài khoản cũ. |
| Quyền bị từ chối hoặc kênh bị tắt tiếng | Luồng đặt xe vẫn chạy và ứng dụng cập nhật trạng thái khi mở. Báo cáo riêng kết quả khi bật đủ quyền và âm thanh. Redmi Android 11 dùng để nghiệm thu chính, ca xin quyền Android 13+ cần máy hoặc emulator phù hợp. |

Xác minh mẫu ưu tiên cao bằng [hướng dẫn FCM](https://firebase.google.com/docs/cloud-messaging/android-message-priority), vòng đời đăng ký bằng [hướng dẫn quản lý đăng ký thiết bị](https://firebase.google.com/docs/cloud-messaging/manage-tokens), và hành vi chuông lặp bằng [Android Notification](https://developer.android.com/reference/android/app/Notification.html#FLAG_INSISTENT).

## Bật gửi thử từ API

API dùng FCM HTTP v1 với Firebase Installation ID và ADC. Môi trường phát triển LOCA dùng ADC cục bộ qua tài khoản dịch vụ được cấp quyền gửi FCM và thông tin xác thực ngắn hạn. Chạy API bằng `LOCA_FCM_PROJECT_ID=loca-5530c npm run start:dev` tại `apps/api`. Nếu môi trường khác dùng một tệp ADC riêng, có thể cung cấp đường dẫn qua `GOOGLE_APPLICATION_CREDENTIALS`. [Xác thực FCM HTTP v1](https://firebase.google.com/docs/cloud-messaging/send/v1-api)

Ngày 17/11/2026 đã áp [migration đăng ký thiết bị và hàng đợi](../../apps/api/src/database/migrations/20261117_booking_push.sql) vào PostgreSQL phát triển `loca_db` sau khi người dùng đồng ý. Hai bảng và chỉ mục có mặt. Thử ghi trong giao dịch đã rollback. API cổng 3000 chạy với FCM, Redmi đã đăng ký với tài khoản LOCA.

Sau khi phát hiện đặt món không có thông báo, đã nối các luồng hiện có vào cùng hàng đợi. [Migration bổ sung đích, nội dung và chế độ chuông](../../apps/api/src/database/migrations/20261117_mobile_notice_destinations.sql) đã áp vào `loca_db` theo phê duyệt và kiểm tra đủ ba cột.

FCM HTTP v1 xác minh quyền gửi bằng `validate_only` trả 200. Sau khi truyền ID dự án trực tiếp cho GoogleAuth và chuẩn hóa thời hạn thông báo về mili giây nguyên, hai sự kiện thử từ hàng đợi phát hiện được trên Redmi khi app ở nền sau 1,70 giây cho yêu cầu và 2,09 giây cho đề nghị. Cả hai có cờ lặp chuông và đã được Android gỡ sau sự kiện dừng. Các bản ghi thử đã dọn. Tiếp theo là đo bằng yêu cầu và đề nghị tạo qua luồng web, kiểm tra mở đúng chi tiết, nghe chuông thực tế và thử khóa màn hình.

Trên Redmi/MIUI, LOCA đã được bật **Cho phép phát âm thanh** trong cài đặt thông báo của app. Sau đó Android ghi nhận phát âm ở cả ca đang mở (1,53 giây đến lúc đăng) và chạy nền (1,01 giây đến lúc đăng). Một đơn đặt món thật được đối chiếu với nhật ký thiết bị, có ghi nhận phát âm và thời gian đến lúc đăng khoảng 1,20 giây. Các số đo là từng lượt thử trong môi trường phát triển.

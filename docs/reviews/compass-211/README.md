# Kiểm thử la bàn dưới 100 m — 19/11/2026

## Phạm vi

Bản Flutter workspace hiện hành, Android Redmi Note 8 Pro kết nối Wi-Fi ADB. Giữ tài khoản/ứng dụng đang có; dùng GPS thật của điện thoại làm vị trí người dùng. Xe cà phê Lộc là mục tiêu thử, di chuyển bằng chế độ Thủ công của bộ giả lập cổng 5190, qua đúng API vị trí hiện có. Không giả GPS thiết bị, không tạo tài khoản/booking hoặc thay cấu hình dịch vụ.

## Kiểm tra tự động

- 145 kiểm thử Flutter đạt, gồm helper góc/khoảng cách/chất lượng, thẻ ở 320/390 px, cập nhật mục tiêu trong workspace, khi Directions không sẵn sàng, không gọi Directions theo từng cập nhật đích và thoát tuyến bỏ response muộn.
- Ngưỡng kiểm tra bằng số thực: 99.9 m bật, 100.001 m/100.1 m/120 m không bật. Bốn hướng với nhiều heading; vòng 359°/0°; GPS cũ/sai số lớn/nguồn mô phỏng; hướng thiếu/cũ/sai số lớn; vùng sai số quanh đích.
- Analyzer sạch trên 7 file Dart trong phạm vi. Analyzer toàn app còn 4 info có sẵn tại `delivery_panel_test.dart`; không sửa ngoài phạm vi.
- APK debug arm64, build number 2011, đã build thành công. Một bản debug 2011 đã cài và chạy la bàn trên máy. APK cuối đã build sau cập nhật cờ đích; lần cài lại mất ADB nên chưa xác nhận cài bản cuối. Artifact `/tmp/loca-compass-2011.apk`; xem Task211 để tiếp tục.

## Thiết bị thật

| Đích đặt trong simulator | Quan sát trên Redmi | Kết quả |
| --- | --- | --- |
| 120 m Bắc, bắt đầu chỉ đường | Chỉ tuyến; không có thẻ la bàn | Đạt |
| 75 m Bắc | 68 m; mũi tên +117° theo đầu điện thoại | Đạt |
| 50 m Đông | 66 m; mũi tên −149° | Đạt |
| 25 m Nam | 25 m; mũi tên −69° | Đạt |
| 50 m Tây | 50 m; mũi tên +20° | Đạt |
| 99 m Bắc | Khoảng cách làm tròn hiển thị 100 m; mũi tên +110° | Đạt chuyển động gần biên; không thay kiểm thử ngưỡng số thực |
| Chuyển lại 120 m | Thẻ la bàn tự ẩn | Đạt |
| Trùng mẫu GPS vừa đọc | GPS tiếp tục thay đổi, có lần hiển thị 18 m | Chưa dùng ca này làm bằng chứng đã nằm trong vùng sai số |

Các góc trên là góc so với đầu điện thoại, không phải hướng Bắc của bản đồ. Mũi tên dùng cảm biến thật; thay đổi đích quanh điện thoại làm thay đổi hướng tương ứng. Khoảng cách quan sát khác điểm đặt do GPS tiếp tục cập nhật. Chưa chứng minh độ chính xác bước chân ngoài thực địa hoặc hiệu chỉnh từ trường bằng chuẩn đo độc lập. Người dùng chưa xác nhận thao tác xoay máy theo yêu cầu hỗ trợ, không tuyên bố đã nghiệm thu chuyển động vật lý của điện thoại.

Ảnh và receipt thiết bị giữ trong `/tmp/loca-compass-*.png`, `/tmp/loca-compass-device-results.jsonl`; không chép tọa độ, email, mật khẩu hay token vào repository. Kết quả helper xác minh vùng sai số; kiểm thử cự ly thực phụ thuộc GPS đang dao động.

## Trạng thái kết thúc phiên kiểm thử

Actor thử đã trả về điểm khởi tạo của simulator, OFFLINE/automatic/stopped, không vị trí chờ. Đọc DB xác nhận dịch vụ inactive và vị trí đã trả đúng điểm khởi tạo trong 1 m. API 3000 và simulator 5190 giữ chạy. Không có booking/tài khoản mới cần dọn.

Kết nối Redmi mất trong lúc cài APK cuối; địa chỉ ADB cũ từ chối kết nối và mDNS không thấy máy. Cần IP:cổng mới để cài APK cuối, kiểm tra lại cờ đích và thao tác xoay máy. Bằng chứng thiết bị ở bảng trên thuộc bản đã cài thành công trước lần đóng gói cuối.

## Bản cuối cài qua USB và mở lại demo

Sau khi người dùng nối USB, đã cài thành công chính APK cuối 2011 bằng install -r và nối lại API qua reverse3000. Đặt đích thủ công khoảng 50 m phía Đông từ GPS mới; bản cuối hiển thị **51 m · đường thẳng**, mũi tên **+168°** so với đầu điện thoại và đúng nhãn Hướng thẳng tới điểm đến. Tuyến bản đồ hiển thị riêng 166 m / 1 phút. Ảnh thực `/tmp/loca-compass-usb-demo.png`.

Điểm chờ cài cuối đã giải quyết. Theo yêu cầu bật để demo, giữ màn hình chỉ đường và Xe cà phê Lộc ONLINE/manual; đây là trạng thái hiện hành thay cho trạng thái đã dọn ở lần trước. Cần tắt/khôi phục actor khi người dùng kết thúc demo. Chưa có xác nhận đo hướng vật lý độc lập.

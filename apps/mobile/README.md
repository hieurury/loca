# LOCA Mobile

Ứng dụng Flutter dùng MapLibre để khám phá dịch vụ và điểm du lịch. Người dùng có thể xem chi tiết, gửi yêu cầu, theo dõi kết nối và chia sẻ vị trí trong phiên. Hướng dẫn dưới đây tập trung vào Android, gồm cách chạy trên điện thoại thật qua USB hoặc Wi-Fi.

## 1. Chuẩn bị

Cài Flutter đi kèm Dart tương thích `^3.13.0` theo [pubspec.yaml](pubspec.yaml), Android SDK, Platform Tools và trình điều khiển thiết bị nếu máy yêu cầu. Bật USB debugging và xác nhận máy tính trên điện thoại. Chạy [API](../api/README.md) trên cổng 3000.

~~~bash
cd apps/mobile
flutter doctor -v
flutter pub get
flutter devices
adb devices -l
~~~

Xử lý lỗi Android toolchain mà Flutter báo. Thiết bị cần hiện trạng thái device. Nếu thấy unauthorized, mở khóa điện thoại và xác nhận quyền gỡ lỗi.

## 2. Chọn cách kết nối

### Điện thoại Android qua USB

Trong apps/mobile, thay DEVICE_SERIAL bằng mã thiết bị của adb. Lệnh reverse cho phép app gọi API trên máy phát triển qua địa chỉ loopback của điện thoại.

~~~bash
S=DEVICE_SERIAL
adb -s "$S" reverse tcp:3000 tcp:3000
flutter run -d "$S" --dart-define=API_BASE_URL=http://127.0.0.1:3000
~~~

Sau khi rút cáp hoặc khởi động lại thiết bị, kiểm tra `adb -s "$S" reverse --list` và thiết lập lại nếu cần. Khi kết thúc, có thể gỡ riêng đường chuyển tiếp bằng `adb -s "$S" reverse --remove tcp:3000`.

### Máy ảo Android Studio

Khởi động máy ảo rồi dùng mã từ flutter devices. Địa chỉ 10.0.2.2 trỏ về máy chủ phát triển trong Android Emulator.

~~~bash
flutter run -d EMULATOR_ID --dart-define=API_BASE_URL=http://10.0.2.2:3000
~~~

### Điện thoại đã ghép đôi qua Wi-Fi

Dùng địa chỉ kết nối trong Wireless debugging. Thay IP:PORT bằng địa chỉ của thiết bị. Các lệnh này mở bản đã cài với API loopback.

~~~bash
S=IP:PORT
adb connect "$S" && adb -s "$S" reverse tcp:3000 tcp:3000 && adb -s "$S" shell am start -n com.loca.loca_mobile/.MainActivity
~~~

Kết thúc bằng `adb disconnect "$S"` và tắt gỡ lỗi không dây khi không dùng.

## 3. Cài bản demo và chiếu màn hình

Các lệnh sau chạy từ **thư mục gốc repository** sau khi đã lấy phụ thuộc Flutter. Chọn một lệnh phù hợp. Công cụ build APK debug cho Android ARM64.

~~~bash
./tools/mobile/install-dev.sh DEVICE_SERIAL
./tools/mobile/demo-mobile.sh usb
./tools/mobile/demo-mobile.sh usb --build --serial DEVICE_SERIAL
./tools/mobile/demo-mobile.sh wifi IP:PORT
~~~

[install-dev.sh](../../tools/mobile/install-dev.sh) phân tích mã, chạy test rồi build và cài APK. [demo-mobile.sh](../../tools/mobile/demo-mobile.sh) cần Bash, adb, curl và scrcpy. Script mở ứng dụng, duy trì chuyển tiếp cổng và chiếu màn hình. Dùng --build khi muốn cài lại mã mới. Chế độ wifi thiếu địa chỉ có thể bật ADB TCP/IP cổng 5555 qua USB. Ưu tiên truyền địa chỉ đã ghép đôi trên mạng tin cậy.

## 4. Cấu hình và nghiệm thu

[AppEnv](lib/core/constants/app_env.dart) đọc API_BASE_URL, GOONG_API_KEY và GOONG_MAPTILES_KEY tại lúc biên dịch. Dùng --dart-define cho từng biến cần thay đổi, sau đó chạy lại ứng dụng. Với máy chủ từ xa, dùng URL HTTPS truy cập được từ điện thoại. Không đóng gói khóa máy chủ hoặc thông tin đăng nhập vào APK.

- Kiểm tra bản đồ tải được, sau đó bật dịch vụ vị trí và cấp quyền GPS. Tâm bản đồ mặc định ở Cần Thơ chưa xác nhận đã lấy được GPS.
- Thử từ chối quyền rồi cấp lại. Kiểm tra hướng la bàn và vị trí khi di chuyển trên điện thoại thật.
- Nếu app báo mất kết nối, kiểm tra [ping trên máy phát triển](http://localhost:3000/ping), thiết bị đang chọn và đường chuyển tiếp ADB trước khi thử lại.

## 5. Kiểm thử

Chạy từ apps/mobile sau khi cài phụ thuộc.

~~~bash
flutter analyze --no-pub
flutter test --no-pub
flutter build apk --debug --dart-define=API_BASE_URL=http://127.0.0.1:3000
~~~

APK debug mặc định ở build/app/outputs/flutter-apk/app-debug.apk. Widget test kiểm tra giao diện và xử lý dữ liệu trong môi trường giả lập. GPS, thông báo đẩy và cảm biến cần nghiệm thu trên thiết bị. Xem thêm [bản thiết kế tham chiếu](../../docs/reviews/mobile-design-150/manifest.json).

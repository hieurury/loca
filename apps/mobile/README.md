# LOCA Mobile Client

Đây là thư mục dành cho ứng dụng di động của hệ thống **LOCA – Hệ thống bản đồ thời gian thực hỗ trợ khám phá và kết nối dịch vụ địa phương**.

## Định hướng công nghệ đề xuất
- **Framework**: React Native (Expo) hoặc Flutter
- **Tính năng chính**:
  - Bản đồ thời gian thực (Mapbox / Google Maps SDK)
  - Định vị GPS & Geofencing (bán kính khám phá dịch vụ)
  - Kết nối thời gian thực qua WebSocket/Socket.io
  - Khám phá dịch vụ địa phương, chỉ đường và tương tác tức thì

## Cấu trúc dự kiến khi triển khai
```text
mobile/
├── src/
│   ├── components/     # UI components dùng chung
│   ├── screens/        # Màn hình (Bản đồ, Dịch vụ, Hồ sơ, Cài đặt)
│   ├── navigation/     # Điều hướng Navigation
│   ├── services/       # API, Location & WebSocket service
│   ├── store/          # Quản lý state
│   └── assets/         # Hình ảnh, fonts, icons
├── package.json
└── README.md
```

## Native map workspace (Task147)

Entrypoint dùng Flutter/MapLibre native. Có khám phá/lọc dịch vụ, tài khoản đăng nhập, Direct/Public request, đề nghị/chọn, từ chối có lý do, hủy/chỉnh sửa, chia sẻ GPS trong phiên, hai xác nhận và cấu hình booking chủ dịch vụ. Public lấy danh mục có module từ API; không thông báo trực tiếp nhà cung cấp. Không có simulator trong workspace mới.

Kết nối điện thoại đã cấp quyền ADB, API development đang chạy3000:

```bash
adb devices -l
tools/mobile/install-dev.sh DEVICE_SERIAL
```

Script chạy từ repository; build ARM64 cho Redmi Note8Pro, không đổi DB, credential hoặc cấu hình ghép đôi điện thoại. API đi qua ADB reverse; mất kết nối debugging cần nối lại/reverse lại. Build môi trường khác truyền `--dart-define=API_BASE_URL=https://...`.

Token chỉ ở bộ nhớ, không đóng gói tài khoản vào APK. Đăng nhập lại sau khi đóng tiến trình; request server vẫn được khôi phục. GPS cần quyền vị trí và dịch vụ vị trí của Android. Trước khi có GPS, bản đồ chỉ lấy Cần Thơ làm vùng khám phá, không giả đó là vị trí người dùng. Địa chỉ dịch vụ di động reverse theo điểm hiện tại, không dùng địa chỉ đăng ký thay thế.

Phạm vi chưa chuyển trong Task147: đăng ký/chỉnh sửa hồ sơ dịch vụ và upload ảnh, quản trị, persistent secure session, WebSocket native, điều hướng turn-by-turn bằng GPS với reroute/thông báo hệ thống nền. Tuyến hiện tại là Goong polyline/ETA; polling5s foreground, dừng background.


## Thiết kế mobile (Task150)

Áp dụng Taste Skill cho quy tắc UI và Sleek design-mobile-apps cho bản thiết kế tham chiếu. Giữ Flutter/MapLibre và API nghiệp vụ hiện hành; không chuyển sang React Native. HTML/ảnh/version thiết kế: [mobile-design-150](../../docs/reviews/mobile-design-150/manifest.json). Dữ liệu trong mockup là minh họa, app lấy dữ liệu API thật.

Màn khám phá có danh sách thu gọn; chi tiết phân biệt khoảng cách gần đúng và quãng đường khi có tuyến; form tài khoản nhãn tách biệt với field và cuộn khi mở bàn phím. Shared tokens hỗ trợ sáng/tối, hệ thống Android theo theme. Giữ password6ký tự và mã xác thực email theo API thay vì nội dung giả định trong mockup. Không nhúng khóa Sleek trong app/repository.

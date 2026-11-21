# Giả lập hiện hành nằm trong Admin

Đăng nhập ứng dụng quản trị bằng ADMIN và mở `/simulation` (menu **Giả lập thực tế**). Không tạo thêm tài khoản, không dùng CLI hoặc credential owner để điều khiển thử nghiệm. Nguồn loopback/CLI cũ đã ngừng theo quyết định người dùng ở Task213.

[Thiết kế và quy tắc](../../docs/architecture/admin-simulation-213.md) · [Bộ tài khoản được giữ](../../docs/architecture/controlled-test-accounts.md)

---

Các ghi chép bên dưới là lịch sử, không còn là hướng dẫn vận hành hiện hành.

# Mô phỏng tuyến xe LOCA

Các tuyến hiện hành nằm trong [routes.json](routes.json), dùng đúng bốn tọa độ người dùng cấp. Xanh SM dùng Goong `car`, GrabBike dùng `bike`; cả hai bật đặt xe, capacity 1. Địa chỉ lấy bằng reverse geocode từ API Goong qua backend, không tự đặt tên đường hoặc số nhà.

Công cụ chạy trên môi trường phát triển. Đây là vị trí mô phỏng trên đường thật, không phải GPS vật lý hoặc chứng thực tài xế thuộc thương hiệu. Tên tài khoản được tạo theo chỉ dẫn của người dùng; không tạo số điện thoại, hình ảnh hay đánh giá giả.

## Chạy

Cần API dev đang chạy và cấu hình tài khoản riêng ngoài Git, quyền đọc chỉ cho chủ máy. Mỗi file JSON trong thư mục cấu hình chứa thông tin tuyến cùng `serviceId`, `ownerEmail`, `ownerPassword`. Không đưa credentials vào repository. Các file cấu hình mẫu cũ đã bỏ.

Phiên cấu hình ngày 22/10/2026 trên máy này:

```bash
LOCA_SIMULATOR_CONFIG_DIR="$HOME/.local/share/loca-map-accounts/20261022/configs" node tools/simulator/simulate.js --headless
```

Script phải được chạy riêng bằng lệnh trên. Bật Hoạt động/Nhận đặt xe trong app không khởi chạy script; script không đổi activity/booking/capacity. Dừng tiến trình để ngừng phát vị trí.

Bỏ `--headless` để dùng bảng điều khiển: P tạm dừng, R tiếp tục, X dừng, Q thoát. Công cụ không tự chạy khi thiếu thư mục cấu hình riêng. Tài khoản vận hành được đăng ký, dịch vụ được duyệt và cấu hình capacity qua API chuẩn, không sửa trực tiếp database.

Backend dev cần `BOOKING_SIMULATION=true` để nhận vị trí trong chuyến đã chấp nhận. Chỉ đặt biến cho tiến trình dev; không sửa `.env`. Backend production vẫn từ chối nguồn `simulation`.

## Tuyến và vị trí

- Gọi proxy `/directions` của backend; không nhúng Goong REST key trong simulator.
- Lấy tuyến đi và về độc lập, cache phân biệt phương tiện. Không đảo polyline để chạy ngược chiều, không dựng tuyến thẳng khi Goong lỗi.
- Nội suy theo chiều dài cung đường, 25 km/h, nhịp 2,5 giây; dừng 15 giây ở cuối chặng rồi chạy chiều về. Goong có thể bám đầu/cuối tuyến vào điểm đường gần tọa độ đã cấp.
- Gửi vị trí qua API presence có xác thực; không ghi đè AVAILABLE/BUSY của booking. Lỗi gửi không tiến bước; nhịp gửi không chồng nhau.
- Khi có chuyến ACCEPTED đúng xe, gửi thêm vị trí riêng qua lệnh `position`, nguồn `simulation`. Không tự chấp nhận, xác nhận gặp hoặc kết thúc chuyến của người dùng.
- Web không tự nội suy vị trí điều hướng theo thời gian. Marker Bạn của provider DEV theo vị trí xe đang phát. Khách giữ tọa độ mặc định ĐH Cần Thơ hiện hành. Trang đăng nhập lấy dịch vụ công khai thật từ API, không còn kịch bản doanh nghiệp/đánh giá minh họa.

## Kiểm tra

```bash
node --test tools/simulator/route.test.mjs
npm test --prefix apps/web -- --run
npm run build --prefix apps/web
LOCA_SIMULATOR_ACCOUNT_FILE="$HOME/.local/share/loca-map-accounts/20261022/accounts.json" node tools/simulator/live-check.mjs
```

`live-check` cần hai xe đang chạy và tài khoản không có chuyến khác. Nó tạo/chấp nhận/hủy một chuyến kiểm tra Xanh SM rồi đặt xe lại sẵn sàng; không chạy đồng thời khi người dùng đang kiểm tra thủ công. Kiểm tra gồm vị trí thay đổi, chỉ hai dịch vụ trên map, đặt trực tiếp, vị trí riêng và chặn tài xế không tham gia.

Production: không dùng các file tài khoản/tuyến cục bộ này. Cấu hình mặc định theo từng người dùng là hướng tiếp theo theo yêu cầu; phiên này chưa triển khai lưu cấu hình vị trí theo người dùng hoặc GPS thiết bị.

## Phát vị trí khách cho phiên đã ghép

Chạy thêm tiến trình riêng (điểm đứng yên, giữ nhịp để mô phỏng thiết bị):

```bash
LOCA_SIMULATOR_ACCOUNT_FILE="$HOME/.local/share/loca-map-accounts/20261022/accounts.json" LOCA_SIMULATOR_ACTOR=customer LOCA_SIMULATOR_LAT=10.030595 LOCA_SIMULATOR_LNG=105.768795 node tools/simulator/simulate-user.mjs
```

Script chỉ gửi lệnh position cho phiên ACCEPTED mà tài khoản tham gia; không tạo/nhận/hủy/xác nhận chuyến. Đổi LAT/LNG khi khởi chạy lại để thử điểm khác. Tuyến xe do simulate.js phát qua presence; vị trí riêng dùng cùng tọa độ đó. Nếu không chạy script hoặc chia sẻ GPS thật, vị trí riêng hết TTL30s và Web báo thiếu vị trí, không tự sinh chuyển động. Tọa độ mặc định DEV trên bản đồ khám phá chỉ là điểm khởi tạo, không phải bộ phát GPS.

Goong hết lượt (429): script không dựng đường thẳng thay thế. App báo giới hạn và có nút thử lại; backend cache tuyến hợp lệ5phút (đúng điểm đầu/cuối/phương tiện), gộp request trùng; server ngừng REST dùng chung key ít nhất60giây, tăng dần tới30phút khi429 lặp và tôn trọng Retry-After. Reverse geocode cũng được cache/gộp tại server giữa các tab. Cache không khắc phục được quota đã hết cho tuyến chưa có dữ liệu.

## Bộ điều khiển mới

Dùng [control/README.md](control/README.md) cho giao diện browser: chọn người/xe, chạy, tạm dừng, tiếp tục, dừng và tốc độ. Công cụ terminal cũ được giữ để đối chiếu, không tự chạy cùng công cụ mới.


## Demo giao hộ và cách ly kênh riêng

[Demo Task195](connection-demo/README.md) chạy theo điểm lấy bản thân và điểm giao10.024970,105.775196, có điều khiển chạy/tạm dừng/tiếp tục/demo mới, hai kênh độc lập và vai ngoài cuộc. Dùng Nest/JWT/Socket.IO và PostgreSQL RAM riêng, không dùng tài khoản/DB chính; có ảnh và receipt quyền/vị trí/chat sau đóng.

## Trình diễn báo cáo

Dùng [LOCA Demo báo cáo](report/README.md) để chạy các kịch bản trong cùng một môi trường riêng. Các mục phía trên lưu hướng dẫn và bằng chứng của những đợt nghiệm thu trước.

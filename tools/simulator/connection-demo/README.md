# Demo giao hộ và kênh riêng — Task195

Task195 đã dừng và được thay bằng [LOCA Demo báo cáo](../report/README.md). Các bước bên dưới thuộc phiên nghiệm thu cũ.

Demo cục bộ theo yêu cầu ngày11/11/2026, không dùng tài khoản được người dùng giữ hoặc DB chính.

| Điểm | Tọa độ |
| --- | --- |
| Điểm lấy: vị trí bản thân đã quan sát trong Web | 10.030595,105.768795 |
| Điểm giao: người dùng cấp | 10.024970,105.775196 |
| Shipper A bắt đầu | 10.032575,105.775038 |

Điểm lấy là vị trí bản thân đang hiển thị trong môi trường dev, không khẳng định đó là GPS vật lý. Tuyến đi thực lấy từ Goong Directions qua API3000, phương tiện bike. Demo nội suy vị trí trên tuyến, mặc định25km/h và tốc độ thời gian6×; tới điểm lấy dừng4giây, sau đó đi giao. Tốc độ cao chỉ phục vụ trình diễn, không phải vận tốc thực. Nếu Directions lỗi/429 hoặc snap quá250m, báo lỗi và dừng, không dựng tuyến thẳng thay thế. Đầu/cuối được nối về đúng tọa độ yêu cầu khi snap còn trong ngưỡng.

## Khởi động

Cần Docker đang chạy, image `postgis/postgis:16-3.4-alpine` sẵn có, dependencies hiện hành của repository đã cài, API bản đồ local3000 đang hoạt động. Không đọc/sửa `.env`, không chạy migration. Từ repository:

```bash
bash tools/simulator/connection-demo/run.sh
```

Script build Nest, tạo container `loca-task195-demo`, PostgreSQL RAM tại127.0.0.1:55495/db `loca195`, API demo3015 và ba Vite5183/5184/5185. Chỉ nghe loopback. DB phải mới/rỗng; công cụ từ chối container trùng tên, không tự xóa instance có sẵn. Nó tạo schema tối thiểu cho demo, không áp dụng migration sản phẩm.

Mở [bảng điều phối](http://127.0.0.1:3015/demo). Mật khẩu tổng hợp: `DemoOnly195!`. Đây là mật khẩu công khai chỉ dành cho tài khoản demo, không dùng cho tài khoản thật. Bảng điều phối đăng nhập vai Admin demo và cần JWT Admin cùng token điều khiển cho thao tác ghi; người ngoài không đọc được trạng thái/bộ điều khiển qua API.

## Các vai và thao tác

| Vai | Trang | Tài khoản tổng hợp |
| --- | --- | --- |
| Khách A | http://localhost:5183/login | customer@demo.invalid |
| Shipper A | http://localhost:5184/login | provider@demo.invalid |
| Người ngoài | http://localhost:5185/login | outsider@demo.invalid |
| Khách B, shipper B | Dùng cửa sổ/profile riêng nếu muốn mở UI B | customer2@demo.invalid, provider2@demo.invalid |

Tất cả dùng mật khẩu demo phía trên. Mỗi origin được dùng để tách storage đăng nhập; không phải cơ chế phân quyền. Phân quyền nằm ở API/JWT. Không lưu JWT vào tài liệu, query string hoặc receipt. Link trong bảng điều phối chứa ID phiên hiện hành, không chứa credential.

1. Sau khởi động, hai kết nối A/B đã được tạo và chấp nhận bằng HTTP thật, mỗi kết nối có một cặp riêng. Shipper chuyển BUSY theo code sản phẩm. B có tin/vị trí riêng để đối chiếu.
2. Đăng nhập ba vai theo bảng, mở link Khách A/Shipper A/Người ngoài từ bảng điều phối. Khách/shipper thấy A; người ngoài thấy lỗi “Bạn không tham gia phiên”, không có địa chỉ, hàng hóa, chat hoặc marker riêng.
3. Bấm **Chạy giao hàng giả lập**. Ở tab Khách A, giữ giao diện kết nối để xem marker riêng di chuyển, badge chưa đọc và toast Tin nhắn mới. Mở kênh chat để xem các mốc mô phỏng. Các mốc tới lấy/đã lấy/đã giao là tin nhắn provider có nhãn `[Mô phỏng]`, không đổi thành hệ thống điều hành giao hàng hoặc bằng chứng giao vật lý.
4. **Tạm dừng / Tiếp tục / Tốc độ / Dừng phát vị trí** điều khiển bộ phát. Dừng phát xóa điểm riêng, không kết thúc kết nối. Điểm không cập nhật quá30giây hết hạn và không tiếp tục hiển thị như vị trí mới.
5. Bấm **Kiểm tra quyền HTTP và Socket.IO** để chạy lại kiểm tra xuyên kênh. Request dùng JWT thật của các vai, biết trước ID mục tiêu: outsider và thành viên B không đọc detail/vị trí, không gửi chat/vị trí hoặc đóng A; không JWT bị401. Thành viên A không xem vị trí B. Invalidation A chỉ đến hai thành viên A, payload chỉ sessionId.
6. Tới điểm giao, demo dừng phát và gửi tin “Đã giao hàng tại điểm nhận”. Bấm **Kết thúc kênh A**: UI khách về Lịch sử, chat/marker bị thu hồi; API vị trí trống, không ghi chat/vị trí tiếp, thành viên không xem lịch sử chat nhưng Admin xem được, B vẫn ACCEPTED. Kết thúc không tự xác nhận giao hàng thật.
7. Bấm **Demo mới** sau khi A đã đóng. Hệ thống tạo A mới, B giữ nguyên. Mở lại link Khách/Shipper ở đầu bảng điều phối để sang đúng ID mới, rồi bấm Chạy. Bằng chứng vòng trước lưu thành `run-<sessionId>.json` trong review; ID này chỉ thuộc DB demo.

## Dừng và dữ liệu

Nhấn Ctrl+C tại terminal chạy script. Script dừng các tiến trình do nó tạo, dừng container RAM `--rm` và đánh dấu cleanup trong receipt khi xác minh container không còn. Không dừng API3000/Web5173/5174. Nếu terminal bị kill cưỡng chế, kiểm tra các tiến trình/cổng của demo và dừng đúng container `loca-task195-demo`; không dọn DB chính hoặc container `loca-postgres`/`loca-redis`.

Khi bàn giao demo vẫn đang chạy, receipt có `cleanup:false`, đó là trạng thái có chủ ý để người dùng thử; chỉ instance vòng trước đã dọn mới được ghi cleanup:true. Không tuyên bố đã dọn instance còn phục vụ demo.

## Phạm vi bằng chứng

Nest ConnectionsController/ConnectionsService/domain, JwtAuthGuard/JwtStrategy, Socket.IO gateway và PostgreSQL thực. Repository adapter của JwtStrategy đọc users/security từ DB tạm. Bộ phát JWT đăng nhập demo là fixture tổng hợp, không chạy password hashing/OTP/refresh của AuthService sản phẩm. Không dùng demo này làm bằng chứng toàn bộ an toàn đăng nhập, chống mọi tấn công hoặc GPS thiết bị.

Map/directions/geocode proxy GET tới API3000; danh sách dịch vụ công khai ngoài kênh trong harness là GeoJSON rỗng. Demo không gửi hành trình/vị trí khách lên presence công khai. Việc không thấy private data được chứng minh bằng401/403 của endpoint thật và kiểm tra room Socket.IO, không suy từ GeoJSON rỗng.

Web thêm đọc vị trí riêng từ endpoint sản phẩm, chỉ khi đang mở phiên đúng thành viên; chặn response muộn/đổi vai/đóng panel/background/hết TTL. Code này có component regression, xem [bằng chứng](../../../docs/reviews/connection-demo-195/README.md) và [thiết kế](../../../docs/architecture/connection-demo-195.md).

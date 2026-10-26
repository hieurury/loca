# LOCA — Quy tắc trao đổi dữ liệu địa lý

Cập nhật: 2026-10-24. Đây là thiết kế đã thống nhất, chưa phản ánh việc triển khai đầy đủ trên hệ thống. Bản tóm tắt dành cho phát triển; chi tiết trường dữ liệu và chuyển đổi xem [hợp đồng GeoJSON](geojson-contract.md).

| Quy tắc | Vì sao |
| --- | --- |
| **GeoJSON cho dữ liệu địa lý.** Dùng Point cho vị trí, LineString cho tuyến, Polygon/MultiPolygon khi có vùng; Feature gắn hình học với thuộc tính, FeatureCollection chứa danh sách. | Các bên hiểu cùng cấu trúc, dễ đưa dữ liệu lên bản đồ và trao đổi với công cụ GIS. |
| **JSON cho nghiệp vụ.** Tài khoản, xét duyệt, request/offer/booking và command giữ JSON thông thường; chỉ biểu diễn phần địa lý bằng GeoJSON khi cần. | Tránh ép nghiệp vụ vào cấu trúc hình học hoặc làm thay đổi vòng đời và quyền hiện có. |
| **WGS84; mảng luôn [kinh độ, vĩ độ].** Tọa độ là độ thập phân; không thêm crs vào GeoJSON. Chuyển đổi rõ ở biên Goong/Flutter/PostGIS. | Đúng quy ước GeoJSON, tránh đảo trục giữa SDK nhận lat,lng và dữ liệu bản đồ nhận lng,lat. |
| **Kiểm tra hình học trước sử dụng.** Số hữu hạn; kinh độ [-180,180], vĩ độ [-90,90]; LineString ít nhất2điểm; vòng Polygon ít nhất4vị trí, khép kín, đúng hướng khi sinh dữ liệu. | Dữ liệu sai có thể làm marker/tuyến sai vị trí hoặc renderer không xử lý được. |
| **Không bịa vị trí.** Thiếu vị trí không thay bằng [0,0] hay tọa độ mặc định. Detail có thể geometry:null; collection bản đồ bỏ hình học thiếu/sai; tập rỗng dùng features:[]. | Phân biệt thiếu dữ liệu với vị trí thật; [0,0] vẫn là tọa độ hợp lệ. |
| **ID ổn định, thuộc tính có chọn lọc.** Dịch vụ dùng ID hiện có; properties chỉ chứa trường cần thiết và được phép chia sẻ. | Cập nhật đúng đối tượng, tránh marker trùng và tránh vô tình công khai dữ liệu nội bộ. |
| **Đơn vị và thời gian rõ ràng.** GeoJSON dùng distanceMeters, durationSeconds, accuracyMeters, bearingDegrees, speedMetersPerSecond khi có. Thời gian ISO8601 UTC; receivedAt khác recordedAt. Query/command cũ giữ đơn vị hiện hành và chuyển ở adapter. | Tránh nhầm mét/km, giây/ms, thời điểm server nhận với lúc GPS đo. Không bịa độ chính xác hoặc thời gian đo. |
| **Resource URL không có phiên bản.** Giữ các URL hiện tại; không thêm /geo/v1 hoặc v2/v3. Không refactor endpoint ngoài phạm vi chuyển GeoJSON. | Giữ URL gọn và tránh tạo đường dẫn chỉ khác nhau vì định dạng dữ liệu. |
| **HTTP chọn biểu diễn bằng Accept.** application/geo+json nhận GeoJSON; application/json hoặc thiếu Accept/chỉ */* nhận JSON hiện tại. Xét q/wildcard đúng quy tắc; không hỗ trợ định dạng yêu cầu thì406. | Một resource có nhiều biểu diễn, client cũ vẫn hoạt động. Accept chọn phản hồi; Content-Type mô tả body thực tế. |
| **Cache phân biệt biểu diễn và quyền.** Dùng Vary:Accept, cache key/ETag tương ứng; phản hồi xác thực/riêng tư no-store. Lỗi giữ JSON và HTTP status thực tế. | Tránh trả JSON cho client chờ GeoJSON, hoặc dùng cache chung làm lộ vị trí riêng. |
| **Realtime chọn định dạng riêng.** Giữ /tracking; handshake auth.locationFormat=json hoặc geojson, thiếu thì json. Server phân nhóm định dạng sau kiểm quyền; mỗi mẫu chỉ gửi một lần cho mỗi kết nối. | Socket.IO không tự áp dụng Accept của REST; tránh phát chéo định dạng và cập nhật marker hai lần. |
| **Quyền truy cập đứng trước định dạng.** Kiểm danh tính, ownership và quyền hiển thị phía server. Vị trí riêng chỉ cho thành viên phiên hợp lệ qua resource có ACL; /connections giữ sự kiện invalidation không tọa độ. | GeoJSON không bảo vệ dữ liệu; client ẩn marker không thay thế kiểm quyền. |
| **Giữ nền tảng và chuyển từng phần.** Database giữ PostGIS GEOGRAPHY(...,4326), Goong tiếp tục routing/geocoding; chưa cần GeoServer/WFS. Giữ biểu diễn JSON để khôi phục trong khi chuyển. | Đây là thay đổi hợp đồng trao đổi, không cần migration hoặc thêm máy chủ GIS chỉ để dùng GeoJSON. |
| **Kiểm chứng trước khi bỏ tương thích.** Kiểm cả JSON/GeoJSON, web/mobile và simulator; tọa độ, visibility/ACL, reconnect, phân trang, tuyến thay thế và lỗi upstream. | Tránh sửa đúng cấu trúc nhưng làm hỏng chức năng; chỉ kết thúc hỗ trợ cũ khi các consumer đã được xác minh. |

Ví dụ một vị trí dịch vụ (minh họa):

```json
{
  "type": "Feature",
  "id": "service-123",
  "geometry": {
    "type": "Point",
    "coordinates": [106.7009, 10.7769]
  },
  "properties": {
    "entityType": "service",
    "name": "Dịch vụ minh họa"
  }
}
```

Nguồn chuẩn: [GeoJSON RFC7946](https://www.rfc-editor.org/rfc/rfc7946.html). Quy ước tên thuộc tính, URL, handshake và chuyển đổi tương thích là lựa chọn thiết kế của LOCA, không phải tất cả đều do RFC bắt buộc.

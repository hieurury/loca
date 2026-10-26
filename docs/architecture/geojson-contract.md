# Hợp đồng GeoJSON của LOCA

Ngày: 2026-10-24. Quyết định thiết kế cho Task149/P1; chưa triển khai API/event bên dưới. Content negotiation và payload GeoJSON là đích triển khai, chưa có trên API đang chạy. Tài liệu developer, không thay đổi nghiệp vụ sản phẩm.

Bản đọc nhanh: [quy tắc và lý do](geojson-rules.md).

## 1. Phạm vi và nguồn

Dữ liệu bản đồ dùng GeoJSON theo [RFC7946](https://www.rfc-editor.org/rfc/rfc7946.html). Giữ PostGIS GEOGRAPHY(...,4326), Goong và JSON nghiệp vụ. Không thêm GeoServer/WFS, schema, dependency hoặc chức năng vùng phục vụ. Quan hệ USER/Customer/Provider không đổi.

Nguồn khảo sát source tại thời điểm lập hợp đồng:

- [Controller dịch vụ](../../apps/api/src/services/services.controller.ts), [service](../../apps/api/src/services/services.service.ts), [DTO](../../apps/api/src/services/dto/services.dto.ts).
- [Map controller](../../apps/api/src/map/map.controller.ts), [proxy Goong](../../apps/api/src/map/map.service.ts).
- [Tracking gateway](../../apps/api/src/tracking/tracking.gateway.ts), [Redis Geo](../../apps/api/src/tracking/redis-geo.service.ts).
- [Connections controller](../../apps/api/src/service-requests/booking.controller.ts), [service](../../apps/api/src/service-requests/booking.service.ts), [gateway](../../apps/api/src/service-requests/booking.gateway.ts).
- [Web service client](../../apps/web/src/services/service.service.ts), [route client](../../apps/web/src/services/map.service.ts), [tracking client](../../apps/web/src/services/tracking.socket.ts), [connection panel](../../apps/web/src/ui/components/ServiceConnectionPanel.vue), [map](../../apps/web/src/ui/components/GoongMap.vue).
- [Mobile API](../../apps/mobile/lib/core/services/mobile_api_service.dart), [workspace API](../../apps/mobile/lib/features/workspace/workspace_api.dart), [workspace](../../apps/mobile/lib/features/workspace/mobile_workspace.dart).
- [Admin client](../../apps/admin/src/services/api.ts), [service detail](../../apps/admin/src/pages/services/ServiceDetailPage.vue).
- [Service simulator](../../tools/simulator/simulate.js), [user simulator](../../tools/simulator/simulate-user.mjs).

Source có thay đổi chưa commit; đây là kiểm kê tĩnh, không chứng nhận runtime. Trước mỗi phần triển khai phải rà lại producer/consumer, nhất là mobile Task148 đang làm.

## 2. Ma trận giao tiếp hiện tại và hướng chuyển

| Luồng hiện tại | Producer → consumer đã thấy | Cấu trúc/đơn vị hiện tại | Quyết định |
| --- | --- | --- | --- |
| GET /services/nearby | ServicesService → Web service client, MobileApiService | items/count/center{lat,lng}/radiusKm; item latitude/longitude; distanceMeters/distanceKm | P3 thêm biểu diễn collection GeoJSON qua Accept; giữ query cũ radius theo km |
| GET /services/search | ServicesService → Web service client | items/total/page/limit/totalPages, tọa độ named fields | P3 collection có metadata phân trang |
| GET /services/:id và /services/my | ServicesService → Web detail/profile, owner/mobile theo đường gọi hiện hành | JSON dịch vụ, có thể có tọa độ | Giữ nghiệp vụ; thêm biểu diễn địa lý detail qua Accept. /my không chuyển toàn bộ |
| POST/PATCH /services và PATCH /services/:id/presence | Web đăng ký/owner, mobile workspace, simulator → API | latitude/longitude; accuracyM, bearing, speedKmH khi có | Giữ command JSON; P2 kiểm tra/adapter, không bắt gửi Feature |
| /tracking subscribe:area → area:initial_live_services | Web tracking → gateway/Redis → Web | lat/lng/radiusKm → items latitude/longitude và meta string | P4 thương lượng định dạng trong namespace /tracking |
| /tracking driver:ping_location, service:moved | Client legacy → gateway/Redis; presence service cũng phát → Web HomePage | serviceId/lat/lng/bearing/speedKmH/updatedAt epoch ms | Client chọn GeoJSON nhận/đẩy Feature có kiểm quyền; không thay Redis storage mặc định |
| /tracking service:status_changed | API → Web | trạng thái, không hình học | Giữ JSON, không ép thành GeoJSON |
| GET /connections; GET /connections/:id/positions | BookingService → Web panel/HomePage, mobile workspace qua snapshot | request.pickup/destination{lat,lng}; positions[requestId][actorId]={point,at}; ms | Giữ snapshot JSON; P4 thêm biểu diễn GeoJSON cho resource vị trí hiện có |
| POST /connections/commands | Web/mobile/user simulator → domain | pickup/destination/point{lat,lng}, command type, requestId | Giữ JSON command/idempotency và ACL |
| /connections connections:changed | gateway → client refresh | {refresh:true}, không có vị trí | Giữ invalidation, không nhúng tọa độ |
| GET /directions | Goong proxy → Web, mobile, service simulator | origin/destination chuỗi lat,lng; routes/legs/steps/overview_polyline | P5 thêm route collection; upstream và endpoint cũ giữ nguyên |
| /geocode/forward, /geocode/reverse, /places/autocomplete, /places/detail | Goong proxy → Web/mobile luồng tìm địa chỉ | named coordinates hoặc Goong geometry.location.lat/lng; địa chỉ/gợi ý | Giữ JSON/adapter tại biên; không đổi toàn bộ kết quả thành Feature |
| Admin service detail/list | Admin API → admin client/detail | named coordinates, liên kết Google Maps lat,lng | Giữ hợp đồng quản trị, không chuyển sang collection công khai |
| Lớp map và GPS thiết bị | Web GeoJSON source; mobile LatLng/annotations → renderer | Web [lng,lat], Flutter LatLng(lat,lng) | Adapter tại biên, không thay SDK native hoặc camera model |

Công cụ nghiệm thu trong tools/acceptance và tests là consumer hồi quy: tìm lại các tham chiếu endpoint/event khi triển khai; không sửa hàng loạt theo tên trường. Chưa kiểm kê client ngoài repository.

## 3. Quy ước hình học

- Profile LOCA dùng tọa độ 2D WGS84 [longitude, latitude], độ thập phân, số hữu hạn; longitude [-180,180], latitude [-90,90]. Không thêm crs; không dùng EPSG3857 làm tọa độ trao đổi.
- Point.coordinates đúng hai số theo profile này. Không dùng [0,0] hoặc vị trí mặc định để thay tọa độ thiếu; [0,0] tự nó vẫn là tọa độ hợp lệ.
- LineString có ít nhất hai vị trí. Polygon nếu dùng: mỗi vòng ít nhất4vị trí và đóng vòng, outer ngược chiều kim đồng hồ, holes theo chiều kim đồng hồ. Đây là quy tắc producer; xử lý legacy khác hướng theo tương thích RFC, không tự loại dữ liệu chỉ vì hướng vòng.
- Feature luôn có type, geometry và properties; properties là object trong profile LOCA. GeoJSON nói chung cũng cho phép properties:null.
- Feature detail có thể geometry:null khi dữ liệu không có vị trí, tuyệt đối không dùng null để vượt qua kiểm quyền. Collection bản đồ bỏ item không có geometry hợp lệ. Forbidden/not-found theo chính sách hiện hành, không trả Feature chứa thuộc tính riêng thay cho lỗi.
- Collection rỗng là features:[], không null. Không phát LineString rỗng hoặc1điểm để báo không có tuyến. bbox tùy chọn, chỉ tính từ dữ liệu được phép, thứ tự [west,south,east,north]; không thêm khi chưa xử lý đúng qua kinh tuyến180.

## 4. Feature và thuộc tính

Feature.id là string ổn định trong phạm vi resource. Service dùng UUID dịch vụ hiện có. Trong collection riêng phiên kết nối dùng id ghép requestId:actorId (chỉ người có quyền nhận); pickup/destination dùng requestId:pickup hoặc requestId:destination. Route dùng routeIndex trong kết quả, không coi là định danh bền qua lần tính lại.

| Nhóm | Thuộc tính profile | Quy tắc |
| --- | --- | --- |
| Service | entityType=service, name, locationType, isLiveLocation, operatingStatus | Trạng thái giữ giá trị server hiện hành, không đổi enum nghiệp vụ |
| Service bổ sung | description, avatarUrl, backgroundUrl, phone, website, address, serviceTypeId, serviceTypeSlug, categoryId, categoryName, categorySlug, distanceMeters, approvalStatus, isActive | Chỉ các trường hiện được phép công khai và có nguồn; adapter ánh xạ coverImageUrl/backgroundUrl rõ ràng, không lấy nguyên row DB |
| Động học tùy chọn | accuracyMeters, bearingDegrees, speedMetersPerSecond, recordedAt, receivedAt | Chỉ khi có dữ liệu thật. accuracy>=0, bearing [0,360), speed>=0; speedKmH/3.6 khi nguồn là km/h |
| Private position | entityType=connection-position, requestId, actorId, receivedAt | ACL phiên bắt buộc; không đưa vào collection dịch vụ công khai |
| Pickup/destination | entityType=pickup hoặc destination, requestId | Chỉ biểu diễn từ dữ liệu nghiệp vụ đã được phép nhận |
| Route | entityType=route, routeIndex, vehicle, distanceMeters, durationSeconds, legs | Bảo toàn alternatives và hướng dẫn cần dùng, không chỉ tuyến đầu |

Không bắt buộc mọi field tùy chọn; bỏ field không biết, không bịa giá trị0 hay thời gian hiện tại. Trong phản hồi bổ sung cho owner, dữ liệu cấu hình/capacity vẫn nằm ở JSON nghiệp vụ, không đưa vào public properties. UI cần trường ngoài allowlist phải đối chiếu hợp đồng hiện tại và bổ sung tài liệu trước sửa client.

receivedAt là thời gian server nhận/lưu mẫu (ISO8601 UTC Z); recordedAt là thời gian thiết bị đo khi có bằng chứng nguồn. updatedAt Redis là server Date.now(), ánh xạ receivedAt, không giả thành recordedAt. private position.at hiện là mốc server, cũng ánh xạ receivedAt. Không thay ngưỡng freshness: private positions hiện lọc30giây; Redis meta TTL90giây không được coi là cam kết freshness mọi luồng. Không tự làm tròn tọa độ để suy diễn độ chính xác GPS.

Route legs là mảng thuộc tính JSON: distanceMeters/durationSeconds và steps; mỗi step giữ instruction (text xử lý an toàn khi render), maneuver khi có, distanceMeters/durationSeconds, geometry LineString khi giải mã hợp lệ và start/end Point khi có nguồn. Không loại mất metadata mà Web/mobile đang dùng; P5 phải fixture đối chiếu từng trường upstream cần dùng trước cutover.

## 5. HTTP và tương thích

Dùng cùng resource URL, không thêm /v1, /v2 hoặc prefix /geo. REST và quản lý phiên bản là hai vấn đề khác nhau; trong phạm vi này không refactor toàn bộ endpoint nghiệp vụ hiện có.

| Resource hiện có | Biểu diễn khi chọn GeoJSON | Query/ACL |
| --- | --- | --- |
| GET /services/nearby | FeatureCollection<Point> | Giữ lat/lng/radius(km)/category/keyword/limit và lọc công khai |
| GET /services/search | FeatureCollection<Point> | Giữ q/category/lat/lng/page/limit/sortBy và semantics gốc |
| GET /services/:id | Feature<Point hoặc null> | Cùng điều kiện xác thực/visibility resource gốc |
| GET /connections/:id/positions | FeatureCollection<Point> | JWT ACTIVE + ACCEPTED + đúng thành viên, giữ bộ lọc30giây |
| GET /directions | FeatureCollection<LineString> | Giữ origin/destination lat,lng và vehicle; không cache chung tọa độ riêng |

Client chọn biểu diễn bằng Accept, không bằng query version hoặc URL mới:

```http
GET /services/nearby?lat=10.7769&lng=106.7009&radius=1
Accept: application/geo+json
```

- Accept:application/geo+json → Content-Type:application/geo+json, body là GeoJSON trực tiếp.
- Accept:application/json, không có Accept hoặc chỉ */* → JSON hiện tại (application/json), giữ tương thích client cũ.
- Khi Accept chứa nhiều media range: chọn loại được chấp nhận có q cao nhất theo mức cụ thể; q=0 bị loại. Nếu ngang ưu tiên, chọn JSON để giữ tương thích. Wildcard đơn thuần không tự kích hoạt GeoJSON. Không so sánh header bằng substring.
- Không có representation nào được chấp nhận → 406; Accept sai cú pháp → 400. Chỉ áp dụng negotiation trên các resource trong bảng, không ép endpoint khác hỗ trợ GeoJSON.
- Mọi phản hồi trên resource hỗ trợ hai định dạng phải có Vary:Accept (gộp, không ghi đè Vary có sẵn), kể cả lỗi/304 nếu có; ETag/cache key phải phân biệt representation.
- Lỗi giữ JSON lỗi/API status hiện hành và Content-Type thực tế; client phải kiểm status/content-type trước parse, không giả Feature cho lỗi. Không thay guard, rate limit, idempotency hoặc gọi Goong thêm chỉ để đổi định dạng.
- Auth/private response Cache-Control:no-store, không cache chung; Vary:Accept không thay thế kiểm quyền/cache isolation.
- Body command JSON giữ Content-Type:application/json. Accept chọn response, không mô tả body request.

Foreign member của FeatureCollection: metadata:{...}. Không thêm locaSchemaVersion để chọn API; RFC cho phép foreign members nhưng client GeoJSON chung không bắt buộc hiểu metadata.

- Nearby metadata: count = features.length, center là Point, radiusMeters=radiusKm*1000.
- Search metadata: page,limit,total,totalPages giữ nghĩa backend, count=features.length. Nếu có bản ghi không có geometry bị loại, total vẫn là tổng truy vấn và có omittedGeometryCount của trang; không âm thầm đổi tổng.
- Private metadata: requestId, count. Không gộp positions của nhiều request thành public stream.
- Directions metadata: count. Upstream không tuyến hợp lệ trả collection rỗng; timeout/429/lỗi giữ lỗi, không giả tuyến. Route thuộc tính hợp lệ nhưng geometry hỏng không được vẽ; ghi nhận lỗi/chẩn đoán không chứa secret.

## 6. Realtime không có phiên bản trong namespace

Giữ namespace /tracking. Socket.IO không phải HTTP REST: Accept của HTTP API không tự thương lượng payload socket. P4 bổ sung handshake auth.locationFormat với giá trị geojson hoặc json; đây là chọn định dạng, không phải xác thực. Thiếu field mặc định json; giá trị không hỗ trợ phải từ chối kết nối rõ lỗi. Xác thực/ownership được kiểm tra độc lập. Không thêm namespace hoặc event mang số phiên bản.

Server gán room nội bộ theo định dạng sau khi kiểm tra quyền; client không được tự chọn room. Mỗi kết nối chỉ nhận một representation của mỗi mẫu, không broadcast cả JSON và GeoJSON tới toàn namespace. Đổi định dạng bằng kết nối lại và lấy snapshot mới; không tạo hai kết nối song song cho cùng luồng chỉ để nhận hai định dạng.

- subscribe:area: client json giữ lat/lng/radiusKm; client geojson dùng center là Point và radiusMeters. Ack vẫn JSON status/lỗi.
- area:initial_live_services và service:moved giữ tên event. Kết nối json giữ payload cũ; geojson nhận FeatureCollection và Feature<Point> theo hợp đồng tương ứng.
- service:removed phát JSON {id,reason} khi mất quyền hiển thị/khả dụng theo điều kiện hiện hành; không gửi tọa độ cuối để báo xóa. Status event giữ JSON không hình học.
- driver:ping_location nếu còn cần: json giữ payload cũ, geojson nhận Feature<Point>; cả hai đều phải kiểm người gửi sở hữu dịch vụ và đủ quyền vận hành. Client không được tự cấp receivedAt. PATCH presence tiếp tục JSON và cập nhật qua adapter.
- Vị trí riêng không phát qua namespace công khai. /connections giữ invalidation; đọc /connections/:id/positions bằng Accept khi cần GeoJSON. Không thêm private socket chỉ để đổi định dạng.

Rủi ro nguồn hiện tại: TrackingGateway phát service:moved ra toàn namespace và đường ping mới kiểm serviceId ở gateway, không thấy kiểm danh tính/ownership tại đây. Source presence còn gọi cả Redis publish và broadcast trực tiếp, có nguy cơ trùng mẫu. P4 phải truy vết/kiểm thử ACL, chống trùng và tắt/chặn đường phát không được phép trước enable stream mới. Không tuyên bố luồng hiện tại đã an toàn từ việc frontend lọc marker. Đây là điểm chặn nghiệm thu P4, không chặn P2 helper hoặc P3 HTTP vốn có kiểm tra riêng.

## 7. Ví dụ dữ liệu trao đổi

```json
{"type":"FeatureCollection","metadata":{"count":1,"center":{"type":"Point","coordinates":[106.7009,10.7769]},"radiusMeters":1000},"features":[{"type":"Feature","id":"service-123","geometry":{"type":"Point","coordinates":[106.701,10.777]},"properties":{"entityType":"service","name":"Dịch vụ minh họa","locationType":"mobile","isLiveLocation":true,"operatingStatus":"AVAILABLE","distanceMeters":250,"receivedAt":"2026-10-24T01:30:00Z"}}]}
```

```json
{"type":"FeatureCollection","metadata":{"count":1},"features":[{"type":"Feature","id":"route-0","geometry":{"type":"LineString","coordinates":[[106.7009,10.7769],[106.701,10.777]]},"properties":{"entityType":"route","routeIndex":0,"vehicle":"bike","distanceMeters":250,"durationSeconds":60,"legs":[]}}]}
```

ID và số liệu là minh họa, không xác nhận dịch vụ/tuyến thực. Payload JSON query/command chưa chuyển vẫn là JSON, không gọi là GeoJSON chỉ vì chứa tọa độ.

## 8. Trình tự chuyển và kiểm chứng

P2 helper/validation trước; P3 negotiation HTTP rồi adapter Web/Mobile; P4 realtime/ACL; P5 route; P6 nghiệm thu. Giữ biểu diễn JSON mặc định và tên endpoint/event trong suốt chuyển đổi. Không tự đặt ngày xóa legacy hoặc triển khai production.

Test bắt buộc theo phần: vị trí0 hợp lệ, missing/nonfinite/out-of-range, đảo trục qua adapter, không có geometry, tập rỗng, LineString1điểm; metadata pagination; visibility; ACL private/expiry/cancel; trùng/đến trễ/reconnect; route alternatives/steps/429. Test hồi quy JSON/GeoJSON trên cùng URL, Accept nhiều q/wildcard/q=0/406/400, Vary/cache isolation, handshake mặc định/sai giá trị và không phát chéo định dạng; kiểm tra HTTP và UI adapter, Flutter LatLng đúng thứ tự. Kiểm tra quota trước nghiệm thu route thật, ghi rõ fixture và GPS mô phỏng.

Khôi phục: giữ biểu diễn JSON hiện tại, chuyển Accept về application/json và handshake socket về json bằng diff riêng từng phần; không reset/clean hoặc đè sửa đổi khác. Nếu phát hiện đường legacy lộ dữ liệu, khôi phục định dạng không được khôi phục lỗ hổng; phải giữ chặn quyền. Không có migration dự kiến.

P1 hoàn tất ở mức hợp đồng/source mapping; chưa chạy runtime/kiểm thử an toàn. Không có xung đột nghiệp vụ sản phẩm được xác định trong phạm vi đổi biểu diễn này. Route steps/source metadata phải đối chiếu lại ở P5, không coi ví dụ là bằng chứng runtime.

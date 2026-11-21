# Hợp đồng API kết nối địa phương

Task157, ngày 2026-10-29. Source bổ sung tại `apps/api/src/connections`; route khác với `/connections` của ride-hailing hiện có. Tài liệu này mô tả source và schema chuẩn bị, không xác nhận đã rollout database.

## Ranh giới và cấu hình

Mọi endpoint cần bearer token qua JwtAuthGuard và tài khoản ACTIVE, chưa xóa. Không nhận actorId hoặc quyền admin từ body. Module không tạo bảng lúc startup. `GET /service-connections/capabilities` trả `schemaReady:false` khi các bảng mới chưa đủ; các thao tác cần persistence trả503. Không fallback lưu RAM hoặc báo thành công giả.

Migration additive: `apps/api/src/database/migrations/20261029_connection_workflows.sql`. Phải review/được phép trước khi apply. Tạo schema `connection_workflows`, năm bảng `sessions/events/commands/positions/reports`. Không thêm module grant, không chỉnh services/profile/taxonomy cũ. Dịch vụ muốn dùng đặt trước/lấy hộ cần đã được loại cấp `order_food`/`delivery`, module active và owner chủ động bật trong `service_module_configs`. Không bật module từ menu hay nội dung hồ sơ.

Eligibility được kiểm tra tại tạo request trực tiếp, nhận request hoặc chọn offer: dịch vụ/tài khoản/category/type hoạt động, không đình chỉ hiệu lực, published profile APPROVED và thuộc đúng dịch vụ, type-module được cấp, service opt-in. Phiên đã nhận vẫn giữ lịch sử để xử lý tiếp, không tự hủy vì đổi cấu hình.

## Đọc và cấu hình

| Method/path (prefix `/service-connections`) | Kết quả/quyền |
|---|---|
| GET `/capabilities` | `{schemaReady,kinds:["PREORDER","COLLECTION"]}` |
| GET `/services` | `{services:[{id,name,ownerId,modules,enabledModules}]}`; tối đa500 dịch vụ hợp lệ |
| POST `/services/:id/modules` | Owner cập nhật `{moduleCode:"order_food"|"delivery",isEnabled:boolean}`; không tự cấp type grant |
| GET `/mine` | `{sessions,reports}`; tối đa100 bản gần nhất mỗi nhóm, đúng thành viên/quyền |
| GET `/discovery` | COLLECTION công khai đang PENDING; chỉ owner có dịch vụ delivery hợp lệ, tối đa100 |
| GET `/:id` | `{session,events}`; thành viên hoặc quản trị. Courier đủ quyền xem request public trước offer chỉ nhận projection công khai |
| GET `/reports/mine` | `{reports}` đúng reporter/subject |
| GET `/admin/reports` | `{reports}` chỉ ADMIN, tối đa100 |

Mọi POST nghiệp vụ (trừ telemetry vị trí/stop) cần header `idempotency-key`: 8–120 ký tự chữ/số/`_.:-`. Giữ nguyên key và payload khi retry do mất mạng. Cùng actor/key + payload trả kết quả cũ; khác payload trả409. Khóa chỉ serialize actor/key giống nhau, không dùng khóa toàn cục. Row lock mỗi session/report và `expectedVersion` ngăn hai thay đổi dựa trên cùng version được chấp nhận.

## Lệnh và payload

POST `/commands`, body trực tiếp là command, không bọc trong `{command:...}`. Chỉ nhận các trường whitelist. UUID dưới đây là ví dụ, cần thay bằng fixture được phép; không dùng dữ liệu thật trong nghiệm thu tự động.

### Đặt trước nhẹ

```json
{
  "type": "createPreorder",
  "serviceId": "11111111-1111-4111-8111-111111111111",
  "items": [{"name": "Bánh Flan trứng", "quantity": 2}],
  "readyAt": "2026-11-01T10:30:00+07:00",
  "note": "Mong nhận sau khoảng 30 phút; giá trao đổi trực tiếp"
}
```

`readyAt` phải ở tương lai; 1–50 dòng, tên tối đa200ký tự, quantity nguyên1–100000 là số lượng mong muốn, không phải tồn kho. Note tùy chọn tối đa2000ký tự; bỏ field khi rỗng. Không nhận GPS, thanh toán, tiền cọc hay giá bắt buộc.

Session có `{id,kind,customerId,serviceId,providerId,status,version,details,offers,createdAt,updatedAt}`. `providerId` là owner được gắn tại lúc tạo/chọn dịch vụ, không tự chuyển lịch sử nếu dịch vụ đổi owner.

Các lệnh tiếp theo:

```json
{"type":"accept","sessionId":"22222222-2222-4222-8222-222222222222","expectedVersion":1}
```

- Owner: `accept`, `reject` (bắt buộc `reason`), `ready` sau ACCEPTED.
- Thành viên: `cancel`; sau PENDING cần `reason`.
- PREORDER: PENDING→ACCEPTED→READY; hoặc REJECTED/CANCELLED. READY kết thúc chờ chuẩn bị, không biểu thị đã nhận hoặc trả tiền. Không có bước xác nhận nhận hàng bắt buộc, inventory hoặc kênh GPS.
- Lệnh trả session projection theo người gọi; không thay đổi nghĩa COMPLETED của ride.

### Lấy–giao hộ độc lập

```json
{
  "type":"createCollection",
  "summary":"Cần lấy 2 bánh flan, có thể cần ứng tiền",
  "pickup":{"lat":10.03,"lng":105.77},
  "dropoff":{"lat":10.05,"lng":105.79},
  "terms":"Địa điểm chính xác, tiền ứng và phí do hai bên thống nhất trước nhận việc"
}
```

- `summary` bắt buộc, tối đa200ký tự, chủ động công khai: không nhập địa chỉ chi tiết, điện thoại hoặc thông tin riêng.
- `terms` bắt buộc, tối đa2000ký tự, riêng tư; không được đưa vào discovery.
- Có `serviceId` là Direct; bỏ `serviceId` là Public. `linkedPreorderId` tùy chọn, phải là PREORDER của chính khách. Không tự tạo request khi quán READY và không tự hủy đặt trước khi hủy lấy hộ.
- Public view chỉ có summary, hai khu vực tọa độ làm tròn0.01độ, status/version/time và đề nghị của chính người xem; không có customerId, exact points, linked preorder, terms riêng hoặc offer cạnh tranh.
- Các tọa độ làm tròn chỉ là mô tả khu vực, không phải bảo đảm ẩn danh tuyệt đối trong vùng thưa dân.

Các lệnh đều có sessionId/expectedVersion:

| Lệnh | Trường bổ sung | Quyền/ý nghĩa |
|---|---|---|
| `editCollection` | `summary,terms,pickup,dropoff`; tùy chọn `pickupAddress,dropoffAddress,estimate` | Chỉ khách sửa COLLECTION public PENDING chưa gắn service/provider và còn hạn; giữ ID/createdAt/expiresAt, kiểm tra expectedVersion, vô hiệu hóa đề nghị PENDING cũ |
| `accept` | Không | Provider Direct chấp nhận nội dung đã gửi |
| `reject` | `reason` | Provider Direct từ chối |
| `offer` | `serviceId,terms` | Courier owner được cấp/bật delivery; một offer pending mỗi owner |
| `withdrawOffer` | `offerId` | Chỉ tác giả rút offer PENDING của mình khi public request vẫn chờ; giữ offer khác và trạng thái request |
| `selectOffer` | `offerId` | Khách chọn một offer; kiểm tra lại eligibility, snapshot acceptedTerms và invalidate offer khác |
| `pickedUp` | Không | Provider đã nhận ghi nhận đã lấy |
| `delivered` | Không | Provider báo đã giao sau PICKED_UP |
| `confirmReceived` | Không | Khách xác nhận sau DELIVERED, chuyển COMPLETED |
| `cancel` | `reason` sau PENDING | Thành viên hủy; sau PICKED_UP/DELIVERED chuyển NEEDS_RESOLUTION |
| `resolve` | `reason` | Thành viên ghi vấn đề sau PICKED_UP/DELIVERED, chuyển NEEDS_RESOLUTION; tên lệnh này không có nghĩa giải quyết xong |

Không tự đóng thành công do hết thời gian hay mất mạng. NEEDS_RESOLUTION là kết quả cần trao đổi/xem xét, chưa có thao tác reopen/tự động bồi thường. Quy trình là kết nối có mốc xác nhận, không phải quản lý dòng tiền. AcceptedTerms không xác minh thanh toán hoặc bảo đảm trách nhiệm tài chính.

### Trao đổi riêng trong phiên

POST `/commands` với `{type:"message",sessionId,expectedVersion,text}`. Text bắt buộc, tối đa2000ký tự. Chỉ khách/provider đã gắn với phiên được gửi, không phải courier đang dự tuyển hoặc quản trị đứng ngoài phiên. Message được ghi vào event log, tăng version/time, giữ nguyên status và acceptedTerms. Có thể trao đổi sau READY hoặc trạng thái kết thúc để liên hệ/làm rõ, nhưng không mở lại tracking hoặc nghĩa vụ vận hành. Mất mạng retry cùng idempotency-key không tạo tin trùng. Không tự phân tích tin nhắn thành giá đã chốt hoặc thanh toán. Client hiển thị text thuần, không render HTML người dùng.

Message event chỉ đọc bởi thành viên/quản trị có quyền xem phiên; projection public/courier không được chọn không trả event log. Client cần tải lại detail/poll để nhận trao đổi; chưa có websocket mới.

### Chia sẻ vị trí tùy chọn

- POST `/:id/position` body `{lat,lng}`: chỉ provider đã được chọn của COLLECTION ở ACCEPTED/PICKED_UP/DELIVERED được đăng vị trí chính mình. Cần người dùng chủ động bật phía client; endpoint không xin GPS hoặc bật theo dõi tự động.
- GET `/:id/positions` chỉ khách/provider của phiên. Trả `{positions:[{actorId,lat,lng,updatedAt}]}`, chỉ bản cập nhật trong30giây gần nhất.
- POST `/:id/stop-position` xóa vị trí provider ngay.
- READY/REJECTED/CANCELLED/COMPLETED/NEEDS_RESOLUTION xóa vị trí trong cùng transaction cập nhật trạng thái. Bảng chỉ giữ vị trí hiện hành, không lưu tuyến. TTL đọc không phải background xóa sau30giây; cần chính sách retention trước production.
- Không hỗ trợ GPS khách trong module này. Mất cập nhật vị trí không tự hủy hoặc suy vi phạm.

## Báo cáo, giải trình, kháng cáo

POST `/reports`:

```json
{
  "sessionId":"22222222-2222-4222-8222-222222222222",
  "subjectId":"33333333-3333-4333-8333-333333333333",
  "statement":"Mô tả sự việc cụ thể và điều đã thỏa thuận",
  "evidence":["Mô tả hoặc liên kết chứng cứ do người báo chủ động cung cấp"]
}
```

Chỉ thành viên báo đối tác trong cùng session; không tự báo mình. Statement tối đa5000ký tự; tối đa10 mục evidence, mỗi mục2000ký tự. Nội dung/liên kết là dữ liệu chưa xác minh, không tải URL hay mở file tự động phía server. Chưa có upload chứng cứ riêng, phân phối signed URL hoặc lưu hồ sơ ngân hàng.

POST `/reports/:id/actions`:

```json
{"type":"respond","expectedVersion":1,"statement":"Nội dung giải trình"}
```

- `respond`: reporter/subject ở OPEN/APPEALED.
- `decide`: ADMIN không phải một bên của báo cáo, ở OPEN. Cần statement và outcome `SUBSTANTIATED|UNSUBSTANTIATED|INSUFFICIENT_EVIDENCE`; chuyển DECIDED.
- `appeal`: reporter/subject ở DECIDED, có statement; chuyển APPEALED.
- `reviewAppeal`: ADMIN không có xung đột thành viên, ở APPEALED; statement/outcome, chuyển CLOSED. Không bắt buộc quản trị thứ hai trong phiên bản này.

Giữ lịch sử diễn giải/quyết định theo actor/time; không phát lệnh khóa tài khoản hoặc trừ điểm từ báo cáo/kết quả. Không tự coi người báo vu khống khi cáo buộc không được chứng minh. Report hiện chỉ liên kết session mới, chưa có adapter legacy ride.

## Lỗi, concurrency và giới hạn

- 400: input/key sai; 401: chưa xác thực; 403: không đúng vai trò/quyền hoặc account không hoạt động; 404: không có session/service/report; 409: version/key/state không còn phù hợp hoặc tranh chấp lock; 503: persistence chưa sẵn sàng.
- Event log append-only qua API, theo version của phiên. Provider không đọc offer cạnh tranh qua event log; khách/admin được xem ngữ cảnh phiên. Không có API edit/delete lịch sử.
- SQL bảo vệ PK/FK, kind/status/version, JSON/column consistency và hình dạng cơ bản. Ownership, actor ACL, eligibility và chuyển trạng thái được kiểm tra ở application; các CHECK không thay thế các kiểm tra đó.
- Các endpoint list có giới hạn, chưa có cursor/pagination/radar chi tiết. Không có auto-expiry, edit offer, realtime gateway mới hoặc auto sanctions. UI cần refresh/poll; chưa coi đã có push notification.
- Chưa chứng minh race/rollback bằng PostgreSQL thật khi migration chưa được phép. Unit/security tests dùng SQL boundary mocks không thay bằng chứng runtime.

## Nghiệm thu sau khi được phép và khôi phục

`tools/connection-workflows-smoke.mjs` là API acceptance script cho môi trường local cách ly đã được chuẩn bị/được phép. Script không đọc `.env`, không đăng nhập/tạo user, không cấp quyền, không chạy SQL/migration và không in token. Chỉ lấy token test từ process vars, cần chỉ định URL và fixture service IDs. Script tạo các session/report tổng hợp và để lại chúng làm evidence; không xóa lịch sử. Xem `--help` trước; chưa chạy script đồng nghĩa chưa có bằng chứng API thật.

Trước rollout: review migration, kiểm tra schema/counters và lập backup/restore theo quy trình; giữ lại checksum dữ liệu cũ. Không copy credentials vào repo. Sau phép: apply đúng file SQL, API smoke/test race, frontend các vai trò rồi mới bật cho người dùng.

Khôi phục source: bỏ import/module/route mới bằng thay đổi Git có review, giữ migration/data đã thêm. Không tự DROP schema/tables hoặc xóa session thật. Nếu cần sửa schema đã áp dụng, tạo migration tiến về trước. Module grants cũ không bị thay bởi migration này; những cấu hình opt-in được người dùng bật trong runtime cần được ghi nhận riêng.

## Sơ đồ lưu trữ bổ sung

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : customer
    USERS o|--o{ SESSIONS : provider
    SERVICES o|--o{ SESSIONS : selected_service
    SESSIONS ||--|{ EVENTS : history
    SESSIONS ||--o{ POSITIONS : optional_current_position
    SESSIONS ||--o{ REPORTS : context
    USERS ||--o{ REPORTS : reporter
    USERS ||--o{ REPORTS : subject
    USERS ||--o{ COMMANDS : idempotency
```

SESSIONS chứa snapshot nội dung và offers trong JSONB, không có bảng đơn hàng/menu/tồn kho. EVENTS là log thao tác theo version; POSITIONS chỉ điểm provider hiện hành, không lịch sử hành trình. COMMANDS giữ kết quả thao tác theo actor/key để chống lặp; REPORTS giữ lịch sử giải trình/quyết định/kháng cáo trong snapshot có version. Các FK users/services dùng định danh hiện hữu. Liên kết đặt trước tùy chọn trong details được kiểm tra quyền ở application, chưa là FK riêng trong SQL. Sơ đồ này bổ sung kiến trúc developer; không thay sơ đồ StarUML baseline.


## Gia cố danh mục và hồ sơ (2026-10-30)

Đăng ký dịch vụ giữ khóa chia sẻ trên loại hình và danh mục trong transaction ghi hồ sơ chờ duyệt. Quản trị sửa loại hình/danh mục dùng khóa ghi trong transaction cùng kiểm tra tham chiếu và audit. Loại đã có dịch vụ (kể cả soft-delete) không đổi mã hoặc chuyển danh mục; tên hiển thị vẫn sửa được. Cần nghiệm thu cạnh tranh nhiều kết nối trước rollout; unit tests không chứng minh toàn bộ deadlock/race.

Migration `20261030_catalog_integrity.sql` bổ sung FK ghép `services(published_profile_id,id)` tới `service_profiles(id,service_id)` và FK mã module. Preflight dừng nếu có dữ liệu cũ sai, không sửa tự động; transaction rollback khi thất bại. Chỉ đã áp dụng trên database cách ly Task157. FK hồ sơ đảm bảo cùng dịch vụ; trạng thái APPROVED vẫn do kiểm tra nghiệp vụ kiểm soát.


Gia cố cuối Task158: tạo loại giữ khóa SHARE danh mục đích; chuyển loại cũng giữ SHARE danh mục đích. Xóa danh mục/loại giữ WRITE và kiểm tra tham chiếu (gồm service soft-delete) cùng transaction/audit. HTTP/PostgreSQL thực đã kiểm chứng ba lịch cạnh tranh, xem `docs/reviews/connection-followup-158/taxonomy-concurrency.json`. [Gói chuyển đổi và rollback](connection-rollout-158.md) là nguồn điều kiện rollout hiện hành; các ghi chú chưa có nghiệm thu phía trên thuộc giai đoạn chuẩn bị ban đầu.

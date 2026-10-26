# Nghiệm thu Service Request Web — Task 121

Ngày: 2026-10-20 (Asia/Ho_Chi_Minh). Branch feat/service-request, HEAD a2c84d7ccadfc660c4f5373f35555e90b7079faa, chưa commit.

## Kết luận hiện tại

Đã tích hợp vào source/app Web LOCA và chạy trên Backend thật với PostgreSQL/Redis kiểm thử cách ly. Chưa nghiệm thu môi trường đích/production: chưa áp dụng schema vào DB phát triển gốc, thiếu cấu hình Goong trong môi trường kiểm thử; GPS vật lý, tải lớn và mobile chưa được kiểm chứng. Không coi unit/build là bằng chứng toàn bộ tính năng đã sẵn sàng vận hành.

## Bằng chứng tự động

| Kiểm tra | Kết quả | Giới hạn |
|---|---|---|
| API unit |35/35 đạt, 4 file test|Gồm 17 test baseline và 18 test mới; không thay thế HTTP/UI|
| Web unit |14/14 đạt|Bộ HTML utility cũ, không phải booking UI E2E|
| API build |Đạt|Khôi phục mapping năm entity cũ khớp SQL, không chạy lại nghiệp vụ legacy|
| Web build |Đạt|Còn cảnh báo chunk Goong lớn, không tự refactor ngoài phạm vi|
| HTTP core |19/19 đạt|Guest/third account, direct/public, offer, hai xác nhận, giữ BUSY, GPS revoke, retry idempotency|
| HTTP cấu hình/GPS |24/24 đạt|Owner trong trần ADMIN, chặn vượt/tự cấp, hai booking đồng thời, chặn giảm dưới occupancy, rollback grant, policy validation, dừng vị trí, admin queue|
| HTTP chế tài |13/13 đạt|ADMIN xét duyệt, phạm vi booking, 900 giây, gỡ sớm; không chờ thực tế 15 phút|
| Deadline/concurrency/WS |10/10 đạt|Deadline fixture DB test, hai offer/chọn đồng thời, stale cancel, cancel-vs-confirm, WS không GPS|
| Readiness |Đạt trên DB test|19 bảng yêu cầu/policy tồn tại; transaction chỉ đọc; chưa chạy trên DB đích|
| Git diff --check |Đạt|Không commit/push/merge|

66 kiểm tra HTTP/WS là các kịch bản test, không là tỷ lệ coverage. Unit dùng clock truyền vào để kiểm tra đúng deadline; integration chủ động đổi deadline của fixture trong DB riêng, không sửa đồng hồ hệ thống.

## Bằng chứng UI hai phiên

- localhost:5180 và localhost:5181, hai tài khoản web-customer/web-provider khác nhau, token/storage độc lập theo origin. API dùng auth thật của dự án, không đăng nhập giả phía UI.
- Direct gửi/nhận/chấp thuận; hai actor di chuyển mô phỏng riêng; một xác nhận còn ACCEPTED, hai xác nhận COMPLETED; đóng vị trí và giữ BUSY.
- Provider chủ động ready mới có capacity để nhận tiếp.
- Public tạo request, gửi offer không booking, customer chọn mới ghép nối. Reload UI và restart Backend giữ booking; không tự hết hạn booking theo deadline tìm kiếm cũ.
- Lưu cấu hình owner qua UI được kiểm chứng; quyền grant/đổi policy/xét duyệt ADMIN kiểm chứng qua HTTP. Chưa gọi là toàn bộ admin UI E2E.
- Mở GoongMap khi môi trường thiếu cấu hình hiển thị lỗi phù hợp, phiên vẫn hoạt động. Chưa có bằng chứng tuyến Goong thật hoặc GPS thiết bị thật.
- Ảnh UI sau hoàn tất và vẫn BUSY: /tmp/loca-service-request-web.png (artifact máy hiện tại, không chứa token/password).

## Bảo toàn

So 378 file baseline non-env: không mất file; 8 file thay đổi được dự kiến: bốn file tích hợp Web (HomePage/router/MapTopNavbar/ServiceDetailBottomPanel), task CURRENT/INDEX/MASTER_TASK và service-requests.module.ts. Phần mới nằm trong service-requests, ConnectionsPage, ConnectionSessionMap, tools/acceptance, Task121 và tài liệu developer/review.
Các thay đổi người dùng có sẵn ở app.module.ts, database.module.ts, init.sql, skills, docs/ARCHITECTURE.md, TASK_12.md không bị ghi đè. Dependencies/lockfile, mobile/admin, product docs, backup không chỉnh sửa trong phần triển khai này.
MDJ SHA256 giữ nguyên: 6792fa2eca18f08e6020cc9b01944c72deb76cc2e2a5df9adbd081493cbfb3d3. Task lịch sử giữ nguyên, Task121 bổ sung vào tổng hợp/chỉ mục.

## Ghi nhận vận hành

Một lần lỗi quyền Docker làm Node in đối số có credential tự sinh của môi trường test vào tool output. Đã sửa helper để lỗi chỉ trả thông báo cố định, không in args. Không đọc/in .env hoặc credential database gốc; không tự rotate secret.

## Quyết định và điểm dừng

- Người dùng đã duyệt owner đặt capacity trong trần ADMIN cấp; server và giao diện áp dụng, không tự cấp trần mặc định cho dịch vụ mới.
- Script schema additive có transaction/advisory lock, giữ toàn bộ bảng legacy; startup app không tự migration. Phê duyệt và phương án backup/restore cần trước DB hiện có theo AGENTS.md. Chi tiết ở ../architecture/service-request-implementation.md.
- Đã gửi trao đổi tới chat Review tài liệu LOCA. Connector chỉ trả chatgpt-content-reference; chưa thể đọc phản biện mới. Phản biện người dùng đã chuyển bằng văn bản được áp dụng; không coi các phản hồi chưa đọc được là review đạt.
- Kho ban đầu dùng JSONB và lock chung cho lát cắt. Chưa đạt tiêu chí scale production: cần benchmark, phân trang/lưu trữ lịch sử và chiến lược khóa theo tài nguyên trước khi tăng tải.
- Estimate trước ghép nối/lưu estimate booking và toàn bộ chức năng đánh giá dịch vụ chưa được nghiệm thu trong lát cắt này; không tự tuyên bố đủ toàn bộ yêu cầu sản phẩm chỉ vì luồng ghép nối đạt.
- Chưa deploy, chưa commit/push/merge; giữ Task121 Đang làm cho đến nghiệm thu đích.

## Cập nhật sau phê duyệt DB và Goong — 2026-10-20

Phần này thay thế các điểm chờ phê duyệt/schema/Goong trong báo cáo baseline phía trên.

- Người dùng đã cho phép áp dụng schema vào DB phát triển sau preflight/backup, và dùng Goong qua runtime hiện có. Không cấp quyền deploy production/commit/push/merge.
- Preflight loca-postgres/loca_db: PostgreSQL16.4, PostGIS; 19 bảng public, chưa có booking và service_module_configs; không thiếu cột bắt buộc khác. Không có client dev đang hoạt động trước backup.
- Backup toàn DB bằng pg_dump custom format, mã hóa AES-256-GCM; không lưu plaintext dump vào repository. Thư mục mới ngoài repo: /home/hieurury/.local/share/loca-db-backups/20261020T143010171Z. Key mode600 nằm riêng ở thư mục loca-backup-keys, đường dẫn ghi trong manifest bảo vệ. Không in key/token/password và không mở .env.
- Đã giải mã file đã lưu và pg_restore vào DB riêng loca_restore_task121_1792506610418; đối chiếu số dòng/digest toàn bộ19 bảng public khớp. DB khôi phục được giữ lại, không tự cleanup.
- Thử SQL additive trên DB khôi phục trước rồi áp dụng loca_db trong transaction. Có12 bảng booking và service_module_configs mới; nội dung19 bảng cũ giữ nguyên cả sau khi API thực khởi động. Receipt /tmp/loca-task121-dev-rollout.json. Không chuyển request legacy hoặc tự tạo fixture trong DB dev.
- Công cụ tương ứng: tools/acceptance/backup-dev.mjs, rollout-dev.mjs và verify-dev.mjs. Không chạy lại rollout một cách mù quáng: backup/receipt gắn thời điểm ban đầu, kiểm tra clients và fingerprint là điểm dừng khi dữ liệu phát triển đã đổi.
- API dev thực3000/Web5173 chạy với simulation tắt. Hai phiên nghiệm thu5180/5181 tiếp tục dùngAPI3100/DB+Redisriêng. API test chỉ proxy /map,/directions qua API runtime loopback đã cho phép; không sao chép Goong key. HTTP ping/map/directions đạt200 ở cả hai API; tuyến kiểm tra1045m/198s.
- UI Goong đã xác minh bản đồ đường phố, tuyến và ETA977m/3phút trong phiên a6de1a29. Đã sửa2 lỗi thực tế tại ConnectionSessionMap: snapshotpoll không còn xóa tuyến khi tọa độ không đổi; override min-height tại nơi dùng để canvas384px khớp khung thay vì900px. Chờ map load trước tìm đường.
- Kết quả async không vẽ lại sau unmount/mất nguồn vị trí hoặc thay đổi danh sách actor đang chia sẻ. Khi vị trí thay đổi, báo cần cập nhật tuyến; khi sharing bị thu hồi/hết freshness, xóa tuyến. Không tự biến dự kiến đường đi thành xác nhận gặp nhau.
- Hai xác nhận kết thúc phiên trên cả2 UI, bản đồ/vị trí riêng đóng và provider vẫn BUSY0/1. Ảnh đã kiểm tra: /tmp/loca-goong-route-verified.png.
- Thêm3 test Vue regression thật cho lifecycle component, dùng custom renderer và mockmap/network, không thêm dependency. Tổng Web17/17 (14HTML+3component), API35/35; 66HTTP/WS hồi quy đạt; Web build đạt. Test component không thay thế kiểm tra WebGL/bản đồ thật đã làm trên trình duyệt.
- Chưa kiểm thử GPS vật lý/mobile/tảiproduction. Chưa dùng thông tin đăng nhập tài khoản thật để thực hiện booking trênDBdev: cần ADMIN cấp trần SERVICE và owner bật tiếp nhận theo luồng cấu hình; không giả mạo token hoặc thay mật khẩu người dùng. Estimate lưu vào booking/trước ghép nối và đánh giá dịch vụ vẫn chưa nằm trong bằng chứng nghiệm thu này.

### Điểm chờ nghiệm thu tài khoản thật

Đã mở http://localhost:5173/connections (khách) và http://localhost:5174/connections (chủ dịch vụ), cùng API phát triển 3000. Hai trang yêu cầu đăng nhập, không nạp tọa độ mô phỏng mặc định. Chờ người dùng tự đăng nhập và chọn dịch vụ phù hợp; không giả mạo token, không đổi credential hoặc tự tạo fixture trong DB dev. Nghiệm thu cách ly 5180/5181 giữ nguyên.

### Tiếp tục nghiệm thu DB dev — 2026-10-21

- Khởi động lại API3000 và Web5173/5174, thêm trang ADMIN5175; đăng nhập hai tài khoản nghiệm thu đã được phép, không tạo trùng hoặc thay credential.
- Tạo dịch vụ “LOCA NGHIỆM THU — Taxi Task 121” qua API owner: 068befc6-0794-4797-bab4-0610b9b50525, PENDING, chưa cấp trần/capacity. Phát hiện lỗi PostgreSQL42P08 ở profile INSERT; ép kiểu double precision hai tham số tọa độ, giữ nguyên WKT/null và schema. Không kích hoạt legacy.
- Cấu hình Web hiển thị kiểm duyệt, liên kết đăng ký dịch vụ và nút duyệt dành riêng ADMIN qua endpoint hiện có. Không tự duyệt bằng SQL hoặc nâng quyền USER.
- 35 test API và build API/Web đạt sau sửa; 17 test Web và diff check đạt. dev-accounts-smoke.mjs đạt9/9 gồm quyền owner/customer, ngăn tự duyệt/tự cấp trần, Public Request và hủy trước ghép nối. profile-sql-check.mjs PREPARE câu INSERT thực trong transaction READ ONLY trên PostgreSQL test: đạt, không ghi dòng nào. Không coi các kiểm tra này là nghiệm thu booking DB dev đầy đủ.
- Chờ người dùng đăng nhập ADMIN tại localhost:5175/login để duyệt đúng dịch vụ test/cấp trần1; sau đó owner cấu hình1 và tiếp tục Direct/Public hai phiên. Không gửi mật khẩu qua chat. Estimate trước ghép nối/lưu booking, đánh giá dịch vụ, mobile/GPS thật và tải vẫn chưa có bằng chứng đầy đủ.
- Tmp phiên trước đã mất; giữ backup mã hóa ngoài repo và receipt dịch vụ trong thư mục tài khoản riêng. Không chạy lại migration/rollout. Task121 vẫn Đang làm.

### ADMIN nghiệm thu được phê duyệt và kiểm tra DB dev

- Người dùng chấp thuận tạo ADMIN riêng cho DB phát triển. Đăng ký tài khoản mới qua auth, cấp ADMIN chỉ đúng ID/email mới và xác minh login/logout; không thay quyền tài khoản có sẵn. Credential mode600 tại thư mục loca-acceptance-accounts/20261020T150044301Z ngoài repo, không ghi vào log.
- ADMIN dùng API quản trị hiện có duyệt riêng service068befc6-0794-4797-bab4-0610b9b50525, cấp capacity/trần1; owner cấu hình trong trần và bật tiếp nhận. Không bypass approval trong runtime.
- tools/acceptance/dev-booking-smoke.mjs đạt21/21 trên DB dev: hai login độc lập; owner config; Direct; concurrent accept đúng một winner; một xác nhận giữACCEPTED/hai xác nhậnCOMPLETED; vị trí bị thu hồi; capacity không tự trả sauCOMPLETED; ready chủ động; Public/offer chưa booking/chọn offer/idempotency/chặn chọn trùng/hủy/thu hồi vị trí. Không gửi GPS giả dưới sourceGPS. Các request test mới được giữ làm bằng chứng; không xóa dữ liệu cũ hoặc tự phạt.
- Vẫn cần nghiệm thu UI/GPS và rà estimate trước ghép nối/lưu booking, đánh giá dịch vụ, mobile/tải. Task121 chưa hoàn tất; không commit/push/merge/deploy.

### Nghiệm thu UI DB dev sau đăng nhập ba phiên — 2026-10-21

- Phiên thực tế: owner5173, customer5175, apps/admin5174; xác minh email/role trên UI, không ép người dùng đăng nhập lại.
- Direct b7b318b7: gửi điểm đón tổng hợp10.0305/105.7705; owner thấy yêu cầu và tiếp nhận; cả hai UI đồng bộACCEPTED; capacity0/1. Khách xác nhận vẫnACCEPTED; provider xác nhận chuyểnCOMPLETED/đóng phiên riêng, capacity vẫn0/1. Ảnh /tmp/loca-dev-ui-direct-completed.png.
- Owner chủ động ready mới trả1/1. Public6399f4ec: khách gửi, owner đề nghị, khách thấy offer nhưng chưa ghép; chọn offer mớiACCEPTED và0/1. Khách hủy với lý do test; cả hai UI đóng phiên; remaining1/1 nhưng provider chưa tựAVAILABLE. Không tự xét vi phạm/phạt. Ảnh /tmp/loca-dev-ui-public-cancelled.png.
- Chưa bật GPS thật, chưa phát vị trí giả trong môi trường dev simulation=false. Đây là bằng chứng UI nghiệp vụ, không phải bằng chứng di chuyển/dẫn đường.
- Admin thật đăng nhập được, trang quản lý dịch vụ thấy service test APPROVED/Bận. Chưa có màn capacity/booking-policy/cancellation trong apps/admin; phần quản trị còn nằm trong ConnectionsPage trước đây cần chuyển đúng app. Không coi tích hợp Admin đã hoàn tất.
- Git diff check đạt; task vẫnĐang làm.

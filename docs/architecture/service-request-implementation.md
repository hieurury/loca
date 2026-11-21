# Kế hoạch triển khai Service Request

## Mục tiêu và phân vai

Task 121: ChatGPT phản biện nghiệp vụ/nghiệm thu; Codex triển khai, kiểm thử và báo bằng chứng. Người dùng yêu cầu test hai phiên Web trước, chưa cần điện thoại.

## Baseline và tác động

Module hiện chỉ đăng ký entity, thiếu năm file đang import nên API build lỗi. API có 17 test auth/service cũ, chưa kiểm chứng booking. Mobile chưa có auth/booking; Web có auth có thể tái sử dụng.
Cấu trúc cũ có customer_demands và trip_session khác product; không dùng nó làm mô hình mới cho public request. Phục hồi mapping legacy chỉ để sửa baseline build, không tạo nhu cầu công khai mới theo thiết kế cũ.

## Các lát cắt kiểm chứng

1. Khôi phục build bằng mapping entity khớp schema cũ, không thay schema hoặc ghi đè file đang có.
2. Lõi state machine độc lập, clock có thể kiểm thử, quyền, deadline, idempotency, một booking/request, capacity giữ sau gặp nhau.
3. Persistence giao dịch dùng schema thử nghiệm riêng, không sửa database hiện hữu; thiết kế áp dụng cần review/cho phép riêng trước thao tác migration.
4. API authenticated và Web dùng auth hiện có, hai phiên độc lập; vị trí giả lập phải rõ là mô phỏng và không giả là GPS thật.
5. Test trực tiếp/public, cạnh tranh chọn offer, hủy/hết hạn/retry, hai xác nhận, BUSY qua COMPLETED và khôi phục thủ công.

## Dữ liệu và bảo toàn

Không đọc .env, không ghi secrets, không xóa dữ liệu cũ hoặc backup. Baseline checksum non-env ở /tmp/loca-runtime-baseline.json; Git diff cho file tracked, diff với bản đầu phiên cho file untracked đang có. Không tự commit/push/merge/deploy.
Chưa tuyên bố ổn định hoặc sẵn sàng chạy trước khi kiểm thử trọn luồng và nhận phản biện.

## Thiết kế đã triển khai trong Task 121

- Module thực tế: `apps/api/src/service-requests/service-requests.module.ts`, controller `/connections`, gateway `/connections`; Web `/connections` dùng auth/API client hiện có. Có đường vào từ menu tài khoản và chi tiết dịch vụ trên trang chủ.
- Lõi thuần trong `domain/booking.ts`: enum request 7/offer 6 theo phê duyệt, deadline server, một booking/request, xác nhận hai phía, idempotency băm payload chuẩn hóa, hủy có expectedStatus để tránh chuyển giai đoạn ngoài ý muốn. Không thêm status cho booking/cancellation.
- Kho mới là schema additive `booking`, không ghi request mới vào `customer_demands` hay `service_trip_sessions`. Năm entity cũ chỉ khôi phục mapping tương thích với schema đã có để build.
- PostgreSQL transaction và advisory lock chung bảo đảm thứ tự quyết định. Clock lấy sau khi giành lock. Có lock timeout 5 giây/statement timeout 10 giây. Đây là lựa chọn cho lát cắt ban đầu, chưa là bằng chứng đạt tải production; còn cần phân trang lịch sử, benchmark và khóa theo tài nguyên trước khi mở rộng. Idempotency chỉ tra khóa đang dùng, không tải toàn bộ lịch sử commands.
- Capacity đang chiếm dụng độc lập request COMPLETED; ready chỉ giải phóng phần đã hoàn tất kết nối, giữ các phiên ACCEPTED. Hủy giải phóng phần liên quan nhưng không tự bật AVAILABLE.
- Phê duyệt người dùng ngày 2026-10-20: owner đặt capacity trong giới hạn ADMIN cấp. `booking.capacity_grants` lưu giới hạn; `booking.capacity` lưu mức owner chọn và các phiên đang chiếm dụng. Không giảm dưới lượng đang dùng; owner không được tự cấp/nâng trần. Mức 100 trong API là giới hạn kỹ thuật của lát cắt, không phải mặc định nghiệp vụ cho mỗi dịch vụ. Dịch vụ chưa được cấu hình không tự cấp capacity.
- ADMIN được xét duyệt người chịu trách nhiệm riêng với người hủy; chế tài theo module/action, mặc định đã duyệt 3 lần/7 ngày/15 phút, cần phê duyệt rõ từng quyết định. Nhật ký `booking.audit` giữ các quyết định thay đổi, còn `violations` giữ đánh giá hiện hành. Không đổi USER.status vì chế tài booking.
- GPS trình duyệt do người dùng chủ động bật. API kiểm tra actor từ JWT và quan hệ phiên ACCEPTED; nguồn gps không chứng minh tính chân thực vật lý của tọa độ. Không triển khai chống giả GPS. Simulation bị cấm khi NODE_ENV=production, kể cả flag vô tình bật. Dừng chia sẻ xóa vị trí riêng của actor; dữ liệu quá 30 giây không trả trong projection. 30 giây là freshness hiển thị, không là điều kiện tự hủy/phạt.
- WebSocket chỉ phát thông báo refresh, không chứa GPS, request ID hay dữ liệu booking. HTTP kiểm tra lại quyền ở mọi lần đọc; kết thúc phiên xóa GPS. Web reconnect theo token mới, bỏ response cũ sau thay đổi phiên đăng nhập hoặc sai thứ tự serverTime. CORS dùng CORS_ORIGINS giống HTTP.
- Web dùng lại GoongMap và Directions hiện có khi người dùng mở bản đồ; sơ đồ tương đối được ghi nhãn rõ. Môi trường nghiệm thu chưa có cấu hình Goong nên chỉ xác nhận fallback, chưa nghiệm thu tuyến thật. Không có tọa độ mặc định giả trong môi trường không bật simulation.

## Cách chạy nghiệm thu cách ly

1. `npm --prefix apps/api run build` và `npm --prefix apps/web run build`.
2. `node tools/acceptance/start.mjs`: chỉ container riêng `loca-e2e-postgres-task121` (55439) và `loca-e2e-redis-task121` (56389), API 3100. Không đọc .env. File cấu hình tạm mode 600; không đưa credential/token vào báo cáo.
3. Chạy Vite từ app web với VITE_API_BASE_URL=http://localhost:3100 trên hai origin localhost:5180 và localhost:5181. Đăng nhập hai tài khoản khác nhau; không dùng hai tab cùng origin làm bằng chứng session độc lập.
4. `node tools/acceptance/check.mjs`, `configuration.mjs`, `penalties.mjs`, `races.mjs` trong cùng thư mục tools/acceptance. Các script chỉ chạm DB fixture riêng; không chạy chúng vào DB dev/production. Giữ fixture để truy vết, không tự cleanup.
5. Unit: `npm --prefix apps/api test` và `npm --prefix apps/web test`.

## Chuyển sang môi trường dự án — chưa tự thực hiện

- Dùng đúng auth, service/module, tài khoản và cấu hình bản đồ hiện có; không nhập tài khoản test vào DB dự án.
- `tools/acceptance/preflight.mjs` chỉ đọc schema. Cấp DATABASE_HOST/PORT/NAME/USER/PASSWORD bằng cơ chế cấu hình an toàn; công cụ không đọc .env hoặc in giá trị. Không dùng account admin của test làm tài khoản thật.
- SQL `apps/api/src/service-requests/persistence/schema.sql` chỉ thêm schema/bảng/index và insert policy nếu chưa có; chạy trong một transaction. Không DROP/TRUNCATE hoặc chuyển đổi dữ liệu legacy; không bật synchronize. Cần review, phương án backup/restore của môi trường và phê duyệt riêng trước khi áp dụng DB hiện có, theo AGENTS.md. Công cụ startup nghiệm thu không được dùng để rollout DB thật.
- Sau schema: ADMIN cấp giới hạn từng SERVICE; owner chọn capacity/bật tiếp nhận và chủ động ready khi dịch vụ đủ điều kiện. Giữ module/type approval và presence làm điều kiện độc lập.
- Cấu hình CORS_ORIGINS cho Web thật; BOOKING_SIMULATION tắt, NODE_ENV=production cho môi trường vận hành. GPS trình duyệt yêu cầu localhost hoặc HTTPS và quyền của người dùng. Bản đồ/tuyến cần cấu hình Goong hợp lệ; không tự đọc/ghi secrets.
- Smoke hai tài khoản ở môi trường đích sau phê duyệt. Unit/integration trên DB cô lập không thay thế nghiệm thu này. Chưa tuyên bố đạt tải production, GPS vật lý hay mobile.

## Quay lui an toàn

Không git reset/clean/revert toàn bộ working tree vì có thay đổi người dùng từ trước. Review từng file của Task 121, lưu patch chọn lọc trước khi khôi phục riêng các hunk được xác minh. Nếu đã có dữ liệu booking, ngừng nhận yêu cầu mới theo module trước; giữ schema/dữ liệu để điều tra, không DROP để rollback. Việc phục hồi code/DB môi trường đích cần kế hoạch và phê duyệt riêng.

## Rollout phát triển và Goong đã được phê duyệt

Ngày2026-10-20, người dùng cho phép DBdev sau preflight/backup và dùng Goong runtime. Đã thực hiện backup mã hóa/restore test, thử schema trên clone rồi apply loca_db;19 bảng cũ giữ nguyên, thêm12 bảng booking và service_module_configs còn thiếu. Không chạy lại migration khi tiếp tục phiên. Receipt /tmp/loca-task121-dev-rollout.json, báo cáo chi tiết ở ../reviews/service-request-web-acceptance.md.

Webdev http://localhost:5173/connections dùngAPI3000. Nghiệmthu hai account vẫn trên5180/5181 vớiAPI3100; biến LOCA_RUNTIME_MAP_URL=http://127.0.0.1:3000 chỉ bật proxy map/directions của script nghiệmthu, không thay đổi DB/Redis isolation hoặc copykey. Khởi động dự án dùng cơ chếruntime có sẵn; agent không mở/in .env.

ConnectionSessionMap tái sử dụng GoongMap nhưng override min-height tại nơi dùng vì component bản đồ chính có min-h-screen. Chỉ tìm đường khi map load; so tọa độ thay vì identity object snapshot, thu hồi nguồn vị trí xóa tuyến và bỏ kết quả async đến muộn. Ba test component bảo vệ các quy tắc này; đã đối chiếu với bản đồ/tuyến thật trên hai phiênWeb.

### Quyền module và đề xuất sức chứa

- Quyền nhận yêu cầu mới cần module đang hoạt động, liên kết loại hình được bật và cấu hình dịch vụ được bật. Luồng công khai theo danh mục chọn module tương ứng trước khi hiển thị hoặc ghép nối. Đặt trực tiếp và giao hàng công khai kiểm tra module của nghiệp vụ yêu cầu.
- Chủ dịch vụ khai `rideCapacity` trong hồ sơ. Booking đọc giá trị từ hồ sơ APPROVED đang công bố. Thao tác duyệt hồ sơ áp dụng mức mới qua việc đổi hồ sơ công bố. Công tắc nhận đặt xe chỉ dùng mức đã duyệt. Bảng `booking.capacity` vẫn giữ chỗ đang chiếm dụng và là nguồn sức chứa dự phòng cho hồ sơ cũ.
- Cấu hình sức chứa đang có tiếp tục được dùng. Dữ liệu cấp trần trước đây được giữ để tra cứu. Dữ liệu đề xuất riêng trước đây được giữ để tra cứu. Quy trình mới duyệt chung với hồ sơ dịch vụ.

### Chính sách thời hạn theo chức năng

Chính sách đặt món và giao hàng được lưu theo khóa riêng trong dữ liệu chính sách hiện có. Cập nhật một chức năng giữ dữ liệu của các chức năng khác và ghi nhật ký quản trị. Đặt món và giao hàng chốt mốc hết hạn khi gửi yêu cầu. Giao hàng chốt thời hạn xác nhận khi bên giao báo đã giao. Các mốc đã ghi vẫn dùng cho yêu cầu cũ.

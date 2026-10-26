# Nhật ký công việc 121–130

## Task 121. Triển khai và nghiệm thu Service Request trên hai phiên web

- Mô tả: phối hợp ChatGPT phản biện nghiệp vụ; Codex triển khai và kiểm thử direct/public, vị trí giả lập, ghép nối và xác nhận.
- Thời gian nhận: 2026-10-20 (Asia/Ho_Chi_Minh).
- Trạng thái: Đang làm.
- Phạm vi: Backend và Web; chưa test điện thoại theo cập nhật của người dùng. Không commit/push/merge, không xóa dữ liệu hoặc chạy migration trên database hiện có.

Checklist:
- [x] Kiểm kê baseline: 17/17 test API hiện có đạt; build lỗi 18 do thiếu năm entity được import.
- [x] Gửi ChatGPT phân vai, đề nghị review trước sửa; phản hồi mới chưa đọc được, không coi là review hoàn tất.
- [x] Xác nhận PostgreSQL/Redis local chạy; ADB chưa có thiết bị, người dùng chuyển test Web.
- [x] Sửa điểm gãy build, giữ các thay đổi người dùng.
- [x] Triển khai lõi giao dịch, quyền, timeout, idempotency và test cạnh tranh.
- [x] Tích hợp Web hai tài khoản và giả lập vị trí riêng phiên.
- [ ] Nghiệm thu direct/public, hủy, hết hạn, reconnect và hai xác nhận.
- [ ] Nhận phản biện và kiểm tra lại; báo bằng chứng cùng giới hạn.

Ghi chú: approvals nghiệp vụ từ người dùng tại chat Review tài liệu LOCA: enum request 7/offer 6, timeout 30s/5m/1–15m/60s, vi phạm 3/7 ngày, hạn chế 15 phút, ADMIN xác nhận; COMPLETED không tự AVAILABLE. Schema thực tế cũ khác product, cần kế hoạch chuyển đổi không phá dữ liệu.

### Cập nhật 2026-10-20 — tích hợp Web thật

- Có đường vào từ trang chủ/chi tiết dịch vụ, auth dự án, Direct/Public, offer, booking, xác nhận/hủy, capacity và quản trị xét duyệt. Hai phiên Web được kiểm tra thực tế; request ACCEPTED còn nguyên qua API restart, hoàn tất Public hai chiều và giữ BUSY đã quan sát trên UI.
- Người dùng duyệt: owner đặt capacity trong trần ADMIN cấp. Đã tách grant và capacity thực dùng, kiểm tra đồng thời và audit; không sửa product/MDJ khi chưa có yêu cầu đồng bộ riêng.
- Thêm nguồn GPS trình duyệt, dừng chia sẻ, lọc tọa độ cũ, chặn simulation production; Web dùng GoongMap/Directions hiện có nhưng môi trường test chưa có cấu hình bản đồ nên tuyến thật chưa được nghiệm thu. Không yêu cầu quyền vị trí thật thay người dùng.
- Bằng chứng hiện tại: 35/35 test API; 14/14 test Web; API/Web build đạt. Bộ HTTP/WS gần nhất: 19 core +24 cấu hình/GPS +13 chế tài +10 deadline/concurrency/socket. Không coi test HTML Web là test booking UI.
- Chưa hoàn thành nghiệm thu môi trường đích: cần cấu hình bản đồ/GPS và review/phê duyệt schema additive cho DB hiện có; không tự migration. Chưa benchmark tải, chưa mobile. Chi tiết và cách chạy ở docs/architecture/service-request-implementation.md.
- ChatGPT tiếp tục nhận cập nhật; phản hồi qua connector vẫn chỉ là chatgpt-content-reference. Nội dung phản biện người dùng đã dán được áp dụng; không tuyên bố đã nhận phản biện mới.

### Tiếp tục sau gián đoạn — 2026-10-20

- Đã nhận phê duyệt DBdev và Goongruntime; backup/restore19 bảng khớp, schema apply loca_db an toàn (receipt tmp), không chạy lại khi resume. verify-dev sau startup:19 bảng cũ nguyênvẹn.
- Đã nghiệmthu bản đồ/tuyếnGoong thật trên2 phiênWeb, sửa poll/mappingchiềucao canvas. Hai xác nhận đóng map/GPS và giữBUSY. Web17test đạt gồm3testcomponent regression; API35 và66HTTP/WS đạt.
- Không thay auth/credential/tạo fixture trênDBdev; đường vào Webdev5173 sẵn, ADMIN/owner cấu hình service qua UI theo quyền. Taskchưađóng: estimate trước ghép nối/lưubooking, kiểm chứng tài khoản/service thực và phạm vi sản phẩm đầyđủ còn cần tiếp tục. Chi tiết ở báo cáo nghiệmthu.

- Điểm chờ bàn giao hiện tại: hai trang Web thật 5173/5174 đã mở, chưa đăng nhập. Người dùng đã được yêu cầu tự đăng nhập khách/chủ dịch vụ, không gửi mật khẩu vào chat. Test cách ly 5180/5181 vẫn giữ riêng. Báo cáo và CURRENT đã đồng bộ trạng thái sau gián đoạn.

### Tạo tài khoản nghiệm thu DB dev — 2026-10-20

- Người dùng cho phép tạo mới hai tài khoản. Đã đăng ký qua API thật, xác minh ACTIVE/đăng nhập và đăng xuất phiên kiểm tra; cả hai có role USER, không sửa tài khoản cũ hoặc gán ADMIN.
- Khách: loca.customer.mvgt8vil@example.test (Web 5173). Chủ dịch vụ: loca.provider.mvgt8vil@example.test (Web 5174). Chưa tạo/chuyển quyền dịch vụ hoặc cấp capacity.
- Thông tin đăng nhập mode 600 ở /home/hieurury/.local/share/loca-acceptance-accounts/20261020T150044301Z/THONG_TIN_DANG_NHAP.md, ngoài repository; không ghi mật khẩu vào task/terminal/chat. Không chạy lại script tạo mới một cách mù quáng.
- Fingerprint toàn bảng DB dev từ backup sẽ khác do bổ sung tài khoản đã được phê duyệt và phiên auth của hai tài khoản mới; không gọi đó là mất dữ liệu cũ hoặc tự rollback các thay đổi hợp lệ.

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


## Task 122. Chuẩn hóa skill thiết kế và UI auth

- Nhận/cập nhật: 2026-10-21. Trạng thái: Chưa hoàn thành — UI đã chỉnh; chưa nhận được nội dung phản biện ChatGPT.
- Phạm vi: bắt đầu auth Web, giữ layout và logic; chưa sửa UI các màn hình khác. Không API/DB/dependency.
- Đã đọc và nhắn chat “Xây dựng skill thiết kế” theo ủy quyền người dùng (6ad82aa2-9d7c-83ec-9776-e33d5f883b15). Chat có phản hồi mới nhưng connector chỉ trả content-reference; không coi là đã xác nhận nội dung.
- Cập nhật skill hiện có và reference: phạm vi UI, nội dung có ích, nhãn ngắn rõ, solid, accessibility, trạng thái, kiểm chứng từng màn hình. Sửa link design system từ skill về đúng root. Ghi vào .agents bằng quyền ghi được công cụ phê duyệt.
- AuthPage: giữ hai cột/breakpoint, form/binding/validation/API/route/timer; rút câu chữ, bỏ lời chào dư, dùng token, input 48px/chữ16px, label-for/id, tên nút mật khẩu/theme, focus, role lỗi/thành công. AuthMapPanel chỉ đổi nội dung nhãn và CSS card sang solid/token, không đổi script.
- Kiểm chứng: skill quick_validate đạt; 19/19 test Web đạt; Vite bundle đạt; git diff --check đạt. Typecheck vẫn vướng TS6133 biến find có sẵn ở ServiceConnectionPanel.test.ts:20. Không sửa file test ngoài phạm vi.
- Quan sát UI desktop 1280x720 và viewport mobile 390x844: login/register, theme sáng/tối, hiện/ẩn mật khẩu, đổi form, thông báo Quên mật khẩu và focus Tab. Không gửi form login/register thật, chưa quan sát loading/thành công qua API; chưa điện thoại vật lý.
- Ảnh kiểm chứng trong /tmp/loca-auth-register-mobile.png và /tmp/loca-auth-login-desktop.png (tạm thời).
- Giới hạn có sẵn: Quên mật khẩu chỉ thông báo; link Điều khoản/Chính sách là #. Giữ luồng hiện có theo phạm vi UI.
- Tiếp: nhận nội dung phản biện ChatGPT rồi đối chiếu skill; chưa chuyển sang trang khác nếu chưa được người dùng chọn.

### Task 122 — chỉnh theo phản hồi về độ ổn định form

- Bỏ hai lời nhắc/nút chuyển form bên dưới, chỉ giữ tab phía trên. Dùng grid chung kích thước theo form dài hơn; form không chọn ẩn và inert; nút gửi cùng vị trí. Giữ binding, submit, validation, route hiện có.
- Đo trên trình duyệt: desktop tab y204/nút y652 ở cả hai form; mobile390px tab y210.5/nút y658.5 ở cả hai, không tràn ngang. Vite bundle và diff check đạt. Ảnh: /tmp/loca-auth-stable-mobile.png.


## Task 123. Sửa lỗi build và chỉnh UI trang bản đồ

- Nhận/cập nhật: 2026-10-21. Trạng thái: Hoàn thành trong phạm vi chỉnh UI lần này.
- Sửa TS6133 bằng bỏ helper find không dùng trong ServiceConnectionPanel.test.ts; không đổi nội dung test.
- Chỉnh MapTopNavbar, CategoryFilterBar, MapRightControls, ServicesResultsDrawer và nút danh sách HomePage: solid, token hiện có, giảm badge trang trí/màu phụ, focus/nhãn truy cập, điều hướng mobile không tràn, danh sách dưới bộ lọc. Giữ luồng booking và map events. Sửa hiển thị available chữ hoa/thường trong danh sách cho khớp chi tiết.
- API dev không phản hồi khi bắt đầu kiểm tra; startup sandbox bị EPERM tới PostgreSQL/Redis. Khởi động lại API dev bằng quyền được công cụ phê duyệt, đã xác nhận started và bản đồ/dữ liệu thật tải được. Không migration, không sửa cấu hình/env/DB.
- Kiểm chứng sau sửa: npm run build Web đạt (bao gồm vue-tsc), 19/19 test Web đạt, git diff --check đạt. Còn cảnh báo bundle >500kB; không mở rộng refactor tách bundle trong task UI.
- UI thật desktop1280x720/mobile390x844: lọc Ăn uống, danh sách, chọn cơ sở, popover/chi tiết, mở/thu tìm kiếm và sáng/tối. Header mobile clientWidth/scrollWidth cùng358px, không tràn. Không gửi booking hoặc dùng GPS thật.
- Ảnh tạm: /tmp/loca-map-ui-desktop.png và /tmp/loca-map-ui-mobile.png.


## Task 124. Thiết kế lại hồ sơ và chỉnh UI đăng ký dịch vụ

- Nhận/cập nhật: 2026-10-21. Trạng thái: Hoàn thành trong phạm vi UI.
- Yêu cầu ban đầu chỉnh UI hai trang; người dùng bổ sung không thích cả bố cục profile và duyệt thiết kế lại toàn bộ bố cục profile. Giữ logic nghiệp vụ/tài khoản/API/validation và quy trình đăng ký4 bước.
- ProfilePage: bỏ cột hồ sơ lớn/hero trang trí, dùng tài khoản gọn ở đầu trang và dịch vụ bên dưới; rút lời nhắc, bỏ nhãn Chuẩn ghi cứng và xác minh điện thoại suy ra từ có số. Giữ ảnh bìa dưới dạng thumbnail/thao tác, avatar, preview/lưu ảnh, modal và các nhánh quản lý dịch vụ. Empty state chỉ một CTA đăng ký.
- RegisterServicePage: solid/token, label/input rõ, nội dung gọn; bỏ hashtag và5.0 giả. Stepper/toggle/upload picker có tên truy cập/bàn phím. Bỏ lớp gradient phủ ảnh, tránh che ảnh bằng surface opaque. Không đổi handlers gửi/địa chỉ/loại/tính năng.
- Tái sử dụng stylesheet mới account-pages.css cho hai trang; docs design system được cập nhật. Build đầu gặp plugin-vue với shared style src, đã dùng import CSS thông thường, build lại đạt; không dependency/lockfile.
- Kiểm chứng cuối: Web build đầy đủ (vue-tsc+Vite) đạt,19/19 test Web đạt, git diff --check đạt. Còn cảnh báo bundle lớn có sẵn.
- Người dùng tự đăng nhập tài khoản nghiệm thu Khách trong IAB. Đã quan sát profile empty state, modal sửa hồ sơ/đổi mật khẩu mở–đóng; đăng ký dữ liệu nháp qua4 bước đến xem trước (dùng địa chỉ công khai), không gửi/lưu/tải ảnh. Desktop và viewport390px, sáng/tối; không thấy tràn ngang ở bước1. Chưa kiểm chứng nhánh account có dịch vụ/ảnh thật hoặc thao tác mutation.
- Ảnh tạm: /tmp/loca-profile-desktop.png, /tmp/loca-service-register-desktop.png, /tmp/loca-service-register-mobile.png. Không coi các ảnh tạm là tài liệu lâu dài.


## Task 125. Sửa luồng đặt xe trên sidebar và chế độ kết nối riêng

- Nhận/cập nhật:2026-10-21. Trạng thái: Đang làm — triển khai/kiểm thử tự động đạt, chờ nghiệm thu trực tiếp hai phía.
- Phạm vi người dùng: sau bấm đặt xe dùng sidebar trái, khách chờ với timeout đếm ngược, provider nhận thông báo nổi/click chấp nhận; ACCEPTED chuyển bản đồ riêng tới khi hai bên xác nhận gặp hoặc hủy. Đối chiếu FUNCTIONAL_SPECIFICATIONS F06–F10 và map-workflow: phù hợp, không sửa product/API/schema.
- ServiceConnectionPanel: bảng trái phối hợp sidebar qua panel-state; direct giữ dịch vụ cụ thể, không dropdown trống; trạng thái unavailable chặn gửi. Sau gửi/refresh khôi phục pending của khách và đếm ngược expiresAt/serverTime. Provider incoming chỉ toast, click mới mở và explicit accept. Không cho thao tác đóng bảng/new request làm mất phiên đang chờ/ACCEPTED. Terminal trạng thái server cho phép đóng.
- HomePage: khi sidebar đặt xe mở ẩn chi tiết/danh sách; khi ACCEPTED ẩn public service markers/category filter, hiển thị private positions/meeting point, focus camera theo request id một lần. COMPLETED/CANCELLED trả khám phá qua map-session=null. Không auto GPS, không đổi timer/backend.
- Giữ session khi lỗi mạng tạm/refresh token cùng account; logout/đổi account xóa snapshot/điểm nháp/route và ngừng GPS. Giữ lệnh idempotent hiện có, không tự hủy sau timeout tìm kiếm.
- Component/test được format bằng prettier đã cài trong API, không thêm dependency.
- Kiểm chứng cuối: Web build (vue-tsc+Vite) đạt;26/26 tests đạt,12 tests component. Kiểm tra countdown/restore/provider explicit accept/one-sided confirmation qua expiry/cancel/complete/token refresh/offline; diff check đạt. Cảnh báo bundle lớn cũ còn.
- Bản đồ thật trước lần tiếp tục: sidebar trái giữ Taxi nghiệm thu đúng tên; service chưa nhận khách nên không gửi request thật/không tự đổi readiness. Chưa nghiệm thu hai UI đồng thời. Đã hỏi người dùng mở provider hoặc chốt bằng test tự động; chờ phản hồi. Lần tiếp tục runtime dev đã dừng, đã khởi động Web5173/API3000 bằng quyền local được công cụ phê duyệt; không migration/env/DB.

### Task125 — kiểm tra bổ sung khi tiếp tục

-26 Web tests đạt,18 test API booking/domain đạt; build đầy đủ và diff check đạt. Bổ sung test explicit create→pending→expired giữ thông báo hết hạn; selected request khôi phục không rơi về bảng trống.
- Camera kết nối chờ map load, focus một lần theo id; first GPS fix không kéo camera khỏi phiên riêng. Không thay đổi public/private ACL backend.
- Runtime Web/API đã khởi động lại; phiên browser mới hiện chưa đăng nhập. Chưa nhận phản hồi việc mở provider; còn nghiệm thu thật hai phía, không tự đổi readiness của service.

### Task125 — người dùng cấp quyền dùng cấu hình/tài khoản để nghiệm thu

- Người dùng cho phép tham khảo toàn bộ cấu hình và tài khoản để test hoàn thiện. Dùng hai tài khoản và đúng service nghiệm thu hiện có; không tạo tài khoản, không xuất credential.
- Chạy dev-booking-smoke qua API thật đạt21/21: direct create/race accept, một xác nhận giữ ACCEPTED, hai xác nhận COMPLETED, thu hồi private ACL, không tự giải phóng occupancy; public offer/select/idempotency/cancel, thu hồi private ACL. Owner ready sau test, service nghiệm thu có thể nhận lại. Các phiên API test đã logout.
- Đã mở Web5174 cho provider độc lập, không sửa CORS/env. Chưa mở được UI: browser security policy từ chối origin localhost5173 với lý do người dùng từ chối quyền egress. Không thử origin/trình duyệt/cookie workaround. Cần người dùng cho phép lại cổng trình duyệt rồi mới tiếp tục UI hai phía.

## Task 126 — Xem trước và gửi đặt phương tiện từ sidebar

- Nhận/cập nhật: 2026-10-21. Trạng thái: Hoàn thành phạm vi Web; giới hạn dữ liệu bên dưới.
- Yêu cầu đã duyệt: hiển thị hồ sơ dịch vụ trực quan, mặc định GPS, xem tuyến/ETA trước khi gửi, một nút Đặt phương tiện gửi ngay; môi trường thử nghiệm dùng vị trí Cần Thơ.
- Đối chiếu: F07 đã yêu cầu xem estimate trước gửi; UI cũ tính sau và thêm màn xác nhận. Không đổi quy tắc capacity, quyền vị trí riêng hoặc chấp nhận phía provider.
- Phác thảo: lấy hồ sơ từ API dịch vụ công khai; GPS giả lập giới hạn Vite DEV và ghi nhãn; dùng điểm công khai người lái → điểm đón, vị trí khách → điểm đón, tùy chọn điểm đón → điểm đến. Các tuyến độc lập, kết quả cũ bị loại khi đổi điểm/đóng panel; không nối polyline giả giữa các chặng. Điểm đón chỉ đổi khi khách chọn hoặc chủ động khôi phục GPS.
- Không thêm dữ liệu giới tính/sao giả: API công khai chưa cung cấp hai trường; hiển thị trạng thái thiếu dữ liệu. Không mở rộng schema hoặc công khai hồ sơ owner.
- Thay đổi: ServiceConnectionPanel, HomePage, GoongMap, booking-location.ts, test component; cập nhật F07 và tài liệu developer. Giữ mọi thay đổi có sẵn, không migration/env/DB/dependency.
- Kiểm chứng: Web build đầy đủ đạt, 27/27 tests đạt (13 component +14 utils); diff check đạt. UI thật hai phiên: một click tạo Direct/PENDING_ACCEPTANCE, provider nhận thông báo30s và accept, hai xác nhận COMPLETED; sau nghiệm thu owner chủ động ready lại1/1.
- Quan sát desktop: ảnh bìa/avatar/điện thoại từ xe ôm công khai, mock GPS ĐH Cần Thơ mặc định, đổi điểm tính hai tuyến riêng với tài xế1phút/193m và khách1phút/173m; tuyến/ETA hiển thị ngay trước gửi. Ảnh `/tmp/loca-booking-sidebar-new.png`, `/tmp/loca-booking-two-routes.png`.
- Mobile giả lập DevTools390×844: body390, panel366 tại x12, cao464, có cuộn nội dung và nút riêng dưới; đã khôi phục viewport. Không kiểm thử điện thoại/GPS vật lý.
- Giới hạn: API công khai chưa cung cấp giới tính/rating; không tạo schema/dữ liệu giả. ETA khách theo tuyến bike (proxy chưa hỗ trợ walking), ghi rõ đường xe. Estimate xem trước chưa được lưu vào booking. Không đổi backend/DB/capacity/quyền vị trí riêng. Không commit/push/deploy.

## Task 127 — Trạng thái chờ phản hồi và bản đồ hai đối tượng

- Nhận/cập nhật: 2026-10-21. Trạng thái: Hoàn thành phạm vi UI chờ Direct.
- Phạm vi đã duyệt: màn chờ Direct của khách dùng tín hiệu User → phương tiện, đếm ngược và hủy; hết hạn thông báo không nhận được phản hồi, nút Đặt lại; lúc chờ chỉ hiển thị khách/dịch vụ và căn camera tránh sidebar/controls.
- Thiết kế: trạng thái pending/expired lấy từ server; đồng hồ0 không tự quyết định hết hạn. Retry tạo request mới giữ service/điểm đón/đích, kiểm tra availability, dùng command và idempotency hiện hành. Không thay accept, capacity hay quyền vị trí riêng. Pending chỉ dùng vị trí dịch vụ công khai, không truy cập private positions.
- Source: ServiceConnectionPanel hiển thị compact state và phát waiting-map; HomePage tạo hai marker, ẩn discovery/filter; GoongMap ẩn user marker trùng và fit hai điểm với padding responsive, refit khi resize. Có reduced-motion.
- Kiểm chứng: build đầy đủ/30 Web tests đạt; diff check đạt. Tests mới phủ countdown0 không tự expire, retry giữ chuyến cũ/tạo mới, pending-map xóa khi expire và hủy trực tiếp. UI thật: gửi Direct, chỉ2 marker; chờ server EXPIRED thấy thông báo/Đặt lại; retry khởi tạo countdown mới và hủy thành công. Không đổi backend/DB/env/dependency.
- Rà ảnh phát hiện resize mobile làm camera dùng canvas cũ; sửa map.resize trước fit. Kiểm chứng lại390×844: body390/panel366 không tràn ngang; marker khách x31–65/y299–343 và phương tiện x301–335/y105–149, đều trên panel y363.8. Đã khôi phục viewport desktop. Chưa điện thoại/GPS vật lý.
- Ảnh: `/tmp/loca-waiting-signal.png`, `/tmp/loca-waiting-expired.png`, `/tmp/loca-waiting-mobile.png`. Map chỉ có hai marker ứng dụng; POI của bản đồ nền vẫn được giữ. Nếu API công khai không cung cấp tọa độ dịch vụ, không bịa marker. Không commit/push/deploy.

## Task 128 — Giản lược yêu cầu dịch vụ và bố cục đặt trực tiếp

- Nhận/cập nhật: 2026-10-21. Trạng thái: Hoàn thành phạm vi UI.
- Yêu cầu: bỏ hai UI phụ tìm phương tiện công khai/bảng công cụ lịch sử, đổi launcher thành Yêu cầu dịch vụ; đơn giản điểm đón, ưu tiên ETA/km; bìa phủ ngang/avatar tròn giữa; giải thích nút không đặt được.
- Thay đổi: ServiceConnectionPanel chỉ hiển thị yêu cầu hiện tại, bỏ tìm xe công khai/làm mới/lịch sử, điểm đến/khôi phục GPS/Tìm xe khác. Form chỉ vào từ dịch vụ được chọn; nút Chọn điểm đón bên trái, khối tuyến trước chọn điểm và số liệu22px. Hero192px đầy ngang/avatar80px tròn giữa, fallback nếu không có ảnh. style.css bổ sung biến runtime radius.full đã có trong design system.
- Điều tra read-only DB: Xe Ôm Chú Ba AVAILABLE nhưng capacity_limit/module booking NULL; Taxi Task121 capacity1/module enabled. Không cấp quyền hoặc sửa DB để mở khóa. Footer giải thích dịch vụ chưa bật booking, không dùng public AVAILABLE để suy đoán bookable.
- Bảo toàn Direct/wait/timeout/retry/provider và backend Public, không xóa lịch sử. Product F07 cập nhật điểm đón; tài liệu developer ghi phạm vi ẩn Public trên Web.
- Kiểm chứng: Web build đầy đủ,32/32 tests (18 component+14 utils), diff check đạt. Tests thêm: bỏ controls/history/public, dịch vụ chưa cấu hình bị khóa và có lý do, chỉ còn chọn điểm đón. UI desktop quan sát cả ảnh bìa/avatar/ETA/disabled reason và bảng yêu cầu rỗng không còn record cũ.
- Mobile giả lập390px: body390, panel366, avatar80px x155–235 (tâm195), border radius9999px; không tràn ngang. Viewport đã khôi phục. Ảnh `/tmp/loca-booking-profile-centered.png`, `/tmp/loca-booking-profile-mobile.png`. Chưa kiểm thử điện thoại/GPS vật lý; không gửi request mới phiên này, các luồng giao dịch đã kiểm chứng Task127.
- Không backend/schema/env/dependency/commit/push/deploy.

## Task 129 — Capability đặt xe và thiết kế lại chi tiết dịch vụ

- Nhận/cập nhật: 2026-10-21. Trạng thái: Hoàn thành phạm vi được giao.
- Yêu cầu: không hiện Đặt phương tiện khi dịch vụ chưa bật tính năng; chỉnh UI chi tiết hợp lý/thuận mắt.
- Nguyên nhân: chi tiết cũ dùng regex slug taxi/xe-om, không đối chiếu cấu hình booking. Đối chiếu F07 yêu cầu capability theo cấu hình module/dịch vụ; sửa không thay eligibility, capacity hoặc quyền.
- Thiết kế/triển khai: snapshot BookingService thêm bookingEnabled=eligible&&enabled, giữ available riêng. Panel phát projection booking-services sang HomePage/chi tiết; mặc định ẩn khi chưa xác nhận, đã bật nhưng bận thì disabled, sẵn sàng mới phát request-service. Không thêm endpoint hoặc schema/DB.
- UI ServiceDetailBottomPanel: bìa192px đầy ngang, avatar80px tròn giữa, tên/status/khoảng cách căn giữa; Chỉ đường/Gọi điện cân nhau, booking là CTA riêng nếu enabled. Địa chỉ/liên hệ/giới thiệu rõ nhóm, bỏ Giờ hoạt động chưa có dữ liệu; nguồn backgroundUrl chuẩn hóa; mở lại/đổi dịch vụ cuộn về đầu.
- Source: BookingService + spec API, ServiceConnectionPanel + spec Web, HomePage, ServiceDetailBottomPanel. Đồng bộ product F07/developer map-workflow/design system.
- Kiểm chứng: Web build và34 tests đạt; API build và19 test booking/domain đạt; diff check đạt. Tests mới phủ không suy quyền từ slug/AVAILABLE, trạng thái enabled nhưng busy, emit chỉ khi enabled+available và API capability tách availability.
- UI thật: Chú Ba không còn nút đặt; taxi Task121 enabled/sẵn sàng vẫn có Đặt phương tiện. Quan sát desktop và mobile390px: body390/panel366/avatar radius9999px, scrollTop0 khi đổi dịch vụ; đã khôi phục viewport. Ảnh `/tmp/loca-service-detail-redesign.png`, `/tmp/loca-service-detail-mobile.png`.
- Giới hạn: chưa điện thoại/GPS vật lý, chưa gửi giao dịch mới phiên này. Không migration/env/DB/commit/push/deploy.

## Task 130 — Điều hướng ghép nối chuyên biệt sau ACCEPTED

- Nhận: 2026-10-21. Trạng thái: Hoàn thành phạm vi Web; giới hạn kiểm chứng bên dưới.
- Yêu cầu đã duyệt: màn kết nối độc quyền sau chấp nhận, tuyến giữa2người, HUD chỉ dẫn/ETA/km, camera3D bám mũi tên trung tâm; ẩn/ngăn chức năng khác đến khi kết thúc.
- Đối chiếu F07/F09: giữ quyền vị trí riêng và hai xác nhận; không tự kết thúc khi đến nơi/hết hạn tìm kiếm/mất GPS. Mở rộng UX phiên ACCEPTED, không đổi backend state/capacity.
- Phác thảo sau phản biện sub-agent navigation_design_review: tái dùng mapService/drawRoute, session điều hướng riêng không dùng singleton public; tài xế dẫn tới khách, khách chờ tài xế. Full-map+thẻ chỉ dẫn trên+dock ETA/xác nhận/hủy dưới; chỉ xem toàn tuyến và trở lại bám vị trí. DOM text an toàn cho steps API. DEV mô phỏng2vị trí nhất quán có nhãn, không gắn public location thành private GPS; production chỉ dùng private positions và consent chia sẻ hiện hành.
- Tác động dự kiến: HomePage, GoongMap, ServiceConnectionPanel, component HUD mới, parser Directions/geometry, guard route; tests race/stale/one-sided confirmation/terminal cleanup. Không schema/DB/env/dependency. Thay đổi có sẵn được bảo toàn, kiểm soát bằng diff.

- Đã triển khai: ConnectionNavigation, connection-lock, geometry/utils, Directions steps; HomePage exclusive UI, GoongMap arrow/pitch/follow/overview và cleanup, router guard, ServiceConnectionPanel projection/commands. Không đổi backend/schema/env/dependency.
- Kiểm chứng cuối:40/40 Web tests, build đầy đủ đạt (cảnh báo bundle lớn hiện hữu). Test phủ async route cũ, TTL private positions, phục hồi nguồn mô phỏng, hai xác nhận và unmount. UI hai tài khoản: accept tự vào HUD, một xác nhận giữ khóa, hai xác nhận mở lại khám phá; profile trong phiên được chuyển về Home. Toàn tuyến/follow và modal hủy (lý do bắt buộc, focus) đã quan sát.
- Mobile DevTools390×844: body390, HUD358px x16, arrow48px tâm195px, không chồng HUD; đã trả viewport desktop. Ảnh `/tmp/loca-connection-navigation-provider.png`, `/tmp/loca-connection-navigation-mobile.png`.
- Khi mở lại demo, dịch vụ nghiệm thu is_active=false khiến ready bị từ chối; đã dùng công tắc hoạt động của owner và ready hiện hành để mở lại đúng service thử nghiệm, không sửa DB trực tiếp/cấp capacity. Phát hiện nhãn công tắc profile chưa khớp trạng thái đóng cửa ở lần tải đầu; ngoài phạm vi task này. Hai tab5173/5174 hiện giữ phiên ACCEPTED mô phỏng để người dùng xem.
- Giới hạn: chưa GPS/điện thoại vật lý, chưa nghiệm thu di chuyển production thực; không tuyên bố tương đương toàn bộ Google Maps. Đến nơi không tự kết thúc; cần hai xác nhận hoặc hủy. Không commit/push/deploy.

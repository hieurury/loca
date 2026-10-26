# TASK_14 — Chi tiết công việc

## Task 131 — Ẩn dịch vụ tắt hoạt động trên bản đồ người dùng

- Nhận/cập nhật:2026-10-21. Trạng thái: Hoàn thành.
- Yêu cầu: dịch vụ không bật hoạt động không hiện trên map user; admin giữ tại vị trí cuối đã báo. Đối chiếu F01, bổ sung quy tắc hiển thị đã được người dùng duyệt; không thay vòng đời booking.
- Thay đổi: ServicesService lọc public nearby/search và count theo is_active; owner projection trả isActive. AdminService getServices ưu tiên live_location rồi base_location, không lọc dịch vụ inactive. TrackingGateway phát status_changed khi owner/admin đổi hoạt động; HomePage bỏ marker/chi tiết được chọn khi tắt và tải lại khi bật. Payload di chuyển dùng isActive thực, không coi BUSY là tắt. Giữ vị trí cuối khi tắt, không sửa DB/schema/env/dependency.
- Kiểm chứng:4 regression tests API đạt (nearby filter trước limit, search/count đồng nhất, tắt không xóa vị trí/phát sự kiện, admin không lọc inactive và ưu tiên last position). API/Web build đạt, public HTTP thật nearby trả5 dịch vụ, search LOCA trả1; không có inactive trong kết quả. Diff check đạt.
- Giới hạn: chưa nghiệm thu lại trực quan bằng tài khoản admin và thao tác tắt/bật hai browser trong task này; tests dùng persistence mocks, HTTP chỉ đọc dữ liệu hiện hành. Không commit/push/deploy.


## Task 132 — Thiết kế lại trang hồ sơ và thẻ dịch vụ

- Nhận/cập nhật:2026-10-21. Trạng thái: Hoàn thành.
- Phạm vi người dùng duyệt: trang profile hiện đại/đồng bộ ảnh và thông tin, tối giản phù hợp, nút/icon rõ; tham khảo một sub-agent kỹ sư thiết kế. Đã nhận hai vòng phản biện từ profile_design_review, không giao sửa source.
- Source: ProfilePage.vue, account-pages.css (chỉ selector profile mới), auth.service.ts và test. Giữ các thao tác sửa hồ sơ/mật khẩu/chọn ảnh/preview/lưu-hủy, đăng ký/sửa/hủy đề xuất/bật-tắt dịch vụ. Không thêm nghiệp vụ/backend endpoint/schema/env.
- Thiết kế: bìa thực/fallback thấp, avatar tròn chồng bìa, nút bìa gắn vùng ảnh; contact có icon; danh sách dịch vụ ngang đầy chiều rộng, mobile xếp dọc; tên/địa chỉ xuống dòng, fallback icon loại dịch vụ, ảnh lỗi fallback. Badge dark dùng text-main sau phản biện. Tab Đã duyệt/Cần xử lý đúng bộ lọc sẵn có. Pending sửa bằng nút thay click toàn thẻ.
- Lỗi nguồn đã sửa: /auth/me cấp backgroundUrl nhưng thẻ cũ dùng coverImageUrl, đồng thời không cấp status/isActive gây badge và nút mâu thuẫn. Thêm projection hai trường từ services/presence theo owner hiện tại; không đổi dữ liệu hoặc quyền.
- Kiểm chứng:7 tests AuthService đạt (thêm regression projection). Build API/Web đạt; diff check đạt. Quan sát profile thật theme sáng/tối, mobile390×844 body390, card một cột/không tràn ngang; modal Sửa hồ sơ mở và đóng, không gửi dữ liệu. Đã khôi phục theme tối/kích thước desktop.
- Ảnh `/tmp/loca-profile-redesign.png`, `/tmp/loca-profile-mobile-redesign.png`. Giới hạn: tài khoản hiện không có ảnh thật hoặc dịch vụ pending/rejected; chưa upload/lưu ảnh và chưa gửi chỉnh sửa dữ liệu trong task này. Không commit/push/deploy.

### Task132 — kiểm tra cuối sau gián đoạn phiên

- Web build chạy lại đạt, diff check sạch. Khởi động lại Web5174 và API3000 do tiến trình đã dừng. Tab cũ ở trang lỗi kết nối, mở tab mới cùng origin và đăng nhập lại tài khoản nghiệm thu đã cấp. Hồ sơ hiển thị đầy đủ; dịch vụ tắt có badge Đã tắt hoạt động và nút Bật hoạt động đồng nhất. Lưu lại ảnh full-page `/tmp/loca-profile-redesign.png`; không thay trạng thái dịch vụ trong lần kiểm tra này.

### Task132 — đồng bộ ảnh theo yêu cầu tiếp theo

- Đã mở lại customer5173/provider5174, giữ hai tài khoản đúng vai trò. Ảnh ngoài map là category.avatarDefault/coverDefault khi dịch vụ chưa tải ảnh; profile trước đây chỉ hiện ảnh thực nên bị trống. Profile hiện ưu tiên ảnh dịch vụ, sau đó dùng chính defaults từ getCategoryConfig như chi tiết trên map; nếu ảnh lỗi thử fallback rồi icon. Không gán ảnh dịch vụ sang hồ sơ cá nhân.
- /auth/me ưu tiên ảnh published profile giống public service API, fallback services khi chưa có.7 Auth tests/build API-Web/diff check đạt. DOM xác nhận cả cover/avatar taxi tải thành công (naturalWidth>0); ảnh `/tmp/loca-profile-images-synced.png`. Không bật lại trạng thái kinh doanh hoặc sửa dữ liệu ảnh trong DB.


## Task 133 — Tách vị trí mô phỏng customer/provider

- Nhận/cập nhật:2026-10-21. Trạng thái: Hoàn thành phạm vi lỗi DEV.
- Nguyên nhân: HomePage khởi tạo userCoords bằng simulatedBookingLocation chung cho mọi tài khoản; service marker có tọa độ riêng nên provider xuất hiện ở điểm của customer.
- Thay đổi: development-location resolver chỉ chạy DEV. Customer giữ ĐH Cần Thơ; provider chọn dịch vụ APPROVED duy nhất hoặc dịch vụ bật duy nhất giữa nhiều dịch vụ, kiểm tra ownerId và tọa độ hữu hạn. Ambiguous/lỗi/khác owner không giả lập thành customer. HomePage theo dõi identity/dịch vụ, xóa marker cũ, generation loại kết quả trễ và invalidate khi unmount. Không tự xin GPS thật khi nút định vị chưa có điểm DEV.
- API service detail đồng nhất nguồn tọa độ với nearby: live_location chỉ khi bật chia sẻ, sau đó published/base. Production không dùng tọa độ dịch vụ làm GPS người dùng. Không ghi tọa độ/đổi dữ liệu DB/quyền chia sẻ.
- Kiểm chứng:4 tests resolver đạt (hai vai trò, ambiguous, sai owner/thiếu tọa độ, service tắt);40 tests Web hiện hành đạt, build API/Web đạt, diff check đạt. UI thật provider5174 marker Bạn trùng taxi tại10.03500/105.77500; customer5173 giữ10.03059/105.76879, hai popup ghi rõ GPS mô phỏng. Ảnh `/tmp/loca-provider-location-corrected.png`.
- Giới hạn: chưa kiểm GPS vật lý hoặc di chuyển provider trong khám phá; mô phỏng lấy vị trí nguồn khi vào trang/identity đổi, điều hướng ACCEPTED có cơ chế riêng. Không commit/push/deploy.

### Task133 — sửa nguyên nhân tái phát sau token refresh

- Người dùng phát hiện sau một lúc provider lại ở điểm khách. Bản sửa đầu chỉ tách tọa độ, chưa xử lý nguyên nhân hồ sơ mất danh sách dịch vụ. /auth/me trả services, trong khi login/refresh trước đây chỉ buildPublicProfile; api.ts và auth store thay toàn bộ user, watch vị trí thấy không còn services nên nhận nhầm customer.
- Sửa gốc: login và refresh trả getProfile đầy đủ. mergeAuthProfile ở API cache/event/store setAuthData/updateProfile giữ services khi cùng actor và trường bị bỏ qua; services:[] rõ ràng vẫn thay thế, actor khác không được kế thừa. Resolver không coi hồ sơ thiếu services là khách đã xác định. Không thay thời hạn JWT/cơ chế xác thực/quyền hoặc tọa độ DB.
- Kiểm chứng mới:47 tests Web đạt,8 AuthService tests đạt, API/Web build/diff check đạt. Regression gửi5 phản hồi refresh thiếu services vẫn giữ điểm provider; explicit empty list và khác actor đúng. API thật login provider rồi xoay vòng token5lần giữ cùng danh sách1dịch vụ; logout phiên test riêng.
- UI đăng nhập lại provider với contract mới, chờ45giây (hơn2chu kỳ polling20s), marker vẫn10.03500/105.77500 tại taxi; ảnh `/tmp/loca-provider-location-after-refresh.png`. Không đợi JWT hết hạn tự nhiên trên browser; token rotation được kiểm trực tiếp API và merge pipeline được phủ test. Không commit/push/deploy.


## Task 134 — Popover vị trí dễ hiểu và dịch vụ của mình

- Nhận:2026-10-21; hoàn tất kiểm tra tiếp:2026-10-22. Trạng thái: Hoàn thành.
- Yêu cầu: target marker Bạn hiển thị dịch vụ đang hoạt động nếu có; không có thì bỏ cả phần đó. Thông tin vị trí chỉ địa chỉ/độ chính xác, không tọa độ/thuật ngữ.
- Thay đổi HomePage/GoongMap: truyền dịch vụ owner APPROVED+isActive, cập nhật theo status event; popup lấy địa chỉ reverse geocode khi mở, cache theo tọa độ, loại response cũ khi đổi điểm/xóa/unmount. Tất cả địa chỉ/tên qua escapeHtml. Hiển thị độ chính xác theo mét khi có GPS; DEV ghi Vị trí mô phỏng, không bịa sai số. CSS scoped bằng loca-self-popup dùng token/màu chữ hiện hành, địa chỉ xuống dòng.
- Kiểm chứng: Web build và diff check đạt. UI thật provider hiện địa chỉ206 Đường Trần Hưng Đạo + taxi nghiệm thu; phiên không có dịch vụ chỉ địa chỉ CTU + độ chính xác, không header dịch vụ/không thông báo dư. Không còn tọa độ/Tín hiệu trong popup marker Bạn. Ảnh `/tmp/loca-self-popover-provider.png`. Đã khởi động lại API3000/Web5173/5174 sau gián đoạn.
- Giới hạn: chưa GPS thiết bị vật lý; phiên không có dịch vụ kiểm tra bằng guest, không đổi trạng thái dịch vụ hoặc tạo dữ liệu. Không commit/push/deploy.

## Task 135 — Cấu hình hai xe theo tọa độ và mô phỏng đường Goong

- Nhận/cập nhật: 2026-10-22. Trạng thái: Hoàn thành phạm vi cấu hình dev và công cụ mô phỏng.
- Người dùng cấp bốn tọa độ Xanh SM/GrabBike, yêu cầu gỡ dữ liệu mẫu, bật đặt xe Xanh SM, viết test và mở hai phiên. Sau đó cho phép tự tạo danh tính/cấu hình; đã bật đặt xe cả hai, không tạo số điện thoại ngẫu nhiên.
- Đã tạo ba tài khoản USER ACTIVE qua auth chuẩn: khách Nguyễn Minh Anh, Xanh SM Trần Quốc Huy, GrabBike Lê Hoàng Phúc. Credentials chỉ ở `$HOME/.local/share/loca-map-accounts/20261022/accounts.json`, mode600; email đăng nhập nội bộ `loca.local`, không phải email liên hệ đã xác minh. Giữ ADMIN hiện hành, không tạo quyền mới.
- Dịch vụ mới: Xanh SM `83b8c969-f0ce-479b-a440-7210bf806aec`; GrabBike `21ef041a-8e9f-4eb6-b009-9e2ab69819b3`. Duyệt/capacity1/ready qua API chuẩn. Địa chỉ Goong điểm đầu: Xanh SM “Herbin Garden, Hẻm 116 3 Tháng 2, Xuân Khánh, Ninh Kiều, Cần Thơ”; GrabBike “133 Trần Hưng Đạo, An Phú, Ninh Kiều, Cần Thơ”. Đây là kết quả reverse geocode, không chứng minh tài xế/cơ sở có thật.
- Sau kiểm tra không có chuyến mở: gỡ mềm sáu dịch vụ fixture (năm ID aaaaaaaa trong seed_test_accounts và Taxi Task121), vô hiệu hóa bảy tài khoản chủ/khách tương ứng qua admin API. Không xóa vật lý, không động tới admin hoặc người dùng khác.
- Simulator: routes.json đúng tọa độ; Goong car/bike, tuyến đi/về riêng; bỏ key nhúng và fallback đường thẳng; cache theo vehicle; điểm cuối chính xác; lỗi gửi không tiến bước, không ép BUSY thành AVAILABLE; gửi vị trí riêng ACCEPTED đúng service với source simulation. Cấu hình riêng qua LOCA_SIMULATOR_CONFIG_DIR; bỏ hai config xe mẫu cũ có credentials.
- Web: AuthMapPanel dùng GoongMap và dữ liệu nearby API thay toàn bộ kịch bản doanh nghiệp/đánh giá giả; provider DEV theo vị trí xe live. current-location dùng computed ổn định để chặn vòng lặp update do object prop mới mỗi lần render khi live cập nhật.
- Runtime: API3000 khởi động với BOOKING_SIMULATION=true/NODE_ENV=development, không sửa .env/migration. Simulator chạy hai tuyến 25km/h, nghỉ15s, lặp đi/về. Khách5173/tài xế Xanh SM5174 đăng nhập riêng, hai tab được giữ để người dùng kiểm tra. Không tự nhận chuyến trong phiên thủ công.
- Kiểm chứng:7 test simulator/47 test Web/build Web/diff check đạt; live-check xác nhận hai xe đổi tọa độ, public chỉ hai dịch vụ, Direct create/accept, vị trí riêng từ engine, tài xế GrabBike nhận403 khi đọc vị trí chuyến Xanh SM, hủy chuyến và ready lại. UI hai tài khoản và marker đã quan sát.
- Hướng dẫn vận hành: [Simulator](../tools/simulator/README.md). Không commit/push/deploy; chưa GPS vật lý hoặc triển khai cấu hình vị trí theo từng người dùng ở production. Vị trí khách mặc định hiện hành được giữ vì chưa được cấp tọa độ mới.
- Kiểm tra UI cuối: khách mở marker→Chi tiết Xanh SM, thấy địa chỉ Goong và nút Đặt phương tiện; hai tab được mark deliverable. Ảnh `/tmp/loca-task135-customer.png`, `/tmp/loca-task135-provider.png`; không có error mới sau sửa computed vị trí. Build/47tests chạy lại đạt. Thông tin đăng nhập dễ đọc tại `$HOME/.local/share/loca-map-accounts/20261022/DANG_NHAP.md` (mode600).

## Task 136 — Thiết kế và ổn định marker bản đồ

- Nhận/cập nhật: 2026-10-22. Trạng thái: Hoàn thành phạm vi Web marker; chưa nghiệm thu mật độ lớn/GPS vật lý.
- Yêu cầu: marker nhận diện rõ bản thân, dịch vụ cố định/lưu động, đứng yên/di chuyển; xử lý chồng và khựng. Theo yêu cầu đã dùng đúng một sub-agent chuyên gia thiết kế/phản biện, review phương án, hai vòng code và ảnh cuối; chuyên gia chấp nhận, không còn blocker trong phạm vi đã xem.
- Nguyên nhân: provider DEV có hai visual Bạn/xe cùng tọa độ, self snap trong khi xe glide; WS gọi glide1600ms rồi deep-watch props hủy/restart2300ms. Tốc độ simulator không đủ xác định đứng yên vì dwell vẫn25km/h.
- Phác thảo: giữ root tọa độ Goong, phân lớp self/mobile/fixed/person; hợp nhất mobile/live của owner trong25m vào self (không ẩn cơ sở hoặc xe khác vị trí); một đường cập nhật props, một target/RAF; motion dùng mẫu tọa độ có timestamp, hai mẫu ít dịch chuyển để dừng và dữ liệu quá10s là chưa rõ. Không thay API/quyền/DB/booking hoặc tọa độ né nhãn.
- GoongMap: self đĩa teal/viền kép/nhãn Bạn hoặc Bạn · tên xe; moving đổi tâm chevron và pointer viền trắng, stationary chấm tròn. Mobile dùng đĩa icon, GrabBike dùng Motorbike Lucide; fixed giữ pin neo. Nhãn theo va chạm pixel, selected trên/self dưới. Dịch vụ gần nhau có count và danh sách chọn trong popup; self popup cũng cho chọn dịch vụ bị self che. Keyboard Enter/Space, aria trạng thái, focus, reduced-motion.
- Kỹ thuật: HomePage bỏ direct glide, gắn locationSampleAt từ WS; utilities map-markers và marker-glide kiểm soát mẫu trễ/đứng yên/stale/inferred heading, retarget trùng không reset, RAF giữ identity marker và hủy khi clear/recreate/unmount. Dịch vụ đổi fixed/mobile được recreate geometry/anchor/offset có giữ selection. Glyph hướng trừ bearing camera; theme không đổi tọa độ root.
- File sửa: GoongMap.vue, HomePage.vue, services/service.service.ts (timestamp UI), style.css, DESIGN_SYSTEM.md; tạo utils/map-markers.ts/test và marker-glide.ts/test. Bảo toàn công việc dirty trước đó ngoài phần marker. Đồng bộ Task136/CURRENT/INDEX/MASTER_TASK.
- Kiểm chứng:57tests Web (10 mới), Web build và diff check đạt. Hai phiên thật: provider có1self, own service visual ẩn, khách vẫn đủ2xe. Đã gửi3mẫu tọa độ đang có giống nhau, không đổi status/booking, thấy Đang đứng yên dù speed25; tiếp tục simulator thấy Đang di chuyển. Tạm dừng engine khoảng24s và đã SIGCONT trong finally, không tạo/hủy chuyến trong task. Chuyên gia xem ảnh sáng/tối/mobile390; pointer cuối được kiểm tra DOM is-moving=true/SVG=true và ảnh thật.
- Ảnh: `/tmp/loca-task136-provider-moving.png`, `/tmp/loca-task136-provider-stationary.png`, `/tmp/loca-task136-mobile.png`, `/tmp/loca-task136-light-mobile.png`. Hai tab5173/5174 được giữ, viewport và theme kiểm tra đã trả lại. Không lỗi code mới trong lượt kiểm tra; có WebGL context lost trong lúc HMR nhiều lần, reload đã phục hồi.
- Giới hạn: stack nhiều xe/collision chooser và chuyển fixed↔mobile đã review code/helper, chưa thao tác browser có fixture cùng điểm; chưa thử mật độ hàng trăm marker, điện thoại thật/GPS vật lý. Không tuyên bố đã nghiệm thu các trường hợp này. Không commit/push/deploy/migration hoặc sửa .env.

## Task 137 — Sửa vị trí và marker ở bước xem trước đặt xe

- Nhận/cập nhật:2026-10-22. Trạng thái: Hoàn thành phạm vi lỗi ảnh người dùng báo trên Web.
- Bằng chứng: ảnh `/tmp/codex-clipboard-83dfb5f9-7e45-4ca4-8498-3c06ffc16854.png` ở provider5174 đặt GrabBike: self khác điểm đón CTU nhưng form báo đã tới, xe preview mang icon người và còn arrow road-snap cũ.
- Nguyên nhân: panel ưu tiên simulatedBookingLocation chung trước currentLocation; preview tạo thêm customer/driver marker theo logic cũ, không cập nhật live cùng map; road connector cũ không bị xóa khi drawBookingRoutes. Task136 mới đồng bộ khám phá, chưa đồng bộ đầy đủ bước preview.
- Sửa ServiceConnectionPanel: ưu tiên currentLocation; fallback DEV chỉ customer biết services rỗng; provider vị trí chậm không tự gán CTU. Vị trí tới muộn chỉ lấp pickup chưa chọn. Origin cập nhật theo tài khoản nhưng pickup giữ điểm đã chọn; đổi nhãn khi rời vị trí lúc chọn; không báo đang ở điểm đón từ route0m đã cũ. Xe-ôm lấy Goong bike; card/marker dùng Motorbike, preview-driver lấy tọa độ live qua serviceLocations, không tạo duplicate preview-customer. Reroute tối thiểu6s khi origin5m/driver60m, giữ tuyến khi refresh và cleanup timer.
- Sửa HomePage: cấp nguồn serviceLocations; fit preview camera theo endpoints, không mỗi tick. GoongMap: booking routes xóa/chặn road-snap, pickup/vehicle/destination có kiểu icon; pickup trong5m hợp nhất nhãn self, tách thì label điểm hẹn phía trên. Preview xe glide, aria/icon cập nhật đúng, peer labels tham gia collision, RAF hủy khi remove/unmount.
- Test:62Web tests (5regression mới: canonical provider location, origin động/pickup cố định, live marker/type/bike, provider vị trí tới chậm và manual override, customer đứng yên/driver reroute); build Web/diff check đạt. Waiting-map regression đổi từ CTU mặc định sang tọa độ props để chặn tái phát. Chuyên gia marker hiện hữu phản biện/check code focused và chấp nhận, không thêm sub-agent mới.
- UI thật: provider5174→GrabBike→Chi tiết→Đặt phương tiện; không submit. DOM xác nhận1self/1preview-driver/0preview-customer/0road-snap marker; không CTU label sai, không báo đã ở điểm đón khi rời đi, có ETA/distance riêng hai phía. Ảnh `/tmp/loca-task137-booking-fixed.png`. Hai tab giữ mở; simulator phát hiện đã dừng nên khởi chạy lại bằng cấu hình riêng hiện có; không tạo/hủy booking hoặc thay readiness/tài khoản/DB.
- File sửa: ServiceConnectionPanel.vue/test, HomePage.vue, GoongMap.vue, DESIGN_SYSTEM.md và các file task. Không .env/migration/commit/push/deploy. Chưa điện thoại/GPS vật lý hoặc nghiệm thu toàn bộ booking lifecycle trong task này.

## Task 138 — Bảng quản lý dịch vụ chính chủ và địa chỉ live

- Nhận/cập nhật:2026-10-22. Trạng thái: hoàn thành phạm vi code/kiểm thử owner; tra địa chỉ thật đang bị Goong429, đã xử lý backoff/UI lỗi.
- Yêu cầu: owner detail khác khách, switch hoạt động và chức năng như đặt xe; bỏ CTA khách; địa chỉ xe lưu động theo map. Đã tham khảo đúng một sub-agent hiện hữu: đề xuất UX, phản biện projection, stale occupancy và draft capacity. Đã sửa các điểm đó; lượt review cuối của agent bị giới hạn sử dụng nên không coi là có final signoff.
- Đối chiếu F06 product: owner chỉ cấu hình module khả dụng trong trần ADMIN. Không thêm nghiệp vụ/permission/schema, không thêm switch giả cho module chưa có owner API.
- Tạo OwnerServiceControls.vue: xác minh owner từ detail API và config, switch activity/booking, capacity với ceiling read-only; đọc lại trước mutation/poll10s, giữ draft khi refresh, booking toggle dùng capacity đã lưu; loading/error/retry; pending/suspended/missing grant khóa theo lý do. Occupied khóa đổi activity, tắt nhận mới không kết thúc chuyến; ready chỉ nút chủ động khi BUSY/occupied0/active/enabled và qua domain command.
- ServiceDetailBottomPanel.vue: nhận diện owner bằng auth ownership; header Dịch vụ của bạn, bỏ guest actions/contact/distance; giữ khách như cũ. Home giữ panel khi owner off và cập nhật auth/nearby; GoongMap popup owner dùng Quản lý dịch vụ, có đường mở cả service đã tắt. Popup HTML chỉ thay khi nội dung khác để bớt mất mục tiêu click khi xe cập nhật.
- Địa chỉ: tạo utils/live-address.ts shared promise cache100ô,25m/8s, identity/generation và dispose, backoff60s khi upstream429. Detail và popup Bạn dùng tọa độ live; không fallback địa chỉ hồ sơ khi live lỗi. Drawer xe live không hiển thị địa chỉ đăng ký. Goong hiện trả429, UI thông báo chờ thử lại thay địa chỉ giả/cũ.
- API: services detail thêm isLiveLocation; detail/nearby/search trả placement locationType theo nguồn live hoặc base. DB thực có base profile text và service geography, phải kiểm tra null riêng thay COALESCE khác kiểu. Mobile đã đăng ký vẫn có base gốc nên ưu tiên nguồn live để phân loại vị trí đang hiển thị. Không migration/ghi lại địa chỉ gốc.
- Kiểm chứng:72Web tests (10mới soTask137) sạch unhandled errors; build API/Web,7API tests liên quan và diff check đạt. HTTP thật detail2xe xác nhận mobile/live; nearby hoạt động. Test bao phủ owner/guest, toggle không tự cấp quyền/ready, occupied preflight, lỗi save, capacity draft tách biệt, address throttle/late result/backoff429. Custom renderer bổ sung Document/ShadowRoot stubs cho native v-model; không sửa production để né test.
- UI thật5174: đăng nhập lại vì phiên hết hạn sau tạm dừng, switch booking on/off và activity off/on lưu thành công; panel giữ mở khi marker công khai bị loại. Không tạo/hủy chuyến. Runtime API/Web/simulator được khởi động lại sau phiên cũ dừng; không .env/secrets/migration. Chưa kiểm thử race accept và activity mutation ở cấp transaction server; UI preflight không được coi là chứng minh loại bỏ race server. Chưa chứng thực địa chỉ mới trong lượt tiếp tục vì Goong429.
- File chính: OwnerServiceControls.vue, ServiceDetailBottomPanel.vue, GoongMap.vue, HomePage.vue, ServicesResultsDrawer.vue, services/service.service.ts, utils/live-address.ts, services.service.ts API, tests, DESIGN_SYSTEM và task. Không commit/push/deploy.

- Kiểm tra tiếp: mở được Quản lý dịch vụ từ marker Bạn khi Xanh SM đã tắt hoạt động; bảng hiện hai switch, sức chứa và không có CTA khách. Ảnh kiểm chứng: `/tmp/loca-task138-owner-controls.png`. Giữ tab chính chủ mở để người dùng kiểm tra.

## Task 139 — Sửa tuyến đặt xe và tách nguồn giả lập

- Nhận:2026-10-22. Đang làm. Phạm vi: tuyến/ETA xem trước và sau ghép nối; script độc lập phát vị trí, không gắn bật hoạt động với chuyển động.
- Phân tích trước sửa: Directions thực trả500 bọc upstream429; Web nuốt nguyên nhân và điều hướng DEV tự nội suy theo acceptedAt. Script hiện có còn quyền đổi operating-status và gắn locationSharingEnabled với cờ riêng.
- Quyết định: Web chỉ đọc vị trí server cho điều hướng, không tự tạo vị trí theo thời gian; script ngoài gửi presence/position có xác thực, không đổi activity/booking; tọa độ mặc định DEV chỉ là điểm khởi tạo. Giữ nghiệp vụ F06 chia sẻ riêng/TTL, không thay schema/quyền. Directions cache/singleflight/backoff và báo lỗi rõ, không dựng tuyến giả khi Goong hết lượt. Kiểm thử tuyến đến chậm trong lúc vị trí cập nhật, không tự chạy khi thời gian trôi, script không đổi trạng thái.

- Kết quả Task139: bỏ hoàn toàn nhánh tự nội suy acceptedAt trong ConnectionNavigation; chỉ dùng private position server/TTL, tuyến tới pickup đã chọn; nhận kết quả trả trễ nếu provider chỉ di chuyển60m, nhận diện GrabBike đúng bike. Không bật GPS tự động.
- Script xe độc lập chỉ presence/position, bỏ operating-status/cờ isOperating/phím T; stop/thoát giữ điểm cuối thay gửi reset về đầu. Thêm simulate-user.mjs phát điểm khách định kỳ cho ACCEPTED qua command có nguồn simulation; không tạo/accept/cancel/confirm. Backend chỉ giữ cổng nhận simulation ở dev, không tự chạy script. Điểm mặc định DEV khám phá vẫn là tọa độ khởi tạo được cấp trước đó.
- Directions API giữ status429, success cache5phút/200tuyến theo điểm/phương tiện, singleflight, cooldown60–300s; frontend cooldown60s, hiển thị lỗi rõ và Thử lại tuyến. Không dựng tuyến thẳng hoặc ETA giả.
- Kiểm chứng:75Web tests/10API tests liên quan/10script tests đạt, API/Web builds đạt, diff check sạch. API thật xác nhận429 thay500; UI khách5173 đặt GrabBike hiện thông báo giới hạn và thử lại. Ảnh `/tmp/loca-task139-directions-quota.png`. Không gửi booking mới.
- Smoke script thật chạy độc lập từ cấu hình riêng ngoài Git, ít nhất8bản cập nhật200; dừng bằng SIGTERM, XanhSM vẫn off/GrabBike vẫn on, không đổi activity. Script đang dừng để người dùng tự điều khiển chạy; hai tab được giữ. Không migration/dependency/.env/commit/push/deploy.
- Trạng thái: hoàn thành sửa code và tách bộ phát; chưa nghiệm thu tuyến/ETA Goong thật sau sửa vì upstream429. Cần Goong cấp lại lượt cho tuyến mới; cache hiện tại không tạo được dữ liệu chưa từng nhận. Không coi test mock tuyến là bằng chứng nghiệm thu Goong thật.

## Task 140 — Kiểm tra Goong429 và chặn gọi lặp ở server

- Nhận2026-10-22. Đang làm. Kiểm tra một Directions thật vẫn429, không có script simulator chạy. Không có số liệu lịch sử đủ kết luận tổng request hoặc chính xác quota ngày/tháng so với tốc độ. Goong FAQ chính thức xác nhận429 vượt giới hạn request, dashboard Tổng quan có thống kê/quota.
- Phân tích: reverse chỉ cache/cooldown từng tab, server chưa gộp/cooldown; Directions server được bảo vệ riêng nhưng REST cùng key vẫn tiếp tục tra địa chỉ/search. Quyết định bổ sung shared cooldown cho REST, exponential60s→30phút và tôn trọng Retry-After; reverse shared cache ô4số thập phân/60s/tối đa500 và singleflight. Không đổi UI/quyền/schema.

- Kết quả Task140: shared REST cooldown/cache reverse đã triển khai;14API tests liên quan và API build đạt, diff check sạch. Restart API áp dụng; log an toàn xác nhận upstream429 thật. Hai truy vấn thật Directions/Reverse trong cooldown trả429, số log upstream tăng0 (không gọi thêm Goong). Không sửa Web/khởi chạy simulator/ghi DB.
- Trạng thái: hoàn thành kiểm tra/chặn gọi lặp; nghiệm thu tuyến vẫn bị chặn bởi Goong. Không có số lượng request lịch sử hoặc quyền dashboard nên không kết luận do spam hay hết quota ngày/tháng. FAQ chính thức https://help.goong.io/kb/qa/question/nhung-cau-hoi-thuong-gap-trong-qua-trinh-tich-hop-goong-map-api/ xác nhận429 vượt request; thống kê tại Tổng quan account.goong.io. Chưa thay key/gói cước, không cam kết chờ60s sẽ hết lỗi. Shared circuit trong bộ nhớ API, không bao phủ tiến trình khác sử dụng key.

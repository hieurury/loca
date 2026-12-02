# Tiến độ hiện tại

Branch: feat/service-request. HEAD baseline: a2c84d7ccadfc660c4f5373f35555e90b7079faa.

- Đang làm [Task 121](TASK_13.md): tích hợp và nghiệm thu Service Request trên Web LOCA; chưa test điện thoại.
- Codex triển khai/kiểm thử; chat “Review tài liệu LOCA” nhận cập nhật. Connector vẫn chỉ trả mã tham chiếu cho phản biện mới, không coi là đã nhận nội dung review.
- Đạt: 35 test API, 17 test Web (3 test component mới), 66 kiểm tra HTTP/WebSocket; build Web và diff check đạt. UI hai phiên kiểm chứng Direct/Public, GPS mô phỏng, Goong/tuyến thật, hai xác nhận, đóng vị trí và giữ BUSY, phục hồi qua restart.
- Owner được đặt capacity trong trần ADMIN cấp; đã kiểm tra quyền, occupancy và rollback.
- Đã được người dùng phê duyệt DB dev/Goong runtime. Backup mã hóa và restore clone khớp 19 bảng; apply loca_db thêm 12 bảng booking + service_module_configs còn thiếu. verify-dev sau startup xác nhận 19 bảng cũ nguyên vẹn. Không chạy lại rollout khi tiếp tục phiên. Receipt: /tmp/loca-task121-dev-rollout.json.
- Web thật: localhost:5173 (khách), localhost:5174 (chủ dịch vụ), API 3000. Người dùng đã cho phép tạo hai tài khoản nghiệm thu mới; đã tạo ACTIVE, role USER, kiểm tra login/logout. Email và nơi lưu thông tin đăng nhập xem Task 121; mật khẩu ở file riêng ngoài repository. Đã đăng nhập hai UI và tạo dịch vụ nghiệm thu PENDING; đã có ADMIN nghiệm thu được người dùng phê duyệt, dịch vụ APPROVED và capacity/trần1. Không đổi tài khoản cũ hoặc gán ADMIN.
- Nghiệm thu cách ly: localhost:5180/5181, API 3100, PostgreSQL/Redis riêng; Goong proxy runtime loopback được cho phép, không copy key.
- Còn: nghiệm thu với tài khoản/service thực, rà tính đầy đủ estimate trước ghép nối/lưu booking và phạm vi sản phẩm. Chưa kiểm thử GPS vật lý, mobile hoặc tải production. Không tuyên bố toàn bộ sản phẩm hoàn tất.
- Báo cáo: [nghiệm thu Web](../docs/reviews/service-request-web-acceptance.md). Không commit/push/merge/deploy production, không mở/in .env hoặc sửa backup cũ.
- Lịch sử thiếu Task 54, 101–110 và Task 55 hỏng cấu trúc được bảo toàn; xem [INDEX](INDEX.md). Các bản review Phase 6/7/9 giữ nguyên.

- Cập nhật 2026-10-21: sửa lỗi PostgreSQL 42P08 trong tạo profile bằng ép kiểu tọa độ; giữ nguyên WKT/null. Service nghiệm thu 068befc6-0794-4797-bab4-0610b9b50525 chờ duyệt. Kiểm tra DB dev 9/9, SQL PREPARE read-only đạt, Web 17/17 và diff check đạt. Receipt tmp phiên trước không còn; backup mã hóa và tài khoản vẫn ở thư mục riêng ngoài repo, không chạy lại rollout.

- Sau phê duyệt tạo ADMIN riêng: đăng nhập/xác minh ADMIN qua auth chuẩn; chỉ cấp quyền cho tài khoản mới. Dịch vụ test đã duyệt/cấp trần1, owner cấu hình1. dev-booking-smoke đạt21/21 trên DB dev: Direct/Public, race accept, hai xác nhận, capacity sau COMPLETED, chọn offer idempotent và thu hồi vị trí sau kết thúc. Chưa thay thế nghiệm thu UI/GPS đầy đủ. Credential ADMIN lưu riêng ngoài repo.

- UI dev ba phiên đã kiểm chứng Direct b7b318b7 hai xác nhận/giữBUSY và Public6399f4ec gửi–offer–chọn–hủy. Owner5173/customer5175/Admin5174 theo login thực tế. Chưa GPS thật/di chuyển; apps/admin còn thiếu capacity/policy/xét hủy, cần tích hợp đúng app.

- UI 2026-10-21 theo yêu cầu làm từng bước: chỉnh riêng chi tiết dịch vụ sang trái (>=768px), sheet trên màn hình nhỏ; popover solid tối giản, ẩn preview/danh sách khi mở chi tiết. Bảo toàn luồng booking có sẵn. Đã quan sát mở marker/Chi tiết trên bản đồ thật; Web 19/19 test và Vite bundle đạt. Build đầy đủ còn vướng TS6133 biến `find` không dùng trong ServiceConnectionPanel.test.ts có sẵn; chưa kiểm chứng trên điện thoại thật. Không đổi API/DB.

- [Task 122](TASK_13.md): UI auth đã chỉnh, giữ layout/logic; skill bổ sung quy tắc content/accessibility/solid/kiểm chứng. 19/19 Web tests, Vite bundle và skill validator đạt; typecheck vướng TS6133 find có sẵn trong test. Đã quan sát desktop/mobile giả lập, chưa gửi form thật. Chat “Xây dựng skill thiết kế” phản hồi qua content-reference chưa đọc được: chưa coi là đã xác nhận skill, chưa chuyển màn hình tiếp theo.

- [Task 123](TASK_13.md) hoàn thành phạm vi UI: sửa TS6133 helper find trong test; build đầy đủ và19/19 Web tests đạt. Navbar/filter/controls/drawer bản đồ solid và mobile không tràn; đã quan sát dữ liệu/map thật. API dev đã khởi động lại với quyền local được phê duyệt; không migration/env/DB. Task122 vẫn chưa nhận được nội dung phản biện skill từ ChatGPT.

- [Task124](TASK_13.md): hoàn thành bố cục profile mới và UI đăng ký dịch vụ; giữ logic/API. Build đầy đủ,19/19 tests và diff check đạt. Người dùng tự đăng nhập; đã quan sát profile chưa có dịch vụ, hai modal và đăng ký nháp qua4 bước, desktop/mobile giả lập sáng/tối. Không gửi/lưu hoặc tải ảnh thật; nhánh profile có dịch vụ chưa kiểm chứng UI phiên này.

- [Task125](TASK_13.md): sidebar đặt xe trái, khách pending/countdown, provider thông báo nổi/explicit accept, bản đồ riêng giữ qua expiry/one-sided confirm/offline/token refresh; terminal server mới trả khám phá. Build,26/26 Web tests và18 test API booking/domain đạt. Chưa nghiệm thu trực tiếp hai phía vì Taxi nghiệm thu chưa nhận khách; đã hỏi người dùng mở provider hoặc chốt bằng test tự động. Không đổi readiness/capacity/DB.

- Task125 nghiệm thu API thật bằng tài khoản đã được người dùng cấp quyền:21/21 đạt; service test được owner ready sau test, phiên API đã logout. UI hai phía còn chờ: cổng quyền browser đã từ chối localhost5173; không thử workaround, cần người dùng cho phép lại origin. Web5174 đã mở cho provider.

- [Task126](TASK_13.md) hoàn thành phạm vi Web: sidebar hồ sơ, GPS ĐH Cần Thơ chỉ Vite DEV, nhiều tuyến/ETA trước gửi, nút Đặt phương tiện gửi trực tiếp. Build,27/27 Web tests và diff check đạt; UI Direct hai phía accept/hai xác nhận đạt, owner ready1/1 sau test; quan sát desktop và mobile giả lập390px không tràn ngang. API công khai thiếu giới tính/sao nên hiện thiếu dữ liệu; ETA khách theo đường xe, estimate chưa lưu booking. Không đổi DB/private ACL; chưa GPS/điện thoại thật.

- [Task127](TASK_13.md) hoàn thành phạm vi UI chờ Direct: tín hiệu User→xe/countdown/hủy, server EXPIRED mới thông báo chưa phản hồi/Đặt lại; chỉ2 marker/camera tránh panel. Build/30 Web tests/diff check đạt; UI thật timeout→retry→cancel đạt, mobile390px hai marker trên panel/không tràn ngang. Đã sửa resize camera dùng canvas cũ và khôi phục viewport. Không backend/DB; chưa điện thoại/GPS vật lý.

- [Task128](TASK_13.md) hoàn thành phạm vi UI: launcher Yêu cầu dịch vụ, bỏ đầu vào Public/công cụ lịch sử và record cũ, form chỉ điểm đón/nút chọn bên trái, ETA/km nổi bật, bìa phủ ngang/avatar tròn giữa. Nêu lý do disabled ngay trên nút: Chú Ba chưa có capacity/module booking; không tự bật DB. Build/32 Web tests/diff check đạt; quan sát desktop/mobile390 không tràn ngang. Không backend/DB, chưa điện thoại thật; không gửi request mới phiên này.

- [Task129](TASK_13.md) hoàn thành: chi tiết chỉ hiện CTA đặt xe khi snapshot xác nhận bookingEnabled, không dùng slug/public AVAILABLE. API thêm cờ projection, không đổi DB/quyền/capacity. UI bìa đầy ngang/avatar giữa, actions cân nhau, bỏ giờ trống và reset cuộn. UI thật Chú Ba ẩn/taxi hiện đúng, desktop/mobile390px đã quan sát. Web build/34 tests, API build/19 booking tests, diff check đạt; chưa điện thoại/GPS vật lý.

- [Task130](TASK_13.md) hoàn thành phạm vi Web: HUD điều hướng riêng/camera3D/mũi tên trung tâm, khóa khám phá tới terminal.40 tests + build đạt; nghiệm thu accept/hai xác nhận/toàn tuyến/follow/mobile390px. Hai tab5173/5174 giữ chuyến mô phỏng để xem. Chưa GPS vật lý; chi tiết và giới hạn ở Task130.

- [Task131](TASK_14.md) hoàn thành: public map/search lọc is_active, admin giữ last reported location; owner/admin toggle phát cập nhật marker.4 regression tests/API-Web build và HTTP public đạt; chưa quan sát admin UI trong task này.

- [Task132](TASK_14.md) hoàn thành: profile bìa/avatar gắn kết, contact có icon, service list responsive; sửa nguồn cover/status từ auth/me.7 Auth tests/API-Web build đạt; quan sát sáng/tối/mobile390px và modal sửa; chưa lưu/upload dữ liệu.

- Bổ sung Task132: đã mở customer5173/provider5174 và đồng bộ ảnh mặc định danh mục giữa map/profile; ưu tiên ảnh published, không ghi ảnh giả vào DB. Hai ảnh taxi tải thật thành công;7 Auth tests/API-Web build đạt.

- [Task133](TASK_14.md) hoàn thành: DEV provider lấy tọa độ dịch vụ đúng owner, customer giữ điểm ĐH Cần Thơ; không fallback customer khi provider ambiguous/lỗi.4 tests mới +40 tests hiện hành/build API-Web đạt, UI hai popup khác điểm đúng vai trò. Chưa GPS vật lý.

- Task133 bổ sung sửa gốc tái phát: login/refresh không trả services làm auth store mất ngữ cảnh provider. Đã đồng nhất profile response + merge trường omitted theo cùng actor, resolver chặn hồ sơ thiếu.47 Web/8 Auth tests/build đạt, API rotation5lần giữ services; UI45s qua polling vẫn đúng điểm.

- [Task134](TASK_14.md) hoàn thành: popover Bạn chỉ địa chỉ/độ chính xác; hiện tên dịch vụ owner đang bật khi có, ẩn phần trống. UI provider/guest kiểm chứng địa chỉ thật và nội dung; Web build/diff check đạt. Chưa GPS vật lý.

- [Task135](TASK_14.md): cấu hình hai xe Xanh SM/GrabBike theo tọa độ được cấp, địa chỉ Goong; ba USER riêng, đặt xe/capacity1 cả hai. Gỡ mềm6dịch vụ fixture/vô hiệu hóa7tài khoản liên quan, giữ admin. Simulator car/bike tuyến đi/về thật đang chạy; API dev bật BOOKING_SIMULATION qua biến tiến trình.7test simulator/47Web/build/live Direct-vị trí riêng-ACL đạt. Khách5173 và XanhSM5174 đã đăng nhập, sẵn sàng kiểm tra thủ công. Credentials ngoài Git xem Task135; hướng dẫn tools/simulator/README.md. Production per-user/GPS vật lý chưa triển khai; không chạy live-check khi người dùng đang đặt xe.

- [Task136](TASK_14.md): marker Web thiết kế lại với1sub-agent thiết kế/phản biện đã chấp nhận. Self/xe owner cùng vị trí hợp nhất Bạn · tên xe; moving chevron+hướng, đứng yên chấm tròn; mobile đĩa/fixed pin, nhãn chống va chạm và popup chọn dịch vụ cùng điểm. Bỏ double-glide WS/props, thêm timestamp/hysteresis/stale/RAF identity.57Web tests/build/diff đạt, hai tab thật và dừng→chạy/sáng-tối/mobile390 đã quan sát. Simulator tiếp tục chạy, viewport/theme đã khôi phục. Stack browser/fixed↔mobile/mật độ lớn/GPS thật chưa nghiệm thu; chi tiết Task136.

- [Task137](TASK_14.md): sửa lỗi preview đặt GrabBike trên provider: canonical currentLocation thay CTU chung; origin theo tài khoản/pickup cố định, không false đã tới; preview xe live/icon đúng, bỏ marker customer trùng và road-snap cũ; reroute có ngưỡng/fit camera ổn định.62Web tests/build/diff đạt, UI đúng màn hình đã kiểm chứng không submit; hai tab và mô phỏng giữ chạy. Giới hạn/ảnh ở Task137.

- [Task138](TASK_14.md): owner detail thành bảng quản lý (activity/booking/capacity/ready rõ quyền), bỏ guestCTA; off vẫn quản lý được từ Bạn. Live address resolver+cache/backoff dùng map coords, API có flags live/placement.72Web tests/7API tests/builds/diff đạt; UI switch lưu qua API thật. Goong reverse-geocode hiện429 nên địa chỉ báo giới hạn/chờ thử lại, không lấy địa chỉ đăng ký giả làm hiện tại. Chi tiết/giới hạn transaction race ở Task138; phiên5174 được giữ cho người dùng.

- [Task139](TASK_14.md): sửa lỗi Directions429 bị bọc500; cache/singleflight/backoff và UI thử lại. Bỏ tự nội suy chuyển động Web sau accept; script ngoài chỉ phát vị trí, không đổi activity, stop giữ điểm cuối; thêm script khách.75Web/10API/10script tests và builds đạt, smoke phát vị trí200/dừng độc lập. Hai tab giữ mở, script đã dừng. Chưa nghiệm thu tuyến/ETA thật do quota Goong429; hướng dẫn chạy riêng ở tools/simulator/README.md.

- [Task140](TASK_14.md): xác nhận upstream Goong429 thật, thêm cooldown chung REST/backoff tăng dần và reverse cache/singleflight giữa các tab.14API tests/build/diff đạt; probe2endpoint trong cooldown không phát thêm request Goong. Chưa biết quota ngày/tháng hay tốc độ nếu chưa xem dashboard; chưa nghiệm thu vẽ tuyến thật. Simulator vẫn dừng.

- [Task141](TASK_15.md): Public Request category/type có module, nội dung5/10/15phút; map/thông báo đúng radar/module/capacity, offer chủ động, terminalsidebarđóng.79Web/24API tests và UI2phiên trước gián đoạn đạt; chưa GPS vật lý/mobile riêng.
- [Task142](TASK_15.md): reject bắt buộc lý do, lưu JSON và giữ sidebarkhách REJECTED để đọc; providerform xác nhận. Giữ tuyếnDirect qua submit/chờ/thu gọn, bỏ clear geometry; reload pending dùng Directions thực.82Web/26API tests/builds/diff đạt; hai tab thật có tuyến2phút631m khi chờ, sau reject khách thấy lý do. XanhSM đã được bấm ready (ban đầu BUSY/0chuyến) để kiểm tra, hiện sẵn sàng; không booking mới/khởi chạy simulator. Hai tab giữ mở.

- [Task143](TASK_15.md): Public summary lớn type/content, danh sách mở theo nút, cancel pending không reason, edit cùngrequest/createdAt và invalidate offer cũ. Bubble co theo nội dung max220px/2dòng, cùngself/provider, escape/clamp/clicksidebar.85Web/28API tests/build/diff đạt; API live riêng create/edit/cancel đã dọn, UI thực/390×844 đã quan sát. Không ghi vào draft/request user đang thử; tabQA đã đóng/5175dừng,2tab user giữ, simulator không chạy.

- [Task144](TASK_15.md): tinh gọn sidebar tiếp nhận, bỏ owner-controls/tọa độ/lặp nội dung; hierarchy rõ, deadline gọn, gửi/rút đề nghị theo trạng thái.87Web tests/build/diff đạt; hai tab đúng tài khoản nhưng chưa có request để nghiệm thu thị giác trạng thái mới/mobile. Quy tắc lưu trong design system và skill UI.

- [Task145](TASK_15.md): hoàn thành triển khai UI toàn trang map và kiểm tra tự động93tests/build/diff. Đã quan sát desktop/mobile sáng/tối, hai vai trò và fixture các trạng thái; chỉnh cuối camera/draft/booking chưa xem lại do browser bị tắt trong Work settings. Fixture source đã dọn; xem docs/reviews/map-workspace-ui-2026-10-23.md và ảnh /tmp/loca-task145-*.png. Không tạo chuyến mới/đổi dữ liệu user, không bật simulator.

- [Task146](TASK_15.md): sửa self-popup overflow, navigation/category cùng surface; public chỉ map/pick, toast dành Direct.94Web tests/build/diff và provider UI thật đạt; ảnh /tmp/loca-task146-navigation-popup.png.

- [Task147](TASK_15.md) đang làm: native Flutter map/account/request workspace, cài điện thoại Wi-Fi ADB; xem docs/architecture/mobile-map-workspace.md. API3000 đang chạy, reverse3000 đã thiết lập. Chưa tuyên bố nghiệm thu mobile.

- Task147: đã cài/mở bản native đầu trên Redmi Note8Pro qua Wi-Fi ADB (lastUpdate21:36:49), analyze sạch/19tests/build/diff đạt. UI cuối tải Goong và2dịch vụ thật sau gán lại reverse3000 qua serial IP; không đổi VPN. Core account/request/owner/GPS đã triển khai, chưa nghiệm thu booking hai phía/GPS di chuyển trên máy; chưa toàn bộ Web parity (xem README/kiến trúc mobile). APK /tmp/loca-task147-final-arm64.apk, ảnh cuối /tmp/loca-mobile-task147-final.png. API vẫn3000, không chạy simulator.

- Task148 đang làm: sửa mobile theo phản hồi marker/popover/card quanh bạn, định tuyến, auth và map reload khi widget đổi kích thước. Bảo toàn Task147; chưa có bản cài mới.

- [Task149](TASK_15.md): đã lập kế hoạch GeoJSON P1–P6, chưa triển khai runtime. Bước tiếp: kiểm kê/hợp đồng P1. Giữ nguyên Task148 đang dở; không đổi API/DB/env/dependency trong phiên kế hoạch.

- [Task149 P1](TASK_15.md): hoàn tất hợp đồng/source mapping tại [GeoJSON contract](../docs/architecture/geojson-contract.md). Chưa triển khai runtime; bước tiếp P2 helper/validation. Rủi ro ACL/trùng broadcast tracking là điều kiện nghiệm thu P4, xem hợp đồng. Task148 giữ nguyên.

- Task149 P1 điều chỉnh theo yêu cầu 2026-10-24: bỏ phương án URL/namespace có phiên bản; cùng resource URL chọn GeoJSON bằng Accept, realtime chọn định dạng qua handshake trên /tracking. Xem hợp đồng hiện hành; thay quyết định kỹ thuật trước, chưa runtime. Bước tiếp vẫn P2.

- [Task150](TASK_15.md) hoàn thành phạm vi UI: thay skill cũ bằng Taste, cài/kết nối Sleek theo phép người dùng, xuất3màn/HTML/ảnh và áp dụng Flutter. Analyze sạch,28tests (26hiện có+2mới), build ARM64/diff đạt; đã cài/mở bản cuối trên Redmi, quan sát map/hai dịch vụ/chi tiết/login/register/sáng-tối/bàn phím thật. [Báo cáo](../docs/reviews/mobile-design-150/README.md). Chưa booking hai phía/GPS di chuyển/tuyến thật/email/iOS/toàn bộ Web parity; không đóng các phần Task148/149 chưa kiểm chứng.

- Mobile tạm dừng theo yêu cầu2026-10-26. [Task151](TASK_16.md) hoàn thành phạm vi Web UI: Taste Accent ladder, Be Vietnam Pro local (thay DM Sans thiếu glyph Việt), xanh lục biển/light-dark, nav/filter/list/detail/auth. Build/98tests/diff đạt, CUA1440/768/390 sáng/tối/search/detail/auth đã quan sát, không tràn390px. [Báo cáo/ảnh](../docs/reviews/web-design-151/README.md). Chưa nghiệm thu mọi màn hoặc submit booking/auth; không đổi nghiệp vụ/API/DB/mobile. Vite5173/API3000 chạy, tab Web giữ mở.

- [Task152](TASK_16.md) hoàn thành phạm vi pilot development Di chuyển/Ăn uống: DB migration được phép đã áp dụng,7profile cũ nguyên vẹn; sơ đồ thêm thuộc tính/giữ21lớp.57API/102Web tests/build3app đạt,34kiểm tra live gồm vòng đời3vai trò và đồng bộlegacy. UI form/admin/customer đã xem; chưa click toàn chuỗiUI/GPSthật/mobile. Hai mẫu rõ nhãn giữ để đánh giá; [báo cáo/ảnh](../docs/reviews/local-connection-152/README.md). API3000/Web5173/Admin5174 chạy; không deploy/commit, mobile giữ tạm dừng.

- [Task153](TASK_16.md) hoàn thành phạm vi cải tiến development: Ăn uống menu/giá/ảnh/icon/lịch/ngôn ngữ và Di chuyển form riêng, snapshotv2 không thêm bảng/migration.73API/105Webtests/3builds/19HTTP thật/CUA3widths/form/admin/customer đạt. [Báo cáo/ảnh](../docs/reviews/category-config-153/README.md). Hai mẫu152 đã cập nhật; chưa filepicker và toànchuỗi submit/duyệtUI, mobile tạm dừng.

- [Task154](TASK_16.md) hoàn thành phạm vi development: khu vực manual/route Directions thực; server dựng lại geometry, snapshotprofile không migration.85API/107Webtests/3builds/7HTTP thật và editor/customerUI đạt; [báo cáo/giới hạn](../docs/reviews/transport-route-154/README.md). Chưa adminmapUI/responsive tuyến/thiết bị. Mẫu152Di chuyển có tuyến1,1km đã duyệt; mobile tạm dừng, commit10bd3ca chưa push.

- [Task155](TASK_16.md) hoàn thành phạm vi trang đăng ký:4nhóm Ăn uống rộng và businessType tự nhập, APIvalidate/preview/customer/admin theo version.110Web/52APItests liên quan/3builds/CUA/diff đạt; không đổi taxonomyDB hoặc hồsơcũ, chưa submitbusinessTypeUI thật.

- Task155 bổ sung Di chuyển: ba nhóm đăng ký rộng và loại hình tự mô tả theo phiên bản;112Web/52APItests liên quan/build3app đạt. Không đổi taxonomyDB/migration.

- [Task156](TASK_16.md) hoàn thành phạm vi development: đã áp dụng2category/8type theo phép user; checksum service/profile/quyền cũ nguyên vẹn. CUA form Di chuyển/Vận tải và mặc địnhboat đạt;113Web/57APItests liên quan/build3app/diff đạt. Chưa submit/duyệt/public hồ sơ mới toàn trình; [bằng chứng](../docs/reviews/mobility-freight-156/README.md).

- [Task157](TASK_16.md) đang làm2026-10-29: user duyệt quy hoạch và triển khai nâng cấp từng bước. [Kế hoạch P1–P6](../docs/architecture/connection-upgrade-plan.md): catalog/schema/quyền → đặt trước nhẹ → lấy hộ riêng → báo cáo/kháng cáo → UI/nghiệm thu. Không thương mại điện tử/tồn kho/tiền; mobile vẫn dừng. Chưa chạy migration hoặc có bằng chứng nghiệm thu mới.

- Task157 cập nhật: source P1–P5 và UI P6 đã triển khai; API198/Web134tests/build3app/diff/doclinks đạt. CUA component thật với dữ liệu QA cách ly customer/provider/admin và390/768/desktop đã xem, không phải DB nghiệm thu. [Báo cáo/ảnh](../docs/reviews/connection-upgrade-157/README.md), [API/schema](../docs/architecture/local-connections-api.md). Migration20261029 schema5bảng và smoke script đã chuẩn bị, chưa được phép/chưa chạy; bước tiếp preflight/backup/apply môi trường được duyệt và nghiệm thu thật. Không tự cấp module, không sửa DB/env/commit/mobile; task vẫn Đang làm.

- Task157 đã được user cho phép nghiệm thu trên môi trường cách ly, giữ nguyênDB hiện tại. Đang tạo runtime/fixtures Task157 riêng API3157/Web5182/Admin5183; chỉ apply migration vàoDB riêng, chưa có kết quả runtime. Không dùng phép này cho loca_db.


- Task157 kết quả2026-10-30: hoàn thành source và nghiệm thu cách ly được duyệt. HTTP21/SQL25/API độc lập14 đạt; API198/Web142tests/build3app đạt; UI thật đặt trước/READY/trao đổi/báo cáo–kháng cáo và shippingoffer→complete đã xem. [Report/ảnh](../docs/reviews/connection-upgrade-157/README.md). API3157/Web5182/5184/Admin5183; không sửaDB hiện tại. Goong/GPS vật lý/tạo request shippingmap toàntrình/MDJ/production chưa nghiệm thu hoặc rollout; mobile giữ dừng.

- [Task158](TASK_16.md) đang làm2026-10-30: tiếp tục bước1–3 được duyệt, nghiệm thu bản đồ/tương thích, đồng bộ sơ đồ và gia cố dữ liệu. GiữDBhiện tại/mobile; chỉ runtime cách ly.

- Task158 cập nhật: API build và12tests taxonomy/profile đạt; proxy bản đồ loopback chỉ đọc đã chuẩn bị,3trường hợp kiểm tra trong1file node test đạt. Goong.io/account trả200; tiles/REST không key trả403, chưa bằng chứng outage toàn hệ thống. API3000 không chạy; isolated cố ý không key. Browser bị tắt Work settings nên chưa xem dashboard. Script tương thích đã đi qua đăng ký/duyệt/v1→v2 và ridecomplete nhưng assertion capacity cuối thất bại, cần đối chiếu semantics trước kết luận. MDJ/API hardening từ agent có thay đổi dở, cần review đầy đủ; chưa migration mới.

- Task158 cập nhật: Goong thật và tạo nhu cầu lấy hộ qua UI đạt, ảnh ở docs/reviews/connection-followup-158; tương thích24/24, API198/198/build, SQL3kiểm tra đạt. FK mới chỉ ápDBcáchly; MDJ IDs/refs/baseline kiểm tra đạt. Chưa chốt: concurrency taxonomy nhiều transaction và rà đầy đủ đường cập nhật; GPS vật lý/StarUMLrender chưa nghiệm thu.

- Task158 cập nhật cuối2026-10-30: source hardening và concurrency thật10/10 đạt; API202/Web142 tests, build3app, tương thích24/APIinvariants14/SQLinvariants25 và schema-rehearsal6 đạt. Preflight DBhiện tại chỉ đọc không dữ liệu sai. Gói chuyển đổi docs/architecture/connection-rollout-158.md đã chuẩn bị. Chưa rollout: auto-review từ chối full-data backup/clone vì quyền giữDB không bao gồm sao chép dữ liệu nhạy cảm; chưa tạo archive/key/clone từ lệnh bị từ chối, không bypass. Cần user duyệt fullbackup+restore cáchly và sau nghiệmthu mới applyDBhiện tại; Task158 còn Đang làm tại gate này, mobile dừng.

- [Task159](TASK_16.md) đang làm: chuẩn bị10account theo bảng user, busroute22điểm và optionalstop; simulatorcontrol mới loopback. Chờ haiemails/phạmvireset; chưa xóaDBhiện tại hoặc rollout158.

- Task159 cập nhật: đã khởi tạo10 tài khoản theo bảng trên môi trường159 mới cách ly (API3157/PG55459/Redis56359), email sửa đúng xác nhận, seed chạy lại không trùng. Một bootstrap admin kỹ thuật riêng; chưa tạo8dịch vụ trong pha accounts-only. Route2–64/optionalstops và DEV vị trí khách đúng tọa độ đã triển khai. API214/Web148tests, build3app, engine/server16+seed5tests đạt; preview5191 desktop/tablet/mobile không tràn, chọnbus đủ22điểm. Report docs/reviews/test-workspace-159/README.md. Chờ xác nhận mới nạp2keyGoong: auto-review từ chối đọc.env dù có dẫn phép cũ; không bypass. DBhiện tại chỉ đọc counts/FK, chưa backup/reset/rollout158; SQLreset mới review+ROLLBACK. Cấu hình riêng159 lưu owner-only ngoàiGit tại ~/.local/share/loca-test-workspaces/task159, không còn phụ thuộc/tmp.

- Task159 hoàn thành phạm vi chuẩn bị + nghiệm thu cách ly2026-10-30: user cấp lại quyền2keyGoong, đã tạo/duyệt đủ8dịch vụ và10account theo bảng, đúng8/7/22điểm/3tọađộ cửa hàng. Control thật5190 và Web5182/API3157 chạy;18 kiểm tra control/API/Postgres đạt, quan sát Goong/marker/tiến độ thật ở3widths. Lỗi source/layer bản đồ lúc tải đầu đã sửa và quan sát lại. Xe khác đang được điều khiển không bị dừng; testactor02 đã dừng. Report159 có receipts/ảnh. Không reset/rolloutDBhiện tại, không coi Goongapproval là phép backup/xóa; Task158 còn gate riêng.

- Task160 đang làm:4chỉnh UI Web theo user; không API/DB. Task159runtime cách ly vẫn dùng để kiểm chứng.

- Task160 source4điều chỉnh đã triển khai: toggle route mainmap,focushide/z80,popupfade,stagger/reducedmotion,subtypeicons. Web157tests/build đạt; browserrouteon/focus1visible7hidden/icon6glyph vàdelayinitialđãxem, ảnh reportmap-interactions-160. BrowserbịdisabledWorksettings trước nghiệmthuclose/outside/filterreplay/responsivecuối nên taskcònĐanglàm phần kiểmchứng này; không DB/APIchanges.

- Task161: đã cài Impeccable projectskill và áp dụngpolish hẹp detail/map, chờbrowservisualQA. Reportimpeccable-161; khôngDB/dependencychange.

- Task162 hoàn thành2026-10-30: user đã duyệt fullbackup/restore và rollout DBchính. Backupmãhóa restorecontainer riêng khôngmạng,32bảng cũ nguyênvẹn; migration29/30 đãáp loca_db,signature/quyền/roleAPIthậtđạt. API3000/khách5173/cửa hàng5174 chạy; UIđặttrước2bánh→accept→traođổi→READY/tảilạivàSQLv5/5events/0positionsđạt. Report docs/reviews/main-preorder-162/README.md. Gatebackup/migration158 đã được giải quyết; khôngresetaccounts hoặc deployserverkhác. Chưa regressionride/shippingtoànbộ trênDBchính; Task160/161visualQA vẫnriêng.

- Task163 đang làm: user yêu cầu luồng chính như đặt xe. Đang tích hợp panel đặt trước vào Home, thông báo và CTA cửa hàng; giữ nghiệp vụ/schema. Cần nghiệm thu lại trên hai site bản đồ chính, không lấy trang riêng162 làm bằng chứng thay thế.

- Task163 hoàn thành phạm vi2026-10-30: đặt trước trên Home/map chính, CTAchi tiết/menu/thôngbáoHome/panelquán/traođổi/READY/hủy đãclickthật trên5173/5174 vớiAPI3000/loca_db. SQLREADYv5/0positions;390pxkhôngtràn; panelđặtxevẫnmởđược. Build/typecheck/157Webtestsđạt; reportmap-preorder-163. KhôngDB/migration mới, khôngshipping/tấtcảoffline/GPSvậtlý. Hai tab bàn giao trên bản đồ, trangriêng chỉcònchobáocáo/lịchsửchi tiết.

- Task164 đang làm2026-10-30: tổ chức lại UI theo feedback user: tabsdịchvụ/menu3preview/CTA tại menu, chọnmóntrựctiếp→kiểmtra; quánhàngđợiactive/history, đỏtừchối+lýdo; bỏchat/nộidungtựnhập trongluồngchính. Khôngschema/DBchanges; cầnbuild/browserhairole/nhánhreject.

- Task164 hoàn thành2026-10-30: tabdịchvụ/preview3menu/CTAđúngvịtrí, chọnmóntrựctiếp→chốtriêng; quánhàngđợi/lịchsử/chi tiếtmón/đỏtừchối+lýdo, chatẩn. UIchính2phíaQA164REJECTEDv2/READYv3/0positionsđạt, phiênuserACCEPTEDv2giữnguyên.390/768/desktop/tối/Di chuyểnđãxem; build/typecheck/164tests/diffđạt. Reportpreorder-ui-164; khôngDB/migration/dependencychange. Hai tab giữởmenukhách/lịchsửquán; emulationđãxóa.

- Hiệu chỉnh nhỏ sauTask164 theo user: MenuDishList dùng duy nhất icon UtensilsCrossed khi không có ảnh/ảnh lỗi; bỏ toàn bộ minh họa SVG suy theo tên món. Giữ ảnh thật của quán.14tests MenuDishList/ConnectionFacts và diffcheck đạt; khôngDBchange.

- Task165 đang làm2026-10-31: useryêu cầu chỉ8dịchvụ theo bảngmới, đúng10account/mật khẩu, subagentmô tả tựnhiên, demoquántráicây. Backupmãhóamớiđạt,10accountlogin/role/mật khẩuđúng,API3000chạy. Dịchvụchưatạo vìAPIbắtphone/website; auto-reviewtừchối tựgánexample.comchưaduyệt. Đãhỏiusercontactthật hoặcduyệtrõwebsite mẫu, đangchờ; chưa ghiwebsite hoặcxóadịchvụcũ. Scriptreconcile-services-165 cóguardcontact-file/allow-demo-contact, khôngchạytiếpkhichưacótrảlời.

- Task165 hoàn thành2026-10-31: userduyệtsđtgiả/websitecáicócáikhông,gatecontactđãgiảiquyết. Đúng10accountbảngmớilogin/role/password; mainchỉ8dịchvụđúngtên/chủ/tọađộ/tuyến8/7/22,4dịchvụthừaxóamềm,giữlịchsử. API3000/session92335,Web5173/session57304,5174/session2074chạy; ViteDEVđiểmkháchđúngbảng,khôngenvfile. Demo2UIkhách/tiệmtráicây2ổivà1thậpcẩm→READYv3/3events/0positions/lịchsử1đạt. Reportreceiptảnhservice-reconcile-165; scriptmặcđịnhdryrun8/8đạt,nodecheck/diffđạt. Khôngmigration/resetaccountsngoàibảng/simulatorstart. Hai tabgiữđúngaccountkháchvàtiệm.

- [Task166](TASK_17.md) hoàn thành phạm vi thiết kế2026-10-31: [Du lịch và UC](../docs/product/TOURISM_DESIGN.md), hai hình UML/nguồn chỉnh sửa và model TOURISM bổ sung. Du lịch độc lập Dịch vụ, mặc định; chỉ ADMIN thêm/sửa/nhập, USER báo cáo. Kiểm tra tài liệu/MDJ và ảnh; chưa triển khai API/UI/DB hoặc mở StarUML trực tiếp.

- [Task167](TASK_17.md) hoàn thành bước1: [thiết kế Du lịch hiện hành](../docs/product/TOURISM_DESIGN.md) dùng profile1–1 và6bảng, sửa trực tiếp; MDJ/từ điển/SRS/UC01–11/ảnh đã đồng bộ. Không có bảng nguồn/lịch sử nhập. Kiểm tra tính nhất quán đạt; chưa triển khai schema/API/UI hoặc applyDB. Bước tiếp theo là schema/API quản trị.

- [Task168](TASK_17.md) hoàn thành source bước2 Du lịch: migration6bảng chuẩn bị, API quản trị/validation/quyền ADMIN và26test mới; build và API240/240 đạt. [Bàn giao API](../docs/architecture/tourism-admin-api.md). Chưa chạy migration vào bất kỳ DB, chưa nghiệm thu SQL/HTTPthật. Tiếp theo nghiệm thu PostgreSQL/PostGIS cách ly được phép trước DBhiện tại; publicGeoJSON/UI/import/report workflow vẫn bước sau.

- [Task169](TASK_17.md) hoàn thành: toàn bộ admin API và Du lịch dùng /admin, không api/v1; client và script gọi đã đồng bộ. [Danh mục102route](../docs/architecture/rest-routes.md); API/adminbuild,240APItests,5script syntax/diffđạt. Chưa runtimeadminUI/toànbộHTTP hoặc migrationDu lịch; Task168 SQL vẫn chưa ápDB.

- [Task170](TASK_17.md) đang làm: tích hợp Du lịch vào root bản đồ thật và admin/tourism; publicGeoJSON/import/report source đã bổ sung,31testDu lịch đạt. RuntimeAPI3000/Web5173/Admin5174 mởlại; Goongthậtđãxem. DBchưa có6bảng; câu hỏi quyền migration+nạp địa điểm thực tế đang chờ, chưa tựáp. Chưa toàntrình runtime.

- [Task171](TASK_18.md) đangQAcuối theo feedback user: một workspace/map được giữsống, đổi layer Du lịch/Dịch vụ/Cảhai; detail ảnh thật và hierarchy mới, bỏ nguồn/geocode. Browser12toggle cùnginstance/0requestnền;168Webtests/buildđạt. APIstart:prod3000/session44454,Web5173/Admin5174; schema và3điểm thật đãáp theo phép user ở170. Không rollout/schema mới trong171.

- Cập nhật theo user20:14 ngày2026-10-31: navigation Bản đồ / Danh mục (trang card chưa làm, mục tạm disabled); mặc định both, bộ lọc Cả hai / Danh mục / Dịch vụ ở dưới, bộ lọc riêng theo lớp. Browser desktop/390px đã xem, marker dịch vụ ẩn đúng khi chọn Danh mục, đổi ba lớp cùng mapID. Sửa overflow-clip khung map để focus không cuộn thanh navigation ra ngoài. Web build và168tests đạt; API245tests đạt ở QA trước đó. Runtime mở lại Web5173/session36666 và API3000/session53921. Khôngschema/migration mới.

- Hiệu chỉnh tiếp theo user: bộ lọc gộp một hàng, trái Du lịch / Dịch vụ / Cả hai; phải cuộn ngang các bộ lọc riêng. Tourism dùng Teleport vào host cùng hàng, không overlay hàng riêng. Cả hai cho phép hai nhóm lọc. Web build/typecheck đạt, browser cùng mapID,390px không tràn body. Ảnh filter-row-services.png.

- [Task172](TASK_18.md) hoàn thành: bốn danh mục Du lịch dùng nút icon, bỏ place_kind khỏi model/API/admin/DB theo phép user. Migration/rollback rehearsal đạt, counts giữ nguyên; build3app,168Webtests/32tourismtests và HTTP/browserthật đạt.

- Điều chỉnh UI tiếp theo: khi chọn Cả hai, hai custom list Danh mục du lịch / Danh mục dịch vụ thay hai hàng nút; chọn riêng vẫn giữ nút icon. Component MapCategorySelect dùng chung, chọn độc lập, có Tất cả, đóng ngoài/Escape, điều hướng phím. Build/typecheck đạt; browser đã chọn Di tích lịch sử và Ăn uống độc lập, ảnh combined-custom-lists.png. Không DB/API changes.

- [Task173](TASK_18.md): sidebar ba tab Yêu cầu của tôi / Đang xử lý / Lịch sử, phân nhóm dữ liệu của chính user, lịch sử tập trung; nút tạo riêng.173tests/build đạt, browser lịch sử thật/mở chi tiết đạt; chưa chạy lại vòng nghiệp vụ hai role.

- [Task174](TASK_18.md): tạo nhu cầu công khai theo danh mục cha, màn riêng/Back/ẩn tabs, bỏ chọn direct/loại con. API/Web build,250APItests/173Webtests và browser form/back đạt; không migration hoặc tạo demand giả trên DBchính.

- [Task175](TASK_18.md) hoàn thành2026-11-01: UIhai site publicĂnuống/10p→marker→offer→select→hai bênhoàntất→Lịchsử. ReceiptCOMPLETED/1offer/2confirms/0GPS/AVAILABLE. SửagenericACCEPTEDkhôngdùngrideUI;250APItests/174Webtests/buildđạt. Report public-request-live-175, hai tabđangmở.

- [Task176](TASK_18.md) hoàn thành: thêm site xíchlô5175; demoDi chuyểnpublic→offer→select→2confirm→COMPLETED. Receipt/ảnhcyclo-live-176,giữ3tab. RuntimeCORSthêm đúnglocalhost5175, khôngsource/.env/migrationchange; khôngdemoGPSchuyểnđộng.

- Theo yêu cầu mởtabđiềukhiểngiảlập2026-11-01: control5190/session87219 dùng5phươngtiện hiện cóTask165 (2xíchlô/2xedulịch/buýt14),đềuChưachạy/0positionsđãphát. Configriêng0600 tại/tmp/loca-simulator-control-177.json, không đưacredentialvàorepo; API3000hiệncó. UI5190đãmởvàgiữtab, ảnhcyclo-live-176/simulator-control.png. Khôngtựchạyactor hoặcđổiDB/schema/source.

- [Task177](TASK_18.md) hoàn thành: yêu cầu đã nối kết không khóa UI/router, Đang xử lý mở lại được; tiến độ READY/ARRIVED + thông báo global và xác nhận hành động nguy hiểm. 254APItests/179Webtests/build/diff đạt; hai luồng thật food/travel COMPLETED, report request-continuity-177. Không migration; thông báo trong ứng dụng, chưa OS push.

- [Task178](TASK_18.md) hoàn thành: online lease90s/heartbeat20s, logout tắt ngay, map/booking thống nhất;264API/180Web/13Flutter vàbuild/analyze/diff đạt. Browser/HTTP thật tiệm1→logout0, expiry95sđạt; report online-presence-178. Không migration; dịch vụ thử đã offline, muốn hiện cần bật lại.

- [Task179](TASK_18.md) hoàn thành: hợp nhất controller online/trạng thái/di chuyển; mặc định mới offline, foodBUSY nhận và báo chờ, travelBUSY/PAUSED không nhận mới.270API/184Web/21controller tests và2build đạt; food thật COMPLETED, Goongcyclo16updates. Report unified-simulator-179; giữ controller5190, dịch vụ thử offline; khôngmigration.

- [Task180](TASK_18.md) đang làm 2026-11-02: bổ sung báo cáo Direct/Public, đánh giá theo phiên đủ điều kiện và UI Admin đồng bộ Web. SQL chỉ chuẩn bị, chưa chạy migration.

- [Task180](TASK_18.md) cập nhật 2026-11-02: source/API/UI Admin và phản hồi đã kiểm chứng 372API/192Web tests,3build đạt; browser fixture1440/768/390. Chưa nghiệm thu DB thật, migration20261102_feedback.sql chỉ chuẩn bị; chờ cho phép áp schema và kiểm tra toàn luồng.

- [Task181](TASK_19.md) đang làm 2026-11-02: đồng bộ Flutter Mobile với hệ thống hiện tại, UI liền khối và nghiệm thu trực tiếp trên trình duyệt; không migration/DB/dependency.

- [Task181](TASK_19.md) đổi hướng theo user: Mobile map toàn màn hình, khối nổi, sidebar toggle, CTA yêu cầu riêng, palette/marker/popover mềm hơn. Chỉ bản xem trước; dừng nghiệm thu UI cho đến khi user xem thiết kế.

- Task181 tiếp tục bản xem trước: thiết kế lại đăng nhập/đăng ký/xác thực email trong Mobile cho đồng bộ palette/font; giữ luồng xác thực, chưa mở lại nghiệm thu UI.

- Task181 chỉnh theo feedback: form xác thực ngắn liền sát đáy; title/form trượt ngược hướng khi đổi tab, có giảm chuyển động. Tiếp tục bản xem trước, chưa nghiệm thu UI.

- Task181 hiệu chỉnh mới nhất: animation áp dụng cả khối trắng từ ngoài màn hình lên; khối ôm nội dung và neo đáy, không kéo dư nền trắng. Chỉ preview theo user.

- Task181 bổ sung nền bản đồ mờ cho đăng nhập/đăng ký, giữ form và chuyển động; tiếp tục bản xem trước, chưa nghiệm thu UI.

- Task181 demo2026-11-02: kết nối Mobile khách/xích lô hoàn tất; kiểm duyệt2hồ sơ đạt qua Web/Admin. Mobile thiếu form đăng ký dịch vụ và nút xe báo sẵn sàng lỗi danh mục. [Bằng chứng](../docs/reviews/mobile-sync-181/DEMO.md); chưa nghiệm thu toàn bộ Mobile.

- Task181 UI bản đồ: popup gọn neo đáy, controls ẩn khi focus, chuyển động vào/ra; chi tiết xích lô390×844 đã xem, analyze/build đạt. Nhãn yêu cầu chỉnh theo kiểu tin nhắn, chưa demo lại dữ liệu mới.


- [Task182](TASK_19.md) đang làm 2026-11-03: mở lại API/Web/Admin; bản nháp [Vận chuyển](../docs/product/FREIGHT_DESIGN.md) và [kế hoạch dọn danh mục](../docs/architecture/freight-configuration-plan.md) đã chuẩn bị. Chưa sửa taxonomy: auto-review từ chối gói ẩn 8 nhóm/đổi tên vì chưa đủ bằng chứng cấu hình và phép đổi tên riêng. Chờ duyệt cụ thể; không migration hoặc sửa baseline.


- Task182 cập nhật 2026-11-03 theo xác nhận user: thiết kế/mô tả được duyệt tạm thời; đã apply inactive 8 nhóm và đổi tên van-tai thành Vận chuyển qua API quản trị. API public đúng3 nhóm; counts trước/sau11danh mục/42loại/23dịch vụ/31hồ sơ giữ nguyên. Snapshot taxonomy trước/sau tại docs/reviews/freight-182; gate auto-review trước đã giải quyết. Bộ lọc Web lấy active taxonomy; chưa triển khai schema/form freight. Task182 còn Đang làm phần triển khai tiếp theo, không còn chờ duyệt dọn danh mục.


- Task182 cập nhật theo yêu cầu xóa hẳn DB ngày2026-11-03: đã DELETE transaction5 nhóm không có services/service_requests tham chiếu (Thực phẩm & Nông sản, Làm đẹp & Chăm sóc, Du lịch & Lưu trú, Y tế & Sức khỏe, Giải trí & Thể thao),17loại hình và24liên kết type-module; không xóa config_modules/dịch vụ/hồ sơ. Còn6nhóm trongDB:3nhóm chính active và3nhóm cũ inactive có8hồ sơ tham chiếu (gộpDi chuyển5/Sửa chữa1/Tạp hóa2). Đã hỏi user quyết định xóa hồ sơ/lịch sử liên quan hoặc phân loại lại trước khi xóa3nhóm còn lại. Chưa thực thi phần phụ thuộc. Admin mặc định lọc active và có nút hiện mục ngừng sử dụng; typecheck đạt.


- [Task183](TASK_19.md) đang làm2026-11-03: đối chiếu bảng11account, lưu bản riêng owner-only và quy tắc cleanup trongAGENTS. Chưa xóa14account/15hồ sơ ngoài bảng do auto-review chặn lịch sử phụ thuộc;1admin liên quan lịch sử giữ lại cần phương án riêng. [Chi tiết](../docs/reviews/freight-182/account-cleanup-status.md). ID mới nhất183;TASK_19 có3task181–183.


- [Task184](TASK_19.md) đang làm2026-11-03: bổ sung Giao hộ24h vào bảng12account, loginHTTP200; chờ liên hệ công khai để tạo hồ sơ.18domain testsđạt; testruntimeWeb/Mobile chưa chạy,Flutter chưa thấyCOLLECTION. [Kế hoạch](../docs/architecture/shipper-184-test-plan.md). ID mới nhất184,TASK_19 có4task.


- Task184 cập nhật2026-11-03: liên hệ user đã cung cấp, hồ sơ Giao hộ24h APPROVED vàdeliveryđãbật; API direct/public lấy→giao→nhận COMPLETEDv5/v6đạt. WebUIthấyshipper/form/hịchsử;chưafullUI2phía. FlutterchưacóCOLLECTION nênMobilechưađạt,khôngthaygenericrequest.2phiênQA184và11events/11commandsđãdọn,IDcòn0;giữaccount/hồsơ. Bằngchứng docs/reviews/shipper-184/README.md. CònĐanglàm: UItoàntrình/vùnghủy-lỗi/tíchhợpMobile.


- Task183 cập nhật2026-11-03 sau user xác nhận rõ xóa lịch sử test: đã COMMIT dọn13user/15service/7connection sessions/43booking requests và rows phụ thuộc; giữ11user hiện hữu/9service trong bảng,5connection sessions của phạm vi giữ. DB còn3category/13type. Admin cũea47ee92 bịDEACTIVATED+deleted_at và revoke refresh; giữ1bản ghi tác giả do hồ sơ published/Du lịch tham chiếu, chưa hard-delete để bảo toàn lịch sử. Không gán reviewer/tác giả sang admin chính. Giao hộ24h giữ nguyên; account Chuyển trọNinhKiều2 chưa được tạo. Không còn15hồ sơ ngoài bảng;13account ngoài bảng đãharddelete. Còn giới hạn:1historical actor tombstone trongDB,khôngđăngnhậpđược.


### Sửa marker di động — 2026-11-03
- Điều traDB: Giao hộ24h đã cólive_location đúngđiểmđầu, nhưnglocation_sharing_enabled=false; nhận định trước về thiếu tọa độ là sai.
- Sửa createService: presence của mobile dùng tọa độ nhập làm live_location và bật sharing ban đầu; vẫnOFFLINE/PENDING, chỉ lên public sau duyệt và online. Fixed giữsharingfalse. Không đổi hành vi opt-out của hồ sơ hiện có hoặc reset vị trí khi bậtonline.
- Giao hộ24h được bậtsharing qua API đúng yêu cầu; không ghiđèlive_location. Nearby và browser thấy marker Đang đứng yên. Offline→hidden,online→visible,ST_AsText vịtrígiữnguyên.
-14/14tests mobile-initial-location/operating-state/map-visibilityđạt; APIbuildđạt. Khôngtạoaccount/service/sessiontest. Ảnh docs/reviews/shipper-184/marker-fixed.png.


- [Task185](TASK_19.md) đanglàm2026-11-03: tíchhợpĐặtgiaohàngvà2điểmlấy/giaovàomap,chungformdirect/public,gỡUIcôngcụLocalConnectionsPage.ĐangQA2role/refresh/responsive/cleanup. IDmới185,TASK_19có5task.


- Task185 hoàn thành phạm vi Web ngày 2026-11-03: Đặt giao hàng trong map, hai điểm dùng chung thao tác pick/GPS, direct/public và tiến độ/lịch sử trong hub. Gỡ hai UI công cụ cũ, mọi link chuyển map; URL cũ redirect đã kiểm tra. Hai luồng UI thật 2 role COMPLETED v5/v6, reload và quyền riêng tư đạt; desktop/390/768 đã xem. 184 Web tests và build/typecheck đạt. Hai phiên QA185 cùng 11 events/11 commands đã dọn, ID còn 0. [Bằng chứng](../docs/reviews/map-delivery-185/README.md). Không migration; Flutter COLLECTION và dẫn đường theo chặng còn ngoài phạm vi này.

- Task186 (2026-11-03) đang nghiệm thu cuối: sidebar direct riêng, delivery3bước/địa chỉ/kéo ghim, Directions2chặng, tariff3trường ?, deadline60sserver. Web187/API379tests qua. QA1862phiên đãdọn,IDs0. Còn browser2chặng/giá/help. [Chi tiết](TASK_19.md), [bằng chứng](../docs/reviews/delivery-186/README.md). IDmới186.
- Task186 bổ sung: browser2chặng/giá cơ bản đã xác nhận,Web/APIbuildđạt,18targetedtestsđạt. Còn kiểm tra tương tác ? trên form; Flutter chưa mở rộng. [Ảnh](../docs/reviews/delivery-186/two-leg-route.png).
- Task186 hoàn thành phạm vi Web/API2026-11-03: nghiệm thu dấu ? trên3trường giá và hai chặng đã đạt. [Bằng chứng](../docs/reviews/delivery-186/README.md). Giới hạn Flutter/turn-by-turn như taskchi tiết; không còn dữ liệuQA186trongDB.

- Task187 đang làm2026-11-04: click tuyến→viền sáng/popover→sidebar Di chuyển/Vận chuyển; seed endpoint/currentLocation. Build và187tests cũ qua,2tests seed mới qua; còn browser2loại. [Chi tiết](TASK_19.md). IDmới187.
- Task187 hoàn thành2026-11-04: click tuyến→viền sáng/popover/submenu→sidebar2loại, seed endpoints/currentLocation và chọn lại tuyếnđạt.190Webtests/build/typecheck/diffcheckqua. KhôngDBtest. [Bằng chứng](../docs/reviews/route-request-187/README.md).

- Task188 đang làm2026-11-04: tíchhợp/chuẩnhóa Flutterdelivery3bước/hub/map/routes/giá/provider, giữAPI.39testsqua, cònảnhFlutterWebvàcheckcuối. KhôngAndroid/iOSkếtnối,khôngDBtest. [Thiết kế](../docs/architecture/mobile-delivery-workspace.md). IDmới188.
- Task188 hoàn thành phạm vi tíchhợpFlutter2026-11-04:43tests,analyzerNoissues,buildWebexit0. Đã xemUI390sáng/320tối,đóngdraft/restorethemeviewport,khôngDBtest. [Bằng chứng và giới hạn](../docs/reviews/mobile-delivery-188/README.md). Chưa cóAndroid/iOSđểnghiệmthuthiếtbịthật.

- [Task189](TASK_19.md) ngày 2026-11-05: user duyệt kế hoạch củng cố và sửa lần lượt. Đang sửa đợt 1 auth/GPS; [kế hoạch](../docs/architecture/stabilization-plan-189.md). Không migration/deploy/dữ liệu test bền vững.

- Task189 cập nhật: đợt 1 auth/GPS đã sửa và kiểm chứng API391/391 + build/diff đạt. Tiếp theo đợt2 transaction mật khẩu/refresh và chính sách access token, email; chưa DB concurrency thật. Kế hoạch và giới hạn ở tài liệu liên kết trên; chưa hoàn tất toàn bộ chương trình củng cố.

- Task189 tiếp tục: PostgreSQL tạm auth/feedback đạt và đã dọn; transaction + thu hồi access token + giới hạn OTP/mail adapter đã bổ sung. Mobile đang QA form đăng ký/chỉnh sửa trường chung. API398/Web192 trước thay đổi Mobile cuối; chờ kiểm tra tổng cuối. Chưa mail thật/device thật, còn các đợt hiệu năng/Du lịch.

- Task189 bàn giao2026-11-05: API401/Web214/Admin24/Flutter49tests,4build/analyzer/diffđạt. Đã có NodemailerSMTP(userchọn), recovery/verify/resend2client, formhồsơchungFlutter, DBauth/feedbackcáchly, Admin tests, sửaimport/catalogDu lịch và indexcapacity. [Bằng chứng/giới hạn](../docs/reviews/stabilization-189/README.md). Còn SMTPthật, schema/E2EGoong/device, editortrườngriêngMobile và tải/khóa/retentionbooking; Task189 tiếp tụcĐanglàm. Khôngmigration/.env/DBchính/commit/deploy.

- Ưu tiênhiệnhành [Task190](TASK_19.md): hoànthiệnAdmintheoyêucầuuser,tạmbỏquaNodemailer. [Kếhoạchvàmatrận](../docs/architecture/admin-completion-plan-190.md). Đanglàmđợt1analytics/menu/pendingprofiles; Task189giữphầncònlại,chưalàmtiếptrongphạmvinày. Khôngmigration/DBchính/deploy.

- Task190đợt1: analyticsADMIN/theomenu+biểuđồ7/30/90+pendingprofilequeueđãcósource; API405/Admin27tests,2buildvàPostgreSQLcáchlyđạt/đãdọn. [Bằngchứng/giớihạn](../docs/reviews/admin-190/README.md). ChưanghiệmthutoànUI/runtime/darkmode. Tiếpđợt2Dịchvụ/kiểmduyệt; khôngchuyểnSMTP/Web/Mobile. Task190Đanglàm.

- Task190 cập nhật chart theo yêu cầu mới2026-11-05: ECharts đường/tròn Dashboard, thanh Audit, số liệu theo menu; bộ lọc ngày/trạng thái/tiêu chí phối hợp và sửa filter dịch vụ danh mục/loại hình/locationType. BuildAPI/Admin, APIAdmin60/Admin28tests đạt; CUA Admin chính/dữ liệu thật1440/768/390 sáng/tối và đối chiếu lọc đạt. Không tạo dữ liệu nghiệp vụ test, không có dữ liệu test mới cần dọn; tab/Admin5174/API3000 giữ chạy. Feedback thiếu bảng nên unavailable, không migration. [Bằng chứng và giới hạn](../docs/reviews/admin-190/README.md#cập-nhật-echarts-và-kiểm-tra-runtime-thật). Task190 còn Đang làm; đợt2–6 chưa nghiệm thu đầy đủ.

- Task190 bổ sung2026-11-06: sửa sizing checkbox/select và layout nhóm lọc; thêm danh mục trong loại hình, quan hệ chức năng, phân loại Du lịch, kind báo cáo, số sao/nguồn đánh giá, trạng thái tiếp nhận/hủy/hạn chế. BuildAPI/Admin, Admin31/API106tests liên quan đạt; UI Admin chính1440/934/390 và lọc thật đạt. Không dữ liệu nghiệp vụ test/migration; nguồn đánh giá DB thật còn thiếu. [Chi tiết](../docs/reviews/admin-190/filters/README.md). Task190 tiếp tục Đang làm.

- [Task191](TASK_20.md) nhận2026-11-07: user chuyển ưu tiên Mobile/bật server/thử tài khoản. Đã thêm editor phương tiện/khu vực/giá tham khảo, API3000 và FlutterWeb5173 chạy;11/12account login/read/logout200 sau alias đã xác nhận, Chuyển trọ Ninh Kiều2 trả401. Không dữ liệu nghiệp vụ mới/migration. Đang kiểm tra cuối; còn UI owner/toàn trình2phía/device. [Bằng chứng](../docs/reviews/mobile-191/README.md).

- Task191 kiểm tra cuối:51/51Fluttertests+analyzer+buildWebđạt;3/3transporttests sau bổ sung regression cuộn đạt (tổng52test hiện có). Còn nghiệm thu UIowner/toàntrình2phía/device, không tuyên bố toàn bộMobile hoàn tất.

- Task191 sửa phản hồi UI: thẻ khám phá hết lỗi click xuyên xuốngMapLibre, browser mở/đóng/mở lại đạt. TabMobile chuyển http://localhost:5173/preview.html có khung390×844 cố định; analyzer/13workspace tests/diffđạt. [Ảnh](../docs/reviews/mobile-191/mobile-discovery-fixed.png).

- Task191 bổ sung theo user: Web/Mobile ẩnPOIGoong mặc định, giữ đường/sông/markerLOCA; Webbuild vàFlutteranalyzer đạt,MobileWeb sáng/tối đã xem. Chi tiết/ảnh tại reviewmobile-191; chưa kiểm chứng native/WebUI riêng.

- Task191 cập nhật layout chọnmarker theoảnhuser: panelchi tiết52%viewport,cameraMercator512px giữmarkerphíatrên;browser390×844BếnNinhKiềuđãxem,analyzer/13tests/diffđạt. [Ảnh](../docs/reviews/mobile-191/selected-marker-layout.png).

- Task191 radar/thumbnail/testlocation: Mobile chỉhiệnđịađiểmtrongbánkínhtheotâm,thumbtròn48px. Runtime5173bậtTESTtọađộtàikhoảnđãcấp,releaseGPSmặcđịnh;[cấuhình](../docs/architecture/mobile-test-location.md).54tests/analyzerđạt,browser3km1địađiểm→1km0địađiểm. KhôngpubfixturethànhGPS/presence,khôngDBnghiệpvụmới.

- Task191 gộplisttheouser: mộtRadarResults choDu lịch/Dịch vụ trongradar,badgephânloại,sắptheokhoảngcách,bỏhaiheading/hainhóm;54tests/analyzerđạt,browser390×844đãxem. [Ảnh](../docs/reviews/mobile-191/unified-radar.png).

- Task191 cấuhìnhhiệnhành: useryêucầubỏnhãnTESTtrênUI;fixturechỉWebdebugloopbackopt-in,native/releaseGPS;localpreviewgiữtest,chưachuyểnsangchạythật. Tàiliệumobile-test-location.mdđãcậpnhật.

- Task191radartoggle: cycle1/3/5/10km,vùngradartrênmap,cameraautofitchừapanelvàmarkerrevealnhẹ;54tests/analyzer/diffđạt,browser390×844đãxem. [Ảnh](../docs/reviews/mobile-191/radar-toggle.png).

- Task191cluster/nhãnmarker:zoomxa gomnhómđếmsốkhôngmấtmục,chạmnhómbungđểchọn;nhãnIDriêngsửalệchbubble/panel.56tests/analyzer/browsernhóm3→bung→chọnChùaNamNhãđạt,khôngsửaDB/tọađộ. [Bằngchứng](../docs/reviews/mobile-191/README.md).

- Task191clusterhiệnhành: userchốttrònsốgiữa,chạmnhómzoomtáchphâncấp,bỏspiderfy/dâynối. Browser3→2+1→markerlẻvàtest4→3+1→táchtiếpđạt;analyzersạch. [Bằngchứng](../docs/reviews/mobile-191/README.md).

- Task191 cập nhật tài khoản Mobile: trang riêng, cá nhân/dịch vụ sở hữu/CRUD/trạng thái nhanh và semantics; 62tests toàn bộ, kiểm tra lại5account tests/analyzer đạt. UI tiệm trái cây390×844 đã xem; giữ dịch vụ, không submit sửa/xóa thật. Chi tiết [Task191](TASK_20.md), [review](../docs/reviews/mobile-191/README.md). Còn nghiệm thu thiết bị/toàn trình.

- Task191 theo phản hồi UI mới: hồ sơ làm tâm điểm (cover/avatar/thông tin đầy đủ), dịch vụ dạng hàng với điều khiển phải. 8accounttests/analyzer đạt; xem reviewmobile-191 ảnh account-profile-*. Không đổi dữ liệu tài khoản.

- Task191 selfmarker: sheet địa chỉ hiện tại và tối đa2dịchvụ sở hữu có toggle, linkaccount;4tests/analyzer/browserđạt. Không đổi dữ liệu dịch vụ thật, không đổi nguồn fixture/GPS. Chi tiếtTASK_20/reviewmobile-191.

- Task191 camera chỉ đường: fit đủ tuyến+2đầumút+nhãn trong vùng trống, tự căn sau resize;109tests/analyzer đạt, browser390/320 đã xem. Chi tiếtTASK_20/reviewmobile-191. Không đổi API/DB/GPS.

- Task191 sửa lỗi còn tuyến sau khi thoát: dọn route và hủy response/camera chờ, trở lại radar;111tests,2regression chạy lại/analyzer đạt. Browser đã kiểm tra, xem TASK_20/reviewmobile-191.

- Web giao hàng 10/11/2026: chỉnh timer nổi bật hai role, badge/địa chỉ/chi phí, modal lý do hủy riêng, tab có số lượng và thẻ Chi tiết; marker/chặng đồng màu, chọn tuyến làm mờ chặng khác, popover gọn. Web226tests/build/diffcheck đạt; CUA sáng/tối375/940/desktop đã review bằng fixture trong bộ nhớ, không tạo dữ liệu nghiệp vụ DB. [Bằng chứng và phạm vi](../docs/reviews/delivery-ui-20261110/README.md). Hai tab5173/5174 giữ để user test.


- Ưu tiên hiện tại10/11/2026: [Task192](TASK_20.md) hoàn thành triển khai thử luồng kết nối vận chuyển gọn theo user duyệt: hai địa chỉ/đề nghị → trao đổi → kết thúc; busy do tài xế chủ động mở lại.233Web/62API/7Mobile tests,15kiểm chứng PostgreSQL cách ly, analyzer và3build đạt; UI375/940/desktop sáng/tối đã review. Không DB chính/migration. [Bằng chứng và giới hạn](../docs/reviews/connection-192/README.md). Tiếp: user tạo yêu cầu mới trên5173/5174; phiên cũ giữ nguyên. Chưa nghiệm thu native/toàn trình Auth/HTTP/UI với DB chính.

- Task192 bổ sung UI chọn vị trí: Quay lại có nền/icon; UI phụ ẩn hoặc làm mờ và inert, map vẫn chọn được; Esc/Tab/focus và giữ nháp đã kiểm tra.73tests/build/diffcheck đạt, CUA940/375 đã review; không tạo yêu cầu mới. [Bằng chứng](../docs/reviews/connection-192/README.md).

- Hoàn tất phạm vi triển khai thử [Task193](TASK_20.md) ngày11/11: chính sidebar là cửa sổ chat, Quay lại kết nối giữ nháp; kết thúc thu hồi chat và tự về Lịch sử.240Web/69API/8Flutter tests,2build/analyzer và Socket.IO cách ly đạt; DB cách ly18checks của phiên trước đã dọn. [Bằng chứng/giới hạn](../docs/reviews/chat-193/README.md). Web realtime; Flutter còn polling1/5giây, chưa native/toàn trình DB chính. API3000/Web5173/5174 giữ chạy để user thử. Không migration/DB chính/commit/deploy.

- Task193 phản hồi giá11/11: giá cấu hình shipper giữ hiển thị sau kết nối, Ghi chú tách riêng; Web có biểu phí/màn hình xem đề nghị/map price, Flutter phục hồi giá. [Review](../docs/reviews/chat-193/README.md#bổ-sung-theo-phản-hồi-giá--11112026). Không sửa dữ liệu thật.

- Hoàn thành [Task194](TASK_20.md)11/11: gỡ bận lịch sử; nhận tự BUSY/ngừng tiếp nhận, kết thúc tự phục hồi tiếp nhận, giữ PAUSED/OFFLINE chủ động.243Web/84API/8Fluttertests,2build/analyzer,26PostgreSQL RAMchecks và browser Tiếp tục→Hàng hóa đạt. [Bằng chứng/giới hạn](../docs/reviews/availability-194/README.md). DB tạm/container đã dọn, không sửa dữ liệu thử DB chính/migration. API3000/Web5173/5174 giữ chạy; user thử phiên mới.

- Hoàn thành [Task195](TASK_20.md): demo giao hộ riêng,56điểm đúng đích,30/30quyền/cách ly/sau đóng;245Web/70APItests và2build đạt. [Review](../docs/reviews/connection-demo-195/README.md), [cách chạy](../tools/simulator/connection-demo/README.md). Instance RAM/API3015/Web5183–5185 giữ để user xem, lượt mới tạm dừng sau8điểm; bấm Tiếp tục. Scope/ID trong handoff.json, cleanup:false có chủ ý; vòng cũ đã dọn. Không DB chính/migration. API3000/Web5173/5174 đã khôi phục sau crash.

- [Task196](TASK_20.md) (2026-11-11) — LOCA Demo báo cáo tách riêng, [dashboard 5195](http://127.0.0.1:5195/). [Hướng dẫn](../tools/simulator/report/README.md) và [review](../docs/reviews/report-demo-196/README.md). Dữ liệu chính chỉ đọc; vai Chuyển trọ Ninh Kiều 2 thiếu bản ghi hoạt động.

- [Task197](TASK_20.md) — Hoàn thành cập nhật tiến độ vận chuyển và thanh thao tác đáy Web. Đã kiểm chứng UI shipper và luồng tiến độ trên PostgreSQL tạm.

- [Task198](TASK_20.md) — Hoàn thành phạm vi báo giao đóng phiên, xác nhận tại Lịch sử và tự hoàn tất sau 72 giờ. Đã kiểm thử PostgreSQL tạm. Chưa thử GPS thiết bị thật.

- [Task199](TASK_20.md#task199--rà-soát-luồng-dịch-vụ-di-chuyển-theo-luồng-giao-hàng) — Đã chỉnh luồng đặt xe trên Web/Mobile và kiểm chứng hồi quy. Chưa nghiệm thu chuyến hai bên với GPS thiết bị thật.

- [Task200](TASK_20.md#task200--quyền-chức-năng-theo-module-và-duyệt-sức-chứa) — Đã bổ sung kiểm tra quyền module và duyệt đề xuất sức chứa đặt xe. Còn nghiệm thu thao tác giữa chủ dịch vụ, Admin và khách.

- [Task201](TASK_21.md#task201--duyệt-sức-chứa-cùng-hồ-sơ-dịch-vụ) — Thay quy trình duyệt sức chứa riêng bằng duyệt cùng hồ sơ dịch vụ, khôi phục biểu đồ và tách khu vực xử lý báo cáo.

- [Task202](TASK_21.md#task202--cấu-hình-thời-hạn-theo-chức-năng-dịch-vụ) — Chính sách thời hạn đã có theo chức năng. Còn nghiệm thu lưu trên Admin và gửi yêu cầu từ tài khoản thực.

- [Task203](TASK_21.md#task203--bản-đồ-hệ-thống-quản-trị) chỉnh bản đồ quản trị với hai lớp và luồng tracking; xem hồ sơ task để biết kiểm chứng và giới hạn.

- [Task204](TASK_21.md#task204--báo-cáo-và-đánh-giá-sau-kết-nối) — Đã đưa phản hồi vào hộp thoại trên bản đồ và gỡ trang riêng. Đã áp ba migration trên DB phát triển. API công khai trả 200; luồng nghiệp vụ đạt trên PostgreSQL cách ly, dữ liệu thử đã rollback. Còn nghiệm thu đăng nhập hai vai trò trên DB phát triển.

- [Task205](TASK_21.md#task205--đánh-giá-trực-tiếp-dịch-vụ) — Đã áp migration trên PostgreSQL phát triển theo xác nhận của người dùng. API đã bật đánh giá trực tiếp và kiểm tra ghi thử đã rollback.

- [Task206](TASK_21.md#task206--tuyến-di-động-và-trạm-xe-buýt-14) — Ba hồ sơ đã được duyệt và bộ giả lập phát triển đã nạp cấu hình mới. Còn kiểm tra cờ trạm trên thiết bị Flutter thật.

- [Task207](TASK_21.md#task207--rà-soát-flutter-và-cài-thử-trên-redmi) — Đã rà soát, cập nhật nhận diện và cài Flutter debug lên Redmi Note 8 Pro. 124 kiểm thử đạt, bản đồ mở và API trả 200 từ máy qua ADB reverse. Còn nghiệm thu hai vai trò, push và la bàn trên thiết bị thật.

- [Task208](TASK_21.md#task208--thử-thông-báo-phản-hồi-trên-android) — Android đã nối thông báo đặt xe, đặt món, giao hàng, chat, tiến độ và kết quả báo cáo. Migration đã áp trên PostgreSQL phát triển. Redmi đã phát âm khi app mở và chạy nền, gồm một đơn đặt món thật. Còn kiểm tra chuông lặp khi khóa máy và các luồng thật còn lại.

- [Task209](TASK_21.md#task209--phiên-đăng-nhập-và-vị-trí-dùng-chung) — Migration đã áp và thử HTTP cách ly đạt cho phiên duy nhất, GPS mới, GPS hết hạn và điểm mô phỏng. APK 2009 đã build. Còn cài và nghiệm thu trên Redmi khi ADB nhận máy.

- [Task210](TASK_21.md#task210--hoàn-thiện-xác-thực-email-và-khôi-phục-mật-khẩu) — Hoàn thành mã nguồn và kiểm thử cách ly auth tối thiểu; giữ Nodemailer/SMTP. [Bằng chứng](../docs/reviews/auth-210/README.md). Nghiệm thu thật Gmail đạt sau khi người dùng cập nhật SMTP: tài khoản đã ACTIVE, login/me 200, logout/thu hồi phiên đạt; giữ tài khoản để test. API 3000/Web 5174 đang chạy. Chưa nghiệm thu reset qua hộp thư thật hoặc auth trên thiết bị vật lý.

- [Task211](TASK_22.md) hoàn thành mã nguồn la bàn Android dưới 100 m; 145 Flutter tests/analyzer phạm vi đạt, Redmi đã hiện mũi tên theo đích mô phỏng bốn hướng và tự ẩn ở 120 m. Bản 2011 đã cài qua USB; demo cũ đã dừng và được thay bởi Task212. [Bằng chứng/giới hạn](../docs/reviews/compass-211/README.md).

- [Task212](TASK_22.md) hoàn thành phạm vi sửa/kiểm thử: Xích lô chú tư dùng GPS thật, độ lệch dịch vụ 4.65 km → 0 m; FIXED theo điểm đăng ký và owner có quản lý/chỉ đường. APK2012 đã cài qua USB, giữ màn la bàn riêng khoảng 55 m tới Xích lô anh Tài (actor-03 ONLINE/manual). 150 Flutter/154 API tests, analyzer phạm vi, typecheck runtime API và Web build đạt. [Bằng chứng/giới hạn](../docs/reviews/location-navigation-212/README.md).

- [Task213](TASK_22.md) hoàn thành giả lập trong Admin có xác thực ADMIN và purge được duyệt. Bộ nguồn14 tài khoản, DB13 hợp lệ (thiếu Chuyển trọ Ninh Kiều2, không tự tạo), 0 ngoài nguồn/0 xóa mềm; giữ mail test và35audit, chuyển tác giả du lịch sang Admin hiện hành. Browser chạy tuyến/reset đạt; 217API/6Web/12Flutter tests, Admin build/typecheck đạt. APK2013 đã cài USB; chưa nghiệm thu lại cảm biến toàn bộ trên bản2013. [Bằng chứng](../docs/reviews/admin-simulation-213/README.md).

- Bổ sung Task213 (19/11/2026): đã khôi phục hai chế độ Theo cấu hình / Thủ công và khung nhóm tài khoản; browser chạy thử cả hai đạt, 83 API tests và build/typecheck đạt. [Chi tiết](TASK_22.md).

- Cập nhật Task213 (19/11/2026): bấm map áp dụng ngay, khóa3giây ở UI/API; đã sửa marker người dùng thiếu GPS bằng điểm cấu hình có nhãn và căn camera. Browser kiểm chứng một marker/một audit khi bấm dồn;85API/6Web tests và build/typecheck đạt. [Chi tiết](TASK_22.md).

- [Task214](TASK_22.md#task214--bong-bóng-và-chỉnh-sửa-yêu-cầu-vận-chuyển-công-khai) hoàn thành mã nguồn/kiểm thử cách ly: bubble vận chuyển, sửa/hủy trước kết nối; Di chuyển đích tùy chọn, Vận chuyển đủ hai điểm. 121 API, 116/117 Web (1 assertion owner directions cũ), 52 delivery/marker chạy lại đạt, API/Web build và browser390px đạt. Không DB chính/Mobile; [bằng chứng](../docs/reviews/public-delivery-214/README.md).

- [Task215](TASK_22.md#task215--dọn-định-nghĩa-cũ-và-triển-khai-sửa-chữa--cứu-hộ) hoàn thành mã nguồn/dữ liệu phát triển: 0 xóa mềm; gỡ preset/seed cũ; thêm Sửa chữa & Cứu hộ sáu loại, yêu cầu một điểm đến hỗ trợ, Mobile lấy taxonomy API khớp Web. 207API/308Web/154Flutter, builds/analyzer và 8 kiểm tra PostgreSQL rollback đạt. APK2015 đã build, chưa cài/nghiệm thu thiết bị thật vì ADB không có máy. [Bằng chứng](../docs/reviews/repair-assistance-215/README.md).

- [Task216](TASK_22.md#task216--mở-ba-web-kiểm-thử-với-tài-khoản-cứu-hộ-24h) hoàn thành chuẩn bị test: tạo/giữ đúng Cứu hộ24h, hồ sơ được duyệt/nhận hỗ trợ capacity1/AVAILABLE. Ba Web đăng nhập và giữ mở:5173 khách,5175 cứu hộ,5176 Giao hộ24h; API3000. Nguồn15/DB14users,13services; không tạo booking thử.

- [Task217](TASK_22.md#task217--chuẩn-hóa-sidebar-yêu-cầu-và-tuyến-bản-đồ) hoàn thành phạm vi Web: một header/body/footer, ô vị trí tìm–bản đồ–bản thân, tuyến tự động khi xem yêu cầu. 321 tests/build và browser desktop/390px đạt; API3000/Web5173/5175/5176 trả200. [Bằng chứng/giới hạn](../docs/reviews/map-request-sidebar-217/README.md).

- [Task218](TASK_22.md#task218--đồng-bộ-trạng-thái-từ-chối-hồ-sơ-dịch-vụ-lần-đầu) hoàn thành: từ chối profile lần đầu đồng bộ service REJECTED; Admin chỉ duyệt đối tượng PENDING hợp lệ. Đã sửa đúng bản ghi người dùng chỉ ra, giữ nguyên2profile; 129API/49Admin tests,2build và browser thật đạt. [Bằng chứng](../docs/reviews/service-review-218/README.md).

- [Task219](TASK_22.md#task219--thiết-kế-lại-bảng-điều-hướng-bản-đồ-với-nền-đặc) hoàn thành Web: HUD nền đặc, đích đến/ETA/quãng đường rõ, footer đủ nhãn/nút44px; map tránh bảng và cụm nút. 335tests/build, Web thật desktop/390px và preview dark/320px đạt. [Bằng chứng](../docs/reviews/navigation-hud-219/README.md).

- Hoàn thành [Task220](TASK_22.md#task220--chuẩn-hóa-di-động-lộ-trình-tuyến-và-đường-thủy): chuẩn hóa loại vị trí/cách vận hành, hồ sơ trạm JSONB và đường thủy nối điểm trong phạm vi đã duyệt. [Thiết kế](../docs/architecture/service-movement-220.md). Không migration/tài khoản mới.

- Task220 cập nhật21/11: mã nguồn xong,165API/337Web/156Flutter/3build/analyzer và live đường thủy đạt. User đã cho phép Goong cho hai xe du lịch; đủ8/8hồ sơ MOBILE chuẩn hóa, hai xe version3/Lộ trình8/7điểm/không trạm, giữ version cũ. DB/API công khai đã đối chiếu,0PENDING. [Bằng chứng](../docs/reviews/service-movement-220/README.md). Chưa thiết bị/GPS thật.

- Bàn giao Task220: API3000 đã khởi động lại và kiểm chứng hai hồ sơ công khai; ADMIN script đã logout. Web/Admin và giả lập không khởi động lại trong đợt cuối. Không còn điểm chờ Goong; receipt/giới hạn xem tài liệu review.

- [Task221](TASK_23.md) hoàn thành sửa KT01–KT05 và dropdown nhiều kiểm thử trên Sheet;68API/341Web/builds/SQL read-only/browser1440–390px đạt. Đã ghi ghi chú và trạng thái Đã chỉnh sửa; còn người dùng tái nghiệm thu thật.

- [Task222](TASK_23.md#task222--lưu-nguồn-bàn-giao-push-baseline-git-và-sửa-lỗi-trải-nghiệm-kt06-đến-kt08) (21/11/2026) hoàn thành trên nhánh mới `fix/experience-testing` (sau khi commit `ac3ab2a` và push baseline tiến độ tới Task 221 lên `origin/feat/service-request`): đã ghi nhận đầy đủ nguồn bàn giao bên ngoài (Google Doc, Google Sheet và thư mục Google Drive tư liệu cá nhân lưu riêng ngoài repo đúng `AGENTS.md`). Đã khắc phục `KT06` (không khóa màn hình khi kết nối trực tiếp, dùng chung `PublicRequestSession` trong sidebar với nút quay lại/đóng và mở lại từ `Đang xử lý`), `KT08` (bật lại đầy đủ điều khiển map trong `GoongMap.clearConnectionNavigation()` trước check `isStyleLoaded()`) và `KT07` (tự chuyển/khóa `BUSY` và tự trả `AVAILABLE` cho kết nối 2 phía khi `confirm`/`cancel`, lọc/dọn `occupied` sót cũ ở API & `OwnerServiceControls.vue`, giữ ngoại lệ `an-uong`). Kiểm chứng sau sửa cuối: `50/50` files (`542` tests) API + `nest build` đạt; `47/47` files (`343` tests) Web + `vue-tsc -b && vite build` + `git diff --check` đạt. Đã cập nhật `'Kiểm thử'!I8:K10` (`21/11/2026`, `Đã chỉnh sửa`, ghi chú kết quả & giới hạn) trên Google Sheet `Nhật ký luận văn` qua `gsheets`, giữ nguyên `H3` tab tổng hợp. Còn: nghiệm thu hai phía trên trình duyệt thật cho `kt06`–`kt08` trước khi người dùng chốt `Hoàn thành`.

- [Task223](TASK_23.md#task223--khắc-phục-kt09-lịch-sử-hủy-yêu-cầu-và-stt-10-ui-trạm-dừng-tuyến-đường) (21/11/2026) hoàn thành trên nhánh `fix/experience-testing`: đã khắc phục `KT09` (API `booking.ts`/`booking.service.ts`/`connection.domain.ts` lưu đủ `cancelledBy`/`rejectedBy`, giai đoạn hủy và lý do mặc định khi hủy trước kết nối; Web `ServiceConnectionPanel.vue`/`MapDeliveryPanel.vue`/`MapPreorderPanel.vue` hiển thị banner/callout hủy & từ chối nổi bật trong Lịch sử) và STT `10` (dòng 12 ghi nhãn `KT01` trên Sheet: `serving-route.ts`/`service-route-stops.ts` giữ metadata trạm; `GoongMap.vue` bật click cờ `.loca-serving-stop` mở popover `.loca-stop-popup` có địa chỉ reverse-geocode, mô tả, hoạt động/thời gian dừng, ảnh DB và nút `Chỉ đường`; `RouteStopDetails.vue` thu gọn mặc định kiểu toggle `Xem danh sách`/`Thu gọn`, mục gọn tên + địa chỉ ngắn và bấm để focus mở popover trên map qua `HomePage.vue`). Kiểm chứng sau sửa cuối: `50/50` files (`543` tests) API + `nest build`, `47/47` files (`347` tests) Web + `vue-tsc -b && vite build` và `git diff --check` đạt; đã ghi `'Kiểm thử'!I11:K12` = `Đã chỉnh sửa` trên Google Sheet. Còn: chưa commit/push nhánh và chưa tái nghiệm thu thao tác thật trên trình duyệt.

- [Task224](TASK_23.md#task224--khắc-phục-kt11-điều-hướng-đa-chặng-tới-trạm-và-giữ-marker-đích-khi-chỉ-đường) (21/11/2026) hoàn thành trên nhánh `fix/experience-testing`: đã khắc phục `KT11` (`service.service.ts` + `navigation.service.ts` hỗ trợ `NavigationStopTarget` và điều hướng hai chặng độc lập `Bạn → Trạm` & `Xe → Trạm`, giữ cố định đích trạm khi xe di chuyển; `NavigationHudBar.vue` hiển thị km & thời gian từng chặng; `GoongMap.vue` + `HomePage.vue` + `TourismExplorer.vue` vẽ chấm tròn đầu/cuối chặng, nhãn `.loca-route-leg-badge`, marker đích/cờ trạm, giữ feature địa điểm du lịch, giữ nguyên marker khám phá của `"Bạn"` & dịch vụ thay cho marker `"Phương tiện"` hình người giả bằng `displayedMapServices` và lọc `privateMarkers`, đồng thời phân biệt `.loca-pickup-point-disc`/`.loca-dest-point-disc` cho điểm đón/điểm đến mới; `ServiceConnectionPanel.vue` tính đủ mọi chặng `driver`/`customer`/`trip` khi chờ kết nối và xem chi tiết). Kiểm chứng sau sửa cuối: `50/50` files (`543` tests) API + `nest build`, `47/47` files (`350` tests) Web + `vue-tsc -b && vite build` và `git diff --check` đạt; đã chuẩn hóa văn phong tiếng Việt người dùng cho cột Ghi chú `'Kiểm thử'!K3:K13` và ghi `'Kiểm thử'!I13:K13` = `Đã chỉnh sửa` trên Google Sheet. Còn: chưa commit/push nhánh và chưa chạy thử lại trực tiếp trên trình duyệt.

- [Task225](TASK_23.md#task225--thực-thi-kiểm-thử-toàn-diện-kt01kt61-khắc-phục-def-01-đến-def-13-và-lập-bảng-tài-liệu-kiểm-thử) (22–23/11/2026) hoàn thành trên nhánh `fix/experience-testing`: thực thi kế hoạch kiểm thử Chương 4 toàn diện (`KT01`–`KT61`) bằng Chromium (Web/Admin thật) + Docker PostGIS/Redis + TLS SMTP + Goong stub cách ly; phát hiện và khắc phục triệt để 13 lỗi (`DEF-01`–`DEF-13`, gồm các sửa cuối cho `DEF-11` deadlock/JIT ở `booking-store.ts`, `DEF-12` watcher giữ hộp thoại ở `PublicRequestSession.vue` và `DEF-13` ép kiểu tọa độ số ở `TourismPage.vue`/`tourism-import.ts`) kèm unit test hồi quy. Kết quả sau sửa cuối: **57/57 ca E2E `Đạt` (`0 Không đạt`)** qua 7 batch (`Batch 1: 12/12`, `Batch 2: 8/8`, `Batch 3: 7/7`, `Batch 4: 16/16`, `Batch 5: 9/9`, `Batch 6: 5/5`), dọn sạch container kiểm thử; `KT33`–`KT36` giữ **`Chưa đánh giá`** (đã kiểm chứng bổ trợ API push + `flutter test` `156/156`, chờ Redmi Note 8 Pro Android 11 gắn ADB). Bộ unit test/build sau sửa cuối đạt toàn bộ: API `51/51` files (`547` tests) + `nest build`, Web `50/50` files (`364` tests) + build, Admin `8/8` files (`50` tests) + build, Mobile `156/156` (`flutter test`). Đã tạo và xác minh đọc ngược Google Sheet `Tài liệu kiểm thử` (lưu riêng trên Drive cá nhân ngoài repo, đúng 4 tab, công thức `vi_VN` `;` tính đúng `61 / 57 / 0`, `Chưa đánh giá = 4`, `100,0%`, văn phong người dùng). Còn: nghiệm thu `KT33`–`KT36` trên Redmi Note 8 Pro thật; chưa commit/push nhánh `fix/experience-testing`.

- [Task226](TASK_23.md#task226--khắc-phục-kt12-đến-kt17-về-khám-phá-bản-đồ-định-vị-và-toàn-bộ-chức-năngui-xác-thực-auth) (24/11/2026) hoàn thành trên nhánh `fix/experience-testing`: đã rà soát Google Sheet `Nhật ký luận văn` (lưu riêng ngoài repo) và khắc phục toàn bộ 6 mục `Chưa xử lý` (`KT12`–`KT17`):
  - `KT12`: gỡ bỏ nút `"Tìm ở khu vực này"` và `searchCenterOverride` trong `HomePage.vue`/`map-discovery.ts`/`map-workspace.css`, giữ vòng radar chỉ bật/mở rộng ở các mức bán kính cho phép và luôn đi theo marker người dùng.
  - `KT13`: sửa `handleLocateMe()` và nhánh lỗi `startGeolocationTracking()` trong `HomePage.vue` để khi bấm `"Quay về vị trí của tôi"`, bản đồ bay ngay về vị trí đang dùng của người dùng và giữ nguyên marker `"Bạn"` cùng vòng radar kể cả khi trình duyệt chặn hoặc chưa lấy được tín hiệu GPS mới (nếu chưa có tọa độ trước đó thì neo về vị trí mặc định kèm thông báo nhắc nhẹ).
  - `KT14` & `KT15`: bỏ nút rời `"Xác thực email / gửi lại mã"` khỏi trang đăng nhập Web (`AuthPage.vue`) và Mobile (`login_sheet.dart`), định dạng lại nút `"Quên mật khẩu?"` (`.auth-forgot-btn`); cập nhật `AuthService.loginWithManager()` trả `403 EMAIL_NOT_VERIFIED` khi tài khoản `PENDING_VERIFICATION` đăng nhập đúng mật khẩu (sai mật khẩu vẫn trả `401`) để Web/Mobile tự động chuyển thẳng sang màn hình xác thực email.
  - `KT16`: thiết kế lại `CredentialRecoveryForm.vue` theo từng bước rõ ràng (`Bước 1/2` nhập/xác nhận email và bấm gửi mã -> `Bước 2/2` hiển thị ô nhập mã OTP 6 chữ số kèm nút `Đổi email`, `Gửi lại mã` và nút xác thực).
  - `KT17`: đồng bộ `AuthMapPanel.vue` bên cột trái trang Đăng ký / Đăng nhập sử dụng trực tiếp UI hệ thống (`GoongMap`, `MapRightControls`, `NavigationHudBar`, `map-workspace.css` trên `.map-page[data-map-workspace]`, giữ `inert` + `.auth-map-shield`), dữ liệu ảo đời thường không bám dữ liệu DB thật, không gắn thẻ thuyết minh AI, và gọi API `mapService.getDirections` (`GET /directions`, có cache) cho các luồng dẫn đường, di chuyển phương tiện lưu động và ghép nối yêu cầu công khai.
  - Kiểm chứng sau sửa cuối: API `51/51` files (`548` tests) + `nest build` đạt (cùng nhánh trước khi cập nhật `AuthMapPanel.vue`); Web `50/50` files (`364` tests) + `vue-tsc -b && vite build` đạt sau sửa cuối `AuthMapPanel.vue`; Mobile `19/19` auth tests + `flutter analyze` đạt; `git diff --check` đạt. Đã cập nhật `'Kiểm thử'!I14:K19` = `Đã chỉnh sửa` trên Google Sheet `Nhật ký luận văn`. Còn: người dùng kiểm tra trực tiếp trên trình duyệt và chốt `Hoàn thành`; chưa commit/push nhánh `fix/experience-testing`.

- [Task227](TASK_23.md#task227--đồng-bộ-uiapi-bản-đồ-authdemo-kt17-và-khắc-phục-kt18-đến-kt20-về-thông-tin-dịch-vụ-kiểm-tra-từng-bước-và-hệ-thống-thông-báo-toast) (24/11/2026) hoàn thành trên nhánh `fix/experience-testing`: đồng bộ `AuthMapPanel.vue` (`KT17`) dùng UI thật (`GoongMap`, `MapRightControls`, `NavigationHudBar`), dữ liệu mẫu UUID riêng và `GET /directions`; khắc phục `KT18` (lịch phục vụ mặc định 24h `00:00`–`23:59`, tự động áp dụng sức chứa đồng thời theo loại hình không đổi schema DB, sửa Bước 4 & tóm tắt nhóm sửa chữa/cứu hộ trên Web/Admin), `KT19` (kiểm tra từng bước ngay khi bấm `Tiếp theo`, tô đỏ viền + thông báo tại chỗ) và `KT20` (hệ thống Toast toàn cục `AppToastHost`, xác nhận đăng xuất + toast, làm nổi bật viền đỏ và toast lỗi trên Auth/Đăng ký dịch vụ/Đặt món/Giao hàng/Kết nối dịch vụ). Kiểm chứng sau sửa cuối: API `51/51` files (`549` tests) + build, Web `50/50` files (`365` tests) + build, Admin `8/8` files (`50` tests) + build và `git diff --check` đạt; đã cập nhật Sheet `Nhật ký luận văn` (`'Kiểm thử'!K19`, `'Kiểm thử'!I20:K22` = `Đã chỉnh sửa`, khôi phục công thức `'Luận văn tốt nghiệp Đại học'!G4`, xác minh `G3:G6` hiện `Đã chỉnh sửa`). Còn: kiểm thử lại trực tiếp trên trình duyệt để chốt `Hoàn thành`; chưa commit/push nhánh.

- [Task228](TASK_23.md#task228--khắc-phục-kt21-đến-kt23-về-lưu-phiên-giả-lập-admin-chi-tiết-trạm-trên-bản-đồ-quản-trị-và-bộ-lọc-thống-kê-mặc-định) (25/11/2026) hoàn thành trên nhánh `fix/experience-testing`: khắc phục `KT21` (`useAdminSimulationStore` lưu bền phiên/đối tượng giả lập và giữ heartbeat 15s khi chuyển trang trong Admin, chỉ dừng khi bấm Dừng hoặc Đăng xuất, kèm thanh trạng thái topbar trên `AdminLayout.vue`), `KT22` (hiển thị cờ trạm dừng theo tuyến, popover chi tiết trạm, công tắc bật/tắt tuyến và danh sách trạm thu gọn trên `MapPage.vue`/`ConnectionFacts.vue`/`AdminRouteStopDetails.vue`) và `KT23` (khởi tạo và đặt lại mặc định `"Tất cả"` cho các ô `<select>` bộ lọc dimension trong `AdminAnalytics.vue` không gây request trùng). Kiểm chứng sau sửa cuối: Admin `11/11` files (`57` tests) + `typecheck` + `build` đạt, Web `52/52` files (`371` tests) và `git diff --check` đạt; đã cập nhật Sheet `Nhật ký luận văn` (`'Kiểm thử'!I23:K25` = `Đã chỉnh sửa`, xác minh `'Luận văn tốt nghiệp Đại học'!G7:G8` hiện `Đã chỉnh sửa`). Còn: kiểm thử lại trực tiếp trên trình duyệt để chốt `Hoàn thành`; chưa commit/push nhánh.

- [Task229](TASK_23.md#task229--bổ-sung-danh-mục-demo-3493410-và-khắc-phục-luồng-khám-phá-bản-đồ-và-chỉ-đường-kt24kt28) (27/11/2026) hoàn thành Luồng 1 (`3.4.1`) trên nhánh `fix/experience-testing`: bổ sung `3.4.9` & `3.4.10` vào `'Các chức năng chuẩn bị để demo'!A13:C14` trên Google Sheet `Nhật ký luận văn`, đồng bộ sửa `KT24`–`KT28` trên API (`tourism.service.ts` tìm theo địa chỉ/quận/tóm tắt), Web (`TourismExplorer.vue`, `NavigationHudBar.vue`, `navigation.service.ts`, `ServicesResultsDrawer.vue`, `MapRightControls.vue`, `GoongMap.vue`, `HomePage.vue`) và Mobile (`MainActivity.kt`, `mobile_workspace.dart`, `tourism_panel.dart`, `radar_results.dart`, `service_detail_panel.dart`). Kiểm chứng sau sửa cuối: API `51/51` files (`552` tests) + build, Web `54/54` files (`376` tests) + build, Flutter analyzer (`0` lỗi trên `lib` & `discovery_navigation_kt27_test.dart`) + `160` PASS (`37/37` test khám phá/chỉ đường PASS; `1` lỗi sẵn có trước sửa tại `mobile_error_test.dart`) và `17/17` kiểm tra trực tiếp Chrome CDP trên QA cách ly (đã dọn sạch container & đóng cổng tạm). Đã ghi `'Kiểm thử'!I26:K30` = `Đã chỉnh sửa`. Còn: chạy lại `KT27` trên thiết bị Android thật và tiếp tục rà sửa các luồng `3.4.2` (`KT29`+) trở đi; chưa commit/push nhánh.

- [Task230](TASK_23.md#task230--khởi-tạo-kiến-trúc-và-hợp-đồng-loca-ai-agent-langchain--langgraph-phase-0) (28/11/2026) **Đang làm** (hoàn thành Phase 0–5, tinh chỉnh UX/429, siết phạm vi `scope-guard` và triển khai chức năng cốt lõi **Tạo & Quản lý Chuyến tham quan `tour_plans` (1 bảng)** gắn **Trợ lý LOCA Human-in-the-Loop + Bản đồ GoongMap** trên nhánh `feat/ai-agent`): chuẩn bị `20261129_tour_plans.sql`; dựng `ToursModule` (`/tours/*` CRUD + `/tours/catalog-search` + `owner_id` + xác thực `entityId` công khai + graceful `42P01`); mở rộng `propose_itinerary` sinh `tourDraft` & thêm tool đọc `list_my_tours` cho `USER`; dựng lớp tuyến đánh số `1->2->3` trên `GoongMap.vue`, hộp xác nhận lưu trong `AiAssistantPanel.vue`, ngăn `TourPlansPanel.vue` + nút `Chuyến tham quan` trên `MapTopNavbar.vue`, thanh `.tour-map-banner` và nút thêm điểm từ chi tiết trong `HomePage.vue`. Kiểm chứng sau sửa cuối: API `56/56` files (`602/602` tests) + `nest build` + `oxlint src/tours/ src/ai/ src/app.module.ts` (`0` lỗi/`0` cảnh báo trên 39 tệp); Web `58/58` files (`390/390` tests) + `vue-tsc -b && vite build`. Chưa chạy SQL migrations lên DB thật, chưa kiểm thử lại trực tiếp trên trình duyệt và chưa commit/push.

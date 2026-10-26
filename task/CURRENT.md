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

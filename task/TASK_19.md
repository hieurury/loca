# TASK_19 — Công việc 181 trở đi

## Task181 — Đồng bộ Mobile và giao diện liền khối
- Nhận: 2026-11-02. Trạng thái: Đang làm.
- Yêu cầu: đồng bộ hệ thống hiện tại xuống Flutter Mobile; các phần liên quan cùng khối, không phân mảnh; kiểm tra trực tiếp trên trình duyệt.
- Giữ thay đổi có sẵn ở workspace/API/tests; không sửa API/schema, dependency hoặc .env.
- Thiết kế: một map được giữ sống; header gộp tên/tìm kiếm/bộ lọc/công cụ; khung dưới dùng chung cho danh sách/chi tiết/yêu cầu, navigation gắn liền. Du lịch là dữ liệu riêng, không được gửi ID du lịch vào booking.
- Style: Achromatic ledger, seed 624004588; giữ Roboto và màu thương hiệu, chủ yếu nền trắng/ink, bản đồ và địa điểm Cần Thơ tạo nhận diện.
- Đồng bộ: Du lịch GeoJSON/category/detail, yêu cầu công khai theo danh mục cha, nhóm yêu cầu/lịch sử, đặt món và phản hồi theo khả năng backend.
- Kiểm tra: đang thực hiện Flutter tests/analyze/build và browser QA.
- Chưa tuyên bố tương đương đầy đủ Web khi chưa kiểm chứng các luồng.

### Điều chỉnh theo người dùng — bản xem trước, chưa nghiệm thu UI
- Dừng kiểm thử giao diện theo yêu cầu mới; chỉ sửa thiết kế để người dùng xem trước.
- Thay bố cục chia vùng bằng bản đồ toàn màn hình và các khối nổi; không bottom navigation. Navigation trong drawer bật/tắt bằng nút menu.
- Tách CTA Yêu cầu dịch vụ cố định, mở luồng tạo yêu cầu; hộp thư/lịch sử trong sidebar.
- Khám phá thu gọn mặc định, danh sách và chi tiết mở trong cùng bề mặt nổi, không chiếm cố định nửa màn hình.
- Màu xanh ngọc sâu, mint nhạt, điểm nhấn đào; Be Vietnam Pro lấy từ font OFL có sẵn của Web, không thêm dependency.
- Marker huy hiệu bo mềm có trạng thái chọn; nhãn map và popover dùng cùng palette/type/elevation. Giữ dữ liệu, quyền và API đang có.
- Chỉ format/phân tích tĩnh/build phục vụ preview; không chạy lại widget/browser tests sau đổi hướng. Bằng chứng 35 tests/ảnh ở báo cáo cũ thuộc bản thiết kế trước, không xác nhận bản mới.
- Chờ người dùng xem và góp ý thiết kế trước khi mở lại nghiệm thu.

- Bản preview mới build đạt, đã mở localhost:5186 và lưu preview-floating-map.jpg; dừng để user xem. Không chạy test giao diện sau chỉ đạo dừng.

### Thiết kế lại xác thực theo user
- Sửa `apps/mobile/lib/features/workspace/login_sheet.dart`: hero xanh ngọc/nhận diện LOCA, form paper bo34, chuyển mode chung một track, field icon/tonal/focus và CTA56px.
- Giữ API đăng nhập/đăng ký/xác thực email, validation, autofill, che mật khẩu, keyboard scroll, busy/error/notice. Không thêm social login hoặc forgot-password giả.
- Phân tích tĩnh không lỗi/cảnh báo; build phục vụ preview. Không chạy test UI/luồng theo điểm dừng trước đó.

### Điều chỉnh nền form và chuyển động xác thực
- Theo feedback user: nền form ngắn kéo sát đáy viewport, bỏ căn giữa dọc; vẫn cuộn được khi đăng ký dài hoặc bàn phím mở.
- Một AnimationController420ms: tiêu đề hero từ trên18px xuống, form từ dưới24px lên cùng fade nhẹ; AnimatedSize360ms làm mềm đổi chiều cao.
- Giữ một Form/GlobalKey đang sống, không tạo hai form chồng nhau khi đổi mode; có reduced-motion và dispose controller.
- Chỉ phân tích mã/build để cập nhật preview, không mở lại vòng test UI/luồng.

### Hiệu chỉnh đúng phạm vi animation toàn khối
- User làm rõ: di chuyển cả bề mặt trắng, không chỉ các field bên trong; khối trắng ôm nội dung, không có phần trắng kéo dư.
- Đặt AuthMotion ngoài Container trắng; FractionalTranslation từ toàn bộ chiều cao panel lên vị trí cuối480ms. Form vẫn một instance, giảm chuyển động được giữ.
- Bỏ nền trắng min-height kéo dài; viewport chỉ phân phối phần dư ở vùng nền xanh, khối form ngắn vẫn neo đáy và đăng ký dài thì cuộn.
- Bản mới thay thế cách kéo nền trắng/animation nội dung của bước trước; vẫn chỉ preview, chưa test UI.

### Nền bản đồ mờ màn hình xác thực
- Theo user, thêm snapshot bản đồ đang xem sau hero/vùng xanh, blur3px và phủ primary78%; không đổi form/animation.
- Snapshot có timeout900ms và fallback nền xanh nếu map chưa sẵn sàng; không tạo thêm map hoặc lưu ảnh ra đĩa.
- Phạm vi chỉ preview; chưa chạy test giao diện.

### Demo nghiệp vụ theo yêu cầu người dùng
- Mở lại demo: Mobile hai phía khách/xích lô gửi nhu cầu→đề nghị→chọn→hai xác nhận→Đã gặp nhau. Điểm khách mô phỏng, không GPS thực.
- Đăng ký2hồ sơ và duyệt/từ chối đạt trên Web/Admin; Mobile thiếu màn đăng ký nên không coi luồng đó đạt trên Mobile.
- Lỗi còn lại: xích lô báo sẵn sàng nhận Tiến độ không phù hợp danh mục. Bằng chứng mới tại [DEMO](../docs/reviews/mobile-sync-181/DEMO.md). Không sửa nghiệp vụ/schema trong demo.

### Thu gọn popup theo feedback bản đồ
- Chỉnh mobile_workspace/service_detail_panel/goong_map_view: panel đáy có giới hạn chiều cao, thông tin dài mở thêm, ẩn control theo focus, animation vào/ra và reduced motion. Request bubble2dòng và không bị pin cùng vị trí che do collision.
- Analyze/build đạt, browser390×844 đã quan sát chi tiết xích lô/marker/controlsẩn; ảnh tại PREVIEW.md. Nhãn yêu cầu mới chỉ kiểm tra source, chưa tạo data/demo mới.

### Lỗi mở Thông tin thêm
- Thay ExpansionTile bằng AnimatedSize có chiều ngang hữu hạn; ảnh dùng Flutter render/fallback ẩn lỗi. Chưa tái hiện lỗi xám cũ trên tab hiện tại, không khẳng định nguyên nhân từ ảnh.
- Test tải menu chậm/cuộn/toggle đạt; analyze/build đạt; browser mở mô tả/thực đơn tiệm trái cây thành công, ảnh more-info-fixed.png.


## Task182 — Thiết kế cấu hình Vận chuyển và thu gọn danh mục
- Nhận/cập nhật: 2026-11-03. Trạng thái: Đang làm; phần thiết kế nháp hoàn tất, dọn danh mục chưa áp dụng.
- Yêu cầu: mở lại dự án, chỉ giữ Ăn uống/Di chuyển/Vận chuyển; thiết kế trường đăng ký và chuẩn hóa theo loại hình hàng hóa.
- Phạm vi: phân tích ARCHITECTURAL; không triển khai form/schema hoặc đổi baseline đã duyệt.
- Đã đối chiếu SRS, mẫu profile-v2, connection-details, taxonomy public/admin và API cập nhật danh mục.
- Hiện trạng: 11 nhóm active; 7 generic, 3 transport, 1 food. Không đồng nhất generic với chưa cấu hình; có nhóm generic được gắn module.
- Bản nháp: [thiết kế nghiệp vụ](../docs/product/FREIGHT_DESIGN.md), [kế hoạch kỹ thuật/dọn danh mục](../docs/architecture/freight-configuration-plan.md), [snapshot công khai](../docs/reviews/freight-182/catalog-observed.json).
- Gói đề xuất: giữ ba slug an-uong/di-chuyen/van-tai, name van-tai→Vận chuyển; 8 nhóm còn lại inactive, giữ ID/loại hình/hồ sơ/lịch sử. Du lịch độc lập không bị dọn.
- Automatic approval review đã từ chối lệnh PATCH do chưa đủ chứng cứ các nhóm chưa cấu hình và chưa duyệt đổi tên riêng; lệnh không thực thi. Không thử đi đường vòng. Chờ user duyệt danh sách cụ thể và thống kê ảnh hưởng trước apply.
- Runtime: mở lại API3000, Web5173/5175/5176, Admin5174; taxonomy đọc được. Không đổi runtime source/.env/dependency/lockfile/migration.
- Kiểm tra: đối chiếu tài liệu/source và API; kiểm tra Markdown link và diff. Chưa nghiệm thu chức năng Vận chuyển.
- Tiếp theo: duyệt bộ trường ba subtype và gói dọn, rồi triển khai schema riêng freight theo version, validation và UI theo kế hoạch.


- Task182 cập nhật 2026-11-03 theo xác nhận user: thiết kế/mô tả được duyệt tạm thời; đã apply inactive 8 nhóm và đổi tên van-tai thành Vận chuyển qua API quản trị. API public đúng3 nhóm; counts trước/sau11danh mục/42loại/23dịch vụ/31hồ sơ giữ nguyên. Snapshot taxonomy trước/sau tại docs/reviews/freight-182; gate auto-review trước đã giải quyết. Bộ lọc Web lấy active taxonomy; chưa triển khai schema/form freight. Task182 còn Đang làm phần triển khai tiếp theo, không còn chờ duyệt dọn danh mục.

- Kiểm chứng sau apply: Web/Admin typecheck đạt (exit0), git diff --check đạt; browser Web lớp Dịch vụ hiện đúng Tất cả / Ăn uống / Di chuyển / Vận chuyển. Ảnh: [three-categories.png](../docs/reviews/freight-182/three-categories.png). Không coi đây là nghiệm thu luồng Vận chuyển mới.


- Task182 cập nhật theo yêu cầu xóa hẳn DB ngày2026-11-03: đã DELETE transaction5 nhóm không có services/service_requests tham chiếu (Thực phẩm & Nông sản, Làm đẹp & Chăm sóc, Du lịch & Lưu trú, Y tế & Sức khỏe, Giải trí & Thể thao),17loại hình và24liên kết type-module; không xóa config_modules/dịch vụ/hồ sơ. Còn6nhóm trongDB:3nhóm chính active và3nhóm cũ inactive có8hồ sơ tham chiếu (gộpDi chuyển5/Sửa chữa1/Tạp hóa2). Đã hỏi user quyết định xóa hồ sơ/lịch sử liên quan hoặc phân loại lại trước khi xóa3nhóm còn lại. Chưa thực thi phần phụ thuộc. Admin mặc định lọc active và có nút hiện mục ngừng sử dụng; typecheck đạt.


## Task183 — Dọn tài khoản/hồ sơ test theo bảng kiểm soát mới
- Nhận2026-11-03; Đang làm. Bảng mới11tài khoản,10đã có và8dịch vụ được giữ; không tạo account Chuyển trọ Ninh Kiều2 đang thiếu.
- Đã lưu bản gốc owner-only ngoàiGit; bổ sung AGENTS.md quy tắc không tạo dữ liệu test bền vững và dọn ID sau test.
- Ngoài phạm vi14account/15dịch vụ;1admin có tham chiếu lịch sử kiểm duyệt/du lịch cần phương án riêng.
- Giao dịch dọn13account/15dịch vụ/7phiên test và lịch sử phụ thuộc bị automatic approval review từ chối trước chạy, cần user duyệt phạm vi lịch sử. Không bypass, chưa xóa dữ liệu lượt này.
- [Đối chiếu](../docs/reviews/freight-182/account-cleanup-status.md). Tiếp theo chốt phạm vi xóa lịch sử test và xử lý tác giả admin cũ, apply transaction có kiểm tra danh sách giữ.


## Task184 — Bổ sung shipper Giao hộ24h và test Web/Mobile
- Nhận2026-11-03; Đang làm. Được phép tạo account shipper chỉ định và kiểm thử chủ động/bị động Web/Mobile.
- Đã cập nhật bảng riêng thành12account, register/verify/loginHTTP200; không xuất credential.
- Chưa tạo dịch vụ: chờ liên hệ công khai thật hoặc cho phép minh họa, không tự gán. Hai điểm chỉ đường mô phỏng, chưa phát vị trí.
- API COLLECTION có vòng đời lấy–giao vàWeb có UI riêng; chưa thấy Flutter tích hợp COLLECTION, cần kiểm chứng UI/thống nhất trước bổ sung chức năng.18domain testsđạt.
- [Ma trận](../docs/architecture/shipper-184-test-plan.md). Chưa tuyên bố test toàn trình hoặc tạo hồ sơ thành công.


- Task184 cập nhật2026-11-03: liên hệ user đã cung cấp, hồ sơ Giao hộ24h APPROVED vàdeliveryđãbật; API direct/public lấy→giao→nhận COMPLETEDv5/v6đạt. WebUIthấyshipper/form/hịchsử;chưafullUI2phía. FlutterchưacóCOLLECTION nênMobilechưađạt,khôngthaygenericrequest.2phiênQA184và11events/11commandsđãdọn,IDcòn0;giữaccount/hồsơ. Bằngchứng docs/reviews/shipper-184/README.md. CònĐanglàm: UItoàntrình/vùnghủy-lỗi/tíchhợpMobile.


- Task183 cập nhật2026-11-03 sau user xác nhận rõ xóa lịch sử test: đã COMMIT dọn13user/15service/7connection sessions/43booking requests và rows phụ thuộc; giữ11user hiện hữu/9service trong bảng,5connection sessions của phạm vi giữ. DB còn3category/13type. Admin cũea47ee92 bịDEACTIVATED+deleted_at và revoke refresh; giữ1bản ghi tác giả do hồ sơ published/Du lịch tham chiếu, chưa hard-delete để bảo toàn lịch sử. Không gán reviewer/tác giả sang admin chính. Giao hộ24h giữ nguyên; account Chuyển trọNinhKiều2 chưa được tạo. Không còn15hồ sơ ngoài bảng;13account ngoài bảng đãharddelete. Còn giới hạn:1historical actor tombstone trongDB,khôngđăngnhậpđược.


### Sửa marker di động — 2026-11-03
- Điều traDB: Giao hộ24h đã cólive_location đúngđiểmđầu, nhưnglocation_sharing_enabled=false; nhận định trước về thiếu tọa độ là sai.
- Sửa createService: presence của mobile dùng tọa độ nhập làm live_location và bật sharing ban đầu; vẫnOFFLINE/PENDING, chỉ lên public sau duyệt và online. Fixed giữsharingfalse. Không đổi hành vi opt-out của hồ sơ hiện có hoặc reset vị trí khi bậtonline.
- Giao hộ24h được bậtsharing qua API đúng yêu cầu; không ghiđèlive_location. Nearby và browser thấy marker Đang đứng yên. Offline→hidden,online→visible,ST_AsText vịtrígiữnguyên.
-14/14tests mobile-initial-location/operating-state/map-visibilityđạt; APIbuildđạt. Khôngtạoaccount/service/sessiontest. Ảnh docs/reviews/shipper-184/marker-fixed.png.


## Task185 — Giao hàng trên bản đồ và gỡ UI công cụ
- Nhận2026-11-03;Đanglàm. Useryêucầu mọi thao tác trênmap, mộtluồngđiểmlấy/giao, đổiCTAĐặtgiaohàng, dọnUItest.
- [Thiếtkế](../docs/architecture/map-delivery-workspace.md). MapDeliveryPanel dùngCOLLECTION, requesthub/history, haiđiểmpick/GPS. GỡLocalConnectionsPage,routecũredirectmap,vàdọnlinkmenu/CTA/profile/notification.
- ĐãUI direct2role COMPLETEDv5; đangQApublic/refresh/responsive. Khôngmigration,tàikhoản/hồsơtestmới.


- Task185 hoàn thành phạm vi Web ngày 2026-11-03: Đặt giao hàng trong map, hai điểm dùng chung thao tác pick/GPS, direct/public và tiến độ/lịch sử trong hub. Gỡ hai UI công cụ cũ, mọi link chuyển map; URL cũ redirect đã kiểm tra. Hai luồng UI thật 2 role COMPLETED v5/v6, reload và quyền riêng tư đạt; desktop/390/768 đã xem. 184 Web tests và build/typecheck đạt. Hai phiên QA185 cùng 11 events/11 commands đã dọn, ID còn 0. [Bằng chứng](../docs/reviews/map-delivery-185/README.md). Không migration; Flutter COLLECTION và dẫn đường theo chặng còn ngoài phạm vi này.

## Task186 — Sidebar trực tiếp, địa điểm, biểu phí và hạn phản hồi giao hàng
- Nhận/cập nhật 2026-11-03; Đang làm phần nghiệm thu cuối. Phạm vi Web/API, giữ Flutter hiện có.
- Yêu cầu: sidebar marker riêng cho direct; public chỉ từ hub; ba bước; input địa chỉ/map/kéo ghim; tuyến dịch vụ→lấy→giao; ba trường giá kèm ?; tự hủy pending sau 60s.
- Phác thảo: giữ một panel qua Teleport; shared AddressField; Directions hai chặng, phí chỉ lấy–giao; giá JSON reviewed profile tương thích cũ; worker DB rowlock và deadline guard sau khóa, không migration.
- [Thiết kế kỹ thuật](../docs/architecture/map-delivery-workspace.md), [nghiệp vụ](../docs/product/FREIGHT_DESIGN.md), [bằng chứng](../docs/reviews/delivery-186/README.md).
- Web187/API379 tests qua; máy chủ hủy sau60621ms. Hai phiên QA186 đã dọn 2 sessions/4events/2commands, IDs còn0. Hồ sơ shipper thật cập nhật biểu phí10000đ/3km/vượt5000đ/km qua revision được duyệt, không tạo account/service.
- Còn kiểm tra browser cuối cho hai chặng/giá cơ bản và hướng dẫn ?. Không tuyên bố nghiệm thu Flutter.
- Cập nhật cuối2026-11-03: browser xác nhận đủ hai chặng/marker/giá cơ bản10.000đ dưới3km; ảnh trong bằng chứng. Web/APIbuild đạt,18targetedtests sau sửa cuối đạt. Phần Web/API đã kiểm chứng; hướng dẫn ? đã có trong form nhưng chưa kiểm tra tương tác browser, Flutter ngoài phạm vi.
- Hoàn thành phạm vi Web/API2026-11-03: đã kiểm tra tương tác ? trên form vận chuyển, không lưu bản nháp kiểm tra. Ba trường giá và công thức đúng; tuyến2chặng/marker và deadline đã kiểm chứng. Giới hạn: tuyến tham khảo chưa turn-by-turn, giá chưa gồm phụ phí/tiếp cận, Flutter chưa mở rộng. Không commit/push/migration.

## Task187 — Tạo yêu cầu từ tuyến đường được chọn
- Nhận2026-11-04; Đang làm. Phạm vi Web map/UI, khôngDB/migration.
- Thiết kế: hit-test chặng route→border sáng→popover/submenu→sidebar theo loại; endpoint seed và currentLocation mặc định pickupRide/dropoffDelivery. Public không target shipper. Chặn route action khi pickpoint/connectionexclusive.
- Source liên quan: GoongMap, HomePage, ServiceConnectionPanel, MapDeliveryPanel; [thiết kế](../docs/architecture/map-delivery-workspace.md). Giữ thay đổi có sẵn.
- Web187tests cũ/build qua;2tests mới seed delivery qua. Đang nghiệm thu browser cả2submenu và sidebar.
- Hoàn thành2026-11-04: browser xác nhận popover/submenu2loại, border sáng giữ khi mở sidebar và chọn lại tuyến để đổi loại; endpoint/currentLocation đúng.190Webtests vàbuild/typecheck đạt,diffcheckđạt. [Bằng chứng](../docs/reviews/route-request-187/README.md). KhôngtạoDBtest.

## Task188 — Chuẩn hóa và tích hợp giao hàng vào mobile Flutter
- Nhận2026-11-04; Đang làm. User yêu cầu UI rõ, dễ dùng, đủ thao tác/thông tin; tinh gọn chi tiết phụ.
- [Thiết kế](../docs/architecture/mobile-delivery-workspace.md). Phạm vi Flutter: direct/public delivery3bước, địa chỉ/GPS/map/ghim kéo, hai chặng/giá, previewprovider, lifecycle/hub/discovery, route→menu2loại, cấu hình tariff3trường/help. Giữ Flutter/API/schema hiện có.
- Inventory: đối tượng gồm dịch vụ/chặng/địa điểm/yêu cầu/đề nghị/biểu phí. Màn hình trả lời gửi cho ai, lấy/giao đâu, phí/ETA gì, bước tiếp theo là gì. Ưu tiên trạng thái/địa điểm/CTA; tổng chặng và ghi chú trong expansion. Màu LOCA trên tuyến/CTA; không thêm thẻtrangtrí.
-39tests mobile đạt sau sửa lỗi tràn ở320px/chữ1.3 và đồng bộ kỳ vọng test cũ; analyzer qua trước chỉnh cuối. Đang xemFlutterWeb390×844, đã phát hiện/sửa chrome đè panel. Không cóAndroid/iOS kết nối, chưanghiệmthu thiếtbịthật. KhôngDBtest.
- Hoàn thành phạm vi tích hợp Flutter2026-11-04: analyzerNoissues,43testsqua,buildWebexit0. Browser390sáng/320tối xem đủ3bước/địa chỉ/tuyến/map-pick/menu2loại/ride, sửa chồngchrome vàcamera/polylineDart2JS. Chuỗi provider→khách xác nhận qua mock; khônggửiDBthật. Đóng draft,restoretheme/viewport. [Bằng chứng](../docs/reviews/mobile-delivery-188/README.md). Giới hạn: khôngAndroid/iOSkếtnối nên GPS/quyền/drag nativechưanghiệmthuthiếtbịthật; khôngtuyênbốfullE2Etrênmáythật.

## Task189 — Củng cố kiến trúc và logic sau review tổng thể
- Nhận 2026-11-05; Đang làm. User duyệt lập kế hoạch và sửa lần lượt.
- [Kế hoạch và quyết định](../docs/architecture/stabilization-plan-189.md). Đợt 1 sửa auth và retry GPS, giữ schema/API contract; không refactor toàn ứng dụng.
- Bảo toàn source dirty có sẵn. Test cách ly; không tài khoản/dữ liệu mới, migration hoặc deploy.
- Còn: kiểm chứng cuối đợt 1, sau đó auth transaction/email và nghiệm thu các đợt tiếp theo theo kế hoạch.

- Cập nhật 2026-11-05: đợt 1 source hoàn tất: JWT chỉ ACTIVE, rotation khóa token và thay thế cùng transaction, đổi mật khẩu revoke refresh, OTP crypto.randomInt; GPS retry từng bản ghi/timestamp guard. Thêm12test (token-security/write-behind) và assertion thu hồi phiên. API391/391, build và git diff --check đạt. Chưa kiểm chứng cạnh tranh PostgreSQL thật; access token cũ còn TTL, transaction mật khẩu/email và crash durability còn ở các đợt sau. Task189 tiếp tục Đang làm.

- Tiếp tục 2026-11-05: đã sửa transaction đăng ký/đăng nhập/đổi/reset mật khẩu/xác thực email, credentialVersion thu hồi access cũ, guard Redis OTP và adapter mail cấu hình ngoài. Test PostgreSQL tạm auth và phản hồi/report/appeal đạt, container đã xóa. API398/398 + build và Web192/192 + typecheck đạt trước thay đổi Mobile cuối. Mobile đang kiểm tra form đăng ký/chỉnh sửa trường chung, giữ pending và không đổi vị trí ngầm. Chờ cấu hình mail/thiết bị thật; chưa hoàn tất các đợt còn lại. Chi tiết kế hoạch cập nhật.

- Bàn giao tiếp tục2026-11-05: [bằng chứng Task189](../docs/reviews/stabilization-189/README.md). API401/Web214/Admin24/Flutter49tests đạt; builds4app và analyzer/diffcheck đạt. Nodemailer user chọn đã cài và kiểm SMTP TLS loopback; không gửi mail ra ngoài. Bổ sung verify/recovery/resend Web/Mobile, sửa auto-loginpending, form hồ sơ chungFlutter, test DBauth/feedback, testAdmin thật, sửa CSV/JSON, catalogthẻ và indexcapacity. Giữ toàn bộ thay đổi trước đó.
- Task189 vẫn Đang làm: SMTP thật/chưa cấu hình, rehearsal schema và E2EGoong/2role thật, GPSdevice, editor menu/ảnh/tuyếnMobile và tải/khóa/retention booking chưa hoàn tất. Không ghi các fixture/testmock thành nghiệm thu production; khôngmigration/.env/commit/deploy. Build và test thông tin cuối ở report.

- Hiệu chỉnh cuối189: v-show chuyển khỏi fragment component booking/preorder lên div bao trong Home, giữ component mounted. Kiểm tra build/64test booking-delivery riêng sau sửa; xem report. Preview cách ly5195 đã tắt, không để fixture dùng nhầm làm runtime thật.

## Task190 — Hoàn thiện Admin: chức năng, thống kê và UI/UX
- Nhận2026-11-05; Đang làm. User chuyển ưu tiên sang Admin, tạm bỏ qua Nodemailer; không sửa tiếp email trong tasknày.
- [Kế hoạch6đợt và ma trận source](../docs/architecture/admin-completion-plan-190.md). Phác thảo APIanalyticsread-only, thốngkêtheomenu, pendingprofiles và navigation; không đổi nghiệpvụ đãduyệt.
- Đợt1 đang triểnkhai; các đợt chức năng/UX/DB/UI chưa nghiệmthu thì không ghi hoànthành. Bảo toàn dirty cósẵn, không migration/dependency/DBchính.

- Task190 cập nhật2026-11-05: đợt1 bổ sunganalyticsADMINread-only/charts7-30-90/snapshot/phânbố/bảngsốliệutheomenu, sửa pendingprofiles và hàngđợimới+sửa. API405/Admin27tests+buildsđạt; PostgreSQLcáchlyaggregate/date/missingschema/dedupđạt/đãdọn. [Bằngchứng](../docs/reviews/admin-190/README.md). UIpreviewdesktop/mobile/tabletđãxem mộtphần, cuốipreviewSIGTERMkhôngchụplạiđược; chưaallmenus/darkmode/runtimeDBthật. Khôngmigration/.env/DBchính/dependency. Tiếptục đợt2dịchvụ/kiểmduyệt và QA đợt1; Task190Đanglàm.

- Task190 cập nhật chart theo yêu cầu mới2026-11-05: ECharts đường/tròn Dashboard, thanh Audit, số liệu theo menu; bộ lọc ngày/trạng thái/tiêu chí phối hợp và sửa filter dịch vụ danh mục/loại hình/locationType. BuildAPI/Admin, APIAdmin60/Admin28tests đạt; CUA Admin chính/dữ liệu thật1440/768/390 sáng/tối và đối chiếu lọc đạt. Không tạo dữ liệu nghiệp vụ test, không có dữ liệu test mới cần dọn; tab/Admin5174/API3000 giữ chạy. Feedback thiếu bảng nên unavailable, không migration. [Bằng chứng và giới hạn](../docs/reviews/admin-190/README.md#cập-nhật-echarts-và-kiểm-tra-runtime-thật). Task190 còn Đang làm; đợt2–6 chưa nghiệm thu đầy đủ.

- Task190 bổ sung2026-11-06: sửa sizing checkbox/select và layout nhóm lọc; thêm danh mục trong loại hình, quan hệ chức năng, phân loại Du lịch, kind báo cáo, số sao/nguồn đánh giá, trạng thái tiếp nhận/hủy/hạn chế. BuildAPI/Admin, Admin31/API106tests liên quan đạt; UI Admin chính1440/934/390 và lọc thật đạt. Không dữ liệu nghiệp vụ test/migration; nguồn đánh giá DB thật còn thiếu. [Chi tiết](../docs/reviews/admin-190/filters/README.md). Task190 tiếp tục Đang làm.

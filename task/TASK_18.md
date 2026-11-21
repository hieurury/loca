# Nhật ký công việc — nhóm 18

## Task171 — Refactor một workspace bản đồ và thiết kế lại chi tiết du lịch

- Nhận/cập nhật2026-10-31; ARCHITECTURAL; Đang kiểm chứng cuối. User yêu cầu dừng hướng tách map/route, một map lưu lại, toggle Du lịch/Dịch vụ/Cảhai; detail có ảnh/phân cấp rõ, bỏ nguồn tham khảo. User yêu cầu nhiều agent, đã giao audit lifecycle/cache, thiết kế detail và ảnh thật.
- Phác thảo: HomePage là owner duy nhất, KeepAlive MapWorkspace và shallowRef map; source/marker visibility thay mode, không newmap/setStyle. TourismExplorer chỉ overlay, không navbar/map riêng. /services chỉ redirect rootquery; giữ luồng booking/preorder. map.service single-flight cấu hình, cache bbox và bỏ tourism polling30s.
- Thêm TourismPlaceDetail ảnh/gallery, thực hành/giới thiệu/contact; gỡ provenance khỏi UI và ba ghi chú do Task170 tạo. Agent tải ảnh thật3địa điểm, manifest giấy phép. DML được thực hiện theo yêu cầu sửa nội dung/nạp điểm đã duyệt; không đổi schema/service data.
- Bước170 đã apply schema/nạp3điểm trên DBchính theo user cho phép, receipt schema giữ19bảng cũ nguyênvẹn; nhập và công khai thực qua adminUI. Task170 bị user dừng vì UX; chưa coi phần UX cũ là đạt, Task171 thay thế. API ổn định chạy start:prod/session44454, Web5173/session30073, Admin5174/session44501; không chạy APIwatch và build cùng lúc nữa.
- Kiểm tra sơ bộ: buildweb/API,168Webtests đạt (4cache mới). Browser12toggle cùngmapID và0request /map/tiles/style; desktop detail ảnh thật đãxem. Đang kiểmtra mobile/KeepAlive và hồi quy cuối; không tự commit/push/deploy.

- Cập nhật theo user20:14 ngày2026-10-31: navigation Bản đồ / Danh mục (trang card chưa làm, mục tạm disabled); mặc định both, bộ lọc Cả hai / Danh mục / Dịch vụ ở dưới, bộ lọc riêng theo lớp. Browser desktop/390px đã xem, marker dịch vụ ẩn đúng khi chọn Danh mục, đổi ba lớp cùng mapID. Sửa overflow-clip khung map để focus không cuộn thanh navigation ra ngoài. Web build và168tests đạt; API245tests đạt ở QA trước đó. Runtime mở lại Web5173/session36666 và API3000/session53921. Khôngschema/migration mới.

- Hiệu chỉnh tiếp theo user: bộ lọc gộp một hàng, trái Du lịch / Dịch vụ / Cả hai; phải cuộn ngang các bộ lọc riêng. Tourism dùng Teleport vào host cùng hàng, không overlay hàng riêng. Cả hai cho phép hai nhóm lọc. Web build/typecheck đạt, browser cùng mapID,390px không tràn body. Ảnh filter-row-services.png.

## Task172 — Thống nhất bốn danh mục Du lịch

- ARCHITECTURAL, hoàn thành phạm vi2026-10-31. User duyệt Khu du lịch / Khu sinh thái / Di tích lịch sử / Khu vực văn hóa; nút icon giống Dịch vụ, bỏ hai select và phân loại place_kind. User đã cho phép rõ áp migration và cập nhật phân loại loca_db.
- Phác thảo và tác động: TOURISM_CATEGORY + bảng nối là phân loại duy nhất; bỏ place_kind ở profile/class/API/query/form admin/import. Giữ quan hệ nhiều danh mục, không thêm liên kết SERVICE. Migration riêng20261031_tourism_categories.sql thay hai danh mục cũ, map Bến Ninh Kiều→Khu vực văn hóa; Chùa Nam Nhã/Đình Bình Thủy→Di tích lịch sử; DROP cột. Không sửa migration cũ đã áp.
- Đã rehearsal transaction ROLLBACK trước apply và chạy lặp lại ROLLBACK sau apply; receipt category-migration-receipt.json xác nhận số địa điểm/ảnh/dịch vụ không đổi. API start:prod mở lại session41264.
- Kiểm chứng: buildweb/API/admin đạt,168Webtests và32tourismtests đạt. HTTPthật4category filters trả2/0/0/1 vàGeoJSONkhôngplace_kind. Browserdesktop/390px:5nút cóicon (Tất cả+4nhóm),0select,khôngtrànbody,cùngmapID. Ảnh tourism-category-buttons.png.
- Product model MDJ/từ điển/PUML/schemaJSON và tài liệuAPI đã đồng bộ. Ảnh sơ đồ lịch sử chưa tái xuất trong lượt này, không coi là bản mô hình hiện hành. Không commit/push/deploy.

- Điều chỉnh UI tiếp theo: khi chọn Cả hai, hai custom list Danh mục du lịch / Danh mục dịch vụ thay hai hàng nút; chọn riêng vẫn giữ nút icon. Component MapCategorySelect dùng chung, chọn độc lập, có Tất cả, đóng ngoài/Escape, điều hướng phím. Build/typecheck đạt; browser đã chọn Di tích lịch sử và Ăn uống độc lập, ảnh combined-custom-lists.png. Không DB/API changes.

## Task173 — Sidebar yêu cầu theo vòng đời người dùng

- Nhận2026-10-31; user điều chỉnh từng phần sau khi yêu cầu gộp launcher/sidebar/ảnh và sửa tuyến. Phác thảo hiện hành: Yêu cầu của tôi = demand chủ động đang public; Đang xử lý = trực tiếp chờ xác nhận/được nhận, đặt món chờ nhận/đang chuẩn bị; Lịch sử = mọi kết quả kết thúc, không chia nhóm chọn xe/món trước. Tạo mới là nút cuối bảng.
- Thực hiện: request-hub.ts phân nhóm và giới hạn customerId, gộp snapshot hai panel vào Home không tạo endpoint/poll mới. Bấm từng dòng mở lại luồng chi tiết sẵn có, back trả danh sách chung. Phiên phương tiện đang khóa giữ điều kiện thao tác cũ và đánh dấu Đang xử lý.
- Bổ sung từ lượt trước: một launcher, ServiceConnectionPanel/MapPreorderPanel embedded; sidebar tên/loại/mô tả/vị trí/trạng thái/khoảng cách; bỏ ảnh fallback danh mục ở danh sách/chi tiết/profile/form đăng ký. Goong xóa source tuyến cả khi style chưa tải xong; đóng chi tiết reset toggle/source. Browser bật tuyến rồi đóng xác nhận đường biến mất (route-selected/unselected.png).
- Kiểm chứng phạm vi ba tab:173Webtests đạt (5test mới public/direct/food/terminal/own-customer/unknown), build/typecheck đạt. Browser dữ liệu thật hiển thị3lịch sử REJECTED/CANCELLED/READY, mở chi tiết bị từ chối và back. Yêu cầu của tôi/Đang xử lý hiện rỗng đúng tài khoản; không tạo yêu cầu giả để chụp ảnh, chưa thực hiện lại vòng tạo→nhận→hoàn tất hai role trong lượt này. Không DB/migration/API/dependency change.
- Bằng chứng docs/reviews/request-hub-173/lifecycle-history.png; phần UI của yêu cầu được hoàn thành theo các hiệu chỉnh hiện tại, còn full regression booking/GPS ngoài phạm vi lượt chỉnh tab.

## Task174 — Yêu cầu công khai theo danh mục cha

- User duyệt2026-10-31: tạo yêu cầu là màn riêng, ẩn ba tab, có Trở lại; hiện danh mục cha, bấm vào form; đây là nhu cầu công khai để dịch vụ gửi đề nghị, không có lựa chọn đặt xe/đặt món trực tiếp.
- Phác thảo: yêu cầu công khai mới có categoryId và không serviceTypeId/serviceId; direct/legacy giữ serviceTypeId. Đối sánh provider theo categoryId cho yêu cầu mới, vẫn kiểmtra owner/active/radar/capacity/availability. Không gán một loại con giả để gửi API. Snapshot thêm requestCategories lấy active taxonomy (loại nhóm gộp legacy).
- Source API/domain/discovery/store và UI đã đồng bộ. Store đọc danh mục cho dịch vụ, phục vụ demand công khai cả khi không có module ride_hailing; quyền đặt xe trực tiếp giữ enabled cũ. Kho booking JSONB hiện có lưu categoryId, không migration/schema mới. APIstart:prod67511.
- UIcreate không có tab, không có card chọn đặt trực tiếp, không vào loại con; form nội dung/vị trí/thời hạn và Công khai yêu cầu. NútTrởlại trả3tab, cùngmapID. Nhãnmarker Vị trí yêu cầu, không Điểm đón trong form công khai.
- Kiểm chứng:250APItests đạt (4test mới category match/mismatch/direct mixing/radar),173Webtests và build API/Web đạt. TestUI gửi categoryId, không serviceId và không dẫn đường. Browserthật hiện10danh mục, chọn Sửa chữa→form ngay, Backđạt; ảnh public-parent-categories.png/public-parent-form.png. Không gửi demand giả lên DBchính; chưa nghiệm thu create→offer→select hai tài khoản trên DBchính trong lượt này. Không commit/push/deploy.

## Task175 — Nghiệm thu yêu cầu công khai hai site trực tiếp

- Hoàn thành2026-11-01 theo user yêu cầu: khách→Ăn uống→Cần2phần trái cây cắt sẵn/10p; tiệm thấymarker/gửiđềnghị; kháchchọn; tiếp tục hai bênhoàntất phiênthử. Cùngrequest69bd319f-fdb4-4948-a23e-706c6dba263e trong lịch sử hai site. ReceiptCOMPLETED/600s/1offerACCEPTED/2confirms/0positions/AVAILABLE.
- Lỗi phát hiện ởACCEPTED: genericcategorydemand bị mở UIride. Phác thảo sửa: dùng PublicRequestSession riêng chocategoryId, giữ ConnectionNavigation cholegacy/directride; khôngbậtGPS. Giải phóng capacity/presence khi genericcompleted, historyprovider gồm assignedrequests của chínhdịchvụ. Không mở rộng quyền đọc yêu cầu công khai của người khác vào tab Yêu cầu của tôi.
- BuildAPI/Web,250APItests/174Webtests đạt; clickthật đầuđếncuối, sửa trênchínhphiênkhôngtạodemandthừa. Khôngmigration hoặcsecrets/envchanges. Report docs/reviews/public-request-live-175/README.md vàreceipt/ảnh. API44121/Web78428/84543; loopbackhaiorigins5173/5174; browser giữ2tab ởLịchsử.
- Chỉ là phiên nghiệm thu phần mềm, không xác nhận giao hàng/thanh toán ngoài đời. Khôngcommit/push/deploy.

## Task176 — Site xích lô và demo yêu cầu Di chuyển

- Hoàn thành2026-11-01: user yêu cầu mở thêm site xích lô/demoDi chuyển. Web5175loopback, formđăngnhậpXíchlôchútư qua credentialđãchuẩnbịkhôngxuấtsecret. Giữ5173khách/5174tiệm. APIruntime whitelistthêm đúnglocalhost5175, không.env/sourcechanges.
- UIkhách tạo publicDi chuyển/Cần xích lô đón tại Đại học Cần Thơ, đi Bến Ninh Kiều/10p; xíchlôbấmmarker/gửiđềnghị; kháchchọn;hai bênACCEPTED→confirm→COMPLETED. Receipt74ecf937-9f2e-46bc-9a66-a5327f01870d/600s/1offer/2confirm/0positions/AVAILABLE.
- Browser2phía vàSQLread-onlyđốichiếuđạt; reportdocs/reviews/cyclo-live-176. Ba tabđược giữ mở; runtimeAPI49831/Web5175session7127. Khôngschema/dependency/sourcechange,khôngfulltestlặplại. Chỉdemo luồng yêu cầu; không mô phỏngxe chạyGPS.

## Task177 — Không khóa giao diện khi yêu cầu công khai đã nối kết

- User duyệt2026-11-01: Ăn uống/Di chuyển sau nối kết vào Đang xử lý; tiếp tục dùng bản đồ/chức năng khác, cập nhật bằng thông báo, bảo toàn phiên và cảnh báo hành động nguy hiểm.
- Phân tích: router guard khóa mọi route; refresh tự chọn request ACCEPTED đầu tiên và tự mở bảng, map-session phát cả khi đã đóng. Tách trạng thái server khỏi selection/open/view; bỏ router lock, chỉ phát scene cho phiên đang xem, không cancel/stopGPS khi đóng. Deep link queue qua hydration và xóa khi dismiss; không tự chuyển focus khi polling. Bản đồ KeepAlive hiện có được giữ.
- Tiến độ provider READY/ARRIVED + progressAt trong JSONB hiện có, quyền assignedowner/status/category/idempotency và timestamp đầu tiên, không giải phóng capacity hoặc tự kết thúc. Thông báo global5s/online/visibility, guard actor epoch/serverTime, không spam GPS. Hủy/lý do, hoàn tất, tiến độ có xác nhận; tạo thêm cảnh báo còn phiên active. HTTP không lệ thuộc socket. Product SRS/đặc tả/từ điển + developer continuity đã cập nhật đúng phạm vi.
- Kiểm chứng:254APItests/179Webtests, API/Webbuild/diffcheck đạt. UIthật khách5173/quán5174/xíchlô5175: food→READY ngoài Hồ sơ→reload/mở lại→Du lịch→hai confirm; travel→ARRIVED khi đóng bảng→hai confirm. Hai request COMPLETED/1offer/2confirm/0positions theo SQLread-only. Report/ảnh/receipt tại docs/reviews/request-continuity-177. RuntimeAPI17358. Khôngmigration/.env/dependency/commit/push. ChưaOSpush/GPSvật lý/mobile/productionload.

## Task178 — Online riêng với quyền được phép hoạt động

- Hoàn thành2026-11-01 theo user: marker nghĩa online; chủ động bật/tắt, logout tắt ngay, background tiếp tục nếu còn heartbeat; không khóa dịch vụ hay hủy booking.
- Phác thảo/ranh giới/rủi ro tại docs/architecture/service-online-presence.md. Redislease90s/heartbeat20s ở cấpapp; map/search/booking cùng nguồn, logout theo refresh owner, không schema/migration. Phải kiểm chứng trước hoàn thành.

- Thực hiện178: OnlinePresenceService Redislease90s/cleanup10s, owner heartbeat20s, visibility SQLtrướcphântrang, booking/localmatching dùngcùngonline; logout theoownerrefresh vàtắtintent ngay, giữapproval/positions/requests. ChặnlegacyWSghiGPSkhôngxácthực, lọcRedisvịtrícũ;adminkhôngtạoleasegiả. Webheartbeatngoàirouter/hidden,actor guard/cross-tab/logout; Fluttertimerđộc lậpforeground,khônghứaOSbackgroundkhitreo.
- Kiểm chứng178:264API/180Web/13Flutterworkspace,2build,Flutteranalyze3file/diffđạt. Browserkhách5174chỉ1tiệm→logout0;HTTPguest401/oldheartbeatkhôngbậtlại/relogvẫntắt/APPROVEDgiữ;cyclo95snoheartbeat→ẩn,intentquyềnkhôngđổi. Report docs/reviews/online-presence-178/README.md +2receipt/ảnh. Đãtrảtestservicesoffline,giữAPI/Web5173/5174;khôngghiđèformlogin5173. Khôngmigration/DBdirectwrites/dependency/env/commit/push;chưaOSthiếtbịthật/productionload.

## Task179 — Hợp nhất giả lập online/di chuyển và trạng thái phục vụ

- Hoàn thành2026-11-01: user yêu cầu một trang điều khiển cả online và chuyển động, mặc định dịch vụ mới offline, trạng thái phục vụ theo danh mục ảnh hưởng map/booking. User xác nhận Ăn uống Đông đúc vẫn nhận, báo phải chờ.
- Phác thảo tại docs/architecture/service-status-simulator.md: dùngenumcũ, PAUSED online nhưngkhôngnhận; BUSYfoodcòncapacityvẫnnhận/travelkhôngnhận. Mởsimulatorkhôngtựbật/chạy; serializeactorwrites,nguồnthậtxácthực,khôngmigration hoặcresetexistingrecords.

- Triển khai179: entity/registration/firstapproval offline; visible PAUSED nhưng acceptance AVAILABLE/foodBUSY; kiểmtra capacityserver/ownership/contradiction. Owner map/profile có selector, chi tiết/đề nghị/thông báo chờ theo danh mục, heartbeat không ghiđè cập nhật mới. Controller8actor thật, online/status/motion tách biệt,20sheartbeat đứngyên,serializewrites/offlinechờGPS,khôngauto-on; publiccategory GPS không vào privatelegacyride.
- Kiểm chứng179:270API/184Web/21controller tests và API/Webbuild đạt. Food PAUSEDreject/BUSYoffer/select→PAUSED→COMPLETED giữstate; travelBUSY unavailable. UI thật profile/mainmap/controller,Goongcyclo16updates/5routepoints và390pxkhôngtràn. Report docs/reviews/unified-simulator-179/README.md/receipts/ảnh. Đãtrảdịchvụthửoffline,giữcontroller5190session20030/API3000session49549/Web5173/5174,hai tabgốc+controller. Khôngmigration/.env/dependency/commit/push;chưaGPS/OSmobile/productionload. BuildWebcònwarningGoongchunkhiệnhữu.


## Task180 — Báo cáo, đánh giá có xác thực và quản trị Admin

- Nhận ngày 2026-11-02; ARCHITECTURAL; Đang làm. User yêu cầu hoàn thiện báo cáo/khiếu nại, chống đánh giá không có sử dụng và tổ chức lại Admin cùng thương hiệu hiện tại; cho phép subagent.
- Khoảng trống đã báo user trước sửa: chưa có đánh giá khách; báo cáo Direct/Public Request còn thiếu; quy tắc số lần/rating còn mở trong SRS. Không tự sửa baseline product đã duyệt.
- Phác thảo: module feedback riêng, định danh khách/dịch vụ suy từ phiên bền vững. Một đánh giá 1–5 mỗi phiên COMPLETED với xác nhận cần thiết, chặn tự đánh giá; unique DB + transaction. Báo cáo dành người tham gia, không buộc hoàn tất, có giải trình/quyết định ba kết quả/kháng cáo, không tự chế tài.
- Admin: giữ chức năng hiện tại, bổ sung quản lý danh mục/loại/module và kiểm toán; hàng đợi báo cáo/đánh giá có bộ lọc và chi tiết. Dùng palette/font Web hiện hành, thông tin cô đọng.
- Ranh giới: không chạy migration, không đổi .env/dependency, không commit/push/deploy; SQL mới chỉ chuẩn bị. Bảo toàn working tree có nhiều thay đổi sẵn. Kiểm chứng source/tests/build và browser; trạng thái kích hoạt DB phải báo riêng.
- Kiến trúc/kiểm chứng chi tiết: [feedback-admin](../docs/architecture/feedback-admin.md).

- Cập nhật cuối 2026-11-02: hoàn tất source/API/UI, chưa hoàn thành nghiệm thu DB thật. Module feedback + migration nguồn bốn bảng; reviews REQUEST hai xác nhận/COMPLETED và COLLECTION COMPLETED, một review/phiên/điểm1–5, chặn self/outsider/spoof. PREORDER READY chưa đủ điều kiện; không tự giả lập sử dụng thật. Public không trả reviewer/source riêng.
- Báo cáo REQUEST có lý do/bằng chứng tùy chọn, giải trình/quyết định/kháng cáo, expectedVersion/idempotency,1report/người/phiên và giới hạn10/giờ; CONNECTION giữ luồng cũ chống trùng/rate và tên/ngữ cảnh/phân trang; Du lịch phân trang server không giới hạn200 đầu. Ba nguồn có lối vào rõ trong Admin. Không tự chế tài.
- Admin: shell/font/palette Web sáng/tối/responsive; Dashboard bỏ tăng trưởng giả, phân biệt duyệt/online và chỉ tổng báo cáo khi đủ schema. Catalog CRUD/khóa mã module đã dùng, bật/tắt quan hệ đã có với expectedEnabled/lý do/audit; Public Request danh mục cha giữ điều kiện riêng. Audit phân trang/allowlist. UserDetail có đổi role/xóa mềm, lý do/xác nhận, route generation guard; server khóa chung/re-read actor/target/atomic audit cho role/delete/lock/unlock, chặn self/admin deletion, từ chối lock thiếu security.
- Files chính: apps/api/src/feedback/*; migration20261102_feedback.sql; admin controller/service/dto và tests; connections service/controller/report tests; tourism service/controller/report tests; AdminLayout/style/Dashboard/Catalog/Audit/Feedback/ConnectionReports/Tourism/UserDetail và service client; Web FeedbackPage/ServiceReviews/feedback utils, entrypoints từ tài khoản/phiên/detail, UI tests. Bảo toàn diff cũ; không .env/dependency/lockfile/migration thực thi/commit/push/deploy.
- Kiểm chứng cuối:372/372 API tests (26files) đạt, gồm HTTP test mở loopback đã được sandbox cho phép;192/192 Web tests (31files) đạt. API/Web/Admin build đạt, Admin typecheck và git diff --check đạt. Test persistence mới chủ yếu mock, không chứng minh PostgreSQL race/rollback. Goong chunk/dynamic-import warnings còn hiện hữu; test UI có cảnh báo RouterLink stub ở renderer nhưng không fail/error.
- Browser source thật + fixture cách ly:1440/768/390, form báo cáo/review, chặn chưa hoàn tất/gửi trùng UI, quyết định và kiểm duyệt, cấu hình module và hộp xác nhận role đã quan sát. Không submit role/delete thật. Backend thật browser Failed to fetch, nên không tuyên bố HTTP/DB end-to-end đã đạt. Bằng chứng [README](../docs/reviews/admin-feedback-180/README.md), ảnh có nhãn fixture.
- Còn lại: user cho phép áp migration nguồn lên đúng DB phát triển, kiểm tra schema/constraints và vòng HTTP/browser thật hai vai trò cùng race/rollback. Chưa Flutter/thiết bị vật lý, chưa productionload. Booking chưa có snapshot owner bất biến, cần xử lý trước khi có chuyển chủ dịch vụ. Không sửa baseline product đã duyệt.
